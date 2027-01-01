import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
for (const w of [360,1440]) {
  const p=await b.newPage(); await p.setViewport({width:w,height:1000,deviceScaleFactor: w<500?2:1});
  await p.goto(BASE+'/work',{waitUntil:'networkidle2',timeout:40000});
  await new Promise(r=>setTimeout(r,2000));
  await p.screenshot({path:'/downloads/screens/work-'+w+'.png'});
  const info = await p.evaluate(()=>{
    const grid=document.querySelector('.work-grid');
    const cs=grid?getComputedStyle(grid):null;
    const tiles=[...document.querySelectorAll('.work-tile')].slice(0,3).map(t=>{
      const r=t.getBoundingClientRect();
      const cap=t.querySelector('figcaption, .wt-cap, .cap');
      const img=t.querySelector('img, video');
      return {w:Math.round(r.width),h:Math.round(r.height),cap: cap?cap.innerText.replace(/\n/g,' | ').slice(0,40):'', imgH: img?Math.round(img.getBoundingClientRect().height):0};
    });
    return {grid: cs?{display:cs.display, cols:cs.gridTemplateColumns, gap:cs.gap}:null, tiles};
  });
  console.log(w, JSON.stringify(info));
  await p.close();
}
await b.close();
