/* سجل الطلبات والحجوزات.
   الطلب بيوصل من فورم /book على الموقع (من غير تسجيل دخول)، أو بيتضاف بالإيد
   من اللوحة. كل حاجة بتتخزن في التخزين (orders:v1) - مش في الريبو العام -
   والحالات بتتغيّر من اللوحة، والشيت بينزّل CSV. */

import { bookFieldsOn } from './bookfields.js';
/* إشعار الحجز وفحص سعة اليوم: الاتنين في ext2.js (المرحلة و). */
import { notifyOrder, checkSlot, couponCheck, cairoToday } from './ext2.js';

const KEY = 'orders:v1';
const MAX_ITEMS = 20000;

export const ORDER_STATUSES = [
  { id: 'new', ar: 'جديد' },
  { id: 'contacted', ar: 'تم التواصل' },
  { id: 'quoted', ar: 'عرض سعر' },
  { id: 'booked', ar: 'محجوز' },
  { id: 'done', ar: 'تم التركيب' },
  { id: 'canceled', ar: 'ملغي' }
];

export const ORDER_SERVICES = [
  { id: 'kit', ar: 'كيت الحماية الداخلي' },
  { id: 'screen', ar: 'حماية الشاشة والعدادات' },
  { id: 'both', ar: 'الاتنين' },
  { id: 'fitting', ar: 'تركيب' },
  { id: 'other', ar: 'استفسار' }
];

const STATUS_IDS = ORDER_STATUSES.map(function (s) { return s.id; });
const SERVICE_IDS = ORDER_SERVICES.map(function (s) { return s.id; });

function statusOk(v) { return STATUS_IDS.indexOf(v) > -1 ? v : 'new'; }
function serviceOk(v) { return SERVICE_IDS.indexOf(v) > -1 ? v : 'other'; }
function cut(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }

export async function ordersList(env) {
  if (!env || !env.CATALOGUE_KV) return [];
  /* الخطأ بيطلع لفوق بدل ما يتخفي: قايمة فاضية معناها «مفيش طلبات»، ومينفعش
     تتقال لما يكون التخزين نفسه مش قادر يقرا. */
  const d = await env.CATALOGUE_KV.get(KEY, { type: 'json', cacheTtl: 60 });
  if (d && Array.isArray(d.items)) return d.items;
  return [];
}

async function ordersPut(env, items) {
  if (!env || !env.CATALOGUE_KV) throw new Error('no kv');
  const keep = items.slice(-MAX_ITEMS);
  await env.CATALOGUE_KV.put(KEY, JSON.stringify({ version: 1, updated: new Date().toISOString(), items: keep }));
  return keep;
}

/* حقول زيادة على الفورم: مفتاح الحقل اللي عرّفه صاحب المحل، وقيمته.
   بنشيل المفاتيح اللي شكلها غلط أو القيم الطويلة، وبنسيب حد أقصى ١٢ حقل. */
function extrasOk(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out = {};
  let n = 0;
  Object.keys(v).forEach(function (k) {
    if (n >= 12) return;
    if (!/^[a-z][a-z0-9_]{1,19}$/.test(k)) return;
    const val = cut(v[k], 200);
    if (!val) return;
    out[k] = val;
    n++;
  });
  return n ? out : null;
}

export function orderClean(x) {
  const r = x || {};
  const extras = extrasOk(r.extra || r.extras);
  const base = {
    name: cut(r.name, 80),
    phone: cut(r.phone, 40),
    model: cut(r.model, 120),
    service: serviceOk(cut(r.service, 20)),
    date: cut(r.date, 20),
    note: cut(r.note, 500),
    source: cut(r.source, 20) || 'site',
    status: statusOk(cut(r.status, 20))
  };
  /* حقول الحجز الجديدة: المكان (فرع/منزلي)، الباقة، والكوبون. */
  const place = String(r.place || '').trim();
  if (place === 'home' || place === 'center') base.place = place;
  const pkg = cut(r.pkg, 60);
  if (pkg) base.pkg = pkg;
  const coupon = String(r.coupon || '').toUpperCase().replace(/[^A-Z0-9_-]+/g, '').slice(0, 24);
  if (coupon) base.coupon = coupon;
  /* الوقت اختياري في السجل، بس لو جه لازم يكون بصيغة ساعة:دقيقة. */
  const tm = String(r.time || '').trim();
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(tm)) base.time = tm;
  if (extras) base.extra = extras;
  return base;
}

/* طلب جديد من الموقع. مفتوح للناس، فبنتحكم في اللي بيوصل:
   حد أقصى ٥ طلبات في الساعة من نفس الـIP، وحد أقصى ٢٠ ألف سجل في التخزين. */
export async function publicOrder(request, env, ip, ctx) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  const bad = function (msg, code) { return new Response(JSON.stringify({ ok: false, error: msg }), { status: code || 400, headers: headers }); };
  if (!env || !env.CATALOGUE_KV) return bad('الخدمة مش متاحة دلوقتي', 503);
  let body = {};
  try { body = await request.json(); } catch (e) { return bad('بيانات غير مقروءة'); }
  /* فخ للبوتات: خانة مخفية لازم تفضل فاضية */
  if (cut(body && body.hp, 10)) return new Response(JSON.stringify({ ok: true }), { status: 200, headers: headers });

  const clean = orderClean(body);
  /* حقول الزيادة اللي الفورم بيعرضها دلوقتي بس — أي مفتاح تاني بيتشال */
  if (clean.extra) {
    let on = [];
    try { on = await bookFieldsOn(env); } catch (e) { on = []; }
    const allow = {};
    on.forEach(function (f) { allow[f.key] = 1; });
    const kept = {};
    Object.keys(clean.extra).forEach(function (k) { if (allow[k]) kept[k] = clean.extra[k]; });
    if (Object.keys(kept).length) clean.extra = kept; else delete clean.extra;
  }
  const missing = ['name', 'phone'].filter(function (k) { return !clean[k]; });
  if (missing.length) return bad('ناقص: ' + (missing.indexOf('name') > -1 ? 'الاسم' : 'التليفون'));

  const rlKey = 'rl:order:' + String(ip || 'x');
  let n = 0;
  try { n = Number(await env.CATALOGUE_KV.get(rlKey)) || 0; } catch (e) { n = 0; }
  if (n >= 5) return bad('وصلتنا طلبات كتير من الجهاز ده. جرّب تاني بعد شوية أو كلّمنا على واتساب.', 429);
  try { await env.CATALOGUE_KV.put(rlKey, String(n + 1), { expirationTtl: 3600 }); } catch (e) {}

  const items = await ordersList(env);

  /* اليوم المطلوب: الفحص الحقيقي هنا، مش في الفورم. الفورم بيخفي الأيام
     المقفولة، والسيرفر بيرفضها كمان — إخفاء زرار مش منع. */
  if (clean.date) {
    const slot = await checkSlot(env, clean.date, clean.place || 'center', clean.time);
    if (!slot.ok) return bad(slot.reason || 'اليوم ده مش متاح');
  }
  /* الكوبون: لو الكود مش صالح الطلب بيترفض، مش بيتسجل بكود غلط. */
  if (clean.coupon) {
    const c = await couponCheck(env, clean.coupon, items, cairoToday());
    if (!c.ok) return bad('الكوبون: ' + (c.reason || 'مش صالح'));
  }

  const rec = Object.assign({}, clean, {
    id: 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    at: new Date().toISOString(),
    updatedAt: null
  });
  items.push(rec);
  await ordersPut(env, items);
  /* الإشعار بعد الرد: الإيميل مش لازم يخلي العميل يستنى. */
  const notify = (async function () {
    try { await notifyOrder(env, rec); } catch (e) {}
  })();
  if (ctx && ctx.waitUntil) ctx.waitUntil(notify); else await notify;
  return new Response(JSON.stringify({ ok: true, id: rec.id }), { status: 200, headers: headers });
}

export async function ordersSave(env, item, id) {
  const items = await ordersList(env);
  const clean = orderClean(item);
  const want = String(id || (item && item.id) || '').trim();
  const i = items.map(function (x) { return String(x.id); }).indexOf(want);
  if (i > -1) {
    items[i] = Object.assign({}, items[i], clean, { updatedAt: new Date().toISOString() });
    await ordersPut(env, items);
    return items[i];
  }
  const rec = Object.assign({}, clean, {
    id: 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    at: new Date().toISOString(),
    updatedAt: null
  });
  items.push(rec);
  await ordersPut(env, items);
  return rec;
}

export async function ordersDelete(env, id) {
  const items = await ordersList(env);
  const keep = items.filter(function (x) { return String(x.id) !== String(id || ''); });
  if (keep.length === items.length) return false;
  await ordersPut(env, keep);
  return true;
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function ordersCsv(items) {
  const head = ['التاريخ', 'الاسم', 'التليفون', 'العربية', 'الخدمة', 'الميعاد المطلوب', 'الحالة', 'ملاحظات', 'المصدر', 'حقول زيادة'];
  const extraTxt = function (r) {
    const e = r && r.extra;
    if (!e || typeof e !== 'object') return '';
    return Object.keys(e).map(function (k) { return k + ': ' + e[k]; }).join(' / ');
  };
  const svc = function (id) { const f = ORDER_SERVICES.filter(function (s) { return s.id === id; })[0]; return f ? f.ar : id; };
  const st = function (id) { const f = ORDER_STATUSES.filter(function (s) { return s.id === id; })[0]; return f ? f.ar : id; };
  const lines = [head.join(',')];
  (items || []).forEach(function (r) {
    lines.push([
      csvCell(String(r.at || '').slice(0, 16).replace('T', ' ')),
      csvCell(r.name), csvCell(r.phone), csvCell(r.model),
      csvCell(svc(r.service)), csvCell(r.date), csvCell(st(r.status)),
      csvCell(r.note), csvCell(r.source), csvCell(extraTxt(r))
    ].join(','));
  });
  /* BOM عشان إكسل يقرا العربي صح */
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}
