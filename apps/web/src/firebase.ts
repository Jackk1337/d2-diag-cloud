import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, connectAuthEmulator, type Auth } from "firebase/auth";
import { getDatabase, connectDatabaseEmulator, type Database } from "firebase/database";
import { getFirestore, connectFirestoreEmulator, type Firestore } from "firebase/firestore";
import { getStorage, connectStorageEmulator, type FirebaseStorage } from "firebase/storage";

const env = import.meta.env;
const PROJECT = (env.VITE_FB_PROJECT_ID as string) ?? "d2-diag-dev";
const USE_EMULATOR = (env.VITE_USE_EMULATOR as string) === "1";

// In emulator mode these can be throwaway values; real deploy injects real ones.
const config = {
  apiKey: (env.VITE_FB_API_KEY as string) ?? "demo-api-key",
  authDomain: (env.VITE_FB_AUTH_DOMAIN as string) ?? `${PROJECT}.firebaseapp.com`,
  databaseURL:
    (env.VITE_FB_DATABASE_URL as string) ??
    (USE_EMULATOR ? `http://127.0.0.1:9000?ns=${PROJECT}-default-rtdb` : undefined),
  projectId: PROJECT,
  storageBucket: (env.VITE_FB_STORAGE_BUCKET as string) ?? `${PROJECT}.appspot.com`,
  appId: (env.VITE_FB_APP_ID as string) ?? "demo-app-id",
};

let _app: FirebaseApp | null = null;
let _auth: Auth | null = null;
let _rtdb: Database | null = null;
let _fs: Firestore | null = null;
let _storage: FirebaseStorage | null = null;

/** Lazy, idempotent init so nothing touches Firebase unless the firebase backend is used. */
export function firebase() {
  if (_app) return { app: _app, auth: _auth!, rtdb: _rtdb!, fs: _fs!, storage: _storage! };
  _app = initializeApp(config);
  _auth = getAuth(_app);
  _rtdb = getDatabase(_app);
  _fs = getFirestore(_app);
  _storage = getStorage(_app);
  if (USE_EMULATOR) {
    const host = (env.VITE_EMULATOR_HOST as string) ?? "127.0.0.1";
    connectAuthEmulator(_auth, `http://${host}:9099`, { disableWarnings: true });
    connectDatabaseEmulator(_rtdb, host, 9000);
    connectFirestoreEmulator(_fs, host, 8080);
    connectStorageEmulator(_storage, host, 9199);
  }
  return { app: _app, auth: _auth, rtdb: _rtdb, fs: _fs, storage: _storage };
}
