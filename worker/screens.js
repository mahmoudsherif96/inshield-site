/* ---------- قسم الشاشات والعدادات: إدارة من اللوحة ----------
   القسم بيتولد من ملفين في الريبو: assets/data/screen-cards.json (الكروت)
   وassets/data/screens-drawings.json (مانيفست الرسمات). الملفين دول مالهمش
   علاقة باللوحة، وأي تعديل فيهم محتاج ديبلوي.

   الطبقة دي بتخلي اللوحة تحكم في القسم من غير كود، من غير ما تلمس الملفين:
   - draws: رسمة مرفوعة لموديل معيّن (بترجّح على مانيفست الريبو).
   - hidden: موديلات مخفية من القسم (بترجع بضغطة).
   - import: استيراد بالجملة — بترفع صور كتير مرة واحدة والاسم بيحدد الموديل.

   الحفظ في مسودة، والنشر هو اللي بيطلعه على الموقع — زي باقي أجزاء اللوحة. */

export const SCREENS_PARTS = [
  { id: 'screen', ar: 'الشاشة' },
  { id: 'gauges', ar: 'العدادات' },
  { id: 'console', ar: 'الكونسول' },
  { id: 'piano', ar: 'البيانو بلاك' }
];

function str(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }
function fname(v) { return String(v == null ? '' : v).replace(/[^A-Za-z0-9._-]/g, '').slice(0, 90); }

/* اسم الملف بيحدد الموديل: acura-adx-2025-2027.png أو
   acura-adx-2025-2027-screen.webp — الاتنين بيرجعوا لنفس الموديل. */
export function modelIdFromName(name) {
  let s = String(name || '').split('/').pop().split('?')[0];
  s = s.replace(/\.[A-Za-z0-9]+$/, '');
  s = s.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (s.slice(-7) === '-screen') s = s.slice(0, -7);
  return s;
}

/* تطبيع المستند: أي مفتاح مش نص، أو ملف باسم غريب، بيتشال. */
export function screensClean(doc) {
  const draws = {};
  const src = (doc && doc.draws) || {};
  for (const k of Object.keys(src)) {
    const id = modelIdFromName(k);
    const file = fname(src[k] && src[k].file ? src[k].file : src[k]);
    if (!id || !file) continue;
    draws[id] = { file: file, at: str(src[k] && src[k].at, 40) || new Date().toISOString() };
  }
  const hidden = [];
  const seen = {};
  for (const raw of ((doc && doc.hidden) || [])) {
    const id = modelIdFromName(raw);
    if (!id || seen[id]) continue;
    seen[id] = 1;
    hidden.push(id);
  }
  return { version: 1, draws: draws, hidden: hidden, updatedAt: str(doc && doc.updatedAt, 40) || new Date().toISOString() };
}

/* الرسمة النهائية للموديل: المرفوعة من اللوحة الأول، وبعدها مانيفست الريبو.
   بيرجّع {src, source} — src فاضي معناه مفيش رسمة خالص (مفيش بلوك على الصفحة). */
export function drawingFor(modelId, over, manifestEntry) {
  const o = over && over.draws ? over.draws[modelId] : null;
  if (o && o.file) return { src: '/assets/img/screens/' + o.file, source: 'panel' };
  const m = manifestEntry;
  if (!m) return { src: '', source: '' };
  if (m.src) return { src: m.src, source: 'repo' };
  /* ?v=4: الرسمات بتتغير بنفس الاسم، فمن غير النسخة دي المتصفح بيفضل
     يعرض الرسمة القديمة من الكاش أسبوع. */
  if (m.file) return { src: '/assets/img/screens/' + m.file + '?v=4', source: 'repo' };
  return { src: '', source: '' };
}

export function isHidden(modelId, over) {
  return !!(over && (over.hidden || []).indexOf(modelId) > -1);
}

/* قايمة القسم بعد تطبيق تعديلات اللوحة: مخفي؟ رسمة إيه؟ منين؟ */
export function screensList(cardsDoc, manifest, over) {
  const out = [];
  for (const c of ((cardsDoc && cardsDoc.cards) || [])) {
    if (!c || !c.modelId) continue;
    const d = drawingFor(c.modelId, over, manifest ? manifest[c.modelId] : null);
    out.push({
      modelId: c.modelId,
      handle: c.handle || '',
      brand: c.brand || '',
      brandName: c.brandName || c.brand || '',
      model: c.model || '',
      years: (c.years && c.years[0]) ? (c.years[0][0] + '–' + c.years[0][1]) : '',
      photo: c.interior || c.photo || '',
      drawing: d.src,
      source: d.source,
      hidden: isHidden(c.modelId, over)
    });
  }
  return out;
}

export function screensCounts(list) {
  const withDraw = list.filter(function (x) { return x.drawing; }).length;
  const hidden = list.filter(function (x) { return x.hidden; }).length;
  return { total: list.length, withDraw: withDraw, withoutDraw: list.length - withDraw, hidden: hidden };
}

/* الكروت اللي بتتخدم على الموقع: المخفي بيتشال، والرسمة بتيجي من اللوحة لو موجودة. */
export function applyOverlay(cardsDoc, over) {
  const cards = ((cardsDoc && cardsDoc.cards) || []).filter(function (c) {
    return c && c.modelId && !isHidden(c.modelId, over);
  });
  return Object.assign({}, cardsDoc, { cards: cards });
}
