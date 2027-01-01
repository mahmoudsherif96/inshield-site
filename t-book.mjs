import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
await p.goto(BASE+'/book',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2000));
// pick a model so the order block renders: go to /models and click first card
await p.goto(BASE+'/models',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2000));
const href = await p.evaluate(()=>{const a=document.querySelector('a.model-card, .model-card a, a[href*="/kit/"]');return a?a.getAttribute('href'):null;});
console.log('model href', href);
if(href){
  await p.goto(BASE+href,{waitUntil:'networkidle2',timeout:60000});
  await new Promise(r=>setTimeout(r,2500));
  const info = await p.evaluate(()=>{
    const btn=[...document.querySelectorAll('.kp-mode-btn')].find(b=>b.getAttribute('data-mode')==='install');
    if(!btn) return {err:'no install button'};
    btn.click();
    const sel=document.querySelector('.kp-gov-sel[data-mode-gov="install"]');
    const opts=[...sel.querySelectorAll('.kp-gov-opt')].map(o=>o.textContent.trim());
    const ship=[...document.querySelectorAll('.kp-gov-sel[data-mode-gov="ship"] .kp-gov-opt')].map(o=>o.textContent.trim());
    return {installOpts:opts, shipCount:ship.length};
  });
  console.log(JSON.stringify(info));
  await p.screenshot({path:'/downloads/screens/book-install-areas.png'});
}
await b.close();
