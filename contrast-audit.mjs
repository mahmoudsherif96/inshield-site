import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8099';
const PAGES = (process.env.PAGES || '/,/models,/brands,/search,/book,/work,/admin,/brands/abarth/600e-2024-2027').split(',');
const WIDTHS = (process.env.WIDTHS || '1440,390').split(',').map(Number);

function parseRGB(s) {
  const m = /rgba?\(([^)]+)\)/.exec(s || '');
  if (!m) return null;
  const p = m[1].split(',').map(x => parseFloat(x.trim()));
  return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
}
function lum(c) {
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function ratio(a, b) {
  const l1 = lum(a), l2 = lum(b);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}
function blend(fg, bg) {
  const a = fg.a == null ? 1 : fg.a;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=ar-EG'] });
const out = [];
const unmeasuredReport = [];
for (const w of WIDTHS) {
  const p = await b.newPage();
  await p.setViewport({ width: w, height: 900 });
  for (const path of PAGES) {
    try {
      await p.goto(BASE + path, { waitUntil: 'networkidle2', timeout: 45000 });
    } catch (e) { out.push({ w, path, err: String(e).slice(0, 60) }); continue; }
    await new Promise(r => setTimeout(r, 1800));
    const rows = await p.evaluate(() => {
      const res = [];
      const unmeasured = [];
      const seen = new Set();
      const els = document.querySelectorAll('body *');
      for (const el of els) {
        if (el.children.length > 0) continue; // leaf text only
        const txt = (el.textContent || '').trim();
        if (!txt || txt.length > 120) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.15) continue;
        // effective background: walk up
        let bgEl = el, bg = null, depth = 0, unknown = false;
        while (bgEl && depth < 12) {
          const csBg = getComputedStyle(bgEl);
          /* خلفية متدرّجة أو صورة: مفيش لون واحد نقيس عليه، فبنسيبها ونقول
             مش مقاسة بدل ما نطلع نتيجة غلط. */
          if (/gradient|url\(/.test(csBg.backgroundImage || '')) { unknown = true; break; }
          const c = csBg.backgroundColor;
          const parsed = /rgba?\(([^)]+)\)/.exec(c || '');
          if (parsed) {
            const parts = parsed[1].split(',').map(x => parseFloat(x.trim()));
            const a = parts.length > 3 ? parts[3] : 1;
            if (a > 0.5) { bg = { r: parts[0], g: parts[1], b: parts[2], a }; break; }
          }
          bgEl = bgEl.parentElement; depth++;
        }
        if (unknown) { unmeasured.push({ txt: txt.slice(0, 40), cls: (el.className && typeof el.className === 'string') ? el.className.slice(0, 30) : el.tagName.toLowerCase(), color: cs.color }); continue; }
        if (!bg) bg = { r: 255, g: 255, b: 255, a: 1 };
        const fg = getComputedStyle(el).color;
        const m = /rgba?\(([^)]+)\)/.exec(fg || '');
        if (!m) continue;
        const parts = m[1].split(',').map(x => parseFloat(x.trim()));
        const fgc = { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
        const size = parseFloat(cs.fontSize);
        const bold = (parseInt(cs.fontWeight, 10) || 400) >= 700;
        const key = txt.slice(0, 40) + '|' + fg + '|' + Math.round(size);
        if (seen.has(key)) continue;
        seen.add(key);
        res.push({
          txt: txt.slice(0, 40), fg: [fgc.r, fgc.g, fgc.b, fgc.a], bg: [bg.r, bg.g, bg.b, bg.a],
          size, bold, cls: (el.className && typeof el.className === 'string') ? el.className.slice(0, 40) : el.tagName.toLowerCase()
        });
      }
      return { res, unmeasured };
    });
    if (rows.unmeasured && rows.unmeasured.length) {
      unmeasuredReport.push({ w, path, count: rows.unmeasured.length, sample: rows.unmeasured.slice(0, 3).map(x => x.txt + ' [' + x.cls + ']') });
    }
    for (const row of rows.res) {
      const fg = { r: row.fg[0], g: row.fg[1], b: row.fg[2], a: row.fg[3] };
      const bg = { r: row.bg[0], g: row.bg[1], b: row.bg[2], a: row.bg[3] };
      const eff = blend(fg, bg);
      const cr = ratio(eff, bg);
      const large = row.size >= 24 || (row.bold && row.size >= 18.66);
      const need = large ? 3 : 4.5;
      if (cr < need) out.push({ w, path, txt: row.txt, cls: row.cls, size: row.size, cr: Math.round(cr * 100) / 100, need, fg: row.fg.join(','), bg: row.bg.join(',') });
    }
  }
  await p.close();
}
await b.close();
const byPage = {};
for (const r of out) {
  if (r.err) continue;
  const k = r.w + ' ' + r.path;
  byPage[k] = (byPage[k] || 0) + 1;
}
console.log('FAILURES BY SURFACE:');
Object.entries(byPage).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(' ', k, n));
console.log('TOTAL', out.filter(r => !r.err).length);
console.log('TEXT OVER IMAGE (not measurable, check by eye):');
for (const u of unmeasuredReport) console.log('  ' + u.w + ' ' + u.path + ' -> ' + u.count + ' | ' + u.sample.join(' · '));
console.log(JSON.stringify(out.filter(r => !r.err).slice(0, 40), null, 1));
