/* الشهادة معروضة على صفحة الفحص زي ما هي، مش كارت بيانات.

   نفس التصميم اللي في ملف الـPDF بالحرف: نفس الشريط الغامق واللوجو فوق، نفس
   الأقسام ٠١–٠٧ بنفس الترتيب، نفس النصوص عربي وإنجليزي، والختم في النص تحت،
   ونفس الشريط اللي تحت. النصوص هنا منقولة حرفياً من رسم الـPDF
   (worker/vendor/certone-bundle.js: TE / TA / LABELS) عشان الشاشة والورقة
   يقولوا نفس الكلام. أي تعديل في نص لازم يتعمل في الاتنين.

   ليه HTML مش صورة: المتصفح على أندرويد مش بيعرض PDF جوّه الصفحة (بينزّله)،
   فالصورة كانت هتطلع فاضية على أكتر من نص الزوار. */

const TE = {
  title: 'Warranty Certificate',
  term: 'Term: Five (5) Years from the Installation Date',
  coverLead: 'The warranty covers manufacturing defects in the installed Interior Protection Film (PPF), including:',
  cover: [
    'Manufacturing defects affecting the performance of the film',
    'Adhesive failure under normal use conditions',
    'Abnormal yellowing or discoloration',
    'Peeling or lifting of the film',
    'Self-healing performance for minor surface scratches according to product specifications'
  ],
  inst: 'If the installed film peels, lifts, or separates due to a material or installation defect within the first thirty (30) days from the installation date, the affected area will be replaced and reinstalled completely free of charge.',
  rep: [
    'After the first thirty (30) days, the customer remains covered under the five-year warranty program.',
    'For approved warranty claims, the replacement film material will be provided under warranty coverage. The customer will only be responsible for paying 30% of the installation cost, calculated according to the current installation rates at the time of replacement.'
  ],
  exclLead: 'This warranty does not cover:',
  excl: [
    'Normal wear and tear beyond the product\u2019s intended lifespan',
    'Deep scratches, cuts, tears, or punctures',
    'Damage resulting from accidents or collisions',
    'Damage caused by harsh chemicals or improper cleaning methods',
    'Intentional misuse or negligence',
    'Damage caused by third-party modifications, repairs, or removal attempts'
  ],
  brand: 'InShield',
  contact: 'WhatsApp: 01147020100'
};

const TA = {
  title: 'شهادة ضمان',
  term: 'المدة: خمس (5) سنوات من تاريخ التركيب',
  coverLead: 'يشمل هذا الضمان عيوب الصناعة في فيلم الحماية الداخلية (PPF) المركَّب، وتشمل:',
  cover: [
    'عيوب الصناعة التي تؤثر على أداء الفيلم',
    'فشل المادة اللاصقة في ظروف الاستخدام العادية',
    'الاصفرار أو تغيُّر اللون بصورة غير طبيعية',
    'تقشُّر الفيلم أو ارتفاعه عن السطح',
    'قدرة الفيلم على معالجة الخدوش السطحية البسيطة ذاتيًا وفقًا لمواصفات المنتج'
  ],
  inst: 'إذا تقشَّر الفيلم المركَّب أو ارتفع أو انفصل نتيجة عيب في المادة أو في التركيب خلال الثلاثين (30) يومًا الأولى من تاريخ التركيب، يُستبدل الجزء المتأثر ويُعاد تركيبه بالكامل دون أي مقابل.',
  rep: [
    'بعد الثلاثين (30) يومًا الأولى يظل العميل مشمولًا ببرنامج الضمان لمدة خمس سنوات.',
    'في المطالبات المعتمدة، تُوفَّر مادة الفيلم البديلة ضمن تغطية الضمان، ولا يتحمّل العميل سوى سداد 30% من تكلفة التركيب، محسوبة وفقًا لأسعار التركيب السارية وقت الاستبدال.'
  ],
  exclLead: 'لا يشمل هذا الضمان:',
  excl: [
    'الاستهلاك الطبيعي بما يتجاوز العمر الافتراضي للمنتج',
    'الخدوش العميقة أو القطوع أو التمزقات أو الثقوب',
    'الأضرار الناتجة عن الحوادث أو الاصطدامات',
    'الأضرار الناتجة عن مواد كيميائية قاسية أو طرق تنظيف غير صحيحة',
    'سوء الاستخدام المتعمد أو الإهمال',
    'الأضرار الناتجة عن محاولات التعديل أو الإصلاح أو الإزالة من طرف آخر'
  ],
  brand: 'INShield',
  contact: 'واتساب: 01147020100'
};

const LABELS = {
  'Certificate No.': 'رقم الشهادة',
  'Customer Name': 'اسم العميل',
  'Phone': 'رقم الهاتف',
  'Vehicle Model': 'موديل السيارة',
  'Model Year': 'سنة الموديل',
  'Plate Number': 'رقم اللوحة',
  'Chassis (VIN)': 'رقم الشاسيه (VIN)',
  'Kit': 'نوع الكيت',
  'Pieces Fitted': 'القطع المركّبة',
  'Installed By': 'تم التركيب بواسطة',
  'Installation Date': 'تاريخ التركيب',
  'Warranty Expiry': 'انتهاء الضمان'
};

const SEC = {
  info: ['01', 'Customer Information', 'بيانات العميل'],
  status: ['02', 'Warranty Status', 'حالة الضمان'],
  cover: ['03', 'Warranty Coverage', 'نطاق الضمان'],
  inst: ['04', 'Installation Warranty', 'ضمان التركيب'],
  rep: ['05', 'Replacement Policy After 30 Days', 'سياسة الاستبدال بعد 30 يومًا'],
  excl: ['06', 'Warranty Exclusions', 'استثناءات الضمان'],
  contact: ['07', 'Contact Information', 'بيانات التواصل']
};

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* نفس دوال الرسم: النسبة والكلام العربي للمتبقي. */
function pctOf(w) {
  if (!w) return '';
  if (w.expired) return '0%';
  if (w.pctLeft >= 99.95) return '100%';
  if (w.pctLeft < 1) return w.pctLeft.toFixed(1) + '%';
  return Math.round(w.pctLeft) + '%';
}
function labelAr(w) {
  if (!w) return '';
  if (w.expired) return 'انتهى في ' + w.endLabel;
  if (w.label === 'Expires today') return 'ينتهي اليوم';
  if (w.totalMonths === 0) return 'أقل من شهر متبقٍ';
  return w.years + ' سنوات، ' + w.months + ' شهر';
}

function rowsOf(rec, win) {
  const v = function (x) { return String(x == null ? '' : x).trim(); };
  return [
    ['Certificate No.', v(rec.num)],
    ['Customer Name', v(rec.name)],
    ['Phone', v(rec.phone)],
    ['Plate Number', v(rec.plate)],
    ['Vehicle Model', v(rec.model)],
    ['Model Year', v(rec.year)],
    ['Chassis (VIN)', v(rec.vin)],
    ['Kit', v(rec.kit)],
    ['Pieces Fitted', v(rec.pieces)],
    ['Installed By', v(rec.installer)],
    ['Installation Date', win ? win.startLabel : ''],
    ['Warranty Expiry', win ? win.endLabel : '']
  ];
}

/* شبكة البيانات: نفس ترتيب الـPDF بالحرف، والخانة الفاضية بتقف مكانها
   (سودة من غير كلام) عشان الصفوف تفضل متراصة زي الورقة. */
const GRID = [
  [['Certificate No.', 1], ['Customer Name', 1], ['Phone', 1], ['Plate Number', 1]],
  [['Vehicle Model', 1], ['Model Year', 1], ['Chassis (VIN)', 2]],
  [['Kit', 2], ['Pieces Fitted', 2]],
  [['Installed By', 2], ['Installation Date', 1], ['Warranty Expiry', 1]]
];

function cellHtml(label, val, span) {
  if (!val) return '<div class="cv-cell' + (span > 1 ? ' sp2' : '') + '"></div>';
  return '<div class="cv-cell' + (span > 1 ? ' sp2' : '') + '">' +
    '<span class="cv-lab"><em>' + esc(label.toUpperCase()) + '</em><i>' + esc(LABELS[label] || '') + '</i></span>' +
    '<b class="cv-val">' + esc(val) + '</b></div>';
}

function bullets(items, cls) {
  return '<ul class="cv-ul' + (cls ? ' ' + cls : '') + '">' +
    items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
}

function head(n, en, ar) {
  return '<div class="cv-sec-h">' +
    '<span class="cv-h-ar"><b class="cv-n">' + n + '</b>' + esc(ar) + '</span>' +
    '<span class="cv-h-en"><b class="cv-n">' + n + '</b>' + esc(en.toUpperCase()) + '</span>' +
    '</div>';
}

function pair(enHtml, arHtml) {
  return '<div class="cv-cols"><div class="cv-en" dir="ltr">' + enHtml + '</div>' +
    '<div class="cv-ar" dir="rtl">' + arHtml + '</div></div>';
}

export function certViewHtml(rec, win, num) {
  const r = rec || {};
  const rows = {};
  rowsOf(Object.assign({}, r, { num: num || r.num }), win).forEach(function (x) { rows[x[0]] = x[1]; });

  let grid = '';
  GRID.forEach(function (line) {
    line.forEach(function (c) { grid += cellHtml(c[0], rows[c[0]], c[1]); });
  });

  const pct = pctOf(win);
  const bar = win && !win.expired
    ? '<span class="cv-bar"><i style="width:' + Math.max(2, Math.min(100, win.pctLeft)) + '%"></i></span>'
    : '';

  return '<div class="cv" dir="rtl">' +
    '<div class="cv-band">' +
      '<img src="/assets/img/cert-lockup.png" alt="InShield">' +
      '<span class="cv-band-r"><em>CERTIFICATE</em><b dir="ltr">' + esc(num || '') + '</b></span>' +
    '</div>' +
    '<div class="cv-titles">' +
      '<span class="cv-t-ar"><b>' + esc(TA.title) + '</b><em>' + esc(TA.term) + '</em></span>' +
      '<span class="cv-t-en" dir="ltr"><b>' + esc(TE.title) + '</b><em>' + esc(TE.term) + '</em></span>' +
    '</div>' +
    '<div class="cv-sec">' + head(SEC.info[0], SEC.info[1], SEC.info[2]) +
      '<div class="cv-grid">' + grid + '</div></div>' +

    '<div class="cv-status">' +
      '<div class="cv-status-h">' +
        '<span class="cv-h-ar"><b class="cv-n">' + SEC.status[0] + '</b>' + esc(SEC.status[2]) + '</span>' +
        '<span class="cv-h-en"><b class="cv-n">' + SEC.status[0] + '</b>' + esc(SEC.status[1].toUpperCase()) + '</span>' +
      '</div>' +
      '<div class="cv-status-b">' +
        '<span class="cv-pct">' + esc(pct) + '</span>' +
        '<span class="cv-left-en">' + esc(win ? win.label : '') + '</span>' +
        '<span class="cv-left-ar">' + esc(labelAr(win)) + '</span>' +
      '</div>' + bar +
    '</div>' +

    '<div class="cv-sec">' + head(SEC.cover[0], SEC.cover[1], SEC.cover[2]) +
      pair(esc(TE.coverLead) + bullets(TE.cover), esc(TA.coverLead) + bullets(TA.cover)) + '</div>' +

    '<div class="cv-sec">' + head(SEC.inst[0], SEC.inst[1], SEC.inst[2]) +
      pair('<p>' + esc(TE.inst) + '</p>', '<p>' + esc(TA.inst) + '</p>') + '</div>' +

    '<div class="cv-sec">' + head(SEC.rep[0], SEC.rep[1], SEC.rep[2]) +
      pair('<p>' + esc(TE.rep[0]) + '</p><p>' + esc(TE.rep[1]) + '</p>',
           '<p>' + esc(TA.rep[0]) + '</p><p>' + esc(TA.rep[1]) + '</p>') + '</div>' +

    '<div class="cv-sec">' + head(SEC.excl[0], SEC.excl[1], SEC.excl[2]) +
      pair('<p>' + esc(TE.exclLead) + '</p>' + bullets(TE.excl), '<p>' + esc(TA.exclLead) + '</p>' + bullets(TA.excl)) + '</div>' +

    '<div class="cv-sec">' + head(SEC.contact[0], SEC.contact[1], SEC.contact[2]) +
      pair('<p><b>' + esc(TE.brand) + '</b><br>' + esc(TE.contact) + '</p>',
           '<p><b>' + esc(TA.brand) + '</b><br>' + esc(TA.contact) + '</p>') + '</div>' +

    '<div class="cv-seal"><span class="cv-seal-in">' +
      '<b>INSHIELD</b><img src="/assets/img/cert-seal-mark.png" alt=""><span>WARRANTY</span><span>CERTIFICATE</span>' +
    '</span></div>' +

    '<div class="cv-foot">' +
      '<span><b>InShield \u2013 Interior Protection</b><br><em>WhatsApp: 01147020100</em></span>' +
      '<span dir="ltr">Certificate ' + esc(num || '') + ' \u00b7 1 / 1</span>' +
    '</div>' +
  '</div>';
}

/* ستايل الشهادة: بيتحقن في رأس صفحة الفحص بس. كل الأسماء بتبدأ بـcv-
   عشان مفيش حاجة في الموقع تتأثر. */
export const CERT_VIEW_CSS = `
.cv-wrap{max-width:880px;margin:20px auto 0}
.cv{background:#fff;border:1px solid #e3ece6;border-radius:10px;overflow:hidden;box-shadow:0 12px 34px rgba(6,25,15,.10);color:#12211a;line-height:1.5}
.cv img{max-width:100%}
.cv-band{background:#0b3a23;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:11px 20px;direction:ltr}
.cv-band>img{height:30px;width:auto;display:block;flex:0 0 auto}
.cv-band-r{text-align:right;line-height:1.35}
.cv-band-r em{display:block;font-style:normal;font-size:9px;letter-spacing:2.4px;color:#c6e6d0;font-weight:600}
.cv-band-r b{display:block;font-size:15px;font-weight:800;color:#fff;letter-spacing:.6px}
.cv-titles{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding:15px 20px 9px}
.cv-t-ar,.cv-t-en{display:block;min-width:0}
.cv-t-ar b{display:block;font-size:19px;font-weight:800;color:#0f7a3d}
.cv-t-en b{display:block;font-size:18px;font-weight:800;color:#12211a}
.cv-t-ar em,.cv-t-en em{display:block;font-style:normal;font-size:10.5px;color:#74807a;margin-top:3px}
.cv-t-en{text-align:left}
.cv-sec{padding:0 20px}
.cv-sec-h{display:flex;align-items:baseline;justify-content:space-between;gap:12px;border-top:1px solid #dfeae3;padding:11px 0 0;margin-top:6px}
.cv-h-ar,.cv-h-en{display:inline-flex;align-items:baseline;gap:7px}
.cv-h-ar{font-size:13.5px;font-weight:800;color:#12211a}
.cv-h-en{font-size:9.5px;letter-spacing:1.5px;color:#0b3a23;font-weight:700;direction:ltr}
.cv-n{font-size:11px;font-weight:800;color:#105e36;letter-spacing:.4px}
.cv-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px 16px;padding:12px 0 16px;direction:ltr}
.cv-cell{min-width:0;border-bottom:1px solid #eef3ef;padding-bottom:8px}
.cv-cell.sp2{grid-column:span 2}
.cv-lab{display:flex;align-items:baseline;justify-content:flex-start;gap:6px;color:#74807a;font-size:9px;text-align:left}
.cv-lab i{font-style:normal;font-size:9.5px;letter-spacing:0}
.cv-lab em{font-style:normal;letter-spacing:.7px;direction:ltr;text-align:left}
.cv-val{display:block;font-size:13px;font-weight:800;margin-top:5px;overflow-wrap:anywhere;text-align:left}
.cv-status{background:#0b3a23;color:#fff;margin:4px 20px 0;padding:10px 14px 12px;border-radius:3px}
.cv-status-h{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.cv-status .cv-h-ar{color:#c6e6d0;font-size:13px}
.cv-status .cv-h-en{color:#c6e6d0}
.cv-status .cv-n{color:#fff}
.cv-status-b{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-top:6px;direction:ltr}
.cv-pct{font-size:26px;font-weight:800;color:#92e0aa;line-height:1}
.cv-left-en{font-size:12.5px;font-weight:700;color:#fff;direction:ltr}
.cv-left-ar{font-size:12.5px;font-weight:700;color:#c6e6d0;margin-left:auto;direction:rtl}
.cv-bar{display:block;height:2px;background:#265c3e;margin-top:9px;border-radius:2px;overflow:hidden}
.cv-bar i{display:block;height:2px;background:#92e0aa}
.cv-cols{display:flex;gap:22px;padding:9px 0 2px}
.cv-en,.cv-ar{flex:1 1 0;min-width:0;font-size:11px;color:#3e443f;line-height:1.6}
.cv-ar{font-size:11.5px;line-height:1.75}
.cv-cols p{margin:0 0 6px}
.cv-ul{margin:5px 0 0;padding:0;list-style:none}
.cv-ul li{position:relative;padding-inline-start:12px;margin-bottom:3px}
.cv-en .cv-ul li{padding-inline-start:0;padding-left:12px}
.cv-ul li:before{content:"";position:absolute;top:6px;width:4px;height:4px;border-radius:50%;background:#1f8b45}
.cv-ar .cv-ul li:before{right:0}
.cv-en .cv-ul li:before{left:0}
.cv-seal{display:flex;justify-content:center;padding:18px 0 16px}
.cv-seal-in{width:92px;height:92px;border-radius:50%;border:1.4px solid #0b3a23;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;text-align:center}
.cv-seal-in b{font-size:8.5px;letter-spacing:1.5px;color:#0b3a23;font-weight:800}
.cv-seal-in img{height:26px;width:auto;margin:2px 0}
.cv-seal-in span{font-size:6.2px;letter-spacing:.9px;color:#0b3a23;font-weight:700;display:block}
.cv-foot{background:#0b3a23;color:#fff;display:flex;justify-content:space-between;align-items:flex-end;gap:14px;padding:10px 20px;direction:ltr}
.cv-foot span{font-size:10.5px;line-height:1.5}
.cv-foot b{font-weight:700}
.cv-foot em{font-style:normal;color:#c6e6d0}
.cv-acts{max-width:880px;margin:12px auto 0;display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.cv-acts .cv-dl{display:inline-block;padding:8px 15px;border-radius:9px;background:#12211a;color:#fff;font-weight:700;font-size:12.5px;text-decoration:none;text-align:center;flex:0 0 auto;white-space:nowrap}
.cv-note{margin:0;color:#4c6a58;font-size:12px;flex:1 1 220px}
@media(max-width:680px){
  .cv-titles{flex-direction:column;gap:6px}
  .cv-t-en,.cv-t-ar{text-align:right}
  .cv-grid{grid-template-columns:repeat(2,1fr);gap:10px 12px}
  .cv-cell.sp2{grid-column:span 2}
  .cv-cols{flex-direction:column;gap:10px}
  .cv-cols .cv-ar{order:-1}
  .cv-left-ar{margin-left:0;width:100%;text-align:right}
  .cv-lab{font-size:8.5px}
  .cv-lab em{font-size:8.5px}
  .cv-lab i{font-size:9px}
  .cv-t-ar b{font-size:17px}
  .cv-t-en b{font-size:15px}
  .cv-sec-h{flex-wrap:wrap;gap:4px 10px}
  .cv-foot{flex-direction:column;align-items:flex-start;gap:6px;direction:rtl}
  .cv-acts{flex-direction:column;align-items:flex-start;gap:8px}
}
@media print{
  body>*:not(.cv-wrap){display:none !important}
  .cv-wrap{max-width:100%;margin:0}
  .cv{box-shadow:none;border:0}
}
`;
