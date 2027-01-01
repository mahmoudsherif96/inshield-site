const BASE='http://127.0.0.1:8099';
const r = await fetch(BASE+'/admin',{redirect:'manual'});
const ck = r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')];
const cookie = ck.filter(Boolean).map(c=>c.split(';')[0]).join('; ');
const api = async (p, body) => {
  const res = await fetch(BASE+'/api/admin/'+p, body===undefined?{headers:{cookie,'x-inshield':'1'}}:{method:'POST',headers:{cookie,'x-inshield':'1','content-type':'application/json'},body:JSON.stringify(body)});
  return await res.json();
};
const css = async (url, tok) => {
  const u = tok ? url + (url.includes('?')?'&':'?') + 'pv=' + encodeURIComponent(tok) : url;
  return await (await fetch(BASE+u,{headers:{cookie}})).text();
};
let pass=0, fail=0;
const chk=(name,cond,extra)=>{ if(cond){pass++;console.log('PASS',name);} else {fail++;console.log('FAIL',name,extra||'');} };

const base = await css('/theme.css');
chk('baseline theme.css has no shape rules', !base.includes('شكل الموقع'), base.slice(-120));

const g = await api('shape');
chk('shape GET ok', g.ok===true);
chk('shape defaults empty', g.published && g.published.secGap===null && g.published.cardRadius===null && g.published.cardPad===null && g.published.shadow==='auto', JSON.stringify(g.published));

const s1 = await api('shape/save', {secGap:40, cardRadius:20, cardPad:12, shadow:'soft'});
chk('shape save ok', s1.ok===true && s1.shape.secGap===40 && s1.shape.cardRadius===20 && s1.shape.cardPad===12 && s1.shape.shadow==='soft', JSON.stringify(s1));

const live1 = await css('/theme.css');
chk('live theme.css unchanged while draft only', !live1.includes('شكل الموقع'));

const mint = await api('preview/mint', {part:'zina', path:'/'});
chk('zina preview mint ok', mint.ok===true, JSON.stringify(mint));
const tok = mint.ok ? new URL(mint.url).searchParams.get('pv') : '';
const pvCss = await css('/theme.css', tok);
chk('preview theme.css carries shape rules', pvCss.includes('شكل الموقع') && pvCss.includes('margin-top:40px') && pvCss.includes('border-radius:20px') && pvCss.includes('padding:12px') && pvCss.includes('box-shadow'), pvCss.slice(-200));

const cl = await api('shape/save', {secGap:9999, cardRadius:-5, cardPad:'abc', shadow:'hack'});
chk('clamp high', cl.shape.secGap===160, JSON.stringify(cl.shape));
chk('clamp low', cl.shape.cardRadius===0, JSON.stringify(cl.shape));
chk('junk number becomes auto', cl.shape.cardPad===null, JSON.stringify(cl.shape));
chk('junk shadow becomes auto', cl.shape.shadow==='auto', JSON.stringify(cl.shape));

const pub = await api('shape/publish', {});
chk('publish ok', pub.ok===true, JSON.stringify(pub));
const live2 = await css('/theme.css');
chk('live theme.css now carries shape', live2.includes('شكل الموقع') && live2.includes('margin-top:160px'), live2.slice(-160));
const g2 = await api('shape');
chk('draft cleared after publish', g2.hasDraft===false, JSON.stringify(g2));

const disc = await api('shape/discard', {});
chk('discard ok', disc.ok===true);
const reset = await api('shape/save', {secGap:null, cardRadius:null, cardPad:null, shadow:'auto'});
chk('all-auto accepted', reset.ok===true && reset.shape.secGap===null, JSON.stringify(reset.shape));
const pub2 = await api('shape/publish', {});
chk('publish all-auto', pub2.ok===true);
const live3 = await css('/theme.css');
chk('live theme.css back to no shape rules', !live3.includes('شكل الموقع'), live3.slice(-120));
console.log(pass+' passed, '+fail+' failed');
