// Unit tests for scripts/lib/validate.mjs (section 12.1).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHANNEL_LIMITS,
  PASSWORD_MIN_LENGTH,
  PLATFORMS,
  isHostnameForPlatform,
  isSafeHttpsUrl,
  isValidEmail,
  validateChannel,
} from '../scripts/lib/validate.mjs';

const VALID_YT_ID = 'UC' + 'aB12_-'.repeat(3) + 'xyZ9'; // 24 chars total

describe('isSafeHttpsUrl', () => {
  it('accepts valid https URLs', () => {
    assert.equal(isSafeHttpsUrl('https://www.youtube.com/@yousef'), true);
    assert.equal(isSafeHttpsUrl('https://twitch.tv/yousef_live'), true);
    assert.equal(isSafeHttpsUrl('  https://example.com/path?a=1#b  '), true);
  });

  it('rejects non-https, invalid, or credential-bearing URLs', () => {
    assert.equal(isSafeHttpsUrl('http://www.youtube.com/@yousef'), false);
    assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpsUrl('data:text/html,hi'), false);
    assert.equal(isSafeHttpsUrl('ftp://example.com/file'), false);
    assert.equal(isSafeHttpsUrl('https://user:pass@example.com/'), false);
    assert.equal(isSafeHttpsUrl('not a url'), false);
    assert.equal(isSafeHttpsUrl(''), false);
    assert.equal(isSafeHttpsUrl(null), false);
    assert.equal(isSafeHttpsUrl(42), false);
  });
});

describe('isValidEmail', () => {
  it('validates basic email formats', () => {
    assert.equal(isValidEmail('user@example.com'), true);
    assert.equal(isValidEmail('  a.b+c@sub.domain.eg '), true);
    assert.equal(isValidEmail('missing-at.com'), false);
    assert.equal(isValidEmail('user@'), false);
    assert.equal(isValidEmail(''), false);
    assert.equal(isValidEmail(undefined), false);
  });
});

describe('isHostnameForPlatform', () => {
  it('matches root domains and subdomains', () => {
    assert.equal(isHostnameForPlatform('youtube.com', 'youtube'), true);
    assert.equal(isHostnameForPlatform('www.youtube.com', 'youtube'), true);
    assert.equal(isHostnameForPlatform('m.youtube.com', 'youtube'), true);
    assert.equal(isHostnameForPlatform('youtu.be', 'youtube'), true);
    assert.equal(isHostnameForPlatform('twitch.tv', 'twitch'), true);
    assert.equal(isHostnameForPlatform('kick.com', 'kick'), true);
    assert.equal(isHostnameForPlatform('vm.tiktok.com', 'tiktok'), true);
    assert.equal(isHostnameForPlatform('fb.watch', 'facebook'), true);
    assert.equal(isHostnameForPlatform('www.instagram.com', 'instagram'), true);
  });

  it('rejects spoofing or mismatched domains', () => {
    assert.equal(isHostnameForPlatform('evil-youtube.com', 'youtube'), false);
    assert.equal(isHostnameForPlatform('youtube.com.evil.net', 'youtube'), false);
    assert.equal(isHostnameForPlatform('twitch.tv', 'youtube'), false);
    assert.equal(isHostnameForPlatform('example.com', 'other'), false);
  });
});

describe('validateChannel', () => {
  it('exposes spec constants', () => {
    assert.equal(PASSWORD_MIN_LENGTH, 8);
    assert.deepEqual(PLATFORMS, [
      'youtube',
      'twitch',
      'kick',
      'tiktok',
      'facebook',
      'instagram',
      'other',
    ]);
    assert.equal(CHANNEL_LIMITS.nameMax, 60);
    assert.equal(CHANNEL_LIMITS.orderMin, 0);
    assert.equal(CHANNEL_LIMITS.orderMax, 999);
  });

  it('accepts a valid channel with all optional identifiers', () => {
    const res = validateChannel({
      name: '  قناة يوسف الرئيسية  ',
      platform: 'youtube',
      url: 'https://www.youtube.com/@yousef',
      youtubeChannelId: VALID_YT_ID,
      twitchLogin: 'yousef_01',
      kickSlug: 'yousef-live_1',
      order: 5,
    });
    assert.equal(res.valid, true);
    assert.deepEqual(res.errors, {});
    assert.equal(res.value.name, 'قناة يوسف الرئيسية');
    assert.equal(res.value.platform, 'youtube');
    assert.equal(res.value.url, 'https://www.youtube.com/@yousef');
    assert.equal(res.value.youtubeChannelId, VALID_YT_ID);
    assert.equal(res.value.twitchLogin, 'yousef_01');
    assert.equal(res.value.kickSlug, 'yousef-live_1');
    assert.equal(res.value.order, 5);
  });

  it('accepts any safe https URL when platform is other', () => {
    const res = validateChannel({
      name: 'الموقع الرسمي',
      platform: 'other',
      url: 'https://yousef.example.org/stream',
      order: 0,
    });
    assert.equal(res.valid, true);
    assert.equal(res.value.url, 'https://yousef.example.org/stream');
  });

  it('omits empty optional identifiers', () => {
    const res = validateChannel({
      name: 'تيك توك',
      platform: 'tiktok',
      url: 'https://www.tiktok.com/@yousef',
      youtubeChannelId: '   ',
      twitchLogin: '',
      kickSlug: null,
      order: 999,
    });
    assert.equal(res.valid, true);
    assert.equal('youtubeChannelId' in res.value, false);
    assert.equal('twitchLogin' in res.value, false);
    assert.equal('kickSlug' in res.value, false);
  });

  it('rejects empty name and name longer than 60 chars', () => {
    const empty = validateChannel({
      name: '   ',
      platform: 'youtube',
      url: 'https://youtube.com/@a',
      order: 0,
    });
    assert.equal(empty.valid, false);
    assert.ok(empty.errors.name);

    const tooLong = validateChannel({
      name: 'أ'.repeat(61),
      platform: 'youtube',
      url: 'https://youtube.com/@a',
      order: 0,
    });
    assert.equal(tooLong.valid, false);
    assert.ok(tooLong.errors.name);
  });

  it('rejects invalid platform, http URL, and wrong platform domain', () => {
    const badPlatform = validateChannel({
      name: 'Test',
      platform: 'rumble',
      url: 'https://rumble.com/c/test',
      order: 1,
    });
    assert.equal(badPlatform.valid, false);
    assert.ok(badPlatform.errors.platform);

    const httpUrl = validateChannel({
      name: 'Test',
      platform: 'youtube',
      url: 'http://www.youtube.com/@test',
      order: 1,
    });
    assert.equal(httpUrl.valid, false);
    assert.ok(httpUrl.errors.url);

    const wrongDomain = validateChannel({
      name: 'Test',
      platform: 'twitch',
      url: 'https://www.youtube.com/@test',
      order: 1,
    });
    assert.equal(wrongDomain.valid, false);
    assert.ok(wrongDomain.errors.url);
  });

  it('rejects invalid YouTube ID, Twitch login, Kick slug, and order', () => {
    const badYt = validateChannel({
      name: 'YT',
      platform: 'youtube',
      url: 'https://youtube.com/@test',
      youtubeChannelId: 'UC123', // wrong length
      order: 1,
    });
    assert.equal(badYt.valid, false);
    assert.ok(badYt.errors.youtubeChannelId);

    const badTwitch = validateChannel({
      name: 'TW',
      platform: 'twitch',
      url: 'https://twitch.tv/test',
      twitchLogin: 'Invalid-Login!', // uppercase + disallowed chars
      order: 1,
    });
    assert.equal(badTwitch.valid, false);
    assert.ok(badTwitch.errors.twitchLogin);

    const badKick = validateChannel({
      name: 'Kick',
      platform: 'kick',
      url: 'https://kick.com/test',
      kickSlug: 'A', // too short and uppercase
      order: 1,
    });
    assert.equal(badKick.valid, false);
    assert.ok(badKick.errors.kickSlug);

    for (const badOrder of [-1, 1000, 1.5, NaN, '0']) {
      const res = validateChannel({
        name: 'Order',
        platform: 'other',
        url: 'https://example.com',
        order: badOrder,
      });
      assert.equal(res.valid, false);
      assert.ok(res.errors.order);
    }
  });
});
