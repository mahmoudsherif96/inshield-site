import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:360,height:800});
await p.goto(BASE+'/models',{waitUntil:'networkidle2',timeout:40000});
await new Promise(r=>setTimeout(r,1800));
const info = await p.evaluate(()=>{
  const n=document.querySelector('.nudge');
  if(!n)return null;
  const cs=getComputedStyle(n);
  const pEl=n.querySelector('p');
  const a=n.querySelector('a');
  return {cls:n.className, bg:cs.backgroundColor, bgImg:cs.backgroundImage.slice(0,60), pColor:pEl?getComputedStyle(pEl).color:'', aColor:a?getComputedStyle(a).color:'', aBg:a?getComputedStyle(a).backgroundColor:''};
});
console.log(JSON.stringify(info));
await b.close();
