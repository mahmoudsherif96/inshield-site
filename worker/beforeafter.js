/* ---------- قبل/بعد ----------
   سكشن بيقارن صورتين لنفس العربية: قبل الحماية وبعدها. الصور بترفع من اللوحة،
   والسكشن بيظهر على الموقع لما يكون فيه عنصر منشور وشغّال بس — مفيش عنصر فاضي
   ولا مسافة زيادة لما مفيش صور.

   المكوّن نفسه مستقل: CSS جوّه الصفحة (الـCSP بيسمح بـstyle inline)، والسكربت
   ملف خارجي في assets/js لأن الـCSP بيمنع أي سكربت inline على الموقع.

   القاعدة: العنصر بيرتبط بصفحة عربية بمسارها الكامل (زي /brands/bmw/x3-2026-2027)
   أو بصفحة /material. العنصر اللي مساره صفحة عربية بيظهر على صفحته، والعناصر
   اللي على /material بتظهر في قسم المادة. */

export const BA_SERVICES = [
  { id: 'piano', ar: 'البيانو بلاك', en: 'Piano Black' },
  { id: 'screen', ar: 'الشاشة', en: 'Screen' },
  { id: 'gauges', ar: 'العدادات', en: 'Cluster' },
  { id: 'console', ar: 'الكونسول', en: 'Console' },
  { id: 'full', ar: 'الطقم الكامل', en: 'Full kit' }
];

const MAX_ON_MATERIAL = 6;

function str(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }
function fname(v) { return String(v == null ? '' : v).replace(/[^A-Za-z0-9._-]/g, '').slice(0, 90); }
function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function serviceOf(id) {
  for (let i = 0; i < BA_SERVICES.length; i++) if (BA_SERVICES[i].id === id) return BA_SERVICES[i];
  return BA_SERVICES[0];
}
export function baServiceAr(id) { return serviceOf(id).ar; }
export function baServiceEn(id) { return serviceOf(id).en; }

/* تنظيف سجل واحد: أي عنصر ناقص صورة قبل أو بعد بيتشال، عشان ما يطلعش نص مقطوع. */
export function baCleanItem(it) {
  if (!it) return null;
  const before = fname(it.before);
  const after = fname(it.after);
  if (!before || !after) return null;
  const path = str(it.path, 160);
  const service = serviceOf(it.service).id;
  return {
    id: str(it.id, 24).replace(/[^a-z0-9-]/gi, '') || ('ba' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
    path: /^\/[A-Za-z0-9/_-]*$/.test(path) ? path : '',
    label: str(it.label, 90),
    service: service,
    before: before,
    after: after,
    capAr: str(it.capAr, 140),
    capEn: str(it.capEn, 140),
    order: Number(it.order) || 0,
    on: it.on !== false,
    at: str(it.at, 40) || new Date().toISOString(),
    onAt: it.on ? (str(it.onAt, 40) || new Date().toISOString()) : null
  };
}

export function baClean(doc) {
  const items = [];
  const seen = {};
  for (const raw of ((doc && doc.items) || [])) {
    const it = baCleanItem(raw);
    if (!it || seen[it.id]) continue;
    seen[it.id] = 1;
    items.push(it);
  }
  items.sort(function (a, b) {
    if (a.order !== b.order) return a.order - b.order;
    return String(a.at).localeCompare(String(b.at));
  });
  return { version: 1, items: items, updatedAt: str(doc && doc.updatedAt, 40) || new Date().toISOString() };
}

/* الصفحات اللي بيظهر عليها السكشن، وكل واحدة بتجيب عناصرها. */
export function baForPath(doc, path) {
  const all = ((doc && doc.items) || []).filter(function (x) { return x && x.on; });
  if (path === '/material') {
    return all.slice().sort(function (a, b) {
      const pa = a.path === '/material' ? 0 : 1;
      const pb = b.path === '/material' ? 0 : 1;
      return pa - pb || a.order - b.order;
    }).slice(0, MAX_ON_MATERIAL);
  }
  return all.filter(function (x) { return x.path && x.path === path; });
}

function baStyle() {
  return '<style id="ins-ba-style">' +
    '.ins-ba{margin:34px auto 10px;max-width:1100px;padding:0 16px;direction:inherit}' +
    '.ins-ba h2{margin:0 0 6px;font-size:clamp(20px,3.4vw,28px)}' +
    '.ins-ba .ins-ba-sub{margin:0 0 16px;opacity:.72;font-size:14px}' +
    '.ins-ba-grid{display:grid;gap:16px;grid-template-columns:1fr}' +
    '@media(min-width:760px){.ins-ba-grid{grid-template-columns:1fr 1fr}}' +
    '.ins-ba-item{margin:0;border-radius:14px;overflow:hidden;background:#0d1a15;box-shadow:0 10px 30px rgba(0,0,0,.18)}' +
    '.ins-ba-stage{position:relative;aspect-ratio:4/3;overflow:hidden;touch-action:none;cursor:ew-resize;user-select:none}' +
    '.ins-ba-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}' +
    '.ins-ba-clip{position:absolute;inset:0;clip-path:inset(0 50% 0 0);will-change:clip-path}' +
    '.ins-ba-handle{position:absolute;top:0;bottom:0;left:50%;width:44px;transform:translateX(-50%);border:0;background:transparent;padding:0;cursor:ew-resize;z-index:3}' +
    '.ins-ba-handle:before{content:"";position:absolute;top:0;bottom:0;left:50%;width:2px;transform:translateX(-50%);background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.25)}' +
    '.ins-ba-handle span{position:absolute;top:50%;left:50%;width:40px;height:40px;transform:translate(-50%,-50%);border-radius:50%;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.35)}' +
    '.ins-ba-handle span:before,.ins-ba-handle span:after{content:"";position:absolute;top:50%;margin-top:-5px;border:5px solid transparent}' +
    '.ins-ba-handle span:before{left:6px;border-right-color:#0d1a15}' +
    '.ins-ba-handle span:after{right:6px;border-left-color:#0d1a15}' +
    '.ins-ba-handle:focus-visible{outline:3px solid #8CC63E;outline-offset:2px}' +
    '.ins-ba-tag{position:absolute;bottom:10px;padding:4px 10px;border-radius:999px;background:rgba(0,0,0,.62);color:#fff;font-size:12px;font-weight:700;z-index:2;pointer-events:none}' +
    '.ins-ba-tag-b{left:10px}.ins-ba-tag-a{right:10px}' +
    '.ins-ba-item figcaption{padding:10px 14px 12px;color:#fff;font-size:13.5px;line-height:1.5;margin:0}' +
    '</style>';
}

function baItemHtml(it, lang, eager) {
  const ar = lang !== 'en';
  const cap = ar ? (it.capAr || it.label || '') : (it.capEn || it.capAr || it.label || '');
  const svc = ar ? baServiceAr(it.service) : baServiceEn(it.service);
  const base = cap || ((it.label || '') + ' — ' + svc);
  const altBefore = (ar ? 'قبل الحماية — ' : 'Before — ') + base;
  const altAfter = (ar ? 'بعد الحماية — ' : 'After — ') + base;
  const src = function (f) { return '/assets/img/banners/' + f; };
  return '<figure class="ins-ba-item">' +
    '<div class="ins-ba-stage" data-ba-stage>' +
    '<img class="ins-ba-img" src="' + esc(src(it.after)) + '" alt="' + esc(altAfter) + '" loading="' + (eager ? 'eager' : 'lazy') + '" decoding="async">' +
    '<div class="ins-ba-clip" data-ba-clip><img class="ins-ba-img" src="' + esc(src(it.before)) + '" alt="' + esc(altBefore) + '" loading="' + (eager ? 'eager' : 'lazy') + '" decoding="async"></div>' +
    '<span class="ins-ba-tag ins-ba-tag-b">' + (ar ? 'قبل' : 'Before') + '</span>' +
    '<span class="ins-ba-tag ins-ba-tag-a">' + (ar ? 'بعد' : 'After') + '</span>' +
    '<button class="ins-ba-handle" data-ba-handle type="button" role="slider" aria-label="' + (ar ? 'اسحب للمقارنة بين قبل وبعد' : 'Drag to compare before and after') + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span></span></button>' +
    '</div>' +
    (cap ? '<figcaption>' + esc(cap) + '</figcaption>' : '') +
    '</figure>';
}

export function baSectionHtml(items, lang) {
  if (!items || !items.length) return '';
  const ar = lang !== 'en';
  let out = baStyle();
  out += '<section class="ins-ba" id="before-after" aria-labelledby="ins-ba-h">' +
    '<h2 id="ins-ba-h">' + (ar ? 'قبل / بعد' : 'Before / After') + '</h2>' +
    '<p class="ins-ba-sub">' + (ar ? 'اسحب المقبض وشوف الفرق على البيانو بلاك.' : 'Drag the handle to see the difference on Piano Black.') + '</p>' +
    '<div class="ins-ba-grid">';
  /* أول عنصرين بيحملوا فورًا: الصورة اللي تحت لازم تكون موجودة قبل ما
     المستخدم يسحب، وإلا نص الكارت يبان غامق فاضي وهو بيفتح الصفحة. */
  for (let i = 0; i < items.length; i++) out += baItemHtml(items[i], lang, i < 2);
  out += '</div></section>';
  out += '<script src="/assets/js/before-after.js?v=1" defer></script>';
  return out;
}

/* الحقن: قبل الفوتر. مفيش عناصر = الصفحة زي ما هي بالحرف. */
export function injectBeforeAfter(html, path, doc, lang) {
  try {
    if (!html || html.indexOf('</body>') === -1) return html;
    /* سكشن اللوحة له id قبل/بعد؛ سلايدر البيانو الثابت في صفحة الموديل
       مالهوش نفس الـid، فمايمنعش سكشن اللوحة لو اتنشر منه عنصر. */
    if (html.indexOf('id="before-after"') > -1) return html;
    const items = baForPath(doc, path);
    if (!items.length) return html;
    const block = baSectionHtml(items, lang);
    if (!block) return html;
    const at = html.indexOf('<footer');
    if (at > -1) return html.slice(0, at) + block + html.slice(at);
    return html.replace('</main>', block + '</main>');
  } catch (e) { return html; }
}

/* ---------- سلايدر ثابت في صفحة الموديل ----------
   صورتين لنفس الكونسول: قبل الخدوش وبعد الحماية. الصور في
   assets/img/piano (webp)، ونفس الكادر بالظبط (1420x800)، فالمقبض
   بيكشف الفرق من غير أي إزاحة. المكوّن نفسه هو مكوّن اللوحة
   (data-ba-stage) فالسحب بالإصبع شغال زي ما هو. */
export function pianoCompareHtml(lang) {
  const ar = lang !== 'en';
  const cap = ar ? 'البيانو بلاك في الكونسول الوسطى — نفس الكادر قبل وبعد' : 'Piano black on the centre console — same frame, before and after';
  let out = baStyle().replace(/<\/?style>/g, '') ? ('<style>' + baStyle().replace(/<\/?style>/g, '') +
    '.ins-ba-solo .ins-ba-stage{aspect-ratio:16/9}' +
    '.ins-ba-solo .ins-ba-grid{grid-template-columns:1fr}' +
    '</style>') : '';
  out += '<section class="ins-ba ins-ba-solo" id="piano-before-after" aria-labelledby="ins-ba-h">' +
    '<h2 id="ins-ba-h">' + (ar ? 'البيانو بلاك قبل وبعد' : 'Piano black before and after') + '</h2>' +
    '<p class="ins-ba-sub">' + (ar ? 'اسحب المقبض بإصبعك وشوف الفرق.' : 'Drag the handle with your finger to see the difference.') + '</p>' +
    '<div class="ins-ba-grid">' +
      '<figure class="ins-ba-item"><div class="ins-ba-stage" data-ba-stage>' +
        '<img class="ins-ba-img" src="/assets/img/piano/after.webp" alt="' + esc(ar ? 'بعد الحماية — بيانو بلاك نضيف لامع' : 'After — clean glossy piano black') + '" loading="lazy" decoding="async">' +
        '<div class="ins-ba-clip" data-ba-clip><img class="ins-ba-img" src="/assets/img/piano/before.webp" alt="' + esc(ar ? 'قبل الحماية — خدوش على البيانو بلاك' : 'Before — scratched piano black') + '" loading="lazy" decoding="async"></div>' +
        '<span class="ins-ba-tag ins-ba-tag-b">' + (ar ? 'قبل' : 'Before') + '</span>' +
        '<span class="ins-ba-tag ins-ba-tag-a">' + (ar ? 'بعد' : 'After') + '</span>' +
        '<button class="ins-ba-handle" data-ba-handle type="button" role="slider" aria-label="' + esc(ar ? 'اسحب للمقارنة بين قبل وبعد' : 'Drag to compare before and after') + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span></span></button>' +
      '</div><figcaption>' + esc(cap) + '</figcaption></figure>' +
    '</div></section>';
  out += '<script src="/assets/js/before-after.js?v=2" defer></script>';
  return out;
}
