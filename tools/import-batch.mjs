/* استيراد دفعة رسومات جديدة (طلب محمود، ٢ يناير).
   الدفعة: مجلد فيه data.csv + img/*.png
   الأعمدة: الملف، الماركة، الموديل، الفئة، من سنة، لسنة، القسم، كهربائي (نعم/لا)

   كل صف بيبقى موديل/فئة في قسمه:
   - «الحماية الداخلية» → موديل في assets/data/catalogue.json + صف في مانيفست الرسومات.
   - «الشاشات والعدادات» → كارت في assets/data/screen-cards.json + صف في المانيفست.
   الصورة بتتحط في assets/img/screens/<id>.png.
   التشغيل آمن أكتر من مرة: نفس الصف بيتحدّث مش بيتكرر.

   الاستخدام:
     node tools/import-batch.mjs --dir /tmp/b01            # معاينة
     node tools/import-batch.mjs --dir /tmp/b01 --apply    # كتابة
*/
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (n) => { const i = args.indexOf(n); return i > -1 ? args[i + 1] : ''; };
const DIR = arg('--dir');
const BATCH = arg('--batch') || path.basename(DIR || 'batch');
const APPLY = args.includes('--apply');
const FORCE = args.includes('--force');
if (!DIR) { console.error('لازم --dir مجلد الدفعة'); process.exit(2); }

const ROOT = process.cwd();
const P = (p) => path.join(ROOT, p);
const readJson = (p) => JSON.parse(fs.readFileSync(P(p), 'utf8'));
const writeJson = (p, o, indent) => fs.writeFileSync(P(p), JSON.stringify(o, null, indent) + '\n', 'utf8');

/* صورة الداخلية الموجودة أصلاً في الريبو بتتربط بالموديل الجديد لو الملف موجود. */
const interiorFile = (id) => (fs.existsSync(P('assets/img/interiors/' + id + '.jpg')) ? 'assets/img/interiors/' + id + '.jpg' : '');
const slug = (s) => String(s || '')
  .toLowerCase()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
  .replace(/^-+|-+$/g, '');

/* CSV: عناوين عربية، ممكن يكون فيه BOM. بنقراه بترتيب الأعمدة مش بأسمائها. */
function readCsv(file) {
  let txt = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) {
      if (c === '"' && txt[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const body = rows.filter((r) => r.some((x) => String(x).trim() !== ''));
  body.shift(); /* سطر العناوين */
  return body.map((r) => ({
    file: (r[0] || '').trim(),
    brand: (r[1] || '').trim(),
    model: (r[2] || '').trim(),
    trim: (r[3] || '').trim(),
    yf: parseInt((r[4] || '').trim(), 10),
    yt: parseInt((r[5] || '').trim(), 10),
    section: (r[6] || '').trim(),
    electric: /^(نعم|yes|true|1)$/i.test((r[7] || '').trim())
  })).filter((r) => r.file && r.brand && r.model);
}

const rows = readCsv(path.join(DIR, 'data.csv'));
if (!rows.length) { console.error('مفيش صفوف في data.csv'); process.exit(2); }

const cat = readJson('assets/data/catalogue.json');
const cards = readJson('assets/data/screen-cards.json');
const draws = readJson('assets/data/screens-drawings.json');
const electric = readJson('assets/data/electric-models.json');
const today = new Date().toISOString().slice(0, 10);

const isScreen = (s) => /شاش|screen/i.test(s);
const report = { interior: 0, screen: 0, images: 0, skipped: [], missing: [], duplicates: [] };

for (const r of rows) {
  const yt = isNaN(r.yt) ? r.yf : r.yt;
  if (isNaN(r.yf)) { report.skipped.push(r.file + ' (سنة ناقصة)'); continue; }
  const base = [slug(r.brand), slug(r.model), slug(r.trim), r.yf + (yt !== r.yf ? '-' + yt : '')]
    .filter(Boolean).join('-');
  const screen = isScreen(r.section);
  const id = screen ? base + '-screen' : base;
  const years = [[r.yf, yt]];

  /* الصفوف المكررة بتتخطى (طلب محمود، ٢ يناير): لو نفس الموديل/الفئة/السنين
     دخل قبل كده، مش بنلمس الصورة ولا المانيفست ولا بنعيد تسمية الدفعة. */
  const dupModel = !screen && (cat.brands || []).some((b) => (b.models || []).some((m) => m && m.id === id));
  const dupCard = screen && (cards.cards || []).some((c) => c && c.modelId === id);
  if ((dupModel || dupCard) && !FORCE) { report.duplicates.push(id); continue; }

  const src = path.join(DIR, 'img', r.file);
  if (!fs.existsSync(src)) { report.missing.push(r.file); continue; }

  if (APPLY) {
    fs.mkdirSync(P('assets/img/screens'), { recursive: true });
    fs.copyFileSync(src, P('assets/img/screens/' + id + '.png'));
  }
  report.images++;
  draws[id] = { file: id + '.png', parts: screen ? ['screen'] : [] };

  if (screen) {
    const brandId = slug(r.brand);
    const card = {
      handle: id,
      brand: brandId,
      brandName: r.brand,
      model: r.model,
      modelId: id,
      years,
      image: '',
      interior: '',
      parts: [{ ar: 'الشاشة', en: 'Screen' }],
      photo: '',
      photoKind: 'none',
      piecesN: 1,
      cats: ['s']
    };
    if (r.trim) card.trim = r.trim;
    if (r.electric) card.electric = true;
    const at = cards.cards.findIndex((c) => c && c.modelId === id);
    if (at > -1) cards.cards[at] = Object.assign({}, cards.cards[at], card);
    else cards.cards.push(card);
    report.screen++;
  } else {
    const brandId = slug(r.brand);
    let brand = (cat.brands || []).find((b) => b && b.id === brandId);
    if (!brand) {
      brand = { id: brandId, name: r.brand, ar: r.brand, popular: false, models: [] };
      cat.brands.push(brand);
    }
    brand.models = brand.models || [];
    const arName = 'طقم الحماية الداخلية ' + (brand.ar || r.brand) + ' ' + r.model +
      (r.trim ? ' ' + r.trim : '') + ' ' + (yt !== r.yf ? r.yf + '-' + yt : String(r.yf));
    const model = {
      id,
      name: r.model,
      ar: arName,
      years,
      trims: r.trim ? [r.trim] : [],
      handle: id + '-interior-protection-kit',
      status: 'has_diagram',
      gap: '',
      kitRows: [],
      interior: interiorFile(id),
      interiorKind: interiorFile(id) ? 'photo' : 'none',
      pieces: [],
      batch: BATCH
    };
    const at = brand.models.findIndex((m) => m && m.id === id);
    if (at > -1) brand.models[at] = Object.assign({}, brand.models[at], model);
    else brand.models.push(model);
    report.interior++;
  }

  /* قسم الكهربا: قايمة معرّفات على شكل <brand>/<handle> للموديل نفسه (مش كارت
     مستقل)، فبنضيف نفس معرّف الموديل اللي فوق. */
  /* الكهربا في قسم الكهربا بس (طلب محمود، ٢ يناير): الموديل والكارت بيتعلّموا
     electric، والموديل بيتضاف لقايمة electric-models.json، وبيتشالوا من قوايم
     الماركات و/screens وقت العرض. */
  if (r.electric) {
    const brandId = slug(r.brand);
    const ref = brandId + '/' + base + '-interior-protection-kit';
    if (electric.models.indexOf(ref) < 0) electric.models.push(ref);
    electric.count = electric.models.length;
    if (!screen) {
      const brand = (cat.brands || []).find((b) => b && b.id === brandId);
      const m = brand && (brand.models || []).find((x) => x && x.id === id);
      if (m) m.electric = true;
    }
  }
}

cards.count = cards.cards.length;
draws && Object.keys(draws).sort();

if (APPLY) {
  cards.updated = today;
  cat.updated = today;
  writeJson('assets/data/catalogue.json', cat, 1);
  writeJson('assets/data/screen-cards.json', cards, 2);
  const sorted = {};
  Object.keys(draws).sort().forEach((k) => { sorted[k] = draws[k]; });
  writeJson('assets/data/screens-drawings.json', sorted, 1);
  electric.updated = today;
  writeJson('assets/data/electric-models.json', electric, 2);
}

console.log(JSON.stringify({
  rows: rows.length,
  interior: report.interior,
  screen: report.screen,
  images: report.images,
  duplicates: report.duplicates.length,
  duplicateSample: report.duplicates.slice(0, 5),
  missing: report.missing.slice(0, 10),
  skipped: report.skipped.slice(0, 10),
  catalogueModels: (cat.brands || []).reduce((n, b) => n + ((b.models || []).length), 0),
  screenCards: cards.cards.length,
  draws: Object.keys(draws).length,
  electric: electric.models.length,
  applied: APPLY
}, null, 2));
