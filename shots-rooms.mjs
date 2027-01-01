import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1100,height:1000,deviceScaleFactor:1});
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2500));
await p.screenshot({path:'/downloads/screens/panel-home.png',fullPage:true});
const cards = await p.evaluate(()=>[...document.querySelectorAll('#rooms [data-room]')].map(b=>b.querySelector('b').textContent));
console.log('rooms:', JSON.stringify(cards));
// open the cars room
await p.evaluate(()=>{const b=document.querySelector('#rooms [data-room="cars"]');if(b)b.click();});
await new Promise(r=>setTimeout(r,800));
const rows = await p.evaluate(()=>[...document.querySelectorAll('#rooms [data-screen]')].map(b=>b.textContent.trim()));
console.log('cars room rows:', JSON.stringify(rows));
await p.screenshot({path:'/downloads/screens/panel-room-cars.png',fullPage:true});
// open prices screen
await p.evaluate(()=>{const b=document.querySelector('#rooms [data-screen="prices"]');if(b)b.click();});
await new Promise(r=>setTimeout(r,1800));
const bar = await p.evaluate(()=>{const b=document.querySelector('.area.on [data-partbar]');return b?b.innerText.replace(/\n+/g,' | '):'no bar';});
console.log('prices bar:', bar);
await p.screenshot({path:'/downloads/screens/panel-screen-prices.png',fullPage:true});
console.log('page errors:', errs.length, errs.slice(0,2).join(' '));
await b.close();
