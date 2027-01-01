import fs from 'node:fs'; import path from 'node:path';
const ROOT=process.cwd();
const mod=await import('./worker/index.js'); const worker=mod.default; const resetKvMemo=mod.resetKvMemo;
const store=new Map();
const KV={async get(k,o){const v=store.get(k);if(v===undefined)return null;if(o==='json'||(o&&o.type==='json')){try{return JSON.parse(v)}catch(e){return null}}return v},
 async put(k,v){store.set(k,String(v));resetKvMemo()},async delete(k){store.delete(k);resetKvMemo()},
 async list(o){const pre=(o&&o.prefix)||'';return{keys:[...store.keys()].filter(k=>k.startsWith(pre)).map(name=>({name})),list_complete:true}}};
const ASSETS={async fetch(req){const u=new URL(typeof req==='string'?req:req.url);let p=decodeURIComponent(u.pathname);if(p==='/')p='/index.html';const f=path.join(ROOT,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return new Response('nf',{status:404});const ext=path.extname(f);const t={'.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.js':'application/javascript','.css':'text/css'};return new Response(fs.readFileSync(f),{status:200,headers:{'content-type':t[ext]||'application/octet-stream'}})}};
const SECRET='s4'; const env={CATALOGUE_KV:KV,ASSETS,SESSION_SECRET:SECRET,SITE_ORIGIN:'https://inshieldprotection.com',GITHUB_TOKEN:'',ADMIN_USER:'admin'};
const UID='u0test';
await KV.put('admin:users',JSON.stringify({version:1,users:[{id:UID,user:'admin',hash:'x',perms:['*'],epoch:0,owner:true}]}));
async function sign(sec,data){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(sec),{name:'HMAC',hash:'SHA-256'},false,['sign']);return Buffer.from(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(data))).toString('base64url')}
const exp=Math.floor(Date.now()/1000)+3600;
const cookie='inshield_admin='+exp+'.'+UID+'.0.'+(await sign(SECRET,'v3.'+exp+'.'+UID+'.0'));
const ctx={waitUntil(){},passThroughOnException(){}};
async function call(url,o={}){const headers=Object.assign({cookie,'cf-connecting-ip':'1.2.3.4','x-inshield':'1'},o.headers||{});const r=await worker.fetch(new Request('https://inshieldprotection.com'+url,{method:o.method||'GET',headers,body:o.body}),env,ctx);const text=await r.text();let json=null;try{json=JSON.parse(text)}catch(e){}return{status:r.status,text,json}}
const post=(u,b)=>call(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})});
const out=[];const t=(n,c,x)=>out.push((c?'PASS ':'FAIL ')+n+(x?' — '+x:''));
const theme=JSON.parse(fs.readFileSync('assets/data/theme.json','utf8'));
// مسودة ألوان
await KV.put('theme:draft', JSON.stringify({version:1,tokens:Object.assign({},theme.tokens,{'--accent':'#00ff88'}),updatedAt:new Date().toISOString()}));
const m=await post('/api/admin/preview/mint',{part:'zina',path:'/'});
t('mint zina ok', m.json&&m.json.ok, m.json&&m.json.error);
const tok=m.json&&m.json.url?new URL(m.json.url).searchParams.get('pv'):'';
const pv=await call('/?pv='+encodeURIComponent(tok));
t('zina preview renders home', pv.status===200 && pv.text.length>50000, 'status='+pv.status);
const pvUrl='https://inshieldprotection.com/?pv='+encodeURIComponent(tok);
const css=await call('/theme.css',{headers:{referer:pvUrl}});
t('zina preview carries draft accent', css.text.includes('#00ff88')||css.text.includes('0, 255, 136'), css.text.slice(0,60));
const cssPub=await call('/theme.css');
t('public theme not affected', !(cssPub.text.includes('#00ff88')||cssPub.text.includes('0, 255, 136')));
// publish theme through the same endpoint the bar uses
const tp=await post('/api/admin/theme/publish',{});
t('theme/publish ok', tp.json&&tp.json.ok, tp.json&&tp.json.error);
const cssAfter=await call('/theme.css');
t('accent live after publish', cssAfter.text.includes('#00ff88')||cssAfter.text.includes('0, 255, 136'), cssAfter.text.slice(0,60));
console.log(out.join('\n'));
console.log('\n'+out.filter(x=>x.startsWith('PASS')).length+' passed, '+out.filter(x=>x.startsWith('FAIL')).length+' failed');
