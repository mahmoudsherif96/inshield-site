import fs from 'node:fs';
import path from 'node:path';
const ROOT = '/tmp/pub';
const P = (p) => path.join(ROOT, p);
const readJson = (p) => JSON.parse(fs.readFileSync(P(p), 'utf8'));
const writeJson = (p, o, i) => fs.writeFileSync(P(p), JSON.stringify(o, null, i) + '\n', 'utf8');
const slug = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-+|-+$/g, '');
function readCsv(file) {
  let txt = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < txt.length; i++) { const c = txt[i];
    if (q) { if (c === '"' && txt[i+1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const body = rows.filter((r) => r.some((x) => String(x).trim() !== '')); body.shift();
  return body.map((r) => ({ file: (r[0]||'').trim(), brand: (r[1]||'').trim(), model: (r[2]||'').trim(), trim: (r[3]||'').trim(), yf: parseInt((r[4]||'').trim(),10), yt: parseInt((r[5]||'').trim(),10), section: (r[6]||'').trim(), electric: /^(نعم|yes|true|1)$/i.test((r[7]||'').trim()) })).filter((r) => r.file && r.brand && r.model);
}
const cat = readJson('assets/data/catalogue.json');
const cards = readJson('assets/data/screen-cards.json');
const ev = readJson('assets/data/electric-models.json');
const files = fs.readdirSync('/downloads').filter((f) => /^batch_\d+_data-.*\.csv$/.test(f));
let rows = 0, models = 0, cardHits = 0, refs = 0;
const ids = new Set();
for (const f of files) for (const r of readCsv(path.join('/downloads', f))) {
  if (!r.electric) continue; rows++;
  const yt = isNaN(r.yt) ? r.yf : r.yt;
  const base = [slug(r.brand), slug(r.model), slug(r.trim), r.yf + (yt !== r.yf ? '-' + yt : '')].filter(Boolean).join('-');
  ids.add(base); ids.add(base + '-screen');
}
const evSet = new Set();
for (const k of (ev.models || [])) { const p = String(k).split('/'); evSet.add(p.length > 1 ? p[1] : p); }
for (const b of (cat.brands || [])) for (const m of (b.models || [])) {
  if (m && ids.has(m.id)) { if (!m.electric) { m.electric = true; models++; } }
  if (m && m.electric) { const ref = b.id + '/' + m.id + '-interior-protection-kit'; if (ev.models.indexOf(ref) < 0) { ev.models.push(ref); refs++; } }
}
for (const c of (cards.cards || [])) if (c && ids.has(c.modelId)) { if (!c.electric) { c.electric = true; cardHits++; } }
ev.count = ev.models.length;
ev.updated = new Date().toISOString().slice(0, 10);
writeJson('assets/data/catalogue.json', cat, 1);
writeJson('assets/data/screen-cards.json', cards, 2);
writeJson('assets/data/electric-models.json', ev, 2);
console.log(JSON.stringify({ csvFiles: files.length, electricRows: rows, modelsFlagged: models, cardsFlagged: cardHits, refsAdded: refs, electricTotal: ev.models.length }, null, 2));
