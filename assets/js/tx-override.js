/* تعديلات النصوص اللي من اللوحة، بترجع تتطبق بعد أي رسم بيعمله الجافاسكريبت.
   ---------------------------------------------------------------------------
   بعض النصوص على الصفحات (زي نصوص صفحة /guides/screens) مش نص ثابت في الـHTML:
   الصفحة بترسمها من قاموس اللغة (data-i18n) والجافاسكريبت بيكتب النص من جديد
   بعد ما الصفحة تحمّل. يعني لو السيرفر بدّل النص، الرسم بيمسح التبديل.
   السيرفر بيحط التعديلات في <script id="txov">، والملف ده بيرجّع يطبقها بعد كل
   رسم (وكل تغيير لغة)، فاللي في اللوحة هو اللي الزائر بيشوفه. */
(function () {
  var MEM = null;
  var busy = false;
  /* لينك معاينة (?txpv=): التعديلات لسه ما اتنشرتش، فبنجيبها من اللوحة
     بالتوكن ونطبقها هنا. الزائر العادي معندهوش توكن فمش بيشوف حاجة. */
  var PVTOK = '';
  try { PVTOK = new URL(location.href).searchParams.get('txpv') || ''; } catch (e) { PVTOK = ''; }
  function read() {
    if (MEM) return MEM;
    if (PVTOK) return null;
    var el = document.getElementById('txov');
    if (!el) { MEM = {}; return MEM; }
    try { MEM = JSON.parse(el.textContent || '{}') || {}; } catch (e) { MEM = {}; }
    return MEM;
  }
  var PVLOADED = false;
  function loadPreview() {
    if (!PVTOK || PVLOADED) return;
    PVLOADED = true;
    fetch('/api/tx-preview/' + encodeURIComponent(PVTOK), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.ok || !j.items) { MEM = {}; return; }
        MEM = j.items;
        run();
      })
      .catch(function () { MEM = {}; });
  }
  /* المقارنة بتتجاهل علامات الترقيم في آخر النص والمسافات الزيادة: النص
     اللي في الـHTML ساعات من غير نقطة، واللي بيترسم بالجافاسكريبت بنقطة —
     والاتنين نفس الجملة. */
  function norm(t) {
    return String(t || '').replace(/\s+/g, ' ').trim().replace(/[.،,؛;:!\u061F?]+$/, '');
  }
  function run() {
    var m = read();
    if (!m) return;
    var keys = Object.keys(m);
    if (!keys.length) return;
    var byNorm = {};
    for (var ki = 0; ki < keys.length; ki++) byNorm[norm(keys[ki])] = m[keys[ki]];
    var root = document.body;
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var node, jobs = [];
    while ((node = walker.nextNode())) {
      var raw = node.nodeValue || '';
      var t = raw.trim();
      if (!t) continue;
      var val = m[t] !== undefined ? m[t] : byNorm[norm(t)];
      if (val === undefined) continue;
      jobs.push([node, raw, t, val]);
    }
    if (!jobs.length) return;
    busy = true;
    for (var i = 0; i < jobs.length; i++) {
      var n = jobs[i][0], raw = jobs[i][1], t = jobs[i][2], val = jobs[i][3];
      var at = raw.indexOf(t);
      n.nodeValue = at < 0 ? val : raw.slice(0, at) + val + raw.slice(at + t.length);
    }
    busy = false;
  }
  var timer = null;
  function later() { if (busy) return; clearTimeout(timer); timer = setTimeout(run, 100); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { loadPreview(); later(); });
  else { loadPreview(); later(); }
  window.addEventListener('load', later);
  /* الرسم بيتغيّر مع كل تنقّل ومع تبديل اللغة، فالمراقب ده هو اللي بيضمن إن
     التعديل بيرجع يطبق. بنتجاهل التغييرات اللي إحنا عملناها بنفسنا. */
  try {
    new MutationObserver(function () { if (!busy) later(); })
      .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  } catch (e) {}
  /* بعض النصوص بترسم متأخر (قاموس اللغة بيشتغل بعد التحميل)، والمراقب لوحده
     ممكن يفوّت آخر رسم. بنعيد المحاولة كام مرة في أول ثواني الصفحة وبعدها نوقف. */
  var tries = 0;
  var iv = setInterval(function () {
    tries++;
    if (tries > 14) { clearInterval(iv); return; }
    if (!busy) run();
  }, 500);
})();
