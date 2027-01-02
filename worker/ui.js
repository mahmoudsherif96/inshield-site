/* Admin UI for the InShield catalogue. Two pages: sign-in and panel.
   Both are plain HTML strings with inline CSS/JS so the worker stays one bundle. */

const BASE_CSS = `
:root{--ink:#050f0a;--panel:#0a1a11;--panel2:#0d2117;--line:rgba(149,203,115,.20);--line2:rgba(149,203,115,.34);
--green:#95CB73;--green-deep:#2fb45a;--txt:#e9f3ec;--muted:#93a89b;--bad:#ff8a7a}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{margin:0;padding:0}
body{background:radial-gradient(120% 90% at 50% -10%,#0d2417 0%,var(--ink) 60%);color:var(--txt);
font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;min-height:100vh;-webkit-text-size-adjust:100%}
a{color:var(--green);text-decoration:none}
.wrap{max-width:960px;margin:0 auto;padding:18px}
.brand{display:flex;align-items:center;gap:10px}
.brand b{font:700 19px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.5px;color:#fff}
.brand i{display:block;font-style:normal;font-size:12px;color:var(--muted);margin-top:4px}
.mark{width:30px;height:30px;border-radius:9px;background:linear-gradient(160deg,var(--green),var(--green-deep));
display:grid;place-items:center;color:#04120b;font-weight:800;font-size:15px}
.card{background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line);border-radius:16px;padding:18px}
h1,h2,h3{margin:0}
h1{font-size:20px}
h2{font-size:16px;margin-bottom:12px}
label{display:block;font-size:13px;color:var(--muted);margin:0 0 6px}
input,select,button,textarea{font:inherit}
input,select{width:100%;padding:11px 12px;border-radius:11px;border:1px solid var(--line);background:#07160e;color:var(--txt)}
input:focus,select:focus{outline:none;border-color:var(--green);box-shadow:0 0 0 3px rgba(149,203,115,.14)}
/* شريط الحجم كان بلون المتصفح الأزرق وسط لوحة خضرا. */
input[type=range]{accent-color:var(--green)}
button{cursor:pointer;border-radius:11px;border:1px solid var(--line2);background:#0e2417;color:var(--txt);padding:11px 16px}
button.primary{background:linear-gradient(160deg,var(--green),var(--green-deep));color:#04120b;border:0;font-weight:700}
button.ghost{background:transparent}
button:disabled{opacity:.5;cursor:default}
.row{display:grid;gap:12px}
.g2{grid-template-columns:1fr 1fr}
.g3{grid-template-columns:1fr 1fr 1fr}
@media(max-width:640px){.g2,.g3{grid-template-columns:1fr}.wrap{padding:12px}}
.muted{color:var(--muted);font-size:13px}
/* مفيش نص أحمر في اللوحة: الأخطاء بلون هادي مقروء، مش أحمر */
.err{color:#c8a24a;font-size:13px;min-height:18px}
.ok{color:var(--green);font-size:13px}
.pill{display:inline-block;font-size:11px;padding:3px 8px;border-radius:999px;border:1px solid var(--line2);color:var(--green)}
`;

/* سكربت الصفحتين بقى ملف لوحده: سياسة الموقع بتمنع السكربت اللي جوه الصفحة،
   واللوحة كانت بتتقفل كلها بسببها. الملفين بيتخدموا من /admin-login.js
   و/admin-panel.js، وسياسة الموقع تفضل ضيقة زي ما هي. */
export const LOGIN_JS = String.raw`var f=document.getElementById('f'),e=document.getElementById('e'),go=document.getElementById('go');
var pw=document.getElementById('p'),eye=document.getElementById('eye');
eye.addEventListener('click',function(){
  var on=pw.type==='password';
  pw.type=on?'text':'password';
  eye.textContent=on?'إخفاء':'إظهار';
  eye.setAttribute('aria-label',on?'إخفاء كلمة المرور':'إظهار كلمة المرور');
});
f.addEventListener('submit',async function(ev){
  ev.preventDefault();e.textContent='';go.disabled=true;
  try{
    var r=await fetch('/api/admin/login',{method:'POST',headers:{'content-type':'application/json','x-inshield':'1'},
      body:JSON.stringify({u:document.getElementById('u').value,p:document.getElementById('p').value.trim()})});
    var j=await r.json();
    if(j.ok){location.replace('/admin');return;}
    e.textContent=j.error||'مش عارف أدخلك';
  }catch(err){e.textContent='الشبكة مش راضية';}
  go.disabled=false;
});`;

export const PANEL_JS = String.raw`var S={state:null,models:[],file:null};
/* زرار «جرّب تاني» في رسايل الحفظ: بيعيد تحميل اللوحة عشان المستخدم يعيد
   العملية من مكانها، من غير أي onclick جوّه الصفحة (سياسة المحتوى بتمنعها). */
document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest?e.target.closest('[data-retry]'):null;
  if(b){e.preventDefault();location.reload();}
},false);
function h(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}

/* صناديق الصور فيها input[type=file] جواها. أي كتابة textContent على الصندوق
   بتمسح الـinput نفسه، فالزر بيفضل شكله شغال وهو ميت ومحدش يقدر يختار صورة.
   الدالة دي بتغيّر النص وترجّع نفس الـinput مكانه، فاللي متوصّل عليه بيفضل متوصّل. */
function setDropHtml(host, html){
  if(!host) return null;
  var inp = host.querySelector('input[type=file]');
  host.innerHTML = html;
  if (inp) host.appendChild(inp);
  return inp;
}
function setDropText(host, text){
  if(!host) return null;
  var inp = host.querySelector('input[type=file]');
  host.textContent = text;
  if (inp) host.appendChild(inp);
  return inp;
}
function toast(m){var t=document.getElementById('toast');t.innerHTML='<div>'+h(m)+'</div>';setTimeout(function(){t.innerHTML='';},3200);}
/* بعد أي حفظ ناجح، البانل بيقرا طازج لمدة دقيقتين: صاحب الموقع لازم يشوف
   اللي حفظه في نفس اللحظة، مش بعد ما الكاش يخلص. */
var FRESH_UNTIL=0;
async function api(p,o){o=o||{};o.headers=Object.assign({'x-inshield':'1'},o.headers||{});
  var isWrite=o&&o.method&&String(o.method).toUpperCase()!=='GET';
  if(!isWrite&&Date.now()<FRESH_UNTIL)o.headers['x-fresh']='1';
  /* مفيش تعليق للأبد: لو المخزن مش متاح (حد قراءات KV خلص، أو الشبكة وقعت)
     الطلب بيقطع بعد ١٢ ثانية، والشاشة بتقول السبب بدل «بقرأ…» للأبد. */
  var ctl=null,tm=null;
  try{ if(typeof AbortController!=='undefined'){ctl=new AbortController();o.signal=ctl.signal;tm=setTimeout(function(){try{ctl.abort();}catch(e){}},12000);} }catch(e){}
  var r;
  try{ r=await fetch('/api/admin/'+p,o); }
  catch(e){
    if(tm)clearTimeout(tm);
    try{ storageBanner('المخزن مش متاح دلوقتي — الطلب ما وصلش. جرّب تاني بعد شوية.'); }catch(e2){}
    throw e;
  }
  if(tm)clearTimeout(tm);
  var j={};try{j=await r.json();}catch(e){}
  if(!j||(!j.ok&&!j.error&&r.status>=500)){
    try{ storageBanner('المخزن مش متاح دلوقتي ('+r.status+'). جرّب تاني بعد شوية.'); }catch(e3){}
  }
  if(r.status===401){location.replace('/admin');throw new Error('401');}
  if(r.status===403&&j.code==='no_perm'){showNoPerm();throw new Error('403');}
  if(r.status===403&&j.code==='must_change'){showForceChange();throw new Error('403');}
  /* شبكة أمان: أي رد فيه فشل كوميت لازم يبان في وشه، حتى لو الشاشة اللي
     استدعته ما بترسمش النتيجة بنفسها. */
  if(isWrite&&j&&j.ok)FRESH_UNTIL=Date.now()+120000;
  if(j&&j.commitError&&!j.__savewarned){j.__savewarned=1;
    saveWarn('التغيير نزل على الموقع بس مش محفوظ. أول ديبلوي جديد هيرجّعه زي ما كان — احفظه من هنا تاني أو قول لنا.');}
  return j;}

function storageBanner(text){
  var old=document.getElementById('storedown');
  if(old)old.remove();
  var bar=document.createElement('div');
  bar.id='storedown';
  bar.setAttribute('role','status');
  bar.style.cssText='margin:12px 0;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,180,60,.45);background:rgba(255,180,60,.12);color:#ffd89b;font-size:14px;line-height:1.7';
  bar.textContent=text||'مش قادر أقرا البيانات دلوقتي، جرّب بعد شوية. الحفظ ممكن ينجح، بس القوايم والنشر مش هيشتغلوا غير لما القراءة ترجع.';
  /* البانر بيفضل لحد ما الصفحة تتحدث — مبيتشالش أول طلب ناجح، عشان ما يختفيش
     وهو لسه فيه حاجة قديمة على الشاشة. */
  var again=document.createElement('button');
  again.type='button';
  again.textContent='جرّب تاني';
  again.style.cssText='margin-inline-start:10px;padding:6px 12px;border-radius:8px;border:1px solid rgba(255,180,60,.55);background:transparent;color:#ffd89b;cursor:pointer;font-size:13px';
  again.addEventListener('click',function(){location.reload();});
  bar.appendChild(again);
  var host=document.querySelector('main')||document.body;
  host.insertBefore(bar, host.firstChild);
}
function clearStorageBanner(){var old=document.getElementById('storedown');if(old)old.remove();}
/* شبكة أمان واحدة لكل الشاشات: لو النت فصل أو السيرفر رد خطأ، البانر بيطلع
   في وش صاحب الموقع على طول — بدل ما كارت يفضل فاضي من غير ما يقول حاجة.
   كان فيه شاشات كتير بتفضل ساكتة خالص لما القراية تفشل، وده اللي مش مسموح. */
(function(){
  if(window.__netGuard)return;window.__netGuard=1;
  var real=window.fetch.bind(window);
  window.fetch=function(){
    var args=arguments;
    var o=args[1];
    return real.apply(null,args).then(function(r){
      try{
        if(r&&r.status>=500)storageBanner('السيرفر مش رادّ دلوقتي ('+r.status+'). اللي على الشاشة ممكن يكون قديم — جرّب تحديث الصفحة.');
        /* فشل الكوميت لازم يبان في وشه مهما كانت الشاشة اللي حفظت — في موديولات
           بتحفظ بنداءاتها الخاصة ومش بتعدّي على api()، فالتحذير كان بيضيع. */
        var isWrite=o&&o.method&&String(o.method).toUpperCase()!=='GET';
        if(r&&r.ok&&isWrite&&(r.headers.get('content-type')||'').indexOf('application/json')>-1){
          r.clone().json().then(function(j){
            if(j&&j.commitError)saveWarn('التغيير نزل على الموقع بس مش محفوظ. أول ديبلوي جديد هيرجّعه زي ما كان — احفظه من هنا تاني أو قول لنا.');
          }).catch(function(){});
        }
      }catch(e){}
      return r;
    },function(err){
      try{storageBanner('النت وقع أو السيرفر مش رادّ. اللي على الشاشة ممكن يكون قديم — جرّب تحديث الصفحة لما النت يرجع.');}catch(e){}
      throw err;
    });
  };
})();

/* لوجو الموقع: رفع صورة، معاينة، ورجوع للأصلي. الملف بيتخدم مكان اللوجو
   الأصلي على نفس مساره، فالهيدر والفوتر وصفحة العربية بياخدوه على طول. */
(function(){
  function el(id){return document.getElementById(id);}
  function say(m){var s=el('logostate');if(s)s.textContent=m||'';}
  function bad(m){var e=el('logoerr');if(e)e.textContent=m||'';}
  function paint(url){
    var p=el('logoprev');if(!p)return;
    p.innerHTML=url?'<img src="'+url+'" alt="" style="max-width:220px;max-height:110px;background:#fff;border-radius:10px;padding:8px">':'<span class="muted">مفيش لوجو مرفوع — الموقع شغال باللوجو الأصلي.</span>';
  }
  async function loadLogo(){
    if(!el('logodrop'))return;
    bad('');say('بقرا…');
    try{
      var r=await fetch('/api/admin/logo',{headers:{'x-inshield':'1'}});var j=await r.json();
      if(!j||!j.ok){say('');bad('مش قادر أقرا اللوجو دلوقتي');return;}
      paint(j.url||'');say(j.logo?'اللوجو المرفوع شغال على الموقع':'');
    }catch(e){say('');bad('مش قادر أقرا اللوجو دلوقتي');}
  }
  document.addEventListener('panel-area',function(e){if(e&&e.detail==='zina')setTimeout(loadLogo,60);},false);
  document.addEventListener('change',async function(ev){
    var inp=ev.target;
    if(!inp||inp.id!=='logofile'||!inp.files||!inp.files[0])return;
    var f=inp.files[0];bad('');say('برفع…');
    try{
      var up=await fetch('/api/admin/upload?dest=brand',{method:'POST',headers:{'content-type':f.type||'application/octet-stream','x-inshield':'1'},body:f});
      var uj=await up.json();
      if(!uj||!uj.ok){say('');bad((uj&&uj.error)||'الرفع فشل');return;}
      var sv=await fetch('/api/admin/logo',{method:'POST',headers:{'content-type':'application/json','x-inshield':'1'},body:JSON.stringify({file:uj.file})});
      var sj=await sv.json();
      if(!sj||!sj.ok){say('');bad((sj&&sj.error)||'مش قادر أحفظ اللوجو');return;}
      paint(sj.url);say('اللوجو اتغير على الموقع ✓');
    }catch(e2){say('');bad('الرفع وقف في النص، جرّب تاني');}
  },false);
  document.addEventListener('click',async function(ev){
    var b=ev.target&&ev.target.closest?ev.target.closest('#logoreset'):null;
    if(!b)return;
    bad('');say('برجع الأصلي…');
    try{
      var r=await fetch('/api/admin/logo/reset',{method:'POST',headers:{'content-type':'application/json','x-inshield':'1'},body:'{}'});
      var j=await r.json();
      if(!j||!j.ok){say('');bad((j&&j.error)||'مش قادر أرجّع اللوجو');return;}
      paint('');say('رجعنا اللوجو الأصلي ✓');
    }catch(e){say('');bad('مش قادر أرجّع اللوجو دلوقتي');}
  },false);
})();
async function load(){
  var s=await api('state');
  if(!s||!s.ok){return null;}
  S.state=s;
  if(s.storageDown)storageBanner();
  document.getElementById('s1').textContent=(s.staticCount+s.liveCount);
  var s1b=document.getElementById('s1b');
  if(s1b){s1b.textContent=(typeof s.platedCount==='number'?'منهم '+s.platedCount+' عليهم رسمة':'');}
  document.getElementById('s2').textContent=s.liveCount;
  /* الرقم ده كان بيعد نشر الكتالوج بس ومكتوب عليه «نشر». بقى بيعد كل نشر:
     موديلات، صور، سابقة أعمال، شرائح، ألوان، خطوط. وتحته آخر نشر اتنشر إيه. */
  var KIND_AR={catalogue:'الموديلات',theme:'الألوان',fonts:'الخطوط',gallery:'سابقة الأعمال',slides:'الشرائح'};
  document.getElementById('s3').textContent=(typeof s.publishCount==='number'?s.publishCount:'—');
  var s3b=document.getElementById('s3b');
  if(s3b){
    var pl=s.publishLast;
    s3b.textContent=pl&&pl.at
      ?('آخر نشر: '+(KIND_AR[pl.kind]||pl.kind)+' · '+new Date(pl.at).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'}))
      :'لسه مفيش نشر من اللوحة';
  }
  var sel=document.getElementById('brand');
  sel.innerHTML='<option value="">— اختار ماركة —</option>'+s.brands.map(function(b){
    return '<option value="'+h(b.id)+'" data-n="'+h(b.name)+'" data-a="'+h(b.ar||b.name)+'">'+h(b.name)+(b.ar&&b.ar!==b.name?' · '+h(b.ar):'')+'</option>';}).join('')
    +'<option value="__new">＋ ماركة جديدة</option>';
  var cu=document.getElementById('cuser'); if(cu) cu.textContent=s.user||'—';
  /* التعديلات اللي على الموقع ومش في الريبو لازم تبان له، مش تفضل مستورة:
     توكن جيتهاب بايظ يعني مفيش كوميت، والتعديل بيفضل شغّال في التخزين. */
  var ov=document.getElementById('ovline');
  if(ov){
    var o=s.overrides||{total:0,unpushed:0,conflicts:[]};
    if(!o.total){ov.textContent='كل حاجة منشورة.';ov.className='muted';}
    else if(o.conflicts&&o.conflicts.length){
      ov.className='err';
      /* تحذير أحمر لازم يقول الحل بالعربي ويفتح الشاشة اللي فيها الحل.
         من غيره هو مجرد خوف من غير خطوة تانية. */
      var nm={gallery:'سابقة الأعمال',slides:'السلايدر',reviews:'التقييمات',featured:'الأكثر مبيعاً',pieces:'قطع الكيت',photos:'صور الداخلية'};
      var ar={gallery:'gallery',slides:'slider',reviews:'reviews',featured:'featured',pieces:'cars',photos:'cars'};
      var first=o.conflicts[0];
      var label=nm[first.field]||first.field;
      /* سطر واحد وزرار واحد. مفيش فقرة شرح في اللوحة. */
      ov.className='muted';
      ov.innerHTML='<span style="display:inline-block;background:#eef4e6;color:#3f5a2a;border-radius:12px;padding:4px 10px;font-size:12px">فيه تعديل مش منشور · '+h(label)+'</span>'
        +' <button class="ghost" id="ovgo" type="button" style="padding:6px 12px">انشر</button>';
      var go=document.getElementById('ovgo');
      if(go)go.addEventListener('click',function(){showArea(ar[first.field]||'gallery');window.scrollTo(0,0);});
    } else if(o.unpushed){
      ov.className='muted';
      ov.innerHTML='<span style="display:inline-block;background:#eef4e6;color:#3f5a2a;border-radius:12px;padding:4px 10px;font-size:12px">'+o.unpushed+' تعديل مش منشور</span>';
    } else {
      ov.className='muted';
      ov.textContent='كل حاجة منشورة.';
    }
  }
  renderDraft(s.draft);
  renderLive(s.live);
  var pb=document.getElementById('pub');
  if(pb)pb.disabled=!s.draftCount;
  return s;
}
function renderDraft(rows){
  var d=document.getElementById('dlist'),n=document.getElementById('dnote');
  if(!rows||!rows.length){d.innerHTML='';n.hidden=false;return;}
  n.hidden=true;
  d.innerHTML=rows.map(function(r){
    return '<div class="draft"><img src="'+h(r.url||'')+'" alt=""><div class="n"><b>'+h(r.ar||r.name)+'</b>'+
      '<span>'+h(r.brandName)+' · '+h(r.name)+' · '+h((r.years||[]).map(function(y){return y.join('-');}).join(', '))+'</span></div>'+
      '<button class="ghost" data-del="'+h(r.id)+'">احذف</button></div>';
  }).join('');
  [].forEach.call(d.querySelectorAll('[data-del]'),function(b){
    b.addEventListener('click',async function(){
      b.disabled=true;
      var j=await api('delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:b.getAttribute('data-del')})});
      if(j.ok){toast('اتشال من المسودة');load();}else{toast(j.error||'مش عارف أشيله');b.disabled=false;}
    });
  });
}
function renderLive(rows){
  var d=document.getElementById('llist'),n=document.getElementById('lnote');
  if(!rows||!rows.length){d.innerHTML='';n.hidden=false;return;}
  n.hidden=true;
  d.innerHTML=rows.map(function(r){
    return '<div class="draft"><img src="'+h(r.url||'')+'" alt=""><div class="n"><b>'+h(r.name)+'</b>'+
      '<span>'+h(r.brandId)+' · '+h(r.handle)+'</span></div>'+
      '<a href="/#/kit/'+encodeURIComponent(r.brandId)+'/'+encodeURIComponent(r.handle)+'" target="_blank" rel="noopener" style="padding:0 8px">افتح</a>'+
      '<button class="ghost" data-unpub="'+h(r.handle)+'">شيله</button></div>';
  }).join('');
  [].forEach.call(d.querySelectorAll('[data-unpub]'),function(b){
    b.addEventListener('click',async function(){
      if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='شيله';}},4000);return;}
      b.disabled=true;
      var j=await api('unpublish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({handle:b.getAttribute('data-unpub')})});
      if(j.ok){toast('اتشال من الموقع');S.models=[];load();loadModels();}else{toast(j.error||'مش عارف أشيله');b.disabled=false;}
    });
  });
}
async function loadModels(){
  if(S.models.length)return;
  var j=await api('models');
  S.models=j.rows||[];
  document.getElementById('mtotal').textContent=S.models.length+' موديل';
  paintModels();
}
function paintModels(){
  var q=document.getElementById('q').value.trim().toLowerCase();
  var rows=S.models.filter(function(r){return !q||(r.brand+' '+r.model+' '+r.brandAr+' '+r.ar).toLowerCase().indexOf(q)>-1;});
  document.getElementById('mtb').innerHTML=rows.slice(0,300).map(function(r){
    return '<tr><td>'+h(r.brand)+'</td><td>'+h(r.model)+(r.admin?' <span class="badge">من اللوحة</span>':'')+'</td><td dir="ltr" class="yr">'+h(r.years)+'</td><td>'+(r.img?'✓':'—')+'</td><td>'+priceCell(r.handle||'')+'</td></tr>';
  }).join('')||'<tr><td colspan="5" class="muted">مفيش نتائج</td></tr>';
  [].forEach.call(document.querySelectorAll('[data-price]'),function(inp){
    inp.addEventListener('change',function(){
      savePrice(inp.getAttribute('data-price'),inp.value);
    });
  });
  [].forEach.call(document.querySelectorAll('[data-priceshow]'),function(c){
    c.addEventListener('change',function(){
      var hd=c.getAttribute('data-priceshow');
      var v=(document.querySelector('[data-price="'+hd+'"]')||{}).value||'';
      savePrice(hd,v,c.checked);
    });
  });
}

document.getElementById('brand').addEventListener('change',function(){
  document.getElementById('newbrand').hidden=this.value!=='__new';
});
var drop=document.getElementById('drop'),fileIn=document.getElementById('file');
drop.addEventListener('click',function(){fileIn.click();});
fileIn.addEventListener('change',async function(){
  var f=fileIn.files&&fileIn.files[0];if(!f)return;
  setDropText(drop,'بجهّز الصورة...');
  try{
    var out=await prep(f);
    S.file=out;
    var url=URL.createObjectURL(out);
    drop.className='drop has';
    setDropHtml(drop,'<img src="'+url+'" alt=""><span>'+h(f.name)+' · '+Math.round(out.size/1024)+' ك.ب — دوس تغيّرها</span>');
  }catch(e){drop.className='drop';setDropText(drop,'الصورة مش مقروءة، جرّب غيرها');S.file=null;}
});
async function prep(f){
  if(f.type==='image/svg+xml')return f;
  var bmp=await createImageBitmap(f);
  var maxW=1600,sc=Math.min(1,maxW/bmp.width);
  var w=Math.round(bmp.width*sc),ht=Math.round(bmp.height*sc);
  var c=document.createElement('canvas');c.width=w;c.height=ht;
  c.getContext('2d').drawImage(bmp,0,0,w,ht);
  var blob=await new Promise(function(res){c.toBlob(res,'image/webp',0.92);});
  return blob||f;
}
document.getElementById('add').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('ae'),btn=document.getElementById('addbtn');
  e.textContent='';
  var sel=document.getElementById('brand');
  var isNew=sel.value==='__new';
  var brandId=isNew?'':sel.value;
  var brandName=isNew?document.getElementById('bn').value.trim():(sel.options[sel.selectedIndex]?sel.options[sel.selectedIndex].getAttribute('data-n'):'');
  var brandAr=isNew?document.getElementById('ba').value.trim():(sel.options[sel.selectedIndex]?sel.options[sel.selectedIndex].getAttribute('data-a'):'');
  var body={brandId:brandId,brandName:brandName,brandAr:brandAr,
    name:document.getElementById('model').value.trim(),ar:document.getElementById('ar').value.trim(),trims:(document.getElementById('trims')||{}).value||'',
    yearFrom:document.getElementById('yf').value,yearTo:document.getElementById('yt').value};
  if(!body.name||!body.ar||!body.brandName){e.textContent='لازم الماركة واسم الموديل والعنوان';return;}
  if(!S.file){e.textContent='لازم ترفع رسمة الكيت';return;}
  btn.disabled=true;e.textContent='';
  try{
    var up=await fetch('/api/admin/upload',{method:'POST',headers:{'content-type':S.file.type||'application/octet-stream','x-inshield':'1'},body:S.file});
    var uj=await up.json();
    if(!uj.ok){e.textContent=uj.error||'الرفع فشل';btn.disabled=false;return;}
    body.file=uj.file;
    var j=await api('models',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    if(!j.ok){e.textContent=j.error||'مش عارف أضيفه';btn.disabled=false;return;}
    toast('اتضاف للمسودة — اضغط «انشر على الموقع»');
    document.getElementById('add').reset();
    document.getElementById('newbrand').hidden=true;
    S.file=null;
    bindFile();
    S.models=[];load();loadModels();
  }catch(err){e.textContent='حصلت مشكلة في الشبكة';}
  btn.disabled=false;
});
function bindFile(){
  var d=document.getElementById('drop'),f=document.getElementById('file');
  d.addEventListener('click',function(){f.click();});
  f.addEventListener('change',async function(){
    var x=f.files&&f.files[0];if(!x)return;
    d.textContent='بجهّز الصورة...';
    try{var out=await prep(x);S.file=out;var url=URL.createObjectURL(out);
      d.className='drop has';setDropHtml(d,'<img src="'+url+'" alt=""><span>'+h(x.name)+' · '+Math.round(out.size/1024)+' ك.ب — دوس تغيّرها</span>');
    }catch(e){d.className='drop';setDropText(d,'الصورة مش مقروءة، جرّب غيرها');S.file=null;}
  });
}
document.getElementById('pub').addEventListener('click',async function(){
  var b=this,note=document.getElementById('pubbusy');
  b.disabled=true;note.textContent='بنشر...';
  var j=await api('publish',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  note.textContent='';
  if(!j.ok){toast(j.error||'النشر فشل');b.disabled=false;return;}
  var out=document.getElementById('pubout');
  out.className='pub on';
  out.innerHTML=pubOk(j,'اتحفظ في الريبو واتنشر. اضغط على الموديل تشوف كارتة لايف:','اتنشر على الموقع. اضغط على الموديل تشوف كارتة لايف:')+
    (j.links||[]).map(function(l){return '<a href="'+h(l.url)+'" target="_blank" rel="noopener">افتح كارت '+h(l.ar||l.name)+' ←</a>';}).join('<br>')+
    (j.commit&&j.commit.url?'<p style="margin:8px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · الكارت بيظهر لكل الناس بعد ما الديبلوي يخلص (حوالي دقيقة)</p>';
  S.models=[];load();loadModels();
  b.disabled=true;
});
document.getElementById('unf').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('une'),b=document.getElementById('unbtn');
  e.textContent='';b.disabled=true;
  var j=await api('username',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
    user:document.getElementById('un').value,
    current:document.getElementById('unc').value
  })});
  if(j.ok){
    toast('اتغير اسم المستخدم. أي جهاز تاني اتعمله خروج.');
    document.getElementById('unf').reset();
    load();
  } else { e.textContent=j.error||'مش عارف أغيّره'; }
  b.disabled=false;
});
document.getElementById('pwf').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('pwe'),b=document.getElementById('pwbtn');
  e.textContent='';b.disabled=true;
  var j=await api('password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
    current:document.getElementById('pwc').value,
    next:document.getElementById('pwn').value,
    again:document.getElementById('pwn2').value
  })});
  if(j.ok){
    e.textContent='';
    toast('اتغيرت. أي جهاز تاني اتعمله خروج.');
    document.getElementById('pwf').reset();
    /* لو ده كان تغيير الباسورد المؤقتة، الشاشة كانت مقفولة: نعيد التحميل
       عشان كل الأقسام ترجع تظهر من غير ما يحتاج يعمل حاجة تانية. */
    var mc=document.getElementById('mcbanner');
    if(mc&&!mc.hidden){ location.reload(); return; }
  } else { e.textContent=j.error||'مش عارف أغيّرها'; }
  b.disabled=false;
});
/* ---- ألوان الموقع ----
   T.local هي اللي في الشاشة. T.effective هي اللي الموقع شايفها دلوقتي.
   الحفظ بيروح للمسودة في KV، والنشر هو اللي بيكتب في الريبو. */
var T={groups:[],defaults:null,effective:null,local:null};
var T_HEX=/^#[0-9a-f]{6}$/;
function tDirty(){
  if(!T.local||!T.effective)return false;
  var k=Object.keys(T.local);
  for(var i=0;i<k.length;i++){if(T.local[k[i]]!==T.effective[k[i]])return true;}
  return false;
}
function tState(){
  var el=document.getElementById('tstate');if(!el)return;
  var d=tDirty();
  el.className='tstate'+(d?' dirty':'');
  el.textContent=d?'فيه تغييرات لسه ما نزلتش على الموقع':'الألوان اللي على الموقع هي اللي شايفها';
}
function tLum(hex){
  var n=parseInt(String(hex).slice(1),16);
  var r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255;
  function f(c){return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4);}
  return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);
}
function tRatio(a,b){
  if(!T_HEX.test(String(a||''))||!T_HEX.test(String(b||'')))return null;
  var la=tLum(a),lb=tLum(b),hi=Math.max(la,lb),lo=Math.min(la,lb);
  return (hi+0.05)/(lo+0.05);
}
function tContrast(){
  var host=document.getElementById('tcontrast');if(!host||!T.pairs)return;
  var rows=T.pairs.map(function(p){
    var r=tRatio(T.local[p.fg],T.local[p.bg]);
    if(r===null)return '';
    var bad=r<4.5;
    return '<div class="row2"><span>'+h(p.label)+'</span><span class="r '+(bad?'warn':'ok')+'">'+r.toFixed(1)+':1 '+(bad?'· صعب يتقرأ':'· تمام')+'</span></div>';
  }).join('');
  host.innerHTML='<h3>التباين</h3>'+rows+'<div class="note">النسبة دي بتتحسب من الألوان اللي في الشاشة دلوقتي، على الخلفية اللي الكلام ده بيقعد عليها فعلاً. 4.5:1 هو الحد اللي النص العادي بيتقرأ عنده كويس؛ تحت كده النص بيتعب العين على الموبايل وفي الشمس. ده تنبيه مش منع — القرار قرارك.</div>';
}
function tPrev(){
  var p=document.getElementById('tprev');if(!p||!T.local)return;
  var card=p.querySelector('.pcard'),b=card.querySelector('b'),t=card.querySelector('p');
  var chip=card.querySelector('.pchip'),link=card.querySelector('.plink'),meta=p.querySelector('.pmeta');
  p.style.background=T.local['--bg'];p.style.borderColor=T.local['--line-2'];
  card.style.background=T.local['--panel'];card.style.borderColor=T.local['--line'];
  b.style.color=T.local['--text'];t.style.color=T.local['--muted'];meta.style.color=T.local['--muted'];
  chip.style.background=T.local['--accent'];chip.style.color=T.local['--text'];
  link.style.color=T.local['--green-deep'];
}
function tSet(token,val){
  T.local[token]=val;
  var cell=document.querySelector('[data-tok="'+token+'"]');
  if(cell){cell.querySelector('input[type=color]').value=val;cell.querySelector('input.hex').value=val;}
  tPrev();tState();tContrast();
}
function tBind(scope,token){
  var cell=scope.querySelector('[data-tok="'+token+'"]');
  var col=cell.querySelector('input[type=color]'),hex=cell.querySelector('input.hex');
  col.addEventListener('input',function(){tSet(token,col.value);});
  hex.addEventListener('change',function(){
    var v=String(hex.value||'').trim().toLowerCase();
    if(v&&v.charAt(0)!=='#')v='#'+v;
    if(!T_HEX.test(v)){toast('اللون لازم ٦ خانات زي #2fb45a');hex.value=T.local[token];return;}
    tSet(token,v);
  });
}
function tPaint(){
  var host=document.getElementById('tgroups');
  host.innerHTML='';
  T.groups.forEach(function(g){
    if(g.rows){
      var wrap=document.createElement('div');
      wrap.innerHTML='<div class="themegrid">'+g.tokens.filter(function(t){return !t.hidden;}).map(function(t){
        return '<div class="themerow" data-tok="'+h(t.token)+'">'+
          '<input type="color" value="'+h(T.local[t.token]||'#000000')+'" aria-label="'+h(t.label)+'">'+
          '<div class="lbl">'+h(t.label)+'<small>'+h(t.token)+'</small></div>'+
          '<input class="hex" dir="ltr" spellcheck="false" autocapitalize="none" value="'+h(T.local[t.token]||'')+'">'+
          '</div>';
      }).join('')+'</div>';
      var grid=wrap.firstChild;
      host.appendChild(grid);
      g.tokens.filter(function(t){return !t.hidden;}).forEach(function(t){tBind(grid,t.token);});
      // التباين بيقعد جنب صفوف الكلام نفسها، مش في آخر الصفحة
      var cbox=document.getElementById('tcontrast');
      if(cbox)host.appendChild(cbox);
    }else{
      var box=document.createElement('div');
      box.className='tgroup';
      var list=g.tokens.map(function(t){return typeof t==='string'?{token:t,label:''}:t;});
      box.innerHTML='<h3>'+h(g.label)+' <span class="cnt">'+list.length+'</span></h3>'+
        '<div class="tsw">'+list.map(function(it){
          return '<div class="cell" data-tok="'+h(it.token)+'">'+
            '<span class="lb">'+h(it.label||'')+'</span>'+
            '<input type="color" value="'+h(T.local[it.token]||'#000000')+'" aria-label="'+h(it.label||it.token)+'">'+
            '<input class="hex" dir="ltr" spellcheck="false" autocapitalize="none" value="'+h(T.local[it.token]||'')+'">'+
            '</div>';
        }).join('')+'</div>';
      host.appendChild(box);
      list.forEach(function(it){tBind(box,it.token);});
    }
  });
  tPrev();tState();tContrast();
}
async function loadTheme(){
  var e=document.getElementById('terr');
  var j=await api('theme');
  if(!j.ok){e.textContent=j.error||'مش عارف أقرا الألوان';return;}
  T.groups=j.groups||[];T.pairs=j.pairs||[];T.defaults=j.defaults;T.effective=j.effective;
  T.local=Object.assign({},j.draft||j.effective||j.defaults||{});
  document.getElementById('tpublish').disabled=!j.canPublish;
  tPaint();
}
document.getElementById('tsave').addEventListener('click',async function(){
  var b=this,e=document.getElementById('terr');e.textContent='';b.disabled=true;
  var j=await api('theme',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tokens:T.local})});
  b.disabled=false;
  if(!j.ok){e.textContent=j.error||'مش عارف أحفظ';return;}
  toast('اتحفظت في المسودة — الموقع لسه زي ما هو لحد ما تنشر');
  tState();
});
document.getElementById('treset').addEventListener('click',async function(){
  var b=this,e=document.getElementById('terr');e.textContent='';b.disabled=true;
  var j=await api('theme/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  b.disabled=false;
  if(!j.ok){e.textContent=j.error||'مش عارف أرجّعها';return;}
  T.local=Object.assign({},j.tokens);
  toast('رجعت لألوان الموقع الأصلية — لسه في المسودة، انشر لو عايز تثبتها');
  tPaint();
});
document.getElementById('tdiscard').addEventListener('click',async function(){
  await api('theme/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  T.local=Object.assign({},T.effective);
  toast('اتمسحت تعديلاتك، رجعنا للي على الموقع');
  tPaint();
});
document.getElementById('tpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('terr');e.textContent='';
  b.disabled=true;tState();
  var j=await api('theme/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tokens:T.local})});
  if(!j.ok){e.textContent=j.error||'النشر فشل';b.disabled=false;return;}
  var out=document.getElementById('tpubout');
  out.className='pub on';
  out.innerHTML=pubOk(j,'الألوان اتحفظت في الريبو واتنشرت.','الألوان اتنشرت على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · الألوان بتبان لكل الناس بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
  T.effective=Object.assign({},j.tokens);
  tState();
  b.disabled=false;
});

/* ---- السيارات الأكثر فتحاً ---- */
var VW={days:7};
async function loadViews(days){
  VW.days=days;
  document.getElementById('vw7').className=days===7?'primary':'ghost';
  document.getElementById('vw30').className=days===30?'primary':'ghost';
  var tb=document.getElementById('vwtb'),note=document.getElementById('vwnote'),tot=document.getElementById('vwtotal');
  tb.innerHTML='<tr><td colspan="3" class="muted">بقرا…</td></tr>';
  var j=await api('views?days='+days);
  if(!j.ok){tb.innerHTML='<tr><td colspan="3" class="muted">'+h(j.error||'مش عارف أقرا العدّاد')+'</td></tr>';tot.textContent='';return;}
  tot.textContent=(j.total||0)+' فتحة في الفترة';
  if(!j.rows||!j.rows.length){
    tb.innerHTML='<tr><td colspan="3" class="muted">مفيش ولا فتحة متسجلة في الفترة دي.</td></tr>';
  }else{
    tb.innerHTML=j.rows.map(function(r,i){
      return '<tr><td dir="ltr">'+(i+1)+'</td><td>'+h(r.label)+(r.known?'':' <span class="badge">مش في الكتالوج</span>')+'</td><td dir="ltr">'+r.n+'</td></tr>';
    }).join('');
  }
  var line='من '+j.since+' لحد النهاردة. اليوم هنا بيتحسب بتوقيت UTC، يعني بيقفل الساعة ٢ أو ٣ الفجر بتوقيت القاهرة — فلو حد فتح عربية الساعة ١ بعد نص الليل عندك، بتتحسب على اليوم اللي قبله. والفتحة بتتحسب من جديد مع كل تحديث للصفحة: لو نفس الشخص عمل ريفريش خمس مرات، الرقم بيزيد خمسة.';
  if(j.last){
    var d=new Date(j.last);
    var hh=('0'+d.getUTCHours()).slice(-2)+':'+('0'+d.getUTCMinutes()).slice(-2);
    line+=' آخر فتحة اتسجلت: '+d.toISOString().slice(0,10)+' الساعة '+hh+' UTC.';
  }else{
    line+=' مفيش ولا فتحة اتسجلت في الفترة دي.';
  }
  note.textContent=line;
}

/* ---- أرقام كلاودفلير (Web Analytics) ---- */
function analyticsList(title, rows, empty){
  var list=(rows||[]).filter(function(r){ return r && r.n; });
  var body = list.length
    ? '<div class="tbox" style="margin-top:6px"><table><tbody>'
      + list.map(function(r){ return '<tr><td>'+(r.k?h(r.k):'<span class="muted">مفيش مُحيل</span>')+'</td><td dir="ltr" style="text-align:left">'+fmt(r.n)+'</td></tr>'; }).join('')
      + '</tbody></table></div>'
    : '<p class="muted" style="margin:6px 0 0">'+h(empty)+'</p>';
  return '<h3 style="margin:16px 0 0;font-size:15px">'+h(title)+'</h3>'+body;
}

/* ---- الحد اليومي: الموقع هيقف ولا لأ، وإحنا فين من الحد ---- */
function fmt(n){ return (n||0).toLocaleString('en-US'); }
async function loadQuota(){
  var box=document.getElementById('qbody');
  if(!box) return;
  box.innerHTML='<p class="muted">بقرا…</p>';
  var j=await api('quota');
  /* أرقام كلاودفلير نفسها: بتيجي من البيكون. لو وقعت، الكارت بيقول كده
     وبيستخدم عدّادنا كخط تاني — مش بيعرض صفر ولا رقم قديم على إنه حالي. */
  var aToday=null, aWeek=null;
  try { aToday=await api('analytics?days=1'); } catch(e) { aToday=null; }
  try { aWeek=await api('analytics?days=7'); } catch(e) { aWeek=null; }
  if(!j||!j.ok){ box.innerHTML='<p class="muted">'+h((j&&j.error)||'مش عارف أقرا الاستهلاك دلوقتي')+'</p>'; return; }
  var lim=j.limits||{}, pv=j.perView||{}, u=j.usage||{};
  var cap=function(k){ return (lim[k]&&lim[k].day)||0; };
  var todayOk=j.todayKnown!==false;
  var opens=j.opens||0, taps=j.taps||0;
  var y=j.yesterday||{}, w=j.week||{}, a=j.allTime||{};
  var rate=opens>0? (taps/opens*100) : 0;
  var src=j.sources||{};
  var srcTotal=(src.facebook||0)+(src.google||0)+(src.ads||0)+(src.whatsapp||0);
  var srcRow=function(label,n,note){
    var pct=srcTotal>0?(n/srcTotal*100):0;
    return '<tr><td>'+h(label)+(note?' <span class="muted" style="font-size:11px">'+h(note)+'</span>':'')+'</td>'
      +'<td dir="ltr" style="white-space:nowrap;text-align:left">'+fmt(n)
      +(srcTotal>0?' <span class="muted">('+pct.toFixed(0)+'%)</span>':'')+'</td></tr>';
  };
  var list=function(rows,unit,empty){
    if(!rows||!rows.length) return '<p class="muted" style="margin:6px 0 0">'+h(empty)+'</p>';
    return '<div class="tbox" style="margin-top:6px"><table><thead><tr><th>#</th><th>العربية</th><th>'+h(unit)+'</th></tr></thead><tbody>'
      +rows.map(function(r,i){ return '<tr><td class="muted">'+(i+1)+'</td><td>'+h(r.label||'—')+'</td><td dir="ltr">'+fmt(r.n||0)+'</td></tr>'; }).join('')
      +'</tbody></table></div>';
  };
  var head=function(label,used,c){
    var pct=c? Math.min(100,used/c*100):0;
    var left=c? Math.max(0,c-used):0;
    return '<div style="margin:12px 0 0">'
      +'<div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline">'
      +'<span>'+h(label)+'</span><span class="muted" dir="ltr">'+fmt(used)+' / '+fmt(c)+' — '+pct.toFixed(1)+'%</span></div>'
      +'<div style="height:10px;border-radius:6px;background:rgba(255,255,255,.10);overflow:hidden;margin-top:4px">'
      +'<div style="height:100%;width:'+Math.max(1,pct).toFixed(2)+'%;background:'+(pct>=80?'#e0533d':pct>=50?'#e0a53d':'#95cb73')+'"></div></div>'
      +'<p class="muted" style="margin:4px 0 0">فاضل '+fmt(left)+'</p>'
      +'</div>';
  };
  var lastTxt='—';
  try {
    if(j.last){
      var d=new Date(j.last);
      lastTxt=d.toLocaleString('ar-EG',{timeZone:'Africa/Cairo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    }
  } catch(e){}
  var stat=function(label,val){
    return '<div style="flex:1 1 40%;min-width:120px;background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:10px;padding:8px 10px">'
      +'<div class="muted" style="font-size:12px">'+h(label)+'</div>'
      +'<div style="font-size:18px;font-weight:700" dir="ltr">'+fmt(val)+'</div></div>';
  };
  var hosts=(src.hosts||[]).slice(0,5).map(function(x){ return h(x.host)+' ('+fmt(x.n)+')'; }).join(' · ');
  /* الحد اللي بيوقف الموقع فعلاً هو طلبات الوركر: ١٠٠٬٠٠٠ في اليوم على الخطة
     المجانية. بعد ما الصفحات بقت جاهزة، الزيارة بقت طلب وكرر واحد والصور
     بتتخدم من كاش كلاودفلير — فحساب الحد على قرايات التخزين بقى رقم مش حقيقي. */
  var workerCap=cap('worker_requests');
  var todayPV=(aToday&&aToday.ok&&typeof aToday.pageViews==='number')?aToday.pageViews:null;
  var usedToday=(todayPV!=null)?todayPV:opens;
  var viewsLeft=Math.max(0,workerCap-usedToday);
  var analyticsBlock = function(){
    var a = (aToday && aToday.ok) ? aToday : null;
    var w = (aWeek && aWeek.ok) ? aWeek : null;
    var head = '<h3 style="margin:20px 0 0;font-size:15px">أرقام كلاودفلير (Web Analytics)</h3>';
    if(!a){
      return head
        +'<p style="margin:6px 0 0;color:#e0a53d">التحليلات مش راجية ترد دلوقتي'
        +(aToday && aToday.error ? ' ('+h(aToday.error)+')' : '')
        +' — الأرقام اللي تحت من عدّادنا إحنا، مش من كلاودفلير.</p>';
    }
    var line = '<p style="margin:6px 0 0">زيارات النهاردة: <b dir="ltr">'+fmt(a.visits||0)+'</b>'
      +' &nbsp;·&nbsp; صفحات اتفتحت: <b dir="ltr">'+fmt(a.pageViews||0)+'</b>'
      +(w ? ' &nbsp;·&nbsp; آخر ٧ أيام: <b dir="ltr">'+fmt(w.visits||0)+'</b> زيارة و<b dir="ltr">'+fmt(w.pageViews||0)+'</b> صفحة' : '')
      +'</p>'
      +'<p class="muted" style="margin:4px 0 0">دي من البيكون بتاع كلاودفلير: متصفحات حقيقية بس والبوتس مستبعدة. اللي بيمنع البيكون مش بيتحسب هنا — والعدّاد بتاعنا تحت بيمسكه.</p>';
    return head + line
      +analyticsList('جه منين (المصادر)', a.referers, 'مفيش مصادر متسجلة النهاردة لسه.')
      +analyticsList('أكتر الصفحات', a.paths, 'مفيش صفحات متسجلة النهاردة لسه.')
      +analyticsList('الدول', a.countries, 'لسه مفيش دول.')
      +analyticsList('الأجهزة', a.devices, 'لسه مفيش أجهزة.')
      +analyticsList('المتصفحات', a.browsers, 'لسه مفيش متصفحات.')
      +vitalsBlock(a)
      +'<p class="muted" style="margin:6px 0 0">آخر قراءة من كلاودفلير: <bdi dir="ltr">'+h((a.asOf||'').slice(11,16))+'</bdi> UTC، وبتتأخر دقيقتين–خمسة عن اللحظة.</p>';
  };
  var vitalsBlock = function(a){
    var v = a && a.vitals;
    /* كلاودفلير بترجع الميلي ثانية ميكرو (768000 = 768ms)، و-1 معناها مفيش قياس. */
    var ms = function(x){
      if(x==null || x<0) return '—';
      var v = x>5000 ? x/1000 : x;
      return (Math.round(v)+' ms');
    };
    var tr = function(label,val){ return '<tr><td>'+h(label)+'</td><td dir="ltr" style="text-align:left">'+h(String(val))+'</td></tr>'; };
    var head = '<h3 style="margin:16px 0 0;font-size:15px">السرعة والـWeb Vitals</h3>';
    if(!v || !(v.samples>0)){
      return head + '<p class="muted" style="margin:6px 0 0">لسه مفيش قياسات سرعة متسجلة من كلاودفلير في الفترة دي — ببتدي تظهر أول ما يبقى فيه زيارات كفاية من متصفحات حقيقية.</p>';
    }
    return head
      +'<div class="tbox" style="margin-top:6px"><table><tbody>'
      +tr('أول رسم للمحتوى الأساسي (LCP)', ms(v.lcp))
      +tr('تأخير التفاعل (INP)', ms(v.inp))
      +tr('انزياح التصميم (CLS)', v.cls==null ? '—' : (Math.round(v.cls*1000)/1000))
      +tr('وقت تحميل الصفحة كامل', v.load==null ? 'مش في الداتا دي' : ms(v.load))
      +'</tbody></table></div>'
      +'<p class="muted" style="margin:6px 0 0">الأرقام دي P75 — يعني ٧٥٪ من الزيارات كانت أسرع — على '+fmt(v.samples||0)+' قياس.</p>';
  };

  box.innerHTML=
     '<div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap">'
      +'<div><div class="muted" style="font-size:13px">فاضل لك النهاردة</div>'
      +'<div style="display:flex;align-items:baseline;gap:10px"><div style="font-size:44px;font-weight:800;line-height:1.05" dir="ltr">'+fmt(viewsLeft)+'</div>'
          +'<div class="muted" style="font-size:13px">فتحة صفحة</div></div>'
      +'</div>'
      +'<div class="muted">من حد '+fmt(workerCap)+' طلب وكرر في اليوم (الخطة المجانية) — استخدمت <bdi dir="ltr">'+fmt(usedToday)+'</bdi> ('+(workerCap>0?(usedToday/workerCap*100):0).toFixed(1)+'%)'
      +'<br>محسوب على طلبات الوركر: كل صفحة جاهزة بتاخد طلب واحد، والصور والملفات بتتخدم من كاش كلاودفلير ومش بتتحسب'
      +(todayPV!=null?' — والعدد ده عدد الصفحات المفتوحة النهاردة من كلاودفلير.':' — والعدد ده من عدّادنا لأن تحليلات كلاودفلير مش راجية دلوقتي.')+'</div>'
     +'</div>'
     +'<p class="muted" style="margin:4px 0 0">النقرة أقرب حاجة للطلب اللي الموقع يقدر يشوفها: الطلب نفسه بيتم على واتساب عندك، والموقع مش بيعرف حصل طلب ولا لأ.</p>'
     +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'
      +'<div style="flex:1 1 40%;min-width:120px;background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:10px;padding:8px 10px">'
        +'<div class="muted" style="font-size:12px">فتحات النهاردة</div>'
        +'<div style="font-size:18px;font-weight:700" dir="ltr">'+(todayOk?fmt(opens):'—')+'</div></div>'
      +stat('نقرات واتساب النهاردة',taps)+stat('امبارح',y.opens||0)+stat('آخر '+fmt(w.days||7)+' يوم',w.opens||0)+stat('من أول ما العدّاد اشتغل',a.opens||0)
     +'</div>'
     +'<p class="muted" style="margin:6px 0 0">دي فتحات صفحات مش زوار: نفس الشخص لو فتح الصفحة خمس مرات بتتحسب خمسة. مفيش كوكيز ولا IP ولا أي حاجة عن الشخص بتتخزن.</p>'
     +analyticsBlock()
     +'<h3 style="margin:18px 0 0;font-size:15px">أكتر ١٠ عربيات بتتفتح</h3>'
     +list(j.topOpens,'مرات الفتح','مفيش فتحات في آخر أسبوع.')
     +'<h3 style="margin:18px 0 0;font-size:15px">أكتر ١٠ عربيات بتاخد نقرة واتساب</h3>'
     +list(j.topTaps,'نقرات','مفيش نقرات واتساب في آخر أسبوع.')
     +'<h3 style="margin:18px 0 0;font-size:15px">فاضل كام في الحد اليومي</h3>'
     +'<p class="muted" style="margin:6px 0 0">اللي بيوقف الموقع مش حاجة واحدة: طلبات الوركر ١٠٠٬٠٠٠ في اليوم، وقرايات المخزن ١٠٠٬٠٠٠، وكتاباته ١٬٠٠٠. البانل بيوقف لما أي واحد فيهم يخلص — والقرايات كانت هي اللي خلصت.</p>'
     +head('طلبات الوركر',usedToday,workerCap)
     +head('قرايات المخزن النهاردة',u.kv_read||0,cap('kv_reads'))
     +head('كتابات المخزن النهاردة',u.kv_write||0,cap('kv_writes'))
     +'<p class="muted" style="margin:10px 0 0">قرايات وكتابات المخزن دي عدّادنا إحنا (الكود بيعدّ اللي بيطلبه من التخزين)، مش فاتورة كلاودفلير: ممكن تطلع أعلى من الحقيقة، ومستحيل أقل — خُدها كحد أقصى واتجاه. طلبات العدّاد (Durable Object) لسه مش معروضة.</p>'
     +'<p class="muted" style="margin:10px 0 0">الرقم ده قياس بتاعنا إحنا مش فاتورة كلاودفلير: إحنا بنعدّ اللي الكود بيطلبه، وكلاودفلير بتحسب اللي بتتنفذه. ممكن رقمنا يطلع أعلى من الحقيقة، ومستحيل أقل — فخُده كحد أقصى واتجاه، مش كفاتورة.</p>'
     +'<p class="muted" style="margin:10px 0 0">آخر تحديث للأرقام: <bdi dir="ltr">'+h(lastTxt)+'</bdi> (بتوقيت القاهرة). الكارت بيقرا من العدّاد كل ما تفتحه، فلو الرقم قديم يبقى مفيش زيارات جديدة من الوقت ده.</p>';
}
document.getElementById('vw7').addEventListener('click',function(){loadViews(7);});
document.getElementById('vw30').addEventListener('click',function(){loadViews(30);});

document.getElementById('q').addEventListener('input',paintModels);
document.getElementById('out').addEventListener('click',async function(){
  await api('logout',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  location.replace('/admin');
});
/* ---- السلايدر ---- */
var SL={list:[],shipped:[],kinds:[],max:8,edit:null,imgM:'',imgD:'',wM:0,hM:0,wD:0,hD:0,crop:null};
async function loadSlides(){
  var j=await api('slides');
  if(!j||!j.ok)return;
  SL.kinds=j.kinds||[];
  SL.max=j.max||8;
  SL.shipped=j.shipped||[];
  SL.list=(j.draft||j.shipped||[]).map(function(x){return Object.assign({},x);});
  var sel=document.getElementById('skind');
  if(sel&&!sel.options.length){
    sel.innerHTML=SL.kinds.map(function(k){return '<option value="'+h(k.id)+'">'+h(k.ar)+'</option>';}).join('');
  }
  paintSlides(j);
}
function slideKindAr(id){for(var i=0;i<SL.kinds.length;i++)if(SL.kinds[i].id===id)return SL.kinds[i].ar;return id;}
function paintSlides(j){
  var d=document.getElementById('slist');
  if(!d)return;
  d.innerHTML=SL.list.map(function(x,i){
    return '<div class="srow" data-i="'+i+'">'+
      '<img src="'+h(x.img)+'" alt="">'+
      '<div class="sn"><b>'+h(x.arH)+'</b><span>'+h(slideKindAr(x.kind))+' · '+h(x.href)+'</span></div>'+
      '<div class="sb">'+
        '<button class="ghost" data-up="'+i+'"'+(i===0?' disabled':'')+'>↑</button>'+
        '<button class="ghost" data-down="'+i+'"'+(i===SL.list.length-1?' disabled':'')+'>↓</button>'+
        '<button class="ghost" data-edit="'+i+'">تعديل</button>'+
        '<button class="ghost" data-del="'+i+'">حذف</button>'+
      '</div></div>';
  }).join('')||'<p class="muted">مفيش شرائح.</p>';
  [].forEach.call(d.querySelectorAll('[data-up]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-up');if(i<1)return;var a=SL.list.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;SL.list=a;paintSlides();});});
  [].forEach.call(d.querySelectorAll('[data-down]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-down');if(i>=SL.list.length-1)return;var a=SL.list.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;SL.list=a;paintSlides();});});
  [].forEach.call(d.querySelectorAll('[data-edit]'),function(b){b.addEventListener('click',function(){startEdit(+b.getAttribute('data-edit'));});});
  [].forEach.call(d.querySelectorAll('[data-del]'),function(b){b.addEventListener('click',function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    SL.list.splice(+b.getAttribute('data-del'),1);paintSlides();});});
  var st=document.getElementById('sst');
  if(st){
    if(j&&j.differs){st.textContent='فيه تعديلات مش منشورة';st.className='tstate dirty';}
    else if(j&&j.hasDraft){st.textContent='المسودة زي المنشور';st.className='tstate';}
    else{st.textContent='مفيش تعديلات';st.className='tstate';}
  }
  var note=document.getElementById('sstate');
  if(note)note.textContent=(j&&j.draftUpdatedAt)?('آخر حفظ للمسودة: '+new Date(j.draftUpdatedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})):'مفيش مسودة محفوظة.';
}
function sFormReset(){
  SL.edit=null;SL.imgM='';SL.imgD='';SL.wM=0;SL.hM=0;SL.wD=0;SL.hD=0;SL.crop=sCropDefault();
  document.getElementById('sform').reset();
  document.getElementById('sformtitle').textContent='شريحة جديدة';
  document.getElementById('saddbtn').textContent='أضف الشريحة';
  document.getElementById('scancel').hidden=true;
  document.getElementById('serr').textContent='';
  document.getElementById('sdropM').className='drop2';setDropText(document.getElementById('sdropM'),'دوس واختار صورة');
  document.getElementById('sdropD').className='drop2';setDropText(document.getElementById('sdropD'),'دوس واختار صورة');
  bindSlideFiles();
}
function startEdit(i){
  var x=SL.list[i];if(!x)return;
  SL.edit=i;SL.imgM=x.img;SL.imgD=x.imgD||'';SL.wM=x.w;SL.hM=x.h;SL.wD=x.w;SL.hD=x.h;
  SL.crop=x.crop?JSON.parse(JSON.stringify(x.crop)):sCropDefault();
  document.getElementById('skind').value=x.kind;
  document.getElementById('shref').value=x.href;
  document.getElementById('sarh').value=x.arH;
  document.getElementById('senh').value=x.enH||'';
  document.getElementById('sarcta').value=x.arCta;
  document.getElementById('sencta').value=x.enCta||'';
  var sa=document.getElementById('salt');if(sa)sa.value=x.alt||'';

  document.getElementById('sformtitle').textContent='تعديل شريحة';
  document.getElementById('saddbtn').textContent='احفظ التعديل';
  document.getElementById('scancel').hidden=false;
  var m=document.getElementById('sdropM'),dd=document.getElementById('sdropD');
  m.className='drop2 has';setDropHtml(m,'<img src="'+h(x.img)+'" alt=""><span>'+h(x.img.split('/').pop())+' — دوس تغيّرها</span>');
  if(x.imgD){dd.className='drop2 has';setDropHtml(dd,'<img src="'+h(x.imgD)+'" alt=""><span>'+h(x.imgD.split('/').pop())+' — دوس تغيّرها</span>');}
  document.getElementById('sform').scrollIntoView({block:'center'});
}
async function slideUpload(f){
  var bmp=await createImageBitmap(f);
  var maxW=1800,sc=Math.min(1,maxW/bmp.width);
  var w=Math.round(bmp.width*sc),ht=Math.round(bmp.height*sc);
  var c=document.createElement('canvas');c.width=w;c.height=ht;
  c.getContext('2d').drawImage(bmp,0,0,w,ht);
  var blob=await new Promise(function(r){c.toBlob(r,'image/webp',0.9);});
  var r=await fetch('/api/admin/upload?dest=hero',{method:'POST',headers:{'content-type':'image/webp','x-inshield':'1'},body:blob||f});
  var j=await r.json();
  if(!j.ok)throw new Error(j.error||'الرفع فشل');
  return {path:j.path,w:w,h:ht};
}
function bindSlideFiles(){
  var pairs=[['sdropM','sfileM','M'],['sdropD','sfileD','D']];
  pairs.forEach(function(pp){
    var drop=document.getElementById(pp[0]),inp=document.getElementById(pp[1]);
    if(!drop||!inp||drop.dataset.bound==='1')return;
    drop.dataset.bound='1';
    drop.addEventListener('click',function(){inp.click();});
    inp.addEventListener('change',async function(){
      var f=inp.files&&inp.files[0];if(!f)return;
      setDropText(drop,'بجهّز الصورة...');
      try{
        var up=await slideUpload(f);
        if(pp[2]==='M'){SL.imgM=up.path;SL.wM=up.w;SL.hM=up.h;}else{SL.imgD=up.path;SL.wD=up.w;SL.hD=up.h;}
        drop.className='drop2 has';
        setDropHtml(drop,'<img src="'+h(up.path)+'" alt=""><span>'+h(up.path.split('/').pop())+' — دوس تغيّرها</span>');
      }catch(e){drop.className='drop2';setDropText(drop,'الصورة مش مقروءة، جرّب غيرها');}
    });
  });
}
document.getElementById('scancel').addEventListener('click',function(){sFormReset();});
/* الشريحة اللي في الفورم دلوقتي. دالة واحدة بيستخدمها «احفظ التعديل» و
   «انشر على الموقع»، عشان النشر ما ينشرش قايمة قديمة وتسيب شغله في الفورم.
   بترجّع {slide} أو {error} باللي ناقص. */
/* قص الشريحة: نفس محرر الجاليري على صورتين - موبايل وديسكتوب. */
function sCropDefault(){return {m:{x:50,y:50,z:1},d:{x:50,y:50,z:1}};}
function imgSrc(u){
  /* مسار الصورة لازم يبقى من جذر الموقع. المسار اللي بيرجع من الرفع بييجي
     من غير شرطة، ولو الصفحة اتفتحت على /admin/ بيتحوّل لـ/admin/assets/...
     والنتيجة مربع أسود. بنصلّحه هنا مرة واحدة لكل معاينات القص. */
  var s=String(u||'');
  if(!s)return '';
  if(/^(blob:|data:|https?:)/i.test(s))return s;
  return s.charAt(0)==='/'?s:'/'+s;
}
function sCropShot(bp){
  if(bp==='d')return imgSrc(SL.imgD||SL.imgM||'');
  return imgSrc(SL.imgM||'');
}
function sCropPaint(){
  var c=SL.crop||sCropDefault();
  ['m','d'].forEach(function(bp){
    var fr=document.getElementById(bp==='m'?'scropM':'scropD');if(!fr)return;
    var v=c[bp]||{x:50,y:50,z:1};
    var img=fr.querySelector('img'),dot=fr.querySelector('.cropdot'),shot=sCropShot(bp);
    if(shot&&img.getAttribute('src')!==shot)img.src=shot;
    img.style.objectPosition=v.x+'% '+v.y+'%';
    img.style.transform='scale('+v.z+')';
    img.style.transformOrigin=v.x+'% '+v.y+'%';
    dot.style.left=v.x+'%';dot.style.top=v.y+'%';
    var sl=document.getElementById(bp==='m'?'szoomM':'szoomD');if(sl)sl.value=v.z;
  });
}
function sCropBind(){
  ['scropM','scropD'].forEach(function(id){
    var fr=document.getElementById(id);if(!fr||fr.dataset.bound==='1')return;
    fr.dataset.bound='1';
    var bp=fr.getAttribute('data-bp');
    var set=function(ev){
      var r=fr.getBoundingClientRect();if(!r.width||!r.height)return;
      SL.crop=SL.crop||sCropDefault();
      SL.crop[bp].x=Math.round(Math.max(0,Math.min(100,((ev.clientX-r.left)/r.width)*100)));
      SL.crop[bp].y=Math.round(Math.max(0,Math.min(100,((ev.clientY-r.top)/r.height)*100)));
      sCropPaint();
    };
    fr.addEventListener('pointerdown',function(ev){ev.preventDefault();try{fr.setPointerCapture(ev.pointerId);}catch(e){}set(ev);});
    fr.addEventListener('pointermove',function(ev){if(fr.hasPointerCapture&&fr.hasPointerCapture(ev.pointerId))set(ev);});
  });
  ['szoomM','szoomD'].forEach(function(id){
    var sl=document.getElementById(id);if(!sl||sl.dataset.bound==='1')return;
    sl.dataset.bound='1';
    var bp=id==='szoomM'?'m':'d';
    sl.addEventListener('input',function(){SL.crop=SL.crop||sCropDefault();SL.crop[bp].z=+sl.value;sCropPaint();});
  });
  var rb=document.getElementById('scropReset');
  if(rb&&rb.dataset.bound!=='1'){rb.dataset.bound='1';rb.addEventListener('click',function(){SL.crop=sCropDefault();sCropPaint();});}
}
function slideFromForm(){
  var kind=document.getElementById('skind').value||'photo';
  /* الشريحة اللي بتتعدّل بتبدأ من نفسها: الفورم بيملك العنوان واللينك والصور،
     وأي حقل تاني (زي alt و clearDelivery) بيفضل زي ما هو. من غير كده تعديل
     عنوان كان بيمسح نص الصورة البديل وسلوك اللينك من غير ما حد ياخد باله. */
  var prev=(SL.edit!==null&&SL.list[SL.edit])?SL.list[SL.edit]:null;
  var arh=document.getElementById('sarh').value.trim();
  var x=Object.assign({}, prev||{}, {
    id:prev?prev.id:('s'+Date.now().toString(36)),
    kind:kind,
    img:SL.imgM,imgD:(kind==='plain'?'':SL.imgD),
    /* نص الصورة البديل: من الفورم. لو الفورم مالوش الخانة (نسخة قديمة من
       البانل) بنرجع للي كان محفوظ، عشان تعديل عنوان ما يمسحش الـalt. */
    alt:(document.getElementById('salt')?document.getElementById('salt').value.trim():((prev&&prev.alt)||'')),

    w:SL.wM||1080,h:SL.hM||1920,
    href:document.getElementById('shref').value.trim(),
    arH:arh,
    enH:document.getElementById('senh').value.trim(),
    arCta:document.getElementById('sarcta').value.trim(),
    enCta:document.getElementById('sencta').value.trim()
  });
  if(prev&&typeof prev.clearDelivery==='boolean')x.clearDelivery=prev.clearDelivery;
  var sc=SL.crop||{m:{x:50,y:50,z:1},d:{x:50,y:50,z:1}};
  if(sc.m.x===50&&sc.m.y===50&&sc.m.z===1&&sc.d.x===50&&sc.d.y===50&&sc.d.z===1)delete x.crop;
  else x.crop={m:sc.m,d:sc.d};
  if(!x.img)return {error:'لازم صورة الموبايل'};
  if(kind!=='plain'&&!x.imgD)return {error:'النوع ده محتاج صورة ديسكتوب كمان'};
  if(!x.arH)return {error:'العنوان العربي مطلوب'};
  if(!x.arCta)return {error:'نص الزرار العربي مطلوب'};
  if(!x.href)return {error:'اللينك مطلوب'};
  if(kind!=='plain'&&SL.wD){x.w=SL.wD;x.h=SL.hD;}
  return {slide:x};
}
/* فيه حاجة في الفورم لسه ما اتحفظتش؟ */
function slideFormDirty(){
  if(SL.edit!==null)return true;
  if(SL.imgM||SL.imgD)return true;
  var ids=['shref','sarh','senh','sarcta','sencta'];
  for(var i=0;i<ids.length;i++){
    var el=document.getElementById(ids[i]);
    if(el&&String(el.value||'').trim())return true;
  }
  return false;
}
function applySlideFromForm(x){
  if(SL.edit!==null)SL.list[SL.edit]=x;else SL.list.push(x);
  sFormReset();
  paintSlides();
}
document.getElementById('sform').addEventListener('submit',function(ev){
  ev.preventDefault();
  var e=document.getElementById('serr');e.textContent='';
  var r=slideFromForm();
  if(r.error){e.textContent=r.error;return;}
  applySlideFromForm(r.slide);
  toast('اتحفظت في الشاشة — دوس «احفظ في المسودة»');
});
document.getElementById('ssave').addEventListener('click',async function(){
  var b=this;b.disabled=true;
  var j=await api('slides/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slides:SL.list})});
  b.disabled=false;
  if(j&&j.ok){toast('المسودة اتحفظت');loadSlides();}
  else toast((j&&j.error)||'مش عارف أحفظ');
});
document.getElementById('sreset').addEventListener('click',async function(){
  var j=await api('slides/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للشرائح المنشورة');loadSlides();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('sdiscard').addEventListener('click',async function(){
  var j=await api('slides/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('اتمسحت التعديلات');loadSlides();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('spublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('spubout');
  /* تعديل في الفورم ولسه محدش داس «احفظ التعديل»: بيتحط في القايمة قبل النشر.
     النشر كان بينشر القايمة القديمة ويسيب اختياره في الفورم من غير أي رسالة،
     فيفتكر إن الصورة اتنشرت والموقع بيفضل على القديمة. لو الفورم ناقص بنقول
     له إيه الناقص ومش بننشر حاجة. */
  if(slideFormDirty()){
    var r=slideFromForm();
    if(r.error){
      var fe=document.getElementById('serr');if(fe)fe.textContent=r.error;
      e.className='pub on';e.innerHTML='<p class="err">في تعديل في الفورم مش محفوظ: '+h(r.error)+'</p>';
      return;
    }
    applySlideFromForm(r.slide);
  }
  b.disabled=true;
  var j=await api('slides/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slides:SL.list})});
  b.disabled=false;
  if(!j||!j.ok){e.className='pub on';e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.className='pub on';
  e.innerHTML=pubOk(j,'الشرائح اتحفظت في الريبو واتنشرت.','الشرائح اتنشرت على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · الصفحة بتتغير بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
  loadSlides();
});

/* ---- الأسئلة الشائعة ----
   صف واحد بيتفتح في المرة. السؤال بس هو اللي ظاهر في القايمة؛ الجواب جوه.
   الصف الفاضي ما بيتحفظش: اللوحة بتقول إيه الناقص والسيرفر بيرفضه كمان. */
var FQ={items:[],effective:null,shipped:null,published:null,open:null};
function fqDirty(){
  if(!FQ.effective)return false;
  return JSON.stringify(FQ.items)!==JSON.stringify(FQ.effective);
}
function fqState(){
  var el=document.getElementById('fqstate');if(!el)return;
  var d=fqDirty();
  el.className='tstate'+(d?' dirty':'');
  el.textContent=d?'فيه تغييرات لسه ما نزلتش على الموقع':'الأسئلة اللي على الموقع هي اللي شايفها';
}
function fqEsc(v){return h(v==null?'':String(v));}
function paintFaq(){
  var d=document.getElementById('fqlist');if(!d)return;
  if(!FQ.items.length){
    d.innerHTML='<p class="muted">مفيش أسئلة. دوس «ضيف سؤال».</p>';
  }else{
    d.innerHTML=FQ.items.map(function(x,i){
      var open=(FQ.open===i);
      var q=String(x.q||'').trim();
      return '<div class="fqrow'+(open?' on':'')+'">'+
        '<button type="button" class="fqhead" data-toggle="'+i+'">'+
          '<span class="fqnum">'+(i+1)+'</span>'+
          '<span class="fqt">'+(q?fqEsc(q):'<em class="muted">سؤال من غير كلام</em>')+'</span>'+
          '<span class="fqcar">'+(open?'▲':'▼')+'</span>'+
        '</button>'+
        (open?'<div class="fqbody">'+
          '<label>السؤال</label><input data-q="'+i+'" maxlength="160" value="'+fqEsc(x.q)+'">'+
          '<label style="margin-top:8px">الجواب</label><textarea data-a="'+i+'" rows="3" maxlength="700">'+fqEsc(x.a)+'</textarea>'+
          '<div class="fqacts">'+
            '<button type="button" class="ghost" data-up="'+i+'"'+(i===0?' disabled':'')+'>↑ فوق</button>'+
            '<button type="button" class="ghost" data-down="'+i+'"'+(i===FQ.items.length-1?' disabled':'')+'>↓ تحت</button>'+
            '<button type="button" class="danger" data-del="'+i+'">شيل السؤال</button>'+
          '</div>'+
        '</div>':'')+
      '</div>';
    }).join('');
  }
  var c=document.getElementById('fqcount');
  if(c)c.textContent=FQ.items.length?('الأسئلة: '+FQ.items.length):'';
  [].forEach.call(d.querySelectorAll('[data-toggle]'),function(b){
    b.addEventListener('click',function(){
      var i=+b.getAttribute('data-toggle');
      FQ.open=(FQ.open===i?null:i);
      paintFaq();
    });
  });
  [].forEach.call(d.querySelectorAll('[data-q]'),function(el){
    el.addEventListener('input',function(){
      var i=+el.getAttribute('data-q');
      if(FQ.items[i]){FQ.items[i].q=el.value;fqState();
        var t=el.closest('.fqrow').querySelector('.fqt');
        if(t)t.textContent=el.value.trim()||'سؤال من غير كلام';}
    });
  });
  [].forEach.call(d.querySelectorAll('[data-a]'),function(el){
    el.addEventListener('input',function(){
      var i=+el.getAttribute('data-a');
      if(FQ.items[i]){FQ.items[i].a=el.value;fqState();}
    });
  });
  [].forEach.call(d.querySelectorAll('[data-up]'),function(b){
    b.addEventListener('click',function(){
      var i=+b.getAttribute('data-up');if(i<1)return;
      var a=FQ.items.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;FQ.items=a;FQ.open=i-1;paintFaq();fqState();
    });
  });
  [].forEach.call(d.querySelectorAll('[data-down]'),function(b){
    b.addEventListener('click',function(){
      var i=+b.getAttribute('data-down');if(i>=FQ.items.length-1)return;
      var a=FQ.items.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;FQ.items=a;FQ.open=i+1;paintFaq();fqState();
    });
  });
  [].forEach.call(d.querySelectorAll('[data-del]'),function(b){
    b.addEventListener('click',function(){
      var i=+b.getAttribute('data-del');
      if(b.dataset.armed!=='1'){
        b.dataset.armed='1';b.textContent='متأكد؟ شيل السؤال';
        setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='شيل السؤال';}},4000);
        return;
      }
      FQ.items.splice(i,1);FQ.open=null;paintFaq();fqState();
      toast('اتشال من الشاشة — احفظ أو انشر عشان يتمسح من الموقع');
    });
  });
  fqState();
}
async function loadFaq(){
  var j=await api('faq');
  if(!j||!j.ok)return;
  FQ.shipped=j.shipped||[];FQ.published=j.published||null;
  FQ.effective=j.published||j.shipped||[];
  FQ.items=(j.draft||j.effective||j.shipped||[]).map(function(x){return {id:x.id,q:x.q,a:x.a};});
  FQ.open=null;
  paintFaq();
}
document.getElementById('fqadd').addEventListener('click',function(){
  FQ.items.push({id:'faq-'+Date.now().toString(36),q:'',a:''});
  FQ.open=FQ.items.length-1;
  paintFaq();
});
document.getElementById('fqsave').addEventListener('click',async function(){
  var b=this,err=document.getElementById('fqerr');err.textContent='';b.disabled=true;
  var j=await api('faq/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:FQ.items})});
  b.disabled=false;
  if(j&&j.ok){toast('الأسئلة اتحفظت في المسودة');loadFaq();}
  else err.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('fqreset').addEventListener('click',async function(){
  var j=await api('faq/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للأسئلة اللي على الموقع — لسه في المسودة، انشر لو عايز تثبتها');loadFaq();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('fqdiscard').addEventListener('click',async function(){
  var j=await api('faq/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('اتمسحت التعديلات');loadFaq();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('fqpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('fqpubout'),err=document.getElementById('fqerr');
  err.textContent='';b.disabled=true;
  var j=await api('faq/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:FQ.items})});
  b.disabled=false;
  if(!j||!j.ok){e.className='pub on';e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.className='pub on';
  e.innerHTML=pubOk(j,'الأسئلة اتحفظت في الريبو واتنشرت.','الأسئلة اتنشرت على الموقع.')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleDateString('ar-EG',{dateStyle:'short'})+' · الصفحة بتتغير بعد الديبلوي أو بعد دقيقة، اعمل ريفريش.</p>';
  loadFaq();
});

/* ---- الماركات ----
   BR.live هي اللي على الموقع، BR.rows هي اللي في الشاشة. الحفظ بيروح
   للمسودة، والنشر هو اللي بيغيّر أسماء الماركات وترتيبها على الموقع.
   الـid ما بيتبعتش للخادم كحاجة تتغير: الاسم والترتيب والعلامة بس. */
var BR={rows:[],live:[],marks:{},orig:{},filter:''};
function brLive(id){
  for(var i=0;i<BR.live.length;i++)if(BR.live[i].id===id)return BR.live[i];
  return null;
}
function brNames(){
  var out={};
  for(var i=0;i<BR.rows.length;i++){
    var r=BR.rows[i],l=brLive(r.id);
    if(!l)continue;
    if(String(r.ar||'')!==String(l.ar||'')||String(r.name||'')!==String(l.name||''))
      out[r.id]={ar:String(r.ar||'').trim(),name:String(r.name||'').trim()};
  }
  return out;
}
function brMarksDirty(){
  var ids={},i;
  for(i=0;i<BR.rows.length;i++)ids[BR.rows[i].id]=1;
  var a=Object.keys(BR.marks).sort(),b=Object.keys(BR.orig).sort();
  for(i=0;i<a.length;i++)if(String(BR.marks[a[i]]||'')!==String(BR.orig[a[i]]||''))return true;
  for(i=0;i<b.length;i++)if(String(BR.marks[b[i]]||'')!==String(BR.orig[b[i]]||''))return true;
  return false;
}
function brDirty(){
  return Object.keys(brNames()).length>0||brMarksDirty();
}
function brState(){
  var el=document.getElementById('brstate');if(!el)return;
  var d=brDirty();
  el.className='tstate'+(d?' dirty':'');
  el.textContent=d?'فيه تغييرات لسه ما نزلتش على الموقع':'الماركات اللي على الموقع هي اللي شايفها';
}
function brMarkUrl(id){
  var f=BR.marks[id]||BR.orig[id]||'';
  return f?'/'+String(f).replace(/^\/+/,''):'';
}
function brMarkPrev(){
  var d=document.getElementById('brmarkprev');if(!d)return;
  var sel=document.getElementById('brmarksel');
  var id=sel?sel.value:'';
  if(!id){d.innerHTML='';return;}
  var u=brMarkUrl(id);
  var changed=String(BR.marks[id]||'')!==String(BR.orig[id]||'');
  d.innerHTML=(u?'<img src="'+h(u)+'" alt="" style="width:44px;height:44px;object-fit:contain;border:1px solid var(--line);border-radius:8px;background:#fff">':'<span class="muted">مفيش علامة</span>')+
    '<span class="muted">'+(changed?'علامة جديدة — لسه في المسودة':'العلامة الأصلية')+'</span>';
}
function paintBrands(){
  var d=document.getElementById('brlist');if(!d)return;
  var q=BR.filter.toLowerCase();
  var html='';
  for(var i=0;i<BR.rows.length;i++){
    var r=BR.rows[i];
    var hay=(String(r.ar||'')+' '+String(r.name||'')+' '+r.id).toLowerCase();
    if(q&&hay.indexOf(q)===-1)continue;
    html+='<div class="brrow">'+
      '<span class="brn">'+(i+1)+'</span>'+
      '<input data-ar="'+i+'" maxlength="60" value="'+h(r.ar||'')+'" aria-label="الاسم العربي">'+
      '<input data-lat="'+i+'" maxlength="60" dir="ltr" value="'+h(r.name||'')+'" aria-label="الاسم اللاتيني">'+
      '<button class="ghost" type="button" data-brdel="'+i+'" title="امسح الماركة من الموقع">امسح</button>'+
    '</div>';
  }
  d.innerHTML=html||'<p class="muted">مفيش ماركة بالاسم ده.</p>';
  [].forEach.call(d.querySelectorAll('[data-ar]'),function(el){
    el.addEventListener('input',function(){
      var i=+el.getAttribute('data-ar');
      if(BR.rows[i]){BR.rows[i].ar=el.value;brState();brFillMarkSel();}
    });
  });
  [].forEach.call(d.querySelectorAll('[data-brdel]'),function(btn){
    btn.addEventListener('click',async function(){
      var i=+btn.getAttribute('data-brdel');var r=BR.rows[i];if(!r)return;
      if(btn.dataset.armed!=='1'){btn.dataset.armed='1';btn.textContent='متأكد؟';setTimeout(function(){if(btn.isConnected){btn.dataset.armed='0';btn.textContent='امسح';}},4000);return;}
      var j=await api('brands/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:r.id})});
      if(j&&j.ok){toast('اتشالت '+ (r.ar||r.name) +' من الموقع');loadBrands();}
      else toast((j&&j.error)||'مش عارف أمسحها');
    });
  });
  [].forEach.call(d.querySelectorAll('[data-lat]'),function(el){
    el.addEventListener('input',function(){
      var i=+el.getAttribute('data-lat');
      if(BR.rows[i]){BR.rows[i].name=el.value;brState();brFillMarkSel();}
    });
  });
}
function brFillMarkSel(){
  var sel=document.getElementById('brmarksel');if(!sel)return;
  var keep=sel.value;
  sel.innerHTML=BR.rows.map(function(r){return '<option value="'+h(r.id)+'">'+h(r.ar||r.name||r.id)+'</option>';}).join('');
  if(keep){for(var i=0;i<sel.options.length;i++)if(sel.options[i].value===keep){sel.value=keep;break;}}
  brMarkPrev();
}
async function loadBrands(){
  var j=await api('brands');
  if(!j||!j.ok)return;
  BR.live=(j.live||[]).map(function(x){return {id:x.id,ar:x.ar,name:x.name};});
  BR.rows=(j.rows||[]).map(function(x){return {id:x.id,ar:x.ar,name:x.name};});
  BR.marks=j.marks||{};
  BR.orig=j.origMarks||{};
  paintBrands();brFillMarkSel();brState();
}
document.getElementById('bradd').addEventListener('click',async function(){
  var name=(document.getElementById('brnew').value||'').trim();
  var ar=(document.getElementById('brnewar').value||'').trim();
  var e=document.getElementById('brerr');e.textContent='';
  if(!name){e.textContent='اكتب اسم الماركة بالإنجليزي';return;}
  this.disabled=true;
  var j=await api('brands/add',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:name,ar:ar})});
  this.disabled=false;
  if(j&&j.ok){toast('اتضافت '+name);document.getElementById('brnew').value='';document.getElementById('brnewar').value='';loadBrands();}
  else e.textContent=(j&&j.error)||'مش عارف أضيفها';
});
document.getElementById('brsearch').addEventListener('input',function(){
  BR.filter=this.value||'';paintBrands();
});
document.getElementById('brmarksel').addEventListener('change',brMarkPrev);
document.getElementById('brmarkfile').addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f)return;
  var sel=document.getElementById('brmarksel');var id=sel?sel.value:'';if(!id)return;
  var err=document.getElementById('brerr');err.textContent='';
  var r=await fetch('/api/admin/upload?dest=brand',{method:'POST',headers:{'content-type':f.type||'application/octet-stream','x-inshield':'1'},body:f});
  var j=null;try{j=await r.json();}catch(e){}
  if(j&&j.ok){BR.marks[id]=j.path;brMarkPrev();brState();toast('العلامة اترفعت — لسه في المسودة');}
  else err.textContent=(j&&j.error)||'مش عارف أرفع الصورة';
  this.value='';
});
document.getElementById('brmarkreset').addEventListener('click',function(){
  var sel=document.getElementById('brmarksel');var id=sel?sel.value:'';if(!id)return;
  if(BR.orig[id])BR.marks[id]=BR.orig[id];else delete BR.marks[id];
  brMarkPrev();brState();
  toast('رجعت للعلامة الأصلية — لسه في المسودة');
});
document.getElementById('brsave').addEventListener('click',async function(){
  var b=this,err=document.getElementById('brerr');err.textContent='';b.disabled=true;
  var j=await api('brands/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({names:brNames(),order:[],marks:BR.marks})});
  b.disabled=false;
  if(j&&j.ok){toast('الماركات اتحفظت في المسودة');loadBrands();}
  else err.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('brreset').addEventListener('click',async function(){
  var j=await api('brands/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للماركات اللي على الموقع — لسه في المسودة، انشر لو عايز تثبتها');loadBrands();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('brdiscard').addEventListener('click',async function(){
  var j=await api('brands/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('اتمسحت التعديلات');loadBrands();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('brpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('brpubout'),err=document.getElementById('brerr');
  err.textContent='';b.disabled=true;
  var body={names:brNames(),order:[],marks:BR.marks};
  var j=await api('brands/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  b.disabled=false;
  if(!j||!j.ok){e.className='pub on';e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.className='pub on';
  e.innerHTML=pubOk(j,'الماركات اتحفظت في الريبو واتنشرت.','الماركات اتنشرت على الموقع.')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleDateString('ar-EG',{dateStyle:'short'})+' · الموقع بيتغير بعد دقيقة، اعمل ريفريش.</p>';
  loadBrands();
});

/* ---- الخطوط ----
   FN.local هي اللي في الشاشة، FN.effective هي اللي الموقع شايفها دلوقتي.
   الحفظ بيروح للمسودة، والنشر هو اللي بيغيّر /fonts.css على الموقع. */
var FN={families:[],weights:[],lines:[],defaults:null,effective:null,local:null};
function fnStack(id){
  for(var i=0;i<FN.families.length;i++)if(FN.families[i].id===id)return FN.families[i].stack;
  return FN.families[0]?FN.families[0].stack:'';
}
function fnDirty(){
  if(!FN.local||!FN.effective)return false;
  var k=['family','scale','headWeight','lineHeight'];
  for(var i=0;i<k.length;i++)if(FN.local[k[i]]!==FN.effective[k[i]])return true;
  return false;
}
function fnState(){
  var el=document.getElementById('fnstate');if(!el)return;
  var d=fnDirty();
  el.className='tstate'+(d?' dirty':'');
  el.textContent=d?'فيه تغييرات لسه ما نزلتش على الموقع':'الخطوط اللي على الموقع هي اللي شايفها';
}
function fnPreview(){
  var f=FN.local;if(!f)return;
  var stack=fnStack(f.family),scale=Number(f.scale)||1;
  var box=document.getElementById('fnprev');
  if(box)box.style.fontFamily=stack;
  var head=document.getElementById('fnpvhead');
  if(head){head.style.fontFamily=stack;head.style.fontWeight=String(f.headWeight||700);head.style.fontSize=(26*scale).toFixed(1)+'px';head.style.lineHeight=String(f.lineHeight||1.5);}
  var body=document.getElementById('fnpvbody');
  if(body){body.style.fontFamily=stack;body.style.fontSize=(16*scale).toFixed(1)+'px';body.style.lineHeight=String(f.lineHeight||1.5);}
  var meta=document.getElementById('fnpvmeta');
  if(meta){meta.style.fontFamily=stack;meta.style.fontSize=(12*scale).toFixed(1)+'px';}
  var lab=document.getElementById('fnscalev');
  if(lab)lab.textContent='(' + Math.round(scale*100) + '%)';
}
function paintFonts(){
  var fam=document.getElementById('fnfam');
  if(fam&&!fam.options.length){
    fam.innerHTML=FN.families.map(function(x){return '<option value="'+h(x.id)+'">'+h(x.ar)+'</option>';}).join('');
  }
  var w=document.getElementById('fnw');
  if(w&&!w.options.length){
    w.innerHTML=FN.weights.map(function(x){return '<option value="'+x+'">'+x+'</option>';}).join('');
  }
  var ln=document.getElementById('fnline');
  if(ln&&!ln.options.length){
    ln.innerHTML=FN.lines.map(function(x){return '<option value="'+x+'">'+x+'</option>';}).join('');
  }
  var f=FN.local;if(!f)return;
  if(fam)fam.value=f.family;
  if(w)w.value=String(f.headWeight);
  if(ln)ln.value=String(f.lineHeight);
  var sc=document.getElementById('fnscale');
  if(sc)sc.value=String(f.scale);
  fnPreview();
  fnState();
}
async function loadFonts(){
  var j=await api('fonts');
  if(!j||!j.ok)return;
  FN.families=j.families||[];FN.weights=j.weights||[];FN.lines=j.lines||[];
  FN.defaults=j.defaults;FN.effective=j.effective;
  FN.local=Object.assign({},j.draft||j.effective||j.defaults);
  paintFonts();
}
function fnRead(){
  FN.local={
    family:document.getElementById('fnfam').value,
    scale:Number(document.getElementById('fnscale').value),
    headWeight:Number(document.getElementById('fnw').value),
    lineHeight:Number(document.getElementById('fnline').value)
  };
  fnPreview();fnState();
}
['fnfam','fnw','fnline'].forEach(function(id){
  var el=document.getElementById(id);
  if(el)el.addEventListener('change',fnRead);
});
(function(){
  var sc=document.getElementById('fnscale');
  if(sc)sc.addEventListener('input',fnRead);
})();
document.getElementById('fnsave').addEventListener('click',async function(){
  var b=this,err=document.getElementById('fnerr');err.textContent='';
  fnRead();b.disabled=true;
  var j=await api('fonts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fonts:FN.local})});
  b.disabled=false;
  if(j&&j.ok){toast('الخطوط اتحفظت في المسودة');loadFonts();}
  else err.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('fnreset').addEventListener('click',async function(){
  var j=await api('fonts/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت لخطوط الموقع الأصلية — لسه في المسودة، انشر لو عايز تثبتها');loadFonts();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('fndiscard').addEventListener('click',async function(){
  var j=await api('fonts/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('اتمسحت التعديلات');loadFonts();}
  else toast((j&&j.error)||'مش عارف');
});
document.getElementById('fnpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('fnpubout'),err=document.getElementById('fnerr');
  err.textContent='';fnRead();b.disabled=true;
  var j=await api('fonts/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fonts:FN.local})});
  b.disabled=false;
  if(!j||!j.ok){e.className='pub on';e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.className='pub on';
  e.innerHTML=pubOk(j,'الخطوط اتحفظت في الريبو واتنشرت.','الخطوط اتنشرت على الموقع.')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · الصفحة بتتغير بعد الديبلوي أو بعد دقيقة، اعمل ريفريش.</p>';
  loadFonts();
});

/* ---- سابقة الأعمال ---- */
var GA={list:[],shipped:[],max:24,edit:null,src:'',poster:''};
async function loadGalleryPanel(){
  var j=await api('gallery');
  if(!j||!j.ok)return;
  GA.max=j.max||24;
  GA.shipped=j.shipped||[];
  GA.list=(j.items||[]).map(function(x){return Object.assign({},x);});
  paintGallery(j);
}
function gTypeAr(t){return t==='video'?'فيديو':t==='fb'?'فيديو فيسبوك':'صورة';}
function gThumb(x){return x.type==='video'?(x.poster||''):(x.type==='fb'?'':x.src);}
function paintGallery(j){
  var d=document.getElementById('glist');
  if(!d)return;
  d.innerHTML=GA.list.map(function(x,i){
    var th=gThumb(x);
    return '<div class="srow" data-i="'+i+'">'+
      (th?'<img src="'+h(th)+'" alt="">':'<div style="width:86px;height:56px;border-radius:8px;background:#000;display:grid;place-items:center;font-size:11px;color:var(--muted)">فيسبوك</div>')+
      '<div class="sn"><b>'+h(x.capAr||x.capEn||x.src)+'</b><span>'+h(gTypeAr(x.type))+' · '+h(x.src)+'</span></div>'+
      '<div class="sb">'+
        '<button class="ghost" data-gup="'+i+'"'+(i===0?' disabled':'')+'>↑</button>'+
        '<button class="ghost" data-gdown="'+i+'"'+(i===GA.list.length-1?' disabled':'')+'>↓</button>'+
        '<button class="ghost" data-gedit="'+i+'">تعديل</button>'+
        '<button class="ghost" data-gdel="'+i+'">حذف</button>'+
      '</div></div>';
  }).join('')||'<p class="muted">مفيش بنود.</p>';
  [].forEach.call(d.querySelectorAll('[data-gup]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-gup');if(i<1)return;var a=GA.list.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;GA.list=a;paintGallery();});});
  [].forEach.call(d.querySelectorAll('[data-gdown]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-gdown');if(i>=GA.list.length-1)return;var a=GA.list.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;GA.list=a;paintGallery();});});
  [].forEach.call(d.querySelectorAll('[data-gedit]'),function(b){b.addEventListener('click',function(){gStartEdit(+b.getAttribute('data-gedit'));});});
  [].forEach.call(d.querySelectorAll('[data-gdel]'),function(b){b.addEventListener('click',function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    GA.list.splice(+b.getAttribute('data-gdel'),1);paintGallery();});});
  var st=document.getElementById('gst');
  if(st){if(j&&j.differs){st.textContent='فيه تعديلات مش منشورة';st.className='tstate dirty';}else{st.textContent='مفيش تعديلات';st.className='tstate';}}
  var note=document.getElementById('gstate');
  if(note)note.textContent=(j&&j.draftUpdatedAt)?('آخر حفظ للمسودة: '+new Date(j.draftUpdatedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})):'مفيش مسودة محفوظة.';
}
function gTypeSync(){
  var t=document.getElementById('gtype').value;
  document.getElementById('gposterRow').hidden=(t!=='video');
  var vrow=document.getElementById('gvidRow');
  if(vrow)vrow.hidden=(t!=='video');
  /* الفيديو مالوش أدوات قص: بيتعرض في الكارت بمقاسه الثابت، والغلاف بيتولّد
     لوحده من أول فريم. أدوات القص للصور بس. */
  var cblk=document.getElementById('gcropBlock');
  if(cblk)cblk.hidden=(t==='video');
  /* للفيديو مفيش خانة صورة غلاف مكررة: الغلاف مكانه الخانة الاختيارية تحت. */
  var iw=document.getElementById('gimgWrap');
  if(iw)iw.hidden=(t!=='photo');
  var src=document.getElementById('gsrc');
  src.placeholder=(t==='fb')?'https://www.facebook.com/.../videos/...':(t==='video'?'assets/video/work-6.mp4':'اتركه فاضي لو رفعت صورة');
  if(typeof gCropPaint==='function')gCropPaint();
}
function gFormReset(){
  GA.edit=null;GA.src='';GA.poster='';GA.file=null;GA.crop=gCropDefault();
  document.getElementById('gform').reset();
  document.getElementById('gformtitle').textContent='بند جديد';
  document.getElementById('gaddbtn').textContent='أضف البند';
  document.getElementById('gcancel').hidden=true;
  document.getElementById('gerr').textContent='';
  var dd=document.getElementById('gdrop');dd.className='drop2';setDropText(dd,'دوس واختار صورة');
  var dp=document.getElementById('gdropP');dp.className='drop2';setDropText(dp,'دوس واختار صورة الغلاف');
  gTypeSync();bindGalleryFiles();bindGalleryVideo();bindGalleryPosterButtons();
  if(typeof gCropBind==='function'){gCropBind();gCropPaint();}
}
function gStartEdit(i){
  var x=GA.list[i];if(!x)return;
  GA.edit=i;GA.src=x.src||'';GA.poster=x.poster||'';
  GA.crop=x.crop?JSON.parse(JSON.stringify(x.crop)):gCropDefault();
  document.getElementById('gtype').value=x.type;
  document.getElementById('gsrc').value=x.src||'';
  document.getElementById('gcapar').value=x.capAr||'';
  document.getElementById('gcapen').value=x.capEn||'';
  var ga=document.getElementById('galtar');if(ga)ga.value=x.altAr||'';
  var ge=document.getElementById('galten');if(ge)ge.value=x.altEn||'';
  document.getElementById('gmodel').value=x.model||'';
  document.getElementById('gformtitle').textContent='تعديل بند';
  document.getElementById('gaddbtn').textContent='احفظ التعديل';
  document.getElementById('gcancel').hidden=false;
  gTypeSync();
  var th=gThumb(x);
  if(th){var dd=document.getElementById('gdrop');dd.className='drop2 has';setDropHtml(dd,'<img src="'+h(th)+'" alt="">');}
  gCropBind();gCropPaint();
  document.getElementById('gform').scrollIntoView({block:'center'});
}
async function gUpload(f){
  var bmp=await createImageBitmap(f);
  var maxW=1600,sc=Math.min(1,maxW/bmp.width);
  var w=Math.round(bmp.width*sc),ht=Math.round(bmp.height*sc);
  var c=document.createElement('canvas');c.width=w;c.height=ht;
  c.getContext('2d').drawImage(bmp,0,0,w,ht);
  var blob=await new Promise(function(r){c.toBlob(r,'image/webp',0.9);});
  var r=await fetch('/api/admin/upload?dest=gallery',{method:'POST',headers:{'content-type':'image/webp','x-inshield':'1'},body:blob||f});
  var j=await r.json();
  if(!j.ok)throw new Error(j.error||'الرفع فشل');
  return j.path;
}
/* رفع الفيديو من اللوحة: XHR عشان يبقى فيه شريط تقدّم حقيقي، والمعاينة
   بتشتغل من الملف نفسه قبل الحفظ. لو الفيديو أكبر من السقف، اللوحة بتقول
   بالعربي إنه كبير وإنه يختار مقطع أقصر. */
function gVideoUpload(f,onProg){
  return new Promise(function(res,rej){
    var x=new XMLHttpRequest();
    x.open('POST','/api/admin/upload?dest=gallery');
    x.setRequestHeader('content-type',f.type||'video/mp4');
    x.setRequestHeader('x-inshield','1');
    x.upload.onprogress=function(e){if(e.lengthComputable&&onProg)onProg(Math.round(e.loaded*100/e.total));};
    x.onload=function(){
      var j=null;try{j=JSON.parse(x.responseText);}catch(e){}
      if(j&&j.ok)return res(j);
      var msg=(j&&j.error)||('الرفع فشل ('+x.status+')');
      var err=new Error(msg);err.tooBig=!!(j&&j.tooBig);err.maxMB=j&&j.maxMB;rej(err);
    };
    x.onerror=function(){rej(new Error('الرفع فشل — اتأكد من النت وجرّب تاني'));};
    x.send(f);
  });
}
/* غلاف الفيديو: بنقرا أول لحظة من الملف نفسه ونرسمها على canvas ونرفعها
   كصورة. لو المتصفح رفض (فيديو مش مقروء)، بنكمل من غير غلاف. */
function gPosterFromVideo(file){
  /* الغلاف بيتقرا من الملف المحلي اللي المستخدم اختاره (objectURL) قبل الرفع.
     الموبايل مش بيرسم على canvas غير لما الفيديو يبقى مفكوك (readyState>=2)،
     ولازم يكون في الصفحة عشان سفاري يفكّه. لو فشل، الإضافة بتكمل عادي. */
  return new Promise(function(res){
    var url=null,v=null,done=false;
    function cleanup(){
      try{if(v){v.pause();v.removeAttribute('src');v.load();v.remove();}}catch(e){}
      try{if(url)URL.revokeObjectURL(url);}catch(e){}
    }
    function finish(blob){ if(done)return; done=true; cleanup(); res(blob||null); }
    function grab(){
      try{
        if(!v||v.readyState<2)return false;
        var w=v.videoWidth||0,ht=v.videoHeight||0;
        if(!w||!ht)return false;
        var tw=Math.min(1280,w),th=Math.round(ht*tw/w);
        var c=document.createElement('canvas');c.width=tw;c.height=th;
        c.getContext('2d').drawImage(v,0,0,tw,th);
        c.toBlob(function(b){finish(b);},'image/jpeg',0.88);
        return true;
      }catch(e){return false;}
    }
    try{
      url=URL.createObjectURL(file);
      v=document.createElement('video');
      v.muted=true;v.defaultMuted=true;v.playsInline=true;
      v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');v.setAttribute('muted','');
      v.preload='auto';
      v.style.cssText='position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
      v.src=url;
      v.addEventListener('loadeddata',function(){
        if(grab())return;
        try{v.currentTime=Math.min(0.15,(v.duration||1)/2);}catch(e){}
        setTimeout(grab,300);
      });
      v.addEventListener('seeked',function(){grab();});
      if('requestVideoFrameCallback' in v){try{v.requestVideoFrameCallback(function(){grab();});}catch(e){}}
      v.addEventListener('error',function(){finish(null);});
      document.body.appendChild(v);
      v.load();
      setTimeout(function(){if(!done&&!grab())finish(null);},9000);
    }catch(e){finish(null);}
  });
}
function bindGalleryPosterButtons(){
  var gen=document.getElementById('gposterGen'),clr=document.getElementById('gposterClear');
  if(gen&&gen.dataset.bound!=='1'){
    gen.dataset.bound='1';
    gen.addEventListener('click',async function(){
      var inp=document.getElementById('gvidFile');
      var f=GA.file||(inp&&inp.files&&inp.files[0]);
      var drop=document.getElementById('gdropP');
      var err=document.getElementById('gerr');
      if(!f){ if(err)err.textContent='ارفع الفيديو الأول، وبعدين أقدر أولّد منه غلاف.'; return; }
      gen.disabled=true;
      try{
        var blob=await gPosterFromVideo(f);
        if(!blob)throw new Error('مش قادر أقرا أول فريم من الفيديو ده');
        var pj=await gUpload(blob);
        GA.poster=pj;
        if(drop){drop.className='drop2 has';setDropHtml(drop,'<img src="'+h(pj)+'" alt=""><span>الغلاف اتولّد من الفيديو</span>');}
        if(err)err.textContent='';
      }catch(e){ if(err)err.textContent='مش قادر أطلع غلاف من الفيديو ده — تقدر تسيبها فاضية (الكارت هيعرض الفيديو نفسه) أو ترفع صورة غلاف من عندك.'; }
      gen.disabled=false;
    });
  }
  if(clr&&clr.dataset.bound!=='1'){
    clr.dataset.bound='1';
    clr.addEventListener('click',function(){
      GA.poster='';
      var drop=document.getElementById('gdropP');
      if(drop){drop.className='drop2';setDropText(drop,'دوس واختار صورة غلاف من عندك');}
      var fp=document.getElementById('gfileP'); if(fp)fp.value='';
    });
  }
}
function bindGalleryVideo(){
  var drop=document.getElementById('gvidDrop'),inp=document.getElementById('gvidFile');
  if(!drop||!inp||drop.dataset.bound==='1')return;
  drop.dataset.bound='1';
  drop.addEventListener('click',function(){inp.click();});
  inp.addEventListener('change',async function(){
    var f=inp.files&&inp.files[0];if(!f)return;
    GA.file=f;
    var prev=document.getElementById('gvidPrev'),prog=document.getElementById('gvidProg'),
        fill=document.getElementById('gvidFill'),pct=document.getElementById('gvidPct'),
        err=document.getElementById('gerr');
    if(err)err.textContent='';
    if(f.size>20*1024*1024){
      drop.className='drop2';
      setDropText(drop,'الفيديو كبير — اختار مقطع أقصر (أقصى ٢٠ ميجا)');
      if(err)err.textContent='الفيديو اللي اخترته '+Math.round(f.size/1048576)+' ميجا، والحد الأقصى ٢٠ ميجا. اختار مقطع أقصر أو جودة أقل وارفعه تاني.';
      inp.value='';return;
    }
    if(prev){prev.src=URL.createObjectURL(f);prev.hidden=false;}
    prog.hidden=false;fill.style.width='0%';pct.textContent='٠٪';
    setDropText(drop,'بجهّز الفيديو...');
    try{
      var j=await gVideoUpload(f,function(pc){fill.style.width=pc+'%';pct.textContent=pc+'٪';});
      GA.src=j.path;
      document.getElementById('gsrc').value=j.path;
      prog.hidden=true;
      drop.className='drop2 has';
      setDropHtml(drop,'<span>'+h(j.path.split('/').pop())+' — '+Math.round(j.bytes/1048576*10)/10+' ميجا</span>');
      /* الغلاف اختياري ومش بيتولّد لوحده: لو المستخدم عايزه يدوس الزرار. */
    }catch(e){
      prog.hidden=true;
      drop.className='drop2';
      setDropText(drop,e.tooBig?'الفيديو كبير — اختار مقطع أقصر':'الرفع فشل، جرّب تاني');
      if(err)err.textContent=e.message||'الرفع فشل';
      if(prev){prev.hidden=true;prev.removeAttribute('src');}
    }
  });
}
function bindGalleryFiles(){
  var pairs=[['gdrop','gfile','src'],['gdropP','gfileP','poster']];
  pairs.forEach(function(pp){
    var drop=document.getElementById(pp[0]),inp=document.getElementById(pp[1]);
    if(!drop||!inp||drop.dataset.bound==='1')return;
    drop.dataset.bound='1';
    drop.addEventListener('click',function(){inp.click();});
    inp.addEventListener('change',async function(){
      var f=inp.files&&inp.files[0];if(!f)return;
      setDropText(drop,'بجهّز الصورة...');
      try{
        var p=await gUpload(f);
        if(pp[2]==='src'){GA.src=p;if(document.getElementById('gtype').value==='photo')document.getElementById('gsrc').value=p;}
        else{GA.poster=p;}
        drop.className='drop2 has';
        setDropHtml(drop,'<img src="'+h(p)+'" alt=""><span>'+h(p.split('/').pop())+'</span>');
      }catch(e){drop.className='drop2';setDropText(drop,'الصورة مش مقروءة، جرّب غيرها');}
    });
  });
}
/* قص الصورة لكل مقاس. النقطة والزوم بيتحفظوا مع البند نفسه (crop) في
   gallery.json، والموقع بيقريهم: موبايل تحت ٦٤٠px وديسكتوب فوقها. */
GA.crop=null;
function gCropDefault(){return {m:{x:50,y:50,z:1},d:{x:50,y:50,z:1}};}
function gCropShot(){
  var t=document.getElementById('gtype').value;
  var src=(document.getElementById('gsrc').value||'').trim()||GA.src;
  if(t==='video'||t==='fb')return GA.poster||'';
  return GA.src||src||'';
}
function gCropPaint(){
  var c=GA.crop||gCropDefault(),shot=gCropShot();
  var t=document.getElementById('gtype').value;
  /* إطار واحد بالمقاس اللي الموقع بيرسمه فعلًا: فيديو 9:16 وصورة 4:3.
     المقاس مش بيتغير مع عرض الشاشة على /work، فإطارين مش هيفرقوا في حاجة - */
  var fr=document.getElementById('gcropM');
  if(fr)fr.style.aspectRatio=(t==='photo')?'4 / 3':'9 / 16';
  ['m','d'].forEach(function(bp){
    var f=document.getElementById(bp==='m'?'gcropM':'gcropD');if(!f)return;
    var v=c[bp]||{x:50,y:50,z:1};
    var img=f.querySelector('img'),dot=f.querySelector('.cropdot');
    shot=imgSrc(shot);
    if(shot){if(img.getAttribute('src')!==shot)img.src=shot;}
    img.style.objectPosition=v.x+'% '+v.y+'%';
    img.style.transform='scale('+v.z+')';
    img.style.transformOrigin=v.x+'% '+v.y+'%';
    dot.style.left=v.x+'%';dot.style.top=v.y+'%';
    var sl=document.getElementById(bp==='m'?'gzoomM':'gzoomD');if(sl)sl.value=v.z;
  });
}
function gCropBind(){
  ['gcropM','gcropD'].forEach(function(id){
    var fr=document.getElementById(id);if(!fr||fr.dataset.bound==='1')return;
    fr.dataset.bound='1';
    var bp=fr.getAttribute('data-bp');
    var set=function(ev){
      var r=fr.getBoundingClientRect();if(!r.width||!r.height)return;
      GA.crop=GA.crop||gCropDefault();
      GA.crop[bp].x=Math.round(Math.max(0,Math.min(100,((ev.clientX-r.left)/r.width)*100)));
      GA.crop[bp].y=Math.round(Math.max(0,Math.min(100,((ev.clientY-r.top)/r.height)*100)));
      /* الموقع بيرسم المقاسين بنفس الشكل، فالضبط واحد للاتنين. */
      GA.crop.d=JSON.parse(JSON.stringify(GA.crop.m));
      gCropPaint();
    };
    fr.addEventListener('pointerdown',function(ev){ev.preventDefault();try{fr.setPointerCapture(ev.pointerId);}catch(e){}set(ev);});
    fr.addEventListener('pointermove',function(ev){if(fr.hasPointerCapture&&fr.hasPointerCapture(ev.pointerId))set(ev);});
  });
  ['gzoomM','gzoomD'].forEach(function(id){
    var sl=document.getElementById(id);if(!sl||sl.dataset.bound==='1')return;
    sl.dataset.bound='1';
    var bp=id==='gzoomM'?'m':'d';
    sl.addEventListener('input',function(){GA.crop=GA.crop||gCropDefault();GA.crop[bp].z=+sl.value;GA.crop.d=JSON.parse(JSON.stringify(GA.crop.m));gCropPaint();});
  });
  var rb=document.getElementById('gcropReset');
  if(rb&&rb.dataset.bound!=='1'){rb.dataset.bound='1';rb.addEventListener('click',function(){GA.crop=gCropDefault();gCropPaint();});}
}
document.getElementById('gtype').addEventListener('change',gTypeSync);
document.getElementById('gcancel').addEventListener('click',function(){gFormReset();});
document.getElementById('gform').addEventListener('submit',function(ev){
  ev.preventDefault();
  var e=document.getElementById('gerr');e.textContent='';
  var type=document.getElementById('gtype').value;
  var src=document.getElementById('gsrc').value.trim()||GA.src;
  var poster=GA.poster||'';
  if(type!=='photo'&&!src){e.textContent='اكتب مسار الفيديو أو اللينك';return;}
  if(type==='photo'&&!src){e.textContent='لازم ترفع صورة';return;}
  var x={type:type,src:src,capAr:document.getElementById('gcapar').value.trim(),capEn:document.getElementById('gcapen').value.trim()};
  var gAltAr=(document.getElementById('galtar')||{}).value||'',gAltEn=(document.getElementById('galten')||{}).value||'';
  if(gAltAr.trim())x.altAr=gAltAr.trim();
  if(gAltEn.trim())x.altEn=gAltEn.trim();
  if(type==='video')x.poster=poster;
  var m=document.getElementById('gmodel').value.trim();if(m)x.model=m;
  var cr=GA.crop||gCropDefault();
  var isDef=(cr.m.x===50&&cr.m.y===50&&cr.m.z===1&&cr.d.x===50&&cr.d.y===50&&cr.d.z===1);
  if(!isDef)x.crop={m:{x:cr.m.x,y:cr.m.y,z:cr.m.z},d:{x:cr.d.x,y:cr.d.y,z:cr.d.z}};
  if(GA.edit!==null)GA.list[GA.edit]=x;else GA.list.push(x);
  gFormReset();paintGallery();
  toast('اتحفظ في الشاشة — دوس «احفظ في المسودة»');
});
document.getElementById('gsave').addEventListener('click',async function(){
  var b=this;b.disabled=true;
  var j=await api('gallery/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:GA.list})});
  b.disabled=false;
  if(j&&j.ok){toast('المسودة اتحفظت');loadGalleryPanel();}else toast((j&&j.error)||'مش عارف أحفظ');
});
document.getElementById('greset').addEventListener('click',async function(){
  var j=await api('gallery/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للمنشور');loadGalleryPanel();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('gdiscard').addEventListener('click',async function(){
  var j=await api('gallery/discard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('اتمسحت التعديلات');loadGalleryPanel();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('gpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('gpubout');b.disabled=true;
  var j=await api('gallery/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:GA.list})});
  b.disabled=false;
  if(!j||!j.ok){e.className='pub on';e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.className='pub on';
  e.innerHTML=pubOk(j,'سابقة الأعمال اتحفظت في الريبو واتنشرت.','سابقة الأعمال اتنشرت على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">وقت النشر: '+new Date(j.publishedAt).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · القسم بيتغير بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
  loadGalleryPanel();
});

/* ---- العربيات: اختيار عربية ---- */
var CAR={rows:[],pieces:null,photo:null,pending:null};
async function carSearch(q,hostId,onPick){
  var host=document.getElementById(hostId);
  if(!host)return;
  var j=await api('cars/rows?q='+encodeURIComponent(q||''));
  if(!j||!j.ok){host.innerHTML='<p class="muted">'+(j&&j.error||'مش عارف أقرا')+'</p>';return;}
  CAR.rows=j.rows||[];
  host.innerHTML='<p class="muted" style="margin:0 0 6px">'+j.total+' نتيجة'+(j.total>CAR.rows.length?' — أول '+CAR.rows.length+' بس، ضيّق البحث':'')+'</p>'+
    CAR.rows.map(function(r,i){
      return '<button type="button" class="ghost" data-pick="'+i+'" style="text-align:start;justify-content:flex-start;display:flex;gap:8px;align-items:center;width:100%">'+
        '<b style="font-weight:600">'+h(r.ar||r.name)+'</b><span class="muted" dir="ltr" style="font-size:11px">'+h(r.id)+'</span></button>';
    }).join('');
  [].forEach.call(host.querySelectorAll('[data-pick]'),function(b){
    b.addEventListener('click',function(){onPick(CAR.rows[+b.getAttribute('data-pick')]);});
  });
}
/* ---- قطع الكيت ---- */
/* الصف بقى بالاسم بس: العربي في سطر، والإنجليزي في سطر تحته بالكامل، وأزرار
   الترتيب والحذف على اليمين. رقم القطعة في الرسمة اتشال من الواجهة خلاص —
   بيفضل مخزّن في الداتا للمولّد، ومش بيتبعت ولا بيبان. */
function paintPieces(){
  var d=document.getElementById('pclist');
  if(!d)return;
  var list=CAR.pieces||[];
  d.innerHTML=list.map(function(p,i){
    return '<div class="srow" data-pi="'+i+'" style="grid-template-columns:1fr auto;align-items:start">'+
      '<div style="display:flex;flex-direction:column;gap:6px;min-width:0">'+
        '<input data-f="ar" value="'+h(p.ar||'')+'" placeholder="اسم القطعة بالعربي" title="'+h(p.ar||'')+'" style="min-width:0">'+
        '<input data-f="en" dir="ltr" value="'+h(p.en||'')+'" placeholder="English (للموقع الإنجليزي)" title="'+h(p.en||'')+'" style="min-width:0;font-size:13px;color:#666">'+
      '</div>'+
      '<div class="sb">'+
        '<button class="ghost" data-pup="'+i+'"'+(i===0?' disabled':'')+'>↑</button>'+
        '<button class="ghost" data-pdown="'+i+'"'+(i===list.length-1?' disabled':'')+'>↓</button>'+
        '<button class="ghost" data-pdel="'+i+'">حذف</button>'+
      '</div></div>';
  }).join('')||'<p class="muted">مفيش قطع.</p>';
  [].forEach.call(d.querySelectorAll('input[data-f]'),function(inp){
    inp.addEventListener('input',function(){
      var row=inp.closest('[data-pi]'),i=+row.getAttribute('data-pi');
      CAR.pieces[i][inp.getAttribute('data-f')]=inp.value;
    });
  });
  [].forEach.call(d.querySelectorAll('[data-pup]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-pup');if(i<1)return;var a=CAR.pieces.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;CAR.pieces=a;paintPieces();});});
  [].forEach.call(d.querySelectorAll('[data-pdown]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-pdown');if(i>=CAR.pieces.length-1)return;var a=CAR.pieces.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;CAR.pieces=a;paintPieces();});});
  [].forEach.call(d.querySelectorAll('[data-pdel]'),function(b){b.addEventListener('click',function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    CAR.pieces.splice(+b.getAttribute('data-pdel'),1);paintPieces();});});
}

/* ملف رسمة الكيت: بنقرا حالة الملف للعربية المفتوحة، وبعدين بنرفع الملف لو حب.
   الرسالة بعد الرفع بالنص: الملف وصل والبلاطة بتتجهز - مفيش وعد إن الرسمة
   هتظهر لوحدها. */
async function loadSheetState(id){
  var st=document.getElementById('shstate');
  var er=document.getElementById('sherr');
  if(er)er.textContent='';
  if(!st)return;
  st.textContent='بقرا…';
  var j;
  try{j=await api('sheet?id='+encodeURIComponent(id));}catch(e){j=null;}
  if(j&&j.ok&&j.sheet){
    st.textContent='وصل شيت: '+j.sheet.filename+' · '+new Date(j.sheet.at).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'})+' · البلاطة بتتجهز';
  }else{
    st.textContent='مفيش شيت مرفوع للعربية دي.';
  }
}
document.getElementById('shsend').addEventListener('click',async function(){
  var b=this;
  var f=document.getElementById('shfile');
  var busy=document.getElementById('shbusy');
  var er=document.getElementById('sherr');
  var st=document.getElementById('shstate');
  er.textContent='';
  if(!CAR.pending||!CAR.pending.id){er.textContent='اختار عربية الأول من البحث فوق.';return;}
  if(!f||!f.files||!f.files[0]){er.textContent='اختار ملف الشيت الأول.';return;}
  var file=f.files[0];
  b.disabled=true;busy.textContent='برفع…';
  var data;
  try{
    data=await new Promise(function(res,rej){
      var rd=new FileReader();
      rd.onload=function(){res(String(rd.result||'').split(',')[1]||'');};
      rd.onerror=function(){rej(new Error('read'));};
      rd.readAsDataURL(file);
    });
  }catch(e){b.disabled=false;busy.textContent='';er.textContent='مش قادر أقرا الملف ده.';return;}
  var j;
  try{j=await api('sheet',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:CAR.pending.id,filename:file.name,data:data})});}
  catch(e){j=null;}
  b.disabled=false;busy.textContent='';
  if(!j||!j.ok){er.textContent=(j&&j.error)||'الرفع فشل. جرّب تاني.';return;}
  st.textContent='الشيت وصل — البلاطة بتتجهز ('+file.name+')';
  toast('الشيت وصل — البلاطة بتتجهز');
});

async function pickForPieces(r){
  var j=await api('cars/pieces?id='+encodeURIComponent(r.id));
  if(!j||!j.ok){toast((j&&j.error)||'مش عارف أقرا القطع');return;}
  CAR.pieces=(j.pieces||[]).map(function(p){return {n:p.n||'',en:p.en||'',ar:p.ar||''};});
  CAR.pending=r;
  document.getElementById('pcedit').hidden=false;
  document.getElementById('pctitle').textContent=r.ar||r.name;
  document.getElementById('pcerr').textContent='';
  document.getElementById('pcpubout').className='pub';
  paintPieces();
  loadSheetState(r.id);
  document.getElementById('pcedit').scrollIntoView({block:'start'});
}
document.getElementById('pcq').addEventListener('input',function(){
  var q=this.value.trim();
  clearTimeout(CAR.t);
  CAR.t=setTimeout(function(){carSearch(q,'pcres',pickForPieces);},220);
});
document.getElementById('pcadd').addEventListener('click',function(){
  if(!CAR.pieces)return;
  CAR.pieces.push({n:'',en:'',ar:''});
  paintPieces();
});
document.getElementById('pcback').addEventListener('click',function(){
  if(CAR.pending)pickForPieces(CAR.pending);
});
document.getElementById('pcsave').addEventListener('click',async function(){
  if(!CAR.pending)return;
  var b=this;b.disabled=true;
  var j=await api('cars/pieces/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:CAR.pending.id,pieces:CAR.pieces})});
  b.disabled=false;
  var e=document.getElementById('pcerr');
  if(j&&j.ok){e.textContent='';toast('المسودة اتحفظت');}
  else e.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('pcpublish').addEventListener('click',async function(){
  if(!CAR.pending)return;
  var b=this,out=document.getElementById('pcpubout');b.disabled=true;
  var j=await api('cars/pieces/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:[{id:CAR.pending.id,pieces:CAR.pieces}]})});
  b.disabled=false;
  out.className='pub on';
  if(!j||!j.ok){out.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  out.innerHTML=pubOk(j,'القطع اتحفظت في الريبو واتنشرت.','القطع اتنشرت على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">الموقع بيتغير بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
});
/* ---- صور الصالون ---- */
var PH={sel:null,file:'',clear:false};
function paintPhoto(j){
  var host=document.getElementById('phcur');
  var cur=j&&j.interior?j.interior:'';
  var pend=j&&j.draft?j.draft:null;
  var show=PH.file||(pend&&!pend.clear?pend.file:'')||(pend&&pend.clear?'':cur);
  host.innerHTML=(show?'<img src="'+h(show)+'" alt="" style="max-width:260px;border-radius:10px;display:block">':'<p class="muted" style="margin:0">مفيش صورة للعربية دي.</p>')+
    '<p class="muted" style="margin:8px 0 0">'+(PH.clear||(pend&&pend.clear)?'هتتشال لما تنشر.':(pend?'فيه صورة في المسودة لسه ما اتنشرتش.':(cur?'دي الصورة المنشورة دلوقتي.':'—')))+'</p>';
}
async function pickForPhoto(r){
  var j=await api('cars/photo?id='+encodeURIComponent(r.id));
  if(!j||!j.ok){toast((j&&j.error)||'مش عارف أقرا الصورة');return;}
  PH.sel=r;PH.file='';PH.clear=false;
  PH.crop=(r&&r.crop)?JSON.parse(JSON.stringify(r.crop)):phCropDefault();
  document.getElementById('phedit').hidden=false;
  document.getElementById('phtitle').textContent=r.ar||r.name;
  document.getElementById('pherr').textContent='';
  document.getElementById('phpubout').className='pub';
  paintPhoto(j);
  if(typeof phCropBind==='function'){phCropBind();phCropPaint();}
  document.getElementById('phedit').scrollIntoView({block:'start'});
}
document.getElementById('phq').addEventListener('input',function(){
  var q=this.value.trim();
  clearTimeout(PH.t);
  PH.t=setTimeout(function(){carSearch(q,'phres',pickForPhoto);},220);
});
document.getElementById('phdrop').addEventListener('click',function(){document.getElementById('phfile').click();});
/* قص صورة الصالون لكل مقاس - نفس محرر الجاليري، على صورة العربية. */
PH.crop=null;
function phCropDefault(){return {m:{x:50,y:50,z:1},d:{x:50,y:50,z:1}};}
function phCropPaint(){
  var c=PH.crop||phCropDefault(),shot=imgSrc(PH.file||'');
  ['m','d'].forEach(function(bp){
    var fr=document.getElementById(bp==='m'?'phcropM':'phcropD');if(!fr)return;
    var v=c[bp]||{x:50,y:50,z:1};
    var img=fr.querySelector('img'),dot=fr.querySelector('.cropdot');
    if(shot&&img.getAttribute('src')!==shot)img.src=shot;
    img.style.objectPosition=v.x+'% '+v.y+'%';
    img.style.transform='scale('+v.z+')';
    img.style.transformOrigin=v.x+'% '+v.y+'%';
    dot.style.left=v.x+'%';dot.style.top=v.y+'%';
    var sl=document.getElementById(bp==='m'?'phzoomM':'phzoomD');if(sl)sl.value=v.z;
  });
}
function phCropBind(){
  ['phcropM','phcropD'].forEach(function(id){
    var fr=document.getElementById(id);if(!fr||fr.dataset.bound==='1')return;
    fr.dataset.bound='1';
    var bp=fr.getAttribute('data-bp');
    var set=function(ev){
      var r=fr.getBoundingClientRect();if(!r.width||!r.height)return;
      PH.crop=PH.crop||phCropDefault();
      PH.crop[bp].x=Math.round(Math.max(0,Math.min(100,((ev.clientX-r.left)/r.width)*100)));
      PH.crop[bp].y=Math.round(Math.max(0,Math.min(100,((ev.clientY-r.top)/r.height)*100)));
      phCropPaint();
    };
    fr.addEventListener('pointerdown',function(ev){ev.preventDefault();try{fr.setPointerCapture(ev.pointerId);}catch(e){}set(ev);});
    fr.addEventListener('pointermove',function(ev){if(fr.hasPointerCapture&&fr.hasPointerCapture(ev.pointerId))set(ev);});
  });
  ['phzoomM','phzoomD'].forEach(function(id){
    var sl=document.getElementById(id);if(!sl||sl.dataset.bound==='1')return;
    sl.dataset.bound='1';
    var bp=id==='phzoomM'?'m':'d';
    sl.addEventListener('input',function(){PH.crop=PH.crop||phCropDefault();PH.crop[bp].z=+sl.value;phCropPaint();});
  });
  var rb=document.getElementById('phcropReset');
  if(rb&&rb.dataset.bound!=='1'){rb.dataset.bound='1';rb.addEventListener('click',function(){PH.crop=phCropDefault();phCropPaint();});}
}
document.getElementById('phfile').addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f)return;
  var drop=document.getElementById('phdrop');
  setDropText(drop,'بجهّز الصورة...');
  try{
    var bmp=await createImageBitmap(f);
    var maxW=1600,sc=Math.min(1,maxW/bmp.width);
    var w=Math.round(bmp.width*sc),ht=Math.round(bmp.height*sc);
    var c=document.createElement('canvas');c.width=w;c.height=ht;
    c.getContext('2d').drawImage(bmp,0,0,w,ht);
    var blob=await new Promise(function(r){c.toBlob(r,'image/webp',0.9);});
    var res=await fetch('/api/admin/upload?dest=interior',{method:'POST',headers:{'content-type':'image/webp','x-inshield':'1'},body:blob||f});
    var j=await res.json();
    if(!j.ok)throw new Error(j.error||'الرفع فشل');
    PH.file=j.path;PH.clear=false;PH.crop=phCropDefault();
    drop.className='drop2 has';
    setDropHtml(drop,'<img src="'+h(j.path)+'" alt=""><span>'+h(j.path.split('/').pop())+' — دوس تغيّرها</span>');
    paintPhoto({interior:'',draft:null});
  }catch(e){drop.className='drop2';setDropText(drop,'الصورة مش مقروءة، جرّب غيرها');}
});
document.getElementById('phclear').addEventListener('click',function(){
  PH.file='';PH.clear=true;
  document.getElementById('phdrop').className='drop2';
  setDropText(document.getElementById('phdrop'),'دوس واختار صورة الداخلية');
  paintPhoto({interior:'',draft:null});
});
document.getElementById('phback').addEventListener('click',function(){PH.file='';PH.clear=false;if(PH.sel)pickForPhoto(PH.sel);});
/* تعديل اللوحة لو بقى مكرر مع الريبو، ده بيمسحه: الصورة اللي في الريبو هي اللي تظهر. */
document.getElementById('phrevert').addEventListener('click',async function(){
  if(!PH.sel)return;
  var out=document.getElementById('phpubout'),b=this;
  /* دوسة تأكيد بدل نافذة confirm: النافذة بتتقفل لوحدها في بعض المتصفحات،
     والتأكيد هنا على الزرار نفسه أوضح. */
  if(b.getAttribute('data-armed')!=='1'){
    b.setAttribute('data-armed','1');b.textContent='متأكد؟ دوس تاني';
    setTimeout(function(){b.removeAttribute('data-armed');b.textContent='رجّع نسخة الريبو';},6000);
    return;
  }
  b.removeAttribute('data-armed');b.textContent='رجّع نسخة الريبو';
  b.disabled=true;
  var j=await api('cars/photo/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:[{id:PH.sel.id,revert:true}]})});
  b.disabled=false;
  out.className='pub on';
  out.innerHTML=(j&&j.ok)?'<p class="ok">اتمسح تعديل اللوحة، والصورة اللي في الريبو هي اللي بتظهر دلوقتي.</p>'+pubOk(j,'',''):'<p class="err">'+h((j&&j.error)||'مش عارف')+'</p>';
});
document.getElementById('phsave').addEventListener('click',async function(){
  if(!PH.sel)return;
  var b=this;b.disabled=true;
  var body=PH.clear?{id:PH.sel.id,clear:true}:{id:PH.sel.id,file:PH.file};
  if(!PH.clear&&!PH.file){document.getElementById('pherr').textContent='اختار صورة الأول';b.disabled=false;return;}
  var j=await api('cars/photo/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  b.disabled=false;
  var e=document.getElementById('pherr');
  if(j&&j.ok){e.textContent='';toast('المسودة اتحفظت');}
  else e.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('phpublish').addEventListener('click',async function(){
  if(!PH.sel)return;
  var b=this,out=document.getElementById('phpubout');b.disabled=true;
  var body=PH.clear?{id:PH.sel.id,clear:true}:{id:PH.sel.id,file:PH.file};
  if(!PH.clear&&!PH.file){document.getElementById('pherr').textContent='اختار صورة الأول';b.disabled=false;return;}
  var pc=PH.crop||phCropDefault();
  var pcDef=(pc.m.x===50&&pc.m.y===50&&pc.m.z===1&&pc.d.x===50&&pc.d.y===50&&pc.d.z===1);
  if(!PH.clear&&!pcDef)body.crop={m:pc.m,d:pc.d};
  var j=await api('cars/photo/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:[body]})});
  b.disabled=false;
  out.className='pub on';
  if(!j||!j.ok){out.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  out.innerHTML=pubOk(j,'الصورة اتحفظت في الريبو واتنشرت.','الصورة اتنشرت على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">الصورة بتظهر بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
});

/* ---- سجل الضمان ---- */
var W={items:[],edit:null};
async function loadWarranty(){
  var j=await api('warranty');
  if(!j||!j.ok)return;
  W.items=j.items||[];
  W.months=j.months||[];
  paintMonths();
  paintWarranty();
}
/* مبيعات الشهر: من أسعار السجلات نفسها. الشهر الحالي الأول، وفوقه إجماليه.
   السجل اللي ملهوش سعر بيتعدّ في «من غير سعر» عشان الإجمالي ما يبانش أكبر. */
function paintMonths(){
  var box=document.getElementById('wmonths');if(!box)return;
  var ms=W.months||[];
  if(!ms.length){box.innerHTML='';return;}
  var MN=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function lbl(m){
    var p=String(m||'').split('-');
    if(p.length<2)return h(m||'غير محدد');
    var i=Number(p[1])-1;
    return (MN[i]||p[1])+' '+h(p[0]);
  }
  var top=ms[0]||{total:0,count:0,sold:0,noPrice:0};
  var rows=ms.map(function(x){
    return '<div style="display:flex;justify-content:space-between;gap:10px;border-bottom:1px solid var(--line2);padding:6px 0;font-size:13px">'
      +'<span>'+lbl(x.month)+'</span>'
      +'<span dir="ltr">'+fmt(x.total)+' ج.م · '+fmt(x.sold)+' سجل بسعر'+(x.noPrice?(' · '+fmt(x.noPrice)+' من غير سعر'):'')+'</span></div>';
  }).join('');
  box.innerHTML='<div style="border:1px solid var(--line2);border-radius:12px;padding:12px">'
    +'<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap">'
    +'<b>مبيعات '+lbl(top.month)+'</b>'
    +'<span dir="ltr" style="font-size:20px;font-weight:700">'+fmt(top.total)+' ج.م</span></div>'
    +'<p class="muted" style="margin:4px 0 8px;font-size:12px">من '+fmt(top.sold)+' سجل مسجّل عليه سعر، من إجمالي '+fmt(top.count)+' سجل الشهر ده.</p>'
    +'<details><summary class="muted" style="cursor:pointer;font-size:12px">كل الشهور</summary>'+rows+'</details>'
    +'</div>';
}

/* أسعار الموديلات في شاشة العربيات: كل صف فيه خانة سعر ومفتاح عرض. السعر
   بيتحفظ لحاله (نداء واحد لكل تعديل)، والقيمة بتفضل متخزنة لو المفتاح اتقفل. */
var PR={};var PRICE_OFF=false;
async function loadPrices(){
  var j;try{j=await api('prices');}catch(e){j=null;}
  PR=(j&&j.ok&&j.prices)?j.prices:{};
  PRICE_OFF=!!(j&&j.allOff);
  var st=document.getElementById('pricesState');if(st)st.textContent=PRICE_OFF?'كل الأسعار مقفولة على الموقع':'الأسعار بتظهر حسب كل صف';
  var st2=document.getElementById('spricesState');if(st2)st2.textContent=st?st.textContent:'';
  /* paintModelTable كان اسم قديم لدالة اتشالت، والنداء ليه كان بيوقف تحميل
     الأسعار قبل ما يكمّل. الصح paintModels. */
  paintModels();
  if(document.getElementById('cxtb'))paintCatalogue();
}
async function savePrice(handle,value,show){
  if(!handle)return;
  var cur=PR[handle]||{};
  var body={handle:handle,value:value,show:(show===undefined)?(cur.show!==false):!!show};
  var j;try{j=await api('prices/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});}catch(e){j=null;}
  if(j&&j.ok){PR=j.prices||PR;toast('السعر اتحفظ');}else{toast('مش عارف أحفظ السعر');}
}
async function masterPrices(off,btn){
  var msg=off?'متأكد؟ هتقفل أسعار كل الموديلات':'متأكد؟ هتفتح أسعار كل الموديلات';
  if(btn&&btn.dataset.armed!=='1'){btn.dataset.armed='1';var t=btn.textContent;btn.textContent=msg;setTimeout(function(){if(btn.isConnected){btn.dataset.armed='0';btn.textContent=t;}},5000);return;}
  var j;try{j=await api('prices/off',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({allOff:off})});}catch(e){j=null;}
  if(!j||!j.ok){toast('مش عارف أغيّر الأسعار');return;}
  if(j.prices){PR=j.prices;PRICE_OFF=!!j.allOff;paintModels();
    var st=document.getElementById('pricesState');if(st)st.textContent=PRICE_OFF?'كل الأسعار مقفولة على الموقع':'الأسعار بتظهر حسب كل صف';
    var st2=document.getElementById('spricesState');if(st2)st2.textContent=st?st.textContent:'';
  }
  toast((off?'اتقفلت':'اتفتحت')+' · '+j.count+' موديل عليه سعر');
  loadPrices();
}
document.getElementById('pricesOff').addEventListener('click',function(){masterPrices(true,this);});
document.getElementById('pricesOn').addEventListener('click',function(){masterPrices(false,this);});
document.getElementById('spricesOff').addEventListener('click',function(){masterPrices(true,this);});
document.getElementById('spricesOn').addEventListener('click',function(){masterPrices(false,this);});
function priceCell(handle){
  var p=PR[handle]||{};
  var shown=PRICE_OFF?false:(p.show!==false);
  return '<input data-price="'+h(handle)+'" maxlength="60" value="'+h(p.v||'')+'" placeholder="—" style="width:90px;padding:5px 8px;font-size:12px">'+
    '<label style="display:flex;gap:4px;align-items:center;margin-top:4px;font-size:11px" class="muted"><input type="checkbox" data-priceshow="'+h(handle)+'" '+(shown?'checked':'')+' style="width:auto"> اعرض';
}

function wById(id){for(var i=0;i<W.items.length;i++){if(String(W.items[i].id)===String(id))return W.items[i];}return null;}
function paintWarranty(){
  var tb=document.getElementById('wtb');if(!tb)return;
  var c=document.getElementById('wcount');if(c)c.textContent=W.items.length+' سجل';
  var qEl=document.getElementById('wsearch');
  var q=(qEl&&qEl.value?qEl.value:'').trim().toLowerCase();
  var list=q?W.items.filter(function(x){
    return [x.num,x.plate,x.phone,x.name].some(function(v){return String(v==null?'':v).toLowerCase().indexOf(q)>-1;});
  }):W.items;
  var f=document.getElementById('wfound');
  if(f)f.textContent=q?(list.length+' من '+W.items.length):'';
  if(!list.length){tb.innerHTML='<tr><td colspan="8" class="muted">'+(W.items.length?'مفيش سجل بالبحث ده.':'مفيش سجلات لسه.')+'</td></tr>';return;}
  tb.innerHTML=list.map(function(x){
    var d=x.at?new Date(x.at).toLocaleDateString('ar-EG'):'—';
    var cert=x.cert||('/api/admin/warranty/cert?id='+encodeURIComponent(x.id));
    return '<tr><td data-l="رقم الضمان" dir="ltr" style="font-weight:700">'+h(x.num||'')+'</td><td data-l="التاريخ" dir="ltr">'+h(d)+'</td><td data-l="الاسم">'+h(x.name||'')+'</td><td data-l="التليفون" dir="ltr">'+h(x.phone||'')+'</td><td data-l="اللوحة">'+h(x.plate||'')+'</td><td data-l="العربية">'+h(x.model||'')+'</td><td data-l="القطع" class="muted">'+h(x.pieces||'')+'</td>'+
      '<td data-l="السعر" dir="ltr">'+(Number(x.price)>0?h(String(x.price))+' <span class="muted" style="font-size:11px">ج.م</span>':'<span class="muted">—</span>')+'</td>'+
      '<td data-l="" style="white-space:nowrap"><a class="ghost" href="'+h(cert)+'" target="_blank" rel="noopener" style="text-decoration:none;padding:6px 10px;border:1px solid var(--line2);border-radius:8px;font-size:12px">الشهادة</a>'
      +' <a class="ghost" href="/api/admin/warranty/pdf?id='+encodeURIComponent(x.id)+'" download style="text-decoration:none;padding:6px 10px;border:1px solid #8CC63E;border-radius:8px;font-size:12px;font-weight:700">PDF</a>'
      +(x.wa?' <a class="ghost" href="'+h(x.wa)+'" target="_blank" rel="noopener" style="text-decoration:none;padding:6px 10px;border:1px solid #8CC63E;border-radius:8px;font-size:12px;font-weight:700">ابعت على واتساب</a>':'')
      +' <button class="ghost" data-wedit="'+h(x.id)+'" type="button">تعديل</button> <button class="ghost" data-wdel="'+h(x.id)+'" type="button">حذف</button></td></tr>';
  }).join('');
  [].forEach.call(tb.querySelectorAll('[data-wedit]'),function(b){b.addEventListener('click',function(){
    var x=wById(b.getAttribute('data-wedit'));if(!x)return;
    W.edit=x.id;
    document.getElementById('wname').value=x.name||'';
    document.getElementById('wphone').value=x.phone||'';
    document.getElementById('wplate').value=x.plate||'';
    document.getElementById('wmodel').value=x.model||'';
    document.getElementById('wpieces').value=x.pieces||'';
    var setv=function(id,v){var el=document.getElementById(id);if(el)el.value=v||'';};
    setv('wyear',x.year);setv('wvin',x.vin);setv('wkit',x.kit);setv('winstaller',x.installer);
    setv('wprice',x.price?String(x.price):'');
    /* تاريخ التركيب بيتعرض في التعديل زي ما هو متخزن: لو الخانة فضلت فاضية
       حد ممكن يفتكر السجل من غير تاريخ، ولو كتب تاريخ تاني لازم يتغير فعلاً. */
    if(x.at){var dd=new Date(x.at);if(!isNaN(dd.getTime()))setv('wat',dd.toISOString().slice(0,10));}
    var nl=document.getElementById('wnumline');
    if(nl){nl.hidden=false;nl.textContent='رقم الضمان '+String(x.num||'')+' — الرقم ده مبيتغيّرش بعد الطباعة.';}
    document.getElementById('wadd').textContent='احفظ التعديل';
    document.getElementById('wcancel').hidden=false;
    /* من غير السطرين دول الضغطة كانت بتغيّر حاجة في مكان مش باين: الفورم
       فوق الجدول، واللي بيدوس «تعديل» واقف عند الصف، فيحس إن مفيش حاجة حصلت. */
    var wb=document.getElementById('weditbar'),wn=document.getElementById('weditname');
    if(wb){wb.hidden=false;}
    if(wn){wn.textContent='رقم الضمان '+(x.num||'—')+' · '+(x.name||'')+' · '+(x.model||'');}
    try{document.getElementById('wform').scrollIntoView({block:'center',behavior:'smooth'});}catch(e){}
    try{document.getElementById('wname').focus({preventScroll:true});}catch(e){}
  });});
  [].forEach.call(tb.querySelectorAll('[data-wdel]'),function(b){b.addEventListener('click',async function(){
    var x=wById(b.getAttribute('data-wdel'));if(!x)return;
    if(b.getAttribute('data-armed')!=='1'){b.setAttribute('data-armed','1');b.textContent='متأكد؟';setTimeout(function(){b.removeAttribute('data-armed');b.textContent='حذف';},6000);return;}
    var j=await api('warranty/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:x.id})});
    if(j&&j.ok){toast('اتحذف');loadWarranty();}else toast((j&&j.error)||'مش عارف أحذف');
  });});
}
document.getElementById('wform').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('werr');e.textContent='';
  var item={
    name:document.getElementById('wname').value.trim(),
    phone:document.getElementById('wphone').value.trim(),
    plate:document.getElementById('wplate').value.trim(),
    model:document.getElementById('wmodel').value.trim(),
    pieces:document.getElementById('wpieces').value.trim(),
    year:((document.getElementById('wyear')||{}).value||'').trim(),
    vin:((document.getElementById('wvin')||{}).value||'').trim(),
    kit:((document.getElementById('wkit')||{}).value||'').trim(),
    installer:((document.getElementById('winstaller')||{}).value||'').trim(),
    price:((document.getElementById('wprice')||{}).value||'').trim()
  };
  var atEl=document.getElementById('wat');
  var atVal=atEl?atEl.value.trim():'';
  /* المطلوب تلاتة بس: العميل وتليفونه وعربيته. رقم اللوحة اختياري فعلًا
     (زي ما اللابل بيقول) - سجل ضمان عربية لسه مركّبتش لوحة مينفعش يترفض. */
  if(!item.name){e.textContent='اكتب اسم العميل الأول.';return;}
  if(!item.phone){e.textContent='اكتب رقم تليفون العميل.';return;}
  if(!item.model){e.textContent='اكتب نوع العربية.';return;}
  var b=document.getElementById('wadd');b.disabled=true;
  var j=await api('warranty/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:W.edit||undefined,item:item,at:atVal||undefined})});
  b.disabled=false;
  if(!j||!j.ok){e.textContent=(j&&j.error)||'مش عارف أحفظ';return;}
  var mir=j.mirror||{};
  /* الحفظ نفسه ناجح، والسجل في التخزين. أي نسخة تانية بتحصل في الخلفية،
     وفشلها مش خطأ على الشاشة بعد حفظ سليم: الراجل بيسجّل ضمان، مش بيصلّح
     سيرفر. اللي محتاجه عنده على طول هو «نزّل الشيت». */
  toast('السجل اتحفظ');
  var ml=document.getElementById('wmirror');
  if(ml){
    ml.className='muted';
    ml.textContent=mir.ok
      ? 'فيه نسخة في الريبو الخاص '+mir.repo+' — بتتحدّث مع كل حفظ وكل ٦ ساعات.'
      : 'السجل محفوظ هنا. نزّل الشيت عشان يبقى عندك نسخة على جهازك.';
  }
  document.getElementById('wform').reset();
  document.getElementById('wnumline').hidden=true;
  var wb0=document.getElementById('weditbar');if(wb0)wb0.hidden=true;
  W.edit=null;b.textContent='أضف السجل';document.getElementById('wcancel').hidden=true;
  toast('السجل اتحفظ');
  loadWarranty();
});
document.getElementById('wcancel').addEventListener('click',function(){
  W.edit=null;document.getElementById('wform').reset();
  var wb1=document.getElementById('weditbar');if(wb1)wb1.hidden=true;
  document.getElementById('wnumline').hidden=true;
  document.getElementById('wadd').textContent='أضف السجل';
  this.hidden=true;
});
/* البحث في السجلات: برقم الضمان أو اللوحة أو التليفون أو الاسم */
var wsq=document.getElementById('wsearch');
if(wsq)wsq.addEventListener('input',function(){paintWarranty();});

/* ---- نصوص الصفحات: بلوك بلوك، بترتيب، بمعاينة قبل الحفظ ---- */
var PT={page:'',rows:[],defs:[],pages:[],loaded:false};
function ptApi(q){return api('pages/text'+(q||''));}
async function loadPageText(page){
  if(page)PT.page=page;
  var box=document.getElementById('ptlist');if(!box)return;
  box.innerHTML='<p class="muted">بقرا الصفحة…</p>';
  var j;try{j=await ptApi('?page='+encodeURIComponent(PT.page||'privacy'));}catch(e){j=null;}
  if(!j||!j.ok){box.innerHTML='<p class="muted">'+h((j&&j.error)||'مش عارف أقرا الصفحة')+'</p>';return;}
  PT.page=j.page;PT.pages=j.pages||[];PT.defs=j.blocks||[];PT.loaded=true;
  loadFooterGuides();
  glLoad();
  var mm=j.meta||{};
  var mt=document.getElementById('ptmt'),md=document.getElementById('ptmd'),mte=document.getElementById('ptmte'),mde=document.getElementById('ptmde');
  if(mt)mt.value=mm.title||'';if(md)md.value=mm.desc||'';if(mte)mte.value=mm.titleEn||'';if(mde)mde.value=mm.descEn||'';
  ptMetaCount();
  PT.rows=ptMerge(PT.defs,j.ops);
  paintPtPages();paintPageText();
  /* لو مفيش مسودة وقت الفتح، بنسأل تاني بعد شوية: التخزين ممكن ياخد لحظة
     عشان يبان، والمحرر ما ينفعش يفضل شايل قيمة قديمة وانت لسه حافظ. */
  if(!j.hasDraft && !PT.recheck){
    PT.recheck=true;
    setTimeout(async function(){
      PT.recheck=false;
      var jj=null;
      try{jj=await ptApi('?page='+encodeURIComponent(PT.page||'privacy'));}catch(e){jj=null;}
      if(jj&&jj.ok&&jj.hasDraft){
        PT.rows=ptMerge(PT.defs,jj.ops);
        var mm2=jj.meta||{};
        var mt2=document.getElementById('ptmt'),md2=document.getElementById('ptmd');
        if(mt2)mt2.value=mm2.title||'';if(md2)md2.value=mm2.desc||'';
        paintPageText();
      }
    },7000);
  }
}
function ptMetaCount(){
  var out=document.getElementById('ptmcount');if(!out)return;
  var t=(document.getElementById('ptmt')||{}).value||'';
  var d=(document.getElementById('ptmd')||{}).value||'';
  var te=(document.getElementById('ptmte')||{}).value||'';
  var de=(document.getElementById('ptmde')||{}).value||'';
  out.textContent='العنوان: '+t.length+'/٦٠ · الوصف: '+d.length+'/١٦٠ · English: '+te.length+'/٦٠ و'+de.length+'/١٦٠';
}
['ptmt','ptmd','ptmte','ptmde'].forEach(function(id){
  var el=document.getElementById(id);
  if(el)el.addEventListener('input',ptMetaCount);
});
function ptMeta(){
  function v(id){var el=document.getElementById(id);return el?String(el.value||'').trim():'';}
  return {title:v('ptmt'),desc:v('ptmd'),titleEn:v('ptmte'),descEn:v('ptmde')};
}
function ptMerge(defs,ops){
  ops=ops||{};
  var del={};(ops.del||[]).forEach(function(id){del[String(id)]=1;});
  var rows=defs.filter(function(b){return !del[b.id];}).map(function(b){
    var t=(ops.text||{})[b.id];
    return {id:b.id,tag:b.tag,ar:(t&&typeof t.ar==='string')?t.ar:b.ar,en:(t&&typeof t.en==='string')?t.en:b.en,
      base:b.ar,den:b.en,locked:!!b.locked,isNew:false,cont:b.id.indexOf('.')>-1?b.id.replace(/\.[0-9]+$/,''):''};
  });
  var order=ops.order||{};
  var byCont={};
  rows.forEach(function(r){(byCont[r.cont]=byCont[r.cont]||[]).push(r);});
  var out=[];
  Object.keys(byCont).forEach(function(c){
    var list=byCont[c];var ord=order[c];
    if(Array.isArray(ord)&&ord.length){
      var idx={};list.forEach(function(r,i){idx[r.id]=r;});
      var seen={};var re=[];
      ord.forEach(function(id){if(idx[id]&&!seen[id]){re.push(idx[id]);seen[id]=1;}});
      list.forEach(function(r){if(!seen[r.id])re.push(r);});
      list=re;
    }
    out=out.concat(list);
  });
  (ops.add||[]).forEach(function(a,i){
    var at=-1;
    for(var k=0;k<out.length;k++)if(out[k].id===a.after)at=k;
    var row={id:'new'+i,tag:a.tag||'p',ar:a.ar||'',en:a.en||'',base:null,den:'',locked:false,isNew:true,cont:at>-1?out[at].cont:''};
    out.splice(at+1,0,row);
  });
  return out;
}
function paintPtPages(){
  var box=document.getElementById('ptpages');if(!box)return;
  box.innerHTML=PT.pages.map(function(p){
    return '<button type="button" class="ghost'+(p.key===PT.page?' primary':'')+'" data-ptpage="'+h(p.key)+'">'+h(p.label)+'</button>';
  }).join('');
  [].forEach.call(box.querySelectorAll('[data-ptpage]'),function(b){
    b.addEventListener('click',function(){loadPageText(b.getAttribute('data-ptpage'));});
  });
}
function paintPageText(){
  var box=document.getElementById('ptlist');if(!box)return;
  if(!PT.rows.length){box.innerHTML='<p class="muted">مفيش نصوص في الصفحة دي.</p>';return;}
  box.innerHTML=PT.rows.map(function(r,i){
    var tagTxt={h1:'عنوان الصفحة',h2:'عنوان',h3:'عنوان صغير',p:'فقرة',li:'سطر في قايمة'}[r.tag]||r.tag;
    if(r.locked)return '<div style="border:1px solid var(--line2);border-radius:10px;padding:8px 10px;margin:6px 0" class="muted">'+
      '<b style="font-size:12px">'+h(tagTxt)+'</b> — بلوك فيه صورة أو زرار، مش بيتعدل من هنا. '+
      (r.imgs&&r.imgs.length?r.imgs.map(function(src){return '<div style="display:flex;gap:8px;align-items:center;margin-top:6px"><img src="'+h(src)+'" alt="" style="width:64px;height:48px;object-fit:cover;border-radius:8px;background:#222">'+
        '<button class="ghost" type="button" data-ptimg="'+h(src)+'" style="padding:2px 8px">استبدل الصورة</button></div>';}).join(''):'')+
      '<span dir="ltr" style="font-size:11px">'+h(String(r.ar||'').slice(0,80))+'</span></div>';
    return '<div style="border:1px solid var(--line2);border-radius:10px;padding:8px;margin:6px 0">'+
      '<div style="display:flex;gap:6px;align-items:center;justify-content:space-between;margin-bottom:4px">'+
        '<span class="muted" style="font-size:11px">'+h(tagTxt)+(r.isNew?' · جديد':'')+'</span>'+
        '<span style="display:flex;gap:4px">'+
          '<button class="ghost" type="button" data-ptup="'+i+'" style="padding:2px 8px">↑</button>'+
          '<button class="ghost" type="button" data-ptdown="'+i+'" style="padding:2px 8px">↓</button>'+
          '<button class="ghost" type="button" data-ptadd="'+i+'" style="padding:2px 8px">+ فقرة بعدها</button>'+
          '<button class="ghost" type="button" data-ptdel="'+i+'" style="padding:2px 8px">حذف</button>'+
        '</span>'+
      '</div>'+
      '<textarea data-ptar="'+i+'" rows="2" style="width:100%">'+h(r.ar)+'</textarea>'+
      '<details style="margin-top:4px"><summary class="muted" style="font-size:11px;cursor:pointer">الإنجليزي</summary>'+
      '<textarea data-pten="'+i+'" rows="2" dir="ltr" style="width:100%;margin-top:4px">'+h(r.en||'')+'</textarea></details>'+
    '</div>';
  }).join('');
  [].forEach.call(box.querySelectorAll('[data-ptar]'),function(t){
    t.addEventListener('input',function(){PT.rows[+t.getAttribute('data-ptar')].ar=t.value;});
  });
  [].forEach.call(box.querySelectorAll('[data-pten]'),function(t){
    t.addEventListener('input',function(){PT.rows[+t.getAttribute('data-pten')].en=t.value;});
  });
  [].forEach.call(box.querySelectorAll('[data-ptimg]'),function(b){b.addEventListener('click',function(){
    ptImgSrc=b.getAttribute('data-ptimg')||'';
    var f=document.getElementById('ptimgfile');if(f&&ptImgSrc){f.value='';f.click();}
  });});
  [].forEach.call(box.querySelectorAll('[data-ptup]'),function(b){b.addEventListener('click',function(){ptMove(+b.getAttribute('data-ptup'),-1);});});
  [].forEach.call(box.querySelectorAll('[data-ptdown]'),function(b){b.addEventListener('click',function(){ptMove(+b.getAttribute('data-ptdown'),1);});});
  [].forEach.call(box.querySelectorAll('[data-ptdel]'),function(b){b.addEventListener('click',function(){
    PT.rows.splice(+b.getAttribute('data-ptdel'),1);paintPageText();
  });});
  [].forEach.call(box.querySelectorAll('[data-ptadd]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-ptadd');var src=PT.rows[i];
    PT.rows.splice(i+1,0,{id:'new'+Date.now(),tag:'p',ar:'',en:'',base:null,den:'',locked:false,isNew:true,cont:src?src.cont:''});
    paintPageText();
  });});
}
function ptMove(i,dir){
  var j=i+dir;
  if(j<0||j>=PT.rows.length)return;
  /* الترتيب جوه نفس الأب بس: نقل بلوك بره القايمة بتاعته بيكسر شكل الصفحة */
  if(PT.rows[i].cont!==PT.rows[j].cont){toast('البلوك ده بيتحرك جوه قسمه بس');return;}
  var t=PT.rows[i];PT.rows[i]=PT.rows[j];PT.rows[j]=t;
  paintPageText();
}
function ptOps(){
  var ops={text:{},order:{},del:[],add:[]};
  var seen={};
  PT.rows.forEach(function(r){
    seen[r.id]=1;
    if(r.isNew){ops.add.push({after:'',tag:r.tag,ar:r.ar,en:r.en||''});return;}
    var d=null;
    for(var i=0;i<PT.defs.length;i++)if(PT.defs[i].id===r.id){d=PT.defs[i];break;}
    if(!d)return;
    if(String(r.ar)!==String(d.ar)||String(r.en||'')!==String(d.en||'')){
      ops.text[r.id]={ar:r.ar,en:r.en||'',base:d.ar};
    }
  });
  /* اللي اتشال */
  PT.defs.forEach(function(d){if(!seen[d.id])ops.del.push(d.id);});
  /* الإضافة بتاخد مكانها بعد آخر بلوك قبله في نفس القسم */
  var ai=0;
  PT.rows.forEach(function(r,i){
    if(!r.isNew)return;
    var after='';
    for(var k=i-1;k>=0;k--){if(!PT.rows[k].isNew){after=PT.rows[k].id;break;}}
    ops.add[ai].after=after;ai++;
  });
  /* الترتيب: لكل أب، لو ترتيب الأولاد اتغيّر */
  var byCont={};
  PT.rows.forEach(function(r){if(!r.isNew)(byCont[r.cont]=byCont[r.cont]||[]).push(r.id);});
  var defCont={};
  PT.defs.forEach(function(d){var c=d.id.indexOf('.')>-1?d.id.replace(/\.[0-9]+$/,''):'';(defCont[c]=defCont[c]||[]).push(d.id);});
  Object.keys(byCont).forEach(function(c){
    var now=byCont[c],was=(defCont[c]||[]).filter(function(id){return !ops.del.length||ops.del.indexOf(id)<0;});
    if(now.join('|')!==was.join('|'))ops.order[c]=now;
  });
  if(!Object.keys(ops.text).length)delete ops.text;
  if(!Object.keys(ops.order).length)delete ops.order;
  if(!ops.del.length)delete ops.del;
  if(!ops.add.length)delete ops.add;
  return ops;
}
var ptImgRow=null,ptImgSrc='';
var ptImgInput=document.getElementById('ptimgfile');
if(ptImgInput)ptImgInput.addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f||!ptImgSrc)return;
  var err=document.getElementById('pterr');if(err)err.textContent='';
  var st=document.getElementById('ptstate');if(st)st.textContent='برفع الصورة…';
  var data=await new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(String(r.result||''));};r.onerror=rej;r.readAsDataURL(f);});
  var b64=data.replace(/^data:[^,]*,/,'');
  var j;try{j=await api('pages/image/replace',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({page:PT.page,src:ptImgSrc,b64:b64,name:f.name})});}catch(e){j=null;}
  if(st)st.textContent='—';
  if(!j||!j.ok){if(err)err.textContent=(j&&j.error)||'رفع الصورة فشل';return;}
  toast('الصورة اتغيّرت على الموقع');
  ptImgSrc='';loadPageText(PT.page);
});
/* ---- الأدلة: إضافة/تعديل/حذف ---- */
var GL={builtin:[],custom:[],blocks:[],faq:[],slug:'',locked:false};
function glEl(id){return document.getElementById(id);}
function glPaintList(){
  var box=glEl('glList');if(!box)return;
  var rows=[];
  GL.custom.forEach(function(g){
    rows.push('<div style="display:flex;gap:8px;align-items:center;border:1px solid var(--line2);border-radius:8px;padding:6px 8px;margin:4px 0">'+
      '<span style="flex:1">'+h(g.h1||g.title||g.slug)+' <span class="muted" dir="ltr" style="font-size:11px">/guides/'+h(g.slug)+'</span>'+(g.locked?' · <span class="muted" style="font-size:11px">منشور</span>':'')+'</span>'+
      '<button class="ghost" type="button" data-gledit="'+h(g.slug)+'" style="padding:2px 8px">تعديل</button>'+
      '<button class="ghost" type="button" data-gldel="'+h(g.slug)+'" style="padding:2px 8px">حذف</button></div>');
  });
  GL.builtin.forEach(function(g){
    rows.push('<div style="display:flex;gap:8px;align-items:center;border:1px solid var(--line2);border-radius:8px;padding:6px 8px;margin:4px 0">'+
      '<span style="flex:1" class="muted">'+h(g.title||g.slug)+' <span dir="ltr" style="font-size:11px">'+h(g.path)+'</span>'+(g.hidden?' · مخفي':'')+'</span>'+
      '<button class="ghost" type="button" data-gltext="'+h(g.key)+'" style="padding:2px 8px">عدّل نصه</button>'+
      '<button class="ghost" type="button" data-gldel="'+h(g.slug)+'" data-glbuiltin="1" style="padding:2px 8px">'+(g.hidden?'رجّعه':'حذف')+'</button></div>');
  });
  box.innerHTML=rows.join('')||'<p class="muted">مفيش أدلة.</p>';
  [].forEach.call(box.querySelectorAll('[data-gledit]'),function(b){b.addEventListener('click',function(){glEdit(b.getAttribute('data-gledit'));});});
  [].forEach.call(box.querySelectorAll('[data-gltext]'),function(b){b.addEventListener('click',function(){loadPageText(b.getAttribute('data-gltext'));});});
  [].forEach.call(box.querySelectorAll('[data-gldel]'),function(b){b.addEventListener('click',function(){
    var slug=b.getAttribute('data-gldel'),builtin=b.getAttribute('data-glbuiltin')==='1';
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent=builtin?'حذف':'حذف';}},4000);return;}
    glDelete(slug);
  });});
}
function glPaintFaq(){
  var box=glEl('glFaq');if(!box)return;
  if(!GL.faq.length){box.innerHTML='<p class="muted" style="font-size:11px">مفيش أسئلة.</p>';return;}
  box.innerHTML=GL.faq.map(function(f,i){
    return '<div style="border:1px solid var(--line2);border-radius:10px;padding:8px;margin:6px 0">'+
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">'+
        '<span class="muted" style="font-size:11px">سؤال '+(i+1)+'</span>'+
        '<span style="display:flex;gap:4px">'+
          '<button class="ghost" type="button" data-glfup="'+i+'" style="padding:2px 8px">↑</button>'+
          '<button class="ghost" type="button" data-glfdn="'+i+'" style="padding:2px 8px">↓</button>'+
          '<button class="ghost" type="button" data-glfrm="'+i+'" style="padding:2px 8px">حذف</button>'+
        '</span></div>'+
      '<input class="tbox" data-glfq="'+i+'" value="'+h(f.q||'')+'" placeholder="السؤال">'+
      '<textarea class="tbox" data-glfa="'+i+'" rows="2" style="margin-top:4px" placeholder="الإجابة">'+h(f.a||'')+'</textarea>'+
    '</div>';
  }).join('');
  [].forEach.call(box.querySelectorAll('[data-glfq]'),function(t){t.addEventListener('input',function(){GL.faq[+t.getAttribute('data-glfq')].q=t.value;});});
  [].forEach.call(box.querySelectorAll('[data-glfa]'),function(t){t.addEventListener('input',function(){GL.faq[+t.getAttribute('data-glfa')].a=t.value;});});
  [].forEach.call(box.querySelectorAll('[data-glfup]'),function(b){b.addEventListener('click',function(){glFaqMove(+b.getAttribute('data-glfup'),-1);});});
  [].forEach.call(box.querySelectorAll('[data-glfdn]'),function(b){b.addEventListener('click',function(){glFaqMove(+b.getAttribute('data-glfdn'),1);});});
  [].forEach.call(box.querySelectorAll('[data-glfrm]'),function(b){b.addEventListener('click',function(){GL.faq.splice(+b.getAttribute('data-glfrm'),1);glPaintFaq();});});
}
function glFaqMove(i,d){var j=i+d;if(j<0||j>=GL.faq.length)return;var t=GL.faq[i];GL.faq[i]=GL.faq[j];GL.faq[j]=t;glPaintFaq();}
function glPaintBlocks(){
  var box=glEl('glBlocks');if(!box)return;
  if(!GL.blocks.length){box.innerHTML='<p class="muted">مفيش محتوى — ابدأ بفقرة.</p>';return;}
  box.innerHTML=GL.blocks.map(function(b,i){
    var tag=b.tag;
    if(tag==='img')return '<div style="border:1px solid var(--line2);border-radius:10px;padding:8px;margin:6px 0;display:flex;gap:8px;align-items:center">'+
      '<img src="'+h(b.src)+'" alt="" style="width:80px;height:56px;object-fit:cover;border-radius:8px;background:#222">'+
      '<span class="muted" style="flex:1;font-size:11px" dir="ltr">'+h(b.src)+'</span>'+
      '<button class="ghost" type="button" data-glup="'+i+'" style="padding:2px 8px">↑</button>'+
      '<button class="ghost" type="button" data-gldn="'+i+'" style="padding:2px 8px">↓</button>'+
      '<button class="ghost" type="button" data-glrm="'+i+'" style="padding:2px 8px">حذف</button></div>';
    var label={p:'فقرة',h2:'عنوان',h3:'عنوان صغير',li:'سطر قايمة'}[tag]||tag;
    return '<div style="border:1px solid var(--line2);border-radius:10px;padding:8px;margin:6px 0">'+
      '<div style="display:flex;gap:6px;align-items:center;justify-content:space-between;margin-bottom:4px">'+
        '<span class="muted" style="font-size:11px">'+label+'</span>'+
        '<span style="display:flex;gap:4px">'+
          '<button class="ghost" type="button" data-glup="'+i+'" style="padding:2px 8px">↑</button>'+
          '<button class="ghost" type="button" data-gldn="'+i+'" style="padding:2px 8px">↓</button>'+
          '<button class="ghost" type="button" data-glrm="'+i+'" style="padding:2px 8px">حذف</button>'+
        '</span></div>'+
      '<textarea class="tbox" data-glta="'+i+'" rows="2">'+h(b.ar||'')+'</textarea>'+
      '<details style="margin-top:4px"><summary class="muted" style="font-size:11px;cursor:pointer">الإنجليزي</summary>'+
      '<textarea class="tbox" data-glte="'+i+'" rows="2" dir="ltr" style="margin-top:4px">'+h(b.en||'')+'</textarea></details>'+
    '</div>';
  }).join('');
  [].forEach.call(box.querySelectorAll('[data-glta]'),function(t){t.addEventListener('input',function(){GL.blocks[+t.getAttribute('data-glta')].ar=t.value;});});
  [].forEach.call(box.querySelectorAll('[data-glte]'),function(t){t.addEventListener('input',function(){GL.blocks[+t.getAttribute('data-glte')].en=t.value;});});
  [].forEach.call(box.querySelectorAll('[data-glup]'),function(b){b.addEventListener('click',function(){glMove(+b.getAttribute('data-glup'),-1);});});
  [].forEach.call(box.querySelectorAll('[data-gldn]'),function(b){b.addEventListener('click',function(){glMove(+b.getAttribute('data-gldn'),1);});});
  [].forEach.call(box.querySelectorAll('[data-glrm]'),function(b){b.addEventListener('click',function(){GL.blocks.splice(+b.getAttribute('data-glrm'),1);glPaintBlocks();});});
}
function glMove(i,d){var j=i+d;if(j<0||j>=GL.blocks.length)return;var t=GL.blocks[i];GL.blocks[i]=GL.blocks[j];GL.blocks[j]=t;glPaintBlocks();}
function glFill(g){
  GL.slug=g?g.slug:'';GL.locked=!!(g&&g.locked);GL.blocks=(g&&g.blocks?JSON.parse(JSON.stringify(g.blocks)):[]);GL.faq=(g&&g.faq?JSON.parse(JSON.stringify(g.faq)):[]);
  glEl('glSlug').value=g?g.slug:'';glEl('glSlug').disabled=!!(g&&g.locked);
  glEl('glH1').value=g?(g.h1||''):'';glEl('glTitle').value=g?(g.title||''):'';
  glEl('glDesc').value=g?(g.desc||''):'';glEl('glTitleEn').value=g?(g.titleEn||''):'';glEl('glDescEn').value=g?(g.descEn||''):'';
  glPaintBlocks();glPaintFaq();
}
function glEdit(slug){var g=null;GL.custom.forEach(function(x){if(x.slug===slug)g=x;});glFill(g||null);}
async function glLoad(){
  var j;try{j=await api('guides/list');}catch(e){j=null;}
  if(!j||!j.ok)return;
  GL.builtin=j.builtin||[];GL.custom=j.custom||[];glPaintList();
}
function glGuide(){
  return {slug:glEl('glSlug').value.trim(),h1:glEl('glH1').value.trim(),title:glEl('glTitle').value.trim(),
    desc:glEl('glDesc').value.trim(),titleEn:glEl('glTitleEn').value.trim(),descEn:glEl('glDescEn').value.trim(),
    blocks:GL.blocks,faq:GL.faq,locked:GL.locked,datePublished:''};
}
async function glSave(){
  var e=glEl('glErr'),st=glEl('glState');if(e)e.textContent='';
  if(st)st.textContent='بحفظ…';
  var j;try{j=await api('guides/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({guide:glGuide(),prevSlug:GL.slug})});}catch(err){j=null;}
  if(st)st.textContent='—';
  if(!j||!j.ok){if(e)e.textContent=(j&&j.error)||'الحفظ فشل';return false;}
  GL.slug=j.guide.slug;GL.locked=!!j.guide.locked;
  if(st)st.textContent='اتحفظ · '+new Date().toLocaleTimeString('ar-EG');
  toast('الدليل اتحفظ على الموقع');glLoad();
  return true;
}
async function glDelete(slug){
  var j;try{j=await api('guides/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slug:slug})});}catch(e){j=null;}
  if(!j||!j.ok){toast((j&&j.error)||'الحذف فشل');return;}
  toast('اتشال من الموقع (لسه محتاج تثبيت في الريبو)');glLoad();
}
['glSave'].forEach(function(id){var b=glEl(id);if(b)b.addEventListener('click',function(){glSave();});});
var glPub=glEl('glPublish');
if(glPub)glPub.addEventListener('click',async function(){
  var ok=await glSave();if(!ok)return;
  var j;try{j=await api('guides/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slug:GL.slug})});}catch(e){j=null;}
  if(!j||!j.ok){toast((j&&j.error)||'التثبيت فشل');return;}
  toast(j.commitError?('اتحفظ، والتثبيت فشل: '+j.commitError):'اتثبّت في الريبو');
  glLoad();
});
var glNew=glEl('glNew');if(glNew)glNew.addEventListener('click',function(){glFill(null);});
var glAddFaq=glEl('glAddFaq');if(glAddFaq)glAddFaq.addEventListener('click',function(){GL.faq.push({q:'',a:''});glPaintFaq();});
var glAddP=glEl('glAddP');if(glAddP)glAddP.addEventListener('click',function(){GL.blocks.push({tag:'p',ar:'',en:''});glPaintBlocks();});
var glAddH2=glEl('glAddH2');if(glAddH2)glAddH2.addEventListener('click',function(){GL.blocks.push({tag:'h2',ar:'',en:''});glPaintBlocks();});
var glAddLi=glEl('glAddLi');if(glAddLi)glAddLi.addEventListener('click',function(){GL.blocks.push({tag:'li',ar:'',en:''});glPaintBlocks();});
var glAddImg=glEl('glAddImg');if(glAddImg)glAddImg.addEventListener('click',function(){var f=glEl('glImgFile');if(f){f.value='';f.click();}});
var glImgFile=glEl('glImgFile');
if(glImgFile)glImgFile.addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f)return;
  var e=glEl('glErr');if(e)e.textContent='';
  var data=await new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(String(r.result||''));};r.onerror=rej;r.readAsDataURL(f);});
  var j;try{j=await api('guides/image',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({b64:data.replace(/^data:[^,]*,/,''),name:f.name})});}catch(err){j=null;}
  if(!j||!j.ok){if(e)e.textContent=(j&&j.error)||'رفع الصورة فشل';return;}
  GL.blocks.push({tag:'img',src:j.path,alt:''});glPaintBlocks();toast('الصورة اترفعت');
});
/* ترتيب دليل الحماية في الفوتر */
var FG={links:[],loaded:false};
function paintFooterGuides(){
  var box=document.getElementById('fglist');if(!box)return;
  if(!FG.links.length){box.innerHTML='<p class="muted">مفيش لينكات.</p>';return;}
  box.innerHTML=FG.links.map(function(l,i){
    return '<div style="display:flex;gap:8px;align-items:center;border:1px solid var(--line2);border-radius:8px;padding:6px 8px;margin:4px 0">'+
      '<span style="flex:1">'+h(l.label)+'</span>'+
      '<span class="muted" dir="ltr" style="font-size:11px">'+h(l.href)+'</span>'+
      '<button class="ghost" type="button" data-fgup="'+i+'" style="padding:2px 8px">↑</button>'+
      '<button class="ghost" type="button" data-fgdn="'+i+'" style="padding:2px 8px">↓</button>'+
    '</div>';
  }).join('');
  [].forEach.call(box.querySelectorAll('[data-fgup]'),function(b){b.addEventListener('click',function(){fgMove(+b.getAttribute('data-fgup'),-1);});});
  [].forEach.call(box.querySelectorAll('[data-fgdn]'),function(b){b.addEventListener('click',function(){fgMove(+b.getAttribute('data-fgdn'),1);});});
}
function fgMove(i,d){
  var j=i+d;if(j<0||j>=FG.links.length)return;
  var t=FG.links[i];FG.links[i]=FG.links[j];FG.links[j]=t;paintFooterGuides();
}
async function loadFooterGuides(){
  if(FG.loaded)return;
  var box=document.getElementById('fglist');if(!box)return;
  var j;try{j=await api('pages/footer');}catch(e){j=null;}
  if(!j||!j.ok){box.innerHTML='<p class="muted">'+h((j&&j.error)||'مش عارف أقرا اللينكات — جرّب تحديث الصفحة')+'</p>';return;}
  FG.links=(j.links||[]).map(function(l){return {href:l.href,label:l.label};});FG.loaded=true;paintFooterGuides();
}
var fgsaveBtn=document.getElementById('fgsave');
if(fgsaveBtn)fgsaveBtn.addEventListener('click',async function(){
  var e=document.getElementById('fgerr');if(e)e.textContent='';
  var st=document.getElementById('fgstate');
  var b=this;b.disabled=true;if(st)st.textContent='بحفظ…';
  var order=FG.links.map(function(l){return l.href;});
  var j;try{j=await api('pages/footer/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({order:order})});}catch(err){j=null;}
  b.disabled=false;
  if(!j||!j.ok){if(st)st.textContent='—';if(e)e.textContent=(j&&j.error)||'الحفظ فشل';return;}
  if(st)st.textContent='اتحفظ · '+new Date().toLocaleTimeString('ar-EG');
  toast('ترتيب الفوتر اتحفظ');
});
document.getElementById('ptsave').addEventListener('click',async function(){
  var e=document.getElementById('pterr');e.textContent='';
  var st=document.getElementById('ptstate');
  var b=this;b.disabled=true;if(st)st.textContent='بحفظ…';
  var j;try{j=await api('pages/text/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({page:PT.page,ops:ptOps()})});}catch(err){j=null;}
  var jm=null;
  if(j&&j.ok){try{jm=await api('pages/meta/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({page:PT.page,meta:ptMeta()})});}catch(err){jm=null;}}
  b.disabled=false;
  if(!j||!j.ok){if(st)st.textContent='—';e.textContent=(j&&j.error)||'الحفظ فشل';return;}
  if(jm&&!jm.ok){if(st)st.textContent='—';e.textContent='الميتا محصلتش: '+((jm&&jm.error)||'');return;}
  /* المحرر بيفضل زي ما هو بعد الحفظ: مفيش إعادة قراية من السيرفر، عشان
     التخزين بياخد لحظة والمحرر كان بيرجع يعرض القيمة القديمة ويبان كأن
     الحفظ ضاع. بنأكد في الخلفية من غير ما نلمس اللي المستخدم كاتبه. */
  if(st)st.textContent='اتحفظ في المسودة · '+new Date().toLocaleTimeString('ar-EG');
  toast('اتحفظ في المسودة — دوس «انشر على الموقع» عشان يبان');
  var savedOps=JSON.stringify(ptOps());
  var tries=0;
  var chk=setInterval(async function(){
    tries++;
    var jj=null;
    try{jj=await ptApi('?page='+encodeURIComponent(PT.page||'privacy'));}catch(e){jj=null;}
    var okNow=!!(jj&&jj.ok&&jj.hasDraft);
    if(okNow||tries>=4){clearInterval(chk);}
    if(okNow&&st&&st.textContent.indexOf('اتحفظ')===0){st.textContent='المسودة محفوظة · '+new Date().toLocaleTimeString('ar-EG');}
  },4000);
});
document.getElementById('ptpreview').addEventListener('click',async function(){
  var e=document.getElementById('pterr');e.textContent='';
  var j;try{j=await api('pages/text/preview',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({page:PT.page,ops:ptOps()})});}catch(err){j=null;}
  if(!j||!j.ok){e.textContent=(j&&j.error)||'المعاينة فشلت';return;}
  /* نفس معاينة باقي الأجزاء: أوفرلاي بتلات مقاسات بدل تاب جديد. */
  if(typeof openPreview==='function')openPreview(j.url);else window.open(j.url,'_blank','noopener');
});
document.getElementById('ptreset').addEventListener('click',async function(){
  var b=this;
  if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='رجّع الصفحة لأصلها';}},4000);return;}
  b.dataset.armed='0';b.textContent='رجّع الصفحة لأصلها';
  /* «رجّع» بقى بيمسح المسودة ويرجّع المنشور — من غير ما يلمس اللي على الموقع. */
  var j;try{j=await api('pages/text/discard',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({page:PT.page})});}catch(err){j=null;}
  if(!j||!j.ok){toast((j&&j.error)||'مش عارف أرجّعها');return;}
  toast('المسودة اتمسحت — الصفحة زي المنشور');loadPageText(PT.page);
});
document.getElementById('ptpublish').addEventListener('click',async function(){
  var out=document.getElementById('ptpubout');
  var j;try{j=await api('pages/text/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({page:PT.page,ops:ptOps(),meta:ptMeta()})});}catch(err){j=null;}
  if(!j||!j.ok){toast((j&&j.error)||'النشر مش عارف يتم');return;}
  toast('اتنشر على الموقع');
  if(out)out.textContent=j.commitError?('اتنشر على الموقع، والكوميت في الريبو فشل: '+j.commitError):'اتثبّت في الريبو: '+((j.commit&&j.commit.url)||'');
  loadPageText(PT.page);
});

/* ---- التقييمات ---- */
var RV={agg:null,cards:[]};
async function loadReviews(){
  var j=await api('reviews');
  if(!j||!j.ok)return;
  RV.agg=Object.assign({},j.aggregate||{});
  RV.cards=(j.cards||[]).map(function(c){return Object.assign({},c);});
  document.getElementById('rvrating').value=RV.agg.rating==null?'':RV.agg.rating;
  document.getElementById('rvcount').value=RV.agg.count==null?'':RV.agg.count;
  document.getElementById('rvlisting').value=RV.agg.listing||'';
  document.getElementById('rvurl').value=RV.agg.url||'';
  document.getElementById('rvread').textContent=RV.agg.readAt?('آخر قراءة من جوجل: '+RV.agg.readAt+' — هيتحدث لوحده لما تنشر.'):'مفيش تاريخ قراءة محفوظ.';
  var st=document.getElementById('rvst');
  if(st){if(j.differs){st.textContent='فيه تعديلات مش منشورة';st.className='tstate dirty';}else{st.textContent='مفيش تعديلات';st.className='tstate';}}
  paintCards();
}
function paintCards(){
  var d=document.getElementById('rvlist');
  if(!d)return;
  d.innerHTML=RV.cards.map(function(c,i){
    return '<div class="srow" data-ci="'+i+'" style="grid-template-columns:1fr auto">'+
      '<div style="display:grid;gap:6px">'+
        '<div style="display:grid;grid-template-columns:1fr 90px 110px;gap:8px">'+
          '<input data-cf="name" value="'+h(c.name||'')+'" placeholder="الاسم">'+
          '<select data-cf="rating">'+[5,4,3,2,1].map(function(n){return '<option value="'+n+'"'+(String(c.rating)===String(n)?' selected':'')+'>'+n+' ★</option>';}).join('')+'</select>'+
          '<input data-cf="date" value="'+h(c.date||'')+'" placeholder="قبل أسبوعين">'+
        '</div>'+
        '<textarea data-cf="text" rows="2" placeholder="الكلام (سيبه فاضي لو تقييم من غير كلام)">'+h(c.text||'')+'</textarea>'+
      '</div>'+
      '<div class="sb"><button class="ghost" data-cup="'+i+'"'+(i===0?' disabled':'')+'>↑</button>'+
        '<button class="ghost" data-cdown="'+i+'"'+(i===RV.cards.length-1?' disabled':'')+'>↓</button>'+
        '<button class="ghost" data-cdel="'+i+'">حذف</button></div></div>';
  }).join('')||'<p class="muted">مفيش كروت.</p>';
  [].forEach.call(d.querySelectorAll('[data-cf]'),function(inp){
    inp.addEventListener('input',function(){
      var row=inp.closest('[data-ci]'),i=+row.getAttribute('data-ci');
      RV.cards[i][inp.getAttribute('data-cf')]=inp.value;
    });
    inp.addEventListener('change',function(){
      var row=inp.closest('[data-ci]'),i=+row.getAttribute('data-ci');
      RV.cards[i][inp.getAttribute('data-cf')]=inp.value;
    });
  });
  [].forEach.call(d.querySelectorAll('[data-cup]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-cup');if(i<1)return;var a=RV.cards.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;RV.cards=a;paintCards();});});
  [].forEach.call(d.querySelectorAll('[data-cdown]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-cdown');if(i>=RV.cards.length-1)return;var a=RV.cards.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;RV.cards=a;paintCards();});});
  [].forEach.call(d.querySelectorAll('[data-cdel]'),function(b){b.addEventListener('click',function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    RV.cards.splice(+b.getAttribute('data-cdel'),1);paintCards();});});
}
function rvPayload(){
  return {
    aggregate:{
      rating:document.getElementById('rvrating').value,
      count:document.getElementById('rvcount').value,
      listing:document.getElementById('rvlisting').value,
      url:document.getElementById('rvurl').value,
      readAt:(RV.agg&&RV.agg.readAt)||''
    },
    cards:RV.cards.map(function(c){return {id:c.id||'',name:c.name||'',rating:c.rating,date:c.date||'',text:c.text||''};})
  };
}
document.getElementById('rvadd').addEventListener('click',function(){
  RV.cards.push({name:'',rating:5,date:'',text:''});paintCards();
});
document.getElementById('rvsave').addEventListener('click',async function(){
  var b=this,e=document.getElementById('rverr');e.textContent='';b.disabled=true;
  var j=await api('reviews/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(rvPayload())});
  b.disabled=false;
  if(j&&j.ok){toast('المسودة اتحفظت');loadReviews();}else e.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('rvreset').addEventListener('click',async function(){
  var j=await api('reviews/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للمنشور');loadReviews();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('rvpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('rvpubout');b.disabled=true;
  var j=await api('reviews/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(rvPayload())});
  b.disabled=false;
  e.className='pub on';
  if(!j||!j.ok){e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.innerHTML=pubOk(j,'الملفين اتكتبوا في كوميت واحد واتنشروا.','الملفين اتنشروا على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">الموقع بيتغير بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
  loadReviews();
});

/* ---- الأكثر مبيعاً وقسم الكهربا ---- */
/* النشر بيكتب في التخزين (published:v1) عشان الموقع يتغير فورًا، وبيعمل كوميت في
   الريبو عشان التغيير يفضل. الاتنين مش زيهم: الديبلوي بيعيد تعبئة التخزين من
   الريبو وبيمسح live:v1 (شوف .github/workflows/deploy-worker.yml، خطوة
   «Seed KV from the repo»). يعني التغيير اللي ما اتسجلش في الريبو بيتشال مع أول
   ديبلوي جديد. الكلام ده لازم يوصله في وشه، مش في باراجراف ملايكد في الآخر. */
function saveWarn(msg){
  var el=document.getElementById('savewarn');
  if(!el){
    el=document.createElement('div');el.id='savewarn';
    el.style.cssText='position:fixed;inset-inline:0;top:0;z-index:99999;background:#8a1c1c;color:#fff;padding:14px 16px;font:600 15px/1.6 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.4);display:flex;gap:12px;align-items:flex-start';
    document.body.appendChild(el);
  }
  el.innerHTML='<span style="flex:1">'+h(msg)+'</span>'+
    '<button type="button" style="background:#fff;color:#8a1c1c;border:0;border-radius:8px;padding:7px 12px;font:inherit;cursor:pointer">فهمت</button>';
  el.querySelector('button').onclick=function(){el.remove();};
}
function commitReason(err){
  var m=String(err||'');
  if(/guard-shrink/.test(m)){
    var p=m.replace(/^.*guard-shrink\s*/,'').trim();
    return 'الكوميت اترفض قبل ما يتعمل: التغيير ده كان هيشيل جزء كبير من الملف ('+p+'). ده مش تعديل عادي، فمتحفظش.';
  }
  return 'سبب فشل الكوميت: '+m;
}
function pubOk(j,repoText,liveText){
  var failed=!!(j&&j.commitError);
  if(!failed){
    return '<p class="ok">'+repoText+'</p>'+
      (j&&j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'');
  }
  saveWarn('اتنشر على الموقع — النسخة الاحتياطية في جيت لسه.');
  toast('اتنشر على الموقع');
  return '<p class="ok">اتنشر على الموقع — النسخة الاحتياطية في جيت لسه.</p>'+
    '<p style="margin:10px 0 0"><button class="primary" type="button" data-retry="1">جرّب تاني</button></p>'+
    '<details style="margin:8px 0 0"><summary class="muted" style="cursor:pointer;font-size:12px">تفاصيل</summary><p class="muted" style="margin:6px 0 0;font-size:12px">'+h(commitReason(j.commitError))+'</p></details>';
}
var FT={featured:[],electric:[],title:{ar:'',en:''}};
function paintKeyList(hostId,arr,attr){
  var d=document.getElementById(hostId);
  if(!d)return;
  d.innerHTML=arr.map(function(x,i){
    return '<div class="srow" data-k="'+i+'" style="grid-template-columns:1fr auto">'+
      '<div class="sn"><b>'+h(x.ar||x.key)+(x.known?'':' <span class="badge">مش في الكتالوج</span>')+'</b><span dir="ltr">'+h(x.key)+'</span></div>'+
      '<div class="sb"><button class="ghost" data-'+attr+'up="'+i+'"'+(i===0?' disabled':'')+'>↑</button>'+
      '<button class="ghost" data-'+attr+'down="'+i+'"'+(i===arr.length-1?' disabled':'')+'>↓</button>'+
      '<button class="ghost" data-'+attr+'del="'+i+'">شيل</button></div></div>';
  }).join('')||'<p class="muted">فاضي.</p>';
  [].forEach.call(d.querySelectorAll('[data-'+attr+'up]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-'+attr+'up');if(i<1)return;var a=arr.slice();var t=a[i-1];a[i-1]=a[i];a[i]=t;arr.splice(0,arr.length);Array.prototype.push.apply(arr,a);paintFeatured();});});
  [].forEach.call(d.querySelectorAll('[data-'+attr+'down]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-'+attr+'down');if(i>=arr.length-1)return;var a=arr.slice();var t=a[i+1];a[i+1]=a[i];a[i]=t;arr.splice(0,arr.length);Array.prototype.push.apply(arr,a);paintFeatured();});});
  [].forEach.call(d.querySelectorAll('[data-'+attr+'del]'),function(b){b.addEventListener('click',function(){
    arr.splice(+b.getAttribute('data-'+attr+'del'),1);paintFeatured();});});
}
function paintFeatured(){
  paintKeyList('ftlist',FT.featured,'ft');
  paintKeyList('evlist',FT.electric,'ev');
  var c=document.getElementById('evcount');
  if(c)c.textContent=FT.electric.length+' عربية';
}
async function loadFeatured(){
  var j=await api('featured');
  if(!j||!j.ok)return;
  FT.featured=(j.featured||[]).map(function(x){return Object.assign({},x);});
  FT.electric=(j.electric||[]).map(function(x){return Object.assign({},x);});
  FT.title=Object.assign({ar:'',en:''},j.title||{});
  document.getElementById('ftar').value=FT.title.ar||'';
  document.getElementById('ften').value=FT.title.en||'';
  var st=document.getElementById('ftst');
  if(st){if(j.differs){st.textContent='فيه تعديلات مش منشورة';st.className='tstate dirty';}else{st.textContent='مفيش تعديلات';st.className='tstate';}}
  paintFeatured();
}
async function ftSearch(q,hostId,onPick){
  var host=document.getElementById(hostId);
  if(!host)return;
  if(!q){host.innerHTML='';return;}
  var j=await api('cars/rows?q='+encodeURIComponent(q));
  if(!j||!j.ok)return;
  host.innerHTML=(j.rows||[]).slice(0,8).map(function(r,i){
    return '<button type="button" class="ghost" data-ftpick="'+i+'" style="width:100%;text-align:start">'+h(r.ar||r.name)+' <span class="muted" dir="ltr" style="font-size:11px">'+h(r.brandId+'/'+r.id)+'</span></button>';
  }).join('')||'<p class="muted">مفيش نتائج.</p>';
  var rows=j.rows||[];
  [].forEach.call(host.querySelectorAll('[data-ftpick]'),function(b){
    b.addEventListener('click',function(){
      var r=rows[+b.getAttribute('data-ftpick')];
      onPick({key:r.brandId+'/'+r.id,ar:r.ar||r.name,known:true});
      host.innerHTML='';
    });
  });
}
document.getElementById('ftq').addEventListener('input',function(){
  var v=this.value.trim();
  ftSearch(v,'ftres',function(x){FT.featured.push(x);document.getElementById('ftq').value='';paintFeatured();});
});
document.getElementById('evq').addEventListener('input',function(){
  var v=this.value.trim();
  ftSearch(v,'evres',function(x){FT.electric.push(x);document.getElementById('evq').value='';paintFeatured();});
});
function ftPayload(){
  return {
    featured:FT.featured.map(function(x){return x.key;}),
    electric:FT.electric.map(function(x){return x.key;}),
    title:{ar:document.getElementById('ftar').value,en:document.getElementById('ften').value}
  };
}
document.getElementById('ftsave').addEventListener('click',async function(){
  var b=this,e=document.getElementById('fterr');e.textContent='';b.disabled=true;
  var j=await api('featured/draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(ftPayload())});
  b.disabled=false;
  if(j&&j.ok){toast('المسودة اتحفظت');loadFeatured();}else e.textContent=(j&&j.error)||'مش عارف أحفظ';
});
document.getElementById('ftreset').addEventListener('click',async function(){
  var j=await api('featured/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){toast('رجعت للمنشور');loadFeatured();}else toast((j&&j.error)||'مش عارف');
});
document.getElementById('ftpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('ftpubout');b.disabled=true;
  var j=await api('featured/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(ftPayload())});
  b.disabled=false;
  e.className='pub on';
  if(!j||!j.ok){e.innerHTML='<p class="err">'+h((j&&j.error)||'النشر فشل')+'</p>';return;}
  e.innerHTML=pubOk(j,'الشريط وقسم الكهربا اتحفظوا في الريبو واتنشروا.','الشريط وقسم الكهربا اتنشروا على الموقع.')+
    (j.commit&&j.commit.url?'<p style="margin:6px 0 0"><a href="'+h(j.commit.url)+'" target="_blank" rel="noopener">شوف الكوميت في جيتهاب ←</a></p>':'')+
    '<p class="muted" style="margin-top:8px">الموقع بيتغير بعد ما الديبلوي يخلص (حوالي دقيقة).</p>';
  loadFeatured();
});

/* ---- أقسام الرئيسية ---- */
var HOME={sections:{},shipped:{}};
async function loadHome(){
  var j=await api('home');
  if(!j||!j.ok)return;
  HOME=j;
  var cur=(j.sections&&j.sections.material&&j.sections.material.fields)||null;
  var base=(j.shipped&&j.shipped.material&&j.shipped.material.fields)||{};
  var f=cur||base;
  document.getElementById('hmh2').value=(f.h2&&f.h2.ar)||'';
  document.getElementById('hmh2en').value=(f.h2&&f.h2.en)||'';
  document.getElementById('hmp').value=(f.p&&f.p.ar)||'';
  document.getElementById('hmpen').value=(f.p&&f.p.en)||'';
  document.getElementById('hmmore').value=(f.more&&f.more.ar)||'';
  var st=document.getElementById('hmst');
  if(st){st.textContent=(j.sections&&j.sections.material)?'فيه تعديل منشور':'زي الملف';st.className='tstate'+((j.sections&&j.sections.material)?' dirty':'');}
  loadHomeHealth();
}
async function loadHomeHealth(){
  var host=document.getElementById('hmhealth');
  if(!host)return;
  var j=await api('home/health');
  if(!j||!j.ok){host.innerHTML='<p class="muted">مش عارف أقرا السجل.</p>';return;}
  var ev=(j.fallbacks||[]).slice(0,8);
  if(!ev.length){host.innerHTML='<p class="muted">مفيش حاجة مسجلة.</p>';return;}
  host.innerHTML=ev.map(function(e){
    return '<div class="srow" style="grid-template-columns:1fr"><div class="sn"><b>'+h(e.at||'')+'</b><span>'+h(e.reason||'')+'</span><span class="muted">اتخدم: '+(e.served==='last-good'?'آخر نسخة ناجحة':'ملف الصفحة')+'</span></div></div>';
  }).join('');
}
document.getElementById('hmreload').addEventListener('click',function(){loadHome();});
document.getElementById('hmpublish').addEventListener('click',async function(){
  var b=this,e=document.getElementById('hmerr'),out=document.getElementById('hmpubout');
  e.textContent='';out.innerHTML='';b.disabled=true;
  var payload={sections:{material:{kind:'material',order:1,visible:true,fields:{
    h2:{ar:document.getElementById('hmh2').value,en:document.getElementById('hmh2en').value},
    p:{ar:document.getElementById('hmp').value,en:document.getElementById('hmpen').value},
    more:{ar:document.getElementById('hmmore').value,en:document.getElementById('hmmore').value}
  }}}};
  var j=await api('home/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
  b.disabled=false;
  if(!j||!j.ok){e.textContent=(j&&j.error)||'النشر فشل';return;}
  out.innerHTML=pubOk(j,'القسم اتحفظ في الريبو واتنشر.','القسم اتنشر على الموقع.')+'<p class="muted" style="margin-top:8px">الصفحة بتتغير على طول، مفيش ديبلوي مستني.</p>';
  loadHome();
});

/* ---- الصلاحيات ---- */
function myPerms(){return (S.state&&S.state.me&&S.state.me.perms)||[];}
function isOwner(){return myPerms().indexOf('*')>-1;}
function has(p){return isOwner()||myPerms().indexOf(p)>-1;}
function permLabel(id){
  var list=(S.state&&S.state.perms)||[];
  for(var i=0;i<list.length;i++)if(list[i].id===id)return list[i].ar;
  return id;
}
var AREA_LABEL={catalogdb:'الكتالوج والباقات',bookings:'الحجوزات والمواعيد',zina:'شكل الموقع',prices:'الأسعار',stock:'المخزون',bookform:'خانات فورم الحجز',orders:'الطلبات',stats:'أرقام الموقع',cars:'الكتالوج',brands:'الماركات',pieces:'قطع الكيت',photos:'صور الصالون',gallery:'سابقة الأعمال',slides:'الشرائح اللي بتتقلب',banners:'الإعلانات في الصفحات',reviews:'التقييمات',faq:'الأسئلة الشائعة',texts:'كلام الموقع',texts2:'كلام الصفحات',warranty:'الضمان',seo:'ظهور الموقع في جوجل',users:'الناس اللي بتدخل البانل',settings:'أقسام الموقع',index:'فهرس الموقع',system:'إعدادات متقدمة',home:'الصفحة الرئيسية',featured:'الأكثر مبيعاً',theme:'الألوان',fonts:'الخطوط',sitedata:'تليفونات ولينكات التواصل',chrome:'القائمة وروابط الفوتر',notlisted:'فورم «العربية مش موجودة»',popup:'بوب أب الخصم',occasions:'الزينة — المناسبات',beforeafter:'قبل/بعد',screens:'قسم الشاشات والعدادات',shape:'شكل الموقع',shipping:'محافظات الشحن',install:'مناطق التركيب'};

/* صفحة الأرقام: نداء واحد بيجيب كل حاجة، وكل رقم بيتحط في مكانه. */
var NUMBERS_LOADED=false;
async function loadNumbers(){
  if(NUMBERS_LOADED)return;
  NUMBERS_LOADED=true;
  var set=function(id,v){var e=document.getElementById(id);if(e)e.textContent=v;};
  var j;
  try{j=await api('numbers');}catch(e){j=null;}
  if(!j||!j.ok){
    set('nnote','مش قادر أقرا الأرقام دلوقتي. جرّب تحديث الصفحة.');
    ['n7','n30','nm','nw'].forEach(function(id){set(id,'—');});
    return;
  }
  /* فتحات الصفحات: كلاودفلير عندها الأرقام الحقيقية (متصفحات حقيقية والبوتس
     مستبعدة)، وعدّادنا احتياطي لو التحليلات مش راجية. مفيش «—» غير لما
     الاتنين يقعوا، وساعتها بنقول السبب. */
  var a7=null,a30=null;
  try{a7=await api('analytics?days=7');}catch(e){a7=null;}
  try{a30=await api('analytics?days=30');}catch(e){a30=null;}
  var putViews=function(id,idn,a,c){
    if(a&&a.ok&&typeof a.pageViews==='number'){
      set(id,fmt(a.pageViews));
      set(idn,'من كلاودفلير · '+a.from+' → '+a.to);
    }else if(c&&typeof c.opens==='number'){
      set(id,fmt(c.opens));
      set(idn,'من عدّادنا · '+c.days+' يوم فيه بيانات');
    }else{
      set(id,'—');
      set(idn,'مفيش مصدر زيارات شغال دلوقتي'+(j.viewsError?' ('+j.viewsError+')':''));
    }
  };
  putViews('n7','n7d',a7,j.views&&j.views.week);
  putViews('n30','n30d',a30,j.views&&j.views.month);
  set('nm',j.models.catalogue);
  set('nmb',(typeof j.models.plated==='number'?'منهم '+j.models.plated+' عليهم رسمة':'')+(j.models.panel?' · '+j.models.panel+' من اللوحة':''));
  set('nw',(typeof j.warranty==='number'?j.warranty:'—'));
  set('nnote','مرات النشر من اللوحة: '+(j.publish&&typeof j.publish.count==='number'?j.publish.count:'—')+' · النهاردة '+j.day);
}


/* ---------- البانرات ---------- */
var B={items:[],positions:[],pages:[],allOff:false,edit:null,file:null,crop:{x:50,y:50}};
async function loadBanners(){
  var j;try{j=await api('banners');}catch(e){j=null;}
  if(!j||!j.ok){var st=document.getElementById('ballstate');if(st)st.textContent='مش قادر أقرا البانرات دلوقتي';return;}
  B.items=j.items||[];B.positions=j.positions||[];B.pages=j.pages||[];B.allOff=!!j.allOff;
  var pos=document.getElementById('bpos');
  if(pos&&!pos.options.length)pos.innerHTML=B.positions.map(function(p){return '<option value="'+h(p.id)+'">'+h(p.ar)+'</option>';}).join('');
  var pg=document.getElementById('bpage');
  if(pg&&!pg.options.length)pg.innerHTML=B.pages.map(function(p){return '<option value="'+h(p[0])+'">'+h(p[1])+'</option>';}).join('');
  var box=document.getElementById('bpages');
  if(box)box.innerHTML=B.pages.map(function(p){
    return '<label style="display:flex;gap:8px;align-items:center;padding:6px 0"><input type="checkbox" data-bpage="'+h(p[0])+'" style="width:auto"> '+h(p[1])+'</label>';
  }).join('');
  paintBanners();
}
function paintBanners(){
  var st=document.getElementById('ballstate');
  if(st)st.textContent=B.allOff?'كل البانرات مقفولة دلوقتي - مفيش حاجة بتظهر على الموقع':'البانرات شغالة حسب كل بانر';
  var l=document.getElementById('blist');if(!l)return;
  if(!B.items.length){l.innerHTML='<p class="muted">مفيش بانرات لسه.</p>';return;}
  var posAr={};(B.positions||[]).forEach(function(p){posAr[p.id]=p.ar;});
  var pageAr={};(B.pages||[]).forEach(function(p){pageAr[p[0]]=p[1];});
  l.innerHTML=B.items.map(function(b,i){
    var sc=b.scope||{type:'all'};
    var scTxt=sc.type==='all'?'كل الصفحات':sc.type==='one'?('صفحة: '+(pageAr[sc.page]||sc.page)):('صفحات: '+((sc.pages||[]).map(function(x){return pageAr[x]||x;}).join('، ')));
    return '<div class="srow" style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--line2)">'+
      '<div style="display:flex;gap:10px;align-items:center;min-width:0">'+
      '<img src="/assets/img/banners/'+h(b.file)+'" alt="" style="width:64px;height:40px;object-fit:cover;border-radius:6px">'+
      '<div style="min-width:0"><b style="display:block">'+h(b.title||b.file)+'</b>'+
      '<span class="muted" style="font-size:12px">'+h(posAr[b.pos]||b.pos)+' · '+h(scTxt)+' · '+(b.on?'شغّال':'مقفول')+'</span></div></div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap">'+
      '<button class="ghost" data-btoggle="'+i+'" type="button">'+(b.on?'اقفله':'شغّله')+'</button>'+
      '<button class="ghost" data-bedit="'+i+'" type="button">تعديل</button>'+
      '<button class="ghost" data-bdel="'+i+'" type="button">حذف</button></div></div>';
  }).join('');
  [].forEach.call(l.querySelectorAll('[data-btoggle]'),function(b){b.addEventListener('click',async function(){
    var it=Object.assign({},B.items[+b.getAttribute('data-btoggle')]);it.on=!it.on;
    await api('banners/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:it})});
    loadBanners();
  });});
  [].forEach.call(l.querySelectorAll('[data-bedit]'),function(b){b.addEventListener('click',function(){
    var it=B.items[+b.getAttribute('data-bedit')];if(!it)return;
    B.edit=it;document.getElementById('bpos').value=it.pos;
    document.getElementById('blink').value=it.link||'';
    document.getElementById('btitle').value=it.title||'';
    var ba=document.getElementById('balt');if(ba)ba.value=it.altAr||'';
    var be=document.getElementById('balten');if(be)be.value=it.altEn||'';
    var sc=it.scope||{type:'all'};document.getElementById('bscope').value=sc.type;
    document.getElementById('bonepage').hidden=sc.type!=='one';
    document.getElementById('bsomepages').hidden=sc.type!=='some';
    if(sc.type==='one')document.getElementById('bpage').value=sc.page||'';
    if(sc.type==='some')[].forEach.call(document.querySelectorAll('[data-bpage]'),function(c){c.checked=(sc.pages||[]).indexOf(c.getAttribute('data-bpage'))>-1;});
    B.file=it.file;B.crop=it.crop||{x:50,y:50};
    var im=document.getElementById('bcropimg');im.src='/assets/img/banners/'+it.file;
    document.getElementById('bcrop').hidden=false;
    document.getElementById('bcropdot').style.left=B.crop.x+'%';
    document.getElementById('bcropdot').style.top=B.crop.y+'%';
    document.getElementById('bcancel').hidden=false;
    document.getElementById('bpos').scrollIntoView({block:'center'});
  });});
  [].forEach.call(l.querySelectorAll('[data-bdel]'),function(b){b.addEventListener('click',async function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    await api('banners/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:B.items[+b.getAttribute('data-bdel')].id})});
    loadBanners();
  });});
}
document.getElementById('bscope').addEventListener('change',function(){
  document.getElementById('bonepage').hidden=this.value!=='one';
  document.getElementById('bsomepages').hidden=this.value!=='some';
});
document.getElementById('bdrop').addEventListener('click',function(){document.getElementById('bfile').click();});
document.getElementById('bfile').addEventListener('change',function(){
  var f=this.files&&this.files[0];if(!f)return;
  var isVid=/^video\//.test(f.type||'')||/\.(mp4|mov|webm|m4v)$/i.test(f.name||'');
  var busy=document.getElementById('bbusy'),err=document.getElementById('berr');
  var vp=document.getElementById('bvidprev'),cr=document.getElementById('bcrop');
  err.textContent='';
  /* معاينة فورية من الملف نفسه قبل ما يرفع — المستخدم يشوف الفيديو على طول */
  if(isVid&&vp){cr.hidden=true;vp.hidden=false;vp.src=URL.createObjectURL(f);vp.muted=true;vp.playsInline=true;}
  var capMB=isVid?100:6;
  var mb=Math.round(f.size/1048576*10)/10;
  if(f.size>capMB*1048576){
    busy.textContent='';
    err.textContent='الملف '+mb+' ميجا، والمسموح '+capMB+' ميجا. '+(isVid?'قصّر المقطع أو اختار جودة أقل.':'صغّر الصورة.');
    return;
  }
  var x=new XMLHttpRequest();
  x.open('POST','/api/admin/upload?dest=banner');
  x.setRequestHeader('x-inshield','1');
  x.setRequestHeader('content-type',f.type||(isVid?'video/mp4':'image/png'));
  x.upload.onprogress=function(e){
    if(e.lengthComputable){var pc=Math.round(e.loaded*100/e.total);busy.textContent=(isVid?'برفع الفيديو… ':'برفع الصورة… ')+pc+'%';}
  };
  x.onload=function(){
    busy.textContent='';
    var j=null;try{j=JSON.parse(x.responseText);}catch(e2){}
    if(!j||!j.ok){
      err.textContent=(j&&j.error)||('الرفع فشل ('+x.status+'). اتأكد من النت وجرّب تاني.');
      return;
    }
    B.file=j.file;B.isVideo=isVid;
    if(isVid){cr.hidden=true;if(vp){vp.hidden=false;vp.src=j.url;}}
    else{if(vp){vp.hidden=true;vp.removeAttribute('src');}document.getElementById('bcropimg').src=j.url;cr.hidden=false;}
    err.textContent='';
  };
  x.onerror=function(){busy.textContent='';err.textContent='الرفع فشل — اتأكد من النت وجرّب تاني.';};
  busy.textContent=isVid?'برفع الفيديو… 0%':'برفع الصورة… 0%';
  x.send(f);
});
document.getElementById('bposterfile').addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f)return;
  var busy=document.getElementById('bbusy');busy.textContent='برفع صورة الغلاف…';
  var r,j;
  try{r=await fetch('/api/admin/upload?dest=banner',{method:'POST',headers:{'x-inshield':'1','content-type':f.type||'image/png'},body:f});j=await r.json();}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){document.getElementById('berr').textContent=(j&&j.error)||'رفع الغلاف فشل';return;}
  B.poster=j.file;
  var vp=document.getElementById('bvidprev');if(vp)vp.poster=j.url;
  document.getElementById('berr').textContent='';
});
document.getElementById('bcrop').addEventListener('click',function(ev){
  var r=this.getBoundingClientRect();
  var x=Math.max(0,Math.min(100,Math.round((ev.clientX-r.left)/r.width*100)));
  var y=Math.max(0,Math.min(100,Math.round((ev.clientY-r.top)/r.height*100)));
  B.crop={x:x,y:y};
  document.getElementById('bcropdot').style.left=x+'%';
  document.getElementById('bcropdot').style.top=y+'%';
});
document.getElementById('bcancel').addEventListener('click',function(){
  B.edit=null;B.file=null;B.crop={x:50,y:50};
  document.getElementById('blink').value='';document.getElementById('btitle').value='';
  var ba2=document.getElementById('balt');if(ba2)ba2.value='';
  var be2=document.getElementById('balten');if(be2)be2.value='';
  B.poster=null;B.isVideo=false;
  document.getElementById('bcrop').hidden=true;document.getElementById('bfile').value='';
  var vp0=document.getElementById('bvidprev');if(vp0){vp0.hidden=true;vp0.removeAttribute('src');vp0.removeAttribute('poster');}
  var pf0=document.getElementById('bposterfile');if(pf0)pf0.value='';
  this.hidden=true;document.getElementById('berr').textContent='';
});
document.getElementById('bsave').addEventListener('click',async function(){
  var err=document.getElementById('berr'),busy=document.getElementById('bbusy');
  err.textContent='';
  if(!B.file){err.textContent='ارفع صورة البانر الأول.';return;}
  var sc={type:document.getElementById('bscope').value};
  if(sc.type==='one')sc.page=document.getElementById('bpage').value;
  if(sc.type==='some')sc.pages=[].slice.call(document.querySelectorAll('[data-bpage]')).filter(function(c){return c.checked;}).map(function(c){return c.getAttribute('data-bpage');});
  var item={id:B.edit?B.edit.id:undefined,title:document.getElementById('btitle').value.trim(),
    altAr:((document.getElementById('balt')||{}).value||'').trim(),altEn:((document.getElementById('balten')||{}).value||'').trim(),
    file:B.file,poster:B.poster||'',link:document.getElementById('blink').value.trim(),
    pos:document.getElementById('bpos').value,scope:sc,on:B.edit?!!B.edit.on:true,crop:B.crop};
  busy.textContent='بحفظ…';
  var j;try{j=await api('banners/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:item})});}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){err.textContent=(j&&j.error)||'الحفظ فشل';return;}
  toast(B.edit?'البانر اتحدّث':'البانر اتضاف — شغّله من القايمة لو مش شغّال');
  document.getElementById('bcancel').click();
  loadBanners();
});
document.getElementById('balloff').addEventListener('click',async function(){
  var j;try{j=await api('banners/off',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({allOff:!B.allOff})});}catch(e){j=null;}
  if(j&&j.ok)loadBanners();
});


/* ---------- الأقسام ---------- */
var SE={items:[],edit:null,imgs:[]};
/* الكتالوج: كل موديل في شاشة واحدة، بحث محلي فوري، سعر وحالة على الصف. */
var CX={rows:[],cap:200};
async function loadCatalogue(){
  var tb=document.getElementById('cxtb');if(!tb)return;
  var j;try{j=await api('catalogue');}catch(e){j=null;}
  if(!j||!j.ok){tb.innerHTML='<tr><td colspan="6" class="muted">'+h((j&&j.error)||'مش عارف أقرا الكتالوج')+'</td></tr>';return;}
  CX.rows=j.rows||[];
  paintCatalogue();
}
function paintCatalogue(){
  var tb=document.getElementById('cxtb');if(!tb)return;
  var q=String((document.getElementById('cxq')||{}).value||'').trim().toLowerCase();
  var all=CX.rows.filter(function(r){
    if(!q)return true;
    return (r.id+' '+r.name+' '+r.ar+' '+r.brand+' '+r.brandAr+' '+r.years).toLowerCase().indexOf(q)>-1;
  });
  var hid=CX.rows.filter(function(r){return r.hidden;}).length;
  var cnt=document.getElementById('cxcount');if(cnt)cnt.textContent=all.length+' من '+CX.rows.length;
  var note=document.getElementById('cxnote');
  if(note)note.textContent=(hid?hid+' موديل مخفي · ':'')+(all.length>CX.cap?'بيبان أول '+CX.cap+' - ضيّق البحث':'كل النتايج بتبان');
  var rows=all.slice(0,CX.cap);
  if(!rows.length){tb.innerHTML='<tr><td colspan="6" class="muted">مفيش نتايج.</td></tr>';return;}
  tb.innerHTML=rows.map(function(r,i){
    return '<tr'+(r.hidden?' style="opacity:.55"':'')+'><td>'+h(r.brandAr||r.brand)+'</td><td><b>'+h(r.name)+'</b>'+
      '<div class="muted" dir="ltr" style="font-size:12.5px;letter-spacing:.3px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;margin-top:3px">'+h(r.id)+'</div></td>'+
      '<td dir="ltr">'+h(r.years||'—')+'</td><td>'+(r.plate?'✓':'<span class="muted">اسألنا</span>')+'</td>'+
      '<td>'+priceCell(r.handle||r.id)+'</td>'+
      '<td style="white-space:nowrap">'+(r.hidden?'<span class="muted">مخفي</span> ':'')+
      '<button class="ghost" data-cxhide="'+i+'" type="button">'+(r.hidden?'رجّعه':'اخفيه')+'</button></td></tr>';
  }).join('');
  [].forEach.call(tb.querySelectorAll('input[data-price]'),function(inp){
    inp.addEventListener('change',function(){savePrice(inp.getAttribute('data-price'),inp.value);});
  });
  [].forEach.call(tb.querySelectorAll('input[data-priceshow]'),function(cb){
    cb.addEventListener('change',function(){var hh=cb.getAttribute('data-priceshow');savePrice(hh,(PR[hh]||{}).v||'',cb.checked);});
  });
  [].forEach.call(tb.querySelectorAll('[data-cxhide]'),function(b){b.addEventListener('click',async function(){
    var r=rows[+b.getAttribute('data-cxhide')];if(!r)return;
    b.disabled=true;
    var j;try{j=await api('catalogue/hide',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:r.id,hidden:!r.hidden})});}catch(e){j=null;}
    b.disabled=false;
    if(!j||!j.ok){toast((j&&j.error)||'مش عارف أغيّر حالة الموديل');return;}
    r.hidden=!!j.hidden;
    toast(r.hidden?'اتشال من الكتالوج':'رجع للكتالوج');
    paintCatalogue();
  });});
}
document.getElementById('cxq').addEventListener('input',paintCatalogue);
document.getElementById('cxadd').addEventListener('click',function(){
  var f=document.getElementById('add');if(f){showArea('cars');f.scrollIntoView({block:'center'});var b=document.getElementById('brand');if(b)b.focus();}
});

/* فهرس الموقع: قايمة واحدة لكل قسم، والصف بيفتح شاشة تعديله. */
var IX={rows:[]};
async function loadIndex(){
  var tb=document.getElementById('ixtb');if(!tb)return;
  var j;try{j=await api('index');}catch(e){j=null;}
  if(!j||!j.ok){tb.innerHTML='<tr><td colspan="4" class="muted">'+h((j&&j.error)||'مش عارف أقرا الفهرس')+'</td></tr>';return;}
  IX.rows=j.rows||[];
  tb.innerHTML=IX.rows.map(function(r,i){
    var act=r.go?'<button class="ghost" data-ixgo="'+i+'" type="button">'+h(r.edit||AREA_LABEL[r.go]||'افتح')+'</button>':'<span class="muted">مفيش شاشة تعديل</span>';
    return '<tr><td><b>'+h(r.name)+'</b></td><td dir="ltr">'+h(r.path)+'</td><td>'+h(r.state||'')+'</td><td>'+act+'</td></tr>';
  }).join('');
  var c=document.getElementById('ixcount');if(c)c.textContent=IX.rows.length+' قسم';
  [].forEach.call(tb.querySelectorAll('[data-ixgo]'),function(b){b.addEventListener('click',function(){
    var r=IX.rows[+b.getAttribute('data-ixgo')];if(!r||!r.go)return;
    showArea(r.go);window.scrollTo(0,0);
    if(r.slug)openSectionBySlug(r.slug);
    if(r.page)loadPageText(r.page);
  });});
}
async function openSectionBySlug(slug){
  if(!SE.items.length)await loadSections();
  var i=-1;for(var k=0;k<SE.items.length;k++)if(SE.items[k].slug===slug)i=k;
  if(i<0){toast('القسم مش موجود في القايمة');return;}
  var b=document.querySelector('#selist [data-seedit="'+i+'"]');
  if(b)b.click();
}
async function loadSections(){
  var j;try{j=await api('sections');}catch(e){j=null;}
  if(!j||!j.ok)return;
  SE.items=(j.items||[]).slice().sort(function(a,b){return (a.order||0)-(b.order||0);});
  paintSections();
}
function paintSections(){
  var l=document.getElementById('selist');if(!l)return;
  if(!SE.items.length){l.innerHTML='<p class="muted">مفيش أقسام لسه. أول قسم بتضيفه هو اللي هيفتح الباب.</p>';return;}
  l.innerHTML=SE.items.map(function(x,i){
    var has=!!((x.body&&(String(x.body.textAr||'').trim()||(x.body.images||[]).length)));
    var st=x.on?(has?'شغّال':'مقفول - مفيهوش محتوى'):'مقفول';
    return '<div class="srow" style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--line2)">'+
      '<div style="min-width:0"><b style="display:block">'+h(x.titleAr||x.slug)+'</b>'+
      '<span class="muted" style="font-size:12px" dir="ltr">/'+h(x.slug)+'</span> <span class="muted" style="font-size:12px"> · ترتيب '+h(String(x.order||''))+' · '+h(st)+'</span></div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap">'+
      '<button class="ghost" data-semove="'+i+'" data-dir="-1" type="button">↑</button>'+
      '<button class="ghost" data-semove="'+i+'" data-dir="1" type="button">↓</button>'+
      '<button class="ghost" data-setoggle="'+i+'" type="button">'+(x.on?'اقفله':'شغّله')+'</button>'+
      '<button class="ghost" data-seedit="'+i+'" type="button">تعديل</button>'+
      '<button class="ghost" data-sedel="'+i+'" type="button">حذف</button></div></div>';
  }).join('');
  [].forEach.call(l.querySelectorAll('[data-seedit]'),function(b){b.addEventListener('click',function(){
    var x=SE.items[+b.getAttribute('data-seedit')];if(!x)return;
    SE.edit=x;SE.imgs=((x.body&&x.body.images)||[]).slice();
    SEI=(x.items||[]).map(function(v){return Object.assign({},v);});
    document.getElementById('seprice').value=x.price||'';
    document.getElementById('seshowprice').checked=x.showPrice!==false;
    paintSeItems();
    document.getElementById('setitle').textContent='تعديل: '+(x.titleAr||x.slug);
    document.getElementById('seta').value=x.titleAr||'';
    document.getElementById('sete').value=x.titleEn||'';
    document.getElementById('seslug').value=x.slug||'';
    document.getElementById('seorder').value=x.order||1;
    document.getElementById('setxta').value=(x.body&&x.body.textAr)||'';
    document.getElementById('setxte').value=(x.body&&x.body.textEn)||'';
    document.getElementById('seon').checked=!!x.on;
    document.getElementById('sewa').checked=x.wa!==false;
    paintSeImgs();
    document.getElementById('secancel').hidden=false;
    document.getElementById('setitle').scrollIntoView({block:'center'});
  });});
  [].forEach.call(l.querySelectorAll('[data-setoggle]'),function(b){b.addEventListener('click',async function(){
    var x=SE.items[+b.getAttribute('data-setoggle')];
    var item=Object.assign({},x);item.on=!x.on;
    var j;try{j=await api('sections/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:item})});}catch(e){j=null;}
    if(!j||!j.ok){toast((j&&j.error)||'مش عارف أغيّر حالة القسم');return;}
    loadSections();
  });});
  [].forEach.call(l.querySelectorAll('[data-sedel]'),function(b){b.addEventListener('click',async function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    var x=SE.items[+b.getAttribute('data-sedel')];
    await api('sections/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:x.id})});
    loadSections();
  });});
  [].forEach.call(l.querySelectorAll('[data-semove]'),function(b){b.addEventListener('click',async function(){
    var i=+b.getAttribute('data-semove'),dir=+b.getAttribute('data-dir');
    var j=i+dir;if(j<0||j>=SE.items.length)return;
    var a=SE.items.slice();var t=a[i];a[i]=a[j];a[j]=t;
    await api('sections/order',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ids:a.map(function(x){return x.id;})})});
    loadSections();
  });});
}

/* عناصر القسم: كل عنصر عنوان + سطر + صورة + سعر اختياري. مفيش ماركة ولا موديل
   ولا سنة - دي حاجات مش عربيات. */
var SEI=[];
function paintSeItems(){
  var l=document.getElementById('seitems');if(!l)return;
  if(!SEI.length){l.innerHTML='<p class="muted">مفيش عناصر. القسم ممكن يبقى نص وصور بس.</p>';return;}
  l.innerHTML=SEI.map(function(it,i){
    return '<div style="border:1px solid var(--line2);border-radius:10px;padding:10px;margin:8px 0">'+
      '<div class="row g2"><div><label>العنوان</label><input data-sei="'+i+'" data-f="titleAr" maxlength="120" value="'+h(it.titleAr||'')+'"></div>'+
      '<div><label>السطر</label><input data-sei="'+i+'" data-f="lineAr" maxlength="300" value="'+h(it.lineAr||'')+'"></div></div>'+
      '<div class="row g2" style="margin-top:6px"><div><label>سعر العنصر (اختياري)</label><input data-sei="'+i+'" data-f="price" maxlength="60" value="'+h(it.price||'')+'">'+
      '<label style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" data-sei="'+i+'" data-f="showPrice" '+(it.showPrice!==false?'checked':'')+' style="width:auto"> اعرض سعر العنصر</label></div>'+
      '<div><label>صورة العنصر</label><div class="drop2" data-seiimg="'+i+'">'+(it.image?'<img src="/assets/img/banners/'+h(it.image)+'" alt="">':'دوس واختار صورة')+'</div></div></div>'+
      '<div style="margin-top:8px"><label>الوصف (بيظهر في صفحة المنتج)</label><textarea data-sei="'+i+'" data-f="descAr" rows="3" maxlength="2000" style="width:100%">'+h(it.descAr||'')+'</textarea></div>'+
      '<div style="margin-top:8px"><label>صور المنتج (أول صورة هي صورة الكارت)</label><div class="seimgs" data-seiimgs="'+i+'" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">'+
        ((it.images||[]).map(function(f,k){return '<span style="position:relative;display:inline-block"><img src="/assets/img/banners/'+h(f)+'" alt="" style="width:76px;height:56px;object-fit:cover;border-radius:8px;display:block"><button type="button" data-seimgrm="'+i+':'+k+'" style="position:absolute;inset-inline-end:-6px;top:-6px;min-width:0;padding:2px 6px;border-radius:8px">×</button></span>';}).join(''))+
        '<button type="button" class="ghost" data-seimgadd="'+i+'" style="min-height:40px">＋ صورة</button>'+
      '</div></div>'+
      '<p class="muted" style="margin:6px 0 0;font-size:12px">صفحة العنصر: /'+(document.getElementById('seslug')&&document.getElementById('seslug').value||'…')+'/'+(it.slug||'…')+'</p>'+
      '<button class="ghost" data-seidel="'+i+'" type="button" style="margin-top:8px">شيل العنصر</button></div>';
  }).join('');
  [].forEach.call(l.querySelectorAll('[data-sei]'),function(inp){
    var h2=function(){
      var i=+inp.getAttribute('data-sei'),f=inp.getAttribute('data-f');
      SEI[i][f]=(inp.type==='checkbox')?inp.checked:inp.value;
    };
    inp.addEventListener('input',h2);inp.addEventListener('change',h2);});
  [].forEach.call(l.querySelectorAll('[data-seimgrm]'),function(b){b.addEventListener('click',function(){
    var p=b.getAttribute('data-seimgrm').split(':'),i=+p[0],k=+p[1];
    SEI[i].images=(SEI[i].images||[]);SEI[i].images.splice(k,1);paintSeItems();});});
  [].forEach.call(l.querySelectorAll('[data-seimgadd]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-seimgadd');
    var f=document.createElement('input');f.type='file';f.accept='image/*';
    f.addEventListener('change',async function(){
      var file=f.files&&f.files[0];if(!file)return;
      var busy=document.getElementById('sebusy');busy.textContent='برفع صورة المنتج…';
      var r,j;try{r=await fetch('/api/admin/upload?dest=banner',{method:'POST',headers:{'x-inshield':'1','content-type':file.type||'image/png'},body:file});j=await r.json();}catch(e){j=null;}
      busy.textContent='';
      if(!j||!j.ok){document.getElementById('seerr').textContent=(j&&j.error)||'الرفع فشل';return;}
      SEI[i].images=SEI[i].images||[];if(SEI[i].images.length>=5){document.getElementById('seerr').textContent='٥ صور كفاية للمنتج';return;}
      SEI[i].images.push(j.file);if(!SEI[i].image)SEI[i].image=j.file;paintSeItems();
    });
    f.click();
  });});
  [].forEach.call(l.querySelectorAll('[data-seidel]'),function(b){b.addEventListener('click',function(){
    SEI.splice(+b.getAttribute('data-seidel'),1);paintSeItems();});});
  [].forEach.call(l.querySelectorAll('[data-seiimg]'),function(b){b.addEventListener('click',function(){
    var i=+b.getAttribute('data-seiimg');
    var f=document.createElement('input');f.type='file';f.accept='image/*';
    f.addEventListener('change',async function(){
      var file=f.files&&f.files[0];if(!file)return;
      var busy=document.getElementById('sebusy');busy.textContent='برفع صورة العنصر…';
      var r,j;try{r=await fetch('/api/admin/upload?dest=banner',{method:'POST',headers:{'x-inshield':'1','content-type':file.type||'image/png'},body:file});j=await r.json();}catch(e){j=null;}
      busy.textContent='';
      if(!j||!j.ok){document.getElementById('seerr').textContent=(j&&j.error)||'الرفع فشل';return;}
      SEI[i].image=j.file;paintSeItems();
    });
    f.click();
  });});
}
document.getElementById('seadditem').addEventListener('click',function(){
  SEI.push({titleAr:'',lineAr:'',price:'',image:''});paintSeItems();
});

function paintSeImgs(){
  var l=document.getElementById('seimgs');if(!l)return;
  l.innerHTML=SE.imgs.map(function(f,i){
    return '<div style="display:flex;gap:8px;align-items:center;padding:6px 0"><img src="/assets/img/banners/'+h(f)+'" alt="" style="width:72px;height:44px;object-fit:cover;border-radius:6px">'+
      '<button class="ghost" data-seimgdel="'+i+'" type="button">شيل</button></div>';
  }).join('')||'<p class="muted">مفيش صور.</p>';
  [].forEach.call(l.querySelectorAll('[data-seimgdel]'),function(b){b.addEventListener('click',function(){
    SE.imgs.splice(+b.getAttribute('data-seimgdel'),1);paintSeImgs();});});
}
document.getElementById('sedrop').addEventListener('click',function(){document.getElementById('sefile').click();});
document.getElementById('sefile').addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f)return;
  var busy=document.getElementById('sebusy');busy.textContent='برفع الصورة…';
  var r,j;
  try{r=await fetch('/api/admin/upload?dest=banner',{method:'POST',headers:{'x-inshield':'1','content-type':f.type||'image/png'},body:f});j=await r.json();}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){document.getElementById('seerr').textContent=(j&&j.error)||'الرفع فشل';return;}
  SE.imgs.push(j.file);paintSeImgs();
  document.getElementById('seerr').textContent='';
});
document.getElementById('secancel').addEventListener('click',function(){
  SE.edit=null;SE.imgs=[];SEI=[];paintSeItems();
  document.getElementById('seprice').value='';
  document.getElementById('seshowprice').checked=true;
  ['seta','sete','seslug','seorder','setxta','setxte'].forEach(function(id){document.getElementById(id).value='';});
  document.getElementById('seon').checked=false;
  document.getElementById('sewa').checked=true;
  document.getElementById('setitle').textContent='قسم جديد';
  this.hidden=true;paintSeImgs();
  document.getElementById('seerr').textContent='';
});
document.getElementById('sesave').addEventListener('click',async function(){
  var err=document.getElementById('seerr'),busy=document.getElementById('sebusy');
  err.textContent='';
  var item={
    id:SE.edit?SE.edit.id:undefined,
    titleAr:document.getElementById('seta').value.trim(),
    titleEn:document.getElementById('sete').value.trim(),
    slug:document.getElementById('seslug').value.trim(),
    order:Number(document.getElementById('seorder').value)||undefined,
    on:document.getElementById('seon').checked,
    wa:document.getElementById('sewa').checked,
    price:document.getElementById('seprice').value.trim(),
    showPrice:document.getElementById('seshowprice').checked,
    items:SEI.slice(),
    body:{textAr:document.getElementById('setxta').value,textEn:document.getElementById('setxte').value,images:SE.imgs.slice()}
  };
  busy.textContent='بحفظ…';
  var j;try{j=await api('sections/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:item})});}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){err.textContent=(j&&j.error)||'الحفظ فشل';return;}
  toast('القسم اتحفظ');
  document.getElementById('secancel').click();
  loadSections();
});

/* ---------- قبل/بعد ---------- */
var BA={items:[],services:[],pages:[],edit:null,file1:'',file2:''};
async function loadBa(){
  var j;try{j=await api('beforeafter');}catch(e){j=null;}
  var box=document.getElementById('balist');
  if(!j||!j.ok){if(box)box.innerHTML='<p class="muted">مش قادر أقرا قبل/بعد دلوقتي</p>';return;}
  BA.items=j.items||[];BA.services=j.services||[];
  var sv=document.getElementById('baservice');
  if(sv&&!sv.options.length)sv.innerHTML=BA.services.map(function(s){return '<option value="'+h(s.id)+'">'+h(s.ar)+'</option>';}).join('');
  loadBaPages();
  paintBa();
}
async function loadBaPages(){
  var pg=document.getElementById('bapage');if(!pg)return;
  if(!BA.pages.length){
    try{
      var r=await fetch('/assets/data/search-index.json',{cache:'force-cache'});
      var rows=await r.json();
      BA.pages=(rows||[]).map(function(x){return {path:String(x[0]||''),label:((x[1]||'')+' '+(x[3]||'')+' '+(x[4]||'')).trim()};});
    }catch(e){BA.pages=[];}
  }
  var keep=pg.value;
  pg.innerHTML='<option value="/material">صفحة الفيلم (/material)</option>'+BA.pages.map(function(p){
    return '<option value="'+h(p.path)+'">'+h(p.label||p.path)+'</option>';
  }).join('');
  if(keep)pg.value=keep;
}
function baPageLabel(path){
  if(path==='/material')return 'صفحة الفيلم';
  for(var i=0;i<BA.pages.length;i++)if(BA.pages[i].path===path)return BA.pages[i].label;
  return path||'—';
}
function baSvcAr(id){
  for(var i=0;i<BA.services.length;i++)if(BA.services[i].id===id)return BA.services[i].ar;
  return id;
}
function paintBa(){
  var l=document.getElementById('balist');if(!l)return;
  if(!BA.items.length){l.innerHTML='<p class="muted">مفيش صور قبل/بعد لسه. أول عنصر تنشره هو اللي بيطلّع السكشن على الموقع.</p>';return;}
  l.innerHTML=BA.items.map(function(it,i){
    return '<div class="srow" style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--line2)">'+
      '<div style="display:flex;gap:8px;align-items:center;min-width:0">'+
      '<img src="/assets/img/banners/'+h(it.before)+'" alt="" style="width:64px;height:44px;object-fit:cover;border-radius:6px">'+
      '<img src="/assets/img/banners/'+h(it.after)+'" alt="" style="width:64px;height:44px;object-fit:cover;border-radius:6px">'+
      '<div style="min-width:0"><b style="display:block">'+h(it.capAr||baSvcAr(it.service))+'</b>'+
      '<span class="muted" style="font-size:12px">'+h(baPageLabel(it.path))+' · '+h(baSvcAr(it.service))+' · '+(it.on?'شغّال':'مقفول')+'</span></div></div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap">'+
      '<button class="ghost" data-batoggle="'+i+'" type="button">'+(it.on?'اقفله':'شغّله')+'</button>'+
      '<button class="ghost" data-baedit="'+i+'" type="button">تعديل</button>'+
      '<button class="ghost" data-badel="'+i+'" type="button">حذف</button></div></div>';
  }).join('');
  [].forEach.call(l.querySelectorAll('[data-batoggle]'),function(b){b.addEventListener('click',async function(){
    var it=Object.assign({},BA.items[+b.getAttribute('data-batoggle')]);it.on=!it.on;
    var j;try{j=await api('beforeafter/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:it})});}catch(e){j=null;}
    if(!j||!j.ok){toast((j&&j.error)||'مش عارف أحفظ');return;}
    loadBa();
  });});
  [].forEach.call(l.querySelectorAll('[data-baedit]'),function(b){b.addEventListener('click',function(){
    var it=BA.items[+b.getAttribute('data-baedit')];if(!it)return;
    BA.edit=it;BA.file1=it.before;BA.file2=it.after;
    document.getElementById('bapage').value=it.path||'/material';
    document.getElementById('baservice').value=it.service||'piano';
    document.getElementById('bacapar').value=it.capAr||'';
    document.getElementById('bacapen').value=it.capEn||'';
    document.getElementById('baorder').value=it.order||0;
    document.getElementById('baon').checked=it.on!==false;
    var p1=document.getElementById('baprev1'),p2=document.getElementById('baprev2');
    p1.src='/assets/img/banners/'+it.before;p1.hidden=false;
    p2.src='/assets/img/banners/'+it.after;p2.hidden=false;
    document.getElementById('bacancel').hidden=false;
    document.getElementById('bapage').scrollIntoView({block:'center'});
  });});
  [].forEach.call(l.querySelectorAll('[data-badel]'),function(b){b.addEventListener('click',async function(){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='حذف';}},4000);return;}
    var j;try{j=await api('beforeafter/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:BA.items[+b.getAttribute('data-badel')].id})});}catch(e){j=null;}
    if(!j||!j.ok){toast((j&&j.error)||'الحذف فشل');return;}
    loadBa();
  });});
}
function baUpload(n){
  var f=document.getElementById(n===1?'bafile1':'bafile2').files&&document.getElementById(n===1?'bafile1':'bafile2').files[0];
  if(!f)return;
  var busy=document.getElementById('babusy'),err=document.getElementById('baerr');
  err.textContent='';
  var mb=Math.round(f.size/1048576*10)/10;
  if(f.size>6*1048576){err.textContent='الصورة '+mb+' ميجا، والمسموح ٦ ميجا. صغّرها وجرّب تاني.';return;}
  var x=new XMLHttpRequest();
  x.open('POST','/api/admin/upload?dest=banner');
  x.setRequestHeader('x-inshield','1');
  x.setRequestHeader('content-type',f.type||'image/jpeg');
  x.upload.onprogress=function(e){if(e.lengthComputable){busy.textContent='برفع الصورة… '+Math.round(e.loaded*100/e.total)+'%';}}
  x.onload=function(){
    busy.textContent='';
    var j=null;try{j=JSON.parse(x.responseText);}catch(e2){}
    if(!j||!j.ok){err.textContent=(j&&j.error)||('الرفع فشل ('+x.status+')');return;}
    if(n===1)BA.file1=j.file;else BA.file2=j.file;
    var pv=document.getElementById(n===1?'baprev1':'baprev2');
    pv.src=j.url;pv.hidden=false;
  };
  x.onerror=function(){busy.textContent='';err.textContent='الرفع فشل — اتأكد من النت وجرّب تاني.';};
  busy.textContent='برفع الصورة… 0%';
  x.send(f);
}
document.getElementById('badrop1').addEventListener('click',function(){document.getElementById('bafile1').click();});
document.getElementById('badrop2').addEventListener('click',function(){document.getElementById('bafile2').click();});
document.getElementById('bafile1').addEventListener('change',function(){baUpload(1);});
document.getElementById('bafile2').addEventListener('change',function(){baUpload(2);});
document.getElementById('bacancel').addEventListener('click',function(){
  BA.edit=null;BA.file1='';BA.file2='';
  document.getElementById('bacapar').value='';document.getElementById('bacapen').value='';
  document.getElementById('baorder').value=0;document.getElementById('baon').checked=true;
  document.getElementById('bapage').value='/material';document.getElementById('baservice').value='piano';
  document.getElementById('baprev1').hidden=true;document.getElementById('baprev2').hidden=true;
  document.getElementById('bafile1').value='';document.getElementById('bafile2').value='';
  this.hidden=true;document.getElementById('baerr').textContent='';
});
document.getElementById('basave').addEventListener('click',async function(){
  var err=document.getElementById('baerr'),busy=document.getElementById('babusy');
  err.textContent='';
  if(!BA.file1){err.textContent='ارفع صورة «قبل» الأول.';return;}
  if(!BA.file2){err.textContent='ارفع صورة «بعد» الأول.';return;}
  var item={id:BA.edit?BA.edit.id:undefined,
    path:document.getElementById('bapage').value,
    service:document.getElementById('baservice').value,
    before:BA.file1,after:BA.file2,
    capAr:document.getElementById('bacapar').value.trim(),
    capEn:document.getElementById('bacapen').value.trim(),
    order:Number(document.getElementById('baorder').value)||0,
    on:document.getElementById('baon').checked};
  busy.textContent='بحفظ…';
  var j;try{j=await api('beforeafter/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:item})});}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){err.textContent=(j&&j.error)||'الحفظ فشل';return;}
  toast(BA.edit?'العنصر اتحدّث':'العنصر اتضاف — انشره عشان يظهر على الموقع');
  document.getElementById('bacancel').click();
  loadBa();
});

/* ---------- قسم الشاشات والعدادات ---------- */
var SC={items:[],counts:null,q:'',target:''};
async function loadScreensAdmin(){
  var l=document.getElementById('sclist');
  var j;try{j=await api('screens');}catch(e){j=null;}
  if(!j||!j.ok){if(l)l.innerHTML='<p class="muted">مش قادر أقرا قسم الشاشات دلوقتي</p>';return;}
  SC.items=j.items||[];SC.counts=j.counts||null;
  paintScreens();
}
function scPaintNum(){
  var n=document.getElementById('scnum');if(!n||!SC.counts)return;
  n.textContent=SC.counts.total+' موديل — '+SC.counts.withDraw+' عندهم رسمة، '+SC.counts.withoutDraw+' من غيرها'+(SC.counts.hidden?(' — '+SC.counts.hidden+' مخفي'):'');
}
function paintScreens(){
  scPaintNum();
  var l=document.getElementById('sclist');if(!l)return;
  var q=String((document.getElementById('scq')||{}).value||'').trim().toLowerCase();
  var rows=SC.items.filter(function(x){
    if(!q)return true;
    return ((x.brandName||'')+' '+(x.brand||'')+' '+(x.model||'')+' '+x.modelId).toLowerCase().indexOf(q)>-1;
  });
  if(!rows.length){l.innerHTML='<p class="muted">مفيش نتايج.</p>';return;}
  var cap=120, shown=rows.slice(0,cap);
  l.innerHTML=shown.map(function(x,i){
    var thumb=x.drawing?'<img src="'+h(x.drawing)+'" alt="" style="width:64px;height:44px;object-fit:contain;background:#0d1a15;border-radius:6px">':'<span class="muted" style="display:inline-block;width:64px;text-align:center;font-size:11px">مفيش رسمة</span>';
    var srcTxt=x.source==='panel'?'رسمة من اللوحة':(x.source==='repo'?'رسمة الريبو':'');
    return '<div class="srow" style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:9px 0;border-bottom:1px solid var(--line2)">'+
      '<div style="display:flex;gap:10px;align-items:center;min-width:0">'+thumb+
      '<div style="min-width:0"><b style="display:block">'+h((x.brandName||'')+' '+(x.model||''))+'</b>'+
      '<span class="muted" style="font-size:12px">'+h(x.years||'')+(srcTxt?(' · '+h(srcTxt)):'')+(x.hidden?' · مخفي':'')+'</span></div></div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap">'+
      '<button class="ghost" data-scup="'+i+'" type="button">ارفع رسمة</button>'+
      (x.source==='panel'?'<button class="ghost" data-scrm="'+i+'" type="button">رجّع رسمة الريبو</button>':'')+
      '<button class="ghost" data-sctog="'+i+'" type="button">'+(x.hidden?'رجّعه':'اخفيه')+'</button>'+
      '</div></div>';
  }).join('')+(rows.length>cap?'<p class="muted">بيبان أول '+cap+' من '+rows.length+' — ضيّق البحث.</p>':'');
  [].forEach.call(l.querySelectorAll('[data-scup]'),function(b){b.addEventListener('click',function(){
    SC.target=rows[+b.getAttribute('data-scup')].modelId;
    document.getElementById('scrowfile').value='';
    document.getElementById('scrowfile').click();
  });});
  [].forEach.call(l.querySelectorAll('[data-scrm]'),function(b){b.addEventListener('click',async function(){
    var x=rows[+b.getAttribute('data-scrm')];if(!x)return;
    var j;try{j=await api('screens/draw/remove',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:x.modelId})});}catch(e){j=null;}
    if(!j||!j.ok){toast((j&&j.error)||'مش عارف أرجّع رسمة الريبو');return;}
    toast('رجعت رسمة الريبو');loadScreensAdmin();
  });});
  [].forEach.call(l.querySelectorAll('[data-sctog]'),function(b){b.addEventListener('click',async function(){
    var x=rows[+b.getAttribute('data-sctog')];if(!x)return;
    var j;try{j=await api('screens/hide',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:x.modelId,hidden:!x.hidden})});}catch(e){j=null;}
    if(!j||!j.ok){toast((j&&j.error)||'مش عارف أغيّر الحالة');return;}
    loadScreensAdmin();
  });});
}
async function scUploadOne(f){
  var r=await fetch('/api/admin/upload?dest=screens',{method:'POST',headers:{'x-inshield':'1','content-type':f.type||'image/png'},body:f});
  var j=await r.json();
  if(!j||!j.ok)throw new Error((j&&j.error)||'الرفع فشل');
  return j.file;
}
document.getElementById('scdrop').addEventListener('click',function(){document.getElementById('scfiles').click();});
document.getElementById('scfiles').addEventListener('change',async function(){
  var files=[].slice.call(this.files||[]);
  if(!files.length)return;
  var busy=document.getElementById('scbusy'),err=document.getElementById('scerr'),imp=document.getElementById('scimp');
  err.textContent='';imp.innerHTML='';
  var payload=[];
  for(var i=0;i<files.length;i++){
    busy.textContent='برفع '+(i+1)+' من '+files.length+'…';
    try{var file=await scUploadOne(files[i]);payload.push({name:files[i].name,file:file});}
    catch(e){err.textContent='الصورة '+(files[i].name||'')+': '+((e&&e.message)||'الرفع فشل');}
  }
  busy.textContent='بستورد…';
  var j;try{j=await api('screens/import',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({files:payload})});}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){err.textContent=(j&&j.error)||'الاستيراد فشل';return;}
  var okN=(j.saved||[]).length,badN=(j.skipped||[]).length;
  imp.innerHTML='<p class="muted" style="margin:8px 0 0">اتحفظ '+okN+' رسمة'+(badN?(', و'+badN+' ملف ما اتطابقش مع أي موديل:'):'.')+'</p>'+
    (badN?'<ul class="muted" style="margin:4px 0 0;font-size:12.5px">'+j.skipped.slice(0,12).map(function(s){return '<li>'+h(s.name)+' — '+h(s.why)+'</li>';}).join('')+'</ul>':'');
  this.value='';
  loadScreensAdmin();
});
document.getElementById('scrowfile').addEventListener('change',async function(){
  var f=this.files&&this.files[0];if(!f||!SC.target)return;
  var busy=document.getElementById('scbusy'),err=document.getElementById('scerr');
  err.textContent='';busy.textContent='برفع الرسمة…';
  var file=null;
  try{file=await scUploadOne(f);}catch(e){busy.textContent='';err.textContent=(e&&e.message)||'الرفع فشل';return;}
  var j;try{j=await api('screens/draw',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:SC.target,file:file})});}catch(e){j=null;}
  busy.textContent='';
  if(!j||!j.ok){err.textContent=(j&&j.error)||'الحفظ فشل';return;}
  toast('الرسمة اترفعت — انشر عشان تظهر');
  SC.target='';
  loadScreensAdmin();
});
document.getElementById('scq').addEventListener('input',paintScreens);

function showArea(id){
  if(id==='numbers'||id==='stats')loadNumbers();
  if(id==='banners')loadBanners();
  if(id==='beforeafter')loadBa();
  if(id==='screens')loadScreensAdmin();
  if(id==='sections')loadSections();
  if(id==='pagetext'&&!PT.loaded)loadPageText('privacy');
  if(id==='cars'){loadPrices();loadCatalogue();}
  [].forEach.call(document.querySelectorAll('.area'),function(a){a.classList.toggle('on',a.getAttribute('data-area')===id);});
  [].forEach.call(document.querySelectorAll('#anav [data-go]'),function(b){b.classList.toggle('on',b.getAttribute('data-go')===id);});
  /* أي شاشة بتتفتح بتعلن نفسها، والكروت اللي جوه الشاشة بتسمع النداء ده.
     قبل كده كانت بتسمع كليك على القايمة الجانبية بس، فلما التنقل بقى شاشات
     (rooms) الكروت ما كانتش بتتحمّل وبتفضل «بقرا…» للأبد. */
  /* عناوين لسه إنجليزي في البانل (FAQ / Brands / Our work) كانت جاية من نسخة
     قديمة من الكارت. بنترجمها وقت العرض عشان البانل يبقى عربي بالكامل. */
  var ARHEAD={'FAQ':'الأسئلة الشائعة','Frequently asked questions':'الأسئلة الشائعة','Brands':'الماركات','Our work':'سابقة الأعمال'};
  [].forEach.call(document.querySelectorAll('.area.on h1, .area.on h2, .area.on h3'),function(x){
    var t=String(x.textContent||'').trim();
    if(ARHEAD[t])x.textContent=ARHEAD[t];
  });
  try{document.dispatchEvent(new CustomEvent('panel-area',{detail:id}));}catch(e){}
}
/* ---------- الرئيسية: كروت كبيرة بأسماء عادية -----------------------------
   البانل كان ٢٨ زرار صغير في صف واحد. دلوقتي الرئيسية كروت قليلة، كل كارت
   بيفتح شاشة واحدة فيها صفوف كبيرة، وكل صف بيفتح شاشة تعديل واحدة. */
var ROOMS=[
  {id:'stats',name:'الإحصائيات',desc:'الزيارات، ضغطات واتساب، مصادر الزيارات، والحد اليومي',areas:['stats']},
  {id:'orders',name:'الطلبات',desc:'الطلبات والحجوزات والمواعيد والإشعارات وخانات فورم الحجز',areas:['orders','bookings','bookform']},
  {id:'stock',name:'المخزون',desc:'مخزون الرولات: الطول اللي جه، اللي اتصرف، والباقي',areas:['stock']},
  {id:'cars',name:'العربيات والأسعار',desc:'الكتالوج والأسعار والماركات وقطع الكيت وصور الصالون، والباقات والكوبونات، واستيراد CSV',areas:['cars','catalogdb','prices','notlisted','brands','pieces','photos']},
  {id:'site',name:'كلام الموقع وصفحاته',desc:'أقسام الموقع، وكلام كل صفحة، والقائمة اللي فوق، وروابط الفوتر، وتليفونات ولينكات التواصل، وبوب أب الخصم',areas:['settings','texts','texts2','chrome','sitedata','home','index']},
  {id:'media',name:'الصور والشرائح',desc:'الشرائح اللي بتتقلب، والإعلانات، وسابقة الأعمال، والتقييمات',areas:['slides','banners','beforeafter','screens','gallery','reviews','faq','featured']},
  {id:'look',name:'شكل الموقع',desc:'الألوان والخطوط والمسافات واستدارة الكروت وأحجام الخط',areas:['zina']},
  {id:'occ',name:'الزينة والمناسبات',desc:'تزين الموقع لمناسبة بتاريخها، وبوب أب الخصم',areas:['occasions','popup']},
  {id:'ship',name:'الشحن والتركيب',desc:'محافظات الشحن، ومناطق التركيب عند البيت',areas:['shipping','install']},
  {id:'warranty',name:'الضمان',desc:'سجل الضمان والشهادات',areas:['warranty']},
  {id:'google',name:'ظهور الموقع في جوجل',desc:'عناوين الصفحات ووصفها',areas:['seo']},
  {id:'admin',name:'الناس والإعدادات',desc:'المستخدمين وصلاحياتهم، وإعدادات متقدمة',areas:['users','system']}
];
function areaReady(id){
  var a=document.querySelector('.area[data-area="'+id+'"]');
  if(!a)return false;
  return !!a.querySelector('section.card[data-perm]:not([hidden]), #credcard:not([hidden])');
}
function roomAreas(room){
  return room.areas.filter(areaReady);
}
function openScreen(id){
  document.getElementById('rooms').hidden=true;
  document.getElementById('homebar').hidden=false;
  showArea(id);
  if(window.panelAfterShow)window.panelAfterShow(id);
  window.scrollTo(0,0);
}
function renderRooms(){
  var box=document.getElementById('rooms');
  if(!box)return;
  /* الرئيسية لازم ترجع نضيفة: القسم اللي كان مفتوح بيتشال بالكامل (مش بس
     بيتخفي تحت القايمة)، والقايمة الجانبية بترجع من غير تحديد، والصفحة لفوق. */
  [].forEach.call(document.querySelectorAll('.area'),function(a){a.classList.remove('on');});
  [].forEach.call(document.querySelectorAll('#anav [data-go]'),function(b){b.classList.remove('on');});
  document.getElementById('homebar').hidden=true;
  box.hidden=false;
  var cards=ROOMS.map(function(r){
    var n=roomAreas(r).length;
    if(!n)return '';
    return '<button type="button" class="roomcard" data-room="'+r.id+'" style="text-align:right;width:100%;margin:0 0 10px;padding:18px 16px;border:1px solid #2c4636;border-radius:16px;background:#0e1a14;color:#eaf3ee;display:block;cursor:pointer">'
      +'<b style="display:block;font-size:20px;margin-bottom:4px">'+h(r.name)+'</b>'
      +'<span style="display:block;font-size:13px;color:#a9c3b4">'+h(r.desc)+'</span>'
      +'</button>';
  }).join('');
  box.innerHTML='<div style="margin:0 0 14px"><b style="font-size:18px">تحب تعدّل إيه؟</b></div>'+cards;
  [].forEach.call(box.querySelectorAll('[data-room]'),function(b){
    b.addEventListener('click',function(){openRoom(b.getAttribute('data-room'));});
  });
  window.scrollTo(0,0);
}
function openRoom(id){
  var room=null;
  for(var i=0;i<ROOMS.length;i++)if(ROOMS[i].id===id)room=ROOMS[i];
  if(!room)return;
  var box=document.getElementById('rooms');
  var rows=roomAreas(room).map(function(a){
    return '<button type="button" class="roomrow" data-screen="'+a+'" style="text-align:right;width:100%;margin:0 0 8px;padding:16px;border:1px solid #2c4636;border-radius:14px;background:#0b1710;color:#eaf3ee;display:block;cursor:pointer;font-size:17px">'+h(AREA_LABEL[a]||a)+'</button>';
  }).join('');
  box.innerHTML='<button type="button" id="roomback" class="ghost" style="min-height:44px;margin:0 0 12px">‹ رجوع</button>'
    +'<div style="margin:0 0 12px"><b style="font-size:18px">'+h(room.name)+'</b></div>'+rows;
  box.hidden=false;
  document.getElementById('homebar').hidden=true;
  document.getElementById('roomback').addEventListener('click',renderRooms);
  [].forEach.call(box.querySelectorAll('[data-screen]'),function(b){
    b.addEventListener('click',function(){openScreen(b.getAttribute('data-screen'));});
  });
  window.scrollTo(0,0);
}
function buildNav(){
  var nav=document.getElementById('anav');
  if(!nav)return;
  var areas=[].filter.call(document.querySelectorAll('.area'),function(a){
    return !!a.querySelector('section.card[data-perm]:not([hidden]), #credcard:not([hidden])');
  });
  /* زرار واحد لكل قسم: اللوحة فيها أكتر من بلوك لنفس القسم، وكان كل بلوك
     بيعمل زرار لوحده فالقايمة كانت بتتكرر ٣ و٤ مرات. */
  var seen={}, ids=[];
  areas.forEach(function(a){
    var id=a.getAttribute('data-area');
    if(!id||seen[id])return;
    seen[id]=1;ids.push(id);
  });
  var ORDER=['orders','bookform','stock','stats','cars','prices','zina','brands','pieces','photos','gallery','slides','banners','reviews','faq','featured','texts','texts2','sitedata','home','theme','fonts','warranty','seo','users','settings','index','system'];
  ids.sort(function(a,b){
    var ia=ORDER.indexOf(a),ib=ORDER.indexOf(b);
    if(ia<0)ia=99;if(ib<0)ib=99;
    return ia-ib;
  });
  nav.innerHTML=ids.map(function(id){
    return '<button type="button" data-go="'+id+'">'+h(AREA_LABEL[id]||id)+'</button>';
  }).join('');
  [].forEach.call(nav.querySelectorAll('[data-go]'),function(b){
    b.addEventListener('click',function(){showArea(b.getAttribute('data-go'));window.scrollTo(0,0);});
  });
  nav.hidden=true;
  var hb=document.getElementById('homego');
  if(hb&&!hb.getAttribute('data-ready')){
    hb.setAttribute('data-ready','1');
    hb.addEventListener('click',renderRooms);
  }
  renderRooms();
}
function applyPerms(){
  var cards=document.querySelectorAll('section.card[data-perm]');
  [].forEach.call(cards,function(c){
    var need=String(c.getAttribute('data-perm')||'').split(',').filter(Boolean);
    if(need.indexOf('*')>-1){c.hidden=false;return;}
    c.hidden=!(need.length&&need.some(has));
  });
  var gates=document.querySelectorAll('[data-need-perm]');
  [].forEach.call(gates,function(el){
    var need=String(el.getAttribute('data-need-perm')||'').split(',').filter(Boolean);
    el.hidden=!(need.length&&need.some(has));
  });
  buildNav();
  /* الرئيسية بقت كروت مش شاشة مفتوحة، فمعيار «مفيش حاجة متاحة» بقى:
     مفيش ولا شاشة عليها صلاحية، مش مفيش شاشة مفتوحة. */
  var anyArea=[].some.call(document.querySelectorAll('.area'),function(a){
    return !!a.querySelector('section.card[data-perm]:not([hidden]), #credcard:not([hidden])');
  });
  var np=document.getElementById('noperm');
  if(anyArea&&np)np.hidden=true;
  if(!anyArea)showNoPerm();
}
function showNoPerm(){
  var box=document.getElementById('noperm');
  if(!box)return;
  box.hidden=false;
  var mine=document.getElementById('npmine');
  var list=myPerms().filter(function(p){return p!=='*';});
  mine.innerHTML=list.length?list.map(function(p){return '<span class="uchip">'+h(permLabel(p))+'</span>';}).join(''):'<span class="muted">مفيش ولا قسم.</span>';
  window.scrollTo(0,0);
}
function showForceChange(){
  var b=document.getElementById('mcbanner');
  if(b)b.hidden=false;
  [].forEach.call(document.querySelectorAll('section.card[data-perm]'),function(c){c.hidden=true;});
  [].forEach.call(document.querySelectorAll('.area'),function(a){a.classList.remove('on');});
  var nv=document.getElementById('anav');
  if(nv)nv.hidden=true;
  /* كارت «بيانات الدخول» جوه قسم «الناس والإعدادات»، مش جوه «الإعدادات».
     قبل كده كنا بنفتح القسم الغلط، فالفورم يفضل مخفي والشريط يقول «الفورم تحت»
     وهو مش موجود — البانل بيقفل على نفسه. دلوقتي بنفتح القسم اللي فيه الكارت
     نفسه، وبنخفي باقي كروته. */
  var c=document.getElementById('credcard');
  if(c){
    var area=c.closest('.area');
    if(area){
      area.classList.add('on');
      [].forEach.call(area.querySelectorAll('section.card'),function(sec){ if(sec!==c) sec.hidden=true; });
    }
    c.hidden=false;
    c.scrollIntoView({block:'start'});
  }
}

/* ---- المستخدمين والصلاحيات ---- */
var U={users:[],perms:[]};
function genTemp(){
  var a=new Uint8Array(9);crypto.getRandomValues(a);
  var t='';for(var i=0;i<a.length;i++)t+=('0'+a[i].toString(36)).slice(-2);
  return t.slice(0,12);
}
function permList(){
  if(window.__PERMS&&window.__PERMS.length)return window.__PERMS;
  try{
    var el=document.getElementById('perms-json');
    if(el){var arr=JSON.parse(el.textContent||'[]');if(arr&&arr.length){window.__PERMS=arr;return arr;}}
  }catch(e){}
  if(S.state&&S.state.perms&&S.state.perms.length)return S.state.perms;
  if(U.perms&&U.perms.length)return U.perms;
  return [];
}
function permBoxes(host,selected){
  var list=permList();
  host.innerHTML=list.filter(function(p){return !p.ownerOnly;}).map(function(p){
    return '<label title="'+h(p.desc||'')+'"><input type="checkbox" data-pid="'+h(p.id)+'"'+
      ((selected||[]).indexOf(p.id)>-1?' checked':'')+'> '+h(p.ar)+'</label>';
  }).join('');
}
function checkedPerms(host){
  return [].map.call(host.querySelectorAll('input[data-pid]:checked'),function(i){return i.getAttribute('data-pid');});
}
async function loadUsers(){
  var j=await api('users');
  if(!j||!j.ok)return;
  U.users=j.users||[];U.perms=j.perms||[];
  if(S.state)S.state.perms=j.perms||S.state.perms;
  var add=document.getElementById('unperm');
  if(add&&!add.querySelector('input[data-pid]'))permBoxes(add,[]);
  paintUsers();
}
function paintUsers(){
  var d=document.getElementById('ulist');
  if(!d)return;
  var byId={};
  U.perms.forEach(function(p){byId[p.id]=p.ar;});
  d.innerHTML=U.users.map(function(u){
    var chips=(u.perms.indexOf('*')>-1)?'<span class="uchip own">كل الصلاحيات</span>':
      u.perms.map(function(id){return '<span class="uchip">'+h(byId[id]||id)+'</span>';}).join('');
    var isMe=!!(S.state&&S.state.me&&S.state.me.id===u.id);
    var bits='<div class="un"><b dir="ltr">'+h(u.user)+'</b>'+
      (u.owner?' <span class="badge">صاحب الحساب</span>':'')+
      (isMe&&!u.owner?' <span class="badge">انت</span>':'')+
      (u.mustChange?' <span class="badge">لسه ما غيّرش كلمة المرور</span>':'')+
      '<div class="uchips">'+chips+'</div></div>';
    /* صاحب حساب تاني: بيتشالش من هنا. انت ما تقدرش تشيل نفسك، وآخر صاحب حساب
       في اللوحة ما بيتشالش — السيرفر بيرفض الحالتين. من غير الزرار ده مفيش
       طريقة تشيل صاحب حساب زيادة غير إنك تدخل بحسابه. */
    if(u.owner){
      if(isMe)return '<div class="urow">'+bits+'</div>';
      return '<div class="urow" data-uid="'+h(u.id)+'">'+bits+
        '<div class="ubtns"><button class="ghost" data-rm="'+h(u.id)+'">شيله</button></div>'+
        '<div class="uout"></div></div>';
    }
    return '<div class="urow" data-uid="'+h(u.id)+'">'+bits+
      '<div class="ubtns">'+
        '<button class="ghost" data-edit="'+h(u.id)+'">الصلاحيات</button>'+
        '<button class="ghost" data-temp="'+h(u.id)+'">كلمة مرور مؤقتة</button>'+
        '<button class="ghost" data-rm="'+h(u.id)+'">شيله</button>'+
      '</div>'+
      '<div class="uedit" hidden><div class="pchecks"></div>'+
        '<div style="margin-top:10px"><button class="primary" data-save="'+h(u.id)+'">احفظ الصلاحيات</button></div></div>'+
      '<div class="uout"></div></div>';
  }).join('')||'<p class="muted">مفيش حد غيرك.</p>';
  [].forEach.call(d.querySelectorAll('[data-edit]'),function(b){
    b.addEventListener('click',function(){
      var row=b.closest('.urow'),box=row.querySelector('.uedit'),uid=b.getAttribute('data-edit');
      var u=U.users.filter(function(x){return x.id===uid;})[0];
      if(box.hidden){permBoxes(box.querySelector('.pchecks'),u?u.perms:[]);box.hidden=false;}
      else box.hidden=true;
    });
  });
  [].forEach.call(d.querySelectorAll('[data-save]'),function(b){
    b.addEventListener('click',async function(){
      var row=b.closest('.urow'),uid=b.getAttribute('data-save');
      var perms=checkedPerms(row.querySelector('.uedit'));
      b.disabled=true;
      var j=await api('users/update',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:uid,perms:perms})});
      b.disabled=false;
      if(j&&j.ok){toast('الصلاحيات اتغيرت');loadUsers();}
      else toast((j&&j.error)||'مش عارف أحفظ');
    });
  });
  [].forEach.call(d.querySelectorAll('[data-temp]'),function(b){
    b.addEventListener('click',async function(){
      var row=b.closest('.urow'),uid=b.getAttribute('data-temp'),out=row.querySelector('.uout');
      var t=genTemp();
      b.disabled=true;
      var j=await api('users/password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:uid,temp:t})});
      b.disabled=false;
      if(!j||!j.ok){toast((j&&j.error)||'مش عارف أعمل كلمة مرور');return;}
      out.innerHTML='<p class="ok">كلمة المرور المؤقتة: <b dir="ltr">'+h(t)+'</b></p>'+
        '<p class="muted" style="margin:6px 0 0">دي بتظهر مرة واحدة ومش بتتخزن في أي حتة تقدر تشوفها تاني. ابعتها له، وأول ما يدخل هيطلب منه يغيّرها. وأي جهاز كان داخل بحسابه خرج.</p>';
      loadUsers();
    });
  });
  [].forEach.call(d.querySelectorAll('[data-rm]'),function(b){
    b.addEventListener('click',async function(){
      var uid=b.getAttribute('data-rm');
      var who=(U.users.filter(function(x){return x.id===uid;})[0]||{}).user||uid;
      /* الشيل بيسأل الأول وباسم الحساب. الدوسة التانية هي اللي بتنفّذ، ومفيش
         دوسة افتراضية بـ«أيوه»: لو ما دُستش تاني في ٤ ثواني بيرجع زي ما كان. */
      if(b.dataset.armed!=='1'){
        b.dataset.armed='1';b.textContent='متأكد؟ شيل '+who;
        setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='شيله';}},4000);
        return;
      }
      b.disabled=true;
      var j=await api('users/remove',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:uid})});
      var msg=document.getElementById('umsg');
      if(j&&j.ok){
        if(msg){msg.className='tstate';msg.textContent='اتشال حساب '+who+' خلاص. مبقاش يقدر يدخل اللوحة، ومبقى ليه أي صلاحية.';}
        toast('اتشال حساب '+who);
        loadUsers();
      }else{
        if(msg){msg.className='tstate';msg.textContent='ما اتحذفش حساب '+who+': '+((j&&j.error)||'حصلت مشكلة')+'. لسه زي ما هو.';}
        toast((j&&j.error)||'مش عارف أشيله');
        b.disabled=false;b.dataset.armed='0';b.textContent='شيله';
      }
    });
  });
}
document.getElementById('ugen').addEventListener('click',function(){
  document.getElementById('unp').value=genTemp();
});
document.getElementById('uadd').addEventListener('submit',async function(ev){
  ev.preventDefault();
  var e=document.getElementById('uadderr'),b=document.getElementById('uaddbtn'),out=document.getElementById('uaddout');
  e.textContent='';out.className='pub';out.innerHTML='';
  var user=document.getElementById('unu').value.trim();
  var temp=document.getElementById('unp').value;
  var perms=checkedPerms(document.getElementById('unperm'));
  if(!user){e.textContent='اكتب اسم المستخدم';return;}
  if(temp.length<8){e.textContent='كلمة المرور المؤقتة ٨ حروف على الأقل';return;}
  if(!perms.length){e.textContent='اختار له قسم واحد على الأقل';return;}
  b.disabled=true;
  var j=await api('users/add',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({user:user,temp:temp,perms:perms})});
  b.disabled=false;
  if(!j||!j.ok){e.textContent=(j&&j.error)||'مش عارف أضيفه';return;}
  out.className='pub on';
  out.innerHTML='<p class="ok">اتضاف. كلمة المرور المؤقتة: <b dir="ltr">'+h(temp)+'</b></p>'+
    '<p class="muted" style="margin:6px 0 0">دي بتظهر مرة واحدة. ابعتها له، وأول ما يدخل هيطلب منه يغيّرها.</p>';
  document.getElementById('uadd').reset();
  permBoxes(document.getElementById('unperm'),[]);
  loadUsers();
});

/* ---- نصوص الموقع ---- */
var TX={items:{},en:{},list:[],at:null,filter:'',onlyEdited:false};
async function loadTexts(){
  try{bindTexts();}catch(e){}
  var j=await api('texts');
  var e=document.getElementById('txerr');
  if(!j||!j.ok){if(e)e.textContent=(j&&j.error)||'مش عارف أقرا النصوص';return;}
  TX.items=Object.assign({},j.items||{});
  TX.en=Object.assign({},j.en||{});
  TX.list=(j.index&&j.index.list)||[];
  TX.at=(j.index&&j.index.at)||null;
  paintTexts();txState();
}
function txState(){
  var el=document.getElementById('txstate');if(!el)return;
  var n=Object.keys(TX.items).length;
  var parts=[];
  parts.push(n?(n+' نص متعدّل'):'مفيش نصوص متعدّلة');
  parts.push(TX.list.length?(TX.list.length+' نص في القايمة'):'القايمة فاضية — دوس «حدّث القايمة من الموقع»');
  if(TX.at)parts.push('آخر تحديث: '+new Date(TX.at).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'}));
  el.textContent=parts.join(' · ');
  el.className='tstate'+(n?' dirty':'');
}
function paintTexts(){
  var d=document.getElementById('txlist');if(!d)return;
  var q=TX.filter.toLowerCase();
  var rows=TX.list.filter(function(x){
    if(q&&String(x.t).toLowerCase().indexOf(q)===-1)return false;
    if(TX.onlyEdited&&TX.items[x.t]===undefined)return false;
    return true;
  });
  var cap=200,shown=rows.slice(0,cap);
  d.innerHTML=shown.map(function(x,i){
    var val=TX.items[x.t]!==undefined?TX.items[x.t]:'';
    var dir=/[\u0600-\u06FF]/.test(x.t)?'rtl':'ltr';
    return '<div style="border:1px solid var(--line2);border-radius:10px;padding:10px;margin:8px 0">'+
      '<div class="muted" style="font-size:12px;margin-bottom:6px" dir="ltr">'+h((x.p||[]).join(' · '))+(x.n>1?(' · '+x.n+'×'):'')+'</div>'+
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'+
      '<div dir="'+dir+'" style="flex:1;min-width:160px"><b>'+h(x.t)+'</b></div>'+
      '<input data-tx="'+i+'" dir="'+dir+'" value="'+h(val)+'" placeholder="سيبها فاضية = النص الأصلي" style="flex:1;min-width:160px">'+
      '<input data-txen="'+i+'" dir="ltr" value="'+h(TX.en[x.t]||'')+'" placeholder="English (optional)" style="flex:1;min-width:160px">'+
      '</div></div>';
  }).join('')||'<p class="muted">مفيش نص بالبحث ده.</p>';
  if(rows.length>cap)d.innerHTML+='<p class="muted">بيبان أول '+cap+' من '+rows.length+' — ضيّق البحث.</p>';
  [].forEach.call(d.querySelectorAll('[data-txen]'),function(inp){
    inp.addEventListener('input',function(){
      var i=+inp.getAttribute('data-txen'),x=shown[i];if(!x)return;
      var v=inp.value;
      if(v.trim()==='')delete TX.en[x.t];else TX.en[x.t]=v;
      txState();
    });
  });
  [].forEach.call(d.querySelectorAll('[data-tx]'),function(inp){
    inp.addEventListener('input',function(){
      var i=+inp.getAttribute('data-tx'),x=shown[i];if(!x)return;
      var v=inp.value;
      if(v.trim()===''||v===x.t)delete TX.items[x.t];else TX.items[x.t]=v;
      txState();
    });
  });
}
function bindTexts(){
  if(document.getElementById('txbound'))return;
  var q=document.getElementById('txq');if(!q)return;
  q.id='txq';var marker=document.createElement('span');marker.id='txbound';marker.hidden=true;document.body.appendChild(marker);
q.addEventListener('input',function(){TX.filter=this.value||'';paintTexts();});
document.getElementById('txedited').addEventListener('change',function(){TX.onlyEdited=this.checked;paintTexts();});
document.getElementById('txscan').addEventListener('click',async function(){
  var b=this,e=document.getElementById('txerr');e.textContent='';b.disabled=true;var t=b.textContent;b.textContent='بقرا الصفحات…';
  var j=await api('texts/scan',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  b.disabled=false;b.textContent=t;
  if(!j||!j.ok){e.textContent=(j&&j.error)||'مش عارف أقرا الصفحات';return;}
  TX.list=j.list||[];TX.at=j.at;paintTexts();txState();
  toast('القايمة اتحدّثت: '+(j.count||TX.list.length)+' نص');
});
document.getElementById('txsave').addEventListener('click',async function(){
  var b=this,e=document.getElementById('txerr');e.textContent='';b.disabled=true;
  var j=await api('texts/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:TX.items,en:TX.en})});
  b.disabled=false;
  if(!j||!j.ok){e.textContent=(j&&j.error)||'مش عارف أحفظ';return;}
  toast('اتحفظ في المسودة · '+j.count+' نص — لسه مش على الموقع');
  loadTexts();
});
document.getElementById('txpreview').addEventListener('click',async function(){
  var b=this,e=document.getElementById('txerr');e.textContent='';b.disabled=true;
  var j=await api('texts/preview',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:TX.items,en:TX.en})});
  b.disabled=false;
  if(!j||!j.ok){e.textContent=(j&&j.error)||'المعاينة فشلت';return;}
  openPreview(j.url);
  toast('دي المسودة — الزوار مش بيشوفوها');
});
document.getElementById('txpublish').addEventListener('click',async function(){
  var b=this,out=document.getElementById('txpubout'),e=document.getElementById('txerr');e.textContent='';b.disabled=true;
  var j=await api('texts/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:TX.items,en:TX.en})});
  b.disabled=false;out.className='pub on';
  if(!j||!j.ok){out.innerHTML='<p class="err">'+h((j&&j.error)||'التثبيت فشل')+'</p>';return;}
  out.innerHTML=pubOk(j,'النصوص اتسجلت في الريبو.','');
  loadTexts();
});
document.getElementById('txinline').addEventListener('click',function(){
  window.open('/?edit=1','_blank','noopener');
});
document.getElementById('txreset').addEventListener('click',async function(){
  var b=this;
  if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟ هيرجّع كل النصوص';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='رجّع كل النصوص';}},4000);return;}
  b.dataset.armed='0';b.textContent='رجّع كل النصوص';
  var j=await api('texts/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  if(j&&j.ok){TX.items={};toast('رجعت كل النصوص زي الأصل');loadTexts();}else toast('مش عارف');
});

}

/* ---- تعديل عربية موجودة ---- */
var ME={handle:null};
(function(){
  var q=document.getElementById('meq'); if(!q) return;
  q.addEventListener('input',async function(){
    var v=q.value.trim(), host=document.getElementById('meres');
    if(!v){host.innerHTML='';return;}
    var j=await api('cars/rows?q='+encodeURIComponent(v));
    var rows=(j&&j.rows)||[];
    host.innerHTML=rows.slice(0,8).map(function(r,i){return '<button type="button" class="ghost" data-mepick="'+i+'" style="width:100%;text-align:start">'+h(r.ar||r.name)+' <span class="muted" dir="ltr" style="font-size:11px">'+h((r.brandId||'')+'/'+(r.id||''))+'</span></button>';}).join('')||'<p class="muted">مفيش نتائج.</p>';
    [].forEach.call(host.querySelectorAll('[data-mepick]'),function(b){
      b.addEventListener('click',async function(){
        var r=rows[+b.getAttribute('data-mepick')];
        host.innerHTML='';
        var info=await api('model-info?handle='+encodeURIComponent(r.handle||r.id));
        if(!info||!info.ok){toast((info&&info.error)||'مش عارف أقرا العربية');return;}
        ME.handle=info.handle;
        document.getElementById('mename').value=info.name||'';
        document.getElementById('mear').value=info.ar||'';
        document.getElementById('meyf').value=info.yearFrom||'';
        document.getElementById('meyt').value=info.yearTo||'';
        document.getElementById('metrims').value=(info.trims||[]).join('، ');
        document.getElementById('mewho').textContent=(info.brandName||'')+' · '+(info.name||'');
        document.getElementById('meform').hidden=false;
      });
    });
  });
  document.getElementById('mesave').addEventListener('click',async function(){
    if(!ME.handle)return;
    var e=document.getElementById('meerr');e.textContent='';this.disabled=true;
    var j=await api('models/edit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
      handle:ME.handle,name:document.getElementById('mename').value.trim(),ar:document.getElementById('mear').value.trim(),
      yearFrom:document.getElementById('meyf').value,yearTo:document.getElementById('meyt').value,
      trims:document.getElementById('metrims').value})});
    this.disabled=false;
    if(!j||!j.ok){e.textContent=(j&&j.error)||'مش عارف أحفظ';return;}
    toast('اتحفظ — التغيير بيبان على الموقع على طول');
    document.getElementById('meform').hidden=true;ME.handle=null;
  });
  document.getElementById('medel').addEventListener('click',async function(){
    if(!ME.handle)return;
    var b=this;
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='متأكد؟ هتشال من الموقع';setTimeout(function(){if(b.isConnected){b.dataset.armed='0';b.textContent='امسح العربية من الكتالوج';}},4000);return;}
    b.disabled=true;
    var j=await api('models/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({handle:ME.handle})});
    b.disabled=false;b.dataset.armed='0';b.textContent='امسح العربية من الكتالوج';
    if(j&&j.ok){toast('اتشالت من الكتالوج');document.getElementById('meform').hidden=true;ME.handle=null;}
    else toast((j&&j.error)||'مش عارف أمسحها');
  });
})();

/* ---- التشغيل ---- */
(async function boot(){
  var s=null;
  try{s=await load();}catch(err){return;}
  if(!s)return;
  /* الصلاحيات الأول حتى في حالة كلمة المرور المؤقتة: الفورم اللي مش من صلاحياته
     ما يظهرش، وإلا بيبقى فيه زرار بيترفض لما تدوسه. */
  applyPerms();
  if(s.mustChange){showForceChange();return;}
  loadIndex();
  if(has('cars.add')||has('cars.edit')||has('cars.media')||has('cars.pieces'))loadModels();
  if(has('cars.edit'))loadCatalogue();
  if(has('theme.edit')||has('theme.publish'))loadTheme();
  if(has('fonts.edit')||has('fonts.publish'))loadFonts();
  if(has('faq.edit')||has('faq.publish'))loadFaq();
  if(has('texts.edit')||has('texts.publish'))loadTexts();
  if(has('brands.edit')||has('brands.publish'))loadBrands();
  if(has('slider.edit')||has('slider.publish')){loadSlides();bindSlideFiles();}
  if(has('gallery.edit')||has('gallery.publish')){loadGalleryPanel();bindGalleryFiles();bindGalleryVideo();bindGalleryPosterButtons();gTypeSync();}
  if(has('reviews.edit'))loadReviews();
  if(has('featured.edit'))loadFeatured();
  if(has('home.edit')||has('home.publish'))loadHome();
  if(has('cars.pieces')||has('cars.edit'))carSearch('','pcres',pickForPieces);
  if(has('cars.media')||has('cars.edit'))carSearch('','phres',pickForPhoto);
  if(has('views.read')){loadViews(7);loadQuota();}
  if(has('cars.edit'))loadWarranty();
  if(has('team.manage'))loadUsers();
})();`;

/* سكربت فحص الضمان: نداء واحد، ونتيجة واحدة. مفيش أي تخمين ولا اقتراح قريب -
   الرد إما سجل العميل نفسه أو «مفيش». */
/* الجراج: عربيات العميل محفوظة في متصفحه هو. مفيش حساب، مفيش رفع، ومفيش أي
   بيانات بتسيب الجهاز. بنحفظ العنوان واللينك وقت الحفظ، فالصفحة بتشتغل من غير
   ما تحتاج الكتالوج. وعلى صفحة أي عربية فيه زرار بيحفظها هنا. */
export const GARAGE_JS = String.raw`(function(){
  var KEY='inshield-garage';
  /* اللغة بتتقرا وقت الرسم مش وقت التحميل: زرار اللغة بيغيّر lang على <html>
     من غير ريفريش، فقيمة محفوظة هنا كانت بتفضل عربي. */
  function EN(){return document.documentElement.lang === 'en';}
  function L(ar,en){return EN()?en:ar;}
  function h(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  /* القراية بتحصّن نفسها: مدخل قديم أو تالف أو مش مصفوفة بيتجاهل، والصفوف
     الناقصة بتتشال بدل ما الصفحة تقع. */
  function read(){
    try{
      var raw=JSON.parse(localStorage.getItem(KEY)||'[]');
      if(!Array.isArray(raw))return [];
      return raw.filter(function(x){return x&&typeof x==='object'&&typeof x.href==='string'&&x.href;})
        .map(function(x){return {href:String(x.href),title:String(x.title||x.href),at:String(x.at||'')};})
        .slice(0,60);
    }catch(e){return [];}
  }
  function write(a){try{localStorage.setItem(KEY,JSON.stringify(a));return true;}catch(e){return false;}}
  function same(a,b){return a&&b&&a.href===b.href;}
  function isCarPage(){return /^\/brands\/[^\/]+\/[^\/]+/.test(location.pathname);}
  function tidy(s){return String(s==null?'':s).replace(/\s+/g,' ')
    .replace(/([\u0600-\u06FF])([A-Za-z0-9])/g,'$1 $2')
    .replace(/([A-Za-z0-9])([\u0600-\u06FF])/g,'$1 $2')
    .replace(/\s+/g,' ').trim();}
  function carFromPage(){
    var arEl=document.querySelector('.ki-ar')||document.querySelector('.ap-name .ap-ar');
    var latEl=document.querySelector('.ki-lat')||document.querySelector('.ki-en')||document.querySelector('.ap-name .ap-en');
    var ar=arEl?tidy(arEl.textContent):'';
    var lat=latEl?tidy(latEl.textContent):'';
    var t=(ar&&lat)?ar+' \u00b7 '+lat:(ar||lat);
    if(!t){
      var el=document.querySelector('.ap-name')||document.querySelector('#view-app h1');
      t=tidy(el?el.textContent:document.title);
    }
    return {href:location.pathname,title:t,at:new Date().toISOString()};
  }
  /* رسالة فوق الشاشة، مش تغيير نص الزرار بس: الزرار ممكن يتعاد بناؤه بعد
     رسم الصفحة، وكان العميل بيدوس ومش شايف أي حاجة. */
  function toast(msg,bad){
    var el=document.getElementById('garageToast');
    if(!el){
      el=document.createElement('div');
      el.id='garageToast';
      el.setAttribute('role','status');
      el.setAttribute('aria-live','polite');
      el.style.cssText='position:fixed;inset-inline:16px;bottom:calc(78px + env(safe-area-inset-bottom));z-index:9999;'
        +'max-width:420px;margin:0 auto;padding:13px 16px;border-radius:12px;font-weight:700;font-size:15px;'
        +'box-shadow:0 10px 30px rgba(0,0,0,.18);text-align:center;transition:opacity .2s ease;';
      document.body.appendChild(el);
    }
    el.style.background=bad?'#7a1f1f':'#12211a';
    el.style.color='#fff';
    el.textContent=msg;
    el.style.opacity='1';
    el.style.display='block';
    clearTimeout(el._t);
    el._t=setTimeout(function(){el.style.opacity='0';setTimeout(function(){el.style.display='none';},220);},3200);
  }
  function artSrc(){
    var sel=['.km-main img','.ki-stage img','.ap-art img','figure.ap-art img','#view-app .km-main img'];
    for(var i=0;i<sel.length;i++){
      var im=document.querySelector(sel[i]);
      if(im&&(im.currentSrc||im.src))return im.currentSrc||im.src;
    }
    return '';
  }
  /* الرسمة بتتفتح فوق الصفحة، ومعاها لينك تحميل. الزرار بيعمل الاتنين:
     يحفظ العربية في الجراج، ويعرض الرسمة. */
  function showArt(){
    /* الرسمة اتشالت من الموقع: مفيش عارض ومفيش تحميل. */
    return false;
    var src=artSrc();
    if(!src)return false;
    var ov=document.getElementById('garageArt');
    if(!ov){
      ov=document.createElement('div');
      ov.id='garageArt';
      ov.style.cssText='position:fixed;inset:0;z-index:10000;background:rgba(8,16,12,.88);display:none;align-items:center;justify-content:center;padding:14px;';
      var box=document.createElement('div');
      box.style.cssText='max-width:min(94vw,760px);width:100%;max-height:92vh;overflow:auto;background:#fff;border-radius:16px;padding:12px;position:relative;';
      box.innerHTML='<button type="button" id="garageArtClose" aria-label="'+L('إغلاق','Close')+'" style="position:absolute;inset-inline-end:8px;top:8px;z-index:2;width:38px;height:38px;border-radius:50%;border:1px solid #e3ece6;background:#fff;font-size:20px;line-height:1;cursor:pointer">\u00d7</button>'
        +'<img id="garageArtImg" alt="" style="width:100%;height:auto;border-radius:10px;display:block">'
        +'<a id="garageArtDl" download style="display:block;margin-top:10px;padding:13px 18px;border-radius:12px;background:#12211a;color:#fff;font-weight:700;text-align:center;text-decoration:none">'+L('حمّل الرسمة','Download the drawing')+'</a>';
      ov.appendChild(box);
      document.body.appendChild(ov);
      ov.addEventListener('click',function(e){
        if(e.target===ov||(e.target.closest&&e.target.closest('#garageArtClose'))){ov.style.display='none';}
      });
    }
    var img=ov.querySelector('#garageArtImg');
    img.src=src;
    var srcImg=document.querySelector('.km-main img')||document.querySelector('.ap-art img')||document.querySelector('figure.ap-art img');
    img.alt=srcImg?String(srcImg.alt||''):'';
    var dl=ov.querySelector('#garageArtDl');
    dl.href=src;
    dl.setAttribute('download',src.split('/').pop().split('?')[0]||'inshield-drawing.webp');
    ov.style.display='flex';
    return true;
  }
  function saveCar(btn){
    var car=carFromPage();
    var list=read().filter(function(x){return !same(x,car);});
    list.unshift(car);
    if(!write(list.slice(0,60))){
      toast(L('المتصفح مش سامح بالحفظ هنا. افتح الموقع في نافذة عادية وجرّب.','This browser is not letting the site save. Open the site in a normal window and try again.'),true);
      showArt();
      return;
    }
    if(btn){
      btn.textContent=L('محفوظة في الجراج ✓','Saved to your garage ✓');
      setTimeout(function(){btn.textContent=L('احفظ العربية في الجراج','Save this car to your garage');},2500);
    }
    toast(L('العربية اتحفظت في الجراج','Saved to your garage'),false);
    showArt();
  }
  /* الدوس بيتقرا من على المستند كله: الزرار بيتعاد بناؤه لما الصفحة تترسم
     تاني، فمستمع مربوط بالزرار نفسه كان بيضيع مع أول إعادة رسم. */
  document.addEventListener('click',function(e){
    var t=e.target;
    var b=(t&&t.closest)?t.closest('#garageSave'):null;
    if(!b)return;
    e.preventDefault();
    saveCar(b);
  },true);
  function addSaveButton(){
    if(!isCarPage()||document.getElementById('garageSave'))return;
    var host=document.querySelector('.ap-acts');
    if(!host){
      var h1=document.querySelector('.ap-name')||document.querySelector('#view-app h1');
      if(!h1||!h1.parentNode)return;
      host=document.createElement('div');
      host.className='ap-acts';
      h1.parentNode.insertBefore(host,h1.nextSibling);
    }
    var b=document.createElement('button');
    b.type='button';b.id='garageSave';b.className='btn btn-ghost btn-sm';
    b.style.marginInlineStart='8px';
    /* العربية المحفوظة بتفضل باينة «محفوظة» بعد الريفريش، مش بترجع لحالتها الأولى. */
    var saved=read().some(function(x){return x.href===location.pathname;});
    b.textContent=saved?L('محفوظة في الجراج ✓','Saved to your garage ✓'):L('احفظ العربية في الجراج','Save this car to your garage');
    host.appendChild(b);
  }
  function paintGarage(){
    var box=document.getElementById('garageList');if(!box)return;
    var a=read();
    if(!a.length){box.innerHTML='<p class="muted">'+L('الجراج فاضي. افتح صفحة عربيتك ودوس «احفظ العربية في الجراج».','Your garage is empty. Open your car\u2019s page and tap \u00abSave this car to your garage\u00bb.')+'</p>';return;}
    box.innerHTML='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">'+
      a.map(function(c){
        return '<div style="border:1px solid #e3ece6;border-radius:14px;padding:14px;background:#fff;display:flex;flex-direction:column;gap:10px">'+
          '<a href="'+h(c.href)+'" style="font-weight:700;text-decoration:none;color:#12211a">'+h(c.title)+'</a>'+
          '<div style="display:flex;gap:8px"><a class="btn btn-sm" href="'+h(c.href)+'">'+L('افتح صفحة الكيت','Open the kit page')+'</a>'+
          '<button class="btn btn-ghost btn-sm" data-gdel="'+h(c.href)+'" type="button">'+L('شيل','Remove')+'</button></div></div>';
      }).join('')+'</div>';
    [].forEach.call(box.querySelectorAll('[data-gdel]'),function(b){b.addEventListener('click',function(){
      var list=read().filter(function(x){return x.href!==b.getAttribute('data-gdel');});
      write(list);paintGarage();});});
  }
  function start(){addSaveButton();paintGarage();}
  /* الصفحة بتترسم تاني بعد ما الكتالوج يوصل، فالزرار بيرجع يتضاف كل ما
     المحتوى يتغير، وبعد ثانية كمان احتياطي. */
  try{
    var mo=new MutationObserver(function(){if(isCarPage()&&!document.getElementById('garageSave'))addSaveButton();});
    mo.observe(document.body,{childList:true,subtree:true});
  }catch(e){}
  /* تبديل اللغة: زرار الحفظ والقايمة يتعادوا بالإنجليزي في نفس الصفحة */
  document.addEventListener('inshield:lang',function(){
    var b=document.getElementById('garageSave');
    if(b){b.parentNode.removeChild(b);addSaveButton();}
    paintGarage();
  });
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
  setTimeout(start,1200);
  setTimeout(start,3000);
})();`;

export const WARRANTY_JS = String.raw`(function(){
  var f=document.getElementById('wc'),q=document.getElementById('wcq'),
      e=document.getElementById('wcerr'),r=document.getElementById('wcres'),b=document.getElementById('wcgo');
  if(!f)return;
  /* الصفحة نفسها بقت بتتكتب بلغة العميل على السيرفر، والنتيجة بتتبني هنا،
     فلازم نفس اللغة تتطبّق على الكارت والزرار والرسايل. */
  var EN = document.documentElement.lang === 'en';
  function L(ar,en){return EN?en:ar;}
  function h(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function d(x){if(!x)return '';var t=new Date(x);return t.toLocaleDateString('ar-EG',{day:'2-digit',month:'long',year:'numeric'});}
  /* لينك الشهادة اللي بيتبعت على واتساب بيفتح الصفحة دي برقم الشهادة جاهز،
     فالعميل بيشوف شهادته على طول من غير ما يكتب حاجة. */
  try{
    var num=new URLSearchParams(location.search).get('num');
    if(num&&q){q.value=num;setTimeout(function(){if(f.requestSubmit)f.requestSubmit();else f.dispatchEvent(new Event('submit',{cancelable:true}));},80);}
  }catch(err){}
  f.addEventListener('submit',async function(ev){
    ev.preventDefault();
    e.textContent='';r.innerHTML='';
    var v=q.value.trim();
    if(v.length<4){e.textContent=L('اكتب رقم اللوحة أو التليفون كامل.','Type the full plate or phone number.');return;}
    b.disabled=true;
    var j=null;
    try{var res=await fetch('/api/warranty/check',{method:'POST',headers:{'content-type':'application/json','x-inshield':'1'},body:JSON.stringify({q:v})});j=await res.json();}catch(x){j=null;}
    b.disabled=false;
    if(!j||!j.ok){e.textContent=(j&&j.error)||L('مش قادر أفحص دلوقتي. جرّب تاني بعد شوية.','Cannot check right now. Try again in a moment.');return;}
    if(!j.found){
      r.innerHTML='<div style="border:1px solid #e3ece6;border-radius:14px;padding:16px;background:#fff"><b>'+L('مفيش سجل بالرقم ده','No record with this number')+'</b>'+
        '<p class="muted" style="margin:8px 0 0">'+L('اتأكد من الرقم، أو كلّمنا على واتساب وإحنا نشوفه معاك.','Check the number, or message us on WhatsApp and we will look it up with you.')+'</p></div>';
      return;
    }
    /* الشهادة نفسها بتظهر في الصفحة، بنفس تصميم الـPDF: مفيش كارت بيانات
       مختصر. العميل بيشوف شهادته كاملة، والزرار بينزّل نفس الشهادة ملف. */
    r.innerHTML = '<div class="cv-wrap">' + (j.view || '') + '</div>' +
      '<div class="cv-acts">' +
        (j.cert ? '<a class="cv-dl" href="' + h(j.cert) + '" download>' + L('نزّل شهادة الضمان PDF','Download the warranty PDF') + '</a>' : '') +
        '<p class="cv-note">' + L('دي شهادة الضمان بتاعتك، ورقم العربية ورقم الشهادة هما اللي بيتحققوا بيهم.','This is your warranty certificate; the plate and the certificate number are what we check against.') + '</p>' +
      '</div>';
  });
  /* شهادة نموذجية للعرض والاختبار: /warranty?sample=1 - مفيش أي لينك ليها في الصفحة. */
  if(r && r.getAttribute('data-sample') === '1'){
    fetch('/api/warranty/sample').then(function(t){return t.json();}).then(function(k){
      if(k && k.ok && k.view){ r.innerHTML = '<div class="cv-wrap">' + k.view + '</div>'; }
    }).catch(function(){});
  }
})();`;

export function loginPage() {
  return `<!doctype html><html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>دخول الإدارة — InShield</title><meta name="robots" content="noindex,nofollow">
<style>${BASE_CSS}
.login{min-height:100vh;display:grid;place-items:center;padding:18px}
.login .card{width:100%;max-width:380px}
.login .brand{margin-bottom:18px}
.login button{width:100%;margin-top:6px}
</style></head><body>
<div class="login"><div class="card">
  <div class="brand"><span class="mark">IS</span><div><b>InShield</b><i>لوحة الإدارة</i></div></div>
  <form id="f">
    <div style="margin-bottom:12px"><label for="u">اسم المستخدم</label><input id="u" name="u" autocomplete="username" dir="ltr" required></div>
    <div style="margin-bottom:6px"><label for="p">كلمة المرور</label>
      <div style="position:relative">
        <input id="p" name="p" type="password" autocomplete="current-password" dir="ltr" required
               autocapitalize="none" autocorrect="off" spellcheck="false" style="padding-inline-end:64px">
        <button type="button" id="eye" aria-label="إظهار كلمة المرور"
                style="position:absolute;inset-inline-end:6px;top:50%;transform:translateY(-50%);padding:6px 10px;font-size:12px;background:transparent;border:1px solid var(--line)">إظهار</button>
      </div></div>
    <p class="err" id="e"></p>
    <button class="primary" id="go" type="submit">دخول</button>
  </form>
  <p class="muted" style="margin:14px 0 0;text-align:center"><a href="/">رجوع للموقع</a></p>
</div></div>
<script src="/admin-login.js" defer></script></body></html>`;
}

function permsScript(perms) {
  try {
    return '<script type="application/json" id="perms-json">' + JSON.stringify(perms || []).replace(/</g, '\\u003c') + '</script>';
  } catch (e) { return ''; }
}

export function panelPage(perms) {
  return `<!doctype html><html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>لوحة الإدارة — InShield</title>${permsScript(perms)}<meta name="robots" content="noindex,nofollow">
<style>${BASE_CSS}
header.top{position:sticky;top:0;z-index:5;background:rgba(5,15,10,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
header.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:12px;padding-bottom:12px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}
@media(max-width:640px){.stats{grid-template-columns:1fr}}
.stat{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px}
.stat b{display:block;font-size:22px;color:#fff}
.stat span{font-size:12px;color:var(--muted);display:block;line-height:1.6;overflow-wrap:anywhere}
.stat span em{display:block;font-style:normal;font-size:11px;color:var(--muted);opacity:.8;margin-top:2px}
/* السنوات عمود ضيق على الموبايل: لو اتكسرت عند الشَرطة كل صف يبقى "2026-" و"2027"
   تحت بعض والجدول يبان مكسور. الفاصل غير القابل للكسر بيسيبها توكن واحد،
   والخط بيصغر شوية على 360 عشان ما تطلعش بره العمود. */
.yr{white-space:nowrap;font-variant-numeric:tabular-nums}
@media(max-width:400px){.yr{font-size:11px}}
section{margin:18px 0}
.drop{border:1px dashed var(--line2);border-radius:14px;padding:16px;text-align:center;color:var(--muted);cursor:pointer;background:#07160e}
.drop.has{border-style:solid;border-color:var(--green);color:var(--txt)}
.drop img{max-width:100%;max-height:180px;border-radius:10px;display:block;margin:0 auto 8px}
.fqrow{border:1px solid var(--line);border-radius:12px;background:var(--panel);margin-bottom:8px;overflow:hidden}
#brlist{max-height:520px;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:8px;background:var(--panel)}
.brrow{display:flex;gap:6px;align-items:center;margin-bottom:6px}
.brrow .brn{min-width:26px;text-align:center;color:var(--muted);font-size:12px}
.brrow input{flex:1;min-width:0}
.brrow .brbt{padding:2px 8px;min-width:0}
.fqrow.on{border-color:var(--accent)}
.fqhead{display:flex;align-items:center;gap:10px;width:100%;text-align:right;background:none;border:0;color:var(--txt);padding:12px 14px;font:inherit;cursor:pointer}
.fqnum{flex:0 0 auto;width:24px;height:24px;border-radius:8px;background:rgba(47,180,90,.14);color:var(--accent);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}
.fqt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}
.fqcar{flex:0 0 auto;color:var(--muted);font-size:11px}
.fqbody{padding:0 14px 14px;border-top:1px solid var(--line)}
.fqbody label{display:block;font-size:12px;color:var(--muted);margin:10px 0 4px}
.fqbody input,.fqbody textarea{width:100%;background:#04120b;border:1px solid var(--line);border-radius:8px;color:var(--txt);padding:8px 10px;font:inherit;font-size:14px}
.tbox{width:100%;background:#04120b;border:1px solid var(--line);border-radius:8px;color:var(--txt);padding:8px 10px;font:inherit;font-size:14px;resize:vertical}
.fqbody textarea{resize:vertical}
.fqacts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.fqacts .danger{margin-inline-start:auto;background:rgba(255,86,86,.12);border:1px solid rgba(255,86,86,.45);color:#ff9b9b;border-radius:10px;padding:8px 14px;font:inherit;cursor:pointer}
.fqacts .danger[data-armed="1"]{background:rgba(255,86,86,.24);color:#fff}
.draft{display:flex;gap:12px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:10px;background:var(--panel)}
.draft img{width:74px;height:52px;object-fit:cover;border-radius:8px;background:#000}
.draft .n{flex:1;min-width:0}
.draft .n b{display:block;font-size:14px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.draft .n span{font-size:12px;color:var(--muted);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.list{display:grid;gap:8px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:right;padding:8px 6px;border-bottom:1px solid var(--line)}
th{color:var(--muted);font-weight:600;position:sticky;top:0;background:#08170f}
.tbox{max-height:420px;overflow:auto;border:1px solid var(--line);border-radius:12px;margin-top:10px}
/* الموبايل هو الأساس: أي جدول في البانل بيتحوّل كروت على الشاشات الضيقة،
   وكل صف بيبقى كارت فيه اسم الحقل واسمه جنبه — مفيش عمود بيتقص ولا سكرول
   أفقي مستخبي. الجداول اللي لسه جدول (مش متحوّلة) بيبان لها سكرول واضح. */
@media (max-width:640px){
  .tbox{overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:var(--green) transparent}
  .tbox::-webkit-scrollbar{height:9px}
  .tbox::-webkit-scrollbar-thumb{background:var(--green);border-radius:9px}
  table.wtbl,table.mcards{font-size:13.5px}
  table.wtbl thead,table.mcards thead{display:none}
  table.wtbl,table.wtbl tbody,table.mcards,table.mcards tbody{display:block;width:100%}
  table.wtbl tr,table.mcards tr{display:block;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:0 0 10px;background:#07160e}
  table.wtbl td,table.mcards td{display:flex;gap:10px;align-items:baseline;justify-content:space-between;border:0;padding:4px 0;text-align:start;white-space:normal!important;overflow-wrap:anywhere}
  table.wtbl td::before,table.mcards td::before{content:attr(data-l);color:var(--muted);font-size:12px;flex:0 0 78px}
  table.wtbl td[data-l=""],table.mcards td[data-l=""]{display:block;border-top:1px solid var(--line);margin-top:8px;padding-top:10px}
  table.wtbl td[data-l=""]::before,table.mcards td[data-l=""]::before{display:none}
  table.wtbl td[data-l=""] a,table.wtbl td[data-l=""] button,table.mcards td[data-l=""] a,table.mcards td[data-l=""] button{margin:0 0 6px}
  table.mcards td input{width:100%!important;max-width:none}
  /* الخانة اللي جواها إدخال + كلمة «اعرض»: الكلام كان بيتقص على الشمال لأن
     الخانة كانت سطر واحد. بنسمح باللف ونخلي المحتوى ياخد عرضه. */
  table.mcards td,table.wtbl td{flex-wrap:wrap}
  table.mcards td > *,table.wtbl td > *{min-width:0;max-width:100%}
  table.mcards td label,table.wtbl td label{flex:1 1 100%;margin-top:2px;white-space:nowrap;flex-wrap:nowrap;justify-content:flex-start}
}
.toast{position:fixed;inset-inline:0;bottom:18px;display:flex;justify-content:center;pointer-events:none;z-index:9}
.toast div{background:#0e2a19;border:1px solid var(--green);color:#fff;padding:11px 16px;border-radius:12px;font-size:14px;max-width:92vw}
.pub{display:none;margin-top:12px}
.pub.on{display:block}
.pub a{display:inline-block;margin-top:6px}
.badge{font-size:11px;padding:2px 7px;border-radius:999px;background:rgba(149,203,115,.14);color:var(--green)}
.themerow{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:12px;padding:8px 10px;background:#07160e}
.themerow .lbl{flex:1;min-width:0;font-size:13px;color:var(--txt)}
.themerow .lbl small{display:block;color:var(--muted);font-size:11px;direction:ltr;text-align:right;margin-top:2px;font-family:ui-monospace,Menlo,Consolas,monospace}
.themerow input[type=color]{width:38px;height:34px;padding:2px;border-radius:9px;border:1px solid var(--line2);background:#07160e;flex:0 0 auto;cursor:pointer}
.themerow input.hex{width:96px;flex:0 0 auto;padding:8px 10px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;direction:ltr;text-align:center}
.themegrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@media(max-width:640px){.themegrid{grid-template-columns:1fr}}
.tgroup{margin-top:16px}
.tgroup h3{font-size:13px;color:var(--muted);font-weight:600;margin:0 0 8px}
.tgroup .cnt{color:var(--muted);font-size:11px;font-weight:400}
.tsw{display:grid;grid-template-columns:repeat(auto-fill,minmax(82px,1fr));gap:8px}
.tsw .cell{border:1px solid var(--line);border-radius:10px;padding:6px;background:#07160e;display:flex;flex-direction:column;gap:5px}
.tsw .cell .lb{font-size:10px;color:var(--muted);text-align:center;line-height:1.3;min-height:13px}
.tsw input[type=color]{width:100%;height:30px;padding:0;border:0;border-radius:7px;background:transparent;cursor:pointer}
.tsw input.hex{width:100%;padding:3px 4px;font-size:10px;font-family:ui-monospace,Menlo,Consolas,monospace;direction:ltr;text-align:center;border-radius:6px;background:#04120b;border:1px solid var(--line);color:var(--txt)}
.tprev{margin-top:14px;border-radius:14px;padding:16px;border:1px solid var(--line);background:#fafaf8}
.tprev .pcard{background:#ffffff;border:1px solid #e6e4df;border-radius:6px;padding:14px}
.tprev .pcard b{color:#0b0f0c;font-size:15px}
.tprev .pcard p{color:#6b6f6a;font-size:12px;margin:6px 0 12px}
.tprev .pchip{display:inline-block;background:#2fb45a;color:#04150a;font-weight:700;font-size:12px;padding:6px 12px;border-radius:4px}
.tprev .plink{color:#0b7a37;font-weight:700;font-size:12px;margin-inline-start:10px}
.tprev .pmeta{margin-top:12px;color:#6b6f6a;font-size:11px}
.tcontrast{margin-top:14px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:#07160e}
.tcontrast h3{font-size:12px;color:var(--muted);margin:0 0 8px;font-weight:600}
.tcontrast .row2{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:4px 0;border-top:1px solid rgba(149,203,115,.10)}
.tcontrast .row2:first-of-type{border-top:0}
.tcontrast .r{font-variant-numeric:tabular-nums;direction:ltr;flex:0 0 auto}
.tcontrast .ok{color:var(--green)}
.tcontrast .warn{color:#ffb4a2}
.tcontrast .note{color:var(--muted);font-size:11px;margin-top:8px;line-height:1.6}
.tstate{font-size:12px;padding:3px 9px;border-radius:999px;border:1px solid var(--line2);color:var(--muted)}
.tstate.dirty{color:#ffd479;border-color:#7a5c1e}
.pchecks{display:flex;flex-wrap:wrap;gap:8px}
.pchecks label{display:flex;align-items:center;gap:6px;font-size:12.5px;white-space:nowrap;color:var(--txt);
border:1px solid var(--line);border-radius:10px;padding:6px 10px;background:rgba(255,255,255,.02);cursor:pointer}
.pchecks input{accent-color:var(--green);margin:0}
.uchips{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}
.uchip{font-size:11px;padding:3px 9px;border-radius:999px;border:1px solid var(--line2);color:var(--txt)}
.uchip.own{background:rgba(149,203,115,.16);color:var(--green);border-color:transparent}
.urow{border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--panel);display:grid;gap:10px}
.urow .un b{font-size:14px;color:#fff}
.urow .ubtns{display:flex;gap:8px;flex-wrap:wrap}
.urow .uout .ok{color:var(--green);margin:0}
.urow .uout{font-size:13px}
.banner{border-color:#7a5c1e;background:linear-gradient(180deg,#1d1608,#141006)}
.banner b{color:#ffd479}
.anav{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 6px}
.anav button{font:inherit;font-size:13px;padding:8px 14px;border-radius:999px;border:1px solid var(--line2);
background:transparent;color:var(--muted);cursor:pointer}
.anav button.on{background:linear-gradient(160deg,var(--green),var(--green-deep));color:#04120b;border-color:transparent;font-weight:700}
.srow{display:grid;grid-template-columns:86px 1fr auto;gap:12px;align-items:center;border:1px solid var(--line);
border-radius:12px;padding:10px;background:var(--panel)}
.srow img{width:86px;height:56px;object-fit:cover;border-radius:8px;background:#000;display:block}
.srow .sn{min-width:0}
.srow .sn b{display:block;font-size:14px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.srow .sn span{font-size:12px;color:var(--muted);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.srow .sb{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.srow button{font:inherit;font-size:12px;padding:5px 9px}
.drop2{border:1px dashed var(--line2);border-radius:10px;padding:10px;text-align:center;color:var(--muted);font-size:12.5px;cursor:pointer}
/* إطار القص: كل إطار بنفس مقاس العرض الحقيقي (موبايل 9:16، ديسكتوب 16:9)
   عشان اللي يشوفه هنا هو اللي هيشوفه العميل، مش تقريب. */
.cropframe{position:relative;overflow:hidden;border:1px solid var(--line2);border-radius:10px;background:#111;cursor:crosshair;touch-action:none;aspect-ratio:9/16;max-height:320px;margin-inline:auto}
.cropframe.is-d{aspect-ratio:16/9;max-height:220px}
.cropframe img{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none}
.cropframe .cropdot{position:absolute;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.35);box-shadow:0 0 0 1px rgba(0,0,0,.6);pointer-events:none}
.cropframe::after{content:'';position:absolute;inset:0;border:1px solid rgba(255,255,255,.14);border-radius:10px;pointer-events:none}
.drop2.has{color:var(--txt);border-style:solid}
.drop2 img{width:100%;height:64px;object-fit:cover;border-radius:6px;margin-top:6px}
.area{display:none}
.area.on{display:block}
</style></head><body>
<header class="top"><div class="wrap">
  <div class="brand"><span class="mark">IS</span><div><b>InShield</b><i>لوحة الإدارة</i></div></div>
  <div style="display:flex;gap:8px;align-items:center">
    <a class="muted" href="/" target="_blank" rel="noopener">الموقع</a>
    <button class="ghost" id="out">خروج</button>
  </div>
</div></header>

<div class="wrap">
  <div class="card banner" id="mcbanner" hidden>
    <h2><b>كلمة المرور اللي معاك مؤقتة</b></h2>
    <p class="muted" style="margin:8px 0 0">لازم تغيّرها قبل ما تقدر تستعمل أي قسم تاني. الفورم تحت في «بيانات الدخول».</p>
  </div>
  <div class="card" id="noperm" hidden>
    <h2>القسم ده مش من صلاحياتك</h2>
    <p class="muted" style="margin:8px 0 10px">انت داخل، بس القسم اللي فتحته مش من الأقسام اللي عليك. دي الأقسام اللي تقدر تدخلها:</p>
    <div class="uchips" id="npmine"></div>
    <p class="muted" style="margin:12px 0 0">لو محتاج قسم تاني، كلّم صاحب الحساب.</p>
  </div>
  <div class="stats">
    <div class="stat"><b id="s1">—</b><span>موديل في الكتالوج<em id="s1b"></em></span></div>
    <div class="stat"><b id="s2">—</b><span>ضفتها من اللوحة<em id="s2b">الرقم ده يزيد أول ما تضيف موديل</em></span></div>
    <div class="stat"><b id="s3">—</b><span>مرة نشر من اللوحة<em id="s3b">بيعد كل أنواع النشر: الموديلات، الصور، سابقة الأعمال، الشرائح، الألوان، الخطوط</em></span></div>
  </div>
  <div id="homebar" hidden><button type="button" id="homego" class="ghost" style="min-height:44px;margin:0 0 12px">‹ الرئيسية</button></div>
  <div id="rooms"></div>
  <nav class="anav" id="anav" hidden></nav>
  <div class="area" data-area="index">
    <section class="card" data-perm="*">
      <h2>فهرس الموقع</h2>
      <p class="muted" style="margin:0 0 12px">كل قسم على الموقع في قايمة واحدة، من أول الرئيسية لآخر قسم ضفته انت. زرار الصف بيفتح الشاشة اللي بتعدّل القسم. اللي مكتوب جنبه «مفيش شاشة تعديل» ملوش شاشة في اللوحة دلوقتي.</p>
      <div class="tbox"><table><thead><tr><th>القسم</th><th>اللينك</th><th>الحالة</th><th>التعديل</th></tr></thead><tbody id="ixtb"></tbody></table></div>
      <p class="muted" id="ixcount" style="margin:10px 0 0">—</p>
    </section>
  </div>
  <div class="area" data-area="cars">
    <section class="card" data-perm="cars.edit">
      <h2>الكتالوج <span class="badge" id="cxcount"></span></h2>
      <p class="muted" style="margin:0 0 10px">كل موديل على الموقع في شاشة واحدة. ابحث بالماركة أو الموديل أو السنة، حدّد السعر، أو اخفي الموديل. الإخفاء بيشيل الصف من الكتالوج ومن البحث ومن السايت ماب، وصفحته بترجع «مش موجودة»، والرجوع بنفس الزرار - من غير كوميت ولا ديبلوي.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 10px">
        <input id="cxq" placeholder="دوّر باسم الماركة أو الموديل أو السنة" style="flex:1;min-width:220px">
        <button class="ghost" id="cxadd" data-need-perm="cars.add" type="button">＋ أضف موديل</button>
      </div>
      <p class="muted" id="cxnote" style="margin:0 0 8px">—</p>
      <div class="tbox"><table><thead><tr><th>الماركة</th><th>الموديل</th><th>السنين</th><th>رسمة</th><th>السعر</th><th>الحالة</th></tr></thead><tbody id="cxtb"></tbody></table></div>
    </section>
    <section class="card" data-perm="cars.add">
      <h2>أضف موديل</h2>
      <form id="add" class="row">
        <div class="row g2">
          <div><label for="brand">الماركة</label><select id="brand"></select></div>
          <div><label for="model">اسم الموديل (إنجليزي)</label><input id="model" placeholder="X3" dir="ltr"></div>
        </div>
        <div id="newbrand" class="row g2" hidden>
          <div><label for="bn">اسم الماركة (إنجليزي)</label><input id="bn" dir="ltr" placeholder="BMW"></div>
          <div><label for="ba">اسم الماركة (عربي)</label><input id="ba" placeholder="بي إم دبليو"></div>
        </div>
        <div><label for="ar">عنوان الكارت بالعربي</label><input id="ar" placeholder="طقم الحماية الداخلي BMW X3 2025"></div>
        <div class="row g3">
          <div><label for="yf">من سنة</label><input id="yf" type="number" inputmode="numeric" min="1990" max="2100" dir="ltr"></div>
          <div><label for="yt">إلى سنة</label><input id="yt" type="number" inputmode="numeric" min="1990" max="2100" dir="ltr"></div>
          <div><label>&nbsp;</label><div class="muted" id="yhint" style="padding-top:11px">السنين تتحط زي ما هي على الكارت</div></div>
        </div>
        <div><label for="trims">الفئات (فاصلة بين كل فئة والتانية — سيبها فاضية لو العربية فئة واحدة)</label><input id="trims" placeholder="20 - xLine، 30 xDrive"></div>
        <div>
          <label>صورة الصالون</label>
          <div class="muted" style="padding:11px 0">صور الكيتات اتشالت من الموقع. صورة الصالون بتترفع من «العربيات ← صور» بعد ما تضيف الموديل — هي اللي بتظهر في صفحة الكيت والكارت.</div>
          <div class="drop" id="drop" hidden>رفع الصورة القديم<input id="file" type="file" accept="image/*" hidden></div>
        </div>
        <p class="err" id="ae"></p>
        <div><button class="primary" id="addbtn" type="submit">أضف للمسودة</button></div>
      </form>
    </section>
    <section class="card" data-perm="cars.add">
      <h2>المسودة (لسه مش على الموقع)</h2>
      <p class="muted" id="dnote">مفيش حاجة في المسودة.</p>
      <div class="list" id="dlist"></div>
      <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
        <button class="primary" id="pub" data-need-perm="cars.publish" disabled>انشر على الموقع</button>
        <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
        <span class="muted" id="pubbusy"></span>
      </div>
      <div class="pub" id="pubout"></div>
    </section>
    <section class="card" data-perm="cars.edit">
    <h2>تعديل عربية موجودة</h2>
    <p class="muted" style="margin:0 0 10px">دوّر على العربية، عدّل اسمها أو عنوانها أو سنينها أو فئاتها، واحفظ. التغيير بيبان على الموقع على طول من غير ديبلوي، والرجوع عنه من نفس الشاشة.</p>
    <input id="meq" type="search" placeholder="دوّر باسم العربية أو الماركة…">
    <div id="meres" style="margin-top:8px"></div>
    <div id="meform" hidden style="margin-top:12px;border-top:1px solid var(--line2);padding-top:12px">
      <p class="muted" id="mewho" style="margin:0 0 8px"></p>
      <div class="row g2">
        <div><label>اسم الموديل</label><input id="mename" dir="ltr"></div>
        <div><label>عنوان الكارت بالعربي</label><input id="mear"></div>
      </div>
      <div class="row g2" style="margin-top:8px">
        <div><label>من سنة</label><input id="meyf" type="number" dir="ltr"></div>
        <div><label>إلى سنة</label><input id="meyt" type="number" dir="ltr"></div>
      </div>
      <div style="margin-top:8px"><label>الفئات (فاصلة بين كل فئة والتانية)</label><input id="metrims" placeholder="20 - xLine، 30 xDrive"></div>
      <p class="err" id="meerr"></p>
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button class="primary" id="mesave" type="button">احفظ التعديل</button><button class="ghost" id="medel" type="button">امسح العربية من الكتالوج</button></div>
    </div>
  </section>

  <section class="card" data-perm="cars.publish">
      <h2>المنشور من اللوحة</h2>
      <p class="muted" id="lnote">مفيش موديلات مضافة من اللوحة.</p>
      <div class="list" id="llist"></div>
    </section>
    <section class="card" data-perm="cars.add,cars.edit,cars.media,cars.pieces">
      <h2>الموديلات على الموقع <span class="badge" id="mtotal"></span></h2>
      <input id="q" placeholder="دوّر باسم الماركة أو الموديل" style="margin-top:6px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center">
        <button class="ghost" id="pricesOff" type="button">اقفل كل الأسعار</button>
        <button class="ghost" id="pricesOn" type="button">افتح كل الأسعار</button>
        <span class="muted" id="pricesState">—</span>
      </div>
      <div class="tbox"><table><thead><tr><th>الماركة</th><th>الموديل</th><th>السنين</th><th>رسمة</th><th>السعر</th></tr></thead><tbody id="mtb"></tbody></table></div>
    </section>
  </div>
  <div class="area" data-area="pieces">
  <section class="card" data-perm="cars.pieces,cars.edit">
    <h2>قطع الكيت</h2>
    <p class="muted" style="margin:0 0 12px">اختار عربية، وعدّل قايمة القطع اللي بتظهر على صفحتها. التعديل بيتحفظ في مسودة الأول — الموقع ما بيتغيرش غير لما حد ينشر.</p>
    <input id="pcq" placeholder="دوّر باسم العربية أو الماركة" style="margin-bottom:10px">
    <div class="list" id="pcres"></div>
    <div id="pcedit" hidden>
      <h2 style="margin-top:20px" id="pctitle">—</h2>
      <p class="muted" style="margin:0 0 8px;font-size:12px">اسم القطعة بالعربي هو اللي بيظهر للعميل. الاسم الإنجليزي تحت كل قطعة للنسخة الإنجليزية من الموقع بس.</p>
      <div class="list" id="pclist"></div>
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="ghost" id="pcadd" type="button">＋ زوّد قطعة</button>
        <button class="primary" id="pcsave" type="button">احفظ في المسودة</button>
        <button id="pcpublish" data-need-perm="cars.publish" type="button">انشر على الموقع</button>
        <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
        <button class="ghost" id="pcback" type="button">رجّع المحفوظ</button>
      </div>
      <p class="err" id="pcerr"></p>
      <div class="pub" id="pcpubout"></div>
      <div style="margin-top:22px;border-top:1px solid var(--line2);padding-top:16px">
        <h2>ملف رسمة الكيت</h2>
        <p class="muted" style="margin:0 0 10px">لو الرسمة دي جاية من ملف رسمة الكيت، ارفع الملف هنا. بيتخزن مع العربية على السيرفر، ووصل إشعار إنه اتسلّم. البلاطة نفسها مش بتتعمل لوحدها — حد بياخد الملف ويعملها، وبعدها بتظهر على الموقع.</p>
        <input id="shfile" type="file" accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg" style="margin-bottom:8px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button class="primary" id="shsend" type="button">ارفع الشيت</button>
          <span class="muted" id="shbusy"></span>
        </div>
        <p class="muted" id="shstate" style="margin-top:8px"></p>
        <p class="err" id="sherr"></p>
      </div>
    </div>
  </section>
  </div>

  <div class="area" data-area="photos">
  <section class="card" data-perm="cars.media,cars.edit">
    <h2>صور الداخلية</h2>
    <p class="muted" style="margin:0 0 12px">اختار عربية، وحدّد صورتها. الصورة بتتحفظ في مسودة الأول، والنشر بيخليها تبان على الموقع في نفس اللحظة. النسخة اللي في الريبو بتتكتب كمان لما التوكن يشتغل، و merge-interiors بيربطها بالعربية وقت الديبلوي.</p>
    <input id="phq" placeholder="دوّر باسم العربية أو الماركة" style="margin-bottom:10px">
    <div class="list" id="phres"></div>
    <div id="phedit" hidden>
      <h2 style="margin-top:20px" id="phtitle">—</h2>
      <div id="phcur" style="margin-bottom:12px"></div>
      <div class="drop2" id="phdrop">دوس واختار صورة الداخلية<input id="phfile" type="file" accept="image/*" hidden></div>
      <div id="phcropBlock">
        <label>شكل الصورة على الموبايل وعلى الديسكتوب</label>
        <p class="muted" style="margin:0 0 8px">اسحب النقطة على الصورة تحدد الجزء اللي يفضل ظاهر، والشريط يكبّر ويصغّر. الضبط ده للصورة دي بس.</p>
        <div class="row g2">
          <div>
            <div class="cropframe" id="phcropM" data-bp="m"><img alt=""><span class="cropdot"></span></div>
            <label for="phzoomM">تكبير الموبايل</label>
            <input id="phzoomM" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
          <div>
            <div class="cropframe is-d" id="phcropD" data-bp="d"><img alt=""><span class="cropdot"></span></div>
            <label for="phzoomD">تكبير الديسكتوب</label>
            <input id="phzoomD" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
        </div>
        <button class="ghost" id="phcropReset" type="button">رجّع الصورة زي ما هي</button>
      </div>
      <p class="err" id="pherr"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="primary" id="phsave" type="button">احفظ في المسودة</button>
        <button id="phpublish" data-need-perm="cars.publish" type="button">انشر على الموقع</button>
        <p class="muted" style="margin:8px 0 0">الصورة بتظهر على الموقع خلال دقيقة على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
        <button class="ghost" id="phclear" type="button">شيل الصورة</button>
        <button class="ghost" id="phrevert" type="button" title="يمسح تعديل اللوحة ويرجّع الصورة اللي في الريبو">رجّع نسخة الريبو</button>
        <button class="ghost" id="phback" type="button">إلغاء</button>
      </div>
      <div class="pub" id="phpubout"></div>
    </div>
  </section>
  </div>

  <div class="area" data-area="reviews">
  <section class="card" data-perm="reviews.edit">
    <h2>التقييمات</h2>
    <p class="muted" style="margin:0 0 12px">الرقم والعدد واسم المكان بيتكتبوا هنا مرة واحدة، والنشر بيحطهم في الملفين اللي الموقع بيقرا منهم — ملف الهيدر وملف السلايدر — في كوميت واحد. الكروت تحت بتتعدل لوحدها، ومفيهاش أي خانة للرقم ولا للعدد.</p>
    <div class="row g2">
      <div><label for="rvrating">التقييم (من ٥)</label><input id="rvrating" dir="ltr" inputmode="decimal" placeholder="4.9"></div>
      <div><label for="rvcount">عدد التقييمات</label><input id="rvcount" dir="ltr" inputmode="numeric" placeholder="27"></div>
    </div>
    <div class="row g2">
      <div><label for="rvlisting">اسم المكان على جوجل</label><input id="rvlisting" placeholder="Inshield protection"></div>
      <div><label for="rvurl">لينك «اكتب تقييم»</label><input id="rvurl" dir="ltr" placeholder="https://search.google.com/..."></div>
    </div>
    <p class="muted" id="rvread" style="margin:6px 0 0">—</p>
    <p class="err" id="rverr"></p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <button class="primary" id="rvsave" type="button">احفظ في المسودة</button>
      <button id="rvpublish" data-need-perm="reviews.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="rvreset" type="button">رجّع المنشور</button>
      <span class="tstate" id="rvst">—</span>
    </div>
    <div class="pub" id="rvpubout"></div>
  </section>
  <section class="card" data-perm="reviews.edit">
    <h2>كروت آراء العملاء</h2>
    <p class="muted" style="margin:0 0 12px">دي الكروت اللي بتلف في السلايدر. الترتيب هنا هو الترتيب على الموقع.</p>
    <div class="list" id="rvlist"></div>
    <div style="margin-top:10px"><button class="ghost" id="rvadd" type="button">＋ زوّد كارت</button></div>
  </section>
  </div>

  <div class="area" data-area="featured">
  <section class="card" data-perm="featured.edit">
    <h2>الأكثر مبيعاً</h2>
    <p class="muted" style="margin:0 0 12px">العربيات اللي في الشريط، بالترتيب. الكارت لازم يكون معاه صورة، فالعربيات اللي من غير صورة بتتشال من الصف على الموقع لوحدها.</p>
    <div class="row g2">
      <div><label for="ftar">عنوان الشريط بالعربي</label><input id="ftar" maxlength="40"></div>
      <div><label for="ften">عنوان الشريط بالإنجليزي</label><input id="ften" dir="ltr" maxlength="40"></div>
    </div>
    <div class="list" id="ftlist" style="margin-top:10px"></div>
    <input id="ftq" placeholder="زوّد عربية: اكتب اسمها" style="margin-top:10px">
    <div class="list" id="ftres"></div>
    <details style="margin-top:22px">
    <summary style="cursor:pointer;font-weight:700;font-size:16px;color:#fff">قسم الكهربا <span class="badge" id="evcount">—</span></summary>
    <p class="muted" style="margin:8px 0 10px">قايمة العربيات الكهربائية. نفس القاعدة: الترتيب هنا هو الترتيب على الموقع.</p>
    <div class="list" id="evlist"></div>
    <input id="evq" placeholder="زوّد عربية كهربا: اكتب اسمها" style="margin-top:10px">
    <div class="list" id="evres"></div>
    </details>
    <p class="err" id="fterr"></p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="primary" id="ftsave" type="button">احفظ في المسودة</button>
      <button id="ftpublish" data-need-perm="featured.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="ftreset" type="button">رجّع المنشور</button>
      <span class="tstate" id="ftst">—</span>
    </div>
    <div class="pub" id="ftpubout"></div>
  </section>
  </div>

  <div class="area" data-area="home">
  <section class="card" data-perm="home.edit">
    <h2>أقسام الصفحة الرئيسية</h2>
    <p class="muted" style="margin:0 0 12px">قسم واحد بس من أقسام الرئيسية على اللوحة لحد دلوقتي: الماتريال. باقي الأقسام (السلايدر، الأكثر مبيعاً، الماركات، الأسئلة الشائعة…) لسه في مكانها في الصفحة وبتتعدل من مكانها القديم، وهتيجي هنا واحدة واحدة. اللي مش على اللوحة مش ناقص: هو زي ما هو على الموقع.</p>
    <div class="row g2">
      <div><label for="hmh2">عنوان القسم بالعربي</label><input id="hmh2" maxlength="120"></div>
      <div><label for="hmh2en">عنوان القسم بالإنجليزي</label><input id="hmh2en" dir="ltr" maxlength="120"></div>
    </div>
    <div style="margin-top:10px"><label for="hmp">نص القسم بالعربي</label><input id="hmp" maxlength="300"></div>
    <div style="margin-top:10px"><label for="hmpen">نص القسم بالإنجليزي</label><input id="hmpen" dir="ltr" maxlength="300"></div>
    <div style="margin-top:10px"><label for="hmmore">نص اللينك</label><input id="hmmore" maxlength="60"></div>
    <p class="err" id="hmerr"></p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="primary" id="hmpublish" data-need-perm="home.publish" type="button">انشر على الموقع</button>
      <button class="ghost" id="hmreload" type="button">رجّع المنشور</button>
      <span class="tstate" id="hmst">—</span>
    </div>
    <div class="pub" id="hmpubout"></div>
    <details style="margin-top:22px">
      <summary style="cursor:pointer;font-weight:700;font-size:16px;color:#fff">لو الصفحة رجعت لنسخة قديمة</summary>
      <p class="muted" style="margin:8px 0 10px">لو القايمة باظت، الموقع بيخدم آخر نسخة ناجحة بدل ما يقف. كل مرة يحصل ده بتتسجل هنا.</p>
      <div class="list" id="hmhealth"><p class="muted">مفيش حاجة مسجلة.</p></div>
    </details>
  </section>
  </div>

  <div class="area" data-area="sitedata">
    <section class="card" data-perm="site.edit,site.publish">
      <h2>بيانات الموقع</h2>
      <p class="muted" style="margin:0 0 12px">الأرقام والروابط اللي بتظهر في كل الصفحات: الواتساب، التليفون، السوشيال، اللوكيشن، واللوجو. التعديل بيتحفظ في مسودة الأول، والموقع بيفضل زي ما هو لحد ما تنشر.</p>
      <div class="row g2">
        <div><label for="sdwa">رقم الواتساب (بكود الدولة، أرقام بس)</label><input id="sdwa" dir="ltr" placeholder="201147020100"></div>
        <div><label for="sdtel">رقم التليفون الدولي (بيبدأ بـ +)</label><input id="sdtel" dir="ltr" placeholder="+201147020100"></div>
      </div>
      <div class="row g2" style="margin-top:10px">
        <div><label for="sddisp">رقم التليفون زي ما بيتكتب للزائر</label><input id="sddisp" dir="ltr" placeholder="01147020100"></div>
        <div><label for="sdfb">لينك فيسبوك</label><input id="sdfb" dir="ltr" placeholder="https://www.facebook.com/..."></div>
      </div>
      <div class="row g2" style="margin-top:10px">
        <div><label for="sdig">لينك إنستجرام</label><input id="sdig" dir="ltr" placeholder="https://www.instagram.com/..."></div>
        <div><label for="sdtt">لينك تيك توك</label><input id="sdtt" dir="ltr" placeholder="https://www.tiktok.com/@..."></div>
      </div>
      <div style="margin-top:10px"><label for="sdmap">لينك اللوكيشن على الخريطة</label><input id="sdmap" dir="ltr" placeholder="https://maps.app.goo.gl/..."></div>
      <div style="margin-top:12px">
        <label for="sdlogofile">اللوجو</label>
        <div class="drop" id="sdlogo"><span>ارفع صورة اللوجو (PNG شفاف أفضل)</span></div>
        <input type="file" id="sdlogofile" accept="image/*" hidden>
        <p class="muted" style="margin:6px 0 0">لو سِبته فاضي، اللوجو الحالي بيفضل زي ما هو.</p>
      </div>
      <p class="err" id="sderr"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="primary" id="sdsave" type="button">احفظ في المسودة</button>
        <button class="ghost" id="sdprev" type="button">معاينة قبل النشر</button>
        <button id="sdpub" data-need-perm="site.publish" type="button">انشر على الموقع</button>
        <button class="ghost" id="sdreset" type="button">رجّع المنشور</button>
      </div>
      <p class="tstate" id="sdst">—</p>
      <div class="pub" id="sdpubout"></div>
    </section>
  </div>
  <div class="area" data-area="occasions">
    <section class="card" data-perm="theme.edit,theme.publish">
      <h2>الزينة — المناسبات</h2>
      <p class="muted" style="margin:0 0 12px">تزين الموقع لمناسبة: رمضان، العيد، عيد ميلاد المحل… تضيف المناسبة بتاريخها، والموقع بيتزين بيها لوحده في الفترة دي وبعدها بيرجع عادي. النشر بيشغّل المناسبات اللي ضفتها على الموقع كله.</p>
      <p class="muted" style="margin:0 0 10px;font-size:12px">كل مناسبة: اسمها، ومن أول يوم لآخر يوم (بتوقيت القاهرة)، وشكل الزينة. لو أكتر من مناسبة في نفس اليوم، اللي فوق بتكسب. الزينة خفيفة وشفافيتها محدودة عشان الكلام يفضل مقروء.</p>
      <div id="occrows"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="ghost" type="button" id="occadd">+ مناسبة</button>
        <button class="primary" type="button" id="occsave">احفظ في المسودة</button>
      </div>
      <p class="tstate" id="occst">—</p>
    </section>
  </div>
  <div class="area" data-area="popup">
    <section class="card" data-perm="sections.edit,sections.publish">
      <h2>بوب أب الخصم</h2>
      <p class="muted" style="margin:0 0 12px">نافذة صغيرة بتظهر للزائر مرة واحدة بعد ثواني، فيها عرض وكود خصم. النشر بيشغّلها أو بيوقفها على الموقع — ما بيغيّرش أي حاجة تانية.</p>
      <div style="margin-bottom:10px"><label style="display:flex;gap:8px;align-items:center"><input id="popon" type="checkbox" style="width:auto"> شغّل البوب أب على الموقع</label><span class="muted" style="display:block;font-size:12px;margin-top:4px">لو مقفول، محدش بيشوفه خالص — حتى لو النصوص مليانة.</span></div>
      <div style="margin-bottom:10px"><label for="poptitle">العنوان</label><input id="poptitle" type="text" maxlength="60" style="width:100%"><span class="muted" style="display:block;font-size:12px;margin-top:4px">أول سطر في النافذة، بخط كبير.</span></div>
      <div style="margin-bottom:10px"><label for="poptext">الكلام</label><textarea id="poptext" rows="3" maxlength="240" style="width:100%"></textarea><span class="muted" style="display:block;font-size:12px;margin-top:4px">سطر أو سطرين تحت العنوان: العرض على إيه ولو لحد امتى.</span></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <div style="flex:1 1 200px;margin-bottom:10px"><label for="popcode">كود الخصم</label><input id="popcode" type="text" maxlength="24" dir="ltr" style="width:100%"><span class="muted" style="display:block;font-size:12px;margin-top:4px">اللي الزائر ينسخه ويستخدمه. سيبه فاضي لو مفيش كود.</span></div>
        <div style="flex:1 1 160px;margin-bottom:10px"><label for="popdelay">يظهر بعد كام ثانية</label><input id="popdelay" type="number" min="0" max="60" step="1" dir="ltr" style="width:100%"><span class="muted" style="display:block;font-size:12px;margin-top:4px">من ٠ لـ٦٠ ثانية. ٠ = أول ما الصفحة تفتح.</span></div>
        <div style="flex:1 1 160px;margin-bottom:10px"><label for="poppages">يظهر فين</label><select id="poppages" style="width:100%"><option value="all">كل الصفحات</option><option value="home">الرئيسية بس</option><option value="models">صفحات الموديلات بس</option></select><span class="muted" style="display:block;font-size:12px;margin-top:4px">الزائر بيشوفه مرة واحدة بس، وبعد كده ما بيتكررش له.</span></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
        <button class="primary" type="button" id="popsave">احفظ في المسودة</button>
      </div>
      <p class="tstate" id="popst">—</p>
    </section>
  </div>
  <div class="area" data-area="notlisted">
    <section class="card" data-perm="cars.edit,cars.publish">
      <h2>فورم «العربية مش موجودة»</h2>
      <p class="muted" style="margin:0 0 12px">ده اللي بيظهر للزائر لما يدوّر على عربية مش في الكتالوج. تعدّل العنوان وزرار الإرسال وخانات الفورم. النشر بيغيّر اللي الزائر بيشوفه في صفحة الموديلات بس.</p>
      <p class="muted" style="margin:0 0 10px;font-size:12px">كل سطر = خانة. «الكلام» هو اللي مكتوب فوق الخانة، و«النوع» بيحدد الكيبورد اللي يفتح على الموبايل، و«لازم» معناها الزائر ما يقدرش يبعت من غيرها. الخانات بتروح على واتساب بالنص، مفيش تخزين لبيانات الزوار.</p>
      <div style="margin-bottom:10px"><label for="nltitle">عنوان الفورم</label><input id="nltitle" type="text" maxlength="200" style="width:100%"><span class="muted" style="display:block;font-size:12px;margin-top:4px">الجملة اللي بتظهر فوق الخانات.</span></div>
      <div style="margin-bottom:12px"><label for="nlbtn">كلام الزرار</label><input id="nlbtn" type="text" maxlength="40" style="width:100%"><span class="muted" style="display:block;font-size:12px;margin-top:4px">اللي مكتوب على الزرار اللي بيبعت على واتساب.</span></div>
      <div id="nlrows"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="ghost" type="button" id="nladd">+ خانة</button>
        <button class="primary" type="button" id="nlsave">احفظ في المسودة</button>
      </div>
      <p class="tstate" id="nlst">—</p>
    </section>
  </div>
  <div class="area" data-area="chrome">
    <section class="card" data-perm="sections.edit,sections.publish">
      <h2>القائمة وروابط الفوتر</h2>
      <p class="muted" style="margin:0 0 12px">بنود القائمة اللي فوق، وروابط عمودين الفوتر. تكتب الكلام واللينك، وتشيل وترتب بالأسهم. اللي مش موجود في القايمة بيختفي من الموقع. النشر بيغيّر القائمة والفوتر في كل صفحات الموقع مرة واحدة.</p>
      <div id="chromeBox"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="primary" type="button" id="chromeSave">احفظ في المسودة</button>
      </div>
      <p class="tstate" id="chromest">—</p>
    </section>
  </div>
  <div class="area" data-area="install">
    <section class="card" data-perm="cars.edit,cars.publish">
      <h2>مناطق التركيب عند البيت</h2>
      <p class="muted" style="margin:0 0 12px">المحافظات اللي بنركّب فيها عند العميل. اللي تشيله يختفي من اختيار «تركيب عند المنزل» في الحجز، ويفضل موجود في الشحن. النشر بيغيّر الاختيار ده بس. القيمة اللي على الموقع دلوقتي: القاهرة والجيزة.</p>
      <p class="muted" style="margin:0 0 10px;font-size:12px">كل سطر = محافظة واحدة بنركّب فيها عند البيت. المحافظة اللي مش هنا بيفضل الشحن متاح فيها عادي.</p>
      <div id="fitrows"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="ghost" type="button" id="fitadd">+ محافظة</button>
        <button class="primary" type="button" id="fitsave">احفظ في المسودة</button>
      </div>
      <p class="tstate" id="fitst">—</p>
    </section>
  </div>
  <div class="area" data-area="shipping">
    <section class="card" data-perm="cars.edit,cars.publish">
      <h2>محافظات الشحن</h2>
      <p class="muted" style="margin:0 0 12px">القايمة اللي الزائر بيختار منها محافظته في الحجز. اللي تشيله يختفي من الاختيار على الموقع، والترتيب هنا هو ترتيب ظهوره. النشر بيغيّر القايمة اللي في صفحة الحجز بس — الأسعار والعربيات ما بتتغيرش.</p>
      <p class="muted" style="margin:0 0 10px;font-size:12px">كل سطر = محافظة واحدة. اكتب اسم المحافظة زي ما تحب يظهر للزائر، والأسهم بتغيّر ترتيبه في القايمة.</p>
      <div id="shiprows"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="ghost" type="button" id="shipadd">+ محافظة</button>
        <button class="primary" type="button" id="shipsave">احفظ في المسودة</button>
      </div>
      <p class="tstate" id="shipst">—</p>
    </section>
  </div>
  <div class="area" data-area="shape">
    <section class="card" data-perm="theme.edit,theme.publish">
      <h2>شكل الموقع</h2>
      <p class="muted" style="margin:0 0 12px">المسافات بين الأقسام، واستدارة الكروت، وحجم الكارت، وظله. أي خانة تسيبها فاضية معناها «زي ما هو» — مفيش أي تغيير في الموقع منها.</p>
      <form id="shpform">
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <div style="flex:1 1 200px"><label for="shpgap">المسافة بين الأقسام (بكسل)</label><input id="shpgap" type="number" min="0" max="160" step="1" dir="ltr" placeholder="زي ما هو"><span class="muted" style="display:block;font-size:12px;margin-top:4px">قد إيه مسافة فاضية بين قسم والتاني في كل صفحات الموقع. أكبر رقم = مسافة أوسع.</span></div>
          <div style="flex:1 1 200px"><label for="shprad">استدارة الكروت (بكسل)</label><input id="shprad" type="number" min="0" max="40" step="1" dir="ltr" placeholder="زي ما هو"><span class="muted" style="display:block;font-size:12px;margin-top:4px">قد إيه الكروت (كروت العربيات والأقسام) تبقى مدوّرة من الأركان. صفر = مربعة.</span></div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">
          <div style="flex:1 1 200px"><label for="shppad">حشو الكارت (بكسل) — بيكبّر ويصغّر الكارت</label><input id="shppad" type="number" min="0" max="40" step="1" dir="ltr" placeholder="زي ما هو"><span class="muted" style="display:block;font-size:12px;margin-top:4px">المسافة جوه الكارت بين الكلام وحوافه. أكبر رقم = كارت أوسع وأفخم، وأصغر = أضيق.</span></div>
          <div style="flex:1 1 200px"><label for="shpshad">ظل الكروت</label><select id="shpshad"><option value="auto">زي ما هو</option><option value="none">مفيش ظل</option><option value="soft">خفيف</option><option value="strong">واضح</option></select><span class="muted" style="display:block;font-size:12px;margin-top:4px">الظل اللي تحت الكروت، اللي بيدي إحساس إنها مرفوعة عن الصفحة.</span></div>
        </div>
        <details style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">
          <summary style="cursor:pointer;font-weight:700">أحجام الخط — ٩ مقاسات، كل واحد ليه مقاس للموبايل</summary>
          <p class="muted" style="margin:8px 0 0">سيبه فاضي وخليه زي ما هو. القيمة بالبكسل.</p>
          <div id="shpsizes" style="margin-top:10px"></div>
        </details>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
          <button class="primary" type="button" id="shpsave">احفظ في المسودة</button>
          <button class="ghost" type="button" id="shpreset">رجّع زي ما هو</button>
        </div>
      </form>
      <p class="tstate" id="shpst">—</p>
    </section>
  </div>
  <div class="area" data-area="zina">
    <section class="card" data-perm="theme.edit">
      <h2>لوجو الموقع</h2>
      <p class="muted" style="margin:0 0 12px">ارفع صورة اللوجو وهيظهر في الهيدر والفوتر وصفحة العربية على طول، من غير أي كود. الأفضل صورة بخلفية شفافة (PNG أو WebP).</p>
      <div class="drop2" id="logodrop">دوس هنا واختار صورة اللوجو<input id="logofile" type="file" accept="image/png,image/webp,image/jpeg,image/svg+xml" hidden></div>
      <div id="logoprev" style="margin-top:10px"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center">
        <button class="ghost" id="logoreset" type="button">رجّع اللوجو الأصلي</button>
        <span class="muted" id="logostate"></span>
      </div>
      <p class="err" id="logoerr"></p>
    </section>
    <section class="card" data-perm="theme.edit,theme.publish,fonts.edit,fonts.publish">
      <h2>شكل الموقع</h2>
      <p class="muted" style="margin:0 0 12px">الألوان والخطوط والمسافات واستدارة الكروت وأحجام الخط، في مكان واحد. عدّل، دوس «شوفها الأول» تعاين قبل النشر، وبعدين «انشر على الموقع».</p>
      <div id="zinabar"></div>
      <div id="zinabox"></div>
    </section>
  </div>
  <div class="area" data-area="theme">
    <section class="card" data-perm="theme.edit,theme.publish">
      <h2>ألوان الموقع</h2>
      <p class="muted" style="margin:0 0 12px">دي ألوان الموقع كلها، مقسّمة: الألوان الأساسية، وخلفيات فاتحة وغامقة، ودرجات الأخضر. بتتعدل هنا، وبتتحفظ في مسودة الأول — الموقع ما بيتغيرش غير لما تدوس «انشر على الموقع».</p>
      <div id="tgroups"></div>
      <div class="tcontrast" id="tcontrast"></div>
      <div class="tprev" id="tprev">
        <div class="pcard">
          <b>شكل الكارت على الموقع</b>
          <p>ده مثال صغير بيتغير معاك وانت بتختار، من غير ما تنشر حاجة.</p>
          <span class="pchip">اختيار</span><span class="plink">لينك أخضر</span>
        </div>
        <div class="pmeta">الخط الفاصل، الكلام الثانوي، والخلفية بيتغيروا كلهم مع نفس الألوان دي.</div>
      </div>
      <p class="err" id="terr"></p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
        <button class="primary" id="tsave" type="button">احفظ في المسودة</button>
        <button id="tpublish" data-need-perm="theme.publish" type="button">انشر على الموقع</button>
        <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
        <button class="ghost" id="treset" data-need-perm="theme.edit" type="button">رجّع الألوان الأصلية</button>
        <button class="ghost" id="tdiscard" type="button">امسح تعديلاتي</button>
        <span class="tstate" id="tstate">—</span>
      </div>
      <div class="pub" id="tpubout"></div>
    </section>
  </div>
  <div class="area" data-area="faq">
  <section class="card" data-perm="faq.edit,faq.publish">
    <h2>الأسئلة الشائعة</h2>
    <p class="muted" style="margin:0 0 12px">التعديل بيتحفظ في مسودة لحد ما تدوس «انشر على الموقع».</p>
    <div id="fqlist"></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="ghost" id="fqadd" type="button">ضيف سؤال</button>
      <span class="muted" id="fqcount"></span>
    </div>
    <p class="err" id="fqerr"></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <button class="primary" id="fqsave" type="button">احفظ في المسودة</button>
      <button id="fqpublish" data-need-perm="faq.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="fqreset" data-need-perm="faq.edit" type="button">رجّع المنشور</button>
      <p class="muted" style="margin:0;flex-basis:100%">«رجّع المنشور» بيرجّع اللي على الموقع دلوقتي، مش اللي في الريبو — وبيسيبه في المسودة لحد ما تنشر.</p>
      <button class="ghost" id="fqdiscard" type="button">امسح تعديلاتي</button>
      <span class="tstate" id="fqstate">—</span>
    </div>
    <div class="pub" id="fqpubout"></div>
  </section>
  </div>

  <div class="area" data-area="brands">
  <section class="card" data-perm="brands.edit,brands.publish">
    <h2>الماركات</h2>
    <p class="muted" style="margin:0 0 12px">اسم الماركة بالعربي واللاتيني. الموقع بيرتّب الماركات على الاسم العربي، فالاسم اللي بتصلحه هو اللي بيحدد مكانها. التعديل بيتحفظ في مسودة لحد ما تدوس «انشر على الموقع».</p>
    <input id="brsearch" type="search" placeholder="دوّر على ماركة…" style="width:100%;margin-bottom:10px">
    <div class="row g2" style="margin-bottom:10px">
      <div><label for="brnew">ماركة جديدة (إنجليزي)</label><input id="brnew" dir="ltr" placeholder="Tesla"></div>
      <div><label for="brnewar">الاسم بالعربي</label><input id="brnewar" placeholder="تسلا"></div>
    </div>
    <div style="margin-bottom:12px"><button class="ghost" id="bradd" type="button">ضيف الماركة</button></div>
    <div id="brlist"></div>
    <p class="err" id="brerr"></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <button class="primary" id="brsave" type="button">احفظ في المسودة</button>
      <button id="brpublish" data-need-perm="brands.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="brreset" data-need-perm="brands.edit" type="button">رجّع المنشور</button>
      <p class="muted" style="margin:0;flex-basis:100%">«رجّع المنشور» بيرجّع اللي على الموقع دلوقتي، مش اللي في الريبو — وبيسيبه في المسودة لحد ما تنشر.</p>
      <button class="ghost" id="brdiscard" type="button">امسح تعديلاتي</button>
      <span class="tstate" id="brstate">—</span>
    </div>
    <div class="pub" id="brpubout"></div>
    <details id="brmark" style="margin-top:14px">
      <summary style="cursor:pointer">تغيير علامة ماركة (اختياري)</summary>
      <div class="row g2" style="margin-top:10px">
        <div><label for="brmarksel">الماركة</label><select id="brmarksel"></select></div>
        <div><label for="brmarkfile">صورة العلامة</label><input id="brmarkfile" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"></div>
      </div>
      <div id="brmarkprev" style="margin-top:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap"></div>
      <button class="ghost" id="brmarkreset" type="button" style="margin-top:8px">رجّع العلامة الأصلية</button>
    </details>
  </section>
  </div>

  <div class="area" data-area="fonts">
  <section class="card" data-perm="fonts.edit,fonts.publish">
    <h2>الخطوط</h2>
    <p class="muted" style="margin:0 0 12px">خط الموقع كله، وحجم النص، ووزن العناوين، وتباعد السطور. بيتحفظ في مسودة الأول — الموقع ما بيتغيرش غير لما تدوس «انشر على الموقع».</p>
    <div class="row g2">
      <div><label for="fnfam">الخط</label><select id="fnfam"></select></div>
      <div><label for="fnw">وزن العناوين</label><select id="fnw"></select></div>
    </div>
    <div class="row g2" style="margin-top:10px">
      <div><label for="fnscale">حجم النص <span class="muted" id="fnscalev"></span></label><input id="fnscale" type="range" min="0.9" max="1.15" step="0.05" style="width:100%"></div>
      <div><label for="fnline">تباعد السطور</label><select id="fnline"></select></div>
    </div>
    <div class="tprev" id="fnprev">
      <div class="pcard">
        <b id="fnpvhead">حماية مش بتبان. ولمعان بيفضل.</b>
        <p id="fnpvbody">ده نص تجريبي بيتغير معاك وانت بتختار، من غير ما تنشر حاجة. نفس اللي هتشوفه على الموقع.</p>
      </div>
      <div class="pmeta" id="fnpvmeta">ده شكل النص الصغير: تفاصيل، أسعار، وسطور تحت الصور.</div>
    </div>
    <p class="err" id="fnerr"></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <button class="primary" id="fnsave" type="button">احفظ في المسودة</button>
      <button id="fnpublish" data-need-perm="fonts.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="fnreset" data-need-perm="fonts.edit" type="button">رجّع الخطوط الأصلية</button>
      <button class="ghost" id="fndiscard" type="button">امسح تعديلاتي</button>
      <span class="tstate" id="fnstate">—</span>
    </div>
    <div class="pub" id="fnpubout"></div>
  </section>
  </div>

  <div class="area" data-area="slides">
  <section class="card" data-perm="slider.edit,slider.publish">
    <h2>السلايدر</h2>
    <p class="muted" style="margin:0 0 12px">الشرائح اللي فوق في الرئيسية، بالترتيب اللي تحت. التعديل بيتحفظ في مسودة الأول — الموقع ما بيتغيرش غير لما تدوس «انشر على الموقع».</p>
    <div class="list" id="slist"></div>
    <p class="muted" id="sstate" style="margin:10px 0 0">—</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
      <button class="primary" id="ssave" data-need-perm="slider.edit" type="button">احفظ في المسودة</button>
      <button id="spublish" data-need-perm="slider.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="sreset" data-need-perm="slider.edit" type="button">رجّع الشرائح المنشورة</button>
      <button class="ghost" id="sdiscard" data-need-perm="slider.edit" type="button">امسح تعديلاتي</button>
      <span class="tstate" id="sst">—</span>
    </div>
    <div class="pub" id="spubout"></div>
    <h2 style="margin-top:22px" id="sformtitle">شريحة جديدة</h2>
    <form id="sform" class="row">
      <div class="row g2">
        <div><label for="skind">نوع الشريحة</label><select id="skind"></select></div>
        <div><label for="shref">اللينك اللي بتفتحه</label><input id="shref" dir="ltr" placeholder="#/search?delivery=ship"></div>
      </div>
      <div class="row g2">
        <div><label for="sarh">العنوان بالعربي</label><input id="sarh" maxlength="120"></div>
        <div><label for="senh">العنوان بالإنجليزي</label><input id="senh" dir="ltr" maxlength="120"></div>
      </div>
      <div class="row g2">
        <div><label for="salt">نص بديل للصورة (alt)</label><input id="salt" maxlength="160" placeholder="وصف قصير للصورة — بيقراه البحث وقارئ الشاشة"></div>
      </div>
      <div class="row g2">
        <div><label for="sarcta">نص الزرار بالعربي</label><input id="sarcta" maxlength="60"></div>
        <div><label for="sencta">نص الزرار بالإنجليزي</label><input id="sencta" dir="ltr" maxlength="60"></div>
      </div>
      <div class="row g2">
        <div><label>صورة الموبايل</label><div class="drop2" id="sdropM">دوس واختار صورة<input id="sfileM" type="file" accept="image/*" hidden></div></div>
        <div><label>صورة الديسكتوب</label><div class="drop2" id="sdropD">دوس واختار صورة<input id="sfileD" type="file" accept="image/*" hidden></div></div>
      </div>
      <div id="scropBlock">
        <label>شكل الصورة على الموبايل وعلى الديسكتوب</label>
        <p class="muted" style="margin:0 0 8px">اسحب النقطة تحدد الجزء اللي يفضل ظاهر، والشريط يكبّر ويصغّر. التبديل بين الاتنين على الموقع عند ٧٦٠ بكسل.</p>
        <div class="row g2">
          <div>
            <div class="cropframe" id="scropM" data-bp="m"><img alt=""><span class="cropdot"></span></div>
            <label for="szoomM">تكبير الموبايل</label>
            <input id="szoomM" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
          <div>
            <div class="cropframe is-d" id="scropD" data-bp="d"><img alt=""><span class="cropdot"></span></div>
            <label for="szoomD">تكبير الديسكتوب</label>
            <input id="szoomD" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
        </div>
        <button class="ghost" id="scropReset" type="button">رجّع الصورة زي ما هي</button>
      </div>
      <p class="err" id="serr"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="primary" id="saddbtn" type="submit">أضف الشريحة</button>
        <button class="ghost" id="scancel" type="button" hidden>إلغاء التعديل</button>
      </div>
    </form>
  </section>
  </div>

  <div class="area" data-area="gallery">
  <section class="card" data-perm="gallery.edit,gallery.publish">
    <h2>سابقة الأعمال</h2>
    <p class="muted" style="margin:0 0 12px">الصور والفيديوهات اللي في قسم سابقة الأعمال، بالترتيب اللي تحت. التعديل بيتحفظ في مسودة الأول — الموقع ما بيتغيرش غير لما تدوس «انشر على الموقع».</p>
    <div class="list" id="glist"></div>
    <p class="muted" id="gstate" style="margin:10px 0 0">—</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
      <button class="primary" id="gsave" data-need-perm="gallery.edit" type="button">احفظ في المسودة</button>
      <button id="gpublish" data-need-perm="gallery.publish" type="button">انشر على الموقع</button>
      <p class="muted" style="margin:8px 0 0">التغيير بيبان على الموقع خلال دقيقتين على الأكثر. استنى شوية واعمل ريفريش للصفحة، مش تدوس «انشر» تاني.</p>
      <button class="ghost" id="greset" data-need-perm="gallery.edit" type="button">رجّع المنشور</button>
      <button class="ghost" id="gdiscard" data-need-perm="gallery.edit" type="button">امسح تعديلاتي</button>
      <span class="tstate" id="gst">—</span>
    </div>
    <div class="pub" id="gpubout"></div>
    <h2 style="margin-top:22px" id="gformtitle">بند جديد</h2>
    <form id="gform" class="row">
      <div class="row g2">
        <div><label for="gtype">النوع</label><select id="gtype">
          <option value="photo">صورة</option>
          <option value="video">فيديو في الموقع</option>
          <option value="fb">فيديو على فيسبوك</option>
        </select></div>
        <div><label for="gcapar">الكلام العربي (اختياري)</label><input id="gcapar" maxlength="140"></div>
      </div>
      <div class="row g2">
        <div><label for="gcapen">الكلام الإنجليزي (اختياري)</label><input id="gcapen" dir="ltr" maxlength="140"></div>
        <div><label for="gmodel">الموديل (اختياري)</label><input id="gmodel" dir="ltr" maxlength="80"></div>
      </div>
      <div class="row g2">
        <div><label for="galtar">نص بديل للصورة (alt) بالعربي</label><input id="galtar" maxlength="160" placeholder="وصف الصورة للبحث وقارئ الشاشة"></div>
        <div><label for="galten">Alt بالإنجليزي (اختياري)</label><input id="galten" dir="ltr" maxlength="160"></div>
      </div>
      <div class="row g2" id="gfileRow">
        <div id="gimgWrap"><label id="gfileLabel">الصورة</label><div class="drop2" id="gdrop">دوس واختار صورة<input id="gfile" type="file" accept="image/*" hidden></div></div>
        <div><label for="gsrc">مسار أو لينك</label><input id="gsrc" dir="ltr" placeholder="assets/video/work-6.mp4 أو لينك فيسبوك"></div>
      </div>
      <div id="gvidRow" hidden>
        <label>ارفع الفيديو من الموبايل أو الكمبيوتر</label>
        <div class="drop2" id="gvidDrop">دوس واختار فيديو (MP4 / MOV / WebM — لغاية ١٠٠ ميجا)<input id="gvidFile" type="file" accept="video/*" hidden></div>
        <div id="gvidProg" hidden style="margin-top:8px">
          <div style="height:8px;border-radius:99px;background:rgba(0,0,0,.12);overflow:hidden">
            <i id="gvidFill" style="display:block;height:100%;width:0;background:var(--green,#95CB73);transition:width .15s"></i>
          </div>
          <span class="muted" id="gvidPct" style="font-size:11px">٠٪</span>
        </div>
        <video id="gvidPrev" controls playsinline hidden style="width:100%;border-radius:12px;margin-top:8px;background:#000"></video>
      </div>
      <div id="gposterRow" hidden>
        <label>صورة الغلاف (اختياري)</label>
        <div class="drop2" id="gdropP">دوس واختار صورة غلاف من عندك<input id="gfileP" type="file" accept="image/*" hidden></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button class="ghost" id="gposterGen" type="button">ولّد غلاف من أول فريم</button>
          <button class="ghost" id="gposterClear" type="button">شيل الغلاف</button>
        </div>
        <p class="muted" style="margin:6px 0 0;font-size:11px">لو سبتها فاضية، الكارت بيعرض الفيديو نفسه وأول فريم بيبان من غير أي صورة.</p>
      </div>
      <div id="gcropBlock">
        <label>شكل الصورة على الموبايل وعلى الديسكتوب</label>
        <p class="muted" style="margin:0 0 8px">اسحب النقطة على الصورة تحدد الجزء اللي يفضل ظاهر، والشريط اللي تحتها يكبّر ويصغّر. كل مقاس ليه ضبطه لوحده، والتغيير بيبان على الموقع بعد النشر.</p>
        <div class="row g2">
          <div>
            <div class="cropframe" id="gcropM" data-bp="m"><img alt=""><span class="cropdot"></span></div>
            <label for="gzoomM">التكبير</label>
            <input id="gzoomM" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
          <div id="gcropDWrap" hidden>
            <div class="cropframe is-d" id="gcropD" data-bp="d"><img alt=""><span class="cropdot"></span></div>
            <label for="gzoomD">تكبير الديسكتوب</label>
            <input id="gzoomD" type="range" min="1" max="2.5" step="0.05" value="1">
          </div>
        </div>
        <button class="ghost" id="gcropReset" type="button">رجّع الصورة زي ما هي</button>
      </div>
      <p class="err" id="gerr"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="primary" id="gaddbtn" type="submit">أضف البند</button>
        <button class="ghost" id="gcancel" type="button" hidden>إلغاء التعديل</button>
      </div>
    </form>
  </section>
  </div>

  <div class="area" data-area="settings">
    <section class="card" data-perm="sections.edit">
      <h2>الأقسام</h2>
      <p class="muted" style="margin:0 0 12px">القسم بيطلع في القائمة اللي فوق وفي منيو الموبايل، وبيفتح على صفحة بالشكل بتاع الموقع. القسم المخفي أو اللي مفيش فيه نص ولا صورة مش بيظهر في القائمة وصفحته بترجع «مش موجود».</p>
      <div class="list" id="selist"></div>
      <h2 style="margin-top:22px" id="setitle">قسم جديد</h2>
      <div class="row g2">
        <div><label for="seta">العنوان بالعربي</label><input id="seta" maxlength="120"></div>
        <div><label for="sete">العنوان بالإنجليزي (اختياري)</label><input id="sete" dir="ltr" maxlength="120"></div>
      </div>
      <div class="row g2" style="margin-top:8px">
        <div><label for="seslug">اللينك (إنجليزي، حروف وأرقام وشرطات)</label><input id="seslug" dir="ltr" placeholder="hospital-screens"></div>
        <div><label for="seorder">الترتيب في القائمة</label><input id="seorder" type="number" min="1" step="1" dir="ltr"></div>
      </div>
      <div style="margin-top:8px"><label for="setxta">النص بالعربي</label><textarea id="setxta" rows="4" maxlength="4000" style="width:100%"></textarea></div>
      <div style="margin-top:8px"><label for="setxte">النص بالإنجليزي (اختياري)</label><textarea id="setxte" rows="3" maxlength="4000" dir="ltr" style="width:100%"></textarea></div>
      <div style="margin-top:8px">
        <label>صور القسم</label>
        <div class="drop2" id="sedrop">دوس هنا واختار صورة<input id="sefile" type="file" accept="image/*" hidden></div>
        <div class="list" id="seimgs" style="margin-top:8px"></div>
      </div>
      <div style="margin-top:8px"><label for="seprice">سعر القسم (اختياري)</label><input id="seprice" maxlength="60" placeholder="سيبها فاضية ومفيش سطر سعر خالص"></div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input id="seshowprice" type="checkbox" checked style="width:auto"> اعرض سعر القسم (لو قفلته السعر بيفضل محفوظ وبس يختفي)</label>
      <div style="margin-top:16px">
        <label>عناصر القسم <span class="muted">(شاشات، إكسسوارات… من غير أي حقول عربية)</span></label>
        <div class="list" id="seitems"></div>
        <button class="ghost" id="seadditem" type="button" style="margin-top:8px">＋ زوّد عنصر</button>
      </div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input id="seon" type="checkbox" style="width:auto"> شغّل القسم (يظهر في القائمة)</label>
      <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input id="sewa" type="checkbox" checked style="width:auto"> زرار واتساب في آخر الصفحة</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="primary" id="sesave" type="button">احفظ القسم</button>
        <button class="ghost" id="secancel" type="button" hidden>إلغاء التعديل</button>
        <span class="muted" id="sebusy"></span>
      </div>
      <p class="err" id="seerr"></p>
      <p class="muted" id="sehint" style="margin-top:10px"></p>
    </section>
  </div>
  <div class="area" data-area="prices">
    <section class="card" data-perm="cars.edit">
      <h2>الأسعار</h2>
      <p class="muted" style="margin:0 0 12px">سعر كل عربية بيتكتب في شاشة «الكتالوج» جنب اسم الموديل. هنا المفتاح الواحد اللي بيخفي كل الأسعار من الموقع أو يرجّعها، ومسودة ونشر زي أي جزء تاني.</p>
      <p class="muted" style="margin:0 0 12px">كلمة «اسألنا» اللي بتظهر مكان السعر مش إعداد لوحده: دي معناها إن مفيش سعر متسجل للعربية دي. تكتب السعر، تختفي «اسألنا» ويظهر السعر. تمسحه، ترجع «اسألنا».</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 6px;align-items:center">
        <button class="ghost" id="spricesOff" type="button">اقفل كل الأسعار</button>
        <button class="ghost" id="spricesOn" type="button">افتح كل الأسعار</button>
        <span class="muted" id="spricesState">—</span>
      </div>
      <p class="muted" style="margin:0 0 12px">القفل بيخفي الأسعار من الموقع كله. الأرقام بتفضل محفوظة، والفتح بيرجّعها زي ما كانت.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="ghost" type="button" data-goto="cars">افتح الكتالوج واكتب الأسعار</button>
      </div>
    </section>
  </div>
  <div class="area" data-area="banners">
    <section class="card" data-perm="banners.edit,banners.publish">
      <h2>البانرات</h2>
      <p class="muted" style="margin:0 0 10px">مساحات إعلانية لبانراتك انت: صورة، ولينك، ومكان بتختاره، ونطاق (كل الصفحات أو صفحة أو أكتر)، ومفتاح تشغيل. مفيش استهداف ولا جدولة. لو أكتر من بانر شغّال في نفس المكان على نفس الصفحة، اللي بيظهر هو آخر واحد اتشغّل.</p>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 14px">
        <button class="ghost" id="balloff" type="button">اقفل كل البانرات</button>
        <span class="muted" id="ballstate">—</span>
      </div>
      <div class="row g2">
        <div><label for="bpos">المكان</label><select id="bpos"></select></div>
        <div><label for="bscope">النطاق</label><select id="bscope">
          <option value="all">كل الصفحات</option>
          <option value="one">صفحة واحدة</option>
          <option value="some">صفحات مختارة</option>
        </select></div>
      </div>
      <div id="bonepage" hidden style="margin-top:8px"><label for="bpage">الصفحة</label><select id="bpage"></select></div>
      <div id="bsomepages" hidden style="margin-top:8px"><label>الصفحات</label><div class="list" id="bpages"></div></div>
      <div class="row g2" style="margin-top:8px">
        <div><label for="blink">اللينك (اختياري)</label><input id="blink" dir="ltr" placeholder="https://… أو /brands"></div>
        <div><label for="btitle">اسم للبانر (بس عندك)</label><input id="btitle" maxlength="80"></div>
      </div>
      <div class="row g2" style="margin-top:8px">
        <div><label for="balt">نص بديل للصورة (alt)</label><input id="balt" maxlength="160" placeholder="وصف البانر للبحث وقارئ الشاشة"></div>
        <div><label for="balten">Alt بالإنجليزي (اختياري)</label><input id="balten" dir="ltr" maxlength="160"></div>
      </div>
      <div style="margin-top:8px">
        <label>الصورة</label>
        <div class="drop2" id="bdrop">دوس هنا واختار صورة أو فيديو البانر (PNG / JPG / WebP / MP4 / WebM)<input id="bfile" type="file" accept="image/*,video/mp4,video/webm,video/quicktime,.mov" hidden></div>
      <div style="margin-top:8px"><label for="bposterfile">صورة الغلاف للفيديو (اختياري)</label><input id="bposterfile" type="file" accept="image/*"></div>
        <video id="bvidprev" hidden controls muted playsinline style="width:100%;max-width:420px;border-radius:12px;display:block;margin:10px 0"></video>
        <div class="cropframe is-d" id="bcrop" hidden style="margin-top:10px"><img id="bcropimg" alt=""><div class="cropdot" id="bcropdot" style="left:50%;top:50%"></div></div>
        <p class="muted" style="margin:6px 0 0">دوس على الصورة عند النقطة اللي عايزها تفضل في النص لما تتقص على الموبايل.</p>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px">
        <button class="primary" id="bsave" type="button">احفظ البانر</button>
        <button class="ghost" id="bcancel" type="button" hidden>إلغاء التعديل</button>
        <span class="muted" id="bbusy"></span>
      </div>
      <p class="err" id="berr"></p>
      <div class="list" id="blist" style="margin-top:14px"></div>
    </section>
  </div>
  <div class="area" data-area="beforeafter">
    <section class="card" data-perm="beforeafter.edit,beforeafter.publish">
      <h2>قبل/بعد</h2>
      <p class="muted" style="margin:0 0 10px">صورتين لنفس العربية: قبل الحماية وبعدها. السكشن بيظهر على الموقع أول ما تنشر أول عنصر — ولو مفيش عناصر منشورة مش بيظهر خالص، مش بلوك فاضي. خلي الصورتين بنفس المقاس والزاوية.</p>
      <div class="row g2">
        <div><label>صورة «قبل»</label><div class="drop2" id="badrop1">دوس واختار الصورة<input id="bafile1" type="file" accept="image/*" hidden></div><img id="baprev1" alt="" hidden style="width:100%;max-width:280px;border-radius:10px;margin-top:8px;display:block"></div>
        <div><label>صورة «بعد»</label><div class="drop2" id="badrop2">دوس واختار الصورة<input id="bafile2" type="file" accept="image/*" hidden></div><img id="baprev2" alt="" hidden style="width:100%;max-width:280px;border-radius:10px;margin-top:8px;display:block"></div>
      </div>
      <div class="row g2" style="margin-top:8px">
        <div><label for="bapage">بيظهر في</label><select id="bapage"><option value="/material">صفحة الفيلم (/material)</option></select></div>
        <div><label for="baservice">الخدمة</label><select id="baservice"></select></div>
      </div>
      <div class="row g2" style="margin-top:8px">
        <div><label for="bacapar">كابشن بالعربي (اختياري)</label><input id="bacapar" maxlength="140" placeholder="مثال: بيانو بلاك كونسول بي إم دبليو X3"></div>
        <div><label for="bacapen">Caption in English (اختياري)</label><input id="bacapen" maxlength="140" dir="ltr"></div>
      </div>
      <div class="row g2" style="margin-top:8px">
        <div><label for="baorder">الترتيب (الأصغر الأول)</label><input id="baorder" type="number" value="0" dir="ltr"></div>
        <div><label style="display:flex;gap:8px;align-items:center;margin-top:26px"><input id="baon" type="checkbox" checked style="width:auto"> شغّال</label></div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px">
        <button class="primary" id="basave" type="button">احفظ في المسودة</button>
        <button class="ghost" id="bacancel" type="button" hidden>إلغاء التعديل</button>
        <span class="muted" id="babusy"></span>
      </div>
      <p class="err" id="baerr"></p>
      <div class="list" id="balist" style="margin-top:14px"></div>
    </section>
  </div>
  <div class="area" data-area="screens">
    <section class="card" data-perm="screens.edit,screens.publish">
      <h2>قسم الشاشات والعدادات</h2>
      <p class="muted" style="margin:0 0 10px">القسم فيه <b id="scnum">—</b>. من هنا ترفع رسمة لموديل، تستورد صور كتير مرة واحدة (اسم الملف = اسم الموديل، زي <span dir="ltr">acura-adx-2025-2027.png</span>)، أو تخفي موديل من القسم. الرسمة اللي ترفعها هنا بترجّح على رسمة الريبو، وإخفاء موديل بيشيل كارتّه وصفحته.</p>
      <div class="row g2">
        <div><label>استيراد بالجملة</label><div class="drop2" id="scdrop">دوس واختار صور الرسمات (تقدر تختار كتير مرة واحدة)</div><input id="scfiles" type="file" accept="image/png,image/webp,image/jpeg" multiple style="display:block;width:100%;margin-top:8px;font-size:12px"><div class="muted" id="scfilesname" style="font-size:12px;margin-top:4px"></div></div>
        <div><label for="scq">بحث</label><input id="scq" placeholder="ماركة أو موديل"></div>
      </div>
      <div class="muted" id="scbusy" style="margin-top:8px"></div>
      <div id="scimp"></div>
      <p class="err" id="scerr"></p>
      <div class="list" id="sclist" style="margin-top:14px"></div>
      <input id="scrowfile" type="file" accept="image/*" hidden>
    </section>
  </div>
  <div class="area" data-area="system">
    <section class="card" data-perm="team.manage">
      <h2>النظام</h2>
      <p class="muted" style="margin:0 0 12px">وضع الصيانة، نسخة احتياطية تنزّلها بضغطة، وسجل بكل تعديل اتعمل من اللوحة — مين عمله وإمتى.</p>
      <div id="sysbox"><p class="muted">بقرا…</p></div>
    </section>
  </div>
  <div class="area" data-area="seo">
    <section class="card" data-perm="seo.edit">
      <h2>السيو والظهور في جوجل</h2>
      <p class="muted" style="margin:0 0 12px">عنوان ووصف الصفحة زي ما بتظهر في جوجل. الباقي (تحويلات، أكواد، robots) مطوي تحت.</p>
      <div id="seobox"><p class="muted">بقرا…</p></div>
    </section>
  </div>
  <div class="area" data-area="orders">
    <section class="card" data-perm="orders.read">
      <h2>الطلبات والحجوزات</h2>
      <p class="muted" style="margin:0 0 12px">كل طلب جاي من فورم «احجز» على الموقع بيوصل هنا أول ما يتبعت. غيّر الحالة من الزرار اللي في الطلب نفسه، ولو حد كلّمك على التليفون أو واتساب ضيفه من «طلب جديد». نزّل الشيت في أي وقت وافتحه على إكسل.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <button class="primary" id="ordadd" type="button" data-perm="orders.manage">طلب جديد</button>
        <a class="ghost" id="ordcsv" href="/api/admin/orders/export" style="text-decoration:none;display:inline-flex;align-items:center;padding:10px 14px;border-radius:8px">نزّل الشيت (CSV)</a>
        <button class="ghost" id="ordreload" type="button">حدّث</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px" id="ordfilter"></div>
      <p class="muted" id="ordcount" style="margin:0 0 10px">—</p>
      <div id="ordlist"></div>
    </section>
  </div>
  <div class="area" data-area="stock">
    <section class="card" data-perm="stock.read">
      <h2>مخزون الرولات</h2>
      <p class="muted" style="margin:0 0 12px">كل رول بالمتر: الطول اللي جالك، واللي اتصرف، والباقي. سجّل الاستهلاك بعد كل تركيب عشان تعرف تشتري بدري.</p>
      <div id="stockbox"><p class="muted">بقرا…</p></div>
    </section>
  </div>
  <div class="area" data-area="bookform">
    <section class="card" data-perm="orders.read">
      <h2>حقول الحجز</h2>
      <p class="muted" style="margin:0 0 12px">الفورم الأساسي في صفحة «احجز» فيه: الاسم، التليفون، العربية، الخدمة، اليوم، وملاحظات. من هنا تضيف حقول زيادة عليه (مدينة، فرع، نوع العربية…). الحقل اللي تقفله بيختفي من الفورم على طول، والقيمة بتوصل مع الطلب في سجل الطلبات والشيت.</p>
      <div id="bfbox"><p class="muted">بقرا…</p></div>
    </section>
  </div>
  <div class="area" data-area="stats">
    <section class="card" data-perm="views.read">
      <h2>الأرقام الأساسية</h2>
      <p class="muted" style="margin:0 0 12px">آخر ٧ أيام: المشاهدات، كليكات واتساب، الطلبات، ومصادر الزيارات. الأرقام من عدّاد الموقع نفسه.</p>
      <div id="stbox"><p class="muted">بقرا…</p></div>
    </section>
  </div>
  <div class="area" data-area="stats">
    <section class="card" data-perm="views.read">
      <h2>الأرقام</h2>
      <p class="muted" style="margin:0 0 12px">الزيارات في آخر ٧ أيام وآخر ٣٠ يوم، وعدد الموديلات، وعدد سجلات الضمان. كل رقم من مصدره، ولو مصدر مش مربوط بنقول مش عارف بدل ما نحط صفر.</p>
      <div class="stats" id="nstats">
        <div class="stat"><b id="n7">—</b><span>فتحة صفحة في ٧ أيام<em id="n7d"></em></span></div>
        <div class="stat"><b id="n30">—</b><span>فتحة صفحة في ٣٠ يوم<em id="n30d"></em></span></div>
        <div class="stat"><b id="nm">—</b><span>موديل في الكتالوج<em id="nmb"></em></span></div>
        <div class="stat"><b id="nw">—</b><span>سجل ضمان<em>سجل العملاء، مش بيتنشر على الموقع</em></span></div>
      </div>
      <p class="muted" id="nnote" style="margin-top:10px"></p>
    </section>
  </div>
  <div class="area" data-area="stats">
    <section class="card" data-perm="views.read">
      <h2>الحد اليومي</h2>
      <p class="muted" style="margin:0 0 10px">الموقع بيقف لو تعدّى حد كلاودفلير المجاني في اليوم. الكارت ده بيقولك إحنا فين من الحد، والزيارات النهاردة.</p>
      <div id="qbody"><p class="muted">بقرا…</p></div>
    </section>
    <section class="card" data-perm="views.read">
      <h2>السيارات الأكثر فتحاً</h2>
      <p class="muted" style="margin:0 0 10px">دي عدد مرات فتح صفحة العربية. كل مرة حد يفتح صفحة عربية بتتحسب مرة واحدة، سواء وصلها من كارت على الموقع أو من لينك حد بعتهوله. مش عدد الزوار، ومش عدد مرات الظهور.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;align-items:center">
        <button class="primary" id="vw7" type="button">آخر ٧ أيام</button>
        <button class="ghost" id="vw30" type="button">آخر ٣٠ يوم</button>
        <span class="muted" id="vwtotal"></span>
      </div>
      <div class="tbox"><table><thead><tr><th>#</th><th>العربية</th><th>مرات الفتح</th></tr></thead><tbody id="vwtb"><tr><td colspan="3" class="muted">…</td></tr></tbody></table></div>
      <p class="muted" id="vwnote" style="margin-top:8px"></p>
    </section>
  </div>
  <div class="area" data-area="warranty">
  <section class="card" data-perm="cars.edit">
    <h2>سجل الضمان</h2>
    <p class="muted" style="margin:0 0 12px">كل كيت بيتفك: اسم العميل، تليفونه، العربية - ورقم اللوحة والقطع لو معروفين. السجل محفوظ في التخزين بس ومش بيتكتب في الريبو العام - نزّل الشيت عشان يبقى عندك نسخة.</p>
    <form id="wform" class="row">
      <div class="row g2">
        <div><label for="wname">اسم العميل <span class="muted">(مطلوب)</span></label><input id="wname" maxlength="80" aria-required="true"></div>
        <div><label for="wphone">التليفون <span class="muted">(مطلوب)</span></label><input id="wphone" dir="ltr" maxlength="30" inputmode="tel" aria-required="true"></div>
      </div>
      <div class="row g2">
        <div><label for="wplate">رقم اللوحة <span class="muted">(اختياري)</span></label><input id="wplate" maxlength="20"></div>
        <div><label for="wmodel">العربية <span class="muted">(مطلوب)</span></label><input id="wmodel" maxlength="80" list="wmodels" aria-required="true"><datalist id="wmodels"></datalist></div>
      </div>
      <div class="row g2">
        <div><label for="wpieces">القطع اللي اتركبت <span class="muted">(اختياري)</span></label><input id="wpieces" maxlength="300" placeholder="الشاشة، الكنسول، العدادات…"></div>
        <div><label for="wat">تاريخ التركيب <span class="muted">(افتراضياً النهارده)</span></label><input id="wat" type="date"></div>
      </div>
      <div class="row g2">
        <div><label for="wyear">سنة الموديل <span class="muted">(اختياري)</span></label><input id="wyear" dir="ltr" maxlength="4" inputmode="numeric"></div>
        <div><label for="wvin">الشاسيه (VIN) <span class="muted">(اختياري)</span></label><input id="wvin" dir="ltr" maxlength="40"></div>
      </div>
      <div class="row g2">
        <div><label for="wkit">نوع الكيت <span class="muted">(اختياري)</span></label><input id="wkit" maxlength="120" placeholder="كيت الحماية الداخلية — الطقم الكامل"></div>
        <div><label for="winstaller">التركيب عند <span class="muted">(اختياري)</span></label><input id="winstaller" maxlength="80"></div>
        <div><label for="wprice">السعر اللي اتباع بيه <span class="muted">(اختياري — للبانل والشيت بس، مش على الشهادة)</span></label><input id="wprice" dir="ltr" inputmode="numeric" maxlength="9" placeholder="مثال: 2500"></div>
      </div>
      <div id="weditbar" hidden style="margin:0 0 12px;padding:10px 12px;border:1px solid #8CC63E;border-radius:10px;background:rgba(140,198,62,.10)">
        <b style="display:block;font-size:14px">أنت بتعدّل سجل محفوظ</b>
        <span class="muted" id="weditname" style="font-size:12.5px"></span>
      </div>
      <p class="muted" id="wnumline" hidden style="margin:0 0 4px"></p>
      <p class="err" id="werr"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button class="primary" id="wadd" type="submit">أضف السجل</button>
        <button class="ghost" id="wcancel" type="button" hidden>إلغاء التعديل</button>
        <a class="ghost" id="wexport" href="/api/admin/warranty/export" target="_blank" rel="noopener" style="text-decoration:none;padding:8px 12px;border:1px solid var(--line2);border-radius:10px">نزّل الشيت</a>
        <span class="muted" id="wcount"></span>
      </div>
      <p class="muted" id="wmirror" style="margin:8px 0 0">السجل محفوظ هنا. نزّل الشيت عشان يبقى عندك نسخة على جهازك.</p>
    </form>
    <div id="wmonths" style="margin:16px 0 0"></div>
    <div style="display:flex;gap:8px;align-items:center;margin:16px 0 8px;flex-wrap:wrap">
      <input id="wsearch" maxlength="60" placeholder="دوّر برقم الضمان أو اللوحة أو التليفون أو الاسم" style="max-width:360px">
      <span class="muted" id="wfound"></span>
    </div>
    <div class="tbox wtbox"><table class="wtbl"><thead><tr><th>رقم الضمان</th><th>التاريخ</th><th>الاسم</th><th>التليفون</th><th>اللوحة</th><th>العربية</th><th>القطع</th><th>السعر</th><th></th></tr></thead><tbody id="wtb"></tbody></table></div>
  </section>
  </div>

  <div class="area" data-area="texts">
  <section class="card" data-perm="texts.edit,texts.publish">
    <h2>نصوص الموقع</h2>
    <p class="muted" style="margin:0 0 12px">كل كلام ظاهر على الموقع: العناوين، الأزرار، الفوتر، الصفحات، الأسئلة الشائعة، ورسايل الواتساب. دوّر على النص، اكتب اللي مكانه في الخانة اللي جنبه، ودوس «احفظ على الموقع». أي خانة تسيبها فاضية النص بيفضل زي ما هو.</p>
    <div class="row g2">
      <div><label>دوّر على نص</label><input id="txq" type="search" placeholder="مثال: الضمان"></div>
      <div><label>القايمة</label><button class="ghost" id="txscan" type="button" style="width:100%">حدّث القايمة من الموقع</button></div>
    </div>
    <label style="display:flex;gap:8px;align-items:center;margin:10px 0"><input type="checkbox" id="txedited" style="width:auto"> المتعدّل بس</label>
    <div id="txlist"></div>
    <p class="err" id="txerr"></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <button class="primary" id="txsave" type="button">احفظ في المسودة</button>
      <button class="ghost" id="txpreview" type="button">معاينة قبل النشر</button>
      <button id="txpublish" data-need-perm="texts.publish" type="button">انشر على الموقع</button>
      <button class="ghost" id="txreset" type="button">رجّع كل النصوص</button>
      <button class="ghost" id="txinline" type="button">عدّل على الموقع نفسه</button>
      <span class="tstate" id="txstate">—</span>
    </div>
    <div class="pub" id="txpubout"></div>
    <p class="muted" style="margin-top:8px">«احفظ في المسودة» مش بيغيّر الموقع. «معاينة قبل النشر» بتفتح الصفحة بالمسودة لوحدك. «انشر على الموقع» هو اللي الزباين بيشوفوه.</p>
  </section>
  </div>

  <div class="area" data-area="texts2">
  <section class="card" data-perm="texts.edit,texts.publish">
    <h2>نصوص الصفحات</h2>
    <p class="muted" style="margin:0 0 12px">الصفحات التعريفية اللي مش عربيات: الخصوصية، الشروط، الأدلة، الخامات، وكروت المشاركة. اختار الصفحة، عدّل العنوان والفقرات، رتّبها بأسهم فوق وتحت، وزوّد فقرة أو شيل واحدة. «معاينة» بتفتح الصفحة بالتعديل قبل الحفظ، و«احفظ على الموقع» بينشرها على طول. التصميم مبيتغيّرش: نفس الصفحة ونفس الأماكن.</p>
    <div id="ptpages" style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px"></div>
    <div style="display:grid;gap:8px;margin:0 0 14px;border:1px solid var(--line2);border-radius:10px;padding:10px">
      <b style="font-size:12px">الميتا (اللي بتظهر في جوجل)</b>
      <label class="muted" style="font-size:11px">عنوان الصفحة — لحد ٦٠ حرف</label>
      <input id="ptmt" type="text" maxlength="80" placeholder="فاضي = زي ما هو">
      <label class="muted" style="font-size:11px">وصف الصفحة — لحد ١٦٠ حرف</label>
      <textarea id="ptmd" class="tbox" rows="2" maxlength="180" placeholder="فاضي = زي ما هو"></textarea>
      <details><summary class="muted" style="font-size:11px;cursor:pointer">الميتا بالإنجليزي</summary>
        <input id="ptmte" type="text" dir="ltr" maxlength="80" style="margin-top:6px" placeholder="English title">
        <textarea id="ptmde" class="tbox" rows="2" dir="ltr" maxlength="180" style="margin-top:6px" placeholder="English description"></textarea>
      </details>
      <span class="muted" id="ptmcount" style="font-size:11px"></span>
    </div>
    <input type="file" id="ptimgfile" accept="image/jpeg,image/png,image/webp" hidden>
    <div id="ptlist"></div>
    <p class="err" id="pterr"></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <button class="primary" id="ptsave" type="button">احفظ على الموقع</button>
      <button class="ghost" id="ptpreview" type="button">معاينة قبل الحفظ</button>
      <button class="ghost" id="ptpublish" data-need-perm="texts.publish" type="button">ثبّت في الريبو</button>
      <button class="ghost" id="ptreset" type="button">رجّع الصفحة لأصلها</button>
      <span class="tstate" id="ptstate">—</span>
    </div>
    <div class="pub" id="ptpubout"></div>
    <p class="muted" style="margin-top:8px">لو عايز تحط لينك جوه فقرة اكتبه كده: [الكلام](https://example.com) — والتخين كده: **الكلام**.</p>
  </section>
  <section class="card" data-perm="texts.edit,texts.publish">
    <h2>الأدلة: إضافة وتعديل وحذف</h2>
    <p class="muted" style="margin:0 0 10px">الأدلة المكتوبة في الكود بتتعدّل من «نصوص الصفحات» فوق. من هنا تعمل دليل جديد، أو تحذف دليل. الرابط (slug) بيتقفل بعد أول تثبيت في الريبو.</p>
    <div id="glList"></div>
    <div style="margin-top:14px;border-top:1px solid var(--line2);padding-top:12px;display:grid;gap:8px">
      <label class="muted" style="font-size:11px">الرابط (slug) — حروف إنجليزي وأرقام وشرطات، وبيتقفل بعد النشر</label>
      <input id="glSlug" dir="ltr" placeholder="my-new-guide">
      <label class="muted" style="font-size:11px">عنوان الدليل (H1)</label>
      <input id="glH1" placeholder="عنوان يظهر جوه الصفحة">
      <label class="muted" style="font-size:11px">Meta title — لحد ٦٠ حرف</label>
      <input id="glTitle" maxlength="80">
      <label class="muted" style="font-size:11px">Meta description — لحد ١٦٠ حرف</label>
      <textarea id="glDesc" class="tbox" rows="2" maxlength="180"></textarea>
      <details><summary class="muted" style="font-size:11px;cursor:pointer">English meta</summary>
        <input id="glTitleEn" dir="ltr" maxlength="80" style="margin-top:6px" placeholder="English title">
        <textarea id="glDescEn" class="tbox" dir="ltr" rows="2" maxlength="180" style="margin-top:6px" placeholder="English description"></textarea>
      </details>
    </div>
    <div id="glBlocks" style="margin-top:10px"></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      <button class="ghost" id="glAddP" type="button">+ فقرة</button>
      <button class="ghost" id="glAddH2" type="button">+ عنوان</button>
      <button class="ghost" id="glAddLi" type="button">+ سطر قايمة</button>
      <button class="ghost" id="glAddImg" type="button">+ صورة</button>
    </div>
    <input type="file" id="glImgFile" accept="image/jpeg,image/png,image/webp" hidden>
    <div style="margin-top:12px">
      <b style="font-size:12px">أسئلة شائعة (بتظهر في آخر الصفحة وبتتحوّل لـFAQ في جوجل)</b>
      <div id="glFaq"></div>
      <button class="ghost" id="glAddFaq" type="button" style="margin-top:6px">+ سؤال</button>
    </div>
    <p class="err" id="glErr"></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px">
      <button class="primary" id="glSave" type="button">احفظ على الموقع</button>
      <button class="ghost" id="glPublish" data-need-perm="texts.publish" type="button">ثبّت في الريبو</button>
      <button class="ghost" id="glNew" type="button">دليل جديد (فاضي)</button>
      <span class="tstate" id="glState">—</span>
    </div>
  </section>
  <section class="card" data-perm="texts.edit,texts.publish">
    <h2>ترتيب «دليل الحماية» في الفوتر</h2>
    <p class="muted" style="margin:0 0 10px">اللينكات اللي بتظهر تحت «دليل الحماية» في فوتر كل الصفحات. رتّبها بالأسهم، واللي مش عايزه في الأول سيبه في الآخر.</p>
    <div id="fglist"></div>
    <p class="err" id="fgerr"></p>
    <div style="display:flex;gap:10px;align-items:center;margin-top:10px">
      <button class="primary" id="fgsave" type="button">احفظ الترتيب</button>
      <span class="tstate" id="fgstate">—</span>
    </div>
  </section>
  </div>

  <div class="area" data-area="users">
    <section class="card" id="credcard">
      <h2>بيانات الدخول</h2>
      <p class="muted" style="margin:0 0 10px">اسم المستخدم الحالي: <b id="cuser" dir="ltr" style="color:#fff">—</b></p>
      <p id="ovline" class="muted" style="margin:0 0 10px">—</p>
      <div data-need-perm="team.manage">
      <form id="unf" class="row" style="margin-bottom:18px">
        <div><label for="un">اسم المستخدم الجديد</label><input id="un" dir="ltr" autocapitalize="none" spellcheck="false" placeholder="admin"></div>
        <div><label for="unc">كلمة المرور الحالية للتأكيد</label><input id="unc" type="password" dir="ltr" autocapitalize="none" spellcheck="false"></div>
        <p class="err" id="une"></p>
        <div><button class="primary" id="unbtn" type="submit">غيّر اسم المستخدم</button></div>
      </form>
      </div>
      <h2>تغيير كلمة المرور</h2>
      <form id="pwf" class="row">
        <div><label for="pwc">كلمة المرور الحالية</label><input id="pwc" type="password" dir="ltr" autocomplete="current-password" autocapitalize="none" spellcheck="false"></div>
        <div class="row g2">
          <div><label for="pwn">الجديدة</label><input id="pwn" type="password" dir="ltr" autocomplete="new-password" autocapitalize="none" spellcheck="false"></div>
          <div><label for="pwn2">الجديدة تاني</label><input id="pwn2" type="password" dir="ltr" autocomplete="new-password" autocapitalize="none" spellcheck="false"></div>
        </div>
        <p class="muted" style="margin:0">٨ حروف على الأقل. بعد التغيير، أي جهاز تاني كان داخل بيتشال.</p>
        <p class="err" id="pwe"></p>
        <div><button class="primary" id="pwbtn" type="submit">غيّر كلمة المرور</button></div>
      </form>
    </section>
  </div>
  <div class="area" data-area="users">
    <section class="card" data-perm="team.manage">
      <h2>المستخدمين والصلاحيات</h2>
      <p class="muted" style="margin:0 0 12px">كل حد بتضيفه بياخد الأقسام اللي تعلّم عليها بس، والباقي مش بيشوفه. حسابك انت فيه كل حاجة، والنشر مقفول عليك انت بس.</p>
      <div class="list" id="ulist"></div>
      <p class="tstate" id="umsg" role="status"></p>
      <h2 style="margin-top:20px">ضيف حد</h2>
      <form id="uadd" class="row">
        <div class="row g2">
          <div><label for="unu">اسم المستخدم</label><input id="unu" dir="ltr" autocapitalize="none" spellcheck="false" placeholder="ahmed"></div>
          <div><label for="unp">كلمة مرور مؤقتة</label><input id="unp" dir="ltr" autocapitalize="none" spellcheck="false" placeholder="٨ حروف على الأقل"></div>
        </div>
        <div>
          <label>الأقسام اللي يشوفها</label>
          <div class="pchecks" id="unperm"></div>
        </div>
        <p class="err" id="uadderr"></p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="primary" id="uaddbtn" type="submit">ضيفه</button>
          <button class="ghost" id="ugen" type="button">ولّد كلمة مرور</button>
        </div>
        <div class="pub" id="uaddout"></div>
      </form>
    </section>
  </div>

  <!-- ===== المرحلة هـ: الكتالوج ===== -->
  <div class="area" data-area="catalogdb">
    <section class="card" data-perm="sections.edit,sections.publish">
      <h2>الأقسام الفرعية</h2>
      <p class="muted" style="margin:0 0 10px">القسم الفرعي بيظهر كارت جوه صفحة القسم الأب، وليه صفحته ولينكه وعنوانه. عمق مستويين بس.</p>
      <div id="catsect"><p class="muted">بقرا…</p></div>
    </section>
    <section class="card" data-perm="cars.edit,cars.pieces,cars.publish">
      <h2>قاعدة السيارات والأسعار <span class="badge" id="catcount"></span></h2>
      <p class="muted" style="margin:0 0 10px">كل موديل وقطعه وسعره. الأسعار مقفولة افتراضيًا: بتتسجل هنا ومش بتظهر على الموقع لحد ما تفتحها.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 8px">
        <input id="catq" placeholder="دوّر بالماركة أو الموديل أو الـhandle" style="flex:1;min-width:200px">
        <button class="ghost" id="catsearchbtn" type="button">ابحث</button>
        <button id="catlock" type="button" style="min-height:40px;padding:0 14px;border-radius:10px;font:inherit;cursor:pointer">الأسعار مقفولة — افتحها</button>
      </div>
      <p class="muted" id="catlocknote" style="margin:0 0 8px"></p>
      <div id="catcars"><p class="muted">بقرا…</p></div>
    </section>
    <section class="card" data-perm="cars.edit,cars.pieces,cars.publish">
      <h2>استيراد CSV — تحديث مئات السيارات مرة واحدة</h2>
      <p class="muted" style="margin:0 0 10px">أعمدة الملف: <b>handle</b> (المفتاح) أو <b>brand</b> و<b>model</b>، و<b>years</b>، و<b>parts</b> (القطع مفصولة بـ|)، و<b>prices</b> (الشاشة=450|العدادات=300)، و<b>price</b> (سعر الموديل). الأعمدة العربي مقبولة: المفتاح، الماركة، الموديل، السنوات، القطع، الأسعار، السعر. لازم تشوف المعاينة الأول، ومفيش حاجة بتتحفظ قبل ما تدوس «طبّق».</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 10px">
        <input id="catfile" type="file" accept=".csv,text/csv" style="min-height:40px">
        <button class="ghost" id="catprevbtn" type="button" style="min-height:40px">اعرض المعاينة</button>
      </div>
      <textarea id="cattext" rows="3" placeholder="أو الصق محتوى الملف هنا" style="width:100%;padding:10px;border:1px solid #d8d8d8;border-radius:10px;font:inherit"></textarea>
      <div id="catprev" style="margin-top:12px"></div>
    </section>
    <section class="card" data-perm="cars.edit">
      <h2>الباقات</h2>
      <p class="muted" style="margin:0 0 10px">الباقة مجموعة قطع ليها اسم واحد (الطقم الكامل، الشاشة، العدادات، البيانو بلاك). سعر الباقة بيتسجل ومش بيظهر طول ما الأسعار مقفولة.</p>
      <div id="catpkgs"></div>
    </section>
    <section class="card" data-perm="cars.edit">
      <h2>الكوبونات</h2>
      <p class="muted" style="margin:0 0 10px">نسبة أو مبلغ، بتاريخ انتهاء أو بعدد استخدامات. الكود بيتحقق منه عند الحجز.</p>
      <div id="catcpn"></div>
    </section>
  </div>

  <!-- ===== المرحلة و: الحجوزات ===== -->
  <div class="area" data-area="bookings">
    <section class="card" data-perm="orders.read,orders.manage">
      <h2>مواعيد الحجز والسعة</h2>
      <p class="muted" style="margin:0 0 12px">أيام العمل والساعات وعدد السيارات في اليوم، للمركز وللخدمة المنزلية كل واحد لوحده. الفورم بيوري الأيام المتاحة بس، والسيرفر بيرفض أي يوم مقفول أو كامل.</p>
      <div id="bkform"><p class="muted">بقرا…</p></div>
    </section>
    <section class="card" data-perm="orders.read,orders.manage">
      <h2>الأيام الجاية</h2>
      <div id="bkdays"><p class="muted">بقرا…</p></div>
    </section>
    <section class="card" data-perm="orders.read,orders.manage">
      <h2>طلبات الحجز</h2>
      <div id="bkorders"><p class="muted">بقرا…</p></div>
    </section>
    <section class="card" data-perm="orders.read,orders.manage">
      <h2>الإشعارات</h2>
      <div id="bknotifs"><p class="muted">بقرا…</p></div>
    </section>
  </div>
</div>
<div class="toast" id="toast"></div>

<script src="/admin-panel.js" defer></script>
<script src="/admin-orders.js" defer></script>
<script src="/admin-seo.js" defer></script>
<script src="/admin-ops.js" defer></script>
<script src="/admin-stats.js" defer></script>
<script src="/admin-stock.js" defer></script>
<script src="/admin-book.js" defer></script>
<script src="/admin-parts.js" defer></script>
<script src="/admin-cat.js" defer></script>
<script src="/admin-book2.js" defer></script></body></html>`;
}

/* محرّر النصوص على الصفحة نفسها: بيتحمّل بس لو اللوحة فتحت الموقع بـ?edit=1،
   وبيتأكد من الجلسة قبل ما يعمل أي حاجة. الزائر العادي ما بيشوفش ولا بيحمّل حاجة. */
export const INLINE_JS = String.raw`(function(){
  if(!/[?&]edit=1/.test(location.search))return;
  var bar,items={},dirty={},saveT=null;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function toast(m){if(!bar)return;var t=bar.querySelector('.txmsg');t.textContent=m;setTimeout(function(){if(t)t.textContent='';},2500);}
  function save(){
    clearTimeout(saveT);
    saveT=setTimeout(function(){
      fetch('/api/admin/texts/save',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-inshield':'1'},body:JSON.stringify({items:items})})
        .then(function(r){return r.json();}).then(function(j){ toast(j&&j.ok?('اتحفظ · '+j.count+' نص'):'مش عارف أحفظ'); });
    },600);
  }
  function boot(){
    bar=document.createElement('div');
    bar.style.cssText='position:fixed;inset-inline:0;bottom:0;z-index:99999;background:#0a1a11;color:#e9f3ec;border-top:1px solid #95CB73;padding:10px 14px;font:600 14px/1.5 system-ui,Tahoma,sans-serif;display:flex;gap:12px;align-items:center;flex-wrap:wrap';
    bar.innerHTML='<span>وضع تعديل النصوص: دوس على أي كلام وغيّره</span><span class="txmsg" style="color:#95CB73"></span><button type="button" style="margin-inline-start:auto;background:#95CB73;color:#04120b;border:0;border-radius:8px;padding:7px 12px;font:inherit;cursor:pointer">خلصت</button>';
    document.body.appendChild(bar);
    bar.querySelector('button').onclick=function(){location.href=location.pathname;};
    var st=document.createElement('style');
    st.textContent='body.tx-edit-on [data-tx-node]{outline:1px dashed rgba(149,203,115,.55);cursor:text}body.tx-edit-on [data-tx-node]:hover{outline:2px solid #95CB73;background:rgba(149,203,115,.10)}';
    document.head.appendChild(st);
    document.body.classList.add('tx-edit-on');
    document.body.addEventListener('click',function(ev){
      var el=ev.target;
      while(el&&el!==document.body&&!el.getAttribute('data-tx-node'))el=el.parentElement;
      if(!el||el===document.body)return;
      ev.preventDefault();ev.stopPropagation();
      var cur=el.textContent.trim();
      var val=window.prompt('النص الحالي:',cur);
      if(val===null)return;
      val=String(val).trim();
      if(!val||val===cur)return;
      items[cur]=val;dirty[cur]=1;el.textContent=val;save();
    },true);
    document.querySelectorAll('body *').forEach(function(el){
      if(el.children.length)return;
      var t=el.textContent.trim();
      if(t.length>1)el.setAttribute('data-tx-node','1');
    });
  }
  fetch('/api/admin/state',{credentials:'same-origin',headers:{'x-inshield':'1'}}).then(function(r){return r.ok?r.json():null;}).then(function(s){
    if(!s||!s.ok)return;
    fetch('/api/admin/texts',{credentials:'same-origin',headers:{'x-inshield':'1'}}).then(function(r){return r.json();}).then(function(j){
      items=(j&&j.items)||{};
      if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
    });
  });
})();`;

/* قسم الطلبات: بيتحمّل ملف لوحده عشان الكود ما يتلخبطش مع باقي اللوحة.
   شغّال على الموبايل الأول: كروت مش جداول، وأزرار كبيرة. */
export const ORDERS_JS = String.raw`(function(){
  var S={items:[],statuses:[],services:[],fields:[],filter:'all',loaded:false};
  function extraHtml(r){
    var e=r&&r.extra;if(!e||typeof e!=='object')return '';
    var parts=Object.keys(e).map(function(k){
      var f=S.fields.filter(function(x){return x.key===k;})[0];
      return '<span style="display:inline-flex;gap:4px;background:#f4f8ec;border:1px solid #dbe8c4;border-radius:8px;padding:3px 8px;font-size:13px">'+esc(f?f.ar:k)+': <b>'+esc(e[k])+'</b></span>';
    });
    return parts.length?'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">'+parts.join('')+'</div>':'';
  }
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function api(p,o){
    o=o||{};
    o.headers=o.headers||{};
    o.headers['x-inshield']='1';
    return fetch('/api/admin/'+p,o).then(function(r){
      if(r.status===401){location.replace('/admin');throw new Error('401');}
      return r.json();
    });
  }
  function svcName(id){var f=S.services.filter(function(x){return x.id===id;})[0];return f?f.ar:id;}
  function stName(id){var f=S.statuses.filter(function(x){return x.id===id;})[0];return f?f.ar:'جديد';}
  function when(iso){
    if(!iso)return '';
    var d=new Date(iso);if(isNaN(d.getTime()))return '';
    var p=function(n){return (n<10?'0':'')+n;};
    return d.getFullYear()+'/'+p(d.getMonth()+1)+'/'+p(d.getDate())+' - '+p(d.getHours())+':'+p(d.getMinutes());
  }
  function chip(id,label,n){
    var on=S.filter===id;
    return '<button type="button" data-of="'+id+'" style="min-height:42px;padding:8px 14px;border-radius:20px;border:1px solid '+(on?'#8CC63E':'#d8d8d8')+';background:'+(on?'#8CC63E':'#fff')+';color:'+(on?'#111':'#333')+';font:inherit;cursor:pointer">'+esc(label)+' <b>'+(n||0)+'</b></button>';
  }
  function renderFilters(){
    var box=document.getElementById('ordfilter');if(!box)return;
    var c={};S.items.forEach(function(r){c[r.status||'new']=(c[r.status||'new']||0)+1;});
    var h=chip('all','الكل',S.items.length);
    S.statuses.forEach(function(s){h+=chip(s.id,s.ar,c[s.id]||0);});
    box.innerHTML=h;
  }
  function renderList(){
    var box=document.getElementById('ordlist');if(!box)return;
    var rows=S.items.filter(function(r){return S.filter==='all'||(r.status||'new')===S.filter;});
    document.getElementById('ordcount').textContent=rows.length+' طلب'+(S.filter==='all'?'':' في الحالة دي')+' من إجمالي '+S.items.length;
    if(!rows.length){box.innerHTML='<p class="muted" style="padding:16px 0">مفيش طلبات هنا لسه.</p>';return;}
    box.innerHTML=rows.map(function(r){
      var st=r.status||'new';
      var btns=S.statuses.map(function(s){
        var on=s.id===st;
        return '<button type="button" data-os="'+esc(r.id)+'" data-st="'+s.id+'" style="min-height:40px;padding:7px 12px;border-radius:18px;border:1px solid '+(on?'#8CC63E':'#ddd')+';background:'+(on?'#8CC63E':'#fff')+';color:'+(on?'#111':'#444')+';font:inherit;cursor:pointer">'+esc(s.ar)+'</button>';
      }).join('');
      return '<div style="border:1px solid #e6e6e6;border-radius:12px;padding:12px;margin-bottom:10px">'
        +'<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:baseline">'
        +'<b style="font-size:16px">'+esc(r.name||'من غير اسم')+'</b>'
        +'<span class="muted" style="font-size:12px">'+esc(when(r.at))+'</span></div>'
        +'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;font-size:14px">'
        +(r.phone?'<a href="tel:'+esc(r.phone)+'" style="text-decoration:none">📞 '+esc(r.phone)+'</a>':'')
        +(r.model?'<span>🚗 '+esc(r.model)+'</span>':'')
        +'<span>🧰 '+esc(svcName(r.service))+'</span>'
        +(r.date?'<span>📅 '+esc(r.date)+'</span>':'')
        +'</div>'
        +(r.note?'<p class="muted" style="margin:8px 0 0;font-size:14px">'+esc(r.note)+'</p>':'')
        +extraHtml(r)
        +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">'+btns+'</div>'
        +'<div style="margin-top:8px"><button type="button" data-odel="'+esc(r.id)+'" style="background:none;border:0;color:#b00;font:inherit;font-size:13px;cursor:pointer;padding:6px 0">امسح الطلب</button></div>'
        +'</div>';
    }).join('');
  }
  function load(){
    var box=document.getElementById('ordlist');if(!box)return;
    box.innerHTML='<p class="muted">بقرا…</p>';
    api('orders').then(function(j){
      if(!j||!j.ok){box.innerHTML='<p class="err">مش قادر أقرا الطلبات دلوقتي.</p>';return;}
      S.items=j.items||[];S.statuses=j.statuses||[];S.services=j.services||[];S.fields=j.fields||[];S.loaded=true;
      renderFilters();renderList();
    }).catch(function(){box.innerHTML='<p class="err">مش قادر أقرا الطلبات دلوقتي.</p>';});
  }
  function setStatus(id,st){
    var r=S.items.filter(function(x){return String(x.id)===String(id);})[0];if(!r)return;
    var item=Object.assign({},r,{status:st});
    api('orders/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:item,id:id})}).then(function(j){
      if(j&&j.ok){r.status=st;renderFilters();renderList();}else{alert((j&&j.error)||'مش قادر أحفظ');}
    }).catch(function(){alert('مش قادر أحفظ');});
  }
  function del(id){
    if(!confirm('تمسح الطلب ده؟ مش هيرجع.'))return;
    api('orders/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:id})}).then(function(j){
      if(j&&j.ok){S.items=S.items.filter(function(x){return String(x.id)!==String(id);});renderFilters();renderList();}
      else{alert((j&&j.error)||'مش قادر أمسح');}
    }).catch(function(){alert('مش قادر أمسح');});
  }
  function addForm(){
    var box=document.getElementById('ordlist');
    var opts=S.services.map(function(s){return '<option value="'+s.id+'">'+esc(s.ar)+'</option>';}).join('');
    box.innerHTML='<div style="border:1px solid #8CC63E;border-radius:12px;padding:14px">'
      +'<h3 style="margin:0 0 10px">طلب جديد</h3>'
      +'<div style="display:flex;flex-direction:column;gap:10px">'
      +'<input id="oa-name" placeholder="اسم العميل" style="min-height:46px;padding:10px;border:1px solid #ddd;border-radius:8px;font:inherit">'
      +'<input id="oa-phone" placeholder="التليفون" inputmode="tel" style="min-height:46px;padding:10px;border:1px solid #ddd;border-radius:8px;font:inherit">'
      +'<input id="oa-model" placeholder="العربية (ماركة وموديل)" style="min-height:46px;padding:10px;border:1px solid #ddd;border-radius:8px;font:inherit">'
      +'<select id="oa-svc" style="min-height:46px;padding:10px;border:1px solid #ddd;border-radius:8px;font:inherit">'+opts+'</select>'
      +'<input id="oa-date" type="date" style="min-height:46px;padding:10px;border:1px solid #ddd;border-radius:8px;font:inherit">'
      +'<textarea id="oa-note" placeholder="ملاحظات (اختياري)" rows="2" style="padding:10px;border:1px solid #ddd;border-radius:8px;font:inherit"></textarea>'
      +'</div>'
      +'<div style="display:flex;gap:8px;margin-top:12px">'
      +'<button class="primary" id="oa-save" type="button">احفظ</button>'
      +'<button class="ghost" id="oa-cancel" type="button">إلغاء</button></div>'
      +'<p class="err" id="oa-err"></p></div>';
    document.getElementById('oa-cancel').onclick=function(){renderList();};
    document.getElementById('oa-save').onclick=function(){
      var item={name:document.getElementById('oa-name').value,phone:document.getElementById('oa-phone').value,
        model:document.getElementById('oa-model').value,service:document.getElementById('oa-svc').value,
        date:document.getElementById('oa-date').value,note:document.getElementById('oa-note').value,source:'panel',status:'new'};
      var err=document.getElementById('oa-err');
      if(!item.name.trim()||!item.phone.trim()){err.textContent='الاسم والتليفون مطلوبين';return;}
      api('orders/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:item})}).then(function(j){
        if(j&&j.ok){load();}else{err.textContent=(j&&j.error)||'مش قادر أحفظ';}
      }).catch(function(){err.textContent='مش قادر أحفظ';});
    };
  }
  document.addEventListener('click',function(e){
    var t=e.target.closest?e.target.closest('[data-of],[data-os],[data-odel],#ordadd,#ordreload'):null;
    if(!t)return;
    if(t.id==='ordadd'){e.preventDefault();addForm();return;}
    if(t.id==='ordreload'){e.preventDefault();load();return;}
    if(t.hasAttribute&&t.hasAttribute('data-of')){S.filter=t.getAttribute('data-of');renderFilters();renderList();return;}
    if(t.hasAttribute&&t.hasAttribute('data-os')){setStatus(t.getAttribute('data-os'),t.getAttribute('data-st'));return;}
    if(t.hasAttribute&&t.hasAttribute('data-odel')){del(t.getAttribute('data-odel'));return;}
  },false);
  /* أول ما القسم يفتح، أو أول ما اللوحة تحمّل وهو مفتوح */
  function boot(){
    var area=document.querySelector('.area[data-area="orders"]');
    if(area&&area.classList.contains('on')&&!S.loaded)load();
  }
  document.addEventListener('panel-area',function(e){
    if(e&&e.detail==='orders')setTimeout(boot,60);
  },false);
  if(document.readyState!=='loading')setTimeout(boot,400);else document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,400);});
})();`;

/* قسم السيو: شاشة واحدة بتقرا ملف السيو كله وبتكتبه مرة واحدة. */
export const SEO_JS = String.raw`(function(){
  var D=null,box=null,loaded=false;
  var MAIN=[['/','الرئيسية'],['/brands','الماركات'],['/models','الموديلات'],['/screens','الشاشات والعدادات'],['/electric','قسم الكهربا'],['/material','الماتريال'],['/work','سابقة الأعمال'],['/about','من نحن'],['/warranty','الضمان'],['/book','احجز تركيب'],['/credits','حقوق الصور']];
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function api(p,o){o=o||{};o.headers=o.headers||{};o.headers['x-inshield']='1';return fetch('/api/admin/'+p,o).then(function(r){if(r.status===401){location.replace('/admin');throw new Error('401');}return r.json();});}
  var INP='width:100%;min-height:46px;padding:11px;border:1px solid #d8d8d8;border-radius:10px;font:inherit;box-sizing:border-box';
  var LBL='display:block;font-size:13px;margin:0 0 6px;color:#555';
  function field(id,label,val,ph,multi){
    return '<div style="margin-bottom:12px"><label style="'+LBL+'" for="'+id+'">'+esc(label)+'</label>'
      +(multi?'<textarea id="'+id+'" rows="3" placeholder="'+esc(ph||'')+'" style="'+INP+'">'+esc(val||'')+'</textarea>'
             :'<input id="'+id+'" value="'+esc(val||'')+'" placeholder="'+esc(ph||'')+'" style="'+INP+'">')+'</div>';
  }
  function render(){
    if(!box||!D)return;
    var pages=D.pages||{}, reds=D.redirects||{}, tr=D.track||{};
    var chips=MAIN.map(function(p){return '<button type="button" data-sp="'+p[0]+'" style="min-height:40px;padding:7px 12px;border-radius:18px;border:1px solid '+(pages[p[0]]?'#8CC63E':'#ddd')+';background:'+(pages[p[0]]?'#8CC63E':'#fff')+';color:#222;font:inherit;cursor:pointer">'+esc(p[1])+'</button>';}).join('');
    var list=Object.keys(pages);
    var listHtml=list.length?list.map(function(k){
      var v=pages[k];
      return '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;border-bottom:1px solid #eee;padding:8px 0">'
        +'<div style="min-width:0"><b dir="ltr" style="font-size:13px">'+esc(k)+'</b><div class="muted" style="font-size:12px;overflow:hidden;text-overflow:ellipsis">'+esc(v.title||'')+'</div></div>'
        +'<button type="button" data-sdel="'+esc(k)+'" style="background:none;border:0;color:#b00;font:inherit;font-size:13px;cursor:pointer">امسح</button></div>';
    }).join(''):'<p class="muted" style="margin:6px 0">مفيش صفحات معدّلة لسه — كل الصفحات شغالة بعنوانها اللي الكود بيحسبه.</p>';
    var redHtml=Object.keys(reds).length?Object.keys(reds).map(function(k){
      return '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;border-bottom:1px solid #eee;padding:8px 0">'
        +'<span dir="ltr" style="font-size:13px">'+esc(k)+' → '+esc(reds[k])+'</span>'
        +'<button type="button" data-rdel="'+esc(k)+'" style="background:none;border:0;color:#b00;font:inherit;font-size:13px;cursor:pointer">امسح</button></div>';
    }).join(''):'<p class="muted" style="margin:6px 0">مفيش تحويلات.</p>';
    box.innerHTML=
      '<h3 style="margin:0 0 8px">عنوان ووصف صفحة</h3>'
      +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">'+chips+'</div>'
      +field('sp-path','الصفحة (المسار)','/','/about أو /book')
      +field('sp-title','العنوان اللي يظهر في جوجل','','حماية داخلية لسيارة BMW X5 2024 بالقص الإلكتروني - InShield')
      +field('sp-desc','الوصف تحت العنوان','','سطرين بيوصفوا الصفحة',true)
      +'<details style="margin:0 0 12px"><summary style="cursor:pointer;font-size:14px;color:#555">متقدم</summary>'
      +'<div style="margin-top:10px">'+field('sp-kw','كلمات مفتاحية (بينها فاصلة)','','حماية داخلية, تظليل, BMW')
      +field('sp-alt','نص بديل لصورة الصفحة','','حماية داخلية لسيارة BMW X5')+'</div></details>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px"><button class="primary" type="button" id="sp-save">احفظ الصفحة</button></div>'
      +'<p class="err" id="sp-err"></p>'
      +'<details style="margin-top:16px"><summary style="cursor:pointer;font-weight:700;font-size:15px;color:#fff">الصفحات المعدّلة ('+list.length+')</summary><div style="margin-top:10px">'+listHtml+'</div></details>'
      +'<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700;font-size:15px;color:#fff">تحويل رابط قديم لجديد</summary>'
      +'<p class="muted" style="margin:8px 0;font-size:13px">أي حد يفتح الرابط القديم بيروح للجديد تلقائي، من غير صفحة «مش موجود».</p>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">'
      +'<div style="flex:1 1 160px;min-width:140px"><label style="'+LBL+'">الرابط القديم</label><input id="rd-from" dir="ltr" placeholder="/old-page" style="'+INP+'"></div>'
      +'<div style="flex:1 1 160px;min-width:140px"><label style="'+LBL+'">الرابط الجديد</label><input id="rd-to" dir="ltr" placeholder="/new-page" style="'+INP+'"></div>'
      +'<button class="ghost" type="button" id="rd-add" style="min-height:46px">ضيف</button></div>'
      +'<div style="margin-top:10px">'+redHtml+'</div></details>'
      +'<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700;font-size:15px;color:#fff">أكواد التتبع (جوجل / فيسبوك)</summary>'
      +'<p class="muted" style="margin:8px 0 10px;font-size:13px">حط المعرّف بس (زي G-XXXXXXX أو GTM-XXXXXX أو رقم البيكسل). الأكواد بتتحمّل على كل صفحات الموقع.</p>'
      +field('tr-ga','Google Analytics (GA4)','','G-XXXXXXX')
      +field('tr-gtm','Google Tag Manager','','GTM-XXXXXX')
      +field('tr-px','Facebook Pixel','','123456789012345')
      +'<details style="margin:0 0 12px"><summary style="cursor:pointer;font-size:14px;color:#555">متقدم: كود إضافي</summary>'
      +'<div style="margin-top:10px">'+field('tr-head','كود في رأس الصفحة (اختياري)',tr.head,'','true')+field('tr-body','كود في آخر الصفحة (اختياري)',tr.body,'','true')+'</div></details>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px"><button class="primary" type="button" id="tr-save">احفظ الأكواد</button></div></details>'
      +'<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700;font-size:15px;color:#fff">robots.txt</summary>'
      +'<p class="muted" style="margin:8px 0;font-size:13px">سايبه فاضي = الملف الافتراضي (بيمنع /admin و /api ويعلن السايت ماب).</p>'
      +'<textarea id="rb-txt" rows="6" dir="ltr" style="'+INP+'">'+esc(D.robots||'')+'</textarea>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="primary" type="button" id="rb-save">احفظ robots</button></div></details>'
      +'<p class="muted" id="sx-note" style="margin-top:14px;font-size:12px"></p>';
    wire();
  }
  function save(patch,btn,msgId){
    var doc=JSON.parse(JSON.stringify(D));
    patch(doc);
    if(btn)btn.disabled=true;
    api('seo/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({doc:doc})}).then(function(j){
      if(btn)btn.disabled=false;
      if(j&&j.ok){D=j.doc;render();var n=document.getElementById('sx-note');if(n)n.textContent='اتحفظ ✓';}
      else{var e=document.getElementById(msgId);if(e)e.textContent=(j&&j.error)||'مش قادر أحفظ';}
    }).catch(function(){if(btn)btn.disabled=false;var e=document.getElementById(msgId);if(e)e.textContent='مش قادر أحفظ';});
  }
  function wire(){
    [].forEach.call(box.querySelectorAll('[data-sp]'),function(b){
      b.onclick=function(){
        var p=b.getAttribute('data-sp');
        var cur=(D.pages||{})[p]||{};
        document.getElementById('sp-path').value=p;
        document.getElementById('sp-title').value=cur.title||'';
        document.getElementById('sp-desc').value=cur.desc||'';
        document.getElementById('sp-kw').value=cur.keywords||'';
        document.getElementById('sp-alt').value=cur.alt||'';
        window.scrollTo(0,0);
      };
    });
    var sp=document.getElementById('sp-save');
    if(sp)sp.onclick=function(){
      var p=(document.getElementById('sp-path').value||'').trim();
      if(!p){document.getElementById('sp-err').textContent='اكتب مسار الصفحة';return;}
      var rec={title:document.getElementById('sp-title').value,desc:document.getElementById('sp-desc').value,keywords:document.getElementById('sp-kw').value,alt:document.getElementById('sp-alt').value};
      save(function(doc){doc.pages=doc.pages||{};doc.pages[p]=rec;},sp,'sp-err');
    };
    [].forEach.call(box.querySelectorAll('[data-sdel]'),function(b){
      b.onclick=function(){var k=b.getAttribute('data-sdel');save(function(doc){delete doc.pages[k];},null,'sp-err');};
    });
    var ra=document.getElementById('rd-add');
    if(ra)ra.onclick=function(){
      var f=(document.getElementById('rd-from').value||'').trim(),t=(document.getElementById('rd-to').value||'').trim();
      if(!f||!t){document.getElementById('sp-err').textContent='اكتب الرابطين';return;}
      save(function(doc){doc.redirects=doc.redirects||{};doc.redirects[f]=t;},ra,'sp-err');
    };
    [].forEach.call(box.querySelectorAll('[data-rdel]'),function(b){
      b.onclick=function(){var k=b.getAttribute('data-rdel');save(function(doc){delete doc.redirects[k];},null,'sp-err');};
    });
    var ts=document.getElementById('tr-save');
    if(ts)ts.onclick=function(){
      save(function(doc){doc.track={ga:document.getElementById('tr-ga').value,gtm:document.getElementById('tr-gtm').value,pixel:document.getElementById('tr-px').value,head:document.getElementById('tr-head').value,body:document.getElementById('tr-body').value};},ts,'sp-err');
    };
    var rb=document.getElementById('rb-save');
    if(rb)rb.onclick=function(){save(function(doc){doc.robots=document.getElementById('rb-txt').value;},rb,'sp-err');};
  }
  function load(){
    box=document.getElementById('seobox');if(!box||loaded)return;
    api('seo').then(function(j){
      if(!j||!j.ok){box.innerHTML='<p class="err">مش قادر أقرا إعدادات السيو.</p>';return;}
      D=j.doc||{pages:{},redirects:{},track:{},robots:''};loaded=true;render();
    }).catch(function(){box.innerHTML='<p class="err">مش قادر أقرا إعدادات السيو.</p>';});
  }
  function boot(){var a=document.querySelector('.area[data-area="seo"]');if(a&&a.classList.contains('on'))load();}
  document.addEventListener('panel-area',function(e){
    if(e&&e.detail==='seo')setTimeout(boot,60);
  },false);
  if(document.readyState!=='loading')setTimeout(boot,500);else document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,500);});
})();`;

/* قسم النظام: صيانة + نسخة احتياطية + سجل التعديلات. */
export const OPS_JS = String.raw`(function(){
  var box=null,loaded=false,st={on:false,msg:''};
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function api(p,o){o=o||{};o.headers=o.headers||{};o.headers['x-inshield']='1';return fetch('/api/admin/'+p,o).then(function(r){if(r.status===401){location.replace('/admin');throw new Error('401');}return r.json();});}
  var INP='width:100%;min-height:46px;padding:11px;border:1px solid #d8d8d8;border-radius:10px;font:inherit;box-sizing:border-box';
  function when(iso){if(!iso)return '';var d=new Date(iso);if(isNaN(d.getTime()))return '';var p=function(n){return (n<10?'0':'')+n;};return d.getFullYear()+'/'+p(d.getMonth()+1)+'/'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());}
  function render(){
    if(!box)return;
    box.innerHTML=
      '<h3 style="margin:0 0 8px">وضع الصيانة</h3>'
      +'<p class="muted" style="margin:0 0 10px;font-size:13px">لما يكون شغال، الزوار بيشوفوا الرسالة اللي تحت. اللوحة والموقع الداخلي بيفضلوا شغالين عشان تقدر تطفي الوضع في أي وقت.</p>'
      +'<label style="display:flex;gap:10px;align-items:center;min-height:46px;font:inherit"><input id="mt-on" type="checkbox" '+(st.on?'checked':'')+' style="width:22px;height:22px"> الوضع شغال دلوقتي</label>'
      +'<div style="margin:10px 0"><textarea id="mt-msg" rows="3" placeholder="رسالة للزوار" style="'+INP+'">'+esc(st.msg||'')+'</textarea></div>'
      +'<button class="primary" type="button" id="mt-save">احفظ</button>'
      +'<p class="err" id="mt-err"></p>'
      +'<h3 style="margin:24px 0 8px">نسخة احتياطية</h3>'
      +'<p class="muted" style="margin:0 0 10px;font-size:13px">بتنزّل كل بيانات الموقع في ملف واحد: الكتالوج، الأقسام، النصوص، الطلبات، الضمان، إعدادات السيو. خد نسخة قبل أي تعديل كبير.</p>'
      +'<a class="ghost" href="/api/admin/backup" style="text-decoration:none;display:inline-flex;align-items:center;min-height:46px;padding:10px 16px;border-radius:10px">نزّل النسخة</a>'
      +'<h3 style="margin:24px 0 8px">سجل التعديلات</h3>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="ghost" type="button" id="au-reload">حدّث</button>'
      +'<a class="ghost" href="/api/admin/audit/export" style="text-decoration:none;display:inline-flex;align-items:center;padding:10px 14px;border-radius:8px">نزّل السجل (CSV)</a></div>'
      +'<div id="aulist"><p class="muted">…</p></div>';
    wire();
  }
  function wire(){
    var b=document.getElementById('mt-save');
    if(b)b.onclick=function(){
      b.disabled=true;
      api('maintenance',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({on:document.getElementById('mt-on').checked,msg:document.getElementById('mt-msg').value})}).then(function(j){
        b.disabled=false;
        if(j&&j.ok){st=j.state;render();}else{document.getElementById('mt-err').textContent='مش قادر أحفظ';}
      }).catch(function(){b.disabled=false;});
    };
    var r=document.getElementById('au-reload');
    if(r)r.onclick=loadAudit;
    loadAudit();
  }
  function loadAudit(){
    var l=document.getElementById('aulist');if(!l)return;
    api('audit').then(function(j){
      if(!j||!j.ok){l.innerHTML='<p class="err">مش قادر أقرا السجل.</p>';return;}
      var items=j.items||[];
      if(!items.length){l.innerHTML='<p class="muted">مفيش تعديلات مسجّلة لسه.</p>';return;}
      l.innerHTML=items.map(function(r){
        return '<div style="display:flex;gap:8px;justify-content:space-between;border-bottom:1px solid #eee;padding:8px 0;font-size:13px">'
          +'<span style="min-width:0"><b dir="ltr">'+esc(r.action)+'</b><div class="muted">'+esc(r.user||'—')+'</div></span>'
          +'<span class="muted" style="white-space:nowrap">'+esc(when(r.at))+'</span></div>';
      }).join('');
    }).catch(function(){l.innerHTML='<p class="err">مش قادر أقرا السجل.</p>';});
  }
  function load(){
    box=document.getElementById('sysbox');if(!box||loaded)return;
    api('maintenance').then(function(j){
      if(j&&j.ok&&j.state)st=j.state;
      loaded=true;render();
    }).catch(function(){box.innerHTML='<p class="err">مش قادر أقرا إعدادات النظام.</p>';});
  }
  function boot(){var a=document.querySelector('.area[data-area="system"]');if(a&&a.classList.contains('on'))load();}
  document.addEventListener('panel-area',function(e){
    if(e&&e.detail==='system')setTimeout(boot,60);
  },false);
  if(document.readyState!=='loading')setTimeout(boot,500);else document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,500);});
})();`;

/* الأرقام الأساسية: من عدّاد الموقع وسجل الطلبات. */
export const STATS_JS = String.raw`(function(){
  var box=null,loaded=false,days=7;
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function api(p){return fetch('/api/admin/'+p,{headers:{'x-inshield':'1'}}).then(function(r){if(r.status===401){location.replace('/admin');throw new Error('401');}return r.json();});}
  function big(n,label,note){return '<div style="flex:1 1 140px;min-width:140px;border:1px solid #e6e6e6;border-radius:14px;padding:14px">'
    +'<b style="display:block;font-size:28px;line-height:1.1">'+esc(n)+'</b>'
    +'<span style="display:block;margin-top:6px;font-size:13px;color:#555">'+esc(label)+'</span>'
    +(note?'<em style="display:block;margin-top:4px;font-size:11px;color:#8a8a8a;font-style:normal">'+esc(note)+'</em>':'')+'</div>';}
  function render(j){
    if(!box)return;
    var src=(j.today&&j.today.sources)||null;
    var srcHtml='';
    if(src){
      var LBL={google:'جوجل',facebook:'فيسبوك',ads:'إعلانات (لينك متوسّم)',whatsapp:'واتساب / مباشر'};
      srcHtml=['google','facebook','ads','whatsapp'].map(function(k){
        return '<div style="display:flex;justify-content:space-between;border-bottom:1px solid #eee;padding:7px 0;font-size:14px"><span>'+esc(LBL[k])+'</span><b>'+esc(src[k]||0)+'</b></div>';
      }).join('');
    }
    var ser=(j.series||[]).slice(-7).reverse().map(function(r){return '<div style="display:flex;justify-content:space-between;border-bottom:1px solid #f2f2f2;padding:6px 0;font-size:13px"><span dir="ltr">'+esc(r.day)+'</span><span>'+esc(r.opens)+' مشاهدة · '+esc(r.taps)+' واتساب</span></div>';}).join('');
    box.innerHTML='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">'
      +'<button class="primary" type="button" data-sd="7" style="min-height:42px">آخر ٧ أيام</button>'
      +'<button class="ghost" type="button" data-sd="30" style="min-height:42px">آخر ٣٠ يوم</button></div>'
      +'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">'
      +big(j.opens,'مشاهدة صفحة','فتحة صفحة عربية')
      +big(j.taps,'كليكة واتساب','ضغط على زرار واتساب')
      +big(j.orders,'طلب','منهم '+j.ordersNew+' جديد')
      +big(j.models,'موديل على الموقع','')
      +'</div>'
      +(srcHtml?'<h3 style="margin:6px 0 6px;font-size:15px">مصادر الزيارات النهاردة</h3>'+srcHtml:'')
      +(ser?'<h3 style="margin:16px 0 6px;font-size:15px">يوم بيوم</h3>'+ser:'')
      +'<p class="muted" style="margin-top:12px;font-size:12px">آخر نشر: '+esc((j.lastPublish||'').slice(0,16).replace('T',' ')||'—')+'</p>';
    [].forEach.call(box.querySelectorAll('[data-sd]'),function(b){b.onclick=function(){days=+b.getAttribute('data-sd');load(true);};});
  }
  function load(force){
    box=document.getElementById('stbox');if(!box)return;
    if(loaded&&!force)return;
    box.innerHTML='<p class="muted">بقرا…</p>';
    api('stats?days='+days).then(function(j){
      if(!j||!j.ok){box.innerHTML='<p class="err">مش قادر أقرا الأرقام دلوقتي.</p>';return;}
      loaded=true;render(j);
    }).catch(function(){box.innerHTML='<p class="err">مش قادر أقرا الأرقام دلوقتي.</p>';});
  }
  function boot(){var a=document.querySelector('.area[data-area="stats"]');if(a&&a.classList.contains('on'))load();}
  document.addEventListener('panel-area',function(e){
    if(e&&e.detail==='stats')setTimeout(boot,60);
  },false);
  if(document.readyState!=='loading')setTimeout(boot,500);else document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,500);});
})();`;

/* مخزون الرولات: كروت بسيطة على الموبايل، مفيش جداول. */
export const BOOKADMIN_JS = String.raw`(function(){
  var box=null,loaded=false,S={items:[]};
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function api(p,o){o=o||{};o.headers=o.headers||{};o.headers['x-inshield']='1';return fetch('/api/admin/'+p,o).then(function(r){if(r.status===401){location.replace('/admin');throw new Error('401');}return r.json();});}
  var INP='width:100%;min-height:44px;padding:10px;border:1px solid #d8d8d8;border-radius:10px;font:inherit;box-sizing:border-box';
  var TYPES=[['text','نص'],['tel','تليفون'],['number','رقم'],['select','قايمة اختيار'],['textarea','نص طويل'],['date','تاريخ']];
  function optsText(f){return (f.opts||[]).map(function(o){return o.en&&o.en!==o.ar?(o.ar+' | '+o.en):o.ar;}).join('\n');}
  function render(){
    if(!box)return;
    var h='<p class="muted" style="margin:0 0 10px">'+S.items.length+' حقل زيادة · '+S.items.filter(function(f){return f.on!==false;}).length+' شغّال على الموقع</p>';
    if(!S.items.length)h+='<p class="muted">مفيش حقول زيادة. الفورم شغّال بحقوله الأساسية.</p>';
    S.items.forEach(function(f,i){
      h+='<div style="border:1px solid '+(f.on===false?'#e6e6e6':'#8CC63E')+';border-radius:12px;padding:12px;margin-bottom:10px">'
        +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">'
        +'<b style="font-size:15px">'+esc(f.ar)+'</b><span class="muted" dir="ltr" style="font-size:12px">'+esc(f.key)+'</span>'
        +(f.req?'<span class="muted" style="font-size:12px">إجباري</span>':'')
        +'<span style="margin-inline-start:auto;display:flex;gap:6px">'
        +'<button class="ghost" type="button" data-up="'+i+'" style="min-height:38px;padding:4px 10px">↑</button>'
        +'<button class="ghost" type="button" data-down="'+i+'" style="min-height:38px;padding:4px 10px">↓</button>'
        +'<button type="button" data-del="'+i+'" style="background:none;border:0;color:#b00;font:inherit;font-size:13px;cursor:pointer">امسح</button>'
        +'</span></div>'
        +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'
        +'<input data-f="ar" data-i="'+i+'" value="'+esc(f.ar)+'" placeholder="الاسم بالعربي" style="'+INP+'">'
        +'<input data-f="en" data-i="'+i+'" value="'+esc(f.en)+'" placeholder="الاسم بالإنجليزي" dir="ltr" style="'+INP+'">'
        +'<input data-f="key" data-i="'+i+'" value="'+esc(f.key)+'" placeholder="key (english)" dir="ltr" style="'+INP+'">'
        +'<select data-f="type" data-i="'+i+'" style="'+INP+'">'+TYPES.map(function(t){return '<option value="'+t[0]+'"'+(f.type===t[0]?' selected':'')+'>'+t[1]+'</option>';}).join('')+'</select>'
        +'</div>'
        +(f.type==='select'?'<textarea data-f="opts" data-i="'+i+'" rows="3" placeholder="خيار في كل سطر: القاهرة | Cairo" style="'+INP+';margin-top:8px">'+esc(optsText(f))+'</textarea>':'')
        +'<div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:8px;font-size:14px">'
        +'<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-f="req" data-i="'+i+'"'+(f.req?' checked':'')+'> إجباري</label>'
        +'<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-f="on" data-i="'+i+'"'+(f.on!==false?' checked':'')+'> شغّال على الموقع</label>'
        +'</div></div>';
    });
    h+='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'
      +'<button class="primary" type="button" id="bf-save" style="min-height:46px">احفظ الحقول</button>'
      +'<button class="ghost" type="button" id="bf-add" style="min-height:46px">أضف حقل</button>'
      +'<a class="ghost" href="/book" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center;min-height:46px;padding:10px 14px;border-radius:10px">شوف الفورم</a>'
      +'</div><p class="err" id="bf-err"></p>';
    box.innerHTML=h;
    wire();
  }
  function collect(){
    return S.items.map(function(f){return f;});
  }
  function wire(){
    [].forEach.call(box.querySelectorAll('[data-f]'),function(el){
      var i=Number(el.getAttribute('data-i')),k=el.getAttribute('data-f');
      var set=function(){
        var v=el.type==='checkbox'?!!el.checked:el.value;
        if(k==='opts'){ S.items[i].opts=String(v||'').split('\n').map(function(x){return x.trim();}).filter(Boolean); }
        else S.items[i][k]=v;
        if(k==='type')render();
      };
      el.onchange=set;
      /* النص والـtextarea بيتحفظوا وانت بتكتب: من غير كده لو كتبت خيارات القايمة
         ودوست «احفظ» على طول من غير ما تخرج من الخانة، آخر كتابة بتضيع. */
      if(el.tagName==='TEXTAREA'||(el.tagName==='INPUT'&&el.type!=='checkbox'))el.oninput=set;
    });
    [].forEach.call(box.querySelectorAll('[data-up]'),function(b){b.onclick=function(){var i=Number(b.getAttribute('data-up'));if(i>0){var t=S.items[i];S.items[i]=S.items[i-1];S.items[i-1]=t;render();}};});
    [].forEach.call(box.querySelectorAll('[data-down]'),function(b){b.onclick=function(){var i=Number(b.getAttribute('data-down'));if(i<S.items.length-1){var t=S.items[i];S.items[i]=S.items[i+1];S.items[i+1]=t;render();}};});
    [].forEach.call(box.querySelectorAll('[data-del]'),function(b){b.onclick=function(){var i=Number(b.getAttribute('data-del'));if(!confirm('تمسح الحقل «'+S.items[i].ar+'»؟'))return;S.items.splice(i,1);render();};});
    var add=document.getElementById('bf-add');
    if(add)add.onclick=function(){
      var n=S.items.length+1;
      S.items.push({key:'field'+n,ar:'',en:'',type:'text',req:false,on:true,opts:[]});
      render();
    };
    var sv=document.getElementById('bf-save');
    if(sv)sv.onclick=function(){
      var err=document.getElementById('bf-err');err.textContent='';
      sv.disabled=true;
      api('bookfields/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:collect()})})
        .then(function(j){
          sv.disabled=false;
          if(j&&j.ok){S.items=j.items||[];render();var tt=document.getElementById('toast');if(tt){tt.innerHTML='<div>اتحفظت الحقول وشغالة على الموقع</div>';setTimeout(function(){tt.innerHTML='';},3200);}}
          else err.textContent=(j&&j.error)||'مش قادر أحفظ';
        })
        .catch(function(){sv.disabled=false;err.textContent='مش قادر أحفظ';});
    };
  }
  function load(){
    box=document.getElementById('bfbox');if(!box)return;
    api('bookfields').then(function(j){
      if(!j||!j.ok){box.innerHTML='<p class="err">مش قادر أقرا الحقول.</p>';return;}
      S.items=j.items||[];loaded=true;render();
    }).catch(function(){box.innerHTML='<p class="err">مش قادر أقرا الحقول.</p>';});
  }
  function boot(){var a=document.querySelector('.area[data-area="bookform"]');if(a&&a.classList.contains('on')&&!loaded)load();}
  document.addEventListener('panel-area',function(e){
    if(e&&e.detail==='bookform')setTimeout(boot,60);
  },false);
  if(document.readyState!=='loading')setTimeout(boot,500);else document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,500);});
})();

/* ---------- معاينة قبل النشر لكل الأجزاء ----------
   كل جزء عنده مسودة، والزرار ده بيعمل توكن مؤقت بيعرض المسودة لصاحب الموقع
   بس (الزوار مش بيشوفوها)، وبيفتحها في أوفرلاي التلات مقاسات. الحاجة
   اللي على السيرفر في worker/preview.js: بتلفّ التخزين وقت الطلب ده بس. */
(function(){
  /* كل الأجزاء بقى ليها شريط في أول شاشتها (admin-parts.js)، فمفيش داعي
     لزرار معاينة تاني مدفون تحت الفورم. الخريطة فاضية عن قصد. */
  var PVB={};
  Object.keys(PVB).forEach(function(area){
    var card=document.querySelector('.area[data-area="'+area+'"] section.card');
    if(!card||card.querySelector('[data-pv]'))return;
    var wrap=document.createElement('div');
    wrap.setAttribute('style','margin-top:12px;display:flex;gap:8px;flex-wrap:wrap');
    var b=document.createElement('button');
    b.type='button';b.className='ghost';b.setAttribute('data-pv',area);b.textContent='معاينة قبل النشر';
    b.addEventListener('click',async function(){
      b.disabled=true;
      var j;try{j=await api('preview/mint',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({part:PVB[area][0],path:PVB[area][1]})});}catch(e){j=null;}
      b.disabled=false;
      if(!j||!j.ok){toast((j&&j.error)||'المعاينة مش متاحة');return;}
      openPreview(j.url);
    });
    wrap.appendChild(b);
    card.appendChild(wrap);
  });
})();
`;

export const STOCK_JS = String.raw`(function(){
  var box=null,loaded=false,S={items:[],leftTotal:0,lowCount:0};
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function api(p,o){o=o||{};o.headers=o.headers||{};o.headers['x-inshield']='1';return fetch('/api/admin/'+p,o).then(function(r){if(r.status===401){location.replace('/admin');throw new Error('401');}return r.json();});}
  var INP='width:100%;min-height:46px;padding:11px;border:1px solid #d8d8d8;border-radius:10px;font:inherit;box-sizing:border-box';
  function render(){
    if(!box)return;
    var h='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">'
      +'<div style="flex:1 1 140px;border:1px solid #e6e6e6;border-radius:14px;padding:14px"><b style="font-size:26px">'+esc(S.leftTotal)+'</b><span style="display:block;font-size:13px;color:#555;margin-top:4px">متر متبقي في المخزن</span></div>'
      +'<div style="flex:1 1 140px;border:1px solid #e6e6e6;border-radius:14px;padding:14px"><b style="font-size:26px">'+esc(S.items.length)+'</b><span style="display:block;font-size:13px;color:#555;margin-top:4px">رول</span>'+(S.lowCount?'<em style="display:block;font-size:12px;color:#c8a24a;font-style:normal;margin-top:4px">'+S.lowCount+' رول قرب يخلص</em>':'')+'</div></div>'
      +'<button class="primary" type="button" id="rk-add" style="min-height:46px;margin-bottom:12px">أضف رول</button>';
    if(!S.items.length){h+='<p class="muted">مفيش رولات مسجلة لسه.</p>';}
    else{
      h+=S.items.map(function(r){
        return '<div style="border:1px solid '+(r.low?'#e2c88a':'#e6e6e6')+';border-radius:12px;padding:12px;margin-bottom:10px">'
          +'<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b dir="ltr">'+esc(r.code)+'</b><span class="muted" style="font-size:12px">'+esc(r.kind||'')+'</span></div>'
          +'<div style="margin-top:6px;font-size:14px">الباقي <b>'+esc(r.left)+' م</b> من '+esc(r.total)+' م · استُهلك '+esc(r.used)+' م'+(r.width?' · عرض '+esc(r.width)+' سم':'')+'</div>'
          +(r.note?'<p class="muted" style="margin:6px 0 0;font-size:13px">'+esc(r.note)+'</p>':'')
          +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center">'
          +'<input type="number" step="0.1" min="0" placeholder="متر" data-rm="'+esc(r.id)+'" style="'+INP+';max-width:110px">'
          +'<button class="ghost" type="button" data-ruse="'+esc(r.id)+'" style="min-height:44px">اخصم</button>'
          +'<button type="button" data-rdel="'+esc(r.id)+'" style="background:none;border:0;color:#b00;font:inherit;font-size:13px;cursor:pointer">امسح</button>'
          +'</div></div>';
      }).join('');
    }
    h+='<p style="margin-top:10px"><a class="ghost" href="/api/admin/rolls/export" style="text-decoration:none;display:inline-flex;align-items:center;min-height:44px;padding:10px 14px;border-radius:10px">نزّل الشيت (CSV)</a></p>';
    box.innerHTML=h;
    wire();
  }
  function addForm(){
    box.innerHTML='<div style="border:1px solid #8CC63E;border-radius:12px;padding:14px">'
      +'<h3 style="margin:0 0 10px">رول جديد</h3>'
      +'<div style="display:flex;flex-direction:column;gap:10px">'
      +'<input id="rk-code" placeholder="كود الرول (مثال: TPU-01)" style="'+INP+'">'
      +'<input id="rk-kind" placeholder="النوع (TPU شفاف / مات)" style="'+INP+'">'
      +'<input id="rk-width" type="number" placeholder="العرض سم" style="'+INP+'">'
      +'<input id="rk-total" type="number" step="0.1" placeholder="الطول بالمتر" style="'+INP+'">'
      +'<input id="rk-low" type="number" step="0.1" placeholder="تنبيه عند باقي (متر) — اختياري" style="'+INP+'">'
      +'<input id="rk-note" placeholder="ملاحظات (اختياري)" style="'+INP+'">'
      +'</div><div style="display:flex;gap:8px;margin-top:12px"><button class="primary" type="button" id="rk-save">احفظ</button><button class="ghost" type="button" id="rk-cancel">إلغاء</button></div>'
      +'<p class="err" id="rk-err"></p></div>';
    document.getElementById('rk-cancel').onclick=load;
    document.getElementById('rk-save').onclick=function(){
      var item={code:document.getElementById('rk-code').value,kind:document.getElementById('rk-kind').value,
        width:document.getElementById('rk-width').value,total:document.getElementById('rk-total').value,
        low:document.getElementById('rk-low').value,note:document.getElementById('rk-note').value};
      api('rolls/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:item})}).then(function(j){
        if(j&&j.ok)load();else document.getElementById('rk-err').textContent=(j&&j.error)||'مش قادر أحفظ';
      });
    };
  }
  function wire(){
    var a=document.getElementById('rk-add');if(a)a.onclick=addForm;
    [].forEach.call(box.querySelectorAll('[data-ruse]'),function(b){
      b.onclick=function(){
        var id=b.getAttribute('data-ruse');
        var inp=box.querySelector('[data-rm="'+id+'"]');
        var m=inp?inp.value:'';
        if(!m)return;
        api('rolls/use',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:id,meters:m})}).then(function(j){ if(j&&j.ok)load(); });
      };
    });
    [].forEach.call(box.querySelectorAll('[data-rdel]'),function(b){
      b.onclick=function(){
        if(!confirm('تمسح الرول؟'))return;
        api('rolls/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:b.getAttribute('data-rdel')})}).then(function(j){ if(j&&j.ok)load(); });
      };
    });
  }
  function load(){
    box=document.getElementById('stockbox');if(!box)return;
    api('rolls').then(function(j){
      if(!j||!j.ok){box.innerHTML='<p class="err">مش قادر أقرا المخزون.</p>';return;}
      S.items=j.items||[];S.leftTotal=j.leftTotal||0;S.lowCount=j.lowCount||0;loaded=true;render();
    }).catch(function(){box.innerHTML='<p class="err">مش قادر أقرا المخزون.</p>';});
  }
  function boot(){var a=document.querySelector('.area[data-area="stock"]');if(a&&a.classList.contains('on')&&!loaded)load();}
  document.addEventListener('panel-area',function(e){
    if(e&&e.detail==='stock')setTimeout(boot,60);
  },false);
  if(document.readyState!=='loading')setTimeout(boot,500);else document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,500);});
})();

/* ---------- بيانات الموقع ----------
   الأرقام والروابط كانت في الكود: أرقام في الوركر، وروابط ثابتة في الـHTML.
   الشاشة دي بتحفظهم في مسودة، والمعاينة بتفتح الموقع بالمسودة من غير ما
   الزوار يشوفوها، والنشر بيكتب على الموقع. */
var SD={j:null,logo:'',logoHead:''};
function sdGet(id){return document.getElementById(id);}
function sdRead(){return {
  whatsapp:(sdGet('sdwa')||{}).value||'',
  phoneIntl:(sdGet('sdtel')||{}).value||'',
  phoneDisplay:(sdGet('sddisp')||{}).value||'',
  facebook:(sdGet('sdfb')||{}).value||'',
  instagram:(sdGet('sdig')||{}).value||'',
  tiktok:(sdGet('sdtt')||{}).value||'',
  maps:(sdGet('sdmap')||{}).value||'',
  logo:SD.logo||'',
  logoHead:SD.logoHead||''
};}
function sdPaintLogo(url){
  var b=sdGet('sdlogo');if(!b)return;
  if(url){b.className='drop has';setDropHtml(b,'<img src="'+h(url)+'" alt=""><span>دوس تغيّر اللوجو</span>');}
  else{b.className='drop';setDropText(b,'ارفع صورة اللوجو (PNG شفاف أفضل)');}
}
function sdPaint(j){
  SD.j=j;
  var d=(j&&(j.draft||j.effective))||{};
  if(sdGet('sdwa'))sdGet('sdwa').value=d.whatsapp||'';
  if(sdGet('sdtel'))sdGet('sdtel').value=d.phoneIntl||'';
  if(sdGet('sddisp'))sdGet('sddisp').value=d.phoneDisplay||'';
  if(sdGet('sdfb'))sdGet('sdfb').value=d.facebook||'';
  if(sdGet('sdig'))sdGet('sdig').value=d.instagram||'';
  if(sdGet('sdtt'))sdGet('sdtt').value=d.tiktok||'';
  if(sdGet('sdmap'))sdGet('sdmap').value=d.maps||'';
  SD.logo=d.logo||'';SD.logoHead=d.logoHead||'';sdPaintLogo(SD.logo);
  var st=sdGet('sdst');
  if(st){
    var bits=[(j&&j.hasDraft)?'فيه مسودة مش منشورة':'مفيش مسودة'];
    if(j&&j.publishedAt){try{bits.push('آخر نشر: '+new Date(j.publishedAt).toLocaleString('ar-EG'));}catch(e){bits.push('منشور');}}
    else bits.push('لسه مفيش نشر من اللوحة — الموقع على الأرقام الأصلية');
    st.textContent=bits.join(' · ');
  }
  var e=sdGet('sderr');if(e)e.textContent='';
}
async function loadSiteData(){
  var j;try{j=await api('site-data');}catch(err){j=null;}
  if(!j||!j.ok){var e=sdGet('sderr');if(e)e.textContent=(j&&j.error)||'مش عارف أقرا بيانات الموقع';return;}
  sdPaint(j);
}
async function sdCall(path,body){
  var e=sdGet('sderr');if(e)e.textContent='';
  var j;try{j=await api(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{})});}catch(err){j=null;}
  if(!j||!j.ok){if(e)e.textContent=(j&&j.error)||'حصلت مشكلة، جرّب تاني';return null;}
  return j;
}
(function(){
  if(!sdGet('sdwa'))return;
  sdGet('sdsave').addEventListener('click',async function(){
    var b=this;b.disabled=true;
    var j=await sdCall('site-data/save',{data:sdRead()});
    b.disabled=false;
    if(!j)return;
    toast('اتحفظ في المسودة — اضغط «انشر على الموقع» عشان يبان');
    loadSiteData();
  });
  sdGet('sdprev').addEventListener('click',async function(){
    var b=this;b.disabled=true;
    var j=await sdCall('site-data/preview',{data:sdRead()});
    b.disabled=false;
    if(!j||!j.url)return;
    openPreview(j.url);
    toast('دي المسودة — الزوار مش بيشوفوها');
  });
  sdGet('sdpub').addEventListener('click',async function(){
    var b=this;b.disabled=true;
    var j=await sdCall('site-data/publish',{data:sdRead()});
    b.disabled=false;
    if(!j)return;
    toast('اتنشر على الموقع');
    var out=sdGet('sdpubout');
    if(out)out.innerHTML=pubOk(j,'بيانات الموقع','');
    loadSiteData();
  });
  sdGet('sdreset').addEventListener('click',async function(){
    if(!confirm('ترجّع المسودة للي منشور على الموقع؟'))return;
    var b=this;b.disabled=true;
    var j=await sdCall('site-data/reset',{});
    b.disabled=false;
    if(!j)return;
    toast('المسودة رجعت للمنشور');
    loadSiteData();
  });
  sdGet('sdlogo').addEventListener('click',function(){sdGet('sdlogofile').click();});
  sdGet('sdlogofile').addEventListener('change',async function(){
    var f=this.files&&this.files[0];if(!f)return;
    var box=sdGet('sdlogo');
    box.className='drop';setDropText(box,'بجهّز الصورة...');
    try{
      var blob=null;
      try{blob=await prep(f);}catch(e){blob=null;}
      var r=await fetch('/api/admin/upload?dest=banner',{method:'POST',headers:{'x-inshield':'1','content-type':(blob&&blob.type)||f.type||'image/png'},body:blob||f});
      var j=await r.json();
      if(!j||!j.ok){setDropText(box,(j&&j.error)||'الرفع فشل');return;}
      SD.logo=j.url||'';sdPaintLogo(SD.logo);
      toast('اللوجو اترفع — احفظ المسودة وانشر');
    }catch(err){setDropText(box,'حصلت مشكلة في الرفع');}
    this.value='';
  });
  /* تحميل الشاشة أول ما تتفتح من القايمة، وأول مرة اللوحة تفتح عليها */
  document.addEventListener('panel-area',function(e){
    if(e&&e.detail==='sitedata')setTimeout(loadSiteData,60);
  },false);
  var onArea=document.querySelector('.area[data-area="sitedata"].on');
  if(onArea)loadSiteData();
})();

/* ---------- معاينة قبل النشر بثلاث مقاسات ----------
   المعاينة بتفتح فوق اللوحة نفسها، بتلات مقاسات (أندرويد/آيفون/ديسكتوب)،
   عشان صاحب الموقع يشوف الشكل الحقيقي قبل ما يدوس «انشر». نفس المكوّن
   ده بيتنادى من أي جزء عنده معاينة، فمفيش نسخة تانية لكل شاشة. */
function openPreview(url){
  var old=document.getElementById('pvwrap');
  if(old&&old.parentNode)old.parentNode.removeChild(old);
  var devices=[
    {k:'android',label:'أندرويد',w:360,h:740},
    {k:'iphone',label:'آيفون',w:390,h:844},
    {k:'desktop',label:'ديسكتوب',w:1280,h:800}
  ];
  /* مقاس واحد كبير في المرة، والتنقّل بين التلاتة من فوق. التلاتة جنب بعض
     كانوا بيبقوا أصغر من إن حد يشوف فيهم حاجة، والمعاينة اللي مش بتتشافش
     مش معاينة. */
  var cur = window.innerWidth < 900 ? 1 : 2;
  var wrap=document.createElement('div');
  wrap.id='pvwrap';
  wrap.setAttribute('style','position:fixed;inset:0;z-index:9999;background:rgba(6,10,8,.94);display:flex;flex-direction:column;direction:rtl;font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif');
  var head='<div style="display:flex;align-items:center;gap:10px;padding:10px 14px;background:#0f1a14;color:#eaf3ee;border-bottom:1px solid #23392c;flex-wrap:wrap">'
    +'<b style="font-size:15px">معاينة قبل النشر</b>'
    +'<span style="opacity:.65;font-size:12px">دي المسودة — الزوار مش بيشوفوها</span>'
    +'<div id="pvdevs" style="display:flex;gap:6px;flex-wrap:wrap;margin-inline-start:12px"></div>'
    +'<a href="'+h(url)+'" target="_blank" rel="noopener" style="margin-inline-start:auto;color:#8fe3b0;text-decoration:none;font-size:13px">افتح في تاب جديد</a>'
    +'<button type="button" id="pvclose" style="background:#1d2c23;color:#eaf3ee;border:1px solid #2f4a3a;border-radius:10px;padding:6px 12px;cursor:pointer">قفل</button>'
    +'</div>';
  var body='<div id="pvstage" style="flex:1;display:flex;align-items:center;justify-content:center;padding:14px;overflow:auto">'
    +'<div id="pvframe" style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.45)">'
    +'<iframe id="pvif" src="'+h(url)+'" title="معاينة" style="border:0;display:block;transform-origin:top left" loading="eager"></iframe>'
    +'</div></div>';
  wrap.innerHTML=head+body;
  document.body.appendChild(wrap);
  var stage=document.getElementById('pvstage'), frame=document.getElementById('pvframe'), ifr=document.getElementById('pvif'), devs=document.getElementById('pvdevs');
  function apply(i){
    cur=i;
    var d=devices[i];
    var availW=Math.max(200,stage.clientWidth-28);
    var availH=Math.max(240,stage.clientHeight-28);
    var sc=Math.min(1,availW/d.w,availH/d.h);
    ifr.style.width=d.w+'px';ifr.style.height=d.h+'px';
    ifr.style.transform='scale('+sc+')';
    frame.style.width=Math.round(d.w*sc)+'px';
    frame.style.height=Math.round(d.h*sc)+'px';
    [].forEach.call(devs.children,function(b,k){
      b.style.background=(k===i?'#8CC63E':'transparent');
      b.style.color=(k===i?'#04120b':'#cfe3d7');
      b.style.borderColor=(k===i?'#8CC63E':'#2f4a3a');
      b.style.fontWeight=(k===i?'700':'400');
    });
  }
  devices.forEach(function(d,i){
    var b=document.createElement('button');
    b.type='button';b.textContent=d.label+' · '+d.w+'px';
    b.setAttribute('style','font:inherit;font-size:12.5px;padding:6px 12px;border-radius:999px;border:1px solid #2f4a3a;background:transparent;color:#cfe3d7;cursor:pointer');
    b.addEventListener('click',function(){apply(i);});
    devs.appendChild(b);
  });
  apply(cur);
  window.addEventListener('resize',function(){apply(cur);});
  document.getElementById('pvclose').addEventListener('click',function(){if(wrap.parentNode)wrap.parentNode.removeChild(wrap);});
  document.addEventListener('keydown',function esc(e){if(e.key==='Escape'){if(wrap.parentNode)wrap.parentNode.removeChild(wrap);document.removeEventListener('keydown',esc);}});
}
`;

/* ---------- أجزاء الموقع: مسودة ← معاينة ← نشر ----------
   كل جزء على الموقع في صف واحد: حالته (فيه مسودة مش منشورة ولا لأ)، معاينة
   بتلات مقاسات للجزء ده، ونشر بيطلّع المسودة على الموقع. والشريط ده محطوط
   كمان في شاشة كل جزء، عشان اللي بيعدّل ما يدوّرش على الزرار في مكان تاني. */
export const PARTS_JS = String.raw`(function(){
  var PARTS=[
    {id:'slides',label:'السلايدر',area:'slides',path:'/',pub:'slides/publish'},
    {id:'faq',label:'الأسئلة الشائعة',area:'faq',path:'/#faq',pub:'faq/publish'},
    {id:'gallery',label:'سابقة الأعمال',area:'gallery',path:'/work',pub:'gallery/publish'},
    {id:'brands',label:'الماركات',area:'brands',path:'/brands',pub:'brands/publish'},
    {id:'reviews',label:'آراء العملاء',area:'reviews',path:'/#reviews',pub:'reviews/publish'},
    {id:'featured',label:'الأكثر مبيعاً والكهربا',area:'featured',path:'/electric',pub:'featured/publish'},
    {id:'theme',label:'ألوان الموقع',area:'theme',path:'/',pub:'theme/publish'},
    {id:'fonts',label:'الخطوط',area:'fonts',path:'/',pub:'fonts/publish'},
    {id:'texts',label:'نصوص الموقع',area:'texts',path:'/',pub:'texts/publish'},
    {id:'sitedata',label:'بيانات الموقع',area:'sitedata',path:'/',pub:'site-data/publish'},
    {id:'sections',label:'الأقسام',area:'settings',path:'/',pub:'sections/publish'},
    {id:'banners',label:'البانرات',area:'banners',path:'/',pub:'banners/publish'},
    {id:'beforeafter',label:'قبل/بعد',area:'beforeafter',path:'/material',pub:'beforeafter/publish'},
    {id:'screens',label:'قسم الشاشات والعدادات',area:'screens',path:'/screens',pub:'screens/publish'},
    {id:'seo',label:'السيو (عناوين وأوصاف الصفحات)',area:'seo',path:'/',pub:'seo/publish'},
    {id:'cars',label:'الكتالوج والموديلات',area:'cars',path:'/models',pub:''},
    {id:'shipping',label:'محافظات الشحن',area:'shipping',path:'/book',pub:'shipping/publish'},
    {id:'install',label:'مناطق التركيب عند البيت',area:'install',path:'/book',pub:'install/publish'},
    {id:'chrome',label:'القائمة وروابط الفوتر',area:'chrome',path:'/',pub:'chrome/publish'},
    {id:'notlisted',label:'فورم «العربية مش موجودة»',area:'notlisted',path:'/search',pub:'notlisted/publish'},
    {id:'popup',label:'بوب أب الخصم',area:'popup',path:'/',pub:'popup/publish'},
    {id:'occasions',label:'الزينة — المناسبات',area:'occasions',path:'/',pub:'occasions/publish'}
  ];
  var byId={};
  PARTS.forEach(function(x){byId[x.id]=x;});
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function api(p,o){o=o||{};o.headers=o.headers||{};o.headers['x-inshield']='1';return fetch('/api/admin/'+p,o).then(function(r){if(r.status===401){location.replace('/admin');throw new Error('401');}return r.json();});}
  function jpost(p,body){return api(p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{})});}
  function preview(part,path,btn){
    if(btn)btn.disabled=true;
    return jpost('preview/mint',{part:part,path:path}).then(function(j){
      if(btn)btn.disabled=false;
      if(!j||!j.ok){alert((j&&j.error)||'المعاينة مش متاحة دلوقتي');return;}
      openPreview(j.url);
    }).catch(function(){if(btn)btn.disabled=false;alert('المعاينة مش متاحة دلوقتي');});
  }
  function go(area){
    if(window.showArea)showArea(area);
    var b=document.querySelector('#anav [data-go="'+area+'"]');
    if(b){b.classList.add('on');}
    /* الشاشة اللي بتتفتح من صف في الفهرس لازم يبقى معاها زرار «الرئيسية»،
       وإلا الزائر بيفضل واقف في شاشة ما يعرفش يرجع منها. */
    var rb=document.getElementById('rooms'); if(rb)rb.hidden=true;
    var hb=document.getElementById('homebar'); if(hb)hb.hidden=false;
    if(window.panelAfterShow)window.panelAfterShow(area);
    window.scrollTo(0,0);
  }

  /* اللي بيحصل بعد ما شاشة تتفتح: تحميل بياناتها وتهيئة الكروت. بيتنادى من
     كروت الرئيسية ومن أزرار الأقسام الاتنين. */
  window.panelAfterShow=function(g){
    if(g==='index')setTimeout(function(){hubCard();loadHub();},60);
    if(g==='seo')setTimeout(function(){serpCard();paintSerp();},120);
    if(g==='prices'&&window.loadPrices)setTimeout(window.loadPrices,80);
    if(g==='zina')setTimeout(zina,80);
    if(g==='shipping'&&window.shipInit)setTimeout(window.shipInit,80);
    if(g==='install'&&window.fitInit)setTimeout(window.fitInit,80);
    if(g==='chrome'&&window.chromeInit)setTimeout(window.chromeInit,80);
    if(g==='notlisted'&&window.nlInit)setTimeout(window.nlInit,80);
    if(g==='popup'&&window.popInit)setTimeout(window.popInit,80);
    if(g==='occasions'&&window.occInit)setTimeout(window.occInit,80);
    setTimeout(simplify,150);
  };
  /* ---------- الجداول على الموبايل ----------
   محمود بيشتغل من التليفون، فأي جدول في البانل بيتحوّل كروت على الشاشات
   الضيقة: كل صف كارت، وكل خانة جنبها اسم عمودها (بيتاخد من رأس الجدول نفسه).
   مفيش عمود بيتقص، ومفيش سكرول أفقي مستخبي. */
(function(){
  function label(root){
    var tables=(root||document).querySelectorAll('.tbox table');
    [].forEach.call(tables,function(t){
      if(t.getAttribute('data-mc')==='1')return;
      var heads=[].map.call(t.querySelectorAll('thead th'),function(th){return (th.textContent||'').trim();});
      if(!heads.length)return;
      t.setAttribute('data-mc','1');t.classList.add('mcards');
      [].forEach.call(t.querySelectorAll('tbody tr'),function(tr){
        [].forEach.call(tr.children,function(td,i){
          if(td.tagName==='TD'&&!td.getAttribute('data-l'))td.setAttribute('data-l',heads[i]||'');
        });
      });
    });
  }
  var tm=null;
  function later(){clearTimeout(tm);tm=setTimeout(function(){label(document);},120);}
  if(document.readyState!=='loading')later();else document.addEventListener('DOMContentLoaded',later);
  try{new MutationObserver(later).observe(document.documentElement,{childList:true,subtree:true});}catch(e){}
})();

/* ---------- شريط المسودة في شاشة الجزء ---------- */
  /* شريط واحد في أول كل شاشة: الحالة، معاينة، انشر، امسح المسودة.
     قبل كده كان في ٣ شاشات بس، والزرار كان مدفون تحت الفورم في الباقي. */
  var BARS=[['slides','slides','/'],['faq','faq','/#faq'],['gallery','gallery','/work'],['brands','brands','/brands'],
    ['reviews','reviews','/#reviews'],['featured','featured','/electric'],
    ['texts','texts','/'],['sitedata','sitedata','/'],['settings','sections','/'],['banners','banners','/'],['beforeafter','beforeafter','/material'],['screens','screens','/screens'],['seo','seo','/'],['prices','prices','/models'],['shipping','shipping','/book'],['install','install','/book'],['chrome','chrome','/'],['notlisted','notlisted','/search'],['popup','popup','/'],['occasions','occasions','/']];
  BARS.forEach(function(b){
    var area=document.querySelector('.area[data-area="'+b[0]+'"]');
    if(!area)return;
    var card=area.querySelector('section.card');
    if(!card||card.querySelector('[data-partbar]'))return;
    var bar=document.createElement('div');
    bar.setAttribute('data-partbar',b[1]);
    bar.setAttribute('style','margin:0 0 14px;padding:10px 12px;border:1px solid #2c4636;border-radius:12px;background:#0e1a14;color:#eaf3ee;display:flex;gap:8px;align-items:center;flex-wrap:wrap');
    bar.innerHTML='<span data-st style="font-size:13px;color:#cfe3d7;flex:1 1 220px">بقرا…</span>'
      +'<button class="ghost" type="button" data-act="pv" style="min-height:40px">شوفها الأول</button>'
      +'<button class="primary" type="button" data-act="pub" style="min-height:44px;font-size:16px">انشر على الموقع</button>'
      +'<button type="button" data-act="drop" style="min-height:36px;background:none;border:0;color:#8aa79a;font-size:12px;text-decoration:underline;cursor:pointer">امسح المسودة</button>';
    card.insertBefore(bar,card.firstChild);
    var st=bar.querySelector('[data-st]');
    function paint(has){
      st.textContent=has?'فيه تعديل محفوظ لسه ما نزلش على الموقع — دوس «انشر على الموقع»':'الموقع ماشي على آخر نسخة — مفيش حاجة مستنية';
      st.style.color=has?'#ffd479':'#8fe3b0';
    }
    function refresh(){
      api(b[1]).then(function(j){
        if(!j||!j.ok){st.textContent=(j&&j.error)||'مش قادر أقرا حالة الجزء';st.style.color='#b00';return;}
        paint(!!j.hasDraft);
      }).catch(function(){st.textContent='مش قادر أقرا حالة الجزء';});
    }
    bar.querySelector('[data-act="pv"]').addEventListener('click',function(){preview(b[1],b[2],this);});
    bar.querySelector('[data-act="pub"]').addEventListener('click',function(){
      var btn=this;btn.disabled=true;
      jpost(b[1]+'/publish',{}).then(function(j){
        btn.disabled=false;
        if(!j||!j.ok){st.textContent=(j&&j.error)||'النشر مش عارف يتم';st.style.color='#b00';return;}
        paint(false);
        st.textContent='اتنشر على الموقع ✓';
        st.style.color='#8fe3b0';
        if(window.toast)toast('اتنشر على الموقع');
        loadHub();
      }).catch(function(){btn.disabled=false;st.textContent='النشر مش عارف يتم';st.style.color='#b00';});
    });
    bar.querySelector('[data-act="drop"]').addEventListener('click',function(){
      if(!confirm('تمسح المسودة وترجع للنسخة المنشورة؟'))return;
      var btn=this;btn.disabled=true;
      jpost(b[1]+'/discard',{}).then(function(j){
        btn.disabled=false;
        paint(false);
        if(j&&j.ok){st.textContent='المسودة اتمسحت — رجعنا للمنشور';st.style.color='#cfe3d7';loadHub();}
      }).catch(function(){btn.disabled=false;});
    });
    refresh();
  });

  /* ---------- شاشة أجزاء الموقع في الفهرس ---------- */
  function chip(has){
    return has
      ? '<span style="display:inline-block;padding:3px 9px;border-radius:999px;background:#fff3d1;color:#8a5b00;font-size:12px">فيه مسودة</span>'
      : '<span style="display:inline-block;padding:3px 9px;border-radius:999px;background:#e7f6ec;color:#1f7a3d;font-size:12px">منشور</span>';
  }
  function hubCard(){
    var area=document.querySelector('.area[data-area="index"]');
    if(!area||document.getElementById('partshub'))return;
    var card=document.createElement('section');
    card.className='card';card.id='partshub';card.setAttribute('data-perm','*');
    card.innerHTML='<h2>أجزاء الموقع: مسودة ← معاينة ← نشر</h2>'
      +'<p class="muted" style="margin:0 0 12px">كل جزء لوحده. اللي بتعدّله بيتحفظ في مسودة والموقع بيفضل زي ما هو. «معاينة» بتوريك المسودة بتلات مقاسات (أندرويد، آيفون، ديسكتوب) وانت بس اللي بتشوفها. «نشر» بيطلّع المسودة على الموقع.</p>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 12px">'
      +'<button class="primary" type="button" id="pvsite" style="min-height:44px">معاينة الموقع كله بالمسودات</button>'
      +'<span class="muted" style="font-size:12.5px">بيفتح الرئيسية بتلات مقاسات وكل المسودات اللي لسه ما اتنشرتش ظاهرة فيها</span></div>'
      +'<div class="tbox" style="max-height:none"><table><thead><tr><th>الجزء</th><th>الحالة</th><th>معاينة</th><th>نشر</th><th>تعديل</th></tr></thead><tbody id="ptb"><tr><td colspan="5" class="muted">بقرا…</td></tr></tbody></table></div>'
      +'<p class="muted" id="ptnote" style="margin:10px 0 0">—</p>';
    area.insertBefore(card,area.firstChild);
    card.querySelector('#pvsite').addEventListener('click',function(){preview('all','/',this);});
    loadHub();
  }
  function loadHub(){
    var tb=document.getElementById('ptb');
    if(!tb)return;
    api('parts').then(function(j){
      if(!j||!j.ok){tb.innerHTML='<tr><td colspan="5" class="muted">مش قادر أقرا حالة الأجزاء.</td></tr>';return;}
      var rows=j.parts||[];
      var pending=rows.filter(function(r){return r.hasDraft;}).length;
      tb.innerHTML=rows.map(function(r){
        return '<tr>'
          +'<td>'+esc(r.label)+'</td>'
          +'<td>'+chip(r.hasDraft)+'</td>'
          +'<td><button class="ghost" type="button" data-hpv="'+esc(r.id)+'" style="min-height:36px;padding:5px 10px;font-size:12.5px">معاينة</button></td>'
          +'<td>'+(r.pub?'<button class="primary" type="button" data-hpub="'+esc(r.id)+'" style="min-height:36px;padding:5px 10px;font-size:12.5px"'+(!r.hasDraft?' disabled':'')+'>نشر</button>':'<span class="muted" style="font-size:12.5px">من شاشته</span>')+'</td>'
          +'<td><button class="ghost" type="button" data-hgo="'+esc(r.area)+'" style="min-height:36px;padding:5px 10px;font-size:12.5px">افتح</button></td>'
          +'</tr>';
      }).join('');
      var note=document.getElementById('ptnote');
      if(note)note.textContent=pending?('فيه '+pending+' جزء عليه مسودة مستنية النشر.'):'مفيش حاجة مستنية النشر — كل الأجزاء اللي على الموقع هي اللي في اللوحة.';
      [].forEach.call(tb.querySelectorAll('[data-hpv]'),function(b){
        b.addEventListener('click',function(){var r=byId[b.getAttribute('data-hpv')];if(r)preview(r.id,r.path,b);});
      });
      [].forEach.call(tb.querySelectorAll('[data-hpub]'),function(b){
        b.addEventListener('click',function(){
          var r=byId[b.getAttribute('data-hpub')];if(!r)return;
          b.disabled=true;
          jpost(r.pub,{}).then(function(x){
            if(!x||!x.ok){b.disabled=false;alert((x&&x.error)||'النشر مش عارف يتم');return;}
            if(window.toast)toast('اتنشر: '+r.label);
            loadHub();
          }).catch(function(){b.disabled=false;alert('النشر مش عارف يتم');});
        });
      });
      [].forEach.call(tb.querySelectorAll('[data-hgo]'),function(b){
        b.addEventListener('click',function(){go(b.getAttribute('data-hgo'));});
      });
    }).catch(function(){tb.innerHTML='<tr><td colspan="5" class="muted">مش قادر أقرا حالة الأجزاء.</td></tr>';});
  }

  /* ---------- السيو: شكل النتيجة في جوجل ---------- */
  function serpCard(){
    var area=document.querySelector('.area[data-area="seo"]');
    if(!area||document.getElementById('serpcard'))return;
    var card=document.createElement('section');
    card.className='card';card.id='serpcard';
    card.innerHTML='<h2>شكل الصفحة في نتيجة جوجل</h2>'
      +'<p class="muted" style="margin:0 0 10px">ده شكل النتيجة اللي بتكتبها فوق زي ما بتظهر في البحث — بيتحدّث وانت بتكتب، وده اللي بيتنشر.</p>'
      +'<div id="serpbox" dir="ltr" style="font-family:Arial,sans-serif;border:1px solid #e6e6e6;border-radius:12px;padding:14px;max-width:640px;background:#fff"></div>';
    area.appendChild(card);
    paintSerp();
  }
  function paintSerp(){
    var box=document.getElementById('serpbox');
    if(!box)return;
    function val(id){var el=document.getElementById(id);return el?String(el.value||''):'';}
    var path=val('sp-path')||'/';
    var title=val('sp-title')||'InShield — حماية داخلية للعربيات';
    var desc=val('sp-desc')||'كيتات حماية داخلية بالقص الإلكتروني لكل موديل، شحن لكل المحافظات، وتركيب عند البيت.';
    box.innerHTML='<div style="font-size:13px;color:#202124;margin-bottom:2px">inshieldprotection.com<span style="color:#5f6368">'+esc(path)+'</span></div>'
      +'<div style="font-size:19px;color:#1a0dab;line-height:1.3;margin-bottom:3px">'+esc(title.slice(0,70))+'</div>'
      +'<div style="font-size:14px;color:#4d5156;line-height:1.5">'+esc(desc.slice(0,200))+'</div>';
  }

  /* ---------- تبسيط الشاشات ----------
     كل شاشة بتفتح على الكارت الأول بس. الباقي بيفضل موجود بالكامل، بس مطوي
     تحت عنوانه — دوسة واحدة بتفتحه. مفيش أي خانة اتشالت، الشكل بس بقى أهدى. */
  function simplify(){
    /* الأرقام التلاتة الكبيرة كانت فوق كل شاشة. مكانها الفهرس، مش فوق كل
       خانة بتعدّلها. */
    foldForms();
    var st=document.querySelector('.stats');
    if(st){var onIndex=document.querySelector('.area[data-area="index"].on');st.style.display=onIndex?'':'none';}
    /* الجملة دي كانت متكررة في كل كارت تقريبًا. بتتقال مرة واحدة في الفهرس. */
    [].forEach.call(document.querySelectorAll('.area p.muted'), function(p){
      if(p.textContent.indexOf('دقيقتين')>-1 && !p.closest('[data-keep-hint]')) p.remove();
    });
    [].forEach.call(document.querySelectorAll('.area'), function(area){
      if(area.querySelector('details[data-fold]'))return;
      var cards=[].slice.call(area.children).filter(function(el){
        return el.tagName==='SECTION' && el.classList.contains('card');
      });
      cards.slice(1).forEach(function(c){
        var h2=c.querySelector('h2');
        if(!h2){return;}
        var title=h2.textContent.replace(/\s+/g,' ').trim();
        var d=document.createElement('details');
        d.setAttribute('data-fold','1');
        d.setAttribute('style','margin-top:10px;border:1px solid var(--line);border-radius:12px;background:var(--panel)');
        if(c.hidden)d.hidden=true;
        var sm=document.createElement('summary');
        sm.innerHTML='<span style="color:#8CC63E;margin-inline-end:8px">▸</span>'+esc(title);
        sm.setAttribute('style','cursor:pointer;font-weight:700;font-size:15px;color:#fff;padding:12px 14px;list-style:none');
        h2.style.display='none';
        c.parentNode.insertBefore(d,c);
        c.setAttribute('style','border:0;background:transparent;margin:0;padding:4px 14px 14px');
        d.appendChild(sm);d.appendChild(c);
      });
    });
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-goto]'):null;
    if(b&&window.showArea)window.showArea(b.getAttribute('data-goto'));
  },false);
  /* ---------- الزينة ----------
     شاشة واحدة لكل حاجة شكل الموقع. كروت الألوان والخطوط بتتنقل جوّاها زي ما
     هي (نفس العناصر ونفس الأزرار، مفيش خانة اتشالت)، والشاشتين القديمين بيفضلوا
     فاضيين فبيختفوا من القايمة لوحدهم. */
  /* شكل الموقع: مسافات واستدارة وحجم وظل. الحفظ في المسودة بس، والنشر من
     شريط الزينة اللي فوق مع الألوان والخطوط. */
  function shapeInit(){
    var form=document.getElementById('shpform');
    if(!form||form.getAttribute('data-ready')==='1')return;
    form.setAttribute('data-ready','1');
    var st=document.getElementById('shpst');
    function val(id){var v=document.getElementById(id).value.trim();return v===''?null:Number(v);}
    /* تسع صفوف أحجام: كل صف ليه خانة للكمبيوتر وخانة للموبايل. */
    var SIZES=['أصغر نص','نص صغير','النص العادي','نص أكبر','عنوان صغير','عنوان','عنوان كبير','عنوان أكبر','أكبر عنوان'];
    var sizesBox=document.getElementById('shpsizes');
    if(sizesBox&&!sizesBox.getAttribute('data-done')){
      sizesBox.setAttribute('data-done','1');
      var html='';
      SIZES.forEach(function(name,idx){
        var i=idx+1;
        html+='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px">'
          +'<span style="flex:1 1 130px;font-size:13px">'+esc(name)+'</span>'
          +'<input id="shpt'+i+'" type="number" min="8" max="48" step="1" dir="ltr" placeholder="كمبيوتر" style="flex:0 1 110px" aria-label="'+esc(name)+' — كمبيوتر">'
          +'<input id="shpm'+i+'" type="number" min="8" max="48" step="1" dir="ltr" placeholder="موبايل" style="flex:0 1 110px" aria-label="'+esc(name)+' — موبايل">'
          +'</div>';
      });
      sizesBox.innerHTML=html;
    }
    function sizeVal(id){var v=document.getElementById(id).value.trim();return v===''?null:Number(v);}
    function paint(x){
      x=x||{};
      document.getElementById('shpgap').value=(x.secGap===null||x.secGap===undefined)?'':x.secGap;
      document.getElementById('shprad').value=(x.cardRadius===null||x.cardRadius===undefined)?'':x.cardRadius;
      document.getElementById('shppad').value=(x.cardPad===null||x.cardPad===undefined)?'':x.cardPad;
      document.getElementById('shpshad').value=x.shadow||'auto';
      for(var i=1;i<=9;i++){
        var d=document.getElementById('shpt'+i), m=document.getElementById('shpm'+i);
        if(d)d.value=(x['t'+i]===null||x['t'+i]===undefined)?'':x['t'+i];
        if(m)m.value=(x['m'+i]===null||x['m'+i]===undefined)?'':x['m'+i];
      }
    }
    api('shape').then(function(r){
      if(!r||!r.ok){if(st)st.textContent='مش قادر أقرا شكل الموقع';return;}
      paint(r.hasDraft&&r.draft?r.draft:r.published);
      if(st){st.textContent=r.hasDraft?'فيه شكل محفوظ في المسودة — الموقع لسه على القديم':'زي ما هو، مفيش تغيير';st.style.color=r.hasDraft?'#ffd479':'#8fe3b0';}
    }).catch(function(){if(st)st.textContent='مش قادر أقرا شكل الموقع';});
    document.getElementById('shpsave').addEventListener('click',function(){
      var b=this;b.disabled=true;
      var body={secGap:val('shpgap'),cardRadius:val('shprad'),cardPad:val('shppad'),shadow:document.getElementById('shpshad').value};
      for(var i=1;i<=9;i++){body['t'+i]=sizeVal('shpt'+i);body['m'+i]=sizeVal('shpm'+i);}
      jpost('shape/save',body).then(function(r){
        b.disabled=false;
        if(!r||!r.ok){if(st){st.textContent=(r&&r.error)||'الحفظ مش عارف يتم';st.style.color='#b00';}return;}
        paint(r.shape);
        if(st){st.textContent='اتحفظ في المسودة — شوفه في المعاينة قبل النشر';st.style.color='#ffd479';}
        if(window.toast)toast('الشكل اتحفظ في المسودة');
      }).catch(function(){b.disabled=false;if(st){st.textContent='الحفظ مش عارف يتم';st.style.color='#b00';}});
    });
    document.getElementById('shpreset').addEventListener('click',function(){
      var b=this;b.disabled=true;
      jpost('shape/discard',{}).then(function(){
        b.disabled=false;paint(null);
        if(st){st.textContent='رجعنا زي ما هو — مفيش تغيير';st.style.color='#8fe3b0';}
      }).catch(function(){b.disabled=false;});
    });
  }
  /* الزينة: مناسبات — اسم وتواريخ وشكل زينة. */
  window.occInit=function(){
    var box=document.getElementById('occrows');
    if(!box||box.getAttribute('data-done')==='1')return;
    box.setAttribute('data-done','1');
    var st=document.getElementById('occst');
    var OVER=[['none','مفيش نقش'],['light','نقش خفيف'],['medium','نقش متوسط'],['strong','نقش واضح']];
    var FRAME=[['none','مفيش إطار'],['corners','أركان مزينة'],['border','إطار حوالين الشاشة']];
    function opts(list,val){return list.map(function(x){return '<option value="'+x[0]+'"'+(val===x[0]?' selected':'')+'>'+x[1]+'</option>';}).join('');}
    function row(it){
      it=it||{};
      var d=document.createElement('div');
      d.setAttribute('style','border:1px solid #2c4636;border-radius:12px;padding:12px;margin-bottom:10px');
      d.innerHTML='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">'
        +'<input type="text" value="'+esc(it.name||'')+'" maxlength="40" placeholder="اسم المناسبة" style="flex:1 1 180px;min-width:0;box-sizing:border-box" aria-label="اسم المناسبة">'
        +'<label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" class="occ-on" style="width:auto"'+(it.on!==false?' checked':'')+'> شغالة</label>'
        +'<button class="ghost" type="button" data-omv="del" style="min-height:36px">حذف</button>'
        +'</div>'
        +'<div style="display:flex;gap:8px;flex-wrap:wrap">'
        +'<div style="flex:1 1 130px;min-width:0"><label style="font-size:12px">من يوم</label><input type="date" class="occ-from" value="'+esc(it.from||'')+'" style="width:100%;min-width:0;box-sizing:border-box"></div>'
        +'<div style="flex:1 1 130px;min-width:0"><label style="font-size:12px">لآخر يوم</label><input type="date" class="occ-to" value="'+esc(it.to||'')+'" style="width:100%;min-width:0;box-sizing:border-box"></div>'
        +'<div style="flex:1 1 130px;min-width:0"><label style="font-size:12px">النقش</label><select class="occ-over" style="width:100%;min-width:0;box-sizing:border-box">'+opts(OVER,it.deco&&it.deco.overlay)+'</select></div>'
        +'<div style="flex:1 1 130px;min-width:0"><label style="font-size:12px">الإطار</label><select class="occ-frame" style="width:100%;min-width:0;box-sizing:border-box">'+opts(FRAME,it.deco&&it.deco.frame)+'</select></div>'
        +'<div style="flex:0 1 110px;min-width:0"><label style="font-size:12px">لون المناسبة</label><input type="color" class="occ-color" value="'+esc((it.deco&&it.deco.color)||'#2fb45a')+'" style="width:100%;min-width:0;height:38px;box-sizing:border-box"></div>'
        +'</div>'
        +'<p class="muted" style="margin:8px 0 0;font-size:12px">النقش والإطار بيغطوا الصفحة من غير ما يمنعوا أي كليك، وشفافيتهم محدودة عشان الكلام يفضل مقروء.</p>';
      d.setAttribute('data-id', it.id||'');
      return d;
    }
    function fill(doc){
      box.innerHTML='';
      ((doc&&doc.items)||[]).forEach(function(it){box.appendChild(row(it));});
    }
    function collect(){
      return {items:[].slice.call(box.children).map(function(r){
        return {
          id:r.getAttribute('data-id')||'',
          name:r.querySelector('input[type="text"]').value.trim(),
          on:r.querySelector('.occ-on').checked,
          from:r.querySelector('.occ-from').value,
          to:r.querySelector('.occ-to').value,
          deco:{overlay:r.querySelector('.occ-over').value,frame:r.querySelector('.occ-frame').value,color:r.querySelector('.occ-color').value}
        };
      }).filter(function(x){return x.name&&x.from;})};
    }
    box.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('[data-omv]'):null;if(!b)return;
      var r=b.closest('div[data-id], div');var card=b.closest('div[style*="border"]');
      if(card&&card.parentNode)card.parentNode.removeChild(card);
    });
    document.getElementById('occadd').addEventListener('click',function(){box.appendChild(row({}));});
    document.getElementById('occsave').addEventListener('click',function(){
      var b=this;b.disabled=true;
      jpost('occasions/save',collect()).then(function(r){
        b.disabled=false;
        if(!r||!r.ok){if(st){st.textContent=(r&&r.error)||'الحفظ مش عارف يتم';st.style.color='#b00';}return;}
        fill(r.doc);
        if(st){st.textContent='اتحفظ في المسودة — شوفه في المعاينة قبل النشر';st.style.color='#ffd479';}
      }).catch(function(){b.disabled=false;if(st){st.textContent='الحفظ مش عارف يتم';st.style.color='#b00';}});
    });
    api('occasions').then(function(r){
      if(!r||!r.ok){if(st)st.textContent='مش قادر أقرا المناسبات';return;}
      fill((r.hasDraft&&r.draft)?r.draft:r.published);
      if(st){
        var msg=r.hasDraft?'فيه مسودة لسه مش منشورة':(r.active?'فيه مناسبة شغالة النهاردة على الموقع':'مفيش مناسبة شغالة النهاردة');
        st.textContent=msg;st.style.color=r.hasDraft?'#ffd479':'#8fe3b0';
      }
    }).catch(function(){if(st)st.textContent='مش قادر أقرا المناسبات';});
  };
  /* بوب أب الخصم. */
  window.popInit=function(){
    var form=document.getElementById('popsave');
    if(!form||form.getAttribute('data-ready')==='1')return;
    form.setAttribute('data-ready','1');
    var st=document.getElementById('popst');
    function paint(d){
      d=d||{};
      document.getElementById('popon').checked=!!d.on;
      document.getElementById('poptitle').value=d.title||'';
      document.getElementById('poptext').value=d.text||'';
      document.getElementById('popcode').value=d.code||'';
      document.getElementById('popdelay').value=(d.delay===undefined||d.delay===null)?6:d.delay;
      document.getElementById('poppages').value=d.pages||'all';
    }
    document.getElementById('popsave').addEventListener('click',function(){
      var b=this;b.disabled=true;
      var body={on:document.getElementById('popon').checked,title:document.getElementById('poptitle').value,text:document.getElementById('poptext').value,code:document.getElementById('popcode').value,delay:document.getElementById('popdelay').value,pages:document.getElementById('poppages').value};
      jpost('popup/save',body).then(function(r){
        b.disabled=false;
        if(!r||!r.ok){if(st){st.textContent=(r&&r.error)||'الحفظ مش عارف يتم';st.style.color='#b00';}return;}
        paint(r.doc);
        if(st){st.textContent='اتحفظ في المسودة — شوفه في المعاينة قبل النشر';st.style.color='#ffd479';}
      }).catch(function(){b.disabled=false;if(st){st.textContent='الحفظ مش عارف يتم';st.style.color='#b00';}});
    });
    api('popup').then(function(r){
      if(!r||!r.ok){if(st)st.textContent='مش قادر أقرا الإعدادات';return;}
      paint((r.hasDraft&&r.draft)?r.draft:r.published);
      if(st){st.textContent=r.hasDraft?'فيه مسودة لسه مش منشورة — الموقع على القديم':(r.published&&r.published.on?'شغّال على الموقع':'مقفول دلوقتي');st.style.color=r.hasDraft?'#ffd479':'#8fe3b0';}
    }).catch(function(){if(st)st.textContent='مش قادر أقرا الإعدادات';});
  };
  /* فورم «العربية مش موجودة»: عنوان وزرار وخانات. */
  window.nlInit=function(){
    var box=document.getElementById('nlrows');
    if(!box||box.getAttribute('data-done')==='1')return;
    box.setAttribute('data-done','1');
    var st=document.getElementById('nlst');
    var TYPES=[['text','كلام'],['tel','تليفون'],['number','رقم'],['email','إيميل']];
    function row(f){
      f=f||{};
      var d=document.createElement('div');
      d.setAttribute('style','display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap');
      var opts=TYPES.map(function(t){return '<option value="'+t[0]+'"'+(f.type===t[0]?' selected':'')+'>'+t[1]+'</option>';}).join('');
      d.innerHTML='<input type="text" value="'+esc(f.label||'')+'" maxlength="30" placeholder="اسم الخانة" style="flex:1 1 140px" aria-label="اسم الخانة">'
        +'<select style="flex:0 1 110px" aria-label="نوع الخانة">'+opts+'</select>'
        +'<label style="display:flex;gap:4px;align-items:center;font-size:12px"><input type="checkbox" style="width:auto"'+(f.required?' checked':'')+'> لازم</label>'
        +'<button class="ghost" type="button" data-nmv="up" style="min-height:36px" aria-label="فوق">▲</button>'
        +'<button class="ghost" type="button" data-nmv="down" style="min-height:36px" aria-label="تحت">▼</button>'
        +'<button class="ghost" type="button" data-nmv="del" style="min-height:36px">حذف</button>';
      return d;
    }
    function fill(doc){
      document.getElementById('nltitle').value=(doc&&doc.title)||'';
      document.getElementById('nlbtn').value=(doc&&doc.button)||'';
      box.innerHTML='';
      ((doc&&doc.fields)||[]).forEach(function(f){box.appendChild(row(f));});
    }
    function collect(){
      var rows=[].slice.call(box.children).map(function(r){
        var ins=r.querySelectorAll('input');
        var sel=r.querySelector('select');
        return {label:ins[0].value.trim(),type:sel.value,required:ins[1].checked};
      }).filter(function(x){return x.label;});
      return {title:document.getElementById('nltitle').value.trim(),button:document.getElementById('nlbtn').value.trim(),fields:rows};
    }
    box.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('[data-nmv]'):null;if(!b)return;
      var r=b.closest('div');var mv=b.getAttribute('data-nmv');
      if(mv==='del'){if(r.parentNode)r.parentNode.removeChild(r);return;}
      if(mv==='up'&&r.previousElementSibling)r.parentNode.insertBefore(r,r.previousElementSibling);
      if(mv==='down'&&r.nextElementSibling)r.parentNode.insertBefore(r.nextElementSibling,r);
    });
    document.getElementById('nladd').addEventListener('click',function(){box.appendChild(row({}));});
    document.getElementById('nlsave').addEventListener('click',function(){
      var b=this;b.disabled=true;
      jpost('notlisted/save',collect()).then(function(r){
        b.disabled=false;
        if(!r||!r.ok){if(st){st.textContent=(r&&r.error)||'الحفظ مش عارف يتم';st.style.color='#b00';}return;}
        fill(r.doc);
        if(st){st.textContent='اتحفظ في المسودة — شوفه في المعاينة قبل النشر';st.style.color='#ffd479';}
      }).catch(function(){b.disabled=false;if(st){st.textContent='الحفظ مش عارف يتم';st.style.color='#b00';}});
    });
    api('notlisted').then(function(r){
      if(!r||!r.ok){if(st)st.textContent='مش قادر أقرا الفورم';return;}
      fill((r.hasDraft&&r.draft)?r.draft:r.published);
      if(st){st.textContent=r.hasDraft?'فيه مسودة لسه مش منشورة — الموقع على النسخة القديمة':'دي النسخة اللي على الموقع';st.style.color=r.hasDraft?'#ffd479':'#8fe3b0';}
    }).catch(function(){if(st)st.textContent='مش قادر أقرا الفورم';});
  };
  /* القائمة وروابط الفوتر: تلات قوايم، كل بند ليه كلام ولينك. */
  window.chromeInit=function(){
    var box=document.getElementById('chromeBox');
    if(!box||box.getAttribute('data-done')==='1')return;
    box.setAttribute('data-done','1');
    var st=document.getElementById('chromest');
    var LISTS=[['menu','القائمة اللي فوق'],['footShop','عمود الفوتر الأول'],['footGuide','عمود الفوتر التاني (دليل الحماية)']];
    function row(label,href){
      var d=document.createElement('div');
      d.setAttribute('style','display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap');
      d.innerHTML='<input type="text" value="'+esc(label||'')+'" maxlength="40" placeholder="الكلام" style="flex:1 1 160px" aria-label="الكلام">'
        +'<input type="text" value="'+esc(href||'')+'" maxlength="200" placeholder="/models" dir="ltr" style="flex:1 1 160px" aria-label="اللينك">'
        +'<button class="ghost" type="button" data-cmv="up" style="min-height:36px" aria-label="فوق">▲</button>'
        +'<button class="ghost" type="button" data-cmv="down" style="min-height:36px" aria-label="تحت">▼</button>'
        +'<button class="ghost" type="button" data-cmv="del" style="min-height:36px">حذف</button>';
      return d;
    }
    function build(doc){
      doc=doc||{};
      box.innerHTML='';
      LISTS.forEach(function(L){
        var wrap=document.createElement('div');
        wrap.setAttribute('data-list',L[0]);
        wrap.setAttribute('style','margin-bottom:14px');
        wrap.innerHTML='<b style="display:block;margin-bottom:4px">'+esc(L[1])+'</b>'
          +'<span class="muted" style="display:block;font-size:12px;margin-bottom:8px">الخانة الأولى الكلام اللي الزائر بيقراه، والتانية الصفحة اللي بتفتح لما يدوس عليه (تبدأ بـ / أو #).</span>';
        var rows=document.createElement('div');
        rows.setAttribute('data-rows',L[0]);
        (doc[L[0]]||[]).forEach(function(it){rows.appendChild(row(it.label,it.href));});
        wrap.appendChild(rows);
        var add=document.createElement('button');
        add.type='button';add.className='ghost';add.textContent='+ بند';
        add.setAttribute('style','min-height:36px');
        add.addEventListener('click',function(){rows.appendChild(row('',''));});
        wrap.appendChild(add);
        box.appendChild(wrap);
      });
    }
    function collect(){
      var out={};
      LISTS.forEach(function(L){
        var rows=box.querySelector('[data-rows="'+L[0]+'"]');
        out[L[0]]=[].slice.call(rows.children).map(function(r){
          var ins=r.querySelectorAll('input');
          return {label:ins[0].value.trim(),href:ins[1].value.trim()};
        }).filter(function(x){return x.label&&x.href;});
      });
      return out;
    }
    box.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('[data-cmv]'):null;if(!b)return;
      var r=b.closest('div');var mv=b.getAttribute('data-cmv');
      if(mv==='del'){if(r.parentNode)r.parentNode.removeChild(r);return;}
      if(mv==='up'&&r.previousElementSibling)r.parentNode.insertBefore(r,r.previousElementSibling);
      if(mv==='down'&&r.nextElementSibling)r.parentNode.insertBefore(r.nextElementSibling,r);
    });
    document.getElementById('chromeSave').addEventListener('click',function(){
      var b=this;b.disabled=true;
      jpost('chrome/save',collect()).then(function(r){
        b.disabled=false;
        if(!r||!r.ok){if(st){st.textContent=(r&&r.error)||'الحفظ مش عارف يتم';st.style.color='#b00';}return;}
        build(r.doc);
        if(st){st.textContent='اتحفظ في المسودة — شوفه في المعاينة قبل النشر';st.style.color='#ffd479';}
      }).catch(function(){b.disabled=false;if(st){st.textContent='الحفظ مش عارف يتم';st.style.color='#b00';}});
    });
    api('chrome').then(function(r){
      if(!r||!r.ok){if(st)st.textContent='مش قادر أقرا القائمة';return;}
      var doc=(r.hasDraft&&r.draft)?r.draft:r.published;
      build(doc||{});
      if(!doc){if(st){st.textContent='مفيش قايمة محفوظة — القايمة الحالية اللي في الصفحة';st.style.color='#cfe3d7';}return;}
      if(st){st.textContent=r.hasDraft?'فيه مسودة لسه مش منشورة — الموقع على القايمة القديمة':'القايمة دي هي اللي على الموقع';st.style.color=r.hasDraft?'#ffd479':'#8fe3b0';}
    }).catch(function(){if(st)st.textContent='مش قادر أقرا القائمة';});
  };
  /* مناطق التركيب عند البيت: نفس محرّر محافظات الشحن. */
  window.fitInit=function(){
    var box=document.getElementById('fitrows');
    if(!box||box.getAttribute('data-done')==='1')return;
    box.setAttribute('data-done','1');
    var st=document.getElementById('fitst');
    function row(v){
      var d=document.createElement('div');
      d.setAttribute('style','display:flex;gap:6px;align-items:center;margin-bottom:6px');
      d.innerHTML='<input type="text" value="'+esc(v||'')+'" maxlength="40" style="flex:1 1 auto" aria-label="اسم المنطقة">'
        +'<button class="ghost" type="button" data-fmv="up" style="min-height:36px" aria-label="فوق">▲</button>'
        +'<button class="ghost" type="button" data-fmv="down" style="min-height:36px" aria-label="تحت">▼</button>'
        +'<button class="ghost" type="button" data-fmv="del" style="min-height:36px">حذف</button>';
      return d;
    }
    function list(){return [].slice.call(box.querySelectorAll('input')).map(function(i){return i.value.trim();}).filter(Boolean);}
    function fill(arr){box.innerHTML='';(arr||[]).forEach(function(v){box.appendChild(row(v));});}
    box.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('[data-fmv]'):null;if(!b)return;
      var r=b.closest('div');var mv=b.getAttribute('data-fmv');
      if(mv==='del'){if(r.parentNode)r.parentNode.removeChild(r);return;}
      if(mv==='up'&&r.previousElementSibling)box.insertBefore(r,r.previousElementSibling);
      if(mv==='down'&&r.nextElementSibling)box.insertBefore(r.nextElementSibling,r);
    });
    document.getElementById('fitadd').addEventListener('click',function(){box.appendChild(row(''));});
    document.getElementById('fitsave').addEventListener('click',function(){
      var b=this;b.disabled=true;
      jpost('install/save',{areas:list()}).then(function(r){
        b.disabled=false;
        if(!r||!r.ok){if(st){st.textContent=(r&&r.error)||'الحفظ مش عارف يتم';st.style.color='#b00';}return;}
        fill(r.areas);
        if(st){st.textContent='اتحفظ في المسودة — شوفه في المعاينة قبل النشر';st.style.color='#ffd479';}
      }).catch(function(){b.disabled=false;if(st){st.textContent='الحفظ مش عارف يتم';st.style.color='#b00';}});
    });
    api('install').then(function(r){
      if(!r||!r.ok){if(st)st.textContent='مش قادر أقرا المناطق';return;}
      fill(r.hasDraft&&r.draft?r.draft:r.published);
      if(st){st.textContent=r.hasDraft?'فيه مسودة لسه مش منشورة — الموقع على القايمة القديمة':'القايمة دي هي اللي على الموقع';st.style.color=r.hasDraft?'#ffd479':'#8fe3b0';}
    }).catch(function(){if(st)st.textContent='مش قادر أقرا المناطق';});
  };
  /* محافظات الشحن: قايمة بتتضاف وتتشال وتترتب، والحفظ في المسودة. */
  window.shipInit=function(){
    var box=document.getElementById('shiprows');
    if(!box||box.getAttribute('data-done')==='1')return;
    box.setAttribute('data-done','1');
    var st=document.getElementById('shipst');
    function row(v){
      var d=document.createElement('div');
      d.setAttribute('style','display:flex;gap:6px;align-items:center;margin-bottom:6px');
      d.innerHTML='<input type="text" value="'+esc(v||'')+'" maxlength="40" style="flex:1 1 auto" aria-label="اسم المحافظة">'
        +'<button class="ghost" type="button" data-mv="up" style="min-height:36px" aria-label="فوق">▲</button>'
        +'<button class="ghost" type="button" data-mv="down" style="min-height:36px" aria-label="تحت">▼</button>'
        +'<button class="ghost" type="button" data-mv="del" style="min-height:36px">حذف</button>';
      return d;
    }
    function list(){return [].slice.call(box.querySelectorAll('input')).map(function(i){return i.value.trim();}).filter(Boolean);}
    function fill(arr){box.innerHTML='';(arr||[]).forEach(function(v){box.appendChild(row(v));});}
    box.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('[data-mv]'):null;if(!b)return;
      var r=b.closest('div');var mv=b.getAttribute('data-mv');
      if(mv==='del'){if(r.parentNode)r.parentNode.removeChild(r);return;}
      if(mv==='up'&&r.previousElementSibling)box.insertBefore(r,r.previousElementSibling);
      if(mv==='down'&&r.nextElementSibling)box.insertBefore(r.nextElementSibling,r);
    });
    document.getElementById('shipadd').addEventListener('click',function(){box.appendChild(row(''));});
    document.getElementById('shipsave').addEventListener('click',function(){
      var b=this;b.disabled=true;
      jpost('shipping/save',{governorates:list()}).then(function(r){
        b.disabled=false;
        if(!r||!r.ok){if(st){st.textContent=(r&&r.error)||'الحفظ مش عارف يتم';st.style.color='#b00';}return;}
        fill(r.governorates);
        if(st){st.textContent='اتحفظ في المسودة — شوفه في المعاينة قبل النشر';st.style.color='#ffd479';}
      }).catch(function(){b.disabled=false;if(st){st.textContent='الحفظ مش عارف يتم';st.style.color='#b00';}});
    });
    api('shipping').then(function(r){
      if(!r||!r.ok){if(st)st.textContent='مش قادر أقرا القايمة';return;}
      fill(r.hasDraft&&r.draft?r.draft:r.published);
      if(st){st.textContent=r.hasDraft?'فيه مسودة لسه مش منشورة — الموقع على القايمة القديمة':'القايمة دي هي اللي على الموقع';st.style.color=r.hasDraft?'#ffd479':'#8fe3b0';}
    }).catch(function(){if(st)st.textContent='مش قادر أقرا القايمة';});
  };
  function zina(){
    var box=document.getElementById('zinabox');
    if(!box||box.getAttribute('data-done')==='1')return;
    ['theme','fonts','shape'].forEach(function(id){
      var a=document.querySelector('.area[data-area="'+id+'"]');
      if(!a)return;
      [].slice.call(a.children).forEach(function(c){
        if(c.tagName==='SECTION'&&c.classList.contains('card'))box.appendChild(c);
      });
    });
    box.setAttribute('data-done','1');
    /* كارت الألوان بيفضل مفتوح، وكارت الخطوط بيتطوى تحته بسطر — الاتنين
       موجودين، بس الشاشة بقت أقصر بالنص. */
    var moved=[].slice.call(box.children).filter(function(el){return el.tagName==='SECTION';});
    moved.slice(1).forEach(function(c){
      var h2=c.querySelector('h2');
      if(!h2||c.closest('details'))return;
      var d=document.createElement('details');
      d.setAttribute('style','margin-top:14px;border-top:1px solid var(--line);padding-top:12px');
      var sm=document.createElement('summary');
      sm.innerHTML='<span style="color:#8CC63E;margin-inline-end:8px">▸</span>'+esc(h2.textContent.trim());
      sm.setAttribute('style','cursor:pointer;font-weight:700;font-size:16px;color:#fff');
      h2.style.display='none';
      c.parentNode.insertBefore(d,c);d.appendChild(sm);d.appendChild(c);
    });
    var bar=document.getElementById('zinabar');
    if(bar&&!bar.getAttribute('data-ready')){
      bar.setAttribute('data-ready','1');
      bar.setAttribute('style','margin:0 0 14px;padding:10px 12px;border:1px solid #2c4636;border-radius:12px;background:#0e1a14;color:#eaf3ee;display:flex;gap:8px;align-items:center;flex-wrap:wrap');
      bar.innerHTML='<span data-zst style="font-size:13px;color:#cfe3d7;flex:1 1 220px">بقرا…</span>'
        +'<button class="ghost" type="button" data-zact="pv" style="min-height:40px">شوفها الأول</button>'
        +'<button class="primary" type="button" data-zact="pub" style="min-height:44px;font-size:16px">انشر على الموقع</button>'
        +'<button type="button" data-zact="drop" style="min-height:36px;background:none;border:0;color:#8aa79a;font-size:12px;text-decoration:underline;cursor:pointer">امسح المسودة</button>';
      var st=bar.querySelector('[data-zst]');
      function paint(has){
        st.textContent=has?'فيه تعديل محفوظ لسه ما نزلش على الموقع — دوس «انشر على الموقع»':'الموقع ماشي على آخر نسخة — مفيش حاجة مستنية';
        st.style.color=has?'#ffd479':'#8fe3b0';
      }
      function refresh(){
        Promise.all([api('theme'),api('fonts'),api('shape')]).then(function(r){
          var has=!!((r[0]&&r[0].hasDraft)||(r[1]&&r[1].hasDraft)||(r[2]&&r[2].hasDraft));
          paint(has);
        }).catch(function(){st.textContent='مش قادر أقرا حالة الزينة';});
      }
      bar.querySelector('[data-zact="pv"]').addEventListener('click',function(){preview('zina','/',this);});
      bar.querySelector('[data-zact="pub"]').addEventListener('click',function(){
        var b=this;b.disabled=true;
        Promise.all([jpost('theme/publish',{}),jpost('fonts/publish',{}),jpost('shape/publish',{})]).then(function(r){
          b.disabled=false;
          var bad=r.filter(function(x){return !x||!x.ok;});
          if(bad.length){st.textContent=(bad[0]&&bad[0].error)||'النشر مش عارف يتم';st.style.color='#b00';return;}
          paint(false);st.textContent='اتنشر على الموقع ✓';st.style.color='#8fe3b0';
          if(window.toast)toast('الزينة اتنشرت');
          loadHub();
        }).catch(function(){b.disabled=false;st.textContent='النشر مش عارف يتم';st.style.color='#b00';});
      });
      bar.querySelector('[data-zact="drop"]').addEventListener('click',function(){
        if(!confirm('تمسح مسودة الألوان والخطوط وترجع للمنشور؟'))return;
        var b=this;b.disabled=true;
        Promise.all([jpost('theme/discard',{}),jpost('fonts/discard',{}),jpost('shape/discard',{})]).then(function(){
          b.disabled=false;paint(false);st.textContent='المسودة اتمسحت — رجعنا للمنشور';st.style.color='#cfe3d7';
        }).catch(function(){b.disabled=false;});
      });
      refresh();
    }
    shapeInit();
    if(window.buildNav)window.buildNav();
  }
  /* فورمات «أضف جديد» في الشاشات اللي فيها قايمة أو جدول فوقها: بتتطوى في
     سطر واحد، واللي عايز يضيف بيدوس عليه. مش بتتطوى في الشاشات اللي كلها
     فورم، عشان مايتقفلش على صاحب الموقع الشاشة الوحيدة اللي بيشتغل فيها. */
  function foldForms(){
    [].forEach.call(document.querySelectorAll('.area'), function(area){
      var card=area.querySelector('section.card');
      if(!card)return;
      if(!card.querySelector('.list, .tbox, table'))return;
      [].forEach.call(card.querySelectorAll('form'), function(f){
        if(f.closest('details[data-foldform]'))return;
        var prev=f.previousElementSibling, title='';
        if(prev && /^H[23]$/.test(prev.tagName)) title=prev.textContent.replace(/\s+/g,' ').trim();
        var d=document.createElement('details');
        d.setAttribute('data-foldform','1');
        d.setAttribute('style','margin-top:18px;border-top:1px solid var(--line);padding-top:12px');
        var sm=document.createElement('summary');
        sm.innerHTML='<span style="color:#8CC63E;margin-inline-end:8px">＋</span>'+esc(title||'أضف جديد');
        sm.setAttribute('style','cursor:pointer;font-weight:700;font-size:15px;color:#fff');
        if(prev && /^H[23]$/.test(prev.tagName)) prev.style.display='none';
        f.parentNode.insertBefore(d,f);
        d.appendChild(sm);d.appendChild(f);
      });
    });
  }
  function boot(){
    zina();
    hubCard();
    serpCard();
    simplify();
  }
  document.addEventListener('input',function(e){
    var t=e.target;
    if(t&&(t.id==='sp-title'||t.id==='sp-desc'||t.id==='sp-path'))paintSerp();
  },false);
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('#anav [data-go]'):null;
    if(!b)return;
    panelAfterShow(b.getAttribute('data-go'));
  },false);
  if(document.readyState!=='loading')setTimeout(boot,400);
  else document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,400);});
})();`
