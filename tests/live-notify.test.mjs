// Tests for Discord live announcements (bot "Rex") in scripts/check-live.mjs
// and scripts/lib/discord-notify.mjs. Uses mocked fetch; never performs real
// network calls.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  LIVE_STATE_FILE_NAME,
  normalizeNotifyState,
  planLiveNotifications,
  runCheckLive,
  sameNotifyChannels,
} from '../scripts/check-live.mjs';
import {
  DISCORD_API_BASE,
  buildLiveMessage,
  isDiscordId,
  livePlatformLabel,
  normalizeDiscordToken,
  sendDiscordMessage,
} from '../scripts/lib/discord-notify.mjs';

const BOT_TOKEN = 'SUPER_SECRET_BOT_TOKEN_123';
const LIVE_CHANNEL_ID = '123456789012345678';
const ROLE_ID = '234567890123456789';
const YT_ID = 'UC' + 'Ab12_-'.repeat(3) + 'XyZ9';

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function firestoreDoc(id, fields) {
  const encoded = {};
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === 'boolean') encoded[key] = { booleanValue: value };
    else if (typeof value === 'number') encoded[key] = { integerValue: String(value) };
    else if (typeof value === 'string') encoded[key] = { stringValue: value };
  }
  return {
    name: `projects/demo/databases/(default)/documents/channels/${id}`,
    fields: encoded,
  };
}

function createHarness({ channels, discordStatus = 200, kickLive = {} }) {
  const state = {
    channels,
    discordStatus,
    kickLive: { ...kickLive },
    discordCalls: [],
  };

  async function fetchImpl(url, init = {}) {
    if (url.includes('firestore.googleapis.com')) {
      return jsonResponse({ documents: state.channels.map((c) => firestoreDoc(c.id, c.fields)) });
    }
    if (url.includes('kick.com/api/v2/channels/')) {
      const slug = decodeURIComponent(url.split('/channels/')[1].split('?')[0]);
      if (!(slug in state.kickLive)) return jsonResponse({}, 404);
      return jsonResponse({ livestream: state.kickLive[slug] ? { id: 1 } : null });
    }
    if (url.startsWith(`${DISCORD_API_BASE}/channels/`)) {
      state.discordCalls.push({
        url,
        init,
        headers: init.headers,
        body: JSON.parse(init.body),
      });
      const status =
        typeof state.discordStatus === 'function'
          ? state.discordStatus(state.discordCalls.length)
          : state.discordStatus;
      if (status === 'network') throw new Error('ECONNRESET');
      return jsonResponse({ id: 'message' }, status);
    }
    if (url.includes('id.twitch.tv/oauth2/token')) {
      return jsonResponse({ access_token: 'twitch-token', expires_in: 3600 });
    }
    if (url.includes('api.twitch.tv/helix/streams')) {
      return jsonResponse({ data: [] });
    }
    throw new Error(`Unexpected URL: ${url}`);
  }

  return { state, fetchImpl };
}

function collectLogs() {
  const logs = [];
  return {
    logs,
    log: {
      info: (message) => logs.push(message),
      error: (message) => logs.push(message),
    },
  };
}

// ---------------------------------------------------------------------------
// discord-notify.mjs
// ---------------------------------------------------------------------------

describe('discord-notify helpers', () => {
  it('validates Discord snowflake IDs and bot tokens', () => {
    assert.equal(isDiscordId(LIVE_CHANNEL_ID), true);
    assert.equal(isDiscordId(`  ${ROLE_ID}  `), true);
    assert.equal(isDiscordId('12345'), false);
    assert.equal(isDiscordId('12345678901234567890abc'), false);
    assert.equal(isDiscordId(''), false);
    assert.equal(isDiscordId(null), false);

    assert.equal(normalizeDiscordToken(`  ${BOT_TOKEN}  `), BOT_TOKEN);
    assert.equal(normalizeDiscordToken('Bot token with spaces'), '');
    assert.equal(normalizeDiscordToken('token\ninjected: 1'), '');
    assert.equal(normalizeDiscordToken(''), '');
    assert.equal(normalizeDiscordToken(undefined), '');
  });

  it('picks human-readable platform labels', () => {
    assert.equal(livePlatformLabel({ platform: 'tiktok' }), 'TikTok');
    assert.equal(livePlatformLabel({ platform: 'youtube' }), 'YouTube');
    assert.equal(livePlatformLabel({ platform: 'kick' }), 'Kick');
    assert.equal(livePlatformLabel({ platform: 'twitch' }), 'Twitch');
    assert.equal(
      livePlatformLabel({ platform: 'other', url: 'https://discord.gg/abc', name: 'ديسكورد' }),
      'Discord'
    );
    assert.equal(
      livePlatformLabel({ platform: 'other', url: 'https://whatsapp.com/channel/xyz', name: 'واتساب' }),
      'WhatsApp'
    );
    assert.equal(livePlatformLabel({ platform: 'other', url: 'https://example.com' }), 'أخرى');
  });

  it('builds a safe embed with a link and no mentions by default', () => {
    const payload = buildLiveMessage({
      channel: { name: 'تيك توك', platform: 'tiktok', url: 'https://www.tiktok.com/@ci9.joe' },
      url: 'https://www.tiktok.com/@ci9.joe',
      platform: 'tiktok',
      timestamp: new Date('2026-12-28T01:05:00.000Z'),
    });

    assert.equal(payload.content, undefined);
    assert.deepEqual(payload.allowed_mentions, { parse: [] });
    assert.equal(payload.embeds.length, 1);
    const embed = payload.embeds[0];
    assert.match(embed.title, /تيك توك/);
    assert.match(embed.title, /لايف/);
    assert.equal(embed.url, 'https://www.tiktok.com/@ci9.joe');
    assert.match(embed.description, /TikTok/);
    assert.match(embed.description, /https:\/\/www\.tiktok\.com\/@ci9\.joe/);
    assert.deepEqual(embed.fields, [
      { name: 'المنصة', value: 'TikTok', inline: true },
      { name: 'الحالة', value: '🔴 مباشر الآن', inline: true },
    ]);
    assert.equal(embed.timestamp, '2026-12-28T01:05:00.000Z');
  });

  it('drops unsafe links and ignores invalid role IDs', () => {
    const payload = buildLiveMessage({
      channel: { name: 'قناة @everyone', platform: 'other', url: 'javascript:alert(1)' },
      url: 'http://insecure.example/live',
      platform: 'other',
      roleId: '@everyone',
    });
    const embed = payload.embeds[0];
    assert.equal(embed.url, undefined);
    assert.equal(embed.description.includes('javascript:'), false);
    assert.equal(payload.content, undefined);
    assert.deepEqual(payload.allowed_mentions, { parse: [] });
  });

  it('pings only the configured role when a valid role ID is given', () => {
    const payload = buildLiveMessage({
      channel: { name: 'يوتيوب', platform: 'youtube', url: 'https://www.youtube.com/@Ci9.ESPORTS' },
      roleId: `  ${ROLE_ID}  `,
    });
    assert.equal(payload.content, `<@&${ROLE_ID}>`);
    assert.deepEqual(payload.allowed_mentions, { parse: [], roles: [ROLE_ID] });
  });

  it('sendDiscordMessage posts to the channel messages endpoint with the bot token', async () => {
    const calls = [];
    const result = await sendDiscordMessage({
      token: BOT_TOKEN,
      channelId: LIVE_CHANNEL_ID,
      payload: { content: 'hi' },
      fetchImpl: async (url, init) => {
        calls.push({ url, init });
        return jsonResponse({ id: '1' }, 200);
      },
    });
    assert.deepEqual(result, { ok: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, `${DISCORD_API_BASE}/channels/${LIVE_CHANNEL_ID}/messages`);
    assert.equal(calls[0].init.method, 'POST');
    assert.equal(calls[0].init.headers.Authorization, `Bot ${BOT_TOKEN}`);
    assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
    assert.equal(calls[0].init.body, JSON.stringify({ content: 'hi' }));
  });

  it('sendDiscordMessage returns safe codes and never leaks the token', async () => {
    let called = false;
    const noCall = async () => {
      called = true;
      return jsonResponse({}, 200);
    };

    assert.deepEqual(
      await sendDiscordMessage({ token: '', channelId: LIVE_CHANNEL_ID, payload: {}, fetchImpl: noCall }),
      { ok: false, code: 'missing_token' }
    );
    assert.deepEqual(
      await sendDiscordMessage({ token: BOT_TOKEN, channelId: 'bad', payload: {}, fetchImpl: noCall }),
      { ok: false, code: 'invalid_channel_id' }
    );
    assert.equal(called, false);

    assert.deepEqual(
      await sendDiscordMessage({
        token: BOT_TOKEN,
        channelId: LIVE_CHANNEL_ID,
        payload: {},
        fetchImpl: async () => jsonResponse({ message: '401: Unauthorized' }, 401),
      }),
      { ok: false, code: 'http_401' }
    );

    const network = await sendDiscordMessage({
      token: BOT_TOKEN,
      channelId: LIVE_CHANNEL_ID,
      payload: {},
      fetchImpl: async () => {
        throw new Error(`failed with Bot ${BOT_TOKEN}`);
      },
    });
    assert.deepEqual(network, { ok: false, code: 'network_error' });
    assert.equal(JSON.stringify(network).includes(BOT_TOKEN), false);
  });
});

// ---------------------------------------------------------------------------
// State planning
// ---------------------------------------------------------------------------

describe('notify state helpers', () => {
  it('normalizes state files and compares channel maps', () => {
    assert.deepEqual(
      normalizeNotifyState({
        channels: {
          a: { live: true },
          b: { live: false },
          c: { live: 'yes' },
          d: null,
        },
      }),
      { channels: { a: { live: true }, b: { live: false } } }
    );
    assert.deepEqual(normalizeNotifyState(null), { channels: {} });
    assert.deepEqual(normalizeNotifyState({ channels: 'nope' }), { channels: {} });

    assert.equal(sameNotifyChannels({ a: { live: true } }, { a: { live: true } }), true);
    assert.equal(sameNotifyChannels({ a: { live: true } }, { a: { live: false } }), false);
    assert.equal(sameNotifyChannels({ a: { live: true } }, { b: { live: true } }), false);
    assert.equal(sameNotifyChannels({}, {}), true);
  });

  const NOW = new Date('2026-12-28T01:00:00.000Z');

  it('notifies for manual live, automatic live and new live channels', () => {
    const channels = [
      { id: 'manual', name: 'TikTok', platform: 'tiktok', url: 'https://www.tiktok.com/@x', manualLive: true },
      { id: 'auto', name: 'Kick', platform: 'kick', url: 'https://kick.com/old', manualLive: false },
      { id: 'off', name: 'YouTube', platform: 'youtube', url: 'https://www.youtube.com/@x', manualLive: false },
      { id: 'unknown', name: 'Twitch', platform: 'twitch', url: 'https://www.twitch.tv/x', manualLive: false },
    ];
    const outcomes = {
      manual: { outcome: 'skipped' },
      auto: { outcome: 'live', platform: 'kick', url: 'https://kick.com/new' },
      off: { outcome: 'offline', platform: 'youtube' },
      unknown: { outcome: 'error' },
    };

    const plan = planLiveNotifications({ channels, outcomes, previousState: null, now: NOW });
    assert.deepEqual(
      plan.notifications.map((n) => [n.channelId, n.url, n.platform]),
      [
        ['manual', 'https://www.tiktok.com/@x', 'tiktok'],
        ['auto', 'https://kick.com/new', 'kick'],
      ]
    );
    assert.deepEqual(plan.nextState, {
      updatedAt: NOW.toISOString(),
      channels: {
        manual: { live: true },
        auto: { live: true },
        off: { live: false },
      },
    });
  });

  it('does not repeat announcements while channels stay live and re-announces after offline', () => {
    const channels = [
      { id: 'a', name: 'A', platform: 'tiktok', url: 'https://www.tiktok.com/@a', manualLive: true },
    ];
    const previousState = { channels: { a: { live: true }, ghost: { live: true } } };
    let plan = planLiveNotifications({
      channels,
      outcomes: { a: { outcome: 'skipped' } },
      previousState,
      now: NOW,
    });
    assert.deepEqual(plan.notifications, []);
    // Removed channels are pruned from the state.
    assert.deepEqual(plan.nextState.channels, { a: { live: true } });

    channels[0].manualLive = false;
    plan = planLiveNotifications({
      channels,
      outcomes: { a: { outcome: 'skipped' } },
      previousState,
      now: NOW,
    });
    assert.deepEqual(plan.notifications, []);
    assert.deepEqual(plan.nextState.channels, { a: { live: false } });

    channels[0].manualLive = true;
    plan = planLiveNotifications({
      channels,
      outcomes: { a: { outcome: 'skipped' } },
      previousState: plan.nextState,
      now: NOW,
    });
    assert.equal(plan.notifications.length, 1);
    assert.equal(plan.notifications[0].channelId, 'a');
  });

  it('keeps the previous state when an automatic check fails', () => {
    const channels = [
      { id: 'tw', name: 'Twitch', platform: 'twitch', url: 'https://www.twitch.tv/x', manualLive: false },
      { id: 'new', name: 'Kick', platform: 'kick', url: 'https://kick.com/x', manualLive: false },
    ];
    const outcomes = { tw: { outcome: 'error' }, new: { outcome: 'error' } };

    let plan = planLiveNotifications({
      channels,
      outcomes,
      previousState: { channels: { tw: { live: true } } },
      now: NOW,
    });
    assert.deepEqual(plan.notifications, []);
    assert.deepEqual(plan.nextState.channels, { tw: { live: true } });

    // When the check recovers live, it was already live before: no duplicate.
    plan = planLiveNotifications({
      channels: [channels[0]],
      outcomes: { tw: { outcome: 'live', platform: 'twitch', url: 'https://www.twitch.tv/x' } },
      previousState: plan.nextState,
      now: NOW,
    });
    assert.deepEqual(plan.notifications, []);
  });

  it('still announces a manual live toggle while its automatic check is failing', () => {
    const channels = [
      { id: 'tw', name: 'Twitch', platform: 'twitch', url: 'https://www.twitch.tv/x', manualLive: true },
    ];
    const plan = planLiveNotifications({
      channels,
      outcomes: { tw: { outcome: 'error' } },
      previousState: { channels: { tw: { live: false } } },
      now: NOW,
    });
    assert.deepEqual(
      plan.notifications.map((n) => [n.channelId, n.url, n.platform]),
      [['tw', 'https://www.twitch.tv/x', 'twitch']]
    );
    assert.deepEqual(plan.nextState.channels, { tw: { live: true } });
  });
});

// ---------------------------------------------------------------------------
// runCheckLive integration (manual + automatic live)
// ---------------------------------------------------------------------------

describe('runCheckLive Discord announcements', () => {
  it('announces manual live toggles once and again after going offline', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'ylh-notify-manual-'));
    const outputPath = path.join(tmpDir, 'live.json');
    const statePath = path.join(tmpDir, LIVE_STATE_FILE_NAME);
    const docs = [
      {
        id: 'tt',
        fields: {
          name: 'تيك توك',
          platform: 'tiktok',
          url: 'https://www.tiktok.com/@ci9.joe',
          order: 10,
          manualLive: false,
        },
      },
      {
        id: 'yt',
        fields: {
          name: 'يوتيوب',
          platform: 'youtube',
          url: 'https://www.youtube.com/@Ci9.ESPORTS',
          youtubeChannelId: YT_ID,
          order: 20,
          manualLive: false,
        },
      },
    ];
    const env = {
      FIREBASE_PROJECT_ID: 'demo',
      FIREBASE_API_KEY: 'key',
      DISCORD_BOT_TOKEN: BOT_TOKEN,
      DISCORD_LIVE_CHANNEL_ID: LIVE_CHANNEL_ID,
      DISCORD_LIVE_ROLE_ID: ROLE_ID,
    };
    const { logs, log } = collectLogs();
    const h = createHarness({ channels: docs });
    const run = (iso) =>
      runCheckLive({
        env,
        outputPath,
        statePath,
        fetchImpl: h.fetchImpl,
        now: () => new Date(iso),
        log,
      });

    try {
      // 1) Baseline: nothing live, state stored, no message, live.json untouched.
      let res = await run('2026-12-28T01:00:00.000Z');
      assert.equal(res.ok, true);
      assert.equal(res.notified, 0);
      assert.equal(res.stateChanged, true);
      assert.equal(res.unchanged, true);
      assert.equal(h.state.discordCalls.length, 0);
      await assert.rejects(() => readFile(outputPath, 'utf8'));
      let saved = JSON.parse(await readFile(statePath, 'utf8'));
      assert.deepEqual(saved.channels, { tt: { live: false }, yt: { live: false } });

      // 2) Admin toggles TikTok live -> one announcement from the bot.
      docs[0].fields.manualLive = true;
      res = await run('2026-12-28T01:05:00.000Z');
      assert.equal(res.ok, true);
      assert.equal(res.notified, 1);
      assert.equal(res.notifyFailed, 0);
      assert.equal(res.stateChanged, true);
      assert.equal(h.state.discordCalls.length, 1);
      const call = h.state.discordCalls[0];
      assert.equal(call.url, `${DISCORD_API_BASE}/channels/${LIVE_CHANNEL_ID}/messages`);
      assert.equal(call.init.method, 'POST');
      assert.equal(call.headers.Authorization, `Bot ${BOT_TOKEN}`);
      assert.equal(call.headers['Content-Type'], 'application/json');
      assert.equal(call.body.content, `<@&${ROLE_ID}>`);
      assert.deepEqual(call.body.allowed_mentions, { parse: [], roles: [ROLE_ID] });
      const embed = call.body.embeds[0];
      assert.equal(embed.url, 'https://www.tiktok.com/@ci9.joe');
      assert.equal(embed.timestamp, '2026-12-28T01:05:00.000Z');
      assert.ok(embed.fields.some((f) => f.name === 'المنصة' && f.value === 'TikTok'));
      saved = JSON.parse(await readFile(statePath, 'utf8'));
      assert.equal(saved.updatedAt, '2026-12-28T01:05:00.000Z');
      assert.deepEqual(saved.channels, { tt: { live: true }, yt: { live: false } });

      // 3) Still live -> no duplicate, state file is not rewritten.
      res = await run('2026-12-28T01:10:00.000Z');
      assert.equal(res.notified, 0);
      assert.equal(res.stateChanged, false);
      assert.equal(h.state.discordCalls.length, 1);
      saved = JSON.parse(await readFile(statePath, 'utf8'));
      assert.equal(saved.updatedAt, '2026-12-28T01:05:00.000Z');

      // 4) Offline again -> state updates without a message.
      docs[0].fields.manualLive = false;
      res = await run('2026-12-28T01:15:00.000Z');
      assert.equal(res.notified, 0);
      assert.equal(res.stateChanged, true);
      assert.equal(h.state.discordCalls.length, 1);

      // 5) Live again -> new announcement.
      docs[0].fields.manualLive = true;
      res = await run('2026-12-28T01:20:00.000Z');
      assert.equal(res.notified, 1);
      assert.equal(res.stateChanged, true);
      assert.equal(h.state.discordCalls.length, 2);

      const allLogs = logs.join('\n');
      assert.equal(allLogs.includes(BOT_TOKEN), false);
      assert.equal(allLogs.includes('discord notifications disabled'), false);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('announces automatic live detection from Kick with the stream URL', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'ylh-notify-auto-'));
    const outputPath = path.join(tmpDir, 'live.json');
    const statePath = path.join(tmpDir, LIVE_STATE_FILE_NAME);
    const docs = [
      {
        id: 'kick1',
        fields: {
          name: 'Kick',
          platform: 'kick',
          url: 'https://kick.com/yousef',
          kickSlug: 'yousef',
          order: 1,
          manualLive: false,
        },
      },
    ];
    const env = {
      FIREBASE_PROJECT_ID: 'demo',
      FIREBASE_API_KEY: 'key',
      DISCORD_BOT_TOKEN: BOT_TOKEN,
      DISCORD_LIVE_CHANNEL_ID: LIVE_CHANNEL_ID,
    };
    const { logs, log } = collectLogs();
    const h = createHarness({ channels: docs, kickLive: { yousef: false } });
    const run = (iso) =>
      runCheckLive({
        env,
        outputPath,
        statePath,
        fetchImpl: h.fetchImpl,
        now: () => new Date(iso),
        log,
      });

    try {
      // Offline run writes live.json and the baseline state, no message.
      let res = await run('2026-12-28T02:00:00.000Z');
      assert.equal(res.ok, true);
      assert.equal(res.live, 0);
      assert.equal(res.notified, 0);
      assert.equal(res.stateChanged, true);
      assert.deepEqual(JSON.parse(await readFile(outputPath, 'utf8')).channels, {
        kick1: { live: false },
      });

      // Kick goes live -> announcement with the checked stream URL.
      h.state.kickLive.yousef = true;
      res = await run('2026-12-28T02:05:00.000Z');
      assert.equal(res.live, 1);
      assert.equal(res.notified, 1);
      assert.equal(res.stateChanged, true);
      assert.equal(h.state.discordCalls.length, 1);
      const call = h.state.discordCalls[0];
      assert.equal(call.body.content, undefined);
      assert.deepEqual(call.body.allowed_mentions, { parse: [] });
      const embed = call.body.embeds[0];
      assert.equal(embed.url, 'https://kick.com/yousef');
      assert.ok(embed.fields.some((f) => f.name === 'المنصة' && f.value === 'Kick'));
      assert.deepEqual(JSON.parse(await readFile(outputPath, 'utf8')).channels, {
        kick1: { live: true, url: 'https://kick.com/yousef' },
      });

      // Still live -> no duplicate announcement.
      res = await run('2026-12-28T02:10:00.000Z');
      assert.equal(res.live, 1);
      assert.equal(res.notified, 0);
      assert.equal(res.stateChanged, false);
      assert.equal(h.state.discordCalls.length, 1);
      assert.equal(logs.join('\n').includes(BOT_TOKEN), false);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('retries a failed Discord announcement on the next run', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'ylh-notify-retry-'));
    const outputPath = path.join(tmpDir, 'live.json');
    const statePath = path.join(tmpDir, LIVE_STATE_FILE_NAME);
    const docs = [
      {
        id: 'tt',
        fields: {
          name: 'تيك توك',
          platform: 'tiktok',
          url: 'https://www.tiktok.com/@ci9.joe',
          order: 10,
          manualLive: false,
        },
      },
    ];
    const env = {
      FIREBASE_PROJECT_ID: 'demo',
      FIREBASE_API_KEY: 'key',
      DISCORD_BOT_TOKEN: BOT_TOKEN,
      DISCORD_LIVE_CHANNEL_ID: LIVE_CHANNEL_ID,
    };
    const { logs, log } = collectLogs();
    const h = createHarness({ channels: docs });
    const run = (iso) =>
      runCheckLive({
        env,
        outputPath,
        statePath,
        fetchImpl: h.fetchImpl,
        now: () => new Date(iso),
        log,
      });

    try {
      await run('2026-12-28T03:00:00.000Z');
      docs[0].fields.manualLive = true;

      // Discord is down -> notification fails, state stays "not live".
      h.state.discordStatus = 500;
      let res = await run('2026-12-28T03:05:00.000Z');
      assert.equal(res.ok, true);
      assert.equal(res.notified, 0);
      assert.equal(res.notifyFailed, 1);
      assert.equal(res.stateChanged, false);
      assert.deepEqual(
        JSON.parse(await readFile(statePath, 'utf8')).channels,
        { tt: { live: false } }
      );

      // Network error is also retried.
      h.state.discordStatus = 'network';
      res = await run('2026-12-28T03:10:00.000Z');
      assert.equal(res.notified, 0);
      assert.equal(res.notifyFailed, 1);
      assert.equal(res.stateChanged, false);
      assert.equal(h.state.discordCalls.length, 2);

      // Discord is back -> the pending announcement is delivered exactly once.
      h.state.discordStatus = 200;
      res = await run('2026-12-28T03:15:00.000Z');
      assert.equal(res.notified, 1);
      assert.equal(res.notifyFailed, 0);
      assert.equal(res.stateChanged, true);
      assert.deepEqual(
        JSON.parse(await readFile(statePath, 'utf8')).channels,
        { tt: { live: true } }
      );

      res = await run('2026-12-28T03:20:00.000Z');
      assert.equal(res.notified, 0);
      assert.equal(h.state.discordCalls.length, 3);

      const allLogs = logs.join('\n');
      assert.equal(allLogs.includes(BOT_TOKEN), false);
      assert.match(allLogs, /discord notify failed channel=tt error=http_500/);
      assert.match(allLogs, /discord notify failed channel=tt error=network_error/);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('disables announcements and state tracking when Discord config is missing or invalid', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'ylh-notify-config-'));
    const outputPath = path.join(tmpDir, 'live.json');
    const statePath = path.join(tmpDir, LIVE_STATE_FILE_NAME);
    const docs = [
      {
        id: 'tt',
        fields: {
          name: 'تيك توك',
          platform: 'tiktok',
          url: 'https://www.tiktok.com/@ci9.joe',
          order: 10,
          manualLive: true,
        },
      },
    ];

    try {
      // Missing secrets: no message, no state file (keeps existing behavior).
      const { logs: noConfigLogs, log: noConfigLog } = collectLogs();
      const noConfig = createHarness({ channels: docs });
      let res = await runCheckLive({
        env: { FIREBASE_PROJECT_ID: 'demo', FIREBASE_API_KEY: 'key' },
        outputPath,
        statePath,
        fetchImpl: noConfig.fetchImpl,
        log: noConfigLog,
      });
      assert.equal(res.ok, true);
      assert.equal(res.notified, 0);
      assert.equal(res.stateChanged, false);
      assert.equal(noConfig.state.discordCalls.length, 0);
      await assert.rejects(() => readFile(statePath, 'utf8'));
      assert.match(noConfigLogs.join('\n'), /discord notifications disabled/);

      // Invalid channel ID: disabled, logged safely, nothing sent or written.
      const { logs, log } = collectLogs();
      const invalid = createHarness({ channels: docs });
      res = await runCheckLive({
        env: {
          FIREBASE_PROJECT_ID: 'demo',
          FIREBASE_API_KEY: 'key',
          DISCORD_BOT_TOKEN: BOT_TOKEN,
          DISCORD_LIVE_CHANNEL_ID: 'not-a-channel-id',
        },
        outputPath,
        statePath,
        fetchImpl: invalid.fetchImpl,
        log,
      });
      assert.equal(res.ok, true);
      assert.equal(res.notified, 0);
      assert.equal(invalid.state.discordCalls.length, 0);
      await assert.rejects(() => readFile(statePath, 'utf8'));
      const allLogs = logs.join('\n');
      assert.match(allLogs, /invalid DISCORD_LIVE_CHANNEL_ID/);
      assert.equal(allLogs.includes(BOT_TOKEN), false);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('recovers from a corrupt state file and announces currently live channels', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'ylh-notify-corrupt-'));
    const outputPath = path.join(tmpDir, 'live.json');
    const statePath = path.join(tmpDir, LIVE_STATE_FILE_NAME);
    const docs = [
      {
        id: 'tt',
        fields: {
          name: 'تيك توك',
          platform: 'tiktok',
          url: 'https://www.tiktok.com/@ci9.joe',
          order: 10,
          manualLive: true,
        },
      },
    ];
    const { logs, log } = collectLogs();
    const h = createHarness({ channels: docs });

    try {
      await writeFile(statePath, '{not valid json', 'utf8');
      const res = await runCheckLive({
        env: {
          FIREBASE_PROJECT_ID: 'demo',
          FIREBASE_API_KEY: 'key',
          DISCORD_BOT_TOKEN: BOT_TOKEN,
          DISCORD_LIVE_CHANNEL_ID: LIVE_CHANNEL_ID,
        },
        outputPath,
        statePath,
        fetchImpl: h.fetchImpl,
        now: () => new Date('2026-12-28T04:00:00.000Z'),
        log,
      });
      assert.equal(res.ok, true);
      assert.equal(res.notified, 1);
      assert.equal(h.state.discordCalls.length, 1);
      assert.deepEqual(JSON.parse(await readFile(statePath, 'utf8')).channels, {
        tt: { live: true },
      });
      assert.match(logs.join('\n'), /notify state invalid JSON; starting fresh/);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
