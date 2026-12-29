/* ============================================================================
 * ui/activation.js — نمودار «زمان فعال‌سازی» هر ناحیهٔ قلب.
 *
 * ایده از اپ مرجع (پنل Activation time): زمان شروع فعالیت الکتریکی هر ناحیه
 * نسبت به شروع چرخه، با خط زمان جاری. همهٔ اعداد از `activationTimeline` مدل
 * خودمان می‌آید، نه از عدد دستی.
 * ==========================================================================*/

import { activationTimeline } from '../core/morphology.js';

const NS = 'http://www.w3.org/2000/svg';

/** ردیف‌های نمودار: [برچسب، شروع، پایان، رنگ] با اعداد میلی‌ثانیه. */
export function activationRows(m) {
  const tl = activationTimeline({ rvDelay: 0, lvDelay: 0, ...m });
  return [
    ['گره سینوسی (SA)', 0, 10, '#ffd166'],
    ['دهلیز راست', 4, Math.max(30, tl.atriaEnd * 0.6), '#4ea8ff'],
    ['دهلیز چپ', Math.max(12, tl.atriaEnd * 0.35), tl.atriaEnd, '#6ea8ff'],
    ['گره AV (تأخیر)', tl.atriaEnd, Math.max(tl.atriaEnd + 40, tl.his), '#ff8a5c'],
    ['دستهٔ هیس', tl.his, tl.his + 24, '#a3e635'],
    ['سپتوم بین‌بطنی', Math.max(tl.his, tl.septum - 8), tl.septum + 28, '#a3e635'],
    ['شاخه‌های چپ و راست', tl.bundleStart, tl.bundleStart + 30, '#84cc16'],
    ['شبکهٔ پورکنژ', Math.max(tl.bundleStart, tl.purkinje - 8), tl.purkinje + 26, '#ffe9a8'],
    ['دیوارهٔ آزاد بطن راست', tl.rvStart, tl.rvStart + 48, '#22d3a6'],
    ['اندوکارد → اپی‌کارد بطن چپ', tl.lvStart, tl.lvEnd, '#2fe0c2'],
    ['پایهٔ قلب (آخرین ناحیه)', tl.lvEnd, tl.lvEnd + 36, '#0ea5a0'],
    ['رپلاریزاسیون بطنی', tl.repolarStart, tl.repolarEnd, '#a78bfa'],
  ];
}

/**
 * @param {object} o
 * @param {object} o.morph      پارامترهای موج مدل (pr, qrs, qt, pDur)
 * @param {number} [o.tMax]     انتهای محور زمان (ms)
 * @param {number} [o.cursorMs] زمان جاری
 */
export function activationChart({ morph, tMax = 600, cursorMs = 0 }) {
  const rows = activationRows(morph);
  const padL = 132, padR = 16, padT = 18, rowH = 19, padB = 20;
  const W = 620, H = padT + rows.length * rowH + padB;
  const plotW = W - padL - padR;
  const x = (ms) => padL + (Math.max(0, Math.min(tMax, ms)) / tMax) * plotW;

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('style', 'width:100%;height:auto;display:block;direction:ltr');

  /* شبکهٔ زمان */
  for (let ms = 0; ms <= tMax; ms += 100) {
    const ln = document.createElementNS(NS, 'line');
    ln.setAttribute('x1', x(ms)); ln.setAttribute('x2', x(ms));
    ln.setAttribute('y1', padT - 6); ln.setAttribute('y2', H - padB);
    ln.setAttribute('stroke', 'rgba(255,255,255,.07)');
    svg.appendChild(ln);
    const tx = document.createElementNS(NS, 'text');
    tx.setAttribute('x', x(ms)); tx.setAttribute('y', H - 6);
    tx.setAttribute('font-size', '8.5'); tx.setAttribute('fill', 'rgba(255,255,255,.35)');
    tx.setAttribute('text-anchor', 'middle');
    tx.textContent = String(ms);
    svg.appendChild(tx);
  }

  const bars = [];
  rows.forEach(([label, a, b, col], i) => {
    const y = padT + i * rowH;
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', padL - 8); t.setAttribute('y', y + 9);
    t.setAttribute('font-size', '9'); t.setAttribute('fill', 'rgba(194,212,232,.72)');
    t.setAttribute('text-anchor', 'end'); t.setAttribute('direction', 'rtl');
    t.textContent = label;
    svg.appendChild(t);

    const bar = document.createElementNS(NS, 'rect');
    const x0 = x(a), w = Math.max(3, x(b) - x0);
    bar.setAttribute('x', x0); bar.setAttribute('y', y + 2);
    bar.setAttribute('width', w); bar.setAttribute('height', rowH - 7);
    bar.setAttribute('rx', '3'); bar.setAttribute('fill', col); bar.setAttribute('opacity', '.35');
    svg.appendChild(bar);
    bars.push({ bar, a, b });
  });

  const line = document.createElementNS(NS, 'line');
  line.setAttribute('y1', padT - 8); line.setAttribute('y2', H - padB + 2);
  line.setAttribute('stroke', '#fff'); line.setAttribute('stroke-width', '1.2');
  line.setAttribute('stroke-dasharray', '3 3');
  svg.appendChild(line);
  const lab = document.createElementNS(NS, 'text');
  lab.setAttribute('y', padT - 10); lab.setAttribute('font-size', '9');
  lab.setAttribute('fill', '#ffb84d'); lab.setAttribute('text-anchor', 'middle');
  svg.appendChild(lab);

  function update(ms) {
    line.setAttribute('x1', x(ms)); line.setAttribute('x2', x(ms));
    lab.setAttribute('x', x(ms));
    lab.textContent = Math.round(ms) + ' ms';
    for (const b of bars) {
      const on = ms >= b.a && ms <= b.b;
      const done = ms > b.b;
      b.bar.setAttribute('opacity', on ? '1' : done ? '.55' : '.22');
    }
  }
  update(cursorMs);

  return { svg, update, rows };
}
