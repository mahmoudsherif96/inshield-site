/* ============================================================
   InShield — make the site's own brand/model pickers open on a phone.
   The chooser opens a picker on the field's "focus" event only, so once
   the field is already focused a tap does nothing and the picker looks
   dead. This re-fires that open when the picker is still closed after a
   tap. No markup, no data, no other control touched.
   ============================================================ */
(function () {
  if (window.__inshieldPicker) return;
  window.__inshieldPicker = true;

  function popFor(inp) {
    return document.getElementById(inp.id.replace(/Inp$/, 'Pop'));
  }

  function nudge(inp) {
    var pop = popFor(inp);
    if (pop && pop.hidden && !inp.disabled) {
      inp.dispatchEvent(new FocusEvent('focus', { bubbles: false }));
    }
  }

  document.addEventListener('pointerdown', function (e) {
    var t = e.target;
    var inp = t && t.closest ? t.closest('.sel-inp') : null;
    if (inp) nudge(inp);
  }, true);

  document.addEventListener('click', function (e) {
    var t = e.target;
    var inp = t && t.closest ? t.closest('.sel-inp') : null;
    if (!inp) return;
    /* the field's blur handler closes the list 120ms later; if that just
       swallowed the open, put it back */
    setTimeout(function () { nudge(inp); }, 170);
  }, true);
})();
