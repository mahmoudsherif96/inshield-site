import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const BASE='http://127.0.0.1:8099'; const OUT='/downloads/screens';
fs.mkdirSync(OUT,{recursive:true});
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const page=await browser.newPage();
await page.setViewport({width:1100,height:1000,deviceScaleFactor:1});
await page.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2500));
const areas=await page.evaluate(()=>[...document.querySelectorAll('#anav [data-go]')].map(b=>b.getAttribute('data-go')));
console.log('areas:', areas.join(','));
for (const a of areas){
  await page.evaluate((a)=>{const b=document.querySelector('#anav [data-go="'+a+'"]');if(b)b.click();},a);
  await new Promise(r=>setTimeout(r,1400));
  const h=await page.evaluate(()=>document.querySelector('.area.on')?document.querySelector('.area.on').scrollHeight:0);
  await page.screenshot({path:OUT+'/'+a+'.png', fullPage:true});
  console.log('shot',a,Math.round(h));
}
await browser.close();
