import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
for (const w of [360,1440]) {
  const p=await b.newPage(); await p.setViewport({width:w,height:900});
  await p.goto(BASE+'/models',{waitUntil:'networkidle2',timeout:40000});
  await new Promise(r=>setTimeout(r,1800));
  const m = await p.evaluate(()=>{
    const c=document.querySelector('.model-card');
    if(!c)return null;
    const ph=c.querySelector('.mc-photo'), img=c.querySelector('img');
    const r=x=>x?Math.round(x.getBoundingClientRect().height):0;
    const cs=getComputedStyle(c);
    return {card:r(c), photo:r(ph), img:r(img), cardH:cs.height, cardMinH:cs.minHeight, display:cs.display, photoH: ph?getComputedStyle(ph).height:'', imgObj: img?getComputedStyle(img).objectFit:''};
  });
  console.log(w,'model card:', JSON.stringify(m));
  await p.goto(BASE+'/work',{waitUntil:'networkidle2',timeout:40000});
  await new Promise(r=>setTimeout(r,1800));
  const wk = await p.evaluate(()=>{
    const t=document.querySelector('.work-grid > *');
    if(!t)return null;
    const img=t.querySelector('img');
    const r=x=>x?Math.round(x.getBoundingClientRect().height):0;
    return {tag:t.tagName+'.'+t.className, h:r(t), img:r(img), w:Math.round(t.getBoundingClientRect().width), x:Math.round(t.getBoundingClientRect().x), text:t.innerText.replace(/\n/g,' | ').slice(0,60)};
  });
  console.log(w,'work tile:', JSON.stringify(wk));
  await p.close();
}
await b.close();
