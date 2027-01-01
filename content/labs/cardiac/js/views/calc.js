/* ============================================================================
 * views/calc.js — هاب ماشین‌حساب‌های کاردیولوژی (Cardiology Calculators Hub).
 *
 * ۶ ابزار بالینی تعاملی با تفسیر آنی:
 * 1) QTc (Bazett / Fridericia / Framingham)
 * 2) MAP & Pulse Pressure
 * 3) CHA2DS2-VASc Score
 * 4) HAS-BLED Score
 * 5) HEART Score (ACS Risk)
 * 6) Body Surface Area (BSA Mosteller & DuBois)
 * ==========================================================================*/

import { h, clear, panel, faNum } from '../ui/kit.js';

export function mount(root) {
  root.append(
    h('div.row', { style: 'margin-bottom:14px;flex-wrap:wrap;gap:10px' },
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:800' }, 'هاب ماشین‌حساب‌های قلبی'),
        h('div.small.muted', {}, 'محاسبه آنی معیارهای بالینی قلب، ECG و امتیازدهی ریسک با تفسیر راهنمای بالینی')),
      h('div.spacer'),
      h('span.chip.ok', {}, '۶ ابزار بالینی')),
    h('div.calc-grid', {},
      buildQTc(),
      buildMAP(),
      buildCHA2DS2(),
      buildHASBLED(),
      buildHEART(),
      buildBSA()
    )
  );

  /* 1. QTc */
  function buildQTc() {
    let qt = 410;
    let hr = 75;
    let sex = 'male';
    const out = h('div');

    function calc() {
      clear(out);
      const rr = 60 / Math.max(25, hr);
      const baz = Math.round((qt / 1000 / Math.sqrt(rr)) * 1000);
      const frid = Math.round((qt / 1000 / Math.cbrt(rr)) * 1000);
      const fram = Math.round(qt + 154 * (1 - rr));
      const limit = sex === 'female' ? 460 : 450;
      const cls = baz >= 500 ? 'bad' : baz > limit ? 'gold' : 'ok';
      const msg = baz >= 500
        ? 'خطر بالای Torsades de Pointes (QTc ≥ ۵۰۰ ms) — داروهای طولانی‌کنندهٔ QT را قطع و Mg/K چک کنید'
        : baz > limit
          ? `طولانی‌تر از آستانهٔ طبیعی (${faNum(limit)} ms) — بررسی داروها و الکترولیت‌ها`
          : 'در محدودهٔ طبیعی';
      out.append(
        h('div.calc-result-pill', {},
          h('span.small', {}, 'Bazett / Fridericia / Framingham'),
          h('span.mono', { style: 'font-weight:800;font-size:15px;color:var(--teal-bright)' }, `${baz} / ${frid} / ${fram} ms`)),
        h('div', { style: 'margin-top:8px' }, h('span.chip.' + cls, {}, msg))
      );
    }

    const qtIn = h('input', { type: 'number', value: '410', min: '200', max: '800', oninput: (e) => { qt = +e.target.value || 400; calc(); } });
    const hrIn = h('input', { type: 'number', value: '75', min: '25', max: '240', oninput: (e) => { hr = +e.target.value || 75; calc(); } });
    const sexSel = h('select', { onchange: (e) => { sex = e.target.value; calc(); } },
      h('option', { value: 'male' }, 'مرد (طبیعی ≤ ۴۵۰ ms)'),
      h('option', { value: 'female' }, 'زن (طبیعی ≤ ۴۶۰ ms)'));
    calc();

    return panel('۱ · اصلاح فاصلهٔ QT (QTc)', 'Bazett, Fridericia & Framingham',
      h('div.col', { style: 'gap:8px' },
        h('div.grid.g3', { style: 'gap:8px' },
          h('div', {}, h('div.small.muted', {}, 'QT (ms)'), qtIn),
          h('div', {}, h('div.small.muted', {}, 'HR (bpm)'), hrIn),
          h('div', {}, h('div.small.muted', {}, 'جنس'), sexSel)),
        out));
  }

  /* 2. MAP & Pulse Pressure */
  function buildMAP() {
    let sbp = 120, dbp = 80;
    const out = h('div');

    function calc() {
      clear(out);
      const map = Math.round(dbp + (sbp - dbp) / 3);
      const pp = sbp - dbp;
      const cls = map < 65 ? 'bad' : map > 105 ? 'gold' : 'ok';
      const note = map < 65
        ? 'هیپوپرفیوژن بافتی (MAP < ۶۵ mmHg) — نیاز به احیا/وازوپرسور'
        : pp > 60
          ? 'فشار نبض پهن (PP > ۶۰) — شک به نارسایی آئورت (AR)، تیروتوکسیکوز یا سفتی آئورت'
          : pp < 25
            ? 'فشار نبض باریک (PP < ۲۵) — شک به تامپوناد، تنگی شدید آئورت یا شوک'
            : 'پرفیوژن شریانی و فشار نبض متعادل';
      out.append(
        h('div.calc-result-pill', {},
          h('span.small', {}, 'MAP / فشار نبض (PP)'),
          h('span.mono', { style: 'font-weight:800;font-size:15px;color:var(--teal-bright)' }, `MAP ${map} · PP ${pp} mmHg`)),
        h('div', { style: 'margin-top:8px' }, h('span.chip.' + cls, {}, note))
      );
    }

    const sIn = h('input', { type: 'number', value: '120', min: '40', max: '260', oninput: (e) => { sbp = +e.target.value || 120; calc(); } });
    const dIn = h('input', { type: 'number', value: '80', min: '20', max: '160', oninput: (e) => { dbp = +e.target.value || 80; calc(); } });
    calc();

    return panel('۲ · فشار شریانی متوسط (MAP) و فشار نبض', 'DBP + (SBP - DBP) / 3',
      h('div.col', { style: 'gap:8px' },
        h('div.grid.g2', { style: 'gap:8px' },
          h('div', {}, h('div.small.muted', {}, 'فشار سیستولیک (SBP)'), sIn),
          h('div', {}, h('div.small.muted', {}, 'فشار دیاستولیک (DBP)'), dIn)),
        out));
  }

  /* 3. CHA2DS2-VASc */
  function buildCHA2DS2() {
    const items = [
      { id: 'c', lbl: 'نارسایی قلبی / اختلال LV (CHF)', pts: 1 },
      { id: 'h', lbl: 'پرفشاری خون (Hypertension)', pts: 1 },
      { id: 'a2', lbl: 'سن ≥ ۷۵ سال', pts: 2 },
      { id: 'd', lbl: 'دیابت ملیتوس', pts: 1 },
      { id: 's2', lbl: 'سابقه سکته مغزی / TIA / ترومبوآمبولی', pts: 2 },
      { id: 'v', lbl: 'بیماری عروقی (MI قبلی، PAD، پلاک آئورت)', pts: 1 },
      { id: 'a1', lbl: 'سن ۶۵ تا ۷۴ سال', pts: 1 },
      { id: 'sc', lbl: 'جنس مؤنث (Sex Category)', pts: 1 },
    ];
    const state = new Set();
    const out = h('div');

    function calc() {
      clear(out);
      let score = 0;
      items.forEach((it) => { if (state.has(it.id)) score += it.pts; });
      const female = state.has('sc');
      const high = female ? score >= 3 : score >= 2;
      const mod = female ? score === 2 : score === 1;
      const rec = high
        ? 'اندیکاسیون قطعی ضدانعقاد خوراکی (DOAC یا وارفارین)'
        : mod
          ? 'در نظر گرفتن ضدانعقاد بر اساس ریسک خونریزی و ترجیح بیمار'
          : 'ریسک پایین — معمولاً نیازی به ضدانعقاد نیست';
      out.append(
        h('div.calc-result-pill', {},
          h('span.small', {}, 'امتیاز CHA₂DS₂-VASc'),
          h('span.mono', { style: 'font-weight:800;font-size:16px;color:var(--teal-bright)' }, `${score} / 9`)),
        h('div', { style: 'margin-top:8px' }, h('span.chip.' + (high ? 'bad' : mod ? 'gold' : 'ok'), {}, rec))
      );
    }

    const checks = h('div.grid.g2', { style: 'gap:6px' },
      items.map((it) => h('label', { style: 'display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer' },
        h('input', {
          type: 'checkbox', style: 'width:auto',
          onchange: (e) => {
            if (e.target.checked) state.add(it.id); else state.delete(it.id);
            calc();
          },
        }),
        h('span', {}, `${it.lbl} (+${faNum(it.pts)})`)))
    );
    calc();

    return panel('۳ · امتیاز CHA₂DS₂-VASc در فیبریلاسیون دهلیزی', 'تعیین نیاز به ضدانعقاد', checks, out);
  }

  /* 4. HAS-BLED */
  function buildHASBLED() {
    const items = [
      { id: 'h', lbl: 'پرفشاری خون کنترل‌نشده (SBP > 160)' },
      { id: 'r', lbl: 'اختلال عملکرد کلیه (دیالیز/Cr > ۲٫۲۶)' },
      { id: 'l', lbl: 'اختلال عملکرد کبد (سیروز/بیلی‌روبین ۲×)' },
      { id: 's', lbl: 'سابقه سکته مغزی' },
      { id: 'b', lbl: 'سابقه خونریزی عمده یا استعداد خونریزی' },
      { id: 'i', lbl: 'INR ناپایدار (TTR < ۶۰٪)' },
      { id: 'e', lbl: 'سن > ۶۵ سال' },
      { id: 'd', lbl: 'مصرف ضدپلاکت / NSAIDs یا الکل' },
    ];
    const state = new Set();
    const out = h('div');

    function calc() {
      clear(out);
      const score = state.size;
      const high = score >= 3;
      out.append(
        h('div.calc-result-pill', {},
          h('span.small', {}, 'امتیاز HAS-BLED'),
          h('span.mono', { style: 'font-weight:800;font-size:16px;color:var(--amber)' }, `${score} / 8`)),
        h('div', { style: 'margin-top:8px' }, h('span.chip.' + (high ? 'bad' : 'ok'), {},
          high ? 'ریسک خونریزی بالا (≥ ۳) — اصلاح عوامل قابل تغییر و پایش نزدیک (مانع ضدانعقاد نیست)' : 'ریسک خونریزی پایین تا متوسط'))
      );
    }

    const checks = h('div.grid.g2', { style: 'gap:6px' },
      items.map((it) => h('label', { style: 'display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer' },
        h('input', {
          type: 'checkbox', style: 'width:auto',
          onchange: (e) => { if (e.target.checked) state.add(it.id); else state.delete(it.id); calc(); },
        }),
        h('span', {}, it.lbl)))
    );
    calc();

    return panel('۴ · امتیاز HAS-BLED', 'ارزیابی ریسک خونریزی با ضدانعقاد', checks, out);
  }

  /* 5. HEART Score */
  function buildHEART() {
    const dims = [
      { id: 'H', lbl: 'شرح حال (History)', opts: [['کم‌مشکوک (۰)', 0], ['متوسط (۱)', 1], ['شدیداً مشکوک (۲)', 2]] },
      { id: 'E', lbl: 'نوار قلب (ECG)', opts: [['نرمال (۰)', 0], ['تغییر غیراختصاصی repol (۱)', 1], ['افت قطعی ST (۲)', 2]] },
      { id: 'A', lbl: 'سن (Age)', opts: [['< ۴۵ سال (۰)', 0], ['۴۵–۶۴ سال (۱)', 1], ['≥ ۶۵ سال (۲)', 2]] },
      { id: 'R', lbl: 'ریسک‌فاکتورها', opts: [['هیچ (۰)', 0], ['۱–۲ ریسک‌فاکتور (۱)', 1], ['≥ ۳ یا بیماری عروقی (۲)', 2]] },
      { id: 'T', lbl: 'تروپونین اولیه', opts: [['≤ نرمال (۰)', 0], ['۱–۳× نرمال (۱)', 1], ['> ۳× نرمال (۲)', 2]] },
    ];
    const vals = { H: 0, E: 0, A: 0, R: 0, T: 0 };
    const out = h('div');

    function calc() {
      clear(out);
      const total = Object.values(vals).reduce((a, b) => a + b, 0);
      const cls = total >= 7 ? 'bad' : total >= 4 ? 'gold' : 'ok';
      const rec = total <= 3
        ? 'ریسک پایین (MACE < ۱٫۷٪) — امکان ترخیص زودهنگام با پیگیری سرپایی'
        : total <= 6
          ? 'ریسک متوسط (MACE ۱۲–۱۷٪) — بستری جهت مشاهده و تروپونین سریال'
          : 'ریسک بالا (MACE ۵۰–۶۵٪) — درمان تهاجمی زودهنگام ACS و آنژیوگرافی';
      out.append(
        h('div.calc-result-pill', {},
          h('span.small', {}, 'امتیاز HEART'),
          h('span.mono', { style: 'font-weight:800;font-size:16px;color:var(--teal-bright)' }, `${total} / 10`)),
        h('div', { style: 'margin-top:8px' }, h('span.chip.' + cls, {}, rec))
      );
    }

    const sels = h('div.col', { style: 'gap:6px' },
      dims.map((d) => h('div.row', { style: 'justify-content:space-between;gap:8px;align-items:center' },
        h('span.small', { style: 'min-width:120px' }, d.lbl),
        h('select', {
          style: 'max-width:220px',
          onchange: (e) => { vals[d.id] = +e.target.value; calc(); },
        }, d.opts.map(([lbl, v]) => h('option', { value: String(v) }, lbl)))))
    );
    calc();

    return panel('۵ · امتیاز HEART در درد قفسهٔ سینه', 'پیش‌بینی حوادث قلبی ۶ هفته‌ای (MACE)', sels, out);
  }

  /* 6. BSA */
  function buildBSA() {
    let wt = 72, ht = 174;
    const out = h('div');

    function calc() {
      clear(out);
      const most = Math.sqrt((wt * ht) / 3600);
      const dubois = 0.007184 * Math.pow(wt, 0.425) * Math.pow(ht, 0.725);
      out.append(
        h('div.calc-result-pill', {},
          h('span.small', {}, 'سطح بدن (Mosteller / DuBois)'),
          h('span.mono', { style: 'font-weight:800;font-size:15px;color:var(--teal-bright)' }, `${most.toFixed(2)} / ${dubois.toFixed(2)} m²`)),
        h('div.small.muted', { style: 'margin-top:8px' }, 'کاربرد: محاسبهٔ شاخص قلبی (Cardiac Index = CO / BSA) و شاخص حجم دریچه آئورت (AVAi).')
      );
    }

    const wIn = h('input', { type: 'number', value: '72', min: '20', max: '250', oninput: (e) => { wt = +e.target.value || 70; calc(); } });
    const hIn = h('input', { type: 'number', value: '174', min: '80', max: '230', oninput: (e) => { ht = +e.target.value || 170; calc(); } });
    calc();

    return panel('۶ · سطح بدن (BSA) و شاخص قلبی', 'فرمول Mosteller و DuBois',
      h('div.col', { style: 'gap:8px' },
        h('div.grid.g2', { style: 'gap:8px' },
          h('div', {}, h('div.small.muted', {}, 'وزن (kg)'), wIn),
          h('div', {}, h('div.small.muted', {}, 'قد (cm)'), hIn)),
        out));
  }

  return { destroy() {} };
}
