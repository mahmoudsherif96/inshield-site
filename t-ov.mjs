import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1100,height:1000});
await p.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2000));
console.log('home overflow', await p.evaluate(()=>({sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth})));
await p.evaluate(()=>{const b=document.querySelector('#rooms [data-room="cars"]');if(b)b.click();});
await new Promise(r=>setTimeout(r,500));
await p.evaluate(()=>{const b=document.querySelector('#rooms [data-screen="prices"]');if(b)b.click();});
await new Promise(r=>setTimeout(r,1500));
const info = await p.evaluate(()=>{
  const out={sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, wide:[]};
  document.querySelectorAll('body *').forEach(el=>{
    const r=el.getBoundingClientRect();
    if(r.width>document.documentElement.clientWidth+5) out.wide.push((el.id||el.className||el.tagName)+' w='+Math.round(r.width)+' x='+Math.round(r.x));
  });
  out.wide=out.wide.slice(0,6);
  return out;
});
console.log(JSON.stringify(info));
await b.close();
