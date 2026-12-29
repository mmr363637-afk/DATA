/* ============================================================================
 * views/physiology.js — cardiac cycle: Wiggers diagram, pressure–volume loop,
 * valve states and the electrical → mechanical coupling.
 * ==========================================================================*/

import { h, clear, icon, panel, slider, segmented, faNum } from '../ui/kit.js';
import { renderECG } from '../core/engine.js';
import { schematicSVG } from '../data/heart.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}, ...k) => {
  const n = document.createElementNS(NS, t);
  for (const [kk, v] of Object.entries(a)) if (v != null) n.setAttribute(kk, v);
  for (const c of k.flat()) if (c != null) n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  return n;
};

/* --------------------------------------------------------------- phase model */
const PHASES = [
  { id: 'ivc', fa: 'انقباض ایزوولومیک', en: 'Isovolumic contraction', valves: 'هر دو دریچه بسته', ico: '۲' },
  { id: 're', fa: 'خروج سریع', en: 'Rapid ejection', valves: 'دریچهٔ آئورت باز', ico: '۳' },
  { id: 'rede', fa: 'خروج کاهش‌یابنده', en: 'Reduced ejection', valves: 'دریچهٔ آئورت باز، جریان کم‌شونده', ico: '۴' },
  { id: 'ivr', fa: 'شل شدن ایزوولومیک', en: 'Isovolumic relaxation', valves: 'هر دو دریچه بسته', ico: '۵' },
  { id: 'rf', fa: 'پرشدن سریع', en: 'Rapid filling', valves: 'دریچهٔ میترال باز — S3 فیزیولوژیک', ico: '۶' },
  { id: 'diastasis', fa: 'دیاستازیس', en: 'Diastasis', valves: 'میترال باز، جریان کم', ico: '۷' },
  { id: 'as', fa: 'سیستول دهلیزی', en: 'Atrial systole', valves: 'میترال باز — موج a', ico: '۸' },
];

function cycle(RR) {
  const tSys = RR * Math.min(0.42, Math.max(0.20, 0.30 * Math.sqrt(800 / RR)));
  const d = RR - tSys;
  const dur = {
    ivc: 0.15 * tSys, re: 0.34 * tSys, rede: 0.29 * tSys, ivr: 0.22 * tSys,
    rf: 0.22 * d, diastasis: 0.66 * d, as: 0.12 * d,
  };
  let acc = 0;
  const marks = {};
  for (const p of PHASES) { marks[p.id] = { start: acc, dur: dur[p.id] }; acc += dur[p.id]; }
  return { RR, tSys, marks };
}

const smooth = (x) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

/** Pressure / volume at a normalised time inside the cycle. */
function stateAt(t, cy, hr) {
  const M = cy.marks;
  const P = (id, f) => f;
  const EDV = 120, ESV = 50;
  let lv = 6, ao = 80, la = 8, vol = EDV;
  if (t < M.ivc.start + M.ivc.dur) {
    const u = (t - M.ivc.start) / M.ivc.dur;
    lv = 8 + 72 * smooth(u) ** 0.8; ao = 80 - 4 * u; la = 8 + 3 * u; vol = EDV;
  } else if (t < M.re.start + M.re.dur) {
    const u = (t - M.re.start) / M.re.dur;
    lv = 80 + 45 * Math.sin(u * Math.PI * 0.72); ao = lv - 4 + 2 * u;
    vol = EDV - (EDV - ESV) * 0.62 * smooth(u);
    la = 9 + 4 * u;
  } else if (t < M.rede.start + M.rede.dur) {
    const u = (t - M.rede.start) / M.rede.dur;
    lv = 118 - 20 * u; ao = lv - 3 - 6 * u;
    vol = ESV + (EDV - ESV) * 0.38 * (1 - smooth(u)) * 0.62 + (EDV - ESV) * 0.0;
    vol = Math.max(ESV, ESV + (EDV - ESV) * 0.38 * (1 - smooth(u)));
    la = 12 - 4 * u;
  } else if (t < M.ivr.start + M.ivr.dur) {
    const u = (t - M.ivr.start) / M.ivr.dur;
    lv = 95 * (1 - smooth(u) ** 0.7) + 5;
    ao = 100 - 20 * smooth(u);
    vol = ESV; la = 6 + 4 * u;
  } else if (t < M.rf.start + M.rf.dur) {
    const u = (t - M.rf.start) / M.rf.dur;
    lv = 5 + 1.5 * (1 - u); ao = 80 - 4 * u;
    vol = ESV + (EDV - ESV) * 0.84 * smooth(u);
    la = 11 - 3 * u;
  } else if (t < M.diastasis.start + M.diastasis.dur) {
    const u = (t - M.diastasis.start) / M.diastasis.dur;
    lv = 6.4 - 0.6 * u; ao = 76 - 6 * u;
    vol = ESV + (EDV - ESV) * (0.84 + 0.10 * smooth(u));
    la = 8 + 2 * Math.sin(u * Math.PI);
  } else {
    const u = (t - M.as.start) / M.as.dur;
    lv = 6 + 2.5 * u; ao = 72 - 2 * u;
    vol = ESV + (EDV - ESV) * (0.94 + 0.06 * smooth(u));
    la = 8 + 5 * Math.sin(u * Math.PI);
  }
  return { lv, ao, la, vol };
}

/* ------------------------------------------------------------------- view */
export function mount(root) {
  let hr = 75;
  let playing = true;
  let t = 0;                 // 0..1 normalised
  let lastTs = 0;
  let raf = 0;
  let speed = 1;

  const waveBox = h('div');
  const pvBox = h('div');
  const stateBox = h('div');
  const phaseBox = h('div');
  const schemBox = h('div');

  const headRow = h('div.row', { style: 'margin-bottom:14px' },
    h('div', {},
      h('div', { style: 'font-size:20px;font-weight:700' }, 'چرخهٔ قلبی'),
      h('div.small.muted', {}, 'از فعالیت الکتریکی تا فشار، حجم و عملکرد دریچه‌ها — نمودار ویگرز و حلقهٔ فشار–حجم.')),
    h('div.spacer'),
    h('span.chip.violet', {}, 'همگام با ECG'));

  const mainCol = h('div.col', {},
    h('section.panel', {},
      h('header.panel-head', {}, h('h2', {}, 'نمودار ویگرز'), h('span.sub', {}, 'یک چرخهٔ کامل'), h('div.spacer'), toolbar()),
      h('div.panel-body', {}, waveBox)),
    h('div.grid.g2', {},
      panel('حلقهٔ فشار–حجم', 'Ventricular pressure–volume loop', pvBox),
      panel('وضعیت لحظه‌ای', 'دریچه‌ها و اعداد', stateBox)));

  const hdBox = h('div');

  const sideCol = h('aside.col', {},
    panel('فازهای چرخه', 'برای پرش کلیک کنید', phaseBox),
    panel('برش چهار حفره', 'مرجع ساختاری', schemBox),
    panel('همودینامیک و BP', 'فشار، HRV و PR', hdBox));

  root.append(headRow, h('div.grid.g-side', {}, mainCol, sideCol));

  function toolbar() {
    return h('div.row', {},
      slider({ label: 'ضربان', min: 40, max: 180, step: 1, value: hr, unit: 'bpm', onInput: (v) => { hr = v; draw(); } }),
      h('button.btn.sm', { onclick: () => { playing = !playing; draw(); } }, playing ? 'توقف' : 'پخش'),
      segmented([{ value: '0.25', label: '۰٫۲۵×' }, { value: '1', label: '۱×' }], String(speed), (v) => { speed = +v; }));
  }

  /* ------------------------------------------------------------ Wiggers SVG */
  /* --------------------- hemodynamics / BP / HRV --------------------- */
  function drawHemo() {
    clear(hdBox);
    const now = Date.now();
    // Simulated BP from HR
    const sbp = Math.round(110 + (hr - 75) * 0.3 + Math.sin(now / 700) * 4);
    const dbp = Math.round(70 + (hr - 75) * 0.15 + Math.cos(now / 900) * 3);
    const map = Math.round((sbp + 2 * dbp) / 3);
    const hrVar = Math.round(Math.abs(Math.sin(now / 400)) * 8 + 2); // ms SDNN estimate
    const pr = Math.round(60000 / hr);

    const rows = [
      ['SBP (فشار سیستولی)', `${sbp} mmHg`, sbp < 90 ? 'purple' : 'ok'],
      ['DBP (فشار دیاستولی)', `${dbp} mmHg`, dbp > 100 ? 'purple' : 'ok'],
      ['MAP (فشار مویر)', `${map} mmHg`, map < 65 ? 'purple' : 'ok'],
      ['PP (اختلاف فشار)', `${sbp - dbp} mmHg`, (sbp - dbp) > 60 ? 'gold' : 'ok'],
      ['PR (فاصلهٔ نبض)', `${pr} ms`, 'ok'],
      ['HRV (SDNN پرتخیص)', `±${hrVar} ms`, hrVar < 3 ? 'gold' : 'ok'],
      ['CO (قلبی‌الی)', `${Math.round((hr * (sbp - dbp)) / 80)} L/min`, 'ok'],
    ];

    hdBox.append(
      h('div.col', { style: 'gap:5px' },
        rows.map(([a, b, c]) => h('div.thr-row', {},
          h('span.thr-a', {}, a),
          h('span.thr-b', { class: c === 'purple' ? 'purple' : c === 'gold' ? 'gold' : '' }, b)
        ))),
      h('div.small.muted', { style: 'margin-top:8px;line-height:1.6' },
        'برآوردهای فیزیولوژیک بر اساس HR و سناریوی ثابت. SBP < ۹۰ یا MAP < ۶۵ = ناپایداری hemodinamic; HRV پایین = فساد عصبی-قلبی.'));

    // Simple BP gauge
    const gauge = h('canvas', { style: 'width:100%;height:60px;display:block;margin-top:8px' });
    requestAnimationFrame(() => drawBPGauge(gauge, sbp, dbp, map));
    hdBox.append(gauge);
  }

  function drawBPGauge(cv, sbp, dbp, map) {
    const ctx = cv.getContext('2d');
    const w = cv.width = cv.clientWidth;
    const h = cv.height = cv.clientHeight;
    ctx.clearRect(0, 0, w, h);
    // Bar from DBP to SBP
    const minP = 40, maxP = 200;
    const x = (p) => 8 + ((p - minP) / (maxP - minP)) * (w - 16);
    ctx.fillStyle = 'rgba(13,118,140,0.15)';
    ctx.fillRect(x(dbp), h * 0.35, x(sbp) - x(dbp), h * 0.3);
    ctx.fillStyle = 'var(--teal)';
    ctx.fillRect(x(map), h * 0.35, (x(sbp) - x(dbp)) * 0.1, h * 0.3);
    // Ticks
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.font = '9px monospace';
    for (let p = 40; p <= 200; p += 20) {
      const xp = x(p);
      ctx.beginPath();
      ctx.moveTo(xp, h * 0.6);
      ctx.lineTo(xp, h * 0.65);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillText(p, xp - 10, h * 0.75);
    }
    // Labels
    ctx.fillStyle = 'var(--teal-bright)';
    ctx.fillText(`${sbp}/${dbp}`, 8, h * 0.25);
  }

  function draw() {
    const RR = 60000 / hr;
    const cy = cycle(RR);
    const W = 900, H = 430, padL = 80, padR = 16, padT = 18, padB = 30;
    const iw = W - padL - padR;
    const xOf = (ms) => padL + (ms / RR) * iw;

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, style: 'width:100%;height:auto;display:block' });
    svg.setAttribute('class', 'wiggers');

    // phase bands
    const bands = ['#4aa8ff', '#2fe0c2', '#2fe0c2', '#a78bfa', '#ffb347', '#ffb347', '#ff7ac6'];
    PHASES.forEach((p, i) => {
      const m = cy.marks[p.id];
      svg.appendChild(el('rect', {
        x: xOf(m.start), y: 0, width: xOf(m.start + m.dur) - xOf(m.start), height: H,
        fill: bands[i], opacity: i % 2 ? '.045' : '.075',
      }));
      svg.appendChild(el('text', {
        x: xOf(m.start + m.dur / 2), y: 12, 'text-anchor': 'middle', 'font-size': '9.5',
        fill: 'rgba(194,212,232,.55)', 'font-family': 'system-ui',
      }, p.ico));
    });

    // band layout: ECG (0-70), pressures (80-250), volume (260-390)
    const bands2 = [
      { top: 18, h: 58, label: 'ECG II', unit: 'mV' },
      { top: 92, h: 150, label: 'فشار', unit: 'mmHg' },
      { top: 258, h: 120, label: 'حجم بطن چپ', unit: 'mL' },
    ];
    for (const b of bands2) {
      svg.appendChild(el('rect', { x: padL, y: b.top, width: iw, height: b.h, fill: 'rgba(255,255,255,.012)', stroke: 'rgba(255,255,255,.07)' }));
      svg.appendChild(el('text', { x: padL - 8, y: b.top + 12, 'text-anchor': 'end', 'font-size': '10', fill: '#8298b2' }, b.label));
      svg.appendChild(el('text', { x: padL - 8, y: b.top + 26, 'text-anchor': 'end', 'font-size': '8.5', fill: '#5d7590' }, b.unit));
    }

    /* --- ECG trace from the same physiological engine --- */
    const res = renderECG({ rhythm: 'sinus', rate: hr, morph: {}, duration: RR + 400, sampleRate: 500 });
    const beat = res.beats.find((b) => b.qrsOnset != null && b.qrsOnset > 40) || res.beats[0];
    const shift = beat && beat.qrsOnset != null ? beat.qrsOnset - cy.marks.ivc.start : 0;
    const arr = res.leads.II;
    const ecg = [];
    for (let x = 0; x <= iw; x += 1.2) {
      const ms = (x / iw) * RR;
      const i = Math.round(((ms + shift) / 1000) * res.fs);
      const v = arr[Math.max(0, Math.min(arr.length - 1, i))] || 0;
      ecg.push([padL + x, bands2[0].top + bands2[0].h * 0.62 - v * 30]);
    }
    svg.appendChild(el('path', {
      d: ecg.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(''),
      fill: 'none', stroke: '#35f5d0', 'stroke-width': '1.6', 'stroke-linejoin': 'round',
    }));

    /* --- pressure traces --- */
    const pTop = bands2[1].top, pH = bands2[1].h;
    const pOf = (v) => pTop + pH - (Math.min(140, v) / 140) * pH;
    const mk = (fn, color, w = 1.8) => {
      const pts = [];
      for (let x = 0; x <= iw; x += 1.2) {
        const ms = (x / iw) * RR;
        pts.push([padL + x, pOf(fn(ms))]);
      }
      svg.appendChild(el('path', {
        d: pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(''),
        fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linejoin': 'round',
      }));
    };
    mk((ms) => stateAt(ms, cy, hr).ao, '#ff5d6c');
    mk((ms) => stateAt(ms, cy, hr).lv, '#ffb347');
    mk((ms) => stateAt(ms, cy, hr).la * 6, '#4aa8ff', 1.4);

    // pressure gridlines
    for (const p of [0, 40, 80, 120]) {
      svg.appendChild(el('line', { x1: padL, y1: pOf(p), x2: padL + iw, y2: pOf(p), stroke: 'rgba(255,255,255,.06)' }));
      svg.appendChild(el('text', { x: padL - 8, y: pOf(p) + 3, 'text-anchor': 'end', 'font-size': '8.5', fill: '#5d7590' }, p));
    }

    /* --- volume trace --- */
    const vTop = bands2[2].top, vH = bands2[2].h;
    const vOf = (v) => vTop + vH - ((v - 30) / 110) * vH;
    const vpts = [];
    for (let x = 0; x <= iw; x += 1.2) {
      const ms = (x / iw) * RR;
      vpts.push([padL + x, vOf(stateAt(ms, cy, hr).vol)]);
    }
    svg.appendChild(el('path', {
      d: vpts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(''),
      fill: 'none', stroke: '#a78bfa', 'stroke-width': '2',
    }));
    for (const v of [50, 120]) {
      svg.appendChild(el('line', { x1: padL, y1: vOf(v), x2: padL + iw, y2: vOf(v), stroke: 'rgba(255,255,255,.06)' }));
      svg.appendChild(el('text', { x: padL - 8, y: vOf(v) + 3, 'text-anchor': 'end', 'font-size': '8.5', fill: '#5d7590' }, v));
    }

    /* --- valve state bars --- */
    const fb = 392;
    const rowOf = (id, color, label, y) => {
      const m = cy.marks[id];
      svg.appendChild(el('text', { x: padL - 8, y: y + 9, 'text-anchor': 'end', 'font-size': '9', fill: '#8298b2' }, label));
      svg.appendChild(el('rect', { x: padL, y, width: iw, height: 11, rx: 3, fill: 'rgba(255,255,255,.05)' }));
      svg.appendChild(el('rect', { x: xOf(m.start), y, width: xOf(m.start + m.dur) - xOf(m.start), height: 11, rx: 3, fill: color, opacity: '.85' }));
    };
    rowOf('re', '#2fe0c2', 'آئورت', fb);
    rowOf('rede', '#2fe0c2', '', fb + 14);
    rowOf('rf', '#ffb347', 'میترال', fb + 28);
    rowOf('diastasis', '#ffb347', '', fb + 42);
    rowOf('as', '#ffb347', '', fb + 56);

    // playhead + label
    const ph = el('line', { x1: padL, y1: 16, x2: padL, y2: H - 16, stroke: '#fff', 'stroke-width': '1.2', 'stroke-dasharray': '4 3', opacity: '.75' });
    const dot = el('circle', { cx: padL, cy: 0, r: 4, fill: '#fff' });
    svg.append(ph, dot);
    // axis labels
    svg.appendChild(el('text', { x: padL, y: H - 8, 'font-size': '9.5', fill: '#5d7590' }, '۰'));
    svg.appendChild(el('text', { x: padL + iw, y: H - 8, 'text-anchor': 'end', 'font-size': '9.5', fill: '#5d7590' }, `${Math.round(RR)} ms`));
    svg.appendChild(el('text', { x: padL + iw / 2, y: H - 8, 'text-anchor': 'middle', 'font-size': '9.5', fill: '#5d7590' }, 'زمان یک چرخه'));

    clear(waveBox);
    waveBox.appendChild(svg);

    /* phase list */
    clear(phaseBox);
    for (const p of PHASES) {
      const m = cy.marks[p.id];
      phaseBox.appendChild(h('button.path-item', { onclick: () => { t = (m.start + m.dur / 2) / RR; playing = false; tick(); } },
        h('span.path-n', {}, p.ico),
        h('span.path-body', {}, h('span.path-t', {}, p.fa),
          h('span.path-d', {}, `${Math.round(m.dur)} ms · ${p.valves}`))));
    }

    /* schematic */
    clear(schemBox);
    const s = h('div');
    s.innerHTML = schematicSVG({ flow: true });
    schemBox.appendChild(s);

    // update PV loop
    clear(pvBox);
    pvBox.appendChild(pvLoop(cy));
    draw._svg = { svg, ph, dot, cy, padL, iw, pOf, vOf, H };
    tick(true);
  }

  function pvLoop(cy) {
    const W = 360, H = 260, pad = 42;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, style: 'width:100%;height:auto;display:block' });
    const xOf = (v) => pad + ((v - 40) / 95) * (W - pad - 18);
    const yOf = (p) => H - pad - (Math.min(140, p) / 140) * (H - pad - 18);
    svg.appendChild(el('rect', { x: pad, y: 18, width: W - pad - 18, height: H - pad - 18, fill: 'rgba(255,255,255,.015)', stroke: 'rgba(255,255,255,.07)' }));
    svg.appendChild(el('text', { x: W / 2, y: H - 8, 'text-anchor': 'middle', 'font-size': '10', fill: '#8298b2' }, 'حجم بطن چپ (mL)'));
    svg.appendChild(el('text', { x: 12, y: 30, 'font-size': '10', fill: '#8298b2' }, 'فشار'));
    const RR = cy.RR;
    const pts = [];
    for (let ms = 0; ms <= RR; ms += 2) {
      const st = stateAt(ms, cy, hr);
      pts.push([xOf(st.vol), yOf(st.lv)]);
    }
    svg.appendChild(el('path', {
      d: pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + 'Z',
      fill: 'rgba(255,179,71,.07)', stroke: '#ffb347', 'stroke-width': '1.9',
    }));
    const st = stateAt(t * RR, cy, hr);
    svg.appendChild(el('circle', { cx: xOf(st.vol), cy: 0, cy: yOf(st.lv), r: 4.5, fill: '#fff' }));
    return svg;
  }

  /* ------------------------------------------------------------ animation */
  function tick(rebuild) {
    const S = draw._svg;
    if (!S) return;
    const RR = S.cy.RR;
    const x = S.padL + t * S.iw;
    S.ph.setAttribute('x1', x); S.ph.setAttribute('x2', x);
    const st = stateAt(t * RR, S.cy, hr);
    S.dot.setAttribute('cx', x); S.dot.setAttribute('cy', S.pOf(st.lv));

    // phase detection
    let cur = PHASES[0];
    for (const p of PHASES) {
      const m = S.cy.marks[p.id];
      if (t * RR >= m.start && t * RR <= m.start + m.dur) cur = p;
    }
    const mitralOpen = ['rf', 'diastasis', 'as'].includes(cur.id);
    const aorticOpen = ['re', 'rede'].includes(cur.id);
    clear(stateBox);
    stateBox.append(
      h('div.row', { style: 'margin-bottom:10px' },
        h('span.chip.violet', {}, cur.fa),
        h('span.chip' + (aorticOpen ? '.ok' : ''), {}, 'دریچهٔ آئورت: ' + (aorticOpen ? 'باز' : 'بسته')),
        h('span.chip' + (mitralOpen ? '.ok' : ''), {}, 'میترال: ' + (mitralOpen ? 'باز' : 'بسته'))),
      h('dl.kv', {},
        h('dt', {}, 'زمان'), h('dd', {}, faNum(Math.round(t * RR)) + ' ms'),
        h('dt', {}, 'فشار بطن چپ'), h('dd', {}, faNum(Math.round(st.lv)) + ' mmHg'),
        h('dt', {}, 'فشار آئورت'), h('dd', {}, faNum(Math.round(st.ao)) + ' mmHg'),
        h('dt', {}, 'فشار دهلیز چپ'), h('dd', {}, faNum(Math.round(st.la)) + ' mmHg'),
        h('dt', {}, 'حجم بطن چپ'), h('dd', {}, faNum(Math.round(st.vol)) + ' mL'),
        h('dt', {}, 'حجم ضربه‌ای'), h('dd', {}, faNum(70) + ' mL'),
        h('dt', {}, 'کسر جهشی'), h('dd', {}, '۵۸٪')),
      h('div.legend', { style: 'margin-top:10px' },
        h('span', {}, h('i', { style: 'background:#ffb347' }), 'فشار بطن چپ'),
        h('span', {}, h('i', { style: 'background:#ff5d6c' }), 'فشار آئورت'),
        h('span', {}, h('i', { style: 'background:#4aa8ff' }), 'فشار دهلیز چپ (×۶)'),
        h('span', {}, h('i', { style: 'background:#a78bfa' }), 'حجم بطن')),
      h('div.note', { style: 'margin-top:10px' },
        h('h4', {}, 'نکتهٔ کلیدی'),
        h('div.small.muted', {}, 'QRS آغاز انقباض مکانیکی نیست: فشار بطن ~۳۰–۵۰ میلی‌ثانیه پس از شروع QRS بالا می‌رود. ',
          'موج T مصادف با شل شدن بطنی و شروع پرشدن است.')));
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = lastTs ? Math.min(60, ts - lastTs) : 16;
    lastTs = ts;
    if (!playing) return;
    if (!draw._svg) return;
    const cyc = (60000 / hr) / 1000;
    t = (t + (dt / 1000) * speed / cyc) % 1;
    tick();
    // move the PV point without redrawing the loop
    const pv = pvBox.querySelector('circle');
    if (pv) {
      const st = stateAt(t * draw._svg.cy.RR, draw._svg.cy, hr);
      const W = 360, H = 260, pad = 42;
      pv.setAttribute('cx', pad + ((st.vol - 40) / 95) * (W - pad - 18));
      pv.setAttribute('cy', H - pad - (Math.min(140, st.lv) / 140) * (H - pad - 18));
    }
  }

  draw();
  raf = requestAnimationFrame(frame);
  return { destroy() { cancelAnimationFrame(raf); } };
}
