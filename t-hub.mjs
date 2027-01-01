import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1200,height:1000});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,80)));
await p.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,2500));
// open index room -> index screen, then click a hub row link
await p.evaluate(()=>{document.querySelector('#rooms [data-room="site"]').click();});
await new Promise(r=>setTimeout(r,300));
await p.evaluate(()=>{document.querySelector('#rooms [data-screen="index"]').click();});
await new Promise(r=>setTimeout(r,2500));
const rows = await p.evaluate(()=>document.querySelectorAll('#ixtb [data-go], #ixtb button').length);
console.log('hub rows:', rows);
const clicked = await p.evaluate(()=>{
  const btn=[...document.querySelectorAll('#ixtb button')].find(b=>/الألوان|الكتالوج|النصوص/.test(b.textContent));
  if(!btn)return 'no btn';
  btn.click(); return btn.textContent.trim().slice(0,20);
});
await new Promise(r=>setTimeout(r,1500));
const state = await p.evaluate(()=>({homebar: !document.getElementById('homebar').hidden, area: (document.querySelector('.area.on')||{}).getAttribute? (document.querySelector('.area.on')||{getAttribute:()=>''}).getAttribute('data-area'):''}));
console.log('clicked:', clicked, 'state:', JSON.stringify(state));
// back home works
await p.evaluate(()=>document.getElementById('homego').click());
await new Promise(r=>setTimeout(r,400));
console.log('rooms visible again:', await p.evaluate(()=>!document.getElementById('rooms').hidden));
console.log('errors:', errs.filter(e=>!/Content Security|cloudflareinsights/.test(e)).slice(0,3).join('||'));
await b.close();
