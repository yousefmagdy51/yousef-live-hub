# يوسف لايف هب — Yousef Live Hub

صفحة روابط ذكية وتطبيق ويب قابل للتنصيب (PWA) لصانع المحتوى، مبني بـ **HTML + CSS + JavaScript (ES Modules)** بدون خطوة بناء (no build step)، مع Firebase Authentication وFirestore واستضافة مجانية على GitHub Pages.

- **الموقع المباشر:** https://yousefmagdy51.github.io/yousef-live-hub/
- **المستودع:** https://github.com/yousefmagdy51/yousef-live-hub

## المميزات (الإصدار 1.0)

- تسجيل دخول بالإيميل والباسورد (مع إيميل تأكيد) أو بحساب Google (مع fallback بـ redirect).
- استرجاع الباسورد برسالة موحّدة تمنع كشف الحسابات.
- تسجيل خروج وحذف الحساب من داخل التطبيق.
- قسم **«لايف دلوقتي»** يظهر تلقائيًا فقط عند وجود قناة تبث مباشر، ويختفي تمامًا عند عدم وجود بث.
- دمج الحالة اليدوية والتلقائية بالقاعدة: `effectiveLive = manualLive || autoLive` (مع اعتبار `live.json` قديمًا بعد 15 دقيقة).
- لوحة تحكم للأدمن (من مجموعة `admins` بالـ UID) لإضافة وتعديل وحذف القنوات وتشغيل/إيقاف اللايف اليدوي.
- فحص تلقائي لحالة اللايف عبر GitHub Actions (`Twitch` و`Kick`، و`YouTube` يدوي افتراضيًا بسبب قيد الحصة — انظر [DECISIONS.md](DECISIONS.md)).
- دعم PWA والتنصيب على Android وiPhone وWindows، وفتح الواجهة من الكاش في وضع الأوفلاين.
- صفحة سياسة الخصوصية [privacy.html](privacy.html) مرتبطة من تذييل كل شاشة.

## التشغيل والاختبار محليًا

```bash
# تشغيل اختبارات الوحدة (Node test runner)
npm test

# تشغيل اختبارات الواجهة (Playwright على Chrome)
npm run test:e2e

# تشغيل خادم محلي بسيط
npm run serve
```

## الإعداد والنشر

راجع الدليل الكامل في [BUILD.md](BUILD.md)، والقرارات والافتراضات المعتمدة في [DECISIONS.md](DECISIONS.md).

## هيكل المشروع

- `index.html`, `style.css`, `app.js`, `config.js` — الواجهة والمنطق وإعدادات Firebase (بدون أي أسرار).
- `sw.js`, `manifest.json`, `icons/` — إعدادات PWA ووضع الأوفلاين.
- `privacy.html` — سياسة الخصوصية.
- `firestore.rules` — قواعد أمان Firestore (الأدمن من مجموعة `admins`).
- `live.json` — مخرجات الفحص التلقائي (تُحدّث بواسطة GitHub Actions).
- `scripts/check-live.mjs` — سكربت الفحص التلقائي.
- `scripts/lib/validate.mjs`, `scripts/lib/merge.mjs` — دوال التحقق ودمج الحالة المشتركة بين المتصفح والسكربتات.
- `tests/` — اختبارات الوحدة وPlaywright وخادم محلي.
- `.github/workflows/live.yml`, `.github/workflows/ci.yml` — أتمتة الفحص والاختبارات.
