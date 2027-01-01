// Built-in channels shipped with the app shell.
//
// They are merged into the displayed channel list (home + public landing) even
// when the Firestore `channels` collection does not contain them. As soon as an
// admin saves a Firestore channel with the same URL (query string/hash and
// trailing slash are ignored), that Firestore channel replaces the built-in
// one automatically, so it becomes editable and can be toggled live manually.
//
// Keep these values valid for validateChannel() (see tests/default-channels.test.mjs).
// Names are the real channel names shown on each platform:
// - TikTok @mgrim.ci9 displays "Ci9・MGRIM" (katakana middle dot U+30FB).
// - WhatsApp channel displays "Ci9٠joe and Ci9٠mogrem" (Arabic-Indic zero U+0660).

export const DEFAULT_CHANNELS = Object.freeze([
  Object.freeze({
    id: 'builtin-tiktok-mgrim-ci9',
    name: 'Ci9・MGRIM',
    platform: 'tiktok',
    url: 'https://www.tiktok.com/@mgrim.ci9',
    order: 30,
    manualLive: false,
  }),
  Object.freeze({
    id: 'builtin-whatsapp-channel',
    name: 'Ci9٠joe and Ci9٠mogrem',
    platform: 'other',
    url: 'https://whatsapp.com/channel/0029VbDIKA8CcW4gzBUFFx3B',
    order: 40,
    manualLive: false,
  }),
]);
