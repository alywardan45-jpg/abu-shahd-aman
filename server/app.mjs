// Abu Shahd & Aman — API core. Works as Vercel serverless and local Node.
// Database: Postgres via DATABASE_URL (Neon/Supabase). No secrets in code.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleTts, HAMED_VOICE } from './tts.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ||
  'https://alywardan45-jpg.github.io,https://abu-shahd-aman.vercel.app,http://localhost:3000,http://127.0.0.1:3000')
  .split(',').map(s => s.trim()).filter(Boolean);

let pool = null;
export function setPool(p) { pool = p; } // tests inject pg-mem pool
async function db() {
  if (pool) return pool;
  if (!process.env.DATABASE_URL) throw Object.assign(new Error('DATABASE_URL not configured'), { status: 503 });
  const { Pool } = await import('pg');
  pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3,
    ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false } });
  return pool;
}
let schemaReady = null;
async function ensureSchema() {
  if (!schemaReady) schemaReady = (async () => { const p = await db(); await p.query(SCHEMA); })();
  return schemaReady;
}

// ---------- auth helpers ----------
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}
export function verifyPassword(pw, stored) {
  const [, salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const calc = crypto.scryptSync(pw, salt, 64);
  return crypto.timingSafeEqual(calc, Buffer.from(hash, 'hex'));
}
const secret = () => {
  if (!process.env.JWT_SECRET) throw Object.assign(new Error('JWT_SECRET not configured'), { status: 503 });
  return process.env.JWT_SECRET;
};
const b64u = b => Buffer.from(b).toString('base64url');
export function signToken(user) {
  const payload = { sub: user.id, role: user.role, trader_id: user.trader_id || null,
    jti: crypto.randomBytes(12).toString('hex'), exp: Math.floor(Date.now() / 1000) + 30 * 24 * 3600 };
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret()).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
function verifyToken(token) {
  const [head, body, sig] = String(token || '').split('.');
  if (!head || !body || !sig) return null;
  const expect = crypto.createHmac('sha256', secret()).update(`${head}.${body}`).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (payload.exp < Date.now() / 1000) return null;
  return payload;
}
const tokenHash = t => crypto.createHash('sha256').update(t).digest('hex');
async function issueSession(p, user) {
  const token = signToken(user);
  await p.query('INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1,$2, now() + interval \'30 days\')',
    [user.id, tokenHash(token)]);
  return token;
}
async function currentUser(req, p) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return null;
  const payload = verifyToken(m[1]);
  if (!payload) return null;
  const s = await p.query('SELECT id FROM sessions WHERE token_hash=$1 AND expires_at > now()', [tokenHash(m[1])]);
  if (!s.rows.length) return null;
  const u = await p.query('SELECT id,name,email,phone,role,trader_id FROM users WHERE id=$1', [payload.sub]);
  return u.rows[0] || null;
}

// ---------- http helpers ----------
function send(res, status, obj, origin) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  }
  res.end(JSON.stringify(obj));
}
async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 1_000_000) break; }
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}
function sendAudio(res, buffer, cacheState, origin) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('X-Voice-Name', HAMED_VOICE);
  res.setHeader('X-Cache', cacheState);
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Expose-Headers', 'X-Voice-Name, X-Cache');
  }
  res.end(buffer);
}
// Simple per-IP rate limit for the voice endpoint (60 requests/minute).
const ttsHits = new Map();
function ttsRateLimited(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
  const now = Date.now();
  const hits = (ttsHits.get(ip) || []).filter(t => now - t < 60_000);
  hits.push(now);
  ttsHits.set(ip, hits);
  return hits.length > 60;
}
const clean = (v, max = 300) => String(v ?? '').trim().slice(0, max);
const pubUser = u => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, trader_id: u.trader_id });

export async function handle(req, res) {
  const origin = req.headers.origin;
  const url = new URL(req.url, 'http://x');
  const route = url.pathname.replace(/^\/api/, '') || '/';
  const method = req.method;
  if (method === 'OPTIONS') return send(res, 204, {}, origin);
  // Abu Shahd's own voice (Hamed). Independent of the database and of any
  // other platform, so the assistant keeps speaking even if the DB is down.
  if (route === '/tts' && method === 'POST') {
    if (ttsRateLimited(req)) return send(res, 429, { error: 'طلبات صوت كتير، استني لحظة وجرّبي تاني' }, origin);
    const body = await readBody(req);
    return handleTts(body,
      (status, obj) => send(res, status, obj, origin),
      (buffer, cacheState) => sendAudio(res, buffer, cacheState, origin));
  }
  try {
    await ensureSchema();
    const p = await db();
    const body = ['POST', 'PATCH', 'PUT'].includes(method) ? await readBody(req) : {};
    const user = await currentUser(req, p).catch(() => null);
    const need = roles => {
      if (!user) throw Object.assign(new Error('سجّلي الدخول أولًا'), { status: 401 });
      if (roles && !roles.includes(user.role)) throw Object.assign(new Error('غير مسموح'), { status: 403 });
      return user;
    };
    const defaultTrader = async () => (await p.query("SELECT id FROM traders WHERE slug='abu-shahd-aman'")).rows[0]?.id || null;

    if (route === '/health' && method === 'GET')
      return send(res, 200, { ok: true, service: 'abu-shahd-aman-api', database: true }, origin);

    // One-time secure setup: creates/updates the first admin from env vars.
    if (route === '/setup' && method === 'POST') {
      if (!process.env.SETUP_SECRET || req.headers['x-setup-secret'] !== process.env.SETUP_SECRET)
        throw Object.assign(new Error('غير مسموح'), { status: 403 });
      const email = clean(process.env.ADMIN_EMAIL, 200).toLowerCase();
      const pw = process.env.ADMIN_PASSWORD || '';
      if (!email || pw.length < 8) throw Object.assign(new Error('ADMIN_EMAIL/ADMIN_PASSWORD غير مضبوطين'), { status: 400 });
      const tid = await defaultTrader();
      await p.query(`INSERT INTO users (trader_id,name,email,password_hash,role) VALUES ($1,'الإدارة',$2,$3,'admin')
        ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash, role='admin'`,
        [tid, email, hashPassword(pw)]);
      return send(res, 200, { ok: true, admin: email }, origin);
    }

    if (route === '/auth/register' && method === 'POST') {
      const name = clean(body.name, 120), email = clean(body.email, 200).toLowerCase(),
        phone = clean(body.phone, 40), pw = String(body.password || '');
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || pw.length < 8)
        throw Object.assign(new Error('الاسم وإيميل صحيح وكلمة سر 8 حروف على الأقل'), { status: 400 });
      const exists = await p.query('SELECT id FROM users WHERE email=$1', [email]);
      if (exists.rows.length) throw Object.assign(new Error('الإيميل مسجل قبل كده، سجّلي دخول'), { status: 409 });
      const tid = await defaultTrader();
      const r = await p.query('INSERT INTO users (trader_id,name,email,phone,password_hash) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [tid, name, email, phone, hashPassword(pw)]);
      const token = await issueSession(p, r.rows[0]);
      return send(res, 201, { token, user: pubUser(r.rows[0]) }, origin);
    }
    if (route === '/auth/login' && method === 'POST') {
      const email = clean(body.email, 200).toLowerCase(), pw = String(body.password || '');
      const r = await p.query('SELECT * FROM users WHERE email=$1', [email]);
      if (!r.rows.length || !verifyPassword(pw, r.rows[0].password_hash))
        throw Object.assign(new Error('الإيميل أو كلمة السر غلط'), { status: 401 });
      const token = await issueSession(p, r.rows[0]);
      return send(res, 200, { token, user: pubUser(r.rows[0]) }, origin);
    }
    if (route === '/auth/me' && method === 'GET') { need(); return send(res, 200, { user: pubUser(user) }, origin); }
    if (route === '/auth/logout' && method === 'POST') {
      const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
      if (m) await p.query('DELETE FROM sessions WHERE token_hash=$1', [tokenHash(m[1])]);
      return send(res, 200, { ok: true }, origin);
    }

    if (route === '/designs' && method === 'GET') {
      need();
      const r = await p.query('SELECT id,name,data,created_at,updated_at FROM designs WHERE user_id=$1 ORDER BY updated_at DESC', [user.id]);
      return send(res, 200, { designs: r.rows }, origin);
    }
    if (route === '/designs' && method === 'POST') {
      need();
      const r = await p.query('INSERT INTO designs (user_id,trader_id,name,data) VALUES ($1,$2,$3,$4) RETURNING id,name,data,created_at',
        [user.id, user.trader_id, clean(body.name, 120) || 'تصميمي', JSON.stringify(body.data || {})]);
      return send(res, 201, { design: r.rows[0] }, origin);
    }
    const designDel = /^\/designs\/(\d+)$/.exec(route);
    if (designDel && method === 'DELETE') {
      need();
      const r = await p.query('DELETE FROM designs WHERE id=$1 AND user_id=$2', [designDel[1], user.id]);
      if (!r.rowCount) throw Object.assign(new Error('التصميم مش موجود'), { status: 404 });
      return send(res, 200, { ok: true }, origin);
    }

    if (route === '/inquiries' && method === 'POST') {
      const name = clean(body.name, 120) || user?.name || '', phone = clean(body.phone, 40) || user?.phone || '';
      if (!name || !phone) throw Object.assign(new Error('الاسم ورقم التواصل مطلوبين'), { status: 400 });
      const tid = user?.trader_id || await defaultTrader();
      const r = await p.query('INSERT INTO inquiries (user_id,trader_id,name,phone,message,design) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,status,created_at',
        [user?.id || null, tid, name, phone, clean(body.message, 2000), JSON.stringify(body.design || {})]);
      return send(res, 201, { inquiry: r.rows[0] }, origin);
    }
    if (route === '/inquiries/mine' && method === 'GET') {
      need();
      const r = await p.query('SELECT id,name,phone,message,design,status,created_at FROM inquiries WHERE user_id=$1 ORDER BY created_at DESC', [user.id]);
      return send(res, 200, { inquiries: r.rows }, origin);
    }

    if (route === '/works' && method === 'GET') {
      const r = await p.query('SELECT id,title,description,image_url,category FROM works WHERE active=true ORDER BY created_at DESC');
      return send(res, 200, { works: r.rows }, origin);
    }

    // ---- trader / admin ----
    if (route === '/admin/inquiries' && method === 'GET') {
      need(['trader', 'admin']);
      const r = user.role === 'admin'
        ? await p.query('SELECT i.*, t.name AS trader_name FROM inquiries i LEFT JOIN traders t ON t.id=i.trader_id ORDER BY i.created_at DESC')
        : await p.query('SELECT * FROM inquiries WHERE trader_id=$1 ORDER BY created_at DESC', [user.trader_id]);
      return send(res, 200, { inquiries: r.rows }, origin);
    }
    const inqPatch = /^\/admin\/inquiries\/(\d+)$/.exec(route);
    if (inqPatch && method === 'PATCH') {
      need(['trader', 'admin']);
      const status = clean(body.status, 30);
      if (!['new', 'contacted', 'quoted', 'manufacturing', 'delivered', 'cancelled'].includes(status))
        throw Object.assign(new Error('حالة غير معروفة'), { status: 400 });
      const r = user.role === 'admin'
        ? await p.query('UPDATE inquiries SET status=$1, updated_at=now() WHERE id=$2 RETURNING id,status', [status, inqPatch[1]])
        : await p.query('UPDATE inquiries SET status=$1, updated_at=now() WHERE id=$2 AND trader_id=$3 RETURNING id,status', [status, inqPatch[1], user.trader_id]);
      if (!r.rows.length) throw Object.assign(new Error('الطلب مش موجود'), { status: 404 });
      return send(res, 200, { inquiry: r.rows[0] }, origin);
    }
    if (route === '/admin/works' && method === 'POST') {
      need(['trader', 'admin']);
      const title = clean(body.title, 160), image = clean(body.image_url, 600);
      if (!title || !image) throw Object.assign(new Error('العنوان ورابط الصورة مطلوبين'), { status: 400 });
      const r = await p.query('INSERT INTO works (trader_id,title,description,image_url,category) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [user.trader_id, title, clean(body.description, 600), image, clean(body.category, 60) || 'كلاسيك']);
      return send(res, 201, { work: r.rows[0] }, origin);
    }
    const workDel = /^\/admin\/works\/(\d+)$/.exec(route);
    if (workDel && method === 'DELETE') {
      need(['trader', 'admin']);
      const r = user.role === 'admin'
        ? await p.query('DELETE FROM works WHERE id=$1', [workDel[1]])
        : await p.query('DELETE FROM works WHERE id=$1 AND trader_id=$2', [workDel[1], user.trader_id]);
      if (!r.rowCount) throw Object.assign(new Error('العمل مش موجود'), { status: 404 });
      return send(res, 200, { ok: true }, origin);
    }
    if (route === '/admin/traders' && method === 'GET') {
      need(['admin']);
      const traders = (await p.query('SELECT id,slug,name,whatsapp,active FROM traders ORDER BY id')).rows;
      for (const t of traders) {
        t.inquiries = Number((await p.query('SELECT count(*) AS c FROM inquiries WHERE trader_id=$1', [t.id])).rows[0].c);
        t.users = Number((await p.query('SELECT count(*) AS c FROM users WHERE trader_id=$1', [t.id])).rows[0].c);
      }
      return send(res, 200, { traders }, origin);
    }
    if (route === '/admin/traders' && method === 'POST') {
      need(['admin']);
      const name = clean(body.name, 160), slug = clean(body.slug, 80).toLowerCase().replace(/[^a-z0-9-]/g, '-');
      if (!name || !slug) throw Object.assign(new Error('اسم التاجر والرابط المختصر مطلوبين'), { status: 400 });
      const r = await p.query('INSERT INTO traders (slug,name,whatsapp) VALUES ($1,$2,$3) RETURNING *',
        [slug, name, clean(body.whatsapp, 40)]);
      return send(res, 201, { trader: r.rows[0] }, origin);
    }

    throw Object.assign(new Error('المسار مش موجود'), { status: 404 });
  } catch (e) {
    return send(res, e.status || 500, { error: e.status ? e.message : 'حصلت مشكلة في السيرفر، جرّبي تاني' }, origin);
  }
}
export default handle;
