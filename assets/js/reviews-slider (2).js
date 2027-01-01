/* ============================================================
   InShield — قسم تقييمات جوجل (سلايدر)
   مستقل بالكامل: بيقرا assets/data/google-reviews.json وبيبني القسم بنفسه.
   مابيلمسش أي حاجة برة .isr-section، ومايعتمدش على app.js.
   ============================================================ */
(function () {
  'use strict';

  var DATA_URL = '/assets/data/google-reviews.json';
  var AUTOPLAY_MS = 6000;
  var STAR_PATH = 'M10 1.4l2.47 5.02 5.53.79-4.01 3.9.95 5.51L10 13.99 5.06 16.62l.95-5.51-4.01-3.9 5.53-.79z';

  /* اللغة: نفس الكوكي/التخزين اللي app.js بيقرا منه، ومتابعة تغييره من غير ريفريش */
  function readLang() {
    var m = ('; ' + document.cookie).match(/;\s*inshield_lang=(en|ar)(?:;|$)/);
    if (m) return m[1];
    try { var v = localStorage.getItem('inshield-lang'); if (v === 'en' || v === 'ar') return v; } catch (e) {}
    return document.documentElement.lang === 'en' ? 'en' : 'ar';
  }
  var LANG = readLang();
  function T(ar, en) { return LANG === 'en' ? en : ar; }

  /* تواريخ جوجل بتيجي عربي («قبل أسبوعين»). في الإنجليزي بنكتب نفس المعنى
     بالإنجليزي، ولو الصيغة مش معروفة بنسيبها زي ما هي. */
  var AR_NUM = { 'واحد': 1, 'واحدة': 1, 'اثنين': 2, 'اتنين': 2, 'ثلاث': 3, 'تلات': 3, 'أربع': 4, 'اربع': 4, 'خمس': 5, 'ست': 6, 'سبع': 7, 'ثمان': 8, 'تسع': 9, 'عشر': 10 };
  function enDate(s) {
    var t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    if (t === 'اليوم' || t === 'النهاردة') return 'today';
    if (t === 'أمس' || t === 'امبارح') return 'yesterday';
    var m = t.match(/^قبل\s+(.+)$/);
    if (!m) return t;
    var rest = m[1].trim();
    var n = 1;
    var numMatch = rest.match(/^([0-9\u0660-\u0669]+)/);
    if (numMatch) {
      n = Number(numMatch[1].replace(/[\u0660-\u0669]/g, function (d) { return String('\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(d)); }));
    } else {
      var w = rest.split(' ')[0];
      if (AR_NUM[w]) n = AR_NUM[w];
    }
    var unit = function (forms) { return n === 1 ? forms[0] : forms[1]; };
    if (/ساعة|ساعات/.test(rest)) return n + ' ' + unit(['hour', 'hours']) + ' ago';
    if (/يوم|أيام|ايام/.test(rest)) return n + ' ' + unit(['day', 'days']) + ' ago';
    if (/أسبوع|اسبوع|أسابيع|اسابيع/.test(rest)) return n + ' ' + unit(['week', 'weeks']) + ' ago';
    if (/شهر|أشهر|اشهر|شهور/.test(rest)) return n + ' ' + unit(['month', 'months']) + ' ago';
    if (/سنة|سنوات|سنين/.test(rest)) return n + ' ' + unit(['year', 'years']) + ' ago';
    return t;
  }
  /* التاريخ الحقيقي (ISO) هو الأساس: بنحسب «قبل كام» وقت العرض عشان ما يقدمش.
     لو الخانة لسه فيها نص نسبي قديم («قبل أسبوعين») بنسيبه زي ما هو. */
  function isoDays(s) {
    var m = String(s == null ? '' : s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    var then = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var now = new Date();
    var today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    var d = Math.round((today - then) / 86400000);
    return d >= 0 ? d : 0;
  }
  function arAgo(days) {
    if (days <= 0) return 'اليوم';
    if (days === 1) return 'قبل يوم واحد';
    if (days < 7) return days === 2 ? 'قبل يومين' : 'قبل ' + days + ' أيام';
    if (days < 30) {
      var w = Math.max(1, Math.round(days / 7));
      if (w === 1) return 'قبل أسبوع';
      if (w === 2) return 'قبل أسبوعين';
      return 'قبل ' + w + (w <= 10 ? ' أسابيع' : ' أسبوعًا');
    }
    if (days < 365) {
      var mo = Math.max(1, Math.round(days / 30));
      if (mo === 1) return 'قبل شهر';
      if (mo === 2) return 'قبل شهرين';
      return 'قبل ' + mo + (mo <= 10 ? ' أشهر' : ' شهرًا');
    }
    var y = Math.max(1, Math.round(days / 365));
    if (y === 1) return 'قبل سنة';
    if (y === 2) return 'قبل سنتين';
    return 'قبل ' + y + (y <= 10 ? ' سنوات' : ' سنة');
  }
  function enAgo(days) {
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 7) return days + ' days ago';
    if (days < 30) { var w = Math.max(1, Math.round(days / 7)); return w + (w === 1 ? ' week ago' : ' weeks ago'); }
    if (days < 365) { var mo = Math.max(1, Math.round(days / 30)); return mo + (mo === 1 ? ' month ago' : ' months ago'); }
    var y = Math.max(1, Math.round(days / 365));
    return y + (y === 1 ? ' year ago' : ' years ago');
  }
  function dateText(s) {
    var d = isoDays(s);
    if (d !== null) return LANG === 'en' ? enAgo(d) : arAgo(d);
    return LANG === 'en' ? enDate(s) : String(s == null ? '' : s);
  }

  var root = document.querySelector('.isr-section');
  if (!root) return;

  var track = root.querySelector('.isr-track');
  var dotsBox = root.querySelector('.isr-dots');
  var slider = root.querySelector('.isr-slider');
  var prevBtn = root.querySelector('.isr-prev');
  var nextBtn = root.querySelector('.isr-next');
  if (!track || !dotsBox) return;

  var reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var cards = [];
  var dots = [];
  var timer = null;
  var paused = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function starsHTML(rating, extra) {
    var r = Number(rating) || 0;
    var out = '<span class="isr-stars ' + (extra || '') + '" role="img" aria-label="' +
      T('تقييم ' + esc(r) + ' من 5', 'Rated ' + esc(r) + ' out of 5') + '">';
    for (var i = 1; i <= 5; i++) {
      var f = Math.max(0, Math.min(1, r - (i - 1)));
      out += '<span class="isr-st" style="--f:' + Math.round(f * 100) + '%">' +
        '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path class="isr-star-off" d="' + STAR_PATH + '"/></svg>' +
        '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path class="isr-star-on" d="' + STAR_PATH + '"/></svg>' +
        '</span>';
    }
    return out + '</span>';
  }

  function initialOf(name) {
    var s = String(name == null ? '' : name)
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .trim();
    return s ? s.charAt(0).toUpperCase() : '•';
  }

  function cardHTML(rev, i, n) {
    return '<article class="isr-card" role="group" aria-roledescription="' + T('تقييم', 'review') + '" aria-label="' +
        T((i + 1) + ' من ' + n, 'Review ' + (i + 1) + ' of ' + n) + '">' +
      '<div class="isr-who">' +
        '<span class="isr-av" aria-hidden="true">' + esc(initialOf(rev.name)) + '</span>' +
        '<span class="isr-id">' +
          '<span class="isr-name">' + esc(rev.name) + '</span>' +
          '<span class="isr-date">' + esc(dateText(rev.date || '')) + '</span>' +
          starsHTML(rev.rating, 'isr-stars-sm') +
        '</span>' +
      '</div>' +
      (rev.text && String(rev.text).trim() ? '<p class="isr-text">' + esc(rev.text) + '</p>' : '') +
    '</article>';
  }

  /* ---------- الحركة ---------- */
  function currentIndex() {
    var box = track.getBoundingClientRect();
    var mid = box.left + box.width / 2;
    var best = 0, bestDelta = Infinity;
    for (var i = 0; i < cards.length; i++) {
      var r = cards[i].getBoundingClientRect();
      var d = Math.abs(r.left + r.width / 2 - mid);
      if (d < bestDelta) { bestDelta = d; best = i; }
    }
    return best;
  }

  function paint() {
    var i = currentIndex();
    for (var k = 0; k < dots.length; k++) {
      var on = k === i;
      dots[k].classList.toggle('is-on', on);
      dots[k].setAttribute('aria-current', on ? 'true' : 'false');
    }
  }

  function goTo(i, smooth) {
    if (!cards.length) return;
    i = Math.max(0, Math.min(cards.length - 1, i));
    var tr = track.getBoundingClientRect();
    var cr = cards[i].getBoundingClientRect();
    var target = track.scrollLeft + (cr.left - tr.left) - (tr.width - cr.width) / 2;
    var animate = smooth !== false && !(reduceMotion && reduceMotion.matches);
    try {
      track.scrollTo({ left: target, behavior: animate ? 'smooth' : 'auto' });
    } catch (e) {
      track.scrollLeft = target;
    }
    paint();
  }

  function step(delta) {
    var n = cards.length;
    if (!n) return;
    var i = (currentIndex() + delta + n) % n;
    goTo(i, true);
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  function start() {
    stop();
    if (paused || cards.length < 2) return;
    if (reduceMotion && reduceMotion.matches) return;
    if (document.hidden) return;
    timer = setInterval(function () { step(1); }, AUTOPLAY_MS);
  }

  /* ---------- الارتفاع الثابت: أطول كارت بيحدد ارتفاع الكل ---------- */
  function syncHeight() {
    if (!cards.length) return;
    root.style.setProperty('--isr-card-h', 'auto');
    var max = 0;
    for (var i = 0; i < cards.length; i++) {
      cards[i].style.minHeight = '0px';
      max = Math.max(max, cards[i].offsetHeight);
    }
    root.style.setProperty('--isr-card-h', max + 'px');
    for (var j = 0; j < cards.length; j++) cards[j].style.minHeight = '';
  }

  /* ---------- البناء ---------- */
  function render(data) {
    LAST = data;
    var list = (data && data.reviews ? data.reviews : []).slice();
    if (!data || data.rotate !== 'all') {
      list = list.filter(function (r) { return r.text && String(r.text).trim(); });
    }
    if (!list.length) { root.hidden = true; return; }
    root.hidden = false;

    track.innerHTML = list.map(function (r, i) { return cardHTML(r, i, list.length); }).join('');
    cards = [].slice.call(track.children);

    dotsBox.innerHTML = list.map(function (r, i) {
      return '<button type="button" class="isr-dot" data-isr-go="' + i +
        '" aria-label="' + T('تقييم ' + (i + 1) + ' من ' + list.length, 'Review ' + (i + 1) + ' of ' + list.length) + '" aria-current="false"></button>';
    }).join('');
    dots = [].slice.call(dotsBox.children);

    /* سطر الملخص كله من نفس الملف: الرقم، العدد، اللينك، الاسم */
    var ratingEl = root.querySelector('.isr-rating');
    var countEl = root.querySelector('.isr-count-n');
    var aggStars = root.querySelector('.isr-agg-stars');
    var linkEl = root.querySelector('.isr-cta');
    var listingEl = root.querySelectorAll('.isr-listing');
    var rating = typeof data.rating === 'number' ? data.rating : null;
    var count = typeof data.count === 'number' ? data.count : null;

    if (ratingEl) ratingEl.textContent = rating === null ? '' : String(rating);
    if (countEl) countEl.textContent = count === null ? '' : String(count);
    if (aggStars) aggStars.innerHTML = rating === null ? '' : starsHTML(rating, '');
    if (linkEl && data.url) linkEl.setAttribute('href', data.url);
    for (var k = 0; k < listingEl.length; k++) listingEl[k].textContent = data.listing || '';

    dots.forEach(function (d) {
      d.addEventListener('click', function () { goTo(Number(d.getAttribute('data-isr-go')), true); start(); });
    });
    if (prevBtn) prevBtn.addEventListener('click', function () { step(-1); start(); });
    if (nextBtn) nextBtn.addEventListener('click', function () { step(1); start(); });

    track.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft') { e.preventDefault(); step(1); start(); }
      else if (k === 'ArrowRight') { e.preventDefault(); step(-1); start(); }
      else if (k === 'Home') { e.preventDefault(); goTo(0, true); start(); }
      else if (k === 'End') { e.preventDefault(); goTo(cards.length - 1, true); start(); }
    });

    var scrollT = null;
    track.addEventListener('scroll', function () {
      clearTimeout(scrollT);
      scrollT = setTimeout(function () { paint(); start(); }, 120);
    }, { passive: true });

    if (slider) {
      slider.addEventListener('pointerenter', function () { paused = true; stop(); });
      slider.addEventListener('pointerleave', function () { paused = false; start(); });
    }
    root.addEventListener('focusin', function () { paused = true; stop(); });
    root.addEventListener('focusout', function () {
      setTimeout(function () {
        if (!root.contains(document.activeElement)) { paused = false; start(); }
      }, 0);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    if (reduceMotion && reduceMotion.addEventListener) {
      reduceMotion.addEventListener('change', start);
    }

    paintAria();
    paintNote();
    syncHeight();
    paint();
    start();
  }

  /* أسماء الأزرار للقارئ الشاشي: بتتكتب مع كل رسم، وبتتغير مع اللغة */
  /* ملاحظة واحدة في الإنجليزي: التقييمات مكتوبة زي ما العملاء كتبوها على جوجل.
     النص نفسه ما بيتلمسش وما بيتترجمش. */
  function paintNote() {
    var host = root.querySelector('.isr-panel') || root;
    var note = root.querySelector('.isr-note');
    if (LANG !== 'en') { if (note && note.parentNode) note.parentNode.removeChild(note); return; }
    if (note) return;
    note = document.createElement('p');
    note.className = 'isr-note';
    note.setAttribute('style', 'margin:10px 0 0;font-size:13px;color:rgba(255,255,255,.55);text-align:start');
    note.textContent = 'Reviews are shown as customers wrote them on Google, in Arabic.';
    host.insertBefore(note, host.firstChild);
  }

  function paintAria() {
    var pv = root.querySelector('.isr-prev'), nx = root.querySelector('.isr-next');
    if (pv) pv.setAttribute('aria-label', T('التقييم السابق', 'Previous review'));
    if (nx) nx.setAttribute('aria-label', T('التقييم التالي', 'Next review'));
    var tr = root.querySelector('.isr-track');
    if (tr) tr.setAttribute('aria-label', T('تقييمات العملاء على جوجل', 'Customer reviews on Google'));
    var dt = root.querySelector('.isr-dots');
    if (dt) dt.setAttribute('aria-label', T('التنقل بين التقييمات', 'Move between reviews'));
  }
  paintAria();
  paintNote();

  /* اللغة اتغيرت من زرار اللغة: نعيد رسم القسم كله باللغة الجديدة */
  var LAST = null;
  document.addEventListener('inshield:lang', function () {
    LANG = readLang();
    paintAria();
    paintNote();
    if (LAST) render(LAST);
  });

  var resizeT = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () { syncHeight(); paint(); }, 150);
  });

  if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
    document.fonts.ready.then(syncHeight);
  }

  fetch(DATA_URL, { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(render)
    .catch(function () { root.hidden = true; });
})();

