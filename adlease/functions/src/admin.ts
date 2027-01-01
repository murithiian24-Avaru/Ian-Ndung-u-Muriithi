import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { assertLiveAdminAuthorization } from "./security";

const db = () => getFirestore();

type CallableAuth = { uid: string; token: Record<string, unknown> };

function requireAuth(request: { auth?: CallableAuth | null }): CallableAuth {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign-in required.");
  return request.auth;
}

// Every admin callable goes through this: the live user record must still
// carry the admin claim, so a revoked role fails immediately.
async function requireAdmin(request: { auth?: CallableAuth | null }): Promise<CallableAuth> {
  const auth = requireAuth(request);
  const user = await getAuth().getUser(auth.uid).catch(() => {
    throw new HttpsError("unauthenticated", "A valid account is required.");
  });
  if (user.disabled) {
    throw new HttpsError("permission-denied", "This account is disabled.");
  }
  assertLiveAdminAuthorization(user.customClaims, auth.token);
  return auth;
}

async function audit(actorUid: string, action: string, details: Record<string, unknown>) {
  await db().collection("adminAudit").add({
    actorUid, action, ...details, createdAt: FieldValue.serverTimestamp(),
  });
}

const USER_PAGE_SIZE = 50;

export const adminListUsers = onCall(async (request) => {
  const auth = await requireAdmin(request);
  const startAfter = typeof request.data?.startAfter === "string"
    ? request.data.startAfter
    : undefined;
  let query = db().collection("users").orderBy("uid").limit(USER_PAGE_SIZE) as FirebaseFirestore.Query;
  if (startAfter) query = query.startAfter(startAfter);
  const snap = await query.get();
  return {
    users: snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        email: data.email,
        fullName: data.fullName,
        phoneNumber: data.phoneNumber,
        country: data.country,
        status: data.status,
        verificationStatus: data.verificationStatus,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null,
      };
    }),
  };
});

export const adminSetUserStatus = onCall(async (request) => {
  const auth = await requireAdmin(request);
  const uid = typeof request.data?.uid === "string" ? request.data.uid.trim() : "";
  const status = request.data?.status;
  if (!uid || !["active", "pending", "suspended"].includes(String(status))) {
    throw new HttpsError("invalid-argument", "A valid uid and status are required.");
  }
  const userRef = db().collection("users").doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "User profile not found.");
  await userRef.set(
    { status, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  // A suspended customer also has their Firebase session capability removed
  // so they cannot mint fresh tokens or call protected endpoints.
  if (status === "suspended") {
    await getAuth().updateUser(uid, { disabled: true });
  } else if (status === "active") {
    await getAuth().updateUser(uid, { disabled: false });
  }
  await audit(auth.uid, "user_status_change", { targetUid: uid, status });
  return { uid, status };
});

export const adminListVerificationCases = onCall(async (request) => {
  await requireAdmin(request);
  const statusFilter = typeof request.data?.status === "string"
    ? request.data.status
    : "pending";
  const snap = await db()
    .collection("verificationCases")
    .where("status", "==", statusFilter)
    .orderBy("createdAt", "desc")
    .limit(USER_PAGE_SIZE)
    .get();
  return {
    cases: snap.docs.map((d) => {
      const data = d.data();
      return {
        caseId: d.id,
        uid: data.uid,
        status: data.status,
        profileSnapshot: data.profileSnapshot,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null,
      };
    }),
  };
});

export const adminDashboardStats = onCall(async (request) => {
  await requireAdmin(request);
  const [users, pendingCases, campaigns, impressions] = await Promise.all([
    db().collection("users").get(),
    db().collection("verificationCases").where("status", "==", "pending").get(),
    db().collection("campaigns").get(),
    db().collection("adImpressions").get(),
  ]);
  const statusCounts: Record<string, number> = {};
  for (const doc of users.docs) {
    const status = String(doc.data().status ?? "unknown");
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
  }
  const campaignCounts: Record<string, number> = {};
  for (const doc of campaigns.docs) {
    const status = String(doc.data().status ?? "unknown");
    campaignCounts[status] = (campaignCounts[status] ?? 0) + 1;
  }
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const recentImpressions = impressions.docs.filter((d) => {
    const viewedAt = d.data().viewedAt?.toDate?.() as Date | undefined;
    return viewedAt !== undefined && viewedAt.getTime() >= dayAgo;
  }).length;
  return {
    totalUsers: users.size,
    usersByStatus: statusCounts,
    pendingVerificationCases: pendingCases.size,
    totalCampaigns: campaigns.size,
    campaignsByStatus: campaignCounts,
    totalImpressions: impressions.size,
    impressionsLast24h: recentImpressions,
  };
});
