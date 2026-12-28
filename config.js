// Public Firebase web configuration.
// These values are NOT secrets: Firebase web config is safe to publish, and
// access is enforced by Firestore Security Rules.
// Replace every placeholder with the values from:
// Firebase Console > Project settings > General > Your apps > Web app.

export const firebaseConfig = {
  apiKey: 'YOUR_FIREBASE_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.appspot.com',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_APP_ID',
};

// Firebase JS SDK version loaded dynamically from gstatic (no build step).
export const FIREBASE_SDK_VERSION = '11.6.0';

// How often the home page re-reads live.json (FR-HOME-5).
export const LIVE_POLL_INTERVAL_MS = 60 * 1000;
