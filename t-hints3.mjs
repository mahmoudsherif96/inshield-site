import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1100,height:1200});
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2200));
async function go(room,screen){
  await p.evaluate(()=>{const h=document.getElementById('homego'); if(h)h.click();});
  await new Promise(r=>setTimeout(r,300));
  await p.evaluate((r)=>{const b=document.querySelector('#rooms [data-room="'+r+'"]');if(b)b.click();},room);
  await new Promise(r=>setTimeout(r,400));
  await p.evaluate((sc)=>{const b=document.querySelector('#rooms [data-screen="'+sc+'"]');if(b)b.click();},screen);
  await new Promise(r=>setTimeout(r,2000));
}
await go('site','chrome');
console.log('chrome inputs:', await p.evaluate(()=>document.querySelectorAll('#chromeBox input').length));
await p.screenshot({path:'/downloads/screens/panel-chrome.png',fullPage:true});
await go('ship','shipping');
console.log('shipping rows:', await p.evaluate(()=>document.querySelectorAll('#shiprows input').length));
await go('ship','install');
console.log('install rows:', await p.evaluate(()=>document.querySelectorAll('#fitrows input').length));
await go('cars','prices');
console.log('prices text len:', await p.evaluate(()=>{const a=document.querySelector('.area.on'); return a? a.innerText.length:0;}));
console.log('errors:', errs.length, errs.slice(0,2).join('|'));
await b.close();
