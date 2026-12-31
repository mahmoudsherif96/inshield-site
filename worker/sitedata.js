/* بيانات الموقع: الواتساب، التليفون، السوشيال، اللوكيشن، واللوجو.
   ---------------------------------------------------------------------
   كانت متفرّقة في الكود: أرقام مكتوبة جوّه الوركر، وروابط ثابتة في
   index.html، وقايمة سوشيال في داتا البحث. الشاشة دي بتحطها كلها في مكان
   واحد، والتعديل بيحصل من اللوحة من غير كود.

   التخزين:
   - site:draft   المسودة. اللوحة بتحفظ فيها، والموقع مش بيشوفها.
   - site:live    المنشور. الموقع بيقراه وقت الطلب.
   - assets/data/site.json  مرآة في الريبو، بتتكتب مع النشر، وبتفضل هي
     القيمة الافتراضية لو التخزين اتمسح أو الـnamespace اتعمله جديد.

   لو مفيش أي حاجة، بنرجع القيم اللي كانت في الكود بالحرف — يعني أول نشر
   هو اللي بيغيّر أي حاجة، ومفيش صفحة بتتغيّر لوحدها. */

import { commitFiles } from './commit.js';

const DRAFT_KEY = 'site:draft';
const LIVE_KEY = 'site:live';
const PREVIEW_PREFIX = 'site:preview:';
const MIRROR_FILE = 'assets/data/site.json';

export const SITE_DEFAULTS = {
  whatsapp: '201147020100',
  phoneIntl: '+201147020100',
  phoneDisplay: '01147020100',
  facebook: 'https://www.facebook.com/61587529083093/',
  instagram: 'https://www.instagram.com/inshield_auto/',
  tiktok: 'https://www.tiktok.com/@inshield3',
  maps: 'https://maps.app.goo.gl/VArQ5N6K9LjPkQBj7?g_st=ac',
  logo: '',
  logoHead: ''
};

/* أسماء الحقول بالعربي، عشان رسايل الخطأ تقول للحقل الصح مش للكود */
const LABELS = {
  whatsapp: 'رقم الواتساب',
  phoneIntl: 'رقم التليفون الدولي',
  phoneDisplay: 'رقم التليفون زي ما بيتكتب',
  facebook: 'لينك فيسبوك',
  instagram: 'لينك إنستجرام',
  tiktok: 'لينك تيك توك',
  maps: 'لينك اللوكيشن',
  logo: 'اللوجو',
  logoHead: 'لوجو الهيدر'
};

const KEYS = Object.keys(SITE_DEFAULTS);

async function kvGet(env, key) {
  try {
    if (!env.CATALOGUE_KV) return null;
    return await env.CATALOGUE_KV.get(key, { type: 'json', cacheTtl: 30 });
  } catch (e) { return null; }
}

async function kvPut(env, key, doc) {
  if (!env.CATALOGUE_KV) throw new Error('مخزن الإعدادات مش مربوط');
  await env.CATALOGUE_KV.put(key, JSON.stringify(doc));
}

function txt(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 300); }

function isUrl(v) { return /^https?:\/\/[^\s"'<>]+$/i.test(v); }

/* الصور اللي بترفع من اللوحة بتتخزن في التخزين وبتبان من /assets/img/... */
function isImgPath(v) { return /^\/assets\/(?:img|media)\/[A-Za-z0-9._\/-]+$/.test(v); }

/* تنظيف + تحقق. أي حقل غلط بيرجع للقيمة اللي قبله، مش للافتراضي،
   عشان حفظ حقل غلط ما يمسحش اللي صاحبه كاتبه قبل كده. */
export function normSite(raw, base) {
  const b = base || SITE_DEFAULTS;
  const r = raw || {};
  const out = {};
  const wa = txt(r.whatsapp, 20).replace(/[^0-9]/g, '');
  out.whatsapp = (wa.length >= 8 && wa.length <= 15) ? wa : b.whatsapp;
  const intl = txt(r.phoneIntl, 20).replace(/[^0-9+]/g, '');
  out.phoneIntl = /^\+[0-9]{8,15}$/.test(intl) ? intl : b.phoneIntl;
  out.phoneDisplay = txt(r.phoneDisplay, 30) || b.phoneDisplay;
  out.facebook = isUrl(txt(r.facebook, 300)) ? txt(r.facebook, 300) : b.facebook;
  out.instagram = isUrl(txt(r.instagram, 300)) ? txt(r.instagram, 300) : b.instagram;
  out.tiktok = isUrl(txt(r.tiktok, 300)) ? txt(r.tiktok, 300) : b.tiktok;
  out.maps = isUrl(txt(r.maps, 300)) ? txt(r.maps, 300) : b.maps;
  out.logo = isImgPath(txt(r.logo, 300)) ? txt(r.logo, 300) : b.logo;
  out.logoHead = isImgPath(txt(r.logoHead, 300)) ? txt(r.logoHead, 300) : b.logoHead;
  return out;
}

/* تحقق صريح قبل الحفظ: بنقول للحقل اللي غلط بدل ما نصلّحه في السر */
function checkSite(raw) {
  const r = raw || {};
  const wa = txt(r.whatsapp, 20).replace(/[^0-9]/g, '');
  if (!wa || wa.length < 8 || wa.length > 15) return { ok: false, error: 'رقم الواتساب لازم يكون أرقام بس، من ٨ لـ١٥ رقم، وبكود الدولة' };
  const intl = txt(r.phoneIntl, 20).replace(/[^0-9+]/g, '');
  if (!/^\+[0-9]{8,15}$/.test(intl)) return { ok: false, error: 'رقم التليفون الدولي لازم يبدأ بـ + وبعده أرقام' };
  if (!txt(r.phoneDisplay, 30)) return { ok: false, error: 'اكتب رقم التليفون زي ما بيتكتب — ده اللي الزائر بيقراه' };
  for (const k of ['facebook', 'instagram', 'tiktok', 'maps']) {
    const v = txt(r[k], 300);
    if (v && !isUrl(v)) return { ok: false, error: (LABELS[k] || k) + ' لازم يبدأ بـ http أو https ويكون لينك كامل' };
  }
  for (const k of ['logo', 'logoHead']) {
    const v = txt(r[k], 300);
    if (v && !isImgPath(v)) return { ok: false, error: (LABELS[k] || k) + ' لازم يكون صورة مرفوعة من اللوحة' };
  }
  return { ok: true };
}

/* الافتراضي المرآة: ملف في الريبو بيتقرا كأصل ثابت. لو التخزين فاضي،
   ده اللي بيشغّل الموقع — نفس فكرة theme.json. */
export async function readShippedSite(env, request) {
  try {
    const r = await env.ASSETS.fetch(new Request(new URL(MIRROR, request.url).toString(), { headers: { accept: 'application/json' } }));
    if (!r.ok) return null;
    const j = await r.json();
    if (!j || typeof j !== 'object') return null;
    return normSite(j.data || j, null);
  } catch (e) { return null; }
}

/* اللي الموقع بيقراه فعلًا: المنشور، وبعده المرآة، وبعده القيم الأصلية */
export async function readSiteLive(env, request) {
  const live = await kvGet(env, LIVE_KEY);
  if (live && live.data) return normSite(live.data, null);
  if (request) {
    const shipped = await readShippedSite(env, request);
    if (shipped) return shipped;
  }
  return normSite(null, null);
}

/* ---------- التطبيق على HTML ----------
   بنستبدل بالأرقام نفسها مش بالحقل: الرقم القديم بيتلاقى في href واتساب،
   وفي tel:، وفي داتا البحث (telephone)، وفي النص الظاهر. الاستبدال بالأرقام
   بيغطي كلهم مرة واحدة، وأي حاجة جديدة تتكتب بالرقم القديم بتتغطى كمان. */
export function applySiteData(html, d) {
  if (!html || !d) return html;
  const D = SITE_DEFAULTS;
  let out = String(html);

  if (d.whatsapp && d.whatsapp !== D.whatsapp) out = out.split('wa.me/' + D.whatsapp).join('wa.me/' + d.whatsapp);
  if (d.phoneIntl && d.phoneIntl !== D.phoneIntl) {
    out = out.split('tel:' + D.phoneIntl).join('tel:' + d.phoneIntl);
    out = out.split('"' + D.phoneIntl + '"').join('"' + d.phoneIntl + '"');
  }
  if (d.phoneDisplay && d.phoneDisplay !== D.phoneDisplay) out = out.split('>' + D.phoneDisplay + '<').join('>' + d.phoneDisplay + '<');

  /* السوشيال واللوكيشن: بنستبدل الدومين كله، لأن نفس الصفحة فيها أكتر من
     شكل للرابط (فيسبوك بالـp/ وبالرقم، والخريطة بلينكين). */
  if (d.facebook && d.facebook !== D.facebook) out = out.replace(/https:\/\/(?:www\.)?facebook\.com\/[^"'\s<>\\]*/g, d.facebook);
  if (d.instagram && d.instagram !== D.instagram) out = out.replace(/https:\/\/(?:www\.)?instagram\.com\/[^"'\s<>\\]*/g, d.instagram);
  if (d.tiktok && d.tiktok !== D.tiktok) out = out.replace(/https:\/\/(?:www\.)?tiktok\.com\/[^"'\s<>\\]*/g, d.tiktok);
  if (d.maps && d.maps !== D.maps) out = out.replace(/https:\/\/maps\.app\.goo\.gl\/[^"'\s<>\\]*/g, d.maps);

  /* اللوجو: المسارين اللي الموقع بيرسم بيهم اللوجو */
  if (d.logo) {
    const p = d.logo.replace(/^\//, '');
    out = out.split('assets/img/logo.webp').join(p);
    out = out.split('/assets/img/logo.webp').join(d.logo);
  }
  if (d.logoHead) {
    const p = d.logoHead.replace(/^\//, '');
    out = out.split('assets/img/logo-head.png').join(p);
    out = out.split('/assets/img/logo-head.png').join(d.logoHead);
  }

  /* إعدادات جاهزة للسكربت: app.js وcontact-links.js بيقروا منها الأرقام
     والروابط، فمفيش نسخة تانية من الأرقام في الجافاسكربت. */
  const contact = {
    whatsapp: d.whatsapp,
    phoneIntl: d.phoneIntl,
    phoneDisplay: d.phoneDisplay,
    facebook: d.facebook,
    instagram: d.instagram,
    tiktok: d.tiktok,
    mapsUrl: d.maps
  };
  const cfg = '<script>window.INSHIELD_CONFIG=Object.assign({},window.INSHIELD_CONFIG||{},{contact:' +
    JSON.stringify(contact).replace(/</g, '\\u003c') + '});</script>';
  if (out.indexOf('</head>') > -1 && out.indexOf('IN-SHIELD-SITE-DATA') === -1) {
    out = out.replace('</head>', '<!--IN-SHIELD-SITE-DATA-->\n' + cfg + '\n</head>');
  }
  return out;
}

/* الغلاف: بيشتغل على صفحات HTML بس، وبيرجّع نفس الرد لما مفيش تغيير. */
export async function withSiteData(env, request, res) {
  try {
    if (!res || !request || request.method !== 'GET') return res;
    if (res.status !== 200) return res;
    const ct = res.headers.get('content-type') || '';
    if (ct.indexOf('text/html') === -1) return res;
    let d = null;
    let pv = '';
    try { pv = new URL(request.url).searchParams.get('sitepv') || ''; } catch (e) { pv = ''; }
    if (pv) {
      const prev = await kvGet(env, PREVIEW_PREFIX + pv);
      if (prev && prev.data) d = normSite(prev.data, null);
    }
    if (!d) d = await readSiteLive(env, request);
    const html = await res.text();
    const out = applySiteData(html, d);
    const headers = new Headers(res.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    headers.delete('etag');
    return new Response(out, { status: res.status, statusText: res.statusText, headers: headers });
  } catch (e) {
    return res;
  }
}

/* ---------- API اللوحة ---------- */
export async function siteApi(path, method, request, env, opts) {
  const canPublish = !!(opts && opts.canPublish);

  if (path === 'site-data' && method === 'GET') {
    const draftDoc = await kvGet(env, DRAFT_KEY);
    const liveDoc = await kvGet(env, LIVE_KEY);
    const shipped = await readShippedSite(env, request);
    const base = shipped || normSite(null, null);
    const draft = draftDoc && draftDoc.data ? normSite(draftDoc.data, base) : null;
    const published = liveDoc && liveDoc.data ? normSite(liveDoc.data, base) : null;
    const effective = published || base;
    const differs = draft ? KEYS.some(function (k) { return draft[k] !== effective[k]; }) : false;
    return {
      ok: true,
      defaults: SITE_DEFAULTS,
      shipped: base,
      draft: draft,
      published: published,
      effective: effective,
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      publishedAt: (liveDoc && liveDoc.publishedAt) || null,
      hasDraft: !!draft,
      differs: differs,
      canPublish: canPublish
    };
  }

  /* حفظ المسودة: ما بيلمسش الموقع */
  if (path === 'site-data/save' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات غير مقروءة' }; }
    const chk = checkSite(body && body.data);
    if (!chk.ok) return chk;
    const shipped = await readShippedSite(env, request);
    const data = normSite(body.data, shipped || normSite(null, null));
    const doc = { data: data, updatedAt: new Date().toISOString() };
    try { await kvPut(env, DRAFT_KEY, doc); } catch (e) { return { ok: false, error: 'مخزن الإعدادات مش مربوط' }; }
    return { ok: true, data: data, updatedAt: doc.updatedAt };
  }

  /* رجّع المسودة للقيم اللي على الموقع */
  if (path === 'site-data/reset' && method === 'POST') {
    const shipped = await readShippedSite(env, request);
    const data = shipped || normSite(null, null);
    try { await kvPut(env, DRAFT_KEY, { data: data, updatedAt: new Date().toISOString() }); } catch (e) { return { ok: false, error: 'مخزن الإعدادات مش مربوط' }; }
    return { ok: true, data: data };
  }

  if (path === 'site-data/discard' && method === 'POST') {
    try { if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(DRAFT_KEY); } catch (e) {}
    return { ok: true };
  }

  /* معاينة: المسودة بتتحفظ بلينك مؤقت، والزائر العادي مش بيشوفه */
  if (path === 'site-data/preview' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return { ok: false, error: 'بيانات غير مقروءة' }; }
    const chk = checkSite(body && body.data);
    if (!chk.ok) return chk;
    const shipped = await readShippedSite(env, request);
    const data = normSite(body.data, shipped || normSite(null, null));
    const token = 'sd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    try { await kvPut(env, PREVIEW_PREFIX + token, { data: data, at: new Date().toISOString() }); } catch (e) { return { ok: false, error: 'مخزن الإعدادات مش مربوط' }; }
    const u = new URL(request.url);
    return { ok: true, url: u.origin + '/?sitepv=' + encodeURIComponent(token) };
  }

  /* النشر: التخزين الأول (الموقع بيقرا منه فورًا)، والريبو مرآة بعده */
  if (path === 'site-data/publish' && method === 'POST') {
    if (!canPublish) return { ok: false, error: 'النشر مش من صلاحياتك' };
    let body = {};
    try { body = await request.json(); } catch (e) { body = {}; }
    let data = null;
    if (body && body.data) {
      const chk = checkSite(body.data);
      if (!chk.ok) return chk;
      const shipped = await readShippedSite(env, request);
      data = normSite(body.data, shipped || normSite(null, null));
    } else {
      const draftDoc = await kvGet(env, DRAFT_KEY);
      if (!draftDoc || !draftDoc.data) return { ok: false, error: 'مفيش مسودة تنشرها' };
      data = normSite(draftDoc.data, null);
    }
    const at = new Date().toISOString();
    try {
      await kvPut(env, LIVE_KEY, { data: data, publishedAt: at });
      if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(DRAFT_KEY);
    } catch (e) { return { ok: false, error: 'مخزن الإعدادات مش مربوط' }; }
    let commit = null, commitError = null;
    try {
      commit = await commitFiles(env, 'InShield admin: بيانات الموقع من اللوحة', [
        { path: MIRROR_FILE, content: JSON.stringify({ version: 1, updated: at, data: data }, null, 2) + '\n' }
      ]);
    } catch (e) { commitError = String((e && e.message) || e); }
    return { ok: true, data: data, publishedAt: at, commit: commit, commitError: commitError };
  }

  return null;
}
