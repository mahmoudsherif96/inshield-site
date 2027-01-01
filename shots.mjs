import puppeteer from 'puppeteer-core';

const BASE = 'http://127.0.0.1:8099';
const OUT = '/downloads/panel-shots';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--lang=ar-EG']
});
const errors = [];
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e.message).slice(0, 300)));

async function shot(name, w, h) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({ path: OUT + '/' + name + '.png', fullPage: true });
  console.log('shot', name);
}
async function goArea(id) {
  await page.evaluate((id) => {
    const b = document.querySelector('#anav [data-go="' + id + '"]');
    if (b) b.click();
  }, id);
  await new Promise((r) => setTimeout(r, 1200));
}

await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });
await page.goto(BASE + '/admin', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));

// الفهرس (فيه كارت أجزاء الموقع)
await goArea('index');
await shot('01-hub-desktop', 1280, 900);

// الأقسام: شريط المسودة
await goArea('settings');
await shot('02-sections-desktop', 1280, 900);

// السيو: شريط المسودة + شكل نتيجة جوجل
await goArea('seo');
await new Promise((r) => setTimeout(r, 800));
await page.evaluate(() => {
  const t = document.getElementById('sp-title'); if (t) { t.value = 'حماية داخلية للعربيات بالقص الإلكتروني — إن شيلد'; t.dispatchEvent(new Event('input', { bubbles: true })); }
  const d = document.getElementById('sp-desc'); if (d) { d.value = 'كيتات حماية داخلية لكل موديل، شحن لكل المحافظات، وتركيب عند البيت.'; d.dispatchEvent(new Event('input', { bubbles: true })); }
});
await shot('03-seo-desktop', 1280, 900);

// الموبايل: الفهرس والأقسام
await goArea('index');
await shot('05-hub-iphone', 390, 844);

// معاينة الموقع كله بتلات مقاسات
await goArea('index');
await page.evaluate(() => { const b = document.getElementById('pvsite'); if (b) b.click(); });
await new Promise((r) => setTimeout(r, 6000));
await shot('07-preview-overlay-desktop', 1400, 950);
await shot('08-preview-overlay-iphone', 390, 844);

console.log('CONSOLE ERRORS:', errors.length ? errors.slice(0, 12).join(' | ') : 'none');
await browser.close();
