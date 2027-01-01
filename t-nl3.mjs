import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1280,height:1000});
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto(BASE+'/search',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2500));
await p.evaluate(()=>{window.__opened=[];window.open=function(u){window.__opened.push(u);return null;};});
await p.evaluate(()=>{const i=document.getElementById('spInput'); if(i){i.value='zzzzqqq'; i.dispatchEvent(new Event('input',{bubbles:true}));}});
await new Promise(r=>setTimeout(r,2500));
const form = await p.evaluate(()=>{
  const f=document.getElementById('nlForm');
  if(!f) return {exists:false, txt:document.body.innerText.slice(0,160)};
  return {exists:true, labels:[...f.querySelectorAll('.nl-f span')].map(s=>s.textContent.trim()), inputs:[...f.querySelectorAll('input')].map(i=>i.type+(i.required?'*':''))};
});
console.log('form:', JSON.stringify(form));
if(form.exists){
  await p.evaluate(()=>{const f=document.getElementById('nlForm');const ins=f.querySelectorAll('input');if(ins[0])ins[0].value='تويوتا';if(ins[1])ins[1].value='كورولا';f.querySelector('button[type="submit"]').click();});
  await new Promise(r=>setTimeout(r,600));
  console.log('wa link:', await p.evaluate(()=>window.__opened[0]?decodeURIComponent(window.__opened[0]).slice(0,140):'none'));
  await p.screenshot({path:'/downloads/screens/site-notlisted-form.png'});
}
console.log('errors:', errs.length);
await b.close();
