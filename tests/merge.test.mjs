// Unit tests for scripts/lib/merge.mjs (FR-LIVE-RULE, section 5.3 & 12.1).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LIVE_TTL_MS,
  getAutoState,
  getEffectiveState,
  isLiveDataFresh,
  mergeChannels,
} from '../scripts/lib/merge.mjs';

const NOW = Date.parse('2026-12-28T12:00:00.000Z');
const freshIso = new Date(NOW - 5 * 60 * 1000).toISOString();
const boundaryIso = new Date(NOW - LIVE_TTL_MS).toISOString();
const staleIso = new Date(NOW - LIVE_TTL_MS - 1).toISOString();

describe('isLiveDataFresh', () => {
  it('accepts timestamps up to exactly 15 minutes old', () => {
    assert.equal(isLiveDataFresh({ updatedAt: freshIso }, NOW), true);
    assert.equal(isLiveDataFresh({ updatedAt: boundaryIso }, NOW), true);
  });

  it('rejects stale, missing, or malformed live data', () => {
    assert.equal(isLiveDataFresh({ updatedAt: staleIso }, NOW), false);
    assert.equal(isLiveDataFresh({ updatedAt: '' }, NOW), false);
    assert.equal(isLiveDataFresh({ updatedAt: 'not-a-date' }, NOW), false);
    assert.equal(isLiveDataFresh({}, NOW), false);
    assert.equal(isLiveDataFresh(null, NOW), false);
  });
});

describe('getAutoState', () => {
  it('returns autoLive true with safe URL when fresh and live', () => {
    const liveData = {
      updatedAt: freshIso,
      channels: {
        c1: { live: true, url: 'https://www.youtube.com/watch?v=abc123' },
      },
    };
    const res = getAutoState('c1', liveData, NOW);
    assert.equal(res.autoLive, true);
    assert.equal(res.autoUrl, 'https://www.youtube.com/watch?v=abc123');
    assert.equal(res.fresh, true);
  });

  it('drops unsafe auto URLs while preserving live state', () => {
    const liveData = {
      updatedAt: freshIso,
      channels: {
        c1: { live: true, url: 'javascript:alert(1)' },
      },
    };
    const res = getAutoState('c1', liveData, NOW);
    assert.equal(res.autoLive, true);
    assert.equal(res.autoUrl, null);
  });

  it('treats stale live.json as autoLive false', () => {
    const liveData = {
      updatedAt: staleIso,
      channels: {
        c1: { live: true, url: 'https://twitch.tv/yousef' },
      },
    };
    const res = getAutoState('c1', liveData, NOW);
    assert.equal(res.autoLive, false);
    assert.equal(res.autoUrl, null);
    assert.equal(res.fresh, false);
  });

  it('ignores missing channels, prototype keys, and live: false', () => {
    const liveData = {
      updatedAt: freshIso,
      channels: {
        c2: { live: false },
      },
    };
    assert.equal(getAutoState('c2', liveData, NOW).autoLive, false);
    assert.equal(getAutoState('missing', liveData, NOW).autoLive, false);
    assert.equal(getAutoState('toString', liveData, NOW).autoLive, false);
  });
});

describe('getEffectiveState', () => {
  const baseChannel = {
    id: 'c1',
    name: 'Yousef',
    platform: 'youtube',
    url: 'https://www.youtube.com/@yousef',
    order: 0,
    manualLive: false,
  };

  it('manualLive=false, autoLive=false => offline with channel URL', () => {
    const res = getEffectiveState(baseChannel, { updatedAt: freshIso, channels: {} }, NOW);
    assert.equal(res.manualLive, false);
    assert.equal(res.autoLive, false);
    assert.equal(res.effectiveLive, false);
    assert.equal(res.href, baseChannel.url);
  });

  it('manualLive=true, autoLive=false => live with channel URL', () => {
    const res = getEffectiveState(
      { ...baseChannel, manualLive: true },
      { updatedAt: staleIso, channels: { c1: { live: true, url: 'https://www.youtube.com/watch?v=old' } } },
      NOW
    );
    assert.equal(res.manualLive, true);
    assert.equal(res.autoLive, false);
    assert.equal(res.effectiveLive, true);
    assert.equal(res.href, baseChannel.url);
  });

  it('manualLive=false, autoLive=true => live with auto URL', () => {
    const res = getEffectiveState(
      baseChannel,
      { updatedAt: freshIso, channels: { c1: { live: true, url: 'https://www.youtube.com/watch?v=live1' } } },
      NOW
    );
    assert.equal(res.manualLive, false);
    assert.equal(res.autoLive, true);
    assert.equal(res.effectiveLive, true);
    assert.equal(res.href, 'https://www.youtube.com/watch?v=live1');
  });

  it('manualLive=true, autoLive=true => live with auto URL when available', () => {
    const res = getEffectiveState(
      { ...baseChannel, manualLive: true },
      { updatedAt: freshIso, channels: { c1: { live: true, url: 'https://www.youtube.com/watch?v=live2' } } },
      NOW
    );
    assert.equal(res.effectiveLive, true);
    assert.equal(res.href, 'https://www.youtube.com/watch?v=live2');
  });

  it('manualLive=false, autoLive=true without auto URL => live with channel URL', () => {
    const res = getEffectiveState(
      baseChannel,
      { updatedAt: freshIso, channels: { c1: { live: true } } },
      NOW
    );
    assert.equal(res.effectiveLive, true);
    assert.equal(res.href, baseChannel.url);
  });

  it('stale live.json with manualLive=false => offline', () => {
    const res = getEffectiveState(
      baseChannel,
      { updatedAt: staleIso, channels: { c1: { live: true, url: 'https://www.youtube.com/watch?v=stale' } } },
      NOW
    );
    assert.equal(res.effectiveLive, false);
    assert.equal(res.href, baseChannel.url);
  });
});

describe('mergeChannels', () => {
  it('sorts by order ascending without mutating input array', () => {
    const input = [
      { id: 'c3', name: 'C', platform: 'kick', url: 'https://kick.com/c', order: 10, manualLive: false },
      { id: 'c1', name: 'A', platform: 'twitch', url: 'https://twitch.tv/a', order: 1, manualLive: true },
      { id: 'c2', name: 'B', platform: 'tiktok', url: 'https://tiktok.com/@b', order: 1, manualLive: false },
    ];
    const snapshot = input.map((item) => item.id);
    const merged = mergeChannels(input, { updatedAt: freshIso, channels: {} }, NOW);
    assert.deepEqual(input.map((item) => item.id), snapshot);
    assert.deepEqual(merged.map((m) => m.channel.id), ['c1', 'c2', 'c3']);
    assert.equal(merged[0].state.effectiveLive, true);
    assert.equal(merged[1].state.effectiveLive, false);
  });
});
