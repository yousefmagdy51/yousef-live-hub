// Validation helpers shared by the admin UI (browser) and the Node scripts.
// This module is intentionally dependency-free so it runs in both environments.
// User-facing messages are kept in Arabic.

export const PASSWORD_MIN_LENGTH = 8;

export const PLATFORMS = Object.freeze([
  'youtube',
  'twitch',
  'kick',
  'tiktok',
  'facebook',
  'instagram',
  'other',
]);

export const PLATFORM_LABELS = Object.freeze({
  youtube: 'YouTube',
  twitch: 'Twitch',
  kick: 'Kick',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  instagram: 'Instagram',
  other: 'أخرى',
});

// Root domains accepted for each platform. Subdomains are allowed as well.
const PLATFORM_DOMAINS = Object.freeze({
  youtube: ['youtube.com', 'youtu.be'],
  twitch: ['twitch.tv'],
  kick: ['kick.com'],
  tiktok: ['tiktok.com'],
  facebook: ['facebook.com', 'fb.com', 'fb.watch'],
  instagram: ['instagram.com'],
  other: [],
});

export const CHANNEL_LIMITS = Object.freeze({
  nameMin: 1,
  nameMax: 60,
  orderMin: 0,
  orderMax: 999,
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Optional platform identifiers and their validation rules (section 7.1).
const OPTIONAL_FIELD_RULES = Object.freeze([
  {
    key: 'youtubeChannelId',
    pattern: /^UC[A-Za-z0-9_-]{22}$/,
    message: 'معرف قناة YouTube لازم يبدأ بـ UC ويكون 24 حرف بالظبط',
  },
  {
    key: 'twitchLogin',
    pattern: /^[a-z0-9_]{3,25}$/,
    message: 'اسم Twitch لازم يكون من 3 لـ 25 حرف إنجليزي صغير أو رقم أو _',
  },
  {
    key: 'kickSlug',
    pattern: /^[a-z0-9_-]{2,50}$/,
    message: 'معرف Kick لازم يكون من 2 لـ 50 حرف إنجليزي صغير أو رقم أو - أو _',
  },
]);

export const OPTIONAL_CHANNEL_FIELDS = Object.freeze(
  OPTIONAL_FIELD_RULES.map((rule) => rule.key)
);

/**
 * Return true when the value is an absolute https URL with a host and no
 * embedded credentials. This is the last line of defence before any URL is
 * rendered as a clickable link.
 */
export function isSafeHttpsUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed.startsWith('https://')) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.length > 0 &&
      parsed.username === '' &&
      parsed.password === ''
    );
  } catch {
    return false;
  }
}

export function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_PATTERN.test(value.trim());
}

export function isHostnameForPlatform(hostname, platform) {
  const allowed = PLATFORM_DOMAINS[platform];
  if (!allowed) return false;
  const host = String(hostname || '').toLowerCase();
  return allowed.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/**
 * Validate a channel payload coming from the admin form.
 * Returns { valid, errors, value }. `errors` is keyed by field name and
 * `value` contains the trimmed, normalized fields ready to be saved.
 */
export function validateChannel(input) {
  const source = input && typeof input === 'object' ? input : {};
  const errors = {};
  const value = {};

  // Name: required string, 1-60 characters after trimming.
  const name = typeof source.name === 'string' ? source.name.trim() : '';
  if (name.length === 0) {
    errors.name = 'اكتب اسم القناة';
  } else if (name.length < CHANNEL_LIMITS.nameMin || name.length > CHANNEL_LIMITS.nameMax) {
    errors.name = 'اسم القناة لازم يكون 60 حرف على الأكثر';
  } else {
    value.name = name;
  }

  // Platform: required, must be one of the allowed platforms.
  const platform = typeof source.platform === 'string' ? source.platform.trim() : '';
  if (!PLATFORMS.includes(platform)) {
    errors.platform = 'اختار منصة من القائمة';
  } else {
    value.platform = platform;
  }

  // URL: required, https only, and must belong to the chosen platform.
  const rawUrl = typeof source.url === 'string' ? source.url.trim() : '';
  if (rawUrl.length === 0) {
    errors.url = 'اكتب رابط القناة';
  } else if (!rawUrl.startsWith('https://')) {
    errors.url = 'الرابط لازم يبدأ بـ https://';
  } else if (!isSafeHttpsUrl(rawUrl)) {
    errors.url = 'الرابط مش صحيح';
  } else if (value.platform && value.platform !== 'other') {
    const host = new URL(rawUrl).hostname;
    if (!isHostnameForPlatform(host, value.platform)) {
      errors.url = 'الرابط لازم يكون من دومين المنصة المختارة';
    } else {
      value.url = rawUrl;
    }
  } else if (value.platform === 'other') {
    value.url = rawUrl;
  }

  // Optional identifiers: accepted when provided, omitted when empty.
  for (const rule of OPTIONAL_FIELD_RULES) {
    const raw = source[rule.key];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== 'string') {
      errors[rule.key] = rule.message;
      continue;
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0) continue;
    if (!rule.pattern.test(trimmed)) {
      errors[rule.key] = rule.message;
    } else {
      value[rule.key] = trimmed;
    }
  }

  // Order: integer from 0 to 999.
  const order = source.order;
  if (
    typeof order !== 'number' ||
    !Number.isInteger(order) ||
    order < CHANNEL_LIMITS.orderMin ||
    order > CHANNEL_LIMITS.orderMax
  ) {
    errors.order = 'الترتيب لازم يكون رقم صحيح من 0 لـ 999';
  } else {
    value.order = order;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    value,
  };
}
