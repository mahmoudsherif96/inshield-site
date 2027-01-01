/* ---------- قبل/بعد: مقبض السحب ----------
   المكوّن ده بيخدم سكشن «قبل/بعد» اللي السيرفر بيرسمه (worker/beforeafter.js).
   ملف خارجي مش سكربت inline لأن الـCSP على الموقع بيمنع inline.

   الصورة اللي تحت كاملة، واللي فوق بتتقص بـclip-path، فمفيش أي تحميل زيادة
   ولا تشويه في أبعاد الصورة. المقبض بيشتغل بالماوس واللمس وأسهم الكيبورد. */
(function () {
  'use strict';

  function setup(stage) {
    var clip = stage.querySelector('[data-ba-clip]');
    var handle = stage.querySelector('[data-ba-handle]');
    if (!clip || !handle) return;

    var pos = 50;
    var dragging = false;

    function apply(p) {
      p = Math.max(0, Math.min(100, p));
      pos = p;
      /* من الشمال لليمين: اللي بيتقص هو الجزء اللي على اليمين من المقبض */
      clip.style.clipPath = 'inset(0 ' + (100 - p) + '% 0 0)';
      handle.style.left = p + '%';
      handle.setAttribute('aria-valuenow', String(Math.round(p)));
    }

    function pct(ev) {
      var r = stage.getBoundingClientRect();
      if (!r.width) return 50;
      var x = (ev.clientX == null ? 0 : ev.clientX) - r.left;
      return (x / r.width) * 100;
    }

    stage.addEventListener('pointerdown', function (ev) {
      if (ev.button != null && ev.button !== 0) return;
      dragging = true;
      try { stage.setPointerCapture(ev.pointerId); } catch (e) {}
      apply(pct(ev));
      ev.preventDefault();
    });
    stage.addEventListener('pointermove', function (ev) {
      if (dragging) apply(pct(ev));
    });
    function stop() { dragging = false; }
    stage.addEventListener('pointerup', stop);
    stage.addEventListener('pointercancel', stop);
    stage.addEventListener('pointerleave', stop);

    handle.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if (k === 'ArrowLeft' || k === 'ArrowDown') { apply(pos - 4); ev.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'ArrowUp') { apply(pos + 4); ev.preventDefault(); }
      else if (k === 'Home') { apply(0); ev.preventDefault(); }
      else if (k === 'End') { apply(100); ev.preventDefault(); }
    });

    apply(50);
  }

  function run() {
    var all = document.querySelectorAll('[data-ba-stage]');
    for (var i = 0; i < all.length; i++) {
      if (all[i].getAttribute('data-ba-ready') === '1') continue;
      all[i].setAttribute('data-ba-ready', '1');
      setup(all[i]);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
