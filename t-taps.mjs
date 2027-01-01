import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const r = await fetch(BASE+'/admin',{redirect:'manual'});
const ck = r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')];
const cookie = ck.filter(Boolean).map(c=>c.split(';')[0]).join('; ');
const api = async (p, body) => (await fetch(BASE+'/api/admin/'+p, body===undefined?{headers:{cookie,'x-inshield':'1'}}:{method:'POST',headers:{cookie,'x-inshield':'1','content-type':'application/json'},body:JSON.stringify(body)})).json();
await api('popup/save',{on:true,title:'خصم ١٠٪',text:'على أول طلب',code:'INSH10',delay:0,pages:'all'});
await api('popup/publish',{});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
for (const w of [360,390,430]) {
  const p=await b.newPage(); await p.setViewport({width:w,height:844,deviceScaleFactor:2});
  await p.goto(BASE+'/',{waitUntil:'networkidle2',timeout:40000});
  await new Promise(r2=>setTimeout(r2,3000));
  const pop = await p.evaluate(()=>{
    const wrap=document.getElementById('shPopup');
    if(!wrap)return 'no popup';
    const els=[...wrap.querySelectorAll('button,a')].map(e=>{const r=e.getBoundingClientRect();return {t:e.textContent.trim().slice(0,14),h:Math.round(r.height),w:Math.round(r.width)};});
    return els;
  });
  console.log(w,'popup targets:', JSON.stringify(pop));
  await p.goto(BASE+'/search',{waitUntil:'networkidle2',timeout:40000});
  await new Promise(r2=>setTimeout(r2,1500));
  await p.evaluate(()=>{const i=document.getElementById('spInput'); if(i){i.value='zzzzqqq'; i.dispatchEvent(new Event('input',{bubbles:true}));}});
  await new Promise(r2=>setTimeout(r2,2200));
  const form = await p.evaluate(()=>{
    const f=document.getElementById('nlForm');
    if(!f)return 'no form';
    return [...f.querySelectorAll('input,button')].map(e=>{const r=e.getBoundingClientRect();return {t:(e.getAttribute('aria-label')||e.textContent||e.type).slice(0,12),h:Math.round(r.height)};});
  });
  console.log(w,'form targets:', JSON.stringify(form));
  await p.close();
}
await b.close();
