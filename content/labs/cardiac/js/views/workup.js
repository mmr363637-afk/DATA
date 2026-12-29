/* ============================================================================
 * views/workup.js — کیس تعاملی چندمرحله‌ای: نوار → تصمیم → پیامد.
 *
 * سه کیس بالینی، در هر گام یک تصمیم؛ بازخورد فوری با توضیح «چرا».
 * نوار هر کیس از همان مدل دایپل تولید می‌شود (لید از BEST_LEAD) و قابل چاپ است.
 * ==========================================================================*/

import { h, clear, panel, faNum } from '../ui/kit.js';
import { shatterAt } from '../ui/glass.js';
import { WORKUPS } from '../data/workup.js';
import { PATTERNS } from '../data/patterns.js';
import { renderECG } from '../core/engine.js';
import { drawStrip } from '../ui/strip.js';
import { BEST_LEAD } from './library.js';
import { printHTML } from '../ui/report.js';

const KEY = 'heartecg.workup';

const loadState = () => {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
};
const saveState = (st) => {
  try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* ignore */ }
};

export function mount(root) {
  let store = loadState();          // { [caseId]: { best, tries } }
  let caseIdx = -1;                 // -۱ = فهرست کیس‌ها
  let step = 0;
  let picked = null;
  let revealed = false;
  let score = 0;
  let wrongs = [];
  let decisions = [];          // {ok} برای گام‌های انجام‌شده (کیس دینامیک)

  const head = h('div.row', { style: 'margin-bottom:14px' });
  const body = h('div');
  root.append(head, body);

  const wk = () => WORKUPS[caseIdx];
  const patternOf = (w) => PATTERNS.find((p) => p.id === w.ecg) || PATTERNS[0];

  /* ------------------------------------------------------------------ سرصفحه */
  function paintHead() {
    clear(head);
    const bestSum = Object.entries(store).reduce((a, [, v]) => a + (v.best || 0), 0);
    head.append(...[
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'کیس تعاملی — تصمیم بالینی'),
        h('div.small.muted', {}, caseIdx < 0
          ? 'یک کیس انتخاب کنید؛ هر گام یک تصمیم با بازخورد «چرا».'
          : `${wk().fa} — گام ${faNum(Math.min(step + 1, wk().steps.length))} از ${faNum(wk().steps.length)}`)),
      h('div.spacer'),
      h('span.chip.ok', {}, `بهترین مجموع: ${faNum(bestSum)} / ${faNum(WORKUPS.length * 3)}`),
      caseIdx >= 0 ? h('button.btn.sm.ghost', { onclick: () => { caseIdx = -1; paint(); } }, 'فهرست کیس‌ها') : null,
    ].filter(Boolean));
  }

  /* ------------------------------------------------------------------ نوار */
  function ecgPanel(w, step, decisions, height = 150) {
    let p, label;
    if (w.dynamic) {
      const stg = w.stage(step, decisions);
      p = PATTERNS.find((x) => x.id === stg.pattern) || PATTERNS[0];
      label = stg.label;
    } else {
      p = patternOf(w);
      label = `لید ${BEST_LEAD[p.id] || 'II'} · ۲۵ mm/s`;
    }
    const res = renderECG({
      rhythm: p.rhythm, rate: p.rate, morph: p.morph,
      duration: 4200, sampleRate: 300, extraLeads: true, baselineWander: 0.02,
    });
    const lead = BEST_LEAD[p.id] || 'II';
    const cv = h('canvas', { style: `width:100%;height:${height}px;display:block;border-radius:8px` });
    requestAnimationFrame(() => drawStrip(cv, res, { lead, t0: 300, t1: 3900, height }));
    return panel('نوار بیمار', label, cv,
      h('div.small.muted', { style: 'margin-top:8px' }, 'تولیدشده با مدل دایپل — نه تصویر ذخیره‌شده.'));
  }

  /* ------------------------------------------------------------------ فهرست */
  function paintList() {
    const list = h('div.grid.g3');
    WORKUPS.forEach((w, i) => {
      const st = store[w.id] || {};
      const p = patternOf(w);
      const res = renderECG({ rhythm: p.rhythm, rate: p.rate, morph: p.morph, duration: 3800, sampleRate: 250 });
      const lead = BEST_LEAD[p.id] || 'II';
      const cv = h('canvas', { style: 'width:100%;height:88px;display:block;border-radius:8px' });
      requestAnimationFrame(() => drawStrip(cv, res, { lead, t0: 250, t1: 3400, height: 88 }));
      const card = h('section.panel', { style: 'cursor:pointer' },
        h('header.panel-head', {}, h('h2', {}, w.fa), h('div.spacer'),
          st.best != null
            ? h('span.chip.ok', {}, `بهترین ${faNum(st.best)}/${faNum(w.steps.length)}`)
            : h('span.chip', {}, 'دیده‌نشده')),
        h('div.panel-body', { style: 'padding:10px' },
          cv,
          h('div.small.muted', { style: 'margin-top:8px;min-height:44px' }, w.short),
          h('div.row', { style: 'margin-top:4px' },
            h('span.chip.violet', {}, 'لید ' + lead),
            h('span.chip', {}, `${faNum(w.steps.length)} تصمیم`))));
      card.addEventListener('click', () => { caseIdx = i; paintDialog(); });
      list.appendChild(card);
    });
    body.append(list);
  }

  /* ------------------------------------------------------------ شروع یک کیس */
  function paintDialog() {
    paintHead();
    clear(body);
    const w = wk();
    body.append(
      panel(w.fa, 'شرح حال', h('div', {},
        h('div.small', { style: 'line-height:1.95' }, w.short),
        h('div.mono.small', { style: 'margin-top:6px;color:var(--muted)' }, w.vitals),
        h('div.row', { style: 'margin-top:12px;gap:8px' },
          h('button.btn.primary', { onclick: () => { step = 0; picked = null; revealed = false; score = 0; wrongs = []; decisions = []; paintStep(); } }, 'شروع کیس'),
          h('button.btn.ghost', { onclick: () => { caseIdx = -1; paint(); } }, 'بازگشت به فهرست')))),
      ecgPanel(w, 0, []));
  }

  /* -------------------------------------------------------------------- گام */
  function paintStep() {
    const w = wk();
    const s = w.steps[step];
    const correct = s.opts.find((o) => o.ok);
    paintHead();
    clear(body);

    const baseOpt = 'justify-content:flex-start;text-align:right;padding:12px 14px;font-size:13px;'
      + 'border-radius:10px;opacity:1;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.12);color:#dbe6ee';
    const optButtons = [];
    const opts = h('div.col', { style: 'gap:8px' }, s.opts.map((o, i) => {
      let style = '';
      let mark = '';
      if (revealed) {
        if (o.ok) { style = 'border-color:var(--accent);background:rgba(28,178,140,.14);color:var(--accent)'; mark = ' ✓'; }
        else if (i === picked) { style = 'border-color:#d4463f;background:rgba(212,70,63,.14);color:#ff9aa4'; mark = ' ✗'; }
        else style = 'opacity:.62';
      } else if (i === picked) style = 'border-color:var(--accent-2);background:rgba(76,160,240,.16);color:#fff';
      const btn = h('button.btn.sm.ghost', {
        style: baseOpt + style,
        disabled: revealed,
        onclick: () => { picked = i; paintStep(); },
      }, `${faNum(i + 1)}. ${o.t}${mark}`);
      optButtons[i] = btn;
      return btn;
    }));

    const feedback = revealed ? h('div.note' + (s.opts[picked].ok ? '.ok' : '.warn'), { style: 'margin-top:14px' },
      h('h4', {}, s.opts[picked].ok ? '✓ تصمیم درست' : '✗ تصمیم درست: ' + (correct ? correct.t : '')),
      h('div.small', { style: 'line-height:1.95' }, s.opts[picked].ok ? s.opts[picked].why : (correct ? correct.why : ''))) : null;

    body.append(
      h('div.grid.g-side', {},
        h('div.col', {},
          panel(s.q, `${w.fa} · گام ${faNum(step + 1)}`, h('div', {},
            opts,
            h('div.row', { style: 'margin-top:14px' },
              h('button.btn.primary', {
                disabled: picked == null || revealed,
                onclick: () => {
                  revealed = true;
                  decisions.push({ ok: s.opts[picked].ok });
                  if (s.opts[picked].ok) { score += 1; }
                  else { wrongs.push(step); if (optButtons[picked]) shatterAt(optButtons[picked], { volume: 0.5 }); }
                  paintStep();
                },
              }, 'ثبت تصمیم'),
              h('div.spacer'),
              revealed ? h('button.btn', { onclick: next }, step + 1 >= w.steps.length ? 'جمع‌بندی کیس' : 'گام بعدی') : null),
            feedback,
            h('div.row', { style: 'margin-top:14px' },
              h('div', { style: 'flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.08)' },
                h('div', { style: `width:${((step + (revealed ? 1 : 0)) / w.steps.length) * 100}%;height:100%;border-radius:3px;background:var(--accent)` })),
              h('span.small.mono.muted', {}, `${faNum(step + (revealed ? 1 : 0))}/${faNum(w.steps.length)}`)))),
          ecgPanel(w, step, decisions, 130)),
        h('aside.col', {},
          panel('وضعیت', w.fa,
            h('div.grid.g2', {},
              h('div.stat', {}, h('div.k', {}, 'امتیاز'), h('div.v.ok', {}, `${faNum(score)} / ${faNum(w.steps.length)}`)),
              h('div.stat', {}, h('div.k', {}, 'گام'), h('div.v', {}, `${faNum(step + 1)}/${faNum(w.steps.length)}`))),
            h('div.small.muted', { style: 'margin-top:10px' },
              'هر گام یک تصمیم واقعی از مسیر بالینی است؛ اگر اشتباه شد، فوراً دلیل درست را می‌بینید.')),
          panel('یادآوری', 'قاعدهٔ کلی',
            h('div.small', { style: 'line-height:1.95' },
              '۱. اول پایدار یا ناپایدار. ', h('br'),
              '۲. بعد تشخیص نوار (چه الگویی؟). ', h('br'),
              '۳. بعد اقدام بعدی (دارو، آنژیو، پیس‌میکر). ', h('br'),
              '۴. آخر: چه چیزی می‌تواند وضع را بدتر کند؟')),
          clinicalThresholdsPanel(),
          riskScoresPanel(),
          drugDosingPanel())
        )
    );
  }

  /** پنل مرجع thresholdهای قابل‌اقدام بالینی */
  function clinicalThresholdsPanel() {
    const rows = [
      ['ST ↑ ≥ 0.2 mV', 'ST elevation در ۲ لید مجاور = STEMI'],
      ['ST ↑ ≥ 0.15 mV (V2–V3)', ' کلا marking در لیدهای پره‌کورد (آستانه پایین‌تر)'],
      ['ST ↓ ≥ 0.1 mV', 'ایسکمی زیراندوکاردی یا reciprocal'],
      ['QRS ≥ 0.12 s', 'بلوک شاخه‌ای / ریتم بطنی'],
      ['PR > 0.20 s', 'بلوک AV درجهٔ یک'],
      ['QTc > 450 م (۴۶۰ ز)', 'طولانی — خطر تورساد'],
      ['T > 2.0 mV', 'هیپرکالمی بالقوه (crit)'],
      ['HR > 150 bpm', 'تخمین: SVT vs VT vsAF'],
      ['SBP < 90 mmHg', 'ناپایدار — reperfusion فوری'],
      [' ۱۰ دقیقه دقِ اول', 'window reperfusion: PCI یا thrombolysis'],
    ];
    return panel('thresholdهای بالینی', 'مرجع قابل‌اقدام',
      h('div.col', { style: 'gap:6px' },
        rows.map(([a, b]) => h('div.thr-row', {},
          h('span.thr-a', {}, a),
          h('span.thr-b', {}, b)
        ))),
      h('div.small.muted', { style: 'margin-top:10px;line-height:1.7' },
        'این مقادیر، آستانه‌های استاندارد بالینی (AHA/ACCF) هستند. در بالین، همیشه با وضعیت کل بیمار تطبیق دهید.'));
  }


  /* ------------------------------------------ Risk Scores (TIMI / GRACE / CHA2DS2-VASc) */
  function riskScoresPanel() {
    const rows = [
      ['TIMI — STEMI', '۰ تا ۸', '۷ نشانگر: سن ≥ ۶۵، ≥ ۳ قلمول، CAD بدرگرا، HR > ۱۰۰، SBP < ۱۰۰، کراتین > ۲٫۰، ST ↑ ≥ ۱٫۰'],
      ['TIMI — UA/NSTEMI', '۰ تا ۷', '۶ معیار: سن ≥ ۶۵، ≥ ۳ قلمول، CAD بدرگرا، ST ↓ ≥ ۰٫۵، ۲ طرح داخل‌کرونری، DBP ≤ ۱۱۰'],
      ['GRACE', '۰ تا ۲۶۰', 'سن، SBP، HR، کراتین، قلبی، ST change، شرح حال، کره‌توکسی'],
      ['CHA₂DS₂-VASc', '۰ تا ۹', 'NVAF: جنس، سن ≥ ۶۵/۷۵، HTN، دیابت، CAD، پری‌ونکولاشن، ASD'],
    ];
    return panel('نمره‌های خطر', 'معیارهای استاندارد بالینی',
      h('div.col', { style: 'gap:6px' },
        rows.map(([a, b, c]) => h('div.thr-row', {},
          h('span.thr-a', {}, a),
          h('span.thr-b', {}, `${b} — ${c}`)
        ))),
      h('div.small.muted', { style: 'margin-top:10px;line-height:1.7' },
        'نمره‌های خطر، گروه‌بندی بیماران برای تست‌پ، لاگ‌پ و اتصال به رژیم درمانی است. در بالین با معیارهای محلی تطبیق دهید.'));
  }

  /* ------------------------------------------ Drug Dosing Reference */
  function drugDosingPanel() {
    const rows = [
      ['آسپیرین', 'بوج: ۱۶۰–۳۲۵ mg', 'تداوی: ۸۱–۱۰۰ mg/روز'],
      ['Clopidogrel', 'بوج: ۳۰۰–۶۰۰ mg', 'تداوی: ۷۵ mg/روز، ≥ ۷ روز'],
      ['Ticagrelor', 'بوج: ۱۸۰ mg', 'تداوی: ۹۰ mg، با آسپیرین'],
      ['Tenecteplase', '≤ ۶ ساعت از شروع درد', 'بر اساس وزن: ۰٫۲۵–۰٫۵ mg/kg bolus'],
      ['Metoprolol', 'کم: ۲۵–۵۰ mg دو بار', 'تدریجی، هدف HR ≤ ۵۵'],
      ['ACE-I (Lisinopril)', 'شروع با دوز پایین', '۲٫۵ mg، افزایش تدریجی'],
      ['Atorvastatin', 'intense high', '۴۰–۸۰ mg، هر شب'],
      ['Heparin (UFH)', 'UFH یا LMWH', 'UFH: ۶۰ IU/kg bolus → ۱۲ IU/kg/h'],
    ];
    return panel('دوز داروها', 'مرجع قابل‌اقدام',
      h('div.col', { style: 'gap:6px' },
        rows.map(([a, b, c]) => h('div.thr-row', {},
          h('span.thr-a', {}, a),
          h('span.thr-b', {}, `${b} — ${c}`)
        ))),
      h('div.small.muted', { style: 'margin-top:10px;line-height:1.7' },
        'دوزها بر اساس دوز استاندارد adult مبتنی است. در بیماران با ناتوانی کلیوی/شبکی معاینه و تطبیق دهید.'));
  }

  /* --------------------------------------------------------------- جمع‌بندی */
  function next() {
    const w = wk();
    if (step + 1 < w.steps.length) {
      step += 1; picked = null; revealed = false;
      paintStep();
      return;
    }
    const total = w.steps.length;
    const prev = store[w.id] || { best: 0, tries: 0 };
    store = { ...store, [w.id]: { best: Math.max(prev.best || 0, score), tries: (prev.tries || 0) + 1 } };
    saveState(store);
    paintHead();
    clear(body);
    body.append(panel('جمع‌بندی کیس', w.fa, h('div', {},
      h('div.grid.g3', {},
        h('div.stat', {}, h('div.k', {}, 'امتیاز این اجرا'),
          h('div.v' + (score === total ? '.ok' : score >= total - 1 ? '' : '.bad'), {}, `${faNum(score)} / ${faNum(total)}`)),
        h('div.stat', {}, h('div.k', {}, 'بهترین شما'), h('div.v.ok', {}, `${faNum(store[w.id].best)} / ${faNum(total)}`)),
        h('div.stat', {}, h('div.k', {}, 'اجراها'), h('div.v', {}, faNum(store[w.id].tries)))),
      wrongs.length ? h('div.note.warn', { style: 'margin-top:12px' },
        h('h4', {}, 'گام‌هایی که باید مرور کنید'),
        h('div.small', { style: 'line-height:1.9' },
          wrongs.map((i) => h('div', {}, '• ' + w.steps[i].q)))) : null,
      h('div.note', { style: 'margin-top:12px' },
        h('h4', {}, 'پیام کلیدی'),
        h('div.small', { style: 'line-height:1.95' }, w.debrief)),
      h('div.row', { style: 'margin-top:12px;gap:8px;flex-wrap:wrap' },
        caseIdx + 1 < WORKUPS.length
          ? h('button.btn.primary', { onclick: () => { caseIdx += 1; paintDialog(); } }, 'کیس بعدی')
          : h('button.btn.primary', { onclick: () => { caseIdx = -1; paint(); } }, 'بازگشت به فهرست'),
        h('button.btn.ghost', { onclick: () => printCase(w) }, 'چاپ این کیس'),
        h('a.btn.ghost', { href: '#/path', style: 'text-decoration:none' }, 'مسیر یادگیری')))));
  }

  /* ------------------------------------------------------------------ چاپ */
  function printCase(w) {
    const html = `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>کیس — ${w.fa}</title><style>
@page{size:A4;margin:14mm}
body{font-family:Tahoma,sans-serif;color:#16202b;font-size:10pt;margin:0}
h1{font-size:15pt;margin:0 0 4px}
.sub{font-size:9pt;color:#5b6b7c;margin-bottom:12px}
h2{font-size:10.5pt;margin:14px 0 6px;color:#1c3a52}
.q{font-weight:700;margin-bottom:6px}
ol{margin:0;padding-inline-start:18px}
li{margin-bottom:5px}
li.ok{color:#0f7a5f;font-weight:700}
.why{color:#4a5866;font-size:8.5pt;margin-top:2px;font-weight:400}
.box{border:1px solid #e2e8ee;border-radius:8px;padding:8px 10px;margin-top:8px;background:#fbfcfe}
footer{margin-top:14px;border-top:1px solid #dbe3ea;padding-top:6px;font-size:8pt;color:#6b7787}
</style></head><body>
<h1>کیس: ${w.fa}</h1>
<div class="sub">${w.short}<br>${w.vitals}</div>
${w.steps.map((s, i) => `<h2>گام ${i + 1}</h2><div class="q">${s.q}</div>
  <ol>${s.opts.map((o) => `<li class="${o.ok ? 'ok' : ''}">${o.t}${o.ok ? ' ✓' : ''}<div class="why">${o.why}</div></li>`).join('')}</ol>`).join('')}
<div class="box"><b>پیام کلیدی:</b> ${w.debrief}</div>
<footer>آزمایشگاه مجازی قلب و ECG — محیط آموزشی؛ جای قضاوت بالینی را نمی‌گیرد.</footer>
</body></html>`;
    printHTML(html);
  }

  /* ------------------------------------------------------------------ paint */
  function paint() {
    paintHead();
    clear(body);
    if (caseIdx < 0) paintList();
    else paintDialog();
  }

  paint();
  return {};
}
