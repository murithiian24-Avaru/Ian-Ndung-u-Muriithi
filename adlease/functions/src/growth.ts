import { createHash } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { assertLiveAdminAuthorization } from "./security";

const db = () => getFirestore();

type CallableAuth = { uid: string; token: Record<string, unknown> };

async function requireAdmin(request: { auth?: CallableAuth | null }): Promise<CallableAuth> {
  const auth = request.auth;
  if (!auth) throw new HttpsError("unauthenticated", "Sign-in required.");
  const user = await getAuth().getUser(auth.uid).catch(() => {
    throw new HttpsError("unauthenticated", "A valid account is required.");
  });
  if (user.disabled) {
    throw new HttpsError("permission-denied", "This account is disabled.");
  }
  assertLiveAdminAuthorization(user.customClaims, auth.token);
  return auth;
}

function textField(value: unknown, name: string, max: number, required = true): string {
  if (value === undefined || value === null || value === "") {
    if (required) throw new HttpsError("invalid-argument", `${name} is required.`);
    return "";
  }
  if (typeof value !== "string") {
    throw new HttpsError("invalid-argument", `${name} must be text.`);
  }
  const trimmed = value.trim();
  if (required && trimmed.length < 1) {
    throw new HttpsError("invalid-argument", `${name} is required.`);
  }
  if (trimmed.length > max) {
    throw new HttpsError("invalid-argument", `${name} must be at most ${max} characters.`);
  }
  return trimmed;
}

function emailField(value: unknown): string {
  const email = textField(value, "email", 254).toLowerCase();
  // Deliberately simple: something@something.tld. Anything odder is rejected
  // rather than silently mangled.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new HttpsError("invalid-argument", "A valid email address is required.");
  }
  return email;
}

// Public intake writes are deduplicated by a deterministic id derived from
// the (lower-cased) email, so the same address cannot queue itself twice.
// The hash means no email address is ever used as a document id in plaintext.
function dedupeId(prefix: string, email: string): string {
  return `${prefix}_${createHash("sha256").update(email).digest("hex").slice(0, 24)}`;
}

// Public intake is unauthenticated by design, so it needs an abuse ceiling:
// without one, scripted unique-email submissions could generate unbounded
// Firestore writes (and Blaze costs). The throttle is a fixed-window global
// counter per intake lane — under attack the lane degrades to
// resource-exhausted for everyone rather than running up a bill.
const INTAKE_LIMIT_PER_MINUTE = 60;

async function enforceIntakeThrottle(lane: string): Promise<void> {
  const bucket = Math.floor(Date.now() / 60_000);
  const ref = db().collection("intakeThrottle").doc(`${lane}_${bucket}`);
  const count = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const count = (snap.get("count") as number | undefined) ?? 0;
    tx.set(
      ref,
      { count: count + 1, lane, bucket, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return count;
  });
  if (count >= INTAKE_LIMIT_PER_MINUTE) {
    throw new HttpsError(
      "resource-exhausted",
      "Too many submissions right now. Please try again in a minute.",
    );
  }
}

const INTERESTS = ["viewer", "advertiser", "partner"];
const PARTNERSHIP_TYPES = ["device_financing", "distribution", "content", "other"];
const ENQUIRY_STATUSES = ["new", "contacted", "qualified", "closed"];

// Early-access waitlist. Callable without an account so interested people can
// register before deciding to install/sign up.
export const joinWaitlist = onCall(async (request) => {
  await enforceIntakeThrottle("waitlist");
  const fullName = textField(request.data?.fullName, "fullName", 100);
  const email = emailField(request.data?.email);
  const interest = String(request.data?.interest ?? "viewer");
  if (!INTERESTS.includes(interest)) {
    throw new HttpsError("invalid-argument", "Invalid interest.");
  }
  const phoneNumber = textField(request.data?.phoneNumber, "phoneNumber", 32, false);
  const ref = db().collection("waitlist").doc(dedupeId("wl", email));
  const result = await db().runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists) return "existing";
    tx.create(ref, {
      email,
      fullName,
      interest,
      phoneNumber,
      status: "new",
      createdAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    });
    return "joined";
  });
  return { status: result === "joined" ? "registered" : "already_registered" };
});

// Advertiser enquiry intake for the advertisers-first motion. Public for the
// same reason as the waitlist: advertisers should not need an app account to
// register interest.
export const submitAdvertiserEnquiry = onCall(async (request) => {
  await enforceIntakeThrottle("advertiserEnquiry");
  const companyName = textField(request.data?.companyName, "companyName", 120);
  const contactName = textField(request.data?.contactName, "contactName", 100);
  const email = emailField(request.data?.email);
  const phone = textField(request.data?.phone, "phone", 32, false);
  const message = textField(request.data?.message, "message", 2000, false);
  const ref = db().collection("advertiserEnquiries").doc(dedupeId("ad", email));
  const result = await db().runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists) return "existing";
    tx.create(ref, {
      companyName,
      contactName,
      email,
      phone,
      message,
      status: "new",
      createdAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    });
    return "new";
  });
  return { status: result === "new" ? "received" : "already_received" };
});

export const submitPartnerEnquiry = onCall(async (request) => {
  await enforceIntakeThrottle("partnerEnquiry");
  const companyName = textField(request.data?.companyName, "companyName", 120);
  const contactName = textField(request.data?.contactName, "contactName", 100);
  const email = emailField(request.data?.email);
  const partnershipType = String(request.data?.partnershipType ?? "other");
  if (!PARTNERSHIP_TYPES.includes(partnershipType)) {
    throw new HttpsError("invalid-argument", "Invalid partnership type.");
  }
  const message = textField(request.data?.message, "message", 2000, false);
  const ref = db().collection("partnerEnquiries").doc(dedupeId("pn", email));
  const result = await db().runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists) return "existing";
    tx.create(ref, {
      companyName,
      contactName,
      email,
      partnershipType,
      message,
      status: "new",
      createdAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    });
    return "new";
  });
  return { status: result === "new" ? "received" : "already_received" };
});

// ---- Admin readers ----

const PAGE = 50;

export const adminListWaitlist = onCall(async (request) => {
  await requireAdmin(request);
  const snap = await db()
    .collection("waitlist")
    .orderBy("createdAt", "desc")
    .limit(PAGE)
    .get();
  return {
    entries: snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        email: data.email,
        fullName: data.fullName,
        interest: data.interest,
        phoneNumber: data.phoneNumber ?? null,
        status: data.status,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null,
      };
    }),
  };
});

export const adminListEnquiries = onCall(async (request) => {
  await requireAdmin(request);
  const kind = String(request.data?.kind ?? "advertiser");
  if (kind !== "advertiser" && kind !== "partner") {
    throw new HttpsError("invalid-argument", "kind must be advertiser or partner.");
  }
  const snap = await db()
    .collection(`${kind}Enquiries`)
    .orderBy("createdAt", "desc")
    .limit(PAGE)
    .get();
  return {
    enquiries: snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        companyName: data.companyName,
        contactName: data.contactName,
        email: data.email,
        phone: data.phone ?? null,
        partnershipType: data.partnershipType ?? null,
        message: data.message,
        status: data.status,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null,
      };
    }),
  };
});

export const adminUpdateEnquiryStatus = onCall(async (request) => {
  const auth = await requireAdmin(request);
  const kind = String(request.data?.kind ?? "");
  const id = textField(request.data?.id, "id", 64);
  const status = String(request.data?.status ?? "");
  if (
    (kind !== "advertiser" && kind !== "partner") ||
    !ENQUIRY_STATUSES.includes(status)
  ) {
    throw new HttpsError("invalid-argument", "Valid kind and status are required.");
  }
  const ref = db().collection(`${kind}Enquiries`).doc(id);
  if (!(await ref.get()).exists) {
    throw new HttpsError("not-found", "Enquiry not found.");
  }
  await ref.set(
    { status, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  await db().collection("adminAudit").add({
    actorUid: auth.uid,
    action: "enquiry_status_change",
    kind,
    enquiryId: id,
    status,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { id, status };
});

export const adminListActivity = onCall(async (request) => {
  await requireAdmin(request);
  const cursor = request.data?.startAfter;
  let query = db().collection("adminAudit").orderBy("createdAt", "desc");
  if (cursor !== undefined && cursor !== null && cursor !== "") {
    const ms = typeof cursor === "number" ? cursor : Date.parse(String(cursor));
    if (!Number.isFinite(ms)) {
      throw new HttpsError("invalid-argument", "startAfter must be a timestamp.");
    }
    query = query.startAfter(new Date(ms));
  }
  const snap = await query.limit(PAGE).get();
  return {
    entries: snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        actorUid: data.actorUid,
        action: data.action,
        kind: data.kind ?? null,
        targetUid: data.targetUid ?? null,
        campaignId: data.campaignId ?? null,
        enquiryId: data.enquiryId ?? null,
        status: data.status ?? null,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null,
      };
    }),
  };
});
