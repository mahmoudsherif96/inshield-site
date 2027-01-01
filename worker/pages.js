/* صفحات نصية بتتعدّل من اللوحة: الخصوصية، الشروط، الخامات، كروت المشاركة، والأدلة.
   ---------------------------------------------------------------------------
   الفكرة: الصفحة بتترسم زي ما هي بالحرف من الكود (نفس التصميم، نفس الوسوم،
   نفس الكلاسات). اللي بيتخزن هو الفرق بس:
     - نص بلوك اتغيّر (وبنحفظ النص الأصلي معاه، فلو الكود اتغيّر البلوك مش
       هيتلوّن بنص قديم غلط)
     - ترتيب البلوكات جوه الأب بتاعها
     - بلوك اتشال، وبلوك اتضاف
   ولو مفيش ولا فرق مخزّن، الصفحة بتطلع من الكود بالحرف — صفر تغيير.

   البلوك = عنصر مابيحتويش عناصر بلوك جواه (p, h1..h6, li, …). الحاوية زي
   <ul> أو <div class="m-head"> مش بلوك، وبتتعرض البلوكات اللي جواها. */

import { commitFiles } from './commit.js';
import { GUIDES } from './guides.js';

const PAGES_KEY = 'pages:v1';
const DRAFT_KEY = 'pages:draft:v1';
const REPO_FILE = 'assets/data/pages-text.json';
const IMG_KEY = 'imgOver:v1';

async function kvJson(env, key) {
  try { return await env.CATALOGUE_KV.get(key, { type: 'json', cacheTtl: 0 }); } catch (e) { return null; }
}

/* صور اتغيّرت من اللوحة: بنحفظ الخريطة (المسار القديم → الجديد) عشان الصفحة
   تفضل تشاور على المسار اللي في الكود، والصورة الجديدة تطلع مكانها. */
export async function readImageOverrides(env) {
  try {
    const doc = await kvJson(env, IMG_KEY);
    return (doc && doc.map) || {};
  } catch (e) { return {}; }
}

export const PAGE_DEFS = [
  { key: 'about', label: 'من نحن', path: '/about' },
  { key: 'screens', label: 'الشاشات والعدادات', path: '/screens' },
  { key: 'garage', label: 'الجراج', path: '/garage' },
  { key: 'privacy', label: 'الخصوصية', path: '/privacy' },
  { key: 'terms', label: 'الشروط والأحكام', path: '/terms' },
  { key: 'material', label: 'الخامات', path: '/material' },
  { key: 'credits', label: 'كروت المشاركة', path: '/credits' },
  { key: 'guide-interior', label: 'دليل: إيه اللي الكيت بيحميه', path: '/guides/interior-protection' },
  { key: 'guide-screens', label: 'دليل: الشاشة', path: '/guides/screens' },
  { key: 'guide-gauges', label: 'دليل: العدادات والكونسول', path: '/guides/gauges-console' },
  { key: 'guide-tpu', label: 'دليل: فيلم TPU', path: '/guides/tpu-film' },
  { key: 'guide-fit', label: 'دليل: كيت عربيتك', path: '/guides/which-kit-fits' },
  { key: 'guide-cut', label: 'دليل: القص بالماكينة مقابل القص بالقطر', path: '/guides/pre-cut-vs-hand-cut-ppf' },
  { key: 'guide-warranty', label: 'دليل: الضمان الإلكتروني', path: '/guides/warranty-system' }
];

const PAGE_BY_KEY = {};
for (const d of PAGE_DEFS) PAGE_BY_KEY[d.key] = d;

export function pageByKey(k) { return PAGE_BY_KEY[String(k || '')] || null; }

/* ---------------- قارئ HTML صغير ----------------
   محتاجين شجرة عشان نعرف مين جوه مين. الصفحات دي متولّدة من الكود، فمفيش
   حالات شاذة زي وسوم مفتوحة ناقصة، بس بنتحمّل أي حالية بسيطة على أي حال. */

const VOID = new Set(['img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);
const BLOCK_TAGS = new Set(['p', 'ul', 'ol', 'li', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'figure', 'blockquote', 'nav', 'header', 'footer', 'main', 'aside', 'form', 'dl', 'dt', 'dd', 'hr']);
const MEDIA = /<(img|iframe|video|audio|button|input|svg|picture|canvas)\b/i;

function parseAttrs(s) {
  const out = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(s))) {
    const k = m[1].toLowerCase();
    out[k] = m[2] != null ? m[2] : m[3] != null ? m[3] : m[4] != null ? m[4] : '';
  }
  return out;
}

function attrStr(attrs) {
  let s = '';
  for (const k of Object.keys(attrs || {})) {
    const v = attrs[k];
    s += ' ' + k + '="' + String(v == null ? '' : v).replace(/"/g, '&quot;') + '"';
  }
  return s;
}

export function parseHTML(html) {
  const root = { type: 'root', children: [] };
  const stack = [root];
  const src = String(html || '');
  let i = 0;
  const push = (n) => stack[stack.length - 1].children.push(n);
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { if (i < src.length) push({ type: 'text', text: src.slice(i) }); break; }
    if (lt > i) push({ type: 'text', text: src.slice(i, lt) });
    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt);
      const stop = end < 0 ? src.length : end + 3;
      push({ type: 'raw', html: src.slice(lt, stop) });
      i = stop;
      continue;
    }
    const gt = src.indexOf('>', lt);
    if (gt < 0) { push({ type: 'text', text: src.slice(lt) }); break; }
    const inside = src.slice(lt + 1, gt);
    if (inside[0] === '/') {
      const tag = inside.slice(1).trim().toLowerCase();
      for (let d = stack.length - 1; d > 0; d--) {
        if (stack[d].tag === tag) { stack.length = d; break; }
      }
      i = gt + 1;
      continue;
    }
    const selfClose = inside.endsWith('/');
    const body = selfClose ? inside.slice(0, -1) : inside;
    const sp = body.search(/\s/);
    const tag = (sp < 0 ? body : body.slice(0, sp)).toLowerCase();
    const attrs = sp < 0 ? {} : parseAttrs(body.slice(sp));
    const node = { type: 'el', tag: tag, attrs: attrs, children: [] };
    push(node);
    if (!selfClose && !VOID.has(tag)) stack.push(node);
    i = gt + 1;
  }
  return root.children;
}

export function serialize(nodes) {
  let s = '';
  for (const n of nodes || []) {
    if (n.type === 'text') s += n.text;
    else if (n.type === 'raw') s += n.html;
    else if (n.type === 'el') {
      s += '<' + n.tag + attrStr(n.attrs) + '>';
      if (VOID.has(n.tag)) continue;
      s += serialize(n.children) + '</' + n.tag + '>';
    }
  }
  return s;
}

function textOf(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text;
  if (node.type === 'raw') return '';
  return (node.children || []).map(textOf).join('');
}

function unesc(s) {
  return String(s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0*39;/g, "'").replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* نص البلوك زي ما اللوحة بتعرضه: اللينكات بتتحوّل لـ[الكلام](اللينك) والتخين
   لـ**الكلام**، وأي وسم تاني بيتشال. الرجوع بالعكس في inlineHtml. */
function blockText(node) {
  let out = '';
  for (const c of node.children || []) {
    if (c.type === 'text') { out += unesc(c.text); continue; }
    if (c.type === 'raw') continue;
    if (c.tag === 'a') {
      const t = unesc(textOf(c)).trim();
      const href = c.attrs.href || '';
      out += href ? '[' + t + '](' + href + ')' : t;
      continue;
    }
    if (c.tag === 'br') { out += '\n'; continue; }
    if (c.tag === 'strong' || c.tag === 'b') { out += '**' + blockText(c) + '**'; continue; }
    out += blockText(c);
  }
  return out.replace(/\s+/g, ' ').trim();
}

function inlineHtml(text) {
  const parts = [];
  const src = String(text == null ? '' : text);
  const re = /\[([^\]\n]{1,300})\]\(([^)\s]{1,500})\)/g;
  let last = 0, m;
  const addText = (t) => {
    if (!t) return;
    /* **تخين** جوه النص العادي */
    const bits = t.split(/(\*\*[^*\n]{1,300}\*\*)/g);
    for (const b of bits) {
      if (!b) continue;
      if (/^\*\*[\s\S]+\*\*$/.test(b)) parts.push('<strong>' + esc(b.slice(2, -2)) + '</strong>');
      else parts.push(esc(b));
    }
  };
  while ((m = re.exec(src))) {
    addText(src.slice(last, m.index));
    const url = m[2];
    if (/^(https?:\/\/|\/)/i.test(url)) {
      parts.push('<a href="' + esc(url).replace(/"/g, '&quot;') + '">' + esc(m[1]) + '</a>');
    } else {
      addText(m[0]);
    }
    last = m.index + m[0].length;
  }
  addText(src.slice(last));
  return parts.join('');
}

/* ---------------- الشجرة والبلوكات ---------------- */

function isLeaf(node) {
  if (node.type !== 'el') return false;
  return !(node.children || []).some((c) => c.type === 'el' && BLOCK_TAGS.has(c.tag));
}

function walk(nodes, parentId, visit) {
  let elIndex = 0;
  for (const n of nodes) {
    if (n.type !== 'el') continue;
    const id = parentId ? parentId + '.' + elIndex : String(elIndex);
    elIndex++;
    n._id = id;
    visit(n, id);
    if (!isLeaf(n)) walk(n.children || [], id, visit);
  }
}

/* قايمة البلوكات اللي اللوحة بتعرضها، بالترتيب اللي الزائر بيشوفه. */
function attrsToStr(a) {
  const out = [];
  for (const k of Object.keys(a || {})) out.push(k + '="' + String(a[k]).replace(/"/g, '&quot;') + '"');
  return out.join(' ');
}

export function blocksOf(rootInner, enMap) {
  const nodes = parseHTML(rootInner);
  const out = [];
  walk(nodes, '', (n, id) => {
    if (!isLeaf(n)) return;
    if (n.tag === 'br' || n.tag === 'hr') return;
    const raw = serialize(n.children) + (n.tag === 'img' ? '<img ' + attrsToStr(n.attrs) + '>' : '');
    const locked = MEDIA.test(raw) || n.tag === 'img';
    const key = n.attrs['data-i18n'] || n.attrs['data-i18n-html'] || '';
    const ar = locked ? unesc(textOf(n)).trim() : blockText(n);
    const imgs = [];
    if (locked) {
      const re = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi;
      let m;
      while ((m = re.exec(raw))) imgs.push(m[1]);
    }
    if (!ar && !imgs.length) return;
    const en = key && enMap ? String(enMap[key] || '') : '';
    const img = imgs[0] || '';
    out.push({
      id: id,
      tag: n.tag,
      cls: n.attrs.class || '',
      ar: ar,
      en: en,
      key: key,
      locked: locked,
      img: img,
      imgs: imgs
    });
  });
  return out;
}

/* تطبيق الفروق على شجرة الصفحة. بيرجّع HTML الداخل بتاع الجذر. */
export function applyOps(rootInner, ops, opts) {
  const o = ops || {};
  /* لغة الزائر: لو إنجليزي وفيه نص إنجليزي مكتوب في البانل بنستخدمه، وإلا العربي
     زي ما هو. الخانة الفاضية = مفيش تغيير. */
  const wantEn = !!(opts && opts.lang === 'en');
  const pickText = function (t) {
    if (!t) return '';
    if (wantEn && typeof t.en === 'string' && t.en.trim()) return t.en;
    return typeof t.ar === 'string' ? t.ar : '';
  };
  const text = o.text || {};
  const order = o.order || {};
  const del = {};
  for (const id of (o.del || [])) del[String(id)] = 1;
  const adds = {};
  for (const a of (o.add || [])) {
    const after = String(a.after || '');
    (adds[after] = adds[after] || []).push(a);
  }
  const nodes = parseHTML(rootInner);
  walk(nodes, '', () => {});

  function apply(nodesList) {
    const out = [];
    for (const n of nodesList) {
      if (n.type !== 'el') { out.push(n); continue; }
      if (del[n._id]) { pushAdds(out, n._id); continue; }
      if (isLeaf(n)) {
        const t = text[n._id];
        const chosen = t ? pickText(t) : '';
        if (t && typeof t.ar === 'string') {
          const cur = blockText(n).trim();
          const base = String(t.base == null ? '' : t.base).trim();
          /* لو النص الأصلي في الكود اتغيّر، التعديل القديم مش بيتطبق — أحسن من
             إنه يكتب فوق نص تاني خالص. */
          if (!base || base === cur) {
            const attrs = Object.assign({}, n.attrs);
            delete attrs['data-i18n'];
            delete attrs['data-i18n-html'];
            attrs['data-ar'] = typeof t.ar === 'string' ? t.ar : '';
            attrs['data-en'] = typeof t.en === 'string' ? t.en : '';
            attrs['data-pgt'] = '1';
            n.attrs = attrs;
            n.children = chosen.trim() ? [{ type: 'raw', html: inlineHtml(chosen) }] : [];
          }
        }
        out.push(n);
        pushAdds(out, n._id);
        continue;
      }
      /* حاوية: ترتيب الأولاد لو متخزن، وبعدين ننزل جواها */
      let kids = n.children || [];
      const ord = order[n._id];
      if (Array.isArray(ord) && ord.length) {
        const byId = {};
        for (const k of kids) if (k.type === 'el' && k._id) byId[k._id] = k;
        const seen = {};
        const reordered = [];
        for (const id of ord) {
          const k = byId[String(id)];
          if (k && !seen[String(id)]) { reordered.push(k); seen[String(id)] = 1; }
        }
        for (const k of kids) {
          if (k.type !== 'el' || !k._id || !seen[k._id]) reordered.push(k);
        }
        kids = reordered;
        n.children = kids;
        /* إعادة ترتيب بتغيّر مسارات الأولاد، فلازم نعيد الترقيم قبل النزول */
        walk(n.children, n._id, () => {});
      }
      n.children = apply(n.children);
      out.push(n);
    }
    return out;
  }

  function pushAdds(out, afterId) {
    const list = adds[afterId];
    if (!list) return;
    for (const a of list) {
      const tag = String(a.tag || 'p').toLowerCase();
      const okTag = ['p', 'h2', 'h3', 'li'].indexOf(tag) > -1 ? tag : 'p';
      const addTxt = wantEn && String(a.en || '').trim() ? String(a.en) : String(a.ar || '');
      const node = {
        type: 'el',
        tag: okTag,
        attrs: { 'data-ar': String(a.ar || ''), 'data-en': String(a.en || ''), 'data-pgt': '1' },
        children: addTxt.trim() ? [{ type: 'raw', html: inlineHtml(addTxt) }] : []
      };
      out.push(node);
    }
  }

  return serialize(apply(nodes));
}

/* ---------------- الجذر في الصفحة ---------------- */
/* بنلاقي العنصر اللي عليه data-pg="<key>" وبنجيب الداخل بتاعه. */
export function findRoot(html, key) {
  const src = String(html || '');
  const needle = 'data-pg="' + key + '"';
  const at = src.indexOf(needle);
  if (at < 0) return null;
  const open = src.lastIndexOf('<', at);
  if (open < 0) return null;
  const gt = src.indexOf('>', at);
  if (gt < 0) return null;
  const tagMatch = /^<([a-zA-Z0-9]+)/.exec(src.slice(open, gt));
  if (!tagMatch) return null;
  const tag = tagMatch[1].toLowerCase();
  const innerStart = gt + 1;
  const re = new RegExp('<(/?)' + tag + '\\b[^>]*>', 'gi');
  re.lastIndex = innerStart;
  let depth = 1, m;
  while ((m = re.exec(src))) {
    if (m[1]) depth--; else depth++;
    if (depth === 0) return { open: open, innerStart: innerStart, innerEnd: m.index, end: m.index + m[0].length, tag: tag };
  }
  return null;
}

export function rootInner(html, key) {
  const r = findRoot(html, key);
  return r ? html.slice(r.innerStart, r.innerEnd) : null;
}

export function replaceRootInner(html, key, inner) {
  const r = findRoot(html, key);
  if (!r) return html;
  return html.slice(0, r.innerStart) + inner + html.slice(r.innerEnd);
}

/* ---------------- التخزين ---------------- */
let PG_MEM = { raw: null, at: 0, doc: null };

export async function readPagesDoc(env) {
  if (!env.CATALOGUE_KV) return { pages: {} };
  const now = Date.now();
  if (PG_MEM.raw === env.CATALOGUE_KV && now - PG_MEM.at < 30000) return PG_MEM.doc;
  let doc = { pages: {} };
  try {
    const got = await env.CATALOGUE_KV.get(PAGES_KEY, { type: 'json', cacheTtl: 30 });
    if (got && typeof got === 'object' && got.pages && typeof got.pages === 'object') doc = got;
  } catch (e) { doc = { pages: {} }; }
  if (!Object.keys(doc.pages || {}).length) {
    /* مفيش تعديلات في التخزين: بنقرا نسخة الريبو اللي بتتحط مع كل ديبلوي،
       عشان التعديل يفضل موجود حتى لو التخزين اتمسح. */
    try {
      const res = await env.ASSETS.fetch(new Request('https://site.local/' + REPO_FILE, { headers: { accept: 'application/json' } }));
      if (res && res.ok) {
        const seed = await res.json();
        if (seed && seed.pages && typeof seed.pages === 'object') doc = { pages: seed.pages };
      }
    } catch (e) {}
  }
  PG_MEM = { raw: env.CATALOGUE_KV, at: now, doc: doc };
  return doc;
}

export function forgetPages() { PG_MEM = { raw: null, at: 0, doc: null }; }

/* مسودة صفحات الموقع: كل صفحة ليها مسودة لوحدها، والموقع مش بيشوفها.
   «انشر» بينقل مسودة الصفحة على المنشور ويكتب الملف اللي البناء بيقراه. */
const PAGES_DRAFT = 'pages:draft:live';
let PGD_MEM = { raw: null, at: 0, doc: null };
export async function readPagesDraft(env) {
  /* من غير كاش في الذاكرة: المسودة بتتقرا بعد الحفظ على طول، وأي كاش هنا
     بيخلي اللوحة تعرض قيم قديمة بعد ما تحفظ. المسودة قراية واحدة رخيصة. */
  if (!env.CATALOGUE_KV) return { pages: {} };
  let doc = { pages: {} };
  try {
    const got = await env.CATALOGUE_KV.get(PAGES_DRAFT, { type: 'json', cacheTtl: 0 });
    if (got && typeof got === 'object' && got.pages && typeof got.pages === 'object') doc = got;
  } catch (e) { doc = { pages: {} }; }
  return doc;
}
export function forgetPagesDraft() { PGD_MEM = { raw: null, at: 0, doc: null }; }
async function writePagesDraft(env, doc) {
  await env.CATALOGUE_KV.put(PAGES_DRAFT, JSON.stringify({ v: 1, pages: (doc && doc.pages) || {}, updatedAt: new Date().toISOString() }));
  forgetPagesDraft();
}
async function putPageInDraft(env, key, patch) {
  const d = await readPagesDraft(env);
  const pages = Object.assign({}, d.pages || {});
  const prev = pages[key] || {};
  const next = Object.assign({}, prev, patch, { updatedAt: new Date().toISOString() });
  if (next.ops && opsEmpty(next.ops)) delete next.ops;
  if (next.meta && !Object.keys(next.meta).length) delete next.meta;
  if (!next.ops && !next.meta) delete pages[key]; else pages[key] = next;
  await writePagesDraft(env, { pages: pages });
  return pages[key] || null;
}

export function opsFor(doc, key) {
  const p = (doc && doc.pages && doc.pages[key]) || null;
  return p && p.ops ? p.ops : null;
}

/* الميتا (عنوان ووصف الصفحة في جوجل) بتتخزن مع نفس مدخل الصفحة، جنب
   تعديلات النص. اللي مش متكتب بيرجع للكود زي ما هو. */
const META_FIELDS = ['title', 'desc', 'titleEn', 'descEn'];

export function metaFor(doc, key) {
  const p = (doc && doc.pages && doc.pages[key]) || null;
  const m = (p && p.meta) || null;
  if (!m) return null;
  const out = {};
  for (const k of META_FIELDS) {
    const v = String(m[k] == null ? '' : m[k]).trim();
    if (v) out[k] = v.slice(0, 300);
  }
  return Object.keys(out).length ? out : null;
}

export async function pageMetaOverrides(env, key) {
  if (!key) return null;
  try { return metaFor(await readPagesDoc(env), key); } catch (e) { return null; }
}

function cleanOps(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const text = {};
  if (o.text && typeof o.text === 'object') {
    let n = 0;
    for (const k of Object.keys(o.text)) {
      if (n >= 800) break;
      const v = o.text[k] || {};
      const ar = String(v.ar == null ? '' : v.ar).slice(0, 4000);
      const en = String(v.en == null ? '' : v.en).slice(0, 4000);
      const base = String(v.base == null ? '' : v.base).slice(0, 4000);
      if (!ar.trim()) continue;
      text[String(k).slice(0, 40)] = { ar: ar, en: en, base: base };
      n++;
    }
  }
  const order = {};
  if (o.order && typeof o.order === 'object') {
    for (const k of Object.keys(o.order)) {
      const arr = Array.isArray(o.order[k]) ? o.order[k].slice(0, 400).map(function (x) { return String(x).slice(0, 40); }) : [];
      if (arr.length) order[String(k).slice(0, 40)] = arr;
    }
  }
  const del = Array.isArray(o.del) ? o.del.slice(0, 400).map(function (x) { return String(x).slice(0, 40); }) : [];
  const add = Array.isArray(o.add) ? o.add.slice(0, 200).map(function (a) {
    const tag = ['p', 'h2', 'h3', 'li'].indexOf(String((a || {}).tag || '').toLowerCase()) > -1 ? String(a.tag).toLowerCase() : 'p';
    return {
      after: String((a || {}).after || '').slice(0, 40),
      tag: tag,
      ar: String((a || {}).ar == null ? '' : a.ar).slice(0, 4000),
      en: String((a || {}).en == null ? '' : a.en).slice(0, 4000)
    };
  }).filter(function (a) { return a.ar.trim(); }) : [];
  return { text: text, order: order, del: del, add: add };
}

export function opsEmpty(ops) {
  const o = ops || {};
  return !Object.keys(o.text || {}).length && !Object.keys(o.order || {}).length &&
    !(o.del || []).length && !(o.add || []).length;
}

/* ---------------- قاموس الترجمة اللي في app.js ----------------
   عشان اللوحة تقترح الإنجليزي الصح للبلوك اللي بيتعدّل بدل ما تسيبه فاضي. */
let I18N_MEM = { at: 0, map: null };

export async function readI18nMap(env) {
  const now = Date.now();
  if (I18N_MEM.map && now - I18N_MEM.at < 600000) return I18N_MEM.map;
  const map = {};
  try {
    /* الباندل الحالي الأول، والقديم كخط تاني: القاموس اللي في الباندل القديم
       بيبقى ناقص، فاقتراحات الإنجليزي في اللوحة بتطلع فاضية. */
    let src = '';
    for (const f of ['app-20261232g.js', 'app-20261231g.js']) {
      try {
        const res = await env.ASSETS.fetch(new Request('https://site.local/assets/js/' + f, { headers: { accept: 'application/javascript' } }));
        if (res && res.ok) { src = await res.text(); if (src) break; }
      } catch (e) { /* جرّب اللي بعده */ }
    }
    if (src) {
      const re = /"([a-zA-Z0-9._-]{2,60})"\s*:\s*\[\s*("(?:[^"\\]|\\.)*")\s*,\s*("(?:[^"\\]|\\.)*")\s*\]/g;
      let m, n = 0;
      while ((m = re.exec(src)) && n < 4000) {
        try { map[m[1]] = JSON.parse(m[3]); n++; } catch (e) {}
      }
    }
  } catch (e) {}
  I18N_MEM = { at: now, map: map };
  return map;
}

/* ---------------- اللف على الرد ----------------
   بيتنادى من withTexts بعد استبدال النصوص. لو الصفحة فيها data-pg، بنطبّق
   فروق التعديل بتاعتها. مفيش تعديلات = نفس الـHTML بالحرف. */
export async function applyPageBlocks(env, request, html) {
  try {
    if (!html || html.indexOf('data-pg="') < 0) return html;
    const doc = await readPagesDoc(env);
    const pages = (doc && doc.pages) || {};
    let draft = null;
    try {
      const tok = new URL(request.url).searchParams.get('pgpv');
      if (tok) {
        const d = await env.CATALOGUE_KV.get(DRAFT_KEY, { type: 'json', cacheTtl: 0 });
        if (d && d.token && d.token === tok) draft = d;
      }
    } catch (e) { draft = null; }
    let out = html;
    for (const def of PAGE_DEFS) {
      if (out.indexOf('data-pg="' + def.key + '"') < 0) continue;
      let ops = opsFor(doc, def.key);
      if (draft && draft.page === def.key) ops = cleanOps(draft.ops);
      if (!ops || opsEmpty(ops)) continue;
      const inner = rootInner(out, def.key);
      if (inner == null) continue;
      let next;
      let lang = 'ar';
      try { lang = /(?:^|;\s*)inshield_lang=en(?:;|$)/.test(request.headers.get('cookie') || '') ? 'en' : 'ar'; } catch (e) { lang = 'ar'; }
      try { next = applyOps(inner, ops, { lang: lang }); } catch (e) { next = null; }
      if (next == null) continue;
      out = replaceRootInner(out, def.key, next);
    }
    return out;
  } catch (e) {
    return html;
  }
}

/* ---------------- ترتيب لينكات «دليل الحماية» في الفوتر ----------------
   الفوتر نفسه في index.html، والترتيب بيتحفظ في التخزين + ملف في الريبو.
   بنعيد ترتيب اللينكات بس، من غير ما نلمس أي وسم تاني. */
const FOOT_KEY = 'footGuide:v1';
const FOOT_FILE = 'assets/data/footer-guides.json';
const FOOT_NAV = '<nav class="foot-col" aria-label="دليل الحماية">';

export async function readFooterOrder(env) {
  try {
    const doc = await kvJson(env, FOOT_KEY);
    if (doc && Array.isArray(doc.order) && doc.order.length) return doc.order;
  } catch (e) {}
  try {
    const res = await env.ASSETS.fetch(new Request('https://site.local/' + FOOT_FILE, { headers: { accept: 'application/json' } }));
    if (res && res.ok) {
      const seed = await res.json();
      if (seed && Array.isArray(seed.order)) return seed.order;
    }
  } catch (e) {}
  return null;
}

export function footerLinksFrom(html) {
  const i = html.indexOf(FOOT_NAV);
  if (i < 0) return [];
  const j = html.indexOf('</nav>', i);
  if (j < 0) return [];
  const inner = html.slice(i + FOOT_NAV.length, j);
  const out = [];
  const re = /<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(inner))) {
    const label = m[2].replace(/<[^>]*>/g, '').trim();
    if (m[1] && label) out.push({ href: m[1], label: label });
  }
  return out;
}

export async function applyFooterOrder(env, html) {
  try {
    if (!html || html.indexOf(FOOT_NAV) < 0) return html;
    let order = await readFooterOrder(env);
    if (!Array.isArray(order)) order = [];
    const i = html.indexOf(FOOT_NAV);
    const j = html.indexOf('</nav>', i);
    if (j < 0) return html;
    const inner = html.slice(i + FOOT_NAV.length, j);
    const headM = inner.match(/<h3[\s\S]*?<\/h3>/);
    const head = headM ? headM[0] : '';
    const rest = head ? inner.slice(inner.indexOf(head) + head.length) : inner;
    const items = [];
    const re = /<a\b[^>]*>[\s\S]*?<\/a>/g;
    let m;
    while ((m = re.exec(rest))) items.push(m[0]);
    if (items.length < 2) return html;
    const byHref = {};
    items.forEach(function (a) { const h = (a.match(/href="([^"]*)"/) || [])[1]; if (h && !byHref[h]) byHref[h] = a; });
    const out = [];
    const seen = {};
    order.forEach(function (h) { if (byHref[h] && !seen[h]) { out.push(byHref[h]); seen[h] = 1; } });
    items.forEach(function (a) { const h = (a.match(/href="([^"]*)"/) || [])[1] || ''; if (!seen[h]) { out.push(a); seen[h] = 1; } });
    /* الأدلة اللي بتتضاف من اللوحة مالهاش لينك ثابت في الفوتر، فبنضيفها هنا. */
    try {
      const gm = await guideMapFor(env);
      for (const key of Object.keys(gm.map)) {
        const g = gm.map[key];
        if (!g || !g.custom) continue;
        const href = '/' + key;
        if (seen[href]) continue;
        out.push('<a href="' + href + '">' + String(g.crumbs && g.crumbs[1] ? g.crumbs[1].name : (g.title || key)).replace(/</g, '&lt;') + '</a>');
        seen[href] = 1;
      }
    } catch (e) {}
    return html.slice(0, i + FOOT_NAV.length) + '\n' + head + '\n' + out.join('\n') + '\n' + html.slice(j);
  } catch (e) {
    return html;
  }
}

/* ---------------- أدلة بتتضاف من اللوحة ----------------
   الأدلة المكتوبة في الكود بتفضل زي ما هي. اللي بيتعمل من اللوحة بيتخزن هنا:
   العنوان والوصف (الميتا) والبلوكات. الرابط (slug) بيتقفل بعد أول نشر، ولو
   اتغيّر بيدخل في خريطة redirects فاللينك القديم يفضل شغال. */
const GUIDES_KEY = 'guides:v1';
const GUIDES_FILE = 'assets/data/guides-custom.json';
let GM_MEM = { at: 0, env: null, val: null };

function today() { return new Date().toISOString().slice(0, 10); }

function slugifyGuide(s) {
  return String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

function cleanBlock(b) {
  const tag = ['p', 'h2', 'h3', 'li', 'img'].indexOf(String((b || {}).tag || '').toLowerCase()) > -1 ? String(b.tag).toLowerCase() : 'p';
  if (tag === 'img') {
    const src = String((b || {}).src || '');
    if (!/^\/assets\/img\/[\w./-]+\.(jpe?g|png|webp)$/i.test(src)) return null;
    return { tag: 'img', src: src, alt: String(b.alt || '').slice(0, 200) };
  }
  const ar = String((b || {}).ar == null ? '' : b.ar).slice(0, 4000);
  if (!ar.trim()) return null;
  return { tag: tag, ar: ar, en: String((b || {}).en == null ? '' : b.en).slice(0, 4000) };
}

function cleanGuide(g) {
  const slug = slugifyGuide((g || {}).slug || '');
  if (!slug) return null;
  const blocks = Array.isArray((g || {}).blocks) ? g.blocks.slice(0, 300).map(cleanBlock).filter(Boolean) : [];
  const faq = Array.isArray((g || {}).faq) ? g.faq.slice(0, 20).map(function (x) {
    const q = String((x || {}).q || '').slice(0, 300).trim();
    const a = String((x || {}).a || '').slice(0, 1200).trim();
    return (q && a) ? { q: q, a: a } : null;
  }).filter(Boolean) : [];
  return {
    slug: slug,
    h1: String((g || {}).h1 || '').slice(0, 200),
    label: String((g || {}).label || '').slice(0, 60),
    title: String((g || {}).title || '').slice(0, 200),
    desc: String((g || {}).desc || '').slice(0, 400),
    titleEn: String((g || {}).titleEn || '').slice(0, 200),
    descEn: String((g || {}).descEn || '').slice(0, 400),
    blocks: blocks,
    faq: faq,
    datePublished: String((g || {}).datePublished || '').slice(0, 10) || today(),
    dateModified: String((g || {}).dateModified || '').slice(0, 10) || today(),
    locked: !!(g || {}).locked
  };
}

function normalizeGuidesDoc(d) {
  const out = { v: 1, list: [], hidden: [], redirects: {} };
  if (d && Array.isArray(d.list)) out.list = d.list.map(cleanGuide).filter(Boolean);
  if (d && Array.isArray(d.hidden)) out.hidden = d.hidden.map(function (x) { return String(x).slice(0, 200); });
  if (d && d.redirects && typeof d.redirects === 'object') {
    for (const k of Object.keys(d.redirects)) out.redirects[String(k).slice(0, 200)] = String(d.redirects[k]).slice(0, 200);
  }
  return out;
}

export async function readGuidesDoc(env) {
  try {
    const doc = await kvJson(env, GUIDES_KEY);
    if (doc && (Array.isArray(doc.list) || Array.isArray(doc.hidden))) return normalizeGuidesDoc(doc);
  } catch (e) {}
  try {
    const res = await env.ASSETS.fetch(new Request('https://site.local/' + GUIDES_FILE, { headers: { accept: 'application/json' } }));
    if (res && res.ok) return normalizeGuidesDoc(await res.json());
  } catch (e) {}
  return { v: 1, list: [], hidden: [], redirects: {} };
}

function guideInline(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g, '<a href="$2">$1</a>');
}

export function renderGuideBody(g) {
  const parts = [];
  let items = [];
  function flush() {
    if (!items.length) return;
    parts.push('<ul class="guide-list">' + items.join('') + '</ul>');
    items = [];
  }
  for (const b of ((g && g.blocks) || [])) {
    if (b.tag === 'li') { items.push('<li>' + guideInline(b.ar) + '</li>'); continue; }
    flush();
    if (b.tag === 'img') {
      parts.push('<div class="guide-photos" style="grid-template-columns:1fr"><img src="' + b.src + '" alt="' + String(b.alt || '').replace(/"/g, '&quot;') + '" style="aspect-ratio:auto;background:#fff" loading="lazy"></div>');
    } else if (b.tag === 'h2') {
      parts.push('<h2>' + guideInline(b.ar) + '</h2>');
    } else if (b.tag === 'h3') {
      parts.push('<h3>' + guideInline(b.ar) + '</h3>');
    } else {
      parts.push('<p>' + guideInline(b.ar) + '</p>');
    }
  }
  flush();
  if (g && Array.isArray(g.faq) && g.faq.length) {
    parts.push('<h2>أسئلة شائعة</h2>');
    for (const f of g.faq) {
      parts.push('<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0">' +
        '<summary style="cursor:pointer;font-weight:600">' + guideInline(f.q) + '</summary>' +
        '<p style="margin:8px 0 0">' + guideInline(f.a) + '</p></details>');
    }
  }
  const h1 = String((g && (g.h1 || g.title)) || '');
  return '<article class="guide">\n<h1>' + guideInline(h1) + '</h1>\n' + parts.join('\n') + '\n</article>';
}

/* خريطة الأدلة النهائية: اللي في الكود ناقص المخفي، زايد اللي من اللوحة. */
export async function guideMapFor(env) {
  const now = Date.now();
  if (GM_MEM.val && GM_MEM.env === env && now - GM_MEM.at < 20000) return GM_MEM.val;
  const doc = await readGuidesDoc(env);
  const map = {};
  const paths = [];
  const hidden = {};
  (doc.hidden || []).forEach(function (h) { hidden[h] = 1; });
  for (const key of Object.keys(GUIDES)) {
    if (hidden[key]) continue;
    map[key] = GUIDES[key];
    paths.push('/' + key);
  }
  for (const g of doc.list) {
    const key = 'guides/' + g.slug;
    if (hidden[key]) continue;
    map[key] = {
      title: g.title || (g.h1 ? g.h1 + ' | إن شيلد' : 'إن شيلد'),
      desc: g.desc || '',
      titleEn: g.titleEn || g.title || '',
      descEn: g.descEn || '',
      datePublished: g.datePublished,
      dateModified: g.dateModified,
      crumbs: [{ name: 'الرئيسية', path: '/' }, { name: g.label || String(g.h1 || g.title || g.slug).slice(0, 45), path: '/' + key }],
      body: renderGuideBody(g),
      faq: g.faq || [],
      custom: true
    };
    if (paths.indexOf('/' + key) < 0) paths.push('/' + key);
  }
  const val = { map: map, paths: paths, redirects: doc.redirects || {}, doc: doc };
  GM_MEM = { at: now, env: env, val: val };
  return val;
}

/* ---------------- واجهة اللوحة ---------------- */
export async function pagesApi(path, method, request, env, opts) {
  const canPublish = !!(opts && opts.canPublish);

  if (path === 'pages/text' && method === 'GET') {
    let pageKey = '';
    try { pageKey = new URL(request.url).searchParams.get('page') || ''; } catch (e) {}
    const def = pageByKey(pageKey);
    if (!def) return { ok: false, error: 'صفحة مش معروفة' };
    const doc = await readPagesDoc(env);
    const enMap = await readI18nMap(env);
    /* البلوكات الافتراضية: من الكود زي ما هو (من غير أي تعديل مخزّن). */
    /* البلوكات الافتراضية بتيجي من نفس كود الصفحة (index.js بيبعتها)، مش من
       قايمة يدوية — فاللي في اللوحة هو اللي على الصفحة بالحرف. */
    const inner = opts && typeof opts.pageInner === 'function' ? await opts.pageInner(def.key) : null;
    if (inner == null) return { ok: false, error: 'الصفحة دي مش متظبطة للتعديل (مفيش جذر)' };
    const blocks = blocksOf(inner, enMap);
    const draftDoc = await readPagesDraft(env);
    const dOps = opsFor(draftDoc, def.key);
    const dMeta = metaFor(draftDoc, def.key);
    const hasDraft = !!(dOps || dMeta);
    return {
      ok: true,
      page: def.key,
      label: def.label,
      path: def.path,
      blocks: blocks,
      ops: dOps || opsFor(doc, def.key) || null,
      meta: hasDraft ? dMeta : metaFor(doc, def.key),
      hasDraft: hasDraft,
      pages: PAGE_DEFS.map(function (d) { return { key: d.key, label: d.label, path: d.path }; }),
      canPublish: canPublish
    };
  }

  if (path === 'pages/text/save' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات غير مقروءة' }; }
    const def = pageByKey(body && body.page);
    if (!def) return { ok: false, error: 'صفحة مش معروفة' };
    if (!env.CATALOGUE_KV) return { ok: false, error: 'مخزن الإعدادات مش مربوط' };
    /* الحفظ بقى في المسودة بس: الموقع مش بيتغيّر غير لما ينشر. */
    const ops = cleanOps(body && body.ops);
    await putPageInDraft(env, def.key, { ops: ops });
    return { ok: true, page: def.key, changed: !opsEmpty(ops), draft: true, blocks: Object.keys(ops.text || {}).length };
  }

  if (path === 'pages/meta/save' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات مش مقروءة' }; }
    const def = pageByKey(body && body.page);
    if (!def) return { ok: false, error: 'صفحة مش معروفة' };
    if (!env.CATALOGUE_KV) return { ok: false, error: 'مخزن الإعدادات مش مربوط' };
    const raw = (body && body.meta) || {};
    const meta = {};
    for (const k of META_FIELDS) {
      const v = String(raw[k] == null ? '' : raw[k]).trim().slice(0, 300);
      if (v) meta[k] = v;
    }
    await putPageInDraft(env, def.key, { meta: meta });
    return { ok: true, page: def.key, meta: meta, draft: true };
  }

  if (path === 'guides/list' && method === 'GET') {
    const doc = await readGuidesDoc(env);
    const gm = await guideMapFor(env);
    const builtin = Object.keys(GUIDES).map(function (k) {
      return { key: k, slug: k.replace(/^guides\//, ''), path: '/' + k, title: GUIDES[k].title, builtin: true, hidden: (doc.hidden || []).indexOf(k) > -1 };
    });
    return { ok: true, builtin: builtin, custom: doc.list, canPublish: canPublish, paths: gm.paths.length };
  }

  if (path === 'guides/save' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات مش مقروءة' }; }
    if (!env.CATALOGUE_KV) return { ok: false, error: 'مخزن الإعدادات مش مربوط' };
    const doc = await readGuidesDoc(env);
    const incoming = cleanGuide(body && body.guide);
    if (!incoming) return { ok: false, error: 'الرابط (slug) مش صالح — استخدم حروف إنجليزي وأرقام وشرطات' };
    if (!incoming.h1.trim()) return { ok: false, error: 'اكتب عنوان الدليل' };
    if (!incoming.blocks.length) return { ok: false, error: 'الدليل فاضي — زوّد فقرة واحدة على الأقل' };
    const idx = doc.list.map(function (g) { return g.slug; }).indexOf(incoming.slug);
    if (idx > -1) {
      const prev = doc.list[idx];
      if (prev.locked && body && body.prevSlug && slugifyGuide(body.prevSlug) !== incoming.slug) {
        return { ok: false, error: 'الرابط مقفول بعد النشر. عايز تغيّره؟ اعمله من «غيّر الرابط» عشان اللينك القديم يفضل شغال.' };
      }
      incoming.locked = prev.locked || false;
      incoming.datePublished = prev.datePublished || incoming.datePublished;
      incoming.dateModified = today();
      doc.list[idx] = incoming;
    } else {
      const clash = Object.keys(GUIDES).map(function (k) { return k.replace(/^guides\//, ''); }).indexOf(incoming.slug);
      if (clash > -1) return { ok: false, error: 'الرابط ده مستخدم في دليل موجود' };
      doc.list.push(incoming);
    }
    await env.CATALOGUE_KV.put(GUIDES_KEY, JSON.stringify(doc));
    GM_MEM = { at: 0, env: null, val: null };
    return { ok: true, guide: incoming };
  }

  if (path === 'guides/rename-slug' && method === 'POST') {
    if (!canPublish) return { ok: false, error: 'تغيير الروابط مش من صلاحياتك' };
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات مش مقروءة' }; }
    const from = slugifyGuide(body && body.from);
    const to = slugifyGuide(body && body.to);
    if (!from || !to) return { ok: false, error: 'الرابط مش صالح' };
    const doc = await readGuidesDoc(env);
    const idx = doc.list.map(function (g) { return g.slug; }).indexOf(from);
    if (idx < 0) return { ok: false, error: 'الدليل مش موجود' };
    doc.list[idx].slug = to;
    doc.redirects['/guides/' + from] = '/guides/' + to;
    await env.CATALOGUE_KV.put(GUIDES_KEY, JSON.stringify(doc));
    GM_MEM = { at: 0, env: null, val: null };
    return { ok: true, slug: to, redirect: doc.redirects['/guides/' + from] };
  }

  if (path === 'guides/delete' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات مش مقروءة' }; }
    const slug = String(body && body.slug || '');
    if (!slug) return { ok: false, error: 'اختار دليل' };
    const doc = await readGuidesDoc(env);
    const isBuiltin = Object.keys(GUIDES).indexOf('guides/' + slug) > -1;
    if (isBuiltin) {
      doc.hidden = doc.hidden || [];
      const at = doc.hidden.indexOf('guides/' + slug);
      if (at > -1) doc.hidden.splice(at, 1); else doc.hidden.push('guides/' + slug);
    } else {
      doc.list = doc.list.filter(function (g) { return g.slug !== slug; });
    }
    await env.CATALOGUE_KV.put(GUIDES_KEY, JSON.stringify(doc));
    GM_MEM = { at: 0, env: null, val: null };
    return { ok: true, slug: slug, builtin: isBuiltin };
  }

  if (path === 'guides/publish' && method === 'POST') {
    if (!canPublish) return { ok: false, error: 'النشر مش من صلاحياتك' };
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const doc = await readGuidesDoc(env);
    if (body && body.slug) {
      const g = doc.list.filter(function (x) { return x.slug === String(body.slug); })[0];
      if (g) { g.locked = true; g.dateModified = today(); }
      await env.CATALOGUE_KV.put(GUIDES_KEY, JSON.stringify(doc));
    }
    let commit = null, commitError = '';
    try {
      commit = await commitFiles(env, 'لوحة التحكم: أدلة جديدة', [
        { path: GUIDES_FILE, content: JSON.stringify(doc, null, 2) + '\n' }
      ]);
    } catch (e) { commitError = (e && e.message) ? String(e.message) : 'commit failed'; }
    GM_MEM = { at: 0, env: null, val: null };
    return { ok: true, commit: commit, commitError: commitError };
  }

  if (path === 'guides/image' && method === 'POST') {
    if (!canPublish) return { ok: false, error: 'رفع الصور مش من صلاحياتك' };
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات مش مقروءة' }; }
    const b64 = String(body && body.b64 || '').replace(/^data:[^,]*,/, '');
    if (!b64 || b64.length > 8000000) return { ok: false, error: 'الصورة كبيرة أوي أو فاضية' };
    let bytes;
    try {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } catch (e) { return { ok: false, error: 'الصورة مش مقروءة' }; }
    const stamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    const path2 = '/assets/img/guides/guide-' + stamp + '.jpg';
    try {
      await commitFiles(env, 'لوحة التحكم: صورة دليل', [{ path: path2.replace(/^\//, ''), content: bytes }]);
    } catch (e) {
      return { ok: false, error: 'الصورة اترفعت على الموقع بس مش اتحفظت في الريبو: ' + ((e && e.message) || 'commit failed') };
    }
    return { ok: true, path: path2 };
  }

  if (path === 'pages/footer' && method === 'GET') {
    let html = '';
    try {
      const res = await env.ASSETS.fetch(new Request('https://site.local/index.html', { headers: { accept: 'text/html' } }));
      if (res && res.ok) html = await res.text();
    } catch (e) {}
    const links = footerLinksFrom(html);
    const order = await readFooterOrder(env);
    let list = links;
    if (order && order.length) {
      const byHref = {};
      links.forEach(function (l) { byHref[l.href] = l; });
      const out = [];
      const seen = {};
      order.forEach(function (h) { if (byHref[h] && !seen[h]) { out.push(byHref[h]); seen[h] = 1; } });
      links.forEach(function (l) { if (!seen[l.href]) { out.push(l); seen[l.href] = 1; } });
      list = out;
    }
    return { ok: true, links: list, canPublish: canPublish };
  }

  if (path === 'pages/footer/save' && method === 'POST') {
    if (!canPublish) return { ok: false, error: 'ترتيب الفوتر مش من صلاحياتك' };
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات مش مقروءة' }; }
    const order = Array.isArray(body && body.order) ? body.order.map(function (x) { return String(x).slice(0, 200); }).filter(Boolean).slice(0, 40) : [];
    if (!env.CATALOGUE_KV) return { ok: false, error: 'مخزن الإعدادات مش مربوط' };
    await env.CATALOGUE_KV.put(FOOT_KEY, JSON.stringify({ v: 1, order: order, updatedAt: new Date().toISOString() }));
    let commit = null, commitError = '';
    try {
      commit = await commitFiles(env, 'لوحة التحكم: ترتيب دليل الحماية في الفوتر', [
        { path: FOOT_FILE, content: JSON.stringify({ v: 1, order: order }, null, 2) + '\n' }
      ]);
    } catch (e) { commitError = (e && e.message) ? String(e.message) : 'commit failed'; }
    return { ok: true, order: order, commit: commit, commitError: commitError };
  }

  if (path === 'pages/image/replace' && method === 'POST') {
    if (!canPublish) return { ok: false, error: 'تغيير الصور مش من صلاحياتك' };
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات مش مقروءة' }; }
    const def = pageByKey(body && body.page);
    if (!def) return { ok: false, error: 'صفحة مش معروفة' };
    const inner = opts && typeof opts.pageInner === 'function' ? await opts.pageInner(def.key) : null;
    if (inner == null) return { ok: false, error: 'الصفحة دي مش متظبطة للتعديل' };
    const enMap = await readI18nMap(env);
    const blocks = blocksOf(inner, enMap);
    const allowed = [];
    for (const b of blocks) for (const src of (b.imgs || [])) allowed.push(src);
    const src = String(body.src || '');
    if (allowed.indexOf(src) < 0) return { ok: false, error: 'الصورة دي مش في الصفحة' };
    if (!/^\/assets\/img\/[\w./-]+\.(jpe?g|png|webp)$/i.test(src)) return { ok: false, error: 'مسار الصورة مش مسموح' };
    const b64 = String(body.b64 || '').replace(/^data:[^,]*,/, '');
    if (!b64 || b64.length > 8000000) return { ok: false, error: 'الصورة كبيرة أوي أو فاضية' };
    let bytes;
    try {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } catch (e) { return { ok: false, error: 'الصورة مش مقروءة' }; }
    const ext = (src.match(/\.(jpe?g|png|webp)$/i) || ['.jpg'])[0].toLowerCase();
    const stamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    const nextPath = src.replace(/\.(jpe?g|png|webp)$/i, '-' + stamp + ext);
    let commit = null, commitError = '';
    try {
      commit = await commitFiles(env, 'لوحة التحكم: صورة جديدة في ' + def.label, [
        { path: nextPath.replace(/^\//, ''), content: bytes }
      ]);
    } catch (e) { commitError = (e && e.message) ? String(e.message) : 'commit failed'; }
    if (commitError) return { ok: false, error: 'الصورة اترفعت على الموقع بس مش اتحفظت في الريبو: ' + commitError };
    try {
      const doc = (await kvJson(env, IMG_KEY)) || { v: 1, map: {} };
      doc.map = doc.map || {};
      doc.map[src] = nextPath;
      await env.CATALOGUE_KV.put(IMG_KEY, JSON.stringify(doc));
    } catch (e) { return { ok: false, error: 'مش عارف أسجّل الصورة الجديدة' }; }
    return { ok: true, path: nextPath, from: src, commit: commit };
  }

  if (path === 'pages/text/reset' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { body = {}; }
    const def = pageByKey(body && body.page);
    if (!def) return { ok: false, error: 'صفحة مش معروفة' };
    if (!env.CATALOGUE_KV) return { ok: false, error: 'مخزن الإعدادات مش مربوط' };
    const doc = await readPagesDoc(env);
    const pages = Object.assign({}, doc.pages || {});
    delete pages[def.key];
    await env.CATALOGUE_KV.put(PAGES_KEY, JSON.stringify({ v: 1, pages: pages, updatedAt: new Date().toISOString() }));
    forgetPages();
    return { ok: true, page: def.key };
  }

  /* معاينة: التعديل بيتحفظ مسودة برقم عشوائي، واللينك بيعرض الصفحة بالتعديل
     ده بس. الزائر العادي مش بيشوف المسودة. */
  if (path === 'pages/text/preview' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات غير مقروءة' }; }
    const def = pageByKey(body && body.page);
    if (!def) return { ok: false, error: 'صفحة مش معروفة' };
    if (!env.CATALOGUE_KV) return { ok: false, error: 'مخزن الإعدادات مش مربوط' };
    const token = 'pv' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    const ops = cleanOps(body && body.ops);
    await env.CATALOGUE_KV.put(DRAFT_KEY, JSON.stringify({ token: token, page: def.key, ops: ops, at: new Date().toISOString() }));
    const base = new URL(request.url);
    return { ok: true, url: base.origin + def.path + '?pgpv=' + encodeURIComponent(token) };
  }

  /* النشر: مسودة الصفحة (أو كل الصفحات اللي عليها مسودة) بتنزل على المنشور،
     وبعدها بتتكتب في ملف الريبو عشان البناء يطلع الصفحات المولّدة بيها. */
  if (path === 'pages/text/publish' && method === 'POST') {
    if (!canPublish) return { ok: false, error: 'النشر مش من صلاحياتك' };
    let body = {};
    try { body = await request.json(); } catch (e) { body = {}; }
    const only = body && body.page ? pageByKey(body.page) : null;
    const draftDoc = await readPagesDraft(env);
    const draftPages = Object.assign({}, draftDoc.pages || {});
    /* اللوحة بتبعت اللي في المحرر دلوقتي، فالنشر مش مستني قراية التخزين
       (التخزين بياخد لحظة عشان يبان في كل مكان). لو مبعتتش، بنقرا المسودة. */
    if (only && (body.ops || body.meta)) {
      const sendOps = body.ops ? cleanOps(body.ops) : null;
      const sendMeta = body.meta ? body.meta : null;
      const entry = Object.assign({}, draftPages[only.key] || {});
      if (sendOps) entry.ops = sendOps;
      if (sendMeta) {
        const m = {};
        for (const k of META_FIELDS) {
          const v = String(sendMeta[k] == null ? '' : sendMeta[k]).trim().slice(0, 300);
          if (v) m[k] = v;
        }
        entry.meta = m;
      }
      draftPages[only.key] = entry;
    }
    const keys = only ? (draftPages[only.key] ? [only.key] : []) : Object.keys(draftPages);
    if (!keys.length) return { ok: false, error: 'مفيش مسودة صفحات تنشرها' };
    const doc = await readPagesDoc(env);
    const pages = Object.assign({}, doc.pages || {});
    for (const k of keys) {
      const d = draftPages[k] || {};
      const prev = pages[k] || {};
      const next = Object.assign({}, prev, { updatedAt: new Date().toISOString() });
      if (d.ops) next.ops = d.ops; else delete next.ops;
      if (d.meta) next.meta = d.meta; else delete next.meta;
      if (next.ops && opsEmpty(next.ops)) delete next.ops;
      if (!next.ops && !next.meta) delete pages[k]; else pages[k] = next;
      delete draftPages[k];
    }
    await env.CATALOGUE_KV.put(PAGES_KEY, JSON.stringify({ v: 1, pages: pages, updatedAt: new Date().toISOString() }));
    forgetPages();
    await writePagesDraft(env, { pages: draftPages });
    let commit = null, commitError = '';
    try {
      commit = await commitFiles(env, 'InShield admin: نصوص الصفحات من اللوحة', [
        { path: REPO_FILE, content: JSON.stringify({ v: 1, pages: pages, updatedAt: new Date().toISOString() }, null, 2) + '\n' }
      ]);
    } catch (e) { commitError = (e && e.message) ? String(e.message) : 'commit failed'; }
    return { ok: true, pages: keys.length, commit: commit, commitError: commitError };
  }

  /* مسح مسودة صفحة والرجوع للمنشور. */
  if (path === 'pages/text/discard' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { body = {}; }
    const def = pageByKey(body && body.page);
    if (!def) return { ok: false, error: 'صفحة مش معروفة' };
    if (!env.CATALOGUE_KV) return { ok: false, error: 'مخزن الإعدادات مش مربوط' };
    const d = await readPagesDraft(env);
    const pages = Object.assign({}, d.pages || {});
    delete pages[def.key];
    await writePagesDraft(env, { pages: pages });
    const doc = await readPagesDoc(env);
    return { ok: true, page: def.key, ops: opsFor(doc, def.key) || null, meta: metaFor(doc, def.key), hasDraft: false };
  }

  return null;
}
