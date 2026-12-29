/* ============================================================================
 * ui/holter.js — گزارش چاپی مانیتور/هلتر (A4، آمادهٔ «چاپ / ذخیره به PDF»).
 *
 * نوارها با `drawStrip` روی canvas آفلاین رندر و به dataURL تبدیل می‌شوند؛
 * روند ضربان به‌صورت SVG درون‌خطی می‌آید. هیچ کتابخانهٔ بیرونی لازم نیست.
 * ==========================================================================*/

import { drawStrip } from './strip.js';
import { printHTML } from './report.js';
import { faNum } from './kit.js';

const fmtT = (ms) => {
  const s = Math.max(0, ms) / 1000;
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

/** یک نوار ۶ ثانیه‌ای چاپی (کاغذ سفید، خط مشکی) → dataURL */
function stripImg(res, t0, dur = 6000, w = 900, h = 170) {
  const holder = document.createElement('div');
  holder.style.cssText = `position:fixed;left:-12000px;top:0;width:${w}px;opacity:0;pointer-events:none`;
  const cv = document.createElement('canvas');
  cv.style.width = w + 'px';
  cv.style.height = h + 'px';
  holder.appendChild(cv);
  document.body.appendChild(holder);
  drawStrip(cv, res, {
    lead: 'II', t0, t1: t0 + dur, height: h, width: w,
    color: '#10202c', bg: '#ffffff', speed: 25, paper: 'light',
  });
  const url = cv.toDataURL('image/png');
  holder.remove();
  return url;
}

/** نمودار روند ضربان به‌صورت SVG */
function trendSVG(hrs, minHr, maxHr, totalMs, width = 640, height = 110) {
  const lo = Math.max(20, Math.min(40, minHr) - 5);
  const hi = Math.max(110, maxHr) + 5;
  const x = (t) => 8 + (t / totalMs) * (width - 16);
  const y = (hr) => height - 10 - ((hr - lo) / (hi - lo)) * (height - 20);
  const pts = hrs.map((p) => `${x(p.t).toFixed(1)},${y(p.hr).toFixed(1)}`).join(' ');
  const band60 = y(60), band100 = y(100);
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block">
    <rect x="0" y="0" width="${width}" height="${height}" fill="#fbfcfe" stroke="#dfe6ee"/>
    <rect x="0" y="${band100.toFixed(1)}" width="${width}" height="${Math.max(0, band60 - band100).toFixed(1)}" fill="#e7f7f1"/>
    <line x1="0" y1="${band60.toFixed(1)}" x2="${width}" y2="${band60.toFixed(1)}" stroke="#9fd6c4" stroke-dasharray="4 4"/>
    <line x1="0" y1="${band100.toFixed(1)}" x2="${width}" y2="${band100.toFixed(1)}" stroke="#9fd6c4" stroke-dasharray="4 4"/>
    <polyline points="${pts}" fill="none" stroke="#1c6f8f" stroke-width="1.6"/>
    <text x="4" y="11" font-size="9" fill="#6b7787">${hi}</text>
    <text x="4" y="${height - 2}" font-size="9" fill="#6b7787">${lo}</text>
    <text x="${width - 4}" y="${height - 2}" font-size="9" fill="#6b7787" text-anchor="end">۶۰ ثانیه</text>
  </svg>`;
}

/**
 * گزارش را می‌سازد و چاپ می‌کند.
 * @param {object} o { res, scenario, stats, events, meta }
 */
export function printHolterReport({ res, scenario, stats, events, meta = {} }) {
  const now = new Date();
  const date = now.toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const time = now.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });

  /* سه نوار نمونه: شروع، شلوغ‌ترین رخداد، انتها */
  const busiest = events.length ? events.reduce((a, b) => (b.t > a.t ? b : a), events[0]) : null;
  const MAXT = 60000 - 6200;   // نوار ۶ ثانیه‌ای نباید از انتهای ثبت بیرون بزند
  const anchors = [
    { t: 0, label: 'شروع ثبت' },
    busiest ? { t: Math.max(0, Math.min(MAXT, busiest.t - 2600)), label: 'رخداد شاخص' } : null,
    { t: MAXT, label: 'انتهای ثبت' },
  ].filter(Boolean);

  const strips = anchors.map((a) => `
    <figure>
      <figcaption>${a.label} — از ${fmtT(a.t)} (لید II · ۲۵ mm/s)</figcaption>
      <img src="${stripImg(res, a.t)}" alt="">
    </figure>`).join('');

  const evRows = events.length
    ? events.slice(0, 24).map((e) => `<tr>
        <td class="n">${fmtT(e.t)}</td>
        <td><b>${e.fa}</b></td>
        <td class="d">${e.d}</td></tr>`).join('')
    : '<tr><td colspan="3" class="d">رخدادی ثبت نشد — ریتم پایه پایدار بود.</td></tr>';

  const cell = (k, v, u = '') => `<div class="cell"><span class="k">${k}</span><span class="v">${v}${u ? ' <em>' + u + '</em>' : ''}</span></div>`;

  const html = `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>گزارش هلتر — ${scenario}</title><style>
@page{size:A4;margin:12mm}
body{font-family:Tahoma,system-ui,sans-serif;color:#16202b;margin:0;font-size:10pt}
head,header{display:flex;justify-content:space-between;align-items:flex-start}
h1{font-size:15pt;margin:0 0 2px}
.sub{font-size:8.5pt;color:#5b6b7c}
.brand{text-align:left;font-size:8.5pt;color:#5b6b7c;line-height:1.6}
hr{border:0;border-top:1px solid #dbe3ea;margin:10px 0}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0}
.cell{border:1px solid #e2e8ee;border-radius:6px;padding:6px 8px;background:#fbfcfe}
.cell .k{display:block;font-size:7.5pt;color:#6b7787}
.cell .v{font-size:11pt;font-weight:700}
.cell .v em{font-size:7.5pt;font-weight:400;font-style:normal;color:#6b7787}
h2{font-size:10.5pt;margin:12px 0 6px;color:#1c3a52}
table{width:100%;border-collapse:collapse;font-size:9pt}
td{padding:5px 6px;border-bottom:1px solid #e6ecf2;vertical-align:top}
td.n{width:46px;color:#5b6b7c;font-weight:700;direction:ltr;text-align:right}
td.d{color:#4a5866;font-size:8.5pt}
figure{margin:0 0 8px}
figcaption{font-size:8pt;color:#6b7787;margin-bottom:2px}
img{width:100%;border:1px solid #dfe6ee;border-radius:4px;display:block}
footer{margin-top:10px;border-top:1px solid #dbe3ea;padding-top:6px;font-size:7.5pt;color:#6b7787;display:flex;justify-content:space-between}
</style></head><body>
<header>
  <div>
    <h1>گزارش مانیتور / هلتر — ${scenario}</h1>
    <div class="sub">ثبت ۶۰ ثانیه‌ای لید II · تولیدشده با مدل دایپل قلبی</div>
  </div>
  <div class="brand">آزمایشگاه مجازی قلب و ECG<br>${date} · ${time}<br>
    نام: ${meta.patient || '.......................'}  کد: ${meta.id || '..........'}</div>
</header>
<hr>
<div class="grid">
  ${cell('میانگین ضربان', faNum(Math.round(stats.hr)), '/min')}
  ${cell('کمترین / بیشترین', `${faNum(Math.round(stats.minHr))} / ${faNum(Math.round(stats.maxHr))}`)}
  ${cell('کمپلکس‌ها', faNum(stats.total))}
  ${cell('PVC / توقف', `${faNum(stats.pvc.length)} / ${faNum(stats.pauses.length)}`)}
</div>
<h2>روند ضربان در ۶۰ ثانیه</h2>
${trendSVG(stats.hrs, stats.minHr, stats.maxHr, 60000)}
<h2>رخدادها (${faNum(events.length)})</h2>
<table>${evRows}</table>
<h2>نوارهای نمونه</h2>
${strips}
<footer>
  <span>تفسیر نهایی بر عهدهٔ پزشک است. این برگه خروجی یک محیط آموزشی است و جای ثبت واقعی هلتر را نمی‌گیرد.</span>
  <span>امضا: ....................</span>
</footer>
</body></html>`;
  printHTML(html);
  return html;
}

/* ============================================================================
 * گزارش ۲۴ ساعته — خلاصهٔ روز، بدون رندر کل سیگنال.
 * ==========================================================================*/

function daySVG(day, width = 640, height = 190) {
  const lo = 35, hi = 120, padL = 26, padB = 18, padT = 10;
  const bw = (width - padL - 6) / 24;
  const y = (hr) => padT + (1 - (hr - lo) / (hi - lo)) * (height - padT - padB);
  const bars = day.hours.map((h) => {
    const x = padL + h.h * bw + bw * 0.18;
    const w = bw * 0.64;
    const top = y(h.rate);
    const col = h.h === day.peakHour ? '#2f6f8f' : '#9fc7d8';
    const dot = h.pvc
      ? `<circle cx="${(x + w / 2).toFixed(1)}" cy="${(y(h.maxHr) - 4).toFixed(1)}" r="${h.pvc >= 8 ? 3 : 1.8}" fill="#c0392b"/>`
      : '';
    return `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${w.toFixed(1)}" height="${(height - padB - top).toFixed(1)}" fill="${col}"/>
      <line x1="${(x + w / 2).toFixed(1)}" y1="${y(h.maxHr).toFixed(1)}" x2="${(x + w / 2).toFixed(1)}" y2="${y(h.minHr).toFixed(1)}" stroke="#7d8b98" stroke-width="0.8"/>${dot}`;
  }).join('');
  const labels = [0, 6, 12, 18, 23].map((h) =>
    `<text x="${(padL + h * bw + bw / 2).toFixed(1)}" y="${height - 5}" font-size="8" fill="#6b7787" text-anchor="middle">${h}</text>`).join('');
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block">
    <rect x="0" y="0" width="${width}" height="${height}" fill="#fbfcfe" stroke="#dfe6ee"/>
    <rect x="${padL}" y="${y(100).toFixed(1)}" width="${width - padL - 6}" height="${(y(60) - y(100)).toFixed(1)}" fill="#eaf7f2"/>
    <line x1="${padL}" y1="${y(60).toFixed(1)}" x2="${width - 6}" y2="${y(60).toFixed(1)}" stroke="#9fd6c4" stroke-dasharray="4 4"/>
    <line x1="${padL}" y1="${y(100).toFixed(1)}" x2="${width - 6}" y2="${y(100).toFixed(1)}" stroke="#9fd6c4" stroke-dasharray="4 4"/>
    ${bars}${labels}
    <text x="2" y="${y(60).toFixed(1)}" font-size="8" fill="#6b7787" direction="ltr">${faNum(60)}</text>
    <text x="2" y="${y(100).toFixed(1)}" font-size="8" fill="#6b7787" direction="ltr">${faNum(100)}</text>
  </svg>`;
}

/**
 * گزارش A4 خلاصهٔ ۲۴ ساعته.
 * @param {object} o { day, strips: () => ({h, res}) }
 */
export function printHolter24Report({ day, strips, profile = '', meta = {} }) {
  const now = new Date();
  const date = now.toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const peak = day.hours.reduce((a, b) => (b.pvc > a.pvc ? b : a), day.hours[0]);
  day.peakHour = peak.h;

  let stripImgHtml = '';
  if (typeof strips === 'function') {
    const s = strips();
    if (s && s.res) {
      stripImgHtml = `<h2>نوار ساعت ${s.h}:۰۰</h2>
        <img src="${stripImg(s.res, 0, 8000)}" alt="">`;
    }
  }

  const rows = day.hours.map((h) => `<tr class="${h.pvc >= 8 ? 'flag' : ''}">
      <td class="n">${String(h.h).padStart(2, '0')}:00</td>
      <td>${faNum(h.rate)}</td>
      <td>${faNum(h.minHr)}–${faNum(h.maxHr)}</td>
      <td>${faNum(h.pvc)}</td>
      <td>${h.pause ? faNum(h.pause) : '—'}</td>
      <td class="d">${h.rhythm}</td></tr>`).join('');

  const cell = (k, v, u = '') => `<div class="cell"><span class="k">${k}</span><span class="v">${v}${u ? ' <em>' + u + '</em>' : ''}</span></div>`;

  const html = `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>خلاصهٔ هلتر ۲۴ ساعته</title><style>
@page{size:A4;margin:12mm}
body{font-family:Tahoma,system-ui,sans-serif;color:#16202b;margin:0;font-size:10pt}
header{display:flex;justify-content:space-between;align-items:flex-start}
h1{font-size:15pt;margin:0 0 2px}
.sub{font-size:8.5pt;color:#5b6b7c}
.brand{text-align:left;font-size:8.5pt;color:#5b6b7c;line-height:1.6}
hr{border:0;border-top:1px solid #dbe3ea;margin:10px 0}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0}
.cell{border:1px solid #e2e8ee;border-radius:6px;padding:6px 8px;background:#fbfcfe}
.cell .k{display:block;font-size:7.5pt;color:#6b7787}
.cell .v{font-size:11pt;font-weight:700}
.cell .v em{font-size:7.5pt;font-weight:400;font-style:normal;color:#6b7787}
h2{font-size:10.5pt;margin:12px 0 6px;color:#1c3a52}
table{width:100%;border-collapse:collapse;font-size:8.5pt}
td{padding:3px 6px;border-bottom:1px solid #eef2f6}
tr.flag td{background:#fdeff0}
td.n{width:44px;color:#5b6b7c;font-weight:700;direction:ltr;text-align:right}
td.d{color:#6b7787}
img{width:100%;border:1px solid #dfe6ee;border-radius:4px;display:block}
footer{margin-top:10px;border-top:1px solid #dbe3ea;padding-top:6px;font-size:7.5pt;color:#6b7787;display:flex;justify-content:space-between}
</style></head><body>
<header>
  <div><h1>خلاصهٔ هلتر ۲۴ ساعته</h1>
    <div class="sub">شبیه‌سازی با مدل دایپل · لید II · ${profile || (day.profile && day.profile.fa) || 'پروفایل شبانه‌روزی'}</div></div>
  <div class="brand">آزمایشگاه مجازی قلب و ECG<br>${date}<br>
    نام: ${meta.patient || '.......................'}  کد: ${meta.id || '..........'}</div>
</header>
<hr>
<div class="grid">
  ${cell('میانگین ضربان', faNum(day.meanHr), '/min')}
  ${cell('کمینه / بیشینه', `${faNum(day.minHr)} / ${faNum(day.maxHr)}`)}
  ${cell('کل کمپلکس‌ها', faNum(day.beats))}
  ${cell('بار PVC', faNum(day.burdenPct) + '٪')}
</div>
<h2>نمودار شبانه‌روزی (ستون = میانگین ضربان، نقطهٔ سرخ = PVC)</h2>
${daySVG(day)}
<h2>ساعت‌به‌ساعت</h2>
<table>
  <tr><td class="n">ساعت</td><td>میانگین</td><td>کمینه–بیشینه</td><td>PVC</td><td>توقف</td><td>ریتم</td></tr>
  ${rows}
</table>
${stripImgHtml}
<footer>
  <span>بار PVC بالای ۱٪ یا توقف بیش از ۲ ثانیه معیار ارجاع است. این برگه خروجی یک محیط آموزشی است.</span>
  <span>امضا: ....................</span>
</footer>
</body></html>`;
  printHTML(html);
  return html;
}

/* ============================================================================
 * گزارش ۷ روزه — روند بار PVC و ضربان.
 * ==========================================================================*/

function weekSVG(week, width = 660, height = 200) {
  const padL = 26, padB = 20, padT = 12;
  const hrLo = 35, hrHi = 130;
  const bMax = Math.max(1.5, ...week.map((d) => d.burdenPct)) * 1.25;
  const bw = (width - padL - 8) / week.length;
  const yHr = (v) => padT + (1 - (v - hrLo) / (hrHi - hrLo)) * (height - padT - padB);
  const yB = (v) => padT + (1 - v / bMax) * (height - padT - padB);

  const bars = week.map((d, i) => {
    const x = padL + i * bw;
    const w = bw * 0.40;
    return `<rect x="${(x + bw * 0.1).toFixed(1)}" y="${yHr(d.meanHr).toFixed(1)}" width="${w.toFixed(1)}" height="${(height - padB - yHr(d.meanHr)).toFixed(1)}" fill="#8fb9d4"/>
      <rect x="${(x + bw * 0.56).toFixed(1)}" y="${yB(d.burdenPct).toFixed(1)}" width="${(w * 0.8).toFixed(1)}" height="${(height - padB - yB(d.burdenPct)).toFixed(1)}" fill="${d.burdenPct > 1 ? '#c0392b' : '#e0a3a6'}"/>
      <text x="${(x + bw / 2).toFixed(1)}" y="${height - 6}" font-size="8" fill="#5b6b7c" text-anchor="middle">${d.day}</text>`;
  }).join('');

  return `<svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block">
    <rect x="0" y="0" width="${width}" height="${height}" fill="#fbfcfe" stroke="#dfe6ee"/>
    <line x1="${padL}" y1="${yB(1).toFixed(1)}" x2="${width - 6}" y2="${yB(1).toFixed(1)}" stroke="#e0a3a6" stroke-dasharray="4 4"/>
    ${bars}
    <text x="2" y="${yB(1).toFixed(1)}" font-size="8" fill="#b0656e">۱٪</text>
  </svg>`;
}

/** گزارش A4 روند ۷ روزه. */
export function printHolterWeekReport({ week, meta = {} }) {
  const now = new Date();
  const date = now.toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const totalPvc = week.reduce((a, d) => a + d.pvcTotal, 0);
  const totalBeats = week.reduce((a, d) => a + d.beats, 0);
  const worst = week.reduce((a, d) => (d.burdenPct > a.burdenPct ? d : a), week[0]);
  const meanHr = Math.round(totalBeats / (week.length * 1440));

  const rows = week.map((d) => `<tr class="${d.burdenPct > 1 ? 'flag' : ''}">
      <td class="n">${d.day}</td>
      <td>${faNum(d.meanHr)}</td>
      <td>${faNum(d.minHr)}–${faNum(d.maxHr)}</td>
      <td>${faNum(d.pvcTotal)}</td>
      <td>${faNum(d.burdenPct)}٪</td>
      <td class="d">${d.profile.fa}</td></tr>`).join('');

  const cell = (k, v, u = '') => `<div class="cell"><span class="k">${k}</span><span class="v">${v}${u ? ' <em>' + u + '</em>' : ''}</span></div>`;

  const html = `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>روند هلتر ۷ روزه</title><style>
@page{size:A4;margin:12mm}
body{font-family:Tahoma,system-ui,sans-serif;color:#16202b;margin:0;font-size:10pt}
header{display:flex;justify-content:space-between;align-items:flex-start}
h1{font-size:15pt;margin:0 0 2px}
.sub{font-size:8.5pt;color:#5b6b7c}
.brand{text-align:left;font-size:8.5pt;color:#5b6b7c;line-height:1.6}
hr{border:0;border-top:1px solid #dbe3ea;margin:10px 0}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0}
.cell{border:1px solid #e2e8ee;border-radius:6px;padding:6px 8px;background:#fbfcfe}
.cell .k{display:block;font-size:7.5pt;color:#6b7787}
.cell .v{font-size:11pt;font-weight:700}
.cell .v em{font-size:7.5pt;font-weight:400;font-style:normal;color:#6b7787}
h2{font-size:10.5pt;margin:12px 0 6px;color:#1c3a52}
table{width:100%;border-collapse:collapse;font-size:8.5pt}
td{padding:4px 6px;border-bottom:1px solid #eef2f6}
tr.flag td{background:#fdeff0}
td.n{width:66px;font-weight:700}
td.d{color:#6b7787}
footer{margin-top:10px;border-top:1px solid #dbe3ea;padding-top:6px;font-size:7.5pt;color:#6b7787;display:flex;justify-content:space-between}
</style></head><body>
<header>
  <div><h1>روند هلتر ۷ روزه</h1>
    <div class="sub">شبیه‌سازی با مدل دایپل · لید II · ۷ روز پیوسته</div></div>
  <div class="brand">آزمایشگاه مجازی قلب و ECG<br>${date}<br>
    نام: ${meta.patient || '.......................'}  کد: ${meta.id || '..........'}</div>
</header>
<hr>
<div class="grid">
  ${cell('میانگین ضربان', faNum(meanHr), 'ضربان/دقیقه')}
  ${cell('کل PVC هفته', faNum(totalPvc))}
  ${cell('بار بدترین روز', faNum(worst.burdenPct) + '٪', worst.day)}
  ${cell('کل کمپلکس‌ها', faNum(totalBeats))}
</div>
<h2>نمودار هفتگی (آبی = میانگین ضربان، سرخ = بار PVC، خط‌چین = آستانهٔ ۱٪)</h2>
${weekSVG(week)}
<h2>روز به روز</h2>
<table>
  <tr><td class="n">روز</td><td>میانگین</td><td>کمینه–بیشینه</td><td>PVC</td><td>بار</td><td>پروفایل</td></tr>
  ${rows}
</table>
<footer>
  <span>بار PVC بالای ۱٪ معیار ارجاع و بالای ۱۰–۱۵٪ آستانهٔ ابلیشن است. این برگه خروجی یک محیط آموزشی است.</span>
  <span>امضا: ....................</span>
</footer>
</body></html>`;
  printHTML(html);
  return html;
}

