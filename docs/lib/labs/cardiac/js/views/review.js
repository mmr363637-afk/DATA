/* ============================================================================
 * views/review.js — مرور با تکرار فاصله‌دار (spaced repetition).
 *
 * ایده از پلتفرم‌های مرجع آموزشی: کارت‌های «ببین → پاسخ بده → درجه سختی بده»
 * با زمان‌بندی فاصله‌دار. همهٔ نوارها با مدل خودمان تولید می‌شوند.
 * ==========================================================================*/

import { h, clear, panel, faNum } from '../ui/kit.js';
import { renderECG } from '../core/engine.js';
import { PATTERNS, CATEGORIES } from '../data/patterns.js';
import { CASES } from '../data/cases.js';
import { drawStrip } from '../ui/strip.js';
import { updateItem, newItem, loadSRS, saveSRS, srsStats } from '../core/srs.js';
import { Events } from '../core/events.js';
import { Gamify } from '../core/gamify.js';

const KEY = 'heartecg.srs';
const DAY = 86400000;

function load() { return loadSRS(); }
function save(db) { saveSRS(db); }

/* ---------- بانک کارت‌ها ---------- */
function cardBank() {
  const cards = [];
  for (const p of PATTERNS) {
    cards.push({
      id: 'p:' + p.id,
      kind: 'الگو',
      title: p.fa,
      prompt: 'این نوار کدام الگو را نشان می‌دهد؟',
      pattern: p,
      answer: p.fa,
      detail: p.desc,
      points: p.features || [],
      level: p.level || 1,
    });
  }
  for (const c of CASES) {
    const p = PATTERNS.find((x) => x.id === c.pattern);
    if (!p) continue;
    cards.push({
      id: 'c:' + c.id,
      kind: 'کیس',
      title: c.title,
      prompt: 'بر پایهٔ شرح‌حال و نوار، تشخیص الکتروکاردیوگرافیک چیست؟',
      pattern: p,
      answer: p.fa,
      detail: c.complaint,
      points: [c.teaching],
      level: c.level || 1,
    });
  }
  return cards;
}

const BEST_LEAD = {
  stemi_ant: 'V2', stemi_rv: 'V4R', stemi_inf: 'III', stemi_lat: 'I', posterior_mi: 'V2', nstemi: 'V5',
  old_mi: 'III', pericarditis: 'V3', t_inversion: 'V3', lvh: 'V5', rvh: 'V1',
  rbbb: 'V1', lbbb: 'V6', lafb: 'II', lpfb: 'III', wpw: 'V2', hyperkalaemia: 'V3',
  hypokalaemia: 'V3', hypocalcaemia: 'II', hypercalcaemia: 'II', digoxin: 'V5',
  long_qt: 'II', paced: 'V1', vf: 'II', vt: 'II', af: 'II', flutter: 'III',
};

export function mount(root) {
  const DB = load();
  const ALL = cardBank();
  let queue = [];
  let qi = 0;
  let revealed = false;
  let session = { done: 0, good: 0 };
  let options = [];

  const head = h('div.row', { style: 'margin-bottom:14px' });
  const body = h('div');
  root.append(head, body);

  function dueCards() {
    const now = Date.now();
    const due = ALL.filter((c) => DB[c.id] && DB[c.id].due <= now);
    const fresh = ALL.filter((c) => !DB[c.id]);
    // ۱۰ کارت جدید در هر نشست، به‌علاوهٔ همهٔ کارت‌های سررسیده
    return [...due, ...fresh.slice(0, 10)].sort((a, b) => (DB[a.id]?.due || 0) - (DB[b.id]?.due || 0));
  }

  function stats() {
    const now = Date.now();
    const learned = ALL.filter((c) => DB[c.id]).length;
    const dueNow = ALL.filter((c) => DB[c.id] && DB[c.id].due <= now).length;
    const m = srsStats();
    return { learned, dueNow, total: ALL.length, mastery: m.mastery, mature: m.mature };
  }

  function renderHead() {
    clear(head);
    const s = stats();
    head.append(
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'مرور با تکرار فاصله‌دار'),
        h('div.small.muted', {}, 'الگو و کیس را ببینید، پاسخ دهید و درجهٔ سختی را مشخص کنید؛ کارت‌ها بر پایهٔ عملکرد شما زمان‌بندی می‌شوند.')),
      h('div.spacer'),
      h('span.chip.ok', {}, `آمادهٔ مرور: ${faNum(s.dueNow)}`),
      h('span.chip.violet', {}, `آموخته: ${faNum(s.learned)} از ${faNum(s.total)}`),
      s.mastery > 0 ? h('span.chip.gold', {}, `تسلط: ${faNum(Math.round(s.mastery * 100))}٪`) : null,
      h('button.btn.sm.ghost', {
        onclick: () => {
          if (!confirm('همهٔ پیشرفت مرور پاک شود؟')) return;
          localStorage.removeItem(KEY);
          location.reload();
        },
      }, 'بازنشانی'));
  }

  function buildOptions(card) {
    const pool = PATTERNS.filter((p) => p.id !== card.pattern.id).map((p) => p.fa);
    // distractors از همان دسته اولویت دارند (سخت‌تر و آموزنده‌تر)
    const same = PATTERNS.filter((p) => p.id !== card.pattern.id && p.cat === card.pattern.cat).map((p) => p.fa);
    const picks = [];
    while (picks.length < 3) {
      const src = Math.random() < 0.7 && same.length ? same : pool;
      const v = src[Math.floor(Math.random() * src.length)];
      if (v && v !== card.answer && !picks.includes(v)) picks.push(v);
      if (picks.length === 3) break;
    }
    return [card.answer, ...picks].sort(() => Math.random() - 0.5);
  }

  function grade(kind) {
    const card = queue[qi];
    // again → اشتباه، hard/good/easy → درست (با درجهٔ hard النهایه پایینتر)
    const correct = kind !== 'again';
    const difficulty = kind === 'hard' ? 3 : kind === 'good' ? 2 : 1;
    const cur = DB[card.id] || newItem();
    DB[card.id] = updateItem(cur, correct, difficulty);
    save(DB);
    session.done++;
    if (correct) session.good++;
    Events.log('review_grade', { cardId: card.id, kind, correct });
    Gamify.addPoints(correct ? 5 : 2, 'review');
    qi++;
    revealed = false;
    render();
  }

  function render() {
    renderHead();
    clear(body);
    if (!queue.length) queue = dueCards();

    if (qi >= queue.length) {
      const pct = session.done ? Math.round((session.good / session.done) * 100) : 0;
      body.append(panel('پایان نشست', 'خلاصه',
        h('div.grid.g2', {},
          h('div.stat', {}, h('div.k', {}, 'کارت مرورشده'), h('div.v', {}, faNum(session.done))),
          h('div.stat', {}, h('div.k', {}, 'پاسخ درست'), h('div.v.ok', {}, faNum(pct) + '٪'))),
        h('div.note', { style: 'margin-top:14px' },
          h('h4', {}, 'نکته'),
          h('div.small.muted', {}, 'کارت‌های «سخت» زودتر برمی‌گردند و کارت‌های «آسان» دیرتر؛ چند دقیقه مرور روزانه از یک ساعت مطالعهٔ فشرده مؤثرتر است.')),
        h('div.row', { style: 'margin-top:12px' },
          h('button.btn.primary', { onclick: () => { queue = dueCards(); qi = 0; session = { done: 0, good: 0 }; revealed = false; render(); } }, 'نشست تازه'))));
      return;
    }

    const card = queue[qi];
    const lead = BEST_LEAD[card.pattern.id] || 'II';
    const res = renderECG({ rhythm: card.pattern.rhythm, rate: card.pattern.rate, morph: card.pattern.morph, duration: 4200, sampleRate: 250 });
    const cv = h('canvas', { style: 'width:100%;height:120px;display:block;border-radius:10px' });

    if (!options.length || options._card !== card.id) {
      options = buildOptions(card);
      options._card = card.id;
    }

    const optBox = h('div.col', { style: 'gap:8px' });
    for (const o of options) {
      const isRight = o === card.answer;
      const style = revealed
        ? (isRight ? 'border-color:var(--accent);color:var(--accent)' : 'opacity:.5')
        : '';
      optBox.appendChild(h('div.btn.sm.ghost', {
        style: 'justify-content:flex-start;text-align:right;padding:11px 14px;cursor:default;' + style,
      }, o));
    }

    body.append(panel(`${card.kind} · سطح ${faNum(card.level)}`, 'کارت ' + faNum(qi + 1) + ' از ' + faNum(queue.length),
      h('div', {},
        h('div', { style: 'font-size:15px;font-weight:600;margin-bottom:10px' }, card.prompt),
        cv,
        h('div.small.muted', { style: 'margin:8px 0 14px' }, card.kind === 'کیس' ? card.detail : 'لید ' + lead + ' · ۲۵ mm/s'),
        optBox,
        revealed ? h('div.note.ok', { style: 'margin-top:14px' },
          h('h4', {}, 'پاسخ: ' + card.answer),
          h('div.small', { style: 'line-height:1.95' }, card.answer && (card.kind === 'کیس' ? card.points[0] : card.pattern.desc)),
          ...(card.points || []).slice(0, 3).map((p) => h('div.small.muted', { style: 'margin-top:4px' }, '• ' + p))) : null,
        h('div.row', { style: 'margin-top:16px' },
          !revealed
            ? h('button.btn.primary', { onclick: () => { revealed = true; render(); } }, 'نمایش پاسخ')
            : [
              h('button.btn.sm', { onclick: () => grade('again'), style: 'border-color:var(--ox);color:#ff9aa4' }, 'دوباره (سخت)'),
              h('button.btn.sm', { onclick: () => grade('hard') }, 'سخت'),
              h('button.btn.sm.primary', { onclick: () => grade('good') }, 'خوب'),
              h('button.btn.sm', { onclick: () => grade('easy') }, 'آسان'),
            ],
          h('div.spacer'),
          h('span.small.mono.muted', {}, `${faNum(qi)}/${faNum(queue.length)}`)))));

    requestAnimationFrame(() => drawStrip(cv, res, { lead, t0: 300, t1: 3800, height: 120 }));
  }

  render();
  return {};
}
