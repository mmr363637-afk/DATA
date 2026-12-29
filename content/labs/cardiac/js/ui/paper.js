/* ============================================================================
 * paper.js — standard ECG paper renderer (canvas, 2D).
 *
 * The paper is drawn to scale: 1 mm = 0.04 s at 25 mm/s and 1 mm = 0.1 mV at
 * 10 mm/mV, so the small/large box counts a student sees are the real ones.
 * Time always runs left → right (international standard), even in the RTL UI.
 * ==========================================================================*/

const MM_PER_COLUMN = 62.5;   // 2.5 s at 25 mm/s
const GUTTER = 46;            // px reserved for lead labels + calibration pulse

export const LAYOUT_12 = [
  ['I', 'aVR', 'V1', 'V4'],
  ['II', 'aVL', 'V2', 'V5'],
  ['III', 'aVF', 'V3', 'V6'],
];

/** Milliseconds of recording needed to fill one page of a given layout. */
export function pageDurationMs(layout, paperSpeed) {
  const cols = layout === '12' ? 4 : 1;
  const mm = cols * MM_PER_COLUMN;
  return (mm / paperSpeed) * 1000;
}

export class ECGPaper {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.res = null;
    this.layout = '12';
    this.paperSpeed = 25;
    this.mmPerMv = 10;
    this.leadsOverride = null;   // for 'single' layout
    this.theme = 'dark';         // 'dark' (نمایش) یا 'light' (چاپ)
    this.panels = [];
    this.onPick = null;
    this._ro = new ResizeObserver(() => this.draw(this._state || {}));
    this._ro.observe(canvas.parentElement || canvas);
  }

  destroy() { this._ro.disconnect(); }

  /** پالت چاپ: کاغذ سفید با شبکهٔ قرمز و نوار تیره (استاندارد ECG چاپی) */
  get pal() {
    return this.theme === 'light'
      ? { bg: '#fffdf7', minor: 'rgba(214,60,60,.16)', major: 'rgba(214,60,60,.34)',
          frame: 'rgba(90,40,40,.14)', ink: '#1b2430', ink2: '#6b7787',
          trace: ['#b3202c', '#c62a34', '#b3202c'], rhythm: '#b3202c', grid: 'rgba(90,40,40,.22)' }
      : { bg: null, minor: 'rgba(255,255,255,0.05)', major: 'rgba(255,255,255,0.115)',
          frame: 'rgba(255,255,255,0.07)', ink: 'rgba(233,242,255,.92)', ink2: 'rgba(130,152,178,.9)',
          trace: ['#2fe0c2', '#46f3d6', '#2fe0c2'], rhythm: 'rgba(47,224,194,.95)', grid: 'rgba(255,255,255,0.07)' };
  }

  setData(res, { layout = this.layout, paperSpeed = this.paperSpeed, mmPerMv = this.mmPerMv, lead = null } = {}) {
    this.res = res;
    this.layout = layout;
    this.paperSpeed = paperSpeed;
    this.mmPerMv = mmPerMv;
    this.leadsOverride = lead;
    return this;
  }

  /* ---------------------------------------------------------------- layout */
  _buildPanels(W, H) {
    const panels = [];
    const innerW = W - GUTTER - 10;
    const cols = this.layout === '12' ? 4 : 1;
    const pxmm = innerW / (cols * MM_PER_COLUMN);
    let rows;
    if (this.layout === '12') {
      rows = 4;
      const colW = innerW / 4;
      const rowH = (H - 8) / rows;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          panels.push({
            lead: LAYOUT_12[r][c], row: r, col: c,
            x: GUTTER + c * colW, y: 4 + r * rowH, w: colW, h: rowH,
            start: (c * MM_PER_COLUMN / this.paperSpeed) * 1000,
            dur: (MM_PER_COLUMN / this.paperSpeed) * 1000,
            showLabel: true, big: false,
          });
        }
      }
      // continuous rhythm strip across the bottom
      panels.push({
        lead: 'II', row: 3, col: 0, rhythm: true,
        x: GUTTER, y: 4 + 3 * rowH, w: innerW, h: rowH,
        start: 0, dur: (4 * MM_PER_COLUMN / this.paperSpeed) * 1000,
        showLabel: true, big: false,
      });
    } else if (this.layout === 'post') {
      /* لیدهای خلفی و سمت راست: دو ردیف سه‌ستونه + نوار ریتم */
      rows = 3;
      const colW = innerW / 3;
      const rowH = (H - 8) / rows;
      const POST = [['V7', 'V8', 'V9'], ['V3R', 'V4R', 'V5R']];
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          panels.push({
            lead: POST[r][c], row: r, col: c,
            x: GUTTER + c * colW, y: 4 + r * rowH, w: colW, h: rowH,
            start: (c * MM_PER_COLUMN / this.paperSpeed) * 1000,
            dur: (MM_PER_COLUMN / this.paperSpeed) * 1000,
            showLabel: true, big: false,
          });
        }
      }
      panels.push({
        lead: 'II', row: 2, col: 0, rhythm: true,
        x: GUTTER, y: 4 + 2 * rowH, w: innerW, h: rowH,
        start: 0, dur: (3 * MM_PER_COLUMN / this.paperSpeed) * 1000,
        showLabel: true, big: false,
      });
    } else if (this.layout === 'rhythm3') {
      rows = 3;
      const rowH = (H - 8) / rows;
      ['II', 'V1', 'V5'].forEach((ld, r) => panels.push({
        lead: ld, row: r, x: GUTTER, y: 4 + r * rowH, w: innerW, h: rowH,
        start: 0, dur: (4 * MM_PER_COLUMN / this.paperSpeed) * 1000, showLabel: true,
      }));
    } else { // single
      rows = 1;
      panels.push({
        lead: this.leadsOverride || 'II', row: 0, x: GUTTER, y: 6, w: innerW, h: H - 12,
        start: 0, dur: (4 * MM_PER_COLUMN / this.paperSpeed) * 1000, showLabel: true, big: true,
      });
    }
    for (const p of panels) {
      p.pxmm = p.w / (p.dur / 1000 * this.paperSpeed);
      p.mmW = p.w / p.pxmm;
    }
    this.panels = panels;
    this.pxmm = pxmm;
    return panels;
  }

  /* ---------------------------------------------------------------- drawing */
  draw(state = {}) {
    const cv = this.cv;
    const parent = cv.parentElement;
    const W = Math.max(320, Math.floor(parent ? parent.clientWidth : cv.width));
    const H = Math.floor(this.layout === '12' ? Math.min(460, Math.max(300, W * 0.34))
      : this.layout === 'rhythm3' ? Math.min(340, Math.max(240, W * 0.24))
        : Math.min(230, Math.max(160, W * 0.16)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.height = H + 'px';
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._state = state;
    this.W = W; this.H = H;

    const panels = this._buildPanels(W, H);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = this.pal.bg || getComputedStyle(document.documentElement).getPropertyValue('--paper-bg') || '#0b1219';
    ctx.fillRect(0, 0, W, H);

    if (!this.res) { this._drawEmpty(ctx, W, H); return; }

    for (const p of panels) this._drawPanel(ctx, p, state);
    this._drawGutter(ctx, panels);
    if (state.cursorMs != null) this._drawCursor(ctx, panels, state);
    if (state.calipers && state.calipers.length === 2) this._drawCalipers(ctx, panels, state);
    if (state.selection) this._drawSelection(ctx, panels, state.selection);
  }

  _drawEmpty(ctx, W, H) {
    const P = this.pal;
    ctx.fillStyle = '#5d7590';
    ctx.font = '13px system-ui, Tahoma';
    ctx.textAlign = 'center';
    ctx.fillText('در حال آماده‌سازی سیگنال…', W / 2, H / 2);
  }

  _drawPanel(ctx, p, state) {
    const P = this.pal;
    const { res } = this;
    const base = p.y + p.h * (p.big ? 0.56 : 0.60);
    const pxmV = this.mmPerMv * p.pxmm;

    // ---- paper grid
    ctx.save();
    ctx.beginPath(); ctx.rect(p.x, p.y, p.w, p.h); ctx.clip();

    const minor = Math.max(2.2, p.pxmm);
    ctx.strokeStyle = P.minor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = p.x; x <= p.x + p.w; x += minor) { ctx.moveTo(Math.round(x) + .5, p.y); ctx.lineTo(Math.round(x) + .5, p.y + p.h); }
    for (let y = base; y <= p.y + p.h; y += minor) { ctx.moveTo(p.x, Math.round(y) + .5); ctx.lineTo(p.x + p.w, Math.round(y) + .5); }
    for (let y = base - minor; y >= p.y; y -= minor) { ctx.moveTo(p.x, Math.round(y) + .5); ctx.lineTo(p.x + p.w, Math.round(y) + .5); }
    ctx.stroke();

    ctx.strokeStyle = P.major;
    ctx.beginPath();
    for (let x = p.x, i = 0; x <= p.x + p.w; x += minor * 5, i++) { ctx.moveTo(Math.round(x) + .5, p.y); ctx.lineTo(Math.round(x) + .5, p.y + p.h); }
    for (let k = -8; k <= 8; k++) {
      const y = base + k * minor * 5;
      if (y < p.y || y > p.y + p.h) continue;
      ctx.moveTo(p.x, Math.round(y) + .5); ctx.lineTo(p.x + p.w, Math.round(y) + .5);
    }
    ctx.stroke();

    // ---- trace
    const arr = res.leads[p.lead];
    if (!arr) { ctx.restore(); return; }
    const fs = res.fs;
    const t0 = p.start, t1 = p.start + p.dur;
    const xOf = (t) => p.x + ((t - t0) / p.dur) * p.w;
    const yOf = (v) => base - v * pxmV;

    const grade = ctx.createLinearGradient(p.x, 0, p.x + p.w, 0);
    grade.addColorStop(0, P.trace[0]);
    grade.addColorStop(0.5, P.trace[1]);
    grade.addColorStop(1, P.trace[2]);

    const drawTrace = (from, to, color, width, glow) => {
      ctx.beginPath();
      let started = false;
      const step = 0.7;
      for (let x = from; x <= to; x += step) {
        const t = t0 + ((x - p.x) / p.w) * p.dur;
        const idx = t / 1000 * fs;
        const i0 = Math.floor(idx);
        if (i0 < 0 || i0 >= arr.length - 1) continue;
        const f = idx - i0;
        const v = arr[i0] * (1 - f) + arr[i0 + 1] * f;
        const y = yOf(v);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 7; }
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.shadowBlur = 0;
    };

    if (state.sweepMs != null) {
      const xs = xOf(state.sweepMs);
      drawTrace(p.x, Math.min(p.x + p.w, xs), grade, 1.9, true);
      drawTrace(Math.min(p.x + p.w, xs), p.x + p.w, 'rgba(60,90,110,0.5)', 1.4, false);
    } else {
      drawTrace(p.x, p.x + p.w, grade, 1.9, true);
    }

    // ---- annotations (P / QRS / T)
    if (state.annotate) this._drawAnnotations(ctx, p, base, pxmV, xOf);
    // ---- R markers
    if (state.rMarks) this._drawRMarks(ctx, p, xOf);

    ctx.restore();

    // frame
    ctx.strokeStyle = P.frame;
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x + .5, p.y + .5, p.w - 1, p.h - 1);
  }

  _drawAnnotations(ctx, p, base, pxmV, xOf) {
    const beats = this.res.beats || [];
    const t0 = p.start, t1 = p.start + p.dur;
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (const b of beats) {
      if (b.pOnset == null && b.qrsOnset == null) continue;
      const seg = (a, bb, color, label) => {
        if (a == null || bb == null || bb < t0 || a > t1) return;
        const x1 = Math.max(p.x, xOf(a)), x2 = Math.min(p.x + p.w, xOf(bb));
        if (x2 - x1 < 2) return;
        const y = base + 16;
        ctx.strokeStyle = color; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y);
        ctx.moveTo(x1, y - 3); ctx.lineTo(x1, y + 3);
        ctx.moveTo(x2, y - 3); ctx.lineTo(x2, y + 3); ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(label, (x1 + x2) / 2, y + 12);
      };
      if (b.pOnset != null) seg(b.pOnset, b.pEnd, 'rgba(74,168,255,.95)', 'P');
      seg(b.qrsOnset, b.qrsEnd, 'rgba(255,179,71,.95)', 'QRS');
      if (b.tPeak != null) seg(b.qrsEnd, b.tEnd, 'rgba(167,139,250,.95)', 'T');
      // PR / QT measurements on the rhythm strip only
      if (p.rhythm && b.pOnset != null && b.qrsOnset != null) {
        const y = base + 34;
        const x1 = xOf(b.pOnset), x2 = xOf(b.qrsOnset);
        if (x2 - x1 > 8 && x2 < p.x + p.w) {
          ctx.strokeStyle = 'rgba(255,255,255,.35)';
          ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,.6)';
          ctx.fillText('PR', (x1 + x2) / 2, y - 3);
        }
      }
    }
  }

  _drawRMarks(ctx, p, xOf) {
    const beats = (this.res.beats || []).filter((b) => b.qrsOnset != null);
    ctx.strokeStyle = 'rgba(255,93,108,.5)';
    ctx.fillStyle = 'rgba(255,93,108,.75)';
    ctx.font = '9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    beats.forEach((b, i) => {
      const x = xOf(b.qrsOnset);
      if (x < p.x || x > p.x + p.w) return;
      ctx.beginPath(); ctx.moveTo(x, p.y + p.h - 12); ctx.lineTo(x, p.y + p.h - 4); ctx.stroke();
      ctx.fillText(String(i + 1), x, p.y + p.h - 14);
    });
  }

  _drawGutter(ctx, panels) {
    const P = this.pal;
    const rows = this.layout === '12' ? [...new Set(panels.map((p) => p.row))] : [0];
    for (const p of panels) {
      if (!p.showLabel) continue;
      const isRhythm = p.rhythm;
      ctx.fillStyle = isRhythm ? P.rhythm : P.ink;
      ctx.font = '700 12.5px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(p.lead, p.x - 8, p.y + 17);
      if (isRhythm) {
        ctx.fillStyle = P.ink2;
        ctx.font = '9px system-ui';
        ctx.fillText('ریتم', p.x - 8, p.y + 30);
      }
    }
  }

  _drawCursor(ctx, panels, state) {
    const t = state.cursorMs;
    for (const p of panels) {
      if (t < p.start || t > p.start + p.dur) continue;
      if (this.layout === '12' && !p.rhythm) {
        // only the column that contains the cursor
      }
      const x = p.x + ((t - p.start) / p.dur) * p.w;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, p.y); ctx.lineTo(x, p.y + p.h); ctx.stroke();
      ctx.restore();
    }
  }

  _drawCalipers(ctx, panels, state) {
    const [a, b] = state.calipers;
    const p = panels.find((pp) => pp.rhythm) || panels[0];
    const inP = (t) => t >= p.start && t <= p.start + p.dur;
    const xOf = (t) => p.x + ((t - p.start) / p.dur) * p.w;
    const base = p.y + p.h * 0.6;
    const pxmV = this.mmPerMv * p.pxmm;
    if (!inP(a) || !inP(b)) return;
    const xa = xOf(a), xb = xOf(b);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,179,71,.9)';
    ctx.lineWidth = 1.4;
    for (const x of [xa, xb]) {
      ctx.beginPath(); ctx.moveTo(x, p.y + 4); ctx.lineTo(x, p.y + p.h - 4); ctx.stroke();
    }
    const y = p.y + 14;
    ctx.beginPath(); ctx.moveTo(xa, y); ctx.lineTo(xb, y); ctx.stroke();
    const dt = Math.abs(b - a);
    ctx.fillStyle = 'rgba(8,14,22,.92)';
    const label = `${dt.toFixed(0)} ms`;
    ctx.font = '600 10.5px ui-monospace, monospace';
    const w = ctx.measureText(label).width + 14;
    ctx.fillRect((xa + xb) / 2 - w / 2, y - 9, w, 15);
    ctx.strokeRect((xa + xb) / 2 - w / 2, y - 9, w, 15);
    ctx.fillStyle = '#ffb347';
    ctx.textAlign = 'center';
    ctx.fillText(label, (xa + xb) / 2, y + 2);
    // small-box count
    const small = dt / 40;
    ctx.fillStyle = 'rgba(200,215,235,.75)';
    ctx.font = '9.5px system-ui';
    ctx.fillText(`${small.toFixed(1)} مربع کوچک`, (xa + xb) / 2, y + 26);
    ctx.restore();
  }

  _drawSelection(ctx, panels, sel) {
    const p = panels.find((pp) => pp.lead === sel.lead) || panels[0];
    if (!p) return;
    const xOf = (t) => p.x + ((t - p.start) / p.dur) * p.w;
    ctx.save();
    ctx.fillStyle = 'rgba(47,224,194,.10)';
    ctx.strokeStyle = 'rgba(47,224,194,.7)';
    ctx.lineWidth = 1.5;
    const x1 = xOf(sel.t0), x2 = xOf(sel.t1);
    ctx.fillRect(x1, p.y, x2 - x1, p.h);
    ctx.strokeRect(x1, p.y, x2 - x1, p.h);
    ctx.restore();
  }

  /* ---------------------------------------------------------------- hit test */
  hitTest(evt) {
    const rect = this.cv.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    const p = this.panels.find((pp) => x >= pp.x && x <= pp.x + pp.w && y >= pp.y && y <= pp.y + pp.h);
    if (!p) return null;
    const t = p.start + ((x - p.x) / p.w) * p.dur;
    const base = p.y + p.h * (p.big ? 0.56 : 0.6);
    const pxmV = this.mmPerMv * p.pxmm;
    const v = (base - y) / pxmV;
    const arr = this.res?.leads?.[p.lead];
    let sig = null;
    if (arr) {
      const i = Math.round((t / 1000) * this.res.fs);
      sig = arr[Math.max(0, Math.min(arr.length - 1, i))];
    }
    return { lead: p.lead, t, v, signal: sig, panel: p };
  }
}
