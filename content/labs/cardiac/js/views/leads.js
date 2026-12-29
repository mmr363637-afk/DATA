/* ============================================================================
 * views/leads.js — الکترودها، اشتقاق لیدها و محور الکتریکی.
 * ==========================================================================*/

import { h, clear, panel, segmented, faNum } from '../ui/kit.js';
import { renderECG, computeAxis } from '../core/engine.js';
import { defaultElectrodes, LEAD_INFO, LEAD_NAMES, EXT_LEADS, leadVectors } from '../core/geometry.js';
import { hexaxial, bodyMap, horizontalPlane } from '../ui/vector.js';
import { drawStrip } from '../ui/strip.js';

const KX = 4.15, KY = 6.0, OX = 150, OY = 150;
const toScreen = (p) => [OX + p[0] * KX, OY + p[1] * KY];

export function mount(root) {
  let lead = 'II';
  let electrodes = defaultElectrodes();
  let res = null;
  let axis = null;

  const hexBox = h('div', { style: 'display:flex;justify-content:center' });
  const mapBox = h('div');
  const tableBox = h('div');
  const stripBox = h('div');
  const infoBox = h('div');
  const hex = hexaxial({ size: 300 });
  const hp = horizontalPlane({ size: 300 });
  const hpBox = h('div', { style: 'display:flex;justify-content:center' });

  root.append(
    h('div.row', { style: 'margin-bottom:14px' },
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'لیدها، الکترودها و محور الکتریکی'),
        h('div.small.muted', {}, 'هر لید یک «نگاه» از یک جهت به همان بردار الکتریکی قلب است.')),
      h('div.spacer'),
      h('span.chip.ok', {}, 'الکترودها قابل جابه‌جایی')),

    h('div.grid.g-side', {},
      h('div.col', {},
        h('section.panel', {},
          h('header.panel-head', {}, h('h2', {}, 'محل الکترودها روی بدن'), h('span.sub', {}, 'نمای روبه‌رو · بیمار را روبه‌روی خود فرض کنید'), h('div.spacer'),
            h('button.btn.sm.ghost', { id: 'btn-ext-leads', onclick: () => { showExt = !showExt; applyExtVisibility(); } }, 'نمایش V7–V9 و V3R–V6R'),
            h('button.btn.sm.ghost', { onclick: reset }, 'بازنشانی')),
          h('div.panel-body', {}, mapBox)),
        h('div.grid.g2', {},
          panel('نوار لید انتخاب‌شده', 'تولیدشده از مدل', stripBox),
          panel('جزئیات لید', 'اشتقاق و جهت', infoBox))),
      h('aside.col', {},
        panel('دایرهٔ شش‌محوره', 'Bailey', hexBox),
        panel('صفحهٔ افقی بردار', 'حلقهٔ QRS از بالای سر — همان چیزی که V1–V6 می‌بینند', hpBox,
          h('div.legend', { style: 'margin-top:8px' },
            h('span', {}, h('i', { style: 'background:#2fe0c2' }), 'حلقهٔ QRS'),
            h('span', {}, h('i', { style: 'background:#ffb347' }), 'موج T'),
            h('span', {}, h('i', { style: 'background:#4aa8ff' }), 'الکترود V1–V6')),
          h('div.small.muted', { style: 'margin-top:6px' },
            'در قلب طبیعی حلقهٔ QRS در صفحهٔ افقی پادساعتگرد است و از راست به چپ پیش می‌رود؛ چرخش غیرطبیعی این حلقه به RVH/LVH و انفارکتوس خلفی اشاره می‌کند.')),
        panel('همهٔ لیدها', 'محور و دامنهٔ فعلی', tableBox))));

  hexBox.appendChild(hex.svg);
  hpBox.appendChild(hp.svg);
  hp.setElectrodes(electrodes);

  /* ------------------------------------------------------------- body map */
  let showExt = false;
  const STANDARD = new Set([...Object.keys(electrodes)]);
  const nodes = {};
  for (const [id, e] of Object.entries(electrodes)) {
    const [sx, sy] = toScreen(e.pos);
    nodes[id] = { ...e, sx, sy };
  }
  const map = bodyMap({ electrodes: nodes, size: 320 });
  map.draggable((id, sx, sy) => {
    electrodes[id].pos = [(sx - OX) / KX, (sy - OY) / KY, electrodes[id].pos[2]];
    update();
  });
  /** نمایش/پنهان‌کردن هفت لید تکمیلی روی نقشهٔ بدن */
  function applyExtVisibility() {
    for (const id of EXT_LEADS) {
      const node = nodes[id];
      if (!node) continue;
      if (showExt) map.show(id, node.sx, node.sy);
      else map.hide(id);
    }
    const btn = document.getElementById('btn-ext-leads');
    if (btn) btn.textContent = showExt ? 'پنهان‌کردن V7–V9 و V3R–V6R' : 'نمایش V7–V9 و V3R–V6R';
  }
  applyExtVisibility();
  mapBox.appendChild(map.svg);
  mapBox.appendChild(h('div.legend', { style: 'margin-top:8px' },
    h('span', {}, h('i', { style: 'background:#ffb347' }), 'الکترودهای اندامی (RA، LA، LL)'),
    h('span', {}, h('i', { style: 'background:#4aa8ff' }), 'الکترودهای سینه‌ای (V1–V6)'),
    h('span.small.muted', {}, 'الکترود RL زمین است و در ثبت نقشی ندارد.')));

  function reset() {
    electrodes = defaultElectrodes();
    for (const [id, e] of Object.entries(electrodes)) {
      const [sx, sy] = toScreen(e.pos);
      map.move(id, sx, sy);
    }
    update();
  }

  /* ------------------------------------------------------------- update */
  function update() {
    res = renderECG({ rhythm: 'sinus', rate: 68, morph: {}, electrodes, duration: 4200, sampleRate: 500 });
    axis = computeAxis(res);

    // strip
    clear(stripBox);
    const cv = h('canvas', { style: 'width:100%;height:120px;display:block;border-radius:8px' });
    stripBox.appendChild(cv);
    stripBox.appendChild(h('div.small.muted', { style: 'margin-top:8px' },
      `${LEAD_INFO[lead].fa} — ${LEAD_INFO[lead].dir}`));
    requestAnimationFrame(() => drawStrip(cv, res, { lead, t0: 300, t1: 3000, height: 120 }));

    // lead vector on the hexaxial
    const { leads } = leadVectors(electrodes);
    const L = leads[lead];
    if (L) {
      const mag = Math.hypot(L[0], L[1]);
      hex.update({ vec: [L[0] / Math.max(0.001, mag), L[1] / Math.max(0.001, mag)], mean: axis ? { angle: axis.angle, mag: 0.75 } : null });
    }

    // horizontal plane (top view) — the loop the precordial leads sample
    const beatH = res.beats.find((b) => b.qrsEnd != null && b.qrsOnset > 200) || res.beats[1] || res.beats[0];
    if (beatH) {
      hp.setElectrodes(electrodes);
      hp.update({ dipoles: res.dipoles, fs: res.fs, beat: beatH });
    }

    // info
    clear(infoBox);
    const inf = LEAD_INFO[lead];
    const kv = [
      h('dt', {}, 'نوع'), h('dd', {}, { bipolar: 'دوقطبی', augmented: 'افزایش‌یافته', precordial: 'پره‌کوردیال' }[inf.kind]),
      h('dt', {}, 'الکترودها'), h('dd', {}, inf.poles.join(' , ')),
      h('dt', {}, 'جهت نگاه'), h('dd', {}, inf.dir),
    ];
    if (inf.axis != null) kv.push(h('dt', {}, 'زاویه'), h('dd', {}, faNum(inf.axis) + '°'));
    infoBox.append(...[
      h('div', { style: 'font-weight:700;font-size:15px' }, inf.fa),
      h('dl.kv', { style: 'margin-top:10px' }, ...kv),
      lead === 'aVR' ? h('div.note.warn', { style: 'margin-top:10px' }, h('h4', {}, 'چرا aVR همیشه منفی است؟'),
        h('div.small.muted', {}, 'بردار طبیعی قلب از بازوی راست دور می‌شود؛ aVR از سمت راست بالا به قلب نگاه می‌کند و P و QRS را معکوس می‌بیند.')) : null,
      ['I', 'II', 'III'].includes(lead) ? h('div.note', { style: 'margin-top:10px' }, h('h4', {}, 'قانون آینتهوون'),
        h('div.small.muted', {}, 'II = I + III. اگر این رابطه برقرار نباشد، احتمال جابه‌جایی الکترودها یا خطای ثبت هست.')) : null,
      lead.startsWith('V') ? h('div.note', { style: 'margin-top:10px' }, h('h4', {}, 'لید پره‌کوردیال'),
        h('div.small.muted', {}, 'این لید «یک‌قطبی» است: پتانسیل الکترود نسبت به میانگین سه الکترود اندامی (ترمینال مرکزی ویلسون) اندازه‌گیری می‌شود.')) : null,
    ].filter(Boolean));

    // table
    clear(tableBox);
    const rows = LEAD_NAMES.map((n) => {
      const v = leads[n];
      const ang = (Math.atan2(v[1], v[0]) * 180) / Math.PI;
      const mag = Math.hypot(v[0], v[1]);
      return h('button.row', {
        style: 'width:100%;justify-content:space-between;background:' + (n === lead ? 'rgba(47,224,194,.1)' : 'transparent') + ';border:0;border-bottom:1px solid var(--line);padding:7px 6px;cursor:pointer;color:var(--ink);font-family:inherit;font-size:12.5px',
        onclick: () => { lead = n; update(); },
      },
        h('span.mono', { style: 'width:38px;text-align:right;color:var(--accent)' }, n),
        h('span.muted.small', { style: 'flex:1;text-align:right' }, LEAD_INFO[n].kind === 'precordial' ? 'سینه‌ای' : 'اندامی'),
        h('span.mono.small', {}, n.startsWith('V') ? '—' : faNum(Math.round(ang)) + '°'),
        h('span.mono.small', { style: 'width:56px;text-align:left' }, mag.toFixed(2)));
    });
    tableBox.append(
      h('div.row', { style: 'padding:0 6px 6px;font-size:10.5px;color:var(--muted)' },
        h('span', { style: 'width:38px;text-align:right' }, 'لید'), h('span', { style: 'flex:1;text-align:right' }, 'نوع'),
        h('span', {}, 'زاویه'), h('span', { style: 'width:56px;text-align:left' }, 'دامنه')),
      ...rows,
      h('div.small.muted', { style: 'margin-top:10px' }, 'دامنهٔ هر لید = تصویر بردار قلب روی بردار آن لید؛ تغییر جای الکترود، این بردار را تغییر می‌دهد.'),
      h('div.note', { style: 'margin-top:12px' },
        h('h4', {}, 'لیدهای تکمیلی: خلفی (V7–V9) و سمت راست (V3R–V6R)'),
        h('div.small.muted', { style: 'margin-bottom:8px' },
          'وقتی نوار ۱۲لیدی مبهم است، این هفت لید همان مدل دایپل را از زاویهٔ دیگری می‌بینند. در آزمایشگاه ECG گزینهٔ «خلفی/راست» را انتخاب کنید.'),
        h('div', { style: 'display:grid;grid-template-columns:1fr;gap:4px' },
          ...EXT_LEADS.map((n) => h('div.row', { style: 'gap:8px;align-items:baseline;border-bottom:1px solid var(--line);padding-bottom:3px' },
            h('span.mono', { style: 'color:var(--accent);width:34px;flex:0 0 auto' }, n),
            h('span.small.muted', { style: 'flex:1;text-align:right' }, LEAD_INFO[n].dir)))),
        h('div.small.muted', { style: 'margin-top:8px' },
          'کاربرد بالینی: ST ↑ در V7–V9 = انفارکتوس خلفی؛ ST ↑ در V4R = انفارکتوس بطن راست همراه با انفارکتوس تحتانی.')));
  }

  update();
  return {};
}
