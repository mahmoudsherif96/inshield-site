/* معاينة قبل النشر — لكل الأجزاء من مكان واحد.
   ---------------------------------------------------------------------
   المشكلة: كل جزء عنده مسودة (slides:draft، faq:draft…) لكن مفيش طريقة
   يشوفها صاحب الموقع قبل ما ينشرها، إلا نصوص الصفحات وبيانات الموقع.

   الحل من غير ما نلمس أي موديول: الطلب اللي جاي بلينك معاينة (?pv=<توكن>)
   بنلفّ له التخزين في غلاف (proxy) بيرجّع المسودة مكان المنشور — وقت الطلب
   ده بس. أي صفحة بتترسم بتقرا التخزين عادي، فبتشوف المسودة من غير ما تعرف.
   الزائر العادي (من غير توكن) بيشوف المنشور زي ما هو.

   ده بيغطي: السلايدر، الأسئلة، سابقة الأعمال، الماركات، التقييمات،
   الأكثر مبيعاً، الألوان، والخطوط. (نصوص الموقع وبيانات الموقع عندهم
   مسار معاينة خاص بيهم من قبل.) */

const PV_PREFIX = 'pv:';
const PV_TTL_MS = 6 * 60 * 60 * 1000;

/* كل جزء: المسودة بتاعته، والحقول اللي بتتبدّل جوه published:v1.
   الأجزاء اللي ليها مفتاح لوحدها (الألوان والخطوط) بتتبدّل بالمفتاح. */
export const PV_PARTS = {
  /* pick: بيحوّل مستند المسودة للشكل اللي الموقع بيقراه من published:v1.
     كل جزء عنده شكل مسودة مختلف (items، slides، names/order…)، والتحويل ده
     هو اللي بيخلي المعاينة تعرض المسودة فعلًا بدل ما تعرض المنشور. */
  slides: { draft: 'slides:draft', pick: function (d) { return { slides: d.slides }; } },
  faq: { draft: 'faq:draft', pick: function (d) { return { faq: d.items }; } },
  gallery: { draft: 'gallery:draft', pick: function (d) { return { gallery: { items: d.items } }; } },
  brands: { draft: 'brands:draft', pick: function (d, pub) {
    return {
      brands: Object.assign({}, (pub && pub.brands) || {}, { names: d.names, order: d.order }),
      brandMarks: Object.assign({}, (pub && pub.brandMarks) || {}, d.marks || {})
    };
  } },
  reviews: { draft: 'reviews:draft', pick: function (d, pub) {
    const a = d.aggregate || {};
    const cards = (d.cards || []).map(function (c) { return Object.assign({}, c); });
    return {
      reviews: Object.assign({}, (pub && pub.reviews) || {}, { rating: a.rating, count: a.count, listing: a.listing, readAt: a.readAt }),
      googleReviews: Object.assign({}, (pub && pub.googleReviews) || {}, { listing: a.listing, rating: a.rating, count: a.count, readAt: a.readAt, reviews: cards })
    };
  } },
  featured: { draft: 'featured:draft', pick: function (d) { return { featured: { keys: d.featured, electric: d.electric, title: d.title } }; } },
  theme: { swap: ['theme:live', 'theme:draft'] },
  /* شكل الموقع: مسافات واستدارة وحجم وظل — نفس فكرة الألوان. */
  shape: { swap: ['shape:live', 'shape:draft'] },
  /* محافظات الشحن: قايمة واحدة، والمنشور مفتاح والمسودة مفتاح. */
  shipping: { swap: ['shipping:live', 'shipping:draft'] },
  /* مناطق التركيب عند البيت. */
  install: { swap: ['install:live', 'install:draft'] },
  /* القائمة اللي فوق وروابط الفوتر. */
  chrome: { swap: ['chrome:live', 'chrome:draft'] },
  /* فورم «العربية مش موجودة». */
  notlisted: { swap: ['notlisted:live', 'notlisted:draft'] },
  /* بوب أب الخصم. */
  popup: { swap: ['popup:live', 'popup:draft'] },
  /* الزينة (المناسبات). */
  occasions: { swap: ['occasions:live', 'occasions:draft'] },
  fonts: { swap: ['fonts:live', 'fonts:draft'] },
  /* الأقسام والبانرات والسيو: المسودة مفتاح لوحده، والمنشور مفتاح تاني،
     فالمعاينة بتقرا مفتاح المسودة مكان المنشور وقت الطلب ده بس. */
  sections: { swap: ['sections:v1', 'sections:draft'] },
  banners: { swap: ['banners:v1', 'banners:draft'] },
  /* قبل/بعد: نفس فكرة البانرات — المسودة مفتاح لوحدها. */
  beforeafter: { swap: ['beforeafter:v1', 'beforeafter:draft'] },
  seo: { swap: ['seo:v1', 'seo:draft'] },
  prices: { swap: ['prices:v1', 'prices:draft'] },
  /* الكتالوج: المسودة قايمة موديلات جديدة بس، مش نسخة كاملة من المنشور،
     فالمعاينة بتضيفها على المنشور بدل ما تبدّل المفتاح. */
  cars: { draft: 'draft:v1', pick: function (d, pub) {
    const models = ((pub && pub.models) || []).slice();
    const add = (d && d.models) || [];
    for (const r of add) {
      if (!r || !r.handle) continue;
      if (!models.some(function (x) { return x.handle === r.handle; })) models.push(r);
    }
    return { models: models };
  } },
  /* نصوص الموقع وبياناته: مفتاح المنشور ومفتاح المسودة، زي الأقسام. */
  texts: { swap: ['texts:v1', 'texts:draft'] },
  sitedata: { swap: ['site:live', 'site:draft'] },
  /* الزينة: الألوان والخطوط مع بعض في معاينة واحدة. */
  zina: { group: ['theme', 'fonts', 'shape'] },
  /* كل الموقع بمسوداته مرة واحدة: زرار «معاينة الموقع كله». */
  all: { all: true }
};

export const PV_PART_IDS = Object.keys(PV_PARTS);

export async function mintPreview(env, part, path) {
  if (!env.CATALOGUE_KV) return { ok: false, error: 'مخزن الإعدادات مش مربوط' };
  const p = String(part || '');
  if (!PV_PARTS[p]) return { ok: false, error: 'الجزء ده مالوش معاينة' };
  const token = 'pv' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const to = String(path || '/');
  await env.CATALOGUE_KV.put(PV_PREFIX + token, JSON.stringify({ part: p, path: to, at: Date.now() }), { expirationTtl: Math.floor(PV_TTL_MS / 1000) });
  const u = String(env.SITE_ORIGIN || 'https://inshieldprotection.com');
  const sep = to.indexOf('?') > -1 ? '&' : '?';
  return { ok: true, url: u + (to.charAt(0) === '/' ? to : '/' + to) + sep + 'pv=' + encodeURIComponent(token) };
}

export async function readPreview(env, token) {
  const t = String(token || '');
  if (!t || !env.CATALOGUE_KV) return null;
  try {
    const doc = await env.CATALOGUE_KV.get(PV_PREFIX + t, { type: 'json' });
    if (!doc || !doc.part || !PV_PARTS[doc.part]) return null;
    if (doc.at && (Date.now() - doc.at) > PV_TTL_MS) return null;
    return doc;
  } catch (e) { return null; }
}

/* الغلاف اللي بيخلي قراءة التخزين ترجّع المسودة. */
export async function previewEnv(env, token) {
  const doc = await readPreview(env, token);
  if (!doc || !env || !env.CATALOGUE_KV) return env;
  const cfg = PV_PARTS[doc.part];
  if (!cfg) return env;
  const kv = env.CATALOGUE_KV;
  /* «all» = كل المسودات مع بعض. غير كده الجزء المطلوب لوحده. */
  const parts = cfg.all
    ? Object.keys(PV_PARTS).filter(function (k) { return k !== 'all' && k !== 'zina'; }).map(function (k) { return PV_PARTS[k]; })
    : (cfg.group ? cfg.group.map(function (k) { return PV_PARTS[k]; }).filter(Boolean) : [cfg]);
  const drafts = {};
  let any = false;
  for (const p of parts) {
    if (p.draft) {
      try { drafts[p.draft] = await kv.get(p.draft, { type: 'json' }); } catch (e) { drafts[p.draft] = null; }
      if (drafts[p.draft]) any = true;
    }
    if (p.swap) {
      try { drafts[p.swap[1]] = await kv.get(p.swap[1], { type: 'json' }); } catch (e) { drafts[p.swap[1]] = null; }
      if (drafts[p.swap[1]]) any = true;
    }
  }
  /* مفيش مسودة: المعاينة بتورّي المنشور زي ما هو، مش صفحة فاضية */
  if (!any) return env;
  const proxied = {
    get: function (k, o) {
      for (const p of parts) {
        if (p.swap && k === p.swap[0] && drafts[p.swap[1]]) return kv.get(p.swap[1], o);
      }
      if (k === 'published:v1') {
        const ready = [];
        for (const p of parts) {
          if (p.pick && drafts[p.draft]) ready.push(p);
        }
        if (ready.length) {
          return Promise.resolve(kv.get(k, o)).then(function (pub) {
            const out = Object.assign({}, (pub && typeof pub === 'object') ? pub : {});
            for (const p of ready) {
              const patch = p.pick(drafts[p.draft], out);
              if (!patch) continue;
              for (const f of Object.keys(patch)) if (patch[f] !== undefined) out[f] = patch[f];
            }
            return out;
          });
        }
      }
      return kv.get(k, o);
    },
    put: function (k, v, o) { return kv.put(k, v, o); },
    delete: function (k) { return kv.delete(k); },
    list: function (o) { return kv.list(o); }
  };
  /* علامة على الغلاف: كاش الذاكرة في العامل بيمسك القيمة اللي رجعت من
     المعاينة (المنشور بعد ما المسودة اتحطت عليه) وبيخدمها للزوار بعد كده.
     الأعلامة دي بتخلي القراءة في وضع المعاينة تعدّي الكاش خالص. */
  proxied.__pv = true;
  /* نسخة سطحية مش Object.create: handleRequest بيعمل Object.assign({}, env)
     على الـenv، والـassign بينسخ الحقول اللي على الكائن نفسه بس — فلو الـenv
     اتبنى بالبروتوتايب، كل الروابط (ASSETS وغيره) بتضيع والصفحة بتقع. */
  return Object.assign({}, env, { CATALOGUE_KV: proxied });
}
