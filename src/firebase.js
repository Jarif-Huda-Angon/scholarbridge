import { initializeApp, getApps } from "firebase/app";
import { getFirestore, doc, getDocFromServer } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAuth } from "firebase/auth";
import firebaseAppletConfig from "../firebase-applet-config.json";

const envConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID,
};

let injectedConfig = null;
try {
  if (typeof globalThis.__firebase_config !== "undefined" && globalThis.__firebase_config) {
    injectedConfig =
      typeof globalThis.__firebase_config === "string"
        ? JSON.parse(globalThis.__firebase_config)
        : globalThis.__firebase_config;
  }
} catch {
  injectedConfig = null;
}

const resolvedConfig = firebaseAppletConfig?.apiKey && firebaseAppletConfig?.projectId
  ? firebaseAppletConfig
  : injectedConfig?.apiKey && injectedConfig?.projectId
    ? injectedConfig
    : envConfig;

export const isFirebaseConfigured = Boolean(
  resolvedConfig?.apiKey && resolvedConfig?.projectId
);

export const firebaseProjectId = resolvedConfig?.projectId || "";
export const firestoreDatabaseId = resolvedConfig?.firestoreDatabaseId || "";

export const OperationType = Object.freeze({
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write",
});

let app = null;
let db = null;
let storage = null;
let auth = null;

if (isFirebaseConfigured) {
  app = getApps().find((a) => a.name === "[DEFAULT]") || initializeApp(resolvedConfig);
  db = resolvedConfig.firestoreDatabaseId
    ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
    : getFirestore(app);
  storage = getStorage(app);
  auth = getAuth(app);
}

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid ?? null,
      email: auth?.currentUser?.email ?? null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId ?? null,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path: path ?? null,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isPermissionDeniedError(error) {
  const code = error?.code || "";
  const msg = String(error?.message || "");
  return (
    code === "permission-denied" ||
    msg.includes("Missing or insufficient permissions") ||
    msg.includes("PERMISSION_DENIED")
  );
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

export async function getApiAuthHeaders() {
  if (!isFirebaseConfigured || !auth?.currentUser) {
    const err = new Error("Cloud sign-in is required. Please sign in with Google to use AI features.");
    err.code = "AUTH_REQUIRED";
    throw err;
  }
  const idToken = await auth.currentUser.getIdToken();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${idToken}`,
  };
}

if (isFirebaseConfigured && db) {
  testConnection();
}

export { app, db, storage, auth };