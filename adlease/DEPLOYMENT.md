# AdLease Deployment & Release Guide

Audience: whoever owns the Firebase project and the Google Play developer
account. Nothing here fabricates credentials — every step names where the
real value comes from.

## 1. Firebase project — action required

The machine's Firebase CLI has **no logged-in account** — project work needs
your credentials:

```bash
# once, in any terminal (opens a browser sign-in):
node adlease/functions/node_modules/firebase-tools/lib/bin/firebase.js login
# or after `npm i -g firebase-tools`: firebase login
```

Then create the production project — do **not** reuse `adlease-staging` for
production:

1. Console → Add project → name `adlease-prod` (Firebase will suffix the id
   if taken; note the real project id).
2. Upgrade the project to the **Blaze** plan (required for Cloud Functions;
   usage stays near-zero at launch scale, but Blaze requires a billing
   account — this is the one paid step, your approval needed).
3. `.firebaserc` is intentionally not committed; inside `adlease/` run
   `firebase use adlease-prod` or pass `--project` to every command.

### Inspecting adlease-staging

After login: `firebase projects:list`, then
`firebase apps:list --project adlease-staging` to see what's registered.
Keep staging for emulator/test use only — do not convert it in place.

### Android app registration

- Package name: `com.avaru.adlease` (the Play Console identity).
- Register it in the Firebase console → download `google-services.json` →
  place at `adlease/android/app/google-services.json`.
- The file is git-ignored on purpose; every build machine needs its own copy.
- No previous app id existed, so there is no migration to manage.

### Authentication

- Enable **Email/Password** sign-in.
- That is the only provider the app uses. (The dead Google button was removed
  because no Google provider is configured.)

## 2. Backend deployment

```bash
cd adlease/functions
npm ci
npm run build          # tsc → lib/
firebase deploy --only functions,firestore --project <project-id>
```

Deployed endpoints:

| Callable | Purpose | Auth required |
|---|---|---|
| initializeUserProfile | create/fetch the server-side user profile | verified email |
| requestVerification | queue a verification case (3/24h cap) | verified email + profile |
| reviewVerification | approve/reject a case | reviewer claim + fresh MFA, gated by `ENABLE_VERIFICATION_REVIEW=true` |
| recordAdImpression | record an ad view (3/UTC-day cap) | verified email + active account |
| adminListUsers / adminSetUserStatus | user management | live admin claim |
| adminListVerificationCases / adminDashboardStats | admin reporting | live admin claim |
| saveCampaign / listCampaigns | campaign management (incl. scheduling) | live admin claim |
| moderateCampaign | approve/reject pendingReview campaigns | live admin claim |
| joinWaitlist | early-access registration (deduped by email) | none — public |
| submitAdvertiserEnquiry / submitPartnerEnquiry | commercial intake (deduped by email) | none — public |
| adminListWaitlist / adminListEnquiries / adminUpdateEnquiryStatus | growth management | live admin claim |
| adminListActivity | administrative audit log (paginated) | live admin claim |

`startAdSession` and `claimReward` exist only as disabled stubs — they reject
unconditionally and must stay that way.

## 3. First administrator

```bash
cd adlease/functions
# On a machine with Application Default Credentials for the project:
node scripts/set-admin.mjs --project <project-id> --email admin@yourcompany.com
# Revoke later with: --revoke
```

The admin must sign out and back in for the claim to reach their token.

## 4. Admin dashboard hosting

```bash
cd adlease/admin-dashboard
npm ci
# Provide config via environment (never commit keys):
#   VITE_FIREBASE_API_KEY / VITE_FIREBASE_AUTH_DOMAIN /
#   VITE_FIREBASE_PROJECT_ID / VITE_FIREBASE_APP_ID
npm run build
firebase deploy --only hosting --project <project-id>
# → https://<project-id>.web.app (and .firebaseapp.com)
```

Hosting serves `admin-dashboard/dist` with an SPA rewrite and hardened
headers (nosniff, DENY frame, strict referrer policy). The legal pages ship
in the same bundle:

- `https://<project-id>.web.app/privacy.html`
- `https://<project-id>.web.app/terms.html`
- `https://<project-id>.web.app/support.html`

Avaru has no custom domain yet — the provider-supplied URL is the deployment
target.

## 5. Android release build

An upload keystore exists on this machine:

- Keystore: `C:\Users\J\.avaru\adlease-upload.keystore` (RSA-4096, alias
  `adlease-upload`, valid to 2056). **Back it up to the company secret store
  — losing it means a new Play listing.**
- `adlease/android/key.properties` (git-ignored) points at it. Copy the same
  credentials to the secret store too.
- Upload-cert SHA-256:
  `5C:44:FC:CD:82:E9:F1:F6:10:A5:91:36:06:6B:EE:50:30:2A:86:52:BC:D1:7A:CE:36:24:67:AE:97:41:D0:C3`
- Without `key.properties` the release build stays **unsigned** — it never
  falls back to the debug key.
- Enroll in Play App Signing at first AAB upload.

```bash
flutter build appbundle --release
# → build/app/outputs/bundle/release/app-release.aab (signed)
```

## 6. Google Play checklist

- App id `com.avaru.adlease`, app name AdLease, category Business.
- Store listing, screenshots, feature graphic, icon — see the marketing brief.
- Privacy policy URL is **required**: `https://<project-id>.web.app/privacy.html`
  (ships with the dashboard bundle; enable the in-app Settings entry once the
  site is deployed).
- Data Safety: app collects name, email, phone, country (account data);
  ad-view records are linked to the user. No financial features.
- Advertising declaration: the app displays advertising.
- No financial features declaration needed — no payments, payouts or credit.
- New personal developer accounts need a 14-day closed test with 12+ testers
  before production access — plan for it.

## 7. Exact production deployment sequence

Run these in order once the founder has completed `firebase login` and
approved the Blaze upgrade for `adlease-prod`:

```bash
# 1. Authenticate + select the production project (Blaze approved).
node functions/node_modules/firebase-tools/lib/bin/firebase.js login
firebase use adlease-prod            # or create it in the Console first

# 2. Enable in the Console: Authentication -> Email/Password; Firestore
#    (choose region — recommended africa-south1 for Kenya users — PERMANENT,
#    record it); Hosting.
#    The Functions deploy region is pinned to africa-south1 in three places
#    that must match the Firestore choice; if you pick a different region
#    update all three first:
#      functions/src/globals.ts (FUNCTIONS_REGION)
#      lib/config/firebase_config.dart (AdLeaseFirebase.functionsRegion)
#      admin-dashboard/src/firebase.js (getFunctions region)

# 3. Register apps in adlease-prod:
#    a) Android app com.avaru.adlease -> download google-services.json ->
#       adlease/android/app/google-services.json.
#    b) Web app "AdLease Admin" -> copy its config values (apiKey,
#       authDomain, projectId, appId) into admin-dashboard/.env.production:
#         VITE_FIREBASE_API_KEY=...
#         VITE_FIREBASE_AUTH_DOMAIN=adlease-prod.firebaseapp.com
#         VITE_FIREBASE_PROJECT_ID=adlease-prod
#         VITE_FIREBASE_APP_ID=...
#       (.env.production is git-ignored; the vite build bakes these in.)

# 4. Build + deploy backend.
cd functions && npm ci && npm run build && cd ..
cd admin-dashboard && npm ci && npm run build && cd ..
firebase deploy --only firestore,functions,hosting --project adlease-prod

# 5. Bootstrap the first admin (ADC on the operator machine).
cd functions && node scripts/set-admin.mjs --project adlease-prod --email <admin-email>
```

Post-deploy verification (all must be checked live, not assumed):

- `curl -I https://adlease-prod.web.app` -> 200 + security headers.
- `.../privacy.html`, `/terms.html`, `/support.html` -> 200.
- Dashboard sign-in with the provisioned admin -> all sections load.
- joinWaitlist + submitAdvertiserEnquiry + submitPartnerEnquiry -> records
  appear under Growth & Enquiries.
- A non-admin call to adminListUsers -> permission-denied.
- recordAdImpression for a non-active account -> failed-precondition.
- A fresh user registers, verifies email, profile initializes.
