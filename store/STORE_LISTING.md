# حزمة التوزيع والمتاجر — Yousef Live Hub v2.4.1

هذا الملف فيه كل النصوص والبيانات الجاهزة للنشر على Google Play وApp Store وMicrosoft Store،
بالإضافة لقائمة الخطوات المتبقية اللي محتاجة حساب/جهاز من عندك.

## 1. البيانات الأساسية

| الحقل | القيمة |
| --- | --- |
| اسم التطبيق (العربي) | يوسف لايف هب |
| الاسم الكامل | يوسف لايف هب — Yousef Live Hub |
| الاسم المختصر (30 حرف) | Yousef Live Hub |
| App ID / Package | `com.yousefmagdy.livehub` |
| الإصدار | `2.4.1` (Android versionCode `7`، iOS build `7`) |
| التصنيف | Entertainment / Social |
| الموقع الرسمي | https://yousefmagdy51.github.io/yousef-live-hub/ |
| سياسة الخصوصية | https://yousefmagdy51.github.io/yousef-live-hub/privacy.html |
| شروط الاستخدام | https://yousefmagdy51.github.io/yousef-live-hub/terms.html |
| الدعم / التواصل | https://discord.gg/Z9b7CXcEC7 |
| لغة الواجهة | العربية (RTL) |
| السعر | مجاني (بدون إعلانات) |

## 2. الوصف القصير (حتى 80 حرف)

> كل قنواتك وحالة اللايف في مكان واحد — سريع، أنيق، وبدون إعلانات.

نسخة إنجليزية اختيارية:

> All your channels and live status in one fast, beautiful, ad-free app.

## 3. الوصف الكامل

**يوسف لايف هب** هو التطبيق اللي بيجمع كل قنواتك على المنصات المختلفة في مكان واحد،
وبيعرض حالة البث المباشر لحظة بلحظة — بواجهة عربية أنيقة وسريعة.

### أهم المميزات
- **كل القنوات في مكان واحد:** YouTube، Twitch، Kick، TikTok، Facebook، Instagram وغيرها.
- **قسم «لايف دلوقتي»:** القنوات اللي بتبث حاليًا بتظهر تلقائيًا في الأعلى مع شارة LIVE.
- **حالة لايف يدوية وتلقائية:** تقدر تشغّل/توقف حالة اللايف بنفسك، أو تتفعل الفحص التلقائي للمنصات المدعومة.
- **وضع فاتح وداكن:** اختر اللي يريحك، والتطبيق يفتكر اختيارك.
- **تنبيهات اللايف:** إشعارات محلية لما قناة تبدأ بث مباشر (بعد إذنك).
- **يعمل بدون إنترنت:** واجهة التطبيق وآخر بيانات القنوات متاحة أوفلاين.
- **صفحة هبوط عامة:** معاينة سريعة للقنوات قبل تسجيل الدخول.
- **لوحة تحكم للمسؤول:** إضافة وتعديل وحذف القنوات، والتحكم في حالة اللايف.
- **إحصائيات مجهولة:** زيارات وتثبيت وتسجيل دخول بدون أي بيانات شخصية إضافية.
- **تسجيل البطولات:** للمستخدمين المسجّلين فقط — انضم لسيرفر JOE على ديسكورد وسجّل اسمك و ID اللعبة ورقم الواتساب ليوصل تسجيلك لإدارة البطولة (بدون إرسال بريد حسابك).
- **بدون إعلانات:** تجربة نظيفة تمامًا.

### الخصوصية
بياناتك محمية بقواعد Firestore صارمة، ومفيش أي أدوات تتبع خارجية أو إعلانات.
بيانات تسجيل البطولات (الاسم و ID اللعبة ورقم الواتساب فقط، بدون بريد الحساب) بتتبعت فقط لما تختار التسجيل في البطولة، وبتوصل مباشرة لروم «بطولات» على ديسكورد.
تقدر تحذف حسابك في أي وقت من زر «حذف حسابي» داخل التطبيق.

### متابعتنا
- الموقع: https://yousefmagdy51.github.io/yousef-live-hub/
- الديسكورد: https://discord.gg/Z9b7CXcEC7

## 4. أصول المتجر (موجودة بالفعل)

- `store/play-icon-512.png` — أيقونة Google Play (512×512).
- `store/icon-1024.png` — أيقونة App Store / Microsoft Store (1024×1024 بدون شفافية).
- `store/feature-graphic-1024x500.png` — صورة Google Play المميزة (1024×500).
- `store/screenshots/android-phone-dark-landing.png` / `android-phone-light-landing.png` — 1080×2400.
- `store/screenshots/android-phone-dark-login.png` / `android-phone-light-login.png` — 1080×2400.
- `store/screenshots/ios-6.7-dark-*.png` / `ios-6.7-light-*.png` — 1290×2796 (iPhone 6.7").
- `store/screenshots/ios-ipad-13-dark-landing.png` / `ios-ipad-13-light-landing.png` — 2048×2732 (iPad 12.9").
- `store/screenshots/desktop-dark-landing.png` / `desktop-light-landing.png` — 1440×900 (Microsoft Store / README).

لتحديث الصور بعد أي تعديل في الواجهة:

```bash
npm run store:screenshots                 # يلتقط من الموقع المنشور (HTTPS)
STORE_URL=http://127.0.0.1:4173/ npm run store:screenshots   # أو من السيرفر المحلي
```

## 5. استبيان Data Safety (Google Play)

| السؤال | الإجابة |
| --- | --- |
| هل التطبيق يجمع بيانات؟ | نعم (بيانات الحساب + بيانات تسجيل البطولات الاختيارية) |
| البيانات المجمّعة | **إلزامية للحساب:** البريد الإلكتروني (Email) لإدارة الحساب والتسجيل، ومعرّف المستخدم (UID) لإدارة الحساب. إنشاء الحساب اختياري لأن التطبيق يمكن استخدامه كزائر للمعاينة فقط. **اختيارية (عند التسجيل في البطولات فقط):** الاسم (Name)، معرّف اللاعب/اللعبة (User IDs / Other info)، ورقم الواتساب (Phone number). |
| مشاركة البيانات مع أطراف ثالثة | **نعم، عند التسجيل في البطولات فقط:** بيانات التسجيل (الاسم، ID اللعبة، رقم الواتساب فقط — بدون بريد الحساب) تُرسَل مباشرة إلى Discord (Webhook روم «بطولات» في سيرفر JOE) لعرضها لإدارة البطولة والتواصل مع اللاعب. لا تُخزَّن في Firestore. Google Firebase مزوّد استضافة للمصادقة وقاعدة البيانات. |
| تفاعلات التطبيق | تُسجَّل أحداث مجهولة (زيارة / تثبيت / دخول) بدون معرّفات شخصية وتُستخدم فقط للإحصائيات الداخلية. تُصنَّف كـ App interactions → Analytics، غير مرتبطة بالهوية. |
| مشاركة البيانات الاختيارية | نعم (مع Discord) — راجع الصف السابق. |
| التشفير أثناء النقل | نعم (HTTPS). |
| حذف البيانات | نعم، من داخل التطبيق عبر «حذف حسابي» في الصفحة الرئيسية. |
| الإعلانات | لا. |
| التتبع عبر التطبيقات | لا. |

## 6. Apple App Privacy (ملخص)

- **Data Linked to You:** Email Address, User ID (لإدارة الحساب). الغرض: App Functionality.
- **اختياري (عند التسجيل في البطولات فقط):** Name, Phone Number (رقم الواتساب), Game ID / User ID — تُرسَل إلى Discord لعرض التسجيل لإدارة البطولة. الغرض: App Functionality. أضفها في App Privacy لو هتنشر الميزة في نسخة iOS المفعّل فيها تسجيل البطولات.
- **Data Not Linked to You:** Usage Data (أحداث مجهولة مجمّعة) — Analytics.
- **Tracking:** No (لا يوجد ATT مطلوب).
- **Privacy Policy URL:** https://yousefmagdy51.github.io/yousef-live-hub/privacy.html
- **Terms (EULA):** https://yousefmagdy51.github.io/yousef-live-hub/terms.html

## 7. خطوات النشر المتبقية (تحتاج حساب/جهاز من عندك)

### Android — Google Play
1. ثبّت Android Studio (يجيب معاه JDK) ثم:
   ```bash
   npm run cap:sync
   npm run cap:android
   ```
2. اعمل مفتاح توقيع للإصدار (تحفظه في مكان آمن ولا يُرفع للمستودع):
   ```bash
   keytool -genkey -v -keystore ylh-release.keystore -alias ylh -keyalg RSA -keysize 2048 -validity 10000
   ```
3. في Android Studio: Build → Generate Signed Bundle / APK → Android App Bundle (AAB) → اختر الـ keystore → release.
   أو من الطرفية بعد إعداد `keystore.properties`:
   ```bash
   cd android && ./gradlew bundleRelease
   ```
4. أنشئ تطبيق في Play Console (رسوم تسجيل 25$ مرة واحدة) وارفع الـ AAB، واستخدم النصوص والأصول من هذا الملف.

### iOS — App Store
1. على جهاز macOS + Xcode 16+ (مطلوب؛ لا يمكن البناء على Windows):
   ```bash
   npm run cap:sync
   npm run cap:ios
   ```
   (لو ظهر خطأ symlink بعد النسخ من Windows، `npm run cap:sync` على macOS يعيد إنشاءه تلقائيًا.)
2. في Xcode: اختر Team (Apple Developer Program 99$/سنة) ثم Product → Archive → Distribute App → App Store Connect.
3. املأ App Privacy ونصوص الوصف، وارفع لقطات `ios-6.7-*` و`ios-ipad-13-*`.

### Windows — Microsoft Store / التوزيع المباشر
- المثبّتات الحالية في GitHub Releases (NSIS + MSI) جاهزة للتوزيع المباشر.
- للقضاء على تحذير SmartScreen: اشترِ شهادة Code Signing EV/OV ووقّع بها `app.exe`/المثبّت (Tauri يدعم `certificateThumbprint` في `tauri.conf.json`).
- لو هتنشر على Microsoft Store: أنشئ حساب Partner Center (فردي مجاني أو 19$ لمرة واحدة) وارفع MSI/EXE أو حزمة MSIX.

### ملاحظات اختيارية
- **Google Sign-In داخل أغلفة الموبايل:** الإيميل/الباسورد يعمل مباشرة. لو عايز Google داخل WebView على Android/iOS، أضف `@capacitor-firebase/authentication` مع `google-services.json` و`GoogleService-Info.plist`.
- **إشعارات Push والتطبيق مقفول:** تحتاج Firebase Cloud Messaging + Cloud Function تراقب حالة اللايف. حاليًا التنبيهات محلية أثناء فتح التطبيق.
- **الفحص التلقائي للايف:** فعّله بإضافة أسرار `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` (و`KICK` لو مستخدم) و`YOUTUBE_API_KEY` مع تفعيل `YOUTUBE_AUTO_CHECK_ENABLED` في `live.yml`.
- **Admins:** أضف صلاحية الأدمن يدويًا من Firebase Console → Firestore → `admins/{uid}`.
- **بريد الدعم:** يُفضّل إضافة بريد دعم عام في Play Console/App Store بدل/جانب رابط الديسكورد.
