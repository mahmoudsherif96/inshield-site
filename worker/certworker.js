/* عامل الشهادات: بيرسم ملفات PDF (شهادة الضمان والشهادة النموذجية) لوحده.

   ليه عامل منفصل: مكتبات الرسم (pdf-lib + fontkit + تشكيل العربي) ٤٫٥ م.ب،
   وكانت بتتحمّل مع كل تشغيل للموقع عشان مسارين نادرين. بعد الفصل كود الموقع
   نزل من ٥٫٢٦ م.ب لـ٠٫٧٤ م.ب، فالتشغيل البارد بقى رخيص والموقع ما بقاش يقع.

   الرسم نفسه ما اتغيّرش: نفس buildCertOne وbuildCertPdf، ونفس الخطوط والختم.
   الأصول بتتجاب من الموقع، ولو الموقع ما ردّش بنجيبها من الريبو مباشرة. */
import { buildCertOne } from './certone-srv.js';
import { buildCertPdf } from './certpdf-srv.js';
import { certPdfData } from './certdata.js';

/* الأصول (الخطوط والختم) بقت متحزمة مع العامل نفسه.
   قبل كده كنا بنجيبها من الموقع، والنداء من جوّه العامل على نفس النطاق بيرجع
   404 (كلاودفلير بتمنع العامل ينده على نطاقه)، والخطة البديلة كانت على ريبو
   تاني خاص — فالرسم كان بيفشل بـ500 وكل شهادة ترجع «الملف مش جاهز». */
import fLaR from '../assets/fonts/quicksand-la-400.ttf';
import fLaM from '../assets/fonts/quicksand-la-500.ttf';
import fLaB from '../assets/fonts/quicksand-la-700.ttf';
import fArR from '../assets/fonts/cert-ar-400.ttf';
import fArB from '../assets/fonts/cert-ar-700.ttf';
import fKufiR from '../assets/fonts/notokufi-ar-400.ttf';
import fKufiB from '../assets/fonts/notokufi-ar-700.ttf';
import imgMark from '../assets/img/cert-seal-mark.png';
import imgLock from '../assets/img/cert-lockup.png';
import imgHead from '../assets/img/logo-head.png';

const BUNDLED = {
  '/assets/fonts/quicksand-la-400.ttf': fLaR,
  '/assets/fonts/quicksand-la-500.ttf': fLaM,
  '/assets/fonts/quicksand-la-700.ttf': fLaB,
  '/assets/fonts/cert-ar-400.ttf': fArR,
  '/assets/fonts/cert-ar-700.ttf': fArB,
  '/assets/fonts/notokufi-ar-400.ttf': fKufiR,
  '/assets/fonts/notokufi-ar-700.ttf': fKufiB,
  '/assets/img/cert-seal-mark.png': imgMark,
  '/assets/img/cert-lockup.png': imgLock,
  '/assets/img/logo-head.png': imgHead
};

const SITE_ASSETS = {
  async fetch(req) {
    const u = new URL(req.url);
    const path = u.pathname;
    const hit = BUNDLED[path];
    if (hit) return new Response(hit, { status: 200, headers: { 'content-type': 'application/octet-stream' } });
    return new Response('asset ' + path + ' not bundled', { status: 404 });
  }
};

function envWithAssets(env) {
  return Object.assign({}, env, { ASSETS: SITE_ASSETS });
}

function fail(where, err) {
  const msg = String((err && err.stack) || (err && err.message) || err);
  return new Response(where + ': ' + msg.slice(0, 400), { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const e = envWithAssets(env);

    if (url.pathname === '/render' && request.method === 'POST') {
      let body = null;
      try { body = await request.json(); } catch (err) { return new Response('bad json', { status: 400 }); }
      const rec = body && body.rec;
      if (!rec || typeof rec !== 'object') return new Response('no record', { status: 400 });
      try {
        const bytes = await buildCertOne(e, request, rec, body.num);
        return new Response(bytes, { status: 200, headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store' } });
      } catch (err) {
        return fail('render failed', err);
      }
    }

    if (url.pathname === '/sample' && request.method === 'GET') {
      /* النموذج العام لازم يبقى نفس شهادة العميل بالحرف: نفس الكود
         (buildCertOne)، نفس التخطيط، ونفس اللوجو والختم. كان بيتولّد بكود
         تاني فطلع بشكل مختلف عن الشهادة اللي العميل بيستلمها. */
      try {
        /* خانات فاضية بالكامل: نفس شكل شهادة العميل، من غير أي بيانات
           مكتوبة (لا اسم ولا رقم ولا عربية ولا تاريخ). */
        const rec = { name: '', phone: '', plate: '', model: '', year: '', vin: '', kit: '', pieces: '', installer: '', at: '', blank: true };
        const pdf = await buildCertOne(e, request, rec, '');
        return new Response(pdf, { status: 200, headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store' } });
      } catch (err) {
        return fail('sample failed', err);
      }
    }

    return new Response('not found', { status: 404 });
  }
};
