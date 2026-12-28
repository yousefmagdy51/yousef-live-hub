# دليل الإعداد والنشر — BUILD.md

خطوات تشغيل ونشر **Yousef Live Hub** بتكلفة صفر جنيه على الخطط المجانية.

## الحالة الحالية (الإصدار 2.4.1 — منشور ويعمل)

> **جديد (بدون تغيير في الواجهة): إشعارات اللايف على ديسكورد عبر بوت ريكس** — سكربت الفحص الدوري `scripts/check-live.mjs` (workflow **Check Live Status** كل 5 دقايق) بقى يبعت رسالة Embed منسّقة من بوت **ريكس** في روم ديسكورد لما أي قناة تبدأ لايف: إما بالفحص التلقائي (Twitch/Kick)، أو بزر «تشغيل شغال يدوي» في لوحة التحكم (يوتيوب/TikTok). الرسالة فيها اسم القناة والمنصة ورابط البث، مع منشن رول اختياري. التنبيه بيتبعت مرة واحدة لكل لايف (الحالة محفوظة في `live-notify-state.json`)، ولو الإرسال فشل بيتعاد تلقائيًا في الفحص اللي بعده. الإعداد من GitHub Secrets: `DISCORD_BOT_TOKEN` و`DISCORD_LIVE_CHANNEL_ID` و`DISCORD_LIVE_ROLE_ID` (اختياري) — راجع [القسم 6-أ](#6-أ-إنشاء-بوت-ريكس-وتسجيله-مرة-واحدة).

> **جديد في 2.4.1 (إصلاح خصوصية):** اتشال **بريد الحساب** تمامًا من رسالة تسجيل البطولات على ديسكورد ومن الفورم؛ الرسالة بقت فيها اسم اللاعب والـ ID ورقم الواتساب فقط، والفورم مكتوب فيه صراحة إن الإيميل مش بيتبعت. اتحدّثت سياسة الخصوصية والشروط (الإصدار 2.3) والاختبارات (اختبارات تمنع رجوع الإيميل للرسالة). الإصدار `2.4.1` في كل الأغلفة، و`CACHE_VERSION = 'v2.4.1'`.

> **جديد في 2.4:** قسم **تسجيل البطولات** للمستخدمين المسجّلين دخول فقط: زر انضمام لسيرفر **JOE** على ديسكورد (`https://discord.gg/KwyqKfuC6M`) + فورم (اسم اللاعب + ID اللعبة + رقم الواتساب) بيتحقق من البيانات ويبعتها تلقائيًا كرسالة Embed لروم «بطولات» على ديسكورد عبر Webhook. رابط الـ Webhook مش موجود في المستودع العام: بيتحقن وقت النشر على GitHub Pages من السر `DISCORD_TOURNAMENT_WEBHOOK` (workflow جديد `.github/workflows/deploy-pages.yml`)، ووقت البناء الأصلي من متغير البيئة `DISCORD_TOURNAMENT_WEBHOOK` أو الملف المحلي `.tournament-webhook` (مستثنى من Git). لو الـ Webhook مش متوفر، الفورم بيظهر مقفول برسالة واضحة وباقي التطبيق يشتغل عادي. سياسة الخصوصية والشروط اتحدّثوا للإفصاح عن بيانات التسجيل المرسلة لديسكورد، وCSP اتوسّع لـ `https://discord.com`.

> **جديد في 2.3:** قناتان افتراضيتان مدمجتان في التطبيق (`default-channels.mjs`): «تيك توك 2» (`https://www.tiktok.com/@mgrim.ci9`) و«واتساب» (`https://whatsapp.com/channel/0029VbDIKA8CcW4gzBUFFx3B`). بيظهروا تلقائيًا مع قنوات Firestore في الرئيسية وصفحة الهبوط من غير أي تعديل في قاعدة البيانات أو الصلاحيات. لو الأدمن أضاف قناة من لوحة التحكم بنفس الرابط، نسخة Firestore بتحل محل الافتراضية تلقائيًا (مقارنة الرابط بتتجاهل `?query` و`#hash` والـ `/` الأخيرة). الملف الجديد مضاف لـ `APP_SHELL` في `sw.js` ولقائمة `FILES` في `scripts/build-native.mjs`.

> **جديد في 2.2.1:** دعم عرض قناة الواتساب بأيقونة ولون WhatsApp تلقائيًا عند حفظها كـ `other` (رابط `wa.me` أو `whatsapp.com/channel/...`)، وتأكيد دعم أكثر من قناة TikTok في نفس الوقت (كل قناة بحالة لايف مستقلة)، مع تحديث خيار المنصة في فورم الأدمن إلى «أخرى (واتساب / ديسكورد)».

> **جديد في 2.2:** إعادة تصميم الصفحة الرئيسية بستايل تطبيق الموبايل (هيدر دائري + أزرار عائمة + شريط خروج + بانر حالة لايف أخضر + بطاقات قنوات زجاجية بألوان المنصات + شريط تنقل سفلي عائم: الرئيسية/حسابي/إحصائيات للأدمن فقط)، مع الحفاظ على كل الوظائف والاختبارات، ورفع الإصدار إلى `2.2.0` في كل الأغلفة.

> **جديد في 2.1:** هوية بصرية كاملة (أيقونات Adaptive لـ Android، أيقونة App Store، شاشات بداية للوضع الداكن) مولّدة بسكربت `npm run assets:generate`، صفحة **شروط الاستخدام** (`terms.html`) مربوطة من التطبيق وسياسة الخصوصية، تحديث نصوص الخصوصية لتطابق الوضع الحالي، دعم PWA أقوى (لقطات شاشة في المانيفست + وسوم iOS)، وحزمة متاجر جاهزة في `store/` (نصوص Play/App Store، صور، ولقطات شاشة) مع رفع الإصدار إلى `2.1.0` في كل الأغلفة.

> **جديد في 2.0:** صفحة هبوط عامة مع معاينة القنوات، وضع فاتح/داكن، تنبيهات لايف، أوفلاين كامل عبر Firestore Persistent Cache، إحصائيات مجهولة في لوحة الأدمن (تحتاج نشر `firestore.rules` المحدّث)، وأغلفة أصلية Android/iOS (Capacitor) وWindows (Tauri).

- **الموقع المباشر:** https://yousefmagdy51.github.io/yousef-live-hub/
- **المستودع:** https://github.com/yousefmagdy51/yousef-live-hub (عام، وGitHub Pages منشور عبر GitHub Actions من `.github/workflows/deploy-pages.yml`).
- **Firebase:** مشروع `yousef-live-hub` (خطة Spark) — قاعدة Firestore في `me-central1` والقواعد من `firestore.rules` منشورة، وEmail/Password وGoogle مفعّلين، والدومين `yousefmagdy51.github.io` ضمن Authorized domains.
- **`config.js`:** مضبوط بإعدادات ويب المشروع الحقيقي.
- **GitHub Secrets:** `FIREBASE_PROJECT_ID` و`FIREBASE_API_KEY` مضافان. `DISCORD_TOURNAMENT_WEBHOOK` مطلوب لتفعيل تسجيل البطولات (لحد ما يتضاف، فورم التسجيل بيظهر مقفول). `TWITCH_CLIENT_ID` و`TWITCH_CLIENT_SECRET` لسه ناقصين (اختياريين حاليًا لحد ما تُضاف قناة Twitch).
- **القنوات:** القنوات الثلاث (يوتيوب، تيك توك، ديسكورد) مضافة بالفعل في Firestore.
- **حساب الأدمن:** حساب أدمن موثّق البريد ووثيقة `admins/{uid}` مضافة. كلمة المرور تُعيَّن عن طريق رابط «إعادة تعيين كلمة المرور» المرسل على بريد صاحب المشروع.

## المتطلبات

- حساب GitHub (مجاني) — يُفضّل جعل المستودع عامًا (Public) لتكون دقائق GitHub Actions مفتوحة.
- مشروع Firebase على خطة Spark المجانية.
- حساب Twitch Developer للحصول على Client ID وClient Secret (اختياري لكن مطلوب للفحص التلقائي لـ Twitch).
- مفتاح YouTube Data API v3 (مطلوب فقط لو فعّلت الفحص التلقائي لـ YouTube بعد حسم قرار الحصة في [DECISIONS.md](DECISIONS.md)).

---

## 1. إعداد Firebase

1. افتح [Firebase Console](https://console.firebase.google.com/) وأنشئ مشروعًا جديدًا (خطة Spark المجانية).
2. من **Authentication → Sign-in method**:
   - فعّل **Email/Password**.
   - فعّل **Google** واختر بريد الدعم.
3. من **Authentication → Settings → Authorized domains**:
   - أضف دومين GitHub Pages الخاص بك: `yousefmagdy51.github.io` (وكذلك `127.0.0.1` و`localhost` للاختبار المحلي).
4. من **Firestore Database**:
   - أنشئ قاعدة بيانات (Production mode).
   - انشر محتوى ملف `firestore.rules` كما هو من تبويب **Rules** (أو عبر Firebase CLI).

## 2. تعيين حساب الأدمن

1. افتح التطبيق وسجّل حسابك الأول وأكّد بريدك الإلكتروني من رابط التأكيد.
2. انسخ `User UID` الخاص بك من **Authentication → Users**.
3. من **Firestore Database**, أنشئ مجموعة (Collection) اسمها `admins`:
   - معرّف الوثيقة (Document ID): الصق الـ `UID` الخاص بك.
   - الحقول:
     - `email` (string): بريدك الإلكتروني.
     - `createdAt` (timestamp): وقت الإنشاء.

> ملاحظة: قواعد الأمان تمنع الكتابة أو الحذف المباشر في مجموعة `admins` من المتصفح، لذا تتم إضافة أو إزالة الأدمن يدويًا من Firebase Console فقط.

### القنوات الجاهزة للإضافة

القنوات التالية **مضافة بالفعل في Firestore**. لو حبيت تضيفها لمشروع جديد من لوحة التحكم استخدم القيم دي (تم التحقق من الروابط بـ `validateChannel`):

| اسم القناة | المنصة | الرابط | الترتيب | حقل إضافي (اختياري) |
| --- | --- | --- | --- | --- |
| `يوتيوب` | `YouTube` | `https://www.youtube.com/@Ci9.ESPORTS` | `10` | YouTube Channel ID: `UC-Y8tT5eBz6z9nEldu6cU7g` |
| `تيك توك` | `TikTok` | `https://www.tiktok.com/@ci9.joe` | `20` | — |
| `ديسكورد` | `أخرى` (لأن قائمة المنصات في القسم 8.1 لا تتضمن Discord) | `https://discord.gg/Z9b7CXcEC7` | `50` | — |

- **يوتيوب:** القناة اسمها `Ci9 • joe`، والـ Channel ID مستخرج من صفحة القناة (`UC-Y8tT5eBz6z9nEldu6cU7g`). الفحص التلقائي لليوتيوب معطّل افتراضيًا (YouTube يدوي في 1.0 حسب `DECISIONS.md`)، فتشغيل اللايف لليوتيوب حاليًا بيكون بزر «شغال يدوي».
- **تيك توك:** الحساب `ci9.joe` (الاسم `Ci9. joe`)، ومالوش فحص تلقائي حسب المواصفات — التشغيل يدوي فقط.
- **ديسكورد:** يفتح دعوة سيرفر **JOE** في تبويب جديد.

كل القنوات تظهر في «كل القنوات» ويفتح رابطها في تبويب جديد.

## 3. تعديل `config.js`

1. من **Project settings → General → Your apps → Web app** انسخ إعدادات الويب.
2. استبدل القيم الوهمية (`YOUR_...`) في ملف [config.js](config.js).
   - إعدادات الويب الخاصة بـ Firebase علنية بطبيعتها؛ الأمان يعتمد على `firestore.rules`.
   - **لا تضع أبدًا** مفاتيح YouTube أو Twitch داخل `config.js` أو أي ملف في المستودع.

## 4. بيانات الخصوصية والشروط

- [privacy.html](privacy.html) — سياسة الخصوصية (مضبوطة على اسم المسؤول **يوسف** ووسيلة التواصل **سيرفر الديسكورد الرسمي** `https://discord.gg/Z9b7CXcEC7`).
- [terms.html](terms.html) — شروط الاستخدام (آخر تحديث 2026-12-28، الإصدار 2.1)، ومربوطة من التطبيق ومن صفحة الخصوصية.

ده مقصود لحماية البريد الشخصي لصاحب المشروع من الظهور العلني. لو حبيت تضيف بريدًا مخصصًا للدعم مستقبلًا (Gmail منفصل مثلًا)، استبدل به أو أضفه بجانب رابط الديسكورد في `privacy.html` و`terms.html`.

> ملاحظة: صفحة الشروط نص عام مبدئي وليست استشارة قانونية؛ يُنصح بمراجعتها مع مختص قبل التوزيع التجاري الواسع.

## 5. الرفع والنشر على GitHub Pages (تم)

1. المستودع موجود على GitHub باسم `yousefmagdy51/yousef-live-hub` والفرع `main` مرفوع ومتتبَّع.
2. صفحات GitHub مفعّلة من **Settings → Pages**:
   - Source: **GitHub Actions** (workflow `.github/workflows/deploy-pages.yml`).
   - workflow بيشتغل مع كل push على `main` أو يدويًا من تبويب Actions.
3. قبل رفع الملفات، الـ workflow بيحقن `DISCORD_TOURNAMENT_WEBHOOK` (لو موجود في Secrets) في نسخة النشر فقط من `tournament-config.js`، فمفيش Webhook متخزن في المستودع.
4. الموقع متاح على `https://yousefmagdy51.github.io/yousef-live-hub/` بعد كل push على `main`.
5. تأكد من وجود ملف `.nojekyll` في الجذر (موجود بالفعل).
6. لو حبيت ترجع لـ `Deploy from a branch`، لازم تحذف/تعطّل الـ workflow الأول وتضبط `Settings → Pages → Source` يدويًا (وساعتها مش هيتحقن أي Webhook).

### إنشاء Discord Webhook وتسجيله (مرة واحدة)

1. افتح ديسكورد (موبايل أو كمبيوتر) وسجّل دخول بحسابك اللي معاه صلاحية إدارة السيرفر **JOE**.
2. ادخل سيرفر **JOE** → روم **«بطولات»** → اضغط على ترس الإعدادات جنب اسم الروم → **Integrations / التكاملات** → **Webhooks** → **New Webhook**.
3. سمّيه مثلًا «تسجيل البطولات» واكتب/انسخ **Webhook URL**.
4. ضيفه في GitHub: **Settings → Secrets and variables → Actions → New repository secret** بالاسم `DISCORD_TOURNAMENT_WEBHOOK` والقيمة رابط الـ Webhook.
5. شغّل workflow **Deploy to GitHub Pages** يدويًا (أو اعمل push جديد) عشان الصفحة المنشورة تاخد الـ Webhook الجديد.
6. للبناءات الأصلية محليًا: حط الرابط في ملف `.tournament-webhook` في جذر المشروع (مستثنى من Git) أو صدّره كمتغير بيئة `DISCORD_TOURNAMENT_WEBHOOK` قبل `npm run build:native` / `npm run tauri:build`.

> تنبيه: رابط الـ Webhook لازم يفضل سرّي. لو اتسرّب أو اتساءل استخدامه، ارجع لديسكورد واعمل **Regenerate** للـ Webhook وحدّث السر في GitHub.

## 6. إعداد GitHub Secrets للفحص التلقائي

من **Settings → Secrets and variables → Actions → New repository secret**، أضف الأسرار التالية:

| الاسم | الوصف | مطلوب؟ |
| --- | --- | --- |
| `FIREBASE_PROJECT_ID` | معرّف مشروع Firebase (`projectId`) | نعم |
| `FIREBASE_API_KEY` | مفتاح Web API الخاص بـ Firebase (`apiKey`) | نعم |
| `DISCORD_TOURNAMENT_WEBHOOK` | رابط Webhook روم «بطولات» في سيرفر JOE لتسجيل البطولات | لتفعيل تسجيل البطولات (بدونه الفورم مقفول) |
| `TWITCH_CLIENT_ID` | Client ID من Twitch Developer Console | لفحص Twitch |
| `TWITCH_CLIENT_SECRET` | Client Secret من Twitch Developer Console | لفحص Twitch |
| `DISCORD_BOT_TOKEN` | توكن بوت **ريكس** من Discord Developer Portal (سرّي — متحطهوش في أي ملف) | لإشعارات اللايف على ديسكورد |
| `DISCORD_LIVE_CHANNEL_ID` | ID الروم اللي هيتبعت فيه إشعار اللايف (رقم طويل من 17-20 رقم) | لإشعارات اللايف على ديسكورد |
| `DISCORD_LIVE_ROLE_ID` | ID رول معين لو عايز البوت يعمله منشن مع كل إشعار لايف | اختياري |
| `YOUTUBE_API_KEY` | مفتاح YouTube Data API v3 | غير مستخدم حاليًا (YouTube يدوي افتراضيًا)؛ أضفه إلى `live.yml` فقط بعد قرار 15.1 |

> الحالة: `FIREBASE_PROJECT_ID` و`FIREBASE_API_KEY` مضافان بالفعل. أضف `TWITCH_CLIENT_ID` و`TWITCH_CLIENT_SECRET` فقط عندما تريد إضافة قناة Twitch للفحص التلقائي. لو أسرار الديسكورد مش مضافة، الفحص التلقائي شغال عادي والإشعارات بتتخطى بهدوء.

### 6-أ. إنشاء بوت ريكس وتسجيله (مرة واحدة)

1. افتح [Discord Developer Portal](https://discord.com/developers/applications) وسجّل الدخول بحسابك.
2. لو بوت **ريكس** موجود بالفعل عندك، اختاره من **Applications**؛ لو لأ اضغط **New Application** وسمّيه `Rex`.
3. من **Bot** → اضغط **Reset Token** → **Copy** (التوكن بيظهر مرة واحدة بس، ومتشاركهوش مع حد ومتحطهوش في الكود).
4. تأكد إن البوت **موجود في سيرفر JOE** ومعاه صلاحيات **Send Messages** و**Embed Links** في الروم اللي هتبعت فيه الإشعارات (لو مش موجود: **OAuth2 → URL Generator** → اختار `bot` + الصلاحيتين دول → افتح الرابط وضيفه للسيرفر).
5. فعّل **Developer Mode** في ديسكورد (Settings → Advanced → Developer Mode)، وبعدين:
   - كليك يمين على الروم المطلوب → **Copy Channel ID** ← دي قيمة `DISCORD_LIVE_CHANNEL_ID`.
   - (اختياري) كليك يمين على الرول المطلوب → **Copy Role ID** ← دي قيمة `DISCORD_LIVE_ROLE_ID`. لو هتستخدم المنشن خلي الرول **Mentionable** أو ادّي البوت صلاحية المنشن.
6. في GitHub: **Settings → Secrets and variables → Actions → New repository secret** وضيف:
   - `DISCORD_BOT_TOKEN` = التوكن من خطوة 3.
   - `DISCORD_LIVE_CHANNEL_ID` = ID الروم من خطوة 5.
   - `DISCORD_LIVE_ROLE_ID` = ID الرول (اختياري).
7. شغّل workflow **Check Live Status** يدويًا مرة (القسم 7) وبعدها جرّب: شغّل «تشغيل شغال يدوي» لأي قناة من لوحة التحكم في التطبيق، واستنى دورة الفحص الجاية — المفروض رسالة الإعلان تظهر في الروم باسم بوت ريكس. (البوت مش محتاج يكون أونلاين 24 ساعة؛ الإرسال بيتم من GitHub Actions مباشرة عبر Discord API.)

**إزاي الإشعارات بتشتغل؟**

- **Twitch / Kick:** أول ما الفحص التلقائي يلاقي القناة لايف بعد ما كانت أوفلاين → رسالة فورًا في الدورة الجاية (كل 5 دقايق).
- **يوتيوب / TikTok (وأي قناة يدوية):** أول ما تضغط «تشغيل شغال يدوي» → الرسالة بتتبعت في أقرب دورة فحص (خلال 5 دقايق تقريبًا، وGitHub Actions أحيانًا بيتأخر شوية في مواعيد الكرون).
- الرسالة بتتبعت **مرة واحدة** لكل لايف، ومش بتتكرر طول ما القناة لايف. لما القناة تطفى (إيقاف يدوي أو الفحص يقول أوفلاين) وبعدين تشتغل تاني → رسالة جديدة.
- لو الإرسال فشل (ديسكورد واقع أو التوكن/الروم غلط) → بيتسجل خطأ آمن في لوج الـ Actions من غير أي توكن، والرسالة بتتعاد تلقائيًا في الدورة الجاية.
- حالة آخر لايف لكل قناة بتتخزن في `live-notify-state.json` والـ workflow بيعمل commit ليه هو و`live.json` بس لما يتغيروا. لو الإعدادات ناقصة، الملف ده مش بيتعدل.

## 7. اختبار الفحص التلقائي يدويًا

1. افتح تبويب **Actions** في المستودع.
2. اختر **Check Live Status**.
3. اضغط **Run workflow** للتأكد من نجاح الاختبارات وتحديث `live.json` و`live-notify-state.json` بدون أخطاء — ولو أسرار ريكس مضافة، جرّب تشغيل «لايف يدوي» لقناة وشوف رسالة الإعلان في الروم.

## 8. الاختبار المحلي

```bash
npm ci
npm test
npm run test:e2e
```

## 9. نشر قواعد Firestore المحدّثة (مجموعة `events`)

الإحصائيات المجهولة في لوحة الأدمن تحتاج مجموعة `events` والقواعد الموجودة في `firestore.rules`:

1. افتح Firebase Console → Firestore Database → Rules.
2. الصق محتوى `firestore.rules` بالكامل واضغط **Publish**.
3. (اختياري عبر Firebase CLI): `firebase deploy --only firestore:rules --project yousef-live-hub`.

من غير نشر القواعد، التطبيق يشتغل عادي لكن الإحصائيات هتظهر «—» مع ملاحظة «الإحصائيات مش متاحة دلوقتي»، وأحداث الزيارات/التثبيت لن تُسجّل.

## 10. بناء التطبيقات الأصلية

### المتطلبات

| المنصة | المتطلبات |
| --- | --- |
| Android | Android Studio + JDK 21 (يأتي مع Android Studio) |
| iOS | macOS + Xcode 16+ (لا يمكن البناء على Windows) |
| Windows | Rust + Microsoft C++ Build Tools + WebView2 (موجود افتراضيًا في Windows 11) |

### الخطوات

```bash
npm ci
npm run assets:generate  # اختياري: توليد الأيقونات وSplash من scripts/generate-assets.mjs
npm run store:screenshots # اختياري: تحديث لقطات شاشة المتاجر من الموقع المنشور
npm run build:native     # ينسخ ملفات الويب إلى dist-native/
npm run cap:sync         # يحدّث مشروعي android/ و ios/
npm run cap:android      # يفتح Android Studio لبناء APK/AAB
npm run cap:ios          # على macOS فقط: يفتح Xcode لبناء IPA
npm run tauri:build      # يبني تطبيق Windows (EXE/MSI) في src-tauri/target/release/bundle
```

### ملاحظات مهمة للأغلفة الأصلية

- **live.json:** التطبيق الأصلي يقرأ `live.json` المنشور من GitHub Pages عبر HTTPS (`https://yousefmagdy51.github.io/yousef-live-hub/live.json`).
- **Firebase Auth على الموبايل:** سجّل الدخول بالإيميل/الباسورد يشتغل مباشرة. دخول Google داخل WebView على iOS/Android قد يحتاج إضافة Capacitor plugin مثل `@capacitor-firebase/authentication` أو `@capacitor/browser` لتفادي حظر النوافذ المنبثقة (يحتاج أيضًا `google-services.json` و`GoogleService-Info.plist`).
- **نطاقات Firebase Authorized domains:** أضف `localhost` لو مش موجود (لـ Capacitor Android) وإن لزم أضف النطاق المخصص.
- **تحديث الأصول:** بعد أي تعديل في ملفات الويب شغّل `npm run cap:sync` قبل بناء Android/iOS، و`npm run tauri:build` لسطح المكتب. بعد أي تعديل في الهوية البصرية شغّل `npm run assets:generate` (يولّد أيضًا `assets/` و`store/` ويحدّث أيقونات Android/iOS وشاشات البداية).
- **تسجيل البطولات في الأغلفة الأصلية:** `npm run build:native` بينسخ `tournament-config.js` و`scripts/lib/tournament.mjs` وبعدها بيحقن الـ Webhook في `dist-native/tournament-config.js` فقط من `DISCORD_TOURNAMENT_WEBHOOK` أو `.tournament-webhook`. لو الاتنين مش موجودين، الفورم بيظهر مقفول في البناء الأصلي كذلك.
- **إصدارات التطبيقات:** الإصدار الحالي `2.4.1` في `package.json` و`src-tauri/tauri.conf.json` و`src-tauri/Cargo.toml` (و`Cargo.lock` بعد البناء) و`android/app/build.gradle` (`versionName "2.4.1"` / `versionCode 7`) و`ios/App/App.xcodeproj/project.pbxproj` (`MARKETING_VERSION = 2.4.1` / `CURRENT_PROJECT_VERSION = 7`). ارفع `CACHE_VERSION` في `sw.js` مع كل إصدار ويب جديد.
- **التوقيع:** مثبّتات Windows الحالية غير موقّعة (تحذير SmartScreen متوقع). Android يحتاج keystore خاص بك، وiOS يحتاج فريق Apple Developer.

## 11. تثبيت PWA على الأجهزة

- **Android (Chrome):** افتح الرابط → القائمة ⋮ → Install app / إضافة إلى الشاشة الرئيسية.
- **Windows/Mac (Chrome/Edge):** افتح الرابط → أيقونة التثبيت في شريط العناوين، أو القائمة → Install app.
- **iPhone/iPad (Safari):** افتح الرابط → Share → Add to Home Screen. التطبيق يدعم `apple-touch-icon` و`apple-mobile-web-app-*` لعرض شاشة كاملة باسم «يوسف لايف هب».

> ملاحظة: تنبيهات اللايف تعمل والتطبيق مفتوح فقط (Notification API + Service Worker محليًا). الإشعارات والتطبيق مغلق تحتاج FCM/APNs + Cloud Function، وهي غير منفذة حاليًا.

## 12. جاهزية التوزيع والإصدار 2.4.1

### تم محليًا

- أيقونات Android (legacy + adaptive + round) وشاشات بداية بجميع الكثافات من الهوية البصرية.
- أيقونة iOS 1024×1024 وشاشات بداية 2732×2732 للوضع الداكن.
- أيقونات Tauri لسطح المكتب (من `src-tauri/icons/`).
- صور متاجر: أيقونة 512، أيقونة 1024، Feature Graphic 1024×500، ولقطات شاشة عربية (داكن/فاتح) للهاتف والتابلت وسطح المكتب في `store/screenshots/` (مضافة في `manifest.json`).
- صفحة شروط الاستخدام + تحديث سياسة الخصوصية + ربطهما في التطبيق.
- نصوص النشر واستبيانات Data Safety / App Privacy في [store/STORE_LISTING.md](store/STORE_LISTING.md).
- القنوات الافتراضية المدمجة (2.3): «تيك توك 2» و«واتساب» تظهر تلقائيًا مع قنوات Firestore، وقناة Firestore بنفس الرابط تحل محلها تلقائيًا.
- الصفحة الرئيسية الجديدة (2.2) مع شريط التنقل السفلي وبطاقات القنوات المطوّرة (وتظهر الديسكورد بأيقونتها ولونها البنفسجي)، مع اختبارات e2e إضافية لشريط التنقل وصلاحيات الأدمن.
- تسجيل البطولات (2.4 ثم 2.4.1): بطاقة في الرئيسية + شاشة تسجيل للمسجّلين فقط (اسم اللاعب + ID اللعبة + واتساب) مع تحقق عربي كامل، إرسال Embed لروم «بطولات» عبر Webhook، حالات نجاح/خطأ/إغلاق، تحديث سياسة الخصوصية والشروط، وحقن الـ Webhook وقت النشر/البناء بدون تخزينه في المستودع. في 2.4.1 اتشال بريد الحساب نهائيًا من الرسالة ومن الفورم.
- اختبارات الوحدة وPlaywright (بما فيها صفحة الشروط والوضع الفاتح/الداكن وشريط التنقل والقنوات الافتراضية وتسجيل البطولات واختبارات منع تسريب الإيميل) ناجحة، وبناء Tauri 2.4.1 ينتج MSI + NSIS.

### متبقٍ (يتطلب حساب أو جهازًا من عندك)

| الخطوة | المطلوب |
| --- | --- |
| Android APK/AAB | Android Studio + JDK 21 (لا يوجدان على جهاز البناء الحالي)، إنشاء keystore للتوقيع (احفظه ولا ترفعه للمستودع)، ثم رفع AAB على Google Play Console (رسوم 25$ لمرة واحدة). |
| iOS IPA | جهاز macOS + Xcode 16+ وحساب Apple Developer Program (99$/سنة)، ثم Archive → App Store Connect. |
| توقيع Windows | شهادة Code Signing EV/OV لإزالة تحذير SmartScreen (المثبتات الحالية تعمل لكن غير موقّعة). |
| Microsoft Store (اختياري) | حساب Partner Center ورفع MSI/EXE أو حزمة MSIX. |
| فحص تلقائي للايف | إضافة أسرار `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` (و`KICK` لو مستخدم) و`YOUTUBE_API_KEY` مع تفعيل `YOUTUBE_AUTO_CHECK_ENABLED` في `live.yml`؛ حاليًا التشغيل اليدوي متاح. |
| إشعارات والتطبيق مغلق | FCM/APNs + Cloud Function تراقب حالة اللايف (غير منفذ). |
| تفعيل إشعارات اللايف على ديسكورد (ريكس) | إضافة الأسرار `DISCORD_BOT_TOKEN` و`DISCORD_LIVE_CHANNEL_ID` (و`DISCORD_LIVE_ROLE_ID` اختياري) في GitHub — القسم 6-أ. بدونهم الإشعارات متوقفة والباقي شغال عادي. |
| Google Sign-In داخل WebView | `@capacitor-firebase/authentication` + `google-services.json` و`GoogleService-Info.plist`؛ الإيميل/الباسورد يعمل بدونها. |
| تفعيل تسجيل البطولات | إنشاء Webhook في روم «بطولات» بسيرفر JOE وإضافته كسر `DISCORD_TOURNAMENT_WEBHOOK` في GitHub (وكذلك `.tournament-webhook` محليًا قبل بناء الأغلفة الأصلية). |
| بريد دعم عام | اختياري: إضافة بريد دعم بجانب رابط الديسكورد في صفحات المتاجر. |

تفاصيل خطوات التوقيع والنشر لكل متجر موجودة في [store/STORE_LISTING.md](store/STORE_LISTING.md).
