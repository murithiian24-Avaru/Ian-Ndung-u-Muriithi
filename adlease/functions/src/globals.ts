import { setGlobalOptions } from "firebase-functions/v2";

// Deploy-region pin. index.ts imports this module before re-exporting the
// function modules so global options are bound before any onCall() call is
// evaluated. The region must match the Firestore database location chosen in
// DEPLOYMENT.md §7 and the client-side region in
// lib/config/firebase_config.dart (AdLeaseFirebase.functionsRegion) and
// admin-dashboard/src/firebase.js.
export const FUNCTIONS_REGION = "africa-south1";

setGlobalOptions({ region: FUNCTIONS_REGION });
