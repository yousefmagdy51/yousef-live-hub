// Unit tests for the Cloudflare Worker AI chat-review helper (worker/index.js).
// Network calls (Identity Toolkit, Firestore REST, Gemini) are mocked with a
// fake global fetch; no real project, token or API key is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { cleanMessages, normalizeReview, checkRateLimit } from '../worker/index.js';

const ORIGIN = 'https://yousefmagdy51.github.io';
const WORKER_URL = 'https://ylh-ai.example.workers.dev';
const ENV = {
  FIREBASE_PROJECT_ID: 'yousef-live-hub',
  FIREBASE_API_KEY: 'public-web-api-key',
  GEMINI_API_KEY: 'test-gemini-key',
  GEMINI_MODEL: 'gemini-3.5-flash-lite',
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
  { uid = `admin-${++uidCounter}`, admin = 'owner', gemini, geminiStatus = 200 } = {},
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
