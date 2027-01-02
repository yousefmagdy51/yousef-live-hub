// End-to-end tests for Yousef Live Hub (section 12.2).
// The tests run against the static server with:
//   - an in-browser fake Firebase backend injected before page scripts run
//     (tests/fake-backend.mjs), so no real project or network is needed;
//   - a routed live.json whose payload each test controls.
import { test, expect } from '@playwright/test';
import { installFakeBackend } from './fake-backend.mjs';
import { AI_REVIEW_ENDPOINT } from '../config.js';

const DB_KEY = '__ylh_fake_backend_v1';

const USER = {
  uid: 'user-1',
  email: 'viewer@example.com',
  password: 'password123',
  emailVerified: true,
};

const ADMIN = {
  uid: 'admin-1',
  email: 'admin@example.com',
  password: 'adminpass123',
  emailVerified: true,
  admin: true,
};

const UNVERIFIED_ADMIN = {
  uid: 'admin-2',
  email: 'newadmin@example.com',
  password: 'adminpass123',
  emailVerified: false,
  admin: true,
};

const GOOGLE_USER = {
  uid: 'google-1',
  email: 'google.user@example.com',
  emailVerified: true,
  displayName: 'Google User',
};

const AVATAR_USER = {
  uid: 'user-avatar',
  email: 'avatar@example.com',
  password: 'password123',
  emailVerified: true,
  displayName: 'يوسف',
  // Google profile photos are the only remote images allowed by the CSP.
  photoURL: 'https://lh3.googleusercontent.com/youssef.png',
};

const HELPER = {
  uid: 'helper-1',
  email: 'helper@example.com',
  password: 'helperpass123',
  emailVerified: true,
  displayName: 'مساعد',
};

const CHAT_MOD = {
  uid: 'mod-1',
  email: 'mod@example.com',
  password: 'modpass123',
  emailVerified: true,
  displayName: 'المشرف',
  admin: true,
  adminPermissions: ['chatBan', 'chatDelete'],
};

const SEED_CHAT_MESSAGE = {
  id: 'msg-seed-1',
  text: 'رسالة من عضو',
  uid: USER.uid,
  displayName: 'viewer',
  createdAt: '2026-12-30T10:00:00.000Z',
};

const APP_SHARE_URL = 'https://yousefmagdy51.github.io/yousef-live-hub/';

const YT_CHANNEL = {
  id: 'ch-youtube',
  name: 'قناة اليوتيوب',
  platform: 'youtube',
  url: 'https://www.youtube.com/@yousef',
  youtubeChannelId: `UC${'a'.repeat(22)}`,
  order: 1,
};

const TWITCH_CHANNEL = {
  id: 'ch-twitch',
  name: 'قناة تويتش',
  platform: 'twitch',
  url: 'https://www.twitch.tv/yousef_live',
  twitchLogin: 'yousef_live',
  order: 2,
};

const MANUAL_TIKTOK = {
  id: 'ch-manual',
  name: 'قناة تيك توك',
  platform: 'tiktok',
  url: 'https://www.tiktok.com/@yousef',
  order: 3,
  manualLive: true,
};

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MINUTE_MS = 60 * 1000;
const freshIso = (offsetMs = 0) => new Date(Date.now() - offsetMs).toISOString();
const emptyLive = () => ({ updatedAt: freshIso(), channels: {} });

/**
 * Inject the fake backend and intercept live.json for this page.
 * By default the built-in default channels are stubbed out so each test controls
 * the exact channel list; pass `defaultChannels: true` to load the real ones.
 * The tournament registration endpoint is empty unless `tournamentEndpoint` is
 * passed, so tests never make a real Worker request.
 * Returns a controller to swap the live.json payload (null = HTTP 503).
 */
async function setupApp(
  page,
  {
    seed = {},
    live = emptyLive(),
    defaultChannels = false,
    tournamentEndpoint = '',
    supportConfig = {},
  } = {}
) {
  await page.addInitScript(installFakeBackend, seed);
  if (!defaultChannels) {
    await page.route('**/default-channels.mjs', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/javascript; charset=utf-8',
        body: 'export const DEFAULT_CHANNELS = Object.freeze([]);',
      });
    });
  }
  await page.route('**/tournament-config.js', async (route) => {
    const config = {
      discordInviteUrl: 'https://discord.gg/KwyqKfuC6M',
      discordServerName: 'JOE',
      discordChannelName: 'بطولات',
      registrationEndpoint: tournamentEndpoint,
    };
    await route.fulfill({
      status: 200,
      contentType: 'text/javascript; charset=utf-8',
      body: `export const tournamentConfig = Object.freeze(${JSON.stringify(config)});`,
    });
  });
  await page.route('**/support-config.js', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/javascript; charset=utf-8',
      body: `export const supportConfig = Object.freeze(${JSON.stringify(supportConfig)});`,
    });
  });
  let payload = live;
  await page.route('**/live.json*', async (route) => {
    if (payload === null) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'unavailable' }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(payload),
    });
  });
  return {
    setLive(next) {
      payload = next;
    },
  };
}

function readDb(page) {
  return page.evaluate((key) => JSON.parse(window.localStorage.getItem(key)), DB_KEY);
}

async function fillLogin(page, email, password) {
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.locator('#login-submit').click();
}

async function loginAs(page, user) {
  await expect(page.locator('#auth-screen')).toBeVisible();
  await fillLogin(page, user.email, user.password);
  await expect(page.locator('#home-screen')).toBeVisible();
}

async function logout(page) {
  await page.locator('#logout-btn').click();
  await expect(page.locator('#auth-screen')).toBeVisible();
}

const APP_ORIGIN = 'http://127.0.0.1:4173';
const AI_NOT_CONFIGURED =
  'مساعد الـ AI مش متفعّل لسه: لازم يتضاف مفتاح Gemini في إعدادات الـ Worker.';

/**
 * Mock the Cloudflare Worker AI review endpoint (config.js AI_REVIEW_ENDPOINT).
 * `state.configured` controls GET /health; `state.reply` (object or function
 * receiving the parsed request body) controls POST /review. All requests are
 * recorded in `state.healthCalls` and `state.reviewCalls`.
 */
async function mockAiWorker(page, { configured = true, reply } = {}) {
  const state = {
    healthCalls: [],
    reviewCalls: [],
    configured,
    reply: reply || { status: 200, body: { ok: true, reviewed: 0, summary: '', flags: [] } },
  };
  const cors = {
    'Access-Control-Allow-Origin': APP_ORIGIN,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
  };
  await page.route(`${AI_REVIEW_ENDPOINT}/**`, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    const { pathname } = new URL(request.url());
    if (pathname === '/health') {
      state.healthCalls.push({ headers: request.headers() });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ ok: true, service: 'ylh-ai', configured: state.configured }),
      });
      return;
    }
    if (pathname === '/review') {
      const body = request.postDataJSON();
      state.reviewCalls.push({ headers: request.headers(), body });
      const replyValue =
        typeof state.reply === 'function' ? state.reply(body) : state.reply;
      await route.fulfill({
        status: replyValue.status || 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(replyValue.body),
      });
      return;
    }
    await route.fulfill({ status: 404, headers: cors, body: '{}' });
  });
  return state;
}

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

test('login screen comes first, guests see no channels, and login shows them', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [TWITCH_CHANNEL, YT_CHANNEL] } });
  await page.goto('/');

  await expect(page.locator('#auth-screen')).toBeVisible();
  await expect(page.locator('#home-screen')).toBeHidden();
  await expect(page.locator('#admin-screen')).toBeHidden();
  await expect(page.locator('#loading-screen')).toBeHidden();
  await expect(page.locator('#login-form')).toBeVisible();
  await expect(page.locator('#register-form')).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');

  // Landing page shows a public preview of the channels for guests, while the
  // signed-in home list stays empty until login.
  await expect(page.locator('#public-channels-list .channel-card')).toHaveCount(2);
  await expect(page.locator('#public-channels-list .channel-name')).toHaveText([
    YT_CHANNEL.name,
    TWITCH_CHANNEL.name,
  ]);
  await expect(page.locator('#channels-list .channel-card')).toHaveCount(0);
  await expect(page.locator('#channels-list')).toBeHidden();

  await loginAs(page, USER);
  await expect(page.locator('#auth-screen')).toBeHidden();
  await expect(page.locator('#home-user-email')).toHaveText(USER.email);
  await expect(page.locator('#verify-notice')).toBeHidden();
  await expect(page.locator('#admin-open-btn')).toBeHidden();

  // Channels are sorted by order (youtube = 1, twitch = 2).
  const cards = page.locator('#channels-list .channel-card');
  await expect(cards).toHaveCount(2);
  await expect(cards.locator('.channel-name')).toHaveText([YT_CHANNEL.name, TWITCH_CHANNEL.name]);

  const first = cards.nth(0);
  await expect(first).toHaveAttribute('href', YT_CHANNEL.url);
  await expect(first).toHaveAttribute('target', '_blank');
  await expect(first).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(first.locator('.platform-tag')).toHaveText('YouTube');
  await expect(first.locator('.live-badge')).toHaveCount(0);
  await expect(cards.nth(1)).toHaveAttribute('href', TWITCH_CHANNEL.url);
  await expect(cards.nth(1).locator('.platform-tag')).toHaveText('Twitch');

  // No channel is live, so the live section stays hidden.
  await expect(page.locator('#live-section')).toBeHidden();
  await expect(page.locator('#live-unavailable')).toBeHidden();
  await expect(page.locator('#live-status-line')).toBeVisible();
  await expect(page.locator('#live-status-line')).toContainText('آخر تحديث لحالة اللايف: دلوقتي');

  // The privacy link is visible in the shared footer.
  await expect(page.locator('.site-footer a[href="privacy.html"]')).toBeVisible();
});

test('a second TikTok channel and a WhatsApp link are supported alongside existing channels', async ({ page }) => {
  const SECOND_TIKTOK = {
    id: 'ch-tiktok-2',
    name: 'قناة تيك توك التانية',
    platform: 'tiktok',
    url: 'https://www.tiktok.com/@yousef2',
    order: 4,
  };
  const WHATSAPP_CHANNEL = {
    id: 'ch-whatsapp',
    name: 'جروب واتساب',
    platform: 'other',
    url: 'https://wa.me/201000000000',
    order: 5,
  };
  const PLAIN_OTHER = {
    id: 'ch-other',
    name: 'موقع شخصي',
    platform: 'other',
    url: 'https://example.com/yousef',
    order: 6,
  };
  await setupApp(page, {
    seed: {
      users: [USER],
      channels: [MANUAL_TIKTOK, SECOND_TIKTOK, WHATSAPP_CHANNEL, PLAIN_OTHER],
    },
  });
  await page.goto('/');

  // The public landing preview uses the same platform labels.
  const publicCards = page.locator('#public-channels-list .channel-card');
  await expect(publicCards).toHaveCount(4);
  await expect(publicCards.nth(2).locator('.platform-tag')).toHaveText('WhatsApp');

  await loginAs(page, USER);
  const cards = page.locator('#channels-list .channel-card');
  await expect(cards).toHaveCount(4);

  // Two separate TikTok channels can coexist, each with its own live state.
  const tiktokCards = cards.filter({ has: page.locator('.platform-tag', { hasText: 'TikTok' }) });
  await expect(tiktokCards).toHaveCount(2);
  await expect(tiktokCards.locator('.channel-name')).toHaveText([MANUAL_TIKTOK.name, SECOND_TIKTOK.name]);
  await expect(tiktokCards.nth(0)).toHaveClass(/is-live/);
  await expect(tiktokCards.nth(1)).not.toHaveClass(/is-live/);

  // WhatsApp saved under "other" gets the WhatsApp label, color token and icon.
  const whatsapp = cards.filter({ hasText: WHATSAPP_CHANNEL.name });
  await expect(whatsapp).toHaveAttribute('data-platform', 'whatsapp');
  await expect(whatsapp).toHaveAttribute('href', WHATSAPP_CHANNEL.url);
  await expect(whatsapp.locator('.platform-tag')).toHaveText('WhatsApp');
  await expect(whatsapp.locator('.platform-icon svg')).toHaveCount(1);

  // Any other "other" channel keeps the generic label.
  const other = cards.filter({ hasText: PLAIN_OTHER.name });
  await expect(other).toHaveAttribute('data-platform', 'other');
  await expect(other.locator('.platform-tag')).toHaveText('أخرى');
});

test('built-in TikTok and WhatsApp channels ship with the app and merge with Firestore channels', async ({ page }) => {
  const BUILTIN_TIKTOK = { name: 'Ci9・MGRIM', url: 'https://www.tiktok.com/@mgrim.ci9' };
  const BUILTIN_WHATSAPP = {
    name: 'Ci9٠joe and Ci9٠mogrem',
    url: 'https://whatsapp.com/channel/0029VbDIKA8CcW4gzBUFFx3B',
  };
  await setupApp(page, {
    seed: { users: [USER, ADMIN], channels: [YT_CHANNEL, MANUAL_TIKTOK] },
    defaultChannels: true,
  });
  await page.goto('/');

  // Guests already see the merged list on the public landing preview.
  const publicCards = page.locator('#public-channels-list .channel-card');
  await expect(publicCards).toHaveCount(4);
  await expect(publicCards.locator('.channel-name')).toHaveText([
    YT_CHANNEL.name,
    MANUAL_TIKTOK.name,
    BUILTIN_TIKTOK.name,
    BUILTIN_WHATSAPP.name,
  ]);
  await expect(publicCards.nth(1).locator('.platform-tag')).toHaveText('TikTok');
  await expect(publicCards.nth(2).locator('.platform-tag')).toHaveText('TikTok');
  await expect(publicCards.nth(2)).toHaveAttribute('data-platform', 'tiktok');
  await expect(publicCards.nth(2)).toHaveAttribute('href', BUILTIN_TIKTOK.url);
  await expect(publicCards.nth(3).locator('.platform-tag')).toHaveText('WhatsApp');
  await expect(publicCards.nth(3)).toHaveAttribute('data-platform', 'whatsapp');
  await expect(publicCards.nth(3)).toHaveAttribute('href', BUILTIN_WHATSAPP.url);

  await loginAs(page, USER);
  const cards = page.locator('#channels-list .channel-card');
  await expect(cards).toHaveCount(4);
  await expect(cards.locator('.channel-name')).toHaveText([
    YT_CHANNEL.name,
    MANUAL_TIKTOK.name,
    BUILTIN_TIKTOK.name,
    BUILTIN_WHATSAPP.name,
  ]);
  // Built-in channels are not live on their own; manual live stays per stored channel.
  await expect(page.locator('#live-list .channel-card')).toHaveCount(1);
  await expect(cards.filter({ hasText: BUILTIN_TIKTOK.name })).not.toHaveClass(/is-live/);
  await expect(cards.filter({ hasText: BUILTIN_WHATSAPP.name })).not.toHaveClass(/is-live/);
  await logout(page);

  // The admin dashboard lists Firestore channels only and explains the built-ins.
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await expect(page.locator('#admin-channels-list .admin-item')).toHaveCount(2);
  await expect(page.locator('#admin-defaults-note')).toBeVisible();
  await expect(page.locator('#admin-defaults-list')).toContainText(BUILTIN_TIKTOK.name);
  await expect(page.locator('#admin-defaults-list')).toContainText(BUILTIN_WHATSAPP.name);
});

test('channel cards show the real channel name next to each icon like the Facebook page', async ({ page }) => {
  const REAL_CHANNELS = [
    { id: 'ch-real-yt', name: 'يوتيوب', platform: 'youtube', url: 'https://www.youtube.com/@Ci9.ESPORTS', order: 1 },
    { id: 'ch-real-tt', name: 'تيك توك', platform: 'tiktok', url: 'https://www.tiktok.com/@ci9.joe', order: 2 },
    { id: 'ch-real-dc', name: 'ديسكورد', platform: 'other', url: 'https://discord.gg/Z9b7CXcEC7', order: 3 },
    { id: 'ch-real-fb', name: 'Ci9.Joe', platform: 'facebook', url: 'https://www.facebook.com/share/1AWp8DD6GD/', order: 4 },
    // A different channel that happens to use a generic name is not renamed.
    { id: 'ch-other-yt', name: 'يوتيوب', platform: 'youtube', url: 'https://www.youtube.com/@someone-else', order: 5 },
  ];
  const EXPECTED_NAMES = [
    'Ci9 • joe',
    'Ci9. joe',
    'MOGREM',
    'Ci9.Joe',
    'يوتيوب',
    'Ci9・MGRIM',
    'Ci9٠joe and Ci9٠mogrem',
  ];
  await setupApp(page, { seed: { users: [USER], channels: REAL_CHANNELS }, defaultChannels: true });
  await page.goto('/');

  const publicCards = page.locator('#public-channels-list .channel-card');
  await expect(publicCards).toHaveCount(EXPECTED_NAMES.length);
  await expect(publicCards.locator('.channel-name')).toHaveText(EXPECTED_NAMES);
  // URLs and platform tags stay untouched; only the displayed name changes.
  await expect(publicCards.nth(0)).toHaveAttribute('href', 'https://www.youtube.com/@Ci9.ESPORTS');
  await expect(publicCards.nth(0).locator('.platform-tag')).toHaveText('YouTube');
  await expect(publicCards.nth(2).locator('.platform-tag')).toHaveText('Discord');

  await loginAs(page, USER);
  const cards = page.locator('#channels-list .channel-card');
  await expect(cards).toHaveCount(EXPECTED_NAMES.length);
  await expect(cards.locator('.channel-name')).toHaveText(EXPECTED_NAMES);
});

test('a Firestore channel replaces the built-in channel with the same URL', async ({ page }) => {
  const FIRESTORE_TIKTOK = {
    id: 'ch-firestore-tiktok-2',
    name: 'تيك توك الجديد',
    platform: 'tiktok',
    // Same link the admin received, including tracking query parameters.
    url: 'https://www.tiktok.com/@mgrim.ci9?is_from_webapp=1&sender_device=pc',
    order: 25,
  };
  const FIRESTORE_WHATSAPP = {
    id: 'ch-firestore-whatsapp',
    name: 'جروب الواتساب',
    platform: 'other',
    url: 'https://WhatsApp.com/channel/0029VbDIKA8CcW4gzBUFFx3B/',
    order: 35,
  };
  await setupApp(page, {
    seed: { users: [USER], channels: [YT_CHANNEL, FIRESTORE_TIKTOK, FIRESTORE_WHATSAPP] },
    defaultChannels: true,
  });
  await page.goto('/');

  const publicCards = page.locator('#public-channels-list .channel-card');
  await expect(publicCards).toHaveCount(3);
  await expect(publicCards.locator('.channel-name')).toHaveText([
    YT_CHANNEL.name,
    FIRESTORE_TIKTOK.name,
    FIRESTORE_WHATSAPP.name,
  ]);
  await expect(publicCards.nth(2).locator('.platform-tag')).toHaveText('WhatsApp');

  await loginAs(page, USER);
  const cards = page.locator('#channels-list .channel-card');
  await expect(cards).toHaveCount(3);
  await expect(cards.filter({ hasText: 'Ci9・MGRIM' })).toHaveCount(0);
  await expect(cards.filter({ hasText: 'Ci9٠joe and Ci9٠mogrem' })).toHaveCount(0);
  await expect(cards.filter({ hasText: FIRESTORE_WHATSAPP.name })).toHaveCount(1);
});

test('switching to register creates an account and shows the verification notice', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER] } });
  await page.goto('/');
  await expect(page.locator('#auth-screen')).toBeVisible();

  // Switch login -> register.
  await page.locator('#tab-register').click();
  await expect(page.locator('#register-form')).toBeVisible();
  await expect(page.locator('#login-form')).toBeHidden();
  await expect(page.locator('#tab-register')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#tab-login')).toHaveAttribute('aria-selected', 'false');

  // A short password is rejected client-side (minimum 8 characters).
  await page.locator('#register-email').fill('new.user@example.com');
  await page.locator('#register-password').fill('short');
  await page.locator('#register-submit').click();
  await expect(page.locator('#register-message')).toBeVisible();
  await expect(page.locator('#register-message')).toContainText('8 حروف');
  await expect(page.locator('#auth-screen')).toBeVisible();

  // An already registered email shows the Arabic Firebase error.
  await page.locator('#register-email').fill(USER.email);
  await page.locator('#register-password').fill('password123');
  await page.locator('#register-submit').click();
  await expect(page.locator('#register-message')).toHaveText('الإيميل ده مستخدم قبل كده');
  await expect(page.locator('#auth-screen')).toBeVisible();

  // A valid registration signs the user in and shows the verification notice.
  await page.locator('#register-email').fill('new.user@example.com');
  await page.locator('#register-password').fill('password123');
  await page.locator('#register-submit').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#home-user-email')).toHaveText('new.user@example.com');
  await expect(page.locator('#verify-notice')).toBeVisible();
  await expect(page.locator('#verify-notice')).toContainText('إيميلك لسه مش متأكد');
  await expect(page.locator('#admin-open-btn')).toBeHidden();
  await expect(page.locator('#channels-empty')).toBeVisible();
  await expect(page.locator('#channels-empty')).toHaveText('مفيش قنوات لسه');

  const db = await readDb(page);
  expect(db.verificationEmails).toBe(1);
  expect(db.users.some((u) => u.email === 'new.user@example.com' && u.emailVerified === false)).toBe(true);
  expect(db.sessionUid).not.toBe(USER.uid);

  // Logout returns to the login tab; switching tabs back works.
  await logout(page);
  await expect(page.locator('#login-form')).toBeVisible();
  await page.locator('#tab-register').click();
  await expect(page.locator('#register-form')).toBeVisible();
  await page.locator('#tab-login').click();
  await expect(page.locator('#login-form')).toBeVisible();
  await expect(page.locator('#register-form')).toBeHidden();
});

test('wrong credentials show an Arabic error and stay on the login screen', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER] } });
  await page.goto('/');

  // Client-side email format check.
  await page.locator('#login-email').fill('not-an-email');
  await page.locator('#login-password').fill('whatever');
  await page.locator('#login-submit').click();
  await expect(page.locator('#login-message')).toHaveText('اكتب إيميل صحيح');

  // Wrong password for a real account.
  await fillLogin(page, USER.email, 'wrong-password');
  await expect(page.locator('#login-message')).toHaveText('الإيميل أو الباسورد غلط');
  await expect(page.locator('#auth-screen')).toBeVisible();
  await expect(page.locator('#home-screen')).toBeHidden();

  // Unknown account gets the exact same message (no account enumeration).
  await fillLogin(page, 'ghost@example.com', 'password123');
  await expect(page.locator('#login-message')).toHaveText('الإيميل أو الباسورد غلط');
  await expect(page.locator('#auth-screen')).toBeVisible();
});

test('forgot password shows the same neutral confirmation for known and unknown emails', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER] } });
  await page.goto('/');

  await page.locator('#forgot-link').click();
  await expect(page.locator('#forgot-form')).toBeVisible();
  await expect(page.locator('#login-form')).toBeHidden();
  await expect(page.locator('#auth-tabs')).toBeHidden();
  await expect(page.locator('#google-btn')).toBeHidden();
  await expect(page.locator('#auth-divider')).toBeHidden();

  const neutralMessage = 'لو الإيميل ده مسجل عندنا، هيوصلك عليه لينك إعادة تعيين الباسورد.';

  await page.locator('#forgot-email').fill(USER.email);
  await page.locator('#forgot-submit').click();
  await expect(page.locator('#forgot-message')).toHaveText(neutralMessage);
  await expect(page.locator('#forgot-message')).toHaveClass(/is-success/);

  await page.locator('#forgot-email').fill('unknown@example.com');
  await page.locator('#forgot-submit').click();
  await expect(page.locator('#forgot-message')).toHaveText(neutralMessage);

  // Both requests reached the backend, so the message is genuinely identical.
  await expect
    .poll(async () => (await readDb(page)).resetRequests)
    .toBe(2);
  const db = await readDb(page);
  expect(db.resetEmails).toEqual([USER.email, 'unknown@example.com']);

  await page.locator('#forgot-back').click();
  await expect(page.locator('#login-form')).toBeVisible();
  await expect(page.locator('#auth-tabs')).toBeVisible();
  await expect(page.locator('#google-btn')).toBeVisible();
  await expect(page.locator('#auth-divider')).toBeVisible();
});

// ---------------------------------------------------------------------------
// Live status rule
// ---------------------------------------------------------------------------

test('live section follows the live rule: fresh auto, URL fallback, stale ignored', async ({ page }) => {
  const live = await setupApp(page, {
    seed: { users: [USER], channels: [YT_CHANNEL, TWITCH_CHANNEL] },
    live: {
      updatedAt: freshIso(),
      channels: {
        // Auto live URL differs from the channel URL to prove it is preferred.
        [TWITCH_CHANNEL.id]: { live: true, url: 'https://www.twitch.tv/yousef_live?ref=live' },
        // No live URL -> must fall back to the channel URL.
        [YT_CHANNEL.id]: { live: true },
      },
    },
  });
  await page.goto('/');
  await loginAs(page, USER);

  const liveSection = page.locator('#live-section');
  const liveCards = page.locator('#live-list .channel-card');
  await expect(liveSection).toBeVisible();
  await expect(liveSection.locator('.section-title')).toContainText('لايف دلوقتي');
  await expect(liveCards).toHaveCount(2);
  await expect(liveCards.locator('.channel-name')).toHaveText([YT_CHANNEL.name, TWITCH_CHANNEL.name]);
  await expect(liveCards.locator('.live-badge')).toHaveCount(2);
  await expect(liveCards.nth(0)).toHaveAttribute('href', YT_CHANNEL.url);
  await expect(liveCards.nth(1)).toHaveAttribute('href', 'https://www.twitch.tv/yousef_live?ref=live');
  await expect(liveCards.nth(1)).toHaveClass(/is-live/);

  // The same channels are flagged live in the full channels list.
  const allCards = page.locator('#channels-list .channel-card');
  await expect(allCards).toHaveCount(2);
  await expect(allCards.nth(0)).toHaveClass(/is-live/);
  await expect(allCards.nth(1)).toHaveClass(/is-live/);
  await expect(page.locator('#live-unavailable')).toBeHidden();

  // All offline -> live section hides and cards lose the live state.
  live.setLive({
    updatedAt: freshIso(),
    channels: {
      [TWITCH_CHANNEL.id]: { live: false },
      [YT_CHANNEL.id]: { live: false },
    },
  });
  await page.locator('#refresh-live-btn').click();
  await expect(liveSection).toBeHidden();
  await expect(page.locator('#live-list .channel-card')).toHaveCount(0);
  await expect(allCards.nth(0)).not.toHaveClass(/is-live/);
  await expect(allCards.nth(1)).not.toHaveClass(/is-live/);

  // Fresh again -> live section comes back.
  live.setLive({
    updatedAt: freshIso(),
    channels: { [TWITCH_CHANNEL.id]: { live: true } },
  });
  await page.locator('#refresh-live-btn').click();
  await expect(liveSection).toBeVisible();
  await expect(liveCards).toHaveCount(1);
  await expect(liveCards.first()).toHaveAttribute('href', TWITCH_CHANNEL.url);

  // Older than 15 minutes -> auto state is ignored completely.
  live.setLive({
    updatedAt: freshIso(16 * MINUTE_MS),
    channels: { [TWITCH_CHANNEL.id]: { live: true } },
  });
  await page.locator('#refresh-live-btn').click();
  await expect(liveSection).toBeHidden();
  await expect(page.locator('#live-list .channel-card')).toHaveCount(0);
  await expect(page.locator('#live-status-line')).toContainText('قديمة');
  await expect(allCards.nth(1)).not.toHaveClass(/is-live/);
});

test('manual live keeps a channel live and live.json failure falls back gracefully', async ({ page }) => {
  const live = await setupApp(page, {
    seed: { users: [USER], channels: [MANUAL_TIKTOK, YT_CHANNEL] },
    live: {
      updatedAt: freshIso(),
      channels: { [YT_CHANNEL.id]: { live: true } },
    },
  });
  await page.goto('/');
  await loginAs(page, USER);

  const liveCards = page.locator('#live-list .channel-card');
  await expect(page.locator('#live-section')).toBeVisible();
  await expect(liveCards).toHaveCount(2); // manual TikTok + auto YouTube
  await expect(page.locator('#live-unavailable')).toBeHidden();
  const tiktokCard = liveCards.filter({ hasText: MANUAL_TIKTOK.name });
  await expect(tiktokCard).toHaveCount(1);
  await expect(tiktokCard).toHaveAttribute('href', MANUAL_TIKTOK.url);
  const youtubeCard = liveCards.filter({ hasText: YT_CHANNEL.name });
  await expect(youtubeCard).toHaveCount(1);
  await expect(youtubeCard).toHaveAttribute('href', YT_CHANNEL.url);

  // live.json now fails: an Arabic notice appears, manual live stays,
  // automatic live disappears (manual state only).
  live.setLive(null);
  await page.locator('#refresh-live-btn').click();
  await expect(page.locator('#live-unavailable')).toBeVisible();
  await expect(page.locator('#live-unavailable')).toHaveText('حالة اللايف التلقائية مش متاحة دلوقتي');
  await expect(page.locator('#live-status-line')).toBeHidden();
  await expect(liveCards).toHaveCount(1);
  await expect(liveCards.first().locator('.channel-name')).toHaveText(MANUAL_TIKTOK.name);
  await expect(liveCards.first()).toHaveAttribute('href', MANUAL_TIKTOK.url);

  // The all-channels list still shows both channels from Firestore.
  const allCards = page.locator('#channels-list .channel-card');
  await expect(allCards).toHaveCount(2);
  await expect(allCards.filter({ hasText: MANUAL_TIKTOK.name })).toHaveClass(/is-live/);
  await expect(allCards.filter({ hasText: YT_CHANNEL.name })).not.toHaveClass(/is-live/);

  // Recovery: when live.json works again the notice disappears.
  live.setLive({ updatedAt: freshIso(), channels: {} });
  await page.locator('#refresh-live-btn').click();
  await expect(page.locator('#live-unavailable')).toBeHidden();
  await expect(page.locator('#live-status-line')).toBeVisible();
  await expect(liveCards).toHaveCount(1);
  await expect(liveCards.first().locator('.channel-name')).toHaveText(MANUAL_TIKTOK.name);
});

// ---------------------------------------------------------------------------
// Admin access and channel management
// ---------------------------------------------------------------------------

test('admin button and admin panel are restricted to verified admins', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER, UNVERIFIED_ADMIN, ADMIN], channels: [YT_CHANNEL] },
  });
  await page.goto('/');

  // --- Normal user: no button, direct #admin navigation is rejected.
  await loginAs(page, USER);
  await expect(page.locator('#admin-open-btn')).toBeHidden();
  await page.evaluate(() => {
    window.location.hash = '#admin';
  });
  await expect(page.locator('#toast')).toBeVisible();
  await expect(page.locator('#toast')).toContainText('مش مسموح لك بالدخول للوحة التحكم');
  await expect(page.locator('#admin-screen')).toBeHidden();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
  await logout(page);

  // --- Admin whose email is not verified yet: button visible, panel blocked.
  await loginAs(page, UNVERIFIED_ADMIN);
  await expect(page.locator('#admin-open-btn')).toBeVisible();
  await expect(page.locator('#verify-notice')).toBeVisible();
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#toast')).toContainText('لازم تأكد إيميلك الأول');
  await expect(page.locator('#admin-screen')).toBeHidden();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
  await logout(page);

  // --- Verified admin: button opens the panel and the back button returns.
  await loginAs(page, ADMIN);
  await expect(page.locator('#admin-open-btn')).toBeVisible();
  await expect(page.locator('#verify-notice')).toBeHidden();
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await expect(page.locator('#home-screen')).toBeHidden();
  await expect(page.locator('#admin-channels-list .admin-item')).toHaveCount(1);
  await expect(page.locator('#admin-channels-list .admin-item-name')).toHaveText(YT_CHANNEL.name);
  await page.locator('#admin-back-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#admin-screen')).toBeHidden();
  await expect(page.locator('#home-user-email')).toHaveText(ADMIN.email);
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
});

test('home bottom nav scrolls between home and account and hides stats for non-admins', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER], channels: [YT_CHANNEL, TWITCH_CHANNEL] },
  });
  await page.goto('/');
  await loginAs(page, USER);

  // Regular users never get the stats (admin) tab.
  await expect(page.locator('#bottom-nav-stats')).toBeHidden();
  await expect(page.locator('#bottom-nav-home')).toHaveClass(/is-active/);
  await expect(page.locator('#bottom-nav-home')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#bottom-nav-account')).not.toHaveAttribute('aria-current', 'page');

  // "حسابي" scrolls to the account zone and marks itself active.
  await page.locator('#bottom-nav-account').click();
  await expect(page.locator('#bottom-nav-account')).toHaveClass(/is-active/);
  await expect(page.locator('#bottom-nav-home')).not.toHaveClass(/is-active/);
  await expect(page.locator('#account-zone')).toBeInViewport();

  // "الرئيسية" returns to the top and restores the active state.
  await page.locator('#bottom-nav-home').click();
  await expect(page.locator('#bottom-nav-home')).toHaveClass(/is-active/);
  await expect(page.locator('#bottom-nav-home')).toHaveAttribute('aria-current', 'page');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('admin bottom nav stats tab opens the admin panel and resets to home on return', async ({ page }) => {
  await setupApp(page, { seed: { users: [ADMIN], channels: [YT_CHANNEL] } });
  await page.goto('/');
  await loginAs(page, ADMIN);

  await expect(page.locator('#bottom-nav-stats')).toBeVisible();
  await page.locator('#bottom-nav-stats').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await expect(page.locator('#home-screen')).toBeHidden();

  await page.locator('#admin-back-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#bottom-nav-home')).toHaveClass(/is-active/);
  await expect(page.locator('#bottom-nav-account')).not.toHaveClass(/is-active/);
});

test('admin form rejects invalid channels and saves valid ones', async ({ page }) => {
  await setupApp(page, { seed: { users: [ADMIN], channels: [] } });
  await page.goto('/');
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await expect(page.locator('#admin-empty')).toBeVisible();
  await expect(page.locator('#admin-empty')).toHaveText('مفيش قنوات لسه');
  await expect(page.locator('#channel-form-title')).toHaveText('إضافة قناة جديدة');

  // 1) Empty submit: every required field reports an Arabic error.
  await page.locator('#channel-submit').click();
  await expect(page.locator('#err-channel-name')).toHaveText('اكتب اسم القناة');
  await expect(page.locator('#err-channel-platform')).toHaveText('اختار منصة من القائمة');
  await expect(page.locator('#err-channel-url')).toHaveText('اكتب رابط القناة');
  await expect(page.locator('#err-channel-order')).toHaveText('الترتيب لازم يكون رقم صحيح من 0 لـ 999');
  await expect(page.locator('#channel-name')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#toast')).toContainText('راجع الحقول المطلوبة');
  await expect(page.locator('#admin-channels-list .admin-item')).toHaveCount(0);
  let db = await readDb(page);
  expect(Object.keys(db.channels)).toHaveLength(0);

  // 2) http URL is rejected (https only).
  await page.locator('#channel-name').fill('قناة غلط');
  await page.locator('#channel-platform').selectOption('youtube');
  await page.locator('#channel-url').fill('http://www.youtube.com/@demo');
  await page.locator('#channel-order').fill('1');
  await expect(page.locator('#err-channel-name')).toBeHidden();
  await page.locator('#channel-submit').click();
  await expect(page.locator('#err-channel-url')).toBeVisible();
  await expect(page.locator('#err-channel-url')).toContainText('https://');
  db = await readDb(page);
  expect(Object.keys(db.channels)).toHaveLength(0);

  // 3) Platform / domain mismatch is rejected.
  await page.locator('#channel-url').fill('https://www.twitch.tv/someone');
  await page.locator('#channel-submit').click();
  await expect(page.locator('#err-channel-url')).toContainText('دومين');
  db = await readDb(page);
  expect(Object.keys(db.channels)).toHaveLength(0);

  // 3b) Lookalike domains do not count as the platform domain.
  await page.locator('#channel-url').fill('https://www.youtube.com.evil.example/@demo');
  await page.locator('#channel-submit').click();
  await expect(page.locator('#err-channel-url')).toContainText('دومين');
  db = await readDb(page);
  expect(Object.keys(db.channels)).toHaveLength(0);

  // 4) Invalid optional identifier is rejected.
  await page.locator('#channel-url').fill('https://www.youtube.com/@demo');
  await page.locator('#channel-youtube-id').fill('bad-channel-id');
  await page.locator('#channel-submit').click();
  await expect(page.locator('#err-channel-youtube-id')).toBeVisible();
  await expect(page.locator('#err-channel-youtube-id')).toContainText('UC');
  db = await readDb(page);
  expect(Object.keys(db.channels)).toHaveLength(0);

  // 5) Valid Twitch channel is saved with a client-side UUID v4.
  await page.locator('#channel-name').fill('قناتي على تويتش');
  await page.locator('#channel-platform').selectOption('twitch');
  await page.locator('#channel-url').fill('https://www.twitch.tv/yousef_live');
  await page.locator('#channel-youtube-id').fill('');
  await page.locator('#channel-twitch-login').fill('yousef_live');
  await page.locator('#channel-order').fill('3');
  await page.locator('#channel-submit').click();

  await expect(page.locator('#toast')).toHaveText('تمت إضافة القناة');
  const items = page.locator('#admin-channels-list .admin-item');
  await expect(items).toHaveCount(1);
  await expect(items.first().locator('.admin-item-name')).toHaveText('قناتي على تويتش');
  await expect(items.first().locator('.status-row')).toContainText('يدوي: مطفي');
  await expect(items.first().locator('.status-row')).toContainText('تلقائي: أوفلاين');
  await expect(items.first().locator('.status-row')).toContainText('فعلي: أوفلاين');
  await expect(page.locator('#admin-empty')).toBeHidden();

  // The form was reset after saving.
  await expect(page.locator('#channel-name')).toHaveValue('');
  await expect(page.locator('#channel-platform')).toHaveValue('');
  await expect(page.locator('#channel-url')).toHaveValue('');
  await expect(page.locator('#channel-twitch-login')).toHaveValue('');
  await expect(page.locator('#channel-form-title')).toHaveText('إضافة قناة جديدة');
  await expect(page.locator('#channel-cancel-edit')).toBeHidden();
  await expect(page.locator('#err-channel-youtube-id')).toBeHidden();

  db = await readDb(page);
  const ids = Object.keys(db.channels);
  expect(ids).toHaveLength(1);
  const newId = ids[0];
  expect(newId).toMatch(UUID_V4);
  const saved = db.channels[newId];
  expect(saved).toMatchObject({
    name: 'قناتي على تويتش',
    platform: 'twitch',
    url: 'https://www.twitch.tv/yousef_live',
    twitchLogin: 'yousef_live',
    order: 3,
    manualLive: false,
  });
  expect(saved).not.toHaveProperty('youtubeChannelId');
  expect(saved).not.toHaveProperty('kickSlug');

  // 6) The new channel appears on the home page.
  await page.locator('#admin-back-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  const cards = page.locator('#channels-list .channel-card');
  await expect(cards).toHaveCount(1);
  await expect(cards.first().locator('.channel-name')).toHaveText('قناتي على تويتش');
  await expect(cards.first()).toHaveAttribute('href', 'https://www.twitch.tv/yousef_live');
});

test('admin can toggle manual live, edit a channel and delete it', async ({ page }) => {
  await setupApp(page, { seed: { users: [ADMIN], channels: [TWITCH_CHANNEL] } });
  await page.goto('/');
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();

  const item = page.locator('#admin-channels-list .admin-item');
  await expect(item).toHaveCount(1);

  // Toggle manual live ON.
  const toggle = item.locator('button[data-action="toggle"]');
  await expect(toggle).toHaveText('تشغيل شغال يدوي');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(page.locator('#toast')).toHaveText('تم تشغيل اللايف اليدوي');
  await expect(item.locator('button[data-action="toggle"]')).toHaveText('إيقاف شغال يدوي');
  await expect(item.locator('button[data-action="toggle"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(item.locator('.status-row')).toContainText('يدوي: شغال');
  await expect(item.locator('.status-row')).toContainText('فعلي: لايف');

  // Home page shows it in the live section using the channel URL.
  await page.locator('#admin-back-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#live-section')).toBeVisible();
  const liveCard = page.locator('#live-list .channel-card');
  await expect(liveCard).toHaveCount(1);
  await expect(liveCard.locator('.channel-name')).toHaveText(TWITCH_CHANNEL.name);
  await expect(liveCard).toHaveAttribute('href', TWITCH_CHANNEL.url);
  let db = await readDb(page);
  expect(db.channels[TWITCH_CHANNEL.id].manualLive).toBe(true);

  // Back to admin: toggle manual live OFF.
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await page.locator('#admin-channels-list button[data-action="toggle"]').click();
  await expect(page.locator('#toast')).toHaveText('تم إيقاف اللايف اليدوي');
  await expect(page.locator('#admin-channels-list button[data-action="toggle"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#admin-channels-list .status-row')).toContainText('فعلي: أوفلاين');
  db = await readDb(page);
  expect(db.channels[TWITCH_CHANNEL.id].manualLive).toBe(false);

  // Edit: the form is prefilled; change name/order and remove twitchLogin.
  await page.locator('#admin-channels-list button[data-action="edit"]').click();
  await expect(page.locator('#channel-form-title')).toHaveText('تعديل القناة');
  await expect(page.locator('#channel-submit')).toHaveText('حفظ التعديلات');
  await expect(page.locator('#channel-cancel-edit')).toBeVisible();
  await expect(page.locator('#channel-name')).toHaveValue(TWITCH_CHANNEL.name);
  await expect(page.locator('#channel-platform')).toHaveValue('twitch');
  await expect(page.locator('#channel-url')).toHaveValue(TWITCH_CHANNEL.url);
  await expect(page.locator('#channel-twitch-login')).toHaveValue(TWITCH_CHANNEL.twitchLogin);
  await expect(page.locator('#channel-order')).toHaveValue('2');

  // Cancel restores "add" mode without changing anything.
  await page.locator('#channel-name').fill('اسم مؤقت');
  await page.locator('#channel-cancel-edit').click();
  await expect(page.locator('#channel-form-title')).toHaveText('إضافة قناة جديدة');
  await expect(page.locator('#channel-name')).toHaveValue('');
  await expect(page.locator('#channel-cancel-edit')).toBeHidden();
  db = await readDb(page);
  expect(db.channels[TWITCH_CHANNEL.id].name).toBe(TWITCH_CHANNEL.name);

  // Edit and save.
  await page.locator('#admin-channels-list button[data-action="edit"]').click();
  await page.locator('#channel-name').fill('قناة تويتش المعدلة');
  await page.locator('#channel-order').fill('0');
  await page.locator('#channel-twitch-login').fill('');
  await page.locator('#channel-submit').click();
  await expect(page.locator('#toast')).toHaveText('تم حفظ التعديلات');
  await expect(page.locator('#admin-channels-list .admin-item-name')).toHaveText('قناة تويتش المعدلة');
  await expect(page.locator('#channel-form-title')).toHaveText('إضافة قناة جديدة');
  await expect(page.locator('#channel-cancel-edit')).toBeHidden();

  db = await readDb(page);
  expect(db.channels[TWITCH_CHANNEL.id]).toMatchObject({
    name: 'قناة تويتش المعدلة',
    order: 0,
    manualLive: false,
    url: TWITCH_CHANNEL.url,
  });
  expect(db.channels[TWITCH_CHANNEL.id]).not.toHaveProperty('twitchLogin');
  expect(Object.keys(db.channels)).toEqual([TWITCH_CHANNEL.id]);

  // Delete: dismissing the confirmation keeps the channel.
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.locator('#admin-channels-list button[data-action="delete"]').click();
  await expect(page.locator('#admin-channels-list .admin-item')).toHaveCount(1);

  // Delete: accepting removes the channel.
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#admin-channels-list button[data-action="delete"]').click();
  await expect(page.locator('#toast')).toHaveText('تم حذف القناة');
  await expect(page.locator('#admin-channels-list .admin-item')).toHaveCount(0);
  await expect(page.locator('#admin-empty')).toBeVisible();
  db = await readDb(page);
  expect(Object.keys(db.channels)).toHaveLength(0);

  // Home page shows the empty state.
  await page.locator('#admin-back-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#channels-empty')).toBeVisible();
  await expect(page.locator('#channels-empty')).toHaveText('مفيش قنوات لسه');
  await expect(page.locator('#live-section')).toBeHidden();
});

test('Firestore channel loading errors show an Arabic retry notice', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], failChannels: true } });
  await page.goto('/');
  await loginAs(page, USER);

  await expect(page.locator('#channels-error')).toBeVisible();
  await expect(page.locator('#channels-error')).toContainText('مش قادر أحمّل القنوات، جرب تاني');
  await expect(page.locator('#retry-channels-btn')).toBeVisible();
  await expect(page.locator('#retry-channels-btn')).toHaveText('إعادة المحاولة');
  await expect(page.locator('#channels-list')).toBeHidden();
  await expect(page.locator('#channels-loading')).toBeHidden();
  await expect(page.locator('#channels-empty')).toBeHidden();
  await expect(page.locator('#live-section')).toBeHidden();

  // Retrying while the backend still fails shows the error again.
  await page.locator('#retry-channels-btn').click();
  await expect(page.locator('#channels-error')).toBeVisible();
});

// ---------------------------------------------------------------------------
// Account deletion
// ---------------------------------------------------------------------------

test('a signed-in user can delete their own account after confirming', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');
  await loginAs(page, USER);
  await expect(page.locator('#delete-account-btn')).toBeVisible();
  await expect(page.locator('#delete-account-btn')).toHaveText('حذف حسابي');

  // Dismissing the confirmation does nothing.
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.locator('#delete-account-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  let db = await readDb(page);
  expect(db.users).toHaveLength(1);
  expect(db.sessionUid).toBe(USER.uid);

  // Accepting removes the account and signs the user out.
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#delete-account-btn').click();
  await expect(page.locator('#toast')).toHaveText('تم حذف حسابك');
  await expect(page.locator('#auth-screen')).toBeVisible();
  await expect(page.locator('#home-screen')).toBeHidden();
  db = await readDb(page);
  expect(db.users).toHaveLength(0);
  expect(db.sessionUid).toBeNull();

  // The deleted account can no longer sign in.
  await fillLogin(page, USER.email, USER.password);
  await expect(page.locator('#login-message')).toHaveText('الإيميل أو الباسورد غلط');
  await expect(page.locator('#auth-screen')).toBeVisible();
});

// ---------------------------------------------------------------------------
// Google sign-in
// ---------------------------------------------------------------------------

test('Google popup sign-in logs the user in', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER], googleUser: GOOGLE_USER, googlePopup: 'success' },
  });
  await page.goto('/');
  await expect(page.locator('#google-btn')).toBeVisible();
  await expect(page.locator('#google-btn')).toContainText('الدخول بحساب Google');

  await page.locator('#google-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#home-user-email')).toHaveText(GOOGLE_USER.email);
  await expect(page.locator('#verify-notice')).toBeHidden();

  const db = await readDb(page);
  expect(db.googleRedirectUsed).toBe(0);
  expect(db.sessionUid).toBe(GOOGLE_USER.uid);
});

test('closing the Google popup falls back to redirect sign-in', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER], googleUser: GOOGLE_USER, googlePopup: 'closed' },
  });
  await page.goto('/');
  await page.locator('#google-btn').click();

  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#home-user-email')).toHaveText(GOOGLE_USER.email);
  const db = await readDb(page);
  expect(db.googleRedirectUsed).toBe(1);
  expect(db.sessionUid).toBe(GOOGLE_USER.uid);
});

// ---------------------------------------------------------------------------
// PWA, offline mode and privacy page
// ---------------------------------------------------------------------------

test('service worker serves the cached app offline and never caches live.json', async ({ page, context }) => {
  const live = await setupApp(page, {
    seed: { users: [USER], channels: [YT_CHANNEL] },
    defaultChannels: true,
  });
  await page.goto('/');
  await expect(page.locator('#auth-screen')).toBeVisible();

  // Wait for the service worker to install/activate, then reload so the page
  // is controlled by it (skipWaiting + clients.claim make this immediate).
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  await loginAs(page, USER);
  // The seeded Firestore channel plus the two built-in default channels.
  await expect(page.locator('#channels-list .channel-card')).toHaveCount(3);

  // Cache Storage holds the app shell and never live.json or cross-origin URLs.
  const cachedUrls = await page.evaluate(async () => {
    const names = await caches.keys();
    const urls = [];
    for (const name of names) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) urls.push(request.url);
    }
    return urls;
  });
  expect(cachedUrls.some((url) => url.endsWith('/app.js'))).toBe(true);
  expect(cachedUrls.some((url) => url.endsWith('/default-channels.mjs'))).toBe(true);
  expect(cachedUrls.some((url) => url.endsWith('/style.css'))).toBe(true);
  expect(cachedUrls.some((url) => url.endsWith('/bg/promo-bg.webp'))).toBe(true);
  expect(cachedUrls.some((url) => url.endsWith('/index.html') || url.endsWith(':4173/'))).toBe(true);
  expect(cachedUrls.some((url) => url.includes('live.json'))).toBe(false);
  expect(cachedUrls.some((url) => url.includes('gstatic.com') || url.includes('googleapis.com'))).toBe(false);

  // Go offline while live.json is unavailable: cached shell, cached shell
  // modules and the persisted session must still render the home page.
  live.setLive(null);
  await context.setOffline(true);
  await page.reload();

  await expect(page.locator('#offline-banner')).toBeVisible();
  await expect(page.locator('#offline-banner')).toHaveText('أنت أوفلاين');
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#home-user-email')).toHaveText(USER.email);
  await expect(page.locator('#channels-list .channel-card')).toHaveCount(3);
  await expect(page.locator('#channels-list .channel-name')).toHaveText([
    YT_CHANNEL.name,
    'Ci9・MGRIM',
    'Ci9٠joe and Ci9٠mogrem',
  ]);
  await expect(page.locator('#live-unavailable')).toBeVisible();
  await expect(page.locator('#live-section')).toBeHidden();

  // Back online: the banner disappears automatically.
  await context.setOffline(false);
  await expect(page.locator('#offline-banner')).toBeHidden();
});

test('privacy policy page is reachable from the login screen', async ({ page }) => {
  await setupApp(page);
  await page.goto('/');
  await expect(page.locator('#auth-screen')).toBeVisible();

  await page.locator('.site-footer a[href="privacy.html"]').click();
  await expect(page).toHaveURL(/\/privacy\.html$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('main h1')).toHaveText('سياسة الخصوصية');
  await expect(page.locator('main')).toContainText('البيانات التي نجمعها');
  await expect(page.locator('main')).toContainText('حذف الحساب');
  await expect(page.locator('main')).toContainText('لا توجد أي أدوات تحليل');

  await page.locator('.back-link').first().click();
  await expect(page.locator('#auth-screen')).toBeVisible();
  await expect(page.locator('#login-form')).toBeVisible();
});

test('terms of use page is reachable from the footer and respects the saved theme', async ({ page }) => {
  await setupApp(page);
  await page.goto('/');
  await expect(page.locator('#auth-screen')).toBeVisible();

  await page.locator('#auth-screen .theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.locator('.site-footer a[href="terms.html"]').click();
  await expect(page).toHaveURL(/\/terms\.html$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('main h1')).toHaveText('شروط الاستخدام');
  await expect(page.locator('main')).toContainText('وصف الخدمة');
  await expect(page.locator('.site-footer a[href="privacy.html"]')).toBeVisible();

  await page.locator('.back-link').first().click();
  await expect(page.locator('#auth-screen')).toBeVisible();
});

test('landing shows a public live preview and CTA buttons open the right forms', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER], channels: [YT_CHANNEL, MANUAL_TIKTOK] },
  });
  await page.goto('/');
  await expect(page.locator('#auth-screen')).toBeVisible();

  await expect(page.locator('#public-live-section')).toBeVisible();
  const publicLive = page.locator('#public-live-list .channel-card');
  await expect(publicLive).toHaveCount(1);
  await expect(publicLive.locator('.channel-name')).toHaveText(MANUAL_TIKTOK.name);
  await expect(publicLive).toHaveAttribute('href', MANUAL_TIKTOK.url);
  await expect(page.locator('#public-channels-list .channel-card')).toHaveCount(2);

  await page.locator('#landing-register-btn').click();
  await expect(page.locator('#register-form')).toBeVisible();
  await expect(page.locator('#register-email')).toBeFocused();
});

test('theme toggle switches between dark and light and persists after reload', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');
  await expect(page.locator('#auth-screen')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.locator('#auth-screen .theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.reload();
  await expect(page.locator('#auth-screen')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('animated promo background covers the viewport, stays behind content and never blocks input', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');
  await expect(page.locator('#auth-screen')).toBeVisible();

  const bg = page.locator('#app-bg');
  await expect(bg).toHaveAttribute('aria-hidden', 'true');

  const info = await page.evaluate(() => {
    const root = document.getElementById('app-bg');
    const image = root.querySelector('.app-bg-image');
    const canvas = document.getElementById('app-bg-canvas');
    const rect = root.getBoundingClientRect();
    const styles = getComputedStyle(root);
    let painted = 0;
    const ctx = canvas.getContext('2d');
    if (ctx && canvas.width > 0 && canvas.height > 0) {
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < data.length; i += 4 * 101) {
        if (data[i] > 0) painted += 1;
      }
    }
    return {
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      position: styles.position,
      zIndex: styles.zIndex,
      pointerEvents: styles.pointerEvents,
      image: getComputedStyle(image).backgroundImage,
      beams: root.querySelectorAll('.app-bg-beam').length,
      auroras: root.querySelectorAll('.app-bg-aurora').length,
      canvasCss: { width: canvas.clientWidth, height: canvas.clientHeight },
      canvasPixels: { width: canvas.width, height: canvas.height },
      painted,
    };
  });

  expect(info.position).toBe('fixed');
  expect(info.zIndex).toBe('-1');
  expect(info.pointerEvents).toBe('none');
  expect(info.rect).toEqual({
    x: 0,
    y: 0,
    width: info.viewport.width,
    height: info.viewport.height,
  });
  expect(info.image).toContain('bg/promo-bg.webp');
  expect(info.auroras).toBe(3);
  expect(info.beams).toBe(3);
  expect(info.canvasCss).toEqual(info.viewport);
  expect(info.canvasPixels.width).toBeGreaterThanOrEqual(info.viewport.width);
  expect(info.canvasPixels.height).toBeGreaterThanOrEqual(info.viewport.height);
  expect(info.painted).toBeGreaterThan(0);

  // The fixed backdrop stays pinned while the landing page scrolls.
  await page.evaluate(() => window.scrollTo(0, 400));
  const scrolledTop = await bg.evaluate((el) => el.getBoundingClientRect().y);
  expect(scrolledTop).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 0));

  // The backdrop never swallows clicks on the controls drawn above it.
  await page.locator('#landing-register-btn').click();
  await expect(page.locator('#register-form')).toBeVisible();

  // Home uses the shared backdrop instead of its own opaque background.
  await page.locator('#tab-login').click();
  await fillLogin(page, USER.email, USER.password);
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(bg).toBeVisible();
  await expect(page.locator('#home-screen')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

  // Light theme keeps the backdrop but swaps the dark scrim for a light one.
  await page.locator('#home-screen .home-theme-btn').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(bg).toBeVisible();
  const overlay = await page.locator('.app-bg-overlay').evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(overlay).toContain('rgba(242, 246, 252');
});

test.describe('animated promo background with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the backdrop freezes to a still image and hides the sweeping beams', async ({ page }) => {
    await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
    await page.goto('/');
    await expect(page.locator('#auth-screen')).toBeVisible();
    await expect(page.locator('#app-bg')).toHaveClass(/is-static/);

    const still = await page.evaluate(() => {
      const root = document.getElementById('app-bg');
      const canvas = document.getElementById('app-bg-canvas');
      return {
        imageAnimation: getComputedStyle(root.querySelector('.app-bg-image')).animationName,
        auroraAnimation: getComputedStyle(root.querySelector('.app-bg-aurora')).animationName,
        beamDisplay: getComputedStyle(root.querySelector('.app-bg-beam')).display,
        sheenDisplay: getComputedStyle(root.querySelector('.app-bg-sheen')).display,
        canvasWidth: canvas.width,
      };
    });

    expect(still.imageAnimation).toBe('none');
    expect(still.auroraAnimation).toBe('none');
    expect(still.beamDisplay).toBe('none');
    expect(still.sheenDisplay).toBe('none');
    expect(still.canvasWidth).toBeGreaterThan(0);
  });
});

test('Google user can set an in-app alias name that persists, shows at home and in chat', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER], googleUser: GOOGLE_USER, googlePopup: 'success' },
  });
  await page.goto('/');
  await page.locator('#google-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#home-user-name-row')).toBeHidden();
  await expect(page.locator('#alias-current-name')).toHaveText('Google User');

  await page.locator('#bottom-nav-account').click();
  await page.locator('#alias-name-input').fill('اسم مستعار');
  await page.locator('#alias-save-btn').click();

  await expect(page.locator('#alias-message')).toHaveText('تم حفظ الاسم المستعار');
  await expect(page.locator('#home-user-name-row')).toBeVisible();
  await expect(page.locator('#home-user-name')).toHaveText('اسم مستعار');
  await expect(page.locator('#alias-current-name')).toHaveText('اسم مستعار');
  // Sign-in itself is unchanged: the Gmail address still shows as the account.
  await expect(page.locator('#home-user-email')).toHaveText(GOOGLE_USER.email);
  await expect(page.locator('#home-user-avatar .user-avatar-initial')).toHaveText('ا');

  const db = await readDb(page);
  const googleRecord = db.users.find((user) => user.uid === GOOGLE_USER.uid);
  expect(googleRecord.aliasName).toBe('اسم مستعار');
  // The provider (Google) name is never overwritten by the in-app alias.
  expect(googleRecord.displayName).toBe('Google User');

  // A user can only change their own alias.
  const foreignError = await page.evaluate(async () => {
    try {
      await window.__YLH_TEST_BACKEND__.setAliasName('someone-else', 'هاكر');
      return '';
    } catch (error) {
      return error && error.code ? error.code : String(error);
    }
  });
  expect(foreignError).toBe('permission-denied');

  // The alias survives a reload (stored server-side, not just in the page).
  await page.reload();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#home-user-name')).toHaveText('اسم مستعار');
  await expect(page.locator('#alias-name-input')).toHaveValue('اسم مستعار');

  // New chat messages are sent under the alias, not the Google name.
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await page.locator('#chat-input').fill('أهلاً بالجميع');
  await page.locator('#chat-send-btn').click();
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(1);
  await expect(page.locator('#chat-messages .chat-msg .chat-msg-text')).toHaveText('أهلاً بالجميع');
  await expect(page.locator('#chat-messages')).toContainText('اسم مستعار');
  await expect(page.locator('#chat-messages')).not.toContainText('Google User');
});

test('alias name validates input and clearing it restores the original name', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');
  await loginAs(page, USER);

  // USER has no provider display name, so the original shown name is the
  // email prefix.
  await expect(page.locator('#alias-current-name')).toHaveText('viewer');
  await expect(page.locator('#alias-clear-btn')).toBeHidden();

  await page.locator('#bottom-nav-account').click();

  await page.locator('#alias-name-input').fill('');
  await page.locator('#alias-save-btn').click();
  await expect(page.locator('#alias-message')).toHaveText('اكتب الاسم المستعار الأول');

  await page.locator('#alias-name-input').fill('أ');
  await page.locator('#alias-save-btn').click();
  await expect(page.locator('#alias-message')).toHaveText('الاسم المستعار قصير أوي، لازم 2 حروف على الأقل');

  await page.evaluate(() => {
    document.getElementById('alias-name-input').value = 'أ'.repeat(31);
  });
  await page.locator('#alias-save-btn').click();
  await expect(page.locator('#alias-message')).toHaveText('الاسم المستعار طويل أوي، الحد 30 حرف');

  // Extra whitespace is collapsed before saving.
  await page.locator('#alias-name-input').fill('  يوسف   مجدي  ');
  await page.locator('#alias-save-btn').click();
  await expect(page.locator('#alias-message')).toHaveText('تم حفظ الاسم المستعار');
  await expect(page.locator('#home-user-name')).toHaveText('يوسف مجدي');
  await expect(page.locator('#alias-clear-btn')).toBeVisible();

  let db = await readDb(page);
  expect(db.users.find((user) => user.uid === USER.uid).aliasName).toBe('يوسف مجدي');

  await page.locator('#alias-clear-btn').click();
  await expect(page.locator('#alias-message')).toHaveText('رجعنا لاسمك الأصلي');
  await expect(page.locator('#home-user-name-row')).toBeHidden();
  await expect(page.locator('#alias-current-name')).toHaveText('viewer');
  await expect(page.locator('#alias-name-input')).toHaveValue('');
  await expect(page.locator('#alias-clear-btn')).toBeHidden();

  db = await readDb(page);
  expect(db.users.find((user) => user.uid === USER.uid).aliasName).toBe('');
  const localAlias = await page.evaluate((uid) => window.localStorage.getItem(`ylh-alias:${uid}`), USER.uid);
  expect(localAlias).toBeNull();

  await page.reload();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#alias-current-name')).toHaveText('viewer');
});

test('uploaded chat profile picture replaces the initial, persists on the account and is snapshotted into new messages', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');
  await loginAs(page, USER);

  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(page.locator('#chat-profile-row')).toBeVisible();
  await expect(page.locator('#chat-profile-upload-btn')).toHaveText('رفع صورة شخصية');
  await expect(page.locator('#chat-profile-avatar .user-avatar-initial')).toHaveText('V');
  await expect(page.locator('#chat-profile-avatar .user-avatar-img')).toHaveCount(0);
  const initialAvatarBox = await page.locator('#chat-profile-avatar').evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  });

  // Without an uploaded picture the initial-letter fallback is unchanged.
  await page.locator('#chat-input').fill('قبل الصورة');
  await page.locator('#chat-send-btn').click();
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(1);
  await expect(page.locator('#chat-messages .chat-msg').first().locator('.user-avatar-initial')).toHaveText('V');
  await expect(page.locator('#chat-messages .chat-msg').first().locator('.user-avatar-img')).toHaveCount(0);

  // Upload a generated 240x160 PNG; the app centre-crops and resizes it.
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 240, 160);
    gradient.addColorStop(0, '#22d3ee');
    gradient.addColorStop(1, '#e11d48');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 240, 160);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(120, 80, 36, 0, Math.PI * 2);
    ctx.fill();
    canvas.toBlob((blob) => {
      const file = new File([blob], 'profile.png', { type: 'image/png' });
      const input = document.getElementById('chat-profile-input');
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, 'image/png');
  });

  await expect(page.locator('#chat-profile-message')).toHaveText('تم حفظ الصورة الشخصية');
  await expect(page.locator('#chat-profile-upload-btn')).toHaveText('تغيير الصورة الشخصية');
  await expect(page.locator('#chat-profile-avatar .user-avatar-img')).toHaveCount(1);
  const profileSrc = await page.locator('#chat-profile-avatar .user-avatar-img').getAttribute('src');
  expect(profileSrc.startsWith('data:image/jpeg;base64,')).toBe(true);

  // The picture is stored on the account and the earlier own message now
  // renders with it too (same circular avatar box, just the photo).
  let db = await readDb(page);
  const record = db.users.find((user) => user.uid === USER.uid);
  expect(record.profilePhotoURL).toBe(profileSrc);
  await expect(page.locator('#chat-messages .chat-msg').first().locator('.user-avatar-img')).toHaveCount(1);
  const avatarBox = await page.locator('#chat-messages .chat-msg .chat-avatar').first().evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  });
  expect(avatarBox).toEqual(initialAvatarBox);

  // New messages snapshot the picture so other members see it as well.
  await page.locator('#chat-input').fill('بعد الصورة');
  await page.locator('#chat-send-btn').click();
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(2);
  await expect(page.locator('#chat-messages .chat-msg').nth(1).locator('.user-avatar-img')).toHaveCount(1);
  db = await readDb(page);
  const sent = db.chatMessages.find((message) => message.text === 'بعد الصورة');
  expect(sent.photoURL).toBe(profileSrc);

  // It survives logout and login again (stored on the account, not the page).
  await page.locator('#chat-back-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await page.locator('#logout-btn').click();
  await expect(page.locator('#auth-screen')).toBeVisible();
  await loginAs(page, USER);
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(page.locator('#chat-profile-upload-btn')).toHaveText('تغيير الصورة الشخصية');
  const restoredSrc = await page.locator('#chat-profile-avatar .user-avatar-img').getAttribute('src');
  expect(restoredSrc).toBe(profileSrc);
  await expect(page.locator('#chat-messages .chat-msg').nth(1).locator('.user-avatar-img')).toHaveCount(1);
});

test('chat profile picture upload rejects unsupported types and oversized files', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');
  await loginAs(page, USER);
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();

  const dispatchFile = (kind) =>
    page.evaluate((fileKind) => {
      const input = document.getElementById('chat-profile-input');
      let file;
      if (fileKind === 'text') {
        file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
      } else {
        file = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.jpg', { type: 'image/jpeg' });
      }
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, kind);

  await dispatchFile('text');
  await expect(page.locator('#chat-profile-message')).toHaveText('نوع الصورة مش مدعوم، اختر JPG أو PNG أو WebP');

  await dispatchFile('big');
  await expect(page.locator('#chat-profile-message')).toHaveText('الصورة كبيرة أوي، الحد 2 ميجابايت');

  // Nothing was saved: the initial-letter fallback is still shown.
  await expect(page.locator('#chat-profile-avatar .user-avatar-img')).toHaveCount(0);
  await expect(page.locator('#chat-profile-avatar .user-avatar-initial')).toHaveText('V');
  const db = await readDb(page);
  expect(db.users.find((user) => user.uid === USER.uid).profilePhotoURL || '').toBe('');
});

test('all UI icons render 18% smaller while their containers keep the same size', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL, MANUAL_TIKTOK] } });
  await page.goto('/');
  await expect(page.locator('#auth-screen')).toBeVisible();
  await loginAs(page, USER);

  const ICON_SCALE = 0.82;
  const samples = await page.evaluate(() => {
    const read = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        rectWidth: rect.width,
        rectHeight: rect.height,
        // SVG elements have no offsetWidth in Chrome; the computed used
        // size is the declared (pre-transform) layout box.
        offsetWidth: Number.parseFloat(style.width) || 0,
        offsetHeight: Number.parseFloat(style.height) || 0,
        transform: style.transform,
      };
    };
    const selectors = [
      '#share-open-btn svg',
      '#install-open-btn svg',
      '#notify-btn svg',
      '#refresh-live-btn svg',
      '#home-screen .home-theme-btn svg.icon-sun',
      '#tournament-card .tournament-card-icon svg',
      '#channels-list .platform-icon svg',
      '#channels-list .card-watermark svg',
      '#channels-list .card-chevron svg',
      '#bottom-nav-chat svg',
      '#bottom-nav-home svg',
      '#bottom-nav-account svg',
    ];
    const icons = {};
    for (const selector of selectors) icons[selector] = read(selector);

    const containers = {};
    for (const selector of [
      '#notify-btn',
      '#refresh-live-btn',
      '#tournament-card .tournament-card-icon',
      '#channels-list .platform-icon',
      '.bottom-nav-icon',
      '#support-card .support-card-icon',
    ]) {
      const el = document.querySelector(selector);
      containers[selector] = el
        ? { width: el.offsetWidth, height: el.offsetHeight, fontSize: getComputedStyle(el).fontSize }
        : null;
    }

    const pseudoTransform = (selector, pseudo) => {
      const el = document.querySelector(selector);
      return el ? getComputedStyle(el, pseudo).transform : null;
    };

    return {
      icons,
      containers,
      pseudos: {
        channelsHeading: pseudoTransform('#channels-heading', '::before'),
        liveStatusLine: pseudoTransform('#live-status-line', '::before'),
      },
      dots: {
        liveDot: getComputedStyle(document.querySelector('#live-section .live-dot') || document.querySelector('.eyebrow .live-dot')).transform,
        googleG: read('.google-g')?.transform ?? null,
      },
      channelNameFontSize: getComputedStyle(document.querySelector('#channels-list .channel-name')).fontSize,
    };
  });

  const scaleOf = (transform) => {
    const matrix = String(transform || '').match(/matrix\(([^)]+)\)/);
    return matrix ? Number.parseFloat(matrix[1].split(',')[0]) : NaN;
  };

  for (const [selector, info] of Object.entries(samples.icons)) {
    expect(info, selector).not.toBeNull();
    // The hidden install button has a zero box on this viewport; skip its svg.
    if (selector === '#install-open-btn svg' && info.offsetWidth === 0) continue;
    expect(scaleOf(info.transform), selector).toBeCloseTo(ICON_SCALE, 2);
    // The card watermark wrapper is rotated -12deg, so its axis-aligned
    // bounding rect is larger than the scaled side; the transform above is
    // the meaningful check for that one.
    if (selector.includes('card-watermark')) continue;
    expect(info.rectWidth / info.offsetWidth, selector).toBeCloseTo(ICON_SCALE, 1);
    expect(info.rectHeight / info.offsetHeight, selector).toBeCloseTo(ICON_SCALE, 1);
  }

  // Non-SVG icons (CSS mask glyphs and dots) get the same scale.
  expect(scaleOf(samples.pseudos.channelsHeading)).toBeCloseTo(ICON_SCALE, 2);
  expect(scaleOf(samples.pseudos.liveStatusLine)).toBeCloseTo(ICON_SCALE, 2);
  expect(scaleOf(samples.dots.liveDot)).toBeCloseTo(ICON_SCALE, 2);

  // Containers, buttons and text keep their exact declared sizes.
  expect(samples.containers['#notify-btn'].height).toBe(46);
  expect(samples.containers['#refresh-live-btn'].height).toBe(46);
  expect(samples.containers['#tournament-card .tournament-card-icon']).toEqual({
    width: 48,
    height: 48,
    fontSize: samples.containers['#tournament-card .tournament-card-icon'].fontSize,
  });
  expect(samples.containers['#channels-list .platform-icon'].width).toBe(46);
  expect(samples.containers['#channels-list .platform-icon'].height).toBe(46);
  expect(samples.containers['.bottom-nav-icon'].width).toBe(48);
  expect(samples.channelNameFontSize).toBe('16.96px');
});

test('live notifications can be enabled after browser permission is granted', async ({ page }) => {
  await page.addInitScript(() => {
    window.Notification = class FakeNotification {
      static permission = 'default';
      static async requestPermission() {
        window.Notification.permission = 'granted';
        return 'granted';
      }
    };
  });
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');
  await loginAs(page, USER);

  const notifyBtn = page.locator('#notify-btn');
  await expect(notifyBtn).toHaveAttribute('aria-pressed', 'false');
  await notifyBtn.click();
  await expect(notifyBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#notify-btn-label')).toHaveText('التنبيهات مفعّلة');

  await notifyBtn.click();
  await expect(notifyBtn).toHaveAttribute('aria-pressed', 'false');
});

test('anonymous events are recorded and admin statistics show their counts', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER, ADMIN], admins: [ADMIN.uid], channels: [YT_CHANNEL] },
  });
  await page.goto('/');
  await expect(page.locator('#auth-screen')).toBeVisible();
  await loginAs(page, ADMIN);

  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await expect(page.locator('#stats-visits')).toHaveText('1');
  await expect(page.locator('#stats-installs')).toHaveText('0');
  await expect(page.locator('#stats-logins')).toHaveText('1');

  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await page.locator('#admin-back-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#stats-installs')).toHaveText('1');
});

test('admin statistics degrade gracefully when the events collection is unavailable', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [ADMIN], admins: [ADMIN.uid], channels: [YT_CHANNEL], failStats: true },
  });
  await page.goto('/');
  await expect(page.locator('#auth-screen')).toBeVisible();
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await expect(page.locator('#stats-visits')).toHaveText('—');
  await expect(page.locator('#stats-installs')).toHaveText('—');
  await expect(page.locator('#stats-logins')).toHaveText('—');
  await expect(page.locator('#stats-note')).toBeVisible();
});

// ---------------------------------------------------------------------------
// Tournament registration
// ---------------------------------------------------------------------------

const TOURNAMENT_INVITE = 'https://discord.gg/KwyqKfuC6M';
const TEST_ENDPOINT = 'https://ylh-ai.yousefmagdy51.workers.dev/tournament';

test('guests must log in before tournament registration and keep the #tournament destination', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER] }, tournamentEndpoint: TEST_ENDPOINT });
  await page.goto('/#tournament');

  // Guests only see the landing/login screen; the form stays hidden.
  await expect(page.locator('#auth-screen')).toBeVisible();
  await expect(page.locator('#tournament-screen')).toBeHidden();
  await expect(page.locator('#home-screen')).toBeHidden();

  // After login, the guest lands directly on the tournament screen.
  await fillLogin(page, USER.email, USER.password);
  await expect(page.locator('#tournament-screen')).toBeVisible();
  await expect(page.locator('#home-screen')).toBeHidden();
  await expect(page).toHaveURL(/#tournament$/);
  // The account email must never be displayed on the tournament screen.
  await expect(page.locator('#tournament-screen')).not.toContainText(USER.email);

  const discordLink = page.locator('#tournament-discord-link');
  await expect(discordLink).toHaveAttribute('href', TOURNAMENT_INVITE);
  await expect(discordLink).toHaveAttribute('target', '_blank');
  await expect(discordLink).toHaveAttribute('rel', 'noopener noreferrer');

  // The form is open and ready because a valid Worker endpoint is configured.
  await expect(page.locator('#tournament-closed')).toBeHidden();
  await expect(page.locator('#tournament-submit')).toBeEnabled();
});

test('home tournament card opens the registration screen and back returns home', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] }, tournamentEndpoint: TEST_ENDPOINT });
  await page.goto('/');
  await loginAs(page, USER);

  const card = page.locator('#tournament-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('تسجيل البطولات');
  const cardLink = page.locator('#tournament-card-discord-link');
  await expect(cardLink).toHaveAttribute('href', TOURNAMENT_INVITE);
  await expect(cardLink).toHaveAttribute('target', '_blank');
  await expect(cardLink).toHaveAttribute('rel', 'noopener noreferrer');

  await page.locator('#tournament-open-btn').click();
  await expect(page.locator('#tournament-screen')).toBeVisible();
  await expect(page.locator('#home-screen')).toBeHidden();
  await expect(page).toHaveURL(/#tournament$/);
  await expect(page.locator('#tournament-title')).toHaveText('تسجيل البطولات');
  await expect(page.locator('#tournament-player-name')).toBeVisible();
  await expect(page.locator('#tournament-game-id')).toBeVisible();
  await expect(page.locator('#tournament-whatsapp')).toBeVisible();

  await page.locator('#tournament-back-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#tournament-screen')).toBeHidden();
  await expect(page).not.toHaveURL(/#tournament$/);
});

test('tournament registration stays closed when no registration endpoint is configured', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER] } });
  await page.goto('/');
  await loginAs(page, USER);
  await page.locator('#tournament-open-btn').click();

  await expect(page.locator('#tournament-screen')).toBeVisible();
  await expect(page.locator('#tournament-closed')).toBeVisible();
  await expect(page.locator('#tournament-closed')).toContainText('التسجيل في البطولة مقفول مؤقتًا');
  await expect(page.locator('#tournament-submit')).toBeDisabled();

  // The Discord invite stays available even while the form is closed.
  await expect(page.locator('#tournament-discord-link')).toHaveAttribute('href', TOURNAMENT_INVITE);
});

test('tournament registration validates fields and sends only the three fields to the Worker', async ({ page }) => {
  const sent = [];
  await page.route(TEST_ENDPOINT, async (route) => {
    const request = route.request();
    sent.push({
      method: request.method(),
      url: request.url(),
      contentType: request.headers()['content-type'] || '',
      authorization: request.headers()['authorization'] || '',
      body: request.postDataJSON(),
    });
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true }),
    });
  });
  await setupApp(page, { seed: { users: [USER] }, tournamentEndpoint: TEST_ENDPOINT });
  await page.goto('/');
  await loginAs(page, USER);
  await page.locator('#tournament-open-btn').click();
  await expect(page.locator('#tournament-screen')).toBeVisible();

  // 1) Empty submit: Arabic errors under every field, nothing sent.
  await page.locator('#tournament-submit').click();
  await expect(page.locator('#err-tournament-player-name')).toHaveText('اكتب اسم اللاعب');
  await expect(page.locator('#err-tournament-game-id')).toHaveText('اكتب الـ ID بتاعك');
  await expect(page.locator('#err-tournament-whatsapp')).toHaveText('اكتب رقم الواتساب');
  await expect(page.locator('#tournament-player-name')).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toHaveLength(0);

  // 2) Invalid values: format errors, still nothing sent.
  await page.locator('#tournament-player-name').fill('ي');
  await page.locator('#tournament-game-id').fill('A');
  await page.locator('#tournament-whatsapp').fill('0101234abc');
  await page.locator('#tournament-submit').click();
  await expect(page.locator('#err-tournament-player-name')).toHaveText('اسم اللاعب قصير جدًا');
  await expect(page.locator('#err-tournament-game-id')).toHaveText('الـ ID قصير جدًا');
  await expect(page.locator('#err-tournament-whatsapp')).toHaveText('رقم الواتساب مش مكتوب صح');
  expect(sent).toHaveLength(0);

  // 3) Valid values: typing clears the old error and the payload is normalized.
  await page.locator('#tournament-player-name').fill('  يوسف   أحمد  ');
  await page.locator('#tournament-game-id').fill('  PUBG-778899 ');
  await page.locator('#tournament-whatsapp').fill('+20 101 234 5678');
  await expect(page.locator('#err-tournament-player-name')).toBeHidden();
  await expect(page.locator('#err-tournament-game-id')).toBeHidden();
  await expect(page.locator('#err-tournament-whatsapp')).toBeHidden();
  await page.locator('#tournament-submit').click();

  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].method).toBe('POST');
  expect(sent[0].url).toBe(TEST_ENDPOINT);
  expect(sent[0].contentType).toContain('application/json');
  expect(sent[0].authorization).toBe(`Bearer fake-id-token-${USER.uid}`);
  // The browser sends only the three validated fields; the Worker builds the
  // Discord embed and holds the webhook secret server-side.
  expect(sent[0].body).toEqual({
    playerName: 'يوسف أحمد',
    gameId: 'PUBG-778899',
    whatsapp: '+201012345678',
  });
  expect(Object.keys(sent[0].body).sort()).toEqual(['gameId', 'playerName', 'whatsapp']);
  // Privacy: the signed-in account email must never be part of the request body.
  expect(JSON.stringify(sent[0].body)).not.toContain(USER.email);
  expect(JSON.stringify(sent[0].body)).not.toContain('حساب التطبيق');

  // Success state is shown and the form is cleared for the next player.
  await expect(page.locator('#tournament-success')).toBeVisible();
  await expect(page.locator('#tournament-success-text')).toContainText('يوسف أحمد');
  await expect(page.locator('#tournament-message')).toBeHidden();
  await expect(page.locator('#tournament-player-name')).toHaveValue('');
  await expect(page.locator('#tournament-game-id')).toHaveValue('');
  await expect(page.locator('#tournament-whatsapp')).toHaveValue('');
  await expect(page.locator('#tournament-submit')).toBeEnabled();
});

test('tournament registration reports Worker failures, keeps the values and allows retrying', async ({ page }) => {
  let status = 429;
  let errorCode = 'rate_limited';
  const sent = [];
  await page.route(TEST_ENDPOINT, async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(status >= 400 ? { error: errorCode } : { ok: true }),
    });
  });
  await setupApp(page, { seed: { users: [USER] }, tournamentEndpoint: TEST_ENDPOINT });
  await page.goto('/');
  await loginAs(page, USER);
  await page.locator('#tournament-open-btn').click();
  await expect(page.locator('#tournament-screen')).toBeVisible();

  await page.locator('#tournament-player-name').fill('لاعب تجريبي');
  await page.locator('#tournament-game-id').fill('1234567890');
  await page.locator('#tournament-whatsapp').fill('01012345678');
  await page.locator('#tournament-submit').click();

  // 429 rate limit: Arabic message, values kept, no success state.
  await expect(page.locator('#tournament-message')).toBeVisible();
  await expect(page.locator('#tournament-message')).toHaveText('التسجيلات اتبعتت بسرعة، استنى شوية وجرب تاني.');
  await expect(page.locator('#tournament-success')).toBeHidden();
  await expect(page.locator('#tournament-player-name')).toHaveValue('لاعب تجريبي');
  await expect(page.locator('#tournament-submit')).toBeEnabled();
  expect(sent).toHaveLength(1);

  // Worker reports tournament_closed: clear Arabic message, still retryable.
  status = 503;
  errorCode = 'tournament_closed';
  await page.locator('#tournament-submit').click();
  await expect(page.locator('#tournament-message')).toHaveText(
    'التسجيل في البطولة مغلق حاليًا. جرّب تاني بعدين.'
  );
  await expect(page.locator('#tournament-success')).toBeHidden();
  expect(sent).toHaveLength(2);

  // 500 server error: generic Arabic message, still retryable.
  status = 500;
  errorCode = 'tournament_failed';
  await page.locator('#tournament-submit').click();
  await expect(page.locator('#tournament-message')).toHaveText(
    'مش قادر أبعت التسجيل لديسكورد دلوقتي. اتأكد من النت وجرب تاني.'
  );
  await expect(page.locator('#tournament-success')).toBeHidden();
  expect(sent).toHaveLength(3);

  // Next attempt succeeds.
  status = 200;
  errorCode = '';
  await page.locator('#tournament-submit').click();
  await expect(page.locator('#tournament-success')).toBeVisible();
  await expect(page.locator('#tournament-message')).toBeHidden();
  await expect.poll(() => sent.length).toBe(4);
  expect(sent[3]).toEqual({
    playerName: 'لاعب تجريبي',
    gameId: '1234567890',
    whatsapp: '01012345678',
  });
});

// ---------------------------------------------------------------------------
// Community chat
// ---------------------------------------------------------------------------

test('guests can read the chat without sign-in, and signed-in users can send messages', async ({ page }) => {
  await setupApp(page, {
    seed: {
      users: [USER, ADMIN],
      channels: [YT_CHANNEL],
      chatMessages: [SEED_CHAT_MESSAGE],
    },
  });
  await page.goto('/');

  // Guests see the public chat entry on the landing page and in the footer.
  await expect(page.locator('#auth-screen')).toBeVisible();
  await expect(page.locator('#landing-chat-btn')).toBeVisible();
  await expect(page.locator('#footer-chat-link')).toBeVisible();
  await page.locator('#landing-chat-btn').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(page.locator('#auth-screen')).toBeHidden();

  // Guests read messages and see who wrote them, but cannot write or moderate.
  const messages = page.locator('#chat-messages .chat-msg');
  await expect(messages).toHaveCount(1);
  await expect(messages.locator('.chat-msg-text')).toHaveText(SEED_CHAT_MESSAGE.text);
  await expect(messages.locator('.chat-msg-name')).toHaveText('viewer');
  await expect(page.locator('#chat-guest-notice')).toBeVisible();
  await expect(page.locator('#chat-mode-note')).toHaveText(
    'الشات متاح للقراءة للكل — سجّل دخول عشان تكتب.'
  );
  await expect(page.locator('#chat-input')).toBeDisabled();
  await expect(page.locator('#chat-send-btn')).toBeDisabled();
  await expect(page.locator('#chat-mode-toggle')).toBeHidden();
  await expect(page.locator('#chat-ai-panel')).toBeHidden();
  await expect(messages.locator('.chat-ban-btn')).toHaveCount(0);
  await expect(messages.locator('.chat-delete-btn')).toHaveCount(0);

  // Back returns guests to the landing page; #chat works directly too.
  await page.locator('#chat-back-btn').click();
  await expect(page.locator('#auth-screen')).toBeVisible();
  await expect(page.locator('#chat-screen')).toBeHidden();
  await page.evaluate(() => {
    window.location.hash = '#chat';
  });
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(messages).toHaveCount(1);

  // The guest sign-in button goes back to the landing login form.
  await page.locator('#chat-guest-login-btn').click();
  await expect(page.locator('#auth-screen')).toBeVisible();
  await expect(page.locator('#chat-screen')).toBeHidden();
  await expect(page.locator('#login-form')).toBeVisible();
  await expect(page.locator('#login-email')).toBeFocused();

  // After login the bottom nav opens chat with writing enabled.
  await fillLogin(page, USER.email, USER.password);
  await expect(page.locator('#home-screen')).toBeVisible();
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(page.locator('#home-screen')).toBeHidden();
  await expect(page.locator('#chat-guest-notice')).toBeHidden();
  await expect(page.locator('#chat-mode-note')).toHaveText('أي حد مسجّل دخول يقدر يكتب.');
  await expect(page.locator('#chat-input')).toBeEnabled();
  await expect(page.locator('#chat-send-btn')).toBeEnabled();
  await expect(page.locator('#chat-mode-toggle')).toBeHidden();
  await expect(page.locator('#chat-ai-panel')).toBeHidden();
  await expect(messages).toHaveCount(1);

  await page.locator('#chat-input').fill('أهلاً يا شباب');
  await page.locator('#chat-send-btn').click();
  await expect(messages).toHaveCount(2);
  const sent = messages.nth(1);
  await expect(sent.locator('.chat-msg-text')).toHaveText('أهلاً يا شباب');
  await expect(sent.locator('.chat-msg-name')).toHaveText('viewer');
  await expect(sent.locator('.chat-ban-btn')).toHaveCount(0);
  await expect(page.locator('#chat-input')).toHaveValue('');
  await expect(page.locator('#chat-empty')).toBeHidden();

  // Back to home and the bottom nav opens chat again.
  await page.locator('#chat-back-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  await expect(page.locator('#chat-screen')).toBeHidden();
  await expect(page.locator('#bottom-nav-chat')).toBeVisible();
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(page.locator('#home-screen')).toBeHidden();
  await expect(messages).toHaveCount(2);

  // Logging out and back in reloads chat messages cleanly.
  await page.locator('#chat-back-btn').click();
  await logout(page);
  await loginAs(page, USER);
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(messages).toHaveCount(2);
});

test('admin can limit chat to admins and ban a member from writing', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER, ADMIN], channels: [YT_CHANNEL] },
  });
  await page.goto('/');

  // Member writes a message.
  await loginAs(page, USER);
  await page.locator('#bottom-nav-chat').click();
  await page.locator('#chat-input').fill('رسالة عضو');
  await page.locator('#chat-send-btn').click();
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(1);
  await page.locator('#chat-back-btn').click();
  await logout(page);

  // Admin sees the mode toggle and the ban button.
  await loginAs(page, ADMIN);
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-mode-toggle')).toBeVisible();
  await expect(page.locator('#chat-mode-toggle')).toHaveText('وضع الشات: الكل يكتب');
  await expect(page.locator('#chat-messages .chat-msg .chat-ban-btn')).toHaveCount(1);

  // Switch to admins-only; the admin can still write.
  await page.locator('#chat-mode-toggle').click();
  await expect(page.locator('#chat-mode-toggle')).toHaveText('وضع الشات: الأدمن فقط');
  await expect(page.locator('#chat-mode-note')).toContainText('الأدمن فقط');
  await page.locator('#chat-input').fill('إعلان');
  await page.locator('#chat-send-btn').click();
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(2);

  // Member is now read-only.
  await page.locator('#chat-back-btn').click();
  await logout(page);
  await loginAs(page, USER);
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-mode-note')).toContainText('الأدمن فقط');
  await expect(page.locator('#chat-input')).toBeDisabled();
  await expect(page.locator('#chat-send-btn')).toBeDisabled();
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(2);

  // Admin reopens the chat to everyone, then bans the member.
  await page.locator('#chat-back-btn').click();
  await logout(page);
  await loginAs(page, ADMIN);
  await page.locator('#bottom-nav-chat').click();
  await page.locator('#chat-mode-toggle').click();
  await expect(page.locator('#chat-mode-toggle')).toHaveText('وضع الشات: الكل يكتب');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#chat-messages .chat-msg .chat-ban-btn').first().click();
  await expect(page.locator('#toast')).toHaveText('تم حظر العضو من الشات');

  // Banned member can still read, but cannot write.
  await page.locator('#chat-back-btn').click();
  await logout(page);
  await loginAs(page, USER);
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-banned-notice')).toBeVisible();
  await expect(page.locator('#chat-mode-note')).toHaveText('أنت محظور من الشات.');
  await expect(page.locator('#chat-input')).toBeDisabled();
  await expect(page.locator('#chat-send-btn')).toBeDisabled();
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(2);

  // The fake backend (mirroring the Firestore rules) rejects direct writes too.
  const rejected = await page.evaluate(async () => {
    try {
      await window.__YLH_TEST_BACKEND__.sendChatMessage({
        text: 'ممنوع',
        uid: 'user-1',
        displayName: 'viewer',
        photoURL: '',
      });
      return false;
    } catch (error) {
      return Boolean(error && error.code === 'permission-denied');
    }
  });
  expect(rejected).toBe(true);
});

test('chat avatars and home header show user photos with initial fallback', async ({ page }) => {
  await setupApp(page, {
    seed: {
      users: [AVATAR_USER, USER],
      channels: [YT_CHANNEL],
      chatMessages: [
        {
          id: 'msg-unsafe-photo',
          text: 'رسالة بصورة غير آمنة',
          uid: USER.uid,
          displayName: 'viewer',
          photoURL: 'javascript:alert(1)',
          createdAt: '2026-12-30T10:00:00.000Z',
        },
      ],
    },
  });
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64'
  );
  await page.route('https://lh3.googleusercontent.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: pixel })
  );
  await page.goto('/');

  // A signed-in user with a photo: the home header shows the thumbnail.
  await loginAs(page, AVATAR_USER);
  await expect(page.locator('#home-user-avatar img')).toHaveAttribute('src', AVATAR_USER.photoURL);
  await page.locator('#bottom-nav-chat').click();

  // An unsafe avatar URL is never rendered as an image; the initial shows instead.
  const unsafe = page.locator('#chat-messages .chat-msg').first();
  await expect(unsafe.locator('.chat-avatar img')).toHaveCount(0);
  await expect(unsafe.locator('.chat-avatar .user-avatar-initial')).toHaveText('V');

  await page.locator('#chat-input').fill('أهلاً');
  await page.locator('#chat-send-btn').click();
  const mine = page.locator('#chat-messages .chat-msg').nth(1);
  await expect(mine.locator('.chat-msg-name')).toHaveText('يوسف');
  await expect(mine.locator('.chat-avatar img')).toHaveAttribute('src', AVATAR_USER.photoURL);
  await expect(mine.locator('.chat-avatar img')).toBeVisible();

  // A user without a photo gets an initial-letter avatar instead.
  await page.locator('#chat-back-btn').click();
  await logout(page);
  await loginAs(page, USER);
  await expect(page.locator('#home-user-avatar img')).toHaveCount(0);
  await expect(page.locator('#home-user-avatar .user-avatar-initial')).toHaveText('V');
  await page.locator('#bottom-nav-chat').click();
  await page.locator('#chat-input').fill('رسالة تانية');
  await page.locator('#chat-send-btn').click();

  const messages = page.locator('#chat-messages .chat-msg');
  await expect(messages).toHaveCount(3);
  const last = messages.nth(2);
  await expect(last.locator('.chat-avatar img')).toHaveCount(0);
  await expect(last.locator('.chat-avatar .user-avatar-initial')).toHaveText('V');
  // Earlier messages keep the photo that was saved with them.
  await expect(messages.nth(1).locator('.chat-avatar img')).toHaveAttribute('src', AVATAR_USER.photoURL);
});

test('owner can add an admin with selected permissions, edit them and remove them', async ({ page }) => {
  await setupApp(page, {
    seed: {
      users: [ADMIN, HELPER, USER],
      channels: [YT_CHANNEL],
      chatMessages: [SEED_CHAT_MESSAGE],
    },
  });
  await page.goto('/');

  // --- Owner adds HELPER with only the ban permission.
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await expect(page.locator('#admin-admins-panel')).toBeVisible();
  await expect(page.locator('#admin-bans-panel')).toBeVisible();
  const selfItem = page.locator('#admin-list .admin-grant-item');
  await expect(selfItem).toHaveCount(1);
  await expect(selfItem).toContainText('أنت');
  await expect(selfItem).toContainText('صلاحيات كاملة');
  await expect(selfItem.locator('button[data-action]')).toHaveCount(0);

  // Validation messages.
  await page.locator('#admin-grant-submit').click();
  await expect(page.locator('#admin-grant-message')).toHaveText('اكتب UID المستخدم');
  // Emails (or email local parts with dots) are not Firebase UIDs.
  await page.locator('#admin-grant-uid').fill('mohamed.example@gmail.com');
  await page.locator('#admin-grant-submit').click();
  await expect(page.locator('#admin-grant-message')).toContainText('انسخ الـ User UID');
  await page.locator('#admin-grant-uid').fill(HELPER.uid);
  await page.locator('#admin-grant-submit').click();
  await expect(page.locator('#admin-grant-message')).toHaveText('اختار صلاحية واحدة على الأقل');

  await page.locator('#admin-grant-email').fill(HELPER.email);
  await page.locator('#admin-grant-name').fill(HELPER.displayName);
  await page.locator('input[name="admin-perm"][value="chatBan"]').check();
  await page.locator('#admin-grant-submit').click();
  await expect(page.locator('#toast')).toHaveText('تمت إضافة الأدمن');
  await expect(page.locator('#admin-grant-uid')).toHaveValue('');
  await expect(page.locator('#admin-grant-title')).toHaveText('إضافة أدمن جديد');

  const helperItem = page.locator(`#admin-list .admin-grant-item[data-uid="${HELPER.uid}"]`);
  await expect(page.locator('#admin-list .admin-grant-item')).toHaveCount(2);
  await expect(helperItem.locator('.admin-item-name')).toHaveText(HELPER.displayName);
  await expect(helperItem.locator('.admin-badge.is-perm')).toHaveText(['حظر الأعضاء']);
  let db = await readDb(page);
  expect(db.adminGrants[HELPER.uid].permissions).toEqual(['chatBan']);

  // The same UID cannot be added twice.
  await page.locator('#admin-grant-uid').fill(HELPER.uid);
  await page.locator('input[name="admin-perm"][value="stats"]').check();
  await page.locator('#admin-grant-submit').click();
  await expect(page.locator('#admin-grant-message')).toContainText('الأدمن ده مضاف بالفعل');
  await expect(page.locator('#admin-grant-message')).toBeVisible();

  // --- Owner edits permissions: replace ban with delete-message.
  await helperItem.locator('button[data-action="edit-admin"]').click();
  await expect(page.locator('#admin-grant-title')).toHaveText('تعديل صلاحيات الأدمن');
  await expect(page.locator('#admin-grant-uid')).toBeDisabled();
  await expect(page.locator('#admin-grant-uid')).toHaveValue(HELPER.uid);
  await expect(page.locator('input[name="admin-perm"][value="chatBan"]')).toBeChecked();
  await expect(page.locator('input[name="admin-perm"][value="chatDelete"]')).not.toBeChecked();
  await page.locator('input[name="admin-perm"][value="chatBan"]').uncheck();
  await page.locator('input[name="admin-perm"][value="chatDelete"]').check();
  await page.locator('#admin-grant-submit').click();
  await expect(page.locator('#toast')).toHaveText('تم حفظ صلاحيات الأدمن');
  await expect(helperItem.locator('.admin-badge.is-perm')).toHaveText(['حذف الرسائل']);
  await expect(page.locator('#admin-grant-uid')).toBeEnabled();
  db = await readDb(page);
  expect(db.adminGrants[HELPER.uid].permissions).toEqual(['chatDelete']);

  // --- HELPER logs in: only the admin panel notice + delete button in chat.
  await page.locator('#admin-logout-btn').click();
  await expect(page.locator('#auth-screen')).toBeVisible();
  await loginAs(page, HELPER);
  await expect(page.locator('#admin-open-btn')).toBeVisible();
  await expect(page.locator('#bottom-nav-stats')).toBeHidden();
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await expect(page.locator('#admin-stats-panel')).toBeHidden();
  await expect(page.locator('#admin-channel-form-panel')).toBeHidden();
  await expect(page.locator('#admin-channels-panel')).toBeHidden();
  await expect(page.locator('#admin-bans-panel')).toBeHidden();
  await expect(page.locator('#admin-admins-panel')).toBeHidden();
  await expect(page.locator('#admin-none-notice')).toBeVisible();

  await page.locator('#admin-back-btn').click();
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(page.locator('#chat-mode-toggle')).toBeHidden();
  await expect(page.locator('#chat-messages .chat-msg .chat-ban-btn')).toHaveCount(0);
  await expect(page.locator('#chat-messages .chat-msg .chat-delete-btn')).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#chat-messages .chat-msg .chat-delete-btn').click();
  await expect(page.locator('#toast')).toHaveText('تم حذف الرسالة');
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(0);
  await expect(page.locator('#chat-empty')).toBeVisible();

  // --- Owner removes HELPER; HELPER loses admin access completely.
  await page.locator('#chat-back-btn').click();
  await logout(page);
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  const helperAgain = page.locator(`#admin-list .admin-grant-item[data-uid="${HELPER.uid}"]`);
  await expect(helperAgain).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  await helperAgain.locator('button[data-action="remove-admin"]').click();
  await expect(page.locator('#toast')).toHaveText('تمت إزالة الأدمن');
  await expect(page.locator('#admin-list .admin-grant-item')).toHaveCount(1);
  db = await readDb(page);
  expect(db.adminGrants[HELPER.uid]).toBeUndefined();

  await page.locator('#admin-logout-btn').click();
  await expect(page.locator('#auth-screen')).toBeVisible();
  await loginAs(page, HELPER);
  await expect(page.locator('#admin-open-btn')).toBeHidden();
  await expect(page.locator('#bottom-nav-stats')).toBeHidden();
  await page.evaluate(() => {
    window.location.hash = '#admin';
  });
  await expect(page.locator('#toast')).toContainText('مش مسموح لك بالدخول للوحة التحكم');
  await expect(page.locator('#admin-screen')).toBeHidden();
  await expect(page.locator('#home-screen')).toBeVisible();
});

test('restricted chat moderator can ban, unban and delete messages but not manage channels or admins', async ({ page }) => {
  await setupApp(page, {
    seed: {
      users: [USER, ADMIN, CHAT_MOD],
      channels: [YT_CHANNEL],
      chatMessages: [SEED_CHAT_MESSAGE],
    },
  });
  await page.goto('/');

  await loginAs(page, CHAT_MOD);
  await expect(page.locator('#admin-open-btn')).toBeVisible();
  await expect(page.locator('#bottom-nav-stats')).toBeHidden();
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await expect(page.locator('#admin-bans-panel')).toBeVisible();
  await expect(page.locator('#admin-bans-empty')).toBeVisible();
  await expect(page.locator('#admin-stats-panel')).toBeHidden();
  await expect(page.locator('#admin-channel-form-panel')).toBeHidden();
  await expect(page.locator('#admin-channels-panel')).toBeHidden();
  await expect(page.locator('#admin-support-panel')).toBeHidden();
  await expect(page.locator('#admin-support-panel-2')).toBeHidden();
  await expect(page.locator('#admin-admins-panel')).toBeHidden();
  await expect(page.locator('#admin-none-notice')).toBeHidden();

  // The fake backend (mirroring firestore.rules) rejects everything outside
  // the moderator's chatBan + chatDelete permissions.
  const codes = await page.evaluate(async () => {
    const b = window.__YLH_TEST_BACKEND__;
    const attempt = async (fn) => {
      try {
        await fn();
        return 'allowed';
      } catch (error) {
        return error && error.code ? error.code : String(error);
      }
    };
    return {
      setChannel: await attempt(() =>
        b.setChannel('fake-channel', {
          name: 'قناة',
          platform: 'youtube',
          url: 'https://www.youtube.com/@fake',
          order: 1,
        })
      ),
      deleteChannel: await attempt(() => b.deleteChannel('ch-youtube')),
      getStats: await attempt(() => b.getStats()),
      setChatMode: await attempt(() => b.setChatMode('admins', 'mod-1')),
      saveAppSupport: await attempt(() =>
        b.saveAppSupport({ donationUrl: '', wallets: [{ label: 'اسم', value: '010' }] }, 'mod-1')
      ),
      saveAppSupport2: await attempt(() =>
        b.saveAppSupport(
          { donationUrl: '', wallets: [{ label: 'اسم', value: '010' }] },
          'mod-1',
          'secondary'
        )
      ),
      saveAdmin: await attempt(() =>
        b.saveAdmin('user-1', { permissions: ['stats'], isEdit: false })
      ),
      deleteAdmin: await attempt(() => b.deleteAdmin('admin-1')),
      listAdmins: await attempt(
        () => new Promise((resolve, reject) => {
          b.subscribeAdmins((items, error) => (error ? reject(error) : resolve(items)))();
        })
      ),
    };
  });
  expect(codes).toEqual({
    setChannel: 'permission-denied',
    deleteChannel: 'permission-denied',
    getStats: 'permission-denied',
    setChatMode: 'permission-denied',
    saveAppSupport: 'permission-denied',
    saveAppSupport2: 'permission-denied',
    saveAdmin: 'permission-denied',
    deleteAdmin: 'permission-denied',
    listAdmins: 'permission-denied',
  });

  // Chat screen: no mode toggle, but ban + delete buttons are available.
  await page.locator('#admin-back-btn').click();
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(page.locator('#chat-mode-toggle')).toBeHidden();
  await expect(page.locator('#chat-messages .chat-msg .chat-ban-btn')).toHaveCount(1);
  await expect(page.locator('#chat-messages .chat-msg .chat-delete-btn')).toHaveCount(1);

  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#chat-messages .chat-msg .chat-ban-btn').click();
  await expect(page.locator('#toast')).toHaveText('تم حظر العضو من الشات');
  let db = await readDb(page);
  expect(db.chatBans['user-1']).toBeTruthy();

  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#chat-messages .chat-msg .chat-delete-btn').click();
  await expect(page.locator('#toast')).toHaveText('تم حذف الرسالة');
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(0);
  await expect(page.locator('#chat-empty')).toBeVisible();

  // Admin panel lists the banned member and allows unbanning.
  await page.locator('#chat-back-btn').click();
  await page.locator('#admin-open-btn').click();
  const bannedItem = page.locator('#admin-bans-list .admin-ban-item');
  await expect(bannedItem).toHaveCount(1);
  await expect(bannedItem).toContainText('viewer');
  page.once('dialog', (dialog) => dialog.accept());
  await bannedItem.locator('button[data-action="unban"]').click();
  await expect(page.locator('#toast')).toHaveText('تم فك الحظر');
  await expect(page.locator('#admin-bans-list .admin-ban-item')).toHaveCount(0);
  await expect(page.locator('#admin-bans-empty')).toBeVisible();
  db = await readDb(page);
  expect(db.chatBans['user-1']).toBeUndefined();

  // The unbanned member can write again.
  await page.locator('#admin-logout-btn').click();
  await expect(page.locator('#auth-screen')).toBeVisible();
  await loginAs(page, USER);
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-input')).toBeEnabled();
  await page.locator('#chat-input').fill('رجعت أكتب');
  await page.locator('#chat-send-btn').click();
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(1);
  await expect(page.locator('#chat-messages .chat-msg .chat-msg-text')).toHaveText('رجعت أكتب');
});

test('share button opens platform links for the app link, copies it and closes properly', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');
  await loginAs(page, USER);

  await page.evaluate(() => {
    window.__copied = '';
    window.__shared = null;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__copied = text;
        },
      },
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data) => {
        window.__shared = data;
      },
    });
  });

  await expect(page.locator('#share-open-btn')).toBeVisible();
  await page.locator('#share-open-btn').click();
  await expect(page.locator('#share-modal')).toBeVisible();
  await expect(page.locator('#share-title')).toHaveText('شارك التطبيق');
  await expect(page.locator('#share-link-text')).toHaveText(APP_SHARE_URL);

  const links = await page.evaluate(() => {
    const info = (id) => {
      const el = document.getElementById(id);
      return { href: el.getAttribute('href'), target: el.getAttribute('target'), rel: el.getAttribute('rel') };
    };
    return {
      whatsapp: info('share-whatsapp'),
      telegram: info('share-telegram'),
      facebook: info('share-facebook'),
      x: info('share-x'),
    };
  });
  const encUrl = encodeURIComponent(APP_SHARE_URL);
  expect(links.whatsapp.href).toContain('https://wa.me/?text=');
  expect(links.whatsapp.href).toContain(encUrl);
  expect(links.telegram.href).toContain('https://t.me/share/url?url=');
  expect(links.telegram.href).toContain(encUrl);
  expect(links.facebook.href).toBe(`https://www.facebook.com/sharer/sharer.php?u=${encUrl}`);
  expect(links.x.href).toContain('https://twitter.com/intent/tweet?');
  expect(links.x.href).toContain(encUrl);
  for (const link of Object.values(links)) {
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
  }

  // Copy link button.
  await page.locator('#share-copy-btn').click();
  await expect(page.locator('#toast')).toHaveText('تم نسخ اللينك');
  await expect(page.locator('#share-message')).toHaveText('تم نسخ اللينك');
  expect(await page.evaluate(() => window.__copied)).toBe(APP_SHARE_URL);

  // Native share (when supported) shares the same link and closes the sheet.
  await expect(page.locator('#share-native-btn')).toBeVisible();
  await page.locator('#share-native-btn').click();
  await expect(page.locator('#share-modal')).toBeHidden();
  const shared = await page.evaluate(() => window.__shared);
  expect(shared.url).toBe(APP_SHARE_URL);
  expect(shared.text).toContain('Yousef Live Hub');

  // Close button and Escape key both close the sheet.
  await page.locator('#share-open-btn').click();
  await expect(page.locator('#share-modal')).toBeVisible();
  await page.locator('#share-close-btn').click();
  await expect(page.locator('#share-modal')).toBeHidden();
  await page.locator('#share-open-btn').click();
  await expect(page.locator('#share-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#share-modal')).toBeHidden();
});

test('restricted admin with channels, stats and chatMode permissions gets only those panels and tools', async ({ page }) => {
  const CONTENT_MOD = {
    uid: 'content-1',
    email: 'content@example.com',
    password: 'contentpass123',
    emailVerified: true,
    displayName: 'مشرف المحتوى',
    admin: true,
    adminPermissions: ['channels', 'stats', 'chatMode'],
  };
  await setupApp(page, {
    seed: {
      users: [USER, ADMIN, CONTENT_MOD],
      channels: [YT_CHANNEL],
      chatMessages: [SEED_CHAT_MESSAGE],
    },
  });
  await page.goto('/');

  await loginAs(page, CONTENT_MOD);
  await expect(page.locator('#admin-open-btn')).toBeVisible();
  await expect(page.locator('#bottom-nav-stats')).toBeVisible();
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();
  await expect(page.locator('#admin-stats-panel')).toBeVisible();
  await expect(page.locator('#admin-channel-form-panel')).toBeVisible();
  await expect(page.locator('#admin-channels-panel')).toBeVisible();
  await expect(page.locator('#admin-support-panel')).toBeVisible();
  await expect(page.locator('#admin-support-panel-2')).toBeVisible();
  await expect(page.locator('#admin-bans-panel')).toBeHidden();
  await expect(page.locator('#admin-admins-panel')).toBeHidden();
  await expect(page.locator('#admin-none-notice')).toBeHidden();
  await expect(page.locator('#admin-channels-list .admin-item')).toHaveCount(1);
  await expect(page.locator('#admin-list .admin-grant-item')).toHaveCount(0);

  // The fake backend rejects everything outside the granted permissions.
  const codes = await page.evaluate(async () => {
    const b = window.__YLH_TEST_BACKEND__;
    const attempt = async (fn) => {
      try {
        await fn();
        return 'allowed';
      } catch (error) {
        return error && error.code ? error.code : String(error);
      }
    };
    return {
      setChatMode: await attempt(() => b.setChatMode('admins', 'content-1')),
      banUser: await attempt(() => b.banUser({ uid: 'user-1', displayName: 'viewer', adminUid: 'content-1' })),
      unbanUser: await attempt(() => b.unbanUser('user-1')),
      deleteChatMessage: await attempt(() => b.deleteChatMessage('msg-seed-1')),
      listBans: await attempt(
        () => new Promise((resolve, reject) => {
          b.subscribeChatBans((items, error) => (error ? reject(error) : resolve(items)))();
        })
      ),
      saveAppSupport: await attempt(() =>
        b.saveAppSupport({ donationUrl: '', wallets: [{ label: 'اسم', value: '010' }] }, 'content-1')
      ),
      saveAppSupport2: await attempt(() =>
        b.saveAppSupport(
          { donationUrl: '', wallets: [{ label: 'اسم', value: '010' }] },
          'content-1',
          'secondary'
        )
      ),
      saveAdmin: await attempt(() => b.saveAdmin('user-1', { permissions: ['stats'], isEdit: false })),
    };
  });
  expect(codes).toEqual({
    setChatMode: 'allowed',
    saveAppSupport: 'allowed',
    saveAppSupport2: 'allowed',
    banUser: 'permission-denied',
    unbanUser: 'permission-denied',
    deleteChatMessage: 'permission-denied',
    listBans: 'permission-denied',
    saveAdmin: 'permission-denied',
  });

  // Chat: only the mode toggle is available, no ban/delete buttons.
  // The backend call above already switched the mode to admins-only.
  await page.locator('#admin-back-btn').click();
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(page.locator('#chat-mode-toggle')).toBeVisible();
  await expect(page.locator('#chat-mode-toggle')).toHaveText('وضع الشات: الأدمن فقط');
  await expect(page.locator('#chat-messages .chat-msg .chat-ban-btn')).toHaveCount(0);
  await expect(page.locator('#chat-messages .chat-msg .chat-delete-btn')).toHaveCount(0);
  // No chatBan/chatDelete permission: the AI review panel stays hidden too.
  await expect(page.locator('#chat-ai-panel')).toBeHidden();
  await page.locator('#chat-mode-toggle').click();
  await expect(page.locator('#toast')).toHaveText('تم: الكل يقدر يكتب');
  await expect(page.locator('#chat-mode-toggle')).toHaveText('وضع الشات: الكل يكتب');
  const mode = await page.evaluate(() => JSON.parse(localStorage.getItem('__ylh_fake_backend_v1')).chatMode);
  expect(mode).toBe('all');
});

// ---------------------------------------------------------------------------
// Admin AI chat review (Cloudflare Worker + Gemini, optional)
// ---------------------------------------------------------------------------

test('owner reviews the chat with AI, then deletes and bans from the flagged results', async ({ page }) => {
  const CONTENT_MOD = {
    uid: 'content-ai-1',
    email: 'content-ai@example.com',
    password: 'contentpass123',
    emailVerified: true,
    displayName: 'مشرف المحتوى',
    admin: true,
    adminPermissions: ['channels', 'stats', 'chatMode'],
  };
  const seedMessages = [
    { id: 'msg-seed-1', text: 'اشتروا من الرابط ده', uid: USER.uid, displayName: 'viewer', createdAt: '2026-12-30T10:00:00.000Z' },
    { id: 'msg-seed-2', text: 'كلام وحش', uid: HELPER.uid, displayName: 'مساعد', createdAt: '2026-12-30T10:01:00.000Z' },
    { id: 'msg-seed-3', text: 'صباح الخير', uid: USER.uid, displayName: 'viewer', createdAt: '2026-12-30T10:02:00.000Z' },
  ];
  await setupApp(page, {
    seed: {
      users: [USER, HELPER, ADMIN, CONTENT_MOD],
      channels: [YT_CHANNEL],
      chatMessages: seedMessages,
    },
  });
  const worker = await mockAiWorker(page, {
    reply: {
      status: 200,
      body: {
        ok: true,
        reviewed: 3,
        summary: 'فيه رسالتين محتاجين مراجعة.',
        flags: [
          { id: 'msg-seed-1', category: 'spam', severity: 'medium', reason: 'رابط مشبوه' },
          { id: 'msg-seed-2', category: 'abuse', severity: 'high', reason: 'شتيمة واضحة' },
          // Unknown id: must be ignored by the client.
          { id: 'msg-ghost', category: 'scam', severity: 'high', reason: 'مش موجودة' },
        ],
      },
    },
  });
  await page.goto('/');

  // Owner: the panel shows up and the Worker health check runs once.
  await loginAs(page, ADMIN);
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  const panel = page.locator('#chat-ai-panel');
  await expect(panel).toBeVisible();
  await expect.poll(() => worker.healthCalls.length).toBe(1);
  await expect(page.locator('#chat-ai-status')).toHaveText('');
  await expect(page.locator('#chat-ai-results')).toBeHidden();
  await expect(page.locator('#chat-ai-clear-btn')).toBeHidden();

  // Review: sends only { id, author, text } for the recent messages with the
  // admin's Firebase ID token, and renders flags sorted by severity.
  await page.locator('#chat-ai-review-btn').click();
  await expect(page.locator('#chat-ai-results')).toBeVisible();
  expect(worker.reviewCalls).toHaveLength(1);
  const reviewCall = worker.reviewCalls[0];
  expect(reviewCall.headers.authorization).toBe('Bearer fake-id-token-admin-1');
  expect(reviewCall.body).toEqual({
    messages: [
      { id: 'msg-seed-1', author: 'viewer', text: 'اشتروا من الرابط ده' },
      { id: 'msg-seed-2', author: 'مساعد', text: 'كلام وحش' },
      { id: 'msg-seed-3', author: 'viewer', text: 'صباح الخير' },
    ],
  });
  for (const sent of reviewCall.body.messages) {
    expect(Object.keys(sent).sort()).toEqual(['author', 'id', 'text']);
  }
  const sentJson = JSON.stringify(reviewCall.body);
  expect(sentJson).not.toContain('user-1');
  expect(sentJson).not.toContain('helper-1');
  expect(sentJson).not.toContain('@example.com');

  const results = page.locator('#chat-ai-results');
  await expect(results.locator('.chat-ai-summary')).toHaveText('فيه رسالتين محتاجين مراجعة.');
  const items = results.locator('.chat-ai-item');
  await expect(items).toHaveCount(2);
  await expect(page.locator('#chat-ai-status')).toHaveText('المراجعة خلصت: 2 رسالة محتاجة انتباه.');
  await expect(page.locator('#chat-ai-clear-btn')).toBeVisible();

  const abuseItem = results.locator('.chat-ai-item[data-id="msg-seed-2"]');
  await expect(abuseItem.locator('.chat-ai-author')).toHaveText('مساعد');
  await expect(abuseItem.locator('.chat-ai-badge').nth(0)).toHaveText('خطورة عالية');
  await expect(abuseItem.locator('.chat-ai-badge').nth(1)).toHaveText('إساءة');
  await expect(abuseItem.locator('.chat-ai-text')).toHaveText('كلام وحش');
  await expect(abuseItem.locator('.chat-ai-reason')).toHaveText('سبب الاقتراح: شتيمة واضحة');

  const spamItem = results.locator('.chat-ai-item[data-id="msg-seed-1"]');
  await expect(items.nth(0)).toHaveAttribute('data-id', 'msg-seed-2');
  await expect(spamItem.locator('.chat-ai-author')).toHaveText('viewer');
  await expect(spamItem.locator('.chat-ai-badge').nth(0)).toHaveText('خطورة متوسطة');
  await expect(spamItem.locator('.chat-ai-badge').nth(1)).toHaveText('سبام');
  await expect(spamItem.locator('.chat-ai-text')).toHaveText('اشتروا من الرابط ده');
  await expect(spamItem.locator('button[data-ai-action="delete"]')).toHaveText('حذف الرسالة');
  await expect(spamItem.locator('button[data-ai-action="ban"]')).toHaveText('حظر العضو');

  // Delete the flagged message after confirming.
  page.once('dialog', (dialog) => dialog.accept());
  await spamItem.locator('button[data-ai-action="delete"]').click();
  await expect(page.locator('#toast')).toHaveText('تم حذف الرسالة');
  await expect(spamItem).toHaveClass(/is-done/);
  await expect(spamItem.locator('button[data-ai-action]')).toHaveCount(0);
  await expect(spamItem.locator('.chat-ai-done-note')).toHaveText('الرسالة دي اتحذفت.');
  await expect(spamItem.locator('.chat-ai-text')).toHaveCount(0);
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(2);
  let db = await readDb(page);
  expect(db.chatMessages.map((message) => message.id)).toEqual(['msg-seed-2', 'msg-seed-3']);

  // Ban the flagged member after confirming.
  page.once('dialog', (dialog) => dialog.accept());
  await abuseItem.locator('button[data-ai-action="ban"]').click();
  await expect(page.locator('#toast')).toHaveText('تم حظر العضو من الشات');
  await expect(abuseItem).toHaveClass(/is-done/);
  const banBtn = abuseItem.locator('button[data-ai-action="ban"]');
  await expect(banBtn).toHaveText('تم الحظر');
  await expect(banBtn).toBeDisabled();
  db = await readDb(page);
  expect(db.chatBans[HELPER.uid]).toBeTruthy();

  // Declining the confirm dialog does nothing.
  page.once('dialog', (dialog) => dialog.dismiss());
  await abuseItem.locator('button[data-ai-action="delete"]').click();
  await expect(page.locator('#chat-messages .chat-msg')).toHaveCount(2);
  db = await readDb(page);
  expect(db.chatMessages.map((message) => message.id)).toEqual(['msg-seed-2', 'msg-seed-3']);

  // Hide the results.
  await page.locator('#chat-ai-clear-btn').click();
  await expect(page.locator('#chat-ai-results')).toBeHidden();
  await expect(page.locator('#chat-ai-clear-btn')).toBeHidden();
  await expect(page.locator('#chat-ai-status')).toHaveText('');

  // A restricted admin without chatBan/chatDelete never sees the AI panel.
  await page.locator('#chat-back-btn').click();
  await logout(page);
  await loginAs(page, CONTENT_MOD);
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(panel).toBeHidden();
  expect(worker.healthCalls).toHaveLength(1);
});

test('restricted chat moderator sees AI errors and empty results, members never get the panel', async ({ page }) => {
  await setupApp(page, {
    seed: {
      users: [USER, ADMIN, CHAT_MOD],
      channels: [YT_CHANNEL],
      chatMessages: [SEED_CHAT_MESSAGE],
    },
  });
  const worker = await mockAiWorker(page, {
    configured: false,
    reply: { status: 503, body: { error: 'ai_not_configured' } },
  });
  await page.goto('/');

  // Restricted moderator (chatBan + chatDelete): panel is visible. The health
  // check reports the missing Gemini key before any review is attempted.
  await loginAs(page, CHAT_MOD);
  await page.locator('#bottom-nav-chat').click();
  const panel = page.locator('#chat-ai-panel');
  await expect(panel).toBeVisible();
  await expect.poll(() => worker.healthCalls.length).toBe(1);
  const status = page.locator('#chat-ai-status');
  await expect(status).toHaveText(AI_NOT_CONFIGURED);
  await expect(status).toHaveClass(/is-error/);
  await expect(page.locator('#chat-ai-results')).toBeHidden();

  // Pressing review while unconfigured sends the request and maps the 503.
  await page.locator('#chat-ai-review-btn').click();
  await expect.poll(() => worker.reviewCalls.length).toBe(1);
  expect(worker.reviewCalls[0].headers.authorization).toBe('Bearer fake-id-token-mod-1');
  await expect(status).toHaveText(AI_NOT_CONFIGURED);
  await expect(status).toHaveClass(/is-error/);
  await expect(page.locator('#chat-ai-results')).toBeHidden();
  await expect(page.locator('#chat-ai-clear-btn')).toBeHidden();
  await expect(page.locator('#chat-ai-review-btn')).toBeEnabled();

  // Once the Gemini key is configured, a clean review shows the success state.
  worker.configured = true;
  worker.reply = {
    status: 200,
    body: { ok: true, reviewed: 1, summary: 'الشات تمام.', flags: [] },
  };
  await page.locator('#chat-ai-review-btn').click();
  await expect(status).toHaveText('المراجعة خلصت: مفيش حاجة مشبوهة في آخر 1 رسالة.');
  await expect(status).toHaveClass(/is-success/);
  await expect(page.locator('#chat-ai-results')).toBeVisible();
  await expect(page.locator('#chat-ai-results .chat-ai-summary')).toHaveText('الشات تمام.');
  await expect(page.locator('#chat-ai-results .chat-ai-item')).toHaveCount(0);
  expect(worker.reviewCalls).toHaveLength(2);

  // A later failure clears the stale results and shows the mapped error.
  worker.reply = { status: 429, body: { error: 'rate_limited' } };
  await page.locator('#chat-ai-review-btn').click();
  await expect(status).toHaveText('طلبات كتير على الـ AI؛ استنى دقيقة وجرب تاني.');
  await expect(status).toHaveClass(/is-error/);
  await expect(page.locator('#chat-ai-results')).toBeHidden();
  await expect(page.locator('#chat-ai-clear-btn')).toBeHidden();
  expect(worker.reviewCalls).toHaveLength(3);

  // A regular member does not see the AI panel and no review is requested.
  await page.locator('#chat-back-btn').click();
  await logout(page);
  await loginAs(page, USER);
  await page.locator('#bottom-nav-chat').click();
  await expect(page.locator('#chat-screen')).toBeVisible();
  await expect(panel).toBeHidden();
  expect(worker.reviewCalls).toHaveLength(3);
});

// ---------------------------------------------------------------------------
// PWA install helper (v2.6)
// ---------------------------------------------------------------------------

const IPHONE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1';
const ANDROID_TELEGRAM_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 Telegram-Android/11.2.0';

async function spoofUserAgent(page, userAgent, { platform = '' } = {}) {
  await page.addInitScript(
    ({ ua, plat }) => {
      Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => ua });
      if (plat) Object.defineProperty(navigator, 'platform', { configurable: true, get: () => plat });
    },
    { ua: userAgent, plat: platform }
  );
}

test('install buttons open the install sheet with browser steps and copy the app link', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');

  await expect(page.locator('#landing-install-btn')).toBeVisible();
  await expect(page.locator('#install-open-btn')).toBeHidden();

  await page.evaluate(() => {
    window.__copied = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__copied = text;
        },
      },
    });
  });

  await page.locator('#landing-install-btn').click();
  await expect(page.locator('#install-modal')).toBeVisible();
  await expect(page.locator('#install-steps-menu')).toBeVisible();
  await expect(page.locator('#install-steps-menu')).toContainText('تثبيت التطبيق');
  await expect(page.locator('#install-steps-ios')).toBeHidden();
  await expect(page.locator('#install-steps-inapp')).toBeHidden();
  await expect(page.locator('#install-prompt-btn')).toBeHidden();

  await page.locator('#install-copy-btn').click();
  await expect(page.locator('#install-message')).toHaveText('تم نسخ اللينك');
  await expect(page.locator('#toast')).toHaveText('تم نسخ اللينك');
  expect(await page.evaluate(() => window.__copied)).toBe(APP_SHARE_URL);

  // Escape closes the install sheet.
  await page.keyboard.press('Escape');
  await expect(page.locator('#install-modal')).toBeHidden();

  // The home header exposes the same install action to signed-in users.
  await loginAs(page, USER);
  await expect(page.locator('#install-open-btn')).toBeVisible();
  await page.locator('#install-open-btn').click();
  await expect(page.locator('#install-modal')).toBeVisible();
  await page.locator('#install-close-btn').click();
  await expect(page.locator('#install-modal')).toBeHidden();

  // Tapping the backdrop also closes it.
  await page.locator('#install-open-btn').click();
  await expect(page.locator('#install-modal')).toBeVisible();
  await page.locator('#install-modal [data-install-close]').click({ position: { x: 4, y: 4 } });
  await expect(page.locator('#install-modal')).toBeHidden();
});

test('iPhone Safari users see Add to Home Screen steps', async ({ page }) => {
  await spoofUserAgent(page, IPHONE_SAFARI_UA, { platform: 'iPhone' });
  await setupApp(page);
  await page.goto('/');

  await expect(page.locator('#landing-install-btn')).toBeVisible();
  await page.locator('#landing-install-btn').click();
  await expect(page.locator('#install-modal')).toBeVisible();
  await expect(page.locator('#install-steps-ios')).toBeVisible();
  await expect(page.locator('#install-steps-ios')).toContainText('إضافة إلى الشاشة الرئيسية');
  await expect(page.locator('#install-desc')).toContainText('Safari');
  await expect(page.locator('#install-steps-menu')).toBeHidden();
  await expect(page.locator('#install-steps-inapp')).toBeHidden();
  await expect(page.locator('#install-steps-ios-browser')).toBeHidden();
  await expect(page.locator('#install-prompt-btn')).toBeHidden();
});

test('Chrome on iPhone is told to open Safari first', async ({ page }) => {
  await spoofUserAgent(page, IPHONE_CHROME_UA, { platform: 'iPhone' });
  await setupApp(page);
  await page.goto('/');

  await page.locator('#landing-install-btn').click();
  await expect(page.locator('#install-modal')).toBeVisible();
  await expect(page.locator('#install-steps-ios-browser')).toBeVisible();
  await expect(page.locator('#install-steps-ios-browser')).toContainText('Safari');
  await expect(page.locator('#install-steps-ios')).toBeHidden();
  await expect(page.locator('#install-steps-menu')).toBeHidden();
});

test('in-app browsers show open-in-browser instructions', async ({ page }) => {
  await spoofUserAgent(page, ANDROID_TELEGRAM_UA, { platform: 'Linux armv8l' });
  await setupApp(page);
  await page.goto('/');

  await page.locator('#landing-install-btn').click();
  await expect(page.locator('#install-modal')).toBeVisible();
  await expect(page.locator('#install-steps-inapp')).toBeVisible();
  await expect(page.locator('#install-steps-inapp')).toContainText('فتح في المتصفح');
  await expect(page.locator('#install-steps-menu')).toBeHidden();
  await expect(page.locator('#install-steps-ios')).toBeHidden();
  await expect(page.locator('#install-copy-btn')).toBeVisible();
});

test('Chrome install prompt is used when available and appinstalled hides the install buttons', async ({ page }) => {
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');
  await expect(page.locator('#landing-install-btn')).toBeVisible();

  // A dismissed native prompt falls back to the manual browser steps.
  await page.evaluate(() => {
    window.__promptCalls = 0;
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = () => {
      window.__promptCalls += 1;
    };
    event.userChoice = Promise.resolve({ outcome: 'dismissed' });
    window.dispatchEvent(event);
  });
  await page.locator('#landing-install-btn').click();
  await expect.poll(() => page.evaluate(() => window.__promptCalls)).toBe(1);
  await expect(page.locator('#install-modal')).toBeVisible();
  await expect(page.locator('#install-steps-menu')).toBeVisible();
  await expect(page.locator('#install-prompt-btn')).toBeHidden();
  await page.locator('#install-close-btn').click();
  await expect(page.locator('#install-modal')).toBeHidden();

  // An accepted native prompt installs the app; appinstalled hides every entry point.
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = () => {
      window.__promptCalls += 1;
    };
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(event);
  });
  await page.locator('#landing-install-btn').click();
  await expect.poll(() => page.evaluate(() => window.__promptCalls)).toBe(2);
  await expect(page.locator('#install-modal')).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(page.locator('#toast')).toHaveText('تم تثبيت التطبيق على جهازك');
  await expect(page.locator('#landing-install-btn')).toBeHidden();

  await loginAs(page, USER);
  await expect(page.locator('#install-open-btn')).toBeHidden();
});

test('install buttons stay hidden when the app is already running standalone', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => true });
  });
  await setupApp(page, { seed: { users: [USER], channels: [YT_CHANNEL] } });
  await page.goto('/');

  await expect(page.locator('#landing-install-btn')).toBeHidden();
  await loginAs(page, USER);
  await expect(page.locator('#install-open-btn')).toBeHidden();
});

// ---------------------------------------------------------------------------
// Support / donation sheet (v2.7)
// ---------------------------------------------------------------------------

const SUPPORT_TEST_CONFIG = {
  title: 'ادعم يوسف لايف هب',
  message: 'لو التطبيق عجبك ساعدنا نكمّل.',
  note: 'أي دعم ولو بسيط بيفرق معانا.',
  donationLabel: 'تبرع من هنا',
  donationUrl: 'https://example.com/donate/yousef',
  wallets: [
    { id: 'vodafone-cash', label: 'فودافون كاش', value: '01012345678' },
    { id: 'orange-cash', label: 'اورنج كاش', value: '01298765432' },
  ],
};

test('support UI stays hidden when no donation link or wallets are configured', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER], channels: [YT_CHANNEL] },
    supportConfig: {
      donationUrl: 'http://insecure.example/donate',
      wallets: [{ id: 'vodafone-cash', label: 'فودافون كاش', value: '' }],
    },
  });
  await page.goto('/');

  await expect(page.locator('#landing-support-btn')).toBeHidden();
  await expect(page.locator('#footer-support-link')).toBeHidden();
  await expect(page.locator('#support-card')).toBeHidden();
  await expect(page.locator('#support-card-2')).toBeHidden();

  await loginAs(page, USER);
  await expect(page.locator('#support-card')).toBeHidden();
  await expect(page.locator('#support-card-2')).toBeHidden();
});

test('support sheet shows the donation link and copyable cash wallets', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER], channels: [YT_CHANNEL] },
    supportConfig: SUPPORT_TEST_CONFIG,
  });
  await page.goto('/');

  await page.evaluate(() => {
    window.__copied = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__copied = text;
        },
      },
    });
  });

  // Landing CTA and footer link are visible when support is configured.
  await expect(page.locator('#landing-support-btn')).toBeVisible();
  await expect(page.locator('#footer-support-link')).toBeVisible();

  await page.locator('#landing-support-btn').click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await expect(page.locator('#support-title')).toHaveText(SUPPORT_TEST_CONFIG.title);
  await expect(page.locator('#support-desc')).toHaveText(SUPPORT_TEST_CONFIG.message);
  await expect(page.locator('#support-note')).toHaveText(SUPPORT_TEST_CONFIG.note);

  const donateLink = page.locator('#support-donate-link');
  await expect(donateLink).toBeVisible();
  await expect(donateLink).toHaveText(SUPPORT_TEST_CONFIG.donationLabel);
  await expect(donateLink).toHaveAttribute('href', SUPPORT_TEST_CONFIG.donationUrl);
  await expect(donateLink).toHaveAttribute('target', '_blank');
  await expect(donateLink).toHaveAttribute('rel', 'noopener noreferrer');

  // The donation URL itself is shown (clickable + copyable) under the button.
  const donateUrlLink = page.locator('#support-donate-url');
  await expect(donateUrlLink).toBeVisible();
  await expect(donateUrlLink).toHaveText(SUPPORT_TEST_CONFIG.donationUrl);
  await expect(donateUrlLink).toHaveAttribute('href', SUPPORT_TEST_CONFIG.donationUrl);
  await expect(donateUrlLink).toHaveAttribute('target', '_blank');
  await expect(donateUrlLink).toHaveAttribute('rel', 'noopener noreferrer');
  await page.locator('.support-donate-copy').click();
  expect(await page.evaluate(() => window.__copied)).toBe(SUPPORT_TEST_CONFIG.donationUrl);
  await expect(page.locator('#support-message')).toHaveText('تم نسخ رابط الدعم');
  await expect(page.locator('#toast')).toHaveText('تم نسخ الرابط');

  const wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(2);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('فودافون كاش');
  await expect(wallets.nth(0).locator('.support-wallet-value')).toHaveText('01012345678');
  await expect(wallets.nth(1).locator('.support-wallet-label')).toHaveText('اورنج كاش');
  await expect(wallets.nth(1).locator('.support-wallet-value')).toHaveText('01298765432');

  // Copying each wallet copies its own value and reports success.
  await wallets.nth(0).locator('.support-wallet-copy').click();
  await expect(page.locator('#support-message')).toHaveText('تم نسخ رقم فودافون كاش');
  await expect(page.locator('#toast')).toHaveText('تم نسخ الرقم');
  expect(await page.evaluate(() => window.__copied)).toBe('01012345678');

  await wallets.nth(1).locator('.support-wallet-copy').click();
  await expect(page.locator('#support-message')).toHaveText('تم نسخ رقم اورنج كاش');
  expect(await page.evaluate(() => window.__copied)).toBe('01298765432');

  // Escape closes the sheet; the footer link opens it again.
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();
  await page.locator('#footer-support-link').click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await page.locator('#support-close-btn').click();
  await expect(page.locator('#support-modal')).toBeHidden();

  // Tapping the backdrop also closes it.
  await page.locator('#footer-support-link').click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await page.locator('#support-modal [data-support-close]').click({ position: { x: 4, y: 4 } });
  await expect(page.locator('#support-modal')).toBeHidden();
});

test('signed-in users see the support card on the home screen and invalid entries stay hidden', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER], channels: [YT_CHANNEL] },
    supportConfig: {
      donationUrl: '',
      donationLabel: 'تبرع للتطبيق',
      wallets: [
        { id: 'vodafone-cash', label: 'فودافون كاش', value: '01012345678' },
        { id: 'orange-cash', label: 'اورنج كاش', value: '' },
      ],
    },
  });
  await page.goto('/');
  await loginAs(page, USER);

  await expect(page.locator('#support-card')).toBeVisible();
  await expect(page.locator('#support-card-title')).toHaveText('ادعم يوسف لايف هب');
  await page.locator('#support-open-btn').click();
  await expect(page.locator('#support-modal')).toBeVisible();

  // No valid donation link: the donate button stays hidden.
  await expect(page.locator('#support-donate-link')).toBeHidden();
  // Only the complete wallet is rendered.
  const wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(1);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('فودافون كاش');
  await expect(wallets.nth(0).locator('.support-wallet-value')).toHaveText('01012345678');
  await expect(page.locator('#support-wallets-wrap')).toBeVisible();

  // Without a note, the note paragraph stays hidden.
  await expect(page.locator('#support-note')).toBeHidden();
});

test('support sheet hides the cash section when only a donation link is configured', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER], channels: [YT_CHANNEL] },
    supportConfig: {
      donationLabel: 'ادعمنا على Ko-fi',
      donationUrl: 'https://ko-fi.com/yousef',
      wallets: [],
    },
  });
  await page.goto('/');
  await page.locator('#landing-support-btn').click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await expect(page.locator('#support-donate-link')).toBeVisible();
  await expect(page.locator('#support-donate-link')).toHaveText('ادعمنا على Ko-fi');
  await expect(page.locator('#support-donate-link')).toHaveAttribute('href', 'https://ko-fi.com/yousef');
  await expect(page.locator('#support-wallets-wrap')).toBeHidden();
  await expect(page.locator('#support-wallets .support-wallet')).toHaveCount(0);
});

test('admin edits app support settings: donation link, cash number and owner name', async ({ page }) => {
  const STATIC_SUPPORT = {
    title: 'ادعم يوسف لايف هب',
    message: 'لو التطبيق عجبك ساعدنا نكمّل.',
    note: 'أي دعم بيفرق.',
    donationLabel: 'تبرع للتطبيق',
    donationUrl: '',
    wallets: [{ id: 'cash-wallet', label: 'يوسف مجدي', value: '01224400611' }],
  };
  await setupApp(page, {
    seed: { users: [ADMIN, USER], channels: [YT_CHANNEL] },
    supportConfig: STATIC_SUPPORT,
  });
  await page.goto('/');

  // Guests see the static support fallback before any Firestore settings exist.
  await expect(page.locator('#landing-support-btn')).toBeVisible();

  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-support-panel')).toBeVisible();
  await expect(page.locator('#app-support-name')).toHaveValue('يوسف مجدي');
  await expect(page.locator('#app-support-url')).toHaveValue('');

  // The cash row is prefilled from support-config.js with owner name + number fields.
  const rows = page.locator('#app-support-wallets .wallet-edit-row');
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0).locator('.wallet-edit-label')).toHaveValue('يوسف مجدي');
  await expect(rows.nth(0).locator('.wallet-edit-value')).toHaveValue('01224400611');
  await expect(rows.nth(0).locator('.wallet-edit-label')).toHaveAttribute('placeholder', 'اسم صاحب الرقم');
  await expect(rows.nth(0).locator('.wallet-edit-value')).toHaveAttribute('placeholder', 'رقم الكاش');

  // Invalid donation URL + incomplete cash row are rejected with Arabic messages.
  await page.locator('#app-support-url').fill('http://bad.example/donate');
  await rows.nth(0).locator('.wallet-edit-label').fill('يوسف مجدي');
  await rows.nth(0).locator('.wallet-edit-value').fill('');
  await page.locator('#admin-support-submit').click();
  await expect(page.locator('#err-app-support-url')).toHaveText(
    'رابط الدعم لازم يبدأ بـ https:// ويكون صحيح'
  );
  await expect(page.locator('#err-app-support-wallets')).toHaveText(
    'اكتب اسم صاحب الرقم والرقم مع بعض، أو امسح الصف'
  );
  let db = await readDb(page);
  expect(db.appSupport).toBeNull();

  // Saving cash entries with the donation link left empty is allowed.
  await page.locator('#app-support-url').fill('');
  await rows.nth(0).locator('.wallet-edit-label').fill('يوسف مجدي');
  await rows.nth(0).locator('.wallet-edit-value').fill('01224400611');
  await page.locator('#app-support-add-wallet').click();
  await expect(rows).toHaveCount(2);
  await rows.nth(1).locator('.wallet-edit-label').fill('أحمد علي');
  await rows.nth(1).locator('.wallet-edit-value').fill('01099998888');
  await page.locator('#admin-support-submit').click();
  await expect(page.locator('#toast')).toHaveText('تم حفظ إعدادات الدعم');
  await expect(page.locator('#admin-support-message')).toHaveText('تم حفظ إعدادات الدعم');
  db = await readDb(page);
  expect(db.appSupport).toMatchObject({
    name: 'يوسف مجدي',
    donationUrl: '',
    wallets: [
      { label: 'يوسف مجدي', value: '01224400611' },
      { label: 'أحمد علي', value: '01099998888' },
    ],
    updatedBy: ADMIN.uid,
  });

  // The saved data is kept in the form after saving.
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('.wallet-edit-label')).toHaveValue('يوسف مجدي');
  await page.locator('#admin-back-btn').click();
  await logout(page);

  // Guests see the saved cash entries (owner name + number) and no donate link yet.
  await expect(page.locator('#landing-support-btn')).toBeVisible();
  await page.locator('#landing-support-btn').click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await expect(page.locator('#support-donate-link')).toBeHidden();
  let wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(2);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('يوسف مجدي');
  await expect(wallets.nth(0).locator('.support-wallet-value')).toHaveText('01224400611');
  await expect(wallets.nth(1).locator('.support-wallet-label')).toHaveText('أحمد علي');
  await expect(wallets.nth(1).locator('.support-wallet-value')).toHaveText('01099998888');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  // Adding the donation link later shows the donate button before the cash section.
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(rows).toHaveCount(2);
  await page.locator('#app-support-url').fill('https://example.com/donate/app');
  await page.locator('#admin-support-submit').click();
  await expect(page.locator('#toast')).toHaveText('تم حفظ إعدادات الدعم');
  db = await readDb(page);
  expect(db.appSupport.donationUrl).toBe('https://example.com/donate/app');
  await page.locator('#admin-back-btn').click();
  await logout(page);

  await expect(page.locator('#landing-support-btn')).toBeVisible();
  await page.locator('#landing-support-btn').click();
  const donateLink = page.locator('#support-donate-link');
  await expect(donateLink).toBeVisible();
  await expect(donateLink).toHaveText('تبرع للتطبيق');
  await expect(donateLink).toHaveAttribute('href', 'https://example.com/donate/app');
  await expect(donateLink).toHaveAttribute('target', '_blank');
  await expect(donateLink).toHaveAttribute('rel', 'noopener noreferrer');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  // Clearing both overrides the static fallback and hides all app support UI.
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(rows).toHaveCount(2);
  await page.locator('#app-support-url').fill('');
  await rows.nth(0).locator('.wallet-edit-remove').click();
  await expect(rows).toHaveCount(1);
  await rows.nth(0).locator('.wallet-edit-remove').click();
  await expect(rows).toHaveCount(0);
  await page.locator('#admin-support-submit').click();
  await expect(page.locator('#toast')).toHaveText('تم حفظ إعدادات الدعم');
  db = await readDb(page);
  expect(db.appSupport).toMatchObject({ donationUrl: '', wallets: [] });
  await page.locator('#admin-back-btn').click();
  await logout(page);

  await expect(page.locator('#landing-support-btn')).toBeHidden();
  await expect(page.locator('#footer-support-link')).toBeHidden();
  await expect(page.locator('#support-card')).toBeHidden();
});

test('second app support slot starts empty and is ready for a cash number or donation link', async ({ page }) => {
  const STATIC_SUPPORT = {
    name: 'يوسف مجدي',
    title: 'ادعم يوسف لايف هب',
    message: 'لو التطبيق عجبك ساعدنا نكمّل.',
    note: 'أي دعم بيفرق.',
    donationLabel: 'تبرع للتطبيق',
    donationUrl: '',
    wallets: [{ id: 'cash-wallet', label: 'يوسف مجدي', value: '01224400611' }],
  };
  await setupApp(page, {
    seed: { users: [ADMIN, USER], channels: [YT_CHANNEL] },
    supportConfig: STATIC_SUPPORT,
  });
  await page.goto('/');

  // Guests get the primary support from support-config.js named after its owner; no second card.
  await expect(page.locator('#landing-support-btn')).toBeVisible();
  await page.locator('#landing-support-btn').click();
  await expect(page.locator('#support-title')).toHaveText('ادعم يوسف مجدي');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-support-panel-2')).toBeVisible();
  await expect(page.locator('#app-support-name')).toHaveValue('يوسف مجدي');

  // The extra panel is ready with a blank name, URL and one blank cash row.
  await expect(page.locator('#app-support-name-2')).toHaveValue('');
  await expect(page.locator('#app-support-url-2')).toHaveValue('');
  const rows2 = page.locator('#app-support-wallets-2 .wallet-edit-row');
  await expect(rows2).toHaveCount(1);
  await expect(rows2.nth(0).locator('.wallet-edit-label')).toHaveValue('');
  await expect(rows2.nth(0).locator('.wallet-edit-value')).toHaveValue('');
  await expect(rows2.nth(0).locator('.wallet-edit-label')).toHaveAttribute(
    'placeholder',
    'اسم صاحب الرقم'
  );
  await expect(rows2.nth(0).locator('.wallet-edit-value')).toHaveAttribute(
    'placeholder',
    'رقم الكاش'
  );

  // An invalid link in the second slot is rejected and keeps the doc empty.
  await page.locator('#app-support-url-2').fill('http://bad.example/extra');
  await page.locator('#admin-support-submit-2').click();
  await expect(page.locator('#err-app-support-url-2')).toHaveText(
    'رابط الدعم لازم يبدأ بـ https:// ويكون صحيح'
  );
  let db = await readDb(page);
  expect(db.appSupport2).toBeNull();

  // Save cash owner name + number in the second slot without touching the first.
  await page.locator('#app-support-url-2').fill('');
  await rows2.nth(0).locator('.wallet-edit-label').fill('محمد علي');
  await rows2.nth(0).locator('.wallet-edit-value').fill('01011112222');
  await page.locator('#admin-support-submit-2').click();
  await expect(page.locator('#toast')).toHaveText('تم حفظ إعدادات الدعم');
  await expect(page.locator('#admin-support-message-2')).toHaveText('تم حفظ إعدادات الدعم');
  db = await readDb(page);
  expect(db.appSupport).toBeNull();
  expect(db.appSupport2).toMatchObject({
    name: '',
    donationUrl: '',
    wallets: [{ label: 'محمد علي', value: '01011112222' }],
    updatedBy: ADMIN.uid,
  });

  // Signed-in home shows the second card directly beneath the first, named
  // after its own settings: first "ادعم يوسف مجدي", second "ادعم محمد علي".
  await page.locator('#admin-back-btn').click();
  await expect(page.locator('#support-card')).toBeVisible();
  await expect(page.locator('#support-card-2')).toBeVisible();
  await expect(page.locator('#support-card + #support-card-2')).toHaveCount(1);
  await expect(page.locator('#support-card-title')).toHaveText('ادعم يوسف مجدي');
  await expect(page.locator('#support-card-title-2')).toHaveText('ادعم محمد علي');
  await page.locator('#support-open-btn-2').click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await expect(page.locator('#support-title')).toHaveText('ادعم محمد علي');
  await expect(page.locator('#support-donate-link')).toBeHidden();
  let wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(1);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('محمد علي');
  await expect(wallets.nth(0).locator('.support-wallet-value')).toHaveText('01011112222');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  // Guests get the combined app-wide support sheet: base app title, both
  // wallets and no donate button since neither slot has a link yet.
  await logout(page);
  await page.locator('#landing-support-btn').click();
  await expect(page.locator('#support-title')).toHaveText('ادعم يوسف لايف هب');
  await expect(page.locator('#support-donate-link')).toBeHidden();
  wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(2);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('يوسف مجدي');
  await expect(wallets.nth(0).locator('.support-wallet-value')).toHaveText('01224400611');
  await expect(wallets.nth(1).locator('.support-wallet-label')).toHaveText('محمد علي');
  await expect(wallets.nth(1).locator('.support-wallet-value')).toHaveText('01011112222');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  // Add a slot name + donation link to the second slot; the name in settings
  // replaces the wallet-derived title on the second card and its sheet.
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(rows2).toHaveCount(1);
  await expect(page.locator('#app-support-name-2')).toHaveValue('محمد علي');
  await page.locator('#app-support-name-2').fill('mogrem');
  await page.locator('#app-support-url-2').fill('https://example.com/donate/extra');
  await page.locator('#admin-support-submit-2').click();
  await expect(page.locator('#toast')).toHaveText('تم حفظ إعدادات الدعم');
  db = await readDb(page);
  expect(db.appSupport2.name).toBe('mogrem');
  expect(db.appSupport2.donationUrl).toBe('https://example.com/donate/extra');
  expect(db.appSupport).toBeNull();
  await page.locator('#admin-back-btn').click();
  await logout(page);

  // A regular user sees both home cards, each named from its own settings.
  await loginAs(page, USER);
  await expect(page.locator('#support-card')).toBeVisible();
  await expect(page.locator('#support-card-2')).toBeVisible();
  await expect(page.locator('#support-card-title')).toHaveText('ادعم يوسف مجدي');
  await expect(page.locator('#support-card-title-2')).toHaveText('ادعم mogrem');
  await page.locator('#support-open-btn-2').click();
  await expect(page.locator('#support-title')).toHaveText('ادعم mogrem');
  await expect(page.locator('#support-donate-link')).toBeVisible();
  await expect(page.locator('#support-donate-link')).toHaveText('تبرع للتطبيق');
  await expect(page.locator('#support-donate-link')).toHaveAttribute(
    'href',
    'https://example.com/donate/extra'
  );
  wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(1);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('محمد علي');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();
  await page.locator('#support-open-btn').click();
  await expect(page.locator('#support-title')).toHaveText('ادعم يوسف مجدي');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();
  await logout(page);

  // Clearing the second slot hides only the second card; the first stays.
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await page.locator('#app-support-name-2').fill('');
  await page.locator('#app-support-url-2').fill('');
  await rows2.nth(0).locator('.wallet-edit-remove').click();
  await expect(rows2).toHaveCount(0);
  await page.locator('#admin-support-submit-2').click();
  await expect(page.locator('#toast')).toHaveText('تم حفظ إعدادات الدعم');
  db = await readDb(page);
  expect(db.appSupport2).toMatchObject({ name: '', donationUrl: '', wallets: [] });
  await page.locator('#admin-back-btn').click();
  await expect(page.locator('#support-card')).toBeVisible();
  await expect(page.locator('#support-card-2')).toBeHidden();
});

test('empty primary app support falls back to the second slot for landing and footer buttons', async ({ page }) => {
  const STATIC_SUPPORT = {
    title: 'ادعم يوسف لايف هب',
    message: 'لو التطبيق عجبك ساعدنا نكمّل.',
    donationLabel: 'تبرع للتطبيق',
    donationUrl: '',
    wallets: [{ id: 'cash-wallet', label: 'يوسف مجدي', value: '01224400611' }],
  };
  await setupApp(page, {
    seed: {
      users: [USER],
      channels: [YT_CHANNEL],
      appSupport: { donationUrl: '', wallets: [] },
      appSupport2: {
        donationUrl: 'https://example.com/donate/second',
        wallets: [{ label: 'محمد علي', value: '01011112222' }],
      },
    },
    supportConfig: STATIC_SUPPORT,
  });
  await page.goto('/');

  // Primary is explicitly empty, so the landing/footer buttons use the second slot.
  await expect(page.locator('#landing-support-btn')).toBeVisible();
  await expect(page.locator('#footer-support-link')).toBeVisible();
  await page.locator('#landing-support-btn').click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await expect(page.locator('#support-title')).toHaveText('ادعم محمد علي');
  await expect(page.locator('#support-donate-link')).toHaveAttribute(
    'href',
    'https://example.com/donate/second'
  );
  const wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(1);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('محمد علي');
  await expect(wallets.nth(0).locator('.support-wallet-value')).toHaveText('01011112222');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  await loginAs(page, USER);
  await expect(page.locator('#support-card')).toBeHidden();
  await expect(page.locator('#support-card-2')).toBeVisible();
  await expect(page.locator('#support-card-title-2')).toHaveText('ادعم محمد علي');
  await page.locator('#support-open-btn-2').click();
  await expect(page.locator('#support-title')).toHaveText('ادعم محمد علي');
  await expect(page.locator('#support-donate-link')).toBeVisible();
  await expect(page.locator('#support-wallets .support-wallet')).toHaveCount(1);
});

test('landing and footer support sheets include a donation link saved in the second slot', async ({ page }) => {
  const STATIC_SUPPORT = {
    name: 'يوسف مجدي',
    title: 'ادعم يوسف لايف هب',
    message: 'لو التطبيق عجبك ساعدنا نكمّل.',
    note: 'أي دعم بيفرق.',
    donationLabel: 'تبرع للتطبيق',
    donationUrl: '',
    wallets: [{ id: 'cash-wallet', label: 'يوسف مجدي', value: '01224400611' }],
  };
  await setupApp(page, {
    seed: {
      users: [USER],
      channels: [YT_CHANNEL],
      appSupport: {
        name: 'Ci9.joe',
        donationUrl: '',
        wallets: [{ label: 'yousef magdy', value: '01224400611' }],
      },
      appSupport2: {
        name: 'Ci9.mogrem',
        donationUrl: 'https://tikalert-eg.com/mgrimci9',
        wallets: [{ label: 'محمد', value: '01011977952' }],
      },
    },
    supportConfig: STATIC_SUPPORT,
  });
  await page.goto('/');
  await page.evaluate(() => {
    window.__copied = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__copied = text;
        },
      },
    });
  });

  // Guest landing CTA opens the combined sheet: the second slot's donation
  // link is visible even though the first slot has no link.
  await expect(page.locator('#landing-support-btn')).toBeVisible();
  await page.locator('#landing-support-btn').click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await expect(page.locator('#support-title')).toHaveText('ادعم يوسف لايف هب');
  const donateLink = page.locator('#support-donate-link');
  await expect(donateLink).toBeVisible();
  await expect(donateLink).toHaveText('تبرع للتطبيق');
  await expect(donateLink).toHaveAttribute('href', 'https://tikalert-eg.com/mgrimci9');
  const donateUrlLink = page.locator('#support-donate-url');
  await expect(donateUrlLink).toBeVisible();
  await expect(donateUrlLink).toHaveText('https://tikalert-eg.com/mgrimci9');
  await expect(donateUrlLink).toHaveAttribute('href', 'https://tikalert-eg.com/mgrimci9');
  await expect(page.locator('.support-donate-btn')).toHaveCount(1);
  let wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(2);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('yousef magdy');
  await expect(wallets.nth(0).locator('.support-wallet-value')).toHaveText('01224400611');
  await expect(wallets.nth(1).locator('.support-wallet-label')).toHaveText('محمد');
  await expect(wallets.nth(1).locator('.support-wallet-value')).toHaveText('01011977952');
  await wallets.nth(1).locator('.support-wallet-copy').click();
  expect(await page.evaluate(() => window.__copied)).toBe('01011977952');
  await expect(page.locator('#support-message')).toHaveText('تم نسخ رقم محمد');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  // The footer link opens the same combined sheet for guests.
  await page.locator('#footer-support-link').click();
  await expect(page.locator('#support-title')).toHaveText('ادعم يوسف لايف هب');
  await expect(page.locator('#support-donate-link')).toHaveAttribute(
    'href',
    'https://tikalert-eg.com/mgrimci9'
  );
  await expect(page.locator('#support-wallets .support-wallet')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  // Home cards still open their own slot sheet (each card keeps its owner).
  await loginAs(page, USER);
  await expect(page.locator('#support-card-title')).toHaveText('ادعم Ci9.joe');
  await expect(page.locator('#support-card-title-2')).toHaveText('ادعم Ci9.mogrem');
  await page.locator('#support-open-btn').click();
  await expect(page.locator('#support-title')).toHaveText('ادعم Ci9.joe');
  await expect(page.locator('#support-donate-link')).toBeHidden();
  wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(1);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('yousef magdy');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  await page.locator('#support-open-btn-2').click();
  await expect(page.locator('#support-title')).toHaveText('ادعم Ci9.mogrem');
  await expect(page.locator('#support-donate-link')).toBeVisible();
  await expect(page.locator('#support-donate-link')).toHaveAttribute(
    'href',
    'https://tikalert-eg.com/mgrimci9'
  );
  await expect(page.locator('#support-donate-url')).toBeVisible();
  await expect(page.locator('#support-donate-url')).toHaveText('https://tikalert-eg.com/mgrimci9');
  await page.locator('.support-donate-copy').click();
  expect(await page.evaluate(() => window.__copied)).toBe('https://tikalert-eg.com/mgrimci9');
  await expect(page.locator('#support-message')).toHaveText('تم نسخ رابط الدعم');
  wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(1);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('محمد');
});

test('combined app support sheet shows both donation links when both slots have one', async ({ page }) => {
  await setupApp(page, {
    seed: {
      users: [USER],
      channels: [YT_CHANNEL],
      appSupport: {
        name: 'Ci9.joe',
        donationUrl: 'https://example.com/donate/joe',
        wallets: [{ label: 'yousef magdy', value: '01224400611' }],
      },
      appSupport2: {
        name: 'Ci9.mogrem',
        donationUrl: 'https://example.com/donate/mogrem',
        wallets: [{ label: 'محمد', value: '01011977952' }],
      },
    },
    supportConfig: {
      name: 'يوسف مجدي',
      title: 'ادعم يوسف لايف هب',
      message: 'لو التطبيق عجبك ساعدنا نكمّل.',
      note: 'أي دعم بيفرق.',
      donationLabel: 'تبرع للتطبيق',
      donationUrl: '',
      wallets: [],
    },
  });
  await page.goto('/');
  await page.locator('#landing-support-btn').click();
  await expect(page.locator('#support-modal')).toBeVisible();
  const links = page.locator('.support-donate-btn');
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAttribute('id', 'support-donate-link');
  await expect(links.nth(0)).toHaveText('تبرع للتطبيق');
  await expect(links.nth(0)).toHaveAttribute('href', 'https://example.com/donate/joe');
  await expect(links.nth(1)).toHaveText('تبرع لـ Ci9.mogrem');
  await expect(links.nth(1)).toHaveAttribute('href', 'https://example.com/donate/mogrem');
  await expect(links.nth(1)).toHaveAttribute('target', '_blank');
  await expect(links.nth(1)).toHaveAttribute('rel', 'noopener noreferrer');
  const urlLinks = page.locator('.support-donate-url');
  await expect(urlLinks).toHaveCount(2);
  await expect(urlLinks.nth(0)).toHaveAttribute('id', 'support-donate-url');
  await expect(urlLinks.nth(0)).toHaveText('https://example.com/donate/joe');
  await expect(urlLinks.nth(0)).toHaveAttribute('href', 'https://example.com/donate/joe');
  await expect(urlLinks.nth(1)).toHaveText('https://example.com/donate/mogrem');
  await expect(urlLinks.nth(1)).toHaveAttribute('href', 'https://example.com/donate/mogrem');
});

// ---------------------------------------------------------------------------
// Per-channel support (donation link + wallets configured on each channel)
// ---------------------------------------------------------------------------

const SUPPORTED_CHANNEL = {
  id: 'ch-supported',
  name: 'قناة Ci9.Joe',
  platform: 'facebook',
  url: 'https://www.facebook.com/ci9.joe',
  order: 5,
  supportDonationUrl: 'https://example.com/donate/ci9',
  supportWallets: [
    { label: 'فودافون كاش', value: '01099998888' },
    { label: 'إنستاباي', value: 'ci9@instapay' },
  ],
};

test('channels with support show a support button and their own sheet for guests and users', async ({ page }) => {
  await setupApp(page, {
    seed: { users: [USER], channels: [SUPPORTED_CHANNEL, YT_CHANNEL] },
  });
  await page.goto('/');

  // App-level support stays hidden (empty supportConfig in tests); only the
  // channel that has support fields gets a button.
  await expect(page.locator('#landing-support-btn')).toBeHidden();
  await expect(page.locator('#public-channels-list .channel-card')).toHaveCount(2);
  const publicSupportButtons = page.locator('#public-channels-list .channel-support-btn');
  await expect(publicSupportButtons).toHaveCount(1);
  await expect(publicSupportButtons.first()).toBeVisible();

  await publicSupportButtons.first().click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await expect(page.locator('#support-title')).toHaveText('ادعم قناة Ci9.Joe');
  await expect(page.locator('#support-desc')).toContainText('لو القناة عجبتك');
  await expect(page.locator('#support-donate-link')).toBeVisible();
  await expect(page.locator('#support-donate-link')).toHaveText('تبرع للقناة');
  await expect(page.locator('#support-donate-link')).toHaveAttribute('href', 'https://example.com/donate/ci9');
  await expect(page.locator('#support-donate-link')).toHaveAttribute('target', '_blank');
  await expect(page.locator('#support-donate-link')).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(page.locator('#support-donate-url')).toBeVisible();
  await expect(page.locator('#support-donate-url')).toHaveText('https://example.com/donate/ci9');
  await expect(page.locator('#support-donate-url')).toHaveAttribute('href', 'https://example.com/donate/ci9');
  const wallets = page.locator('#support-wallets .support-wallet');
  await expect(wallets).toHaveCount(2);
  await expect(wallets.nth(0).locator('.support-wallet-label')).toHaveText('فودافون كاش');
  await expect(wallets.nth(0).locator('.support-wallet-value')).toHaveText('01099998888');
  await expect(wallets.nth(1).locator('.support-wallet-label')).toHaveText('إنستاباي');
  await expect(wallets.nth(1).locator('.support-wallet-value')).toHaveText('ci9@instapay');

  await page.evaluate(() => {
    window.__copied = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__copied = text;
        },
      },
    });
  });
  await wallets.nth(1).locator('.support-wallet-copy').click();
  await expect(page.locator('#support-message')).toHaveText('تم نسخ رقم إنستاباي');
  await expect(page.locator('#toast')).toHaveText('تم نسخ الرقم');
  expect(await page.evaluate(() => window.__copied)).toBe('ci9@instapay');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  // Signed-in users get the same per-channel button under the home channel card.
  await loginAs(page, USER);
  const homeSupportButtons = page.locator('#channels-list .channel-support-btn');
  await expect(page.locator('#channels-list .channel-item')).toHaveCount(1);
  await expect(homeSupportButtons).toHaveCount(1);
  await expect(homeSupportButtons.first()).toBeVisible();
  await homeSupportButtons.first().click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await expect(page.locator('#support-title')).toHaveText('ادعم قناة Ci9.Joe');
  await expect(page.locator('#support-wallets .support-wallet')).toHaveCount(2);
  await page.locator('#support-close-btn').click();
  await expect(page.locator('#support-modal')).toBeHidden();
});

test('admin can add, validate and remove per-channel support fields', async ({ page }) => {
  await setupApp(page, { seed: { users: [ADMIN], channels: [] } });
  await page.goto('/');
  await loginAs(page, ADMIN);
  await page.locator('#admin-open-btn').click();
  await expect(page.locator('#admin-screen')).toBeVisible();

  await page.locator('#channel-name').fill('قناة الداعم');
  await page.locator('#channel-platform').selectOption('youtube');
  await page.locator('#channel-url').fill('https://www.youtube.com/@supporter');
  await page.locator('#channel-order').fill('7');

  // Invalid support URL + half-filled wallet row are rejected.
  await page.locator('#channel-support-url').fill('http://bad.example/donate');
  const walletRows = page.locator('#channel-support-wallets .wallet-edit-row');
  await expect(walletRows).toHaveCount(1);
  await walletRows.nth(0).locator('.wallet-edit-label').fill('فودافون كاش');
  await page.locator('#channel-submit').click();
  await expect(page.locator('#err-channel-support-url')).toBeVisible();
  await expect(page.locator('#err-channel-support-url')).toContainText('https://');
  await expect(page.locator('#err-channel-support-wallets')).toBeVisible();
  await expect(page.locator('#err-channel-support-wallets')).toContainText('اسم المحفظة والرقم');
  let db = await readDb(page);
  expect(Object.keys(db.channels)).toHaveLength(0);

  // Fill valid support data with two wallets.
  await page.locator('#channel-support-url').fill('https://example.com/donate/supporter');
  await walletRows.nth(0).locator('.wallet-edit-value').fill('01011112222');
  await page.locator('#channel-support-add-wallet').click();
  await expect(walletRows).toHaveCount(2);
  await walletRows.nth(1).locator('.wallet-edit-label').fill('اورنج كاش');
  await walletRows.nth(1).locator('.wallet-edit-value').fill('01233334444');
  await page.locator('#channel-submit').click();

  await expect(page.locator('#toast')).toHaveText('تمت إضافة القناة');
  db = await readDb(page);
  const ids = Object.keys(db.channels);
  expect(ids).toHaveLength(1);
  const channelId = ids[0];
  expect(db.channels[channelId]).toMatchObject({
    name: 'قناة الداعم',
    platform: 'youtube',
    url: 'https://www.youtube.com/@supporter',
    order: 7,
    supportDonationUrl: 'https://example.com/donate/supporter',
    supportWallets: [
      { label: 'فودافون كاش', value: '01011112222' },
      { label: 'اورنج كاش', value: '01233334444' },
    ],
  });

  // The form resets to add mode with one empty wallet row.
  await expect(page.locator('#channel-support-url')).toHaveValue('');
  await expect(walletRows).toHaveCount(1);
  await expect(walletRows.nth(0).locator('.wallet-edit-label')).toHaveValue('');
  await expect(walletRows.nth(0).locator('.wallet-edit-value')).toHaveValue('');

  // Home card shows the channel support button and opens the channel sheet.
  await page.locator('#admin-back-btn').click();
  await expect(page.locator('#home-screen')).toBeVisible();
  const supportBtn = page.locator('#channels-list .channel-support-btn');
  await expect(supportBtn).toHaveCount(1);
  await supportBtn.click();
  await expect(page.locator('#support-modal')).toBeVisible();
  await expect(page.locator('#support-title')).toHaveText('ادعم قناة الداعم');
  await expect(page.locator('#support-donate-link')).toHaveAttribute(
    'href',
    'https://example.com/donate/supporter'
  );
  await expect(page.locator('#support-wallets .support-wallet')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.locator('#support-modal')).toBeHidden();

  // Editing prefills the support fields; clearing them removes the fields.
  await page.locator('#admin-open-btn').click();
  await page.locator('#admin-channels-list button[data-action="edit"]').click();
  await expect(page.locator('#channel-support-url')).toHaveValue(
    'https://example.com/donate/supporter'
  );
  await expect(walletRows).toHaveCount(2);
  await expect(walletRows.nth(0).locator('.wallet-edit-label')).toHaveValue('فودافون كاش');
  await expect(walletRows.nth(1).locator('.wallet-edit-value')).toHaveValue('01233334444');

  await page.locator('#channel-support-url').fill('');
  await walletRows.nth(0).locator('.wallet-edit-remove').click();
  await expect(walletRows).toHaveCount(1);
  await walletRows.nth(0).locator('.wallet-edit-remove').click();
  await expect(walletRows).toHaveCount(0);
  await page.locator('#channel-submit').click();
  await expect(page.locator('#toast')).toHaveText('تم حفظ التعديلات');

  db = await readDb(page);
  expect(db.channels[channelId]).not.toHaveProperty('supportDonationUrl');
  expect(db.channels[channelId]).not.toHaveProperty('supportWallets');

  await page.locator('#admin-back-btn').click();
  await expect(page.locator('#channels-list .channel-card')).toHaveCount(1);
  await expect(page.locator('#channels-list .channel-support-btn')).toHaveCount(0);
});
