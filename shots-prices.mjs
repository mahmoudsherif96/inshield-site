import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099'; const OUT='/downloads/screens';
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const page=await browser.newPage();
const errs=[]; page.on('pageerror',e=>errs.push(String(e.message).slice(0,200)));
await page.setViewport({width:1280,height:1150,deviceScaleFactor:1});
await page.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2500));
// مسودة أسعار عشان الشريط يبان
await page.evaluate(async()=>{await fetch('/api/admin/prices/save',{method:'POST',headers:{'content-type':'application/json','x-inshield':'1'},body:JSON.stringify({handle:'bmw-x3-2027-2026-interior-protection-kit',value:'18,500 ج',show:true})});});
await page.evaluate(()=>{const b=document.querySelector('#anav [data-go="prices"]');if(b)b.click();});
await new Promise(r=>setTimeout(r,2000));
await page.evaluate(()=>{window.scrollTo(0,0);document.documentElement.scrollLeft=0;document.body.scrollLeft=0;});
await new Promise(r=>setTimeout(r,400));
await page.screenshot({path:OUT+'/prices-desktop.png'});
console.log('errors:', errs.join('|')||'none');
await browser.close();
