import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { STUDIO_CONTACTS } from './config/contacts';

if (
  !firebaseConfig.projectId ||
  !firebaseConfig.apiKey ||
  !firebaseConfig.appId ||
  !firebaseConfig.firestoreDatabaseId
) {
  console.error(
    'Firebase config incomplete: projectId, apiKey, appId, or firestoreDatabaseId missing.'
  );
}

const app = initializeApp(firebaseConfig);
const databaseId = firebaseConfig.firestoreDatabaseId?.trim() || undefined;

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      { experimentalForceLongPolling: true },
      databaseId
    );
  } catch (forceErr) {
    try {
      return initializeFirestore(
        app,
        { experimentalAutoDetectLongPolling: true },
        databaseId
      );
    } catch {
      console.warn('Fallback to getFirestore with configured databaseId:', forceErr);
      return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
    }
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const authPersistenceReady: Promise<void> = setPersistence(
  auth,
  browserLocalPersistence
).catch(() =>
  setPersistence(auth, browserSessionPersistence).catch(() =>
    setPersistence(auth, inMemoryPersistence).catch(() => {})
  )
);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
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
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
    } else {
      console.error('Firestore connection test failed:', error);
    }
    return false;
  }
}

export function getResolvedUserEmail(user?: User | null): string {
  if (!user) return '';
  const direct = (user.email || '').trim();
  if (direct) return direct;
  const googleProviderData = user.providerData?.find(
    (p) => p?.providerId === 'google.com' && p?.email
  );
  if (googleProviderData?.email) return googleProviderData.email.trim();
  const anyEmail = user.providerData?.find((p) => p?.email)?.email || '';
  return anyEmail.trim();
}

export function isMasterAdminEmail(email?: string | null, emailVerified?: boolean): boolean {
  if (!email || !emailVerified) return false;
  return email.trim().toLowerCase() === STUDIO_CONTACTS.masterAdminEmail.toLowerCase();
}

export function isMasterAdminFirebaseUser(user?: User | null): boolean {
  if (!user) return false;
  const resolved = getResolvedUserEmail(user);
  return isMasterAdminEmail(resolved, Boolean(user.emailVerified));
}

export async function signInWithGoogle() {
  await authPersistenceReady;
  return signInWithPopup(auth, googleProvider);
}

export async function signOutFirebase() {
  return signOut(auth);
}

void testConnection();

