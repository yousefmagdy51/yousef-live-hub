#!/usr/bin/env node
// Scheduled live-status checker (FR-CHECK).
// Reads channels from Firestore through the REST API, checks Twitch and Kick
// (YouTube is manual-only by default, see DECISIONS.md), and writes live.json
// atomically. Runs from GitHub Actions and can also be executed locally.
//
// Security notes:
// - Secrets only come from environment variables.
// - Errors never include URLs, API keys, tokens or client secrets.

import { mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isSafeHttpsUrl } from './lib/validate.mjs';

// Open decision 15.1 defaults to option (c): YouTube stays manual-only in 1.0.
// The YouTube check itself is implemented and tested, but not wired into the
// scheduled run until the project owner resolves the quota decision.
export const YOUTUBE_AUTO_CHECK_ENABLED = false;

export const LIVE_FILE_NAME = 'live.json';
const FIRESTORE_PAGE_SIZE = 300;

// Structured error that only carries a platform name and a safe code string.
export class CheckError extends Error {
  constructor(platform, code) {
    super(`${platform}: ${code}`);
    this.name = 'CheckError';
    this.platform = platform;
    this.code = code;
  }
}

function errorCode(err) {
  return err instanceof CheckError ? err.code : 'unexpected_error';
}

async function requestJson(fetchImpl, platform, url, init) {
  let response;
  try {
    response = await fetchImpl(url, init);
  } catch {
    // Do not forward the original error: it may contain the request URL.
    throw new CheckError(platform, 'network_error');
  }
  if (!response || typeof response.status !== 'number') {
    throw new CheckError(platform, 'invalid_response');
  }
  if (!response.ok) {
    throw new CheckError(platform, `http_${response.status}`);
  }
  try {
    return await response.json();
  } catch {
    throw new CheckError(platform, 'invalid_json');
  }
}

// ---------------------------------------------------------------------------
// Firestore REST (public read via Web API key)
// ---------------------------------------------------------------------------

export function parseFirestoreChannel(document) {
  const id = String(document?.name || '').split('/').pop();
  const fields = document?.fields && typeof document.fields === 'object' ? document.fields : {};
  const readString = (key) =>
    typeof fields[key]?.stringValue === 'string' ? fields[key].stringValue : undefined;

  const channel = {
    id,
    name: readString('name'),
    platform: readString('platform'),
    url: readString('url'),
    manualLive: fields.manualLive?.booleanValue === true,
    order: undefined,
  };

  const rawOrder = fields.order?.integerValue ?? fields.order?.doubleValue;
  if (rawOrder !== undefined) {
    const parsedOrder = Number(rawOrder);
    if (Number.isFinite(parsedOrder)) channel.order = parsedOrder;
  }

  for (const key of ['youtubeChannelId', 'twitchLogin', 'kickSlug']) {
    const value = readString(key);
    if (value) channel[key] = value;
  }
  return channel;
}

/**
 * Fetch every document in the `channels` collection using the Firestore REST
 * API and the Firebase Web API key. Throws CheckError on failure.
 */
export async function fetchFirestoreChannels({ projectId, apiKey, fetchImpl = fetch }) {
  if (!projectId || !apiKey) {
    throw new CheckError('firestore', 'missing_config');
  }
  const channels = [];
  let pageToken;
  do {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/channels`
    );
    url.searchParams.set('pageSize', String(FIRESTORE_PAGE_SIZE));
    url.searchParams.set('key', apiKey);
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const page = await requestJson(fetchImpl, 'firestore', url.toString(), { method: 'GET' });
    if (
      !page ||
      typeof page !== 'object' ||
      (page.documents !== undefined && !Array.isArray(page.documents))
    ) {
      throw new CheckError('firestore', 'invalid_response');
    }
    for (const document of page.documents || []) {
      channels.push(parseFirestoreChannel(document));
    }
    pageToken = typeof page.nextPageToken === 'string' && page.nextPageToken
      ? page.nextPageToken
      : undefined;
  } while (pageToken);

  return channels.filter((channel) => channel.id && typeof channel.name === 'string' && channel.name);
}

// ---------------------------------------------------------------------------
// YouTube Data API v3 (implemented and tested, disabled by default)
// ---------------------------------------------------------------------------

export async function checkYouTube({ channelId, apiKey, fetchImpl = fetch }) {
  if (!apiKey) throw new CheckError('youtube', 'missing_config');
  if (typeof channelId !== 'string' || !/^UC[A-Za-z0-9_-]{22}$/.test(channelId)) {
    throw new CheckError('youtube', 'invalid_channel_id');
  }
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('channelId', channelId);
  url.searchParams.set('eventType', 'live');
  url.searchParams.set('type', 'video');
  url.searchParams.set('maxResults', '1');
  url.searchParams.set('key', apiKey);

  const body = await requestJson(fetchImpl, 'youtube', url.toString(), { method: 'GET' });
  if (!body || typeof body !== 'object' || !Array.isArray(body.items)) {
    throw new CheckError('youtube', 'invalid_response');
  }
  const item = body.items[0];
  if (!item) return { live: false };
  const videoId = item?.id?.videoId;
  if (typeof videoId === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
    return { live: true, url: `https://www.youtube.com/watch?v=${videoId}` };
  }
  return { live: true };
}

// ---------------------------------------------------------------------------
// Twitch Helix (Client Credentials)
// ---------------------------------------------------------------------------

export function createTwitchClient({ clientId, clientSecret, fetchImpl = fetch }) {
  let accessToken = null;
  let expiresAt = 0;

  async function requestToken() {
    if (!clientId || !clientSecret) {
      throw new CheckError('twitch', 'missing_config');
    }
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    });
    const data = await requestJson(fetchImpl, 'twitch', 'https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!data || typeof data.access_token !== 'string' || data.access_token.length === 0) {
      throw new CheckError('twitch', 'invalid_token_response');
    }
    accessToken = data.access_token;
    const ttlSeconds = Number(data.expires_in);
    const ttl = Number.isFinite(ttlSeconds) && ttlSeconds > 0 ? ttlSeconds : 3600;
    expiresAt = Date.now() + ttl * 1000;
    return accessToken;
  }

  async function getToken(forceRefresh) {
    const expiringSoon = Date.now() >= expiresAt - 60_000;
    if (!accessToken || forceRefresh || expiringSoon) {
      return requestToken();
    }
    return accessToken;
  }

  async function getStream(login) {
    if (typeof login !== 'string' || !/^[a-z0-9_]{3,25}$/.test(login)) {
      throw new CheckError('twitch', 'invalid_login');
    }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const token = await getToken(attempt === 1);
      let response;
      try {
        response = await fetchImpl(
          `https://api.twitch.tv/helix/streams?user_login=${encodeURIComponent(login)}`,
          {
            method: 'GET',
            headers: {
              'Client-Id': clientId,
              Authorization: `Bearer ${token}`,
            },
          }
        );
      } catch {
        throw new CheckError('twitch', 'network_error');
      }
      if (!response || typeof response.status !== 'number') {
        throw new CheckError('twitch', 'invalid_response');
      }
      // Expired token: request a fresh one once and retry the same request.
      if (response.status === 401 && attempt === 0) {
        accessToken = null;
        expiresAt = 0;
        continue;
      }
      if (!response.ok) {
        throw new CheckError('twitch', `http_${response.status}`);
      }
      let data;
      try {
        data = await response.json();
      } catch {
        throw new CheckError('twitch', 'invalid_json');
      }
      if (!data || typeof data !== 'object' || !Array.isArray(data.data)) {
        throw new CheckError('twitch', 'invalid_response');
      }
      if (data.data.length === 0) return { live: false };
      const stream = data.data[0];
      const streamLogin =
        typeof stream?.user_login === 'string' && /^[a-z0-9_]{3,25}$/.test(stream.user_login)
          ? stream.user_login
          : login;
      return { live: true, url: `https://www.twitch.tv/${streamLogin}` };
    }
    throw new CheckError('twitch', 'http_401');
  }

  return { getStream };
}

// ---------------------------------------------------------------------------
// Kick (unofficial public endpoint)
// ---------------------------------------------------------------------------

export async function checkKick({ slug, fetchImpl = fetch }) {
  if (typeof slug !== 'string' || !/^[a-z0-9_-]{2,50}$/.test(slug)) {
    throw new CheckError('kick', 'invalid_slug');
  }
  const data = await requestJson(
    fetchImpl,
    'kick',
    `https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; YousefLiveHub/1.0)',
      },
    }
  );
  if (!data || typeof data !== 'object' || !('livestream' in data)) {
    throw new CheckError('kick', 'invalid_response');
  }
  const stream = data.livestream;
  const isLive = stream !== null && stream !== false && typeof stream === 'object';
  return isLive ? { live: true, url: `https://kick.com/${slug}` } : { live: false };
}

// ---------------------------------------------------------------------------
// Per-channel orchestration
// ---------------------------------------------------------------------------

/**
 * Try the available platform checks in order: YouTube, Twitch, Kick.
 * The first definitive answer (live or offline) wins and stops the chain.
 * Failed platforms are reported through onError and the next one is tried.
 * Channels without checkable identifiers are skipped.
 *
 * Returns { outcome: 'live' | 'offline' | 'skipped' | 'error', platform?, url? }.
 */
export async function checkChannel(channel, options = {}) {
  const {
    fetchImpl = fetch,
    youtubeApiKey = '',
    twitchClient = null,
    twitchClientId = '',
    twitchClientSecret = '',
    enableYouTube = YOUTUBE_AUTO_CHECK_ENABLED,
    onError = () => {},
  } = options;

  const attempts = [];
  if (enableYouTube && typeof channel.youtubeChannelId === 'string' && channel.youtubeChannelId) {
    attempts.push({
      platform: 'youtube',
      run: () =>
        checkYouTube({
          channelId: channel.youtubeChannelId,
          apiKey: youtubeApiKey,
          fetchImpl,
        }),
    });
  }
  if (typeof channel.twitchLogin === 'string' && channel.twitchLogin) {
    const client =
      twitchClient ||
      createTwitchClient({
        clientId: twitchClientId,
        clientSecret: twitchClientSecret,
        fetchImpl,
      });
    attempts.push({
      platform: 'twitch',
      run: () => client.getStream(channel.twitchLogin),
    });
  }
  if (typeof channel.kickSlug === 'string' && channel.kickSlug) {
    attempts.push({
      platform: 'kick',
      run: () => checkKick({ slug: channel.kickSlug, fetchImpl }),
    });
  }

  if (attempts.length === 0) return { outcome: 'skipped' };

  for (const attempt of attempts) {
    try {
      const result = await attempt.run();
      const outcome = result.live ? 'live' : 'offline';
      return {
        outcome,
        platform: attempt.platform,
        ...(outcome === 'live' && result.url ? { url: result.url } : {}),
      };
    } catch (error) {
      onError({
        channelId: channel.id,
        platform: attempt.platform,
        code: errorCode(error),
      });
    }
  }
  return { outcome: 'error' };
}

// ---------------------------------------------------------------------------
// Output file (atomic write)
// ---------------------------------------------------------------------------

async function writeFileAtomic(targetPath, content) {
  const directory = path.dirname(targetPath);
  await mkdir(directory, { recursive: true });
  const tempPath = path.join(
    directory,
    `.${path.basename(targetPath)}.${process.pid}.${Date.now()}.tmp`
  );
  await writeFile(tempPath, content, 'utf8');
  try {
    await rename(tempPath, targetPath);
  } catch (error) {
    try {
      await unlink(tempPath);
    } catch {
      // Best-effort cleanup; the original error is more important.
    }
    throw error;
  }
}

export function buildLiveOutput(resultsByChannelId, now) {
  const channels = {};
  for (const [channelId, result] of Object.entries(resultsByChannelId)) {
    if (!result || typeof result.live !== 'boolean') continue;
    if (result.live) {
      const entry = { live: true };
      if (isSafeHttpsUrl(result.url)) entry.url = result.url.trim();
      channels[channelId] = entry;
    } else {
      channels[channelId] = { live: false };
    }
  }
  return {
    updatedAt: new Date(now).toISOString(),
    channels,
  };
}

const defaultLog = {
  info: (message) => console.log(message),
  error: (message) => console.error(message),
};

/**
 * Full scheduled run. Returns { ok, ... }. On any failure that should abort
 * the run, live.json is left untouched and ok is false.
 */
export async function runCheckLive(options = {}) {
  const {
    fetchImpl = fetch,
    env = process.env,
    outputPath = path.resolve(process.cwd(), LIVE_FILE_NAME),
    now = () => new Date(),
    log = defaultLog,
    enableYouTube = YOUTUBE_AUTO_CHECK_ENABLED,
  } = options;

  let channels;
  try {
    channels = await fetchFirestoreChannels({
      projectId: env.FIREBASE_PROJECT_ID,
      apiKey: env.FIREBASE_API_KEY,
      fetchImpl,
    });
  } catch (error) {
    const code = errorCode(error);
    log.error(`[check-live] firestore error=${code} (aborting, live.json not written)`);
    return { ok: false, reason: 'firestore', code };
  }

  const twitchClient = createTwitchClient({
    clientId: env.TWITCH_CLIENT_ID || '',
    clientSecret: env.TWITCH_CLIENT_SECRET || '',
    fetchImpl,
  });

  const results = {};
  let attempted = 0;
  let failed = 0;
  let liveCount = 0;

  for (const channel of channels) {
    const outcome = await checkChannel(channel, {
      fetchImpl,
      youtubeApiKey: env.YOUTUBE_API_KEY || '',
      twitchClient,
      enableYouTube,
      onError: ({ channelId, platform, code }) => {
        log.error(`[check-live] channel=${channelId} platform=${platform} error=${code}`);
      },
    });
    if (outcome.outcome === 'skipped') continue;
    attempted += 1;
    if (outcome.outcome === 'error') {
      failed += 1;
      continue;
    }
    results[channel.id] =
      outcome.outcome === 'live'
        ? { live: true, ...(outcome.url ? { url: outcome.url } : {}) }
        : { live: false };
    if (outcome.outcome === 'live') liveCount += 1;
  }

  // If every checkable channel failed, keep the previous file instead of
  // overwriting it with an empty result set.
  if (attempted > 0 && failed === attempted) {
    log.error(
      `[check-live] all ${attempted} channel checks failed (live.json not written)`
    );
    return { ok: false, reason: 'all_failed', attempted };
  }

  // Nothing auto-checkable (empty project, or only manual/uncheckable
  // platforms): keep live.json untouched so the scheduled workflow does not
  // create a commit every 5 minutes just to bump updatedAt.
  if (attempted === 0) {
    log.info(
      `[check-live] no checkable channels (skipped=${channels.length}); live.json unchanged`
    );
    return {
      ok: true,
      output: null,
      attempted: 0,
      failed: 0,
      skipped: channels.length,
      live: 0,
      unchanged: true,
    };
  }

  const output = buildLiveOutput(results, now());
  try {
    await writeFileAtomic(outputPath, `${JSON.stringify(output, null, 2)}\n`);
  } catch {
    log.error('[check-live] write error=write_failed (live.json not updated)');
    return { ok: false, reason: 'write' };
  }

  const skipped = channels.length - attempted;
  log.info(
    `[check-live] updatedAt=${output.updatedAt} checked=${attempted} live=${liveCount} failed=${failed} skipped=${skipped}`
  );
  return { ok: true, output, attempted, failed, skipped, live: liveCount };
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  const outputPath = process.env.LIVE_OUTPUT_PATH
    ? path.resolve(process.env.LIVE_OUTPUT_PATH)
    : path.resolve(process.cwd(), LIVE_FILE_NAME);
  const result = await runCheckLive({ outputPath });
  if (!result.ok) process.exitCode = 1;
}
