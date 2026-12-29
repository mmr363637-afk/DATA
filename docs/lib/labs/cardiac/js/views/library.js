/* views/library.js — کتابخانهٔ الگوهای ECG (همه از مدل تولید می‌شوند). */
import { h, clear, panel, modal, faNum, toast } from '../ui/kit.js';
import { renderECG } from '../core/engine.js';
import { PATTERNS, CATEGORIES } from '../data/patterns.js';
import { drawStrip } from '../ui/strip.js';
import { ECGPaper } from '../ui/paper.js';
import { ladderSVG } from '../ui/ladder.js';

export const BEST_LEAD = {
  stemi_ant: 'V2', stemi_rv: 'V4R', stemi_inf: 'III', stemi_lat: 'I', posterior_mi: 'V2', nstemi: 'V5',
  old_mi: 'III', pericarditis: 'V3', t_inversion: 'V3', lvh: 'V5', rvh: 'V1',
  rbbb: 'V1', lbbb: 'V6', lafb: 'II', lpfb: 'III', wpw: 'V2', hyperkalaemia: 'V3',
  hypokalaemia: 'V3', hypocalcaemia: 'II', hypercalcaemia: 'II', digoxin: 'V5',
  long_qt: 'II', paced: 'V1', vf: 'II', vt: 'II', af: 'II', flutter: 'III',
  normal: 'II', young_athlete: 'II', avb1: 'II', avb2_m1: 'II', avb2_m2: 'II',
  avb3: 'II', pvc: 'II', bigeminy: 'II', junctional: 'II', svt: 'II',
  sinus_brady: 'II', sinus_tachy: 'II',
};

export function mount(root, ctx) {
  const _qs = (location.hash || '').includes('?')
    ? new URLSearchParams(location.hash.split('?')[1]) : new URLSearchParams();
  let cat = _qs.get('cat') || 'all';
  let q = _qs.get('q') ? decodeURIComponent(_qs.get('q')) : '';

  /* رسم تنبل نوارها: سنتز و رسم هر کارت فقط نزدیک دیده‌شدن (روانی اسکرول در موبایل) */
  const pendingStrips = new Set();
  let searchTimer = null;
  const stripObserver = ('IntersectionObserver' in window) ? new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const cvEl = en.target;
      stripObserver.unobserve(cvEl);
      pendingStrips.delete(cvEl);
      const job = cvEl.__stripJob;
      if (job) drawStrip(cvEl, renderECG(job.args), job.opts);
    }
  }, { rootMargin: '400px 0px' }) : null;
  function queueStrip(cvEl, args, opts) {
    if (!stripObserver) { drawStrip(cvEl, renderECG(args), opts); return; }
    cvEl.__stripJob = { args, opts };
    pendingStrips.add(cvEl);
    stripObserver.observe(cvEl);
  }
  function clearPendingStrips() {
    if (stripObserver) for (const cvEl of pendingStrips) stripObserver.unobserve(cvEl);
    pendingStrips.clear();
  }

  const grid = h('div.grid.g3', { style: 'margin-top:4px' });
  const filters = h('div.row', { style: 'margin-bottom:14px' });

  root.append(
    h('div.row', { style: 'margin-bottom:14px' },
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'کتابخانهٔ الگوها'),
        h('div.small.muted', {}, 'همهٔ نوارها با مدل دایپل تولید می‌شوند؛ تصویر ذخیره‌شده وجود ندارد.')),
      h('div.spacer'),
      h('span.chip.violet', {}, faNum(PATTERNS.length) + ' الگو')),
    filters,
    grid);

  function renderFilters() {
    clear(filters);
    filters.append(
      h('div.seg', {},
        h('button', { class: cat === 'all' ? 'on' : '', onclick: () => { cat = 'all'; render(); } }, 'همه'),
        ...CATEGORIES.map((c) => h('button', {
          class: cat === c.id ? 'on' : '',
          onclick: () => { cat = c.id; render(); },
        }, c.fa))),
      h('div.spacer'),
      h('input', {
        placeholder: 'جست‌وجو…', value: q,
        style: 'width:min(220px,100%)',
        oninput: (e) => {
          q = e.target.value;
          clearTimeout(searchTimer);
          searchTimer = setTimeout(renderGrid, 160);
        },
      }));
  }

  function render() {
    renderFilters();
    renderGrid();
  }

  function renderGrid() {
    clearPendingStrips();
    clear(grid);
    const list = PATTERNS.filter((p) => (cat === 'all' || p.cat === cat)
      && (!q || (p.fa + p.en + p.desc).toLowerCase().includes(q.toLowerCase())));
    if (!list.length) {
      grid.appendChild(h('div.note', {}, h('h4', {}, 'نتیجه‌ای یافت نشد'), h('div.small.muted', {}, 'عبارت دیگری را امتحان کنید.')));
      return;
    }
    for (const p of list) {
      const lead = BEST_LEAD[p.id] || 'II';
      const cv = h('canvas', { style: 'width:100%;height:82px;display:block;border-radius:8px' });
      const card = h('section.panel', { style: 'cursor:pointer' },
        h('header.panel-head', {}, h('h2', {}, p.fa), h('div.spacer'),
          h('span.chip', {}, CATEGORIES.find((c) => c.id === p.cat)?.fa || '')),
        h('div.panel-body', { style: 'padding:10px' },
          cv,
          h('div.small.muted', { style: 'margin-top:8px;min-height:34px' }, p.desc),
          h('div.row', { style: 'margin-top:4px' },
            h('span.chip.violet', {}, 'لید ' + lead),
            h('span.chip', {}, 'سطح ' + faNum(p.level || 1)))));
      card.addEventListener('click', () => openDetail(p));
      grid.appendChild(card);
      queueStrip(cv, { rhythm: p.rhythm, rate: p.rate, morph: p.morph, duration: 3800, sampleRate: 250, baselineWander: 0.02 }, { lead, t0: 250, t1: 3300, height: 82 });
    }
  }

  function openDetail(p) {
    const res = renderECG({ rhythm: p.rhythm, rate: p.rate, morph: p.morph, duration: 10600, sampleRate: 500 });
    const wrap = h('div.ecg-wrap');
    const cv = h('canvas');
    wrap.appendChild(cv);
    const body = h('div', {},
      h('div.row', { style: 'margin-bottom:10px' },
        h('span.chip.ok', {}, CATEGORIES.find((c) => c.id === p.cat)?.fa || ''),
        h('span.chip', {}, p.en),
        h('div.spacer'),
        h('button.btn.sm.primary', {
          onclick: () => {
            try { sessionStorage.setItem('heartecg.preset', p.id); } catch { /* ignore */ }
            ctx.navigate('lab');
          },
        }, 'باز کردن در آزمایشگاه')),
      wrap,
      (p.rhythm === 'vf' || p.rhythm === 'asystole') ? null : h('div', { style: 'margin-top:14px' },
        h('h3', { style: 'font-size:13.5px;margin:0 0 8px' }, 'نردبان AV — سیر تحریک'),
        (() => {
          const lad = ladderSVG({
            beats: res.schedule.beats, t0: 0, t1: 4000, width: 660,
            rhythm: p.rhythm, dissociated: p.rhythm === 'avb3', faNum,
          });
          const d = h('div'); d.innerHTML = lad.svg; return d;
        })()),
      h('div.grid.g2', { style: 'margin-top:14px' },
        h('div', {}, h('h3', { style: 'font-size:13.5px;margin:0 0 8px' }, 'توضیح'),
          h('div.small', { style: 'line-height:1.95' }, p.desc),
          h('div.note', { style: 'margin-top:10px' }, h('h4', {}, 'سازوکار در مدل'),
            h('div.small.muted', {}, mechanism(p)))),
        h('div', {}, h('h3', { style: 'font-size:13.5px;margin:0 0 8px' }, 'یافته‌های کلیدی'),
          h('div.col', { style: 'gap:6px' }, (p.features || []).map((f) =>
            h('div.row', { style: 'align-items:flex-start;gap:8px' },
              h('span', { style: 'color:var(--accent)' }, '◆'), h('span.small', {}, f)))))),
      p.mimics || p.trap ? h('div', { style: 'margin-top:14px' },
        h('h3', { style: 'font-size:13.5px;margin:0 0 8px' }, 'مقلدها و دام‌های بالینی'),
        h('div.grid.g2', {},
          h('div.col', { style: 'gap:6px' }, (p.mimics || []).map((m) =>
            h('div', { style: 'padding:8px 10px;border:1px solid var(--line);border-radius:10px' },
              h('div', { style: 'font-size:12.5px;font-weight:650' }, m.fa),
              h('div.small.muted', { style: 'margin-top:3px;line-height:1.75' }, m.why)))),
          p.trap ? h('div.note.warn', {}, h('h4', {}, 'دام'), h('div.small', { style: 'line-height:1.9' }, p.trap)) : null)) : null
    );
    modal(h('div', {}, h('h2', { style: 'margin:0 0 12px;font-size:17px' }, p.fa), body));
    const paper = new ECGPaper(cv);
    requestAnimationFrame(() => {
      paper.setData(res, { layout: '12', paperSpeed: 25, mmPerMv: 10 });
      paper.draw({});
    });
  }

  function mechanism(p) {
    const bits = [];
    const m = p.morph || {};
    if (m.st == null && m.stAmp) bits.push(`جریان آسیب با دامنهٔ ${m.stAmp} mV در ناحیهٔ ${m.stRegion}`);
    if (m.qAmp) bits.push(`موج Q با دامنهٔ ${m.qAmp} در ${m.qRegion}`);
    if (m.tInvert) bits.push('معکوس‌سازی بردار رپلاریزاسیون');
    if (m.lvAmp && m.lvAmp !== 1) bits.push(`تقویت بردار بطن چپ (×${m.lvAmp})`);
    if (m.rvAmp && m.rvAmp !== 1) bits.push(`تقویت بردار بطن راست (×${m.rvAmp})`);
    if (m.lvDelay) bits.push(`تأخیر فعال‌سازی بطن چپ ${m.lvDelay} ms`);
    if (m.rvDelay) bits.push(`تأخیر فعال‌سازی بطن راست ${m.rvDelay} ms`);
    if (m.axis != null) bits.push(`محور ${m.axis}°`);
    if (m.pr) bits.push(`PR ${m.pr} ms`);
    if (m.qrs) bits.push(`QRS ${m.qrs} ms`);
    if (m.qt) bits.push(`QT ${m.qt} ms`);
    if (m.tAmp && m.tAmp !== 1) bits.push(`دامنهٔ T ×${m.tAmp}`);
    if (m.deltaAmp) bits.push('موج دلتای مسیر فرعی');
    bits.push(`ریتم ${p.rhythm} با ${p.rate} در دقیقه`);
    return bits.join(' · ') + '.';
  }

  render();
  return {
    destroy() {
      clearTimeout(searchTimer);
      clearPendingStrips();
      if (stripObserver) stripObserver.disconnect();
    },
  };
}
