// Public Firebase web configuration.
// These values are NOT secrets: Firebase web config is safe to publish, and
// access is enforced by Firestore Security Rules.
// Source: Firebase project "yousef-live-hub" > Project settings > General > Your apps > Web app.

export const firebaseConfig = {
  apiKey: 'AIzaSyAibhm5iIY2UGs_mdFHiNiqxT05RDTdT2M',
  authDomain: 'yousef-live-hub.firebaseapp.com',
  projectId: 'yousef-live-hub',
  storageBucket: 'yousef-live-hub.firebasestorage.app',
  messagingSenderId: '674680368211',
  appId: '1:674680368211:web:fc03be36bb1f666363eaa6',
};

// Firebase JS SDK version loaded dynamically from gstatic (no build step).
export const FIREBASE_SDK_VERSION = '11.6.0';

// How often the home page re-reads live.json (FR-HOME-5).
export const LIVE_POLL_INTERVAL_MS = 60 * 1000;
