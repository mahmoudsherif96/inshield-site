/* السيو وأكواد التتبع.
   كل حاجة بتتخزن في التخزين (seo:v1) وبتتطبّق على أي صفحة بيبنيها السيرفر:
   العنوان والوصف والكلمات، ورابط قديم بيروح لرابط جديد بـ301، وأكواد
   جوجل/فيسبوك. مفيش أي حاجة هنا بتتكتب في الريبو. */

const KEY = 'seo:v1';

export function emptySeo() {
  return { version: 1, pages: {}, redirects: {}, track: {}, robots: '' };
}

export function cleanSeo(d) {
  const out = emptySeo();
  const src = d && typeof d === 'object' ? d : {};
  const pages = src.pages && typeof src.pages === 'object' ? src.pages : {};
  Object.keys(pages).forEach(function (k) {
    const p = pages[k] || {};
    const path = normPath(k);
    if (!path) return;
    const rec = {};
    if (p.title) rec.title = String(p.title).slice(0, 70);
    if (p.desc) rec.desc = String(p.desc).slice(0, 200);
    if (p.keywords) rec.keywords = String(p.keywords).slice(0, 300);
    if (p.alt) rec.alt = String(p.alt).slice(0, 160);
    if (Object.keys(rec).length) out.pages[path] = rec;
  });
  const reds = src.redirects && typeof src.redirects === 'object' ? src.redirects : {};
  Object.keys(reds).forEach(function (k) {
    const from = normPath(k);
    const to = normPath(reds[k]);
    if (from && to && from !== to) out.redirects[from] = to;
  });
  const t = src.track || {};
  const track = {};
  ['ga', 'gtm', 'pixel'].forEach(function (k) {
    const v = String(t[k] || '').trim().slice(0, 40);
    if (/^[A-Za-z0-9_-]+$/.test(v)) track[k] = v;
  });
  ['head', 'body'].forEach(function (k) {
    const v = String(t[k] || '').trim();
    if (v) track[k] = v.slice(0, 4000);
  });
  out.track = track;
  out.robots = String(src.robots || '').slice(0, 4000);
  out.updated = src.updated || null;
  return out;
}

export function normPath(p) {
  let s = String(p == null ? '' : p).trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) { try { s = new URL(s).pathname; } catch (e) { return ''; } }
  if (s.charAt(0) !== '/') s = '/' + s;
  s = s.replace(/\/{2,}/g, '/');
  if (s.length > 1) s = s.replace(/\/+$/, '');
  if (!/^\/[A-Za-z0-9._~\-\/%\u0600-\u06FF]*$/.test(s)) return '';
  return s.slice(0, 200);
}

export async function seoRead(env) {
  if (!env || !env.CATALOGUE_KV) return emptySeo();
  try {
    const d = await env.CATALOGUE_KV.get(KEY, 'json');
    if (d) return cleanSeo(d);
  } catch (e) {}
  return emptySeo();
}

export async function seoSave(env, doc) {
  const clean = cleanSeo(doc);
  clean.updated = new Date().toISOString();
  if (env && env.CATALOGUE_KV) await env.CATALOGUE_KV.put(KEY, JSON.stringify(clean));
  return clean;
}

/* تعديل العنوان والوصف قبل ما injectHead يكتبهم. */
export function seoHead(head, pathname, doc) {
  const o = doc && doc.pages && doc.pages[pathname];
  if (!o) return head;
  const h = Object.assign({}, head);
  if (o.title) h.title = o.title;
  if (o.desc) h.desc = o.desc;
  if (o.keywords) h.keywords = o.keywords;
  return h;
}

export function seoRedirect(pathname, doc) {
  const to = doc && doc.redirects && doc.redirects[pathname];
  return to || '';
}

/* أكواد التتبع: بتتحقن كملف /track.js (سياسة المحتوى بتمنع أي سكربت
   جوّه الصفحة)، وبنوسّع السياسة على نطاقات جوجل/فيسبوك بس لما الكود متسجّل. */
export function trackHosts(track) {
  const hosts = [];
  if (!track) return hosts;
  if (track.ga || track.gtm) hosts.push('https://www.googletagmanager.com', 'https://www.google-analytics.com');
  if (track.pixel) hosts.push('https://connect.facebook.net', 'https://www.facebook.com');
  return hosts;
}

export function trackJs(track) {
  if (!track) return '';
  const out = [];
  if (track.gtm) {
    out.push('(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({"gtm.start":new Date().getTime(),event:"gtm.js"});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!="dataLayer"?"&l="+l:"";j.async=true;j.src="https://www.googletagmanager.com/gtm.js?id="+i+dl;f.parentNode.insertBefore(j,f);})(window,document,"script","dataLayer","' + track.gtm + '");');
  }
  if (track.ga) {
    out.push('(function(){var s=document.createElement("script");s.async=1;s.src="https://www.googletagmanager.com/gtag/js?id=' + track.ga + '";document.head.appendChild(s);window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag("js",new Date());gtag("config","' + track.ga + '");})();');
  }
  if (track.pixel) {
    out.push('(function(){!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");fbq("init","' + track.pixel + '");fbq("track","PageView");})();');
  }
  if (track.head) out.push('try{\n' + track.head + '\n}catch(e){}');
  if (track.body) out.push('try{\n' + track.body + '\n}catch(e){}');
  return out.join('\n');
}
