/**
 * Integration boundary: external advertising providers / networks.
 *
 * STATUS: DISABLED — first-party campaigns already work end-to-end
 * (saveCampaign → review → recordAdImpression). This port exists for the
 * future case where approved third-party ad supply is added.
 *
 * Hard rule: nothing returned by this port may bypass `moderateCampaign`.
 * Third-party creatives enter the same pendingReview → approve/reject →
 * schedule-gated pipeline as first-party campaigns, and every impression is
 * still recorded through `recordAdImpression` (rate-limited, non-incentivized).
 */

export interface ExternalCreative {
  provider: string;
  externalId: string;
  mediaUrl: string;
  thumbnailUrl?: string;
  clickThroughUrl?: string;
  durationSeconds: number;
}

export interface AdProvider {
  /** Fetch pending creatives for moderation review. */
  listCandidates(): Promise<ExternalCreative[]>;
}

export class AdProviderNotEnabled extends Error {
  constructor() {
    super(
      "Third-party ad supply is disabled until an approved provider " +
        "integration is authorized.",
    );
  }
}
