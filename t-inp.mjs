import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:360,height:800});
await p.goto(BASE+'/search',{waitUntil:'networkidle2',timeout:40000});
await new Promise(r=>setTimeout(r,1600));
await p.evaluate(()=>{const i=document.getElementById('spInput'); if(i){i.value='zzzzqqq'; i.dispatchEvent(new Event('input',{bubbles:true}));}});
await new Promise(r=>setTimeout(r,2200));
const info = await p.evaluate(()=>{
  const inp=document.querySelector('#nlForm input');
  if(!inp)return null;
  const cs=getComputedStyle(inp);
  return {bg:cs.backgroundColor, color:cs.color, filter:cs.filter, appearance:cs.appearance, cls:inp.className, opacity:cs.opacity, bgImage:cs.backgroundImage.slice(0,40)};
});
console.log(JSON.stringify(info));
await b.close();
