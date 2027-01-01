import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const r = await fetch(BASE+'/admin',{redirect:'manual'});
const ck = r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')];
const cookie = ck.filter(Boolean).map(c=>c.split(';')[0]).join('; ');
const api = async (p, body) => (await fetch(BASE+'/api/admin/'+p, body===undefined?{headers:{cookie,'x-inshield':'1'}}:{method:'POST',headers:{cookie,'x-inshield':'1','content-type':'application/json'},body:JSON.stringify(body)})).json();
await api('occasions/save',{items:[{name:'عيد ميلاد المحل',from:'2026-12-25',to:'2027-01-05',on:true,deco:{overlay:'medium',frame:'corners',color:'#c0392b'}}]});
console.log('published', (await api('occasions/publish',{})).ok);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,80)));
await p.goto(BASE+'/',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r2=>setTimeout(r2,2000));
await p.screenshot({path:'/downloads/screens/site-occasion-home.png'});
// make sure links are still clickable through the overlay
const clickable = await p.evaluate(()=>{
  const a=document.querySelector('a[href="/models"]');
  if(!a)return 'no link';
  const r=a.getBoundingClientRect();
  const top=document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
  return top===a || a.contains(top) ? 'clickable' : 'blocked by '+(top?top.tagName+'.'+top.className:'?');
});
console.log('link through overlay:', clickable);
// panel screenshot
const p2=await b.newPage(); await p2.setViewport({width:1100,height:1200});
await p2.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r2=>setTimeout(r2,2200));
await p2.evaluate(()=>{const b=document.querySelector('#rooms [data-room="occ"]'); if(b)b.click();});
await new Promise(r2=>setTimeout(r2,400));
await p2.evaluate(()=>{const b=document.querySelector('#rooms [data-screen="occasions"]'); if(b)b.click();});
await new Promise(r2=>setTimeout(r2,2000));
await p2.screenshot({path:'/downloads/screens/panel-occasions.png',fullPage:true});
console.log('panel rows:', await p2.evaluate(()=>document.querySelectorAll('#occrows input[type="text"]').length));
console.log('errors:', errs.length);
await b.close();
