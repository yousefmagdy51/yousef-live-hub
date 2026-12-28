// Effective live-state calculation (FR-LIVE-RULE, section 5.3).
// Shared by the browser UI and the Node tests; no Node-specific imports.

import { isSafeHttpsUrl } from './validate.mjs';

// live.json data is considered fresh for 15 minutes after updatedAt.
export const LIVE_TTL_MS = 15 * 60 * 1000;

function toMillis(now) {
  const ms = now instanceof Date ? now.getTime() : Number(now);
  return Number.isFinite(ms) ? ms : Date.now();
}

/**
 * A live.json object is fresh when updatedAt is a valid ISO timestamp and it
 * is not older than 15 minutes. Missing or invalid data is never fresh.
 */
export function isLiveDataFresh(liveData, now = Date.now()) {
  if (!liveData || typeof liveData !== 'object') return false;
  const updatedAt = liveData.updatedAt;
  if (typeof updatedAt !== 'string' || updatedAt.trim() === '') return false;
  const updatedMs = Date.parse(updatedAt);
  if (!Number.isFinite(updatedMs)) return false;
  // Older than 15 minutes means stale; exactly 15 minutes is still accepted.
  return toMillis(now) - updatedMs <= LIVE_TTL_MS;
}

/**
 * Auto live state for one channel.
 * autoLive = live.json.channels[id].live === true AND live.json is fresh.
 * The auto live URL is only exposed when it is a safe https URL.
 */
export function getAutoState(channelId, liveData, now = Date.now()) {
  const fresh = isLiveDataFresh(liveData, now);
  if (!fresh || typeof channelId !== 'string' || channelId === '') {
    return { autoLive: false, autoUrl: null, fresh };
  }
  const channels = liveData.channels;
  if (!channels || typeof channels !== 'object' || Array.isArray(channels)) {
    return { autoLive: false, autoUrl: null, fresh };
  }
  if (!Object.prototype.hasOwnProperty.call(channels, channelId)) {
    return { autoLive: false, autoUrl: null, fresh };
  }
  const entry = channels[channelId];
  if (!entry || typeof entry !== 'object' || entry.live !== true) {
    return { autoLive: false, autoUrl: null, fresh };
  }
  const autoUrl = isSafeHttpsUrl(entry.url) ? entry.url.trim() : null;
  return { autoLive: true, autoUrl, fresh };
}

/**
 * Effective state for a single channel.
 * - effectiveLive = manualLive || autoLive
 * - Link: when the channel is live and the auto check provided a live URL,
 *   that URL is used; otherwise the channel's own URL is used.
 */
export function getEffectiveState(channel, liveData, now = Date.now()) {
  const manualLive = channel?.manualLive === true;
  const auto = getAutoState(channel?.id, liveData, now);
  const effectiveLive = manualLive || auto.autoLive;
  const channelUrl = isSafeHttpsUrl(channel?.url) ? channel.url.trim() : null;
  const liveUrl = auto.autoLive && auto.autoUrl ? auto.autoUrl : channelUrl;
  return {
    manualLive,
    autoLive: auto.autoLive,
    effectiveLive,
    autoUrl: auto.autoUrl,
    channelUrl,
    liveUrl,
    href: effectiveLive ? liveUrl : channelUrl,
  };
}

/**
 * Merge a channel list with live.json data and return entries sorted by
 * `order` ascending (ties broken by name, then id). Never mutates inputs.
 */
export function mergeChannels(channels, liveData, now = Date.now()) {
  const list = Array.isArray(channels) ? channels.filter(Boolean) : [];
  const merged = list.map((channel) => ({
    channel,
    state: getEffectiveState(channel, liveData, now),
  }));
  merged.sort((a, b) => {
    const orderA = Number.isFinite(a.channel.order) ? a.channel.order : Number.MAX_SAFE_INTEGER;
    const orderB = Number.isFinite(b.channel.order) ? b.channel.order : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    const nameA = String(a.channel.name || '');
    const nameB = String(b.channel.name || '');
    const byName = nameA.localeCompare(nameB, 'ar');
    if (byName !== 0) return byName;
    return String(a.channel.id || '').localeCompare(String(b.channel.id || ''));
  });
  return merged;
}
