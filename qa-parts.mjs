import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const mod = await import('./worker/index.js');
const worker = mod.default;
const resetKvMemo = mod.resetKvMemo;

/* ---------------- KV وهمي ---------------- */
const store = new Map();
const KV = {
  async get(k, o) {
    const v = store.get(k);
    if (v === undefined) return null;
    if (o === 'json' || (o && o.type === 'json')) {
      try { return JSON.parse(v); } catch (e) { return null; }
    }
    return v;
  },
  async put(k, v) { store.set(k, String(v)); resetKvMemo(); },
  async delete(k) { store.delete(k); resetKvMemo(); },
  async list(o) {
    const pre = (o && o.prefix) || '';
    const keys = [...store.keys()].filter((k) => k.startsWith(pre)).map((name) => ({ name }));
    return { keys, list_complete: true };
  }
};

/* ---------------- ASSETS وهمي: بيخدم من الريبو ---------------- */
const ASSETS = {
  async fetch(req) {
    const u = new URL(typeof req === 'string' ? req : req.url);
    let p = decodeURIComponent(u.pathname);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('not found', { status: 404 });
    const buf = fs.readFileSync(f);
    const ext = path.extname(f);
    const types = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
    return new Response(buf, { status: 200, headers: { 'content-type': types[ext] || 'application/octet-stream' } });
  }
};

const SECRET = 'test-secret-123';
const env = {
  CATALOGUE_KV: KV,
  ASSETS,
  SESSION_SECRET: SECRET,
  SITE_ORIGIN: 'https://inshieldprotection.com',
  GITHUB_TOKEN: '',
  ADMIN_USER: 'admin'
};

/* ---------------- مستخدم مالك + كوكي جلسة ---------------- */
const UID = 'u0test';
await KV.put('admin:users', JSON.stringify({ version: 1, users: [{ id: UID, user: 'admin', hash: 'x', perms: ['*'], epoch: 0, owner: true }] }));

async function sign(secret, data) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data));
  return Buffer.from(sig).toString('base64url');
}
const exp = Math.floor(Date.now() / 1000) + 3600;
const cookie = 'inshield_admin=' + exp + '.' + UID + '.0.' + (await sign(SECRET, 'v3.' + exp + '.' + UID + '.0'));

const ctx = { waitUntil() {}, passThroughOnException() {} };
async function call(url, opts = {}) {
  const headers = Object.assign({ cookie, 'cf-connecting-ip': '1.2.3.4', 'x-inshield': '1' }, opts.headers || {});
  const req = new Request('https://inshieldprotection.com' + url, { method: opts.method || 'GET', headers, body: opts.body });
  const res = await worker.fetch(req, env, ctx);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) {}
  return { status: res.status, text, json };
}
const post = (url, body) => call(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });

const out = [];
function t(name, cond, extra) { out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); }

/* 1) الأقسام: مسودة منفصلة عن المنشور */
let r = await post('/api/admin/sections/save', { item: { titleAr: 'قسم تجريبي للاختبار', slug: 'test-section-qa', on: true, body: { textAr: 'نص تجريبي' } } });
t('sections/save ok', r.json && r.json.ok, r.json && r.json.error);
let liveSections = await KV.get('sections:v1');
t('live sections:v1 not written by save', !liveSections, liveSections ? 'LIVE CHANGED' : '');
let draftSections = await KV.get('sections:draft');
t('draft sections:draft written', !!draftSections);

r = await call('/api/admin/sections');
t('sections GET shows draft items', r.json && r.json.items.some((x) => x.slug === 'test-section-qa'), 'hasDraft=' + (r.json && r.json.hasDraft));
t('sections GET hasDraft true', r.json && r.json.hasDraft === true);

/* 2) معاينة: التوكن بيوري المسودة، والزائر العادي لأ */
const mint = await post('/api/admin/preview/mint', { part: 'sections', path: '/' });
t('preview mint ok', mint.json && mint.json.ok, mint.json && mint.json.error);
const pvUrl = mint.json && mint.json.url;
const token = pvUrl ? new URL(pvUrl).searchParams.get('pv') : '';
const pub = await call('/');
t('public home does NOT show draft section', !pub.text.includes('test-section-qa'));
const prev = await call('/?pv=' + encodeURIComponent(token));
t('preview home DOES show draft section', prev.text.includes('test-section-qa'), 'len=' + prev.text.length);

/* 3) نشر الأقسام */
r = await post('/api/admin/sections/publish', {});
t('sections/publish ok', r.json && r.json.ok, r.json && r.json.error);
liveSections = await KV.get('sections:v1');
t('live sections:v1 now written', !!liveSections);
t('draft cleared after publish', !(await KV.get('sections:draft')));
const pub2 = await call('/');
t('public home shows published section', pub2.text.includes('test-section-qa'));

/* 4) البانرات */
r = await post('/api/admin/banners/save', { item: { pos: 'above-footer', file: 'qa-test.png', link: '', scope: { type: 'all' }, on: true, title: 'QA' } });
t('banners/save ok', r.json && r.json.ok, r.json && r.json.error);
t('banners live untouched by save', !(await KV.get('banners:v1')));
t('banners draft written', !!(await KV.get('banners:draft')));
const bm = await post('/api/admin/preview/mint', { part: 'banners', path: '/' });
const btok = bm.json && bm.json.url ? new URL(bm.json.url).searchParams.get('pv') : '';
const bprev = await call('/?pv=' + encodeURIComponent(btok));
t('banner preview shows draft banner', bprev.text.includes('qa-test.png'));
const bpub = await call('/');
t('banner not public before publish', !bpub.text.includes('qa-test.png'));
r = await post('/api/admin/banners/publish', {});
t('banners/publish ok', r.json && r.json.ok, r.json && r.json.error);
const bpub2 = await call('/');
t('banner public after publish', bpub2.text.includes('qa-test.png'));

/* 5) السيو */
r = await post('/api/admin/seo/save', { doc: { pages: { '/': { title: 'عنوان تجريبي QA' } } } });
t('seo/save ok', r.json && r.json.ok, r.json && r.json.error);
t('seo live untouched by save', !(await KV.get('seo:v1')));
const spub = await call('/');
t('seo not applied before publish', !spub.text.includes('عنوان تجريبي QA'));
const sm = await post('/api/admin/preview/mint', { part: 'seo', path: '/' });
const stok = sm.json && sm.json.url ? new URL(sm.json.url).searchParams.get('pv') : '';
const sprev = await call('/?pv=' + encodeURIComponent(stok));
t('seo preview applies draft title', sprev.text.includes('عنوان تجريبي QA'));
r = await post('/api/admin/seo/publish', {});
t('seo/publish ok', r.json && r.json.ok, r.json && r.json.error);
const spub2 = await call('/');
t('seo applied after publish', spub2.text.includes('عنوان تجريبي QA'));

/* 6) معاينة الموقع كله */
await post('/api/admin/faq/draft', { items: [{ q: 'سؤال تجريبي QA؟', a: 'جواب' }] });
const am = await post('/api/admin/preview/mint', { part: 'all', path: '/' });
t('preview all mint ok', am.json && am.json.ok, am.json && am.json.error);
const atok = am.json && am.json.url ? new URL(am.json.url).searchParams.get('pv') : '';
const aprev = await call('/?pv=' + encodeURIComponent(atok));
t('preview all shows faq draft', aprev.text.includes('سؤال تجريبي QA'));
const apub = await call('/');
t('public does not show faq draft', !apub.text.includes('سؤال تجريبي QA'));

/* 7) parts */
r = await call('/api/admin/parts');
t('parts ok', r.json && r.json.ok);
const faqRow = r.json && r.json.parts ? r.json.parts.find((x) => x.id === 'faq') : null;
t('parts reports faq draft', faqRow && faqRow.hasDraft === true);

/* 8) الصفحة العامة سليمة */
const home = await call('/');
t('home 200', home.status === 200, 'status=' + home.status);

console.log(out.join('\n'));
console.log('\n' + out.filter((x) => x.startsWith('PASS')).length + ' passed, ' + out.filter((x) => x.startsWith('FAIL')).length + ' failed');
