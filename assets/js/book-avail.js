/* الأيام المتاحة على فورم الحجز.
   بيسأل /api/book-options (اللي بيتحسب من مواعيد المحل والطلبات المسجلة)،
   وبيخلي اختيار اليوم على الأيام المتاحة بس، وبيوري أقرب الأيام الجاية.
   الحقول اللي بيملاها لو موجودة في الفورم: #bk-place (مكان التركيب) و
   #bk-pkg (الباقة). لو مش موجودة، بيضيفها بنفسه في آخر الفورم قبل الزرار،
   والقيم بتروح في نفس body الطلب (place / pkg). */
(function () {
  var dateEl = document.getElementById('bk-date');
  if (!dateEl) return;
  var EN = (document.documentElement.lang || '').indexOf('en') === 0;
  var open = {};
  var minD = '', maxD = '';
  function el(id) { return document.getElementById(id); }
  function note(txt) {
    var n = el('bk-days-note');
    if (!n) {
      n = document.createElement('p');
      n.id = 'bk-days-note';
      n.className = 'muted';
      n.style.cssText = 'margin:0;font-size:13px;line-height:1.7';
      var form = el('bkform') || (dateEl.parentNode && dateEl.parentNode.parentNode);
      /* insertBefore بيرمي استثناء لو المرجع مش ابن مباشر للفورم — وحقل اليوم
         ابن مباشر، فكان الاستثناء بيوقف باقي الدالة ويمنع حقول المكان والباقة
         إنها تتولد أصلاً (٢ يناير). بنجرّب المرجع، ولو مش ابن نضيف في الآخر. */
      if (form) {
        var ref = dateEl.parentNode || dateEl;
        if (ref && ref.parentNode === form) form.insertBefore(n, ref);
        else form.appendChild(n);
      }
    }
    n.textContent = txt;
  }
  function fillSelect(id, items, placeholder, label) {
    var s = el(id);
    if (!s) {
      var form = el('bkform');
      if (!form || !items.length) return;
      var wrap = document.createElement('label');
      wrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;font-size:14px;color:#444';
      var span = document.createElement('span');
      span.textContent = label;
      var sel = document.createElement('select');
      sel.id = id;
      sel.style.cssText = 'min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit';
      wrap.appendChild(span); wrap.appendChild(sel);
      var btn = el('bk-send');
      if (btn && btn.parentNode === form) form.insertBefore(wrap, btn); else form.appendChild(wrap);
      s = sel;
    }
    s.innerHTML = '<option value="">' + placeholder + '</option>' + items.map(function (x) {
      return '<option value="' + String(x.value).replace(/"/g, '&quot;') + '">' + String(x.label) + '</option>';
    }).join('');
  }
  /* الوقت: اختيار من مواعيد متاحة بس. المواعيد بتيجي من /api/book-options
     (ساعات الشغل ومدة الموعد ناقص المحجوز)، والسيرفر بيرفض أي وقت مش منها. */
  function fillTimes() {
    var d = open[dateEl.value];
    var sel = el('bk-time');
    if (!sel) {
      var form = el('bkform');
      if (!form) return;
      var wrap = document.createElement('label');
      wrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;font-size:14px;color:#444';
      var cap = document.createElement('span');
      cap.textContent = EN ? 'Time' : 'الوقت';
      sel = document.createElement('select');
      sel.id = 'bk-time';
      sel.style.cssText = 'min-height:48px;padding:12px;border:1px solid #d8d8d8;border-radius:10px;font:inherit';
      wrap.appendChild(cap); wrap.appendChild(sel);
      var send = el('bk-send');
      if (send && send.parentNode === form) form.insertBefore(wrap, send); else form.appendChild(wrap);
    }
    function opts(list, first) {
      return '<option value="">' + first + '</option>' + list.map(function (x) {
        return '<option value="' + x.t + '">' + x.t + '</option>';
      }).join('');
    }
    if (!dateEl.value) { sel.innerHTML = opts([], EN ? 'Pick a day first' : 'اختار اليوم الأول'); return; }
    if (!d || !d.open) { sel.innerHTML = opts([], EN ? 'Closed that day' : 'مقفول اليوم ده'); return; }
    var place = (el('bk-place') || {}).value || 'center';
    var slots = (d.slots && d.slots[place]) || [];
    var free = slots.filter(function (x) { return x.free; });
    if (!free.length) {
      sel.innerHTML = opts([], EN ? 'No free times' : 'مفيش مواعيد فاضية');
      note(EN ? 'That day has no free times left. Pick another day.' : 'اليوم ده مفيش فيه مواعيد فاضية. اختار يوم تاني.');
      return;
    }
    sel.innerHTML = opts(free, EN ? 'Choose a time' : 'اختار الوقت');
    note((EN ? 'Free times: ' : 'المواعيد المتاحة: ') + free.map(function (x) { return x.t; }).join(' · '));
  }
  function apply(opt) {
    var days = (opt && opt.days) || [];
    days.forEach(function (d) { open[d.d] = d; });
    var usable = days.filter(function (d) {
      return d.open && (d.center.left > 0 || d.home.left > 0);
    });
    if (usable.length) {
      minD = usable[0].d;
      maxD = usable[usable.length - 1].d;
      dateEl.min = minD;
      dateEl.max = maxD;
    }
    /* أيام مقفولة بتتشال من الكالندر نفسه: قايمة datalist مش بتقفل التواريخ،
       فبنرفض الاختيار ونقول أقرب الأيام المتاحة. */
    dateEl.addEventListener('change', function () {
      var v = dateEl.value;
      var d = open[v];
      if (!v) return;
      if (!d || !d.open) {
        note(EN ? 'We are closed that day. Pick one of the days below.' : 'إحنا مقفولين اليوم ده. اختار من الأيام المتاحة.');
        dateEl.value = '';
        return;
      }
      if (d.center.left <= 0 && d.home.left <= 0) {
        note(EN ? 'That day is fully booked. Pick another day.' : 'اليوم ده كامل. اختار يوم تاني.');
        dateEl.value = '';
        return;
      }
      fillTimes();
    });
    /* تغيير المكان بيغيّر المواعيد المتاحة (المركز والمنزلي ليهم سعة مختلفة). */
    var placeSel = el('bk-place');
    if (placeSel) placeSel.addEventListener('change', fillTimes);
    if (usable.length) {
      var txt = usable.slice(0, 5).map(function (d) { return d.d + ' (' + d.wdAr + ')'; }).join(' · ');
      note((EN ? 'Next available days: ' : 'أقرب أيام متاحة: ') + txt);
    } else {
      note(EN ? 'No open days in the next weeks. Message us on WhatsApp.' : 'مفيش أيام متاحة في الفترة الجاية. كلّمنا على واتساب.');
    }
    if (opt && opt.packages && opt.packages.length) {
      fillSelect('bk-pkg', opt.packages.map(function (p) { return { value: p.ar, label: (EN && p.en) ? p.en : p.ar }; }),
        EN ? 'Choose a package' : 'اختار الباقة', EN ? 'Package' : 'الباقة');
    }
    fillSelect('bk-place', [
      { value: 'center', label: EN ? 'At the branch' : 'في الفرع' },
      { value: 'home', label: EN ? 'At home' : 'التركيب عند البيت' }
    ], EN ? 'Choose a place' : 'اختار المكان', EN ? 'Place' : 'المكان');
  }
  fetch('/api/book-options?days=45', { headers: { accept: 'application/json' } })
    .then(function (r) { return r.json(); })
    .then(function (j) { if (j && j.ok) apply(j); })
    .catch(function () {});
  /* القيم بتتحقن في الطلب: الفورم بيقرا الحقول اللي بإيديه، فبنضيف حقولنا
     على الـbody من غير ما نلمس كود الفورم. */
  var btn = document.getElementById('bk-send');
  if (btn) {
    var orig = window.fetch;
    window.fetch = function (u, o) {
      try {
        if (String(u).indexOf('/api/order') > -1 && o && o.body && typeof o.body === 'string') {
          var b = JSON.parse(o.body);
          var p = el('bk-place'), k = el('bk-pkg'), tm = el('bk-time');
          if (p && p.value) b.place = p.value;
          if (k && k.value) b.pkg = k.value;
          if (tm && tm.value) b.time = tm.value;
          o = Object.assign({}, o, { body: JSON.stringify(b) });
        }
      } catch (e) {}
      return orig.call(this, u, o);
    };
  }
})();
