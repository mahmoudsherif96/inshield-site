import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1100,height:1200});
await p.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,1500));
await p.evaluate(()=>{const x=document.querySelector('#anav [data-go="zina"]');if(x)x.click();});
await new Promise(r=>setTimeout(r,2500));
const info = await p.evaluate(()=>{
  const card = document.getElementById('shpform') ? document.getElementById('shpform').closest('section') : null;
  if(!card) return 'no card';
  const cs = getComputedStyle(card);
  const par = card.parentElement;
  return {bg: cs.backgroundColor, bgImage: cs.backgroundImage.slice(0,80), panelVar: getComputedStyle(card).getPropertyValue('--panel'), parentTag: par.tagName+'.'+par.className, parentBg: getComputedStyle(par).backgroundColor, inZina: !!card.closest('#zinabox'), inDetails: !!card.closest('details')};
});
console.log(JSON.stringify(info));
await b.close();
