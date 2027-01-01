import fs from 'node:fs';
import path from 'node:path';
const ROOT = process.cwd();
const mod = await import('./worker/index.js');
const worker = mod.default;
const resetKvMemo = mod.resetKvMemo;

const store = new Map();
const KV = {
  async get(k, o) {
    const v = store.get(k);
    if (v === undefined) return null;
    if (o === 'json' || (o && o.type === 'json')) { try { return JSON.parse(v); } catch (e) { return null; } }
    return v;
  },
  async put(k, v) { store.set(k, String(v)); resetKvMemo(); },
  async delete(k) { store.delete(k); resetKvMemo(); },
  async list(o) { const pre = (o && o.prefix) || ''; return { keys: [...store.keys()].filter((k) => k.startsWith(pre)).map((name) => ({ name })), list_complete: true }; }
};
const ASSETS = {
  async fetch(req) {
    const u = new URL(typeof req === 'string' ? req : req.url);
    let p = decodeURIComponent(u.pathname);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('not found', { status: 404 });
    const ext = path.extname(f);
    const types = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
    return new Response(fs.readFileSync(f), { status: 200, headers: { 'content-type': types[ext] || 'application/octet-stream' } });
  }
};
const SECRET = 'test-secret-123';
const env = { CATALOGUE_KV: KV, ASSETS, SESSION_SECRET: SECRET, SITE_ORIGIN: 'https://inshieldprotection.com', GITHUB_TOKEN: '', ADMIN_USER: 'admin' };
const UID = 'u0test';
await KV.put('admin:users', JSON.stringify({ version: 1, users: [{ id: UID, user: 'admin', hash: 'x', perms: ['*'], epoch: 0, owner: true }] }));
async function sign(secret, data) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Buffer.from(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data))).toString('base64url');
}
const exp = Math.floor(Date.now() / 1000) + 3600;
const cookie = 'inshield_admin=' + exp + '.' + UID + '.0.' + (await sign(SECRET, 'v3.' + exp + '.' + UID + '.0'));
const ctx = { waitUntil() {}, passThroughOnException() {} };
async function call(url, opts = {}) {
  const headers = Object.assign({ cookie, 'cf-connecting-ip': '1.2.3.4', 'x-inshield': '1' }, opts.headers || {});
  const res = await worker.fetch(new Request('https://inshieldprotection.com' + url, { method: opts.method || 'GET', headers, body: opts.body }), env, ctx);
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (e) {}
  return { status: res.status, text, json };
}
const post = (u, b) => call(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) });
const out = [];
const t = (n, c, x) => out.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));

const j = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/' + f), 'utf8'));

/* كل جزء: نحط مسودة فيها علامة، ونتأكد إنها بتبان في المعاينة وبس */
const cases = [];

// slides → الرئيسية
{
  const doc = j('slides.json');
  const slides = JSON.parse(JSON.stringify(doc.slides));
  slides[0].arH = 'QA_SLIDE_MARK';
  cases.push({ part: 'slides', draftKey: 'slides:draft', draft: { slides: slides }, path: '/', mark: 'QA_SLIDE_MARK' });
}
// faq → الرئيسية
{
  const doc = j('faq.json');
  const items = JSON.parse(JSON.stringify(doc.items));
  items[0].q = 'QA_FAQ_MARK';
  cases.push({ part: 'faq', draftKey: 'faq:draft', draft: { items: items }, path: '/', mark: 'QA_FAQ_MARK' });
}
// gallery → /work
{
  const doc = j('gallery.json');
  const items = JSON.parse(JSON.stringify(doc.items));
  items[0].capAr = 'QA_GAL_MARK';
  cases.push({ part: 'gallery', draftKey: 'gallery:draft', draft: { items: items }, path: '/work', mark: 'QA_GAL_MARK', data: ['/assets/data/gallery.json'] });
}
// featured → /electric
{
  const cat = j('catalogue.json');
  const keys = (cat.featured || []).slice(0, 3);
  cases.push({ part: 'featured', draftKey: 'featured:draft', draft: { featured: keys, electric: [], title: { ar: 'QA_FEAT_MARK', en: 'QA' } }, path: '/electric', mark: 'QA_FEAT_MARK', data: ['/assets/data/catalogue.json'] });
}
// brands → /brands
{
  const cat = j('catalogue.json');
  const names = {};
  names[cat.brands[0].id] = { ar: 'QA_BRAND_MARK', name: 'QA' };
  cases.push({ part: 'brands', draftKey: 'brands:draft', draft: { names: names, order: cat.brands.map((b) => b.id), marks: {} }, path: '/brands', mark: 'QA_BRAND_MARK', data: ['/assets/data/catalogue.json'] });
}
// reviews → الرئيسية
{
  const cards = [{ name: 'QA_NAME_MARK', text: 'QA_REV_MARK', stars: 5, when: '2026' }];
  cases.push({ part: 'reviews', draftKey: 'reviews:draft', draft: { aggregate: { rating: 5, count: 1, listing: 'QA_LIST_MARK', readAt: '2026-12-31' }, cards: cards }, path: '/', mark: 'QA_LIST_MARK', data: ['/assets/data/reviews.json', '/assets/data/google-reviews.json'] });
}

for (const c of cases) {
  await KV.put(c.draftKey, JSON.stringify(c.draft));
  const mint = await post('/api/admin/preview/mint', { part: c.part, path: c.path });
  const tok = mint.json && mint.json.url ? new URL(mint.json.url).searchParams.get('pv') : '';
  const pvUrl = 'https://inshieldprotection.com' + c.path + '?pv=' + encodeURIComponent(tok);
  // الصفحة نفسها
  const prev = await call(c.path + '?pv=' + encodeURIComponent(tok));
  const htmlHas = prev.text.includes(c.mark);
  // وطلبات البيانات اللي الصفحة بتعملها بعد التحميل (بترحّل الـreferer)
  const dataUrls = c.data || [];
  let dataHas = false, dataInfo = '';
  for (const du of dataUrls) {
    const r = await call(du, { headers: { referer: pvUrl } });
    dataInfo += du + ':' + (r.text.includes(c.mark) ? 'yes' : 'no') + ' ';
    if (r.text.includes(c.mark)) dataHas = true;
  }
  t(c.part + ': preview shows draft', htmlHas || dataHas, 'html=' + htmlHas + ' data=' + dataInfo + 'status=' + prev.status);
  let pubHas = (await call(c.path)).text.includes(c.mark);
  for (const du of dataUrls) { if ((await call(du)).text.includes(c.mark)) pubHas = true; }
  t(c.part + ': public hides draft', !pubHas);
  await KV.delete(c.draftKey);
}

console.log(out.join('\n'));
console.log('\n' + out.filter((x) => x.startsWith('PASS')).length + ' passed, ' + out.filter((x) => x.startsWith('FAIL')).length + ' failed');
