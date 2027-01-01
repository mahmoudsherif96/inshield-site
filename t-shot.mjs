import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1100,height:1200});
await p.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,1500));
await p.evaluate(()=>{const x=document.querySelector('#anav [data-go="zina"]');if(x)x.click();});
await new Promise(r=>setTimeout(r,2500));
// open the folded shape card
await p.evaluate(()=>{const c=document.getElementById('shpform'); if(c){const d=c.closest('details'); if(d) d.open=true;}});
await new Promise(r=>setTimeout(r,800));
const el = await p.evaluateHandle(()=>document.getElementById('shpform').closest('section'));
await el.asElement().screenshot({path:'/downloads/screens/shape-card.png'});
console.log('shot ok');
await b.close();
