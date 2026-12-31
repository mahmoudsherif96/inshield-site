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
  slides: { draft: 'slides:draft', fields: ['slides'] },
  faq: { draft: 'faq:draft', fields: ['faq'] },
  gallery: { draft: 'gallery:draft', fields: ['gallery'] },
  brands: { draft: 'brands:draft', fields: ['brands'] },
  reviews: { draft: 'reviews:draft', fields: ['reviews'] },
  featured: { draft: 'featured:draft', fields: ['featured', 'electric'] },
  theme: { swap: ['theme:live', 'theme:draft'] },
  fonts: { swap: ['fonts:live', 'fonts:draft'] }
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
  let draft = null;
  if (cfg.draft) {
    try { draft = await kv.get(cfg.draft, { type: 'json' }); } catch (e) { draft = null; }
  }
  /* مفيش مسودة: المعاينة بتورّي المنشور زي ما هو، مش صفحة فاضية */
  if (cfg.draft && !draft) return env;
  const proxied = {
    get: function (k, o) {
      if (cfg.swap && k === cfg.swap[0]) return kv.get(cfg.swap[1], o);
      if (cfg.fields && k === 'published:v1') {
        return Promise.resolve(kv.get(k, o)).then(function (pub) {
          const out = Object.assign({}, (pub && typeof pub === 'object') ? pub : {});
          for (let i = 0; i < cfg.fields.length; i++) {
            const f = cfg.fields[i];
            if (draft && draft[f] !== undefined) out[f] = draft[f];
          }
          return out;
        });
      }
      return kv.get(k, o);
    },
    put: function (k, v, o) { return kv.put(k, v, o); },
    delete: function (k) { return kv.delete(k); },
    list: function (o) { return kv.list(o); }
  };
  const out = Object.create(env);
  out.CATALOGUE_KV = proxied;
  return out;
}
