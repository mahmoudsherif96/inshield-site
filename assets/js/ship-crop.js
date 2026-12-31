/* شريحة الشحن على الموبايل: السلايدر بيحط object-position:50% 50% على الصورة
   inline، والاقتصاص المركزي بيقصّ اللوجو من فوق. الصورة الطولية فيها اللوجو
   عند ٢٠٪ والخريطة لحد ٦٧٪، فبنبدأ من ٣٥٪ على الموبايل بس. بنراقب الستايل
   نفسه لأن السلايدر بيعيد كتابته مع كل نقلة. (ملف خارجي لأن الـCSP بيمنع
   السكربتات اللي جوه الصفحة.) */
(function () {
  'use strict';
  function isShip(im) { return (im.getAttribute('src') || '').indexOf('ship-m') > -1; }
  function fixOne(im) {
    if (window.innerWidth > 899 || !isShip(im)) return;
    if (im.style.getPropertyValue('object-position') !== '50% 35%') {
      im.style.setProperty('object-position', '50% 35%', 'important');
    }
  }
  function fixAll() {
    var ims = document.querySelectorAll('.hs-img');
    for (var i = 0; i < ims.length; i++) fixOne(ims[i]);
  }
  function observe() {
    var ims = document.querySelectorAll('.hs-img');
    for (var i = 0; i < ims.length; i++) (function (im) {
      if (im.getAttribute('data-pf')) return;
      im.setAttribute('data-pf', '1');
      new MutationObserver(function () { fixOne(im); }).observe(im, { attributes: true, attributeFilter: ['style'] });
      fixOne(im);
    })(ims[i]);
  }
  function boot() { fixAll(); observe(); }
  document.addEventListener('DOMContentLoaded', boot);
  window.addEventListener('load', boot);
  window.addEventListener('resize', fixAll);
  var n = 0, t = setInterval(function () { boot(); if (++n > 20) clearInterval(t); }, 250);
})();
