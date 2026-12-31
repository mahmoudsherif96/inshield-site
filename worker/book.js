/* صفحة «احجز» على الموقع: فورم قصير بيبعت الطلب لسجل الطلبات في اللوحة.
   الفورم بيشتغل من غير جافاسكريبت؟ لأ — الموقع كله بيعتمد على ملفات JS خارجية
   بسبب سياسة الأمان، فالفورم بيتبعت بـfetch من /book.js. */

export function bookBody(en, extra) {
  const t = en ? {
    h1: 'Book a fitting',
    p: 'Send us the car and your number, and we will call you back to confirm the day and the price.',
    name: 'Your name', phone: 'Your phone', model: 'Car (brand and model)', service: 'What you need',
    date: 'Preferred day', note: 'Anything else (optional)', send: 'Send the request',
    ok: 'Got it. We will call you back to confirm.',
    err: 'Could not send. Try again, or message us on WhatsApp.',
    req: 'Name and phone are required.'
  } : {
    h1: 'احجز تركيب',
    p: 'اكتب عربيتك ورقمك، وإحنا بنكلمك نأكد اليوم والسعر.',
    name: 'اسمك', phone: 'تليفونك', model: 'العربية (ماركة وموديل)', service: 'محتاج إيه',
    date: 'اليوم اللي يناسبك', note: 'أي حاجة تانية (اختياري)', send: 'ابعت الطلب',
    ok: 'وصلنا. بنكلمك نأكد.',
    err: 'مش قادر أبعت. جرّب تاني أو كلّمنا على واتساب.',
    req: 'الاسم والتليفون مطلوبين.'
  };
  const svc = en
    ? [['kit', 'Interior protection kit'], ['screen', 'Screen and gauges'], ['both', 'Both'], ['fitting', 'Fitting only'], ['other', 'A question']]
    : [['kit', 'كيت الحماية الداخلي'], ['screen', 'حماية الشاشة والعدادات'], ['both', 'الاتنين'], ['fitting', 'تركيب'], ['other', 'استفسار']];
  const opts = svc.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('');
  return '<div class="bookwrap" style="max-width:560px;margin:0 auto;padding:8px 0 40px">'
    + '<h1 style="margin:0 0 8px">' + t.h1 + '</h1>'
    + '<p class="muted" style="margin:0 0 18px">' + t.p + '</p>'
    + '<div class="bookform" id="bkform" style="display:flex;flex-direction:column;gap:12px">'
    + '<input id="bk-name" placeholder="' + t.name + '" autocomplete="name" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">'
    + '<input id="bk-phone" placeholder="' + t.phone + '" inputmode="tel" autocomplete="tel" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">'
    + '<input id="bk-model" placeholder="' + t.model + '" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">'
    + '<select id="bk-svc" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">' + opts + '</select>'
    + '<input id="bk-date" type="date" aria-label="' + t.date + '" style="min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit">'
    + '<textarea id="bk-note" rows="3" placeholder="' + t.note + '" style="padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit"></textarea>'
    + extraFields(en, extra)
    + '<input id="bk-hp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">'
    + '<button id="bk-send" type="button" style="min-height:52px;border:0;border-radius:10px;background:#8CC63E;color:#111;font:inherit;font-size:17px;font-weight:700;cursor:pointer">' + t.send + '</button>'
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
  btn.onclick=function(){
    var body={name:q('bk-name'),phone:q('bk-phone'),model:q('bk-model'),service:q('bk-svc'),
      date:q('bk-date'),note:q('bk-note'),hp:q('bk-hp'),source:'site'};
    if(!body.name.trim()||!body.phone.trim()){
      msg.textContent=EN?'Name and phone are required.':'الاسم والتليفون مطلوبين';msg.className='err';return;
    }
    /* حقول زيادة: بناخد اللي المستخدم كتبه بس، وبنوقف لو فيه إجباري فاضي */
    var extra={},miss='';
    Array.prototype.forEach.call(document.querySelectorAll('[data-bf]'),function(el){
      var k=el.getAttribute('data-bf'),v=(el.value||'').trim();
      if(el.getAttribute('data-req')==='1'&&!v){if(!miss)miss=el.getAttribute('aria-label')||k;}
      if(v)extra[k]=v;
    });
    if(miss){
      msg.textContent=(EN?'Required: ':'مطلوب: ')+miss;msg.className='err';return;
    }
    if(Object.keys(extra).length)body.extra=extra;
    btn.disabled=true;msg.textContent=EN?'Sending…':'بيبعت…';msg.className='muted';
    fetch('/api/order',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
      .then(function(r){return r.json();})
      .then(function(j){
        btn.disabled=false;
        if(j&&j.ok){
          document.getElementById('bkform').innerHTML='<div style="border:1px solid #8CC63E;border-radius:12px;padding:18px"><b style="font-size:17px">'+(EN?'Got it.':'وصلنا.')+'</b><p class="muted" style="margin:8px 0 0">'+(EN?'We will call you back to confirm.':'بنكلمك نأكد.')+'</p></div>';
        }else{
          msg.textContent=(j&&j.error)||(EN?'Could not send.':'مش قادر أبعت.');msg.className='err';
        }
      })
      .catch(function(){btn.disabled=false;msg.textContent=EN?'Could not send.':'مش قادر أبعت.';msg.className='err';});
  };
})();`;
