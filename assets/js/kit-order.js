/* خيارات الطلب في صفحة الموديل اللي السيرفر بيبعتها: لازم تشتغل من غير app.js
   (التطبيق والكتالوج تقال على شبكة الموبايل). كل اختيار بيتكتب في رسالة الواتساب. */
(function () {
  var box = document.getElementById('kitOrder');
  if (!box) return;
  var all = function (q) { return Array.prototype.slice.call(box.querySelectorAll(q)); };
  var full = box.querySelector('[data-full]');
  var parts = all('[data-part]');
  var opts = all('[data-opt]');
  var send = box.querySelector('[data-send]');
  /* شريط «ابعت اختيارك على واتساب»: لاصق تحت على الموبايل، وعادي تحت بلوك
     الطلب على الديسكتوب (طلب ٢ يناير). بيتبني بس في صفحة فيها بلوك طلب،
     فمستحيل يظهر على صفحات الأقسام. */
  var bar = document.createElement('div');
  bar.className = 'kp-sticky'; bar.id = 'kpSticky';
  bar.innerHTML = '<span class="kp-sticky-n" id="kpStickyN"></span>' +
    '<a class="kp-sticky-go" id="kpStickyGo" href="#" rel="noopener" target="_blank">ابعت اختيارك على واتساب</a>';
  if (box.parentNode) box.parentNode.insertBefore(bar, box.nextSibling);
  function val(name) { var e = box.querySelector('[data-val="' + name + '"]'); return e ? e.value : ''; }
  function on(name) { var e = box.querySelector('[data-opt="' + name + '"]'); return !!e && e.checked; }
  function update() {
    opts.forEach(function (o) {
      var sub = box.querySelector('[data-sub="' + o.getAttribute('data-opt') + '"]');
      if (sub) sub.hidden = !o.checked;
    });
    var chosen = parts.filter(function (p) { return p.checked; }).map(function (p) { return p.value; });
    var lines = [box.getAttribute('data-msg')];
    if (full.checked) lines.push('الطقم الكامل');
    else if (chosen.length) lines.push('القطع: ' + chosen.join('، '));
    if (on('branch')) lines.push('تركيب في الفرع');
    if (on('ship')) lines.push('شحن' + (val('ship') ? ': ' + val('ship') : ''));
    if (on('home')) lines.push('تركيب عند البيت' + (val('home') ? ': ' + val('home') : ''));
    if (on('book')) lines.push('حجز معاد' + (val('book') ? ': ' + val('book') : ''));
    send.href = 'https://wa.me/' + box.getAttribute('data-wa') + '?text=' + encodeURIComponent(lines.join('\n'));
    var go = document.getElementById('kpStickyGo'), n = document.getElementById('kpStickyN');
    if (go) go.href = send.href;
    if (n) {
      /* مفيش شرائح قطع على صفحات الموديلات (قرار محمود، ٢ يناير): الاختيار
         الوحيد «الطقم الكامل»، فالعدّاد بيقول اسمه بدل «مفيش قطع مختارة». */
      if (full.checked && !parts.length) n.textContent = 'مختار: الطقم الكامل';
      else {
        var cnt = full.checked ? parts.length : chosen.length;
        n.textContent = cnt ? ('مختار ' + cnt + ' قطعة') : 'مفيش قطع مختارة';
      }
    }
  }
  full.addEventListener('change', function () {
    parts.forEach(function (p) { p.checked = full.checked; });
    update();
  });
  parts.forEach(function (p) {
    p.addEventListener('change', function () {
      full.checked = parts.every(function (x) { return x.checked; });
      update();
    });
  });
  box.addEventListener('change', update);
  update();
})();
