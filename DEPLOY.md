# نشر منصة أبو شهد وأمان بقاعدة بيانات وحسابات حقيقية

الكود جاهز ومختبَر محليًا. النشر الفعلي محتاج حسابات صاحبة المشروع (Vercel + قاعدة بيانات مجانية) ويتعمل من المتصفح. مفيش أي مفاتيح في الكود؛ كل الأسرار في متغيرات بيئة Vercel.

## الملفات
- `index.html` + `assets/` — الفرونت (شغال على GitHub Pages زي ما هو، وعلى Vercel كمان)
- `assets/account.js` — الحسابات وتصميماتي والطلبات ولوحة التحكم الحقيقية
- `api/[...path].mjs` — مدخل Vercel Serverless
- `server/app.mjs` — الـAPI كله، `server/tts.mjs` — صوت أبو شهد (حامد) من سيرفر المنصة نفسها، `server/schema.sql` — السكيما (بتتنفذ تلقائيًا أول طلب)
- `server/local.mjs` — تشغيل محلي، `tests/api.test.mjs` — اختبار دورة كاملة (`npm test`)
- `package.json` — اعتماديات الإنتاج: `pg` + `msedge-tts` (صوت حامد المجاني) + `https-proxy-agent`

## خطوات النشر بالترتيب
1. ارفعي الملفات دي على ريبو `alywardan45-jpg/abu-shahd-aman` فرع `main`:
   `index.html`، `assets/account.js`، `api/[...path].mjs`، `server/app.mjs`،
   `server/schema.sql`، `server/local.mjs`، `package.json`، `vercel.json`، `.gitignore`
   (مجلد `node_modules` و`drive-works` ما يترفعوش).
2. افتحي https://vercel.com/dashboard بحسابها → **Add New → Project** →
   استوردي ريبو `abu-shahd-aman` → Framework Preset: **Other** → Deploy.
   اسم المشروع خليه `abu-shahd-aman` عشان اللينك يبقى
   `https://abu-shahd-aman.vercel.app` (الفرونت على GitHub Pages بيكلم الـAPI على العنوان ده من `assets/account.js`؛ لو الاسم اختلف عدّلي سطر `API` هناك).
3. من مشروع Vercel → **Storage → Create Database → Neon (Postgres)** → الخطة المجانية →
   وصّليها بالمشروع. Vercel هيضيف `DATABASE_URL` تلقائيًا في متغيرات البيئة.
   (بديل: Supabase مجاني، وانسخي Connection String الـpooler في `DATABASE_URL` يدويًا.)
4. من **Settings → Environment Variables** ضيفي:
   - `JWT_SECRET` — نص عشوائي طويل (32+ حرف) لتوقيع جلسات الدخول
   - `SETUP_SECRET` — نص عشوائي لمرة إنشاء الأدمن
   - `ADMIN_EMAIL` — إيميل الإدارة
   - `ADMIN_PASSWORD` — كلمة سر قوية للإدارة (8+ حروف)
   - `ALLOWED_ORIGINS` — `https://alywardan45-jpg.github.io,https://abu-shahd-aman.vercel.app`
   وبعدين **Deployments → Redeploy** عشان المتغيرات تتفعل.
5. إنشاء حساب الأدمن الأول بأمان (مرة واحدة): ابعتي طلب
   `POST https://abu-shahd-aman.vercel.app/api/setup` مع هيدر `x-setup-secret: <SETUP_SECRET>`
   (من المتصفح/أداة طلبات؛ السكيما بتتنفذ تلقائيًا وبيتعمل حساب الأدمن من `ADMIN_EMAIL/ADMIN_PASSWORD`).
   بعدها امسحي `SETUP_SECRET` و`ADMIN_PASSWORD` من متغيرات البيئة واعملي Redeploy.
6. تحقق لايف:
   - `GET https://abu-shahd-aman.vercel.app/api/health` يرجع `{"ok":true,...}`
   - افتحي المنصة → «حسابي» → اعملي حساب عميلة → احفظي تصميم من الاستوديو → ابعتي طلب.
   - سجّلي خروج وادخلي بحساب الأدمن → «لوحة التحكم» → الطلب ظاهر → غيّري حالته.

## السكيما
`traders` (معارض white-label) · `users` (customer/trader/admin، كلمة السر scrypt hashed) ·
`sessions` (جلسات قابلة للإلغاء عند الخروج) · `designs` (تصميمات العميل JSONB) ·
`inquiries` (طلبات/استفسارات بحالات new→contacted→quoted→manufacturing→delivered/cancelled) ·
`works` (أعمال يديرها التاجر/الأدمن).

## الـAPI
- `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me` · `POST /api/auth/logout`
- `GET/POST /api/designs` · `DELETE /api/designs/:id` (تصميمات العميل نفسه بس)
- `POST /api/inquiries` (بضيف أو بحساب) · `GET /api/inquiries/mine`
- `GET /api/works`
- أدمن/تاجر: `GET /api/admin/inquiries` · `PATCH /api/admin/inquiries/:id` (الحالة) ·
  `POST /api/admin/works` · `DELETE /api/admin/works/:id`
- أدمن بس: `GET/POST /api/admin/traders`
- `POST /api/setup` (بهيدر السر) · `GET /api/health`
- `POST /api/tts` — صوت حامد (`ar-SA-HamedNeural`) من سيرفر أبو شهد نفسه؛ المنصة منفصلة تمامًا ولا تنادي أي منصة تانية، ومفيش صوت بنت fallback أبدًا (الخطأ يرجع رسالة عربي والواجهة تسكت أو صوت راجل صريح من الجهاز)

من غير حساب: التصفح والمساعد والاستوديو شغالين، والحفظ المحلي على الجهاز احتياطي لو السيرفر مش متاح.
مفيش أسعار أو عملات معروضة في أي مكان.

## دخول التاجر (صاحب المعرض)
- اللينك المنفصل اللي يتبعت للتاجر: `https://alywardan45-jpg.github.io/abu-shahd-aman/trader.html`
  (غير لينك المنصة للعملاء). بيفتح على «دخول صاحب المعرض» بس.
- التفعيل أول مرة: الأدمن (صاحبة المنصة) تدخل لوحة التحكم → «اعملي كود تفعيل»
  جنب التاجر → الكود بيظهر مرة واحدة وصالح 7 أيام → تبعته للتاجر مع اللينك.
  التاجر يكتب رقمه المعروف (+216 58 134 959 أو +216 54 588 144 لأبو شهد)
  + الكود + كلمة سر هو يختارها (8 على الأقل، حروف وأرقام مع بعض).
  بعدها الدخول برقمه وكلمة سره بس، والكود بيتلغي بعد أول استخدام.
- الأدمن تقدر توقّف/تشغّل حساب أي تاجر من لوحة التحكم (الإيقاف بيلغي جلساته فورًا).
  التاجر يشوف طلبات وأعمال معرضه بس، والأدمن تشوف الكل.
- أمان: كلمات السر scrypt hashed، جلسات موقعة قابلة للإلغاء، حد محاولات دخول
  10 كل 10 دقائق، ورسائل خطأ عامة ما تكشفش الحساب موجود ولا لأ.

## تفعيل دخول جوجل (اختياري، مرة واحدة)
الكود جاهز (واجهة Google Identity Services + تحقق توكن في السيرفر) وبيشتغل
فور ما يتحط `GOOGLE_CLIENT_ID`؛ قبل كده الزرار ظاهر معطّل «هيتفعّل قريب».
1. افتحي https://console.cloud.google.com بحساب جوجل بتاعك → اعملي مشروع جديد
   (أو اختاري مشروع موجود) باسم Abu Shahd Aman.
2. APIs & Services → OAuth consent screen → External → اسم التطبيق
   «Abu Shahd & Aman» وإيميلك للدعم → Save.
3. APIs & Services → Credentials → Create Credentials → OAuth client ID →
   Application type: Web application.
4. Authorized JavaScript origins ضيفي:
   `https://alywardan45-jpg.github.io` و`https://abu-shahd-aman.vercel.app`
   (من غير مسار بعد الدومين).
5. انسخي الـClient ID (بينتهي بـ`.apps.googleusercontent.com`) وحطيه في
   Vercel → مشروع abu-shahd-aman → Settings → Environment Variables باسم
   `GOOGLE_CLIENT_ID` → Redeploy.
6. جرّبي من trader.html: زرار جوجل هيظهر شغال. أول مرة التاجر محتاج كود
   التفعيل من الأدمن برضه (يكتبه في خانة الكود قبل دوس جوجل)، وبعدها دخول
   جوجل على طول من غير كود.

## تفعيل باسورد الأدمن بنفسها (claim)
حساب الأدمن اتعمل أول مرة بباسورد مولّد محدش يعرفه. عشان صاحبة المنصة تبقى
هي الوحيدة المتحكمة، فيه صفحة تفعيل خاصة بيها:
`https://alywardan45-jpg.github.io/abu-shahd-aman/claim.html`

خطوات Vercel بالترتيب:
1. انشري الملفات: `claim.html` (جذر الريبو)، `server/app.mjs` و`server/schema.sql`
   (مجلد server)، و`tests/api.test.mjs` (اختياري). Vercel هيعمل deploy تلقائي.
2. Vercel → مشروع abu-shahd-aman → Settings → Environment Variables → ضيفي
   `ADMIN_CLAIM_CODE` = كود عشوائي طويل (20+ حرف) يتبعت لصاحبة المنصة لوحدها
   في رسالة خاصة، ومحدش تاني يعرفه. وبعدين Deployments → Redeploy.
3. صاحبة المنصة تفتح claim.html، تكتب الكود وكلمة سر هي تختارها
   (8 على الأقل، حروف وأرقام مع بعض) وتأكدها → «فعّلي حسابي».
   الكود بيتلغي بعد أول استخدام ناجح (بيتسجل مستخدم في قاعدة البيانات)،
   وكل جلسات الأدمن القديمة بتتلغي.
4. بعد التفعيل على طول: امسحي من Environment Variables كل من
   `ADMIN_CLAIM_CODE` و`SETUP_SECRET` و`ADMIN_PASSWORD` → Redeploy.
   بكده `/api/setup` و`/api/admin/claim` بيبقوا مقفولين عمليًا ومفيش طريق
   لتغيير باسورد الأدمن من بره.
5. بعدها الأدمن تدخل من المنصة → «حسابي» بإيميلها وكلمة سرها اللي اختارتها،
   وتشوف لوحة التحكم. كلمة السر متخزنة scrypt hashed ومش بتظهر في أي رد أو لوج.
