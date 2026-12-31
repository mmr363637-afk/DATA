/* ==========================================================================
   refs.js — کنترل‌های خوانندهٔ دوزبانه (بدون هیچ وابستگی خارجی)
   ۱) جابه‌جایی بین «هر دو / فارسی / انگلیسی» — با ذخیرهٔ انتخاب کاربر
   ۲) اندازهٔ متن (کوچک/معمولی/بزرگ)
   ۳) بزرگ‌نمایی تصویر منبع با کلیک
   ۴) جست‌وجو در برگهٔ آرشیو مراجع
   نکته: در حالت تک‌زبانه، ستون پنهان‌شده `hidden` می‌گیرد تا موتور TTS
   (medx-tts.js) آن را نخواند.
   ========================================================================== */
(function () {
  'use strict';

  var MODE_KEY = 'medx.refs.mode.v1';
  var ZOOM_KEY = 'medx.refs.zoom.v1';
  var MODES = ['both', 'fa', 'en'];
  var ZOOMS = ['sm', 'md', 'lg'];

  function store(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }
  function read(key, ok, fallback) {
    try { var v = localStorage.getItem(key); return ok.indexOf(v) > -1 ? v : fallback; }
    catch (e) { return fallback; }
  }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  function applyMode(doc, mode) {
    if (!doc) return;
    doc.setAttribute('data-mode', mode);
    each(doc.querySelectorAll('.rf-cell--en, .rf-head__en, .rf-cap__en'), function (el) {
      el.hidden = mode === 'fa';
    });
    each(doc.querySelectorAll('.rf-cell--fa, .rf-head__fa, .rf-cap__fa'), function (el) {
      el.hidden = mode === 'en';
    });
    each(document.querySelectorAll('[data-rf-mode]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-rf-mode') === mode ? 'true' : 'false');
    });
  }

  function applyZoom(doc, zoom) {
    if (!doc) return;
    doc.setAttribute('data-zoom', zoom);
    each(document.querySelectorAll('[data-rf-zoom]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-rf-zoom') === zoom ? 'true' : 'false');
    });
  }

  function initReader() {
    var doc = document.querySelector('.rf-doc');
    if (!doc) return;

    applyMode(doc, read(MODE_KEY, MODES, doc.getAttribute('data-mode') || 'both'));
    applyZoom(doc, read(ZOOM_KEY, ZOOMS, 'md'));

    each(document.querySelectorAll('[data-rf-mode]'), function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-rf-mode');
        store(MODE_KEY, mode);
        applyMode(doc, mode);
      });
    });
    each(document.querySelectorAll('[data-rf-zoom]'), function (btn) {
      btn.addEventListener('click', function () {
        var zoom = btn.getAttribute('data-rf-zoom');
        store(ZOOM_KEY, zoom);
        applyZoom(doc, zoom);
      });
    });
    each(document.querySelectorAll('[data-rf-print]'), function (btn) {
      btn.addEventListener('click', function () { window.print(); });
    });

    // بزرگ‌نمایی تصویر با کلیک (و با Enter روی تصویرِ قابل‌فوکوس)
    each(document.querySelectorAll('.rf-fig'), function (fig) {
      var img = fig.querySelector('img');
      if (!img) return;
      img.setAttribute('tabindex', '0');
      img.setAttribute('role', 'button');
      function toggle() { fig.classList.toggle('is-zoom'); }
      img.addEventListener('click', toggle);
      img.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      });
    });

    // میان‌بر: کلیدهای ۱/۲/۳ برای حالت زبان
    document.addEventListener('keydown', function (e) {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var map = { '1': 'both', '2': 'fa', '3': 'en' };
      var mode = map[e.key];
      if (!mode) return;
      store(MODE_KEY, mode);
      applyMode(doc, mode);
    });
  }

  function initArchive() {
    var input = document.querySelector('[data-rf-search]');
    if (!input) return;
    var cards = document.querySelectorAll('.rf-card');
    var empty = document.querySelector('[data-rf-empty]');
    function run() {
      var q = (input.value || '').trim().toLowerCase();
      var shown = 0;
      each(cards, function (card) {
        var hay = (card.textContent || '').toLowerCase();
        var hit = !q || hay.indexOf(q) > -1;
        card.hidden = !hit;
        if (hit) shown++;
      });
      if (empty) empty.hidden = shown > 0;
    }
    input.addEventListener('input', run);
    run();
  }

  function boot() { initReader(); initArchive(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
