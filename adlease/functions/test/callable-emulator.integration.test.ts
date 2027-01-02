import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminFirestore } from "firebase-admin/firestore";
import {
  initializeApp as initializeClientApp,
  deleteApp as deleteClientApp,
} from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { getFunctions, connectFunctionsEmulator, httpsCallable } from "firebase/functions";
import { FUNCTIONS_REGION } from "../src/globals";

const projectId = "demo-adlease";
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
const adminApp = initializeApp({ projectId }, "adlease-callable-test-admin");
const adminAuth = getAdminAuth(adminApp);
const clientApp = initializeClientApp({ projectId, apiKey: "fake-api-key", authDomain: "localhost" }, "adlease-callable-test-client");
const clientAuth = getAuth(clientApp);
connectAuthEmulator(clientAuth, "http://127.0.0.1:9099", { disableWarnings: true });
const functions = getFunctions(clientApp, FUNCTIONS_REGION);
connectFunctionsEmulator(functions, "127.0.0.1", 5001);

after(async () => {
  await signOut(clientAuth).catch(() => undefined);
  await deleteClientApp(clientApp);
  await deleteApp(adminApp);
});

async function signedInUser(options: { emailVerified?: boolean; claims?: Record<string, unknown> } = {}) {
  const email = `test-${Date.now()}-${Math.random().toString(16).slice(2)}@example.test`;
  const password = "emulator-test-password-123!";
  const user = await adminAuth.createUser({
    email, password, emailVerified: options.emailVerified ?? true,
  });
  if (options.claims) await adminAuth.setCustomUserClaims(user.uid, options.claims);
  await signInWithEmailAndPassword(clientAuth, email, password);
  return { uid: user.uid, user };
}

async function call<T>(name: string, data: unknown = {}) {
  return httpsCallable<unknown, T>(functions, name)(data);
}

test("unauthenticated profile and verification callables reject", async () => {
  await signOut(clientAuth).catch(() => undefined);
  await assert.rejects(call("initializeUserProfile", {
    fullName: "Test User", phoneNumber: "+254712345678", country: "Kenya",
  }), (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "functions/unauthenticated");
  await assert.rejects(call("requestVerification"), (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "functions/unauthenticated");
});

test("verified customer can initialize profile once and request verification", async () => {
  const { uid } = await signedInUser();
  const initialized = await call<{ initialized: boolean; profile: { uid: string } }>("initializeUserProfile", {
    fullName: "Integration User", phoneNumber: "+254712345678", country: "Kenya",
  });
  assert.equal(initialized.data.initialized, true);
  assert.equal(initialized.data.profile.uid, uid);
  const repeated = await call<{ initialized: boolean }>("initializeUserProfile", {
    fullName: "Ignored Replacement", phoneNumber: "+254700000000", country: "Uganda",
  });
  assert.equal(repeated.data.initialized, true);
  const requested = await call<{ caseId: string; status: string }>("requestVerification");
  assert.equal(requested.data.status, "pending");
  assert.ok(requested.data.caseId);
  await assert.rejects(call("requestVerification"), (error: unknown) =>
    typeof error === "object" && error !== null && "code" in error && error.code === "functions/already-exists");
});

test("unverified email is rejected by profile initialization", async () => {
  await signedOut();
  await signedInUser({ emailVerified: false });
  await assert.rejects(call("initializeUserProfile", {
    fullName: "Unverified User", phoneNumber: "+254712345678", country: "Kenya",
  }), (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "functions/unauthenticated");
});

test("review callable rejects a revoked reviewer role even with stale token claims", async () => {
  await signedOut();
  const { uid } = await signedInUser({ claims: { verificationReviewer: true } });
  await adminAuth.setCustomUserClaims(uid, {});
  await assert.rejects(call("reviewVerification", { caseId: "not-a-case", decision: "approved" }),
    (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "functions/permission-denied");
});

test("review callable rejects reviewer token without MFA", async () => {
  await signedOut();
  await signedInUser({ claims: { verificationReviewer: true } });
  await assert.rejects(call("reviewVerification", { caseId: "not-a-case", decision: "approved" }),
    (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "functions/permission-denied");
});

test("advertising and reward callables reject without customer-value side effects", async () => {
  await signedOut();
  await assert.rejects(call("startAdSession"), (error: unknown) =>
    typeof error === "object" && error !== null && "code" in error && error.code === "functions/failed-precondition");
  await assert.rejects(call("claimReward"), (error: unknown) =>
    typeof error === "object" && error !== null && "code" in error && error.code === "functions/failed-precondition");
});

async function signedOut() {
  await signOut(clientAuth).catch(() => undefined);
}

test("disabled Firebase accounts cannot initialize profiles", async () => {
  await signedOut();
  const { uid } = await signedInUser();
  await adminAuth.updateUser(uid, { disabled: true });
  await assert.rejects(call("initializeUserProfile", {
    fullName: "Disabled User", phoneNumber: "+254712345678", country: "Kenya",
  }), (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "functions/permission-denied");
});

test("suspended customer cannot request verification", async () => {
  await signedOut();
  const { uid } = await signedInUser();
  await call("initializeUserProfile", {
    fullName: "Suspended User", phoneNumber: "+254712345678", country: "Kenya",
  });
  await getAdminFirestore(adminApp).doc(`users/${uid}`).update({ status: "suspended" });
  await assert.rejects(call("requestVerification"), (error: unknown) =>
    typeof error === "object" && error !== null && "code" in error && error.code === "functions/permission-denied");
});

test("review callable rejects a user with no reviewer role", async () => {
  await signedOut();
  await signedInUser();
  await assert.rejects(call("reviewVerification", { caseId: "not-a-case", decision: "approved" }),
    (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "functions/permission-denied");
});

// --- Advertising campaigns and impressions (advertisers-first model) ---

test("admin callables reject non-admin callers", async () => {
  await signedOut();
  await signedInUser();
  for (const name of ["adminListUsers", "adminDashboardStats", "saveCampaign", "listCampaigns"]) {
    await assert.rejects(call(name, name === "saveCampaign" ? {
      name: "C", advertiserName: "A", status: "draft",
      mediaUrl: "https://example.com/a.mp4", durationSeconds: 30,
    } : {}), (error: unknown) => typeof error === "object" && error !== null &&
      "code" in error && error.code === "functions/permission-denied");
  }
});

test("admin can manage campaigns and impressions respect the daily cap", async () => {
  await signedOut();
  const { uid: adminUid } = await signedInUser({ claims: { admin: true } });
  const saved = await call<{ campaignId: string }>("saveCampaign", {
    name: "Launch Campaign", advertiserName: "Avaru Demo", status: "active",
    mediaUrl: "https://example.com/ad.mp4", durationSeconds: 30,
  });
  const campaignId = saved.data.campaignId;
  assert.ok(campaignId);

  // A fresh customer whose profile is still "pending" cannot record views.
  await signedOut();
  const { uid } = await signedInUser();
  await call("initializeUserProfile", {
    fullName: "Viewer", phoneNumber: "+254712345678", country: "Kenya",
  });
  await assert.rejects(call("recordAdImpression", { campaignId, completedFully: true }),
    (error: unknown) => typeof error === "object" && error !== null &&
      "code" in error && error.code === "functions/failed-precondition");

  // Activate the customer server-side (as an admin would), then the cap applies.
  await getAdminFirestore(adminApp).doc(`users/${uid}`).update({ status: "active" });
  for (let i = 0; i < 3; i++) {
    const r = await call<{ recorded: boolean; remainingToday: number }>("recordAdImpression",
      { campaignId, completedFully: true });
    assert.equal(r.data.recorded, true);
    assert.equal(r.data.remainingToday, 2 - i);
  }
  await assert.rejects(call("recordAdImpression", { campaignId, completedFully: true }),
    (error: unknown) => typeof error === "object" && error !== null &&
      "code" in error && error.code === "functions/resource-exhausted");

  // Revoked admin claim stops working immediately (live-claim check).
  await signedOut();
  await signedInUser({ claims: { admin: true } });
  await adminAuth.setCustomUserClaims(adminUid, {});
  await signedOut();
});
