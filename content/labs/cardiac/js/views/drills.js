/* views/drills.js — تمرینات هوشمند: محور، سرعت کاغذ، intervals و ST.
 *
 * هر تمرین چندین پرسش دارد؛ هر پرسش یک نوار ایستاده (با ECGPaper) و چهار گزینه
 * دارد. با تأیید پاسخ، پاسخ درست و توضیح «چرا» نمایش داده می‌شود و پاسخ نادرست
 * افکت شکستن شیشه را باز می‌کند. پیشرفت هر تمرین در localStorage ذخیره می‌شود.
 */
import { h, clear, panel, faNum, segmented, toast } from '../ui/kit.js';
import { DRILL_TYPES, buildDrill } from '../data/drills.js';
import { renderECG } from '../core/engine.js';
import { ECGPaper } from '../ui/paper.js';
import { shatterAt } from '../ui/glass.js';
import { recordSRS, srsStats } from '../core/srs.js';
import { Events } from '../core/events.js';

const KEY = 'heartecg.drills';

function loadProg() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}
function saveProg(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

export function mount(root) {
  const prog = loadProg();
  let typeId = DRILL_TYPES[0].id;
  let qi = 0;
  let picked = null;
  let revealed = false;
  let attempts = 0;      // تلاش اول (راهنمای تدریجی) vs تلاش دوم (نهایی)
  let hintText = null;
  let done = 0;
  let good = 0;

  const ecgWrap = h('div.ecg-wrap');
  const qBox = h('div');
  let optButtons = [];   // دکمه‌های گزینه — برای افکت شیشه در confirm()

  function curType() { return DRILL_TYPES.find((t) => t.id === typeId); }
  function curQs() { return buildDrill(typeId); }

  function renderHead() {
    clear(head);
    const t = curType();
    const counts = DRILL_TYPES.map((d) => ({ value: d.id, label: d.fa }));
    const seg = segmented(counts, typeId, (v) => {
      if (v === typeId) return;
      typeId = v; qi = 0; picked = null; revealed = false; attempts = 0; hintText = null; done = 0; good = 0;
      render();
    }, 'tiny');
    head.append(
      h('div.row', { style: 'margin-bottom:12px' },
        h('div', {},
          h('div', { style: 'font-size:20px;font-weight:700' }, 'تمرینات هوشمند'),
          h('div.small.muted', {}, t.desc)),
        h('div.spacer'),
        h('span.chip.violet', {}, `${t.fa} · ${faNum(curQs().length)} پرسش`),
        h('span.chip.ok', { style: 'margin-left:8px' }, `تأیید: ${faNum(prog[typeId] ? prog[typeId].done : 0)}/${faNum(curQs().length)}`)),
      seg);
  }

  function render() {
    renderHead();
    clear(qBox);
    const qs = curQs();
    if (!qs.length) { qBox.appendChild(h('div.note', {}, h('div', {}, 'سوالی برای این تمرین وجود ندارد.'))); return; }
    if (qi >= qs.length) { renderResult(); return; }
    const q = qs[qi];
    const res = renderECG({ rhythm: q.ecg.rhythm, rate: q.ecg.rate, morph: q.ecg.morph || {}, duration: q.ecg.duration || 9000, sampleRate: q.ecg.sampleRate || 500 });

    clear(ecgWrap);
    const cv = h('canvas');
    ecgWrap.appendChild(cv);

    const opts = h('div.col', { style: 'gap:8px' });
    optButtons = [];
    q.options.forEach((o, oi) => {
      let style = '';
      if (revealed) {
        if (oi === q.answer) style = 'border-color:var(--accent);color:var(--accent)';
        else if (oi === picked) style = 'border-color:var(--ox);color:#ff9aa4';
      } else if (oi === picked) style = 'border-color:var(--accent-2);color:var(--accent-2)';
      const btn = h('button.btn.sm.ghost', {
        style: 'justify-content:flex-start;text-align:right;padding:11px 14px;font-size:13.5px;' + style,
        disabled: revealed,
        onclick: () => { picked = oi; render(); },
      }, `${faNum(oi + 1)}. ${o}`);
      optButtons[oi] = btn;
      opts.appendChild(btn);
    });

    qBox.append(
      panel(`پرسش ${faNum(qi + 1)} از ${faNum(qs.length)}`, curType().fa,
        h('div', {},
          h('div', { style: 'font-size:15px;font-weight:600;line-height:1.9;margin-bottom:12px' }, q.q),
          ecgWrap,
          h('div.small.muted', { style: 'margin:8px 0 14px' }, 'نوار با مدل فیزیولوژیک تولید شده (۲۵ mm/s، ۱۰ mm/mV مگر‌که در سوال ذکر شده).'),
          opts,
          h('div.row', { style: 'margin-top:14px' },
            h('button.btn.primary', { disabled: picked == null || revealed, onclick: confirm }, attempts === 1 && !revealed ? 'تأیید تلاش دوم' : 'تأیید پاسخ'),
            h('div.spacer'),
            revealed ? h('button.btn', { onclick: next }, qi + 1 >= qs.length ? 'دیدن نتیجه' : 'پرسش بعدی') : null),
          hintText && !revealed ? h('div.note.warn', { style: 'margin-top:12px' },
            h('h4', {}, '💡 راهنمای بالینی (تلاش دوم آزاد است)'),
            h('div.small.muted', { style: 'line-height:1.9' }, hintText)) : null,
          revealed ? h('div.note' + (picked === q.answer ? '.ok' : '.warn'), { style: 'margin-top:14px' },
            h('h4', {}, picked === q.answer ? '✓ پاسخ درست' : '✗ پاسخ درست: ' + q.options[q.answer]),
            h('div.small.muted', { style: 'line-height:1.9' }, q.why)) : null)));

    const paper = new ECGPaper(cv);
    requestAnimationFrame(() => {
      paper.setData(res, { layout: '12', paperSpeed: q.ecg.paperSpeed || 25, mmPerMv: 10 });
      paper.draw({});
    });
  }

  function confirm() {
    if (picked == null) return;
    const q = curQs()[qi];
    if (picked === q.answer) {
      revealed = true;
      hintText = null;
      good += 1;
      done += 1;
      render();
      return;
    }
    if (optButtons[picked]) shatterAt(optButtons[picked], { volume: 0.45 });
    if (attempts === 0) {
      attempts = 1;
      const clue = (q.why || '').split(/[؛.]/)[0];
      hintText = `این گزینه دقیق نبود. سرنخ: ${clue ? 'به «' + clue.slice(0, 68) + '…» توجه کنید' : 'معیارهای محور، ریتم و ارتفاع/شکل موج‌ها را در لیدهای کلیدی بازبینی کنید'} — یک فرصت دیگر دارید.`;
      picked = null;
      render();
    } else {
      revealed = true;
      hintText = null;
      done += 1;
      render();
    }
  }

  function next() {
    const q = curQs()[qi];
    const correct = picked === q.answer;
    // ثبت پیشرفت محلی برای این تمرین
    const p = prog[typeId] || { done: 0, good: 0 };
    p.done = (p.done || 0) + 1;
    if (correct) p.good = (p.good || 0) + 1;
    prog[typeId] = p;
    saveProg(prog);
    qi += 1;
    picked = null;
    revealed = false;
    attempts = 0;
    hintText = null;
    render();
  }

  function renderResult() {
    clear(qBox);
    const qs = curQs();
    const p = prog[typeId] || { done: 0, good: 0 };
    qBox.append(panel('نتیجه‌ی تمرین', curType().fa,
      h('div', { style: 'text-align:center;padding:20px 0' },
        h('div', { style: 'font-size:40px;font-weight:700;color:var(--accent)' }, `${faNum(p.good || 0)} / ${faNum(qs.length)}`),
        h('div.small.muted', {}, 'جواب درست / کل پرسش‌ها'),
        h('div', { style: 'margin-top:12px' },
          h('button.btn.primary', { onclick: () => { qi = 0; picked = null; revealed = false; render(); } }, 'دوباره')))));
  }

  const head = h('div');
  root.append(h('div', {}, head, qBox));

  render();
  return {};
}
