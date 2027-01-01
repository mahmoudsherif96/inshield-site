import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto(BASE+'/models',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2500));
// stub window.open
await p.evaluate(()=>{window.__opened=[];window.open=function(u){window.__opened.push(u);return null;};});
const inputSel = await p.evaluate(()=>{
  const i=document.querySelector('input[type="search"], #spSearch, #headSearch');
  return i? (i.id||i.type) : null;
});
console.log('search input:', inputSel);
await p.type('input[type="search"], #spSearch', 'zzzzqqq', {delay:30}).catch(async()=>{
  await p.evaluate(()=>{const i=document.querySelector('input[type="search"]');if(i){i.value='zzzzqqq';i.dispatchEvent(new Event('input',{bubbles:true}));}});
});
await new Promise(r=>setTimeout(r,2000));
const form = await p.evaluate(()=>{
  const f=document.getElementById('nlForm');
  if(!f)return {exists:false, body:document.body.innerText.slice(0,200)};
  const labels=[...f.querySelectorAll('.nl-f span')].map(s=>s.textContent.trim());
  const inputs=[...f.querySelectorAll('input')].map(i=>({type:i.type,required:i.required}));
  return {exists:true, labels, inputs};
});
console.log('form:', JSON.stringify(form));
if(form.exists){
  await p.evaluate(()=>{
    const f=document.getElementById('nlForm');
    const ins=f.querySelectorAll('input');
    ins[0].value='تويوتا'; ins[1].value='كورولا';
    f.querySelector('button[type="submit"]').click();
  });
  await new Promise(r=>setTimeout(r,600));
  const opened = await p.evaluate(()=>window.__opened);
  console.log('wa link:', opened[0] ? decodeURIComponent(opened[0]).slice(0,120) : 'none');
  await p.screenshot({path:'/downloads/screens/site-notlisted-form.png'});
}
console.log('errors:', errs.length, errs.slice(0,2).join('|'));
await b.close();
