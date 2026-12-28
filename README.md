# يوسف لايف هب — Yousef Live Hub (v2.1)

تطبيق احترافي لعرض كل قنوات صانع المحتوى وحالة البث المباشر في مكان واحد، مبني كـ **PWA** جاهز للتثبيت على الموبايل والكمبيوتر مع أغلفة أصلية لـ **Android و iOS و Windows**.

- **الموقع المباشر:** https://yousefmagdy51.github.io/yousef-live-hub/
- **المستودع:** https://github.com/yousefmagdy51/yousef-live-hub

## المميزات (الإصدار 2.1)

- **صفحة هبوط عامة:** تعريف بالتطبيق + معاينة عامة للقنوات وحالة اللايف قبل تسجيل الدخول.
- **حسابات:** تسجيل دخول بالإيميل والباسورد (مع تأكيد الإيميل) أو بحساب Google (مع fallback بـ redirect)، استرجاع باسورد برسالة موحّدة، تسجيل خروج وحذف الحساب.
- **قسم «لايف دلوقتي»:** يظهر تلقائيًا فقط عند وجود قناة تبث مباشر، ودمج الحالة اليدوية والتلقائية: `effectiveLive = manualLive || autoLive` مع اعتبار `live.json` قديمًا بعد 15 دقيقة.
- **لوحة تحكم للأدمن:** إضافة/تعديل/حذف القنوات، تشغيل/إيقاف اللايف اليدوي، وإحصائيات مجهولة (زيارات / تثبيت / تسجيل دخول).
- **تصميم عصري:** واجهة عربية RTL بخط Cairo محلي، وضع **فاتح/داكن** محفوظ، بطاقات متجاوبة، وحالات تحميل/خطأ واضحة.
- **تنبيهات لايف:** إشعارات محلية لما قناة تبدأ بث مباشر (بعد إذن المتصفح).
- **أوفلاين:** Service Worker للواجهة + Firestore Persistent Cache لآخر بيانات القنوات.
- **صفحات قانونية:** سياسة الخصوصية وشروط الاستخدام، مربوطة من التطبيق وتعمل مع الوضع الفاتح/الداكن.
- **أصول وهوية بصرية:** أيقونات وشاشات بداية (Splash) بخلفية البراند لـ Android و iOS و PWA، مع صور المتاجر ولقطات الشاشة.
- **أمان:** قواعد Firestore صارمة، CSP، تحقق من المدخلات في الواجهة والقواعد، وتقارير أخطاء بدون تسريب أسرار.
- **فحص تلقائي للايف:** GitHub Actions (`Twitch` و`Kick`، و`YouTube` يدوي افتراضيًا — انظر [DECISIONS.md](DECISIONS.md)).
- **PWA كامل:** يعمل بدون خطوة بناء، قابل للتثبيت على Android/iPhone/Windows، ويدعم `display_override` ولقطات شاشة المتاجر في `manifest.json`.

## التشغيل والاختبار محليًا

```bash
npm ci              # تثبيت أدوات التطوير والاختبار
npm test            # اختبارات الوحدة (Node test runner)
npm run test:e2e    # اختبارات الواجهة (Playwright على Chrome)
npm run serve       # خادم محلي على http://127.0.0.1:4173
```

## الأغلفة الأصلية (Native) والأصول

المشروع جاهز للتغليف عبر **Capacitor** (Android/iOS) و**Tauri** (Windows/سطح المكتب):

```bash
npm run assets:generate # توليد الأيقونات وSplash وصور المتاجر من مصدر واحد
npm run store:screenshots # تحديث لقطات شاشة المتاجر من الموقع المنشور
npm run build:native    # تجهيز dist-native من ملفات الويب
npm run cap:sync        # مزامنة Capacitor
npm run cap:android     # فتح مشروع Android في Android Studio
npm run cap:ios         # فتح مشروع iOS في Xcode (على macOS)
npm run tauri:build     # بناء تطبيق سطح المكتب (Windows)
```

راجع [BUILD.md](BUILD.md) لتفاصيل المتطلبات والبناء والنشر، ودليل المتاجر الجاهز في [store/STORE_LISTING.md](store/STORE_LISTING.md).

## الإعداد والنشر

راجع الدليل الكامل في [BUILD.md](BUILD.md)، والقرارات والافتراضات المعتمدة في [DECISIONS.md](DECISIONS.md).

## هيكل المشروع

- `index.html`, `style.css`, `app.js`, `config.js`, `theme-init.js` — الواجهة والمنطق والإعدادات (بدون أي أسرار).
- `fonts/` — خط Cairo بصيغة WOFF2 مستضاف محليًا.
- `sw.js`, `manifest.json`, `icons/` — إعدادات PWA، الأوفلاين، الإشعارات، وأيقونات التطبيق.
- `privacy.html`, `terms.html` — سياسة الخصوصية وشروط الاستخدام.
- `firestore.rules` — قواعد أمان Firestore (القنوات + الأدمن + الإحصائيات المجهولة).
- `live.json` — مخرجات الفحص التلقائي (تُحدّث بواسطة GitHub Actions).
- `scripts/check-live.mjs` — سكربت الفحص التلقائي.
- `scripts/build-native.mjs` — تجهيز حزمة الويب للأغلفة الأصلية.
- `scripts/generate-assets.mjs` — توليد الأيقونات وSplash وصور المتاجر بـ Sharp.
- `scripts/capture-store-screenshots.mjs` — التقاط لقطات شاشة المتاجر بـ Playwright.
- `scripts/lib/validate.mjs`, `scripts/lib/merge.mjs` — دوال التحقق والدمج المشتركة بين المتصفح والسكربتات.
- `assets/`, `store/` — مصادر الهوية البصرية، صور المتاجر، اللقطات، ونصوص النشر.
- `tests/` — اختبارات الوحدة وPlaywright وخادم محلي.
- `android/`, `ios/` — مشاريع Capacitor الأصلية بأيقونات وشاشات بداية البراند.
- `src-tauri/` — مشروع Tauri لسطح المكتب.
- `.github/workflows/live.yml`, `.github/workflows/ci.yml` — أتمتة الفحص والاختبارات.
