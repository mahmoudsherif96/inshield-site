/* المحتوى في الـHTML نفسه.
   كل مسار حقيقي بيوصل للزائر ولجوجل بنفس الكلام: اسم العربية، السنين، قايمة
   القطع، الرسم كـ<img> حقيقي، وواتساب - مكتوبين في الصفحة اللي بترجع من
   السيرفر، مش بيتولدوا بجافاسكريبت بعد كده. الجسم ده بيتحط جوه #view-app
   والـshell بيخفي #view-home، وأبلكيشن المتصفح بيستبدل #view-app بالعرض
   التفاعلي لما يشتغل، فالزائر ما بيشوفش نسختين.
   الروابط هنا <a href> حقيقية بين الموديل والماركة والسنة، عشان جوجل توصل
   لكل الـ677 صفحة من غير ما تعتمد على كليكات. */

import { pathFor, brandPath } from './routes.js';
import { pianoCompareHtml } from './beforeafter.js';
import { DRAWINGS_ON } from './drawings.js';

const esc = (x) => String(x == null ? '' : x)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const AR = 'ar', EN = 'en';

/* نص وصفي مخفي جوه لينك صورة الكارت: جوجل بيقرا نص اللينك، والكارت اللي جواه
   صورة بس بيوصل للزحف بلينك من غير كلام. النص ده مخفي بصريًا (١ بكسل ومقصوص)
   فشكل الكارت ما بيتغيرش خالص. */
const VH = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0';

/* الدومين الكامل للروابط اللي بتخرج في الـschema. جوجل ما بيعتبرش «/brands/x»
   عنوان URL صالح في item بتاع الـBreadcrumbList: التقرير في Search Console
   كان بيقول «عنوان URL غير صالح في الحقل id (في itemListElement.item)» على كل
   صفحات الموديلات، والسبب إن القيمة كانت مسار نسبي. الـcanonical والـog على
   نفس الدومين ده، فالschema لازم يقول نفس الكلام بالكامل. */
const ORIGIN = 'https://inshieldprotection.com';

/* خيارات القطع اللي بتتعرض على الموقع: تلاتة بس في كل موديل وكل فئة
   (قرار محمود، ٣٠ ديسمبر). الكونسول وفرش الأبواب داخلين في البيانو بلاك.
   قطع الشيت نفسها في البيانات زي ما هي؛ اللي بيتعرض للعميل هو التلاتة دول. */
const KIT_OPTIONS = [
  { id: 'full-set', ar: 'الطقم الكامل', en: 'Full set' },
  { id: 'screens', ar: 'الشاشة', en: 'Screen' },
  { id: 'cluster', ar: 'العدادات', en: 'Gauges' },
  { id: 'piano', ar: 'البيانو بلاك', en: 'Piano black' }
];
/* أسماء القطع اللي بتتقال في وصف الصفحة: التلاتة من غير «الطقم الكامل»،
   لأن ده اختيار للعميل مش قطعة. */
const KIT_PARTS = KIT_OPTIONS.filter((p) => p.id !== 'full-set');

/* قاعدة محمود (٣١ ديسمبر): الكارت ما يظهرش غير لما يكون فيه صورة صالون وكيت.
   الصفحة نفسها بتفضل شغالة، اللي بيتشال هو الكارت من القوايم. */
function visibleModel(m) {
  if (!m) return false;
  /* الكهربا في قسم الكهربا بس (طلب محمود، ٢ يناير). */
  if (m.electric) return false;
  const hasPhoto = !!((m.interior && String(m.interior).trim()) || (m.exterior && String(m.exterior).trim()));
  const hasKit = m.status === 'has_diagram' || (m.kitRows && m.kitRows.length) || !!m.card;
  /* موديلات دفعات الرسومات الجديدة (٢ يناير): ملهاش صورة داخلية، والرسمة هي
     اللي بتتعرض. مكتوب عليها batch عشان تفضل ظاهرة في القوايم ومن غير ما
     نحوّل موديل قديم من غير صورة لظاهر. */
  return (hasPhoto || !!m.batch) && hasKit;
}
function visModels(brand) { return ((brand && brand.models) || []).filter(visibleModel); }

/* سنين الموديل: [[2026,2027]] أو من صفوف الكيت. */
function yearsOf(m) {
  if (m && m.years && m.years.length) return m.years;
  const out = [];
  ((m && m.kitRows) || []).forEach((r) => {
    const a = parseInt(r && r.yf, 10), b = parseInt(r && r.yt, 10);
    if (!isNaN(a)) out.push([a, isNaN(b) ? a : b]);
  });
  return out;
}

function yearsText(m) {
  const ys = yearsOf(m);
  if (!ys.length) return '';
  const f = ys[0];
  if (f[1] == null) return String(f[0]);
  return f[0] === f[1] ? String(f[0]) : f[0] + '-' + f[1];
}

const nameAr = (b, m) => (((b && b.ar) || '') + ' ' + ((m && (m.nameAr || m.name)) || '')).replace(/\s+/g, ' ').trim();
const nameEn = (b, m) => (((b && b.name) || '') + ' ' + ((m && m.name) || '')).replace(/\s+/g, ' ').trim();

function waHref(wa, text) {
  if (!wa) return '';
  return 'https://wa.me/' + wa + (text ? '?text=' + encodeURIComponent(text) : '');
}

function crumb(parts) {
  /* parts: [[href, ar, i18nKey?]...] آخر واحد من غير لينك.
     المفتاح اختياري: لو موجود، العنصر بياخد data-i18n فالعميل بيترجمه مع باقي
     الصفحة. الصفحات اللي العميل بيرسمها بنفسه مش محتاجة المفتاح. */
  return '<nav class="crumb">' + parts.map((p, i) => {
    const sep = i ? '<span>›</span>' : '';
    const attr = p[2] ? ' data-i18n="' + esc(p[2]) + '"' : '';
    return sep + (p[0] ? '<a href="' + esc(p[0]) + '"' + attr + '>' + esc(p[1]) + '</a>' : '<span' + attr + '>' + esc(p[1]) + '</span>');
  }).join('') + '</nav>';
}

/* كارت الموديل في الشبكة: سطرين - عربي ولاتيني - وسنينه. لينك حقيقي. */
/* عدد القطع اللي العميل بياخدها = عدد الأرقام المطبوعة على الرسم، مش عدد
 صفوف القايمة. صف واحد زي «6-9» أربع قطع، وعدّه كواحد بيوعد العميل بأقل
 من اللي في العلبة. */
function pieceTotal(pieces) {
var seen = {};
(pieces || []).forEach(function (p) {
String((p && p.n) || '').replace(/[\u2013\u2014]/g, '-').split(/[,\s]+/).forEach(function (part) {
part = part.trim();
if (!part) return;
var m = /^(\d+)-(\d+)$/.exec(part);
if (m) {
var a = +m[1], b = +m[2];
if (a > 0 && b >= a && b <= 99) { for (var i = a; i <= b; i++) seen[i] = 1; }
} else if (/^\d+$/.test(part)) { seen[+part] = 1; }
});
});
return Object.keys(seen).length;
}

function modelCard(b, m) {
  const yrs = yearsText(m);
  return '<a class="ssr-card" href="' + esc(pathFor(b.id, m.id)) + '">' +
    '<span class="ssr-ar">' + esc(nameAr(b, m)) + '</span>' +
    '<span class="ssr-en" dir="ltr">' + esc(nameEn(b, m)) + (yrs ? ' · ' + esc(yrs) : '') + '</span>' +
    '</a>';
}

function grid(list) {
  return '<div class="model-grid ssr-grid">' + list.join('') + '</div>';
}

/* كارت واحد بشكل كارت /models اللي الجافاسكريبت بيرسمه: صورة الصالون،
   الاسم عربي وإنجليزي، والسنين. الهدف إن الزائر يشوف ١٢ كارت من أول
   ثانية قبل ما الجافاسكريبت يبني الشبكة الكاملة. (٢ يناير) */
function photoCard(b, m) {
  const yrs = yearsText(m);
  const imgRaw = String(m.interior || '').trim();
  /* نفس تحويل الـWebP في كروت /models، والرجوع للـjpg في data-jpg. */
  /* مسار الصورة في الكتالوج من غير شرطة أول: assets/img/interiors/x.jpg.
     الـregex القديم كان بيلزم /assets فماكانش بيحوّل حاجة، والكروت فضلت jpg. (٢ يناير) */
  /* كارت /models بياخد نفس النسخة اللي الجافاسكريبت بيرسمها: مصغّرة ٤٠٠px
     في interiors/s. قبل كده كان بياخد الصورة الكبيرة، وبعد ما الـJS يعيد
     رسم الشبكة كانت الصورة تتنزّل مرتين. (٢ يناير) */
  const img = imgRaw.replace(/^\/?/, '/').replace(/^\/assets\/img\/interiors\/([^\/?]+)\.(?:jpe?g|png|webp)(\?|$)/i, '/assets/img/interiors/s/$1.webp$2');
  const ar = nameAr(b, m), en = nameEn(b, m);
  const alt = (ar + ' ' + en + ' — صالون').replace(/\s+/g, ' ').trim();
  return '<div class="model-card">' +
    '<a class="mc-hit" href="' + esc(pathFor(b.id, m.id)) + '" aria-label="' + esc(ar + ' ' + en) + '"></a>' +
    (img ? '<span class="mc-photo"><img width="558" height="370" loading="eager" decoding="async" src="' + esc(img) + '" data-jpg="' + esc(imgRaw) + '" alt="' + esc(alt) + '"></span>' : '') +
    '<span class="mc-body"><span class="mc-type">' +
      '<span class="mt-name"><span class="nm-ar">' + esc(ar) + '</span>' +
        '<span class="nm-lat" dir="ltr">' + esc(en) + '</span></span>' +
      (yrs ? '<span class="mt-foot"><span class="mt-years"><bdi dir="ltr">' + esc(yrs) + '</bdi></span></span>' : '') +
    '</span></span></div>';
}

function waButton(wa, text, label) {
  const href = waHref(wa, text);
  if (!href) return '';
  return '<a class="btn btn-wa ap-go" href="' + esc(href) + '" rel="noopener" target="_blank"><span>' + esc(label || 'واتساب') + '</span></a>';
}

function pageOpen(inner, pg) { return '<div class="wrap page"' + (pg ? ' data-pg="' + pg + '"' : '') + '>' + inner + '</div>'; }

function siblings(brand, model, limit) {
  return ((brand && brand.models) || [])
    .filter((x) => x.id !== model.id)
    .sort((a, c) => (c.pieces || []).length - (a.pieces || []).length)
    .slice(0, limit || 12)
    .map((x) => modelCard(brand, x));
}

function yearsLinks(m) {
  const ys = yearsOf(m);
  const out = [];
  ys.forEach((r) => {
    for (let y = r[0]; y <= (r[1] == null ? r[0] : r[1]); y++) if (out.indexOf(y) === -1) out.push(y);
  });
  return out.map((y) => '<a href="/years/' + y + '">' + y + '</a>').join(' · ');
}

/* ---------- صفحة موديل ---------- */
/* صفحة من غير رسم ومن غير صورة صالون: نفس جسم القطع اللي app.js بيرسمه
   (kp-stage + النقط + الليجنيد التلاتة)، عشان اللي بيوصل من السيرفر يبقى
   نفس اللي بيشوفه اللي الجافاسكريبت شغال عنده. */
function stageArt() {
  const pin = (n, x, y) => '<span class="kp-pin" style="--x:' + x + '%;--y:' + y + '%">' + n + '</span>';
  const pieces = ['شاشات', 'عدادات', 'بيانو بلاك'];
  return '<figure class="ap-art kp-stage-wrap">' +
    '<div class="kp-stage">' +
    '<img class="kp-stage-img" src="/assets/img/hero/car-1.jpg" alt="إن شيلد — كيت حماية داخلي" width="1080" height="1920" loading="lazy" decoding="async">' +
    pin(1, 68, 28) + pin(2, 35, 25) + pin(3, 55, 50) +
    '</div>' +
    '<ol class="kp-legend3">' + pieces.map((p, i) => '<li><span class="kpn">' + (i + 1) + '</span>' + p + '</li>').join('') + '</ol>' +
    '<figcaption>الرسم قيد التجهيز</figcaption>' +
    '</figure>';
}

/* عدد القطع بالعربي: واحد واتنين ليهم صيغة، وتلاتة لعشرة صيغة تانية،
   وأحداشر وفوق بيرجع للمفرد. «كيت من 1 قطع» و«كيت من 2 قطع» غلط. */
export function piecesPhrase(n) {
  const k = Number(n) || 0;
  if (k === 1) return 'قطعة واحدة مقصوصة';
  if (k === 2) return 'قطعتين مقصوصتين';
  if (k >= 3 && k <= 10) return k + ' قطع مقصوصة';
  return k + ' قطعة مقصوصة';
}

function modelBlock(brand, model, cards, wa, price, trim, shipGovs, draws) {
  const yrs = yearsText(model);
  /* المدى «2022-2027» كان بيتكسر بعد الشرطة على 390، فالعنوان كان بيقرا
     «T5 2022-» وسطر تاني «2027». الشرطة غير القابلة للكسر بتخلي المدى وحدة
     واحدة مهما ضاق العرض. */
  const yrsSolid = yrs ? yrs.replace(/-/g, '\u2011') : '';
  const pieces = model.pieces || [];
  /* العدد اللي بيتكتب هنا لازم يبقى نفس اللي الزائر بيشوفه في الصفحة الحقيقية:
     الصفوف سبع مجموعات، بس الشارات المرقّمة ١٢ (3-4 و5-6 و9-12 كل واحدة
     شارة بكذا رقم). العدد القديم كان بيعد الصفوف فيقول 7 والصفحة بتقول 12. */
  const n = pieces.reduce((sum, p) => {
    const m = String((p && p.n) || '').match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) return sum + Math.max(0, (+m[2]) - (+m[1]) + 1);
    return sum + 1;
  }, 0);
  const ar = nameAr(brand, model), en = nameEn(brand, model);
  const bpath = brandPath(brand.id);
  const piecesNote = KIT_PARTS.map((p) => p.ar).join('، ');
  /* مفيش عدد قطع في أي عنوان أو وصف (قرار محمود، ٣٠ ديسمبر): العنوان ماركة
     وموديل وسنة وبس، والوصف يقول القطع التلاتة من غير أي رقم. */
  const head = 'حماية ' + ar + (yrsSolid ? ' ' + yrsSolid : '');
  const line = 'كيت حماية داخلية لـ ' + ar + (yrs ? ' ' + yrs : '') + ': كيت مقصوص على المقاس' +
    (piecesNote ? ' زي ' + piecesNote : '') + '. فيلم TPU شفاف بيحمي من الخدوش.';

  /* الخيارات من قطع الموديل نفسه (طلب محمود، ٣١ ديسمبر) بدل التلاتة الثابتة. */
  const modelPieces = (model && model.pieces && model.pieces.length)
    ? model.pieces.map((p) => ({ ar: p.ar || p.en || '', en: p.en || p.ar || '' }))
    : null;
  /* اختيار واحد بس (قرار محمود، ٣١ ديسمبر): الطقم الكامل. */
  const pickList = [{ ar: 'الطقم الكامل', en: 'Full set' }];
  const pieceList = n
    ? '<ul class="ssr-pieces">' + pickList.map((p) =>
        '<li class="kp-row"><span class="kp-num" dir="ltr"></span>' +
        '<span class="kp-names"><span class="kp-ar">' + esc(p.ar) + '</span>' +
        '<span class="kp-en" dir="ltr">' + esc(p.en || p.ar) + '</span></span></li>').join('') + '</ul>'
    : '';

  const handle = model.handle || '';
  /* موديل اتعلّم «no_diagram»: الرسم اللي على الـhandle بتاعه مش بتاع سنته،
     فما بيتعرضش خالص. قاعدة المستخدم: رسمة غلط أسوأ من مفيش رسمة. */
  /* الرسم الرمادي بتاع الكيت اتشال من الموقع (قرار محمود ٣٠ ديسمبر). الصور
     اللي بتظهر بقت صور الصالون، وبعدها صورة العربية من برّه، وبعدها بلوك
     «اسألنا» - مفيش مربع فاضي. */
  /* كارت الكيت الجديد (ستايل ٣٠ ديسمبر: خلفية سودا، قطع خضرا، لافتات بيضا).
     الكارت بيتعرض بس لو الـhandle بتاعه موجود في assets/data/kit-cards.json،
     فموديل من غير كارت جديد بيفضل على صورته أو على «اسألنا» زي ما هو. */
  /* كارت الكيت (cards2) اتشال من صفحة الموديل: كان صورة زيادة بين الرسمة
     وصورة الصالون (بلاغ محمود، ٢ يناير). الترتيب: الرسمة → الصالون → سطر التنبيه. */
  const card = '';
  /* رسمة الشاشات/العدادات من مانيفست screens-drawings.json، بمفتاح الكتالوج
     (model.id). كانت بتظهر في صفحة /screens بس، وصفحة الموديل مكانت بتعرضها
     خالص — ١٢٧ مفتاح في المانيفست ملهاش صفحة، وصفحات الموديلات كلها من غير
     رسمة. (٢ يناير) */
  const dEntry = (draws && model.id) ? draws[model.id] : null;
  const drawSrc = (DRAWINGS_ON && dEntry) ? (dEntry.src || (dEntry.file ? '/assets/img/screens/' + dEntry.file : '')) : '';
  const drawFig = drawSrc
    ? '<figure class="ap-draw" data-draw="' + esc(model.id) + '">' +
      '<img src="' + esc(drawSrc + (drawSrc.indexOf('?') > -1 ? '&' : '?') + 'v=4') + '" alt="' + esc('رسمة قطع الحماية لـ ' + ar + (yrs ? ' ' + yrs : '')) + '" width="1400" height="900" loading="lazy" decoding="async" onerror="this.closest(\'figure\').style.display=\'none\'">' +
      '<figcaption>القطع المرقّمة على موديلك</figcaption></figure>'
    : '';
  const photo = model.interior ? '/' + String(model.interior).replace(/^\/+/, '') : '';
  /* عربية من غير صورة صالون: صورتها من برّه هي اللي بتقف في المكان، ومكتوب
     تحتها «العربية» مش «الصالون»، عشان حد ما يقراهاش على إنها الكابينة. */
  const ext = model.exterior ? '/' + String(model.exterior).replace(/^\/+/, '') : '';
  const extAlt = 'صورة ' + ar + (yrs ? ' ' + yrs : '') + ' من برّه / exterior photograph of ' + en;
  const imgAlt = 'كيت حماية إن شيلد لـ ' + ar + (yrs ? ' ' + yrs : '') +
    ' / InShield interior protection kit for ' + en + (yrs ? ' ' + yrs : '');
  /* الرسم الأول، وبعده صورة الصالون، ولو مفيش ولا واحد منهم الصفحة ما تقفش
     من غير صورة: بيتحط جسم القطع نفسه اللي المتصفح بيرسمه، بنفس الصورة
     ونفس النقط ونفس الليجنيد، مع سطر بيقول إن الرسم لسه قيد التجهيز. */
  /* الرسم بيظهر هنا كمان (الصفحة دي أول حاجة الزائر والزحف بيشوفوها)، بس
     محتاج قاعدة عرض في CSS: من غيرها الصورة كانت بتترسم بعرضها الأصلي
     1116 والعمود بيقصّها، فالقطع الجانبية كانت بتختفي من الناحيتين. */
  /* صفحة مفيش لها بلاطة مرسومة: الرسم مش موجود، والزائر مش عارف ليه. سطر
     واحد بنفس نبرة «اسألنا» بيقول السبب، بدل صفحة ساكتة. */
  /* السطر ده كان بيطلع على كل صفحة موديل حتى اللي ليها رسمة، لأن الشرط كان
     على الكارت (اللي بقى فاضي دايمًا) مش على الرسمة نفسها. (٢ يناير) */
  const noArt = (!DRAWINGS_ON || card || drawSrc || model.status === 'no_diagram') ? '' : '<p class="ap-note">' +
    esc('الرسم لسه مش منشور للموديل ده، اسألنا عليه على واتساب.') + '</p>';
  /* موديل من غير رسم صح: مفيش بلاطة فاضية ولا صورة عربية تانية. كارت
     «اسألنا» بنفس ستايل الموقع، وفيه زر واتساب. */
  const askArt = '<figure class="ap-ask"><div class="ap-ask-in">' +
    '<span class="ap-ask-ico" aria-hidden="true">؟</span>' +
    '<p class="ap-ask-h">' + esc('الرسم لسه مش منشور للموديل ده') + '</p>' +
    '<p class="ap-ask-p">' + esc('الكيت بيتركب على المقاس، والقطع بنأكدها معاك على واتساب قبل الطلب.') + '</p>' +
    (wa ? waButton(wa, 'السلام عليكم، عايز أسأل على كيت حماية ' + ar + (yrs ? ' ' + yrs : ''), 'اسألنا على واتساب') : '') +
    '</div></figure>';
  /* صورة الصالون بتتحط تحت الرسم كمان — الرسم لوحده مكانش بيسيب مكان
     لصورة الكابينة، وصفحات كتير بقت من غير «الداخلية» (٢ يناير). */
  /* صورة الصالون بقت WebP (نفس المقاس، ٤٠٪ أخف). الـjpg الأصلي بيتحفظ في
     data-jpg، ومعالج الأخطاء بيرجع له لو الـwebp ما نزلش — مفيش صورة مكسورة.
     (٢ يناير) */
  const photoWebp = String(photo || '').replace(/^\/?/, '/').replace(/(\/?assets\/img\/interiors\/[^?]+)\.jpe?g(\?|$)/i, '$1.webp$2');
  const photoFig = photo
    ? '<figure class="ap-photo ap-photo-under"><img src="' + esc(photoWebp) + '" data-jpg="' + esc(photo) + '" alt="' + esc(imgAlt) + '" width="1200" height="800" loading="lazy" decoding="async">'
      + '<figcaption data-i18n="kit.interior" style="font-size:13px;color:#cfdcd4;margin-top:6px">الداخلية</figcaption></figure>'
    : '';
  const art = card
    ? '<figure class="ap-art"><img src="' + esc(card) + '" alt="' + esc(imgAlt) + '" width="2200" height="1400" loading="eager" fetchpriority="high" decoding="async"></figure>' + photoFig
    : ((DRAWINGS_ON && model.status === 'no_diagram')
      ? askArt
      : (photo ? '<figure class="ap-photo"><img src="' + esc(photo) + '" alt="' + esc(imgAlt) + '" width="1200" height="800" loading="lazy" decoding="async"></figure>'
        : (ext ? '<figure class="ap-photo is-ext"><img src="' + esc(ext) + '" alt="' + esc(extAlt) + '" width="' + (model.exteriorSize ? model.exteriorSize[0] : 1200) + '" height="' + (model.exteriorSize ? model.exteriorSize[1] : 800) + '" loading="lazy" decoding="async"><figcaption>العربية</figcaption></figure>'
        : '')));

  /* رسالة الواتساب من صفحة الموديل: العربية والسنين والفئة والطقم الكامل،
     ونفس السطور اللي الكلاينت بيضيفها (الشحن/التركيب) لما يختارها العميل. */
  const waText = 'السلام عليكم، عايز كيت حماية داخلية'
    + '\n' + ar + (yrs ? ' · ' + yrs : '')
    + (trim ? '\nكيت فئة ' + trim : '')
    + '\nالطقم الكامل';

  /* خيارات الطلب (طلب محمود): الطقم كامل أو قطعة قطعة، شحن، تركيب عند البيت
     (القاهرة والجيزة بس)، حجز معاد. كلها بتتكتب في رسالة الواتساب. */
  /* قرار محمود (٢ يناير): «الطقم الكامل» هو الاختيار الوحيد على كل صفحة موديل.
     القطع بتتعرض في الرسمة وفي سطر الصفحة، مش كاختيارات في بلوك الطلب. */
  const partNames = [];
  const govs = (shipGovs && shipGovs.length ? shipGovs : ['القاهرة', 'الجيزة']);
  const opt = (list) => '<option value="">اختار المحافظة</option>' + list.map((g) => '<option>' + esc(g) + '</option>').join('');
  const chip = (attr, label, value) => '<label class="ko-chip"><input type="checkbox" ' + attr + (value ? ' value="' + esc(value) + '"' : '') + '><span>' + esc(label) + '</span></label>';
  const kitOrder = '<div class="ko" id="kitOrder" data-wa="' + esc(wa || '201147020100') + '" data-msg="' + esc('السلام عليكم، عايز كيت حماية داخلية\n' + ar + (yrs ? ' · ' + yrs : '') + (trim ? '\nكيت فئة ' + trim : '')) + '">' +
    '<h2>اختار القطع</h2><div class="ko-row">' + chip('data-full checked', 'الطقم الكامل') +
      partNames.map((pn) => chip('data-part checked', pn, pn)).join('') + '</div>' +
    /* «تركيب في الفرع» أول اختيار زي كارت صفحة الشاشة (طلب محمود، ٢ يناير)،
       و«حجز معاد» بقى لينك تحت زرار الواتساب بدل شريحة. */
    '<h2>إتمام الطلب</h2><div class="ko-row">' + chip('data-opt="branch"', 'تركيب في الفرع') + chip('data-opt="ship"', 'شحن') + chip('data-opt="home"', 'تركيب عند البيت') + '</div>' +
    '<label class="ko-sub" data-sub="ship" hidden>محافظة الشحن<select data-val="ship">' + opt(govs) + '</select></label>' +
    '<label class="ko-sub" data-sub="home" hidden>التركيب عند البيت (القاهرة والجيزة بس)<select data-val="home">' + opt(['القاهرة', 'الجيزة']) + '</select></label>' +
    '<label class="ko-sub" data-sub="book" hidden>المعاد اللي يناسبك<input type="date" data-val="book" lang="ar-EG" dir="rtl"></label>' +
    '<a class="ko-send" data-send href="' + waHref(wa || '201147020100', waText) + '" target="_blank" rel="noopener">إتمام الطلب على واتساب</a>' +
    '<a class="scr-book" href="/book?model=' + encodeURIComponent(ar + (yrs ? ' ' + yrs : '')) + '">احجز معاد</a>' +
    /* سطر «الرسمة مش مقياس» تحت زرار الواتساب بالحرف (طلب محمود، ٢ يناير). */
    '<p class="ap-scale-note">الرسمة دي مش مقياس. الفئات بتختلف في خامات العربية نفسها، فابعتلنا واعرف تفاصيل أكتر.</p>' +
    '</div><script src="/assets/js/kit-order.js?v=5" defer></script>';

  const sibs = siblings(brand, model, 12);
  /* العنوان الإنجليزي موجود في app.js من زمان، بس جوجل مش بيشوفه لأن التبديل
     بيحصل في المتصفح. هنا بقى في الـHTML اللي السيرفر بيبعته، وفي نفس الوقت
     كـalternateName في الـschema. العنوان الظاهر <title> بيفضل عربي: صفحة
     واحدة، عنوان واحد. */
  const enTitle = 'Interior protection kit for ' + en + (yrs ? ' ' + yrs : '');
  const enPieces = KIT_PARTS.map((p2) => p2.en).join(', ');
  const enBlock = '<section class="ap-en-foot" lang="en"><h2>In English</h2><p>' +
    esc(enTitle) + (enPieces ? ': ' + esc(enPieces) + '.' : '.') + ' ' +
    'Pre-cut TPU film, clear and self-healing, cut to the exact model and year. Shipped across Egypt, fitted at your home in Cairo and Giza or at our branch. Ask for your kit on WhatsApp.</p></section>';
  const arTitle = 'فيلم حماية داخلي ' + ar + (yrs ? ' ' + yrs : '') + ' | إن شيلد';
  const webpageLd = '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: arTitle,
    alternateName: enTitle,
    inLanguage: 'ar',
    url: ORIGIN + pathFor(brand.id, model.id)
  }).replace(/</g, '\\u003c') + '</script>';
  const jsonld = '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: ORIGIN + '/' },
      { '@type': 'ListItem', position: 2, name: (brand.ar || brand.name || ''), item: ORIGIN + bpath },
      { '@type': 'ListItem', position: 3, name: (model.name || '') + (yrs ? ' ' + yrs : ''), item: ORIGIN + pathFor(brand.id, model.id) }
    ]
  }).replace(/</g, '\\u003c') + '</script>';

  return pageOpen(
    crumb([['/', 'الرئيسية'], [bpath, brand.ar || brand.name || ''], [null, (model.name || '') + (yrs ? ' ' + yrs : '')]]) +
    '<section class="ask-panel' + (art ? '' : ' is-solo') + (card ? ' is-cardart' : '') + '">' +
      '<div class="ap-txt">' +
        /* عنوان واحد للصفحة. السطر الإنجليزي كان جوه نفس الـh1، فالصفحة
           كانت بتتقري كعنوانين واحد ورا التاني. نزل لسطر نص تحت العنوان. */
        '<h1 class="ap-name"><span class="ap-ar">' + esc(head) + '</span></h1>' +
        (yrs ? '<p class="ap-years">' + esc(yrs) + '</p>' : '') +
        '<p class="ap-line">' + esc(line) + '</p>' +
        (price ? '<p class="ap-price" style="margin:10px 0 0;font-weight:700;font-size:16px">' + esc(price) + '</p>' : '') +
        drawFig +
        /* قبل/بعد للبيانو بلاك: في مكانه الطبيعي تحت الرسمة وفوق الطلب،
           مش مدفون في آخر الصفحة قبل الفوتر. (٢ يناير) */
        pianoCompareHtml('ar') +
        kitOrder +
        '<p class="ap-back">' + (yearsLinks(model) ? 'موديلات: ' + yearsLinks(model) + ' · ' : '') +
        '<a href="/models" data-i18n="work.allModels">كل الموديلات</a></p>' +
        '<p class="ap-back">إيه اللي الكيت بيحميه: <a href="/guides/screens">الشاشة</a> · <a href="/guides/gauges-console">العدادات والكونسول</a> · <a href="/guides/tpu-film">فيلم TPU</a></p>' +
      '</div>' + art + noArt +
    '</section>' +
    (sibs.length ? '<section class="block"><div class="m-head"><h2>موديلات تانية من ' + esc(brand.ar || brand.name || '') + '</h2></div>' +
      grid(sibs) + '</section>' : '') +
    jsonld + webpageLd
  );
}

/* ---------- صفحة ماركة ---------- */
function brandBlock(brand, wa) {
  const models = visModels(brand).slice();
  const ar = brand.ar || brand.name || '';
  const withPieces = models.filter((m) => (m.pieces || []).length).length;
  return pageOpen(
    crumb([['/', 'الرئيسية'], ['/brands', 'الماركات'], [null, ar]]) +
    '<div class="m-head"><h1>' + esc('حماية سيارات ' + ar + ' — ' + models.length + ' موديل') + '</h1>' +
    '<p>' + esc('كل موديلات ' + ar + ' اللي بنقصّ لها كيت حماية داخلي: ' + models.length + ' موديل، ' + withPieces + ' منهم الكيت بتاعهم مرسوم على الموقع. اختار موديلك وشوف القطع.') + '</p>' +
    (wa ? '<p>' + waButton(wa, 'السلام عليكم، عايز أسأل على كيت حماية ' + ar, 'واتساب') + '</p>' : '') + '</div>' +
    grid(models.map((m) => modelCard(brand, m))) +
    '<p class="ap-back"><a href="/brands" data-i18n="work.allMakes">كل الماركات</a> · <a href="/models" data-i18n="work.allModels">كل الموديلات</a></p>'
  );
}

/* ---------- صفحة سنة ---------- */
function yearBlock(cat, year, wa) {
  const rows = [];
  (cat.brands || []).forEach((b) => {
    (b.models || []).forEach((m) => {
      const ys = yearsOf(m);
      const inYear = ys.some((r) => year >= r[0] && year <= (r[1] == null ? r[0] : r[1]));
      if (inYear) rows.push(modelCard(b, m));
    });
  });
  return pageOpen(
    crumb([['/', 'الرئيسية'], ['/models', 'الموديلات'], [null, String(year)]]) +
    '<div class="m-head"><h1>' + esc('موديلات ' + year + ' — كيتات حماية داخلية') + '</h1>' +
    '<p>' + esc('كل العربيات موديل ' + year + ' اللي عندنا لها كيت حماية داخلي مقصوص على المقاس: ' + rows.length + ' موديل.') + '</p>' +
    (wa ? '<p>' + waButton(wa, 'السلام عليكم، عايز أسأل على كيت حماية لموديل ' + year, 'واتساب') + '</p>' : '') + '</div>' +
    grid(rows) +
    '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a> · <a href="/brands" data-i18n="work.allMakes">كل الماركات</a></p>'
  );
}

/* ---------- الأقسام ---------- */
function brandsBlock(cat) {
  const brands = cat.brands || [];
  return pageOpen(
    crumb([['/', 'الرئيسية'], [null, 'الماركات']]) +
    '<div class="m-head"><h1>ماركات العربيات — كيتات حماية مقصوصة</h1>' +
    '<p>' + esc('اتفرج على كل ماركة بنقصّ لها كيت حماية داخلي: ' + brands.length + ' ماركة. اختار الماركة ووصل لموديل عربيتك.') + '</p></div>' +
    grid(brands.map((b) => '<a class="ssr-card" href="' + esc(brandPath(b.id)) + '">' +
      '<span class="ssr-ar">' + esc(b.ar || b.name || '') + '</span>' +
      '<span class="ssr-en" dir="ltr">' + esc(b.name || '') + '</span>' +
      '<span class="ssr-n">' + visModels(b).length + ' موديل</span></a>')) +
    '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a></p>'
  );
}

function modelsBlock(cat) {
  /* أول ١٢ كارت بنفس ترتيب العميل (اسم الماركة + اسم الموديل، إنجليزي)
     وفقط الموديلات اللي لها كيت. الباقي بيكمله الجافاسكريبت. */
  const withKit = [];
  (cat.brands || []).forEach((b) => {
    visModels(b).forEach((m) => {
      if (((m.kitRows || m.pieces || []) || []).length) withKit.push({ b: b, m: m });
    });
  });
  withKit.sort((x, y) => (String(x.b.name || '') + ' ' + String(x.m.name || ''))
    .localeCompare(String(y.b.name || '') + ' ' + String(y.m.name || ''), 'en'));
  const firstCards = withKit.slice(0, 12).map((r) => photoCard(r.b, r.m)).join('');
  const out = [];
  (cat.brands || []).forEach((b) => {
    const list = visModels(b).map((m) => modelCard(b, m));
    if (!list.length) return;
    out.push('<section class="block"><div class="m-head"><h2><a href="' + esc(brandPath(b.id)) + '">' + esc(b.ar || b.name || '') + '</a></h2></div>' +
      grid(list) + '</section>');
  });
  return pageOpen(
    crumb([['/', 'الرئيسية'], [null, 'الموديلات']]) +
    '<div class="m-head"><h1>كل موديلات العربيات — كيتات حماية داخلية</h1>' +
    '<p>كل موديلات العربيات: حماية داخلية TPU مقصوصة على المقاس. دوّر بالعربية أو بالقطعة.</p></div>' +
    (firstCards ? '<div class="model-grid" id="mDocGrid">' + firstCards + '</div>' : '') +
    out.join('')
  );
}

function electricBlock(cat) {
  /* مفاتيح القسم في الكتالوج مكتوبة «ماركة/موديل»، والكود القديم كان بيقارنها
     بـ m.id لوحده، فما كانش بيلاقي ولا واحدة — الصفحة كانت بتتقري «0 موديل»
     والزائر يشوف 95 بعد ثانيتين. بنحل المفاتيح بنفس طريقة المتصفح. */
  const el = cat.electric || {};
  const keys = new Set();
  const add = (raw) => {
    const str = String(raw == null ? '' : (typeof raw === 'string' ? raw : (raw.id || raw.model || '')));
    if (!str) return;
    const parts = str.split('/');
    if (parts.length > 1) { keys.add(parts[0] + '/' + parts[1]); keys.add(parts[1]); }
    else keys.add(str);
  };
  (el.models || []).forEach(add);
  (el.ids || []).forEach(add);
  const cards = [];
  (cat.brands || []).forEach((b) => {
    (b.models || []).forEach((m) => {
      if (keys.has(b.id + '/' + m.id) || keys.has(m.id)) cards.push(modelCard(b, m));
    });
  });
  const countLine = cards.length
    ? 'حماية داخلية TPU مقصوصة على المقاس للعربيات الكهربائية اللي عندنا: ' + cards.length + ' موديل.'
    : 'حماية داخلية TPU مقصوصة على المقاس للعربيات الكهربائية اللي عندنا.';
  return pageOpen(
    crumb([['/', 'الرئيسية'], [null, 'العربيات الكهربائية']]) +
    '<div class="m-head"><h1>العربيات الكهربائية — كيتات حماية داخلية</h1>' +
    '<p>' + esc(countLine) + '</p></div>' +
    (cards.length ? grid(cards) : '') +
    '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a> · <a href="/brands" data-i18n="work.allMakes">كل الماركات</a></p>'
  );
}

function materialBlock(cat) {
  const rows = (cat.material || []).map((r) =>
    '<li class="kp-row"><span class="kp-names"><span class="kp-ar">' + esc(r.ar || '') + '</span>' +
    '<span class="kp-en" dir="ltr">' + esc(r.en || '') + '</span></span></li>').join('');
  return pageOpen(
    crumb([['/', 'الرئيسية'], [null, 'الفيلم']]) +
    '<div class="m-head"><h1>الفيلم — حماية إن شيلد</h1>' +
    '<p>الفيلم اللي بنقصّه على مقاس عربيتك: TPU شفاف بيحمي من الخدوش.</p></div>' +
    (rows ? '<ul class="ssr-pieces">' + rows + '</ul>' : '') +
    '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a></p>',
    'material'
  );
}

/* ---------- حقوق الصور: صفحة مصادر حقيقية، مش سطر فاضي ---------- */
const CRED_SECTIONS = [
  /* كروت الكيت: قسم مستقل قبل صور الكابينة، لأن الكروت دي حاجة إحنا عملناها
     مش صورة من مصدر خارجي. محمود طلب السطر ده بنصه. */
  ['cred.kits.h', ['cred.kits.1']],
  ['cred.cabin.h', ['cred.cabin.1']],
  ['cred.rev.h', ['cred.rev.1']],
  ['cred.mark.h', ['cred.mark.1']]
];
const CRED_AR = {
  'cred.kits.h': 'كروت الكيت والرسومات',
  'cred.kits.1': 'رسومات الكيت المعروضة على الموقع رسومات أصلية من إنشيلد بروتكشن.',
  'cred.cabin.h': 'صور الكابينة',
  'cred.cabin.1': 'الصور معروضة للتعريف بالعربية اللي بنجهزلها الكيت.',
  'cred.cabin.2': '',
  /* CC BY-SA بيطلب إن الترخيص نفسه يبقى لينك، والليسنك بيتكتب HTML لأن
     data-i18n بيستبدل النص كله ويمسح أي لينك جواه. */
  'cred.cabin.3': '',
  'cred.cabin.4': '',
  'cred.rev.h': 'تقييمات العملاء',
  'cred.rev.1': 'الآراء اللي على الموقع آراء عملاء حقيقيين على خرائط Google، منشورة زي ما كتبوها من غير تعديل ولا قص.',
  'cred.mark.h': 'أسماء الماركات وشعاراتها',
  'cred.mark.1': 'أسماء الماركات وشعاراتها ملك أصحابها، ومستعملة هنا للتعريف بالعربية بس. مفيش بينا وبين أي ماركة علاقة رعاية أو اعتماد، ومفيش ماركة بتراجع أو بتقر الموقع ده.',
  'cred.mark.2': 'مفيش بينا وبين أي ماركة علاقة رعاية أو اعتماد، ومفيش ماركة بتراجع أو بتقر الموقع ده.'
};
function creditsBlock(cat) {
  const HTML_KEYS = { 'cred.cabin.3': 1 };
  /* سطور حقوق صور الكابينة: بتتولد من بيانات الكتالوج نفسها (المصور + الرخصة
     + لينك المصدر). الصور اللي مالهاش مصدر مسجل مالهاش سطر هنا. */
  const cabinItems = [];
  for (const b of (cat && cat.brands) || []) {
    for (const m of (b.models || [])) {
      const c = m.photoCredit;
      if (!c || !(c.ar || c.en)) continue;
      /* السطر بيتكتب بالعربي والإنجليزي مع بعض، والـCSS بيوري لغة الصفحة
         بس. الصور اللي مالهاش مصدر مسجل مالهاش سطر هنا. */
      const labelAr = ((b.ar || b.name || '') + ' ' + (m.ar || m.name || '')).trim();
      const labelEn = ((b.name || b.ar || '') + ' ' + (m.name || m.ar || '')).trim() + ' interior protection kit';
      const txtAr = c.ar || c.en;
      const txtEn = c.en || c.ar;
      cabinItems.push('<li><b><span class="c-ar">' + esc(labelAr) + '</span><span class="c-en">' + esc(labelEn) + '</span></b>' +
        ' — <span class="c-ar">' + esc(txtAr) + '</span><span class="c-en">' + esc(txtEn) + '</span>' +
        (c.url ? ' — <a href="' + esc(c.url) + '" target="_blank" rel="noopener nofollow">Wikimedia Commons</a>' : '') + '</li>');
    }
  }
  const body = CRED_SECTIONS.map(function (sec) {
    const h = sec[0];
    let items = sec[1].map(function (k) {
      if (HTML_KEYS[k]) return '<li><span data-i18n-html="' + k + '">' + CRED_AR[k] + '</span></li>';
      return '<li><span data-i18n="' + k + '">' + esc(CRED_AR[k]) + '</span></li>';
    }).join('');
    if (h === 'cred.cabin.h' && cabinItems.length) items += cabinItems.join('');
    return '<div class="m-head"><h2 data-i18n="' + h + '">' + esc(CRED_AR[h]) + '</h2></div>' +
      '<ul class="cred-list">' + items + '</ul>';
  }).join('');
  return pageOpen(
    '<nav class="crumb"><a href="/" data-i18n="crumb.home">الرئيسية</a><span>›</span>' +
    '<span><span class="c-ar">حقوق الصور</span><span class="c-en">Image credits</span></span></nav>' +
    '<style>.c-en{display:none}html[lang="en"] .c-en{display:inline}' +
      'html[lang="en"] .c-ar{display:none}</style>' +
    '<div class="m-head"><h1><span class="c-ar">حقوق الصور</span><span class="c-en">Image credits</span></h1></div>' +

    body +
    '<p class="ap-back"><a href="/" data-i18n="crumb.home">الرئيسية</a> · <a href="/models" data-i18n="ev.modelAll">كل الموديلات</a></p>',
    'credits'
  );
}

function simpleBlock(title, line, crumbName, links, keys) {
  keys = keys || {};
  const at = (k) => (k ? ' data-i18n="' + k + '"' : '');
  return pageOpen(
    crumb([['/', 'الرئيسية'], [null, crumbName]]) +
    '<div class="m-head"><h1' + at(keys.h1) + '>' + esc(title) + '</h1><p' + at(keys.p) + '>' + esc(line) + '</p></div>' +
    (links || '')
  );
}

/* ---------- المخرج ---------- */
export function buildSsr(opts) {
  const kind = opts.kind || {};
  const cat = opts.cat || {};
  const hit = opts.hit || null;
  const cards = opts.cards || new Set();
  const wa = opts.wa || '';
  const price = opts.price || '';
  const trim = String(opts.trim || '').trim();
  try {
    if (kind.kind === 'model' && hit && hit.brand && hit.model) return modelBlock(hit.brand, hit.model, cards, wa, price, trim,
      ((cat.shipping && cat.shipping.governorates) || []).map((g) => (g && g.ar) || g).filter((g) => typeof g === 'string'),
      opts.draws || null);
    if (kind.kind === 'brand' && hit && hit.brand) return brandBlock(hit.brand, wa);
    if (kind.kind === 'year') return yearBlock(cat, kind.year, wa);
    if (kind.kind === 'section') {
      if (kind.name === 'brands') return brandsBlock(cat);
      if (kind.name === 'models') return modelsBlock(cat);
      if (kind.name === 'electric') return electricBlock(cat);
      if (kind.name === 'material') return materialBlock(cat);
      if (kind.name === 'work') return simpleBlock('شغلنا — إن شيلد', 'صور من شغل إن شيلد: كيتات حماية داخلية على عربيات حقيقية.', 'شغلنا',
        '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a> · <a href="/brands" data-i18n="work.allMakes">كل الماركات</a></p>',
        { h1: 'work.h1', p: 'work.p' });
      if (kind.name === 'search') return simpleBlock('بحث قطع الحماية — إن شيلد', 'دوّر على عربيتك أو على قطعة حماية معينة.', 'بحث',
        '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a> · <a href="/brands" data-i18n="work.allMakes">كل الماركات</a></p>');
      if (kind.name === 'credits') return creditsBlock(cat);
    }
  } catch (e) { return ''; }
  return '';
}


/* ---------- الرئيسية: الأقسام في الرد نفسه ----------
   الرئيسية كانت بتوصل فاضية، والجافاسكريبت بيرسم الأقسام بعد ما الكتالوج
   (٩٠٠ ك.ب) يوصل، فالصفحة على نت ضعيف بتفضل شل. الدالة دي بتكتب نفس الأقسام
   في الـHTML اللي بيرجع من السيرفر؛ app.js بيعيد رسمها زي ما هي لما يشتغل،
   فمفيش نسختين. */
export function homeBlocks(opts) {
  const cat = opts.cat || {};
  const cards = opts.cards || new Set();
  const gallery = opts.gallery || [];
  const logos = opts.logos || {};
  const brands = (cat.brands || []).filter((b) => b && b.id);
  const out = { featured: '', cats: '', brands: '', work: '', pieces: '' };
  /* الوضع الإنجليزي: الكروت على الرئيسية كانت بتفضل بأسماء عربي في نص إنجليزي. */
  const en = opts.en === true;

  /* الأكثر مبيعاً: نفس قاعدة app.js، الكارت لازم يكون معاه صورة (كارت مرسوم) */
  const byId = new Map(brands.map((b) => [b.id, b]));
  const feat = [];
  for (const key of (cat.featured || [])) {
    const parts = String(key).split('/');
    const b = byId.get(parts[0]);
    const m = b && parts[1] ? (b.models || []).find((x) => x.id === parts[1]) : null;
    if (!b || !m) continue;
    const shot = m.interior ? '/' + String(m.interior).replace(/^\/+/, '')
      : (m.exterior ? '/' + String(m.exterior).replace(/^\/+/, '') : '');
    if (!shot) continue;
    /* نفس مصغّرة /models (٤٠٠px webp). الكارت في الـSSR كان بياخد الصورة
       الكاملة، والمتصفح بيبدأ ينزّلها قبل ما الـJS يعيد الرسم بالمصغّرة -
       يعني ١٠ صور كاملة بتتحمّل على الفاضي في الرئيسية. (٢ يناير) */
    const shotThumb = shot.replace(/^\/assets\/img\/interiors\/([^\/?]+)\.(?:jpe?g|png|webp)(\?|$)/i, '/assets/img/interiors/s/$1.webp$2');
    feat.push([b, m, shotThumb]);
  }
  out.featured = feat.slice(0, 12).map(([b, m, shot]) => {
    const href = esc(pathFor(b.id, m.id));
    const yrs = yearsText(m);
    const nmAr = esc(nameAr(b, m));
    const nmEn = esc(nameEn(b, m));
    const main = en ? nmEn : nmAr;
    const alt = en ? ('Interior protection kit for ' + nmEn) : ('حماية داخلية لسيارة ' + nmAr);
    return '<article class="feat-card is-photo ssr-card">' +
      '<a class="fc-img" href="' + href + '"><img loading="lazy" decoding="async" src="' + esc(shot) + '" alt="' + alt + '">' +
      '<span style="' + VH + '">' + alt + '</span></a>' +
      '<div class="fc-body"><a class="fc-name" href="' + href + '">' + main + '</a>' +
      '<span class="fc-ar" dir="ltr">' + (en ? nmAr : nmEn) + '</span>' +
      (yrs ? '<span class="fc-years">' + esc(yrs) + '</span>' : '') + '</div></article>';
  }).join('');

  /* الأقسام: نفس كروت app.js، بلينكات حقيقية مش hash */
  /* الأقسام: نفس كروت app.js، بلينكات حقيقية مش hash.
     الصورة بقت <picture>: ملف الموبايل على الموبايل، وwebp لللي بيدعمه،
     والـjpg بديل. قبل كده الـSSR كان بيحط ملف الديسكتوب على كل المقاسات
     (home-d ٣١١ كيلو على الموبايل) والـJS بعدها يعيد الرسم بملف تاني. */
  const CATS = en ? [
    ['Clear TPU film protecting a car screen and gauges', '/models', '/assets/img/hero/cat-cars.webp', '/assets/img/hero/cat-cars.webp'],
    ['Interior protection for an electric car screen and console', '/electric', '/assets/img/hero/cat-ev.webp', '/assets/img/hero/cat-ev.webp'],
    ['Map of InShield kit delivery to every governorate in Egypt', '/models', '/assets/img/hero/ship-m-2027-v4.webp', '/assets/img/hero/ship-m-2027-v4.webp'],
    ['InShield technician fitting a protection kit at the customer home', '/models', '/assets/img/hero/home-d.webp', '/assets/img/hero/home-d.webp'],
    ['Digital screens and gauges covered with clear TPU film', '/screens', '/assets/img/hero/screens-tile2.webp', '/assets/img/hero/screens-tile2.webp']
  ] : [
    ['حماية داخلية بفيلم TPU شفاف على شاشة وعدادات عربية', '/models', '/assets/img/hero/cat-cars.webp', '/assets/img/hero/cat-cars.webp'],
    ['حماية داخلية لعربية كهربائية — الشاشة والكونسول', '/electric', '/assets/img/hero/cat-ev.webp', '/assets/img/hero/cat-ev.webp'],
    ['خريطة شحن كيتات إن شيلد لكل محافظات مصر', '/models', '/assets/img/hero/ship-m-2027-v4.webp', '/assets/img/hero/ship-m-2027-v4.webp'],
    ['فني إن شيلد بيركّب كيت الحماية عند بيت العميل', '/models', '/assets/img/hero/home-d.webp', '/assets/img/hero/home-d.webp'],
    ['حماية الشاشات والعدادات الرقمية بفيلم TPU شفاف', '/screens', '/assets/img/hero/screens-tile2.webp', '/assets/img/hero/screens-tile2.webp']
  ];
  out.cats = CATS.map(function (c) {
    var label = c[0], href = c[1], m = c[2], d = c[3];
    var body;
    if (/\.webp$/i.test(d) && d === m) {
      body = '<img src="' + d + '" alt="' + esc(label) + '" loading="lazy" decoding="async">';
    } else if (/\.webp$/i.test(d)) {
      body = '<picture><source media="(max-width:759px)" srcset="' + m + '">'
        + '<img src="' + d + '" alt="' + esc(label) + '" loading="lazy" decoding="async"></picture>';
    } else {
      body = '<picture><source media="(max-width:759px)" type="image/webp" srcset="' + String(m).replace(/\.jpe?g$/i, '.webp') + '">'
        + '<source media="(max-width:759px)" srcset="' + m + '">'
        + '<source type="image/webp" srcset="' + String(d).replace(/\.jpe?g$/i, '.webp') + '">'
        + '<img src="' + d + '" alt="' + esc(label) + '" loading="lazy" decoding="async"></picture>';
    }
    return '<a class="cat-tile cat-tile--svc" href="' + href + '">'
      + '<span class="cat-photo">' + body + '</span>'
      + '<span class="cat-name">' + esc(label) + '</span></a>';
  }).join('');

  /* الماركات: كلها، أبجدي عربي زي قايمة الصفحة */
  const sorted = brands.slice().sort((x, y) => String(x.ar || x.name || '').localeCompare(String(y.ar || y.name || ''), 'ar'));
  out.brands = sorted.map((b) => {
    const L = logos[b.id];
    const mark = (L && L.file)
      ? '<span class="bl' + (L.plate === 'dark' ? ' is-dark' : '') + '"><img src="' + esc(L.file) + '" alt="' + esc(b.name || b.ar || '') + '" width="192" height="192" loading="lazy" decoding="async"></span>'
      : '<span class="bl is-empty" aria-hidden="true"></span>';
    return '<a class="brand-card ssr-card" href="' + esc(brandPath(b.id)) + '">' + mark +
      '<span class="ar">' + esc(b.ar || b.name || '') + '</span>' +
      '<span class="en" dir="ltr">' + esc(b.name || '') + '</span>' +
      '<span class="cnt">' + visModels(b).length + ' موديل</span></a>';
  }).join('');

  /* سابقة الأعمال: أول تلاتة، وكلها بتودي على صفحة الشغل */
  out.work = gallery.slice(0, 3).map((it) => {
    const shot = it.type === 'video' ? (it.poster || '') : (it.src || '');
    const cap = it.capAr || it.capEn || '';
    /* النص البديل: اللي اتكتب في اللوحة الأول، وبعده الكابشن، وبعده وصف عام.
       صورة بلا وصف أسوأ من وصف عام صحيح. */
    const alt = it.altAr || it.altEn || cap || 'شغل إن شيلد — كيت حماية داخلي مركّب';
    const img = shot
      ? '<img decoding="async" src="/' + esc(String(shot).replace(/^\/+/, '')) + '" alt="' + esc(alt) + '">'
      : '<span class="wt-noimg"></span>';
    return '<a class="work-tile is-photo" href="/work">' + img + (cap ? '<span class="wt-cap">' + esc(cap) + '</span>' : '') + '</a>';
  }).join('');

  /* القطع: نفس اللي app.js بيرسمه، صورة القطع وتحت منها التلات أصناف */
  const PIECES = ['الشاشات', 'العدادات', 'البيانو بلاك'];
  out.pieces = '<div class="pieces-ref-wrap">' +
    '<a class="pieces-ref-btn" href="/assets/img/pieces/interior-pieces.jpg?v=2" target="_blank" rel="noopener">' +
    '<img class="pieces-ref" src="/assets/img/pieces/interior-pieces.jpg?v=2" alt="قطع حماية إن شيلد مقصوصة على المقاس" width="1072" height="960" decoding="async">' +
    '<span class="pieces-zoom">دوس للتكبير</span></a></div>' +
    '<div class="group-list is-three">' + PIECES.map((k) => '<article class="group-card"><h3>' + esc(k) + '</h3></article>').join('') + '</div>';

  return out;
}

/* يحط الأقسام جوه الشل. حاوية مش موجودة = الصفحة تفضل زي ما هي. */
export function fillHome(html, blocks) {
  /* كل استبدال بيبدأ من الناتج اللي قبله، مش من الصفحة الأصلية، وإلا كل
     حاوية بتمسح اللي قبلها. */
  const put = (src, tag, id, inner) => {
    if (!inner) return src;
    const re = new RegExp('(<' + tag + '[^>]*id="' + id + '"[^>]*>)(</' + tag + '>)');
    if (!re.test(src)) return src;
    return src.replace(re, (m, open) => open + inner + '</' + tag + '>');
  };
  let out = html;
  out = put(out, 'div', 'featuredGrid', blocks.featured);
  out = put(out, 'div', 'catGrid', blocks.cats);
  out = put(out, 'div', 'brandGrid', blocks.brands);
  out = put(out, 'div', 'workStripGrid', blocks.work);
  out = put(out, 'div', 'kitGrid', blocks.pieces);
  if (blocks.work) out = out.replace('<section class="section" id="workStrip" hidden>', '<section class="section" id="workStrip">');
  return out;
}
