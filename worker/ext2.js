/* =========================================================================
   InShield — المرحلة هـ (الكتالوج) والمرحلة و (الحجوزات).

   الملف ده مستقل عن باقي الوركر عن قصد: كل حاجة فيه بتتقرا من دالة واحدة
   هي ext2Api()، ونقاط الدخول في index.js أربع سطور بس. السبب إن مسار تاني
   (الـCMS) بيعدّل نفس الملفات في نفس الوقت، فأي تعديل كبير في index.js أو
   ui.js كان هيبقى تعارض مضمون.

   اللي هنا:
     هـ-١  أقسام فرعية: القسم بقى ليه أب، وصفحة الأب بتعرض أقسامها الفرعية.
     هـ-٢  قاعدة السيارات: قطع كل موديل + أسعار القطع والباقات (مقفولة).
     هـ-٣  استيراد CSV: معاينة قبل الحفظ، تقرير صفوف ناجحة/فاشلة، مفتاح handle.
     هـ-٤  باقات وكوبونات.
     و-١  مواعيد الحجز: أيام إجازة، ساعات العمل، سعة المركز والخدمة المنزلية.
     و-٢  لوحة طلبات بالحالات + فلترة + تصدير CSV (يفتح في إكسل).
     و-٣  إشعار عند أي حجز: إشعار جوّه البانل + إيميل.

   قاعدة الأسعار: الأسعار مقفولة. المفتاح cardb:v1.locked بيبدأ true،
   وطول ما هو true مفيش سعر بيترسم في أي صفحة. الفتح قرار صاحب الموقع من
   البانل، مش افتراض.
   ========================================================================= */

import { findModel, validatePieces, writePieces } from './cars.js';
import { commitFiles } from './commit.js';

const GH_REPO = 'mahmoudsherif96/inshield-site';
const K_CARD = 'cardb:v1';
const K_PKG = 'pkgs:v1';
const K_CPN = 'coupons:v1';
const K_SCHED = 'sched:v1';
const K_NOTIF = 'notif:v1';
const K_ORDERS = 'orders:v1';
const K_PUBLISHED = 'published:v1';
const MAX_NOTIF = 300;
const MAX_CSV_ROWS = 3000;
const MAX_CSV_BYTES = 3 * 1024 * 1024;

/* ---------- أدوات صغيرة ---------- */
function kv(env) { return env && env.CATALOGUE_KV ? env.CATALOGUE_KV : null; }
function json(o, status, headers) {
  return new Response(JSON.stringify(o), {
    status: status || 200,
    headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, headers || {})
  });
}
async function readJson(env, key, dflt) {
  const s = kv(env);
  if (!s) return dflt;
  try {
    const d = await s.get(key, { type: 'json' });
    return d == null ? dflt : d;
  } catch (e) { return dflt; }
}
async function writeJson(env, key, doc) {
  const s = kv(env);
  if (!s) throw new Error('مخزن الإعدادات مش مربوط');
  await s.put(key, JSON.stringify(doc));
  return doc;
}
function txt(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 200); }
function nowIso() { return new Date().toISOString(); }
function rid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function hasPerm(user, need) {
  if (!user) return false;
  const mine = Array.isArray(user.perms) ? user.perms : [];
  if (mine.indexOf('*') > -1) return true;
  return need.some(function (p) { return mine.indexOf(p) > -1; });
}

/* ================= هـ-١: الأقسام الفرعية =================
   القسم سجله في sections:v1 (نفس مستند الأقسام اللي البانل بيحرّره). بنضيف
   عليه حقل parent = id القسم الأب. عمق مستويين بس: قسم فرعي مالوش أقسام
   فرعية، عشان الصفحة تفضل قايمة كروت مفهومة مش شجرة مفتوحة. */
export async function sectionsDoc(env) {
  const d = await readJson(env, 'sections:v1', { items: [] });
  return d && Array.isArray(d.items) ? d : { items: [] };
}
export function sectionRows(doc) {
  return ((doc && doc.items) || []).map(function (s) {
    return {
      id: s.id, slug: s.slug, titleAr: s.titleAr || '', titleEn: s.titleEn || '',
      on: !!s.on, order: Number(s.order) || 0, parent: String(s.parent || ''),
      items: (s.items || []).length
    };
  }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
}
export function childrenOf(doc, id) {
  const want = String(id || '');
  if (!want) return [];
  return ((doc && doc.items) || [])
    .filter(function (s) { return String(s.parent || '') === want && s.on && s.slug; })
    .sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); });
}
export function parentOf(doc, sec) {
  const p = String((sec && sec.parent) || '');
  if (!p) return null;
  return ((doc && doc.items) || []).filter(function (s) { return s.id === p; })[0] || null;
}
export async function setSectionParent(env, id, parentId) {
  /* لو فيه مسودة أقسام مفتوحة، التعديل بيتكتب فيها — مش على المنشور. من غير
     كده أول «نشر» للمسودة كان هيمسح القسم الأب ويرجّع الأقسام زي ما كانت. */
  const live = await sectionsDoc(env);
  const draft = await readJson(env, 'sections:draft', null);
  const drafted = !!(draft && Array.isArray(draft.items));
  const doc = drafted ? draft : { items: (live.items || []).map(function (x) { return Object.assign({}, x); }) };
  const sec = doc.items.filter(function (s) { return String(s.id) === String(id); })[0];
  if (!sec) return { ok: false, error: 'القسم مش موجود' };
  const want = String(parentId || '');
  if (want) {
    const par = doc.items.filter(function (s) { return String(s.id) === want; })[0];
    if (!par) return { ok: false, error: 'القسم الأب مش موجود' };
    if (String(par.id) === String(sec.id)) return { ok: false, error: 'القسم ما ينفعش يبقى أب لنفسه' };
    if (par.parent) return { ok: false, error: '«' + (par.titleAr || par.slug) + '» نفسه قسم فرعي، فما ينفعش يبقى أب' };
    const kids = doc.items.filter(function (s) { return String(s.parent || '') === String(sec.id); });
    if (kids.length) return { ok: false, error: 'القسم ده عليه أقسام فرعية، فما ينفعش يتحوّل هو نفسه لقسم فرعي' };
    if (par.slug && sec.slug && par.slug === sec.slug) return { ok: false, error: 'نفس اللينك' };
  }
  sec.parent = want;
  await writeJson(env, drafted ? 'sections:draft' : 'sections:v1', doc);
  return { ok: true, id: sec.id, parent: want, drafted: drafted };
}
/* بتتلزق على جسم صفحة القسم: فوق كروت الأقسام الفرعية، وتحت لينك رجوع للأب. */
export function wrapSectionBody(html, doc, sec, en) {
  let out = String(html || '');
  const kids = childrenOf(doc, sec && sec.id);
  const par = parentOf(doc, sec);
  if (par && par.slug) {
    const t = en ? (par.titleEn || par.titleAr) : (par.titleAr || par.titleEn);
    out = '<p style="margin:0 0 14px"><a href="/' + esc(par.slug) + '" style="color:inherit;opacity:.75;text-decoration:none">‹ ' + esc(t) + '</a></p>' + out;
  }
  if (kids.length) {
    const cards = kids.map(function (k) {
      const t = en ? (k.titleEn || k.titleAr) : (k.titleAr || k.titleEn);
      const im = (k.body && (k.body.images || [])[0]) || '';
      return '<a href="/' + esc(k.slug) + '" style="display:block;border:1px solid #e6e4df;border-radius:14px;overflow:hidden;text-decoration:none;color:inherit;background:#fff">'
        + (im ? '<img src="' + esc(im) + '" alt="' + esc(t) + '" loading="lazy" style="width:100%;height:150px;object-fit:cover;display:block">' : '')
        + '<b style="display:block;padding:12px 14px;font-size:15px">' + esc(t) + '</b></a>';
    }).join('');
    out += '<div style="margin:26px 0 0"><h2 style="font-size:18px;margin:0 0 12px">'
      + esc(en ? 'Sections' : 'أقسام القسم') + '</h2>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px">' + cards + '</div></div>';
  }
  return out;
}

/* ================= هـ-٣: استيراد CSV =================
   بارسر RFC4180 بسيط: علامات تنصيص، فاصل جوه النص، سطر جديد جوه الخانة،
   BOM من إكسل، وفاصل بيتحدد لوحده (فاصلة أو فاصلة منقوطة أو تاب) لأن إكسل
   المصري بيصدّر بـ; ساعات. */
export function parseCsv(text) {
  let s = String(text || '');
  if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
  const firstLine = s.split(/\r?\n/)[0] || '';
  const cands = [',', ';', '\t'];
  let delim = ',';
  let best = -1;
  for (const c of cands) {
    const n = firstLine.split(c).length - 1;
    if (n > best) { best = n; delim = c; }
  }
  const rows = [];
  let row = [], cell = '', inQ = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; }
        else inQ = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') { inQ = true; continue; }
    if (ch === delim) { row.push(cell); cell = ''; continue; }
    if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; continue; }
    if (ch === '\r') continue;
    cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return { delim: delim, rows: rows.filter(function (r) { return r.some(function (c) { return String(c).trim(); }); }) };
}

/* أسماء الأعمدة: عربي وإنجليزي، وبأشكال شائعة. أول تطابق بيكسب. */
const COLS = {
  handle: ['handle', 'id', 'key', 'المفتاح', 'معرف', 'الكود'],
  brand: ['brand', 'brand_id', 'الماركة', 'البراند', 'ماركة'],
  model: ['model', 'model_id', 'الموديل', 'موديل', 'العربية', 'السيارة'],
  years: ['years', 'year', 'السنوات', 'السنين', 'السنة', 'سنين'],
  trim: ['trim', 'الفئة', 'فئة', 'الفئات'],
  parts: ['parts', 'pieces', 'القطع', 'قطع', 'قطع الكيت'],
  prices: ['prices', 'part_prices', 'الأسعار', 'اسعار', 'أسعار القطع'],
  price: ['price', 'model_price', 'السعر', 'سعر', 'سعر الموديل']
};
function normHead(h) {
  return String(h || '').toLowerCase().replace(/[\s_\-.]+/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
}
const COLS_N = {};
Object.keys(COLS).forEach(function (k) { COLS_N[k] = COLS[k].map(normHead); });
function mapHeader(cells) {
  const out = {};
  cells.forEach(function (c, i) {
    const n = normHead(c);
    if (!n) return;
    for (const k of Object.keys(COLS_N)) {
      if (out[k] === undefined && COLS_N[k].indexOf(n) > -1) { out[k] = i; return; }
    }
  });
  return out;
}

/* القطع: مفصولة بـ| أو ; أو /. السعر: «اسم=رقم» مفصولة بنفس الطريقة. */
function splitList(v) {
  return String(v || '').split(/[|;\/]+/).map(function (x) { return txt(x, 60); }).filter(Boolean);
}
function parsePrices(v) {
  const out = {};
  splitList(v).forEach(function (chunk) {
    const m = String(chunk).match(/^(.*?)\s*[=:]\s*([0-9]+(?:\.[0-9]+)?)\s*$/);
    if (!m) return;
    out[txt(m[1], 60)] = txt(m[2], 20);
  });
  return out;
}
function yearSpan(v) {
  const m = String(v || '').match(/(19|20)\d{2}/g);
  if (!m || !m.length) return null;
  const a = Number(m[0]);
  const b = m.length > 1 ? Number(m[1]) : a;
  return [Math.min(a, b), Math.max(a, b)];
}

/* مطابقة الصف بموديل: بالـhandle الأول (أدق حاجة)، وبعدين ماركة+موديل+سنين. */
export function matchModel(cat, rec) {
  const all = [];
  for (const b of ((cat && cat.brands) || [])) for (const m of (b.models || [])) all.push({ brand: b, model: m });
  const wantHandle = String(rec.handle || '').toLowerCase().trim();
  if (wantHandle) {
    const byH = all.filter(function (x) { return String(x.model.handle || '').toLowerCase() === wantHandle || String(x.model.id).toLowerCase() === wantHandle; })[0];
    if (byH) return { brand: byH.brand, model: byH.model, how: 'handle' };
  }
  const brand = normHead(rec.brand), model = normHead(rec.model);
  if (!brand && !model) return null;
  const span = yearSpan(rec.years);
  const hits = all.filter(function (x) {
    const bn = [x.brand.id, x.brand.name, x.brand.ar].map(normHead);
    const mn = [x.model.id, x.model.name, x.model.ar].map(normHead);
    const bOk = !brand || bn.some(function (v) { return v && (v === brand || v.indexOf(brand) > -1); });
    const mOk = !model || mn.some(function (v) { return v && (v === model || v.indexOf(model) > -1); });
    return bOk && mOk;
  });
  if (!hits.length) return null;
  if (hits.length === 1) return { brand: hits[0].brand, model: hits[0].model, how: 'name' };
  if (span) {
    const exact = hits.filter(function (x) {
      return (x.model.years || []).some(function (y) { return Array.isArray(y) && y[0] === span[0] && y[1] === span[1]; });
    });
    if (exact.length === 1) return { brand: exact[0].brand, model: exact[0].model, how: 'exact' };
  }
  /* أكتر من موديل بنفس الاسم ومفيش سنين تحدد: بنرفض الصف بدل ما نكتب على
     عربية غلط. الكتابة الجماعية على مئات العربيات مش مكان للتخمين. */
  return { brand: hits[0].brand, model: hits[0].model, how: 'ambiguous', count: hits.length };
}

/* قطع الصف: بنطابق الاسم العربي أو الإنجليزي بالقطع الموجودة في الموديل عشان
   نحافظ على الرقم (n) والاسم الإنجليزي. القطعة الجديدة بتتاخد زي ما هي. */
function buildPieces(model, names) {
  const known = [];
  const rows = model.kitRows || [];
  const src = (rows[0] && rows[0].pieces) || model.pieces || [];
  src.forEach(function (p) { known.push(p); });
  const out = [];
  const seen = {};
  names.forEach(function (raw) {
    const n = txt(raw, 60);
    if (!n) return;
    const nn = normHead(n);
    let hit = known.filter(function (p) { return normHead(p.ar) === nn || normHead(p.en) === nn; })[0];
    let rec;
    if (hit) rec = { n: hit.n || '', en: hit.en || '', ar: hit.ar || n };
    else rec = { n: '', en: /^[A-Za-z0-9 ()&+.-]+$/.test(n) ? n : '', ar: n };
    if (rec.en) rec.canonical = rec.en;
    const key = normHead(rec.ar);
    if (seen[key]) return;
    seen[key] = 1;
    out.push(rec);
  });
  return out;
}

/* قراءة ملف من الريبو (مش من النسخة المخدومة): التعديل بيتكتب فوق اللي في
   الريبو. الريبو عام، فلو التوكن مش موجود أو بايظ بنقرا الخام. */
async function repoFile(env, file) {
  const raw = 'https://raw.githubusercontent.com/' + GH_REPO + '/main/' + file;
  if (env.GITHUB_TOKEN) {
    try {
      const r = await fetch('https://api.github.com/repos/' + GH_REPO + '/contents/' + file + '?ref=main', {
        headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github.raw', 'user-agent': 'inshield-admin-panel' }
      });
      if (r.ok) { const t = await r.text(); if (t) return t; }
    } catch (e) {}
  }
  try {
    const r2 = await fetch(raw, { headers: { 'user-agent': 'inshield-admin-panel' } });
    if (r2.ok) return await r2.text();
  } catch (e) {}
  return null;
}

/* ---------- معاينة الاستيراد: مفيش كتابة هنا خالص ---------- */
export async function importPreview(env, csvText) {
  const raw = String(csvText || '');
  if (!raw.trim()) return { ok: false, error: 'الملف فاضي' };
  if (raw.length > MAX_CSV_BYTES) return { ok: false, error: 'الملف أكبر من ٣ ميجا. قسّمه على ملفين.' };
  const parsed = parseCsv(raw);
  if (!parsed.rows.length) return { ok: false, error: 'مفيش صفوف في الملف' };
  const head = mapHeader(parsed.rows[0]);
  if (head.handle === undefined && (head.brand === undefined || head.model === undefined)) {
    return { ok: false, error: 'الملف لازم يكون فيه عمود handle (المفتاح) أو عمودين brand و model. الأعمدة المقروءة: handle, brand, model, years, trim, parts, prices, price.' };
  }
  if (head.parts === undefined && head.prices === undefined && head.price === undefined) {
    return { ok: false, error: 'مفيش عمود قطع (parts) ولا أسعار (prices / price). مفيش حاجة تتحدّث.' };
  }
  const catText = await repoFile(env, 'assets/data/catalogue.json');
  let cat = null;
  try { cat = JSON.parse(catText); } catch (e) { cat = null; }
  if (!cat) return { ok: false, error: 'مش قادر أقرا الكتالوج من الريبو دلوقتي. جرّب تاني.' };

  const card = await readJson(env, K_CARD, { handles: {}, locked: true });
  const rows = [];
  const dataRows = parsed.rows.slice(1);
  if (dataRows.length > MAX_CSV_ROWS) return { ok: false, error: 'الملف فيه ' + dataRows.length + ' صف. الحد ' + MAX_CSV_ROWS + ' في المرة.' };

  dataRows.forEach(function (cells, idx) {
    const line = idx + 2;
    const rec = {};
    Object.keys(head).forEach(function (k) { rec[k] = String(cells[head[k]] == null ? '' : cells[head[k]]).trim(); });
    const hit = matchModel(cat, rec);
    if (!hit) {
      rows.push({ line: line, key: rec.handle || (rec.brand + ' ' + rec.model), status: 'notfound', message: 'مفيش موديل مطابق في الكتالوج' });
      return;
    }
    const m = hit.model;
    const out = {
      line: line, key: m.handle || m.id, id: m.id,
      brand: hit.brand.ar || hit.brand.name, model: m.name, ar: m.ar,
      status: 'ok', message: '', warnings: [], changes: []
    };
    const span = yearSpan(rec.years);
    if (hit.how === 'ambiguous') {
      out.status = 'error';
      out.message = 'فيه ' + hit.count + ' موديل بنفس الاسم ومش عارف أختار. اكتب الـhandle بتاع العربية الصح.';
      rows.push(out); return;
    }
    const yTxt = (m.years || []).map(function (y) { return Array.isArray(y) ? y.join('-') : String(y); }).join(' / ');
    const overlaps = span ? (m.years || []).some(function (y) { return Array.isArray(y) && !(y[1] < span[0] || y[0] > span[1]); }) : true;
    const exactYears = span ? (m.years || []).some(function (y) { return Array.isArray(y) && y[0] === span[0] && y[1] === span[1]; }) : true;
    if (span && !overlaps) {
      out.status = 'error';
      out.message = 'الموديل اللي بالاسم ده سنينه ' + yTxt + '، والملف بيقول ' + span[0] + '-' + span[1] + '. اكتب الـhandle الصح.';
      rows.push(out); return;
    }
    if (span && !exactYears) out.warnings.push('السنين متقاطعة بس مش مطابقة (' + span[0] + '-' + span[1] + ' مقابل ' + yTxt + '). سنين الموديل ما بتتغيّرش من الاستيراد عشان اللينك ما يقعش.');
    if (rec.parts) {
      const names = splitList(rec.parts);
      const next = buildPieces(m, names);
      const cur = piecesListOf(m);
      out.parts = { next: next, count: next.length, was: cur.length };
      if (!next.length) out.warnings.push('عمود القطع فاضي، مفيش تغيير في القطع');
      else if (JSON.stringify(next) !== JSON.stringify(cur)) out.changes.push('القطع: ' + cur.length + ' ← ' + next.length);
      else out.warnings.push('القطع هي هي، مفيش تغيير');
    }
    if (rec.prices) {
      const pr = parsePrices(rec.prices);
      const keys = Object.keys(pr);
      if (!keys.length) out.warnings.push('عمود الأسعار مش مقروء. الصيغة: الشاشة=450|العدادات=300');
      else { out.prices = pr; out.changes.push('أسعار ' + keys.length + ' قطعة'); }
    }
    if (rec.price) {
      out.modelPrice = txt(rec.price, 20);
      if (!/^[0-9]+(\.[0-9]+)?$/.test(out.modelPrice)) { out.warnings.push('سعر الموديل مش رقم، اتشال'); delete out.modelPrice; }
      else out.changes.push('سعر الموديل');
    }
    if (!out.changes.length) { out.status = 'unchanged'; out.message = 'مفيش تغيير'; }
    rows.push(out);
  });

  const stat = { total: rows.length, ok: 0, unchanged: 0, notfound: 0, error: 0 };
  rows.forEach(function (r) { stat[r.status] = (stat[r.status] || 0) + 1; });
  return { ok: true, rows: rows, stats: stat, columns: Object.keys(head), locked: card.locked !== false };
}

function piecesListOf(m) {
  const rows = m.kitRows || [];
  if (rows.length === 1) return (rows[0].pieces || []).map(function (p) { return { n: p.n || '', en: p.en || '', ar: p.ar || '', canonical: p.canonical }; });
  return (m.pieces || []).map(function (p) { return { n: p.n || '', en: p.en || '', ar: p.ar || '', canonical: p.canonical }; });
}

/* ---------- التطبيق: كتابة في الريبو + في التخزين ---------- */
export async function importApply(env, csvText) {
  const pv = await importPreview(env, csvText);
  if (!pv.ok) return pv;
  const work = pv.rows.filter(function (r) { return r.status === 'ok'; });
  if (!work.length) return { ok: false, error: 'مفيش صف فيه تغيير يتنفّذ. راجع المعاينة.' };

  const catText = await repoFile(env, 'assets/data/catalogue.json');
  let cat = null;
  try { cat = JSON.parse(catText); } catch (e) { cat = null; }
  if (!cat) return { ok: false, error: 'مش قادر أقرا الكتالوج من الريبو دلوقتي.' };

  const when = nowIso();
  const card = await readJson(env, K_CARD, { handles: {}, locked: true });
  if (!card.handles) card.handles = {};
  const pubPieces = {}, pubWhen = {};
  const done = [];

  for (const row of work) {
    const hit = findModel(cat, row.id);
    if (!hit) { row.status = 'error'; row.message = 'الموديل اختفى من الكتالوج بين المعاينة والتطبيق'; continue; }
    if (row.parts && row.parts.next && row.parts.next.length) {
      const v = validatePieces(row.parts.next);
      if (!v.ok) { row.status = 'error'; row.message = v.error; continue; }
      writePieces(hit.model, v.pieces, when);
      pubPieces[hit.model.id] = v.pieces;
      pubWhen[hit.model.id] = when;
    }
    const h = hit.model.handle || hit.model.id;
    const slot = card.handles[h] || (card.handles[h] = { parts: {}, pkgs: {}, v: '' });
    if (row.prices) {
      if (!slot.parts) slot.parts = {};
      Object.keys(row.prices).forEach(function (k) { slot.parts[k] = row.prices[k]; });
    }
    if (row.modelPrice) slot.v = row.modelPrice;
    done.push({ line: row.line, id: hit.model.id, ar: hit.model.ar, parts: (pubPieces[hit.model.id] || []).length });
  }

  const okRows = done.length;
  if (!okRows) return { ok: false, error: 'مفيش صف اتطبّق', rows: pv.rows };

  /* التخزين الأول (الموقع بيشوفه فورًا)، والكوميت مرآة. */
  if (Object.keys(pubPieces).length) {
    const cur = await readJson(env, K_PUBLISHED, {});
    await writeJson(env, K_PUBLISHED, Object.assign({}, cur, {
      pieces: Object.assign({}, (cur && cur.pieces) || {}, pubPieces),
      piecesWhen: Object.assign({}, (cur && cur.piecesWhen) || {}, pubWhen),
      updatedAt: when, version: 1
    }));
  }
  card.updatedAt = when;
  card.version = 1;
  if (card.locked === undefined) card.locked = true;
  await writeJson(env, K_CARD, card);

  let commit = null, commitError = null;
  if (Object.keys(pubPieces).length) {
    try {
      commit = await commitFiles(env, 'InShield: استيراد CSV — قطع ' + Object.keys(pubPieces).length + ' موديل', [
        { path: 'assets/data/catalogue.json', content: JSON.stringify(cat, null, 1) + '\n' }
      ]);
    } catch (e) { commitError = String((e && e.message) || e); }
  }
  return { ok: true, applied: okRows, rows: pv.rows, stats: pv.stats, commit: commit, commitError: commitError, locked: card.locked !== false };
}

/* ================= هـ-٢: قاعدة السيارات والأسعار =================
   cardb:v1 = { locked:true, handles:{ [handle]: { v:'', parts:{ [اسم القطعة]:'سعر' }, pkgs:{ [باقة]:'سعر' } } } }
   المفتاح locked بيبدأ true: طول ما هو true مفيش سعر بيترسم في أي صفحة،
   حتى لو الأرقام متسجلة. ده شرط صاحب الموقع: الحقول تتبني وتفضل مقفولة. */
export async function cardbGet(env) {
  const d = await readJson(env, K_CARD, null);
  const doc = d && typeof d === 'object' ? d : { handles: {}, locked: true };
  if (!doc.handles) doc.handles = {};
  if (doc.locked === undefined) doc.locked = true;
  return doc;
}
export function priceVisible(doc) { return !!(doc && doc.locked === false); }

/* الأرقام اللي بتترسم على الموقع. وهي مقفولة بترجع فاضي — مفيش سعر في HTML. */
export function priceHtml(doc, handle, partName) {
  if (!priceVisible(doc)) return '';
  const slot = (doc.handles || {})[handle] || {};
  const v = partName ? ((slot.parts || {})[partName] || '') : (slot.v || '');
  if (!v) return '';
  return '<span class="price" style="font-weight:700">' + esc(v) + '</span>';
}

export async function cardbRows(env, cat, q) {
  const card = await cardbGet(env);
  const want = String(q || '').toLowerCase().trim();
  const out = [];
  for (const b of ((cat && cat.brands) || [])) {
    for (const m of (b.models || [])) {
      const h = m.handle || m.id;
      const slot = card.handles[h] || {};
      const parts = piecesListOf(m).map(function (p) { return { ar: p.ar, en: p.en, price: (slot.parts || {})[p.ar] || '' }; });
      const row = {
        id: m.id, handle: h, brand: b.ar || b.name, brandId: b.id, model: m.name, ar: m.ar,
        years: (m.years || []).map(function (y) { return Array.isArray(y) ? y.join('-') : String(y); }).join(', '),
        trims: m.trims || [], parts: parts, price: slot.v || '',
        pkgs: slot.pkgs || {}, hasParts: parts.length, interior: m.interior || ''
      };
      if (!want) { out.push(row); continue; }
      const hay = (row.id + ' ' + row.handle + ' ' + row.brand + ' ' + row.model + ' ' + row.ar + ' ' + row.years).toLowerCase();
      if (hay.indexOf(want) > -1) out.push(row);
    }
  }
  return { rows: out, locked: card.locked !== false };
}

export async function cardbSetPrice(env, body) {
  const handle = txt(body && body.handle, 120);
  if (!handle) return { ok: false, error: 'مفيش موديل' };
  const card = await cardbGet(env);
  const slot = card.handles[handle] || (card.handles[handle] = { parts: {}, pkgs: {}, v: '' });
  if (!slot.parts) slot.parts = {};
  if (!slot.pkgs) slot.pkgs = {};
  const kind = String((body && body.kind) || 'part');
  const name = txt(body && body.name, 60);
  const value = txt(body && body.value, 20);
  if (value && !/^[0-9]+(\.[0-9]+)?$/.test(value)) return { ok: false, error: 'السعر لازم يكون رقم' };
  if (kind === 'model') slot.v = value;
  else if (kind === 'pkg') { if (!name) return { ok: false, error: 'مفيش باقة' }; slot.pkgs[name] = value; }
  else { if (!name) return { ok: false, error: 'مفيش قطعة' }; slot.parts[name] = value; }
  card.updatedAt = nowIso();
  await writeJson(env, K_CARD, card);
  return { ok: true, handle: handle, slot: slot, locked: card.locked !== false };
}

export async function cardbSetLock(env, locked) {
  const card = await cardbGet(env);
  card.locked = !!locked;
  card.updatedAt = nowIso();
  await writeJson(env, K_CARD, card);
  /* القفل بيمشي على أسعار الموديلات كمان (المفتاح القديم) عشان يبقى فيه
     مفتاح واحد مفهوم: لو مقفول، مفيش سعر في أي مكان. */
  try {
    const prices = await readJson(env, 'prices:v1', null);
    if (prices && prices.handles) {
      prices.allOff = !!locked;
      await writeJson(env, 'prices:v1', prices);
    }
  } catch (e) {}
  return { ok: true, locked: card.locked };
}

/* ================= هـ-٤: الباقات والكوبونات ================= */
export async function pkgsGet(env) {
  const d = await readJson(env, K_PKG, { items: [] });
  return d && Array.isArray(d.items) ? d : { items: [] };
}
export async function pkgsSave(env, item) {
  const it = item || {};
  const ar = txt(it.ar, 60);
  if (!ar) return { ok: false, error: 'اسم الباقة بالعربي مطلوب' };
  const doc = await pkgsGet(env);
  const rec = {
    id: String(it.id || rid('p')),
    ar: ar,
    en: txt(it.en, 60),
    parts: (Array.isArray(it.parts) ? it.parts : []).map(function (x) { return txt(x, 60); }).filter(Boolean).slice(0, 20),
    price: /^[0-9]+(\.[0-9]+)?$/.test(String(it.price || '')) ? String(it.price) : '',
    on: it.on !== false,
    order: Number(it.order) || (doc.items.length + 1)
  };
  doc.items = doc.items.filter(function (x) { return x.id !== rec.id; });
  doc.items.push(rec);
  doc.items.sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); });
  doc.updatedAt = nowIso();
  await writeJson(env, K_PKG, doc);
  return { ok: true, item: rec, items: doc.items };
}
export async function pkgsDelete(env, id) {
  const doc = await pkgsGet(env);
  const before = doc.items.length;
  doc.items = doc.items.filter(function (x) { return String(x.id) !== String(id || ''); });
  if (doc.items.length === before) return { ok: false, error: 'الباقة مش موجودة' };
  await writeJson(env, K_PKG, doc);
  return { ok: true, items: doc.items };
}

export async function couponsGet(env) {
  const d = await readJson(env, K_CPN, { items: [] });
  return d && Array.isArray(d.items) ? d : { items: [] };
}
export async function couponsSave(env, item) {
  const it = item || {};
  const code = String(it.code || '').toUpperCase().replace(/[^A-Z0-9_-]+/g, '').slice(0, 24);
  if (!code) return { ok: false, error: 'كود الكوبون مطلوب (حروف إنجليزي وأرقام)' };
  const kind = it.kind === 'amount' ? 'amount' : 'pct';
  const value = Number(it.value);
  if (!Number.isFinite(value) || value <= 0) return { ok: false, error: 'قيمة الخصم لازم تكون أكبر من صفر' };
  if (kind === 'pct' && value > 100) return { ok: false, error: 'النسبة ما تزيدش عن ١٠٠٪' };
  const doc = await couponsGet(env);
  const clash = doc.items.filter(function (x) { return x.code === code && String(x.id) !== String(it.id || ''); })[0];
  if (clash) return { ok: false, error: 'الكود ده مستخدم في كوبون تاني' };
  const rec = {
    id: String(it.id || rid('c')),
    code: code, kind: kind, value: value,
    min: Number(it.min) > 0 ? Number(it.min) : 0,
    expiresAt: /^\d{4}-\d{2}-\d{2}$/.test(String(it.expiresAt || '')) ? String(it.expiresAt) : '',
    maxUses: Number(it.maxUses) > 0 ? Math.floor(Number(it.maxUses)) : 0,
    on: it.on !== false,
    note: txt(it.note, 160),
    at: nowIso()
  };
  doc.items = doc.items.filter(function (x) { return x.id !== rec.id; });
  doc.items.push(rec);
  doc.updatedAt = nowIso();
  await writeJson(env, K_CPN, doc);
  return { ok: true, item: rec, items: doc.items };
}
export async function couponsDelete(env, id) {
  const doc = await couponsGet(env);
  const before = doc.items.length;
  doc.items = doc.items.filter(function (x) { return String(x.id) !== String(id || ''); });
  if (doc.items.length === before) return { ok: false, error: 'الكوبون مش موجود' };
  await writeJson(env, K_CPN, doc);
  return { ok: true, items: doc.items };
}

/* استخدام الكوبون بيتحسب من الطلبات نفسها، مش عدّاد بيتلخبط: كل طلب بكود
   وحالته مش ملغي = استخدام. */
export function couponUse(coupon, orders, today) {
  const code = String(coupon && coupon.code || '');
  const used = (orders || []).filter(function (o) {
    return String(o.coupon || '').toUpperCase() === code && String(o.status || '') !== 'canceled';
  }).length;
  if (coupon.on === false) return { ok: false, reason: 'الكوبون موقوف', used: used };
  if (coupon.expiresAt && today && String(today) > coupon.expiresAt) return { ok: false, reason: 'الكوبون انتهى', used: used };
  if (coupon.maxUses && used >= coupon.maxUses) return { ok: false, reason: 'الكوبون خلص عدد استخداماته', used: used };
  return { ok: true, used: used };
}
export async function couponCheck(env, code, orders, today) {
  const want = String(code || '').toUpperCase().trim();
  if (!want) return { ok: false, reason: 'مفيش كود' };
  const doc = await couponsGet(env);
  const c = doc.items.filter(function (x) { return x.code === want; })[0];
  if (!c) return { ok: false, reason: 'الكود مش معروف' };
  const u = couponUse(c, orders, today);
  return Object.assign({}, u, { coupon: c });
}

/* ================= و-١: المواعيد والسعة =================
   sched:v1 = { closed, workdays:[0..6], hours:{from,to}, holidays:[{d,note}],
                capCenter, capHome, horizonDays, leadHours, homeAreas:[..],
                notifyEmail, notifyOn }
   كل التواريخ بتتحسب بتوقيت القاهرة (Africa/Cairo) — السيرفر بيشتغل UTC،
   و«النهاردة» عند السيرفر مش «النهاردة» عند المحل. */
const WD_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ACTIVE_STATUSES = ['new', 'contacted', 'quoted', 'booked', 'confirmed', 'in_progress'];

export function cairoParts(ts) {
  const d = ts ? new Date(ts) : new Date();
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short'
    }).formatToParts(d);
  } catch (e) {
    parts = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  }
  const g = {};
  parts.forEach(function (p) { g[p.type] = p.value; });
  const y = g.year, mo = g.month, da = g.day;
  const date = y + '-' + mo + '-' + da;
  const wdMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  let wd = wdMap[g.weekday];
  if (wd === undefined) { const t = new Date(date + 'T12:00:00Z'); wd = t.getUTCDay(); }
  return { date: date, wd: wd, hhmm: (g.hour === '24' ? '00' : g.hour) + ':' + g.minute };
}
export function cairoToday() { return cairoParts().date; }
export function addDaysStr(date, n) {
  const t = new Date(String(date) + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export function schedDefault() {
  return {
    version: 1, closed: false,
    workdays: [0, 1, 2, 3, 4, 6],
    hours: { from: '10:00', to: '19:00' },
    holidays: [],
    capCenter: 4, capHome: 2,
    slotMin: 60, slotCap: 1,
    horizonDays: 45, leadHours: 2,
    homeAreas: ['القاهرة', 'الجيزة'],
    notifyEmail: '', notifyOn: true
  };
}
export async function schedGet(env) {
  const d = await readJson(env, K_SCHED, null);
  const def = schedDefault();
  if (!d || typeof d !== 'object') return def;
  return {
    version: 1,
    closed: !!d.closed,
    workdays: Array.isArray(d.workdays) ? d.workdays.filter(function (x) { return x >= 0 && x <= 6; }) : def.workdays,
    hours: { from: /^\d{2}:\d{2}$/.test(String((d.hours || {}).from)) ? d.hours.from : def.hours.from, to: /^\d{2}:\d{2}$/.test(String((d.hours || {}).to)) ? d.hours.to : def.hours.to },
    holidays: (Array.isArray(d.holidays) ? d.holidays : []).filter(function (h) { return h && /^\d{4}-\d{2}-\d{2}$/.test(String(h.d)); }).map(function (h) { return { d: h.d, note: txt(h.note, 80) }; }).slice(0, 200),
    capCenter: Math.max(0, Math.min(50, Number(d.capCenter) || 0)),
    capHome: Math.max(0, Math.min(50, Number(d.capHome) || 0)),
    slotMin: [15, 30, 45, 60, 90, 120].indexOf(Number(d.slotMin)) > -1 ? Number(d.slotMin) : def.slotMin,
    slotCap: Math.max(1, Math.min(10, Number(d.slotCap) || 1)),
    horizonDays: Math.max(1, Math.min(120, Number(d.horizonDays) || def.horizonDays)),
    leadHours: Math.max(0, Math.min(72, Number(d.leadHours) || 0)),
    homeAreas: (Array.isArray(d.homeAreas) ? d.homeAreas : def.homeAreas).map(function (x) { return txt(x, 40); }).filter(Boolean).slice(0, 10),
    notifyEmail: txt(d.notifyEmail, 120),
    notifyOn: d.notifyOn !== false
  };
}
export async function schedSave(env, item) {
  const it = item || {};
  const doc = await schedGet(env);
  if (it.workdays !== undefined) {
    if (!Array.isArray(it.workdays)) return { ok: false, error: 'أيام العمل لازم تكون قايمة' };
    doc.workdays = it.workdays.map(Number).filter(function (x) { return x >= 0 && x <= 6; });
  }
  if (it.hours) {
    if (!/^\d{2}:\d{2}$/.test(String(it.hours.from)) || !/^\d{2}:\d{2}$/.test(String(it.hours.to))) return { ok: false, error: 'الساعات لازم تكون بالشكل 10:00' };
    if (String(it.hours.from) >= String(it.hours.to)) return { ok: false, error: 'ساعة الفتح لازم تكون قبل ساعة القفل' };
    doc.hours = { from: it.hours.from, to: it.hours.to };
  }
  if (it.holidays !== undefined) {
    if (!Array.isArray(it.holidays)) return { ok: false, error: 'الإجازات لازم تكون قايمة' };
    const bad = it.holidays.filter(function (h) { return !h || !/^\d{4}-\d{2}-\d{2}$/.test(String(h.d)); });
    if (bad.length) return { ok: false, error: 'في إجازة بتاريخ مش مفهوم: ' + String((bad[0] || {}).d || '') };
    doc.holidays = it.holidays.map(function (h) { return { d: h.d, note: txt(h.note, 80) }; }).slice(0, 200);
  }
  if (it.slotMin !== undefined) {
    const m = Number(it.slotMin);
    if ([15, 30, 45, 60, 90, 120].indexOf(m) < 0) return { ok: false, error: 'مدة الموعد لازم تكون ١٥ أو ٣٠ أو ٤٥ أو ٦٠ أو ٩٠ أو ١٢٠ دقيقة' };
    doc.slotMin = m;
  }
  if (it.slotCap !== undefined) {
    const c = Number(it.slotCap);
    if (!Number.isFinite(c) || c < 1 || c > 10) return { ok: false, error: 'عدد السيارات في نفس الموعد من ١ لـ١٠' };
    doc.slotCap = Math.floor(c);
  }
  ['capCenter', 'capHome', 'horizonDays', 'leadHours'].forEach(function (k) {
    if (it[k] !== undefined) {
      const n = Number(it[k]);
      if (!Number.isFinite(n) || n < 0) return;
      doc[k] = n;
    }
  });
  if (it.closed !== undefined) doc.closed = !!it.closed;
  if (it.homeAreas !== undefined) doc.homeAreas = (Array.isArray(it.homeAreas) ? it.homeAreas : []).map(function (x) { return txt(x, 40); }).filter(Boolean).slice(0, 10);
  if (it.notifyEmail !== undefined) {
    const e = txt(it.notifyEmail, 120);
    if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return { ok: false, error: 'إيميل الإشعارات مش صحيح' };
    doc.notifyEmail = e;
  }
  if (it.notifyOn !== undefined) doc.notifyOn = !!it.notifyOn;
  const clean = await schedGet(env) && Object.assign({}, doc, { version: 1, updatedAt: nowIso() });
  await writeJson(env, K_SCHED, clean);
  return { ok: true, sched: clean };
}

/* عدد الحجوزات على يوم: الحالات الشغالة بس (الملغي والمكتمل مش بياخدوا مكان). */
export function usedOn(orders, date, place) {
  const wantPlace = place === 'home' ? 'home' : 'center';
  return (orders || []).filter(function (o) {
    if (String(o.date || '') !== String(date)) return false;
    if (ACTIVE_STATUSES.indexOf(String(o.status || 'new')) < 0) return false;
    const p = o.place === 'home' ? 'home' : 'center';
    return p === wantPlace;
  }).length;
}

/* مواعيد اليوم: بتتولّد من ساعات العمل ومدة الموعد. آخر موعد لازم يخلص
   قبل القفل، مش يبدأ قبله وخلاص. */
export function slotTimes(sched) {
  const from = String((sched.hours || {}).from || '10:00').split(':');
  const to = String((sched.hours || {}).to || '19:00').split(':');
  const step = Number(sched.slotMin) || 60;
  let cur = Number(from[0]) * 60 + Number(from[1] || 0);
  const end = Number(to[0]) * 60 + Number(to[1] || 0);
  const out = [];
  while (cur + step <= end && out.length < 40) {
    out.push(String(Math.floor(cur / 60)).padStart(2, '0') + ':' + String(cur % 60).padStart(2, '0'));
    cur += step;
  }
  return out;
}

/* مواعيد يوم واحد: المتاح واللي اتاخد. السعة اليومية لو خلصت، كل المواعيد
   بتتقفل — مفيش معنى لموعد متاح في يوم كامل. */
export function slotsForDay(sched, orders, date, place, nowParts) {
  const p = place === 'home' ? 'home' : 'center';
  const cap = p === 'home' ? sched.capHome : sched.capCenter;
  const used = usedOn(orders, date, p);
  const dayFull = cap > 0 && used >= cap;
  const slotCap = Number(sched.slotCap) || 1;
  const taken = {};
  (orders || []).forEach(function (o) {
    if (String(o.date || '') !== String(date)) return;
    if (ACTIVE_STATUSES.indexOf(String(o.status || 'new')) < 0) return;
    const op = o.place === 'home' ? 'home' : 'center';
    if (op !== p) return;
    const t = String(o.time || '');
    if (!t) return;
    taken[t] = (taken[t] || 0) + 1;
  });
  const now = nowParts || cairoParts();
  const isToday = String(date) === now.date;
  const lead = Number(sched.leadHours) || 0;
  const nowMin = Number(now.hhmm.slice(0, 2)) * 60 + Number(now.hhmm.slice(3, 5)) + lead * 60;
  return slotTimes(sched).map(function (t) {
    const mins = Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const past = isToday && mins <= nowMin;
    const full = (taken[t] || 0) >= slotCap;
    return { t: t, free: !dayFull && !full && !past, taken: taken[t] || 0, past: past };
  });
}

export function availability(sched, orders, days, fromDate) {
  const start = fromDate || cairoToday();
  const n = Math.max(1, Math.min(120, Number(days) || 21));
  const hol = {};
  (sched.holidays || []).forEach(function (h) { hol[h.d] = h.note || ''; });
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = addDaysStr(start, i);
    const wd = new Date(d + 'T12:00:00Z').getUTCDay();
    const isHoliday = Object.prototype.hasOwnProperty.call(hol, d);
    const workday = (sched.workdays || []).indexOf(wd) > -1;
    const open = !sched.closed && workday && !isHoliday;
    const uc = usedOn(orders, d, 'center'), uh = usedOn(orders, d, 'home');
    out.push({
      d: d, wd: wd, wdAr: WD_AR[wd], open: open, holiday: isHoliday, holidayNote: hol[d] || '',
      center: { cap: sched.capCenter, used: uc, left: Math.max(0, sched.capCenter - uc) },
      home: { cap: sched.capHome, used: uh, left: Math.max(0, sched.capHome - uh) },
      /* المواعيد بالساعة لكل مكان: الفورم بيعرض المتاح بس. */
      slots: { center: slotsForDay(sched, orders, d, 'center'), home: slotsForDay(sched, orders, d, 'home') }
    });
  }
  return out;
}

/* فحص يوم قبل ما الطلب يتقبل. بيرجع {ok} أو {ok:false, reason}.
   ده الفحص الحقيقي: الفورم بيخفي الأيام المقفولة، والسيرفر بيرفضها كمان —
   إخفاء زرار في المتصفح مش منع. */
export async function checkSlot(env, date, place, time) {
  const s = await schedGet(env);
  if (s.closed) return { ok: false, reason: 'الحجز مقفول دلوقتي. كلّمنا على واتساب.' };
  const want = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date) : '';
  if (!want) return { ok: true };
  const today = cairoToday();
  if (want < today) return { ok: false, reason: 'اليوم اللي اخترته عدّى' };
  const far = addDaysStr(today, s.horizonDays);
  if (want > far) return { ok: false, reason: 'الحجز متاح لحد ' + s.horizonDays + ' يوم قدام بس' };
  const wd = new Date(want + 'T12:00:00Z').getUTCDay();
  if ((s.workdays || []).indexOf(wd) < 0) return { ok: false, reason: 'إحنا مش بنشتغل ' + WD_AR[wd] };
  const hol = (s.holidays || []).filter(function (h) { return h.d === want; })[0];
  if (hol) return { ok: false, reason: 'اليوم ده إجازة' + (hol.note ? ': ' + hol.note : '') };
  if (want === today) {
    const now = cairoParts();
    const lead = s.hours.from;
    const nowPlus = (function () {
      const h = Number(now.hhmm.slice(0, 2)) + Math.floor(s.leadHours);
      return String(Math.min(23, h)).padStart(2, '0') + ':' + now.hhmm.slice(3);
    })();
    if (nowPlus > s.hours.to) return { ok: false, reason: 'مفيش وقت كفاية النهاردة. اختار يوم تاني.' };
    if (now.hhmm > lead && nowPlus > lead) { /* لسه بدري: مفيش رفض */ }
  }
  const orders = await readJson(env, K_ORDERS, { items: [] });
  const list = (orders && orders.items) || [];
  const p = place === 'home' ? 'home' : 'center';
  const cap = p === 'home' ? s.capHome : s.capCenter;
  if (cap > 0 && usedOn(list, want, p) >= cap) {
    return { ok: false, reason: p === 'home' ? 'الخدمة المنزلية كاملة اليوم ده. اختار يوم تاني.' : 'المركز كامل اليوم ده. اختار يوم تاني.' };
  }
  /* الوقت: لازم يكون من المواعيد المتاحة فعلًا، ومش متاخد. الفحص ده على
     السيرفر، مش بس في الفورم. */
  const wantTime = /^\d{2}:\d{2}$/.test(String(time || '')) ? String(time) : '';
  if (wantTime) {
    const slots = slotsForDay(s, list, want, p);
    const hit = slots.filter(function (x) { return x.t === wantTime; })[0];
    if (!hit) return { ok: false, reason: 'الموعد ' + wantTime + ' مش من مواعيد الشغل. اختار موعد من القايمة.' };
    if (hit.past) return { ok: false, reason: 'الموعد ' + wantTime + ' عدّى. اختار موعد تاني.' };
    if (!hit.free) return { ok: false, reason: 'الموعد ' + wantTime + ' محجوز. اختار موعد تاني.' };
  }
  return { ok: true };
}

/* ================= و-٣: الإشعارات والإيميل =================
   إشعارين لكل حجز: واحد جوّه البانل (بيتخزن في notif:v1) وواحد إيميل.
   الإيميل محتاج قناة إرسال مربوطة على السيرفر: إما Cloudflare Email
   (binding اسمه SEND_EMAIL + عنوان مرسل في MAIL_FROM)، أو مفتاح Resend في
   RESEND_API_KEY. لو مفيش ولا واحد، الإشعار الداخلي بيتسجل برضه والإيميل
   بيتسجل «مش متظبط» — مفيش حجز بيضيع، ومفيش إيميل بيتقال إنه اتبعت وهو ما اتبعتش. */
export async function mailStatus(env) {
  if (env && env.SEND_EMAIL && env.MAIL_FROM) return { configured: true, via: 'cloudflare', from: env.MAIL_FROM };
  if (env && env.RESEND_API_KEY) return { configured: true, via: 'resend', from: env.MAIL_FROM || 'onboarding@resend.dev' };
  return { configured: false, via: '', from: '' };
}
export async function sendMail(env, to, subject, text) {
  const st = await mailStatus(env);
  if (!to) return { ok: false, error: 'مفيش إيميل متسجل للإشعارات' };
  if (!st.configured) return { ok: false, error: 'قناة الإرسال مش متظبطة على السيرفر' };
  if (st.via === 'cloudflare') {
    try {
      await env.SEND_EMAIL.send({ to: to, from: { email: st.from, name: 'InShield' }, subject: subject, text: text });
      return { ok: true, via: 'cloudflare' };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ from: 'InShield <' + st.from + '>', to: [to], subject: subject, text: text })
    });
    if (!r.ok) return { ok: false, error: 'resend ' + r.status };
    return { ok: true, via: 'resend' };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}

export async function notifList(env) {
  const d = await readJson(env, K_NOTIF, { items: [] });
  return d && Array.isArray(d.items) ? d : { items: [] };
}
export async function notifAdd(env, rec) {
  const doc = await notifList(env);
  const item = {
    id: rid('n'), at: nowIso(), kind: txt(rec.kind, 20) || 'order',
    title: txt(rec.title, 120), body: txt(rec.body, 600),
    link: txt(rec.link, 60), ref: txt(rec.ref, 60), read: false
  };
  doc.items = [item].concat(doc.items || []).slice(0, MAX_NOTIF);
  doc.updatedAt = nowIso();
  await writeJson(env, K_NOTIF, doc);
  return item;
}
/* حجز اتمسح من «الطلبات»: إشعاره لازم يمشي معاه. قبل كده الإشعار كان بيفضل
   في الجرس للأبد لأن الطلبات والإشعارات مستندين مختلفين في التخزين. */
export async function notifDropRef(env, ref) {
  const key = String(ref || '');
  if (!key) return 0;
  const doc = await notifList(env);
  const before = (doc.items || []).length;
  doc.items = (doc.items || []).filter(function (n) { return String(n.ref || '') !== key; });
  const gone = before - doc.items.length;
  if (gone) { doc.updatedAt = nowIso(); await writeJson(env, K_NOTIF, doc); }
  return gone;
}

export async function notifMark(env, ids) {
  const doc = await notifList(env);
  const all = ids === 'all' || (Array.isArray(ids) && ids.indexOf('all') > -1);
  const set = {};
  if (Array.isArray(ids)) ids.forEach(function (x) { set[String(x)] = 1; });
  doc.items = (doc.items || []).map(function (n) {
    if (all || set[String(n.id)]) return Object.assign({}, n, { read: true });
    return n;
  });
  doc.updatedAt = nowIso();
  await writeJson(env, K_NOTIF, doc);
  return { ok: true, unread: doc.items.filter(function (n) { return !n.read; }).length };
}

const PLACE_AR = { center: 'الفرع', home: 'التركيب عند البيت' };
const SERVICE_AR = {
  kit: 'كيت الحماية الداخلي', screen: 'حماية الشاشة والعدادات', both: 'الاتنين',
  fitting: 'تركيب', other: 'استفسار'
};
function orderLines(o) {
  const L = [];
  L.push('الاسم: ' + (o.name || ''));
  L.push('التليفون: ' + (o.phone || ''));
  if (o.model) L.push('العربية: ' + o.model);
  if (o.service) L.push('الخدمة: ' + (SERVICE_AR[o.service] || o.service));
  if (o.pkg) L.push('الباقة: ' + o.pkg);
  if (o.place) L.push('المكان: ' + (PLACE_AR[o.place] || o.place));
  if (o.date) L.push('اليوم: ' + o.date + (o.time ? ' — الساعة ' + o.time : ''));
  if (o.coupon) L.push('كوبون: ' + o.coupon);
  if (o.note) L.push('ملاحظات: ' + o.note);
  return L.join('\n');
}
/* بيتنادى من publicOrder بعد ما الطلب يتسجل. أي فشل هنا ما بيرجّعش الطلب —
   الطلب اتسجل خلاص، والإشعار محاولة تانية مش شرط. */
export async function notifyOrder(env, order) {
  const out = { notif: null, mail: null };
  try {
    out.notif = await notifAdd(env, {
      kind: 'order', title: 'حجز جديد: ' + (order.name || 'من غير اسم'),
      body: orderLines(order), link: 'bookings', ref: order.id
    });
  } catch (e) {}
  try {
    const s = await schedGet(env);
    if (s.notifyOn && s.notifyEmail) {
      const subject = 'InShield — حجز جديد (' + (order.date || 'من غير يوم') + ')';
      const body = 'وصل حجز جديد من الموقع.\n\n' + orderLines(order) + '\n\n' + (order.at ? 'اتسجل: ' + order.at : '');
      out.mail = await sendMail(env, s.notifyEmail, subject, body);
    } else {
      out.mail = { ok: false, error: s.notifyOn ? 'مفيش إيميل إشعارات متسجل' : 'الإشعارات موقوفة من البانل' };
    }
  } catch (e) { out.mail = { ok: false, error: String((e && e.message) || e) }; }
  return out;
}

/* ================= و-٢: لوحة الطلبات ================= */
export const STATUSES = [
  { id: 'new', ar: 'جديد' },
  { id: 'contacted', ar: 'تم التواصل' },
  { id: 'confirmed', ar: 'مؤكد' },
  { id: 'in_progress', ar: 'قيد التنفيذ' },
  { id: 'done', ar: 'مكتمل' },
  { id: 'canceled', ar: 'ملغي' },
  /* حالات قديمة كانت في البانل قبل كده: بتفضل مقروءة عشان الطلبات القديمة
     ما تبانش «جديد» وهي مش جديدة. */
  { id: 'quoted', ar: 'عرض سعر (قديم)' },
  { id: 'booked', ar: 'محجوز (قديم)' }
];
export const PLACES = [{ id: 'center', ar: 'الفرع' }, { id: 'home', ar: 'التركيب عند البيت' }];

export async function ordersFiltered(env, q) {
  const d = await readJson(env, K_ORDERS, { items: [] });
  const all = (d && d.items) || [];
  const status = String((q && q.status) || '').trim();
  const place = String((q && q.place) || '').trim();
  const from = String((q && q.from) || '').trim();
  const to = String((q && q.to) || '').trim();
  const text = String((q && q.text) || '').toLowerCase().trim();
  let items = all.slice().reverse();
  if (status && status !== 'all') items = items.filter(function (o) { return String(o.status || 'new') === status; });
  if (place && place !== 'all') items = items.filter(function (o) { return (o.place === 'home' ? 'home' : 'center') === place; });
  if (from) items = items.filter(function (o) { return String(o.date || '') >= from; });
  if (to) items = items.filter(function (o) { return String(o.date || '') <= to; });
  if (text) items = items.filter(function (o) { return (String(o.name || '') + ' ' + String(o.phone || '') + ' ' + String(o.model || '')).toLowerCase().indexOf(text) > -1; });
  return { total: all.length, items: items };
}
function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export function ordersCsvExt(items) {
  const head = ['التاريخ', 'الاسم', 'التليفون', 'العربية', 'الخدمة', 'الباقة', 'المكان', 'اليوم المطلوب', 'الوقت', 'الكوبون', 'الحالة', 'ملاحظات', 'المصدر'];
  const st = function (id) { const f = STATUSES.filter(function (s) { return s.id === id; })[0]; return f ? f.ar : id; };
  const lines = [head.join(',')];
  (items || []).forEach(function (o) {
    lines.push([
      csvCell(String(o.at || '').slice(0, 16).replace('T', ' ')),
      csvCell(o.name), csvCell(o.phone), csvCell(o.model),
      csvCell(SERVICE_AR[o.service] || o.service || ''),
      csvCell(o.pkg || ''), csvCell(PLACE_AR[o.place] || ''),
      csvCell(o.date || ''), csvCell(o.time || ''), csvCell(o.coupon || ''),
      csvCell(st(o.status || 'new')), csvCell(o.note || ''), csvCell(o.source || '')
    ].join(','));
  });
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

/* ================= اللي الموقع بيقوله للفورم =================
   الفورم محتاج يعرف الأيام المتاحة والباقات وأماكن التركيب. بيرجع أسماء بس،
   مفيش سعر واحد — الأسعار مقفولة. */
/* الباقات اللي الفورم بيعرضها. مصدرها الكتالوج نفسه، مش قايمة مكتوبة هنا:
   ١) جدول الباقات في اللوحة (pkgs:v1) — الاسم والقطع والسعر المخزّن.
   ٢) أسماء الباقات المسعّرة على كروت الموديلات (cardb) — دي الباقات اللي
      المحل بيبيعها فعلًا لكل عربية، وبتفضل موجودة حتى لو جدول الباقات فاضي.
   الأسماء بس، والأسعار بتفضل مقفولة إلا لو المحل فتحها. */
/* الباقات اللي الفورم بيعرضها، من غير أي قايمة مكتوبة بإيد:
   ١) جدول الباقات في اللوحة (pkgs:v1) — أول ما يتملى هو اللي يغلب.
   ٢) مجموعات الكتالوج نفسه (catalogue.json → groups): الطقم الكامل، الشاشة،
      العدادات، زراير الأبواب الأمامية، زراير الأبواب الخلفية، الكونسول والفتيس.
   الأسعار بتفضل مقفولة في الحالتين. (٢ يناير) */
function bookPackages(pk, showPrices, cat) {
  const out = [];
  const seen = {};
  function push(rec) {
    const k = String(rec.ar || '').trim();
    if (!k || seen[k]) return;
    seen[k] = 1;
    out.push(rec);
  }
  (pk && pk.items ? pk.items : []).forEach(function (p) {
    if (!p || p.on === false) return;
    push({ id: p.id, ar: p.ar, en: p.en || '', parts: p.parts || [], price: showPrices ? (p.price || '') : '' });
  });
  if (out.length) return out;
  const groups = (cat && Array.isArray(cat.groups)) ? cat.groups : [];
  groups.forEach(function (g) {
    if (!g || !g.ar) return;
    push({ id: 'g-' + (g.id || ''), ar: g.ar, en: g.en || '', parts: [], price: '' });
  });
  return out;
}

export async function bookOptions(env, days, request) {
  const s = await schedGet(env);
  const orders = await readJson(env, K_ORDERS, { items: [] });
  const list = (orders && orders.items) || [];
  const pk = await pkgsGet(env);
  const card = await cardbGet(env);
  const showPrices = priceVisible(card);
  return {
    ok: true,
    closed: !!s.closed,
    hours: s.hours,
    horizonDays: s.horizonDays,
    leadHours: s.leadHours,
    homeAreas: s.homeAreas,
    places: PLACES,
    packages: bookPackages(pk, showPrices, await assetCatalogue(env, request)),
    days: availability(s, list, days || s.horizonDays)
  };
}
export async function publicCoupon(env, code) {
  const orders = await readJson(env, K_ORDERS, { items: [] });
  const r = await couponCheck(env, code, (orders && orders.items) || [], cairoToday());
  if (!r.ok) return { ok: true, valid: false, reason: r.reason || 'الكود مش صالح' };
  /* نسبة/مبلغ الخصم مش بيتعرض على الموقع طول ما الأسعار مقفولة. */
  return { ok: true, valid: true, code: r.coupon.code, kind: r.coupon.kind };
}

/* ================= الموجّه =================
   بيرجع Response لو المسار بتاعي، وnull لو مش بتاعي — فباقي الوركر بيكمّل
   عادي. كل مسار هنا صلاحيته معلنة في ROUTE_PERMS في index.js. */
async function bodyOf(request) {
  try { return await request.json(); } catch (e) { return {}; }
}
async function assetCatalogue(env, request) {
  try {
    const r = await env.ASSETS.fetch(new Request(new URL('/assets/data/catalogue.json', request.url).toString(), { headers: { accept: 'application/json' } }));
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

export async function ext2Api(request, env, path, method, url, session) {
  if (String(path).indexOf('ext2/') !== 0) return null;
  const p = String(path).slice(5).split('?')[0].replace(/\/+$/, '');
  const M = String(method || 'GET').toUpperCase();
  const me = session && session.user;

  if (p === 'overview' && M === 'GET') {
    const [s, notifs, card, pk, cp] = await Promise.all([
      schedGet(env), notifList(env), cardbGet(env), pkgsGet(env), couponsGet(env)
    ]);
    const orders = await readJson(env, K_ORDERS, { items: [] });
    const list = (orders && orders.items) || [];
    const today = cairoToday();
    const st = await mailStatus(env);
    return json({
      ok: true, user: me ? me.user : '', today: today,
      unread: (notifs.items || []).filter(function (n) { return !n.read; }).length,
      orders: {
        total: list.length,
        new: list.filter(function (o) { return String(o.status || 'new') === 'new'; }).length,
        today: list.filter(function (o) { return String(o.date || '') === today; }).length
      },
      locked: card.locked !== false,
      packages: (pk.items || []).length, coupons: (cp.items || []).length,
      mail: st, sched: s
    });
  }

  if (p === 'sections' && M === 'GET') {
    const doc = await sectionsDoc(env);
    const draft = await readJson(env, 'sections:draft', null);
    const drafted = !!(draft && Array.isArray(draft.items));
    const view = drafted ? draft : doc;
    return json({
      ok: true, rows: sectionRows(view), hasDraft: drafted,
      live: ((doc.items || []).filter(function (s) { return s.on && s.slug; })).map(function (s) { return s.slug; })
    });
  }
  if (p === 'sections/parent' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await setSectionParent(env, b.id, b.parent);
    if (!r.ok) return json(r, 400);
    const doc = await sectionsDoc(env);
    return json({ ok: true, rows: sectionRows(doc) });
  }

  if (p === 'cardb' && M === 'GET') {
    const cat = await assetCatalogue(env, request);
    if (!cat) return json({ ok: false, error: 'الكتالوج مش متاح دلوقتي' }, 503);
    const r = await cardbRows(env, cat, url.searchParams.get('q') || '');
    return json({ ok: true, rows: r.rows, locked: r.locked, total: r.rows.length });
  }
  if (p === 'cardb/price' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await cardbSetPrice(env, b);
    return json(r, r.ok ? 200 : 400);
  }
  if (p === 'cardb/lock' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await cardbSetLock(env, !!b.locked);
    return json(r);
  }
  if (p === 'import/preview' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await importPreview(env, b.csv || '');
    return json(r, r.ok ? 200 : 400);
  }
  if (p === 'import/apply' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await importApply(env, b.csv || '');
    return json(r, r.ok ? 200 : 400);
  }

  if (p === 'pkgs' && M === 'GET') {
    const d = await pkgsGet(env);
    const card = await cardbGet(env);
    return json({ ok: true, items: d.items || [], locked: card.locked !== false });
  }
  if (p === 'pkgs/save' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await pkgsSave(env, b.item);
    return json(r, r.ok ? 200 : 400);
  }
  if (p === 'pkgs/delete' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await pkgsDelete(env, b.id);
    return json(r, r.ok ? 200 : 400);
  }
  if (p === 'coupons' && M === 'GET') {
    const d = await couponsGet(env);
    const orders = await readJson(env, K_ORDERS, { items: [] });
    const today = cairoToday();
    const items = (d.items || []).map(function (c) {
      const u = couponUse(c, (orders && orders.items) || [], today);
      return Object.assign({}, c, { used: u.used, active: u.ok, why: u.ok ? '' : u.reason });
    });
    return json({ ok: true, items: items, today: today });
  }
  if (p === 'coupons/save' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await couponsSave(env, b.item);
    return json(r, r.ok ? 200 : 400);
  }
  if (p === 'coupons/delete' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await couponsDelete(env, b.id);
    return json(r, r.ok ? 200 : 400);
  }

  if (p === 'sched' && M === 'GET') {
    const s = await schedGet(env);
    const orders = await readJson(env, K_ORDERS, { items: [] });
    return json({ ok: true, sched: s, today: cairoToday(), days: availability(s, (orders && orders.items) || [], 14) });
  }
  if (p === 'sched/save' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await schedSave(env, b.item);
    return json(r, r.ok ? 200 : 400);
  }
  if (p === 'avail' && M === 'GET') {
    const s = await schedGet(env);
    const orders = await readJson(env, K_ORDERS, { items: [] });
    const n = Number(url.searchParams.get('days')) || 21;
    return json({ ok: true, today: cairoToday(), sched: s, days: availability(s, (orders && orders.items) || [], n) });
  }

  if (p === 'orders' && M === 'GET') {
    const q = {
      status: url.searchParams.get('status') || 'all',
      place: url.searchParams.get('place') || 'all',
      text: url.searchParams.get('text') || '',
      from: url.searchParams.get('from') || '',
      to: url.searchParams.get('to') || ''
    };
    const r = await ordersFiltered(env, q);
    return json({ ok: true, total: r.total, items: r.items.slice(0, 500), statuses: STATUSES, places: PLACES, services: SERVICE_AR });
  }
  if (p === 'orders/status' && M === 'POST') {
    const b = await bodyOf(request);
    const id = String(b.id || '');
    const st = String(b.status || '');
    if (!STATUSES.some(function (s) { return s.id === st; })) return json({ ok: false, error: 'حالة غير معروفة' }, 400);
    const doc = await readJson(env, K_ORDERS, { items: [] });
    const items = (doc && doc.items) || [];
    const i = items.map(function (x) { return String(x.id); }).indexOf(id);
    if (i < 0) return json({ ok: false, error: 'الطلب مش موجود' }, 404);
    items[i] = Object.assign({}, items[i], { status: st, updatedAt: nowIso() });
    await writeJson(env, K_ORDERS, Object.assign({}, doc, { items: items, updatedAt: nowIso() }));
    return json({ ok: true, item: items[i] });
  }
  if (p === 'orders/export' && M === 'GET') {
    const q = { status: url.searchParams.get('status') || 'all', place: url.searchParams.get('place') || 'all', text: url.searchParams.get('text') || '' };
    const r = await ordersFiltered(env, q);
    return new Response(ordersCsvExt(r.items), {
      headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="inshield-orders.csv"', 'cache-control': 'no-store' }
    });
  }

  if (p === 'notifs' && M === 'GET') {
    const d = await notifList(env);
    /* إشعارات حجوزات اتمسحت من «الطلبات» بتتنضف هنا لوحدها: الجرس كان
       بيفضل فيه إشعارات لحجوزات مش موجودة. بنمسح بس لما نقرا الطلبات
       بنجاح — لو القراية وقعت منمسحش حاجة. */
    /* إشعار حجز اتمسح من «الطلبات» بيتشال من الجرس تلقائيًا (بموافقة صاحب
       الموقع): الشرط إن الـref بتاعه مش موجود في orders:v1. أي إشعار مرجّعه
       حجز لسه موجود بيتساب زي ما هو. بنمسح بس لما نقرا الطلبات بنجاح —
       لو القراية وقعت منمسحش حاجة. واللي اتمسح بيرجع في الرد عشان يبان. */
    let pruned = [];
    let keptRefs = [];
    try {
      const store = kv(env);
      let ordersDoc = null;
      if (store) ordersDoc = await store.get(K_ORDERS, { type: 'json' });
      if (ordersDoc && Array.isArray(ordersDoc.items)) {
        const live = {};
        ordersDoc.items.forEach(function (x) { live[String(x.id)] = 1; });
        const before = (d.items || []).length;
        d.items = (d.items || []).filter(function (n) {
          if (!n || n.kind !== 'order') return true;
          const ok = live[String(n.ref || '')] === 1;
          if (!ok) pruned.push({ id: n.id, title: n.title, ref: n.ref });
          else keptRefs.push(n.ref);
          return ok;
        });
        if (d.items.length !== before) { d.updatedAt = nowIso(); await writeJson(env, K_NOTIF, d); }
      }
    } catch (e) { /* الفلترة محاولة زيادة: الجرس بيعرض زي ما هو */ }
    return json({ ok: true, items: (d.items || []).slice(0, 100), unread: (d.items || []).filter(function (n) { return !n.read; }).length,
      pruned: pruned, keptRefs: keptRefs });
  }
  if (p === 'notifs/read' && M === 'POST') {
    const b = await bodyOf(request);
    const r = await notifMark(env, b.all ? 'all' : (b.ids || []));
    return json(r);
  }
  if (p === 'mail/test' && M === 'POST') {
    const s = await schedGet(env);
    if (!s.notifyEmail) return json({ ok: false, error: 'اكتب إيميل الإشعارات الأول واحفظ' }, 400);
    const r = await sendMail(env, s.notifyEmail, 'InShield — تجربة إشعار', 'ده إيميل تجربة من لوحة إن شيلد. لو وصل، إشعارات الحجز هتوصل على نفس العنوان.');
    return json(r, r.ok ? 200 : 400);
  }

  return json({ ok: false, error: 'مسار غير معروف' }, 404);
}
