/* ============================================================
   InShield — search that works before the catalogue arrives.

   The app's own search only binds after it has downloaded
   /assets/data/catalogue.json (~1 MB) plus the pages manifest and
   kit-cards, and if any of those fetches fails on a weak phone it
   never binds at all: the header search, the search sheet and the
   /search page stay dead. This file runs on its own, straight from
   the index the page already carries inline (window.INSHIELD_SINDEX),
   so typing shows results immediately with no network at all.

   Nothing here changes how the fields look: it only fills the
   existing result boxes (#headSearchResults, #sheetResults) and,
   on /search only, draws the page's own form + card grid when the
   app has not drawn it yet.
   ============================================================ */
(function () {
  if (window.__insQuickSearch) return;
  window.__insQuickSearch = true;

  var IDX = window.INSHIELD_SINDEX || [];
  var ROWS = [];
  var READY = false;
  var pending = '';   /* last thing typed before the index arrived */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* same folding the app uses for Arabic: alef/ya/ta-marbuta variants,
     diacritics, tatweel and punctuation all collapse to plain letters */
  function norm(s) {
    return String(s || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\u0623\u0625\u0622\u0671\u0621\u0624\u0626]/g, '\u0627')
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/[^a-z0-9\u0621-\u063A\u0641-\u064A ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function setIndex(list) {
    if (!list || !list.length) return;
    ROWS = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!r || !r[0]) continue;
      ROWS.push({ href: r[0], ar: r[1], lat: r[2], name: r[3], yrs: r[4],
        hay: norm([r[1], r[2], r[3]].join(' ')) });
    }
    READY = ROWS.length > 0;
    if (READY && pending) { refreshAll(pending); pending = ''; }
  }

  /* the index rides inline in the page; this is the fallback for the
     case where that inline copy did not run (or an older cached page) */
  function loadIndex() {
    setIndex(IDX);
    if (READY) return;
    try {
      var cached = localStorage.getItem('inshield.qidx');
      if (cached) { setIndex(JSON.parse(cached)); if (READY) return; }
    } catch (e) {}
    try {
      fetch('/assets/data/search-index.json', { cache: 'force-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j) return;
          setIndex(j);
          try { localStorage.setItem('inshield.qidx', JSON.stringify(j)); } catch (e) {}
        })
        .catch(function () {});
    } catch (e) {}
  }

  function isEn() {
    return (document.documentElement.getAttribute('lang') || 'ar').slice(0, 2) === 'en';
  }

  function find(q) {
    var w = norm(q);
    if (!w) return [];
    var words = w.split(' ');
    var hits = [];
    for (var i = 0; i < ROWS.length; i++) {
      var ok = true;
      for (var j = 0; j < words.length; j++) {
        if (ROWS[i].hay.indexOf(words[j]) === -1) { ok = false; break; }
      }
      if (ok) hits.push(ROWS[i]);
    }
    return hits;
  }

  function nameHTML(r, cls) {
    if (isEn()) {
      return '<span class="nm ' + cls + '"><bdi dir="ltr">' + esc(r.lat + ' ' + r.name) + '</bdi></span>';
    }
    return '<span class="nm ' + cls + '"><span class="nm-ar">' + esc(r.ar + ' ' + r.name) + '</span>' +
      '<span class="nm-lat" dir="ltr">' + esc(r.lat + ' ' + r.name) + '</span></span>';
  }

  /* the header box and the search sheet: a list of .sr-item rows,
     exactly the markup the app itself renders there */
  function listHTML(q) {
    var hits = find(q);
    if (!hits.length) {
      return '<div class="sr-empty-wrap"><p class="sr-empty">' +
        esc(isEn() ? 'No kit matches "' + q + '". Ask us and we will make it.' : 'مفيش كيت مطابق لـ «' + q + '». اسألنا ونعملهولك.') +
        '</p></div>';
    }
    var out = '';
    for (var i = 0; i < hits.length && i < 40; i++) {
      out += '<a class="sr-item" href="' + esc(hits[i].href) + '">' +
        '<span>' + nameHTML(hits[i], 'sr-name') + '</span>' +
        '<span class="sr-years" dir="ltr">' + esc(hits[i].yrs) + '</span></a>';
    }
    return out;
  }

  var FIELDS = [];
  var PAINTERS = [];

  function paintField(inp, box) {
    var q = (inp.value || '').trim();
    if (!q) { box.hidden = true; box.innerHTML = ''; return; }
    if (!READY) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = listHTML(q);
    box.hidden = false;
  }

  function refreshAll(q) {
    for (var i = 0; i < FIELDS.length; i++) {
      var f = FIELDS[i];
      if (!(f.inp.value || '').trim()) f.inp.value = q;
      paintField(f.inp, f.box);
    }
    for (var j = 0; j < PAINTERS.length; j++) { try { PAINTERS[j](); } catch (e) {} }
  }

  function bindField(inputId, boxId) {
    var inp = document.getElementById(inputId);
    var box = document.getElementById(boxId);
    if (!inp || !box || inp.__insQuick) return;
    inp.__insQuick = true;
    FIELDS.push({ inp: inp, box: box });
    inp.addEventListener('input', function () { paintField(inp, box); });
    inp.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var first = box.querySelector('.sr-item');
      if (first) { location.href = first.getAttribute('href'); }
    });
  }

  /* /search: if the app has not drawn the page yet (slow or dead
     catalogue), draw the same form and a card grid from the index.
     When the app finally boots it replaces this with its own page. */
  var drewFast = false;
  function drawSearchPage() {
    if (location.pathname.replace(/\/+$/, '') !== '/search') return;
    var host = document.getElementById('view-app');
    if (!host) return;
    /* the app draws its own /search page with class .search-page; if it is
       there (or arrives later) we stay out of the way */
    if (host.querySelector('.search-page')) return;
    if (!host.querySelector('.search-page')) {
      host.innerHTML = '<div class="wrap page search-page">' +
        '<h1 class="sp-h">' + esc(isEn() ? 'Protection kit search — InShield' : 'بحث قطع الحماية — إن شيلد') + '</h1>' +
        '<form class="hero-search sp-form" id="spForm" role="search">' +
          '<input id="spInput" type="search" dir="auto" autocomplete="off" placeholder="' +
            esc(isEn() ? 'Search a make or model…' : 'دور على ماركة أو موديل…') + '" aria-label="' +
            esc(isEn() ? 'Search' : 'بحث') + '">' +
          '<button type="submit" class="hs-go" aria-label="' + esc(isEn() ? 'Search' : 'بحث') + '">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0-2a8 8 0 1 0 4.9 14.3l4.4 4.4 1.4-1.4-4.4-4.4A8 8 0 0 0 10 2Z"/></svg>' +
          '</button>' +
        '</form>' +
        '<div class="sp-bar"><span class="sp-count" id="spCount"></span></div>' +
        '<div class="sp-grid" id="spGrid"></div>' +
        '<p class="sp-none" id="spNone" hidden>' + esc(isEn() ? 'Nothing matches. Ask us.' : 'مفيش نتيجة. اسألنا.') + '</p>' +
        '</div>';
    }
    var inp = document.getElementById('spInput');
    var grid = document.getElementById('spGrid');
    if (!inp || !grid) return;
    if (!drewFast) { PAINTERS.push(function () { paint(); }); }
    drewFast = true;
    var cnt = document.getElementById('spCount');
    var none = document.getElementById('spNone');
    if (!inp || !grid) return;

    function paint() {
      if (!inp.isConnected) { PAINTERS.length = 0; return; }
      var q = (inp.value || '').trim();
      var hits = q ? find(q) : ROWS;
      cnt.innerHTML = '<b>' + hits.length + '</b> ' + esc(isEn() ? 'kits' : 'كيت');
      var out = '';
      for (var i = 0; i < hits.length && i < 120; i++) {
        out += '<a class="sp-card" href="' + esc(hits[i].href) + '">' +
          nameHTML(hits[i], 'sp-name') +
          '<span class="sp-years" dir="ltr">' + esc(hits[i].yrs) + '</span></a>';
      }
      grid.innerHTML = out;
      grid.hidden = !hits.length;
      none.hidden = !!hits.length;
    }
    inp.addEventListener('input', paint);
    var f = document.getElementById('spForm');
    if (f) f.addEventListener('submit', function (e) { e.preventDefault(); paint(); });
    paint();
  }

  /* small hook so the fast page can be drawn on demand (also how the
     live check proves the path works without waiting for a stalled app) */
  window.__insDrawFastSearch = function () { try { drawSearchPage(); return true; } catch (e) { return String(e); } };

  /* /search?q=... : the header box sends the words in the URL, and the page
     used to land with the words thrown away. Put them in whichever field is
     on the page (the app's #rQ or our own) once it exists. */
  function applyQueryParam() {
    if (location.pathname.replace(/\/+$/, '') !== '/search') return;
    var q = '';
    try { q = (new URLSearchParams(location.search).get('q') || '').trim(); } catch (e) {}
    if (!q) return;
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      var f = document.getElementById('rQ') || document.getElementById('spInput');
      if (f) {
        clearInterval(iv);
        if ((f.value || '').trim()) return;
        f.value = q;
        f.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      if (tries > 20) clearInterval(iv);
    }, 500);
  }

  function boot() {
    try { bindField('headSearch', 'headSearchResults'); } catch (e) {}
    try { bindField('sheetSearch', 'sheetResults'); } catch (e) {}
    try { drawSearchPage(); } catch (e) {}
    try { loadIndex(); } catch (e) {}
    try { applyQueryParam(); } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* the app replaces #view-app when it finally boots; if it boots after us
     and its own page somehow did not land, put the fast page back */
  /* Watch for the app not showing up. On a normal load it draws /search
     in under a second and we stay out; if the catalogue stalls or fails,
     this puts a working search page there instead of a bare heading. */
  var tries = 0;
  var iv = setInterval(function () {
    tries++;
    if (tries > 20) { clearInterval(iv); return; }
    if (location.pathname.replace(/\/+$/, '') !== '/search') { clearInterval(iv); return; }
    var host = document.getElementById('view-app');
    if (!host) return;
    if (host.querySelector('.search-page')) { clearInterval(iv); return; }
    try { drawSearchPage(); } catch (e) {}
    if (document.getElementById('spInput')) clearInterval(iv);
  }, 1500);
})();
