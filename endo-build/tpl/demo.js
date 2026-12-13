/* ══════════════════════════════════════════════════════════════════════════
   MedX Demo — موتور تعاملی درسنامه‌های غدد
   مسئولیت‌ها:
     ۱) کیس چندمرحله‌ای (انتخاب گزینه، بازخورد، باز کردن مرحلهٔ بعد)
     ۲) ابزار تفسیر آزمایش (ورودی بالینی → بازخورد قاعده‌محور)
     ۳) چک‌لیست «نکات مهم»
     ۴) بزرگ‌نمایی نمودار/تصویر (dialog)
     ۵) نمایش وضعیت ذخیره‌شده در LocalStorage
   هیچ داده‌ای به بیرون نمی‌رود؛ همه‌چیز محلی است.
   ══════════════════════════════════════════════════════════════════════════ */
(function (win, doc) {
  'use strict';
  var MedX = win.MedX || {};
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || doc).querySelectorAll(s)); }
  function fa(n) { return (MedX.fa ? MedX.fa(n) : String(n)); }

  /* ─────────────────────────────── ۱) کیس چندمرحله‌ای ────────────────────────── */
  function initCases() {
    $$('[data-caseq]').forEach(function (box) {
      var lid = box.getAttribute('data-caseq');
      var steps = $$('.caseq__step', box);
      var storeKey = 'medx.demo.cases.' + (doc.body.getAttribute('data-lesson') || 'x');
      var state = {};
      try { state = JSON.parse(win.localStorage.getItem(storeKey) || '{}'); } catch (e) { state = {}; }

      function save() {
        try { win.localStorage.setItem(storeKey, JSON.stringify(state)); } catch (e) {}
      }
      function reveal(i) {
        var step = steps[i]; if (!step) return;
        step.setAttribute('data-open', '1');
        var opts = $$('.caseq__opt', step);
        var picked = state[lid + ':' + i];
        opts.forEach(function (o) {
          if (o.getAttribute('data-k') === picked) {
            o.disabled = true;
            o.setAttribute('data-ok', o.getAttribute('data-k') === step.getAttribute('data-answer') ? '1' : '0');
            if (o.getAttribute('data-ok') !== '1') o.setAttribute('data-no', '1');
          } else if (o.getAttribute('data-k') === step.getAttribute('data-answer') && picked) {
            o.disabled = true; o.setAttribute('data-ok', '1');
          }
        });
        var fb = $('.caseq__fb', step);
        if (fb) fb.hidden = !picked;
        var next = steps[i + 1];
        if (next && picked === step.getAttribute('data-answer')) next.hidden = false;
      }
      steps.forEach(function (step, i) {
        if (i > 0) step.hidden = true;
        $$('.caseq__opt', step).forEach(function (o) {
          o.addEventListener('click', function () {
            state[lid + ':' + i] = o.getAttribute('data-k'); save(); reveal(i);
            if (MedX.toast) MedX.toast(o.getAttribute('data-k') === step.getAttribute('data-answer') ? 'درست — مرحلهٔ بعد باز شد' : 'بازخورد را بخوانید و گزینهٔ درست را ببینید', '');
          });
        });
        reveal(i);
      });
      if (Object.keys(state).length === 0 && steps[0]) steps[0].hidden = false;
    });
  }

  /* ─────────────────────── ۲) ابزار تفسیر آزمایش (قاعده‌محور) ───────────────────── */
  /* هر ابزار با data-lab="name" مشخص می‌شود و منطقش در LAB_RULES است. */
  var LAB_RULES = {
    /* محور تیروئید: TSH + FT4 (+T3) */
    thyroid: function (v) {
      var tsh = +v.tsh, ft4 = +v.ft4, tpo = v.tpo, out = [];
      if (isNaN(tsh)) return '<b>عدد TSH را وارد کنید.</b>';
      var high = tsh > 4.2, low = tsh < 0.4;
      var f4hi = ft4 > 1.8, f4lo = ft4 < 0.9;
      if (!high && !low && !f4hi && !f4lo) out.push('<span class="good">اهوتیروئید</span> — TSH و FT4 در محدوده؛ اگر گره یا گواتر است، ارزیابی ساختاری جدا است.');
      if (high && !f4lo) out.push(f4hi ? '<span class="bad">تیروتوکسیکوز اولیه</span> — TSH سرکوب‌شده با FT4 بالا؛ گام بعد: تشخیص علت (TSI/TRAb، آنتی‌بادی، اسکن/سونو).' :
        '<span class="warn">تیروتوکسیکوز تحت‌بالینی</span> — TSH پایین با FT4 طبیعی؛ علل غیرتیروئیدی، دارو و سیر طبیعی بیماری را در نظر بگیرید.');
      if (high && f4lo) out.push('<span class="bad">کم‌کاری تیروئید اولیه</span> — TSH بالا با FT4 پایین؛ آنتی‌TPO برای هاشیموتو و شروع لووتیروکسین طبق وزن.');
      if (high && !f4lo && !f4hi) out.push('<span class="warn">کم‌کاری تیروئید تحت‌بالینی</span> — TSH کمی بالا با FT4 طبیعی؛ تکرار آزمایش پس از ۶–۱۲ هفته و در صورت TSH&gt;۱۰ یا علامت/بارداری/بارداری‌خواهی، درمان.');
      if (low && !f4lo) out.push('<span class="warn">احتمال تیروتوکسیکوز</span> — TSH پایین؛ FT4/FT3 را تکرار کنید و علل غیرتیروئیدی (بیماری حاد، کورتون، دوپامین) و داروهای حاوی تیروئید را کنار بگذارید.');
      if (low && f4lo) out.push('<span class="bad">کم‌کاری مرکزی</span> — TSH پایین/طبیعی با FT4 پایین؛ ارزیابی هیپوفیز و سایر محورها (۸ صبح کورتیزول، پرولاکتین، IGF-1).');
      if (tpo === 'pos') out.push('آنتی‌TPO مثبت: زمینهٔ خودایمنی (هاشیموتو) محتمل است؛ با عملکرد تیروئید هم‌خوان کنید.');
      return out.join('<br>');
    },
    /* تشخیص دیابت: FPG، 2hPG، HbA1c، علائم */
    dm: function (v) {
      var fpg = +v.fpg, ogtt = +v.ogtt, a1c = +v.a1c, sym = v.sym === '1';
      var out = [];
      if (isNaN(fpg) && isNaN(ogtt) && isNaN(a1c)) return '<b>دست‌کم یک عدد وارد کنید.</b>';
      var dm = (fpg >= 126) || (ogtt >= 200) || (a1c >= 6.5) || (sym && (fpg >= 200 || ogtt >= 200));
      var pre = (!dm) && ((fpg >= 100 && fpg <= 125) || (ogtt >= 140 && ogtt <= 199) || (a1c >= 5.7 && a1c <= 6.4));
      if (dm) out.push('<span class="bad">دیابت ملیتوس</span> — معیار برقرار است. در نبود هایپرگلیسمی واضح، معیار باید در روز دوم تکرار/تأیید شود. نوع (۱/۲/سایر) با بالین، سن، وزن، کتون، C-peptide و آنتی‌بادی تعیین می‌شود.');
      else if (pre) out.push('<span class="warn">پره‌دیابت</span> — FPG ۱۰۰–۱۲۵ یا OGTT ۱۴۰–۱۹۹ یا HbA1c ۵٫۷–۶٫۴٪؛ مداخلهٔ سبک زندگی و بازآزمایی سالانه.');
      else out.push('<span class="good">در محدودهٔ نرمال</span> — در بیمار پرخطر، تکرار آزمایش یا OGTT را در نظر بگیرید.');
      if (a1c >= 6.5 && sym) out.push('علائم کلاسیک + قند تصادفی ≥۲۰۰ یا HbA1c ≥۶٫۵٪ نیازی به تأیید دوم ندارد.');
      return out.join('<br>');
    },
    /* کفایت ۲۵OH-D / کلسیم / PTH */
    bone: function (v) {
      var d = +v.d25, ca = +v.ca, pth = +v.pth;
      var out = [];
      if (!isNaN(d)) {
        if (d < 12) out.push('<span class="bad">کمبود شدید ویتامین D</span> (&lt;۱۲ ng/mL) — درمان بارگذاری ویتامین D و بررسی استئومالاسی.');
        else if (d < 20) out.push('<span class="warn">کمبود ویتامین D</span> (۱۲–۱۹) — مکمل‌یابی و اصلاح سبک زندگی.');
        else if (d < 30) out.push('<span class="warn">ناکافی</span> (۲۰–۲۹) — در بیمار پرخطر مکمل و بازآزمایی.');
        else out.push('<span class="good">کافی</span> (≥۳۰ ng/mL).');
      }
      if (!isNaN(ca) && !isNaN(pth)) {
        if (ca > 10.2 && pth > 65) out.push('کلسیم بالا + PTH بالا/طبیعی-بالا: <b>هیپرپاراتیروئیدیسم اولیه</b> را جدی بگیرید.');
        if (ca > 10.2 && pth < 20) out.push('کلسیوم بالا + PTH پایین: علل غیرPTH (بدخیمی، ویتامین D، گرانولوماتوز) را بررسی کنید.');
        if (ca < 8.6 && pth > 65) out.push('هیپوکلسمی با PTH بالا: کمبود ویتامین D/کلسیم یا مقاومت به PTH.');
        if (ca < 8.6 && pth < 15) out.push('هیپوکلسمی با PTH پایین: هیپوپاراتیروئیدی (پس از جراحی گردن، خودایمن).');
      }
      return out.join('<br>') || '<b>داده کافی نیست.</b>';
    },
    /* پروفایل لیپید */
    lipid: function (v) {
      var ldl = +v.ldl, tg = +v.tg, hdl = +v.hdl, out = [];
      if (!isNaN(ldl)) out.push(ldl >= 190 ? '<span class="bad">LDL ≥۱۹۰</span> — بررسی هیپرکلسترولمی خانوادگی و درمان دارویی.' :
        ldl >= 130 ? '<span class="warn">LDL بالا</span> — بسته به خطر کلی (ASCVD) هدف و درمان تعیین می‌شود.' :
          '<span class="good">LDL هدف‌بندی‌شده</span> — عدد را با سطح خطر بیمار مقایسه کنید.');
      if (!isNaN(tg)) out.push(tg >= 500 ? '<span class="bad">TG ≥۵۰۰</span> — خطر پانکراتیت؛ ابتدا TG و سپس LDL هدف.' :
        tg >= 150 ? '<span class="warn">TG بالا</span> — سبک زندگی، کنترل قند، بررسی ثانویه.' : '<span class="good">TG طبیعی</span>.');
      if (!isNaN(hdl)) out.push(hdl < 40 ? '<span class="warn">HDL پایین (&lt;۴۰)</span> — شاخص خطر است نه هدف دارویی مستقل.' : '<span class="good">HDL مطلوب</span>.');
      return out.join('<br>') || '<b>عددی وارد کنید.</b>';
    },
    /* HbA1c → eAG */
    a1c: function (v) {
      var a = +v.a1c; if (isNaN(a)) return '<b>HbA1c را وارد کنید.</b>';
      var eag = 28.7 * a - 46.7;
      var s = '<b>eAG ≈ ' + eag.toFixed(0) + ' mg/dL</b> (' + (eag / 18).toFixed(1) + ' mmol/L) بر پایهٔ فرمول استاندارد.';
      if (a < 7) s += ' <span class="good">در محدودهٔ هدف عمومی برای بیشتر بزرگسالان غیرباردار.</span>';
      else if (a < 8) s += ' <span class="warn">بالاتر از هدف عمومی؛ عوامل مؤثر (تغذیه، پایبندی، دارو، هیپوگلیسمی) را بازبینی کنید.</span>';
      else s += ' <span class="bad">کنترل نامناسب؛ تشدید درمان و بررسی علل ثانویه/عوارض لازم است.</span>';
      return s;
    }
  };

  function initLabs() {
    $$('[data-lab]').forEach(function (box) {
      var name = box.getAttribute('data-lab');
      var rule = LAB_RULES[name]; if (!rule) return;
      var out = $('.labout', box);
      function run() {
        var v = {};
        $$('[data-f]', box).forEach(function (i) { v[i.getAttribute('data-f')] = i.value.trim(); });
        out.innerHTML = rule(v) || '';
      }
      $$('[data-f]', box).forEach(function (i) {
        i.addEventListener('input', run);
        i.addEventListener('change', run);
      });
      var b = $('[data-run]', box);
      if (b) b.addEventListener('click', run);
      run();
    });
  }

  /* ───────────────────────────── ۳) چک‌لیست نکات مهم ───────────────────────────── */
  function initChecks() {
    var key = 'medx.demo.checks.' + (doc.body.getAttribute('data-lesson') || 'x');
    var state = {};
    try { state = JSON.parse(win.localStorage.getItem(key) || '{}'); } catch (e) {}
    var boxes = $$('.kcheck input[type=checkbox]');
    boxes.forEach(function (cb, i) {
      var id = cb.getAttribute('data-k') || ('k' + i);
      cb.checked = !!state[id];
      cb.addEventListener('change', function () {
        state[id] = cb.checked;
        try { win.localStorage.setItem(key, JSON.stringify(state)); } catch (e) {}
      });
    });
  }

  /* ─────────────────────────── ۴) بزرگ‌نمایی تصویر/نمودار ──────────────────────── */
  function initZoom() {
    var dlg = $('#demo-zoom');
    if (!dlg || !dlg.showModal) return;
    var host = $('[data-zoom-host]', dlg), cap = $('[data-zoom-cap]', dlg);
    $$('figure.demo > svg, figure.atlas img').forEach(function (el) {
      el.classList.add('demo-zoom');
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.addEventListener('click', open);
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      function open() {
        var fig = el.closest('figure');
        var fc = fig ? $('figcaption', fig) : null;
        host.innerHTML = '';
        if (el.tagName.toLowerCase() === 'img') {
          var im = doc.createElement('img');
          im.src = el.getAttribute('data-full') || el.currentSrc || el.src; im.alt = el.alt || '';
          im.style.maxWidth = '100%'; host.appendChild(im);
        } else { host.appendChild(el.cloneNode(true)); }
        if (cap) cap.innerHTML = fc ? fc.innerHTML : '';
        dlg.showModal();
      }
    });
    $$('[data-zoom-close]', dlg).forEach(function (b) { b.addEventListener('click', function () { dlg.close(); }); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  }

  /* ───────────────────────────── ۵) نقطهٔ اتصال مقدار ذخیره‌شده ───────────────── */
  function initFooterState() {
    var el = $('[data-demo-state]');
    if (!el) return;
    function show() {
      try {
        var s = JSON.parse(win.localStorage.getItem('medx.state.v1') || '{}');
        var lid = doc.body.getAttribute('data-lesson');
        var L = (s.lessons || {})[lid] || {};
        var read = (L.read || []).length;
        var secs = doc.querySelectorAll('.sec[data-sec-id]').length;
        el.textContent = read ? ('وضعیت ذخیرهٔ این دستگاه: ' + fa(read) + ' از ' + fa(secs) + ' بخش خوانده‌شده') :
          'هنوز بخشی را به‌عنوان خوانده‌شده علامت نزده‌اید — همه‌چیز روی همین دستگاه ذخیره می‌شود.';
      } catch (e) { el.textContent = ''; }
    }
    show(); win.addEventListener('storage', show);
    setInterval(show, 4000);
  }

  function boot() { initCases(); initLabs(); initChecks(); initZoom(); initFooterState(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(window, document);
