/* ============================================================================
 * views/lab.js — the ECG laboratory.
 *
 * Everything on the paper is computed from the physiological model in
 * js/core/*.  No waveform is ever looked up: changing the axis, the electrodes,
 * the conduction velocity or the rate re-derives every one of the 12 leads.
 * ==========================================================================*/

import { h, clear, icon, panel, slider, segmented, stat, toast, faNum, fmt } from '../ui/kit.js';
import { ECGPaper } from '../ui/paper.js';
import { renderECG, computeAxis, qrsPeaks } from '../core/engine.js';
import { morph as M, REGION_DIR } from '../core/morphology.js';
import { RHYTHMS, RHYTHM_CATEGORIES } from '../core/rhythms.js';
import { defaultElectrodes, LEAD_INFO } from '../core/geometry.js';
import { PATTERNS } from '../data/patterns.js';
import { interpret } from '../core/interpreter.js';
import { hexaxial, bodyMap } from '../ui/vector.js';
import { ladderSVG } from '../ui/ladder.js';
import { printReport } from '../ui/report.js';
import { modal } from '../ui/kit.js';

const KX = 4.15, KY = 6.0, OX = 150, OY = 150;

const STATE = {
  rhythm: 'sinus',
  rate: 68,
  morph: {},
  patternId: 'normal',
  layout: '12',
  speed: 25,
  gain: 10,
  annot: true,
  playing: false,
  timeScale: 0.25,
  cursorMs: 0,
  electrodes: defaultElectrodes(),
  tab: 'rate',
};

export function mount(root, ctx = {}) {
  const NOISE = { baselineWander: 0, muscleNoise: 0, mainsNoise: 0 };
  /* an optional preset handed over by URL ?pattern=... or pattern library */
  try {
    const pid = ctx?.params?.pattern || sessionStorage.getItem('heartecg.preset');
    if (pid) {
      sessionStorage.removeItem('heartecg.preset');
      const p = PATTERNS.find((x) => x.id === pid);
      if (p) {
        STATE.patternId = p.id;
        STATE.rhythm = p.rhythm;
        STATE.rate = p.rate;
        STATE.morph = { ...p.morph };
        STATE.cursorMs = 0;
      }
    }
  } catch { /* ignore */ }

  let res = null;
  let paper = null;
  let overlay = null;
  let raf = 0;
  let rafOn = false;
  let lastTs = 0;
  let dirty = true;
  let hex = null;
  let timers = [];
  let dipScale = 1.2;
  let axisNow = null;

  /* ------------------------------------------------------------- layout */
  const titleRow = h('div.row', { style: 'margin-bottom:14px' },
    h('div', {},
      h('div', { style: 'font-size:20px;font-weight:700' }, 'آزمایشگاه ECG'),
      h('div.small.muted', {}, 'سیگنال از مدل دایپل قلبی تولید می‌شود؛ هر پارامتر فیزیولوژیک، خودِ شکل موج را تغییر می‌دهد.')),
    h('div.spacer'),
    h('span.chip.violet', {}, 'مدل‌محور'),
    h('span.chip.ok', {}, '۱۲ لید'),
    h('span.chip', {}, '۵۰۰ نمونه/ثانیه'));

  const canvasWrap = h('div.ecg-wrap', { style: 'position:relative' });
  const cv = h('canvas');
  overlay = h('canvas', { style: 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none' });
  canvasWrap.append(cv, overlay);

  const toolbar = h('div.ecg-toolbar');
  const ruler = h('div.ivr');           // نوارچهٔ P/PR/QRS/ST/T
  const ladderHost = h('div.lad-wrap'); // نردبان AV
  const statsRow = h('div.grid.g4', { style: 'margin-top:14px' });
  const readout = h('div');       // live projection readout
  const ctrl = h('div.col');      // right column controls
  const interpBox = h('div');

  const paperPanel = h('section.panel', {},
    h('header.panel-head', {}, h('h2', {}, 'نوار الکتروکاردیوگرام'), h('span.sub', {}, h('span', { style: 'direction:ltr;unicode-bidi:isolate' }, '25 mm/s · 10 mm/mV')), h('div.spacer')),
    toolbar,
    ruler,
    h('div.panel-body', { style: 'padding:0' }, canvasWrap),
  );

  const ladderPanel = h('section.panel', {},
    h('header.panel-head', {}, h('h2', {}, 'نردبان AV — سیر تحریک'), h('span.sub', {}, 'دهلیز ← گره AV ← بطن'), h('div.spacer')),
    h('div.panel-body', {},
      ladderHost,
      h('div.small.muted', { style: 'padding:0 4px 6px;line-height:1.9' },
        'خطوط افقی: تحریک دهلیز (A) و بطن (V) · خط مورب: عبور از گره AV · ✕: تحریک مسدودشده · ردیف کم‌رنگ T: رپلاریزاسیون')));

  const sigPanel = panel('فعالیت الکتریکی لحظه‌ای',
    'بردار دوقطبی قلب و تصویر آن روی لیدها',
    h('div', { style: 'display:flex;flex-direction:column;gap:14px;align-items:stretch' },
      h('div', { id: 'hex-slot', style: 'display:flex;justify-content:center' }),
      readout));

  root.append(titleRow, h('div.grid.g-side', {},
    h('div.col', {}, paperPanel, h('div.grid.g2', {}, sigPanel, h('section.panel', {},
      h('header.panel-head', {}, h('h2', {}, 'تفسیر ماشینی (آموزشی)'), h('span.sub', {}, 'بر پایهٔ قواعد بالینی'), h('div.spacer')),
      h('div.panel-body', {}, interpBox))), ladderPanel, statsRow),
    h('aside.col', {}, ctrl)));

  hex = hexaxial({ size: 215 });
  root.querySelector('#hex-slot').appendChild(hex.svg);

  paper = new ECGPaper(cv);

  /* ------------------------------------------------------------- render */
  function rebuild() {
    res = renderECG({
      rhythm: STATE.rhythm, rate: STATE.rate, morph: STATE.morph,
      electrodes: STATE.electrodes, duration: 10600, sampleRate: 500, extraLeads: true,
    });
    let mx = 0.3;
    for (let i = 0; i < res.n; i += 3) mx = Math.max(mx, Math.hypot(res.dipoles.x[i], res.dipoles.y[i]));
    dipScale = mx * 1.02;
    axisNow = computeAxis(res);
    paper.setData(res, { layout: STATE.layout, paperSpeed: STATE.speed, mmPerMv: STATE.gain, lead: 'II' });
    paper.draw({ cursorMs: STATE.cursorMs, calipers: null });
    drawOverlay();
    paintStats();
    paintReadout();
    paintInterp();
    buildLadder(true);
    rulerKey = null;
    buildRuler();
  }

  const schedule = () => {
    dirty = true;
    if (!rafOn) { rafOn = true; raf = requestAnimationFrame(frame); }
  };

  /* -------------------------------------------------------- paper overlay */
  function drawOverlay() {
    const W = paper.W || 0, H = paper.H || 0;
    if (!W) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    overlay.width = W * dpr; overlay.height = H * dpr;
    overlay.style.height = H + 'px';
    const ctx = overlay.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!res) return;
    const t = STATE.cursorMs;

    // playhead across every panel that contains t
    for (const p of paper.panels) {
      if (t < p.start || t > p.start + p.dur) continue;
      const x = p.x + ((t - p.start) / p.dur) * p.w;
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, p.y); ctx.lineTo(x, p.y + p.h); ctx.stroke();
      ctx.setLineDash([]);
      // dot on the trace
      const arr = res.leads[p.lead];
      if (arr) {
        const i = Math.round((t / 1000) * res.fs);
        const v = arr[Math.max(0, Math.min(arr.length - 1, i))];
        const base = p.y + p.h * (p.big ? 0.56 : 0.6);
        const y = base - v * STATE.gain * p.pxmm;
        ctx.fillStyle = '#2fe0c2';
        ctx.beginPath(); ctx.arc(x, y, 3.1, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(47,224,194,.35)';
        ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.stroke();
      }
    }
    syncRuler();
    syncLadder();
  }

  /* --------------------------------------------------------------- stats */
  function beat0() {
    return res.beats.find((b) => b.qrsOnset != null && b.pOnset != null && b.qrsOnset > 500)
      || res.beats.find((b) => b.qrsOnset != null && b.qrsOnset > 500)
      || res.beats[0] || {};
  }
  function rrMedian() {
    const q = res.beats.filter((b) => b.qrsOnset != null);
    const rr = q.slice(1).map((b, i) => b.qrsOnset - q[i].qrsOnset).sort((a, b) => a - b);
    return rr.length ? rr[Math.floor(rr.length / 2)] : null;
  }

  function paintStats() {
    clear(statsRow);
    const b = beat0(), rr = rrMedian();
    const hr = rr ? 60000 / rr : 0;
    const qtc = b.qt && rr ? b.qt / Math.sqrt(rr / 1000) : null;
    const ax = computeAxis(res);
    const mk = (k, v, cls = '') => h('div.stat', {}, h('div.k', {}, k), h('div.v', { class: cls }, v));
    const nf = (x, d = 0) => faNum(Number.isFinite(x) ? x.toFixed(d).replace('.', '٫').replace(/[0-9]/g, (c) => c) : '—');
    statsRow.append(
      mk('ضربان', nf(hr) + ' bpm'),
      mk('PR', b.pr ? nf(b.pr) + ' ms' : '—'),
      mk('QRS', b.qrs ? nf(b.qrs) + ' ms' : '—'),
      mk('QT / QTc', b.qt ? `${nf(b.qt)} / ${nf(qtc)}` : '—'),
    );
    const axTxt = ax ? `${nf(ax.angle)}° · ${ax.cat.fa}` : '—';
    statsRow.append(mk('محور', axTxt), mk('مدت P', b.pOnset != null ? nf(b.pEnd - b.pOnset) + ' ms' : '—'),
      mk('دامنهٔ R در II', pk('II')), mk('RR', rr ? nf(rr) + ' ms' : '—'));
  }
  function pk(lead) {
    const p = qrsPeaks(res)[lead];
    return `${fmt(p.max, 2).replace('.', '٫')} mV`;
  }

  /* ------------------------------------------------------------ readout */
  const LIMBS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF'];
  const readoutRefs = [];
  function buildReadout() {
    clear(readout);
    readout.append(h('div.small.muted', { style: 'margin-bottom:8px' },
      'پتانسیل لحظه‌ای هر لید = تصویر بردار قلب روی محور آن لید'));
    const bars = h('div.col', { style: 'gap:6px' });
    for (const l of LIMBS) {
      const val = h('span.mono.small', { style: 'width:62px;text-align:left;color:var(--ink)' }, '0.00');
      const fill = h('div', { style: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: '0%', background: 'var(--accent)', borderRadius: '4px' } });
      bars.appendChild(h('div.row', { style: 'gap:8px' },
        h('span.mono.small', { style: 'width:34px;color:var(--muted)' }, l),
        h('div', { style: 'flex:1;height:8px;border-radius:4px;background:rgba(255,255,255,.07);position:relative;overflow:hidden' }, fill),
        val));
      readoutRefs.push({ lead: l, val, fill });
    }
    readout.append(bars, h('div.small.muted', { style: 'margin-top:10px' },
      'وقتی بردار به سمت یک لید می‌چرخد آن لید موج مثبت می‌نویسد؛ هرچه بردار عمودتر باشد دامنه کمتر است.'));
  }
  function paintReadout() {
    if (!readoutRefs.length) buildReadout();
    const i = Math.max(0, Math.min(res.n - 1, Math.round((STATE.cursorMs / 1000) * res.fs)));
    for (const r of readoutRefs) {
      const v = res.leads[r.lead][i];
      const mag = Math.min(1, Math.abs(v) / 1.8);
      r.val.textContent = v.toFixed(2);
      r.fill.style.left = v >= 0 ? '50%' : `${50 - mag * 50}%`;
      r.fill.style.width = `${mag * 50}%`;
      r.fill.style.background = v >= 0 ? 'var(--accent)' : 'var(--ox)';
    }
  }

  /* --------------------------------------------------------- interpreter */
  function paintInterp() {
    clear(interpBox);
    const r = interpret(res, { rhythm: STATE.rhythm, morph: { ...M(STATE.morph) } });
    const sevCls = { normal: 'ok', warn: 'warn', crit: 'bad', info: 'violet' };
    for (const f of r.findings) {
      interpBox.appendChild(h('div.row', { style: 'align-items:flex-start;gap:10px;padding:7px 0;border-bottom:1px solid var(--line)' },
        h('span.chip.' + (sevCls[f.severity] || ''), { style: 'flex:0 0 auto' }, f.group),
        h('div', { style: 'flex:1;min-width:0' },
          h('div', { style: 'font-weight:600;font-size:13px' }, f.label),
          h('div.small.muted', {}, f.detail)),
        f.evidence ? h('span.small.mono.muted', {}, f.evidence) : null));
    }
    interpBox.appendChild(h('div.small.muted', { style: 'margin-top:10px' },
      'این تفسیر خودکار فقط برای تمرین است؛ در عمل باید با شرایط بالینی و نوارهای قبلی مقایسه شود.'));
  }

  /* ------------------------------------------------------- ruler + ladder */
  let rulerKey = null;
  let rulerSegs = [];
  function nearestConductedBeat(t) {
    const q = res.beats.filter((b) => b.qrsOnset != null);
    if (!q.length) return null;
    let pick = q[0];
    for (const b of q) if (b.qrsOnset <= t) pick = b;
    return pick;
  }
  function buildRuler() {
    clear(ruler); rulerSegs = [];
    const b = nearestConductedBeat(STATE.cursorMs);
    if (!b) return;
    if (rulerKey === b.qrsOnset) return;
    rulerKey = b.qrsOnset;
    const m = b.morph || {};
    const qrs = m.qrs ?? 92, qt = m.qt ?? 400, pDur = m.pDur ?? 96;
    const segs = [];
    if (b.pOnset != null) {
      segs.push(['P', b.pOnset, b.pEnd ?? b.pOnset + pDur, '#4ea8ff']);
      segs.push(['PR', b.pEnd ?? b.pOnset + pDur, b.qrsOnset, '#ffc85a']);
    }
    segs.push(['QRS', b.qrsOnset, b.qrsOnset + qrs, '#22d3a6']);
    segs.push(['ST', b.qrsOnset + qrs, b.tOn ?? b.qrsOnset + qrs + 100, 'rgba(255,255,255,.42)']);
    segs.push(['T', b.tOn ?? b.qrsOnset + qrs + 100, b.tEnd ?? b.qrsOnset + qt, '#a78bfa']);
    const prInt = b.pOnset != null ? Math.round(b.qrsOnset - b.pOnset) : null;
    const qtInt = Math.round((b.tEnd ?? b.qrsOnset + qt) - b.qrsOnset);
    const total = prInt != null ? `PR ${faNum(prInt)} · QT ${faNum(qtInt)}` : `QT ${faNum(qtInt)} ms`;
    for (const [name, a, z, col] of segs) {
      const dur = Math.max(1, Math.round(z - a));
      const el = h('div.ivr-seg', {
        style: `flex:${dur} 1 0;--c:${col}`,
        title: `${name === 'PR' ? 'قطعهٔ PR (پایان P تا شروع QRS)' : name === 'ST' ? 'قطعهٔ ST (پایان QRS تا شروع T)' : name} · ${faNum(dur)} ms`,
        onclick: () => {
          STATE.cursorMs = (a + z) / 2;
          paper.draw({ cursorMs: null }); drawOverlay(); paintReadout(); updateVec();
        },
      },
        h('span.ivr-t', {}, name),
        h('span.ivr-v', {}, faNum(dur)));
      el.dataset.a = a; el.dataset.z = z;
      rulerSegs.push({ el, a, z });
      ruler.appendChild(el);
    }
    ruler.insertBefore(h('div.ivr-total', { title: 'فواصل بالینی' }, total), ruler.firstChild);
  }
  function syncRuler() {
    if (!rulerSegs.length) return;
    const t = STATE.cursorMs;
    for (const s of rulerSegs) s.el.classList.toggle('on', t >= s.a && t < s.z);
  }
  let ladKey = null;
  function pickWindowBeat(t) {
    const src = res.schedule.beats.filter((b) => (b.pOnset != null || b.qrsOnset != null));
    if (!src.length) return null;
    let pick = src[0];
    for (const b of src) { const k = b.pOnset ?? b.qrsOnset; if (k <= t) pick = b; }
    return pick;
  }
  function buildLadder(force) {
    const rh = STATE.rhythm;
    const b = pickWindowBeat(STATE.cursorMs);
    const key = (rh === 'vf' || rh === 'asystole') ? 'none' : (b ? (b.pOnset ?? b.qrsOnset).toFixed(0) : 'none');
    if (!force && ladKey === key) return;
    ladKey = key;
    clear(ladderHost);
    if (key === 'none') {
      ladderHost.appendChild(h('div.small.muted', { style: 'padding:14px' }, 'برای این ریتم فعالیت دهلیزی-بطنی منظمی وجود ندارد.'));
      return;
    }
    const rr = rrMedian() || 900;
    const win = Math.max(1200, Math.min(3000, rr * 1.9 + 200));
    const t0 = Math.max(0, (b.pOnset ?? b.qrsOnset) - 280), t1 = t0 + win;
    const lad = ladderSVG({
      beats: res.schedule.beats, t0, t1, width: 660,
      rhythm: rh, dissociated: rh === 'avb3', faNum, cursorMs: STATE.cursorMs,
    });
    ladderHost.innerHTML = lad.svg;
    ladderHost._xAt = lad.xAt;
  }

  function syncLadder() {
    buildLadder(false);
    const svg = ladderHost.querySelector('svg');
    if (!svg || !ladderHost._xAt) return;
    const t = STATE.cursorMs;
    const x = ladderHost._xAt(t);
    let line = svg.querySelector('#lad-cursor');
    const label = svg.querySelector('#lad-label');
    if (!line) {
      line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('id', 'lad-cursor');
      line.setAttribute('stroke', '#ff9f1c');
      line.setAttribute('stroke-width', '1.2');
      line.setAttribute('stroke-dasharray', '4 3');
      line.setAttribute('y1', '18'); line.setAttribute('y2', '184');
      svg.appendChild(line);
    }
    line.setAttribute('x1', x); line.setAttribute('x2', x);
    if (label) { label.setAttribute('x', x); label.textContent = faNum(Math.round(t)) + ' ms'; }
  }

  /* ----------------------------------------------------------- animation */
  function frame(ts) {
    if (!dirty && !STATE.playing) { rafOn = false; return; }
    raf = requestAnimationFrame(frame);
    if (dirty) { dirty = false; rebuild(); lastTs = ts; return; }
    const dt = lastTs ? Math.min(80, ts - lastTs) : 16;
    lastTs = ts;
    const pageDur = 10600;
    STATE.cursorMs = (STATE.cursorMs + dt * STATE.timeScale) % pageDur;
    drawOverlay();
    paintReadout();
    updateVec();
  }

  function updateVec() {
    const i = Math.max(0, Math.min(res.n - 1, Math.round((STATE.cursorMs / 1000) * res.fs)));
    const d = res.dipoles;
    hex.update({
      vec: [d.x[i] / dipScale, d.y[i] / dipScale],
      mean: axisNow ? { angle: axisNow.angle, mag: 0.8 } : null,
    });
  }

  rafOn = true;
  raf = requestAnimationFrame(frame);

  /* ------------------------------------------------------------ toolbar */
  function buildToolbar() {
    clear(toolbar);
    const playBtn = h('button.btn.sm.primary', {
      onclick: () => { STATE.playing = !STATE.playing; lastTs = 0; schedule(); buildToolbar(); },
    }, h('span', { html: icon(STATE.playing ? 'pause' : 'play', 14) }), STATE.playing ? 'توقف' : 'پخش');
    toolbar.append(
      playBtn,
      h('button.btn.sm', { onclick: () => { STATE.cursorMs = Math.max(0, STATE.cursorMs - 40); dirty = true; } }, '◀ ۴۰ms'),
      h('button.btn.sm', { onclick: () => { STATE.cursorMs = (STATE.cursorMs + 40) % 10600; dirty = true; } }, '۴۰ms ▶'),
      segmented([
        { value: '0.1', label: '۰٫۱×' }, { value: '0.25', label: '۰٫۲۵×' }, { value: '1', label: '۱×' },
      ], String(STATE.timeScale), (v) => { STATE.timeScale = +v; buildToolbar(); }, 'tiny'),
      h('div.spacer'),
      segmented([
        { value: '12', label: '۱۲ لید' }, { value: 'post', label: 'خلفی/راست' },
        { value: 'rhythm3', label: '۳ لید' }, { value: 'single', label: 'تک لید' },
      ], STATE.layout, (v) => { STATE.layout = v; dirty = true; paintInterp(); }, 'tiny'),
      segmented([{ value: '25', label: '۲۵mm/s' }, { value: '50', label: '۵۰mm/s' }], String(STATE.speed), (v) => { STATE.speed = +v; dirty = true; }, 'tiny'),
      segmented([{ value: '10', label: '۱۰mm/mV' }, { value: '5', label: '۵mm/mV' }, { value: '20', label: '۲۰mm/mV' }], String(STATE.gain), (v) => { STATE.gain = +v; dirty = true; }, 'tiny'),
      h('button.btn.sm.ghost', { onclick: exportPNG }, 'دانلود تصویر'),
      h('button.btn.sm', { onclick: reportDialog }, 'گزارش چاپی (PDF)'),
    );
  }

  function reportDialog() {
    const f = {};
    const field = (key, label, ph) => {
      const inp = h('input', { placeholder: ph || '', style: 'width:100%' });
      f[key] = inp;
      return h('label.col', { style: 'gap:5px' }, h('span.small.muted', {}, label), inp);
    };
    const sel = h('select', { style: 'width:100%' },
      ['زن', 'مرد'].map((x) => h('option', { value: x }, x)));
    const body = h('div.col', { style: 'gap:10px;min-width:min(520px,80vw)' },
      h('div', { style: 'font-size:15px;font-weight:700' }, 'اطلاعات گزارش'),
      h('div.small.muted', {}, 'این فیلدها فقط روی برگهٔ چاپی نوشته می‌شوند و جایی ذخیره نمی‌شوند.'),
      h('div.grid.g2', { style: 'gap:10px' },
        field('patient', 'نام بیمار', 'مثلاً: سارا محمدی'),
        field('age', 'سن', 'مثلاً: ۵۴'),
        h('label.col', { style: 'gap:5px' }, h('span.small.muted', {}, 'جنس'), sel),
        field('id', 'کد پرونده', 'مثلاً: ۱۴۰۴-۰۳۲'),
        field('indication', 'اندیکاسیون', 'مثلاً: درد قفسهٔ سینه')),
      h('div.note.ok', { style: 'margin-top:4px' },
        h('h4', {}, 'خروجی'),
        h('div.small.muted', {}, 'پنجرهٔ چاپ باز می‌شود؛ با انتخاب «ذخیره به PDF» می‌توانید فایل A4 بگیرید.')));
    const back = modal(body);
    const gen = h('button.btn.primary', { style: 'margin-inline-start:8px' }, 'ساخت گزارش و چاپ');
    gen.onclick = () => {
      back.remove();
      const pat = STATE.patternId ? PATTERNS.find((x) => x.id === STATE.patternId) : null;
      printReport({
        res,
        meta: {
          patient: f.patient.value.trim(), age: f.age.value.trim(), sex: sel.value,
          id: f.id.value.trim(), indication: f.indication.value.trim(),
        },
        rhythmFa: RHYTHMS[STATE.rhythm]?.fa || '',
        patternFa: pat ? pat.fa : '',
      });
      toast('گزارش ساخته شد — پنجرهٔ چاپ باز می‌شود');
    };
    back.querySelector('.modal .panel-body').appendChild(gen);
  }

  function exportPNG() {
    paper.draw({ cursorMs: null });
    const a = h('a', { href: cv.toDataURL('image/png'), download: `ecg-${STATE.patternId || STATE.rhythm}.png` });
    document.body.appendChild(a); a.click(); a.remove();
    toast('نوار به‌صورت PNG ذخیره شد');
  }

  /* ----------------------------------------------------------- controls */
  function buildControls() {
    clear(ctrl);
    const tabs = h('div.tabs', { style: 'margin-bottom:0' });
    const TABS = [
      { id: 'rate', fa: 'ریتم و ضربان' },
      { id: 'wave', fa: 'پارامترهای موج' },
      { id: 'elec', fa: 'الکترودها' },
      { id: 'artifact', fa: 'نویز و آرتیفاکت' },
      { id: 'presets', fa: 'الگوهای آماده' },
    ];
    for (const t of TABS) {
      tabs.appendChild(h('button', {
        class: STATE.tab === t.id ? 'on' : '',
        onclick: () => { STATE.tab = t.id; buildControls(); },
      }, t.fa));
    }
    ctrl.appendChild(tabs);

    if (STATE.tab === 'rate') {
      const sel = h('select', { onchange: (e) => { STATE.rhythm = e.target.value; dirty = true; } });
      for (const cat of RHYTHM_CATEGORIES) {
        const og = h('optgroup', { label: cat });
        for (const [id, r] of Object.entries(RHYTHMS)) {
          if (r.cat !== cat) continue;
          og.appendChild(h('option', { value: id, selected: STATE.rhythm === id }, r.fa));
        }
        sel.appendChild(og);
      }
      ctrl.appendChild(panel('ریتم', 'کانال تولید ضربان',
        h('div.col', {},
          sel,
          slider({ label: 'ضربان قلب', min: 30, max: 200, step: 1, value: STATE.rate, unit: 'bpm', onInput: (v) => { STATE.rate = v; schedule(); } }),
          h('div.small.muted', {}, 'تغییر فرکانس، فاصلهٔ RR و به‌طور فیزیولوژیک QT را تغییر می‌دهد (QT ∝ √RR).'))))
      ;
    }

    if (STATE.tab === 'wave') {
      const m = () => STATE.morph;
      const set = (k, v) => { STATE.morph = { ...STATE.morph, [k]: v }; schedule(); };
      const wrap = h('div.col', { style: 'gap:2px' });
      wrap.append(
        h('div.note', {}, h('h4', {}, 'مسیر هدایت'), h('div.small.muted', {}, 'طول فواصل و سرعت هدایت داخل بطنی')),
        slider({ label: 'مدت P', min: 50, max: 160, step: 2, value: M(m()).pDur, unit: 'ms', onInput: (v) => set('pDur', v) }),
        slider({ label: 'فاصلهٔ PR', min: 80, max: 400, step: 2, value: M(m()).pr, unit: 'ms', onInput: (v) => set('pr', v) }),
        slider({ label: 'مدت QRS', min: 60, max: 200, step: 2, value: M(m()).qrs, unit: 'ms', onInput: (v) => set('qrs', v) }),
        slider({ label: 'فاصلهٔ QT', min: 260, max: 560, step: 4, value: M(m()).qt, unit: 'ms', onInput: (v) => set('qt', v) }),
        slider({ label: 'محور الکتریکی', min: -120, max: 180, step: 1, value: M(m()).axis, unit: '°', onInput: (v) => set('axis', v) }),
        slider({ label: 'تأخیر بطن چپ', min: 0, max: 80, step: 1, value: M(m()).lvDelay, unit: 'ms', onInput: (v) => set('lvDelay', v) }),
        slider({ label: 'تأخیر بطن راست', min: 0, max: 80, step: 1, value: M(m()).rvDelay, unit: 'ms', onInput: (v) => set('rvDelay', v) }),
        h('div.note', { style: 'margin-top:8px' }, h('h4', {}, 'دامنهٔ منابع'), h('div.small.muted', {}, 'قدرت هر جبههٔ دپلاریزاسیون/رپلاریزاسیون')),
        slider({ label: 'P (دهلیزی)', min: 0, max: 2.5, step: 0.05, value: M(m()).pAmp, onInput: (v) => set('pAmp', v) }),
        slider({ label: 'سپتوم', min: 0, max: 2.5, step: 0.05, value: M(m()).sepAmp, onInput: (v) => set('sepAmp', v) }),
        slider({ label: 'بطن راست', min: 0, max: 3, step: 0.05, value: M(m()).rvAmp, onInput: (v) => set('rvAmp', v) }),
        slider({ label: 'بطن چپ', min: 0, max: 3, step: 0.05, value: M(m()).lvAmp, onInput: (v) => set('lvAmp', v) }),
        slider({ label: 'T (رپلاریزاسیون)', min: 0, max: 2.5, step: 0.05, value: M(m()).tAmp, onInput: (v) => set('tAmp', v) }),
        slider({ label: 'پهنا‌ی T', min: 0.6, max: 1.6, step: 0.05, value: M(m()).tSigma, onInput: (v) => set('tSigma', v) }),
        slider({ label: 'معکوس‌شدن T', min: 0, max: 1, step: 0.1, value: M(m()).tInvert, onInput: (v) => set('tInvert', v) }),
        h('div.note', { style: 'margin-top:8px' }, h('h4', {}, 'آسیب و انفارکتوس'), h('div.small.muted', {}, 'جریان آسیب و موج Q')),
        slider({ label: 'ST (جریان آسیب)', min: -0.4, max: 0.6, step: 0.02, value: M(m()).stAmp, unit: 'mV', onInput: (v) => set('stAmp', v) }),
        regionSelect('stRegion', m(), set),
        slider({ label: 'موج Q', min: 0, max: 1.2, step: 0.02, value: M(m()).qAmp, onInput: (v) => set('qAmp', v) }),
        regionSelect('qRegion', m(), set),
        slider({ label: 'موج دلتا (WPW)', min: 0, max: 1, step: 0.05, value: M(m()).deltaAmp, onInput: (v) => set('deltaAmp', v) }),
        slider({ label: 'موج U', min: 0, max: 0.6, step: 0.02, value: M(m()).uAmp, onInput: (v) => set('uAmp', v) }),
      );
      ctrl.appendChild(panel('پارامترهای فیزیولوژیک', 'مدل دایپل', wrap));
    }

    if (STATE.tab === 'elec') {
      ctrl.appendChild(panel('الکترودها', 'جابه‌جایی، سیگنال را تغییر می‌دهد', electrodeEditor()));
    }

    if (STATE.tab === 'artifact') {
      const wrap = h('div.col', { style: 'gap:2px' });
      wrap.append(
        h('div.note', {}, h('h4', {}, 'تولید نویز و آرتیفاکت'), h('div.small.muted', {}, 'نویز را اضافه کنید تا سناریوهای واقعیِ تفسیر را تمرین کنید. مقادیر بالا، سیگنال را مخدوش می‌کنند.')),
        slider({ label: 'تپ‌تند baseline wander', min: 0, max: 0.5, step: 0.01, value: NOISE.baselineWander, unit: 'mV', onInput: (v) => { NOISE.baselineWander = v; schedule(); } }),
        slider({ label: 'نویز عضلانی (muscle)', min: 0, max: 0.05, step: 0.002, value: NOISE.muscleNoise, unit: 'mV', onInput: (v) => { NOISE.muscleNoise = v; schedule(); } }),
        slider({ label: 'نویز برق (mains 50Hz)', min: 0, max: 0.05, step: 0.002, value: NOISE.mainsNoise, unit: 'mV', onInput: (v) => { NOISE.mainsNoise = v; schedule(); } }),
        h('div.row', { style: 'margin-top:12px;gap:8px' },
          h('button.btn.sm.primary', { onclick: () => { NOISE.baselineWander = 0; NOISE.muscleNoise = 0; NOISE.mainsNoise = 0; schedule(); buildControls(); } }, 'پاک کردن نویز'),
          h('button.btn.sm.ghost', { onclick: () => { NOISE.baselineWander = 0.2; NOISE.muscleNoise = 0.02; NOISE.mainsNoise = 0.01; schedule(); buildControls(); } }, 'مثال ملایم'),
          h('button.btn.sm.ghost', { onclick: () => { NOISE.baselineWander = 0.4; NOISE.muscleNoise = 0.04; NOISE.mainsNoise = 0.03; schedule(); buildControls(); } }, 'مثال شدید')
        ),
        h('div.note.warn', { style: 'margin-top:12px' }, h('h4', {}, 'چرا این مهم است؟'), h('div.small.muted', {}, 'در بالین واقعی، نویز و آرتیفاکت حضور دارند. تمرین با سیگنال تمیز، شما را برای تفسیر نوارهای واقعی آماده نمی‌کند. این پانل،سیگنال واقع‌گرایانه‌ای می‌سازد.')),
      );
      ctrl.appendChild(panel('نویز و آرتیفاکت', 'سیگنال‌های واقعی نامنظم هستند', wrap));
    }

    if (STATE.tab === 'presets') {
      const box = h('div.col', { style: 'gap:6px' });
      for (const p of PATTERNS) {
        box.appendChild(h('button.btn.sm', {
          style: 'justify-content:flex-start;text-align:right',
          class: STATE.patternId === p.id ? 'primary' : 'ghost',
          onclick: () => {
            STATE.patternId = p.id;
            STATE.rhythm = p.rhythm;
            STATE.rate = p.rate;
            STATE.morph = { ...p.morph };
            STATE.electrodes = defaultElectrodes();
            STATE.cursorMs = 0;
            buildControls();
            toast(p.fa, 1600);
            schedule();
          },
        }, p.fa));
      }
      ctrl.appendChild(panel('الگوهای آماده', 'گاه‌به‌گاه کارت‌ها را جایگزین کنید', box));
    }
  }

  function regionSelect(key, m, set) {
    const sel = h('select', { onchange: (e) => set(key, e.target.value) });
    for (const [id, r] of Object.entries(REGION_DIR)) {
      sel.appendChild(h('option', { value: id, selected: m[key] === id }, r.fa));
    }
    return h('div.row', { style: 'gap:8px' },
      h('span.small.muted', { style: 'flex:0 0 92px' }, key === 'stRegion' ? 'ناحیهٔ ST' : 'ناحیهٔ Q'),
      h('div', { style: 'flex:1' }, sel));
  }

  /* ------------------------------------------------------ electrode editor */
  function electrodeEditor() {
    const wrap = h('div.col');
    const api = bodyMapApi();
    wrap.appendChild(api.svg);
    wrap.appendChild(h('div.small.muted', {}, 'الکترودهای اندامی و سینه‌ای را بکشید؛ هر جابه‌جایی محور آن لید و در نتیجه شکل موج را تغییر می‌دهد.'));
    wrap.appendChild(h('div.row', {},
      h('button.btn.sm.ghost', {
        onclick: () => { STATE.electrodes = defaultElectrodes(); api.refresh(); schedule(); },
      }, 'بازنشانی جای استاندارد'),
      h('button.btn.sm.ghost', {
        onclick: () => {
          // classic teaching demo: swap the two arm leads
          const e = STATE.electrodes;
          const t = e.RA.pos; e.RA.pos = e.LA.pos; e.LA.pos = t;
          api.refresh(); schedule(); toast('لیدهای بازو جابه‌جا شدند — تمام لیدهای اندامی معکوس می‌شوند');
        },
      }, 'جابه‌جایی بازو راست/چپ')));
    return wrap;
  }

  function toScreen(pos) { return [OX + pos[0] * KX, OY + pos[1] * KY]; }
  function bodyMapApi() {
    const nodes = {};
    for (const [id, e] of Object.entries(STATE.electrodes)) {
      const [sx, sy] = toScreen(e.pos);
      nodes[id] = { ...e, sx, sy };
    }
    const api = bodyMap({ electrodes: nodes, size: 300 });
    api.draggable((id, sx, sy) => {
      STATE.electrodes[id].pos = [(sx - OX) / KX, (sy - OY) / KY, STATE.electrodes[id].pos[2]];
      schedule();
    });
    api.refresh = () => {
      for (const [id, e] of Object.entries(STATE.electrodes)) {
        const [sx, sy] = toScreen(e.pos);
        api.move(id, sx, sy);
      }
    };
    return api;
  }

  /* ------------------------------------------------------------------ go */
  buildToolbar();
  buildControls();
  rebuild();
  /* تغییر اندازه فقط با ResizeObserver پوشش داده می‌شود (شنوندهٔ window حذف شد؛ نشت می‌کرد) */
  const resizeObs = new ResizeObserver(() => { if (!STATE.playing) { paper.draw({ cursorMs: null }); drawOverlay(); } });
  resizeObs.observe(canvasWrap);

  // click / drag on the paper moves the playhead
  let scrubbing = false;
  let scrubRaf = 0, scrubT = null;
  const applyCursor = (t) => { STATE.cursorMs = t; paper.draw({ cursorMs: null }); drawOverlay(); paintReadout(); updateVec(); };
  cv.addEventListener('pointerdown', (e) => {
    scrubbing = true;
    try { cv.setPointerCapture(e.pointerId); } catch { /* مرورگر قدیمی */ }
    const hit = paper.hitTest(e);
    if (hit) applyCursor(hit.t);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!scrubbing) return;
    const hit = paper.hitTest(e);
    if (!hit) return;
    scrubT = hit.t;
    if (scrubRaf) return;
    scrubRaf = requestAnimationFrame(() => {
      scrubRaf = 0;
      if (scrubT != null) { applyCursor(scrubT); scrubT = null; }
    });
  });
  const onPointerUp = () => { scrubbing = false; };
  window.addEventListener('pointerup', onPointerUp);

  return {
    destroy() {
      cancelAnimationFrame(raf);
      rafOn = false;
      cancelAnimationFrame(scrubRaf);
      timers.forEach(clearTimeout);
      resizeObs.disconnect();
      paper.destroy();
      window.removeEventListener('pointerup', onPointerUp);
    },
  };
}
