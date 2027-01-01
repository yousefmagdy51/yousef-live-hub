// Support / donation configuration for the app itself (public, shipped to the
// browser). Channel-level support (donation link + cash wallets for each
// channel) is configured separately per channel from the admin panel and saved
// on the channel document (`supportDonationUrl` + `supportWallets`).
//
// The values below drive the app support UI: a "ادعم التطبيق" button on the
// landing page, a support card on the home screen, a link in the shared footer,
// and a modal with the donation link and copyable wallet numbers.
//
// The app support UI stays hidden while both `donationUrl` is empty and
// `wallets` has no complete entries, so an empty config is safe to ship.
//
// - name: the owner name shown in the support card and sheet title as
//   "ادعم <name>" (e.g. "ادعم يوسف مجدي"). When the admin dashboard saves a
//   slot without a name, the first cash owner's name is used instead; if there
//   is no cash entry either, the default title below is kept.
// - donationUrl: must be an absolute https:// link (PayPal, Ko-fi, Patreon,
//   Buy Me a Coffee, a donation page, ...). Any other value is ignored.
// - wallets: cash / mobile wallet entries. Each item needs a label (the
//   number owner's name, shown to users) and a value (the number/address).
//   The admin dashboard's "دعم التطبيق" form edits these at runtime and saves
//   them to Firestore `appSettings/support`, overriding this file. The extra
//   (second) support card is edited separately and saved to `appSettings/support-2`;
//   it starts empty, so this file only drives the primary card. Examples:
//     { id: 'vodafone-cash', label: 'يوسف مجدي', value: '010xxxxxxxxx' }
//     { id: 'orange-cash', label: 'محمد أحمد', value: '012xxxxxxxxx' }
//
// These values are public by design (they are rendered in the browser).

export const supportConfig = Object.freeze({
  name: 'يوسف مجدي',
  title: 'ادعم يوسف لايف هب',
  message:
    'لو التطبيق عجبك وحابب تساهم في استمراره وتطويره، تقدر تدعمنا من خلال رابط الدعم أو المحافظ الإلكترونية دي:',
  note: 'أي دعم ولو بسيط بيفرق معانا — شكرًا ليك ❤️',
  donationUrl: '',
  donationLabel: 'تبرع للتطبيق',
  wallets: [
    { id: 'cash-wallet', label: 'يوسف مجدي', value: '01224400611' },
  ],
});
