# Tomorrow's Integration Checklist

Status: boundaries prepared, nothing activated. Code seams live in
`functions/src/integrations/` (`payments.ts`, `partners.ts`, `ads.ts`).

## A. M-PESA (Safaricom Daraja)

Needed from founder / Safaricom:
- [ ] Daraja developer account + app (sandbox first)
- [ ] `consumerKey`, `consumerSecret`, `shortcode`, `passkey` — store as
      Functions secrets (`firebase functions:secrets:set`), never in git
- [ ] Registered callback URL: `https://<region>-<project>.cloudfunctions.net/mpesaCallback`

Build steps (against the `PaymentsGateway` port):
- [ ] Implement Daraja OAuth token fetch + STK Push
- [ ] `mpesaCallback` HTTPS function: verify, dedupe on `checkoutRequestId`,
      write to a `payments` ledger collection (server-only rules)
- [ ] Idempotency: `reference` key on initiation, `checkoutRequestId` on callback
- [ ] Reconciliation report callable for admins
- [ ] Sandbox end-to-end test, then production authorization
- [ ] **Founder approval before any live transaction**

## B. M-KOPA / device partners

Needed:
- [ ] Authorized partner documentation/access (assume no public API)
- [ ] Agreed transport: API, scheduled export, or admin-managed catalogue

Build steps (against `DeviceCatalogue`):
- [ ] Scheduled function mirrors partner catalogue into `partnerCatalogue`
      (server-only; app reads via a function reader under existing rules)
- [ ] Admin product-management page in dashboard
- [ ] No stock/pricing/financing claims in-app until partnership is live

## C. Advertising supply

Already working end-to-end: saveCampaign → pendingReview → moderateCampaign →
schedule-gated serving → recordAdImpression (non-incentivized, 3/day cap).

When ad assets/providers arrive:
- [ ] Creatives enter as `pendingReview` via `saveCampaign` or a future
      `AdProvider.listCandidates()` implementation
- [ ] Every third-party creative passes `moderateCampaign` — no bypass path
- [ ] Creative hosting: Firebase Storage or approved CDN, then `mediaUrl`
- [ ] Advertiser reporting: extend `adminListEnquiries`/campaign stats —
      impressions already counted server-side per campaign
- [ ] **Rewarded ads stay disabled** — `startAdSession`/`claimReward` must
      keep throwing `failed-precondition`
