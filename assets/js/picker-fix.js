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

  function start() {
    unclip();
    /* the chooser is rebuilt when the catalogue lands */
    new MutationObserver(function () { unclip(); })
      .observe(document.body, { childList: true, subtree: false });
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
