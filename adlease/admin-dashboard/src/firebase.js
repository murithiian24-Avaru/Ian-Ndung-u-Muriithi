import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions'
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore'
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check'

// Configuration comes from build-time environment variables — no credentials
// are committed. For local development create admin-dashboard/.env.local:
//   VITE_FIREBASE_API_KEY=...
//   VITE_FIREBASE_AUTH_DOMAIN=<project>.firebaseapp.com
//   VITE_FIREBASE_PROJECT_ID=<project>
//   VITE_FIREBASE_APP_ID=...
// For the emulator suite instead:
//   VITE_FIREBASE_EMULATOR=true
//   VITE_FIREBASE_PROJECT_ID=demo-adlease
// App Check (reCAPTCHA v3 site key from the Firebase console; enabling
// enforcement is a separate console decision — see OPERATIONS.md):
//   VITE_RECAPTCHA_SITE_KEY=...
const useEmulator = import.meta.env.VITE_FIREBASE_EMULATOR === 'true'

const app = initializeApp(
  useEmulator
    ? {
        apiKey: 'demo-api-key',
        authDomain: 'localhost',
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-adlease',
        appId: 'demo-app-id',
      }
    : {
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
        authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
        appId: import.meta.env.VITE_FIREBASE_APP_ID,
      }
)

// App Check activates only when a real site key is supplied — builds without
// one still work until enforcement is turned on in the console.
if (!useEmulator && import.meta.env.VITE_RECAPTCHA_SITE_KEY) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(import.meta.env.VITE_RECAPTCHA_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    })
  } catch {
    // Non-fatal: an unattested dashboard degrades gracefully until enforcement.
  }
}

export const auth = getAuth(app)
// Region must match FUNCTIONS_REGION in functions/src/globals.ts and
// AdLeaseFirebase.functionsRegion in lib/config/firebase_config.dart —
// callable invocations fail if the client targets a different region.
export const functions = getFunctions(app, 'africa-south1')
export const db = getFirestore(app)

export const isConfigured = useEmulator || Boolean(import.meta.env.VITE_FIREBASE_API_KEY)

if (useEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}
