// Discord live-announcement helpers used by the scheduled checker.
// Server-side only: the bot token comes from environment variables / GitHub
// Secrets and must never be bundled into the browser app.

import { isSafeHttpsUrl, PLATFORM_LABELS } from './validate.mjs';

export const DISCORD_API_BASE = 'https://discord.com/api/v10';

// Discord snowflakes (channel IDs, role IDs) are 17-20 digit numbers.
const DISCORD_ID_PATTERN = /^\d{17,20}$/;

// Printable ASCII without spaces/newlines: keeps a malformed token from
// injecting extra headers while accepting every real Discord bot token.
const DISCORD_TOKEN_PATTERN = /^[\x21-\x7e]+$/;

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export function isDiscordId(value) {
  return typeof value === 'string' && DISCORD_ID_PATTERN.test(value.trim());
}

export function normalizeDiscordToken(value) {
  if (typeof value !== 'string') return '';
  const token = value.trim();
  return DISCORD_TOKEN_PATTERN.test(token) ? token : '';
}

// Human-readable platform name for the announcement embed. Channels stored as
// "other" get Discord/WhatsApp labels from their URL/name, matching the app.
export function livePlatformLabel(channel, fallbackPlatform) {
  const platform =
    typeof fallbackPlatform === 'string' && fallbackPlatform.trim()
      ? fallbackPlatform.trim().toLowerCase()
      : typeof channel?.platform === 'string'
        ? channel.platform.trim().toLowerCase()
        : '';
  if (platform && platform !== 'other' && PLATFORM_LABELS[platform]) {
    return PLATFORM_LABELS[platform];
  }
  const hint = `${channel?.url || ''} ${channel?.name || ''}`.toLowerCase();
  if (hint.includes('discord')) return 'Discord';
  if (hint.includes('whatsapp') || hint.includes('wa.me') || hint.includes('واتساب')) {
    return 'WhatsApp';
  }
  return PLATFORM_LABELS.other;
}

function cleanChannelName(channel) {
  const raw = typeof channel?.name === 'string' ? channel.name : '';
  const cleaned = raw.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, 60) : 'قناة';
}

/**
 * Build the Discord message payload for a channel that just went live.
 * Mentions are opt-in: without a valid role ID the payload can never ping
 * anyone (allowed_mentions.parse is always empty).
 */
export function buildLiveMessage({ channel, url, platform, roleId, timestamp } = {}) {
  const name = cleanChannelName(channel);
  const platformLabel = livePlatformLabel(channel, platform);
  const link = isSafeHttpsUrl(url)
    ? url.trim()
    : isSafeHttpsUrl(channel?.url)
      ? channel.url.trim()
      : '';

  const description = [
    `القناة **${name}** بدأت بث مباشر على **${platformLabel}**.`,
    'ادخل اتفرج علينا دلوقتي!',
  ];
  if (link) description.push('', `[▶️ اتفرج دلوقتي](${link})`);

  const embed = {
    title: `🔴 ${name} طالع لايف دلوقتي!`,
    description: description.join('\n'),
    color: 0xef4444,
    fields: [
      { name: 'المنصة', value: platformLabel, inline: true },
      { name: 'الحالة', value: '🔴 مباشر الآن', inline: true },
    ],
    footer: { text: 'Yousef Live Hub' },
    timestamp: (timestamp instanceof Date ? timestamp : new Date()).toISOString(),
  };
  if (link) embed.url = link;

  const payload = {
    embeds: [embed],
    // Channel names come from admin data; never let them ping @everyone.
    allowed_mentions: { parse: [] },
  };
  if (isDiscordId(roleId)) {
    const id = roleId.trim();
    payload.content = `<@&${id}>`;
    payload.allowed_mentions = { parse: [], roles: [id] };
  }
  return payload;
}

/**
 * Send a message with a Discord bot (Rex). Returns { ok, code? } where code is
 * a safe short string that never contains the token or the request URL.
 */
export async function sendDiscordMessage({ token, channelId, payload, fetchImpl = fetch } = {}) {
  const cleanToken = normalizeDiscordToken(token);
  if (!cleanToken) return { ok: false, code: 'missing_token' };
  if (!isDiscordId(channelId)) return { ok: false, code: 'invalid_channel_id' };

  let response;
  try {
    response = await fetchImpl(
      `${DISCORD_API_BASE}/channels/${channelId.trim()}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bot ${cleanToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );
  } catch {
    // Do not forward the original error: request headers carry the bot token.
    return { ok: false, code: 'network_error' };
  }
  if (!response || typeof response.status !== 'number') {
    return { ok: false, code: 'invalid_response' };
  }
  if (!response.ok) return { ok: false, code: `http_${response.status}` };
  return { ok: true };
}
