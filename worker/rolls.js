/* مخزون الرولات: كل رول بيتسجل بالمتر، والاستهلاك بينزل منه.
   التخزين في KV (rolls:v1) — مش في الريبو، ومفيش أي بيانات عميل هنا. */

const KEY = 'rolls:v1';
const MAX = 2000;

export async function rollsList(env) {
  if (!env || !env.CATALOGUE_KV) return [];
  try {
    const d = await env.CATALOGUE_KV.get(KEY, 'json');
    if (d && Array.isArray(d.items)) return d.items;
  } catch (e) {}
  return [];
}

async function put(env, items) {
  if (!env || !env.CATALOGUE_KV) throw new Error('no kv');
  await env.CATALOGUE_KV.put(KEY, JSON.stringify({ version: 1, updated: new Date().toISOString(), items: items.slice(-MAX) }));
  return items;
}

function num(v, max) {
  const n = Number(String(v == null ? '' : v).replace(',', '.'));
  if (!isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100 > max ? max : Math.round(n * 100) / 100;
}

export function rollClean(x) {
  const r = x || {};
  return {
    code: String(r.code || '').trim().slice(0, 40),
    kind: String(r.kind || '').trim().slice(0, 40),
    width: num(r.width, 300),
    total: num(r.total, 5000),
    used: num(r.used, 5000),
    note: String(r.note || '').trim().slice(0, 200),
    low: num(r.low, 5000)
  };
}

export async function rollsSave(env, item, id) {
  const items = await rollsList(env);
  const clean = rollClean(item);
  if (!clean.code) throw new Error('اكتب كود الرول');
  if (!clean.total) throw new Error('اكتب طول الرول بالمتر');
  const want = String(id || (item && item.id) || '').trim();
  const i = items.map(function (x) { return String(x.id); }).indexOf(want);
  if (i > -1) {
    items[i] = Object.assign({}, items[i], clean, { updatedAt: new Date().toISOString() });
    await put(env, items);
    return items[i];
  }
  const rec = Object.assign({}, clean, {
    id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    at: new Date().toISOString(),
    updatedAt: null
  });
  items.push(rec);
  await put(env, items);
  return rec;
}

export async function rollsUse(env, id, meters) {
  const items = await rollsList(env);
  const i = items.map(function (x) { return String(x.id); }).indexOf(String(id || ''));
  if (i < 0) throw new Error('الرول مش موجود');
  const m = num(meters, 5000);
  if (!m) throw new Error('اكتب عدد الأمتار');
  const used = Math.min(Number(items[i].total) || 0, (Number(items[i].used) || 0) + m);
  items[i].used = Math.round(used * 100) / 100;
  items[i].updatedAt = new Date().toISOString();
  await put(env, items);
  return items[i];
}

export async function rollsDelete(env, id) {
  const items = await rollsList(env);
  const keep = items.filter(function (x) { return String(x.id) !== String(id || ''); });
  if (keep.length === items.length) return false;
  await put(env, keep);
  return true;
}

export function rollsCsv(items) {
  const head = ['الكود', 'النوع', 'العرض سم', 'الطول م', 'المستهلك م', 'الباقي م', 'حد التنبيه م', 'ملاحظات'];
  const cell = function (v) { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [head.join(',')];
  (items || []).forEach(function (r) {
    const left = Math.max(0, (Number(r.total) || 0) - (Number(r.used) || 0));
    lines.push([cell(r.code), cell(r.kind), cell(r.width), cell(r.total), cell(r.used), cell(left), cell(r.low), cell(r.note)].join(','));
  });
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}
