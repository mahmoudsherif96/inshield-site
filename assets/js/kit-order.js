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
    if (on('ship')) lines.push('شحن' + (val('ship') ? ': ' + val('ship') : ''));
    if (on('home')) lines.push('تركيب عند البيت' + (val('home') ? ': ' + val('home') : ''));
    if (on('book')) lines.push('حجز معاد' + (val('book') ? ': ' + val('book') : ''));
    send.href = 'https://wa.me/' + box.getAttribute('data-wa') + '?text=' + encodeURIComponent(lines.join('\n'));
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
