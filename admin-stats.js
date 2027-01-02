(function(){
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
      +'<div id="refsbox"></div>'
      +'<p class="muted" style="margin-top:12px;font-size:12px">آخر نشر: '+esc((j.lastPublish||'').slice(0,16).replace('T',' ')||'—')+'</p>';
    [].forEach.call(box.querySelectorAll('[data-sd]'),function(b){b.onclick=function(){days=+b.getAttribute('data-sd');load(true);};});
  }
  /* مصادر الزيارات من Cloudflare Web Analytics (نفس اللي في /api/admin/analytics).
     التصنيف هنا في المتصفح، فمفيش أي قراءة زيادة من التخزين ولا صلاحيات جديدة. */
  var REF_NAME=[['google','جوجل'],['bing','بينج'],['facebook','فيسبوك'],['instagram','انستجرام'],['tiktok','تيك توك'],['inshieldprotection.com','تنقّل داخل الموقع'],['','مباشر / من داخل التطبيقات']];
  function refLabel(host){
    var h=String(host||'').toLowerCase();
    for(var i=0;i<REF_NAME.length;i++){ if(REF_NAME[i][0] && h.indexOf(REF_NAME[i][0])>=0) return REF_NAME[i][1]; }
    return host?host:REF_NAME[REF_NAME.length-1][1];
  }
  function drawRefs(j){
    var box2=document.getElementById('refsbox'); if(!box2) return;
    var rows=(j&&j.referers)||[]; if(!rows.length){ box2.innerHTML=''; return; }
    var agg={},total=0;
    rows.forEach(function(r){ var k=refLabel(r.k); agg[k]=(agg[k]||0)+(Number(r.n)||0); total+=Number(r.n)||0; });
    var list=Object.keys(agg).map(function(k){return [k,agg[k]];}).sort(function(a,b){return b[1]-a[1];}).slice(0,8);
    if(!total) { box2.innerHTML=''; return; }
    box2.innerHTML='<h3 style="margin:16px 0 6px;font-size:15px">الزيارات جاية منين (آخر '+esc(days)+' يوم)</h3>'
      + list.map(function(x){
          var pct=Math.round(x[1]*100/total);
          return '<div style="display:flex;align-items:center;gap:8px;border-bottom:1px solid #f2f2f2;padding:7px 0;font-size:14px">'
            +'<span style="flex:0 0 150px">'+esc(x[0])+'</span>'
            +'<span style="flex:1;height:8px;background:#eef4ea;border-radius:6px;overflow:hidden"><i style="display:block;height:8px;width:'+pct+'%;background:#2fb45a"></i></span>'
            +'<b style="flex:0 0 56px;text-align:left">'+esc(x[1])+'</b>'
            +'<span class="muted" style="flex:0 0 40px;text-align:left;font-size:12px">'+pct+'%</span></div>';
        }).join('');
  }
  function loadRefs(){
    api('analytics?days='+days).then(function(j){ drawRefs(j); }).catch(function(){});
  }
  function load(force){
    box=document.getElementById('stbox');if(!box)return;
    if(loaded&&!force)return;
    box.innerHTML='<p class="muted">بقرا…</p>';
    api('stats?days='+days).then(function(j){
      if(!j||!j.ok){box.innerHTML='<p class="err">مش قادر أقرا الأرقام دلوقتي.</p>';return;}
      loaded=true;render(j);loadRefs();
    }).catch(function(){box.innerHTML='<p class="err">مش قادر أقرا الأرقام دلوقتي.</p>';});
  }
  function boot(){var a=document.querySelector('.area[data-area="stats"]');if(a&&a.classList.contains('on'))load();}
  document.addEventListener('panel-area',function(e){
    if(e&&e.detail==='stats')setTimeout(boot,60);
  },false);
  if(document.readyState!=='loading')setTimeout(boot,500);else document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,500);});
})();