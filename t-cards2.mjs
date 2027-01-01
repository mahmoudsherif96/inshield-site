import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
for (const w of [360,390,412,430,1440]) {
  const p=await b.newPage(); await p.setViewport({width:w,height:900});
  const out={w};
  for (const path of ['/models','/work']) {
    await p.goto(BASE+path,{waitUntil:'networkidle2',timeout:40000});
    // scroll to trigger lazy images
    await p.evaluate(async()=>{ for(let y=0;y<document.body.scrollHeight;y+=600){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));} window.scrollTo(0,0); });
    await new Promise(r=>setTimeout(r,1500));
    out[path]=await p.evaluate(()=>{
      const cards=[...document.querySelectorAll('.model-card, .work-tile')];
      let noImg=0, clipped=0, samples=[];
      for(const c of cards){
        const img=c.querySelector('img, video');
        const ih=img?img.getBoundingClientRect().height:0;
        if(!img || ih<20) { noImg++; if(samples.length<2) samples.push('noImg:'+(c.innerText||'').trim().slice(0,16)); }
        // any text node overflowing horizontally inside the card
        for(const el of c.querySelectorAll('*')){
          if(el.children.length) continue;
          const t=(el.textContent||'').trim(); if(!t) continue;
          if(el.scrollWidth > el.clientWidth + 2 && el.clientWidth>0){ clipped++; if(samples.length<4) samples.push('clip:'+t.slice(0,16)+' '+el.scrollWidth+'/'+el.clientWidth); break; }
        }
      }
      return {cards:cards.length, noImg, clipped, samples};
    });
  }
  console.log(JSON.stringify(out));
  await p.close();
}
await b.close();
