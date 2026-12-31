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
