/* ============================================================
   InShield — the site's own brand/model pickers on a phone.
   Two things, both needed, nothing else touched:

   1. The chooser card (body.is-home .chooser) carries
      overflow:hidden !important from a cascade layer, so a stylesheet
      !important rule cannot win. Without this the picker opens inside
      the card and is clipped to nothing: the tap works, the user sees
      an empty screen. Setting it inline wins.
   2. The site opens a picker on the field's "focus" event only, so if
      the field is already focused a tap does nothing. This re-fires
      that open when the picker is still closed after a tap.
   ============================================================ */
(function () {
  if (window.__inshieldPicker) return;
  window.__inshieldPicker = true;

  function unclip() {
    var bar = document.getElementById('chooserBar');
    if (!bar) return;
    bar.style.setProperty('overflow', 'visible', 'important');
    var row = document.getElementById('selRow');
    if (row) row.style.setProperty('overflow', 'visible', 'important');
  }

  function popFor(inp) {
    return document.getElementById(inp.id.replace(/Inp$/, 'Pop'));
  }

  function nudge(inp) {
    var pop = popFor(inp);
    if (pop && pop.hidden && !inp.disabled) {
      inp.dispatchEvent(new FocusEvent('focus', { bubbles: false }));
    }
  }


  /* the /screens letter row: its no-wrap comes from a cascade layer, so it
     has to be set inline or the row keeps scrolling sideways on a phone */
  function fitAz() {
    var az = document.getElementById('scrAz');
    if (!az || az.dataset.insFit) return;
    az.dataset.insFit = '1';
    az.style.setProperty('display', 'flex', 'important');
    az.style.setProperty('flex-wrap', 'wrap', 'important');
    az.style.setProperty('overflow', 'visible', 'important');
    az.style.setProperty('justify-content', 'center', 'important');
    az.style.setProperty('gap', '4px', 'important');
    az.style.setProperty('height', 'auto', 'important');
    az.style.setProperty('max-height', 'none', 'important');
    var wide = window.matchMedia('(max-width:759px)').matches;
    [].slice.call(az.children).forEach(function (b) {
      b.style.setProperty('flex', '0 0 auto', 'important');
      if (wide) {
        b.style.setProperty('min-width', '30px', 'important');
        b.style.setProperty('width', 'auto', 'important');
        b.style.setProperty('height', '26px', 'important');
        b.style.setProperty('line-height', '24px', 'important');
        b.style.setProperty('font-size', '11px', 'important');
        b.style.setProperty('padding', '0 3px', 'important');
      }
    });
  }



  /* hero slider: the photo must cover the whole slide and the words sit on a
     glass card over it. The site's own rules win over a plain stylesheet
     !important here, so these go on inline with important. */
  function heroFix() {
    var mq = window.matchMedia('(min-width:760px)').matches;
    var set = function (el, props) {
      if (!el) return;
      for (var k in props) el.style.setProperty(k, props[k], 'important');
    };
    var slides = document.querySelectorAll('#hsSlides .hs-slide');
    for (var i = 0; i < slides.length; i++) {
      var s = slides[i];
      set(s.querySelector('picture.hs-photo'), {
        position: 'absolute', inset: '0', width: '100%', height: '100%',
        margin: '0', 'border-radius': '20px', overflow: 'hidden', background: '#0a1410'
      });
      /* a nearly square photo loses the most to the slide's crop, so its
         top edge is kept: the man in the install slide keeps his head. */
      var im = s.querySelector('img.hs-img');
      if (im) {
        var ar = im.naturalWidth ? (im.naturalHeight / im.naturalWidth) : 1;
        var pos = (!mq && ar >= 0.9 && ar <= 1.15) ? '50% 0%' : '50% 50%';
        set(im, {
          position: 'absolute', inset: '0', width: '100%', height: '100%',
          'object-fit': 'cover', 'object-position': pos
        });
      }
      var b = s.querySelector('.hs-body');
      if (!b) continue;
      set(b, {
        position: 'absolute', 'z-index': '3', display: 'flex', 'flex-direction': 'column',
        'align-items': 'flex-start', 'justify-content': 'center', 'text-align': 'start',
        background: 'rgba(9,19,13,.42)', 'backdrop-filter': 'blur(20px) saturate(1.15)',
        '-webkit-backdrop-filter': 'blur(20px) saturate(1.15)',
        border: '1px solid rgba(255,255,255,.20)', 'box-shadow': 'none', color: '#fff'
      });
      if (mq) {
        set(b, {
          top: '0', bottom: '0', right: '26px', left: 'auto',
          'margin-top': 'auto', 'margin-bottom': 'auto', height: 'max-content',
          width: 'min(44%,560px)', 'max-width': '560px', transform: 'none',
          padding: '26px 30px', 'border-radius': '22px'
        });
      } else {
        set(b, {
          top: 'auto', bottom: '12px', left: '12px', right: '12px', inset: 'auto 12px 12px 12px',
          'margin-top': '0', 'margin-bottom': '0', height: 'auto', width: 'auto',
          'max-width': 'none', transform: 'none', padding: '16px 18px', 'border-radius': '18px'
        });
      }
    }
  }

  /* header search: the round icon opens into the field on tap */
  function headSearch() {
    var w = document.getElementById('headSearchWrap');
    if (!w || w.dataset.hsFix) return;
    w.dataset.hsFix = '1';
    var inp = w.querySelector('#headSearch');
    w.addEventListener('click', function (e) {
      if (w.classList.contains('is-open')) return;
      e.preventDefault();
      w.classList.add('is-open');
      setTimeout(function () { if (inp) inp.focus(); }, 30);
    });
    document.addEventListener('click', function (e) {
      if (!w.contains(e.target)) w.classList.remove('is-open');
    }, true);
    if (inp) inp.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { w.classList.remove('is-open'); inp.blur(); }
    });
  }

  function start() {
    unclip();
    fitAz();
    /* the chooser and the screens letter row are rebuilt when data lands */
    var t = null;
    new MutationObserver(function () {
      if (t) return;
      t = setTimeout(function () { t = null; unclip(); fitAz(); heroFix(); }, 80);
    }).observe(document.body, { childList: true, subtree: true });
    headSearch();
    heroFix();
    setTimeout(heroFix, 400); setTimeout(heroFix, 1200); setTimeout(heroFix, 2600);
    /* the slider is built by the site's script after load and rebuilt on
       resize, so keep the hero honest for the first half minute */
    window.__inshieldHero = heroFix;
    var hn = 0, hiv = setInterval(function () { heroFix(); if (++hn > 40) clearInterval(hiv); }, 700);
    setTimeout(fitAz, 600); setTimeout(fitAz, 1600); setTimeout(fitAz, 3200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  document.addEventListener('pointerdown', function (e) {
    var t = e.target;
    var inp = t && t.closest ? t.closest('.sel-inp') : null;
    if (inp) nudge(inp);
  }, true);

  document.addEventListener('click', function (e) {
    var t = e.target;
    var inp = t && t.closest ? t.closest('.sel-inp') : null;
    if (!inp) return;
    setTimeout(function () { nudge(inp); }, 170);
  }, true);
})();
