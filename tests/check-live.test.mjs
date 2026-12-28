// Unit tests for scripts/check-live.mjs (section 12.1).
// Uses mocked fetch responses; never performs real network calls.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  CheckError,
  buildLiveOutput,
  checkChannel,
  checkKick,
  checkYouTube,
  createTwitchClient,
  fetchFirestoreChannels,
  runCheckLive,
} from '../scripts/check-live.mjs';

const YT_ID = 'UC' + 'Ab12_-'.repeat(3) + 'XyZ9'; // 24 chars

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

describe('checkYouTube', () => {
  it('returns live with watch URL when a live video is found', async () => {
    const res = await checkYouTube({
      channelId: YT_ID,
      apiKey: 'fake-yt-key',
      fetchImpl: async () => jsonResponse({ items: [{ id: { videoId: 'dQw4w9WgXcQ' } }] }),
    });
    assert.deepEqual(res, { live: true, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  });

  it('returns offline when items is empty', async () => {
    const res = await checkYouTube({
      channelId: YT_ID,
      apiKey: 'fake-yt-key',
      fetchImpl: async () => jsonResponse({ items: [] }),
    });
    assert.deepEqual(res, { live: false });
  });

  it('throws safe CheckError on 403 quota exceeded and never leaks API key', async () => {
    await assert.rejects(
      () =>
        checkYouTube({
          channelId: YT_ID,
          apiKey: 'SECRET_YT_KEY_123',
          fetchImpl: async () => jsonResponse({ error: 'quotaExceeded' }, 403),
        }),
      (err) => {
        assert.ok(err instanceof CheckError);
        assert.equal(err.platform, 'youtube');
        assert.equal(err.code, 'http_403');
        assert.equal(err.message.includes('SECRET_YT_KEY_123'), false);
        return true;
      }
    );
  });
});

describe('createTwitchClient', () => {
  it('fetches token, detects live stream, and retries once on expired 401 token', async () => {
    let tokenCalls = 0;
    let streamCalls = 0;
    const client = createTwitchClient({
      clientId: 'tw-id',
      clientSecret: 'tw-secret',
      fetchImpl: async (url) => {
        if (url.includes('/oauth2/token')) {
          tokenCalls += 1;
          return jsonResponse({ access_token: `token-${tokenCalls}`, expires_in: 3600 });
        }
        streamCalls += 1;
        if (streamCalls === 1) {
          return jsonResponse({ error: 'Unauthorized' }, 401);
        }
        return jsonResponse({ data: [{ user_login: 'yousef_live' }] });
      },
    });

    const res = await client.getStream('yousef_live');
    assert.equal(tokenCalls, 2);
    assert.equal(streamCalls, 2);
    assert.deepEqual(res, { live: true, url: 'https://www.twitch.tv/yousef_live' });
  });

  it('returns offline when data array is empty', async () => {
    const client = createTwitchClient({
      clientId: 'tw-id',
      clientSecret: 'tw-secret',
      fetchImpl: async (url) =>
        url.includes('/oauth2/token')
          ? jsonResponse({ access_token: 'tok', expires_in: 3600 })
          : jsonResponse({ data: [] }),
    });
    assert.deepEqual(await client.getStream('yousef_live'), { live: false });
  });
});

describe('checkKick', () => {
  it('returns live when livestream object is present and offline when null', async () => {
    const liveRes = await checkKick({
      slug: 'yousef-kick',
      fetchImpl: async () => jsonResponse({ livestream: { id: 99 } }),
    });
    assert.deepEqual(liveRes, { live: true, url: 'https://kick.com/yousef-kick' });

    const offlineRes = await checkKick({
      slug: 'yousef-kick',
      fetchImpl: async () => jsonResponse({ livestream: null }),
    });
    assert.deepEqual(offlineRes, { live: false });
  });

  it('throws CheckError on 404 or network error', async () => {
    await assert.rejects(
      () => checkKick({ slug: 'missing-ch', fetchImpl: async () => jsonResponse({}, 404) }),
      (err) => err instanceof CheckError && err.code === 'http_404'
    );
    await assert.rejects(
      () =>
        checkKick({
          slug: 'net-fail',
          fetchImpl: async () => {
            throw new Error('ECONNRESET');
          },
        }),
      (err) => err instanceof CheckError && err.code === 'network_error'
    );
  });
});

describe('checkChannel', () => {
  it('stops at first definitive answer (YouTube -> Twitch -> Kick)', async () => {
    const called = [];
    const res = await checkChannel(
      {
        id: 'c1',
        youtubeChannelId: YT_ID,
        twitchLogin: 'yousef_live',
        kickSlug: 'yousef-kick',
      },
      {
        enableYouTube: true,
        youtubeApiKey: 'yt-key',
        twitchClient: {
          getStream: async () => {
            called.push('twitch');
            return { live: true, url: 'https://www.twitch.tv/yousef_live' };
          },
        },
        fetchImpl: async (url) => {
          if (url.includes('youtube')) {
            called.push('youtube');
            return jsonResponse({ items: [] }); // definitive offline
          }
          called.push('kick');
          return jsonResponse({ livestream: { id: 1 } });
        },
      }
    );
    assert.deepEqual(called, ['youtube']);
    assert.equal(res.outcome, 'offline');
    assert.equal(res.platform, 'youtube');
  });

  it('falls through to Kick when Twitch fails', async () => {
    const errors = [];
    const res = await checkChannel(
      { id: 'c2', twitchLogin: 'yousef_live', kickSlug: 'yousef-kick' },
      {
        twitchClient: {
          getStream: async () => {
            throw new CheckError('twitch', 'http_500');
          },
        },
        fetchImpl: async () => jsonResponse({ livestream: { id: 7 } }),
        onError: (e) => errors.push(e),
      }
    );
    assert.equal(errors.length, 1);
    assert.equal(errors[0].platform, 'twitch');
    assert.equal(errors[0].code, 'http_500');
    assert.equal(res.outcome, 'live');
    assert.equal(res.platform, 'kick');
    assert.equal(res.url, 'https://kick.com/yousef-kick');
  });
});

describe('fetchFirestoreChannels', () => {
  it('parses Firestore REST documents across pages', async () => {
    let calls = 0;
    const channels = await fetchFirestoreChannels({
      projectId: 'demo-project',
      apiKey: 'web-key',
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) {
          return jsonResponse({
            documents: [
              {
                name: 'projects/demo/databases/(default)/documents/channels/c1',
                fields: {
                  name: { stringValue: 'Twitch Main' },
                  platform: { stringValue: 'twitch' },
                  url: { stringValue: 'https://twitch.tv/yousef' },
                  twitchLogin: { stringValue: 'yousef' },
                  order: { integerValue: '1' },
                  manualLive: { booleanValue: false },
                },
              },
            ],
            nextPageToken: 'page-2',
          });
        }
        return jsonResponse({
          documents: [
            {
              name: 'projects/demo/databases/(default)/documents/channels/c2',
              fields: {
                name: { stringValue: 'Kick' },
                platform: { stringValue: 'kick' },
                url: { stringValue: 'https://kick.com/yousef' },
                kickSlug: { stringValue: 'yousef' },
                order: { integerValue: '2' },
                manualLive: { booleanValue: true },
              },
            },
          ],
        });
      },
    });
    assert.equal(calls, 2);
    assert.equal(channels.length, 2);
    assert.equal(channels[0].id, 'c1');
    assert.equal(channels[0].order, 1);
    assert.equal(channels[1].manualLive, true);
  });
});

describe('buildLiveOutput', () => {
  it('filters invalid entries and unsafe URLs', () => {
    const out = buildLiveOutput(
      {
        c1: { live: true, url: 'https://kick.com/yousef' },
        c2: { live: true, url: 'http://insecure.example' },
        c3: { live: false },
        c4: null,
      },
      '2026-12-28T00:05:00.000Z'
    );
    assert.deepEqual(out, {
      updatedAt: '2026-12-28T00:05:00.000Z',
      channels: {
        c1: { live: true, url: 'https://kick.com/yousef' },
        c2: { live: true },
        c3: { live: false },
      },
    });
  });
});

describe('runCheckLive', () => {
  it('writes live.json atomically, omits failed channels, and never logs secrets', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'ylh-test-'));
    const outputPath = path.join(tmpDir, 'live.json');
    const logs = [];
    const env = {
      FIREBASE_PROJECT_ID: 'demo-proj',
      FIREBASE_API_KEY: 'SUPER_SECRET_FIREBASE',
      TWITCH_CLIENT_ID: 'tw-id',
      TWITCH_CLIENT_SECRET: 'SUPER_SECRET_TWITCH',
      YOUTUBE_API_KEY: 'SUPER_SECRET_YT',
    };

    try {
      const result = await runCheckLive({
        env,
        outputPath,
        now: () => new Date('2026-12-28T01:00:00.000Z'),
        log: {
          info: (m) => logs.push(m),
          error: (m) => logs.push(m),
        },
        fetchImpl: async (url) => {
          if (url.includes('firestore.googleapis.com')) {
            return jsonResponse({
              documents: [
                {
                  name: 'projects/x/databases/(default)/documents/channels/tw1',
                  fields: {
                    name: { stringValue: 'Twitch' },
                    platform: { stringValue: 'twitch' },
                    url: { stringValue: 'https://twitch.tv/yousef' },
                    twitchLogin: { stringValue: 'yousef' },
                    order: { integerValue: '0' },
                    manualLive: { booleanValue: false },
                  },
                },
                {
                  name: 'projects/x/databases/(default)/documents/channels/kick_fail',
                  fields: {
                    name: { stringValue: 'Kick Fail' },
                    platform: { stringValue: 'kick' },
                    url: { stringValue: 'https://kick.com/broken' },
                    kickSlug: { stringValue: 'broken' },
                    order: { integerValue: '1' },
                    manualLive: { booleanValue: false },
                  },
                },
              ],
            });
          }
          if (url.includes('id.twitch.tv/oauth2/token')) {
            return jsonResponse({ access_token: 'SUPER_SECRET_TOKEN', expires_in: 3600 });
          }
          if (url.includes('api.twitch.tv/helix/streams')) {
            return jsonResponse({ data: [{ user_login: 'yousef' }] });
          }
          if (url.includes('kick.com/api/v2/channels')) {
            return jsonResponse({}, 404);
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });

      assert.equal(result.ok, true);
      assert.equal(result.live, 1);
      assert.equal(result.failed, 1);

      const saved = JSON.parse(await readFile(outputPath, 'utf8'));
      assert.equal(saved.updatedAt, '2026-12-28T01:00:00.000Z');
      assert.deepEqual(saved.channels, {
        tw1: { live: true, url: 'https://www.twitch.tv/yousef' },
      });
      // Failed channel must be omitted (not marked false).
      assert.equal('kick_fail' in saved.channels, false);

      const combinedLogs = logs.join('\n');
      assert.equal(combinedLogs.includes('SUPER_SECRET'), false);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('leaves live.json untouched when no channel is auto-checkable', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'ylh-skip-'));
    const outputPath = path.join(tmpDir, 'live.json');
    try {
      const result = await runCheckLive({
        env: { FIREBASE_PROJECT_ID: 'demo-proj', FIREBASE_API_KEY: 'key' },
        outputPath,
        now: () => new Date('2026-12-28T01:00:00.000Z'),
        log: { info: () => {}, error: () => {} },
        fetchImpl: async (url) => {
          if (url.includes('firestore.googleapis.com')) {
            return jsonResponse({
              documents: [
                {
                  name: 'projects/x/databases/(default)/documents/channels/yt',
                  fields: {
                    name: { stringValue: 'YouTube' },
                    platform: { stringValue: 'youtube' },
                    url: { stringValue: 'https://www.youtube.com/@Ci9.ESPORTS' },
                    youtubeChannelId: { stringValue: 'UC-Y8tT5eBz6z9nEldu6cU7g' },
                    order: { integerValue: '10' },
                    manualLive: { booleanValue: false },
                  },
                },
              ],
            });
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });
      assert.equal(result.ok, true);
      assert.equal(result.attempted, 0);
      assert.equal(result.skipped, 1);
      await assert.rejects(() => readFile(outputPath, 'utf8'));
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('aborts without overwriting live.json when Firestore fails', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'ylh-fs-fail-'));
    const outputPath = path.join(tmpDir, 'live.json');
    try {
      const result = await runCheckLive({
        env: { FIREBASE_PROJECT_ID: 'demo', FIREBASE_API_KEY: 'key' },
        outputPath,
        log: { info: () => {}, error: () => {} },
        fetchImpl: async () => jsonResponse({}, 503),
      });
      assert.equal(result.ok, false);
      assert.equal(result.reason, 'firestore');
      await assert.rejects(() => readFile(outputPath, 'utf8'));
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
