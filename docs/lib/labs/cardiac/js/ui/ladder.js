/* ============================================================================
 * ui/ladder.js — نردبان AV (ladder diagram). مرجع کلاسیک آموزش بلوک‌های AV.
 *
 * سه ردیف: دهلیز (A) / گره دهلیزی-بطنی (AV) / بطن (V).
 *   • خط افقی روی ردیف A = دپلاریزاسیون دهلیز (P).
 *   • خط مورب از انتهای P به شروع QRS = هدایت از گره AV به بطن.
 *   • اگر QRS نیامده باشد، مورب روی ردیف AV تمام می‌شود و با ✕ علامت می‌خورد.
 *   • ریتم‌های بدون P (فیبریلاسیون/فلوتر) روی ردیف A با نماد موج نشان داده می‌شوند.
 * ==========================================================================*/

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/**
 * @param {object} o
 * @param {Array}  o.beats      res.schedule.beats  ({pOnset,qrsOnset,morph:{pDur,qrs}})
 * @param {number} o.t0,t1      بازهٔ زمانی روی محور افقی (ms)
 * @param {number} [o.width]    عرض SVG (px)
 * @param {number} [o.cursorMs] خط زمان جاری
 * @param {string} [o.rhythm]   برای تشخیص ریتم بدون P
 * @param {boolean}[o.dissociated] بلوک کامل (P و QRS مستقل)
 */
export function ladderSVG({
  beats = [], t0 = 0, t1 = 6000, width = 640, cursorMs = null,
  rhythm = '', dissociated = false, faNum = (n) => String(n),
}) {
  const padL = 44, padR = 12, padT = 26, padB = 26;
  const W = width;
  const rowA = padT + 16, rowAV = padT + 74, rowV = padT + 132, rowT = padT + 176;
  const H = rowT + padB;

  const x = (t) => padL + ((t - t0) / (t1 - t0)) * (W - padL - padR);
  const clampX = (t) => Math.max(padL, Math.min(W - padR, x(t)));

  const noP = rhythm === 'af' || rhythm === 'flutter' || rhythm === 'vf' || rhythm === 'asystole';
  const parts = [];

  /* ---- پس‌زمینه و شبکهٔ زمانی ---- */
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="rgba(255,255,255,.02)"/>`);
  const step = (t1 - t0) > 8000 ? 2000 : 1000;
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) {
    const px = x(t);
    parts.push(`<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${rowT + 8}" stroke="rgba(255,255,255,.06)" stroke-width="1"/>`);
    parts.push(`<text x="${px.toFixed(1)}" y="${rowT + 22}" fill="rgba(255,255,255,.35)" font-size="9" text-anchor="middle">${esc(faNum(Math.round(t)))}</text>`);
  }
  /* ---- برچسب ردیف‌ها ---- */
  const rows = [
    ['A', rowA, 'دهلیز', '#4ea8ff'],
    ['AV', rowAV, 'گره AV', '#ffc85a'],
    ['V', rowV, 'بطن', '#22d3a6'],
  ];
  rows.push(['T', rowT, 'رپلاریزاسیون', 'rgba(34,211,166,.55)']);
  for (const [tag, y, name, col] of rows) {
    parts.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(255,255,255,.10)" stroke-width="1"/>`);
    parts.push(`<text x="8" y="${y + 3.5}" fill="${col}" font-size="10" font-weight="700">${tag}</text>`);
    parts.push(`<text x="${padL - 6}" y="${y + 3.5}" fill="rgba(255,255,255,.30)" font-size="8.5" text-anchor="end">${esc(name)}</text>`);
  }

  /* ---- ریتم‌های بدون P: الگوی موج روی ردیف A ---- */
  if (noP) {
    let d = `M ${padL} ${rowA}`;
    if (rhythm === 'flutter') {
      const per = 200;
      for (let t = t0; t <= t1; t += per / 2) {
        const px = clampX(t), up = Math.round((t - t0) / (per / 2)) % 2 === 0;
        d += ` L ${px.toFixed(1)} ${up ? rowA - 9 : rowA}`;
      }
    } else {
      for (let t = t0; t <= t1; t += 70) {
        const px = clampX(t);
        const a = (Math.sin(t * 0.021) + Math.sin(t * 0.053 + 1.7)) / 2;
        d += ` L ${px.toFixed(1)} ${(rowA - 5 - a * 4).toFixed(1)}`;
      }
    }
    parts.push(`<path d="${d}" fill="none" stroke="#4ea8ff" stroke-width="1.4" opacity=".85"/>`);
  }

  /* ---- ضربان‌ها ---- */
  const list = beats
    .filter((b) => (b.qrsOnset != null && b.qrsOnset >= t0 - 400 && b.qrsOnset <= t1 + 400)
      || (b.pOnset != null && b.pOnset >= t0 - 400 && b.pOnset <= t1 + 400))
    .sort((a, b) => (a.pOnset ?? a.qrsOnset) - (b.pOnset ?? b.qrsOnset));

  for (const b of list) {
    const pDur = b.morph?.pDur ?? 96;
    const qrsDur = b.morph?.qrs ?? 92;
    const hasP = b.pOnset != null && !noP;
    const conducted = b.qrsOnset != null;

    /* ردیف A */
    if (hasP) {
      const x0 = clampX(b.pOnset), x1 = clampX(b.pOnset + pDur);
      parts.push(`<line x1="${x0.toFixed(1)}" y1="${rowA}" x2="${x1.toFixed(1)}" y2="${rowA}" stroke="#4ea8ff" stroke-width="3.2" stroke-linecap="round"/>`);
      /* مسیر AV */
      if (dissociated) {
        parts.push(`<line x1="${x1.toFixed(1)}" y1="${rowA}" x2="${x1.toFixed(1)}" y2="${rowAV}" stroke="#ffc85a" stroke-width="1.4" stroke-dasharray="3 3"/>`);
        parts.push(`<path d="M ${x1 - 4} ${rowAV + 3} l 8 8 M ${x1 + 4} ${rowAV + 3} l -8 8" stroke="#ff7a86" stroke-width="1.6"/>`);
      } else if (conducted) {
        const xv = clampX(b.qrsOnset);
        parts.push(`<line x1="${x1.toFixed(1)}" y1="${rowA}" x2="${xv.toFixed(1)}" y2="${rowV}" stroke="#ffc85a" stroke-width="1.8"/>`);
        parts.push(`<circle cx="${x1.toFixed(1)}" cy="${rowA}" r="2.2" fill="#ffc85a"/>`);
      } else {
        const xm = clampX(b.pOnset + Math.min(240, (t1 - t0) * 0.06));
        parts.push(`<line x1="${x1.toFixed(1)}" y1="${rowA}" x2="${x1.toFixed(1)}" y2="${rowAV}" stroke="#ff7a86" stroke-width="1.6"/>`);
        parts.push(`<circle cx="${x1.toFixed(1)}" cy="${rowAV}" r="3" fill="none" stroke="#ff7a86" stroke-width="1.6"/>`);
        parts.push(`<path d="M ${xm - 5} ${rowAV - 11} l 10 10 M ${xm + 5} ${rowAV - 11} l -10 10" stroke="#ff7a86" stroke-width="1.5"/>`);
        parts.push(`<text x="${xm.toFixed(1)}" y="${rowAV - 15}" fill="#ff9aa4" font-size="8" text-anchor="middle">مسدود</text>`);
      }
    }

    /* ردیف V */
    if (conducted) {
      const x0 = clampX(b.qrsOnset), x1 = clampX(b.qrsOnset + qrsDur);
      parts.push(`<line x1="${x0.toFixed(1)}" y1="${rowV}" x2="${x1.toFixed(1)}" y2="${rowV}" stroke="#22d3a6" stroke-width="3.2" stroke-linecap="round"/>`);
      /* ردیف T (رپلاریزاسیون) بسیار کم‌رنگ */
      const qt = b.morph?.qt ?? 400;
      const tx0 = clampX(b.qrsOnset + qrsDur), tx1 = clampX(b.qrsOnset + qt);
      parts.push(`<line x1="${tx0.toFixed(1)}" y1="${rowT}" x2="${tx1.toFixed(1)}" y2="${rowT}" stroke="rgba(34,211,166,.35)" stroke-width="2" stroke-linecap="round"/>`);
      parts.push(`<line x1="${x0.toFixed(1)}" y1="${rowV}" x2="${x0.toFixed(1)}" y2="${rowT}" stroke="rgba(34,211,166,.18)" stroke-width="1" stroke-dasharray="2 3"/>`);
      parts.push(`<line x1="${x1.toFixed(1)}" y1="${rowV}" x2="${x1.toFixed(1)}" y2="${rowT}" stroke="rgba(34,211,166,.18)" stroke-width="1" stroke-dasharray="2 3"/>`);
    }
  }

  /* ---- خط زمان ---- */
  if (cursorMs != null && cursorMs >= t0 && cursorMs <= t1) {
    const px = x(cursorMs);
    parts.push(`<line id="lad-cursor" x1="${px.toFixed(1)}" y1="${padT - 8}" x2="${px.toFixed(1)}" y2="${rowT + 8}" stroke="#ff9f1c" stroke-width="1.2" stroke-dasharray="4 3"/>`);
    parts.push(`<text id="lad-label" x="${px.toFixed(1)}" y="${padT - 12}" fill="#ff9f1c" font-size="9" text-anchor="middle">${esc(faNum(Math.round(cursorMs)))} ms</text>`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="display:block;max-height:230px">${parts.join('')}</svg>`;
  return { svg, W, H, xAt: x, padT };
}
