# AdLease Operations & Monitoring

Day-2 runbook for the deployed backend. All commands assume
`cd adlease` and an authenticated Firebase CLI (`firebase login`).

## Logs and errors

| Need | Command / location |
|---|---|
| Function logs (live) | `firebase functions:log --project <project-id>` |
| Function logs (console) | Console → Functions → Logs (filter by function name) |
| Hosting traffic/errors | Console → Hosting → Usage; Cloud Logging `resource.type=firebase_domain` |
| Auth failures | Console → Authentication → Users (disabled/deleted state); `functions:log` for `permission-denied`/`unauthenticated` HttpsErrors |
| Campaign failures | `adminListActivity` (dashboard → Activity Log) records every `campaign_moderate`/`campaign_save`; client errors surface as `failed-precondition` in `recordAdImpression` |
| Firestore rule denials | Console → Firestore → Rules → "Rules playground" + Cloud Logging `firestore` denials |

## Rate limiting and abuse controls (current)

- `recordAdImpression`: 3 per user per UTC day, server-enforced.
- `requestVerification`: 3 per 24 h per user.
- Waitlist/enquiries: deduped by normalized email; input size-capped.
- Admin callables: live-claim check on every call (revocation is immediate).
- `startAdSession` / `claimReward`: hard-disabled stubs — never re-enable.

## App Check rollout (prepared, not enforced)

The code-side activation already ships:

- **Android app**: `firebase_app_check` activates on real backend startup —
  Play Integrity in release, debug provider in debug builds only (emulator
  mode skips it entirely). Activation fails open so pre-registration builds
  still work.
- **Admin dashboard**: activates when `VITE_RECAPTCHA_SITE_KEY` is provided
  at build time (reCAPTCHA v3 site registered to the project in the console).

Rollout sequence (do not skip steps 1–3):

1. **Register providers** — Console → App Check:
   - Android app `com.avaru.adlease` → Play Integrity (register the app's
     Play signing / upload cert SHA-256 once Play App Signing is enrolled;
     for internal testing a **debug token** can be added in the console —
     never commit or share it).
   - Web app → reCAPTCHA v3 site key → feed `VITE_RECAPTCHA_SITE_KEY` into
     the dashboard build env.
2. **Monitor, don't enforce** — App Check → Requests shows verified vs
   unverified traffic. Watch for at least one release cycle.
3. **Enforce gradually** — enable enforcement per product
   (Functions first: it gates the public intake callables). Any client
   without attestation then fails — confirm app versions in the wild all
   carry activation before enforcing.
4. **Debug tokens** — add per-device debug tokens in the console for QA
   devices during enforcement testing. Rotate/revoke when staff change;
   production debug tokens must never be committed or shared.

### Intake throttle review

The 60/min-per-lane global throttle stays as the blast-radius control even
after App Check: attestation proves a real app, not a real human, so a
compromised-but-genuine client could still submit spam within limits. 60/min
across *all* users is deliberately tight for a launch-scale intake — if
waitlist signups spike legitimately, the lane degrades to retry-later
rather than silently queueing abuse. Raise `INTAKE_LIMIT_PER_MINUTE` in
`growth.ts` only with evidence of legitimate saturation (watch
`intakeThrottle` docs + function `resource-exhausted` rates in the console).

## Budgets and alerts (recommend at project creation)

- Console → Billing → Budgets & alerts: create a budget (e.g. $10/month) with
  email alerts at 50/90/100%. Blaze is pay-as-you-go; the free Spark quotas
  still apply before billing starts.
- Expected launch-scale cost drivers: Functions invocations (2M/mo free),
  Firestore reads (50k/day free), Hosting egress (10 GB/mo free). Ads video
  egress is the only meaningful risk — host creatives on cheap object storage
  or cap sizes if traffic grows.

## Incident response

1. Backend errors: `firebase functions:log` — HttpsError codes map to the
   client-facing messages in `firebase_identity_service._functionsMessage`.
2. App-wide outage: check Firebase status dashboard, then Hosting URL, then
   functions list (`firebase functions:list`).
3. Rollback: `firebase hosting:rollback` for the dashboard; functions roll
   back by redeploying the previous commit (`git revert` + deploy).
4. Revoke an admin immediately: `node scripts/set-admin.mjs --revoke ...`.

## Maintenance

- Weekly: `npm audit` in `functions/` and `admin-dashboard/`;
  `flutter pub outdated`.
- Secrets rotation: upload-keystore passwords live only in
  `key.properties` (git-ignored) + password manager; rotate on staff change.
- Keep `adlease-staging` for emulator/staging testing; `adlease-prod` is
  production only. Never point release builds at staging.
