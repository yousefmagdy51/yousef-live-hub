// Unit tests for the Cloudflare Worker (worker/index.js): AI chat review and
// tournament registration. Network calls (Identity Toolkit, Firestore REST,
// Gemini, Discord webhook) are mocked with a fake global fetch; no real
// project, token, webhook or API key is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {
  cleanMessages,
  normalizeReview,
  checkRateLimit,
  checkTournamentRateLimit,
} from '../worker/index.js';

const ORIGIN = 'https://yousefmagdy51.github.io';
const WORKER_URL = 'https://ylh-ai.example.workers.dev';
const TOURNAMENT_WEBHOOK = 'https://discord.com/api/webhooks/123456789012345678/test-token_abc';
const ENV = {
  FIREBASE_PROJECT_ID: 'yousef-live-hub',
  FIREBASE_API_KEY: 'public-web-api-key',
  GEMINI_API_KEY: 'test-gemini-key',
  GEMINI_MODEL: 'gemini-3.5-flash-lite',
  DISCORD_TOURNAMENT_WEBHOOK: TOURNAMENT_WEBHOOK,
  ALLOWED_ORIGINS: `${ORIGIN},http://127.0.0.1:4173`,
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeRequest(path, { method = 'GET', headers = {}, body } = {}) {
  return new Request(`${WORKER_URL}${path}`, { method, headers, body });
}

function reviewRequest(body, token = 'valid-token') {
  return makeRequest('/review', {
    method: 'POST',
    headers: {
      Origin: ORIGIN,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

let ipCounter = 0;
function tournamentRequest(
  body,
  { token = 'valid-token', origin = ORIGIN, ip = `203.0.113.${++ipCounter}` } = {},
) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip };
  if (origin) headers.Origin = origin;
  if (token) headers.Authorization = `Bearer ${token}`;
  return makeRequest('/tournament', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function firestoreAdminDoc(fields) {
  return json({ name: 'projects/yousef-live-hub/databases/(default)/documents/admins/x', fields });
}

function geminiReply(payload) {
  return json({
    candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
  });
}

let uidCounter = 0;

// Routes the three outbound calls by URL. `admin` is either 'owner', a list of
// permission strings, or 'missing' (404). Each call gets a fresh uid by default
// so the per-admin rate limit does not leak between tests.
async function withMockFetch(
  {
    uid = `admin-${++uidCounter}`,
    admin = 'owner',
    gemini,
    geminiStatus = 200,
    discordStatus = 204,
  } = {},
  run,
) {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const href = String(url);
    calls.push({ url: href, init });
    if (href.startsWith('https://identitytoolkit.googleapis.com/v1/accounts:lookup')) {
      const sent = JSON.parse(init.body || '{}');
      if (sent.idToken !== 'valid-token') return json({ error: { message: 'INVALID_ID_TOKEN' } }, 400);
      return json({ users: [{ localId: uid }] });
    }
    if (href.startsWith('https://firestore.googleapis.com/v1/projects/')) {
      if (admin === 'missing') return json({ error: { code: 404 } }, 404);
      if (admin === 'owner') return firestoreAdminDoc({ email: { stringValue: 'owner@example.com' } });
      return firestoreAdminDoc({
        permissions: { arrayValue: { values: admin.map((perm) => ({ stringValue: perm })) } },
      });
    }
    if (href.startsWith('https://generativelanguage.googleapis.com/v1beta/models/')) {
      if (typeof geminiStatus === 'number' && geminiStatus !== 200) {
        return json({ error: { message: 'mock error' } }, geminiStatus);
      }
      return geminiReply(gemini || { summary: 'الشات تمام.', flags: [] });
    }
    if (href === TOURNAMENT_WEBHOOK) {
      return new Response(null, { status: discordStatus });
    }
    throw new Error(`Unexpected fetch: ${href}`);
  };
  try {
    return await run(calls);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test('cleanMessages validates the payload and keeps only id/author/text', () => {
  assert.equal(cleanMessages(null).error, 'invalid_messages');
  assert.equal(cleanMessages([]).error, 'empty_messages');
  assert.equal(cleanMessages([{ id: 'a', text: '   ' }]).error, 'empty_messages');
  assert.equal(cleanMessages(Array.from({ length: 51 }, (_, i) => ({ id: `m${i}`, text: 'x' }))).error, 'too_many_messages');

  const longText = 'س'.repeat(600);
  const result = cleanMessages([
    { id: 'm1', author: '  عضو  ', text: '  hello  ', uid: 'secret-uid', photoURL: 'https://x/y.png' },
    { id: 'm1', author: 'مكرر', text: 'تكرار يتجاهل' },
    { id: 'm2', text: longText },
    { id: '', text: 'بدون id' },
    'not-an-object',
  ]);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.messages.map((m) => m.id), ['m1', 'm2']);
  assert.deepEqual(result.messages[0], { id: 'm1', author: 'عضو', text: 'hello' });
  assert.equal(result.messages[1].author, 'عضو');
  assert.equal(result.messages[1].text.length, 500);
  assert.equal(Object.prototype.hasOwnProperty.call(result.messages[0], 'uid'), false);
});

test('normalizeReview drops unknown ids and clamps categories, severity and lengths', () => {
  const messages = [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }];
  const review = normalizeReview(
    {
      summary: '  ملخص  ',
      flags: [
        { id: 'm1', category: 'abuse', severity: 'high', reason: 'شتيمة' },
        { id: 'unknown', category: 'spam', severity: 'high', reason: 'مش موجودة' },
        { id: 'm1', category: 'spam', severity: 'low', reason: 'تكرار' },
        { id: 'm2', category: 'weird', severity: 'extreme', reason: 'x'.repeat(400) },
        { id: 'm3', category: 'scam', severity: 'medium', reason: 'نصب' },
        null,
      ],
    },
    messages,
  );
  assert.equal(review.summary, 'ملخص');
  assert.deepEqual(review.flags.map((flag) => flag.id), ['m1', 'm2', 'm3']);
  assert.deepEqual(review.flags[0], { id: 'm1', category: 'abuse', severity: 'high', reason: 'شتيمة' });
  assert.equal(review.flags[1].category, 'other');
  assert.equal(review.flags[1].severity, 'medium');
  assert.equal(review.flags[1].reason.length, 300);
});

test('health check reports configuration and handles CORS preflight', async () => {
  const res = await worker.fetch(makeRequest('/health', { headers: { Origin: ORIGIN } }), ENV);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await res.json(), { ok: true, service: 'ylh-ai', configured: true });

  const noKey = await worker.fetch(makeRequest('/health'), { ...ENV, GEMINI_API_KEY: '' });
  assert.equal((await noKey.json()).configured, false);

  const preflight = await worker.fetch(
    makeRequest('/review', { method: 'OPTIONS', headers: { Origin: ORIGIN } }),
    ENV,
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /Authorization/);

  const blocked = await worker.fetch(
    makeRequest('/health', { headers: { Origin: 'https://evil.example' } }),
    ENV,
  );
  assert.equal(blocked.status, 403);
  assert.equal(blocked.headers.get('Access-Control-Allow-Origin'), null);
});

test('review rejects missing tokens and malformed bodies before calling Gemini', async () => {
  await withMockFetch({}, async (calls) => {
    const missingToken = await worker.fetch(
      makeRequest('/review', { method: 'POST', body: JSON.stringify({ messages: [{ id: 'm1', text: 'hi' }] }) }),
      ENV,
    );
    assert.equal(missingToken.status, 401);
    assert.equal((await missingToken.json()).error, 'unauthorized');

    const badJson = await worker.fetch(
      makeRequest('/review', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
        body: 'not json',
      }),
      ENV,
    );
    assert.equal(badJson.status, 400);
    assert.equal((await badJson.json()).error, 'invalid_json');

    const noMessages = await worker.fetch(reviewRequest({ messages: [] }), ENV);
    assert.equal(noMessages.status, 400);
    assert.equal((await noMessages.json()).error, 'empty_messages');

    const tooLarge = await worker.fetch(
      reviewRequest({ messages: [{ id: 'm1', text: 'x'.repeat(70 * 1024) }] }),
      ENV,
    );
    assert.equal(tooLarge.status, 413);
    assert.equal((await tooLarge.json()).error, 'too_large');
    assert.equal(calls.length, 0);
  });
});

test('review rejects invalid tokens, non-admins and admins without chat review permissions', async () => {
  await withMockFetch({}, async (calls) => {
    const badToken = await worker.fetch(
      reviewRequest({ messages: [{ id: 'm1', text: 'hi' }] }, 'wrong-token'),
      ENV,
    );
    assert.equal(badToken.status, 401);
    assert.equal((await badToken.json()).error, 'unauthorized');
    assert.equal(calls.filter((call) => call.url.includes('generativelanguage')).length, 0);
  });

  await withMockFetch({ admin: 'missing' }, async (calls) => {
    const res = await worker.fetch(reviewRequest({ messages: [{ id: 'm1', text: 'hi' }] }), ENV);
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error, 'forbidden');
    assert.equal(calls.filter((call) => call.url.includes('generativelanguage')).length, 0);
  });

  await withMockFetch({ admin: ['channels', 'stats', 'chatMode'] }, async (calls) => {
    const res = await worker.fetch(reviewRequest({ messages: [{ id: 'm1', text: 'hi' }] }), ENV);
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error, 'forbidden');
    assert.equal(calls.filter((call) => call.url.includes('generativelanguage')).length, 0);
  });
});

test('owner review calls Gemini with cleaned messages and returns normalized flags', async () => {
  const geminiPayload = {
    summary: 'فيه رسالة شتيمة وواحدة سبام.',
    flags: [
      { id: 'm2', category: 'abuse', severity: 'high', reason: 'شتيمة واضحة' },
      { id: 'ghost', category: 'spam', severity: 'low', reason: 'id مش موجود' },
      { id: 'm1', category: 'spam', severity: 'medium', reason: 'رابط مشبوه' },
    ],
  };
  await withMockFetch({ uid: 'owner-1', admin: 'owner', gemini: geminiPayload }, async (calls) => {
    const res = await worker.fetch(
      reviewRequest({
        messages: [
          { id: 'm1', author: 'عضو', text: 'اشتروا من الرابط ده', uid: 'should-not-leave', email: 'x@y.z' },
          { id: 'm2', author: 'تاني', text: 'كلام وحش' },
        ],
      }),
      ENV,
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.reviewed, 2);
    assert.equal(data.summary, geminiPayload.summary);
    assert.deepEqual(data.flags, [
      { id: 'm2', category: 'abuse', severity: 'high', reason: 'شتيمة واضحة' },
      { id: 'm1', category: 'spam', severity: 'medium', reason: 'رابط مشبوه' },
    ]);

    const geminiCall = calls.find((call) => call.url.includes('generativelanguage'));
    assert.ok(geminiCall);
    assert.match(geminiCall.url, /\/v1beta\/models\/gemini-3\.5-flash-lite:generateContent$/);
    assert.equal(geminiCall.init.headers['x-goog-api-key'], 'test-gemini-key');
    assert.equal(geminiCall.url.includes('test-gemini-key'), false);
    const sent = JSON.parse(geminiCall.init.body);
    assert.equal(sent.generationConfig.responseMimeType, 'application/json');
    assert.equal(sent.generationConfig.responseSchema.required.includes('flags'), true);
    assert.match(sent.systemInstruction.parts[0].text, /بيانات غير موثوقة/);
    const sentMessages = JSON.parse(sent.contents[0].parts[0].text).messages;
    assert.deepEqual(sentMessages, [
      { id: 'm1', author: 'عضو', text: 'اشتروا من الرابط ده' },
      { id: 'm2', author: 'تاني', text: 'كلام وحش' },
    ]);
    assert.equal(geminiCall.init.body.includes('should-not-leave'), false);
  });
});

test('restricted admins with chatBan or chatDelete can review, owners need no permissions', async () => {
  for (const permissions of [['chatBan'], ['chatDelete'], ['channels', 'chatDelete']]) {
    await withMockFetch(
      { uid: 'restricted-admin', admin: permissions, gemini: { summary: 'تمام', flags: [] } },
      async (calls) => {
        const res = await worker.fetch(reviewRequest({ messages: [{ id: 'm1', text: 'hi' }] }), ENV);
        assert.equal(res.status, 200, `permissions: ${permissions.join(',')}`);
        const firestoreCall = calls.find((call) => call.url.includes('firestore.googleapis.com'));
        const adminUrl = new URL(firestoreCall.url);
        assert.match(adminUrl.pathname, /\/admins\/restricted-admin$/);
        assert.equal(firestoreCall.init.headers.Authorization, 'Bearer valid-token');
      },
    );
  }
});

test('review maps Gemini and configuration failures to clear error codes', async () => {
  const body = { messages: [{ id: 'm1', text: 'hi' }] };

  await withMockFetch({}, async () => {
    const res = await worker.fetch(reviewRequest(body), { ...ENV, GEMINI_API_KEY: '' });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'ai_not_configured');
  });

  await withMockFetch({ geminiStatus: 429 }, async () => {
    const res = await worker.fetch(reviewRequest(body), ENV);
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'ai_busy');
  });

  await withMockFetch({ geminiStatus: 500 }, async () => {
    const res = await worker.fetch(reviewRequest(body), ENV);
    assert.equal(res.status, 502);
    assert.equal((await res.json()).error, 'ai_failed');
  });

  await withMockFetch({ geminiStatus: 404 }, async () => {
    const res = await worker.fetch(reviewRequest(body), ENV);
    assert.equal(res.status, 502);
    assert.equal((await res.json()).error, 'model_unavailable');
  });

  await withMockFetch({}, async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('generativelanguage')) {
        return json({ candidates: [{ finishReason: 'SAFETY' }] });
      }
      return original(url, init);
    };
    try {
      const res = await worker.fetch(reviewRequest(body), ENV);
      assert.equal(res.status, 502);
      assert.equal((await res.json()).error, 'ai_blocked');
    } finally {
      globalThis.fetch = original;
    }
  });

  await withMockFetch({}, async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('generativelanguage')) {
        return json({ candidates: [{ content: { parts: [{ text: 'not-json' }] } }] });
      }
      return original(url, init);
    };
    try {
      const res = await worker.fetch(reviewRequest(body), ENV);
      assert.equal(res.status, 502);
      assert.equal((await res.json()).error, 'ai_bad_response');
    } finally {
      globalThis.fetch = original;
    }
  });
});

test('rate limit allows six reviews per admin per minute', () => {
  const uid = `rate-uid-${Date.now()}`;
  const now = 1_800_000_000_000;
  for (let i = 0; i < 6; i += 1) assert.equal(checkRateLimit(uid, now + i), true);
  assert.equal(checkRateLimit(uid, now + 7), false);
  assert.equal(checkRateLimit(uid, now + 60_000), true);
});

test('tournament registration forwards only the validated fields to the Discord webhook secret', async () => {
  await withMockFetch({ uid: 'player-1' }, async (calls) => {
    const res = await worker.fetch(
      tournamentRequest(
        {
          playerName: '  يوسف   أحمد  ',
          gameId: '  PUBG-778899 ',
          whatsapp: '+20 101 234 5678',
          email: 'private@example.com',
        },
        { ip: '198.51.100.1' },
      ),
      ENV,
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
    assert.deepEqual(await res.json(), { ok: true });

    const discordCall = calls.find((call) => call.url === TOURNAMENT_WEBHOOK);
    assert.ok(discordCall);
    assert.equal(discordCall.init.method, 'POST');
    assert.equal(discordCall.init.headers['Content-Type'], 'application/json');
    const body = JSON.parse(discordCall.init.body);
    assert.equal(body.allowed_mentions.parse.length, 0);
    assert.equal(body.embeds.length, 1);
    assert.deepEqual(body.embeds[0].fields, [
      { name: 'اسم اللاعب', value: 'يوسف أحمد', inline: false },
      { name: 'الـ ID', value: 'PUBG-778899', inline: true },
      { name: 'واتساب', value: '+201012345678', inline: true },
    ]);
    assert.equal(discordCall.init.body.includes('private@example.com'), false);
    assert.equal(discordCall.init.body.includes('valid-token'), false);
    assert.equal(calls.some((call) => call.url.includes('firestore.googleapis.com')), false);
  });
});

test('tournament endpoint rejects missing origin, bad auth, invalid fields and oversized bodies', async () => {
  const validBody = { playerName: 'يوسف أحمد', gameId: 'PUBG-778899', whatsapp: '01012345678' };
  await withMockFetch({ uid: 'player-reject' }, async (calls) => {
    const noOrigin = await worker.fetch(
      tournamentRequest(validBody, { origin: '', ip: '198.51.100.2' }),
      ENV,
    );
    assert.equal(noOrigin.status, 403);
    assert.equal((await noOrigin.json()).error, 'forbidden_origin');

    const badOrigin = await worker.fetch(
      tournamentRequest(validBody, { origin: 'https://evil.example', ip: '198.51.100.3' }),
      ENV,
    );
    assert.equal(badOrigin.status, 403);
    assert.equal(badOrigin.headers.get('Access-Control-Allow-Origin'), null);

    const noAuth = await worker.fetch(
      tournamentRequest(validBody, { token: '', ip: '198.51.100.4' }),
      ENV,
    );
    assert.equal(noAuth.status, 401);
    assert.equal((await noAuth.json()).error, 'unauthorized');

    const wrongToken = await worker.fetch(
      tournamentRequest(validBody, { token: 'wrong-token', ip: '198.51.100.5' }),
      ENV,
    );
    assert.equal(wrongToken.status, 401);

    const invalid = await worker.fetch(
      tournamentRequest({ playerName: 'x', gameId: '', whatsapp: 'abc' }, { ip: '198.51.100.6' }),
      ENV,
    );
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).error, 'invalid_registration');

    const badJson = await worker.fetch(
      tournamentRequest('not json', { ip: '198.51.100.7' }),
      ENV,
    );
    assert.equal(badJson.status, 400);
    assert.equal((await badJson.json()).error, 'invalid_json');

    const tooLarge = await worker.fetch(
      tournamentRequest({ ...validBody, padding: 'x'.repeat(5000) }, { ip: '198.51.100.8' }),
      ENV,
    );
    assert.equal(tooLarge.status, 413);
    assert.equal((await tooLarge.json()).error, 'too_large');

    assert.equal(calls.filter((call) => call.url === TOURNAMENT_WEBHOOK).length, 0);
  });
});

test('tournament endpoint stays closed without the webhook secret and maps Discord failures', async () => {
  const validBody = { playerName: 'يوسف أحمد', gameId: 'PUBG-778899', whatsapp: '01012345678' };

  await withMockFetch({ uid: 'player-closed' }, async (calls) => {
    const res = await worker.fetch(
      tournamentRequest(validBody, { ip: '198.51.100.9' }),
      { ...ENV, DISCORD_TOURNAMENT_WEBHOOK: '' },
    );
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'tournament_closed');
    assert.equal(calls.filter((call) => call.url === TOURNAMENT_WEBHOOK).length, 0);
  });

  await withMockFetch({ uid: 'player-rate', discordStatus: 429 }, async () => {
    const res = await worker.fetch(
      tournamentRequest(validBody, { ip: '198.51.100.10' }),
      ENV,
    );
    assert.equal(res.status, 429);
    assert.equal((await res.json()).error, 'rate_limited');
  });

  await withMockFetch({ uid: 'player-fail', discordStatus: 500 }, async () => {
    const res = await worker.fetch(
      tournamentRequest(validBody, { ip: '198.51.100.11' }),
      ENV,
    );
    assert.equal(res.status, 502);
    assert.equal((await res.json()).error, 'tournament_failed');
  });
});

test('tournament endpoint rate-limits registrations per client IP and the bucket resets', async () => {
  const validBody = { playerName: 'يوسف أحمد', gameId: 'PUBG-778899', whatsapp: '01012345678' };
  await withMockFetch({ uid: 'player-ip-limit' }, async (calls) => {
    for (let i = 0; i < 10; i += 1) {
      const res = await worker.fetch(
        tournamentRequest(validBody, { ip: '198.51.100.12' }),
        ENV,
      );
      assert.equal(res.status, 200);
    }
    const limited = await worker.fetch(
      tournamentRequest(validBody, { ip: '198.51.100.12' }),
      ENV,
    );
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).error, 'rate_limited');
    assert.equal(limited.headers.get('Retry-After'), '600');
    assert.equal(calls.filter((call) => call.url === TOURNAMENT_WEBHOOK).length, 10);
  });

  const key = `ip-${Date.now()}`;
  const now = 1_900_000_000_000;
  for (let i = 0; i < 10; i += 1) assert.equal(checkTournamentRateLimit(key, now + i), true);
  assert.equal(checkTournamentRateLimit(key, now + 11), false);
  assert.equal(checkTournamentRateLimit(key, now + 10 * 60_000), true);
});
