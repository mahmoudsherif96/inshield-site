/* نصوص الموقع: أي كلام ظاهر على الصفحات بيتعدّل من اللوحة من غير كود.
   ----------------------------------------------------------------------
   الفكرة كلها في حاجتين:
   ١. مفتاح في التخزين (texts:v1) جواه {items:{"<النص الأصلي>":"<النص الجديد>"}}.
   ٢. استبدال على مستوى عقدة النص: بنقارن النص اللي بين > و < كامل بعد trim،
      فلو عدّل «الضمان» ما بيمسّش «الضمان 5 سنين». ولما المفتاح فاضي، الصفحة
      بترجع زي ما هي بالحرف — صفر تغيير على الموقع.

   القايمة اللي اللوحة بتعرضها بتتولّد من الموقع نفسه (scanTexts): بنقرا صفحات
   الموقع الحقيقية ونطلّع منها عقد النصوص، عشان اللي يشوفه في اللوحة هو نفسه
   اللي الزائر بيشوفه، مش قايمة يدوية بتقدم. */

import { commitFiles } from './commit.js';
import { applyPageBlocks, applyFooterOrder } from './pages.js';

const TEXTS_KEY = 'texts:v1';
/* المسودة: التعديل بيتحفظ هنا، والموقع مش بيشوفه. النشر بينقله على
   TEXTS_KEY اللي الموقع بيقرا منه. من غير كده «حفظ» كان بيكتب على
   الزباين في نفس الثانية. */
const DRAFT_KEY = 'texts:draft';
/* معاينة: توكن مؤقت بيعرض الصفحة بالمسودة، والزائر العادي مش بيشوفه. */
const PV_PREFIX = 'texts:pv:';
const INDEX_KEY = 'texts:index:v1';

/* ذاكرة قصيرة للعقد: الصفحة الواحدة بتتخدم مرة واحدة، ومش عايزين قراية تخزين
   مع كل طلب. ٣٠ ثانية كفاية عشان التعديل يبان على طول بعد الحفظ. */
let TX_MEM = { raw: null, at: 0, doc: null };

function txUnesc(s) {
  return String(s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0*39;/g, "'").replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}
function txEsc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function readTextsDoc(env) {
  if (!env.CATALOGUE_KV) return { items: {} };
  const now = Date.now();
  if (TX_MEM.raw === env.CATALOGUE_KV && (now - TX_MEM.at) < 30000) return TX_MEM.doc;
  let doc = { items: {} };
  try {
    const got = await env.CATALOGUE_KV.get(TEXTS_KEY, { type: 'json', cacheTtl: 30 });
    if (got && typeof got === 'object' && got.items && typeof got.items === 'object') doc = got;
  } catch (e) { doc = { items: {} }; }
  TX_MEM = { raw: env.CATALOGUE_KV, at: now, doc };
  return doc;
}

let TX_CALLED = 0;
export function txCalled() { return TX_CALLED; }
export function forgetTexts() { TX_MEM = { raw: null, at: 0, doc: null }; }

/* مسودة النصوص. نفس شكل المنشور بالحرف، عشان التبديل بينهم ما يغيّرش أي حاجة. */
export async function readTextDraft(env) {
  if (!env.CATALOGUE_KV) return { items: {} };
  try {
    const got = await env.CATALOGUE_KV.get(DRAFT_KEY, { type: 'json' });
    if (got && typeof got === 'object' && got.items && typeof got.items === 'object') return got;
  } catch (e) {}
  return null;
}

/* اللي بيتعرض في المعاينة: مسودة بلينك مؤقت. */
export async function readTextPreview(env, token) {
  const t = String(token || '');
  if (!t || !env.CATALOGUE_KV) return null;
  try {
    const got = await env.CATALOGUE_KV.get(PV_PREFIX + t, { type: 'json' });
    if (got && got.items && typeof got.items === 'object') return got;
  } catch (e) {}
  return null;
}

/* الاستبدال نفسه. بيشتغل على:
   - عقد النص:  >نص<
   - خانات الكلام اللي في الخاصية: title / placeholder / aria-label / alt / content
   النص الأصلي بيتطابق كامل (بعد trim)، والمسافات حواليه بتفضل زي ما هي. */
export function applyTextsHtml(html, items) {
  const map = Object.create(null);
  let n = 0;
  const src = items || {};
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (typeof v === 'string' && v.length && v !== k) { map[k] = v; n++; }
  }
  if (!n || !html) return html;
  let out = html.replace(/>([^<>]{1,600})</g, function (m, txt) {
    const t = txt.trim();
    if (!t) return m;
    const hit = map[txUnesc(t)];
    if (hit === undefined) return m;
    const lead = txt.slice(0, txt.indexOf(t));
    const trail = txt.slice(txt.indexOf(t) + t.length);
    return '>' + lead + txEsc(hit) + trail + '<';
  });
  out = out.replace(/\b(content|placeholder|aria-label|alt|title)="([^"<>]{1,400})"/g, function (m, attr, val) {
    const hit = map[txUnesc(val)];
    if (hit === undefined) return m;
    return attr + '="' + txEsc(hit).replace(/"/g, '&quot;') + '"';
  });
  return out;
}

/* غلاف الطلب: بيشتغل على صفحات HTML بس، وبيرجّع نفس الرد لما مفيش تعديلات. */
export async function withTexts(env, request, res) {
  try {
    TX_CALLED = (typeof TX_CALLED === 'number' ? TX_CALLED : 0) + 1;
    const skip = (!res || !request || request.method !== 'GET') ? 'req'
      : (res.status !== 200 && res.status !== 404) ? 'status' + res.status
      : ((res.headers.get('content-type') || '').indexOf('text/html') === -1 ? 'ct' + (res.headers.get('content-type') || 'none') : '');
    if (skip) {
      try { const h = new Headers(res.headers); h.set('x-tx-skip', skip); return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h }); } catch (e) { return res; }
    }
    let pv = '';
    try { pv = new URL(request.url).searchParams.get('txpv') || ''; } catch (e) { pv = ''; }
    const pvDoc = pv ? await readTextPreview(env, pv) : null;
    const doc = pvDoc || await readTextsDoc(env);
    /* النسخة الإنجليزية: نفس المفاتيح، والقيمة الإنجليزية بتغلب لو موجودة.
       الخانة الفاضية معناها «سيّب العربي زي ما هو»، فالموقع ما بيتغيّرش. */
    let isEn = false;
    try { isEn = /(?:^|;\s*)inshield_lang=en(?:;|$)/.test(request.headers.get('cookie') || ''); } catch (e) { isEn = false; }
    const enMap = (isEn && doc && doc.en && typeof doc.en === 'object') ? doc.en : null;
    const items = Object.assign({}, (doc && doc.items) || {}, enMap || {});
    let wantEdit = false;
    try { wantEdit = new URL(request.url).searchParams.get('edit') === '1'; } catch (e) {}
    const html = await res.text();
    /* نصوص الصفحات بتتطبق على نفس الرد: صفحة بتتعدّل من شاشتها في اللوحة،
       ومفيش نص متعدّل => نفس الـHTML بالحرف. */
    let out = applyTextsHtml(html, items);
    if (out.indexOf('data-pg="') > -1) out = await applyPageBlocks(env, request, out);
    if (out.indexOf('دليل الحماية') > -1) out = await applyFooterOrder(env, out);
    /* النصوص اللي بيرسمها الجافاسكريبت من قاموس اللغة (data-i18n) مش بتتغطى
       بتبديل الـHTML، لأن الرسم بيكتب النص الأصلي تاني. بنبعت التعديلات مع
       الصفحة، والملف tx-override.js بيرجع يطبقها بعد كل رسم. */
    try {
      const keys = Object.keys(items || {});
      if (keys.length && out.indexOf('/assets/js/tx-override.js') === -1) {
        const slim = {};
        let bytes = 0;
        for (const k of keys) {
          const v = items[k];
          if (typeof v !== 'string' || !v) continue;
          bytes += k.length + v.length;
          if (bytes > 240000) break;
          slim[k] = v;
        }
        if (Object.keys(slim).length) {
          const json = JSON.stringify(slim).replace(/<\//g, '<\\/');
          out = out.replace('</body>', '<script id="txov" type="application/json">' + json + '</script>'
            + '<script src="/assets/js/tx-override.js" defer></script></body>');
        }
      }
    } catch (e) {}
    try {
      const u = new URL(request.url);
      if (u.searchParams.get('edit') === '1' && out.indexOf('/admin-inline.js') === -1) {
        out = out.replace('</body>', '<script src="/admin-inline.js" defer></script></body>');
      }
    } catch (e) {}
    /* الرد الأصلي اتقرا خلاص (res.text())، فمينفعش يترجع تاني — بنبني رد
       جديد من نفس المحتوى ونفس الهيدرز. */
    const headers = new Headers(res.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    headers.delete('etag');
    /* تشخيص مؤقت: هل توكن معاينة النصوص اتقرا من التخزين ولا لأ. */
    if (pv) headers.set('x-tx-pv', pvDoc ? 'hit' : 'miss');
    headers.set('x-tx-items', String(Object.keys(items || {}).length));
    return new Response(out, { status: res.status, statusText: res.statusText, headers: headers });
  } catch (e) {
    /* تشخيص مؤقت: لو الاستبدال وقع، لازم يبان في الهيدر بدل ما يختفي. */
    try {
      const h = new Headers(res.headers);
      h.set('x-tx-err', String((e && e.message) || e).replace(/[^\x20-\x7e]/g, ' ').slice(0, 120));
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
    } catch (e2) { return res; }
  }
}

/* ---- قايمة النصوص: بتتولّد من صفحات الموقع نفسها ------------------------- */
/* الصفحات دي بتغطي كل قوالب الموقع: الرئيسية، الكتالوج، البحث، الضمان، الجراج،
   الشغل، عننا، الشروط، الخصوصية، الكريدتس، الخامات، الكهربا، الماركات، سنة،
   صفحة موديل، ودليل. أي قسم بيضيفه صاحب الموقع بيتقرا كمان لو موجود. */
function scanPages(env, request, sections) {
  const pages = ['/', '/models', '/search', '/warranty', '/garage', '/work', '/about',
    '/terms', '/privacy', '/credits', '/material', '/electric', '/brands', '/years/2025',
    '/guides/tpu-film'];
  for (const s of (sections || [])) {
    if (s && s.slug && s.on) pages.push('/' + s.slug);
  }
  return pages;
}

function stripScripts(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

function collectTexts(html, into) {
  const s = stripScripts(html);
  s.replace(/>([^<>]{1,600})</g, function (m, txt) {
    const t = txt.trim();
    if (t.length > 1) into.push(t);
    return m;
  });
  s.replace(/\b(placeholder|aria-label|alt|content)="([^"<>]{2,400})"/g, function (m, attr, val) {
    const t = val.trim();
    if (t.length > 1 && !/^https?:/i.test(t)) into.push(t);
    return m;
  });
  return into;
}

/* النصوص اللي بتتولد من بيانات العربيات (عدد القطع، الأسماء، الأسعار) مش مكانها
   هنا: بتتغيّر من شاشة العربيات، ولو دخلت القايمة هنا هيبقى فيه نسختين للحقيقة. */
function isDataText(t) {
  if (/^\d+\s*(قطعة|قطعه)$/.test(t)) return true;
  if (/^[\d.,\s٬]+$/.test(t)) return true;
  return false;
}

export async function scanTexts(env, request) {
  /* القايمة ملف في الريبو (assets/data/texts-index.json) متولّد من صفحات الموقع
     نفسها. الوركر ما بيقدرش يجيب صفحاته بنفسه (الطلب بيحصل على نفسه)، فالقايمة
     بتتحفظ مع الموقع وبتتقرا من الأصول. */
  let doc = null;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/assets/data/texts-index.json', request.url).toString(), { headers: { accept: 'application/json' } }));
    if (res.ok) doc = await res.json();
  } catch (e) { doc = null; }
  if (!doc || !Array.isArray(doc.list)) {
    return { v: 1, at: null, pages: {}, list: [], count: 0 };
  }
  const list = doc.list.filter(function (x) { return x && typeof x.t === 'string' && x.t.length > 1; });
  const out = { v: 1, at: doc.at || null, pages: doc.pages || {}, list: list, count: list.length };
  try { await env.CATALOGUE_KV.put(INDEX_KEY, JSON.stringify(out)); } catch (e) {}
  return out;
}

async function readIndex(env) {
  try {
    const d = await env.CATALOGUE_KV.get(INDEX_KEY, { type: 'json', cacheTtl: 60 });
    return d && Array.isArray(d.list) ? d : null;
  } catch (e) { return null; }
}

function cleanItems(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  let count = 0;
  for (const k of Object.keys(input)) {
    if (count >= 5000) break;
    const key = String(k).slice(0, 600);
    const val = String(input[k] == null ? '' : input[k]).slice(0, 2000);
    if (!key.trim() || !val.trim()) continue;
    if (key === val) continue;
    out[key] = val;
    count++;
  }
  return out;
}

/* ---- المسارات ----------------------------------------------------------- */
export async function textsApi(path, method, request, env, opts) {
  const canPublish = !!(opts && opts.canPublish);
  if (path === 'texts' && method === 'GET') {
    const live = await readTextsDoc(env);
    const draft = await readTextDraft(env);
    const index = await readIndex(env);
    const liveItems = (live && live.items) || {};
    const items = (draft && draft.items) || liveItems;
    const hasDraft = !!draft;
    let differs = false;
    if (hasDraft) {
      const a = Object.keys(items), b = Object.keys(liveItems);
      differs = a.length !== b.length || a.some(function (k) { return items[k] !== liveItems[k]; });
    }
    const en = (draft && draft.en) || (live && live.en) || {};
    return { ok: true, items: items, en: en, live: liveItems, hasDraft: hasDraft, differs: differs, draftUpdatedAt: (draft && draft.at) || null, index: index, canPublish: canPublish };
  }
  if (path === 'texts/scan' && method === 'POST') {
    const doc = await scanTexts(env, request);
    return { ok: true, at: doc.at, pages: doc.pages, count: doc.list.length, list: doc.list };
  }
  /* الحفظ بقى في المسودة بس. الموقع مش بيتغيّر غير بالنشر. */
  if (path === 'texts/save' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات غير مقروءة' }; }
    if (!env.CATALOGUE_KV) return { ok: false, error: 'مخزن الإعدادات مش مربوط' };
    const items = cleanItems(body && body.items);
    const en = cleanItems(body && body.en);
    await env.CATALOGUE_KV.put(DRAFT_KEY, JSON.stringify({ v: 1, items: items, en: en, at: new Date().toISOString() }));
    return { ok: true, count: Object.keys(items).length, enCount: Object.keys(en).length, draft: true };
  }

  /* معاينة قبل النشر: المسودة بتتحفظ بلينك مؤقت، والزوار مش بيشوفوه. */
  if (path === 'texts/preview' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات غير مقروءة' }; }
    if (!env.CATALOGUE_KV) return { ok: false, error: 'مخزن الإعدادات مش مربوط' };
    const items = cleanItems(body && body.items);
    const token = 'tx' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    const en = cleanItems(body && body.en);
    await env.CATALOGUE_KV.put(PV_PREFIX + token, JSON.stringify({ items: items, en: en, at: new Date().toISOString() }));
    const u = new URL(request.url);
    const to = String((body && body.path) || '/');
    return { ok: true, url: u.origin + (to.charAt(0) === '/' ? to : '/' + to) + (to.indexOf('?') > -1 ? '&' : '?') + 'txpv=' + encodeURIComponent(token) };
  }

  /* ترميم المسودة (إلغاء التعديلات غير المنشورة) */
  if (path === 'texts/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(DRAFT_KEY);
    return { ok: true };
  }
  if (path === 'texts/reset' && method === 'POST') {
    await env.CATALOGUE_KV.put(TEXTS_KEY, JSON.stringify({ v: 1, items: {}, updatedAt: new Date().toISOString() }));
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(DRAFT_KEY);
    forgetTexts();
    return { ok: true, count: 0 };
  }
  if (path === 'texts/publish' && method === 'POST') {
    if (!canPublish) return { ok: false, error: 'النشر مش من صلاحياتك' };
    let body = {};
    try { body = await request.json(); } catch (e) { body = {}; }
    let items;
    if (body && body.items) items = cleanItems(body.items);
    else {
      const draftDoc = await readTextDraft(env);
      if (!draftDoc || !draftDoc.items) return { ok: false, error: 'مفيش مسودة نصوص تنشرها' };
      items = cleanItems(draftDoc.items);
    }
    let en;
    if (body && body.en) en = cleanItems(body.en);
    else { const d = await readTextDraft(env); en = cleanItems((d && d.en) || {}); }
    await env.CATALOGUE_KV.put(TEXTS_KEY, JSON.stringify({ v: 1, items: items, en: en, updatedAt: new Date().toISOString() }));
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(DRAFT_KEY);
    forgetTexts();
    let commit = null, commitError = '';
    try {
      commit = await commitFiles(env, 'InShield admin: نصوص الموقع من اللوحة', [
        { path: 'assets/data/texts.json', content: JSON.stringify({ v: 1, items: items, updatedAt: new Date().toISOString() }, null, 2) + '\n' }
      ]);
    } catch (e) { commitError = (e && e.message) ? String(e.message) : 'commit failed'; }
    return { ok: true, count: Object.keys(items).length, commit: commit, commitError: commitError };
  }
  return null;
}
