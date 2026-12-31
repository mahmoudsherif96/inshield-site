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

  function start() {
    unclip();
    fitAz();
    /* the chooser and the screens letter row are rebuilt when data lands */
    var t = null;
    new MutationObserver(function () {
      if (t) return;
      t = setTimeout(function () { t = null; unclip(); fitAz(); }, 80);
    }).observe(document.body, { childList: true, subtree: true });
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
