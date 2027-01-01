// Grants or revokes the admin custom claim on a Firebase Auth user.
//
// Usage (on a machine authenticated for the Firebase project):
//   set GOOGLE_APPLICATION_CREDENTIALS=path\to\service-account.json   (Windows)
//   node scripts/set-admin.mjs --project <project-id> --email admin@example.com [--revoke]
//
// The first admin must be created by someone who already controls the
// Firebase project (gcloud/Firebase console access). There is deliberately
// no public self-service admin endpoint: privilege only flows downward from
// existing project owners.
import { getAuth } from "firebase-admin/auth";
import { applicationDefault, initializeApp } from "firebase-admin/app";

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const projectId = arg("project") ?? process.env.GCLOUD_PROJECT;
const email = arg("email");
const revoke = process.argv.includes("--revoke");

if (!projectId || !email) {
  console.error("Usage: node scripts/set-admin.mjs --project <id> --email <email> [--revoke]");
  process.exit(1);
}

initializeApp({ credential: applicationDefault(), projectId });
const auth = getAuth();

const user = await auth.getUserByEmail(email).catch(() => {
  console.error(`No Firebase Auth user found for ${email}. Register first.`);
  process.exit(1);
});

const existing = user.customClaims ?? {};
const claims = { ...existing, admin: !revoke };
await auth.setCustomUserClaims(user.uid, claims);
console.log(
  revoke
    ? `Revoked admin for ${email} (uid ${user.uid}).`
    : `Granted admin to ${email} (uid ${user.uid}). ` +
      "They must sign out and back in for the claim to reach their token.",
);
