import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
for (const [path,sel,name] of [['/models','.nudge','nudge-models'],['/search','.nudge','nudge-search']]) {
  const p=await b.newPage(); await p.setViewport({width:360,height:800,deviceScaleFactor:2});
  await p.goto(BASE+path,{waitUntil:'networkidle2',timeout:40000});
  await new Promise(r=>setTimeout(r,1600));
  if(path==='/search'){ await p.evaluate(()=>{const i=document.getElementById('spInput'); if(i){i.value='zzzzqqq'; i.dispatchEvent(new Event('input',{bubbles:true}));}}); await new Promise(r=>setTimeout(r,2000)); }
  const el = await p.evaluateHandle((s)=>document.querySelector(s), sel);
  if (el.asElement()) await el.asElement().screenshot({path:'/downloads/screens/'+name+'.png'});
  const c = await p.evaluate((s)=>{const n=document.querySelector(s); if(!n)return null; const cs=getComputedStyle(n); return {bg:cs.backgroundColor, p:getComputedStyle(n.querySelector('p')||n).color};}, sel);
  console.log(name, JSON.stringify(c));
  await p.close();
}
await b.close();
