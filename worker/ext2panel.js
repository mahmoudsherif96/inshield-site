/* شاشات البانل بتاعة هـ (الكتالوج) و و (الحجوزات).
   ملف مستقل بنفس أسلوب ui.js: نص جافاسكريبت بيتخدم على /admin-cat.js و
   /admin-book2.js، وبيستخدم api() وtoast() وh() اللي في admin-panel.js.
   مستقل عن قصد عشان مسار الـCMS ما يعدّلش نفس السطور. */

export const CAT_JS = String.raw`(function(){
  var S={rows:[],q:'',locked:true,preview:null,pkgs:[],coupons:[],sections:[]};
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function $(id){return document.getElementById(id);}
  function post(p,body){return api(p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{})});}

  /* ---------- الأقسام الفرعية ---------- */
  function renderSections(){
    var box=$('catsect');if(!box)return;
    var rows=S.sections||[];
    if(!rows.length){box.innerHTML='<p class="muted">مفيش أقسام لسه. اعمل قسم من شاشة «أقسام الموقع» الأول.</p>';return;}
    var parents=rows.filter(function(r){return !r.parent;});
    var h='<div class="tbox"><table class="mcards"><thead><tr><th>القسم</th><th>اللينك</th><th>القسم الأب</th><th>الحالة</th></tr></thead><tbody>';
    rows.forEach(function(r){
      var opts='<option value="">— قسم رئيسي —</option>'+parents.filter(function(p){return String(p.id)!==String(r.id);}).map(function(p){
        return '<option value="'+esc(p.id)+'"'+(String(r.parent)===String(p.id)?' selected':'')+'>'+esc(p.titleAr||p.slug)+'</option>';
      }).join('');
      h+='<tr><td data-l="القسم">'+esc(r.titleAr||r.slug)+(r.parent?' <span class="badge">فرعي</span>':'')+'</td>'
        +'<td data-l="اللينك" dir="ltr">/'+esc(r.slug)+'</td>'
        +'<td data-l="الأب"><select data-sp="'+esc(r.id)+'" style="min-height:38px;padding:6px 8px;border-radius:8px;border:1px solid #d8d8d8;font:inherit">'+opts+'</select></td>'
        +'<td data-l="الحالة">'+(r.on?'شغّال':'مقفول')+'</td></tr>';
    });
    h+='</tbody></table></div><p class="muted" style="margin:10px 0 0">اختيار قسم أب بيحوّل القسم لقسم فرعي: صفحته بتفضل شغالة بلينكها، وبتظهر كارت جوه صفحة الأب. عمق مستويين بس — القسم الفرعي ما ينفعش يبقى أب.</p>';
    box.innerHTML=h;
  }
  function loadSections(){
    var box=$('catsect');if(box)box.innerHTML='<p class="muted">بقرا…</p>';
    api('ext2/sections').then(function(j){
      if(!j||!j.ok){if(box)box.innerHTML='<p class="err">مش قادر أقرا الأقسام دلوقتي.</p>';return;}
      S.sections=j.rows||[];S.sectDraft=!!j.hasDraft;renderSections();
    }).catch(function(){if(box)box.innerHTML='<p class="err">مش قادر أقرا الأقسام دلوقتي.</p>';});
  }

  /* ---------- قاعدة السيارات ---------- */
  function renderCars(){
    var box=$('catcars');if(!box)return;
    var rows=S.rows||[];
    $('catcount').textContent=rows.length+' موديل'+(S.q?' في نتيجة البحث':'');
    if(!rows.length){box.innerHTML='<p class="muted">مفيش نتايج.</p>';return;}
    var h='<div class="tbox"><table class="mcards"><thead><tr><th>العربية</th><th>السنين</th><th>القطع</th><th>سعر الموديل</th><th>أسعار القطع</th></tr></thead><tbody>';
    rows.slice(0,200).forEach(function(r){
      var parts=(r.parts||[]).map(function(p){
        return '<span style="display:inline-flex;gap:4px;align-items:center;background:#f4f8ec;border:1px solid #dbe8c4;border-radius:8px;padding:3px 6px;font-size:12px;margin:0 0 4px 4px">'+esc(p.ar)
          +'<input data-pp="'+esc(r.handle)+'" data-pn="'+esc(p.ar)+'" value="'+esc(p.price||'')+'" inputmode="numeric" placeholder="—" style="width:64px;min-height:26px;padding:2px 4px;border:1px solid #cfdcc0;border-radius:6px;font:inherit;font-size:12px">'
          +'</span>';
      }).join('');
      h+='<tr><td data-l="العربية"><b>'+esc(r.brand)+'</b> '+esc(r.model)+'<div class="muted" style="font-size:11px" dir="ltr">'+esc(r.handle)+'</div></td>'
        +'<td data-l="السنين">'+esc(r.years||'')+'</td>'
        +'<td data-l="القطع">'+(r.hasParts||0)+'</td>'
        +'<td data-l="سعر الموديل"><input data-pm="'+esc(r.handle)+'" value="'+esc(r.price||'')+'" inputmode="numeric" placeholder="—" style="width:80px;min-height:32px;padding:4px 6px;border:1px solid #d8d8d8;border-radius:8px;font:inherit"></td>'
        +'<td data-l="أسعار القطع">'+(parts||'<span class="muted">مفيش قطع</span>')+'</td></tr>';
    });
    h+='</tbody></table></div>';
    if(rows.length>200)h+='<p class="muted" style="margin:8px 0 0">بيبان أول ٢٠٠ صف. ابحث بالموديل عشان توصل لباقيهم.</p>';
    box.innerHTML=h;
  }
  function loadCars(){
    var box=$('catcars');if(box)box.innerHTML='<p class="muted">بقرا…</p>';
    api('ext2/cardb?q='+encodeURIComponent(S.q||'')).then(function(j){
      if(!j||!j.ok){if(box)box.innerHTML='<p class="err">مش قادر أقرا الكتالوج دلوقتي.</p>';return;}
      S.rows=j.rows||[];S.locked=j.locked!==false;renderCars();renderLock();
    }).catch(function(){if(box)box.innerHTML='<p class="err">مش قادر أقرا الكتالوج دلوقتي.</p>';});
  }
  function renderLock(){
    var b=$('catlock');if(!b)return;
    b.textContent=S.locked?'الأسعار مقفولة — افتحها':'الأسعار ظاهرة على الموقع — اقفلها';
    b.style.background=S.locked?'#fff':'#8CC63E';
    b.style.color=S.locked?'#333':'#111';
    b.style.border='1px solid '+(S.locked?'#d8d8d8':'#8CC63E');
    var n=$('catlocknote');
    if(n)n.textContent=S.locked?'مفيش سعر بيترسم في أي صفحة على الموقع. الحقول بتتسجل وبتفضل مقفولة لحد ما تفتحها من هنا.':'الأسعار بتظهر للزوار في صفحات الكيت والباقات.';
  }
  function setPrice(handle,kind,name,value){
    post('ext2/cardb/price',{handle:handle,kind:kind,name:name,value:value}).then(function(j){
      if(j&&j.ok){toast('السعر اتحفظ');}else{toast((j&&j.error)||'مش قادر أحفظ');}
    }).catch(function(){toast('مش قادر أحفظ');});
  }

  /* ---------- استيراد CSV ---------- */
  function renderPreview(){
    var box=$('catprev');if(!box)return;
    var p=S.preview;
    if(!p){box.innerHTML='';return;}
    var st=p.stats||{};
    var h='<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px;font-size:14px">'
      +'<span class="badge">'+esc(String(st.total||0))+' صف</span>'
      +'<span style="color:#2f8f4e">هيتحدّث: '+esc(String(st.ok||0))+'</span>'
      +'<span class="muted">من غير تغيير: '+esc(String(st.unchanged||0))+'</span>'
      +'<span style="color:#b06a00">مش موجود: '+esc(String(st.notfound||0))+'</span>'
      +(st.error?'<span style="color:#b00">خطأ: '+esc(String(st.error))+'</span>':'')
      +'</div>';
    h+='<div class="tbox"><table class="mcards"><thead><tr><th>سطر</th><th>العربية</th><th>اللي هيتغيّر</th><th>ملاحظات</th></tr></thead><tbody>';
    (p.rows||[]).slice(0,400).forEach(function(r){
      var ch=(r.changes||[]).join(' · ')||r.message||'';
      var w=(r.warnings||[]).join(' · ');
      var col=r.status==='ok'?'#2f8f4e':(r.status==='notfound'?'#b06a00':(r.status==='error'?'#b00':'#777'));
      h+='<tr><td data-l="سطر">'+esc(r.line)+'</td>'
        +'<td data-l="العربية">'+esc((r.brand||'')+' '+(r.model||''))+'<div class="muted" style="font-size:11px" dir="ltr">'+esc(r.key||'')+'</div></td>'
        +'<td data-l="التغيير" style="color:'+col+'">'+esc(ch)+'</td>'
        +'<td data-l="ملاحظات" class="muted">'+esc(w)+'</td></tr>';
    });
    h+='</tbody></table></div>';
    h+='<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="primary" id="catapply" type="button"'+(st.ok?'':' disabled')+'>طبّق '+esc(String(st.ok||0))+' صف</button><button class="ghost" id="catcancel" type="button">إلغاء</button></div>';
    if(!S.locked)h+='<p class="muted" style="margin:8px 0 0">الأسعار مفتوحة دلوقتي: الأرقام اللي هتتطبق هتظهر على الموقع فورًا.</p>';
    else h+='<p class="muted" style="margin:8px 0 0">الأسعار مقفولة: الأرقام بتتسجل ومش بتظهر لحد ما تفتحها.</p>';
    box.innerHTML=h;
  }
  function readCsv(){
    var f=$('catfile'), t=$('cattext');
    return new Promise(function(res){
      if(t&&t.value.trim())return res(t.value);
      if(!f||!f.files||!f.files[0])return res('');
      var r=new FileReader();
      r.onload=function(){res(String(r.result||''));};
      r.onerror=function(){res('');};
      r.readAsText(f.files[0],'utf-8');
    });
  }
  function doPreview(){
    var box=$('catprev');
    readCsv().then(function(csv){
      if(!csv.trim()){if(box)box.innerHTML='<p class="err">اختار ملف أو الصق البيانات الأول.</p>';return;}
      if(box)box.innerHTML='<p class="muted">بقرا الملف وبطابق…</p>';
      post('ext2/import/preview',{csv:csv}).then(function(j){
        if(!j||!j.ok){if(box)box.innerHTML='<p class="err">'+esc((j&&j.error)||'الملف مش مقروء')+'</p>';return;}
        S.preview=j;S.csv=csv;renderPreview();
      }).catch(function(){if(box)box.innerHTML='<p class="err">مش قادر أقرا الملف.</p>';});
    });
  }
  function doApply(){
    if(!S.csv)return;
    var btn=$('catapply');if(btn){btn.disabled=true;btn.textContent='بطبّق…';}
    post('ext2/import/apply',{csv:S.csv}).then(function(j){
      if(!j||!j.ok){toast((j&&j.error)||'التطبيق فشل');if(btn){btn.disabled=false;}return;}
      S.preview=j;renderPreview();
      var msg='اتطبق على '+j.applied+' موديل';
      if(j.commitError)msg+=' — التغيير شغّال على الموقع بس مش متسجل في الريبو ('+j.commitError+')';
      toast(msg);
      loadCars();
    }).catch(function(){toast('التطبيق فشل');if(btn)btn.disabled=false;});
  }

  /* ---------- الباقات ---------- */
  function renderPkgs(){
    var box=$('catpkgs');if(!box)return;
    var rows=S.pkgs||[];
    var h='';
    if(!rows.length)h+='<p class="muted">مفيش باقات لسه. ضيف باقة تحت.</p>';
    rows.forEach(function(p){
      h+='<div style="border:1px solid #e6e6e6;border-radius:12px;padding:12px;margin-bottom:10px">'
        +'<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:baseline;justify-content:space-between">'
        +'<b style="font-size:16px">'+esc(p.ar)+'</b><span class="muted" style="font-size:12px">'+(p.on?'شغالة':'مقفولة')+'</span></div>'
        +'<div class="muted" style="font-size:13px;margin-top:6px">القطع: '+esc((p.parts||[]).join(' · ')||'—')+'</div>'
        +'<div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap">'
        +'<span style="font-size:13px">سعر الباقة</span><input data-pkp="'+esc(p.id)+'" value="'+esc(p.price||'')+'" inputmode="numeric" placeholder="—" style="width:90px;min-height:34px;padding:4px 8px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
        +'<button class="ghost" data-pkt="'+esc(p.id)+'" type="button" style="min-height:34px">'+(p.on?'اقفلها':'شغّلها')+'</button>'
        +'<button class="ghost" data-pkd="'+esc(p.id)+'" type="button" style="min-height:34px;color:#b00">امسح</button>'
        +'</div></div>';
    });
    h+='<div style="border:1px dashed #cfdcc0;border-radius:12px;padding:12px;margin-top:8px">'
      +'<b>باقة جديدة</b>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">'
      +'<input id="pk-ar" placeholder="اسم الباقة (مثال: الطقم الكامل)" style="flex:1;min-width:180px;min-height:40px;padding:8px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<input id="pk-en" placeholder="English name (optional)" dir="ltr" style="flex:1;min-width:150px;min-height:40px;padding:8px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<input id="pk-parts" placeholder="القطع: الشاشة|العدادات|البيانو بلاك" style="flex:2;min-width:220px;min-height:40px;padding:8px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<input id="pk-price" placeholder="السعر" inputmode="numeric" style="width:100px;min-height:40px;padding:8px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<button class="primary" id="pk-add" type="button" style="min-height:40px">أضف</button>'
      +'</div><p class="muted" style="margin:8px 0 0">السعر بيتسجل ومش بيظهر على الموقع طول ما الأسعار مقفولة.</p></div>';
    box.innerHTML=h;
  }
  function loadPkgs(){
    api('ext2/pkgs').then(function(j){
      if(!j||!j.ok)return;
      S.pkgs=j.items||[];S.locked=j.locked!==false;renderPkgs();renderLock();
    }).catch(function(){});
  }

  /* ---------- الكوبونات ---------- */
  function renderCoupons(){
    var box=$('catcpn');if(!box)return;
    var rows=S.coupons||[];
    var h='';
    if(!rows.length)h+='<p class="muted">مفيش كوبونات لسه.</p>';
    rows.forEach(function(c){
      var st=c.active?'<span style="color:#2f8f4e">شغّال</span>':'<span style="color:#b00">'+esc(c.why||'موقوف')+'</span>';
      h+='<div style="border:1px solid #e6e6e6;border-radius:12px;padding:12px;margin-bottom:10px">'
        +'<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:baseline;justify-content:space-between">'
        +'<b style="font-size:16px;direction:ltr">'+esc(c.code)+'</b><span style="font-size:13px">'+(c.kind==='pct'?esc(String(c.value))+'٪':esc(String(c.value)))+'</span></div>'
        +'<div class="muted" style="font-size:13px;margin-top:6px">'
        +'استُخدم '+esc(String(c.used||0))+(c.maxUses?(' من '+esc(String(c.maxUses))):'')+' · '
        +(c.expiresAt?('لحد '+esc(c.expiresAt)):'من غير تاريخ انتهاء')+(c.min?(' · أقل مبلغ '+esc(String(c.min))):'')+' · '+st+'</div>'
        +'<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">'
        +'<button class="ghost" data-cpt="'+esc(c.id)+'" type="button" style="min-height:34px">'+(c.on?'وقفه':'شغّله')+'</button>'
        +'<button class="ghost" data-cpd="'+esc(c.id)+'" type="button" style="min-height:34px;color:#b00">امسح</button></div></div>';
    });
    h+='<div style="border:1px dashed #cfdcc0;border-radius:12px;padding:12px;margin-top:8px"><b>كوبون جديد</b>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">'
      +'<input id="cp-code" placeholder="الكود (EID10)" dir="ltr" style="width:130px;min-height:40px;padding:8px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<select id="cp-kind" style="min-height:40px;padding:8px;border:1px solid #d8d8d8;border-radius:8px;font:inherit"><option value="pct">نسبة ٪</option><option value="amount">مبلغ</option></select>'
      +'<input id="cp-val" placeholder="القيمة" inputmode="numeric" style="width:90px;min-height:40px;padding:8px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<input id="cp-max" placeholder="أقصى استخدام" inputmode="numeric" style="width:120px;min-height:40px;padding:8px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<input id="cp-exp" type="date" aria-label="تاريخ الانتهاء" style="min-height:40px;padding:8px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<button class="primary" id="cp-add" type="button" style="min-height:40px">أضف</button></div>'
      +'<p class="muted" style="margin:8px 0 0">الكوبون بيتحقق منه عند الحجز، وعدد استخداماته بيتحسب من الطلبات نفسها (الطلب الملغي مش بيتحسب).</p></div>';
    box.innerHTML=h;
  }
  function loadCoupons(){
    api('ext2/coupons').then(function(j){
      if(!j||!j.ok)return;
      S.coupons=j.items||[];renderCoupons();
    }).catch(function(){});
  }
  function savePkg(id,patch){
    var cur=(S.pkgs||[]).filter(function(x){return String(x.id)===String(id);})[0]||{};
    post('ext2/pkgs/save',{item:Object.assign({},cur,patch,{id:id})}).then(function(j){
      if(j&&j.ok){S.pkgs=j.items||[];renderPkgs();toast('الباقة اتحفظت');}else{toast((j&&j.error)||'مش قادر أحفظ');}
    }).catch(function(){toast('مش قادر أحفظ');});
  }
  function saveCoupon(id,patch){
    var cur=(S.coupons||[]).filter(function(x){return String(x.id)===String(id);})[0]||{};
    post('ext2/coupons/save',{item:Object.assign({},cur,patch,{id:id})}).then(function(j){
      if(j&&j.ok){loadCoupons();toast('الكوبون اتحفظ');}else{toast((j&&j.error)||'مش قادر أحفظ');}
    }).catch(function(){toast('مش قادر أحفظ');});
  }

  /* ---------- التوصيل ---------- */
  document.addEventListener('change',function(e){
    var t=e.target;if(!t)return;
    if(t.getAttribute&&t.getAttribute('data-sp')){
      var id=t.getAttribute('data-sp'),par=t.value;
      post('ext2/sections/parent',{id:id,parent:par}).then(function(j){
        if(j&&j.ok){S.sections=j.rows||[];renderSections();toast(j.drafted?'اتحفظ في مسودة الأقسام — انشره من شاشة الأقسام':'القسم الأب اتحدّث');}
        else{toast((j&&j.error)||'مش قادر أحفظ');loadSections();}
      }).catch(function(){toast('مش قادر أحفظ');});
      return;
    }
    if(t.getAttribute&&t.getAttribute('data-pm')){setPrice(t.getAttribute('data-pm'),'model','',t.value);return;}
    if(t.getAttribute&&t.getAttribute('data-pp')){setPrice(t.getAttribute('data-pp'),'part',t.getAttribute('data-pn'),t.value);return;}
    if(t.getAttribute&&t.getAttribute('data-pkp')){savePkg(t.getAttribute('data-pkp'),{price:t.value});return;}
  },true);
  document.addEventListener('click',function(e){
    var t=e.target&&e.target.closest?e.target.closest('[data-pkt],[data-pkd],[data-cpt],[data-cpd],#pk-add,#cp-add,#catprevbtn,#catapply,#catcancel,#catlock,#catsearchbtn'):null;
    if(!t)return;
    if(t.id==='catlock'){e.preventDefault();var want=!S.locked;
      post('ext2/cardb/lock',{locked:want}).then(function(j){
        if(j&&j.ok){S.locked=j.locked!==false;renderLock();toast(S.locked?'الأسعار اتقفلت':'الأسعار اتفتحت');}
        else{toast((j&&j.error)||'مش قادر');}
      }).catch(function(){toast('مش قادر');});return;}
    if(t.id==='catprevbtn'){e.preventDefault();doPreview();return;}
    if(t.id==='catapply'){e.preventDefault();doApply();return;}
    if(t.id==='catcancel'){e.preventDefault();S.preview=null;S.csv='';var b=$('catprev');if(b)b.innerHTML='';return;}
    if(t.id==='catsearchbtn'){e.preventDefault();S.q=($('catq')||{}).value||'';loadCars();return;}
    if(t.id==='pk-add'){e.preventDefault();
      var ar=($('pk-ar')||{}).value||'',en=($('pk-en')||{}).value||'',parts=(($('pk-parts')||{}).value||'').split('|'),price=($('pk-price')||{}).value||'';
      if(!ar.trim()){toast('اكتب اسم الباقة');return;}
      post('ext2/pkgs/save',{item:{ar:ar,en:en,parts:parts,price:price,on:true}}).then(function(j){
        if(j&&j.ok){S.pkgs=j.items||[];renderPkgs();toast('الباقة اتضافت');}else{toast((j&&j.error)||'مش قادر');}
      }).catch(function(){toast('مش قادر');});return;}
    if(t.id==='cp-add'){e.preventDefault();
      post('ext2/coupons/save',{item:{code:($('cp-code')||{}).value||'',kind:($('cp-kind')||{}).value||'pct',value:($('cp-val')||{}).value||'',maxUses:($('cp-max')||{}).value||'',expiresAt:($('cp-exp')||{}).value||''}}).then(function(j){
        if(j&&j.ok){loadCoupons();toast('الكوبون اتضاف');}else{toast((j&&j.error)||'مش قادر');}
      }).catch(function(){toast('مش قادر');});return;}
    if(t.getAttribute&&t.getAttribute('data-pkt')){var p=(S.pkgs||[]).filter(function(x){return String(x.id)===String(t.getAttribute('data-pkt'));})[0];if(p)savePkg(p.id,{on:p.on===false});return;}
    if(t.getAttribute&&t.getAttribute('data-pkd')){if(!confirm('تمسح الباقة؟'))return;
      post('ext2/pkgs/delete',{id:t.getAttribute('data-pkd')}).then(function(j){if(j&&j.ok){S.pkgs=j.items||[];renderPkgs();}else{toast((j&&j.error)||'مش قادر');}}).catch(function(){toast('مش قادر');});return;}
    if(t.getAttribute&&t.getAttribute('data-cpt')){var c=(S.coupons||[]).filter(function(x){return String(x.id)===String(t.getAttribute('data-cpt'));})[0];if(c)saveCoupon(c.id,{on:c.on===false});return;}
    if(t.getAttribute&&t.getAttribute('data-cpd')){if(!confirm('تمسح الكوبون؟'))return;
      post('ext2/coupons/delete',{id:t.getAttribute('data-cpd')}).then(function(j){if(j&&j.ok){loadCoupons();}else{toast((j&&j.error)||'مش قادر');}}).catch(function(){toast('مش قادر');});return;}
  },false);
  function boot(force){
    var area=document.querySelector('.area[data-area="catalogdb"]');
    if(!area||(!area.classList.contains('on')&&!force))return;
    loadSections();loadCars();loadPkgs();loadCoupons();
  }
  document.addEventListener('panel-area',function(e){if(e&&e.detail==='catalogdb')setTimeout(function(){boot(true);},60);},false);
  if(document.readyState!=='loading')setTimeout(function(){boot(false);},600);else document.addEventListener('DOMContentLoaded',function(){setTimeout(function(){boot(false);},600);});
})();`;

export const BOOK2_JS = String.raw`(function(){
  var S={sched:null,days:[],orders:[],statuses:[],places:[],filter:'all',place:'all',text:'',notifs:[],unread:0,mail:null};
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function $(id){return document.getElementById(id);}
  function post(p,body){return api(p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{})});}
  var WD=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];

  /* ---------- المواعيد ---------- */
  function renderSched(){
    var box=$('bkform');if(!box)return;
    var s=S.sched||{};
    var days=WD.map(function(n,i){
      var on=(s.workdays||[]).indexOf(i)>-1;
      return '<label style="display:inline-flex;gap:6px;align-items:center;border:1px solid #d8d8d8;border-radius:10px;padding:8px 12px;margin:0 0 6px 6px;font-size:14px;cursor:pointer">'
        +'<input type="checkbox" data-wd="'+i+'"'+(on?' checked':'')+' style="accent-color:#8CC63E">'+WD[i]+'</label>';
    }).join('');
    var hol=(s.holidays||[]).map(function(h){
      return '<span style="display:inline-flex;gap:8px;align-items:center;background:#fff5f5;border:1px solid #f0c8c8;border-radius:10px;padding:6px 10px;margin:0 0 6px 6px;font-size:13px">'+esc(h.d)+(h.note?' — '+esc(h.note):'')+'<button type="button" data-hd="'+esc(h.d)+'" style="background:none;border:0;color:#b00;cursor:pointer;font:inherit">×</button></span>';
    }).join('');
    box.innerHTML='<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">'
      +'<div><label style="font-size:13px;color:#666;display:block;margin-bottom:6px">أيام العمل</label>'+days+'</div>'
      +'<div><label style="font-size:13px;color:#666;display:block;margin-bottom:6px">ساعات العمل</label>'
      +'<div style="display:flex;gap:8px;align-items:center"><input id="bk-from" type="time" value="'+esc((s.hours||{}).from||'10:00')+'" style="min-height:42px;padding:6px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<span>لحد</span><input id="bk-to" type="time" value="'+esc((s.hours||{}).to||'19:00')+'" style="min-height:42px;padding:6px;border:1px solid #d8d8d8;border-radius:8px;font:inherit"></div>'
      +'<label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-size:14px"><input id="bk-closed" type="checkbox"'+(s.closed?' checked':'')+' style="accent-color:#8CC63E"> الحجز مقفول خلاص (استقبال طلبات بس)</label>'
      +'</div></div>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">'
      +'<div><label style="font-size:13px;color:#666;display:block;margin-bottom:6px">عدد السيارات في اليوم — المركز</label>'
      +'<input id="bk-capc" type="number" min="0" max="50" value="'+esc(String(s.capCenter||0))+'" style="width:120px;min-height:42px;padding:6px 10px;border:1px solid #d8d8d8;border-radius:8px;font:inherit"></div>'
      +'<div><label style="font-size:13px;color:#666;display:block;margin-bottom:6px">عدد السيارات في اليوم — الخدمة المنزلية</label>'
      +'<input id="bk-caph" type="number" min="0" max="50" value="'+esc(String(s.capHome||0))+'" style="width:120px;min-height:42px;padding:6px 10px;border:1px solid #d8d8d8;border-radius:8px;font:inherit"></div>'
      +'<div><label style="font-size:13px;color:#666;display:block;margin-bottom:6px">مدة الموعد الواحد</label>'
      +'<select id="bk-slotmin" style="min-height:42px;padding:6px 10px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +[15,30,45,60,90,120].map(function(m){return '<option value="'+m+'"'+(Number(s.slotMin||60)===m?' selected':'')+'>'+m+' دقيقة</option>';}).join('')
      +'</select></div>'
      +'<div><label style="font-size:13px;color:#666;display:block;margin-bottom:6px">عدد السيارات في نفس الموعد</label>'
      +'<input id="bk-slotcap" type="number" min="1" max="10" value="'+esc(String(s.slotCap||1))+'" style="width:120px;min-height:42px;padding:6px 10px;border:1px solid #d8d8d8;border-radius:8px;font:inherit"></div>'
      +'<div><label style="font-size:13px;color:#666;display:block;margin-bottom:6px">الحجز متاح لحد كام يوم قدام</label>'
      +'<input id="bk-hor" type="number" min="1" max="120" value="'+esc(String(s.horizonDays||45))+'" style="width:120px;min-height:42px;padding:6px 10px;border:1px solid #d8d8d8;border-radius:8px;font:inherit"></div>'
      +'<div><label style="font-size:13px;color:#666;display:block;margin-bottom:6px">أقل مدة قبل الميعاد (ساعات)</label>'
      +'<input id="bk-lead" type="number" min="0" max="72" value="'+esc(String(s.leadHours||0))+'" style="width:120px;min-height:42px;padding:6px 10px;border:1px solid #d8d8d8;border-radius:8px;font:inherit"></div>'
      +'</div>'
      +'<div style="margin-top:12px"><label style="font-size:13px;color:#666;display:block;margin-bottom:6px">أيام إجازة</label>'
      +'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><input id="bk-hd" type="date" style="min-height:42px;padding:6px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<input id="bk-hn" placeholder="سبب (اختياري)" style="min-height:42px;padding:6px 10px;border:1px solid #d8d8d8;border-radius:8px;font:inherit;flex:1;min-width:160px">'
      +'<button class="ghost" id="bk-hadd" type="button" style="min-height:42px">أضف إجازة</button></div>'
      +(hol||'<p class="muted" style="margin:0">مفيش إجازات مسجلة.</p>')+'</div>'
      +'<div style="margin-top:14px;border-top:1px solid #eee;padding-top:12px">'
      +'<label style="font-size:13px;color:#666;display:block;margin-bottom:6px">إيميل إشعارات الحجز</label>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'
      +'<input id="bk-mail" dir="ltr" placeholder="name@example.com" value="'+esc(s.notifyEmail||'')+'" style="flex:1;min-width:200px;min-height:42px;padding:8px 10px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<label style="display:flex;gap:6px;align-items:center;font-size:14px"><input id="bk-mailon" type="checkbox"'+(s.notifyOn!==false?' checked':'')+' style="accent-color:#8CC63E"> ابعت إيميل</label>'
      +'<button class="ghost" id="bk-mailtest" type="button" style="min-height:42px">جرّب الإرسال</button></div>'
      +'<p class="muted" style="margin:8px 0 0">'+(S.mail&&S.mail.configured?('قناة الإرسال شغالة ('+esc(S.mail.via)+').'):'قناة الإرسال مش متظبطة على السيرفر — الإشعار الداخلي شغال، والإيميل هيتسجل «مش متظبط».')+'</p>'
      +'</div>'
      +'<div style="display:flex;gap:8px;margin-top:14px"><button class="primary" id="bk-save" type="button" style="min-height:44px">احفظ المواعيد</button></div>'
      +'<p class="muted" id="bk-note" style="margin:10px 0 0">—</p>';
  }
  function saveSched(){
    var wd=[];Array.prototype.forEach.call(document.querySelectorAll('[data-wd]'),function(c){if(c.checked)wd.push(Number(c.getAttribute('data-wd')));});
    var item={
      workdays:wd,
      hours:{from:($('bk-from')||{}).value||'10:00',to:($('bk-to')||{}).value||'19:00'},
      capCenter:Number(($('bk-capc')||{}).value||0),
      capHome:Number(($('bk-caph')||{}).value||0),
      slotMin:Number(($('bk-slotmin')||{}).value||60),
      slotCap:Number(($('bk-slotcap')||{}).value||1),
      horizonDays:Number(($('bk-hor')||{}).value||45),
      leadHours:Number(($('bk-lead')||{}).value||0),
      closed:!!($('bk-closed')||{}).checked,
      notifyEmail:($('bk-mail')||{}).value||'',
      notifyOn:!!($('bk-mailon')||{}).checked,
      holidays:(S.sched&&S.sched.holidays)||[]
    };
    post('ext2/sched/save',{item:item}).then(function(j){
      if(j&&j.ok){S.sched=j.sched;renderSched();loadDays();toast('المواعيد اتحفظت');}
      else{toast((j&&j.error)||'مش قادر أحفظ');}
    }).catch(function(){toast('مش قادر أحفظ');});
  }
  function renderDays(){
    var box=$('bkdays');if(!box)return;
    var rows=S.days||[];
    if(!rows.length){box.innerHTML='<p class="muted">—</p>';return;}
    var h='<div class="tbox"><table class="mcards"><thead><tr><th>اليوم</th><th>الحالة</th><th>المركز</th><th>المنزلي</th></tr></thead><tbody>';
    rows.forEach(function(d){
      h+='<tr><td data-l="اليوم">'+esc(d.d)+' — '+esc(d.wdAr)+'</td>'
        +'<td data-l="الحالة">'+(d.open?'<span style="color:#2f8f4e">متاح</span>':'<span style="color:#b00">'+(d.holiday?'إجازة':'مقفول')+'</span>')+'</td>'
        +'<td data-l="المركز">'+esc(String(d.center.left))+' متاح من '+esc(String(d.center.cap))+(d.slots&&d.slots.center?(' · مواعيد فاضية '+esc(String(d.slots.center.filter(function(x){return x.free;}).length))):'')+'</td>'
        +'<td data-l="المنزلي">'+esc(String(d.home.left))+' متاح من '+esc(String(d.home.cap))+'</td></tr>';
    });
    h+='</tbody></table></div>';
    box.innerHTML=h;
  }
  function loadDays(){
    api('ext2/avail?days=14').then(function(j){
      if(!j||!j.ok)return;
      S.days=j.days||[];if(j.sched)S.sched=j.sched;renderDays();
    }).catch(function(){});
  }

  /* ---------- الطلبات ---------- */
  function stName(id){var f=(S.statuses||[]).filter(function(x){return x.id===id;})[0];return f?f.ar:id;}
  function renderOrders(){
    var box=$('bkorders');if(!box)return;
    var rows=S.orders||[];
    var chips='<button type="button" data-bf="all" style="min-height:38px;padding:6px 14px;border-radius:18px;border:1px solid '+(S.filter==='all'?'#8CC63E':'#d8d8d8')+';background:'+(S.filter==='all'?'#8CC63E':'#fff')+';font:inherit;cursor:pointer">الكل</button>';
    (S.statuses||[]).forEach(function(s){
      chips+='<button type="button" data-bf="'+esc(s.id)+'" style="min-height:38px;padding:6px 14px;border-radius:18px;border:1px solid '+(S.filter===s.id?'#8CC63E':'#d8d8d8')+';background:'+(S.filter===s.id?'#8CC63E':'#fff')+';font:inherit;cursor:pointer">'+esc(s.ar)+'</button>';
    });
    var h='<div style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px">'+chips+'</div>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px;align-items:center">'
      +'<select id="bk-place" style="min-height:40px;padding:6px 10px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<option value="all">كل الأماكن</option><option value="center"'+(S.place==='center'?' selected':'')+'>الفرع</option><option value="home"'+(S.place==='home'?' selected':'')+'>التركيب عند البيت</option></select>'
      +'<input id="bk-q" value="'+esc(S.text)+'" placeholder="اسم أو تليفون أو عربية" style="flex:1;min-width:180px;min-height:40px;padding:6px 10px;border:1px solid #d8d8d8;border-radius:8px;font:inherit">'
      +'<button class="ghost" id="bk-find" type="button" style="min-height:40px">ابحث</button>'
      +'<a class="ghost" id="bk-export" href="/api/admin/ext2/orders/export?status='+encodeURIComponent(S.filter)+'&place='+encodeURIComponent(S.place)+'&text='+encodeURIComponent(S.text)+'" style="min-height:40px;display:inline-flex;align-items:center;padding:0 14px;border:1px solid #d8d8d8;border-radius:8px;text-decoration:none;color:inherit">تصدير CSV</a></div>'
      +'<p class="muted" id="bk-count" style="margin:0 0 8px">'+rows.length+' طلب</p>';
    if(!rows.length)h+='<p class="muted">مفيش طلبات في الفلتر ده.</p>';
    rows.forEach(function(o){
      var btns=(S.statuses||[]).map(function(s){
        var on=String(o.status||'new')===s.id;
        return '<button type="button" data-bs="'+esc(o.id)+'" data-st="'+esc(s.id)+'" style="min-height:36px;padding:6px 12px;border-radius:16px;border:1px solid '+(on?'#8CC63E':'#e0e0e0')+';background:'+(on?'#8CC63E':'#fff')+';font:inherit;font-size:13px;cursor:pointer">'+esc(s.ar)+'</button>';
      }).join('');
      h+='<div style="border:1px solid #e6e6e6;border-radius:12px;padding:12px;margin-bottom:10px">'
        +'<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:baseline">'
        +'<b style="font-size:16px">'+esc(o.name||'من غير اسم')+'</b>'
        +'<span class="muted" style="font-size:12px">'+esc(String(o.at||'').slice(0,16).replace('T',' '))+'</span></div>'
        +'<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px;font-size:14px">'
        +(o.phone?'<a href="tel:'+esc(o.phone)+'" style="text-decoration:none">📞 '+esc(o.phone)+'</a>':'')
        +(o.model?'<span>🚗 '+esc(o.model)+'</span>':'')
        +(o.pkg?'<span>📦 '+esc(o.pkg)+'</span>':'')
        +(o.place?'<span>📍 '+(o.place==='home'?'عند البيت':'الفرع')+'</span>':'')
        +(o.date?'<span>📅 '+esc(o.date)+(o.time?(' — '+esc(o.time)):'')+'</span>':(o.time?'<span>🕐 '+esc(o.time)+'</span>':''))
        +(o.coupon?'<span>🎟 '+esc(o.coupon)+'</span>':'')+'</div>'
        +(o.note?'<p class="muted" style="margin:8px 0 0;font-size:14px">'+esc(o.note)+'</p>':'')
        +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">'+btns+'</div></div>';
    });
    box.innerHTML=h;
  }
  function loadOrders(){
    var box=$('bkorders');if(box)box.innerHTML='<p class="muted">بقرا…</p>';
    api('ext2/orders?status='+encodeURIComponent(S.filter)+'&place='+encodeURIComponent(S.place)+'&text='+encodeURIComponent(S.text)).then(function(j){
      if(!j||!j.ok){if(box)box.innerHTML='<p class="err">مش قادر أقرا الطلبات دلوقتي.</p>';return;}
      S.orders=j.items||[];S.statuses=j.statuses||[];renderOrders();
    }).catch(function(){if(box)box.innerHTML='<p class="err">مش قادر أقرا الطلبات دلوقتي.</p>';});
  }
  function setStatus(id,st){
    post('ext2/orders/status',{id:id,status:st}).then(function(j){
      if(j&&j.ok){loadOrders();loadDays();toast('الحالة اتغيّرت');}else{toast((j&&j.error)||'مش قادر');}
    }).catch(function(){toast('مش قادر');});
  }

  /* ---------- الإشعارات ---------- */
  function renderNotifs(){
    var box=$('bknotifs');if(!box)return;
    var rows=S.notifs||[];
    var h='<div style="display:flex;gap:8px;align-items:center;margin:0 0 10px;flex-wrap:wrap"><b style="font-size:15px">'+(S.unread||0)+' جديد</b>'
      +'<button class="ghost" id="bk-nread" type="button" style="min-height:36px">علّم الكل مقروء</button></div>';
    if(!rows.length)h+='<p class="muted">مفيش إشعارات لسه.</p>';
    rows.slice(0,40).forEach(function(n){
      h+='<div style="border:1px solid '+(n.read?'#eee':'#8CC63E')+';border-radius:10px;padding:10px;margin-bottom:8px;background:'+(n.read?'#fff':'#f7fdf1')+'">'
        +'<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b style="font-size:14px">'+esc(n.title)+'</b><span class="muted" style="font-size:11px">'+esc(String(n.at||'').slice(0,16).replace('T',' '))+'</span></div>'
        +'<pre style="margin:6px 0 0;font:inherit;font-size:13px;color:#555;white-space:pre-wrap">'+esc(n.body)+'</pre></div>';
    });
    box.innerHTML=h;
  }
  function loadNotifs(){
    api('ext2/notifs').then(function(j){
      if(!j||!j.ok)return;
      S.notifs=j.items||[];S.unread=j.unread||0;renderNotifs();
    }).catch(function(){});
  }

  document.addEventListener('change',function(e){
    var t=e.target;if(!t)return;
    if(t.id==='bk-place'){S.place=t.value;loadOrders();}
  },true);
  document.addEventListener('click',function(e){
    var t=e.target&&e.target.closest?e.target.closest('[data-bf],[data-bs],[data-hd],#bk-save,#bk-hadd,#bk-mailtest,#bk-find,#bk-nread,#bk-reload'):null;
    if(!t)return;
    if(t.id==='bk-save'){e.preventDefault();saveSched();return;}
    if(t.id==='bk-hadd'){e.preventDefault();
      var d=($('bk-hd')||{}).value||'';if(!d){toast('اختار التاريخ');return;}
      var note=($('bk-hn')||{}).value||'';
      S.sched.holidays=((S.sched&&S.sched.holidays)||[]).filter(function(x){return x.d!==d;}).concat([{d:d,note:note}]);
      renderSched();saveSched();return;}
    if(t.getAttribute&&t.getAttribute('data-hd')){e.preventDefault();
      var dd=t.getAttribute('data-hd');
      S.sched.holidays=((S.sched&&S.sched.holidays)||[]).filter(function(x){return x.d!==dd;});
      renderSched();saveSched();return;}
    if(t.id==='bk-mailtest'){e.preventDefault();
      post('ext2/mail/test',{}).then(function(j){toast(j&&j.ok?'اتبعت — شوف الإيميل':'مش قادر: '+((j&&j.error)||''));}).catch(function(){toast('مش قادر');});return;}
    if(t.id==='bk-find'){e.preventDefault();S.text=($('bk-q')||{}).value||'';loadOrders();return;}
    if(t.id==='bk-reload'){e.preventDefault();loadOrders();loadDays();loadNotifs();return;}
    if(t.id==='bk-nread'){e.preventDefault();post('ext2/notifs/read',{all:true}).then(function(){loadNotifs();}).catch(function(){});return;}
    if(t.getAttribute&&t.getAttribute('data-bf')){e.preventDefault();S.filter=t.getAttribute('data-bf');loadOrders();return;}
    if(t.getAttribute&&t.getAttribute('data-bs')){e.preventDefault();setStatus(t.getAttribute('data-bs'),t.getAttribute('data-st'));return;}
  },false);
  /* شارة الإشعارات: بتظهر في الهيدر على أي شاشة في البانل، مش بس في الحجوزات.
     الحجز الجديد لازم يبان لصاحب المحل وهو في أي شاشة تانية. */
  function badge(n){
    var b=document.getElementById('bkbadge');
    if(!n){if(b)b.remove();return;}
    if(!b){
      var head=document.querySelector('header.top .wrap');
      if(!head)return;
      b=document.createElement('button');
      b.type='button';b.id='bkbadge';
      b.style.cssText='min-height:38px;padding:0 12px;border-radius:999px;border:1px solid #8CC63E;background:#8CC63E;color:#04120b;font:inherit;font-weight:700;cursor:pointer';
      b.addEventListener('click',function(){
        var card=document.querySelector('[data-room="orders"]');
        if(card){card.click();return;}
        if(window.panelAfterShow)window.panelAfterShow('bookings');
        var a=document.querySelector('.area[data-area="bookings"]');
        if(a){document.getElementById('rooms').hidden=true;document.getElementById('homebar').hidden=false;
          Array.prototype.forEach.call(document.querySelectorAll('.area'),function(x){x.classList.remove('on');});
          a.classList.add('on');window.scrollTo(0,0);}
      });
      head.appendChild(b);
    }
    b.textContent='🔔 '+n;
  }
  function boot(force){
    var area=document.querySelector('.area[data-area="bookings"]');
    api('ext2/overview').then(function(j){
      if(!j||!j.ok)return;
      S.sched=j.sched||null;S.mail=j.mail||null;badge(j.unread||0);
      if(area&&(area.classList.contains('on')||force))renderSched();
    }).catch(function(){});
    if(!area||(!area.classList.contains('on')&&!force))return;
    loadDays();loadOrders();loadNotifs();
  }
  document.addEventListener('panel-area',function(e){if(e&&e.detail==='bookings')setTimeout(function(){boot(true);},60);},false);
  if(document.readyState!=='loading')setTimeout(function(){boot(false);},600);else document.addEventListener('DOMContentLoaded',function(){setTimeout(function(){boot(false);},600);});
  /* تحديث الشارة كل دقيقة والنافذة مفتوحة: الحجز ممكن يوصل وهو شغال. */
  setInterval(function(){
    if(document.hidden)return;
    api('ext2/overview').then(function(j){if(j&&j.ok)badge(j.unread||0);}).catch(function(){});
  },60000);
})();`;
