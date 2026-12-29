/* ============================================================================
 * views/pretest.js — تست پیش‌تشخیصی سطح (Placement diagnostic).
 *
 * قبل از شروع مسیر، کاربر یک آزمون کوتاه ۱۰ سؤاله می‌دهد. بر اساس نمره،
 * سطح کاربر (پایه، میانی، پیشرفته) تشخیص داده می‌شود و مسیر یادگیری
 * سفارشی می‌شود. این، آموزش تطبیقی از نقطه‌ی درست آغاز می‌کند.
 * ==========================================================================*/

import { h, clear, panel, faNum } from '../ui/kit.js';
import { QUIZ } from '../data/quiz.js';
import { shatterAt } from '../ui/glass.js';
import { Gamify } from '../core/gamify.js';

const KEY = 'heartecg.pretest';

function loadResult() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
}
function saveResult(r) {
  try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* ignore */ }
}

export function mount(root, ctx) {
  let qi = 0;
  let answers = [];
  let finished = false;
  let result = null;

  const head = h('div.row', { style: 'margin-bottom:14px' });
  const body = h('div');
  root.append(head, body);

  // If already tested, show result with re-test option
  const prev = loadResult();
  if (prev) {
    renderResult(prev);
    return { destroy() {} };
  }

  function render() {
    clear(head);
    clear(body);
    head.append(
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'تست پیش‌تشخیصی سطح'),
        h('div.small.muted', {}, 'قبل از شروع، سطح شناخته می‌شود تا مسیر یادگیری برای شما تنظیم شود.')),
      h('div.spacer'),
      h('span.chip.violet', {}, `سوال ${faNum(qi + 1)} / ${faNum(10)}`)
    );

    if (qi >= 10) {
      finish();
      return;
    }

    // Pick 10 random questions
    if (answers.length === 0) {
      const pool = [...QUIZ].sort(() => Math.random() - 0.5).slice(0, 10);
      answers = new Array(10).fill(null);
      window._ptQuestions = pool;
    }

    const q = window._ptQuestions[qi];
    const opts = h('div.col', { style: 'gap:8px' });
    const optButtons = [];
    q.options.forEach((o, oi) => {
      const btn = h('button.btn.sm.ghost', {
        style: 'justify-content:flex-start;text-align:right;width:100%',
        onclick: () => { answers[qi] = oi; qi++; render(); },
      }, faNum(oi + 1) + '. ' + o);
      optButtons[oi] = btn;
      opts.appendChild(btn);
    });

    body.append(
      panel(`پرسش ${faNum(qi + 1)}`, q.cat + ' · سطح ' + faNum(q.level),
        h('div', { style: 'font-size:15px;font-weight:600;line-height:1.9;margin-bottom:14px' }, q.q),
        opts,
        h('div.small.muted', { style: 'margin-top:10px' }, 'با هر پاسخ، سوال بعدی نمایش داده می‌شود.'))
    );
  }

  function finish() {
    const pool = window._ptQuestions;
    const correct = answers.reduce((a, ans, i) => a + (ans === pool[i].answer ? 1 : 0), 0);
    const pct = Math.round((correct / 10) * 100);
    let level, levelFa, recommendation;
    if (pct >= 80) {
      level = 3; levelFa = 'پیشرفته';
      recommendation = 'پایه‌های ECG را می‌دانید. مستقیم به بخش کیس‌های سطح ۳ و تفسیر آزاد بپردازید.';
    } else if (pct >= 50) {
      level = 2; levelFa = 'میانی';
      recommendation = 'مفاهیم پایه را به خوبی می‌دانید. از آناتومی و لیدها شروع کنید، سپس به الگوهای سطح ۲ بپردازید.';
    } else {
      level = 1; levelFa = 'پایه';
      recommendation = 'شروع از بنیان: ابتدا آناتومی قلب و چرخه فیزیولوژی، سپس سیستم هدایت و لیدها، و در نهایت الگوها.';
    }

    result = { pct, level, levelFa, recommendation, at: Date.now() };
    saveResult(result);
    Gamify.addPoints(10, 'pretest');
    finished = true;
    renderResult(result);
  }

  function renderResult(r) {
    clear(head);
    clear(body);
    head.append(
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'نتیجهٔ تست پیش‌تشخیصی'),
        h('div.small.muted', {}, 'سطح شما بر اساس پاسخ‌هایتان تشخیص داده شد.')),
      h('div.spacer'),
      h('span.chip.gold', {}, '🏅 امتیاز: ' + faNum(r.pct) + '٪')
    );

    body.append(
      panel('سطح تشخیصی', r.levelFa,
        h('div.grid.g3', {},
          h('div.stat', {}, h('div.k', {}, 'امتیاز'), h('div.v' + (r.pct >= 70 ? '.ok' : r.pct >= 40 ? '' : '.bad'), {}, faNum(r.pct) + '٪')),
          h('div.stat', {}, h('div.k', {}, 'سطح'), h('div.v', {}, faNum(r.level))),
          h('div.stat', {}, h('div.k', {}, 'درجه'), h('div.v', {}, r.levelFa))),
        h('div.note', { style: 'margin-top:14px' },
          h('h4', {}, 'پیشنهاد مسیر'),
          h('div.small.muted', { style: 'line-height:1.9' }, r.recommendation)),
        h('div.row', { style: 'margin-top:12px' },
          h('a.btn.primary', { href: '#/path', style: 'text-decoration:none' }, 'ورود به مسیر سفارشی'),
          h('button.btn.ghost', { onclick: () => { localStorage.removeItem(KEY); qi = 0; finished = false; render(); } }, 'تست مجدد'))
      )
    );
  }

  render();
  return { destroy() {} };
}
