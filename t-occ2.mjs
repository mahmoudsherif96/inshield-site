import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const r = await fetch(BASE+'/admin',{redirect:'manual'});
const ck = r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')];
const cookie = ck.filter(Boolean).map(c=>c.split(';')[0]).join('; ');
const api = async (p, body) => (await fetch(BASE+'/api/admin/'+p, body===undefined?{headers:{cookie,'x-inshield':'1'}}:{method:'POST',headers:{cookie,'x-inshield':'1','content-type':'application/json'},body:JSON.stringify(body)})).json();
await api('occasions/save',{items:[{name:'عيد ميلاد المحل',from:'2026-12-25',to:'2027-01-05',on:true,deco:{overlay:'medium',frame:'corners',color:'#c0392b'}}]});
await api('occasions/publish',{});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
for (const w of [1100, 390]) {
  const p=await b.newPage(); await p.setViewport({width:w,height:1200});
  await p.goto(BASE+'/admin',{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r2=>setTimeout(r2,2200));
  await p.evaluate(()=>{const b=document.querySelector('#rooms [data-room="occ"]'); if(b)b.click();});
  await new Promise(r2=>setTimeout(r2,400));
  await p.evaluate(()=>{const b=document.querySelector('#rooms [data-screen="occasions"]'); if(b)b.click();});
  await new Promise(r2=>setTimeout(r2,2000));
  const ov = await p.evaluate(()=>({sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth}));
  console.log('width',w,'overflow:', ov.sw>ov.cw+2 ? ('YES '+ov.sw+'/'+ov.cw) : 'no');
  await p.screenshot({path:'/downloads/screens/panel-occasions-'+w+'.png',fullPage:false});
  await p.close();
}
await b.close();
