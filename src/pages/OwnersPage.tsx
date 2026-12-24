import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  writeBatch,
  deleteDoc,
  updateDoc,
  serverTimestamp,
  limit,
} from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  Plus,
  Trash2,
  UserCheck,
  UserX,
  Mail,
  Pencil,
  ShieldAlert,
} from 'lucide-react';
import { auth, db, emailToKey } from '../lib/firebase';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { OwnerInvite, Team, Tournament } from '../types/auction';

interface OwnersPageProps {
  tournament: Tournament | null;
  teams: Team[];
}

export function OwnersPage({ tournament, teams }: OwnersPageProps) {
  const { notify } = useToast();
  const [invites, setInvites] = useState<OwnerInvite[]>([]);
  const [email, setEmail] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [username, setUsername] = useState('');
  const [mobile, setMobile] = useState('');
  const [teamId, setTeamId] = useState('');
  const [editing, setEditing] = useState<OwnerInvite | null>(null);
  const [busy, setBusy] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<OwnerInvite | null>(null);

  useEffect(() => {
    if (!tournament) {
      setInvites([]);
      return;
    }
    const q = query(
      collection(db, 'ownerInvites'),
      where('tournamentId', '==', tournament.id),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OwnerInvite, 'id'>),
        }));
        list.sort((a, b) => a.ownerName.localeCompare(b.ownerName));
        setInvites(list);
      },
      (err) => console.warn('Owner invites warning:', err.message)
    );
    return unsub;
  }, [tournament?.id]);

  if (!tournament) {
    return (
      <div className="bg-[#111D35] border border-slate-800 rounded-xl p-10 text-center text-slate-300">
        Select a tournament first to manage team owner accounts.
      </div>
    );
  }

  const resetForm = () => {
    setEditing(null);
    setOwnerName('');
    setUsername('');
    setEmail('');
    setMobile('');
    setTeamId('');
  };

  const handleEdit = (inv: OwnerInvite) => {
    setEditing(inv);
    setOwnerName(inv.ownerName);
    setUsername(inv.username || '');
    setEmail(inv.email);
    setMobile(inv.mobile || '');
    setTeamId(inv.teamId);
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const team = teams.find((t) => t.id === teamId);
    if (!team) {
      notify('Select a team to assign.', 'error');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      notify('Enter a valid email address.', 'error');
      return;
    }

    setBusy(true);
    try {
      const key = emailToKey(cleanEmail);
      const invRef = doc(db, 'ownerInvites', key);
      const existingInv = invites.find((i) => i.emailKey === key) || null;
      const batch = writeBatch(db);
      const payload = {
        emailKey: key,
        email: cleanEmail.slice(0, 200),
        ownerName: (ownerName.trim() || team.ownerName || 'Team Owner').slice(0, 120),
        username: username.trim().slice(0, 80),
        mobile: mobile.trim().slice(0, 40),
        teamId: team.id,
        teamName: team.name.slice(0, 120),
        tournamentId: tournament.id,
        linkedUid: editing && editing.emailKey === key ? editing.linkedUid || '' : existingInv?.linkedUid || '',
        status: editing ? editing.status || 'active' : 'active',
        updatedAt: serverTimestamp(),
      };

      if (existingInv || (editing && editing.emailKey === key)) {
        batch.update(invRef, payload);
      } else {
        batch.set(invRef, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'teams', team.id), {
        ownerName: payload.ownerName,
        ownerUid: editing && editing.teamId === team.id ? team.ownerUid : '',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'teamPrivate', team.id), {
        tournamentId: tournament.id,
        ownerUid: editing && editing.teamId === team.id ? team.ownerUid : '',
        ownerEmail: cleanEmail.slice(0, 200),
        ownerPhone: mobile.trim().slice(0, 40),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      resetForm();
      notify(
        editing
          ? `Updated owner account for ${team.name}.`
          : `Assigned ${cleanEmail} as owner of ${team.name}.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Assignment failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (inv: OwnerInvite) => {
    const nextStatus: 'active' | 'deactivated' =
      inv.status === 'deactivated' ? 'active' : 'deactivated';
    setBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'ownerInvites', inv.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      // Immediately revoke bidding privileges on the team document when deactivated
      if (nextStatus === 'deactivated') {
        const team = teams.find((t) => t.id === inv.teamId);
        if (team) {
          batch.update(doc(db, 'teams', team.id), {
            ownerUid: '',
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      notify(
        nextStatus === 'deactivated'
          ? `Deactivated ${inv.email} and revoked team bidding access.`
          : `Reactivated ${inv.email}. Owner can sign in again.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update owner status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResetEmail = async (targetEmail: string) => {
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      notify(`Password reset link sent to ${targetEmail}.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Reset failed.';
      if (msg.includes('operation-not-allowed') || msg.includes('user-not-found')) {
        notify(
          'Password reset requires the owner to have an Email/Password account enabled in Firebase Auth Console. Google Sign-In works immediately.',
          'info'
        );
      } else {
        notify(msg, 'error');
      }
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'ownerInvites', removeTarget.id));
      const team = teams.find((t) => t.id === removeTarget.teamId);
      if (team && team.ownerUid) {
        await updateDoc(doc(db, 'teams', team.id), {
          ownerUid: '',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      notify(`Removed invite for ${removeTarget.email}.`, 'success');
      setRemoveTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not remove invite.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Team Owner Management
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Create and manage owner invitations for {tournament.name}. Each owner can only bid for their assigned franchise.
        </p>
      </div>

      <div className="bg-[#132038] border border-slate-700/70 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-300">
        <ShieldAlert className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
        <div>
          <strong className="text-white">Security note:</strong> Passwords are never stored in Firestore.
          Assign the owner&apos;s verified email address below—when they sign in with Google (or Email/Password if enabled in Firebase Console), they are securely linked to their team.
        </div>
      </div>

      <form
        onSubmit={handleAssign}
        className="bg-[#111D35] border border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">
            {editing ? `Edit Owner — ${editing.email}` : 'Assign Team Owner'}
          </h2>
          {editing && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Owner Name</label>
            <input
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Rohan Mehta"
              className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="rohan_owner"
              className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Login Email *</label>
            <input
              type="email"
              required
              disabled={Boolean(editing)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@domain.com"
              className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Mobile</label>
            <input
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Assigned Team *</label>
            <select
              required
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#0B1426] border border-slate-700 rounded-lg text-sm text-white"
            >
              <option value="">Select team…</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.shortName})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy || teams.length === 0}
            className="inline-flex items-center justify-center gap-2 px-5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{editing ? 'Save Owner Changes' : 'Assign Owner'}</span>
          </button>
        </div>
      </form>

      <div className="bg-[#111D35] border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#0D172B] border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="py-3 px-4 font-medium">Owner</th>
                <th className="py-3 px-4 font-medium">Email & Mobile</th>
                <th className="py-3 px-4 font-medium">Assigned Team</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {invites.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    No team owner invitations configured yet.
                  </td>
                </tr>
              ) : (
                invites.map((inv) => {
                  const isDeactivated = inv.status === 'deactivated';
                  return (
                    <tr key={inv.id} className="hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <div className="font-medium text-white">{inv.ownerName}</div>
                        {inv.username && <div className="text-xs text-slate-400">@{inv.username}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-200">{inv.email}</div>
                        {inv.mobile && <div className="text-xs text-slate-400">{inv.mobile}</div>}
                      </td>
                      <td className="py-3 px-4 text-slate-200">{inv.teamName}</td>
                      <td className="py-3 px-4 text-xs">
                        {isDeactivated ? (
                          <span className="inline-flex items-center gap-1.5 text-[#EF4444]">
                            <UserX className="w-3.5 h-3.5" />
                            <span>Deactivated</span>
                          </span>
                        ) : inv.linkedUid ? (
                          <span className="inline-flex items-center gap-1.5 text-[#22C55E]">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Active · Linked</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">Pending first sign-in</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleEdit(inv)}
                          className="p-1.5 text-slate-400 hover:text-white rounded cursor-pointer"
                          title="Edit owner"
                          aria-label={`Edit ${inv.email}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetEmail(inv.email)}
                          className="p-1.5 text-slate-400 hover:text-[#60A5FA] rounded cursor-pointer"
                          title="Send password reset email"
                          aria-label={`Send password reset to ${inv.email}`}
                        >
                          <Mail className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(inv)}
                          className={`p-1.5 rounded cursor-pointer ${
                            isDeactivated
                              ? 'text-[#22C55E] hover:text-green-300'
                              : 'text-[#EAB308] hover:text-yellow-300'
                          }`}
                          title={isDeactivated ? 'Reactivate owner' : 'Deactivate owner'}
                          aria-label={isDeactivated ? `Reactivate ${inv.email}` : `Deactivate ${inv.email}`}
                        >
                          {isDeactivated ? <UserCheck className="w-4 h-4" /> : <UserX className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemoveTarget(inv)}
                          className="p-1.5 text-slate-400 hover:text-red-400 rounded cursor-pointer"
                          title="Remove owner invite"
                          aria-label={`Remove ${inv.email}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove owner assignment?"
        message={`Revoke owner access for ${removeTarget?.email || ''} on ${removeTarget?.teamName || ''}?`}
        confirmLabel="Remove"
        variant="danger"
        busy={busy}
        onConfirm={handleRemove}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
