import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const W = (process.env.W||'360,390').split(',').map(Number);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
for (const w of W) {
  const p=await b.newPage(); await p.setViewport({width:w,height:900});
  const out={w};
  for (const path of ['/models','/work']) {
    await p.goto(BASE+path,{waitUntil:'networkidle2',timeout:40000});
    await p.evaluate(async()=>{ for(let y=0;y<2000;y+=500){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,100));} window.scrollTo(0,0); });
    await new Promise(r=>setTimeout(r,900));
    out[path]=await p.evaluate(()=>{
      const cards=[...document.querySelectorAll('.model-card, .work-tile')].slice(0,8);
      let noImg=0, clipped=0, samples=[];
      for(const c of cards){
        const img=c.querySelector('img, video');
        const ih=img?img.getBoundingClientRect().height:0;
        if(!img || ih<20) { noImg++; if(samples.length<2) samples.push('noImg:'+(c.innerText||'').trim().slice(0,14)); }
        for(const el of c.querySelectorAll('*')){
          if(el.children.length) continue;
          const t=(el.textContent||'').trim(); if(!t) continue;
          if(el.scrollWidth > el.clientWidth + 2 && el.clientWidth>0){ clipped++; if(samples.length<4) samples.push('clip:'+t.slice(0,14)); break; }
        }
      }
      return {cards:cards.length, noImg, clipped, samples};
    });
  }
  console.log(JSON.stringify(out));
  await p.close();
}
await b.close();
