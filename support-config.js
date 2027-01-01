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
// - donationUrl: must be an absolute https:// link (PayPal, Ko-fi, Patreon,
//   Buy Me a Coffee, a donation page, ...). Any other value is ignored.
// - wallets: Vodafone Cash, Orange Cash, InstaPay, cash wallet, ... Each item
//   needs a label (shown to users) and a value (the number/address). Examples:
//     { id: 'vodafone-cash', label: 'فودافون كاش', value: '010xxxxxxxxx' }
//     { id: 'orange-cash', label: 'اورنج كاش', value: '012xxxxxxxxx' }
//     { id: 'instapay', label: 'إنستاباي', value: 'name@instapay' }
//
// These values are public by design (they are rendered in the browser).

export const supportConfig = Object.freeze({
  title: 'ادعم يوسف لايف هب',
  message:
    'لو التطبيق عجبك وحابب تساهم في استمراره وتطويره، تقدر تدعمنا من خلال رابط الدعم أو المحافظ الإلكترونية دي:',
  note: 'أي دعم ولو بسيط بيفرق معانا — شكرًا ليك ❤️',
  donationUrl: '',
  donationLabel: 'تبرع للتطبيق',
  wallets: [
    { id: 'cash-wallet', label: 'محفظة كاش', value: '01224400611' },
  ],
});
