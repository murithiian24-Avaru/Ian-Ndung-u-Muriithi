# AdLease — Google Play Listing Package

Everything below is grounded in the actual implementation. Nothing asserts a
feature that does not exist.

## Identity

| Field | Value |
|---|---|
| App name | AdLease |
| Package name | com.avaru.adlease |
| Version | 1.0.0 (versionCode 1) |
| Category | Business |
| Tags | advertising, marketing, business |
| Developer | Avaru Tech Company Limited |

## Short description (80 chars)

```
View sponsored ads from Avaru's advertisers. Free, optional, no payouts.
```

## Full description

```
AdLease is Avaru Tech's advertising platform for Android.

Discover sponsored campaigns from verified advertisers in one place. Watch
ad content you choose, on your schedule — viewing is always free and
voluntary.

WHAT ADLEASE DOES
• Shows sponsored advertising campaigns curated by Avaru
• Lets you watch ads at your own pace, up to a few per day
• Keeps a history of ads you have viewed on your device
• Offers optional account verification for a trusted badge

WHAT ADLEASE DOES NOT DO
• No payments, payouts, withdrawals or financial rewards of any kind
• No earning promises — watching ads never earns you money
• No third-party ad networks tracking you across other apps

PRIVACY-FIRST
Your data stays between you and Avaru: account details and view records,
stored securely on Google Firebase with server-side access controls.
Advertisers only ever see aggregate campaign statistics — never your name
or contact details.

AdLease is operated by Avaru Tech Company Limited.
```

## Graphics

| Asset | Status | Location |
|---|---|---|
| App icon | Ready | android/app/src/main/res/mipmap-*/ic_launcher.png (Avaru master) |
| Feature graphic (1024×500) | Ready | play-store/feature-graphic.png |
| Screenshots | Ready | build/screenshots/*.png (11 real renders: home, settings, profile, splash — light/dark, small/large screens, Kiswahili not captured) |

## Content rating questionnaire answers

- Violence, sexual content, profanity, drugs, gambling: **None**
- User-generated content / social features: **No**
- Expected rating: **Everyone**

## Data Safety section

| Question | Answer | Basis |
|---|---|---|
| Collects data? | Yes | Account + view records below |
| Data shared with third parties? | No | Advertisers get aggregate stats only |
| Data encrypted in transit? | Yes | HTTPS only; `usesCleartextTraffic="false"` |
| Data can be deleted on request? | Yes | Support channel → account deletion |
| **Personal info collected** | Name, Email, Phone number | Registration/profile fields |
| **App activity collected** | Other user-generated content (ad view records) | `recordAdImpression` — linked to user |
| Location | Not collected | No location permission |
| Financial info | Not collected | No payment features |
| Files, photos, camera, contacts, mic | Not collected | No such permissions/dependencies |
| Device/other IDs | Not collected | device_info_plus removed; `deviceId` field is legacy (empty by default) |

## Declarations

- **Advertising**: App contains advertising — self-managed campaigns only,
  no third-party ad SDK.
- **Financial features**: None — answer "no features" (no payments,
  purchases, insurance, banking, crypto).
- **App access**: Registration is free — provide a demo/reviewer account
  (email + password) in the Play Console "App access" field, plus these
  instructions: "Sign in with the provided account. Protected features are
  reachable from Home, Ads and Profile tabs. The early-access waitlist is on
  the welcome screen and under Profile; advertiser/partner enquiry forms are
  under Profile."
- **News apps**: No. **COVID apps**: No.
- **Target audience**: Adults 18+ (business product; not directed at
  children).
- **Privacy policy URL**: `https://<firebase-project>.web.app/privacy.html`
  (deployed with the dashboard; fill in the real project id once created).

## App access — reviewer instructions

Create one real account through Firebase console (email/password, mark
verified) for the reviewer, e.g. `playreview@…`. Give the console that
credential. All reviewer-visible flows work without admin rights.

## Testing requirement

A new **personal** developer account requires a closed test with ≥12 testers
opted in for 14 consecutive days before production access. Confirm the
account type in Play Console — organizational accounts are exempt.
Recruit the 12 testers (staff/family) and plan the 14-day window.

## Release artifacts

- Signed AAB: `adlease/build/app/outputs/bundle/release/app-release.aab`
  (SHA-256 cert: `5C:44:FC:CD:82:E9:F1:F6:10:A5:91:36:06:6B:EE:50:30:2A:86:52:BC:D1:7A:CE:36:24:67:AE:97:41:D0:C3`)
- Enroll in Play App Signing at first upload — keep
  `C:\Users\J\.avaru\adlease-upload.keystore` + `android/key.properties`
  backed up in the company secret store. Losing the upload key means a new
  listing.
