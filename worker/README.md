# ylh-ai — Cloudflare Worker لمراجعة الشات بالـ AI

Worker اختياري بيشتغل وسيط بين تطبيق يوسف لايف هب و Google Gemini عشان مفتاح الـ API يفضل على السيرفر ومش يتحط في المتصفح أبدًا. التطبيق نفسه شغال عادي لو الـ Worker مش منشور أو المفتاح مش متضاف — بس زرار «راجع الشات بالـ AI» مش هيشتغل.

## نقاط النهاية

| المسار | الطريقة | الوصف |
| --- | --- | --- |
| `/health` | `GET` | `{ ok: true, service: "ylh-ai", configured: boolean }` — `configured` بتبقى `true` لما `GEMINI_API_KEY` يكون متضاف. |
| `/review` | `POST` | يراجع آخر ≤ 50 رسالة ويرجع `{ ok, reviewed, summary, flags: [{ id, category, severity, reason }] }`. لازم هيدر `Authorization: Bearer <Firebase ID token>` لأدمن. |

- الـ CORS مسموح بس للأصول الموجودة في `ALLOWED_ORIGINS` (الموقع المنشور + `localhost:4173` + `127.0.0.1:4173`).
- التحقق من الهوية: التوكن بيتفحص عبر Identity Toolkit بـ `FIREBASE_API_KEY` (مفتاح الويب العام الموجود أصلًا في `config.js`)، وصلاحية الأدمن بتتقرأ من `admins/{uid}` في Firestore REST بتوكن الأدمن نفسه — مفيش Service Account ومفيش أسرار Firebase في الـ Worker.
- المسموح لهم: المسؤول الرئيسي (وثيقة `admins/{uid}` من غير حقل `permissions`) أو أي أدمن معاه `chatBan` أو `chatDelete`.
- اللي بيتبعت لـ Gemini: `{ id, author, text }` فقط (اسم العرض + النص + معرّف الرسالة) — **بدون** بريد إلكتروني أو UID أو صورة.
- مفيش تخزين ولا لوج للرسائل في الـ Worker، ومفيش أي حذف أو حظر تلقائي.
- Rate limit بسيط best-effort جوه الـ isolate: 6 مراجعات في الدقيقة لكل أدمن.

## النشر من الأول

```powershell
cd worker
npx wrangler login          # أو: npx wrangler deploy --temporary لحساب مؤقت لازم يتعمله claim خلال 60 دقيقة
npx wrangler deploy
npx wrangler secret put GEMINI_API_KEY   # الصق المفتاح لما يطلبه (مش بيتحفظ في المستودع)
```

أو من لوحة Cloudflare: **Workers & Pages → ylh-ai → Settings → Variables and Secrets → Add** واسمها `GEMINI_API_KEY` (نوعها Secret).

- المتغيرات العادية (`FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `GEMINI_MODEL`, `ALLOWED_ORIGINS`) في `wrangler.toml`.
- النموذج الافتراضي `gemini-3.5-flash-lite` (أسرع وأثبت من `gemini-3.5-flash` في المراجعة)؛ تقدر تغيّره من `GEMINI_MODEL`.
- لو غيّرت اسم الـ Worker أو نطاقه (`workers.dev` subdomain)، حدّث `AI_REVIEW_ENDPOINT` في `config.js` و`connect-src` في CSP داخل `index.html` بنفس الأصل الجديد بالظبط.

## النشر الحالي

- **الـ Worker المنشور:** `https://ylh-ai.yousefmagdy51.workers.dev` (حساب Cloudflare بتاع `ym64941@gmail.com`، الـ subdomain `yousefmagdy51`).
- **السر:** `GEMINI_API_KEY` متضاف كـ Secret على الـ Worker (مش موجود في المستودع ولا في التطبيق).
- **`/health`:** بيرجع `{"ok":true,"service":"ylh-ai","configured":true}` لما السر يكون متضاف.

```powershell
curl https://ylh-ai.yousefmagdy51.workers.dev/health
# {"ok":true,"service":"ylh-ai","configured":true}
```

## الاختبارات

اختبارات الوحدة للـ Worker موجودة في `tests/worker.test.mjs` وبتشتغل بـ fetch وهمي (بدون شبكة أو مفاتيح حقيقية):

```powershell
node --test tests/worker.test.mjs
```
