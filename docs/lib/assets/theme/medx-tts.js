/* ==========================================================================
   MedX TTS — «گوش دادن به درسنامه» با صدای خودِ گوشی (speechSynthesis)
   --------------------------------------------------------------------------
   روی همهٔ درسنامه‌ها کار می‌کند (قالب medx و خانواده‌های پیش‌ساخته) و
   نیازی به MedX ندارد. متن درس به واحدهای گفتاری (عنوان/پاراگراف/ردیف جدول/
   فلش‌کارت) و سپس به قطعه‌های کوتاه تبدیل می‌شود — قطعه‌بندی برای دور زدن
   سقف طول جمله در کروم اندروید و سیری است. واحد در حال خوانده‌شدن هایلایت
   می‌شود و (اگر فعال باشد) صفحه به دنبال صدا اسکرول می‌کند.

   API عمومی:  window.MedXTTS.play() / .pause() / .stop() / .toggle()
               window.MedXTTS.playFrom(elementOrSelector)
               window.MedXTTS.playSection(sectionElementOrIndex)
   هر دکمه‌ای با data-tts-play هم به‌طور خودکار به پخش از ابتدای درس وصل می‌شود.
   ========================================================================== */
(function (win, doc) {
  'use strict';

  /* ---------------------------------------------------------- توابع خالص */
  var EMOJI_RE;
  try {
    EMOJI_RE = new RegExp('[\\p{Extended_Pictographic}\\uFE0F\\u20E3]', 'gu');
  } catch (e) {
    EMOJI_RE = /[\u2600-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF]/g;
  }

  /* پاک‌سازی متن برای شنیده‌شدن: ایموجی/نماد/URL حذف، فاصله‌گذاری فارسی مرتب */
  function cleanForSpeech(s) {
    s = String(s == null ? '' : s);
    s = s.replace(/[\u200B\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
    s = s.replace(/\u0640/g, '');
    s = s.replace(/https?:\/\/\S+|www\.\S+/gi, ' ');
    s = s.replace(/[←→↑↓⟶⟹➜➔]/g, '، ');
    s = s.replace(EMOJI_RE, ' ');
    s = s.replace(/[\u2600-\u27BF\u2B00-\u2BFF]/g, ' ');
    s = s.replace(/[•·|»«‹›⟨⟩¦†‡*]/g, '،');
    s = s.replace(/([^\s])\/([^\s])/g, '$1، $2');
    s = s.replace(/[\t\r\n]+/g, ' ');
    s = s.replace(/\s+([،؛:.!?؟])/g, '$1');
    s = s.replace(/([،؛:])(?=\S)/g, '$1 ');
    s = s.replace(/\s+/g, ' ').replace(/،(\s*،)+/g, '،').trim();
    s = s.replace(/^[،؛:.،\s]+/, '').replace(/،$/, '.');
    return s;
  }

  var SENT_END = '.!؟?؛';
  function splitSentences(text) {
    var out = [], cur = '', i, ch, nxt;
    text = String(text || '');
    for (i = 0; i < text.length; i++) {
      ch = text[i];
      cur += ch;
      if (SENT_END.indexOf(ch) > -1 || ch === ':') {
        nxt = text[i + 1];
        if (nxt === undefined || /\s/.test(nxt)) {
          if (cur.trim()) out.push(cur.trim());
          cur = '';
        }
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  /* تبدیل متن یک واحد به قطعه‌های حداکثر maxLen کاراکتری.
     بسته‌بندی کامل روی مرز کلمه — نه وسط کلمه بریده می‌شود و نه قطعهٔ
     ریزِ یک‌کلمه‌ای می‌ماند: هر قطعه تا حد امکان پُر است تا تعداد مرز
     پی‌درپی موتور گفتار (منبع لگِ «بین هر کلمه» در موبایل) کم شود. */
  function chunkText(text, maxLen) {
    maxLen = maxLen || 170;
    var words = cleanForSpeech(text).split(/\s+/).filter(Boolean);
    var chunks = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!cur) cur = w;
      else if (cur.length + 1 + w.length <= maxLen) cur += ' ' + w;
      else { chunks.push(cur); cur = w; }
      while (cur.length > maxLen) { /* فقط برای کلمهٔ غیرعادی بلند — آخرین راه */
        chunks.push(cur.slice(0, maxLen));
        cur = cur.slice(maxLen);
      }
    }
    if (cur) chunks.push(cur);
    return chunks;
  }

  function countWords(text) {
    var m = String(text || '').match(/\S+/g);
    return m ? m.length : 0;
  }
  /* برآورد زمان گوش دادن (کلمه در دقیقهٔ فارسی ≈ ۱۴۵ در سرعت ۱) */
  function estimateMinutes(words, rate) {
    if (!words) return 0;
    return Math.max(1, Math.round(words / (145 * (rate || 1))));
  }

  /* امتیاز صدا: فارسیِ دقیق و صداهای شناخته‌شده بالاتر */
  function scoreVoice(v, savedName) {
    if (!v) return -1;
    var lang = String(v.lang || '').toLowerCase(), name = String(v.name || '');
    var s = 0;
    if (savedName && name === savedName) s += 1000;
    if (lang === 'fa-ir') s += 100;
    else if (lang === 'fa') s += 80;
    else if (lang.indexOf('fa') === 0) s += 60;
    if (v.localService) s += 8;
    if (v.default) s += 5;
    if (/google/i.test(name)) s += 25;
    else if (/microsoft/i.test(name)) s += 15;
    else if (/apple/i.test(name)) s += 10;
    else if (/nuance|mary/i.test(name)) s += 5;
    return s;
  }
  function isFaVoice(v) {
    if (!v) return false;
    var lang = String(v.lang || '').replace(/_/g, '-');
    return /^fa(-|$)/i.test(lang) || /^(fas|per)$/i.test(lang) ||
           /persian|farsi/i.test(String(v.name || ''));
  }
  function hasFaVoice(voices) {
    return (voices || []).some(isFaVoice);
  }
  function pickVoice(voices, savedName) {
    voices = voices || [];
    if (!voices.length) return null;
    var fa = voices.filter(isFaVoice);
    var pool = fa.length ? fa : voices;
    var best = null, bestScore = -Infinity;
    pool.forEach(function (v) {
      var sc = scoreVoice(v, savedName);
      if (sc > bestScore) { bestScore = sc; best = v; }
    });
    if (!best) best = voices.filter(function (v) { return v.default; })[0] || voices[0];
    return best;
  }

  var internals = {
    cleanForSpeech: cleanForSpeech,
    splitSentences: splitSentences,
    chunkText: chunkText,
    countWords: countWords,
    estimateMinutes: estimateMinutes,
    scoreVoice: scoreVoice,
    hasFaVoice: hasFaVoice,
    pickVoice: pickVoice
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = internals;
  win.MedXTTSInternals = internals;

  if (!doc || !win.document) return;

  /* ------------------------------------------------------------- ثابت‌ها */
  var LS_KEY = 'medx.tts.v1';
  var MAX_CHUNK = 170;
  var RATES = [0.8, 1, 1.15, 1.35, 1.6, 2];
  var SKIP_TAGS = {
    SCRIPT: 1, STYLE: 1, SVG: 1, NOSCRIPT: 1, IFRAME: 1, OBJECT: 1, EMBED: 1,
    INPUT: 1, SELECT: 1, TEXTAREA: 1, TEMPLATE: 1, MATH: 1, NAV: 1, IMG: 1, VIDEO: 1, AUDIO: 1
  };
  var SKIP_CLASSES = {};
  ('no-print sec__tools stool iconbtn uicon sicon tts-root tts-bar tts-fab sr-only ' +
   'mx-top mx-foot crumbbar sheet toc rail-backdrop fx__cue lesson-hero__art').split(' ')
    .forEach(function (c) { SKIP_CLASSES[c] = 1; });
  var LEAF_TAGS = {
    P: 1, LI: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, BLOCKQUOTE: 1,
    FIGCAPTION: 1, DT: 1, DD: 1, PRE: 1, SUMMARY: 1, CAPTION: 1, TR: 1
  };
  var CAND_SEL = 'p,li,h1,h2,h3,h4,h5,h6,blockquote,figcaption,dt,dd,pre,summary,caption,' +
                 'tr,button,.fx__a,div,section,article,figure,span';
  var ICON = {
    play: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    prevSec: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M6 5h2.4v14H6zM20 5.8v12.4L9.5 12z"/></svg>',
    nextSec: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M15.6 5H18v14h-2.4zM4 5.8v12.4L14.5 12z"/></svg>',
    speak: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4h4l5 4.5v-13L8 10H4Z" fill="currentColor" stroke="none"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>',
    moon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 13.5A8.5 8.5 0 1 1 10.5 4a6.8 6.8 0 0 0 9.5 9.5Z"/></svg>',
    target: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/></svg>'
  };

  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) { return [].slice.call((root || doc).querySelectorAll(sel)); }
  function faNum(n) {
    if (win.MedX && win.MedX.fa) return win.MedX.fa(n);
    return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[+d]; });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ------------------------------------------------------------ تنظیمات */
  var settings = { rate: 1, voiceName: '', follow: true, sleepMins: 0 };
  try {
    var saved = JSON.parse(win.localStorage.getItem(LS_KEY) || '{}');
    if (saved && typeof saved === 'object') {
      var r = parseFloat(saved.rate);
      if (r && r >= 0.5 && r <= 3) settings.rate = r;
      if (typeof saved.voiceName === 'string') settings.voiceName = saved.voiceName;
      if (typeof saved.follow === 'boolean') settings.follow = saved.follow;
      if (saved.sleepMins) settings.sleepMins = saved.sleepMins;
    }
  } catch (e) { /* حالت خصوصی */ }
  function persistSettings() {
    try { win.localStorage.setItem(LS_KEY, JSON.stringify(settings)); } catch (e) {}
  }

  var synth = ('speechSynthesis' in win) ? win.speechSynthesis : null;
  var Utter = win.SpeechSynthesisUtterance || null;
  var supported = !!(synth && Utter);

  function contentRoot() {
    return $('#reader-content') || $('main.main-content') || $('main.main') ||
           $('main') || $('article') || $('.main-content') || (doc.body || null);
  }
  /* نکته: اگر اسکریپت در <head> inline اجرا شود هنوز <body> وجود ندارد؛
     پس اینجا return نمی‌کنیم و ریشه را در init() دوباره پیدا می‌کنیم. */
  var root = contentRoot();

  function lessonTitle() {
    var t = doc.body.getAttribute('data-title');
    if (t) return t;
    var h1 = $('h1', root) || $('h1');
    if (h1) return cleanForSpeech(h1.textContent) || doc.title;
    return doc.title.replace(/\s*\|.*$/, '').trim() || 'درسنامه';
  }
  function subjectName() {
    return doc.body.getAttribute('data-subject-name') || '';
  }

  /* ---------------------------------------------------- ساخت واحدهای گفتار */
  function hasSkippedAncestor(el) {
    var n = el;
    while (n && n !== root.parentNode) {
      if (n.nodeType === 1) {
        var tag = n.tagName;
        if (sKIP_TAGS_SAFE(tag)) return true;
        if (n.classList) {
          for (var i = 0; i < n.classList.length; i++) if (SKIP_CLASSES[n.classList[i]]) return true;
        }
        if (n !== root && n.hasAttribute && n.hasAttribute('hidden')) {
          var inFx = n.classList.contains('fx__a') || (n.closest && n.closest('[data-fx]'));
          if (!inFx) return true;
        }
      }
      if (n === root) break;
      n = n.parentNode;
    }
    return false;
  }
  function sKIP_TAGS_SAFE(tag) { return !!SKIP_TAGS[tag]; }

  function isContentButton(el) {
    if (!el || el.tagName !== 'BUTTON') return false;
    if (el.classList.contains('fx__q') || (el.closest && el.closest('[data-fx]'))) return true;
    if (el.closest && el.closest('.sec__tools,.mx-top,.no-print')) return false;
    return cleanForSpeech(el.textContent).length >= 40;
  }

  function gatherText(el) {
    if (!el) return '';
    if (el.tagName === 'TR') {
      var cells = $$(':scope > th, :scope > td', el).map(function (c) { return gatherText(c); });
      return cleanForSpeech(cells.filter(Boolean).join('، '));
    }
    var inFx = el.classList.contains('fx__a') || (el.closest && el.closest('[data-fx]'));
    var parts = [];
    (function rec(node) {
      if (node.nodeType === 3) { parts.push(node.nodeValue); return; }
      if (node.nodeType !== 1) return;
      var tag = node.tagName;
      if (SKIP_TAGS[tag]) return;
      if (node !== el) {
        if (tag === 'BUTTON' && !isContentButton(node)) return;
        if (node.classList) {
          for (var i = 0; i < node.classList.length; i++) if (SKIP_CLASSES[node.classList[i]]) return;
        }
        if (node.hasAttribute && node.hasAttribute('hidden') && !inFx &&
            !node.classList.contains('fx__a')) return;
      }
      var block = LEAF_TAGS[tag] || tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE' ||
                  tag === 'FIGURE' || tag === 'UL' || tag === 'OL' || tag === 'TABLE';
      if (block) parts.push('\n');
      var kids = node.childNodes;
      for (var k = 0; k < kids.length; k++) rec(kids[k]);
      if (block) parts.push('\n');
    })(el);
    return cleanForSpeech(parts.join(' '));
  }

  function isLeafCandidate(el) {
    return LEAF_TAGS[el.tagName] || el.tagName === 'BUTTON' ||
           el.classList.contains('fx__a');
  }

  function buildUnits() {
    var cands = $$(CAND_SEL, root);
    var items = [];
    cands.forEach(function (el) {
      if (el.tagName === 'BUTTON' && !isContentButton(el)) return;
      if (hasSkippedAncestor(el)) return;
      var text = gatherText(el);
      if (text.length < 2) return;
      if (!isLeafCandidate(el) && text.length < 15) return;
      items.push({ el: el, text: text, leaf: isLeafCandidate(el) });
    });
    var kept = [], keptEls = [];
    items.forEach(function (it) {
      var hasKeptDescendant = keptEls.some(function (k) { return k !== it.el && it.el.contains(k); });
      var hasKeptAncestor = keptEls.some(function (k) { return k !== it.el && k.contains(it.el); });
      if (it.leaf) { if (!hasKeptAncestor) { kept.push(it); keptEls.push(it.el); } }
      else if (!hasKeptDescendant && !hasKeptAncestor) { kept.push(it); keptEls.push(it.el); }
    });
    /* انتساب بخش */
    var sections = []; /* {key,title} به ترتیب ظهور */
    var secKeyOf = new Map();
    function secInfoFor(el) {
      var sec = el.closest ? el.closest('.sec[data-sec-id], .sec') : null;
      if (sec) {
        var key = 'sec:' + (sec.getAttribute('data-sec-id') || sections.length + ':' + (sec.id || ''));
        var title = sec.getAttribute('data-sec-title') || '';
        if (!title) {
          var h = $('.sec__title', sec) || $('h2', sec);
          title = h ? cleanForSpeech(h.textContent) : '';
        }
        return { key: key, title: title || 'بخش' };
      }
      return null;
    }
    var cur = null;
    kept.forEach(function (u) {
      var tag = u.el.tagName;
      var info = secInfoFor(u.el);
      if (info) cur = info;
      else if (tag === 'H1' || tag === 'H2') cur = { key: 'h:' + u.text, title: u.text };
      else if (!cur) cur = { key: 'h:' + lessonTitle(), title: lessonTitle() };
      var idx = -1;
      sections.forEach(function (s, i) { if (s.key === cur.key) idx = i; });
      if (idx === -1) { sections.push(cur); idx = sections.length - 1; }
      u.secIdx = idx;
      u.secTitle = cur.title;
      u.isHeading = /^H[1-6]$/.test(tag);
    });
    return { units: kept, sections: sections };
  }

  /* ----------------------------------------------------------- وضعیت پخش */
  var state = {
    units: [], sections: [], chunks: [], idx: 0,
    playing: false, paused: false, gen: 0,
    mode: 'lesson', savedIdx: 0,
    voice: null, voices: [], keepAlive: null,
    sleepTimer: null, sleepLeft: 0, wakeLock: null,
    activeEl: null, lastUnitEl: null,
    okCount: 0, lastEvent: 0
  };

  function effMaxLen() {
    /* هدف: هر قطعه حدود ۱۲ ثانیه گفتار در هر سرعت — زیر سقف ≈۱۵ ثانیهٔ
       کروم اندروید که وسط قطعه قطع می‌کند؛ در عین حال کمترین تعداد مرز
       بین قطعه‌ها (هر مرز در موبایل لگ کوتاهی می‌سازد). */
    var rate = parseFloat(settings.rate) || 1;
    return Math.max(90, Math.min(320, Math.round(MAX_CHUNK * Math.max(0.6, Math.min(2.4, rate)))));
  }
  function chunksFromUnits() {
    var out = [];
    var max = effMaxLen();
    state.units.forEach(function (u) {
      chunkText(u.text, max).forEach(function (txt, ci, arr) {
        out.push({
          text: u.isHeading && !/[.!؟?:]$/.test(txt) ? txt + '.' : txt,
          el: u.el, secIdx: u.secIdx, secTitle: u.secTitle,
          isFirstOfUnit: ci === 0, isLastOfUnit: ci === arr.length - 1
        });
      });
    });
    return out;
  }
  function rebuildChunks() {
    if (!state.units.length) return;
    var prev = state.idx;
    state.chunks = chunksFromUnits();
    state.idx = Math.min(prev, Math.max(0, state.chunks.length - 1));
    syncProgress();
  }
  function ensureUnits() {
    if (!root || !root.isConnected) root = contentRoot();
    if (!root) return;
    if (state.units.length) return;
    var built = buildUnits();
    state.units = built.units;
    state.sections = built.sections;
    state.chunks = chunksFromUnits();
  }

  function totalWords() {
    return state.units.reduce(function (a, u) { return a + countWords(u.text); }, 0);
  }

  /* ------------------------------------------------------------- صداها */
  function refreshVoices() {
    if (!synth || !synth.getVoices) { state.voices = []; return; }
    state.voices = synth.getVoices() || [];
    state.voice = pickVoice(state.voices, settings.voiceName);
    buildVoiceOptions();
    updateFaHint();
  }
  function buildVoiceOptions() {
    var sel = $('.tts-voice-select');
    if (!sel) return;
    sel.innerHTML = '';
    var fa = state.voices.filter(isFaVoice)
      .sort(function (a, b) { return scoreVoice(b, '') - scoreVoice(a, ''); });
    var others = state.voices.filter(function (v) { return !/^fa\b/i.test(v.lang || ''); });
    function addOpt(v, label) {
      var o = doc.createElement('option');
      o.value = v.name; o.textContent = label || v.name;
      sel.appendChild(o);
    }
    if (!state.voices.length) {
      var o0 = doc.createElement('option'); o0.value = ''; o0.textContent = 'صدای پیش‌فرض گوشی';
      sel.appendChild(o0);
    } else {
      fa.forEach(function (v) { addOpt(v); });
      if (others.length) {
        var cur = state.voice;
        if (cur && others.indexOf(cur) > -1) addOpt(cur);
      }
    }
    if (state.voice) sel.value = state.voice.name;
    sel.hidden = !(fa.length > 1 || (state.voice && others.indexOf(state.voice) > -1));
    var lab = $('.tts-voice-lab');
    if (lab) lab.hidden = sel.hidden;
  }
  function updateFaHint() {
    var hint = $('.tts-nofa-hint');
    if (!hint) return;
    /* اگر پخش چند قطعه موفق بوده، موتور عملاً دارد درست می‌خواند؛
       هشدارِ «صدای فارسی پیدا نشد» در این حالت فقط اشتباه و مزاحم است. */
    var engineWorks = state.okCount >= 3;
    hint.hidden = !(supported && state.voices.length && !hasFaVoice(state.voices) && !engineWorks);
  }

  /* -------------------------------------------------------------- رابط */
  var ui = {};
  function buildUI() {
    if ($('.tts-root')) return;
    var wrap = doc.createElement('div');
    wrap.className = 'tts-root no-print';
    wrap.innerHTML =
      '<button type="button" class="tts-fab" aria-label="گوش دادن به این درسنامه" aria-expanded="false">' +
        '<span class="tts-fab__eq" aria-hidden="true"><i></i><i></i><i></i></span>' +
        ICON.speak +
        '<span class="tts-fab__tx"><b>گوش دادن</b><small class="tts-fab__sub">خواندن درسنامه با صدای گوشی</small></span>' +
      '</button>' +
      '<section class="tts-bar" hidden aria-label="پخش‌کنندهٔ صوتی درسنامه">' +
        '<div class="tts-bar__head">' +
          '<span class="tts-bar__ic" aria-hidden="true">' + ICON.speak + '</span>' +
          '<span class="tts-bar__titles"><b class="tts-title"></b><small class="tts-sec-now"></small></span>' +
          '<button type="button" class="tts-btn tts-expand" aria-label="نمایش کنترل‌های بیشتر" aria-expanded="false" title="کنترل و متن بیشتر">' + ICON.chev + '</button>' +
          '<button type="button" class="tts-btn tts-close" aria-label="بستن و توقف">' + ICON.close + '</button>' +
        '</div>' +
        '<p class="tts-now"></p>' +
        '<div class="tts-progress" role="slider" tabindex="0" aria-label="جایگاه در درسنامه" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
          '<span class="tts-progress__fill"></span>' +
        '</div>' +
        '<div class="tts-meta"><span class="tts-pos"></span><span class="tts-eta"></span></div>' +
        '<div class="tts-controls">' +
          '<button type="button" class="tts-btn tts-prev-sec" aria-label="بخش قبلی" title="بخش قبلی">' + ICON.prevSec + '</button>' +
          '<button type="button" class="tts-btn tts-main" aria-label="پخش / توقف">' + ICON.play + '</button>' +
          '<button type="button" class="tts-btn tts-stop" aria-label="توقف و بازگشت به ابتدا" title="توقف">' + ICON.stop + '</button>' +
          '<button type="button" class="tts-btn tts-next-sec" aria-label="بخش بعدی" title="بخش بعدی">' + ICON.nextSec + '</button>' +
          '<button type="button" class="tts-btn tts-rate" aria-label="سرعت خواندن" title="سرعت خواندن">۱×</button>' +
          '<button type="button" class="tts-btn tts-follow" aria-label="دنبال‌کردن متن هنگام پخش" aria-pressed="true" title="دنبال‌کردن متن">' + ICON.target + '</button>' +
          '<button type="button" class="tts-btn tts-sleep" aria-label="تایمر خواب" title="تایمر خواب — توقف خودکار">' + ICON.moon + '</button>' +
        '</div>' +
        '<div class="tts-bar__row2">' +
          '<label class="tts-voice-lab">صدا <select class="tts-voice-select" aria-label="انتخاب صدای گفتار"></select></label>' +
          '<span class="tts-sleep-lab" hidden></span>' +
        '</div>' +
        '<p class="tts-nofa-hint" hidden>صدای فارسی روی این گوشی پیدا نشد؛ ممکن است متن با صدای نامناسب خوانده شود. در اندروید از «تنظیمات ← دسترس‌پذیری ← گفتار» و در آیفون از «تنظیمات ← Accessibility ← Spoken Content» صدای فارسی را نصب کن.</p>' +
        '<p class="tts-nosupport-hint" hidden>این مرورگر گفتار صوتی (Text-to-Speech) ندارد. با کروم یا سافاریِ به‌روز امتحان کن.</p>' +
      '</section>' +
      '<button type="button" class="tts-selbtn" hidden>' + ICON.speak + '<span>خواندن متن انتخاب‌شده</span></button>' +
      '<div class="tts-toast" role="status" hidden></div>' +
      '<span class="tts-sr-live" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"></span>' +
    '';
    doc.body.appendChild(wrap);
    ui.fab = $('.tts-fab', wrap);
    ui.bar = $('.tts-bar', wrap);
    ui.mainBtn = $('.tts-main', wrap);
    ui.now = $('.tts-now', wrap);
    ui.secNow = $('.tts-sec-now', wrap);
    ui.pos = $('.tts-pos', wrap);
    ui.eta = $('.tts-eta', wrap);
    ui.fill = $('.tts-progress__fill', wrap);
    ui.progress = $('.tts-progress', wrap);
    ui.toastEl = $('.tts-toast', wrap);
    ui.live = $('.tts-sr-live', wrap);
    ui.selBtn = $('.tts-selbtn', wrap);
    ui.rateBtn = $('.tts-rate', wrap);
    ui.followBtn = $('.tts-follow', wrap);
    ui.sleepBtn = $('.tts-sleep', wrap);
    ui.sleepLab = $('.tts-sleep-lab', wrap);

    $('.tts-title', wrap).textContent = lessonTitle();
    ui.fab.addEventListener('click', function () {
      if (!supported) { openBar(); toast('این مرورگر گفتار صوتی ندارد؛ کروم یا سافاری به‌روز نصب کن.'); return; }
      openBar();
      ensureUnits();
      updateFabSub();
      if (!state.playing) startFrom(state.idx || 0);
    });
    $('.tts-close', wrap).addEventListener('click', function () { stopAll(true); closeBar(); });
    ui.expandBtn = $('.tts-expand', wrap);
    ui.expandBtn.addEventListener('click', function () { toggleFold(); });
    ui.mainBtn.addEventListener('click', togglePlay);
    $('.tts-stop', wrap).addEventListener('click', function () { stopAll(false); });
    $('.tts-next-sec', wrap).addEventListener('click', function () { jumpSection(1); });
    $('.tts-prev-sec', wrap).addEventListener('click', function () { jumpSection(-1); });
    ui.rateBtn.addEventListener('click', cycleRate);
    ui.followBtn.addEventListener('click', function () {
      settings.follow = !settings.follow;
      syncFollowBtn(); persistSettings();
      toast(settings.follow ? 'دنبال‌کردن متن روشن شد' : 'دنبال‌کردن متن خاموش شد');
    });
    ui.sleepBtn.addEventListener('click', cycleSleep);
    var vsel = $('.tts-voice-select', wrap);
    vsel.addEventListener('change', function () {
      settings.voiceName = vsel.value;
      var v = state.voices.filter(function (x) { return x.name === vsel.value; })[0];
      if (v) state.voice = v;
      persistSettings();
      if (state.playing && !state.paused) restartCurrent();
    });
    ui.progress.addEventListener('click', function (ev) {
      if (!state.chunks.length) return;
      var r = ui.progress.getBoundingClientRect();
      var frac = (ev.clientX - r.left) / Math.max(1, r.width);
      if (doc.dir === 'rtl' || doc.documentElement.dir === 'rtl') frac = 1 - frac;
      frac = Math.min(1, Math.max(0, frac));
      jumpTo(Math.floor(frac * (state.chunks.length - 1)) || 0);
    });
    ui.progress.addEventListener('keydown', function (ev) {
      if (!state.chunks.length) return;
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        ev.preventDefault();
        var d = ((ev.key === 'ArrowLeft') !== (doc.documentElement.dir === 'rtl')) ? 5 : -5;
        jumpTo(Math.min(state.chunks.length - 1, Math.max(0, state.idx + d)));
      }
    });
    ui.selBtn.addEventListener('click', playSelection);
    syncRateBtn(); syncFollowBtn(); syncSleepBtn();
    $$('[data-tts-play]', doc).forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.preventDefault();
        if (!supported) { openBar(); return; }
        ensureUnits(); openBar();
        var target = b.getAttribute('data-tts-play');
        if (target && target !== 'start') playFrom(target);
        else startFrom(0);
        updateFabSub();
      });
    });
    injectSectionButtons();
  }

  function injectSectionButtons() {
    $$('.sec__tools', root).forEach(function (tools) {
      if ($('.tts-sec-btn', tools)) return;
      var sec = tools.closest('.sec');
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'stool tts-sec-btn';
      btn.title = 'گوش دادن از این بخش';
      btn.setAttribute('aria-label', 'گوش دادن از این بخش');
      btn.innerHTML = ICON.speak;
      btn.addEventListener('click', function () {
        if (!supported) { openBar(); toast('این مرورگر گفتار صوتی ندارد.'); return; }
        ensureUnits(); openBar(); updateFabSub();
        playFrom(sec);
      });
      tools.insertBefore(btn, tools.firstChild);
    });
    /* صفحه‌های بدون .sec: دکمه کنار تیترهای اصلی */
    if (!root.querySelector('.sec[data-sec-id]')) {
      $$('h2', root).forEach(function (h) {
        if ($('.tts-h-btn', h)) return;
        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'tts-h-btn';
        btn.title = 'گوش دادن از این بخش';
        btn.setAttribute('aria-label', 'گوش دادن از این بخش');
        btn.innerHTML = ICON.speak;
        btn.addEventListener('click', function () {
          if (!supported) { openBar(); return; }
          ensureUnits(); openBar(); updateFabSub();
          playFrom(h);
        });
        h.appendChild(btn);
      });
    }
  }

  /* -------------------------------------------------------------- نما */
  var toastTimer = null;
  function toast(msg) {
    if (win.MedX && win.MedX.toast && $('.tts-root')) {
      try { win.MedX.toast(msg); return; } catch (e) {}
    }
    if (!ui.toastEl) return;
    ui.toastEl.textContent = msg;
    ui.toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toastEl.hidden = true; }, 3500);
  }
  function announce(msg) { if (ui.live) ui.live.textContent = msg; }

  function setFold(open) {
    if (!ui.bar) return;
    ui.bar.classList.toggle('is-open', !!open);
    if (ui.expandBtn) {
      ui.expandBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      ui.expandBtn.setAttribute('aria-label', open ? 'بستن کنترل‌های بیشتر' : 'نمایش کنترل‌های بیشتر');
    }
  }
  function toggleFold() { setFold(!(ui.bar && ui.bar.classList.contains('is-open'))); }
  function openBar() {
    ui.bar.hidden = false;
    ui.fab.hidden = true;
    ui.fab.setAttribute('aria-expanded', 'true');
    /* بدون موتور گفتار، هشدار باید دیده شود → نوار را باز نگه دار */
    if (!supported) setFold(true);
    checkSupportHints();
  }
  function closeBar() {
    ui.bar.hidden = true;
    ui.fab.hidden = false;
    ui.fab.setAttribute('aria-expanded', 'false');
  }
  function checkSupportHints() {
    var no = $('.tts-nosupport-hint');
    if (no) no.hidden = supported;
    updateFaHint();
  }
  function updateFabSub() {
    var sub = $('.tts-fab__sub');
    if (!sub || !state.units.length) return;
    var mins = estimateMinutes(totalWords(), settings.rate);
    sub.textContent = 'حدود ' + faNum(mins) + ' دقیقه گوش دادن';
  }
  function syncRateBtn() { if (ui.rateBtn) ui.rateBtn.textContent = faNum(String(settings.rate).replace(/0$/, '')) + '×'; }
  function syncFollowBtn() {
    if (!ui.followBtn) return;
    ui.followBtn.setAttribute('aria-pressed', settings.follow ? 'true' : 'false');
    ui.followBtn.classList.toggle('is-on', !!settings.follow);
  }
  function syncSleepBtn() {
    if (!ui.sleepBtn) return;
    var on = state.sleepLeft > 0;
    ui.sleepBtn.classList.toggle('is-on', on);
    if (ui.sleepLab) {
      ui.sleepLab.hidden = !on;
      if (on) ui.sleepLab.textContent = 'خواب: ' + faNum(Math.floor(state.sleepLeft / 60)) + ':' +
        faNum(('0' + (state.sleepLeft % 60)).slice(-2));
    }
    ui.sleepBtn.title = on ? 'تایمر خواب فعال است — برای لغو بزن' : 'تایمر خواب — توقف خودکار';
  }
  function syncMainBtn() {
    if (!ui.mainBtn) return;
    ui.mainBtn.innerHTML = (state.playing && !state.paused) ? ICON.pause : ICON.play;
    ui.mainBtn.setAttribute('aria-label', (state.playing && !state.paused) ? 'مکث' : 'ادامهٔ پخش');
    ui.fab.classList.toggle('is-speaking', state.playing && !state.paused);
    if ('mediaSession' in win.navigator) {
      try { win.navigator.mediaSession.playbackState = (state.playing && !state.paused) ? 'playing' : 'paused'; } catch (e) {}
    }
  }
  function syncProgress() {
    var total = state.chunks.length;
    if (!ui.fill) return;
    var pct = total ? Math.round((state.idx / total) * 100) : 0;
    ui.fill.style.width = pct + '%';
    if (ui.bar) ui.bar.style.setProperty('--tts-pct', pct + '%');
    ui.progress.setAttribute('aria-valuenow', String(pct));
    var ch = state.chunks[state.idx];
    ui.pos.textContent = total
      ? ('قطعهٔ ' + faNum(Math.min(state.idx + 1, total)) + ' از ' + faNum(total))
      : '';
    ui.eta.textContent = state.units.length
      ? ('زمان کل حدود ' + faNum(estimateMinutes(totalWords(), settings.rate)) + ' دقیقه')
      : '';
    if (ch) {
      ui.secNow.textContent = ch.secTitle || '';
      ui.now.textContent = ch.text;
    }
  }
  function inView(el) {
    try {
      var r = el.getBoundingClientRect();
      var vh = win.innerHeight || doc.documentElement.clientHeight || 0;
      if (!vh) return true;
      return r.top >= 48 && r.bottom <= vh - 48;
    } catch (e) { return false; }
  }
  function highlight(el, scroll) {
    if (state.activeEl && state.activeEl !== el) state.activeEl.classList.remove('tts-active');
    state.activeEl = el;
    if (el) {
      el.classList.add('tts-active');
      /* فقط وقتی بخشِ فعال از دید خارج است بپر — وگرنه صفحه هنگام
         خواندن از دست کاربر می‌پرد و نمی‌گذارد درس را ببیند. */
      if (scroll && settings.follow && el.scrollIntoView && !inView(el)) {
        var reduced = win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
        try { el.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }); } catch (e) { el.scrollIntoView(); }
      }
    }
  }

  /* -------------------------------------------------------- موتور پخش */
  function speakCurrent() {
    if (!supported || !state.playing || state.paused) return;
    var ch = state.chunks[state.idx];
    if (!ch) { finishAll(); return; }
    var myGen = ++state.gen;
    var u = new Utter(ch.text);
    u.lang = (state.voice && state.voice.lang) || 'fa-IR';
    if (state.voice) u.voice = state.voice;
    u.rate = settings.rate;
    u.pitch = 1;
    u.onstart = function () {
      if (myGen !== state.gen) return;
      state.lastEvent = Date.now();
      highlight(ch.el, ch.isFirstOfUnit);
      syncProgress();
    };
    u.onend = function () {
      if (myGen !== state.gen || !state.playing || state.paused) return;
      state.lastEvent = Date.now();
      state.okCount++;
      updateFaHint();
      state.idx++;
      if (state.idx >= state.chunks.length) { finishAll(); return; }
      var nx = state.chunks[state.idx];
      if (nx && nx.secIdx !== ch.secIdx) announce('بخش: ' + (nx.secTitle || ''));
      speakCurrent();
    };
    u.onerror = function (ev) {
      if (myGen !== state.gen) return;
      state.lastEvent = Date.now();
      var err = ev && ev.error;
      if (err === 'interrupted' || err === 'canceled') return;
      state.idx++;
      if (state.idx < state.chunks.length) speakCurrent();
      else finishAll();
    };
    try { synth.speak(u); } catch (e) { /* ادامه در رویداد بعدی */ }
    syncProgress();
    syncMainBtn();
  }

  function startFrom(idx) {
    ensureUnits();
    refreshVoices(); /* فهرست صداها در موبایل دیر پر می‌شود — همین‌جا دوباره */
    if (!state.chunks.length) { toast('متنی برای خواندن پیدا نشد.'); return; }
    if (state.mode === 'selection') exitSelectionMode(false);
    state.idx = Math.min(Math.max(0, idx || 0), state.chunks.length - 1);
    state.playing = true;
    state.paused = false;
    stopKeepAlive(); startKeepAlive();
    acquireWakeLock();
    try { synth.cancel(); } catch (e) {}
    speakCurrent();
    announce('شروع خواندن: ' + lessonTitle());
  }
  function restartCurrent() {
    if (!state.playing) return;
    state.gen++;
    try { synth.cancel(); } catch (e) {}
    state.paused = false;
    speakCurrent();
  }
  function togglePlay() {
    if (!supported) { openBar(); return; }
    ensureUnits(); openBar();
    if (!state.playing) { startFrom(state.idx || 0); return; }
    if (!state.paused) {
      /* مکث: اول pause نیتیو (gen دست‌نخورده می‌ماند تا onend همان utterance
         بعد از resume معتبر بماند)؛ اگر مرورگر (کروم اندروید) آن را نادیده
         گرفت، برگشت به «لغو و تکرار از ابتدای قطعه» است. */
      state.paused = true;
      try { synth.pause(); } catch (e) {}
      syncMainBtn();
      setTimeout(function () {
        if (!state.paused || !state.playing) return;
        if (!(synth && synth.paused)) {
          state.gen++;
          try { synth.cancel(); } catch (e) {}
        }
        syncMainBtn();
      }, 350);
    } else {
      state.paused = false;
      if (synth && synth.paused) { try { synth.resume(); } catch (e) {} syncMainBtn(); }
      else speakCurrent();
    }
  }
  function stopAll(close) {
    state.gen++;
    state.playing = false;
    state.paused = false;
    try { synth && synth.cancel(); } catch (e) {}
    stopKeepAlive();
    releaseWakeLock();
    clearUnitHighlight();
    if (state.mode === 'selection') exitSelectionMode(true);
    state.idx = 0;
    syncProgress(); syncMainBtn();
    if (close) closeBar();
  }
  function finishAll() {
    state.playing = false;
    state.paused = false;
    stopKeepAlive();
    releaseWakeLock();
    if (state.mode === 'selection') exitSelectionMode(true);
    highlight(null, false);
    ui.now.textContent = 'پایان درسنامه';
    state.idx = 0;
    syncProgress(); syncMainBtn();
    toast('پایان درسنامه — آفرین!');
    announce('پایان درسنامه');
  }
  function clearUnitHighlight() {
    if (state.activeEl) state.activeEl.classList.remove('tts-active');
    state.activeEl = null;
    state.lastUnitEl = null;
  }
  function jumpTo(idx) {
    ensureUnits();
    if (!state.chunks.length) return;
    state.idx = Math.min(Math.max(0, idx), state.chunks.length - 1);
    if (!state.playing) { syncProgress(); return; }
    state.paused = false;
    state.gen++;
    try { synth.cancel(); } catch (e) {}
    speakCurrent();
  }
  function jumpSection(dir) {
    ensureUnits();
    if (!state.chunks.length) return;
    var cur = state.chunks[state.idx];
    var curSec = cur ? cur.secIdx : 0;
    var target = null, i, ch;
    if (dir > 0) {
      for (i = state.idx + 1; i < state.chunks.length; i++) {
        if (state.chunks[i].secIdx !== curSec) { target = i; break; }
      }
    } else {
      var atStart = true;
      for (i = 0; i < state.idx; i++) if (state.chunks[i].secIdx === curSec) { atStart = false; break; }
      if (!atStart) {
        target = state.idx;
        while (target > 0 && state.chunks[target - 1].secIdx === curSec) target--;
      } else {
        var prevSec = curSec - 1;
        if (prevSec < 0) prevSec = 0;
        for (i = state.chunks.length - 1; i >= 0; i--) {
          if (state.chunks[i].secIdx === prevSec) { target = i; while (target > 0 && state.chunks[target - 1].secIdx === prevSec) target--; break; }
        }
      }
    }
    if (target === null || target === undefined) { toast(dir > 0 ? 'بخش بعدی نیست' : 'این ابتدای درس است'); return; }
    ch = state.chunks[target];
    announce('بخش: ' + (ch ? ch.secTitle : ''));
    jumpTo(target);
  }
  function playFrom(target) {
    ensureUnits();
    var el = null;
    if (typeof target === 'string') el = $(target);
    else if (target && target.nodeType === 1) el = target;
    if (!el) { startFrom(0); return; }
    for (var i = 0; i < state.chunks.length; i++) {
      var cel = state.chunks[i].el;
      if (cel === el || el.contains(cel) || cel.contains(el)) { startFrom(i); return; }
    }
    startFrom(0);
  }

  function startKeepAlive() {
    stopKeepAlive();
    state.keepAlive = setInterval(function () {
      if (!state.playing || state.paused || !synth) return;
      /* فقط وقتی موتور واقعاً مکث کرده یا بیش از ~۱۶ ثانیه رویدادی نیامده
         (باگ توقف ≈۱۵ ثانیه‌ای کروم اندروید) resume می‌زنیم؛ دست‌زدن
         مداوم به موتورِ سالم خودش منبع لگ و وقفه است. */
      if (synth.paused) { try { synth.resume(); } catch (e) {} return; }
      if (synth.speaking && !synth.pending && Date.now() - state.lastEvent > 16000) {
        try { synth.resume(); } catch (e) {}
      }
    }, 5000);
  }
  function stopKeepAlive() {
    if (state.keepAlive) { clearInterval(state.keepAlive); state.keepAlive = null; }
  }

  function cycleRate() {
    var i = RATES.indexOf(settings.rate);
    i = (i + 1) % RATES.length;
    settings.rate = RATES[i];
    persistSettings(); syncRateBtn(); updateFabSub();
    toast('سرعت خواندن: ' + faNum(String(settings.rate).replace(/0$/, '')) + ' برابر');
    rebuildChunks();
    if (state.playing && !state.paused) restartCurrent();
    else syncProgress();
  }
  function cycleSleep() {
    var opts = [0, 15, 30, 45, 60];
    var i = opts.indexOf(settings.sleepMins);
    i = (i + 1) % opts.length;
    settings.sleepMins = opts[i];
    persistSettings();
    if (state.sleepTimer) { clearInterval(state.sleepTimer); state.sleepTimer = null; }
    state.sleepLeft = state.sleepMins * 60;
    if (state.sleepMins > 0) {
      toast('تایمر خواب: ' + faNum(state.sleepMins) + ' دقیقه — برای لغو دوباره بزن');
      state.sleepTimer = setInterval(function () {
        state.sleepLeft--;
        syncSleepBtn();
        if (state.sleepLeft <= 0) {
          clearInterval(state.sleepTimer); state.sleepTimer = null;
          settings.sleepMins = 0; persistSettings(); syncSleepBtn();
          if (state.playing && !state.paused) togglePlay();
          toast('تایمر خواب تمام شد');
        }
      }, 1000);
    } else {
      toast('تایمر خواب خاموش شد');
    }
    syncSleepBtn();
  }

  /* ------------------------------------------------- خواندن متن انتخاب‌شده */
  function selectionText() {
    var sel = null;
    try { sel = win.getSelection(); } catch (e) {}
    if (!sel || sel.isCollapsed || !sel.rangeCount) return '';
    var t = String(sel.toString() || '');
    if (t.trim().length < 20) return '';
    var node = sel.getRangeAt(0).startContainer;
    var el = node && node.nodeType === 1 ? node : (node && node.parentElement);
    if (el && el.closest && el.closest('.tts-root, input, textarea, select')) return '';
    if (el && root && !root.contains(el) && el !== root) {
      /* انتخاب بیرون از متن درس (مثلاً هدر) — باز هم بخوان، اشکالی ندارد */
    }
    return cleanForSpeech(t);
  }
  var selDebounce = null;
  function onSelectionChange() {
    clearTimeout(selDebounce);
    selDebounce = setTimeout(function () {
      var t = selectionText();
      if (!t || !ui.selBtn) { if (ui.selBtn) ui.selBtn.hidden = true; return; }
      ui.selBtn.hidden = false;
      positionSelBtn();
    }, 180);
  }
  function positionSelBtn() {
    try {
      var sel = win.getSelection();
      if (!sel || !sel.rangeCount) return;
      var r = sel.getRangeAt(0).getBoundingClientRect();
      if (!r || (!r.width && !r.height)) return;
      ui.selBtn.style.top = Math.max(8, r.bottom + 8) + 'px';
      ui.selBtn.style.left = Math.min(win.innerWidth - 180, Math.max(8, r.left)) + 'px';
    } catch (e) {}
  }
  function playSelection() {
    var t = selectionText();
    if (!t) { ui.selBtn.hidden = true; return; }
    ui.selBtn.hidden = true;
    ensureUnits();
    if (state.mode !== 'selection') state.savedIdx = state.idx;
    state.mode = 'selection';
    state.savedChunks = state.chunks;
    state.savedUnits = state.units;
    state.chunks = chunkText(t, MAX_CHUNK).map(function (txt) {
      return { text: txt, el: null, secIdx: 0, secTitle: 'متن انتخاب‌شده', isFirstOfUnit: true };
    });
    state.units = [{ text: t }];
    state.idx = 0;
    openBar();
    state.playing = true; state.paused = false;
    clearUnitHighlight();
    try { synth.cancel(); } catch (e) {}
    stopKeepAlive(); startKeepAlive();
    acquireWakeLock();
    speakCurrent();
  }
  function exitSelectionMode(restorePos) {
    if (state.savedChunks) state.chunks = state.savedChunks;
    if (state.savedUnits) state.units = state.savedUnits;
    state.savedChunks = null; state.savedUnits = null;
    state.mode = 'lesson';
    if (restorePos) state.idx = state.savedIdx || 0;
  }

  /* --------------------------------------------------------- Wake Lock */
  function acquireWakeLock() {
    if (!('wakeLock' in doc) || !doc.wakeLock) return;
    try {
      var p = doc.wakeLock.request('screen');
      if (p && p.then) p.then(function (wl) { state.wakeLock = wl; }).catch(function () {});
    } catch (e) {}
  }
  function releaseWakeLock() {
    if (state.wakeLock) { try { state.wakeLock.release(); } catch (e) {} state.wakeLock = null; }
  }
  doc.addEventListener('visibilitychange', function () {
    if (doc.visibilityState === 'visible' && state.playing && !state.paused) acquireWakeLock();
  });

  /* ------------------------------------------------------- MediaSession */
  function setupMediaSession() {
    if (!('mediaSession' in win.navigator)) return;
    try {
      win.navigator.mediaSession.metadata = new win.MediaMetadata({
        title: lessonTitle(),
        artist: subjectName() ? ('درسنامهٔ ' + subjectName()) : 'کتابخانهٔ مدیکال',
        album: 'کتابخانهٔ مدیکال — گوش دادن به درس'
      });
      var set = function (name, fn) { try { win.navigator.mediaSession.setActionHandler(name, fn); } catch (e) {} };
      set('play', function () { if (state.paused) togglePlay(); else if (!state.playing) { ensureUnits(); openBar(); startFrom(state.idx || 0); } });
      set('pause', function () { if (state.playing && !state.paused) togglePlay(); });
      set('stop', function () { stopAll(true); });
      set('nexttrack', function () { ensureUnits(); openBar(); jumpSection(1); });
      set('previoustrack', function () { ensureUnits(); openBar(); jumpSection(-1); });
    } catch (e) {}
  }

  /* --------------------------------------------------------------- راه‌اندازی */
  function init() {
    if (!root || !root.isConnected) root = contentRoot();
    if (!root || !doc.body) return;
    buildUI();
    refreshVoices();
    if (synth && synth.addEventListener) synth.addEventListener('voiceschanged', refreshVoices);
    if (synth && 'onvoiceschanged' in synth) synth.onvoiceschanged = refreshVoices;
    /* کروم اندروید گاهی صداها را دیر می‌دهد؛ چند تلاش اول هم لازم است */
    [300, 1200, 3000].forEach(function (ms) { setTimeout(refreshVoices, ms); });
    doc.addEventListener('selectionchange', onSelectionChange);
    win.addEventListener('pagehide', function () {
      state.gen++;
      try { synth && synth.cancel(); } catch (e) {}
      stopKeepAlive(); releaseWakeLock();
    });
    setupMediaSession();
    syncMainBtn();
  }

  internals.buildUnits = buildUnits;
  internals.state = state;
  internals.ensureUnits = ensureUnits;

  win.MedXTTS = {
    supported: supported,
    play: function () { if (!supported) { buildUI(); openBar(); checkSupportHints(); return; } buildUI(); ensureUnits(); openBar(); startFrom(state.idx || 0); },
    pause: function () { if (state.playing && !state.paused) togglePlay(); },
    resume: function () { if (state.playing && state.paused) togglePlay(); else if (!state.playing) this.play(); },
    toggle: function () { togglePlay(); },
    stop: function () { stopAll(false); },
    playFrom: function (t) { buildUI(); ensureUnits(); openBar(); playFrom(t); },
    playSection: function (t) { this.playFrom(t); },
    nextSection: function () { ensureUnits(); jumpSection(1); },
    prevSection: function () { ensureUnits(); jumpSection(-1); },
    setRate: function (r) { var v = parseFloat(r); if (v && v >= 0.5 && v <= 3) settings.rate = v; persistSettings(); syncRateBtn(); rebuildChunks(); if (state.playing && !state.paused) restartCurrent(); },
    getState: function () {
      return {
        playing: state.playing, paused: state.paused, idx: state.idx,
        chunks: state.chunks.length, units: state.units.length,
        sections: state.sections.length, rate: settings.rate,
        voice: state.voice ? state.voice.name : null, hasFa: hasFaVoice(state.voices)
      };
    },
    _internals: internals
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : this, typeof document !== 'undefined' ? document : null);
