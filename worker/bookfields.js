/* حقول زيادة على فورم «احجز» (/book).
   الفورم الأساسي (الاسم، التليفون، العربية، الخدمة، اليوم، ملاحظات) ثابت في
   book.js. اللي هنا حقول إضافية يضيفها صاحب المحل من اللوحة: المدينة، الفرع،
   نوع العربية، أي حاجة. بتتخزن في KV (bookfields:v1) عشان تتفعّل فورًا، ومفيش
   أي بيانات عميل هنا — دي تعريفات حقول وبس. */

const KEY = 'bookfields:v1';
const MAX = 12;
export const BF_TYPES = ['text', 'tel', 'number', 'select', 'textarea', 'date'];
const KEY_RE = /^[a-z][a-z0-9_]{1,19}$/;

function cut(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }

/* الخيارات بتتكتب في اللوحة سطر لكل خيار: «القاهرة | Cairo».
   لو مفيش الجزء اللاتيني، بنستخدم العربي في الصفحة الإنجليزية كمان. */
function parseOpts(list) {
  const out = [];
  const src = Array.isArray(list) ? list : [];
  for (let i = 0; i < src.length && out.length < 20; i++) {
    const raw = typeof src[i] === 'string' ? src[i] : (src[i] && (src[i].ar || src[i].label)) || '';
    const parts = String(raw).split('|');
    const ar = cut(parts[0], 60);
    const en = cut(parts[1] || '', 60);
    if (!ar) continue;
    out.push({ ar: ar, en: en || ar });
  }
  return out;
}

export function bfClean(raw, i) {
  const r = raw || {};
  const n = (i || 0) + 1;
  const key = cut(r.key, 20).toLowerCase();
  if (!KEY_RE.test(key)) throw new Error('حقل ' + n + ': المفتاح لازم حروف إنجليزي صغيرة وأرقام، من ٢ لـ٢٠ حرف');
  const ar = cut(r.ar, 80);
  if (!ar) throw new Error('حقل ' + n + ': اكتب اسم الحقل بالعربي');
  const en = cut(r.en, 80) || ar;
  const type = BF_TYPES.indexOf(String(r.type || '').trim()) > -1 ? String(r.type).trim() : 'text';
  const opts = type === 'select' ? parseOpts(r.opts) : [];
  if (type === 'select' && opts.length < 2) throw new Error('حقل ' + n + ': القايمة محتاجة خيارين على الأقل');
  return {
    key: key,
    ar: ar,
    en: en,
    type: type,
    req: !!r.req,
    on: r.on === false ? false : true,
    opts: opts
  };
}

export async function bookFieldsList(env) {
  if (!env || !env.CATALOGUE_KV) return [];
  try {
    const d = await env.CATALOGUE_KV.get(KEY, 'json');
    if (d && Array.isArray(d.items)) {
      return d.items.map(function (f) { return f; }).filter(function (f) { return f && f.key; });
    }
  } catch (e) {}
  return [];
}

/* الحقول الشغّالة بس — ده اللي الموقع بيرسمه واللي الطلب بيتقبل منه. */
export async function bookFieldsOn(env) {
  const all = await bookFieldsList(env);
  return all.filter(function (f) { return f.on !== false; });
}

export async function bookFieldsSave(env, items) {
  if (!env || !env.CATALOGUE_KV) throw new Error('مخزن الإعدادات مش مربوط');
  const list = Array.isArray(items) ? items : [];
  if (list.length > MAX) throw new Error('أقصى عدد حقول زيادة ' + MAX);
  const out = [];
  const seen = {};
  for (let i = 0; i < list.length; i++) {
    const f = bfClean(list[i], i);
    if (seen[f.key]) throw new Error('المفتاح «' + f.key + '» مستخدم في حقلين');
    seen[f.key] = 1;
    out.push(f);
  }
  await env.CATALOGUE_KV.put(KEY, JSON.stringify({ version: 1, updated: new Date().toISOString(), items: out }));
  return out;
}
