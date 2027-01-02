#!/usr/bin/env node
// Prerender every page of the sitemap to static HTML in the assets directory.
//
// Why: the site runs on the Workers Free plan, where a request gets 10 ms of CPU.
// Rendering a page in the worker costs more than that on a cold cache, so Cloudflare
// killed roughly one request in ten with "error code: 1102". A page that is already
// HTML on disk costs no worker CPU at all: the assets layer serves it.
//
//   node tools/prerender.mjs dist        write dist/<path>/index.html for every page
//
// The render is the worker's own fetch handler, imported here and called with a

/* مسارات صفحات السيو: بتتقرا من ملف البيانات نفسه عشان تفضل متزامنة معاه. */
const SEO_ROUTES = (() => {
  try {
    const doc = JSON.parse(fs.readFileSync('assets/data/seo-pages.json', 'utf8'));
    return new Set(Object.keys(doc));
  } catch (e) { return new Set(); }
})();
// stubbed env whose KV reads come from assets/data — the same files the deploy seeds
// KV from, so the HTML matches what the live worker would have produced.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { applyTextsHtml } from '../worker/texts.js';
import { applyPageBlocks } from '../worker/pages.js';

const ROOT = process.cwd();
const OUT = process.argv[2] || 'dist';
const DATA = path.join(ROOT, 'assets', 'data');

/* KV keys the worker reads, mapped to the repo file each is seeded from. */
const KV_FILES = {
  'repo:catalogue': 'catalogue.json',
  'repo:pages': 'pages-manifest.json',
  'repo:admin-models': 'admin-models.json',
  /* تعديلات اللوحة اللي بتتحفظ في الريبو: النصوص وتعديلات الصفحات وترتيب
     لينكات الفوتر. من غيرها الصفحات المولّدة كانت بتطلع بنسخة الكود، فأي نص
     بيتعدّل من اللوحة ما كانش بيبان على الصفحات اللي بتتخدم كملفات جاهزة. */
  'texts:v1': 'texts.json',
  'pages:v1': 'pages-text.json',
  'footGuide:v1': 'footer-guides.json'
};

function kvStub() {
  const cache = new Map();
  const read = (key) => {
    if (cache.has(key)) return cache.get(key);
    let val = null;
    if (key === 'site:rev') val = '0';
    else if (KV_FILES[key]) {
      const f = path.join(DATA, KV_FILES[key]);
      if (fs.existsSync(f)) val = fs.readFileSync(f, 'utf8');
    }
    cache.set(key, val);
    return val;
  };
  return {
    async get(key, opts) {
      const raw = read(key);
      if (raw == null) return null;
      const type = typeof opts === 'string' ? opts : (opts && opts.type) || 'text';
      if (type === 'json') { try { return JSON.parse(raw); } catch { return null; } }
      if (type === 'arrayBuffer') return new TextEncoder().encode(raw).buffer;
      return raw;
    },
    async put() { return null; },
    async delete() { return null; },
    async list() { return { keys: [], list_complete: true }; }
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.ico': 'image/x-icon', '.mp4': 'video/mp4'
};

/* The assets binding, served from the staged dist folder (falling back to the repo). */
function assetsStub(dist) {
  return {
    async fetch(req) {
      const u = new URL(typeof req === 'string' ? req : req.url);
      let p = decodeURIComponent(u.pathname);
      const tries = [path.join(dist, p), path.join(ROOT, p), path.join(dist, p, 'index.html'), path.join(ROOT, p, 'index.html')];
      for (const f of tries) {
        try {
          if (fs.statSync(f).isFile()) {
            const body = fs.readFileSync(f);
            return new Response(body, { status: 200, headers: { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' } });
          }
        } catch { /* next */ }
      }
      return new Response('not found', { status: 404 });
    }
  };
}

function makeEnv(dist) {
  return {
    CATALOGUE_KV: kvStub(),
    ASSETS: assetsStub(dist),
    CF_VERSION_METADATA: { id: 'prerender0' },
    VIEWS: {
      idFromName: (n) => n,
      get: () => ({ fetch: async () => new Response(JSON.stringify({ views: 0 }), { headers: { 'content-type': 'application/json' } }) })
    },
    CERTS: { fetch: async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }) },
    ENVIRONMENT: 'prerender'
  };
}


/* النصوص المنشورة (assets/data/texts.json) بتتطبق على الصفحة المولّدة، وبنحط
   التعديلات مع الصفحة كـJSON عشان tx-override.js يرجّع يطبقها بعد أي رسم
   بيعمله الجافاسكريبت (نصوص data-i18n بترجع لأصلها بعد التحميل). */
const TEXTS = (() => {
  try {
    const f = path.join(DATA, 'texts.json');
    if (!fs.existsSync(f)) return {};
    const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
    return (doc && doc.items) || {};
  } catch (e) { return {}; }
})();
function applyPageTexts(html, items) {
  try {
    const keys = Object.keys(items || {});
    if (!keys.length) return html;
    let out = applyTextsHtml(html, items);
    const slim = {};
    let bytes = 0;
    for (const k of keys) {
      const v = items[k];
      if (typeof v !== 'string' || !v) continue;
      bytes += k.length + v.length;
      if (bytes > 240000) break;
      slim[k] = v;
    }
    if (Object.keys(slim).length && out.indexOf('id="txov"') === -1) {
      const json = JSON.stringify(slim).replace(/<\//g, '<\\/');
      out = out.replace('</body>', '<script id="txov" type="application/json">' + json + '</script>'
        + '<script src="/assets/js/tx-override.js" defer></script></body>');
    }
    return out;
  } catch (e) { return html; }
}

async function main() {
  /* _headers: كلاودفلير بتقراه من جذر مجلد الأصول. الملف في الريبو مكانش
     بيتنسخ لـdist، فكل الأصول كانت بترجع max-age=0. */
  try {
    const hsrc = path.join(ROOT, '_headers');
    if (fs.existsSync(hsrc)) {
      fs.mkdirSync(OUT, { recursive: true });
      fs.copyFileSync(hsrc, path.join(OUT, '_headers'));
      console.log('prerender: _headers copied to', OUT);
    }
  } catch (e) { console.log('prerender: _headers copy skipped', String(e && e.message || e)); }
  const worker = (await import(pathToFileURL(path.join(ROOT, 'worker', 'index.js')).href)).default;
  /* رقم إصدار المحتوى الحالي: بيتقرا من الهيدر اللي الوركر بيحطه على الصفحات.
     النشر ما بيغيّره — البانل بس هو اللي بيزوّده — فالصفحات المولّدة بتفضل
     صالحة بعد النشر لحد أول حفظ من البانل. */
  let REV = process.env.SITE_REV || '';
  if (!REV) {
    try {
      const r = await fetch('https://inshieldprotection.com/', { headers: { 'cache-control': 'no-cache' } });
      REV = r.headers.get('x-content-rev') || '';
    } catch (e) { REV = ''; }
  }
  if (!REV) { console.error('::warning::no content revision (x-content-rev); defaulting to 1'); REV = '1'; }
  console.log('prerender: content revision ' + REV);
  const env = makeEnv(OUT);
  const ctx = { waitUntil() {}, passThroughOnException() {} };

  /* the sitemap is generated by the worker from the same catalogue; ask it directly */
  const smRes = await worker.fetch(new Request('https://inshieldprotection.com/sitemap.xml'), env, ctx);
  const xml = await smRes.text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (!urls.length) { console.error('::error::no sitemap urls'); process.exit(1); }

  /* دفتر مصادر صور الصالون (assets/data/interiors/group-*.json) مُدخل بناء:
     merge-interiors بيقراه ويكتب الكتالوج. جواه ملاحظات مصدر لكل صورة (معارض
     وكلاء ومستوردين)، ومكانها الريبو كسجل، مش الموقع العام. بنشيلها من dist
     بعد ما البناء يخلص، فهي مش بتتخدم على الموقع. */
  try { fs.rmSync(path.join(OUT, 'assets', 'data', 'interiors'), { recursive: true, force: true }); } catch (e) {}
  let made = 0, skipped = 0, failed = 0;
  const failures = [];
  const queue = [...urls];
  const CONCURRENCY = 8;
  async function one() {
    while (queue.length) { await renderOne(queue.shift()); }
  }
  async function renderOne(url) {
    const u = new URL(url);
    const p = u.pathname;
    if (/\.[a-z0-9]+$/i.test(p)) { skipped++; return; }         // a file, not a page
    if (p === '/credits') { skipped++; return; }               // served from credits.html already
    /* صفحات القطع وصفحات السيو بيولّدها الوركر وقت الطلب من الكتالوج والنصوص،
       مش ملفات جاهزة. الـprerender بيمشي على مسارات الـsitemap كلها، فلو
       حطّها ملفات هنا هيبقى عنده نسخة قديمة. بيتخطاها ويسيبها للوركر. */
    if (/^\/parts\//.test(p)) { skipped++; return; }
    if (SEO_ROUTES.has(p)) { skipped++; return; }
    try {
      /* نسختين لكل صفحة: عربي (من غير كوكي) وإنجليزي (كوكي اللغة اللي
         الوركر بيقراها). الصفحة لازم تتقدم بلغة الزائر من السيرفر. */
      const key = p === '/' ? 'home' : p.replace(/^\/+|\/+$/g, '').replace(/[^a-zA-Z0-9._-]+/g, '__');
      for (const lang of ['ar', 'en']) {
        const headers = { accept: 'text/html' };
        if (lang === 'en') headers.cookie = 'inshield_lang=en';
        const res = await worker.fetch(new Request('https://inshieldprotection.com' + p, { headers }), env, ctx);
        if (res.status !== 200) { failed++; failures.push([p + ' [' + lang + ']', res.status]); continue; }
        const html = await res.text();
        if (!/<html[\s>]/i.test(html) || html.length < 2000) { failed++; failures.push([p + ' [' + lang + ']', 'short:' + html.length]); continue; }
        const marked = html.replace(/<head([^>]*)>/i, '<head$1><meta name="x-content-rev" content="' + REV + '">');
        /* تعديلات النصوص المنشورة من اللوحة بتتطبق هنا على الملف النهائي.
           كانت بتتحط على الطلب في الوركر، لكن صفحات كتير بتتخدم كملفات جاهزة
           من الأصول فالوركر مش بيشوفها، فالتعديل ما كانش بيوصل للزائر. */
        let withTexts = applyPageTexts(marked, TEXTS);
        /* تعديلات محرر الصفحات (النصوص والصور جوه الصفحة) بتتطبق وقت البناء
           كمان، بنفس الطريقة — الصفحة بتتخدم كملف جاهز والوركر مش بيشوفها. */
        try {
          withTexts = await applyPageBlocks({ CATALOGUE_KV: kvStub(), ASSETS: env.ASSETS }, new Request('https://inshieldprotection.com' + p), withTexts);
        } catch (e) {}
        const dest = path.join(OUT, '_pages', 'live', key + (lang === 'en' ? '-en' : '') + '.html');
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, withTexts);
        made++;
      }
      /* One flat file per page under _pages/, named after the path. It is NOT at the
         page's own URL: the worker stays the only thing that answers a page path, so a
         preview link (?pv=) still reaches the worker and renders the draft. */
    } catch (e) {
      failed++; failures.push([p, String(e.message || e)]);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => one()));
  console.log(`prerender: ${made} pages written, ${skipped} skipped, ${failed} failed (of ${urls.length})`);
  for (const f of failures.slice(0, 20)) console.log('  failed', f[0], f[1]);
  if (failed) process.exitCode = 2;
}

main().catch((e) => { console.error('::error::prerender crashed:', e); process.exit(1); });
