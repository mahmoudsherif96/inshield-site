import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1440,height:900});
await p.goto(BASE+'/search',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1500));
const el = await p.evaluateHandle(()=>document.querySelector('.cat-lat') ? document.querySelector('.cat-lat').closest('section,div') : null);
if (el.asElement()) await el.asElement().screenshot({path:'/downloads/screens/contrast-search-catlat.png'});
await p.goto(BASE+'/work',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1500));
const el2 = await p.evaluateHandle(()=>document.querySelector('.bi-ar'));
if (el2.asElement()) { const box = await el2.asElement().boundingBox(); if(box) await p.screenshot({path:'/downloads/screens/contrast-work.png', clip:{x:Math.max(0,box.x-40),y:Math.max(0,box.y-40),width:Math.min(600,box.width+80),height:Math.min(300,box.height+80)}}); }
await p.goto(BASE+'/book',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1500));
const box2 = await p.evaluate(()=>{const h=document.querySelector('h1'); if(!h)return null; const r=h.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height};});
if(box2) await p.screenshot({path:'/downloads/screens/contrast-book.png', clip:{x:Math.max(0,box2.x-60),y:Math.max(0,box2.y-60),width:Math.min(700,box2.w+120),height:Math.min(300,box2.h+120)}});
console.log('shots done');
await b.close();
