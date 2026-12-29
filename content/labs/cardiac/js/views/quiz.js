/* views/quiz.js — آزمون چندگزینه‌ای تطبیقی با پیگیری پیشرفت.
 *
 * حالت «تطبیقی» سختی پرسش بعدی را از پاسخ‌های قبلی تخمین می‌زند: پاسخ درست →
 * سطح بالاتر، پاسخ نادرست → سطح پایین‌تر. حالت «به ترتیب» همان آزمون ثابت است.
 * همه‌چیز محلی است (localStorage).
 */
import { h, clear, panel, faNum, segmented } from '../ui/kit.js';
import { QUIZ } from '../data/quiz.js';
import { shatterAt } from '../ui/glass.js';
import { recordSRS, srsStats } from '../core/srs.js';
import { Events } from '../core/events.js';
import { Gamify } from '../core/gamify.js';

const KEY = 'heartecg.quizHistory';
const KEY_A = 'heartecg.quizAbility';

function history() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
function saveHistory(hh) {
  try { localStorage.setItem(KEY, JSON.stringify(hh.slice(-20))); } catch { /* ignore */ }
}
function loadAbility() {
  try { const v = +localStorage.getItem(KEY_A); return Number.isFinite(v) && v >= 1 ? v : 1.5; } catch { return 1.5; }
}
function saveAbility(v) {
  try { localStorage.setItem(KEY_A, String(v)); } catch { /* ignore */ }
}

const shuffle = (a) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};

export function mount(root) {
  let mode = 'adaptive';           // adaptive | linear
  let ability = loadAbility();     // ۱ تا ۳
  let pool = shuffle([...QUIZ.keys()]);
  let asked = [];                  // { index, correct }
  let current = null;
  let picked = null;
  let revealed = false;
  let confidence = null;      // درجهٔ اعتماد کاربر (۱=کم، ۲=متوسط، ۳=زیاد)
  let finished = false;

  const head = h('div.row', { style: 'margin-bottom:14px' });
  const body = h('div');
  root.append(head, body);

  /* --------------------------------------------------------------- انتخاب */
  function nextQuestion() {
    if (!pool.length) { finished = true; current = null; return; }
    if (mode === 'linear') { current = pool[0]; return; }
    /* تطبیقی: نزدیک‌ترین سطح به توانایی فعلی؛ اگر چند گزینه برابر بود تصادفی */
    const target = Math.min(3, Math.max(1, ability));
    let best = pool[0], bestD = Infinity, ties = [];
    for (const i of pool) {
      const d = Math.abs(QUIZ[i].level - target);
      if (d < bestD - 1e-9) { bestD = d; best = i; ties = [i]; }
      else if (Math.abs(d - bestD) < 1e-9) ties.push(i);
    }
    current = ties[Math.floor(Math.random() * ties.length)] || best;
  }

  function start() {
    pool = shuffle([...QUIZ.keys()]);
    asked = [];
    picked = null; revealed = false; finished = false;
    nextQuestion();
    render();
  }

  const levelFa = (l) => (l === 1 ? 'پایه' : l === 2 ? 'میانی' : 'پیشرفته');
  const abilityFa = () => (ability < 1.5 ? 'پایه' : ability < 2.4 ? 'میانی' : 'پیشرفته');

  /* ------------------------------------------------------------------ سرصفحه */
  function renderHead() {
    clear(head);
    const hist = history();
    const best = hist.length ? Math.max(...hist.map((x) => x.score)) : 0;
    head.append(...[
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'آزمون و پیشرفت'),
        h('div.small.muted', {}, mode === 'adaptive'
          ? 'حالت تطبیقی: سختی پرسش بعدی با پاسخ‌های شما تنظیم می‌شود.'
          : `همهٔ ${faNum(QUIZ.length)} پرسش، به ترتیب تصادفی.`)),
      h('div.spacer'),
      h('span.chip.ok', {}, 'بهترین: ' + faNum(best) + ' / ' + faNum(QUIZ.length)),
      mode === 'adaptive' ? h('span.chip.violet', {}, 'سطح فعلی: ' + abilityFa()) : null,
      h('button.btn.sm.ghost', { onclick: start }, 'شروع دوباره'),
    ].filter(Boolean));
  }

  /* ------------------------------------------------------------------ نتیجه */
  function renderResult() {
    const total = asked.length;
    const correct = asked.filter((a) => a.correct).length;
    const pct = total ? Math.round((correct / total) * 100) : 0;
    saveHistory([...history(), { score: correct, total, at: Date.now(), mode }]);
    // SRS: هر پرسش را با difficulty سطح خود ثبت کن
    asked.forEach((a) => recordSRS('q' + a.index, a.correct, QUIZ[a.index].level));
    saveAbility(ability);
    Gamify.addPoints(correct, 'quiz_score');

    const byLevel = {};
    for (const a of asked) {
      const l = QUIZ[a.index].level;
      byLevel[l] = byLevel[l] || { ok: 0, n: 0 };
      byLevel[l].n += 1;
      if (a.correct) byLevel[l].ok += 1;
    }

    body.append(panel('نتیجهٔ آزمون', mode === 'adaptive' ? 'مسیر تطبیقی' : 'مسیر ثابت',
      h('div.grid.g3', {},
        h('div.stat', {}, h('div.k', {}, 'امتیاز'), h('div.v' + (pct >= 70 ? '.ok' : '.bad'), {}, `${faNum(correct)} / ${faNum(total)}`)),
        h('div.stat', {}, h('div.k', {}, 'درصد'), h('div.v' + (pct >= 70 ? '.ok' : '.bad'), {}, faNum(pct) + '٪')),
        h('div.stat', {}, h('div.k', {}, 'سطح تخمینی'), h('div.v', {}, abilityFa()))),
      h('div.grid.g3', { style: 'margin-top:10px' },
        ...[1, 2, 3].map((l) => {
          const s = byLevel[l];
          return h('div.stat', {},
            h('div.k', {}, 'سطح ' + faNum(l) + ' — ' + levelFa(l)),
            h('div.v', { style: 'font-size:16px' }, s ? `${faNum(s.ok)} از ${faNum(s.n)}` : '—'));
        })),
      h('div.note', { style: 'margin-top:14px' },
        h('h4', {}, pct >= 85 ? 'تسلط خوب' : pct >= 70 ? 'قابل قبول' : 'نیازمند مرور'),
        h('div.small.muted', { style: 'line-height:1.9' },
          pct >= 85 ? 'مفاهیم پایه را خوب می‌دانید؛ به سراغ کیس‌های سطح ۳ بروید.'
            : pct >= 70 ? 'پایه‌ها را می‌دانید؛ بخش‌های اندازه‌گیری و الگوهای ایسکمی را دوباره مرور کنید.'
              : 'پیشنهاد: ابتدا آناتومی و چرخهٔ قلبی، سپس لیدها و در نهایت آزمایشگاه ECG.')),
      h('div.row', { style: 'margin-top:12px' },
        h('button.btn.primary', { onclick: start }, 'آزمون جدید'),
        h('a.btn.ghost', { href: '#/path', style: 'text-decoration:none' }, 'بازگشت به مسیر یادگیری'))));
  }

  /* ------------------------------------------------------------------ پرسش */
  function render() {
    renderHead();
    clear(body);
    if (finished) return renderResult();
    const q = QUIZ[current];

    const opts = h('div.col', { style: 'gap:8px' });
    const optButtons = [];
    q.options.forEach((o, oi) => {
      let style = '';
      if (revealed) {
        if (oi === q.answer) style = 'border-color:var(--accent);color:var(--accent)';
        else if (oi === picked) style = 'border-color:var(--ox);color:#ff9aa4';
      } else if (oi === picked) style = 'border-color:var(--accent-2);color:var(--accent-2)';
      const btn = h('button.btn.sm.ghost', {
        style: 'justify-content:flex-start;text-align:right;padding:12px 14px;font-size:13.5px;' + style,
        disabled: revealed,
        onclick: () => { picked = oi; render(); },
      }, `${faNum(oi + 1)}. ${o}`);
      optButtons[oi] = btn;
      opts.appendChild(btn);
    });

    const answer = () => {
      revealed = true;
      const ok = picked === q.answer;
      // Confidence-weighted: پنالتی اعتماد بالا در پاسخ اشتباه بیشتر است
      const cw = confidence || 2;
      const effCorrect = ok ? (cw / 2) : (ok ? 0 : -(cw / 2));
      if (!ok && optButtons[picked]) shatterAt(optButtons[picked], { volume: 0.5 });
      asked.push({ index: current, correct: ok });
      Events.log('quiz_answer', { pattern: q.id, correct: ok, confidence: confidence || 2 });
      ability = Math.min(3, Math.max(1, ability + effCorrect));
      saveAbility(ability);
    Gamify.addPoints(correct, 'quiz_score');
      render();
    };

    const advance = () => {
      pool = pool.filter((i) => i !== current);
      picked = null; revealed = false;
      nextQuestion();
      render();
    };

    body.append(
      panel(`پرسش ${faNum(asked.length + (revealed ? 0 : 1))} از ${faNum(QUIZ.length)}`,
        `${q.cat} · سطح ${faNum(q.level)} (${levelFa(q.level)})`,
        h('div', {},
          h('div.row', { style: 'margin-bottom:10px' },
            segmented([{ value: 'adaptive', label: 'تطبیقی' }, { value: 'linear', label: 'به ترتیب' }],
              mode, (v) => { mode = v; render(); }, 'tiny'),
            h('div.spacer'),
            mode === 'adaptive' ? h('span.small.muted', {}, 'سطح هدف: ' + abilityFa()) : null),
          h('div', { style: 'font-size:15px;font-weight:600;line-height:1.9;margin-bottom:14px' }, q.q),
          opts,
          h('div.row', { style: 'margin-top:14px' },
            h('button.btn.primary', { disabled: picked == null || revealed, onclick: answer }, 'تأیید پاسخ'),
            h('div.spacer'),
            revealed ? h('button.btn', { onclick: advance }, pool.length > 1 ? 'پرسش بعدی' : 'دیدن نتیجه') : null),
          revealed ? h('div.note' + (picked === q.answer ? '.ok' : '.warn'), { style: 'margin-top:14px' },
            h('h4', {}, picked === q.answer ? '✓ درست' : '✗ پاسخ درست: ' + q.options[q.answer]),
            h('div.small', { style: 'line-height:1.95' }, q.why),
            h('div.row', { style: 'margin-top:10px;gap:8px;align-items:center' },
              h('span.small.muted', {}, 'اعتماد خود را  بگو:'),
              segmented([{ value: '1', label: 'کم' }, { value: '2', label: 'متوسط' }, { value: '3', label: 'زیاد' }],
                String(confidence || 2), (v) => { confidence = +v; })),
            mode === 'adaptive' ? h('div.small.muted', { style: 'margin-top:6px' },
              picked === q.answer ? '↑ سطح بعدی کمی بالاتر می‌رود.' : '↓ سطح بعدی کمی پایین‌تر می‌آید تا پایه محکم شود.') : null) : null,
          h('div.row', { style: 'margin-top:14px' },
            h('div', { style: 'flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.08)' },
              h('div', { style: `width:${(asked.length / QUIZ.length) * 100}%;height:100%;border-radius:3px;background:var(--accent)` })),
            h('span.small.mono.muted', {}, `${faNum(asked.length)}/${faNum(QUIZ.length)}`)))));
  }

  nextQuestion();
  render();
  return {};
}
