# ylh-ai — Cloudflare Worker لمراجعة الشات بالـ AI ووسيط تسجيل البطولات

Worker بيشتغل وسيط بين تطبيق يوسف لايف هب وخدمات خارجية عشان الأسرار تفضل على السيرفر ومش تتحط في المتصفح أبدًا:
- **مراجعة الشات بالـ AI (اختيارية):** بينادي Google Gemini بمفتاح `GEMINI_API_KEY`. لو المفتاح مش متضاف، زرار «راجع الشات بالـ AI» مش هيشتغل والباقي عادي.
- **تسجيل البطولات (من 2.8.3):** بيستقبل بيانات التسجيل من التطبيق ويتحقق منها ويرسل Embed لروم «بطولات» على ديسكورد عبر Webhook محفوظ في سر `DISCORD_TOURNAMENT_WEBHOOK`. لو السر مش متضاف، `/tournament` بيرجع `503 tournament_closed` والفورم بيعرض «التسجيل مغلق حاليًا».

## نقاط النهاية

| المسار | الطريقة | الوصف |
| --- | --- | --- |
| `/health` | `GET` | `{ ok: true, service: "ylh-ai", configured: boolean }` — `configured` بتبقى `true` لما `GEMINI_API_KEY` يكون متضاف. |
| `/review` | `POST` | يراجع آخر ≤ 50 رسالة ويرجع `{ ok, reviewed, summary, flags: [{ id, category, severity, reason }] }`. لازم هيدر `Authorization: Bearer <Firebase ID token>` لأدمن. |
| `/tournament` | `POST` | يستقبل `{ playerName, gameId, whatsapp }` فقط من مستخدم مسجّل دخول ويرسل Embed آمن لروم «بطولات» على ديسكورد. بيرجع `{ ok: true }` أو خطأ (`invalid_registration`, `invalid_json`, `too_large`, `unauthorized`, `forbidden_origin`, `rate_limited`, `tournament_closed`, `tournament_failed`, `discord_timeout`). |

- الـ CORS مسموح بس للأصول الموجودة في `ALLOWED_ORIGINS` (الموقع المنشور + `localhost:4173` + `127.0.0.1:4173`). `/tournament` كمان بيرفض أي طلب من غير هيدر `Origin` المتوقع.
- التحقق من الهوية: التوكن بيتفحص عبر Identity Toolkit بـ `FIREBASE_API_KEY` (مفتاح الويب العام الموجود أصلًا في `config.js`) — مفيش Service Account ومفيش أسرار Firebase في الـ Worker.
- المسموح لهم في `/review`: المسؤول الرئيسي (وثيقة `admins/{uid}` من غير حقل `permissions`) أو أي أدمن معاه `chatBan` أو `chatDelete`.
- اللي بيتبعت لـ Gemini: `{ id, author, text }` فقط (اسم العرض + النص + معرّف الرسالة) — **بدون** بريد إلكتروني أو UID أو صورة.
- مفيش تخزين ولا لوج للرسائل في الـ Worker، ومفيش أي حذف أو حظر تلقائي.
- Rate limit بسيط best-effort جوه الـ isolate: 6 مراجعات في الدقيقة لكل أدمن في `/review`.
- تفاصيل `/tournament`: أي مستخدم مسجّل دخول مسموح له (مش شرط أدمن)؛ الجسم أقصى 4096 حرف؛ الحقول الثلاثة بس هي اللي بتتبعت لديسكورد بعد `validateRegistration` (بريد الحساب لا يرسل أبدًا)؛ الـ Embed بيتبعت بـ `allowed_mentions: { parse: [] }`؛ ومفيش أي كتابة في Firestore. Rate limit لكل IP (`CF-Connecting-IP`): 10 تسجيلات كل 10 دقايق (best-effort جوه الـ isolate). الـ Webhook URL مش موجود في المتصفح ولا في المستودع — بس في سر الـ Worker.

## النشر من الأول

```powershell
cd worker
npx wrangler login          # أو: npx wrangler deploy --temporary لحساب مؤقت لازم يتعمله claim خلال 60 دقيقة
npx wrangler deploy
npx wrangler secret put GEMINI_API_KEY               # مفتاح Gemini (لمراجعة الشات بالـ AI)
npx wrangler secret put DISCORD_TOURNAMENT_WEBHOOK   # رابط Webhook روم «بطولات» (لتسجيل البطولات)
```

أو من لوحة Cloudflare: **Workers & Pages → ylh-ai → Settings → Variables and Secrets → Add** بالاسمين `GEMINI_API_KEY` و`DISCORD_TOURNAMENT_WEBHOOK` (نوعهم Secret).

- المتغيرات العادية (`FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `GEMINI_MODEL`, `ALLOWED_ORIGINS`) في `wrangler.toml`.
- النموذج الافتراضي `gemini-3.5-flash-lite` (أسرع وأثبت من `gemini-3.5-flash` في المراجعة)؛ تقدر تغيّره من `GEMINI_MODEL`.
- لو غيّرت اسم الـ Worker أو نطاقه (`workers.dev` subdomain)، حدّث `registrationEndpoint` في `tournament-config.js` و`AI_REVIEW_ENDPOINT` في `config.js` و`connect-src` في CSP داخل `index.html` بنفس الأصل الجديد بالظبط.
- لو هتستخدم تسجيل البطولات من الأغلفة الأصلية (Capacitor/Tauri)، ضيف أصل التطبيق المناسب إلى `ALLOWED_ORIGINS`.

## النشر الحالي

- **الـ Worker المنشور:** `https://ylh-ai.yousefmagdy51.workers.dev` (حساب Cloudflare بتاع `ym64941@gmail.com`، الـ subdomain `yousefmagdy51`).
- **الأسرار:** `GEMINI_API_KEY` و`DISCORD_TOURNAMENT_WEBHOOK` متضافين كـ Secrets على الـ Worker (مش موجودين في المستودع ولا في التطبيق).
- **`/health`:** بيرجع `{"ok":true,"service":"ylh-ai","configured":true}` لما `GEMINI_API_KEY` يكون متضاف.
- **تنبيه:** الـ Webhook القديم كان مكشوفًا في نسخة الموقع العامة قبل 2.8.3؛ لازم يتعمل له Regenerate من ديسكورد ويتحدّث السر على الـ Worker (`npx wrangler secret put DISCORD_TOURNAMENT_WEBHOOK`) ومتستخدمش الرابط القديم.

```powershell
curl https://ylh-ai.yousefmagdy51.workers.dev/health
# {"ok":true,"service":"ylh-ai","configured":true}
```

## الاختبارات

اختبارات الوحدة للـ Worker موجودة في `tests/worker.test.mjs` وبتشتغل بـ fetch وهمي (بدون شبكة أو مفاتيح أو Webhook حقيقي):

```powershell
node --test tests/worker.test.mjs
```
