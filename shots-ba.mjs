import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const dir=process.argv[2]||'before';
const OUT='/downloads/screens/'+dir; fs.mkdirSync(OUT,{recursive:true});
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const page=await browser.newPage();
await page.setViewport({width:1280,height:1400,deviceScaleFactor:1});
await page.goto('http://127.0.0.1:8099/admin',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2500));
for (const a of ['seo','gallery','slides','zina']){
  await page.evaluate((a)=>{const b=document.querySelector('#anav [data-go="'+a+'"]');if(b)b.click();},a);
  await new Promise(r=>setTimeout(r,1500));
  await page.evaluate(()=>{window.scrollTo(0,0);document.documentElement.scrollLeft=0;});
  const h=await page.evaluate(()=>{const el=document.querySelector('.area.on');return el?el.scrollHeight:0;});
  await page.screenshot({path:OUT+'/'+a+'.png'});
  console.log(a, Math.round(h));
}
await browser.close();
