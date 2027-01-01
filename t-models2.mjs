import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
for (const w of [360,430]) {
  const p=await b.newPage(); await p.setViewport({width:w,height:900,deviceScaleFactor:2});
  await p.goto(BASE+'/models',{waitUntil:'networkidle2',timeout:40000});
  await new Promise(r=>setTimeout(r,2200));
  await p.screenshot({path:'/downloads/screens/models-'+w+'.png'});
  const info = await p.evaluate(()=>{
    return [...document.querySelectorAll('.model-card')].slice(0,3).map(c=>{
      const img=c.querySelector('img');
      const r=c.getBoundingClientRect(), ir=img?img.getBoundingClientRect():null;
      return {h:Math.round(r.height), w:Math.round(r.width), imgH: ir?Math.round(ir.height):0, imgW: ir?Math.round(ir.width):0, name:(c.innerText||'').replace(/\n/g,' ').slice(0,24)};
    });
  });
  console.log(w, JSON.stringify(info));
  await p.close();
}
await b.close();
