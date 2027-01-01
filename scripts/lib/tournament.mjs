// Shared helpers for the tournament registration form.
// Pure functions used by the browser app, the Cloudflare Worker (server-side
// validation + Discord embed) and the unit tests.

export const TOURNAMENT_LIMITS = Object.freeze({
  playerNameMin: 2,
  playerNameMax: 60,
  gameIdMin: 2,
  gameIdMax: 40,
  whatsappMinDigits: 8,
  whatsappMaxDigits: 15,
});

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

// Only real Discord webhook URLs are accepted, so a bad config value can never
// send registrations to any other host.
export function isDiscordWebhookUrl(raw) {
  if (typeof raw !== 'string') return false;
  return /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(
    raw.trim()
  );
}

// Strips the formatting people usually type in phone numbers and converts the
// international "00" prefix to "+". Local numbers stay as digits.
export function normalizeWhatsApp(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  let compact = text.replace(/[\s\-().]/g, '');
  if (compact.startsWith('00')) compact = `+${compact.slice(2)}`;
  return compact;
}

function normalizePlayerName(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim();
}

function normalizeGameId(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim();
}

// Validates the three registration fields and returns normalized values.
export function validateRegistration(raw = {}) {
  const errors = {};
  const source = raw && typeof raw === 'object' ? raw : {};

  const playerNameRaw = typeof source.playerName === 'string' ? source.playerName : '';
  const playerName = normalizePlayerName(playerNameRaw);
  if (CONTROL_CHARS.test(playerNameRaw)) {
    errors.playerName = 'اسم اللاعب فيه رموز غير مسموحة';
  } else if (!playerName) {
    errors.playerName = 'اكتب اسم اللاعب';
  } else if (playerName.length < TOURNAMENT_LIMITS.playerNameMin) {
    errors.playerName = 'اسم اللاعب قصير جدًا';
  } else if (playerName.length > TOURNAMENT_LIMITS.playerNameMax) {
    errors.playerName = `اسم اللاعب لازم يكون ${TOURNAMENT_LIMITS.playerNameMax} حرف كحد أقصى`;
  }

  const gameIdRaw = typeof source.gameId === 'string' ? source.gameId : '';
  const gameId = normalizeGameId(gameIdRaw);
  if (CONTROL_CHARS.test(gameIdRaw)) {
    errors.gameId = 'الـ ID فيه رموز غير مسموحة';
  } else if (!gameId) {
    errors.gameId = 'اكتب الـ ID بتاعك';
  } else if (gameId.length < TOURNAMENT_LIMITS.gameIdMin) {
    errors.gameId = 'الـ ID قصير جدًا';
  } else if (gameId.length > TOURNAMENT_LIMITS.gameIdMax) {
    errors.gameId = `الـ ID لازم يكون ${TOURNAMENT_LIMITS.gameIdMax} حرف كحد أقصى`;
  }

  const whatsappRaw = typeof source.whatsapp === 'string' ? source.whatsapp : '';
  const whatsapp = normalizeWhatsApp(whatsappRaw);
  const whatsappDigits = whatsapp.replace(/^\+/, '');
  if (!whatsapp) {
    errors.whatsapp = 'اكتب رقم الواتساب';
  } else if (
    CONTROL_CHARS.test(whatsappRaw) ||
    !/^\+?\d+$/.test(whatsapp) ||
    whatsappDigits.length < TOURNAMENT_LIMITS.whatsappMinDigits ||
    whatsappDigits.length > TOURNAMENT_LIMITS.whatsappMaxDigits
  ) {
    errors.whatsapp = 'رقم الواتساب مش مكتوب صح';
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    value: valid ? { playerName, gameId, whatsapp } : null,
  };
}

// Discord webhook payload (rich embed) sent when a player registers.
// Only the three form fields are included: the account email is deliberately
// never sent, so customer emails can never leak into the Discord channel.
export function buildRegistrationPayload(value) {
  const fields = [
    { name: 'اسم اللاعب', value: value.playerName, inline: false },
    { name: 'الـ ID', value: value.gameId, inline: true },
    { name: 'واتساب', value: value.whatsapp, inline: true },
  ];

  return {
    username: 'تسجيل البطولات',
    // Never allow the submitted text to ping @everyone / roles / users.
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: 'تسجيل جديد في البطولة',
        color: 0x22d3ee,
        fields,
        footer: { text: 'Yousef Live Hub • بطولة JOE' },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}
