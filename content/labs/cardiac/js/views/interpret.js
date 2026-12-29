/* ============================================================================
 * views/interpret.js — تفسیر آزاد ECG (Free-text interpretation).
 *
 * کاربر یک نوار را می‌بیند و تشخیص آزاد می‌نویسد. موتور grader با
 * تطبیق الگوهای واژگانی، صحت را با امتیاز و بازخورد دقیق (با افتراق
 * بالینی) ارزیابی می‌کند. این بخش، تفسیر آزاد را تمرین می‌کند.
 * ==========================================================================*/

import { h, clear, panel, faNum } from '../ui/kit.js';
import { PATTERNS } from '../data/patterns.js';
import { renderECG } from '../core/engine.js';
import { drawStrip } from '../ui/strip.js';
import { gradeInterpretation, getDifferentials } from '../core/grader.js';
import { recordSRS } from '../core/srs.js';
import { Events } from '../core/events.js';
import { Gamify } from '../core/gamify.js';

const BEST_LEAD = {
  stemi_ant: 'V2', stemi_inf: 'III', stemi_lat: 'I', stemi_rv: 'V4R', posterior_mi: 'V2',
  nstemi: 'V5', old_mi: 'III', pericarditis: 'V3', af: 'II', flutter: 'III',
  svt: 'II', vt: 'II', vf: 'II', pvc: 'V5', bigeminy: 'V5',
  avb1: 'II', avb2_m1: 'II', avb2_m2: 'II', avb3: 'II',
  lbbb: 'V6', rbbb: 'V1', lafb: 'II', wpw: 'V2',
  lvh: 'V5', rvh: 'V1', hyperkalaemia: 'V3', hypokalaemia: 'V3',
  long_qt: 'II', paced: 'V1',
};

export function mount(root, ctx) {
  let patternId = null;
  let answer = '';
  let result = null;
  let revealed = false;
  let session = { done: 0, good: 0 };

  const head = h('div.row', { style: 'margin-bottom:14px' });
  const body = h('div');
  root.append(head, body);

  function pickRandom() {
    const pool = PATTERNS.filter((p) => p.cat !== 'normal');
    patternId = pool[Math.floor(Math.random() * pool.length)].id;
  }

  function buildFeedbackPanel(pattern) {
    if (!revealed || !result) {
      return panel('abstract', 'نوار را بکشید و تشخیص بنویسید',
        h('div.small.muted', {}, 'بازخورد پس از ارسال نمایش داده می‌شود.'));
    }
    const feedbackChildren = [];
    feedbackChildren.push(
      h('div.note' + (result.correct ? '.ok' : '.warn'), {},
        h('div.small', { style: 'line-height:1.9' }, result.feedback))
    );
    const diff = getDifferentials(patternId);
    if (diff) {
      feedbackChildren.push(
        h('div.note', { style: 'margin-top:8px' },
          h('div', { style: 'font-weight:700;font-size:13px;margin-bottom:6px' }, '📋 افتراق بالینی'),
          diff.differentials.map((d) =>
            h('div', { style: 'margin-bottom:8px;line-height:1.7' },
              h('div', { style: 'font-weight:600;color:var(--accent)' }, d.name),
              h('div.small.muted', {}, d.why))
          )
        )
      );
    }
    if (result.correct) {
      feedbackChildren.push(h('div.small.muted', { style: 'margin-top:6px' }, '✓ این تشخیص در SRS ثبت شد.'));
    }
    return panel('بازخورد', 'امتیاز: ' + result.score + '٪',
      h('div.col', { style: 'gap:10px' }, feedbackChildren));
  }

  function render() {
    clear(head);
    clear(body);

    head.append(
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'تفسیر آزاد ECG'),
        h('div.small.muted', {}, 'نوار را بکشید، تشخیص خود را بنویسید (تشخیص آزاد، نه چندگزینه‌ای) — با بازخورد افتراق بالینی.')),
      h('div.spacer'),
      h('span.chip.ok', {}, 'اقدام: ' + faNum(session.done)),
      h('span.chip.violet', {}, 'درست: ' + faNum(session.good)),
      h('button.btn.sm.ghost', { onclick: () => { patternId = null; result = null; answer = ''; revealed = false; render(); } }, 'نواز')
    );

    if (!patternId) {
      body.append(
        panel('شروع', 'یک الگو انتخاب کنید',
          h('div.row', { style: 'gap:8px;justify-content:center' },
            h('button.btn.primary', { onclick: () => { pickRandom(); answer = ''; result = null; revealed = false; render(); } }, '🎲 الگوی تصادفی')),
          h('div.note', { style: 'margin-top:14px' },
            h('div.small.muted', { style: 'line-height:1.8' },
              'این بخش، تفسیر آزاد را تمرین می‌کند. یک نوار را می‌بینید و تشخیص خود را با کلمات کلیدی بالینی می‌نویسید. سیستم با مقایسه کلمات، امتیاز و بازخورد دقیق می‌دهد.'))
        )
      );
      return;
    }

    const pattern = PATTERNS.find((p) => p.id === patternId);
    const lead = BEST_LEAD[patternId] || 'II';
    const res = renderECG({ rhythm: pattern.rhythm, rate: pattern.rate, morph: pattern.morph, duration: 5000, sampleRate: 300 });
    const cv = h('canvas', { style: 'width:100%;height:120px;display:block;border-radius:10px' });
    requestAnimationFrame(() => drawStrip(cv, res, { lead, t0: 300, t1: 4700, height: 120 }));

    const textarea = h('textarea', {
      style: 'width:100%;min-height:80px;padding:12px;border-radius:8px;border:1px solid var(--line-2);background:var(--bg-void);color:var(--ink-1);font-size:14px;font-family:inherit;resize:vertical;line-height:1.8',
      placeholder: 'تشخیص خود را بنویسید... مثال: STEMI قدامی با ST elevation در لیدهای V1-V4',
    });
    textarea.value = answer;
    textarea.addEventListener('input', (e) => { answer = e.target.value; });

    const actionRow = h('div.row', { style: 'gap:8px' },
      h('button.btn.primary', { disabled: !answer.trim() || revealed, onclick: () => {
        revealed = true;
        result = gradeInterpretation(answer, patternId);
        session.done++;
        if (result.correct) session.good++;
        Events.log('interpret_answer', { pattern: patternId, correct: result.correct, score: result.score });
        Gamify.addPoints(result.correct ? 15 : 5, 'interpret');
        recordSRS('interpret_' + patternId, result.correct, pattern.level || 2);
        render();
      } }, '🔍 ارزیابی'));
    if (revealed) {
      actionRow.appendChild(h('button.btn.ghost', { onclick: () => { pickRandom(); answer = ''; result = null; revealed = false; render(); } }, 'نواز بعدی'));
    }

    const inputPanel = panel('تشخیص خود را بنویسید', 'تفسیر آزاد',
      h('div.col', { style: 'gap:10px' }, textarea, actionRow));

    const patternPanel = panel('نوار', pattern.fa,
      h('div.small.muted', {}, pattern.desc));

    const feedbackPanel = buildFeedbackPanel(pattern);

    body.append(
      h('div.grid.g-side', {},
        h('div.col', {},
          panel('نوار بیمار', 'لید ' + lead + '  ·  ۲۵ mm/s', cv),
          inputPanel),
        h('aside.col', {},
          patternPanel,
          feedbackPanel)
      )
    );
  }

  render();
  return { destroy() {} };
}
