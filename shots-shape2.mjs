import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const r = await fetch(BASE+'/admin',{redirect:'manual'});
const ck = r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')];
const cookie = ck.filter(Boolean).map(c=>c.split(';')[0]).join('; ');
// draft with strong values to see the effect
const save = await (await fetch(BASE+'/api/admin/shape/save',{method:'POST',headers:{cookie,'x-inshield':'1','content-type':'application/json'},body:JSON.stringify({secGap:60,cardRadius:26,cardPad:20,shadow:'strong'})})).json();
console.log('saved', save.ok, JSON.stringify(save.shape));
const mint = await (await fetch(BASE+'/api/admin/preview/mint',{method:'POST',headers:{cookie,'x-inshield':'1','content-type':'application/json'},body:JSON.stringify({part:'zina',path:'/models'})})).json();
const pvUrl = mint.url.replace('https://inshieldprotection.com', BASE);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto(pvUrl,{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,1500));
await p.screenshot({path:'/downloads/screens/site-models-shape-preview.png'});
console.log('page errors:', errs.length);
await b.close();
