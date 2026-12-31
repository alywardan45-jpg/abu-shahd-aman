/* Abu Shahd & Aman — real accounts, server designs/inquiries, real admin panel.
   API base: same-origin /api on Vercel/localhost; from GitHub Pages it calls the
   Vercel deployment. Change the vercel URL below if the project name differs. */
(function () {
  const API = /github\.io$/.test(location.hostname)
    ? 'https://abu-shahd-aman.vercel.app/api' : '/api';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let token = localStorage.getItem('abu-token') || '';
  let me = JSON.parse(localStorage.getItem('abu-user') || 'null');
  const STATUS = { new: 'جديد 🆕', contacted: 'تم التواصل 📞', quoted: 'اتعرض السعر 💬', manufacturing: 'في التصنيع 🛠️', delivered: 'تم التسليم ✅', cancelled: 'ملغي ❌' };

  async function api(path, opts = {}) {
    const r = await fetch(API + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(opts.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'السيرفر مش متاح دلوقتي');
    return j;
  }
  window.abuApi = api;

  /* ---- account section ---- */
  const sec = document.createElement('section');
  sec.className = 'panel'; sec.id = 'account';
  document.getElementById('saved').before(sec);
  const navBtn = document.createElement('button');
  navBtn.id = 'accountBtn';
  navBtn.onclick = () => sec.scrollIntoView();
  document.querySelector('header div:last-child').appendChild(navBtn);

  function renderAccount(msg = '') {
    navBtn.textContent = me ? '👤 ' + me.name : '👤 حسابي';
    if (me) {
      sec.innerHTML = `<h2>👤 حسابي</h2><p>أهلًا ${esc(me.name)} 🌷 (${esc(me.email)})${me.role !== 'customer' ? ' — ' + (me.role === 'admin' ? 'إدارة المنصة 👑' : 'حساب تاجر 🛋️') : ''}</p>
      <p class="note">تصميماتك وطلباتك محفوظة على حسابك وتقدري تفتحيها من أي جهاز.</p>
      <button class="ghost" onclick="abuLogout()">تسجيل الخروج</button> <span class="note">${esc(msg)}</span>`;
    } else {
      sec.innerHTML = `<h2>👤 حسابي</h2>
      <p>اعملي حساب عشان تصميماتك وطلباتك تتحفظ على المنصة وتفتحيها من أي جهاز. التصفح والمساعد والاستوديو شغالين من غير حساب عادي.</p>
      <div class="controls"><input id="accName" placeholder="اسمك"><input id="accEmail" placeholder="الإيميل" type="email">
      <input id="accPhone" placeholder="رقم التواصل"><input id="accPass" placeholder="كلمة السر (8 حروف على الأقل)" type="password"></div>
      <div class="controls"><button onclick="abuRegister()">إنشاء حساب</button>
      <button class="ghost" onclick="abuLogin()">تسجيل الدخول</button> <span class="note" id="accMsg">${esc(msg)}</span></div>`;
    }
  }
  const accVal = id => document.getElementById(id)?.value.trim() || '';
  function setSession(j) { token = j.token; me = j.user; localStorage.setItem('abu-token', token); localStorage.setItem('abu-user', JSON.stringify(me)); renderAccount(); refreshServerData(); }
  window.abuRegister = async () => { try { setSession(await api('/auth/register', { method: 'POST', body: JSON.stringify({ name: accVal('accName'), email: accVal('accEmail'), phone: accVal('accPhone'), password: accVal('accPass') }) })); say('أهلًا بيكي في أبو شهد وأمان 🌷 حسابك اتعمل وتصميماتك هتتحفظ عليه.','success'); } catch (e) { renderAccount(e.message); } };
  window.abuLogin = async () => { try { setSession(await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: accVal('accEmail'), password: accVal('accPass') }) })); say('نورتي تاني يا ' + me.name + ' 🌷','welcome'); } catch (e) { renderAccount(e.message); } };
  window.abuLogout = async () => { try { await api('/auth/logout', { method: 'POST', body: '{}' }); } catch (e) {} token = ''; me = null; localStorage.removeItem('abu-token'); localStorage.removeItem('abu-user'); renderAccount(); renderSaved(); renderRequests(); };

  /* ---- server designs (local fallback kept) ---- */
  const origSave = window.saveDesign, origRenderSaved = window.renderSaved;
  window.saveDesign = async function () {
    origSave();
    if (!me) return;
    try {
      await api('/designs', { method: 'POST', body: JSON.stringify({ name: 'تصميم ' + new Date().toLocaleDateString('ar-EG'), data: { design: { ...design }, pieces } }) });
      renderSaved();
    } catch (e) { /* local copy already saved */ }
  };
  window.renderSaved = async function () {
    origRenderSaved();
    if (!me) return;
    try {
      const { designs } = await api('/designs');
      if (!designs.length) return;
      const el = document.getElementById('savedList');
      el.innerHTML = '<h3>☁️ محفوظة على حسابك</h3>' + designs.map(d => {
        const ds = d.data.design || {};
        return `<div class="saveditem"><span style="width:34px;height:34px;border-radius:50%;background:${esc(ds.color || '#ccc')};border:3px solid #fff"></span>
        <b>${esc(d.name)}</b><span>${ds.seats || ''} مقاعد · ${new Date(d.created_at).toLocaleString('ar-EG')}</span>
        <button onclick='abuLoadServerDesign(${JSON.stringify(d.data).replace(/'/g, '&#39;')})'>افتحيه في الاستوديو 🎨</button>
        <button class="ghost" onclick="abuDeleteServerDesign(${d.id})">احذفي</button></div>`;
      }).join('') + '<h3>💾 على هذا الجهاز</h3>' + el.innerHTML;
    } catch (e) { /* offline: local list stays */ }
  };
  window.abuLoadServerDesign = function (data) {
    if (data.design) Object.assign(design, data.design);
    if (data.pieces) pieces = data.pieces;
    draw2d(); apply3d(); showTab('d3');
    document.getElementById('studio').scrollIntoView();
    say('فتحت تصميمك من حسابك 🎨 كملي تعديله براحتك.', 'welcome');
  };
  window.abuDeleteServerDesign = async id => { try { await api('/designs/' + id, { method: 'DELETE' }); renderSaved(); } catch (e) { alert(e.message); } };

  /* ---- inquiries to server (local fallback kept) ---- */
  const origSend = window.sendDesign, origRenderReq = window.renderRequests;
  window.sendDesign = async function () {
    const name = document.getElementById('custName').value.trim(), phone = document.getElementById('custPhone').value.trim(), notes = document.getElementById('custNotes').value.trim();
    origSend();
    if (!name || !phone) return;
    try {
      await api('/inquiries', { method: 'POST', body: JSON.stringify({ name, phone, message: notes, design: { ...design, pieces: pieces.length } }) });
      document.getElementById('sendResult').innerHTML += '<p class="note">واتسجل طلبك على المنصة عند المعرض ✅</p>';
      renderRequests();
    } catch (e) {
      document.getElementById('sendResult').innerHTML += '<p class="note">الطلب محفوظ على جهازك، وابعتيه واتساب عشان يوصل المعرض فورًا 💬</p>';
    }
  };
  window.renderRequests = async function () {
    origRenderReq();
    if (!me) return;
    try {
      const { inquiries } = await api('/inquiries/mine');
      if (!inquiries.length) return;
      document.getElementById('myRequests').innerHTML = '<h3>☁️ طلباتي على المنصة</h3>' +
        inquiries.map(r => `<p>🛋️ <b>${esc(r.name)}</b> — ${STATUS[r.status] || esc(r.status)} — ${new Date(r.created_at).toLocaleString('ar-EG')}${r.message ? ' — ' + esc(r.message) : ''}</p>`).join('');
    } catch (e) { /* offline */ }
  };

  /* ---- real admin / trader panel ---- */
  window.toggleAdmin = async function () {
    const a = document.getElementById('admin');
    const show = a.style.display === 'none';
    a.style.display = show ? 'block' : 'none';
    if (!show) return;
    a.scrollIntoView();
    if (!me || me.role === 'customer') {
      a.innerHTML = `<h2>👑 لوحة التحكم</h2><p>اللوحة دي للإدارة والتجار بس. سجّلي الدخول بحساب الإدارة أو التاجر من قسم «حسابي» عشان تشوفي الطلبات وتديري الأعمال.</p>
      <button onclick="document.getElementById('account').scrollIntoView()">روحي لحسابي 👤</button>`;
      return;
    }
    a.innerHTML = '<h2>👑 لوحة التحكم</h2><p>بنحمّل الطلبات…</p>';
    try {
      const { inquiries } = await api('/admin/inquiries');
      let tradersHtml = '';
      if (me.role === 'admin') {
        const { traders } = await api('/admin/traders');
        const { users: staffUsers } = await api('/admin/users');
        tradersHtml = `<h3>🏪 التجار (كل تاجر منصته لوحده، وإنتي المتحكمة)</h3><table><tr><th>التاجر</th><th>الرابط المختصر</th><th>طلبات</th><th>مستخدمين</th><th>دخول التاجر</th></tr>` +
          traders.map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.slug)}</td><td>${t.inquiries}</td><td>${t.users}</td>
            <td><button class="ghost" onclick="abuTraderInvite(${t.id})">${t.has_invite ? 'كود تفعيل جديد 🔑' : 'اعملي كود تفعيل 🔑'}</button></td></tr>`).join('') + `</table>
          <p class="note">لينك دخول التاجر اللي تبعتيه له: <b>${location.origin}${location.pathname.replace(/[^/]*$/, '')}trader.html</b> — ومعاه كود التفعيل، وهو يختار كلمة سره بنفسه أول مرة.</p>
          <h3>🔐 حسابات التجار</h3>` +
          (staffUsers.filter(u => u.role === 'trader').map(u => `<p>🛋️ ${esc(u.name)} (${esc(u.phone || u.email || '')}) — ${u.active === false ? 'موقوف ⛔' : 'شغال ✅'}
            <button class="ghost" onclick="abuSetTraderActive(${u.id},${u.active === false})">${u.active === false ? 'شغّليه' : 'وقّفيه'}</button></p>`).join('') || '<p class="note">لا يوجد حساب تاجر متفعل بعد.</p>') + `
          <div class="controls"><input id="newTraderName" placeholder="اسم معرض جديد"><input id="newTraderSlug" placeholder="رابط مختصر بالإنجليزي">
          <button onclick="abuAddTrader()">إضافة تاجر</button></div>`;
      }
      a.innerHTML = `<h2>👑 لوحة التحكم — ${me.role === 'admin' ? 'كل التجار' : 'معرضي'}</h2>
      ${tradersHtml}
      <h3>📩 طلبات التصميم الواردة (${inquiries.length})</h3>
      ${inquiries.length ? inquiries.map(r => `<div class="saveditem"><span>🛋️ <b>${esc(r.name)}</b> (${esc(r.phone)})${r.trader_name ? ' · ' + esc(r.trader_name) : ''} — ${new Date(r.created_at).toLocaleString('ar-EG')}${r.message ? ' — ' + esc(r.message) : ''}<br>
        <small>${esc(JSON.stringify(r.design || {}))}</small></span>
        <select onchange="abuSetStatus(${r.id},this.value)">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${r.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`).join('')
        : '<p class="note">لا توجد طلبات بعد.</p>'}
      <h3>📸 إدارة أعمال المعرض</h3>
      <div class="controls"><input id="workTitle" placeholder="عنوان العمل"><input id="workImg" placeholder="رابط الصورة" style="flex:1;min-width:180px">
      <input id="workCat" placeholder="التصنيف (كلاسيك)"><button onclick="abuAddWork()">إضافة عمل</button></div>
      <p class="note">الأسعار معطّلة تمامًا حاليًا، وتتفعّل فقط بعد اعتماد الدولة والعملة والأسعار الرسمية من الإدارة.</p>`;
    } catch (e) {
      a.innerHTML = '<h2>👑 لوحة التحكم</h2><p class="note">مش قادر أوصل للسيرفر دلوقتي: ' + esc(e.message) + '</p>';
    }
  };
  window.abuSetStatus = async (id, status) => { try { await api('/admin/inquiries/' + id, { method: 'PATCH', body: JSON.stringify({ status }) }); } catch (e) { alert(e.message); } };
  window.abuAddWork = async () => {
    try { await api('/admin/works', { method: 'POST', body: JSON.stringify({ title: accVal('workTitle'), image_url: accVal('workImg'), category: accVal('workCat') || 'كلاسيك' }) }); alert('اتضاف العمل ✅'); }
    catch (e) { alert(e.message); }
  };
  window.abuTraderInvite = async id => {
    try {
      const j = await api('/admin/traders/' + id + '/invite', { method: 'POST', body: '{}' });
      prompt('كود تفعيل التاجر (بيظهر مرة واحدة، صالح 7 أيام). ابعتيه له مع لينك trader.html:', j.invite_code);
      toggleAdmin(); toggleAdmin();
    } catch (e) { alert(e.message); }
  };
  window.abuSetTraderActive = async (id, active) => {
    try { await api('/admin/users/' + id, { method: 'PATCH', body: JSON.stringify({ active }) }); toggleAdmin(); toggleAdmin(); }
    catch (e) { alert(e.message); }
  };
  window.abuAddTrader = async () => {
    try { await api('/admin/traders', { method: 'POST', body: JSON.stringify({ name: accVal('newTraderName'), slug: accVal('newTraderSlug') }) }); toggleAdmin(); toggleAdmin(); }
    catch (e) { alert(e.message); }
  };

  function refreshServerData() { renderSaved(); renderRequests(); }
  renderAccount();
  if (token) api('/auth/me').then(j => { me = j.user; renderAccount(); refreshServerData(); })
    .catch(() => { token = ''; me = null; localStorage.removeItem('abu-token'); localStorage.removeItem('abu-user'); renderAccount(); });
})();
