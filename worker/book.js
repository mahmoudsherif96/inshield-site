/* صفحة «احجز» على الموقع: فورم قصير بيبعت الطلب لسجل الطلبات في اللوحة.
   الفورم بيشتغل من غير جافاسكريبت؟ لأ — الموقع كله بيعتمد على ملفات JS خارجية
   بسبب سياسة الأمان، فالفورم بيتبعت بـfetch من /book.js. */

/* رقم واتساب المحل: نفس الرقم اللي في الفوتر والزرار العايم. */
const WA_NUM = '201147020100';
const WA_TEXT = {
  ar: 'أهلاً، عايز أحجز تركيب — عربيتي: ',
  en: 'Hi, I want to book a fitting - my car: '
};

export function bookBody(en, extra) {
  const WA_LINK = 'https://wa.me/' + WA_NUM + '?text=' + encodeURIComponent((en ? WA_TEXT.en : WA_TEXT.ar));
  const t = en ? {
    h1: 'Book a fitting',
    p: 'Send us the car and your number, and we will call you back to confirm the day and the price.',
    name: 'Your name', phone: 'Your phone', model: 'Car (brand and model)', service: 'What you need',
    date: 'Preferred day', note: 'Anything else (optional)', send: 'Send the request',
    place: 'Where', atBranch: 'At the branch', atHome: 'Fitting at home', pkg: 'Package',
    wa: 'Or message us on WhatsApp',
    ok: 'Got it. We will call you back to confirm.',
    err: 'Could not send. Try again, or message us on WhatsApp.',
    req: 'Name and phone are required.'
  } : {
    h1: 'احجز تركيب',
    p: 'اكتب عربيتك ورقمك، وإحنا بنكلمك نأكد اليوم والسعر.',
    name: 'اسمك', phone: 'تليفونك', model: 'العربية (ماركة وموديل)', service: 'محتاج إيه',
    date: 'اليوم اللي يناسبك', note: 'أي حاجة تانية (اختياري)', send: 'ابعت الطلب',
    place: 'مكان التركيب', atBranch: 'في الفرع', atHome: 'التركيب عند البيت', pkg: 'الباقة',
    wa: 'أو كلّمنا على واتساب',
    ok: 'وصلنا. بنكلمك نأكد.',
    err: 'مش قادر أبعت. جرّب تاني أو كلّمنا على واتساب.',
    req: 'الاسم والتليفون مطلوبين.'
  };
  const svc = en
    ? [['kit', 'Interior protection kit'], ['screen', 'Screen and gauges'], ['both', 'Both'], ['fitting', 'Fitting only'], ['other', 'A question']]
    : [['kit', 'كيت الحماية الداخلي'], ['screen', 'حماية الشاشة والعدادات'], ['both', 'الاتنين'], ['fitting', 'تركيب'], ['other', 'استفسار']];
  const opts = svc.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('');
  /* خانات الفورم كانت شفافة على خلفية الصفحة الغامقة، والـplaceholder كان
     بيتقري بالعافية. الخلفية بقت بيضا والنص غامق، والـplaceholder بدرجة أفتح
     من النص بس مقروء. (٢ يناير) */
  const fix = '<style>'
    + '#bkform input,#bkform select,#bkform textarea{background:#fff !important;color:#0d1a12 !important;border-color:#cfd8d2 !important}'
    + '#bkform input::placeholder,#bkform textarea::placeholder{color:#5a6b60 !important;opacity:1}'
    + '#bkform label span{color:#dfe9e3 !important}'
    + '</style>';
  return fix + '<div class="bookwrap" style="max-width:560px;margin:0 auto;padding:8px 0 40px">'
    + '<h1 style="margin:0 0 8px">' + t.h1 + '</h1>'
    + '<p class="muted" style="margin:0 0 18px">' + t.p + '</p>'
    + '<div class="bookform" id="bkform" style="display:flex;flex-direction:column;gap:12px">'
    + '<input id="bk-name" placeholder="' + t.name + '" autocomplete="name" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">'
    + '<input id="bk-phone" placeholder="' + t.phone + '" inputmode="tel" autocomplete="tel" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">'
    + '<input id="bk-model" placeholder="' + t.model + '" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">'
    + '<select id="bk-svc" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">' + opts + '</select>'
    + '<input id="bk-date" type="date" lang="ar-EG" dir="rtl" aria-label="' + t.date + '" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">'
    + '<label style="display:flex;flex-direction:column;gap:6px;font-size:14px;color:#444"><span>' + t.pkg + '</span>'
    + '<select id="bk-pkg" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">'
    + '<option value="">' + (en ? 'Choose' : 'اختار') + '</option>'
    + '</select></label>'
    + '<label style="display:flex;flex-direction:column;gap:6px;font-size:14px;color:#444"><span>' + t.place + '</span>'
    + '<select id="bk-place" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">'
    + '<option value="center">' + t.atBranch + '</option>'
    + '<option value="home">' + t.atHome + '</option>'
    + '</select></label>'
    + '<textarea id="bk-note" rows="3" placeholder="' + t.note + '" style="padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit"></textarea>'
    + extraFields(en, extra)
    + '<input id="bk-hp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">'
    + '<button id="bk-send" type="button" style="min-height:52px;border:0;border-radius:10px;background:#8CC63E;color:#111;font:inherit;font-size:17px;font-weight:700;cursor:pointer">' + t.send + '</button>'
    + '<a id="bk-wa" href="' + WA_LINK + '" target="_blank" rel="noopener" style="min-height:48px;display:flex;align-items:center;justify-content:center;gap:8px;border:1px solid #8CC63E;border-radius:10px;background:#8CC63E;color:#0b120e;text-decoration:none;font-weight:800">' + t.wa + '</a>'
    + '<p id="bk-msg" class="muted" style="margin:0;min-height:22px"></p>'
    + '</div></div>';
}

/* حقول زيادة يضيفها صاحب المحل من اللوحة (bookfields.js). كل حقل بيطلع
   بعنوان صغير فوقه، ولو إجباري بيتحط عليه علامة. القيمة بتتبعت في extras. */
function esc(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const BF_STYLE = 'min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit;width:100%';
function extraFields(en, extra) {
  const list = Array.isArray(extra) ? extra.filter(function (f) { return f && f.key && f.on !== false; }) : [];
  if (!list.length) return '';
  return list.map(function (f) {
    const label = (en ? f.en : f.ar) || f.ar || f.key;
    const req = f.req ? ' *' : '';
    const attr = ' data-bf="' + esc(f.key) + '"' + (f.req ? ' data-req="1"' : '');
    let field;
    if (f.type === 'select') {
      const opts = (f.opts || []).map(function (o) {
        const txt = (en ? o.en : o.ar) || o.ar;
        return '<option value="' + esc(o.ar) + '">' + esc(txt) + '</option>';
      }).join('');
      field = '<select' + attr + ' aria-label="' + esc(label) + '" style="' + BF_STYLE + '"><option value="">' + esc(en ? 'Choose' : 'اختار') + '</option>' + opts + '</select>';
    } else if (f.type === 'textarea') {
      field = '<textarea' + attr + ' rows="2" aria-label="' + esc(label) + '" style="padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit;width:100%"></textarea>';
    } else {
      const type = f.type === 'tel' ? 'tel' : (f.type === 'number' ? 'number' : (f.type === 'date' ? 'date' : 'text'));
      const im = type === 'tel' ? ' inputmode="tel"' : '';
      field = '<input type="' + type + '"' + im + attr + ' aria-label="' + esc(label) + '" style="' + BF_STYLE + '">';
    }
    return '<label style="display:flex;flex-direction:column;gap:6px;font-size:14px;color:#444"><span>' + esc(label) + req + '</span>' + field + '</label>';
  }).join('');
}

export const BOOK_JS = String.raw`(function(){
  var EN=document.documentElement.lang==='en';
  var msg=document.getElementById('bk-msg'),btn=document.getElementById('bk-send');
  if(!btn)return;
  function q(id){var e=document.getElementById(id);return e?e.value:'';}
  /* لو الصفحة اتفتحت من صفحة عربية معيّنة، بنملا العربية لوحدها */
  try{
    var p=new URLSearchParams(location.search).get('model');
    if(p&&document.getElementById('bk-model'))document.getElementById('bk-model').value=p;
  }catch(e){}
  /* زرار واتساب: بياخد كل اللي المستخدم اختاره في الفورم ويكتبه في رسالة واحدة
     جاهزة، عشان الطلب يوصل بالتفاصيل بدل «عايز أحجز». */
  /* التاريخ بالعربي زي باقي الموقع: «الأحد ٣ يناير ٢٠٢٧».
     خانة التاريخ نفسها native وبتعرض أرقام لاتيني، فبنحط السطر العربي تحتها
     وبنستخدمه هو في رسالة الواتساب. (٢ يناير) */
  function fmtDate(iso){
    if(!iso)return '';
    try{
      var d=new Date(iso+'T12:00:00');
      if(isNaN(d))return iso;
      return new Intl.DateTimeFormat(EN?'en-GB':'ar-EG',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(d);
    }catch(e){return iso;}
  }
  var dateEl=document.getElementById('bk-date');
  if(dateEl&&!document.getElementById('bk-date-ar')){
    var cap=document.createElement('span');
    cap.id='bk-date-ar'; cap.className='muted';
    cap.style.cssText='font-size:13px;margin-top:-6px';
    dateEl.parentNode.insertBefore(cap,dateEl.nextSibling);
  }
  function paintDate(){
    var c=document.getElementById('bk-date-ar');
    if(c)c.textContent=fmtDate(q('bk-date'));
  }
  if(dateEl){dateEl.addEventListener('change',paintDate);dateEl.addEventListener('input',paintDate);}
  /* زرار واتساب: الرسالة بتتبني كاملة من أول ما الصفحة تفتح، وبتتحدّث مع أي
     تغيير في الفورم — عشان لو حد نسخ اللينك بدري يلاقي التفاصيل. (٢ يناير) */
  var wa=document.getElementById('bk-wa');
  function buildWa(){
    if(!wa)return;
    var base=String(wa.getAttribute('href')||'').split('?')[0];
    var lines=[EN?'I want to book a fitting':'عايز أحجز تركيب'];
    function lbl(id){var e=document.getElementById(id);if(!e||!e.options||e.selectedIndex<0)return '';var o=e.options[e.selectedIndex];if(!o||!o.value)return '';return String(o.text||'').trim();}
    var md=q('bk-model'),sv=lbl('bk-svc'),pk=lbl('bk-pkg'),pl=lbl('bk-place'),dt=fmtDate(q('bk-date')),
        tm=q('bk-time'),nm=q('bk-name'),ph=q('bk-phone'),nt=q('bk-note');
    if(md)lines.push((EN?'Car: ':'العربية: ')+md);
    if(sv)lines.push((EN?'Service: ':'الخدمة: ')+sv);
    if(pk)lines.push((EN?'Package: ':'الباقة: ')+pk);
    if(pl)lines.push((EN?'Place: ':'المكان: ')+pl);
    if(dt)lines.push((EN?'Day: ':'اليوم: ')+dt+(tm?' — '+(EN?'at ':'الساعة ')+tm:''));
    if(nm)lines.push((EN?'Name: ':'الاسم: ')+nm);
    if(ph)lines.push((EN?'Phone: ':'التليفون: ')+ph);
    if(nt)lines.push((EN?'Note: ':'ملاحظات: ')+nt);
    wa.href=base+'?text='+encodeURIComponent(lines.join('\n'));
  }
  /* الطلب بيتسجل في سجل الطلبات في اللوحة قبل/مع فتح واتساب — مش بس لما
     الزرار الأخضر يتداس. (٢ يناير) */
  var saved=false;
  function orderBody(){
    var body={name:q('bk-name'),phone:q('bk-phone'),model:q('bk-model'),service:q('bk-svc'),
      date:q('bk-date'),time:q('bk-time'),place:q('bk-place'),pkg:q('bk-pkg'),note:q('bk-note'),hp:q('bk-hp'),source:'site'};
    var extra={},miss='';
    Array.prototype.forEach.call(document.querySelectorAll('[data-bf]'),function(el){
      var k=el.getAttribute('data-bf'),v=(el.value||'').trim();
      if(el.getAttribute('data-req')==='1'&&!v){if(!miss)miss=el.getAttribute('aria-label')||k;}
      if(v)extra[k]=v;
    });
    return {body:body,extra:extra,miss:miss};
  }
  function postOrder(keep){
    var o=orderBody(),body=o.body;
    if(!body.name.trim()||!body.phone.trim())
      return Promise.resolve({ok:false,error:EN?'Name and phone are required.':'الاسم والتليفون مطلوبين'});
    if(o.miss)return Promise.resolve({ok:false,error:(EN?'Required: ':'مطلوب: ')+o.miss});
    if(Object.keys(o.extra).length)body.extra=o.extra;
    return fetch('/api/order',{method:'POST',headers:{'content-type':'application/json'},keepalive:!!keep,body:JSON.stringify(body)})
      .then(function(r){return r.json();});
  }
  if(wa){
    wa.onclick=function(){
      buildWa();
      if(saved)return;
      postOrder(true).then(function(j){
        if(j&&j.ok){saved=true;}
        else if(j&&j.error){msg.textContent=j.error;msg.className='err';}
      }).catch(function(){});
    };
    buildWa();
    var form=document.getElementById('bkform');
    if(form){
      form.addEventListener('input',function(){saved=false;buildWa();});
      form.addEventListener('change',function(){saved=false;buildWa();paintDate();});
    }
    paintDate();
  }
  btn.onclick=function(){
    btn.disabled=true;msg.textContent=EN?'Sending…':'بيبعت…';msg.className='muted';
    postOrder(false)
      .then(function(j){
        btn.disabled=false;
        if(j&&j.ok){
          saved=true;
          document.getElementById('bkform').innerHTML='<div style="border:1px solid #8CC63E;border-radius:12px;padding:18px"><b style="font-size:17px">'+(EN?'Got it.':'وصلنا.')+'</b><p class="muted" style="margin:8px 0 0">'+(EN?'We will call you back to confirm.':'بنكلمك نأكد.')+'</p></div>';
        }else{
          msg.textContent=(j&&j.error)||(EN?'Could not send.':'مش قادر أبعت.');msg.className='err';
        }
      })
      .catch(function(){btn.disabled=false;msg.textContent=EN?'Could not send.':'مش قادر أبعت.';msg.className='err';});
  };
})();`;
