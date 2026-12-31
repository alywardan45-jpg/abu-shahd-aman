// Full-cycle API test against an in-memory Postgres (pg-mem).
process.env.JWT_SECRET = 'test-secret-not-for-production';
process.env.SETUP_SECRET = 'setup-test';
process.env.ADMIN_EMAIL = 'admin@example.com';
process.env.ADMIN_PASSWORD = 'admin-pass-123';
import { newDb } from 'pg-mem';
import http from 'node:http';
import { handle, setPool } from '../server/app.mjs';

const mem = newDb();
const { Pool } = mem.adapters.createPg();
const pool = new Pool();
setPool(pool);
const server = http.createServer(handle);
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}/api`;
let pass = 0;
const ok = (cond, name) => { if (!cond) { console.error('FAIL:', name); process.exit(1); } console.log('✓', name); pass++; };
async function call(method, path, body, token, headers = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Origin: 'https://alywardan45-jpg.github.io', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, cors: res.headers.get('access-control-allow-origin'), json: await res.json().catch(() => ({})) };
}

let r = await call('GET', '/health'); ok(r.status === 200 && r.json.ok, 'health');
ok(r.cors === 'https://alywardan45-jpg.github.io', 'CORS for platform origin');
r = await call('POST', '/tts', { text: '' }); ok(r.status === 400, 'tts rejects empty text');
r = await call('POST', '/tts', { text: 'x'.repeat(1501) }); ok(r.status === 400, 'tts rejects over-long text');
r = await call('POST', '/tts', { text: 'أهلًا', voice: 'sarah' }); ok(r.status === 400, 'tts only speaks in Hamed voice, never a female voice');
r = await call('POST', '/setup', {}, null, { 'x-setup-secret': 'wrong' }); ok(r.status === 403, 'setup rejects wrong secret');
r = await call('POST', '/setup', {}, null, { 'x-setup-secret': 'setup-test' }); ok(r.status === 200, 'setup creates admin');

r = await call('POST', '/auth/register', { name: 'عميلة أولى', email: 'a@example.com', phone: '0100', password: 'secret-123' });
ok(r.status === 201 && r.json.token && r.json.user.role === 'customer', 'customer registers');
const tokenA = r.json.token;
r = await call('POST', '/auth/register', { name: 'x', email: 'a@example.com', password: 'secret-123' });
ok(r.status === 409, 'duplicate email rejected');
r = await call('POST', '/auth/login', { email: 'a@example.com', password: 'wrong-pass' });
ok(r.status === 401, 'wrong password rejected');
r = await call('POST', '/auth/login', { email: 'a@example.com', password: 'secret-123' });
ok(r.status === 200 && r.json.token, 'customer logs in');

const raw = await pool.query("SELECT password_hash FROM users WHERE email='a@example.com'");
ok(raw.rows[0].password_hash.startsWith('scrypt:') && !raw.rows[0].password_hash.includes('secret-123'), 'password stored hashed (scrypt), never plain');

r = await call('POST', '/designs', { name: 'صالوني البيج', data: { design: { color: '#e8d5b5', seats: 5 }, pieces: [] } }, tokenA);
ok(r.status === 201 && r.json.design.id, 'customer saves design to server');
const designId = r.json.design.id;
r = await call('GET', '/designs', null, tokenA);
ok(r.json.designs.length === 1 && r.json.designs[0].name === 'صالوني البيج', 'customer lists own designs');

r = await call('POST', '/auth/register', { name: 'عميلة تانية', email: 'b@example.com', password: 'secret-456' });
const tokenB = r.json.token;
r = await call('GET', '/designs', null, tokenB);
ok(r.json.designs.length === 0, 'other customer sees none of A designs');
r = await call('DELETE', '/designs/' + designId, null, tokenB);
ok(r.status === 404, 'other customer cannot delete A design');
r = await call('GET', '/admin/inquiries', null, tokenA);
ok(r.status === 403, 'customer blocked from admin');

r = await call('POST', '/inquiries', { name: 'عميلة أولى', phone: '0100', message: 'عايزة عرض سعر', design: { seats: 5 } }, tokenA);
ok(r.status === 201 && r.json.inquiry.status === 'new', 'customer sends inquiry/order to server');
const inqId = r.json.inquiry.id;
r = await call('GET', '/inquiries/mine', null, tokenA);
ok(r.json.inquiries.length === 1, 'customer tracks own inquiry');

r = await call('POST', '/auth/login', { email: 'admin@example.com', password: 'admin-pass-123' });
ok(r.status === 200 && r.json.user.role === 'admin', 'admin logs in');
const admin = r.json.token;
r = await call('GET', '/admin/inquiries', null, admin);
ok(r.json.inquiries.length === 1 && r.json.inquiries[0].name === 'عميلة أولى', 'admin sees the inquiry');
r = await call('PATCH', '/admin/inquiries/' + inqId, { status: 'contacted' }, admin);
ok(r.status === 200 && r.json.inquiry.status === 'contacted', 'admin changes inquiry status');
r = await call('POST', '/admin/works', { title: 'صالون كلاسيك مدهّب', image_url: 'assets/works/classic-sofa.jpg', category: 'كلاسيك' }, admin);
ok(r.status === 201, 'admin adds a work');
r = await call('GET', '/works');
ok(r.json.works.length === 1, 'public works list');
r = await call('POST', '/admin/traders', { name: 'معرض النور', slug: 'al-noor' }, admin);
ok(r.status === 201, 'admin creates trader (white-label)');
r = await call('GET', '/admin/traders', null, admin);
ok(r.json.traders.length === 2, 'admin lists traders with counts');

r = await call('POST', '/auth/logout', {}, tokenA);
ok(r.status === 200, 'logout');
r = await call('GET', '/designs', null, tokenA);
ok(r.status === 401, 'token revoked after logout');

console.log(`\nALL ${pass} CHECKS PASSED`);
server.close(); await pool.end();
