import assert from "node:assert/strict";
import { after, test } from "node:test";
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
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { FUNCTIONS_REGION } from "../src/globals";

const projectId = "demo-adlease";
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
const adminApp = initializeApp({ projectId }, "adlease-growth-test-admin");
const adminAuth = getAdminAuth(adminApp);
const adminDb = getAdminFirestore(adminApp);
const clientApp = initializeClientApp(
  { projectId, apiKey: "fake-api-key", authDomain: "localhost" },
  "adlease-growth-test-client",
);
const clientAuth = getAuth(clientApp);
connectAuthEmulator(clientAuth, "http://127.0.0.1:9099", { disableWarnings: true });
const functions = getFunctions(clientApp, FUNCTIONS_REGION);
connectFunctionsEmulator(functions, "127.0.0.1", 5001);

after(async () => {
  await signOut(clientAuth).catch(() => undefined);
  await deleteClientApp(clientApp);
  await deleteApp(adminApp);
});

async function signedInUser(options: { claims?: Record<string, unknown> } = {}) {
  const email = `growth-${Date.now()}-${Math.random().toString(16).slice(2)}@example.test`;
  const password = "emulator-test-password-123!";
  const user = await adminAuth.createUser({ email, password, emailVerified: true });
  if (options.claims) await adminAuth.setCustomUserClaims(user.uid, options.claims);
  await signInWithEmailAndPassword(clientAuth, email, password);
  return { uid: user.uid };
}

async function call<T>(name: string, data: unknown = {}) {
  return httpsCallable<unknown, T>(functions, name)(data);
}

function functionsError(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === code
  );
}

// ---- Public intake (waitlist + enquiries) ----

test("waitlist accepts a registration and dedupes by email", async () => {
  const email = `wl-${Date.now()}@example.test`;
  const first = await call<{ status: string }>("joinWaitlist", {
    fullName: "Early Bird", email, interest: "viewer",
  });
  assert.equal(first.data.status, "registered");
  const again = await call<{ status: string }>("joinWaitlist", {
    fullName: "Early Bird", email, interest: "advertiser",
  });
  assert.equal(again.data.status, "already_registered");
  const docs = await adminDb.collection("waitlist").where("email", "==", email).get();
  assert.equal(docs.size, 1);
});

test("waitlist rejects invalid input", async () => {
  await assert.rejects(
    call("joinWaitlist", { fullName: "", email: "a@b.test" }),
    (e) => functionsError(e, "functions/invalid-argument"),
  );
  await assert.rejects(
    call("joinWaitlist", { fullName: "X", email: "not-an-email" }),
    (e) => functionsError(e, "functions/invalid-argument"),
  );
  await assert.rejects(
    call("joinWaitlist", { fullName: "X", email: "a@b.test", interest: "staff" }),
    (e) => functionsError(e, "functions/invalid-argument"),
  );
});

test("advertiser and partner enquiries are received and deduped", async () => {
  const email = `adv-${Date.now()}@example.test`;
  const enquiry = await call<{ status: string }>("submitAdvertiserEnquiry", {
    companyName: "Acme Ads", contactName: "Jane", email,
    phone: "+254700000000", message: "Video campaign for launch.",
  });
  assert.equal(enquiry.data.status, "received");
  const repeat = await call<{ status: string }>("submitAdvertiserEnquiry", {
    companyName: "Acme Ads", contactName: "Jane", email,
  });
  assert.equal(repeat.data.status, "already_received");

  const partnerEmail = `ptn-${Date.now()}@example.test`;
  const partner = await call<{ status: string }>("submitPartnerEnquiry", {
    companyName: "Partner Co", contactName: "Sam", email: partnerEmail,
    partnershipType: "device_financing",
  });
  assert.equal(partner.data.status, "received");
  await assert.rejects(
    call("submitPartnerEnquiry", {
      companyName: "P2", contactName: "S", email: `x-${Date.now()}@e.test`,
      partnershipType: "illegal",
    }),
    (e) => functionsError(e, "functions/invalid-argument"),
  );
});

// ---- Admin surface over growth data ----

test("non-admin cannot read waitlist, enquiries or activity", async () => {
  await signOut(clientAuth).catch(() => undefined);
  await signedInUser();
  for (const name of [
    "adminListWaitlist",
    "adminListEnquiries",
    "adminUpdateEnquiryStatus",
    "adminListActivity",
    "moderateCampaign",
  ]) {
    await assert.rejects(
      call(name, { kind: "advertiser", id: "x", status: "contacted", decision: "approve" }),
      (e) => functionsError(e, "functions/permission-denied"),
    );
  }
  await signOut(clientAuth).catch(() => undefined);
});

test("admin can list waitlist/enquiries and transition enquiry status", async () => {
  const wlEmail = `wla-${Date.now()}@example.test`;
  const advEmail = `adva-${Date.now()}@example.test`;
  await call("joinWaitlist", { fullName: "Listed", email: wlEmail, interest: "advertiser" });
  const enq = await call("submitAdvertiserEnquiry", {
    companyName: "Listable Co", contactName: "Lee", email: advEmail,
    phone: "+254700000000",
  });
  assert.ok(enq.data);

  await signOut(clientAuth).catch(() => undefined);
  await signedInUser({ claims: { admin: true } });

  const wl = await call<{ entries: { email: string }[] }>("adminListWaitlist");
  assert.ok(wl.data.entries.some((e) => e.email === wlEmail));

  const list = await call<{ enquiries: { id: string; email: string; phone?: string }[] }>(
    "adminListEnquiries", { kind: "advertiser" });
  const row = list.data.enquiries.find((e) => e.email === advEmail);
  assert.ok(row);
  assert.equal(row!.phone, "+254700000000");
  const upd = await call<{ status: string }>("adminUpdateEnquiryStatus", {
    kind: "advertiser", id: row!.id, status: "contacted",
  });
  assert.equal(upd.data.status, "contacted");
  await assert.rejects(
    call("adminUpdateEnquiryStatus", { kind: "advertiser", id: row!.id, status: "bogus" }),
    (e) => functionsError(e, "functions/invalid-argument"),
  );
  await signOut(clientAuth).catch(() => undefined);
});

// ---- Campaign review workflow and scheduling ----

test("campaign moderation workflow and schedule window are enforced", async () => {
  await signOut(clientAuth).catch(() => undefined);
  await signedInUser({ claims: { admin: true } });

  const created = await call<{ campaignId: string }>("saveCampaign", {
    name: "Pending", advertiserName: "Co", status: "pendingReview",
    mediaUrl: "https://example.com/p.mp4", durationSeconds: 20,
    description: "Pending review", startAt: Date.now() + 60_000,
  });
  const id = created.data.campaignId;

  await assert.rejects(
    call("moderateCampaign", { id, decision: "maybe" }),
    (e) => functionsError(e, "functions/invalid-argument"),
  );
  // Rejection requires a moderator-visible reason.
  await assert.rejects(
    call("moderateCampaign", { id, decision: "reject" }),
    (e) => functionsError(e, "functions/invalid-argument"),
  );
  const approved = await call<{ status: string }>("moderateCampaign", {
    id, decision: "approve",
  });
  assert.equal(approved.data.status, "active");
  // Already-moderated campaigns cannot be moderated again.
  await assert.rejects(
    call("moderateCampaign", { id, decision: "reject" }),
    (e) => functionsError(e, "functions/failed-precondition"),
  );

  // The campaign is active but starts in the future → not servable yet.
  await signOut(clientAuth).catch(() => undefined);
  const { uid } = await signedInUser();
  await call("initializeUserProfile", {
    fullName: "Viewer", phoneNumber: "+254712345678", country: "Kenya",
  });
  await adminDb.doc(`users/${uid}`).update({ status: "active" });
  await assert.rejects(
    call("recordAdImpression", { campaignId: id, completedFully: true }),
    (e) => functionsError(e, "functions/failed-precondition"),
  );
  await signOut(clientAuth).catch(() => undefined);
});
