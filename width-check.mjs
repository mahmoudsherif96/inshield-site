import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8099';
const WIDTHS = (process.env.WIDTHS || '360,390,412,430,1440').split(',').map(Number);
const SITE = (process.env.SITE || '/,/models,/search,/book,/work,/brands/abarth/600e-2024-2027').split(',');
const PANEL = process.env.PANEL !== '0';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=ar-EG'] });
const fails = [];
for (const w of WIDTHS) {
  const p = await b.newPage();
  await p.setViewport({ width: w, height: 900 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 60)));
  for (const path of SITE) {
    try { await p.goto(BASE + path, { waitUntil: 'networkidle2', timeout: 40000 }); } catch (e) { fails.push({ w, path, why: 'nav fail' }); continue; }
    await new Promise(r => setTimeout(r, 1200));
    const info = await p.evaluate(() => {
      const de = document.documentElement;
      const wide = [];
      if (de.scrollWidth > de.clientWidth + 2) {
        for (const el of document.querySelectorAll('body *')) {
          const r = el.getBoundingClientRect();
          if (r.width > de.clientWidth + 2 && r.height > 10) wide.push((el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : el.tagName) + ' ' + Math.round(r.width));
        }
      }
      return { sw: de.scrollWidth, cw: de.clientWidth, wide: wide.slice(0, 3) };
    });
    if (info.sw > info.cw + 2) fails.push({ w, path, why: 'overflow ' + info.sw + '/' + info.cw + ' ' + info.wide.join(',') });
  }
  if (PANEL) {
    await p.goto(BASE + '/admin', { waitUntil: 'networkidle2', timeout: 40000 });
    await new Promise(r => setTimeout(r, 2200));
    const rooms = await p.evaluate(() => [...document.querySelectorAll('#rooms [data-room]')].map(x => x.getAttribute('data-room')));
    for (const room of rooms) {
      await p.evaluate(() => { const h = document.getElementById('homego'); if (h) h.click(); });
      await new Promise(r => setTimeout(r, 200));
      await p.evaluate((rm) => { const x = document.querySelector('#rooms [data-room="' + rm + '"]'); if (x) x.click(); }, room);
      await new Promise(r => setTimeout(r, 250));
      const screens = await p.evaluate(() => [...document.querySelectorAll('#rooms [data-screen]')].map(x => x.getAttribute('data-screen')));
      for (const sc of screens) {
        await p.evaluate((s) => { const x = document.querySelector('#rooms [data-screen="' + s + '"]'); if (x) x.click(); }, sc);
        await new Promise(r => setTimeout(r, 700));
        const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        if (ov.sw > ov.cw + 2) fails.push({ w, path: 'panel/' + sc, why: 'overflow ' + ov.sw + '/' + ov.cw });
        await p.evaluate(() => { const h = document.getElementById('homego'); if (h) h.click(); });
        await new Promise(r => setTimeout(r, 180));
        await p.evaluate((rm) => { const x = document.querySelector('#rooms [data-room="' + rm + '"]'); if (x) x.click(); }, room);
        await new Promise(r => setTimeout(r, 200));
      }
    }
  }
  if (errs.length) fails.push({ w, path: 'js', why: errs.filter(e => !/Content Security|cloudflareinsights/.test(e)).slice(0, 2).join('|') });
  await p.close();
}
await b.close();
console.log('WIDTHS CHECKED: ' + WIDTHS.join(', '));
console.log('FAILURES: ' + fails.length);
for (const f of fails) console.log(' - ' + f.w + ' ' + f.path + ' :: ' + f.why);
