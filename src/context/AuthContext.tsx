import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  testConnection,
  emailToKey,
} from '../lib/firebase';
import { syncServerClock } from '../lib/clock';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  type OwnerInvite,
  type UserProfile,
  type UserRole,
} from '../types/auction';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  authReady: boolean;
  isOffline: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadAndSyncProfile = useCallback(async (firebaseUser: User): Promise<UserProfile | null> => {
    const email = (firebaseUser.email || '').trim().toLowerCase();
    const isBootstrapAdmin = firebaseUser.emailVerified && email === BOOTSTRAP_ADMIN_EMAIL;

    // Check explicit /admins/{uid} doc if not bootstrap email
    let hasAdminDoc = false;
    if (!isBootstrapAdmin && firebaseUser.emailVerified) {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
        hasAdminDoc = adminSnap.exists();
      } catch {
        hasAdminDoc = false;
      }
    }

    // Check owner invite by verified email
    let invite: OwnerInvite | null = null;
    if (firebaseUser.emailVerified && email) {
      try {
        const key = emailToKey(email);
        const invSnap = await getDoc(doc(db, 'ownerInvites', key));
        if (invSnap.exists()) {
          const data = invSnap.data() as Omit<OwnerInvite, 'id'>;
          if (data.status !== 'deactivated') {
            invite = { id: invSnap.id, ...data };
          }
        }
      } catch {
        invite = null;
      }
    }

    const userRef = doc(db, 'users', firebaseUser.uid);
    const existingSnap = await getDoc(userRef);

    const desiredRole: UserRole =
      isBootstrapAdmin || hasAdminDoc
        ? 'admin'
        : invite
          ? 'owner'
          : existingSnap.exists()
            ? ((existingSnap.data() as UserProfile).role || 'spectator')
            : 'spectator';

    // Automatically link invited owner to their team document (guarded by Firestore Rules)
    if (invite && firebaseUser.emailVerified) {
      try {
        const teamRef = doc(db, 'teams', invite.teamId);
        const teamSnap = await getDoc(teamRef);
        if (teamSnap.exists() && !teamSnap.data().ownerUid) {
          await updateDoc(teamRef, {
            ownerUid: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
        if (!invite.linkedUid) {
          await updateDoc(doc(db, 'ownerInvites', invite.emailKey), {
            linkedUid: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Team may already be linked or require admin reassignment
      }
    }

    if (!existingSnap.exists()) {
      const newProfilePayload: Record<string, unknown> = {
        uid: firebaseUser.uid,
        displayName: (firebaseUser.displayName || email.split('@')[0] || 'User').slice(0, 120),
        email: email.slice(0, 200),
        role: desiredRole,
        photoUrl: (firebaseUser.photoURL || '').slice(0, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (invite && desiredRole === 'owner') {
        newProfilePayload.assignedTeamId = invite.teamId;
        newProfilePayload.assignedTournamentId = invite.tournamentId;
      }
      if (firebaseUser.emailVerified) {
        try {
          await setDoc(userRef, newProfilePayload);
        } catch {
          // If email unverified or transient rule mismatch, return in-memory representation
        }
      }
      return {
        uid: firebaseUser.uid,
        displayName: String(newProfilePayload.displayName),
        email,
        role: desiredRole,
        assignedTeamId: invite?.teamId,
        assignedTournamentId: invite?.tournamentId,
        photoUrl: firebaseUser.photoURL || '',
      };
    }

    const existing = existingSnap.data() as UserProfile;
    if (
      firebaseUser.emailVerified &&
      invite &&
      (existing.role !== 'owner' || existing.assignedTeamId !== invite.teamId) &&
      !isBootstrapAdmin &&
      !hasAdminDoc
    ) {
      try {
        await updateDoc(userRef, {
          role: 'owner',
          assignedTeamId: invite.teamId,
          assignedTournamentId: invite.tournamentId,
          updatedAt: serverTimestamp(),
        });
        return {
          ...existing,
          role: 'owner',
          assignedTeamId: invite.teamId,
          assignedTournamentId: invite.tournamentId,
        };
      } catch {
        // Fallback to existing profile
      }
    }

    return {
      ...existing,
      role: isBootstrapAdmin || hasAdminDoc ? 'admin' : existing.role,
    };
  }, []);

  useEffect(() => {
    void syncServerClock();
    void testConnection().then((ok) => setIsOffline(!ok));

    const interval = window.setInterval(() => {
      void syncServerClock();
    }, 60_000);

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (!fbUser) {
        setProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        const synced = await loadAndSyncProfile(fbUser);
        setProfile(synced);
      } catch (err) {
        console.error('Failed to sync profile:', err);
        setProfile({
          uid: fbUser.uid,
          displayName: fbUser.displayName || 'User',
          email: fbUser.email || '',
          role:
            fbUser.emailVerified &&
            (fbUser.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL
              ? 'admin'
              : 'spectator',
        });
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsubscribe();
      window.clearInterval(interval);
    };
  }, [loadAndSyncProfile]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
      throw err;
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Email sign-in failed.';
      if (msg.includes('operation-not-allowed')) {
        setAuthError(
          'Email/Password sign-in is not yet enabled in Firebase Console. Use Google Sign-In or enable Email/Password under Authentication → Sign-in method.'
        );
      } else {
        setAuthError(msg);
      }
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    const synced = await loadAndSyncProfile(auth.currentUser);
    setProfile(synced);
  }, [loadAndSyncProfile]);

  const role: UserRole = user ? (profile?.role || 'spectator') : 'spectator';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role,
        authReady,
        isOffline,
        authError,
        signInWithGoogle,
        signInWithEmail,
        logout,
        refreshProfile,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
