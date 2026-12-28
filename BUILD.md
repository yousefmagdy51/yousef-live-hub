# دليل الإعداد والنشر — BUILD.md

خطوات تشغيل ونشر **Yousef Live Hub** بتكلفة صفر جنيه على الخطط المجانية.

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
   - أضف دومين GitHub Pages الخاص بك: `USERNAME.github.io` (وكذلك `127.0.0.1` و`localhost` للاختبار المحلي).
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

بعد الدخول بحساب الأدمن، أضف القنوات التالية من لوحة التحكم بالقيم دي (تم التحقق من الروابط بـ `validateChannel`):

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

## 4. بيانات الخصوصية

[privacy.html](privacy.html) مضبوطة حاليًا على:
- اسم المسؤول: **يوسف**
- وسيلة التواصل: **سيرفر الديسكورد الرسمي** `https://discord.gg/Z9b7CXcEC7` (بدل نشر بريد شخصي).

ده مقصود لحماية البريد الشخصي لصاحب المشروع من الظهور العلني. لو حبيت تضيف بريدًا مخصصًا للدعم مستقبلًا (Gmail منفصل مثلًا)، استبدل به أو أضفه بجانب رابط الديسكورد في `privacy.html`.

## 5. الرفع والنشر على GitHub Pages

1. ارفع محتويات مجلد `yousef-live-hub` إلى مستودع GitHub على الفرع `main`.
2. افتح **Settings → Pages**:
   - Source: `Deploy from a branch`
   - Branch: `main` / `/ (root)`
3. انتظر بضع دقائق حتى يصبح الموقع متاحًا على `https://USERNAME.github.io/REPO/`.
4. تأكد من وجود ملف `.nojekyll` في الجذر (موجود بالفعل).

## 6. إعداد GitHub Secrets للفحص التلقائي

من **Settings → Secrets and variables → Actions → New repository secret**، أضف الأسرار التالية:

| الاسم | الوصف | مطلوب؟ |
| --- | --- | --- |
| `FIREBASE_PROJECT_ID` | معرّف مشروع Firebase (`projectId`) | نعم |
| `FIREBASE_API_KEY` | مفتاح Web API الخاص بـ Firebase (`apiKey`) | نعم |
| `TWITCH_CLIENT_ID` | Client ID من Twitch Developer Console | لفحص Twitch |
| `TWITCH_CLIENT_SECRET` | Client Secret من Twitch Developer Console | لفحص Twitch |
| `YOUTUBE_API_KEY` | مفتاح YouTube Data API v3 | غير مستخدم حاليًا (YouTube يدوي افتراضيًا)؛ أضفه إلى `live.yml` فقط بعد قرار 15.1 |

## 7. اختبار الفحص التلقائي يدويًا

1. افتح تبويب **Actions** في المستودع.
2. اختر **Check Live Status**.
3. اضغط **Run workflow** للتأكد من نجاح الاختبارات وتحديث `live.json` بدون أخطاء.

## 8. الاختبار المحلي

```bash
npm install
npm test
npm run test:e2e
```
