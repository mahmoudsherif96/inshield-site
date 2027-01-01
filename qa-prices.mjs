import fs from 'node:fs';
import path from 'node:path';
const ROOT=process.cwd();
const mod=await import('./worker/index.js'); const worker=mod.default; const resetKvMemo=mod.resetKvMemo;
const store=new Map();
const KV={async get(k,o){const v=store.get(k);if(v===undefined)return null;if(o==='json'||(o&&o.type==='json')){try{return JSON.parse(v)}catch(e){return null}}return v},
 async put(k,v){store.set(k,String(v));resetKvMemo()},async delete(k){store.delete(k);resetKvMemo()},
 async list(o){const pre=(o&&o.prefix)||'';return{keys:[...store.keys()].filter(k=>k.startsWith(pre)).map(name=>({name})),list_complete:true}}};
const ASSETS={async fetch(req){const u=new URL(typeof req==='string'?req:req.url);let p=decodeURIComponent(u.pathname);if(p==='/')p='/index.html';const f=path.join(ROOT,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return new Response('nf',{status:404});const ext=path.extname(f);const t={'.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'};return new Response(fs.readFileSync(f),{status:200,headers:{'content-type':t[ext]||'application/octet-stream'}})}};
const SECRET='s3'; const env={CATALOGUE_KV:KV,ASSETS,SESSION_SECRET:SECRET,SITE_ORIGIN:'https://inshieldprotection.com',GITHUB_TOKEN:'',ADMIN_USER:'admin'};
const UID='u0test';
await KV.put('admin:users',JSON.stringify({version:1,users:[{id:UID,user:'admin',hash:'x',perms:['*'],epoch:0,owner:true}]}));
async function sign(sec,data){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(sec),{name:'HMAC',hash:'SHA-256'},false,['sign']);return Buffer.from(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(data))).toString('base64url')}
const exp=Math.floor(Date.now()/1000)+3600;
const cookie='inshield_admin='+exp+'.'+UID+'.0.'+(await sign(SECRET,'v3.'+exp+'.'+UID+'.0'));
const ctx={waitUntil(){},passThroughOnException(){}};
async function call(url,o={}){const headers=Object.assign({cookie,'cf-connecting-ip':'1.2.3.4','x-inshield':'1'},o.headers||{});const r=await worker.fetch(new Request('https://inshieldprotection.com'+url,{method:o.method||'GET',headers,body:o.body}),env,ctx);const text=await r.text();let json=null;try{json=JSON.parse(text)}catch(e){}return{status:r.status,text,json}}
const post=(u,b)=>call(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})});
const out=[];const t=(n,c,x)=>out.push((c?'PASS ':'FAIL ')+n+(x?' — '+x:''));

const cat=JSON.parse(fs.readFileSync('assets/data/catalogue.json','utf8'));
const b=cat.brands[0]; const m=b.models[0];
const handle=m.handle || (m.kits && m.kits[0] && m.kits[0].handle);
const page='/brands/'+b.id+'/'+String(m.id).replace(new RegExp('^'+b.id+'-'),'');
console.log('brand',b.id,'model',m.id,'handle',handle,'page',page);

let r=await post('/api/admin/prices/save',{handle,value:'QA_PRICE_987',show:true});
t('prices/save ok', r.json&&r.json.ok, r.json&&r.json.error);
t('live prices untouched', !(await KV.get('prices:v1')));
t('draft written', !!(await KV.get('prices:draft')));

r=await call('/api/admin/prices');
t('GET prices hasDraft', r.json&&r.json.hasDraft===true);
t('GET prices shows draft value', r.json&&r.json.prices&&r.json.prices[handle]&&r.json.prices[handle].v==='QA_PRICE_987');

const mint=await post('/api/admin/preview/mint',{part:'prices',path:page});
const tok=mint.json&&mint.json.url?new URL(mint.json.url).searchParams.get('pv'):'';
const prev=await call(page+'?pv='+encodeURIComponent(tok));
t('preview shows draft price', prev.text.includes('QA_PRICE_987'), 'status='+prev.status);
const pub=await call(page);
t('public hides draft price', !pub.text.includes('QA_PRICE_987'));

r=await post('/api/admin/prices/publish',{});
t('prices/publish ok', r.json&&r.json.ok, r.json&&r.json.error);
const after=await call(page);
t('price live after publish', after.text.includes('QA_PRICE_987'));
t('draft cleared', !(await KV.get('prices:draft')));

// allOff من المسودة
await post('/api/admin/prices/off',{allOff:true});
t('allOff is draft only', !(await KV.get('prices:v1')).includes('"allOff":true'));
r=await post('/api/admin/prices/publish',{});
const offPub=await call(page);
t('allOff hides price after publish', !offPub.text.includes('QA_PRICE_987'));
console.log(out.join('\n'));
console.log('\n'+out.filter(x=>x.startsWith('PASS')).length+' passed, '+out.filter(x=>x.startsWith('FAIL')).length+' failed');
