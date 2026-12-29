// Server-only Firestore client (firebase-admin). Auth: the service account JSON
// in process.env.FIREBASE_SERVICE_ACCOUNT (see .env.local.example).
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export function db(): Firestore {
  const existing = getApps()[0];
  if (existing) return getFirestore(existing);

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set");
  let account: { project_id?: string; client_email?: string; private_key?: string };
  try {
    account = JSON.parse(raw);
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT is not valid JSON");
  }
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email or private_key");
  }

  const app = initializeApp({
    projectId: account.project_id,
    credential: cert({ projectId: account.project_id, clientEmail: account.client_email, privateKey: account.private_key }),
  });
  return getFirestore(app);
}

/** The Firebase project FIREBASE_SERVICE_ACCOUNT belongs to. */
export function projectId(): string {
  db();
  return getApps()[0].options.projectId ?? "";
}
