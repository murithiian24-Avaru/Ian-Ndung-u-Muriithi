# AdLease — advertising by Avaru

AdLease is an advertisers-first advertising platform from Avaru Tech Company
Limited. Advertisers run campaigns; customers can view sponsored ads for free.
Viewing ads is voluntary and is never paid, credited or rewarded.

## Product direction (fixed)

The following features exist in the codebase but are **disabled by product
decision** (`lib/config/features.dart`, every flag `false`):

- Watch-to-earn rewards and any payment for viewing ads
- User reward balances, wallet, withdrawals, M-PESA payouts
- Device ownership credit and financing applications
- Referral rewards

They must not be re-enabled without separate product approval. All ad viewing
is unpaid by design.

## Components

```
adlease/
├── lib/                    # Flutter app (Provider, EN/SW l10n, light/dark)
│   ├── config/             # features.dart, routes.dart, firebase_config.dart
│   ├── services/           # identity_service.dart (contract),
│   │                       # firebase_identity_service.dart (prod impl),
│   │                       # ad_service.dart (Firestore campaigns + local stats)
│   └── ...
├── functions/              # Cloud Functions (TypeScript, nodejs22)
│   ├── src/index.ts        # profile + verification callables
│   ├── src/admin.ts        # admin user management + stats (admin claim)
│   ├── src/campaigns.ts    # campaign CRUD + recordAdImpression
│   ├── src/security.ts     # shared authz assertions
│   ├── test/               # node --test unit + emulator + rules tests
│   └── scripts/set-admin.mjs  # grant/revoke admin claim (project owner)
├── admin-dashboard/        # React 18 + Vite + Tailwind, Firebase-connected
├── firebase.json           # Firestore, Functions, Hosting (admin-dashboard/dist)
├── firestore.rules         # default-deny; active campaigns readable
├── firestore.indexes.json  # composite indexes for impressions/campaigns
└── android/                # applicationId com.avaru.adlease, release signing
```

## Backend

- **Auth**: Firebase Auth email/password. No passwords are stored or hashed by
  the app — the legacy SharedPreferences/SHA-256 auth was removed and its keys
  are purged on startup.
- **Profiles**: `users/{uid}` created only by the `initializeUserProfile`
  callable (verified email required, server timestamps). Clients may update
  only `fullName`, `phoneNumber`, `country`, `locale` — enforced by rules.
- **Verification**: `requestVerification` → `verificationCases` (rate-limited
  3/24h); `reviewVerification` requires a live `verificationReviewer`/`admin`
  claim + fresh MFA (only enabled when `ENABLE_VERIFICATION_REVIEW=true`).
- **Advertising**: `campaigns` docs managed by admins (`saveCampaign`);
  customers read only `status == 'active'` campaigns (rule-enforced);
  `recordAdImpression` writes server-side impressions, max 3/UTC day, creates
  **no** customer value.
- **Admin**: `admin` custom claim checked live on every admin callable
  (revocation works immediately). Grant with `functions/scripts/set-admin.mjs`.

## Development

```powershell
# App
flutter pub get
flutter analyze
flutter test

# Backend
cd functions
npm ci
npm run build                 # tsc → lib/
node --test lib/test/*.test.js   # pure unit tests
npm run test:emulator         # full suite under the Firebase emulator

# Admin dashboard
cd admin-dashboard
npm ci
npm run build                 # → dist/
```

### Emulator run

Start the app against the local emulator suite:

```
firebase emulators:start --config adlease/firebase.json --only auth,firestore,functions,hosting
flutter run --dart-define=ADLEASE_FIREBASE_EMULATOR=true
```

The dashboard uses emulators when built with `VITE_FIREBASE_EMULATOR=true`.

## Production configuration

See `DEPLOYMENT.md` for the full guide. In short:

1. Create a Firebase project; register the Android app
   `com.avaru.adlease` → download `google-services.json` (git-ignored).
2. Enable Email/Password auth; deploy functions + rules + indexes + hosting.
3. Create the upload keystore and `android/key.properties` (git-ignored).
4. Grant the first admin: `node functions/scripts/set-admin.mjs --project <id> --email <email>`.
5. `flutter build appbundle --release` produces the signed AAB.
