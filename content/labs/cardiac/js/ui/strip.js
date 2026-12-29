/* ============================================================================
 * strip.js — small single-lead ECG strip drawn on a canvas.
 * Used for pattern cards, case thumbnails and comparison views.
 * ==========================================================================*/

/* ثبت آخرین رسم هر کانوس برای بازرسم در ری‌سایز/چرخش (یک شنوندهٔ سراسری + debounce).
   کانوس‌های جداشده از DOM در اولین گذر حذف می‌شوند تا نشتی ایجاد نشود. */
const stripRegistry = new Map();
let stripResizeTimer = 0;
function scheduleStripRedraw() {
  clearTimeout(stripResizeTimer);
  stripResizeTimer = setTimeout(() => {
    for (const [cv, entry] of stripRegistry) {
      if (!cv.isConnected) { stripRegistry.delete(cv); continue; }
      try { drawStrip(cv, entry.res, entry.opts); } catch { /* کانوس برداشته شده */ }
    }
  }, 180);
}
if (typeof window !== 'undefined') {
  window.addEventListener('resize', scheduleStripRedraw);
  window.addEventListener('orientationchange', scheduleStripRedraw);
}

/** Draw one lead of a render result into a canvas, filling the given time span. */
export function drawStrip(canvas, res, {
  lead = 'II', t0 = 0, t1 = 3000, mmPerMv = 10, speed = 25,
  grid = true, color = '#35f5d0', label = true, bg = '#0b1219', marks = false,
  paper = 'dark',            // 'dark' | 'light' — رنگ شبکه و برچسب برای چاپ
} = {}) {
  stripRegistry.set(canvas, { res, opts: { lead, t0, t1, mmPerMv, speed, grid, color, label, bg, marks, paper } });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth || canvas.width;
  const H = canvas.clientHeight || canvas.height;
  canvas.width = Math.max(1, Math.round(W * dpr));
  canvas.height = Math.max(1, Math.round(H * dpr));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }

  const padL = label ? 26 : 6;
  const padR = 6, padT = 6, padB = 6;
  const w = W - padL - padR, hh = H - padT - padB;
  const dur = t1 - t0;
  const pxmm = w / ((dur / 1000) * speed);       // px per mm
  let pxmV = mmPerMv * pxmm, pxmV2 = pxmV;
  const base = padT + hh * 0.62;

  if (grid) {
    ctx.lineWidth = 1;
    // small boxes (1 mm) — skipped when too dense to read
    const minorCol = paper === 'light' ? 'rgba(214,60,60,.13)' : 'rgba(255,255,255,.045)';
    const majorCol = paper === 'light' ? 'rgba(214,60,60,.26)' : 'rgba(255,255,255,.10)';
    if (pxmm > 2.6) {
      ctx.strokeStyle = minorCol;
      ctx.beginPath();
      for (let x = padL; x <= padL + w; x += pxmm) { ctx.moveTo(x, padT); ctx.lineTo(x, padT + hh); }
      for (let y = base; y <= padT + hh; y += pxmm) { ctx.moveTo(padL, y); ctx.lineTo(padL + w, y); }
      for (let y = base; y >= padT; y -= pxmm) { ctx.moveTo(padL, y); ctx.lineTo(padL + w, y); }
      ctx.stroke();
    }
    // large boxes (5 mm)
    ctx.strokeStyle = majorCol;
    ctx.beginPath();
    for (let x = padL; x <= padL + w + 0.5; x += pxmm * 5) { ctx.moveTo(x, padT); ctx.lineTo(x, padT + hh); }
    for (let y = base; y <= padT + hh + 0.5; y += pxmm * 5) { ctx.moveTo(padL, y); ctx.lineTo(padL + w, y); }
    for (let y = base; y >= padT - 0.5; y -= pxmm * 5) { ctx.moveTo(padL, y); ctx.lineTo(padL + w, y); }
    ctx.stroke();
  }

  const arr = res?.leads?.[lead];
  if (!arr) return { pxmm, pxmV, base };

  /* auto-fit: keep the standard 10 mm/mV when the signal fits, shrink only when
     a large-amplitude pattern (LVH, hyperkalaemia…) would be clipped. */
  {
    const j0 = Math.max(0, Math.floor((t0 / 1000) * res.fs));
    const j1 = Math.min(arr.length - 1, Math.ceil((t1 / 1000) * res.fs));
    let mx = 0;
    for (let i = j0; i <= j1; i++) mx = Math.max(mx, Math.abs(arr[i]));
    if (mx * pxmV > hh * 0.44) {
      pxmV2 = (hh * 0.44) / mx;
    }
  }

  const i0 = Math.max(0, Math.floor((t0 / 1000) * res.fs));
  const i1 = Math.min(arr.length - 1, Math.ceil((t1 / 1000) * res.fs));
  const xOf = (t) => padL + ((t - t0) / dur) * w;

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = i0; i <= i1; i++) {
    const x = xOf((i / res.fs) * 1000);
    const y = base - arr[i] * pxmV2;
    i === i0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();

  if (marks) {
    ctx.fillStyle = 'rgba(255,179,71,.8)';
    for (const b of res.beats || []) {
      if (b.qrsOnset == null) continue;
      if (b.qrsOnset < t0 || b.qrsOnset > t1) continue;
      const x = xOf(b.qrsOnset);
      ctx.fillRect(x - 0.6, base - 3, 1.2, 6);
    }
  }

  if (label) {
    ctx.fillStyle = paper === 'light' ? 'rgba(60,72,84,.9)' : 'rgba(194,212,232,.85)';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(lead, 7, base - 6);
  }
  return { pxmm, pxmV: pxmV2, base, w, padL };
}

/** Convenience: render a render-result's lead into a card canvas, keeping DPR sharp. */
export function stripCanvas(res, opts = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'strip-canvas';
  cv.style.width = opts.width || '100%';
  cv.style.height = (opts.height || 96) + 'px';
  cv.style.display = 'block';
  // defer: needs layout to know clientWidth
  requestAnimationFrame(() => drawStrip(cv, res, opts));
  return cv;
}
