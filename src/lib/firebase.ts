import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// CRITICAL: Explicit firestoreDatabaseId prevents falling back to (default)
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export { firebaseConfig };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Permission denied on default-deny test doc still confirms live network connection
    return true;
  }
}

export function emailToKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[.@+]/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
}

export function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function isValidImageUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  if (url.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export async function uploadImageAsset(
  blob: Blob,
  folder: 'players' | 'teams' | 'tournaments',
  entityId: string
): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.includes(blob.type)) {
    throw new Error('Only JPEG, PNG, or WebP images are permitted.');
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds the 5 MB limit.');
  }
  const safeId = entityId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${folder}/${safeId}_${Date.now()}.${ext}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, blob, { contentType: blob.type });
  return getDownloadURL(storageRef);
}

export async function cropAndResizeImage(
  file: File,
  targetWidth: number,
  targetHeight: number,
  zoom = 1,
  offsetX = 0,
  offsetY = 0
): Promise<{ blob: Blob; previewUrl: string }> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image file.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('File must be smaller than 5 MB.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image file.'));
    image.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');

  ctx.fillStyle = '#0F1A30';
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  const imgRatio = img.width / img.height;
  const targetRatio = targetWidth / targetHeight;
  let drawW = targetWidth;
  let drawH = targetHeight;
  if (imgRatio > targetRatio) {
    drawH = targetHeight * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = targetWidth * zoom;
    drawH = drawW / imgRatio;
  }
  const dx = (targetWidth - drawW) / 2 + offsetX;
  const dy = (targetHeight - drawH) / 2 + offsetY;
  ctx.drawImage(img, dx, dy, drawW, drawH);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image compression failed.'))),
      'image/jpeg',
      0.86
    );
  });
  return { blob, previewUrl: canvas.toDataURL('image/jpeg', 0.86) };
}
