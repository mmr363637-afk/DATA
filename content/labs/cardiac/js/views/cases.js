/* views/cases.js — بانک کیس بالینی با تمرین تفسیر و بازخورد.
 *
 * هم کیس‌های دست‌نویس (۱۲ کیس طلایی + ۱۰ کیس اورژانسی) و هم بانک بناشده از
 * pattern‌های مدل‌محور (CASE_BANK) در یک فهرست واحد ادغام می‌شوند. فهرست با
 * فیلتر (تمرکز، دسته، سطح، اورژانسی، جستجو) و pagination برای ۱۰۰+ کیس طراحی
 * شده است تا صفحه فرو نریزد. پاسخ نادرست در هر پرسش، افکت شکستن شیشه را باز
 * می‌کند.
 */
import { h, clear, panel, faNum, toast, segmented } from '../ui/kit.js';
import { CASES } from '../data/cases.js';
import { EMERGENCIES } from '../data/emergencies.js';
import { PATTERNS, byId, CATEGORIES } from '../data/patterns.js';
import { CASE_BANK } from '../data/casebank.js';
import { renderECG } from '../core/engine.js';
import { ECGPaper } from '../ui/paper.js';
import { printReport, printProgress } from '../ui/report.js';
import { shatterAt } from '../ui/glass.js';
import { Events } from '../core/events.js';
import { Gamify } from '../core/gamify.js';

const PROGRESS = 'heartecg.caseProgress';
const PAGE = 12;

const FOCUS_FA = {
  dx: 'تشخیص',
  find: 'یافتن',
  next: 'اقدام',
  rate: 'ضربان',
  mimic: 'افتراق',
  danger: 'هشدار/اورژانسی',
  followup: 'پیگیری/پیشگیری',
};
const LEVELS = [1, 2, 3];

/* ------------------- ادغام دست‌نویس + اورژانسی + بناشده در یک فهرست واحد ------------------- */
function buildBank() {
  const hand = CASES.map((c) => ({ ...c, source: 'hand', focus: 'dx', cat: (byId(c.pattern) || {}).cat || 'other' }));
  const emerg = EMERGENCIES.map((c) => ({ ...c, source: 'emergencies', focus: 'danger', cat: (byId(c.pattern) || {}).cat || 'other' }));
  const bank = CASE_BANK.map((c) => ({ ...c, source: 'bank' }));
  return [...hand, ...emerg, ...bank];
}

function loadProgress() {
  try { return JSON.parse(localStorage.getItem(PROGRESS) || '{}'); } catch { return {}; }
}
function saveProgress(p) {
  try { localStorage.setItem(PROGRESS, JSON.stringify(p)); } catch { /* ignore */ }
}

export function mount(root, ctx) {
  const ALL = buildBank();

  let openId = null;
  let answers = {};
  let revealed = false;
  let crisisTimer = null;   // تایمر بحران برای کیس‌های اورژانسی
  let crisisSecs = 0;
  let crisisRunning = false;
  const progress = loadProgress();

  /* فیلترها */
  let fFocus = 'all';
  let fCat = 'all';
  let fLevel = 'all';
  let fEmerg = 'all';   // all | yes | no
  let qTerm = '';
  let page = 0;

  const listBox = h('div');
  const caseBox = h('div');

  root.append(
    h('div.row', { style: 'margin-bottom:14px' },
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'بانک کیس'),
        h('div.small.muted', {}, 'از شرح‌حال تا تفسیر نوار: تمرین تصمیم‌گیری بالینی.')),
      h('div.spacer'),
      h('button.btn.sm.ghost', {
        class: fEmerg === 'yes' ? 'primary' : '',
        style: fEmerg === 'yes' ? 'border-color:var(--ox);color:#ff9aa4' : '',
        onclick: () => { fEmerg = fEmerg === 'yes' ? 'all' : 'yes'; page = 0; renderList(); },
      }, '⚑ کیس‌های اورژانسی'),
      h('button.btn.sm', {
        onclick: printProgressSheet,
      }, 'چاپ گزارش پیشرفت'),
      h('span.chip.ok', { style: 'margin-left:8px' }, faNum(Object.values(progress).filter((v) => v >= 0.99).length) + ' کیس کامل‌شده · ' + faNum(ALL.length) + ' کیس')));

  root.append(h('div.grid.g-side', {},
    h('div.col', {}, caseBox),
    h('aside.col', {}, panel('کیس‌ها', 'فیلتر و فهرست', listBox))));

  /* ---------- پنل فیلتر و فهرست ---------- */
  const focusSel = segmented([{ value: 'all', label: 'همه' }, ...Object.entries(FOCUS_FA).map(([k, v]) => ({ value: k, label: v }))],
    fFocus, (v) => { fFocus = v; page = 0; renderList(); }, 'tiny');
  const catSel = segmented([{ value: 'all', label: 'همه دسته‌ها' }, ...CATEGORIES.map((c) => ({ value: c.id, label: c.fa }))],
    fCat, (v) => { fCat = v; page = 0; renderList(); }, 'tiny');
  const lvlSel = segmented([{ value: 'all', label: 'همه سطوح' }, ...LEVELS.map((l) => ({ value: String(l), label: faNum(l) }))]
    , fLevel, (v) => { fLevel = v; page = 0; renderList(); }, 'tiny');

  const searchInput = h('input', {
    type: 'search', placeholder: 'جستجو در عنوان کیس…',
    style: 'width:100%;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#dbe6ee;font-size:13px;',
    oninput: (e) => { qTerm = e.target.value.trim().toLowerCase(); page = 0; renderList(); },
  });

  /** برگه خلاصه پیشرفت کیس را می‌سازد و چاپ می‌کند. */
  function printProgressSheet() {
    const items = ALL.map((c) => ({
      title: c.title,
      level: c.emergency ? 'اورژانسی' : faNum(c.level),
      focus: FOCUS_FA[c.focus] || c.focus,
      done: progress[c.id] || 0,
      tries: (c.tries || 0),
      best: c.best != null ? c.best : null,
    }));
    const total = ALL.length;
    const done = items.filter((i) => i.done >= 0.99).length;
    const tries = items.reduce((s, i) => s + (i.tries || 0), 0);
    const avg = items.reduce((s, i) => s + i.done, 0) / Math.max(1, total);
    printProgress({ stats: { total, done, avg, tries }, cases: items });
  }

  function filtered() {
    return ALL.filter((c) => {
      if (fFocus !== 'all' && c.focus !== fFocus) return false;
      if (fCat !== 'all' && c.cat !== fCat) return false;
      if (fLevel !== 'all' && String(c.level) !== fLevel) return false;
      if (fEmerg === 'yes' && !c.emergency) return false;
      if (fEmerg === 'no' && c.emergency) return false;
      if (qTerm && !(c.title || '').toLowerCase().includes(qTerm) && !(c.complaint || '').toLowerCase().includes(qTerm)) return false;
      return true;
    });
  }

  function renderList() {
    clear(listBox);
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / PAGE));
    if (page > pages - 1) page = pages - 1;
    const slice = list.slice(page * PAGE, page * PAGE + PAGE);

    listBox.appendChild(h('div', { style: 'margin-bottom:10px' },
      focusSel,
      h('div', { style: 'margin-top:8px' }, catSel,
        h('div', { style: 'margin-top:6px' }, lvlSel))));
    listBox.appendChild(searchInput);
    listBox.appendChild(h('div.small.muted', { style: 'margin:8px 0 10px' },
      `${faNum(list.length)} کیس یافت‌شده · صفحه ${faNum(page + 1)} از ${faNum(pages)}`));

    if (!slice.length) {
      listBox.appendChild(h('div.note', {}, h('div', {}, 'هیچ کیس‌ی با این فیلتر یافت نشد.')));
      return;
    }

    const ul = h('div.col', { style: 'gap:4px' });
    for (const c of slice) {
      const done = (progress[c.id] || 0) >= 0.99;
      const pat = byId(c.pattern);
      ul.appendChild(h('button.path-item', { class: openId === c.id ? 'active' : '', style: c.emergency ? 'border-color:var(--ox)' : '', onclick: () => { openId = c.id; answers = {}; revealed = false; renderAll(); } },
        h('span.path-n', {}, done ? '✓' : faNum(c.level)),
        h('span.path-body', {},
          h('span.path-t', {}, c.title),
          h('span.path-d', {}, `${c.sex} · ${faNum(c.age)} ساله · ${pat ? pat.fa : ''}`)),
        c.emergency ? h('span.chip', { style: 'align-self:center;border-color:var(--ox);color:#ff9aa4;font-size:10px;padding:1px 6px' }, 'اورژانسی') : null));
    }
    listBox.appendChild(ul);

    listBox.appendChild(h('div.row', { style: 'margin-top:12px;justify-content:center' },
      h('button.btn.sm.ghost', { disabled: page === 0, onclick: () => { page = Math.max(0, page - 1); renderList(); } }, 'قبلی'),
      h('div.spacer'),
      h('span.small.mono.muted', {}, `${faNum(page + 1)} / ${faNum(pages)}`),
      h('div.spacer'),
      h('button.btn.sm.ghost', { disabled: page >= pages - 1, onclick: () => { page = Math.min(pages - 1, page + 1); renderList(); } }, 'بعدی')));
  }

  /* ---------- صفحه‌ی کیس ---------- */
  function renderCase() {
    clear(caseBox);
    const c = ALL.find((x) => x.id === openId);
    if (!c) {
      caseBox.appendChild(h('div.note', {},
        h('h4', {}, 'یک کیس را انتخاب کنید'),
        h('div.small.muted', {}, 'در هر کیس، ابتدا شرح‌حال و یافته‌ها را بخوانید، نوار را تفسیر کنید و سپس پاسخ پرسش‌ها را ببینید.')));
      return;
    }
    const pattern = byId(c.pattern);
    const res = renderECG({ rhythm: pattern.rhythm, rate: pattern.rate, morph: pattern.morph, duration: 10600, sampleRate: 500 });
    const wrap = h('div.ecg-wrap');
    const cv = h('canvas');
    wrap.appendChild(cv);

    const qBox = h('div.col', { style: 'gap:14px' });
    c.questions.forEach((q, qi) => {
      const opts = h('div.col', { style: 'gap:6px' });
      const optButtons = [];
      q.options.forEach((o, oi) => {
        const chosen = answers[qi];
        const cls = chosen == null ? 'ghost' : (revealed
          ? (oi === q.answer ? 'primary' : (chosen === oi ? 'danger' : 'ghost'))
          : (chosen === oi ? 'primary' : 'ghost'));
        const btn = h('button.btn.sm' + (cls === 'ghost' ? '.ghost' : ''), {
          style: 'justify-content:flex-start;text-align:right;' + (revealed && oi === q.answer ? 'border-color:var(--accent);color:var(--accent)' : ''),
          disabled: revealed,
          onclick: () => {
            answers[qi] = oi;
            renderCase();
          },
        }, `${faNum(oi + 1)}. ${o}`);
        optButtons[oi] = btn;
        opts.appendChild(btn);
      });
      const qWrap = h('div', {},
        h('div', { style: 'font-weight:600;font-size:13.5px;margin-bottom:8px' }, `${faNum(qi + 1)}. ${q.q}`),
        opts);
      if (revealed) {
        const wrong = answers[qi] != null && answers[qi] !== q.answer;
        Events.log('case_answer', { caseId: c.id, q: qi, correct: !wrong });
        if (wrong && optButtons[answers[qi]]) shatterAt(optButtons[answers[qi]], { volume: 0.5 });
        qWrap.appendChild(h('div.note' + (answers[qi] === q.answer ? '.ok' : '.warn'), { style: 'margin-top:8px' },
          h('h4', {}, answers[qi] === q.answer ? '✓ پاسخ درست' : '✗ پاسخ درست: ' + q.options[q.answer]),
          h('div.small.muted', { style: 'line-height:1.9' }, q.why)));
      }
      qBox.appendChild(qWrap);
    });

    const allAnswered = c.questions.every((_, i) => answers[i] != null);

    caseBox.append(
      h('section.panel', {},
        h('header.panel-head', {}, h('h2', {}, c.title), h('div.spacer'),
          c.emergency ? (function(){
            if (crisisRunning) {
              return h('span.chip', {
                style: 'border-color:var(--ox);color:#ff9aa4;background:rgba(212,70,63,.12);font-family:var(--font-mono);font-weight:700;min-width:64px;text-align:center',
              }, `⏱ ${faNum(crisisSecs)}s`);
            }
            return h('span.chip', { style: 'border-color:var(--ox);color:#ff9aa4;background:rgba(212,70,63,.12)' }, '⚑ اورژانسی');
          })() : null,
          h('span.chip.violet', {}, 'سطح ' + faNum(c.level)),
          h('span.chip', {}, FOCUS_FA[c.focus] || 'تشخیص')),
        h('div.panel-body', {},
          h('div.grid.g2', {},
            h('div', {}, h('h4', { style: 'margin:0 0 8px;font-size:12.5px;color:var(--accent)' }, 'شرح‌حال'),
              h('div.small', { style: 'line-height:1.95' }, c.complaint)),
            h('div', {}, h('h4', { style: 'margin:0 0 8px;font-size:12.5px;color:var(--accent)' }, 'علائم حیاتی و معاینه'),
              h('dl.kv', {},
                h('dt', {}, 'فشار خون'), h('dd', {}, c.vitals.bp),
                h('dt', {}, 'ضربان'), h('dd', {}, faNum(c.vitals.hr) + ' bpm'),
                h('dt', {}, 'SpO₂'), h('dd', {}, c.vitals.spo2),
                h('dt', {}, 'دما'), h('dd', {}, c.vitals.temp + ' °C')),
              h('div.small.muted', { style: 'margin-top:8px;line-height:1.9' }, c.exam))),
          h('div.hr'),
          wrap,
          h('div.row', { style: 'margin-top:8px' },
            h('span.small.muted', {}, 'نوار ۱۲ لید با مدل فیزیولوژیک تولید شده است (۲۵ mm/s، ۱۰ mm/mV).'),
            h('div.spacer'),
            h('button.btn.sm.ghost', {
              onclick: () => printReport({
                res,
                meta: { patient: 'کیس آموزشی', age: String(c.age || '—'), sex: c.sex || '—', id: c.id, indication: c.complaint },
                rhythmFa: c.rhythmFa || '',
                patternFa: c.title,
              }),
            }, 'گزارش چاپی (PDF)')))),
      h('section.panel', {},
        h('header.panel-head', {}, h('h2', {}, 'پرسش‌های تفسیر'), h('div.spacer'),
          h('button.btn.sm.primary', {
            onclick: () => {
              if (!allAnswered) { toast('پیش از دیدن پاسخ، به همهٔ پرسش‌ها پاسخ دهید'); return; }
              revealed = true;
              const correct = c.questions.filter((q, i) => answers[i] === q.answer).length;
              progress[c.id] = correct / c.questions.length;
              saveProgress(progress);
              renderAll();
            },
          }, 'ثبت پاسخ‌ها و دیدن تفسیر')),
        h('div.panel-body', {}, qBox,
          revealed ? h('div.note.ok', { style: 'margin-top:12px' },
            h('h4', {}, 'آموزهٔ کلیدی'),
            h('div.small', { style: 'line-height:1.95' }, c.teaching)) : null)));

    const paper = new ECGPaper(cv);
    requestAnimationFrame(() => {
      paper.setData(res, { layout: '12', paperSpeed: 25, mmPerMv: 10 });
      paper.draw({});
    });
  }

  function startCrisis() {
    crisisSecs = 0;
    crisisRunning = true;
    if (crisisTimer) clearInterval(crisisTimer);
    crisisTimer = setInterval(() => {
      crisisSecs++;
      // Update only the timer chip without full re-render
      const chip = document.querySelector('.panel-head .chip');
      if (chip && crisisRunning) {
        chip.textContent = `⏱ ${faNum(crisisSecs)}s`;
      }
      // Auto-reveal after 90 seconds
      if (crisisSecs >= 90 && !revealed) {
        stopCrisis();
        revealed = true;
        renderCase();
        toast('زمان بحران تمام شد — پاسخ‌ها نمایان شد', 'warn');
      }
    }, 1000);
  }

  function stopCrisis() {
    crisisRunning = false;
    if (crisisTimer) { clearInterval(crisisTimer); crisisTimer = null; }
  }

  function renderAll() { renderList(); renderCase(); }

  // Track case completion
  const _origReveal = renderCase;

  // clean up on unmount

  openId = ALL[0].id;
  renderAll();
  return {
    destroy() { if (crisisTimer) clearInterval(crisisTimer); },};
}
