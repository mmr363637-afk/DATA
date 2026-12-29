/* ============================================================================
 * views/compare.js — مقایسهٔ دو الگو روی یک لید.
 *
 * هدف آموزشی: «این دو نوار چه تفاوتی دارند؟» — با همان لید، همان بازهٔ زمانی،
 * و جدول اندازه‌گیری‌های کنارِ هم. همه‌چیز از مدل دایپل تولید می‌شود.
 * ==========================================================================*/

import { h, clear, panel, faNum, segmented } from '../ui/kit.js';
import { renderECG } from '../core/engine.js';
import { measureECG, REF } from '../core/intervals.js';
import { PATTERNS, CATEGORIES } from '../data/patterns.js';
import { drawStrip } from '../ui/strip.js';
import { ecgPrintImage, printCompare } from '../ui/report.js';
import { BEST_LEAD } from './library.js';

/* جفت‌های کلاسیک که دانشجو با هم اشتباه می‌گیرد */
const PRESETS = [
  { a: 'stemi_ant', b: 'pericarditis', t: 'STEMI قدامی ↔ پریکاردیت' },
  { a: 'stemi_inf', b: 'stemi_rv', t: 'STEMI تحتانی ↔ درگیری بطن راست' },
  { a: 'posterior_mi', b: 'rvh', t: 'انفارکتوس خلفی ↔ RVH' },
  { a: 'flutter', b: 'svt', t: 'فلوتر ۲:۱ ↔ SVT' },
  { a: 'vt', b: 'hyperkalaemia', t: 'VT ↔ هیپرکالمی' },
  { a: 'lvh', b: 'stemi_lat', t: 'LVH ↔ STEMI لترال' },
  { a: 'wpw', b: 'stemi_inf', t: 'WPW ↔ انفارکتوس تحتانی' },
  { a: 'af', b: 'flutter', t: 'AF ↔ فلوتر' },
  { a: 'paced', b: 'lbbb', t: 'ریتم پیس‌میکر ↔ LBBB' },
  { a: 'avb2_m1', b: 'avb2_m2', t: 'بلوک AV نوع ۱ ↔ نوع ۲' },
];

const LEADS = ['auto', 'I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V4R', 'V7'];

const pick = (id) => PATTERNS.find((p) => p.id === id) || PATTERNS[0];

export function mount(root) {
  const hash = (location.hash || '');
  const qs = hash.includes('?') ? new URLSearchParams(hash.split('?')[1]) : new URLSearchParams();
  let a = pick(qs.get('a') || 'stemi_ant');
  let b = pick(qs.get('b') || 'pericarditis');
  let lead = qs.get('l') || 'auto';       // auto = بهترین لید هر الگو
  let overlay = false;
  let window4 = 4200;

  const head = h('div.row', { style: 'margin-bottom:14px' });
  const body = h('div');
  root.append(head, body);

  /* --------------------------------------------------------------- renders */
  function renderOf(p, ld) {
    const useLead = ld || BEST_LEAD[p.id] || 'II';
    const res = renderECG({
      rhythm: p.rhythm, rate: p.rate, morph: p.morph,
      duration: window4, sampleRate: 500, extraLeads: true, baselineWander: 0.015,
    });
    // اندازه‌گیری همیشه روی لید II انجام می‌شود: لید نمایشی (مثلاً V2 در STEMI)
    // می‌تواند آشکارساز R را گمراه کند، ولی فواصل روی لید ریتم معتبرند.
    const m = measureECG(res, 'II');
    return { res, m, useLead };
  }

  /* ------------------------------------------------------------------ head */
  function paintHead() {
    clear(head);
    head.append(
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'مقایسهٔ دو الگو'),
        h('div.small.muted', {}, 'همان لید، همان بازهٔ زمانی — تفاوت‌ها را ببینید، نه حدس بزنید.')),
      h('div.spacer'),
      h('span.chip.ok', {}, 'همه از مدل دایپل'),
      h('button.btn.sm.ghost', {
        onclick: () => {
          const url = `${location.origin}${location.pathname}#/compare?a=${a.id}&b=${b.id}&l=${lead}`;
          navigator.clipboard?.writeText(url).then(() => {
            import('../ui/kit.js').then((k) => k.toast('لینک مقایسه کپی شد'));
          }).catch(() => {});
        },
      }, 'کپی لینک این مقایسه'),
      h('button.btn.sm', {
        onclick: printSheet,
      }, 'چاپ برگه مقایسه'));
  }

  /** برگه A4 مقایسه را می‌سازد و چاپ می‌کند. */
  function printSheet() {
    const A = renderOf(a, lead === 'auto' ? null : lead);
    const B = renderOf(b, lead === 'auto' ? null : lead);
    const sA = ecgPrintImage(A.res, { width: 1000 });
    const sB = ecgPrintImage(B.res, { width: 1000 });
    const fmt = (v, unit = 'ms') => (v == null ? '—' : `${faNum(Math.round(v))} ${unit}`);
    const rows = ROWS.map((r) => ({
      fa: r.fa,
      a: r.get(A.m) == null ? '—' : fmt(r.get(A.m), r.unit || 'ms'),
      b: r.get(B.m) == null ? '—' : fmt(r.get(B.m), r.unit || 'ms'),
      delta: (r.get(A.m) != null && r.get(B.m) != null) ? faNum(Math.round(Math.abs(r.get(A.m) - r.get(B.m)))) : '—',
    }));
    printCompare({ a, b, stripA: sA, stripB: sB, rows });
  }

  /* ------------------------------------------------------------------ box */
  function selectBox(which) {
    const cur = which === 'a' ? a : b;
    const sel = h('select', {
      onchange: (e) => {
        const p = pick(e.target.value);
        if (which === 'a') a = p; else b = p;
        paint();
      },
    });
    for (const c of CATEGORIES) {
      const group = h('optgroup', { label: c.fa });
      for (const p of PATTERNS.filter((x) => x.cat === c.id)) {
        group.appendChild(h('option', { value: p.id, selected: p.id === cur.id }, p.fa));
      }
      sel.appendChild(group);
    }
    return sel;
  }

  const fmt = (v, unit = 'ms') => (v == null ? '—' : `${faNum(Math.round(v))} ${unit}`);
  const badge = (key, v) => {
    const ref = REF[key];
    if (!ref || v == null) return h('span');
    const lo = ref.lo, hi = ref.hi;
    const okv = v >= lo && v <= hi;
    return h('span.chip.' + (okv ? 'ok' : 'bad'), { style: 'font-size:10px' }, okv ? 'طبیعی' : v < lo ? 'کم' : 'بیش');
  };

  const ROWS = [
    { k: 'heartRate', fa: 'ضربان', get: (m) => m.heartRate, unit: '/min' },
    { k: 'pr', fa: 'PR', get: (m) => m.pr },
    { k: 'qrs', fa: 'QRS', get: (m) => m.qrs },
    { k: 'qt', fa: 'QT', get: (m) => m.qt },
    { k: 'qtc', fa: 'QTc', get: (m) => m.qtc },
    { k: 'pDur', fa: 'مدت P', get: (m) => m.pDur },
  ];

  function paint() {
    paintHead();
    clear(body);

    const A = renderOf(a, lead === 'auto' ? null : lead);
    const B = renderOf(b, lead === 'auto' ? null : lead);

    const cvA = h('canvas', { style: 'width:100%;height:124px;display:block;border-radius:8px' });
    const cvB = h('canvas', { style: 'width:100%;height:124px;display:block;border-radius:8px' });
    const cvOV = h('canvas', { style: 'width:100%;height:150px;display:block;border-radius:8px;display:none' });

    const opts = { t0: 400, t1: 400 + window4 - 800 };

    /* ---------------------------------------------------------- strips */
    const strips = h('div.col', { style: 'gap:10px' },
      h('div', {},
        h('div.row', { style: 'margin-bottom:4px' },
          h('span.chip.violet', {}, 'A'),
          h('div.small', { style: 'font-weight:650' }, a.fa),
          h('div.spacer'),
          h('span.chip', { style: 'direction:ltr' }, `Lead ${A.useLead}`)),
        (() => { const d = h('div'); d.appendChild(cvA); return d; })()),
      h('div', {},
        h('div.row', { style: 'margin-bottom:4px' },
          h('span.chip', { style: 'background:rgba(255,179,71,.15);color:#ffb347' }, 'B'),
          h('div.small', { style: 'font-weight:650' }, b.fa),
          h('div.spacer'),
          h('span.chip', { style: 'direction:ltr' }, `Lead ${B.useLead}`)),
        (() => { const d = h('div'); d.appendChild(cvB); return d; })()));

    const overlayBox = h('div', { style: 'display:none' }, cvOV);

    requestAnimationFrame(() => {
      if (overlay) return;
      drawStrip(cvA, A.res, { lead: A.useLead, ...opts, height: 124, color: '#35f5d0' });
      drawStrip(cvB, B.res, { lead: B.useLead, ...opts, height: 124, color: '#ffb347' });
      drawStrip(cvOV, A.res, { lead: A.useLead, ...opts, height: 150, color: '#35f5d0', label: false });
      drawStrip(cvOV, B.res, { lead: B.useLead, ...opts, height: 150, color: '#ffb347', label: false, grid: false, bg: null });
    });

    /* ------------------------------------------------------ controls */
    const controls = h('div.row', { style: 'gap:10px;flex-wrap:wrap;margin-bottom:12px' },
      h('div', { style: 'min-width:220px;flex:1' },
        h('div.small.muted', { style: 'margin-bottom:4px' }, 'الگوی A'), selectBox('a')),
      h('div', { style: 'min-width:220px;flex:1' },
        h('div.small.muted', { style: 'margin-bottom:4px' }, 'الگوی B'), selectBox('b')),
      h('div', { style: 'min-width:130px' },
        h('div.small.muted', { style: 'margin-bottom:4px' }, 'لید'),
        h('select', {
          onchange: (e) => { lead = e.target.value; paint(); },
        }, LEADS.map((l) => h('option', { value: l, selected: l === lead }, l === 'auto' ? 'بهترین لید هر الگو' : l)))),
      h('div', { style: 'align-self:flex-end' },
        segmented([{ value: 'stack', label: 'زیر هم' }, { value: 'over', label: 'روی هم' }],
          overlay ? 'over' : 'stack', (v) => { overlay = v === 'over'; paint(); }, 'tiny')));

    /* ------------------------------------------------------ presets */
    const presets = h('div.row', { style: 'gap:6px;flex-wrap:wrap;margin-bottom:14px' },
      h('span.small.muted', {}, 'جفت‌های پراشتباه:'),
      ...PRESETS.map((p) => h('button.btn.sm.ghost', {
        onclick: () => { a = pick(p.a); b = pick(p.b); lead = 'auto'; paint(); },
      }, p.t)));

    /* --------------------------------------------------- compare table */
    const rows = ROWS.map((r) => {
      const va = r.get(A.m), vb = r.get(B.m);
      const diff = (va != null && vb != null) ? Math.abs(va - vb) : null;
      return h('tr', {},
        h('td', { style: 'font-weight:650' }, r.fa),
        h('td.mono', { style: 'text-align:center;color:#35f5d0' }, fmt(va, r.unit || 'ms')),
        h('td', { style: 'text-align:center' }, badge(r.k, va)),
        h('td.mono', { style: 'text-align:center;color:#ffb347' }, fmt(vb, r.unit || 'ms')),
        h('td', { style: 'text-align:center' }, badge(r.k, vb)),
        h('td.mono', { style: 'text-align:center;color:' + (diff != null && diff > 40 ? '#ff5d6c' : 'var(--muted)') },
          diff == null ? '—' : faNum(Math.round(diff))));
    });

    const cardOf = (p, side) => h('div.col', { style: 'gap:8px' },
      h('div.row', {}, h('span.chip.' + (side === 'a' ? 'violet' : 'ok'), {}, side.toUpperCase()),
        h('div', { style: 'font-weight:700;font-size:13.5px' }, p.fa),
        h('div.spacer'),
        h('span.chip', {}, CATEGORIES.find((c) => c.id === p.cat)?.fa || '')),
      h('div.small.muted', { style: 'line-height:1.85' }, p.desc),
      h('div.col', { style: 'gap:4px' }, (p.features || []).map((f) =>
        h('div.row', { style: 'gap:6px;align-items:flex-start' },
          h('span', { style: 'color:var(--accent);font-size:11px' }, '◆'),
          h('span.small', {}, f)))),
      p.trap ? h('div.note.warn', {}, h('h4', {}, 'دام'), h('div.small', { style: 'line-height:1.8' }, p.trap)) : null);

    body.append(
      controls, presets,
      h('div.grid.g-side', {},
        h('div.col', {},
          panel('نوارها', overlay ? 'روی هم — دو رنگ' : 'زیر هم — همان بازه', strips, overlayBox),
          panel('اندازه‌گیری‌ها', 'A · B · اختلاف', h('table', { style: 'width:100%;border-collapse:collapse;font-size:12.5px' },
            h('thead', {}, h('tr', { style: 'color:var(--muted);font-size:11px' },
              h('th', { style: 'text-align:right;padding:6px' }, 'پارامتر'),
              h('th', { style: 'padding:6px' }, 'A'),
              h('th', {}), h('th', { style: 'padding:6px' }, 'B'), h('th', {}),
              h('th', { style: 'padding:6px' }, 'Δ'))),
            h('tbody', {}, rows))),
          panel('دو الگو، دو روایت', 'یافته‌ها و دام‌ها', h('div.grid.g2', {}, cardOf(a, 'a'), cardOf(b, 'b')))),
        h('aside.col', {},
          panel('چه چیزی را نگاه کنیم؟', 'راهنمای مقایسه',
            h('div.small', { style: 'line-height:1.95' },
              h('div', {}, '۱. اول عرض QRS: باریک (<۱۲۰) یا پهن؟ این بزرگ‌ترین دوشاخه است.'),
              h('div', { style: 'margin-top:5px' }, '۲. بعد رابطهٔ P با QRS: قبل، بعد، مستقل، یا غایب؟'),
              h('div', { style: 'margin-top:5px' }, '۳. بعد ST/T: بالا، پایین، یا قرینه در چند لید؟'),
              h('div', { style: 'margin-top:5px' }, '۴. آخر: Δ همان پارامتر را در جدول ببینید — تفاوت بالای ۴۰ ms پرچم قرمز است.'))),
          panel('نکته', 'چرا مدل؟',
            h('div.small.muted', { style: 'line-height:1.9' },
              'چون هر دو نوار از یک موتور تولید می‌شوند، تفاوت‌ها «ذاتی» هستند نه نتیجهٔ کیفیت ضبط؛ ',
              'پس مقایسه معنا دارد. در نوار واقعی، اول کیفیت و جای الکترود را چک کنید.')))));

    if (overlay) {
      strips.style.display = 'none';
      overlayBox.style.display = '';
      requestAnimationFrame(() => {
        drawStrip(cvOV, A.res, { lead: A.useLead, ...opts, height: 150, color: '#35f5d0', label: false });
        drawStrip(cvOV, B.res, { lead: B.useLead, ...opts, height: 150, color: '#ffb347', label: false, grid: false, bg: null });
      });
    }
  }

  paint();
  return {};
}
