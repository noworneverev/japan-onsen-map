import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

export interface FirebaseConfigShape {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
}

const RUNTIME_CONFIG_KEY = 'yucho_runtime_firebase_config_v1';

// Public Firebase Web App config (safe for client-side static hosting; access is enforced by firestore.rules & Authorized Domains)
const DEFAULT_PUBLIC_FIREBASE_CONFIG: FirebaseConfigShape = {
  apiKey: 'AIzaSyCFYnBtjFPBvkYgWmlf5PL0ygoQS29RC3E',
  authDomain: 'japan-onsen-map-15668.firebaseapp.com',
  projectId: 'japan-onsen-map-15668',
  storageBucket: 'japan-onsen-map-15668.firebasestorage.app',
  messagingSenderId: '74260440847',
  appId: '1:74260440847:web:9cec01848561d8e679007a',
  measurementId: 'G-L5Q7RNNS1V',
};

export function getFirebaseConfig(): FirebaseConfigShape | null {
  const envKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const envProject = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const envAuthDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  const envAppId = import.meta.env.VITE_FIREBASE_APP_ID;

  if (envKey && envProject && envAuthDomain && envAppId) {
    return {
      apiKey: envKey,
      authDomain: envAuthDomain,
      projectId: envProject,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
      appId: envAppId,
      measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || undefined,
    };
  }

  try {
    const raw = localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FirebaseConfigShape>;
      if (parsed.apiKey && parsed.projectId && parsed.authDomain && parsed.appId) {
        return parsed as FirebaseConfigShape;
      }
    }
  } catch {
    // Ignore invalid JSON
  }

  return DEFAULT_PUBLIC_FIREBASE_CONFIG;
}

export function saveRuntimeFirebaseConfig(config: FirebaseConfigShape): void {
  localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify(config));
}

export function clearRuntimeFirebaseConfig(): void {
  localStorage.removeItem(RUNTIME_CONFIG_KEY);
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

export function initFirebaseIfConfigured(): {
  configured: boolean;
  auth: Auth | null;
  db: Firestore | null;
  projectId: string | null;
} {
  const cfg = getFirebaseConfig();
  if (!cfg) {
    return { configured: false, auth: null, db: null, projectId: null };
  }

  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(cfg);
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance);
  }

  return {
    configured: true,
    auth: authInstance,
    db: dbInstance,
    projectId: cfg.projectId,
  };
}

export async function signInWithGoogleFirebase(): Promise<User | null> {
  const { configured, auth } = initFirebaseIfConfigured();
  if (!configured || !auth) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  const { auth } = initFirebaseIfConfigured();
  if (auth) {
    await fbSignOut(auth);
  }
}

export function subscribeFirebaseAuth(cb: (user: User | null) => void): () => void {
  const { configured, auth } = initFirebaseIfConfigured();
  if (!configured || !auth) return () => {};
  return onAuthStateChanged(auth, cb);
}
