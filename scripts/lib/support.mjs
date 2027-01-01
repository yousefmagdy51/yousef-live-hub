// Support / donation helpers shared by the app, the admin channel form and
// the Node tests. Runs in the browser (app.js) and in Node, so it must stay
// dependency-free apart from the shared validation helpers.
//
// Support data comes from:
// 1. Static app-wide fallback configured in support-config.js (normalizeSupportConfig).
// 2. Primary app-wide support saved in Firestore `appSettings/support` from the
//    admin dashboard (validateAppSupport); it overrides the static fallback when present.
// 3. Optional extra app-wide support saved in `appSettings/support-2` using the
//    same validation; it starts empty and is hidden until filled.
//    Both app-wide docs store an optional `name` (slot/owner name) used for the
//    card and sheet title ("ادعم <name>"); when absent the app falls back to
//    the first cash wallet owner's name.
// 4. Per-channel support stored on each channel as optional `supportDonationUrl`
//    and `supportWallets` fields (validateChannelSupport + getChannelSupportView).

import { isSafeHttpsUrl } from './validate.mjs';

export const SUPPORT_LIMITS = Object.freeze({
  titleMax: 120,
  messageMax: 400,
  noteMax: 400,
  nameMax: 60,
  labelMax: 60,
  valueMax: 80,
  walletsMax: 12,
});

export const SUPPORT_DEFAULTS = Object.freeze({
  name: '',
  title: 'ادعم يوسف لايف هب',
  message:
    'لو التطبيق عجبك وحابب تساهم في استمراره وتطويره، تقدر تدعمنا من خلال رابط الدعم أو المحافظ الإلكترونية دي:',
  donationLabel: 'تبرع للتطبيق',
});

export const CHANNEL_SUPPORT_TEXT = Object.freeze({
  message:
    'لو القناة عجبتك وحابب تدعمها، تقدر تدعمها من خلال رابط الدعم أو المحافظ الإلكترونية دي:',
  donationLabel: 'تبرع للقناة',
});

export const APP_SUPPORT_ERRORS = Object.freeze({
  nameMax: `اسم الخانة لازم يكون ${SUPPORT_LIMITS.nameMax} حرف على الأكثر`,
  donationUrl: 'رابط الدعم لازم يبدأ بـ https:// ويكون صحيح',
  walletMissing: 'اكتب اسم صاحب الرقم والرقم مع بعض، أو امسح الصف',
  walletLabelMax: `اسم صاحب الرقم لازم يكون ${SUPPORT_LIMITS.labelMax} حرف على الأكثر`,
  walletValueMax: `رقم الكاش لازم يكون ${SUPPORT_LIMITS.valueMax} حرف على الأكثر`,
  walletsMax: `أقصى عدد أرقام ${SUPPORT_LIMITS.walletsMax}`,
});

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

function cleanId(value, fallback) {
  const cleaned = cleanText(value, 40)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

/**
 * Turn raw support configuration into safe, display-ready data.
 * - donationUrl is kept only when it is a safe absolute https URL.
 * - wallets are kept only when both label and value are non-empty strings;
 *   duplicate ids are made unique so copy buttons can target each row.
 * Empty/invalid entries are dropped instead of rendered.
 */
export function normalizeSupportConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const name = cleanText(source.name, SUPPORT_LIMITS.nameMax);
  const title = name
    ? `ادعم ${name}`
    : cleanText(source.title, SUPPORT_LIMITS.titleMax) || SUPPORT_DEFAULTS.title;
  const message =
    cleanText(source.message, SUPPORT_LIMITS.messageMax) || SUPPORT_DEFAULTS.message;
  const note = cleanText(source.note, SUPPORT_LIMITS.noteMax);
  const donationLabel =
    cleanText(source.donationLabel, SUPPORT_LIMITS.labelMax) || SUPPORT_DEFAULTS.donationLabel;
  const donationUrl = isSafeHttpsUrl(source.donationUrl) ? source.donationUrl.trim() : '';

  const wallets = [];
  const seenIds = new Set();
  if (Array.isArray(source.wallets)) {
    for (const item of source.wallets) {
      if (!item || typeof item !== 'object') continue;
      const label = cleanText(item.label, SUPPORT_LIMITS.labelMax);
      const value = cleanText(item.value, SUPPORT_LIMITS.valueMax);
      if (!label || !value) continue;
      const baseId = cleanId(item.id, `wallet-${wallets.length + 1}`);
      let id = baseId;
      let suffix = 2;
      while (seenIds.has(id)) {
        id = `${baseId}-${suffix}`;
        suffix += 1;
      }
      seenIds.add(id);
      wallets.push({ id, label, value });
      if (wallets.length >= SUPPORT_LIMITS.walletsMax) break;
    }
  }

  return {
    name,
    title,
    message,
    note,
    donationLabel,
    donationUrl,
    wallets,
    hasContent: Boolean(donationUrl || wallets.length > 0),
  };
}

/**
 * Display data for the generic app-wide support sheet (landing "ادعم التطبيق"
 * button and footer link):
 * - When only one slot has content, that slot's own sheet is reused as-is so
 *   its owner title and donation label stay unchanged.
 * - When both slots have content, one overview sheet is built with the base
 *   app title/message/note, a donate link for every configured donation URL
 *   (primary first, then secondary — labelled with its slot name when both
 *   buttons would otherwise share the same label) and all cash wallets from
 *   both slots (ids prefixed so copy buttons stay unique).
 */
export function buildAppSupportOverview(primary, secondary, baseConfig = {}) {
  const slots = [normalizeSupportConfig(primary), normalizeSupportConfig(secondary)];
  const active = slots.filter((slot) => slot.hasContent);
  if (active.length === 0) return normalizeSupportConfig({});
  if (active.length === 1) return active[0];

  const [primarySlot, secondarySlot] = slots;
  const base = normalizeSupportConfig({ ...baseConfig, name: '' });
  const donateLinks = [];
  if (primarySlot.donationUrl) {
    donateLinks.push({
      label: primarySlot.donationLabel,
      url: primarySlot.donationUrl,
    });
  }
  if (secondarySlot.donationUrl) {
    const sameLabel =
      Boolean(primarySlot.donationUrl) &&
      secondarySlot.donationLabel === primarySlot.donationLabel;
    const secondaryName =
      secondarySlot.name || (secondarySlot.wallets[0] ? secondarySlot.wallets[0].label : '');
    donateLinks.push({
      label: sameLabel && secondaryName
        ? `تبرع لـ ${secondaryName}`
        : secondarySlot.donationLabel,
      url: secondarySlot.donationUrl,
    });
  }
  const wallets = [
    ...primarySlot.wallets.map((wallet) => ({
      id: `primary-${wallet.id}`,
      label: wallet.label,
      value: wallet.value,
    })),
    ...secondarySlot.wallets.map((wallet) => ({
      id: `secondary-${wallet.id}`,
      label: wallet.label,
      value: wallet.value,
    })),
  ];
  const firstLink = donateLinks[0];
  return {
    name: '',
    title: base.title,
    message: base.message,
    note: base.note,
    donationLabel: firstLink ? firstLink.label : base.donationLabel,
    donationUrl: firstLink ? firstLink.url : '',
    wallets,
    donateLinks,
    hasContent: donateLinks.length > 0 || wallets.length > 0,
  };
}

function validateWalletRows(rawWallets, messages) {
  const wallets = [];
  let walletError = '';
  if (Array.isArray(rawWallets)) {
    for (const item of rawWallets) {
      if (!item || typeof item !== 'object') continue;
      const label = typeof item.label === 'string' ? item.label.trim() : '';
      const walletValue = typeof item.value === 'string' ? item.value.trim() : '';
      if (!label && !walletValue) continue;
      if (!label || !walletValue) {
        walletError = walletError || messages.missing;
        continue;
      }
      if (label.length > SUPPORT_LIMITS.labelMax) {
        walletError = walletError || messages.labelMax;
        continue;
      }
      if (walletValue.length > SUPPORT_LIMITS.valueMax) {
        walletError = walletError || messages.valueMax;
        continue;
      }
      if (wallets.length >= SUPPORT_LIMITS.walletsMax) {
        walletError = walletError || messages.tooMany;
        break;
      }
      wallets.push({ label, value: walletValue });
    }
  }
  return { wallets, walletError };
}

/**
 * Validate the app-wide support fields entered in the admin dashboard.
 * Both the donation link and the cash entries are optional; submitting them
 * empty is valid so support can be hidden again. Returns { valid, errors, value }
 * where `value` is always `{ donationUrl, wallets }` ready to save.
 */
export function validateAppSupport(input) {
  const source = input && typeof input === 'object' ? input : {};
  const errors = {};
  const value = { name: '', donationUrl: '', wallets: [] };

  const rawName = typeof source.name === 'string' ? source.name.trim() : '';
  if (rawName.length > SUPPORT_LIMITS.nameMax) {
    errors.name = APP_SUPPORT_ERRORS.nameMax;
  } else {
    value.name = rawName;
  }

  const rawUrl = typeof source.donationUrl === 'string' ? source.donationUrl.trim() : '';
  if (rawUrl) {
    if (isSafeHttpsUrl(rawUrl)) {
      value.donationUrl = rawUrl;
    } else {
      errors.donationUrl = APP_SUPPORT_ERRORS.donationUrl;
    }
  }

  const { wallets, walletError } = validateWalletRows(source.wallets, {
    missing: APP_SUPPORT_ERRORS.walletMissing,
    labelMax: APP_SUPPORT_ERRORS.walletLabelMax,
    valueMax: APP_SUPPORT_ERRORS.walletValueMax,
    tooMany: APP_SUPPORT_ERRORS.walletsMax,
  });
  if (walletError) errors.wallets = walletError;
  value.wallets = wallets;

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    value,
  };
}

/**
 * Validate the optional support fields entered in the admin channel form.
 * Returns { valid, errors, value } where `value` contains only the fields that
 * should be saved on the channel document (omitted keys are deleted on update).
 * Empty rows are ignored; a half-filled row or an unsafe URL is an error.
 */
export function validateChannelSupport(input) {
  const source = input && typeof input === 'object' ? input : {};
  const errors = {};
  const value = {};

  const rawUrl = typeof source.donationUrl === 'string' ? source.donationUrl.trim() : '';
  if (rawUrl) {
    if (isSafeHttpsUrl(rawUrl)) {
      value.supportDonationUrl = rawUrl;
    } else {
      errors.supportDonationUrl = 'رابط الدعم لازم يبدأ بـ https:// ويكون صحيح';
    }
  }

  const { wallets, walletError } = validateWalletRows(source.wallets, {
    missing: 'اكتب اسم المحفظة والرقم مع بعض، أو امسح الصف',
    labelMax: `اسم المحفظة لازم يكون ${SUPPORT_LIMITS.labelMax} حرف على الأكثر`,
    valueMax: `رقم المحفظة لازم يكون ${SUPPORT_LIMITS.valueMax} حرف على الأكثر`,
    tooMany: `أقصى عدد محافظ ${SUPPORT_LIMITS.walletsMax}`,
  });
  if (walletError) errors.supportWallets = walletError;
  if (wallets.length > 0) value.supportWallets = wallets;

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    value,
  };
}

/**
 * Display-ready support data for one channel (built-in or Firestore), using the
 * optional `supportDonationUrl` and `supportWallets` fields. Channels without
 * valid support entries return `{ hasContent: false }` so no support UI shows.
 */
export function getChannelSupportView(channel) {
  const source = channel && typeof channel === 'object' ? channel : {};
  const name = cleanText(source.name, 60) || 'القناة';
  return normalizeSupportConfig({
    title: `ادعم ${name}`,
    message: CHANNEL_SUPPORT_TEXT.message,
    donationLabel: CHANNEL_SUPPORT_TEXT.donationLabel,
    donationUrl: source.supportDonationUrl,
    wallets: source.supportWallets,
  });
}
