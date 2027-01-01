import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const ROOT = process.cwd();
const mod = await import('./worker/index.js');
const worker = mod.default;
const resetKvMemo = mod.resetKvMemo;
const { panelPage } = await import('./worker/ui.js');

/* مخزن وهمي + بيانات البداية من الريبو */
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
    const types = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
    return new Response(fs.readFileSync(f), { status: 200, headers: { 'content-type': types[ext] || 'application/octet-stream' } });
  }
};
const SECRET = 'harness-secret';
const env = { CATALOGUE_KV: KV, ASSETS, SESSION_SECRET: SECRET, SITE_ORIGIN: 'http://127.0.0.1:8099', GITHUB_TOKEN: '', ADMIN_USER: 'admin' };
const UID = 'u0test';
await KV.put('admin:users', JSON.stringify({ version: 1, users: [{ id: UID, user: 'admin', hash: 'x', perms: ['*'], epoch: 0, owner: true }] }));
async function sign(secret, data) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Buffer.from(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data))).toString('base64url');
}
const exp = Math.floor(Date.now() / 1000) + 7200;
const COOKIE = 'inshield_admin=' + exp + '.' + UID + '.0.' + (await sign(SECRET, 'v3.' + exp + '.' + UID + '.0'));

/* بيانات تجريبية: مسودة على الأقسام والسيو، ومسودة أسئلة، عشان الحالة تبان */
await KV.put('sections:draft', JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items: [{ id: 's1', slug: 'hospital-screens', titleAr: 'شاشات المستشفيات', titleEn: 'Hospital screens', order: 1, on: true, wa: true, showPrice: true, items: [], body: { textAr: 'حماية شاشات الأجهزة الطبية من الخدش.', textEn: '', images: [] }, at: new Date().toISOString() }] }));
await KV.put('seo:draft', JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), pages: { '/': { title: 'حماية داخلية للعربيات بالقص الإلكتروني — إن شيلد', desc: 'كيتات حماية داخلية لكل موديل، شحن لكل المحافظات، وتركيب عند البيت.' } }, redirects: {}, track: {}, robots: '' }));
await KV.put('faq:draft', JSON.stringify({ items: [{ id: 'faq-1', q: 'فيه أسعار على الموقع؟', a: 'مفيش. اختار الكيت وابعتلنا على واتساب.' }], updatedAt: new Date().toISOString() }));

await KV.put('draft:v1', JSON.stringify({ models: [{ id:'mtest1', handle:'testbrand-testmodel-2020-2024-interior-protection-kit', brandId:'testbrand', brandName:'TestBrand', brandAr:'تيست', name:'Test Model', ar:'موديل تجريبي', yearFrom:2020, yearTo:2024, trims:[], file:'admin-test.webp', createdAt:new Date().toISOString() }], updatedAt: new Date().toISOString() }));

const ctx = { waitUntil() {}, passThroughOnException() {} };
const server = http.createServer(async (req, res) => {
  const host = 'https://inshieldprotection.com';
  const url = host + req.url;
  if (req.url === '/__bust') { resetKvMemo(); res.writeHead(200,{'content-type':'text/plain'}); return res.end('busted'); }
  if (req.url === '/__dump') {
    const H = 'testbrand-testmodel-2020-2024-interior-protection-kit';
    const hits = [...store.entries()].filter(([k,v]) => String(v).includes(H)).map(([k,v]) => k + ' len=' + String(v).length);
    res.writeHead(200, {'content-type':'application/json'});
    return res.end(JSON.stringify({hits, keys: [...store.keys()]}));
  }
  if (req.url === '/admin' || req.url === '/admin/') {
    const html = panelPage();
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(html);
  }
  const headers = Object.assign({}, req.headers, { cookie: COOKIE, 'x-inshield': '1', 'cf-connecting-ip': '1.2.3.4' });
  delete headers.host;
  let body = null;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    body = await new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(Buffer.concat(c))); });
  }
  const r = await worker.fetch(new Request(url, { method: req.method, headers, body: body && body.length ? body : undefined }), env, ctx);
  const buf = Buffer.from(await r.arrayBuffer());
  const h = {};
  r.headers.forEach((v, k) => { if (k !== 'content-encoding' && k !== 'content-length') h[k] = v; });
  res.writeHead(r.status, h);
  res.end(buf);
});
server.listen(8099, () => console.log('harness on http://127.0.0.1:8099/admin'));
