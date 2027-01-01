import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:360,height:900});
await p.goto(BASE+'/models',{waitUntil:'networkidle2',timeout:40000});
await p.evaluate(async()=>{ for(let y=0;y<2000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,150));} });
await new Promise(r=>setTimeout(r,1500));
const info = await p.evaluate(()=>[...document.querySelectorAll('.model-card')].slice(0,8).map(c=>{
  const img=c.querySelector('img');
  const r=c.getBoundingClientRect();
  return {cls:c.className, hidden: c.offsetParent===null, h:Math.round(r.height), src: img?(img.getAttribute('src')||'').slice(-40):'none', nat: img?img.naturalWidth:0, complete: img?img.complete:false, lazy: img?img.getAttribute('loading'):''};
}));
console.log(JSON.stringify(info,null,1));
await b.close();
