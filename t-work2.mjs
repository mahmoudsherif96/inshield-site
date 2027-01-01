import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1440,height:900});
await p.goto(BASE+'/work',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1800));
const info = await p.evaluate(()=>{
  const w=document.querySelector('.page-work');
  const sub=document.querySelector('.page-head .sub');
  const cs=w?getComputedStyle(w):null;
  const ss=sub?getComputedStyle(sub):null;
  const themeLink=[...document.styleSheets].map(s=>s.href).filter(Boolean);
  return {pageWork:!!w, bg:cs?cs.backgroundColor:'', subColor:ss?ss.color:'', sheets:themeLink.slice(0,8)};
});
console.log(JSON.stringify(info,null,1));
await b.close();
