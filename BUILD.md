# دليل الإعداد والنشر — BUILD.md

خطوات تشغيل ونشر **Yousef Live Hub** بتكلفة صفر جنيه على الخطط المجانية.

> **جديد في 2.8.10 (صورة شخصية مرفوعة للشات):** تعديل محدود بالشات فقط. واجهة الرفع (`#chat-profile-row` + `#chat-profile-avatar` + `#chat-profile-upload-btn` + `#chat-profile-input` + `#chat-profile-message`) جوه `.chat-panel` تحت الهيدر، وبتظهر للمستخدمين المسجلين بس (الزوار الشات بتاعهم زي ما هو بالضبط)، وباستخدام كلاس `.user-avatar.chat-avatar` وزر `.btn-secondary.btn-sm` الحاليين من غير أي تغيير في تصميم الشات أو ألوانه أو مقاساته أو ترتيبه. في `app.js`: `validateProfilePhotoFile()` (JPG/PNG/WebP، ≤2MB)، و`makeProfilePhotoDataUrl()` بيقص مربع من المنتصف وبيصغر لـ JPEG ‏128×128 بجودة متدرجة لحد ما الـ data URL يبقى ≤32KB (خلفية بيضاء للشفافيات، ومراعاة لف الصورة الاتجاهي من الـ EXIF)، و`handleChatProfileFileChange()` بيحفظ عبر `setProfilePhoto(uid, dataUrl)` في الـ backend الحقيقي (نفس نمط الاسم المستعار: Firestore `users/{uid}.profilePhotoURL` + fallback محلي `ylh-profile-photo:{uid}` لو السيرفر مش متاح، والتحميل عند الدخول في `onAuthUser` عبر `getProfilePhoto()`)، و`syncChatProfileUI()` المربوطة بـ `renderChatState()` بتخفي/تظهر الصف وبتغيّر نص الزر لـ «تغيير الصورة الشخصية». العرض: `fillAvatar()` بقى يقبل كمان `data:image/(jpeg|png|webp);base64` جنب الـ https (كان بيرفض أي حاجة مش https فالصورة المرفوعة ما كانتش هتظهر أصلًا)، ورسايل صاحب الصورة بتفضل بصورتها المرفوعة أولًا (`state.user.profilePhotoURL`) وباقي الرسايل بـ `msg.photoURL` المخزن في الرسالة زي ما كان — والإرسال (`handleChatSubmit`) بينسخ الصورة المرفوعة في `photoURL` الرسالة الجديدة فكل الأعضاء والزوار بيشوفوها من نفس الـ snapshot. من غير صورة: صورة جوجل ثم الحرف الأول — بدون أي تغيير. **القواعد (`firestore.rules`):** حقل `profilePhotoURL` اتضاف لقائمة حقول `users/{uid}` المسموحة (نص data URL لحد 65536 حرف أو فاضي، لصاحب الحساب بس) وحد `photoURL` في `validChatMessage()` اترفع من 500 لـ 65536، والقواعد اتنشرت بـ `firebase deploy --only firestore:rules`. حذف الحساب بيمسح وثيقة `users/{uid}` أصلًا فالصورة بتتمسح معاه. مفيش تغيير في تسجيل الدخول أو الصلاحيات أو لوحة الأدمن أو نظام الرسايل. **الاختبارات:** اختباران e2e جديدان (رفع صورة PNG متولّدة 240×160: الحفظ على الحساب، ظهورها مكان الحرف في رسايل قبل الرفع وبعده بنفس مقاس صندوق الأفاتار، الـ snapshot في رسالة جديدة، والاستمرارية بعد تسجيل الخروج والدخول؛ ورفض نوع نصي وحجم >2MB من غير ما يتسجل أي حاجة) + فحص بصري موبايل/كمبيوتر. الإصدار `2.8.10` و`CACHE_VERSION = 'v2.8.10'` و`APP_VERSION = '2.8.10'` وسياسة الخصوصية اتحدثت بفقرة الصورة الشخصية.

> **جديد في 2.8.9 (تصغير أيقونات الواجهة 18%):** فحصنا مكونات الأيقونات المشتركة أولًا: كل أيقونات الواجهة SVG مدمجة — ثابتة في `index.html` (تنقل/مشاركة/تنزيل/وضع/إشعارات/جوائز/قلوب/شات/شير) ومتولّدة في `app.js` (`PLATFORM_ICONS` للمنصات + سهم الشريط وقلب دعم القناة)، ومتقاسة إما بـ attributes أو بقواعد CSS قليلة (`.brand-mark svg`, `.platform-icon svg`, `.card-watermark svg`) — ومفيش أي عنصر SVG عليه `transform` خاص يتعارض. التعديل: قاعدة مشتركة واحدة في نهاية `style.css`: `svg { transform: scale(0.82) }` + نفس القياس لأيقونات الماسك (`.live-status-line::before` الدرع و`#channels-heading::before` اللينك) ونقط الـ LIVE والميزات وبادج الـ LIVE وشارة `.google-g` ونقطة حضور الأفاتار. الـ transform بيصغّر الرسم حوالين المركز من غير تغيير صندوق التخطيط المعلن، فأحجام النصوص والبطاقات والأزرار والحاويات (44px أزرار الهيدر، 46px أزرار الأفعال وأيقونات المنصات، 48px حاويات الكأس/القلب والتنقل) وتوزيع العناصر فضلوا زي ما هم بالضبط على الموبايل والكمبيوتر والوضعين. مستثنى عمدًا: صور أفاتار جوجل، سبينر التحميل، أرقام خطوات البطولات، وملفات `icons/` بتاعة الـ PWA/المتاجر. اختبار e2e جديد بيقيس نسبة العرض المرئي/المعلن = 0.82 لعينة من كل عيلة أيقونات (باستثناء الـ watermark المدوّر اللي بيتحقق منه بالـ transform) وبيأكد ثبات مقاسات الحاويات والأزرار وخط اسم القناة. الإصدار `2.8.9` و`CACHE_VERSION = 'v2.8.9'` و`APP_VERSION = '2.8.9'`.

> **جديد في 2.8.8 (الاسم المستعار داخل البرنامج):** المستخدم المسجل دخول بالجيميل (أو بالإيميل والباسورد) يقدر يحدد اسم مستعار يظهر له جوه البرنامج بدل اسم حساب جوجل، من قسم «إدارة الحساب» (`#alias-form` + `#alias-name-input` + `#alias-save-btn` + `#alias-clear-btn` في `index.html`/`app.js`): التحقق `validateAliasName()` (2–30 حرف بعد تنضيف المسافات بـ `normalizeAliasName()`، وممنوع `<`/`>` وحروف التحكم)، والحفظ في Firestore في `users/{uid}` بحقل `aliasName` + `updatedAt` عبر `setAliasName()` في الـ backend الحقيقي، والتحميل عند تسجيل الدخول عبر `getAliasName()` في `onAuthUser()` قبل رسم الهيدر. العرض: `userDisplayName()` بقى يفضّل `aliasName` على اسم الـ provider والإيميل، فبيظهر في هيدر الرئيسية (`#home-user-name` فوق الإيميل اللي لسه ظاهر زي ما هو في `#home-user-email`) وفي حرف الصورة الافتراضية وفي `displayName` رسايل الشات الجديدة. اسم Auth (`firebaseUser.displayName`) **مش بيتلمس**، فمسح الاسم المستعار (`handleAliasClear()`) بيرجّع اسم جوجل/الإيميل الأصلي فورًا، والرسايل القديمة بتفضل باسمها وقت الإرسال. **القواعد (`firestore.rules`):** مجموعة `users/{uid}` جديدة — `get` لصاحب الحساب بس، `list` ممنوعة، `create/update` لصاحب الحساب بس بحقول `aliasName`+`updatedAt` فقط (`aliasName` نص لحد 80 بايت و`updatedAt == request.time`، والفاضي مسموح عشان المسح)، و`delete` لصاحب الحساب بس (و`deleteAccount()` بيمسح الوثيقة best-effort قبل حذف الحساب). القواعد اتنشرت على مشروع `yousef-live-hub` بـ `firebase deploy --only firestore:rules`. **Fallback محلي:** الاسم بيتحفظ كمان في `localStorage` بالمفتاح `ylh-alias:{uid}`؛ لو قراءة/كتابة Firestore فشلت (قواعد لسه مش منشورة أو أوفلاين) بيُستخدم المحلي على الجهاز ده بس والواجهة بتقول كده صراحة، وأول حفظ ناجح على السيرفر بيزامنه. الإصدار `2.8.8` و`CACHE_VERSION = 'v2.8.8'` و`APP_VERSION = '2.8.8'` وسياسة الخصوصية اتحدثت بقسم الاسم المستعار.

> **جديد في 2.8.7 (الخلفية المتحركة من الإعلان):** الصورة الإعلانية «JOE Smart Solutions» (الإطار الأول النظيف بدون نصوص الإعلان) اتحولت لـ `bg/promo-bg.webp` (WebP بجودة 80، ~38KB) واتحطت خلفية متحركة ثابتة ورا كل الشاشات: `#app-bg` في `index.html` فيه `.app-bg-image` (الصورة بحركة drift بطيئة 34 ثانية) + 3 `.app-bg-aurora` + `.app-bg-overlay` (تعتيم داكن/فاتح للقراءة) + 3 `.app-bg-beam` + `.app-bg-sheen` + `<canvas id="app-bg-canvas">`. الجزيئات بتترسم في `initAnimatedBackground()` في `app.js` (~30fps، 16–44 جزيء، DPR ≤ 1.5، بتقف مع إخفاء التاب، وثابتة مع `prefers-reduced-motion` أو Save-Data عبر `.is-static`). الأنيميشن كله CSS transforms/opacity على الـ compositor (بدون `filter: blur` متحرك). `#home-screen` بقت شفافة و`.loading-screen` شبه شفافة عشان الخلفية تبان. الملف الجديد `bg/` مضاف لـ `APP_SHELL` في `sw.js` و`RUNTIME_DIRS` في `scripts/build-web.mjs` و`DIRS` في `scripts/build-native.mjs` واختبار `tests/build.test.mjs`، مع اختبارات e2e جديدة في `tests/e2e.spec.mjs` (تغطية الخلفية للشاشة، عدم منع الضغط، ثباتها مع السكرول، شفافية الرئيسية، والوضع الفاتح، والثبات مع reduced motion). الإصدار `2.8.7` و`CACHE_VERSION = 'v2.8.7'` و`APP_VERSION = '2.8.7'`.

> **جديد في 2.8.6 (إظهار رابط الدونيشن نفسه في نافذة الدعم):** كل رابط دونيشن في `renderSupportModal` (في `app.js`) بقى بيترسم جواه `#support-donate-links` كـ `.support-donate-item`: زر التبرع زي ما هو + صف تحته فيه الرابط الحقيقي `.support-donate-url` (قابل للضغط، LTR، يفتح في تاب جديد، وأول رابط بياخد `id="support-donate-url"`) وجنبه زر `.support-donate-copy` بينسخ الرابط (الرسالة «تم نسخ رابط الدعم» والتوست «تم نسخ الرابط»). التنسيق في `style.css` تحت `.support-donate-url-row`. الاختبارات بتغطي ظهور الرابط ونسخه في النافذة المفردة والموحّدة ودعم القنوات. الإصدار `2.8.6` و`CACHE_VERSION = 'v2.8.6'`.

> **جديد في 2.8.5 (رابط الدونيشن في نافذة الدعم العامة):** زر «ادعم التطبيق» في الهبوط ولينك الفوتر بيفتحوا نافذة دعم عامة موحّدة (`buildAppSupportOverview` في `scripts/lib/support.mjs` + `renderSupportModal` في `app.js`): لو الخانتين فيهم بيانات بتعرض عنوان التطبيق الأساسي + كل روابط الدونيشن (من الخانتين) + كل أرقام الكاش، ولو خانة واحدة فيها بيانات بتعرض نافذتها زي الأول. بطاقات الرئيسية بتفتح بيانات كل خانة لوحدها. زر الدونيشن بقى بيتولد جوه `#support-donate-links` (أول رابط بياخد `id="support-donate-link"`)، ومفيش تغيير في Firestore أو القواعد. الإصدار `2.8.5` و`CACHE_VERSION = 'v2.8.5'`.

> **جديد في 2.8.4 (أسماء القنوات الحقيقية):** بطاقات القنوات بتعرض أسماء القنوات/الصفحات الحقيقية زي بطاقة فيسبوك «Ci9.Joe»: يوتيوب ← «Ci9 • joe»، تيك توك ← «Ci9. joe»، ديسكورد ← «MOGREM»، والقنوات المدمجة «Ci9・MGRIM» (تيك توك) و«Ci9٠joe and Ci9٠mogrem» (واتساب). التعديل في `default-channels.mjs` (القنوات المدمجة) و`app.js` (`CANONICAL_CHANNEL_NAMES` + `channelDisplayName()` للعرض والإشعارات فقط، وبتشتغل بس طول ما اسم Firestore لسه هو الاسم العام القديم، فأي تسمية من لوحة التحكم بتغلب). مفيش تغيير في الروابط أو Firestore أو القواعد. الإصدار `2.8.4` و`CACHE_VERSION = 'v2.8.4'`.

> **جديد في 2.8.3 (حماية الكود + نقل Webhook البطولات للـ Worker):** الموقع المنشور على GitHub Pages بقى بيتبني بأمر `npm run build:web` (`scripts/build-web.mjs`) اللي بينسخ **ملفات التشغيل فقط** إلى `dist/` (بدون اختبارات/سكربتات/Worker/مستندات/package files)، ويصغّر CSS/JS بـ `esbuild` ويشوّش `app.js` بـ `javascript-obfuscator` مع بانر حقوق ملكية في كل ملف مُولَّد. workflow النشر بقى يرفع `./dist` فقط. `LICENSE` جديد بترخيص ملكية خاصة (جميع الحقوق محفوظة © 2026-2027 يوسف مجدي)، وشروط الاستخدام اتحدثت لقسم «الملكية الفكرية». **تسجيل البطولات:** المتصفح مابقاش يكلم Discord Webhook مباشرة؛ بيبعت `{ playerName, gameId, whatsapp }` فقط + توكن Firebase إلى `POST /tournament` على Cloudflare Worker (`https://ylh-ai.yousefmagdy51.workers.dev/tournament`)، والـ Worker بيتحقق من التوكن والبيانات ويعمل rate limit لكل IP ويرسل الـ Embed للـ Webhook المحفوظ في سر `DISCORD_TOURNAMENT_WEBHOOK` على الـ Worker. **مهم:** الـ Webhook القديم كان ظاهر في نسخة النشر العامة قبل 2.8.3 — لازم يتعمل له Regenerate من ديسكورد ويتحدّث سر الـ Worker. التفاصيل في [worker/README.md](worker/README.md) و[DECISIONS.md](DECISIONS.md).

## الحالة الحالية (الإصدار 2.4.1 — منشور ويعمل)

> **جديد (بدون تغيير في الواجهة): إشعارات اللايف على ديسكورد عبر بوت ريكس** — سكربت الفحص الدوري `scripts/check-live.mjs` (workflow **Check Live Status** كل 5 دقايق) بقى يبعت رسالة Embed منسّقة من بوت **ريكس** في روم ديسكورد لما أي قناة تبدأ لايف: إما بالفحص التلقائي (Twitch/Kick)، أو بزر «تشغيل شغال يدوي» في لوحة التحكم (يوتيوب/TikTok). الرسالة فيها اسم القناة والمنصة ورابط البث، مع منشن رول اختياري. التنبيه بيتبعت مرة واحدة لكل لايف (الحالة محفوظة في `live-notify-state.json`)، ولو الإرسال فشل بيتعاد تلقائيًا في الفحص اللي بعده. الإعداد من GitHub Secrets: `DISCORD_BOT_TOKEN` و`DISCORD_LIVE_CHANNEL_ID` و`DISCORD_LIVE_ROLE_ID` (اختياري) — راجع [القسم 6-أ](#6-أ-إنشاء-بوت-ريكس-وتسجيله-مرة-واحدة).

> **جديد في 2.4.1 (إصلاح خصوصية):** اتشال **بريد الحساب** تمامًا من رسالة تسجيل البطولات على ديسكورد ومن الفورم؛ الرسالة بقت فيها اسم اللاعب والـ ID ورقم الواتساب فقط، والفورم مكتوب فيه صراحة إن الإيميل مش بيتبعت. اتحدّثت سياسة الخصوصية والشروط (الإصدار 2.3) والاختبارات (اختبارات تمنع رجوع الإيميل للرسالة). الإصدار `2.4.1` في كل الأغلفة، و`CACHE_VERSION = 'v2.4.1'`.

> **جديد في 2.4 (اتحدّث في 2.8.3):** قسم **تسجيل البطولات** للمستخدمين المسجّلين دخول فقط: زر انضمام لسيرفر **JOE** على ديسكورد (`https://discord.gg/KwyqKfuC6M`) + فورم (اسم اللاعب + ID اللعبة + رقم الواتساب) بيتحقق من البيانات ويبعتها تلقائيًا كرسالة Embed لروم «بطولات» على ديسكورد. **في 2.8.3 الإرسال بقى عبر Cloudflare Worker (`POST /tournament`) والـ Webhook بقى سر `DISCORD_TOURNAMENT_WEBHOOK` على الـ Worker فقط — مش بيتحقن في الموقع ولا في `dist-native/`.** لو السر مش مضبوط على الـ Worker، الـ Worker بيرجع `503 tournament_closed` والفورم بيعرض رسالة إغلاق واضحة وباقي التطبيق يشتغل عادي. سياسة الخصوصية والشروط اتحدّثوا للإفصاح عن بيانات التسجيل المرسلة لديسكورد عبر الـ Worker، وCSP في `index.html` مابقاش محتاج `discord.com`.

> **جديد في 2.3:** قناتان افتراضيتان مدمجتان في التطبيق (`default-channels.mjs`): «Ci9・MGRIM» (`https://www.tiktok.com/@mgrim.ci9`) و«Ci9٠joe and Ci9٠mogrem» (`https://whatsapp.com/channel/0029VbDIKA8CcW4gzBUFFx3B`). بيظهروا تلقائيًا مع قنوات Firestore في الرئيسية وصفحة الهبوط من غير أي تعديل في قاعدة البيانات أو الصلاحيات. لو الأدمن أضاف قناة من لوحة التحكم بنفس الرابط، نسخة Firestore بتحل محل الافتراضية تلقائيًا (مقارنة الرابط بتتجاهل `?query` و`#hash` والـ `/` الأخيرة). الملف الجديد مضاف لـ `APP_SHELL` في `sw.js` ولقائمة `FILES` في `scripts/build-native.mjs`.

> **جديد في 2.2.1:** دعم عرض قناة الواتساب بأيقونة ولون WhatsApp تلقائيًا عند حفظها كـ `other` (رابط `wa.me` أو `whatsapp.com/channel/...`)، وتأكيد دعم أكثر من قناة TikTok في نفس الوقت (كل قناة بحالة لايف مستقلة)، مع تحديث خيار المنصة في فورم الأدمن إلى «أخرى (واتساب / ديسكورد)».

> **جديد في 2.2:** إعادة تصميم الصفحة الرئيسية بستايل تطبيق الموبايل (هيدر دائري + أزرار عائمة + شريط خروج + بانر حالة لايف أخضر + بطاقات قنوات زجاجية بألوان المنصات + شريط تنقل سفلي عائم: الرئيسية/حسابي/إحصائيات للأدمن فقط)، مع الحفاظ على كل الوظائف والاختبارات، ورفع الإصدار إلى `2.2.0` في كل الأغلفة.

> **جديد في 2.1:** هوية بصرية كاملة (أيقونات Adaptive لـ Android، أيقونة App Store، شاشات بداية للوضع الداكن) مولّدة بسكربت `npm run assets:generate`، صفحة **شروط الاستخدام** (`terms.html`) مربوطة من التطبيق وسياسة الخصوصية، تحديث نصوص الخصوصية لتطابق الوضع الحالي، دعم PWA أقوى (لقطات شاشة في المانيفست + وسوم iOS)، وحزمة متاجر جاهزة في `store/` (نصوص Play/App Store، صور، ولقطات شاشة) مع رفع الإصدار إلى `2.1.0` في كل الأغلفة.

> **جديد في 2.0:** صفحة هبوط عامة مع معاينة القنوات، وضع فاتح/داكن، تنبيهات لايف، أوفلاين كامل عبر Firestore Persistent Cache، إحصائيات مجهولة في لوحة الأدمن (تحتاج نشر `firestore.rules` المحدّث)، وأغلفة أصلية Android/iOS (Capacitor) وWindows (Tauri).

- **الموقع المباشر:** https://yousefmagdy51.github.io/yousef-live-hub/
- **المستودع:** https://github.com/yousefmagdy51/yousef-live-hub (عام، وGitHub Pages منشور عبر GitHub Actions من `.github/workflows/deploy-pages.yml`).
- **Firebase:** مشروع `yousef-live-hub` (خطة Spark) — قاعدة Firestore في `me-central1` والقواعد من `firestore.rules` منشورة، وEmail/Password وGoogle مفعّلين، والدومين `yousefmagdy51.github.io` ضمن Authorized domains.
- **`config.js`:** مضبوط بإعدادات ويب المشروع الحقيقي.
- **GitHub Secrets:** `FIREBASE_PROJECT_ID` و`FIREBASE_API_KEY` مضافان. `DISCORD_TOURNAMENT_WEBHOOK` مابقاش مستخدم في GitHub Secrets من 2.8.3 — بقى **سر على Cloudflare Worker** (`wrangler secret put DISCORD_TOURNAMENT_WEBHOOK`) ولازم يتضاف (أو يتولّد Webhook جديد ويُحفظ هناك) لتفعيل تسجيل البطولات؛ من غيره الفورم بيرجع «التسجيل مغلق حاليًا». `TWITCH_CLIENT_ID` و`TWITCH_CLIENT_SECRET` لسه ناقصين (اختياريين حاليًا لحد ما تُضاف قناة Twitch).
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
- [terms.html](terms.html) — شروط الاستخدام (آخر تحديث 2027-01-01، الإصدار 2.4، ومنها قسم «الملكية الفكرية»)، ومربوطة من التطبيق ومن صفحة الخصوصية.
- [LICENSE](LICENSE) — ترخيص ملكية خاصة: جميع الحقوق محفوظة © 2026-2027 يوسف مجدي (Yousef Magdy)، وممنوع النسخ أو التعديل أو إعادة النشر أو البيع أو الهندسة العكسية بدون إذن كتابي.

ده مقصود لحماية البريد الشخصي لصاحب المشروع من الظهور العلني. لو حبيت تضيف بريدًا مخصصًا للدعم مستقبلًا (Gmail منفصل مثلًا)، استبدل به أو أضفه بجانب رابط الديسكورد في `privacy.html` و`terms.html`.

> ملاحظة: صفحة الشروط نص عام مبدئي وليست استشارة قانونية؛ يُنصح بمراجعتها مع مختص قبل التوزيع التجاري الواسع.

## 5. الرفع والنشر على GitHub Pages (تم)

1. المستودع موجود على GitHub باسم `yousefmagdy51/yousef-live-hub` والفرع `main` مرفوع ومتتبَّع.
2. صفحات GitHub مفعّلة من **Settings → Pages**:
   - Source: **GitHub Actions** (workflow `.github/workflows/deploy-pages.yml`).
   - workflow بيشتغل مع كل push على `main` أو يدويًا من تبويب Actions.
3. قبل رفع الملفات، الـ workflow بيعمل `npm ci` ثم `npm run build:web` ويرفع محتوى `dist/` فقط — يعني ملفات التشغيل فقط بعد التصغير والتشويش، فمفيش tests ولا scripts ولا worker ولا مستندات ولا package files ولا أي Webhook على الموقع. الكود المصدري في المستودع العام للاطلاع فقط تحت [LICENSE](LICENSE).
4. الموقع متاح على `https://yousefmagdy51.github.io/yousef-live-hub/` بعد كل push على `main`.
5. `dist/` فيه `.nojekyll` (منسوخ من الجذر). تأكد من وجود `.nojekyll` في الجذر لو ضفت ملفات تانية.
6. لو حبيت ترجع لـ `Deploy from a branch`، لازم تحذف/تعطّل الـ workflow الأول وتضبط `Settings → Pages → Source` يدويًا (وساعتها مش هيتنشر البناء المحمي `dist/` ولا هيتشال الكود المصدري من الموقع).

### تسجيل Discord Webhook على Cloudflare Worker (مرة واحدة)

1. افتح ديسكورد (موبايل أو كمبيوتر) وسجّل دخول بحسابك اللي معاه صلاحية إدارة السيرفر **JOE**.
2. ادخل سيرفر **JOE** → روم **«بطولات»** → اضغط على ترس الإعدادات جنب اسم الروم → **Integrations / التكاملات** → **Webhooks** → **New Webhook**.
3. سمّيه مثلًا «تسجيل البطولات» وانسخ **Webhook URL** (متحطهوش في أي ملف داخل المستودع).
4. من مجلد `worker/` اضبط السر على Worker `ylh-ai` (أو من لوحة Cloudflare: **Workers & Pages → ylh-ai → Settings → Variables and Secrets → Add** باسم `DISCORD_TOURNAMENT_WEBHOOK` ونوعها Secret):
   ```powershell
   cd worker
   npx wrangler secret put DISCORD_TOURNAMENT_WEBHOOK
   # الصق رابط الـ Webhook لما يطلبه
   ```
   لو الـ Worker لسه مش منشور من أول: `npx wrangler deploy` وبعدها ضيف السرّين `GEMINI_API_KEY` و`DISCORD_TOURNAMENT_WEBHOOK`.
5. مش محتاج تعيد نشر الموقع بعد تغيير السر — الـ Worker بيقرأ السر الجديد فورًا. لو الـ Worker نفسه اتغير اسمه أو رابطه، حدّث `registrationEndpoint` في `tournament-config.js` (وكذلك `AI_REVIEW_ENDPOINT` في `config.js` لو اتغير) و`connect-src` في CSP داخل `index.html` ثم اعمل push.

> **تنبيه أمني مهم:** الـ Webhook القديم كان بيتحقن في `tournament-config.js` المنشور على GitHub Pages قبل 2.8.3 وكان مكشوفًا لأي حد يفتح الموقع. لازم تعمل له **Regenerate** من ديسكورد (Webhook → Edit → Regenerate URL) وتحفظ الرابط الجديد في سر الـ Worker أعلاه. متستخدمش الرابط القديم بعد كده. وممكن كذلك تحذف GitHub Secret القديم `DISCORD_TOURNAMENT_WEBHOOK` من **Settings → Secrets and variables → Actions** لأنه مابقاش مستخدم.

## 6. إعداد GitHub Secrets للفحص التلقائي

من **Settings → Secrets and variables → Actions → New repository secret**، أضف الأسرار التالية:

| الاسم | الوصف | مطلوب؟ |
| --- | --- | --- |
| `FIREBASE_PROJECT_ID` | معرّف مشروع Firebase (`projectId`) | نعم |
| `FIREBASE_API_KEY` | مفتاح Web API الخاص بـ Firebase (`apiKey`) | نعم |
| `DISCORD_TOURNAMENT_WEBHOOK` | (منقول إلى Cloudflare Worker Secret من 2.8.3) رابط Webhook روم «بطولات» في سيرفر JOE لتسجيل البطولات | لتفعيل تسجيل البطولات — يُضاف على الـ Worker مش GitHub (بدونه الـ Worker بيرجع `tournament_closed`) |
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
npm test              # اختبارات الوحدة (تشمل worker وbuild-web)
npm run test:e2e      # Playwright على الكود المصدري
npm run build:web     # بناء حزمة النشر المحمية في dist/
# تشغيل نفس اختبارات e2e على الحزمة المحمية المنشورة (زي ما CI بيعمل):
# PowerShell:  $env:SERVE_ROOT="dist"; npm run test:e2e
# Bash:        SERVE_ROOT=dist npm run test:e2e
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
- **تسجيل البطولات في الأغلفة الأصلية:** `npm run build:native` بينسخ `tournament-config.js` و`scripts/lib/tournament.mjs` بس ومابقاش بيحقن أي Webhook؛ التطبيق الأصلي بيبعت كذلك إلى `POST /tournament` على Cloudflare Worker. علشان الطلبات من جوه WebView تعدي CORS، ضيف أصل التطبيق (`http://localhost` أو `https://localhost` لـ Capacitor Android، `capacitor://localhost` لـ iOS، و`tauri://localhost` / `http://tauri.localhost` لـ Tauri حسب المنصة) إلى `ALLOWED_ORIGINS` في `worker/wrangler.toml` ثم `npx wrangler deploy`.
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
- تسجيل البطولات (2.4 ثم 2.4.1 ثم 2.8.3): بطاقة في الرئيسية + شاشة تسجيل للمسجّلين فقط (اسم اللاعب + ID اللعبة + واتساب) مع تحقق عربي كامل، إرسال Embed لروم «بطولات» عبر Cloudflare Worker (`POST /tournament`) والـ Webhook سر على الـ Worker، حالات نجاح/خطأ/إغلاق، تحديث سياسة الخصوصية والشروط. في 2.4.1 اتشال بريد الحساب نهائيًا من الرسالة ومن الفورم، وفي 2.8.3 الـ Webhook اتشال من المتصفح خالص.
- حماية الكود (2.8.3): بناء `dist/` بملفات التشغيل فقط + تصغير esbuild + تشويش `app.js` بـ javascript-obfuscator + بانر حقوق ملكية في كل ملف + `LICENSE` ملكية خاصة + نشر GitHub Pages من `dist/` فقط + اختبار e2e على حزمة `dist/` في CI.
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
| تفعيل تسجيل البطولات | إعادة توليد (Regenerate) Webhook روم «بطولات» في سيرفر JOE بعد ما كان مكشوفًا قبل 2.8.3، وإضافته كسر `DISCORD_TOURNAMENT_WEBHOOK` على Cloudflare Worker (`cd worker; npx wrangler secret put DISCORD_TOURNAMENT_WEBHOOK`). |
| بريد دعم عام | اختياري: إضافة بريد دعم بجانب رابط الديسكورد في صفحات المتاجر. |

تفاصيل خطوات التوقيع والنشر لكل متجر موجودة في [store/STORE_LISTING.md](store/STORE_LISTING.md).
