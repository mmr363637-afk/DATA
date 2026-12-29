/* ============================================================================
 * views/exam.js — تمرین‌ساز معلم و برگهٔ آزمون.
 *
 * کاملاً محلی و بدون بک‌اند: مجموعهٔ سؤال‌ها در hash لینک (base64) و در
 * localStorage ذخیره می‌شود. هیچ درخواست شبکه‌ای و هیچ سرویس بیرونی‌ای
 * استفاده نمی‌شود تا اتصال آینده به پلنر بدون تعارض انجام شود.
 * ==========================================================================*/

import { h, clear, panel, faNum, toast, segmented } from '../ui/kit.js';
import { renderECG } from '../core/engine.js';
import { PATTERNS, CATEGORIES } from '../data/patterns.js';
import { drawStrip } from '../ui/strip.js';
import { BEST_LEAD } from './library.js';
import { printHTML } from '../ui/report.js';

const KEY = 'heartecg.exams';

/* ---------- کدگذاری مجموعه در لینک (بدون سرور) ---------- */
const encSet = (ids) => btoa(unescape(encodeURIComponent(ids.join(',')))).replace(/=+$/, '');
const decSet = (code) => {
  try {
    const s = decodeURIComponent(escape(atob(code)));
    return s.split(',').map((x) => x.trim()).filter(Boolean);
  } catch { return []; }
};

function loadExams() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
function saveExams(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

export function mount(root, ctx) {
  const hash = (location.hash || '').replace(/^#\/?/, '');
  const qs = hash.includes('?') ? new URLSearchParams(hash.split('?')[1]) : new URLSearchParams();
  const sharedCode = qs.get('set');

  let selected = new Set(sharedCode ? decSet(sharedCode) : []);
  let title = qs.get('t') ? decodeURIComponent(qs.get('t')) : 'تمرین ECG';
  let stage = sharedCode ? 'run' : 'build';     // build | run | result
  let answers = {};
  let page = 0;
  const PER_PAGE = 12;
  let limitMin = qs.get('m') ? Math.max(0, Math.min(60, +qs.get('m') || 0)) : 0;
  let deadline = null;          // پایان شمارش معکوس (ms)
  let startedAt = null;
  let tick = null;
  let q = '';
  let cat = 'all';

  const head = h('div.row', { style: 'margin-bottom:14px' });
  const body = h('div');
  root.append(head, body);

  /* ------------------------------------------------------------------ سرصفحه */
  function paintHead() {
    clear(head);
    head.append(...[
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'تمرین‌ساز و برگهٔ آزمون'),
        h('div.small.muted', {}, stage === 'build'
          ? 'مجموعهٔ سؤال بسازید، لینک اشتراک بگیرید یا برگهٔ چاپی دربیاورید — همه محلی و بدون سرور.'
          : 'آزمون اشتراکی — پاسخ‌ها را انتخاب کنید و در پایان کارنامه بگیرید.')),
      h('div.spacer'),
      h('span.chip.ok', {}, faNum(PATTERNS.length) + ' الگو'),
      h('span.chip.violet', {}, 'بدون بک‌اند'),
      stage !== 'build' ? h('button.btn.sm.ghost', {
        onclick: () => {
          if (tick) { clearInterval(tick); tick = null; }
          deadline = null; startedAt = null;
          stage = 'build'; answers = {}; paint();
        },
      }, 'بازگشت به تمرین‌ساز') : null,
    ].filter(Boolean));
  }

  /* --------------------------------------------------------------- انتخاب‌ها */
  function patternPool() {
    return PATTERNS.filter((p) => (cat === 'all' || p.cat === cat)
      && (!q || (p.fa + ' ' + p.en + ' ' + (p.desc || '')).toLowerCase().includes(q.toLowerCase())));
  }

  function paintBuild() {
    const search = h('input', {
      placeholder: 'جست‌وجوی الگو…', value: q,
      oninput: (e) => { q = e.target.value; paint(); },
    });
    const chips = h('div.seg', {},
      h('button', { class: cat === 'all' ? 'on' : '', onclick: () => { cat = 'all'; paint(); } }, 'همه'),
      ...CATEGORIES.map((c) => h('button', { class: cat === c.id ? 'on' : '', onclick: () => { cat = c.id; paint(); } }, c.fa)));

    const pool = patternPool();
    const list = h('div', { style: 'max-height:min(46vh,420px);overflow:auto;display:grid;grid-template-columns:1fr 1fr;gap:6px;padding-inline-end:4px' });
    for (const p of pool) {
      const on = selected.has(p.id);
      list.appendChild(h('label.row', {
        style: `gap:8px;padding:8px 10px;border:1px solid ${on ? 'rgba(47,224,194,.55)' : 'var(--line)'};border-radius:9px;cursor:pointer;background:${on ? 'rgba(47,224,194,.08)' : 'transparent'}`,
      },
        h('input', {
          type: 'checkbox', checked: on, style: 'width:16px;height:16px;flex:0 0 auto;accent-color:#2fe0c2',
          onchange: (e) => { e.target.checked ? selected.add(p.id) : selected.delete(p.id); paint(); },
        }),
        h('div', { style: 'min-width:0' },
          h('div', { style: 'font-size:12.5px;font-weight:600' }, p.fa),
          h('div.small.muted', { style: 'direction:ltr;text-align:right;font-size:10.5px' }, p.en))));
    }

    const ids = [...selected];
    const link = `${location.origin}${location.pathname}#/exam?set=${encSet(ids)}&t=${encodeURIComponent(title)}${limitMin ? '&m=' + limitMin : ''}`;
    const linkBox = h('input', { value: link, readonly: true, style: 'direction:ltr;font-size:11px' });
    const saved = loadExams();

    body.append(
      h('div.grid.g-side', {},
        h('div.col', {},
          panel('انتخاب الگوها', `${faNum(ids.length)} انتخاب‌شده`,
            h('div.row', { style: 'gap:8px;margin-bottom:10px' }, search),
            chips,
            list,
            h('div.row', { style: 'margin-top:10px;gap:8px' },
              h('button.btn.sm', { onclick: () => { PATTERNS.forEach((p) => selected.add(p.id)); paint(); } }, 'انتخاب همه'),
              h('button.btn.sm.ghost', { onclick: () => { selected.clear(); paint(); } }, 'پاک‌کردن'),
              h('div.spacer'),
              h('button.btn.primary', {
                onclick: () => {
                  if (selected.size < 1) { toast('حداقل یک الگو انتخاب کنید'); return; }
                  answers = {}; page = 0; stage = 'run';
                  startTimer();
                  paint();
                },
              }, 'شروع آزمون'))),
          panel('زمان آزمون', 'شمارش معکوس اختیاری',
            h('div', {},
              segmented([
                { value: '0', label: 'بدون محدودیت' }, { value: '5', label: '۵ دقیقه' },
                { value: '10', label: '۱۰ دقیقه' }, { value: '15', label: '۱۵ دقیقه' },
              ], String(limitMin), (v) => { limitMin = +v; paint(); }, 'tiny'),
              h('div.small.muted', { style: 'margin-top:8px' },
                limitMin ? `دانشجو ${faNum(limitMin)} دقیقه فرصت دارد؛ در پایان، کارنامه خودکار ثبت می‌شود.`
                  : 'بدون محدودیت زمان — مناسب تمرین آزاد.'))),
          panel('برگهٔ چاپی و لینک اشتراک', 'برای کلاس درس',
            h('div.small.muted', { style: 'margin-bottom:8px' }, 'عنوان مجموعه:'),
            h('input', { value: title, oninput: (e) => { title = e.target.value; } }),
            h('div.small.muted', { style: 'margin:10px 0 6px' }, 'لینک اشتراک (بدون سرور؛ خودِ سؤال‌ها داخل لینک است):'),
            h('div.row', { style: 'gap:8px' },
              linkBox,
              h('button.btn.sm', {
                onclick: async () => {
                  try { await navigator.clipboard.writeText(linkBox.value); toast('لینک کپی شد'); }
                  catch { linkBox.select(); toast('لینک انتخاب شد — Ctrl+C'); }
                },
              }, 'کپی')),
            h('div.row', { style: 'margin-top:10px;gap:8px' },
              h('button.btn.sm', { onclick: () => printAnswerKey() }, 'چاپ برگه + کلید پاسخ'),
              h('button.btn.sm.ghost', { onclick: () => { saveExams([...saved.filter((x) => x.title !== title), { title, ids, at: Date.now() }]); toast('مجموعه ذخیره شد'); paint(); } }, 'ذخیره در این دستگاه')))),
        h('aside.col', {},
          panel('مجموعه‌های ذخیره‌شده', 'روی این دستگاه', saved.length
            ? h('div.col', { style: 'gap:6px' }, saved.map((ex) =>
              h('button.path-item', {
                onclick: () => { selected = new Set(ex.ids); title = ex.title; paint(); },
              }, h('span.path-body', {}, h('span.path-t', {}, ex.title), h('span.path-d', {}, faNum(ex.ids.length) + ' سؤال')))))
            : h('div.small.muted', {}, 'هنوز مجموعه‌ای ذخیره نکرده‌اید.')),
          panel('چطور به پلنر وصل می‌شود؟', 'بدون وابستگی فعلی',
            h('div.small', { style: 'line-height:1.95' },
              'این بخش هیچ سرویسی صدا نمی‌زند: مجموعه در لینک و localStorage است. ',
              'برای اتصال آینده به پلنر، فقط کافی است دو تابع ',
              h('code.mono', {}, 'loadExams/saveExams'),
              ' را به آداپتور ذخیره‌سازی پلنر وصل کنیم؛ بقیهٔ منطق دست‌نخورده می‌ماند.')))));
  }

  /* گزینه‌های چهارتایی: اول هم‌دسته‌ها، بعد نزدیک‌ترین سطح‌ها */
  const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  function buildOptions(p) {
    const pool = PATTERNS.filter((x) => x.id !== p.id);
    const sameCat = shuffle(pool.filter((x) => x.cat === p.cat));
    const sameLevel = shuffle(pool.filter((x) => x.cat !== p.cat && Math.abs((x.level || 1) - (p.level || 1)) <= 1));
    const rest = shuffle(pool.filter((x) => x.cat !== p.cat && Math.abs((x.level || 1) - (p.level || 1)) > 1));
    const picks = [...sameCat, ...sameLevel, ...rest].slice(0, 3).map((x) => x.fa);
    return shuffle([p.fa, ...picks]);
  }

  /* ------------------------------------------------------------ شمارش معکوس */
  function startTimer() {
    if (tick) { clearInterval(tick); tick = null; }
    startedAt = Date.now();
    deadline = limitMin ? startedAt + limitMin * 60000 : null;
    if (!deadline) return;
    tick = setInterval(() => {
      if (stage !== 'run') { clearInterval(tick); tick = null; return; }
      if (Date.now() >= deadline) {
        clearInterval(tick); tick = null;
        toast('زمان آزمون تمام شد — کارنامه ثبت شد');
        stage = 'result'; paint();
        return;
      }
      const el = document.getElementById('exam-clock');
      if (el) el.textContent = clockText();
    }, 500);
  }

  function clockText() {
    if (!deadline) return 'بدون محدودیت';
    const left = Math.max(0, deadline - Date.now());
    const m = Math.floor(left / 60000);
    const sec = Math.floor((left % 60000) / 1000);
    return `${faNum(m)}:${String(sec).padStart(2, '0')}`;
  }

  /* ----------------------------------------------------------------- آزمون */
  function paintRun() {
    const items = [...selected].map((id) => PATTERNS.find((p) => p.id === id)).filter(Boolean);
    const answered = Object.keys(answers).length;
    if (stage === 'result') return paintResult(items);

    const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
    page = Math.min(page, pages - 1);
    const from = page * PER_PAGE, to = Math.min(items.length, from + PER_PAGE);

    const cards = h('div.grid.g2');
    items.slice(from, to).forEach((p, k) => {
      const i = from + k;
      const LD = BEST_LEAD[p.id] || 'II';
      const res = renderECG({ rhythm: p.rhythm, rate: p.rate, morph: p.morph, duration: 4200, sampleRate: 250, extraLeads: true });
      const cv = h('canvas', { style: 'width:100%;height:96px;display:block;border-radius:8px' });
      requestAnimationFrame(() => drawStrip(cv, res, { lead: LD, t0: 300, t1: 3900, height: 96 }));
      const opts = buildOptions(p);
      const box = h('div.col', { style: 'gap:6px' });
      for (const o of opts) {
        const on = answers[i] === o;
        box.appendChild(h('button.btn.sm.ghost', {
          style: 'justify-content:flex-start;text-align:right;' + (on ? 'border-color:var(--accent);color:var(--accent)' : ''),
          onclick: () => { answers[i] = o; paint(); },
        }, o));
      }
      cards.appendChild(h('section.panel', { style: 'padding:10px' },
        h('div.row', { style: 'margin-bottom:8px' },
          h('span.chip', {}, faNum(i + 1)),
          h('div.small.muted', { style: 'direction:ltr' }, `Lead ${LD} · 25 mm/s`)),
        cv, h('div', { style: 'margin:8px 0 4px;font-size:12.5px;font-weight:600' }, 'این نوار کدام الگو را نشان می‌دهد؟'), box));
    });

    body.append(
      h('div.row', { style: 'margin-bottom:12px;gap:10px' },
        h('span.chip.ok', {}, `پاسخ‌داده: ${faNum(answered)} از ${faNum(items.length)}`),
        pages > 1 ? h('span.chip', {}, `صفحهٔ ${faNum(page + 1)} از ${faNum(pages)}`) : null,
        h('span.chip' + (deadline ? '.bad' : ''), { style: 'direction:ltr;unicode-bidi:isolate' },
          h('span', { id: 'exam-clock' }, clockText())),
        pages > 1 ? h('button.btn.sm.ghost', { disabled: page === 0, onclick: () => { page--; paint(); } }, 'صفحهٔ قبل') : null,
        pages > 1 ? h('button.btn.sm.ghost', { disabled: page >= pages - 1, onclick: () => { page++; paint(); } }, 'صفحهٔ بعد') : null,
        h('div.spacer'),
        h('button.btn.primary', {
          onclick: () => { stage = 'result'; paint(); },
        }, 'پایان و کارنامه')),
      cards);
  }

  function paintResult(items) {
    if (tick) { clearInterval(tick); tick = null; }
    const elapsedMs = startedAt ? Date.now() - startedAt : null;
    const correct = items.filter((p, i) => answers[i] === p.fa).length;
    const pct = items.length ? Math.round((correct / items.length) * 100) : 0;
    const rows = items.map((p, i) => {
      const ok = answers[i] === p.fa;
      return h('div.row', { style: 'align-items:flex-start;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)' },
        h('span.chip.' + (ok ? 'ok' : 'bad'), {}, faNum(i + 1)),
        h('div', { style: 'flex:1;min-width:0' },
          h('div', { style: 'font-weight:600;font-size:12.5px' }, ok ? p.fa : `${p.fa} — پاسخ شما: ${answers[i] || 'بی‌پاسخ'}`),
          !ok ? h('div.small.muted', {}, p.desc) : null));
    });
    const code = btoa(unescape(encodeURIComponent(JSON.stringify({ t: title, s: correct, n: items.length, d: Date.now() })))).replace(/=+$/, '');
    /* کارنامه برای نمایش در «مسیر یادگیری» — محلی، بدون سرور */
    try {
      const KEYR = 'heartecg.results';
      const prev = JSON.parse(localStorage.getItem(KEYR) || '[]');
      const cats = {};
      items.forEach((p, i) => {
        const c = p.cat || 'other';
        cats[c] = cats[c] || { ok: 0, n: 0 };
        cats[c].n += 1;
        if (answers[i] === p.fa) cats[c].ok += 1;
      });
      const entry = {
        title, correct, total: items.length, pct, at: Date.now(), cats,
        elapsed: elapsedMs, limit: limitMin || null, timedOut: !!(deadline && Date.now() >= deadline),
      };
      const last = prev[0];
      const dup = last && last.at > Date.now() - 5000 && last.total === entry.total && last.correct === entry.correct;
      if (!dup) localStorage.setItem(KEYR, JSON.stringify([entry, ...prev].slice(0, 20)));
    } catch { /* ignore */ }

    body.append(panel('کارنامه', title,
      h('div.grid.g3', { style: 'margin-bottom:12px' },
        h('div.stat', {}, h('div.k', {}, 'نمره'), h('div.v', {}, faNum(pct) + '٪')),
        h('div.stat', {}, h('div.k', {}, 'پاسخ درست'), h('div.v.ok', {}, faNum(correct) + ' از ' + faNum(items.length))),
        h('div.stat', {}, h('div.k', {}, 'تاریخ'), h('div.v', { style: 'font-size:14px' }, new Date().toLocaleDateString('fa-IR'))),
        elapsedMs ? h('div.stat', {}, h('div.k', {}, 'زمان صرف‌شده'),
          h('div.v', {}, `${faNum(Math.floor(elapsedMs / 60000))}:${String(Math.floor((elapsedMs % 60000) / 1000)).padStart(2, '0')}${limitMin ? ' از ' + faNum(limitMin) + ' دقیقه' : ''}`)) : null),
      h('div.col', {}, rows),
      h('div.note', { style: 'margin-top:12px' },
        h('h4', {}, 'کد نتیجه (برای ارسال به معلم)'),
        h('div.row', { style: 'gap:8px;margin-top:6px' },
          h('input', { value: code, readonly: true, style: 'direction:ltr;font-size:11px' }),
          h('button.btn.sm', {
            onclick: async () => {
              try { await navigator.clipboard.writeText(code); toast('کد کپی شد'); } catch { toast('کد را دستی کپی کنید'); }
            },
          }, 'کپی')))));
  }

  /* ------------------------------------------------------------- برگهٔ چاپی */
  function printAnswerKey() {
    const items = [...selected].map((id) => PATTERNS.find((p) => p.id === id)).filter(Boolean);
    const rows = items.map((p, i) => `
      <tr><td class="n">${i + 1}</td>
        <td><b>${p.fa}</b><div class="d">${(p.features || []).slice(0, 3).join(' · ')}</div></td>
        <td class="k">${p.desc || ''}</td></tr>`).join('');
    const html = `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
      <title>برگهٔ تمرین — ${title}</title><style>
      @page{size:A4;margin:14mm}
      body{font-family:Tahoma,system-ui,sans-serif;color:#16202b;margin:0}
      h1{font-size:15pt;margin:0 0 4px} .sub{font-size:8.5pt;color:#5b6b7c;margin-bottom:14px}
      table{width:100%;border-collapse:collapse;font-size:9pt}
      td{padding:7px 6px;border-bottom:1px solid #e2e8ee;vertical-align:top}
      td.n{width:26px;color:#5b6b7c;font-weight:700}
      td.k{width:46%;color:#42515f;font-size:8.5pt}
      .d{color:#6b7a89;font-size:8pt;margin-top:2px}
      .blank{height:22px;border-bottom:1px dotted #9fb0bf;margin:6px 0}
      footer{margin-top:16px;font-size:8pt;color:#6b7a89;border-top:1px solid #d8e0e7;padding-top:8px}
      </style></head><body>
      <h1>برگهٔ تمرین ECG — ${title}</h1>
      <div class="sub">${items.length} سؤال · تولیدشده با مدل دایپل · نام دانشجو: .......................  تاریخ: ......................</div>
      <table>${rows}</table>
      <div class="blank"></div>
      <footer>کلید پاسخ همین برگه است؛ برای آزمون، ستون سمت چپ را بپوشانید. — آزمایشگاه مجازی قلب و ECG</footer>
      </body></html>`;
    printHTML(html);
  }

  function paint() {
    paintHead();
    clear(body);
    if (stage === 'build') paintBuild();
    else paintRun();
  }

  /* اگر با لینک اشتراکی وارد شده باشیم، آزمون از همین‌جا شروع شده است */
  if (stage === 'run') { startTimer(); }
  paint();
  return { destroy() { if (tick) { clearInterval(tick); tick = null; } } };
}
