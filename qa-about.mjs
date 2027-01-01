import fs from 'node:fs'; import path from 'node:path';
const ROOT=process.cwd();
const mod=await import('./worker/index.js'); const worker=mod.default; const resetKvMemo=mod.resetKvMemo;
const store=new Map();
const KV={async get(k,o){const v=store.get(k);if(v===undefined)return null;if(o==='json'||(o&&o.type==='json')){try{return JSON.parse(v)}catch(e){return null}}return v},
 async put(k,v){store.set(k,String(v));resetKvMemo()},async delete(k){store.delete(k);resetKvMemo()},
 async list(o){const pre=(o&&o.prefix)||'';return{keys:[...store.keys()].filter(k=>k.startsWith(pre)).map(name=>({name})),list_complete:true}}};
const ASSETS={async fetch(req){const u=new URL(typeof req==='string'?req:req.url);let p=decodeURIComponent(u.pathname);if(p==='/')p='/index.html';const f=path.join(ROOT,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return new Response('nf',{status:404});const ext=path.extname(f);const t={'.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.js':'application/javascript','.css':'text/css'};return new Response(fs.readFileSync(f),{status:200,headers:{'content-type':t[ext]||'application/octet-stream'}})}};
const SECRET='s5'; const env={CATALOGUE_KV:KV,ASSETS,SESSION_SECRET:SECRET,SITE_ORIGIN:'https://inshieldprotection.com',GITHUB_TOKEN:'',ADMIN_USER:'admin'};
const UID='u0test';
await KV.put('admin:users',JSON.stringify({version:1,users:[{id:UID,user:'admin',hash:'x',perms:['*'],epoch:0,owner:true}]}));
async function sign(sec,data){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(sec),{name:'HMAC',hash:'SHA-256'},false,['sign']);return Buffer.from(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(data))).toString('base64url')}
const exp=Math.floor(Date.now()/1000)+3600;
const cookie='inshield_admin='+exp+'.'+UID+'.0.'+(await sign(SECRET,'v3.'+exp+'.'+UID+'.0'));
const ctx={waitUntil(){},passThroughOnException(){}};
async function call(url,o={}){const headers=Object.assign({cookie,'cf-connecting-ip':'1.2.3.4','x-inshield':'1'},o.headers||{});const r=await worker.fetch(new Request('https://inshieldprotection.com'+url,{method:o.method||'GET',headers,body:o.body}),env,ctx);const text=await r.text();let json=null;try{json=JSON.parse(text)}catch(e){}return{status:r.status,text,json}}
const out=[];const t=(n,c,x)=>out.push((c?'PASS ':'FAIL ')+n+(x?' — '+x:''));
const r=await call('/api/admin/pages/text?page=about');
const rg=await call('/api/admin/pages/text?page=garage');
t('garage editor blocks', rg.json&&rg.json.ok&&(rg.json.blocks||[]).length>0, 'blocks='+(rg.json&&rg.json.blocks?rg.json.blocks.length:'-')+' err='+(rg.json&&rg.json.error));
const rs=await call('/api/admin/pages/text?page=screens');
t('screens editor blocks', rs.json&&rs.json.ok&&(rs.json.blocks||[]).length>0, 'blocks='+(rs.json&&rs.json.blocks?rs.json.blocks.length:'-')+' err='+(rs.json&&rs.json.error));
const gp=await call('/garage');
t('garage page has data-pg', gp.status===200 && gp.text.includes('data-pg="garage"'));
const sp=await call('/screens');
t('screens page has data-pg', sp.status===200 && sp.text.includes('data-pg="screens"'));
t('about editor returns blocks', r.json&&r.json.ok&&Array.isArray(r.json.blocks)&&r.json.blocks.length>0, 'blocks='+(r.json&&r.json.blocks?r.json.blocks.length:'-')+' err='+(r.json&&r.json.error));
const page=await call('/about');
t('about page renders with data-pg', page.status===200 && page.text.includes('data-pg="about"'), 'status='+page.status);
const blk=(r.json.blocks||[]).find(b=>b&&b.id&&b.kind==='text')||(r.json.blocks||[])[0];
const ops={text:{}}; ops.text[blk.key||blk.id]='نص تجريبي QA_ABOUT';
const sv=await call('/api/admin/pages/text/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({page:'about',ops})});
t('about save op', sv.json&&sv.json.ok, sv.json&&sv.json.error);
const after=await call('/about');
t('about shows edited text', after.text.includes('QA_ABOUT'), 'block='+blk.id);
const list=await call('/api/admin/pages/text?page=privacy');
t('privacy still works', list.json&&list.json.ok&&list.json.blocks.length>0);
const pb=(list.json.blocks||[])[0];
const pops={text:{}}; pops.text[pb.key||pb.id]='نص تجريبي QA_PRIV';
await call('/api/admin/pages/text/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({page:'privacy',ops:pops})});
const pr=await call('/privacy');
t('privacy applies edited text (parity)', pr.text.includes('QA_PRIV'), 'block='+pb.id);
console.log('block sample:', JSON.stringify((r.json.blocks||[])[0]).slice(0,300));
console.log(out.join('\n'));
console.log('\n'+out.filter(x=>x.startsWith('PASS')).length+' passed, '+out.filter(x=>x.startsWith('FAIL')).length+' failed');
