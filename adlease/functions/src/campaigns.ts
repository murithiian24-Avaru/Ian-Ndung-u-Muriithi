import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import {
  assertCustomerAccountStatus,
  assertLiveAdminAuthorization,
  assertVerifiedEmail,
} from "./security";

const db = () => getFirestore();

type CallableAuth = { uid: string; token: Record<string, unknown> };

// A user can record at most this many completed impressions per UTC day.
// The cap exists to rate-limit traffic, not to reward viewing: impressions
// never pay the viewer.
const MAX_IMPRESSIONS_PER_DAY = 3;
// draft/pendingReview → active (approved) | rejected; active ↔ paused → ended.
// Only "active" campaigns are ever readable by customers or served.
const VALID_CAMPAIGN_STATUSES = [
  "draft",
  "pendingReview",
  "active",
  "paused",
  "ended",
  "rejected",
];

function requireAuth(request: { auth?: CallableAuth | null }): CallableAuth {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign-in required.");
  return request.auth;
}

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

function textField(value: unknown, name: string, max: number): string {
  if (typeof value !== "string") {
    throw new HttpsError("invalid-argument", `${name} must be text.`);
  }
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > max) {
    throw new HttpsError("invalid-argument", `${name} must be 1-${max} characters.`);
  }
  return trimmed;
}

function urlField(value: unknown, name: string): string {
  const trimmed = textField(value, name, 2048);
  if (!/^https:\/\/.+/.test(trimmed)) {
    throw new HttpsError("invalid-argument", `${name} must be an https URL.`);
  }
  return trimmed;
}

function optionalText(value: unknown, name: string, max: number): string {
  if (value === undefined || value === null || value === "") return "";
  return textField(value, name, max);
}

function optionalDate(value: unknown, name: string): Date | null {
  if (value === undefined || value === null || value === "") return null;
  const ms = typeof value === "number" ? value : Date.parse(String(value));
  if (!Number.isFinite(ms)) {
    throw new HttpsError("invalid-argument", `${name} must be a date.`);
  }
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    throw new HttpsError("invalid-argument", `${name} must be a date.`);
  }
  return date;
}

// Campaigns are the advertising unit of the platform. Admins create and
// manage them; customers only ever see campaigns whose status is "active"
// (enforced again by Firestore rules, so a client cannot bypass it here).
export const saveCampaign = onCall(async (request) => {
  const auth = await requireAdmin(request);
  const id = typeof request.data?.id === "string" ? request.data.id.trim() : "";
  const name = textField(request.data?.name, "name", 120);
  const advertiserName = textField(request.data?.advertiserName, "advertiserName", 120);
  const status = String(request.data?.status ?? "draft");
  if (!VALID_CAMPAIGN_STATUSES.includes(status)) {
    throw new HttpsError("invalid-argument", "Invalid campaign status.");
  }
  const mediaUrl = urlField(request.data?.mediaUrl, "mediaUrl");
  const thumbnailUrl = request.data?.thumbnailUrl
    ? urlField(request.data.thumbnailUrl, "thumbnailUrl")
    : "";
  const description = optionalText(request.data?.description, "description", 1000);
  const durationSeconds = Number(request.data?.durationSeconds);
  if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 600) {
    throw new HttpsError("invalid-argument", "durationSeconds must be 1-600.");
  }
  const startAt = optionalDate(request.data?.startAt, "startAt");
  const endAt = optionalDate(request.data?.endAt, "endAt");
  if (startAt && endAt && endAt.getTime() <= startAt.getTime()) {
    throw new HttpsError("invalid-argument", "endAt must be after startAt.");
  }

  const ref = id
    ? db().collection("campaigns").doc(id)
    : db().collection("campaigns").doc();
  if (id && !(await ref.get()).exists) {
    throw new HttpsError("not-found", "Campaign not found.");
  }
  await ref.set(
    {
      name,
      advertiserName,
      status,
      mediaUrl,
      thumbnailUrl,
      description,
      durationSeconds,
      startAt,
      endAt,
      updatedAt: FieldValue.serverTimestamp(),
      ...(id ? {} : { createdAt: FieldValue.serverTimestamp(), schemaVersion: 1 }),
    },
    { merge: true },
  );
  await db().collection("adminAudit").add({
    actorUid: auth.uid,
    action: id ? "campaign_update" : "campaign_create",
    campaignId: ref.id,
    status,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { campaignId: ref.id, status };
});

export const listCampaigns = onCall(async (request) => {
  await requireAdmin(request);
  const snap = await db()
    .collection("campaigns")
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();
  return {
    campaigns: snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name,
        advertiserName: data.advertiserName,
        status: data.status,
        mediaUrl: data.mediaUrl,
        thumbnailUrl: data.thumbnailUrl,
        durationSeconds: data.durationSeconds,
        description: data.description ?? "",
        moderationReason: data.moderationReason ?? "",
        startAt: data.startAt?.toDate?.()?.toISOString?.() ?? null,
        endAt: data.endAt?.toDate?.()?.toISOString?.() ?? null,
        impressionCount: data.impressionCount ?? 0,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null,
      };
    }),
  };
});

// Moderation: approve a pending campaign (→ active) or reject it. The
// campaign must be in pendingReview — drafts get submitted, not approved.
export const moderateCampaign = onCall(async (request) => {
  const auth = await requireAdmin(request);
  const id = textField(request.data?.id, "id", 128);
  const decision = String(request.data?.decision ?? "");
  if (decision !== "approve" && decision !== "reject") {
    throw new HttpsError("invalid-argument", "decision must be approve or reject.");
  }
  const moderationReason = optionalText(
    request.data?.moderationReason, "moderationReason", 500,
  );
  const ref = db().collection("campaigns").doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Campaign not found.");
  if (snap.get("status") !== "pendingReview") {
    throw new HttpsError(
      "failed-precondition",
      "Only campaigns pending review can be moderated.",
    );
  }
  if (decision === "reject" && !moderationReason) {
    throw new HttpsError(
      "invalid-argument",
      "A reason is required when rejecting a campaign.",
    );
  }
  const status = decision === "approve" ? "active" : "rejected";
  await ref.set(
    {
      status,
      moderatedBy: auth.uid,
      moderatedAt: FieldValue.serverTimestamp(),
      moderationReason,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  await db().collection("adminAudit").add({
    actorUid: auth.uid,
    action: `campaign_${decision}`,
    campaignId: ref.id,
    status,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { campaignId: ref.id, status };
});

// Records a completed advertisement view. This is impression bookkeeping for
// advertisers: it creates NO customer value of any kind.
export const recordAdImpression = onCall(async (request) => {
  const auth = requireAuth(request);
  const user = await getAuth().getUser(auth.uid).catch(() => {
    throw new HttpsError("unauthenticated", "A valid account is required.");
  });
  assertVerifiedEmail(user);

  const userRef = db().collection("users").doc(auth.uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new HttpsError("failed-precondition", "User profile is not initialized.");
  }
  assertCustomerAccountStatus(userSnap.data()!.status);
  if (userSnap.data()!.status !== "active") {
    throw new HttpsError(
      "failed-precondition",
      "Account verification must be approved before viewing ads.",
    );
  }

  const campaignId = textField(request.data?.campaignId, "campaignId", 128);
  const completedFully = request.data?.completedFully === true;

  const campaignRef = db().collection("campaigns").doc(campaignId);
  const campaign = await campaignRef.get();
  if (!campaign.exists || campaign.get("status") !== "active") {
    throw new HttpsError("failed-precondition", "This ad is not currently available.");
  }
  // A scheduled campaign is only servable inside its window, if one is set.
  const now = Date.now();
  const startAt = campaign.get("startAt")?.toDate?.() as Date | undefined;
  const endAt = campaign.get("endAt")?.toDate?.() as Date | undefined;
  if ((startAt && now < startAt.getTime()) || (endAt && now > endAt.getTime())) {
    throw new HttpsError("failed-precondition", "This ad is not currently available.");
  }

  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const todayQuery = db()
    .collection("adImpressions")
    .where("uid", "==", auth.uid)
    .where("viewedAt", ">=", dayStart);
  // The count must be read inside the transaction — checked outside, two
  // concurrent calls could both pass under the daily cap.
  const impressionsToday = await db().runTransaction(async (tx) => {
    const todayCount = await tx.get(todayQuery);
    if (todayCount.size >= MAX_IMPRESSIONS_PER_DAY) {
      throw new HttpsError(
        "resource-exhausted",
        "Daily viewing limit reached. Try again tomorrow.",
      );
    }
    tx.create(db().collection("adImpressions").doc(), {
      uid: auth.uid,
      campaignId,
      advertiserName: campaign.get("advertiserName"),
      completedFully,
      viewedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    });
    tx.set(
      campaignRef,
      {
        impressionCount: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return todayCount.size;
  });
  return {
    recorded: true,
    impressionsToday: impressionsToday + 1,
    remainingToday: MAX_IMPRESSIONS_PER_DAY - impressionsToday - 1,
  };
});
