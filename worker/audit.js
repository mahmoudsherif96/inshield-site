/* سجل التعديلات + النسخة الاحتياطية + وضع الصيانة.
   كل تعديل من اللوحة بيتسجل: مين عمله، إمتى، وعلى أي قسم. السجل في التخزين
   (audit:v1) وبيمسك آخر ٥٠٠ سطر عشان مايكبرش بلا فايدة. */

const AKEY = 'audit:v1';
const MKEY = 'maintenance:v1';

export async function auditList(env) {
  if (!env || !env.CATALOGUE_KV) return [];
  try {
    const d = await env.CATALOGUE_KV.get(AKEY, 'json');
    if (d && Array.isArray(d.items)) return d.items;
  } catch (e) {}
  return [];
}

export async function auditAdd(env, rec) {
  if (!env || !env.CATALOGUE_KV) return;
  try {
    const items = await auditList(env);
    items.push({
      at: new Date().toISOString(),
      user: String((rec && rec.user) || ''),
      action: String((rec && rec.action) || '').slice(0, 80),
      detail: String((rec && rec.detail) || '').slice(0, 200)
    });
    const keep = items.slice(-500);
    await env.CATALOGUE_KV.put(AKEY, JSON.stringify({ version: 1, items: keep }));
  } catch (e) {}
}

export function auditCsv(items) {
  const head = ['الوقت', 'المستخدم', 'العملية', 'التفاصيل'];
  const cell = function (v) { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [head.join(',')];
  (items || []).forEach(function (r) {
    lines.push([cell(String(r.at || '').replace('T', ' ').slice(0, 16)), cell(r.user), cell(r.action), cell(r.detail)].join(','));
  });
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

/* وضع الصيانة: الزوار بيشوفوا رسالة، واللوحة والـAPI شغالين عادي. */
export async function maintenanceGet(env) {
  if (!env || !env.CATALOGUE_KV) return { on: false, msg: '' };
  try {
    const d = await env.CATALOGUE_KV.get(MKEY, 'json');
    if (d && d.on) return { on: true, msg: String(d.msg || '').slice(0, 400), until: d.until || null };
  } catch (e) {}
  return { on: false, msg: '' };
}

export async function maintenanceSet(env, on, msg, until) {
  const rec = { on: !!on, msg: String(msg || '').slice(0, 400), until: until || null, at: new Date().toISOString() };
  if (env && env.CATALOGUE_KV) await env.CATALOGUE_KV.put(MKEY, JSON.stringify(rec));
  return rec;
}

export function maintenancePage(msg, en) {
  const text = msg || (en ? 'We are doing a quick update and will be back shortly.' : 'بنعمل تحديث سريع للموقع وهنرجع بعد شوية.');
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>InShield</title><meta name="robots" content="noindex,nofollow">'
    + '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#050f0a;color:#f2f6f3;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;padding:24px}'
    + 'div{max-width:420px;text-align:center}h1{font-size:22px;margin:0 0 10px}p{color:#a9b8ae;line-height:1.7;margin:0}</style></head><body><div>'
    + '<h1>InShield</h1><p>' + String(text).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</p></div></body></html>';
}

/* النسخة الاحتياطية اللي بتتنزّل من اللوحة: كل ملفات التخزين في ملف JSON واحد. */
export async function backupBundle(env) {
  const keys = ['live:v1', 'draft:v1', 'sections:v1', 'seo:v1', 'orders:v1', 'warranty:v1', 'audit:v1', 'maintenance:v1', 'users:v1', 'prices:v1', 'faq:v1', 'theme:v1', 'fonts:v1', 'slides:v1', 'gallery:v1', 'reviews:v1', 'banners:v1', 'texts:v1', 'featured:v1'];
  const out = { at: new Date().toISOString(), keys: {} };
  if (!env || !env.CATALOGUE_KV) return out;
  for (const k of keys) {
    try {
      const raw = await env.CATALOGUE_KV.get(k);
      if (raw) out.keys[k] = JSON.parse(raw);
    } catch (e) {}
  }
  return out;
}
