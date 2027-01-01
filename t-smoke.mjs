import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1200,height:1000});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,90)));
await p.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,2500));
const rooms = await p.evaluate(()=>[...document.querySelectorAll('#rooms [data-room]')].map(b=>b.getAttribute('data-room')));
const report = [];
for (const room of rooms) {
  await p.evaluate(()=>{const h=document.getElementById('homego'); if(h)h.click();});
  await new Promise(r=>setTimeout(r,250));
  await p.evaluate((r)=>{const b=document.querySelector('#rooms [data-room="'+r+'"]'); if(b)b.click();},room);
  await new Promise(r=>setTimeout(r,300));
  const screens = await p.evaluate(()=>[...document.querySelectorAll('#rooms [data-screen]')].map(b=>b.getAttribute('data-screen')));
  for (const sc of screens) {
    await p.evaluate((s)=>{const b=document.querySelector('#rooms [data-screen="'+s+'"]'); if(b)b.click();},sc);
    await new Promise(r=>setTimeout(r,1400));
    const info = await p.evaluate(()=>{
      const a=document.querySelector('.area.on');
      if(!a)return {len:0};
      const bar=a.querySelector('[data-partbar], [data-zbar]');
      return {len:a.innerText.trim().length, bar: !!bar, overflow: document.documentElement.scrollWidth>document.documentElement.clientWidth+2};
    });
    report.push({room, screen: sc, len: info.len, bar: info.bar, overflow: info.overflow});
    await p.evaluate(()=>{const h=document.getElementById('homego'); if(h)h.click();});
    await new Promise(r=>setTimeout(r,200));
    await p.evaluate((r)=>{const b=document.querySelector('#rooms [data-room="'+r+'"]'); if(b)b.click();},room);
    await new Promise(r=>setTimeout(r,250));
  }
}
console.log('screens:', report.length);
for (const r of report) console.log((r.len>80?'OK  ':'THIN')+' '+r.room+'/'+r.screen+' len='+r.len+(r.bar?' bar':'')+(r.overflow?' OVERFLOW':''));
console.log('errors:', errs.filter(e=>!/Content Security|cloudflareinsights/.test(e)).slice(0,4).join(' || '));
await b.close();
