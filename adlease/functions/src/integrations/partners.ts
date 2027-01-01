/**
 * Integration boundary: device partners (e.g. M-KOPA).
 *
 * STATUS: DISABLED — awaiting authorized partner documentation and access.
 * M-KOPA does not publish an unrestricted public API; the real transport will
 * be defined by the partner agreement. This port is the seam only.
 */

export interface DeviceListing {
  partnerSku: string;
  model: string;
  /** Marketing specs as provided by the partner (screen, memory, etc.). */
  specs: Record<string, string>;
  /** Cash price and financing terms, KES. */
  priceKes: number;
  depositKes?: number;
  dailyKes?: number;
  termDays?: number;
  availability: "in_stock" | "low_stock" | "out_of_stock" | "unknown";
  /** Partner-side timestamp of the last catalogue sync. */
  syncedAt?: number;
}

export interface DeviceCatalogue {
  /** Pull the current catalogue; implementations may need auth tokens. */
  listDevices(): Promise<DeviceListing[]>;
}

/**
 * Sync policy for whichever partner integration lands:
 *   - partner data is mirrored into `partnerCatalogue` docs by a scheduled
 *     function (never queried live by the client),
 *   - the client reads only the Firestore mirror under the existing
 *     default-deny rules + a function reader,
 *   - nothing here implies stock, pricing or financing availability to the
 *     user until the partnership is live.
 */
export class PartnerIntegrationNotEnabled extends Error {
  constructor() {
    super(
      "Device partner integration is disabled until an authorized partner " +
        "agreement and documentation are provided.",
    );
  }
}
