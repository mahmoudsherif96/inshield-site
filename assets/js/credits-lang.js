/* صفحة حقوق الصور: العربي والإنجليزي في نفس الملف، والظاهر واحد بس.
   الصفحة دي ما بتعديش على app.js في تجهيز اللغة، والسيرفر بيرد من كاش مشترك
   فممكن يجي HTML بلغة تانية - فبنقرا اختيار الزائر هنا وبنطبّقه على <html>. */
(function () {
  'use strict';
  function read() {
    var m = ('; ' + document.cookie).match(/;\s*inshield_lang=(en|ar)(?:;|$)/);
    if (m) return m[1];
    try { var v = localStorage.getItem('inshield-lang'); if (v === 'en' || v === 'ar') return v; } catch (e) {}
    return 'ar';
  }
  function apply() {
    var l = read();
    document.documentElement.lang = l;
    document.documentElement.dir = l === 'en' ? 'ltr' : 'rtl';
  }
  apply();
  document.addEventListener('inshield:lang', apply);
  window.addEventListener('pageshow', apply);
})();
