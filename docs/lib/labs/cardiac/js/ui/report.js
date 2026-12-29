/* ============================================================================
 * ui/report.js — گزارش چاپی ECG (برگهٔ A4، آمادهٔ «چاپ / ذخیره به PDF»).
 *
 * بدون هیچ کتابخانهٔ بیرونی: نوار روی یک canvas آفلاین با پالت چاپ (کاغذ سفید،
 * شبکهٔ قرمز) رندر می‌شود، سپس یک صفحهٔ HTML مستقل در iframe ساخته و چاپ می‌شود.
 * ==========================================================================*/

import { ECGPaper } from './paper.js';
import { interpret } from '../core/interpreter.js';
import { computeAxis, qrsPeaks } from '../core/engine.js';
import { faNum } from './kit.js';

const leadOrder = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

/** نوار را روی یک canvas آفلاین با پالت چاپ رندر و به dataURL تبدیل می‌کند. */
export function ecgPrintImage(res, { width = 1080 } = {}) {
  const holder = document.createElement('div');
  holder.style.cssText = `position:fixed;left:-12000px;top:0;width:${width}px;pointer-events:none;opacity:0`;
  const cv = document.createElement('canvas');
  cv.style.width = width + 'px';
  holder.appendChild(cv);
  document.body.appendChild(holder);
  const paper = new ECGPaper(cv);
  paper.theme = 'light';
  paper.setData(res, { layout: '12', paperSpeed: 25, mmPerMv: 10 });
  paper.draw({ cursorMs: null });
  const url = cv.toDataURL('image/png');
  paper.destroy();
  holder.remove();
  return url;
}

function metrics(res) {
  const qb = res.beats.filter((b) => b.qrsOnset != null);
  const rrs = qb.slice(1).map((b, i) => b.qrsOnset - qb[i].qrsOnset).filter((x) => x > 100).sort((a, b) => a - b);
  const rr = rrs.length ? rrs[Math.floor(rrs.length / 2)] : null;
  const hr = rr ? 60000 / rr : 0;
  const b = qb.find((x) => x.pOnset != null && x.qrsOnset > 400) || qb.find((x) => x.qrsOnset > 400) || qb[0] || {};
  const qtc = b.qt && rr ? b.qt / Math.sqrt(rr / 1000) : null;
  const ax = computeAxis(res);
  const pk = qrsPeaks(res);
  const num = (v, d = 0) => (v == null || !Number.isFinite(v) ? '—' : faNum(v.toFixed(d)));
  return {
    hr: num(hr), rr: num(rr), pr: num(b.pr), qrs: num(b.qrs), qt: num(b.qt),
    qtc: num(qtc), pDur: b.pOnset != null ? num(b.pEnd - b.pOnset) : '—',
    axis: ax ? num(ax.angle) + '°' : '—', axisCat: ax ? (/چپ/.test(ax.cat.fa) ? 'چپ' : /راست/.test(ax.cat.fa) ? 'راست'
      : /طبیعی/.test(ax.cat.fa) ? 'طبیعی' : ax.cat.fa.replace(/\s*\(.*\)/, '')) : '—',
    rv5: pk.V5 ? faNum(pk.V5.max.toFixed(2)) : '—', sv1: pk.V1 ? faNum(Math.abs(pk.V1.min).toFixed(2)) : '—',
  };
}

/**
 * @param {object} o
 * @param {object} o.res         خروجی renderECG
 * @param {object} [o.meta]      {patient, age, sex, id, indication, note}
 * @param {string} [o.rhythmFa]  نام ریتم نمایشی
 * @param {string} [o.patternFa] نام الگو (اگر از کتابخانه آمده باشد)
 * @param {string} [o.appName]
 */
export function buildReportHTML({ res, meta = {}, rhythmFa = '', patternFa = '', appName = 'آزمایشگاه مجازی قلب و ECG' }) {
  const img = ecgPrintImage(res);
  const m = metrics(res);
  const r = interpret(res, {});
  const now = new Date();
  const date = now.toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const time = now.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
  const sevColor = { normal: '#0f7a5f', warn: '#a4571b', crit: '#a11d2b', info: '#3b4a8f' };
  const sevLabel = { normal: 'طبیعی', warn: 'هشدار', crit: 'بحـرانی', info: 'اطلاع' };

  const findings = r.findings.map((f) => `
    <tr>
      <td class="g"><span class="dot" style="background:${sevColor[f.severity] || '#555'}"></span>${f.group}</td>
      <td><b>${f.label}</b><div class="d">${f.detail || ''}</div></td>
      <td class="ev">${f.evidence || ''}</td>
    </tr>`).join('');

  const row = (k, v, u = '') => `<div class="cell"><span class="k">${k}</span><span class="v">${v}${u ? ' <em>' + u + '</em>' : ''}</span></div>`;

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>گزارش ECG — ${meta.patient || 'بیمار'}</title>
<style>
  @page { size: A4 portrait; margin: 12mm 10mm; }
  * { box-sizing: border-box; }
  body { font-family: Tahoma, "Segoe UI", system-ui, sans-serif; color:#16202b; margin:0; background:#fff;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet { width:100%; }
  header { display:flex; align-items:flex-start; gap:14px; border-bottom:2.5px solid #12405c; padding-bottom:10px; }
  .logo { width:46px; height:46px; border-radius:12px; background:#0f2b3d; color:#2fe0c2; display:flex;
          align-items:center; justify-content:center; font-size:22px; font-weight:700; }
  h1 { font-size:16pt; margin:0 0 2px; letter-spacing:-.2px; }
  .sub { font-size:8.5pt; color:#5b6b7c; }
  .meta { margin-inline-start:auto; text-align:left; font-size:8.5pt; color:#42515f; line-height:1.9 }
  .pt { display:grid; grid-template-columns:repeat(4,1fr); gap:6px 14px; margin:12px 0 10px;
        padding:9px 12px; border:1px solid #d8e0e7; border-radius:8px; background:#f8fafb; font-size:9pt; }
  .pt .lab { color:#6b7a89; font-size:7.5pt; display:block }
  .pt .val { font-weight:700 }
  h2 { font-size:10.5pt; margin:14px 0 6px; color:#12405c; border-inline-start:4px solid #2fe0c2; padding-inline-start:7px; }
  .strip { width:100%; border:1px solid #cfd8e0; border-radius:6px; display:block; }
  .cap { font-size:7.5pt; color:#6b7a89; margin-top:4px; }
  .grid { display:grid; grid-template-columns:repeat(5,1fr); gap:5px 8px; margin-top:6px; }
  .cell { border:1px solid #e2e8ee; border-radius:6px; padding:5px 7px; display:flex; justify-content:space-between;
          align-items:baseline; font-size:8.5pt; background:#fbfcfd; white-space:nowrap; gap:6px; }
  .cell .v { overflow:hidden; text-overflow:ellipsis }
  .cell .k { color:#6b7a89; font-size:7.5pt }
  .cell .v { font-weight:700; font-family:ui-monospace, monospace }
  .cell em { font-style:normal; font-weight:400; color:#6b7a89; font-size:7pt }
  table { width:100%; border-collapse:collapse; font-size:8.5pt; margin-top:4px; }
  td { padding:5px 6px; border-bottom:1px solid #e8edf2; vertical-align:top; }
  td.g { white-space:nowrap; color:#42515f; width:22%; }
  td.ev { white-space:nowrap; font-family:ui-monospace, monospace; color:#5b6b7c; font-size:7.5pt; width:16%; }
  .dot { width:7px; height:7px; border-radius:50%; display:inline-block; margin-inline-end:5px; }
  .d { color:#6b7a89; font-size:7.5pt; margin-top:1px; line-height:1.6 }
  footer { margin-top:18px; border-top:1px solid #d8e0e7; padding-top:8px; font-size:7.5pt; color:#6b7a89;
           display:flex; justify-content:space-between; gap:12px; }
  .warn { background:#fff8e8; border:1px solid #f0dcae; border-radius:6px; padding:7px 10px;
          font-size:8pt; color:#7a5a17; margin-top:10px }
  .sig { margin-top:26px; display:flex; gap:40px; font-size:8.5pt; color:#42515f }
  .sig div { flex:1; border-top:1px dashed #9fb0bf; padding-top:5px; text-align:center }
</style></head>
<body><div class="sheet">
  <header>
    <div class="logo">♥</div>
    <div>
      <h1>گزارش الکتروکاردیوگرام</h1>
      <div class="sub">${appName} · ۱۲ لید · ۲۵ mm/s · ۱۰ mm/mV · فیلتر ۰٫۰۵–۱۵۰ Hz</div>
    </div>
    <div class="meta">
      تاریخ: ${date}<br>ساعت: ${time}<br>شمارهٔ گزارش: ${String(Math.floor(Math.random() * 900000) + 100000)}
    </div>
  </header>

  <div class="pt">
    <div><span class="lab">نام بیمار</span><span class="val">${meta.patient || '—'}</span></div>
    <div><span class="lab">سن</span><span class="val">${meta.age || '—'}</span></div>
    <div><span class="lab">جنس</span><span class="val">${meta.sex || '—'}</span></div>
    <div><span class="lab">کد پرونده</span><span class="val">${meta.id || '—'}</span></div>
    <div style="grid-column:span 2"><span class="lab">اندیکاسیون</span><span class="val">${meta.indication || '—'}</span></div>
    <div style="grid-column:span 2"><span class="lab">ریتم / الگو</span><span class="val">${patternFa || rhythmFa || '—'}</span></div>
  </div>

  <h2>نوار ۱۲ لید</h2>
  <img class="strip" src="${img}" alt="نوار الکتروکاردیوگرام ۱۲ لید">
  <div class="cap">لیدهای اندامی در ستون اول و دوم، لیدهای پیش‌قلبی در ستون سوم و چهارم؛ ردیف آخر نوار ریتم (لید II).</div>

  <h2>اندازه‌گیری‌ها</h2>
  <div class="grid">
    ${row('ضربان', m.hr, 'bpm')}${row('RR', m.rr, 'ms')}${row('PR', m.pr, 'ms')}${row('QRS', m.qrs, 'ms')}
    ${row('QT', m.qt, 'ms')}${row('QTc', m.qtc, 'ms')}${row('مدت P', m.pDur, 'ms')}${row('محور', m.axis, m.axisCat)}
    ${row('R در V5', m.rv5, 'mV')}${row('S در V1', m.sv1, 'mV')}
  </div>

  <h2>تفسیر ماشینی (آموزشی)</h2>
  <table>${findings}</table>

  <div class="warn">
    این گزارش با یک <b>مدل شبیه‌سازی دایپل قلبی</b> تولید شده و برای آموزش و تمرین تفسیر است؛
    جایگزین نوار ثبت‌شده از دستگاه یا تفسیر متخصص بالینی نیست.
  </div>

  <div class="sig">
    <div>نام و مهر پزشک</div>
    <div>امضای گیرنده</div>
  </div>

  <footer>
    <span>${appName} · نسخهٔ ۰٫۲ · خروجی خودکار</span>
    <span>${leadOrder.length} لید · نمونه‌برداری ۵۰۰ Hz · تولید مدل‌محور</span>
  </footer>
</div></body></html>`;
}

/** هر صفحهٔ HTML مستقلی را در iframe چاپ می‌کند (بدون popup blocker). */
export function printHTML(html) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:900px;height:1200px;border:0;opacity:0';
  frame.srcdoc = html;
  frame.onload = () => {
    try {
      const w = frame.contentWindow;
      w.focus();
      // صبر کوتاه تا تصویر نوار کامل رندر شود
      setTimeout(() => { w.print(); setTimeout(() => frame.remove(), 1500); }, 320);
    } catch (e) {
      frame.remove();
    }
  };
  document.body.appendChild(frame);
  return html;
}

/** گزارش ECG را می‌سازد و چاپ می‌کند. */
export function printReport(opts) {
  return printHTML(buildReportHTML(opts));
}

/**
 * برگه‌ی چاپی مقایسه — دو الگو روی یک صفحه A4، با نوار هر دو و جدول مقایسه.
 * @param {object} o {a:{fa,desc,features,trap}, b:..., stripA:dataURL, stripB:dataURL, rows:[{fa, a, b, delta}]}
 */
export function buildCompareHTML({ a, b, stripA, stripB, rows = [], appName = 'آزمایشگاه مجازی قلب و ECG' }) {
  const now = new Date();
  const date = now.toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const card = (p, color) => `
    <div class="cp">
      <div class="cp-h"><span class="dot" style="background:${color}"></span>${p.fa}</div>
      <div class="cp-d">${p.desc}</div>
      <ul class="cp-f">${(p.features || []).map((f) => `<li>${f}</li>`).join('')}</ul>
      ${p.trap ? `<div class="cp-t"><b>دام:</b> ${p.trap}</div>` : ''}
    </div>`;
  const tableRows = rows.map((r) => `
    <tr>
      <td class="g">${r.fa}</td>
      <td class="ma" style="color:#0a6f8f">${r.a == null ? '—' : r.a}</td>
      <td class="mb" style="color:#b4530a">${r.b == null ? '—' : r.b}</td>
      <td class="md">${r.delta == null ? '—' : r.delta}</td>
    </tr>`).join('');
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>برگهٔ مقایسه — ${a.fa} ↔ ${b.fa}</title>
<style>
  @page { size: A4 portrait; margin: 11mm 10mm; }
  * { box-sizing: border-box; }
  body { font-family: Tahoma, "Segoe UI", system-ui, sans-serif; color:#16202b; margin:0; background:#fff;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet { width:100%; }
  header { display:flex; align-items:flex-start; gap:14px; border-bottom:2.5px solid #12405c; padding-bottom:9px; }
  .logo { width:46px; height:46px; border-radius:12px; background:#0f2b3d; color:#2fe0c2; display:flex;
          align-items:center; justify-content:center; font-size:22px; font-weight:700; }
  h1 { font-size:15pt; margin:0 0 2px; }
  .sub { font-size:8.5pt; color:#5b6b7c; }
  h2 { font-size:10.5pt; margin:13px 0 6px; color:#12405c; border-inline-start:4px solid #2fe0c2; padding-inline-start:7px; }
  .strip { width:100%; border:1px solid #cfd8e0; border-radius:6px; display:block; }
  .cap { font-size:7.5pt; color:#6b7a89; margin-top:4px; }
  .cp-pair { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:6px; }
  .cp { border:1px solid #d8e0e7; border-radius:8px; padding:9px 11px; background:#f8fafb; font-size:8.5pt; }
  .cp-h { font-weight:700; font-size:9.5pt; margin-bottom:4px; }
  .cp-d { color:#42515f; line-height:1.7; }
  .cp-f { margin:5px 0 0; padding-inline-start:14px; color:#42515f; line-height:1.7 }
  .cp-f li { margin-bottom:2px; }
  .cp-t { margin-top:5px; font-size:7.5pt; color:#7a5a17; background:#fff8e8; border:1px solid #f0dcae;
          border-radius:6px; padding:5px 7px; line-height:1.6 }
  table { width:100%; border-collapse:collapse; font-size:8.5pt; }
  td, th { padding:5px 6px; border-bottom:1px solid #e8edf2; }
  th { color:#5b6b7c; font-size:8pt; }
  td.g { color:#42515f; }
  td.ma, td.mb, td.md { text-align:center; font-family:ui-monospace,monospace; }
  .legend { font-size:7.5pt; color:#6b7a89; display:flex; gap:14px; margin-top:6px; }
  .legend i { display:inline-block; width:9px; height:9px; border-radius:3px; margin-inline-end:5px; }
  footer { margin-top:16px; border-top:1px solid #d8e0e7; padding-top:7px; font-size:7.5pt; color:#6b7a89; }
</style></head>
<body><div class="sheet">
  <header>
    <div class="logo">♥</div>
    <div>
      <h1>برگهٔ مقایسهٔ الگوهای ECG</h1>
      <div class="sub">${appName} · دو الگو روی یک صفحه · آموزشی</div>
    </div>
    <div class="sub" style="margin-inline-start:auto">تاریخ: ${date}</div>
  </header>

  <h2>نوار A ↔ B</h2>
  <img class="strip" src="${stripA}" alt="نوار الگو A">
  <img class="strip" src="${stripB}" alt="نوار الگو B">
  <div class="legend"><span><i style="background:#0a6f8f"></i>الگوی A — ${a.fa}</span><span><i style="background:#b4530a"></i>الگوی B — ${b.fa}</span></div>

  <h2>جدول مقایسه</h2>
  <table>
    <thead><tr><th style="text-align:right">پارامتر</th><th>A</th><th>B</th><th>Δ</th></tr></thead>
    <tbody>${tableRows}</tbody>
  </table>

  <h2>دو الگو، دو روایت</h2>
  <div class="cp-pair">${card(a, '#0a6f8f')}${card(b, '#b4530a')}</div>

  <div class="cp-t" style="margin-top:10px">
    این برگه با یک <b>مدل شبیه‌سازی دایپل قلبی</b> تولید شده و برای آموزش و تمرین تفسیر است؛
    جایگزین نوار ثبت‌شده از دستگاه یا تفسیر متخصص بالینی نیست.
  </div>

  <footer>${appName} · خروجی خودکار · مقایسهٔ آموزشی</footer>
</div></body></html>`;
}

/** برگه comparison را می‌سازد و چاپ می‌کند. */
export function printCompare(opts) {
  return printHTML(buildCompareHTML(opts));
}

/**
 * برگه‌ی خلاصه پیشرفت کیس — عملکرد کاربر در بانک کیس به‌صورت گزارشی.
 * @param {object} o {stats:{total,done,avg}, cases:[{title, level, focus, done, tries, best}], appName}
 */
export function buildProgressHTML({ stats = {}, cases = [], appName = 'آزمایشگاه مجازی قلب و ECG' }) {
  const now = new Date();
  const date = now.toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const pct = (v) => faNum((v * 100).toFixed(0)) + '٪';
  const row = cases.map((c) => `
    <tr>
      <td class="t">${c.title}</td>
      <td class="c">${c.level}</td>
      <td class="c">${c.focus}</td>
      <td class="n">${c.done ? pct(c.done) : '—'}</td>
      <td class="n">${c.tries || 0}</td>
      <td class="b">${c.best != null ? faNum(c.best) : '—'}</td>
    </tr>`).join('');
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>خلاصهٔ پیشرفت کیس — ${appName}</title>
<style>
  @page { size: A4 portrait; margin: 11mm 10mm; }
  * { box-sizing: border-box; }
  body { font-family: Tahoma, "Segoe UI", system-ui, sans-serif; color:#16202b; margin:0; background:#fff;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  header { display:flex; align-items:flex-start; gap:14px; border-bottom:2.5px solid #12405c; padding-bottom:9px; }
  .logo { width:46px; height:46px; border-radius:12px; background:#0f2b3d; color:#2fe0c2; display:flex;
          align-items:center; justify-content:center; font-size:22px; font-weight:700; }
  h1 { font-size:15pt; margin:0 0 2px; }
  .sub { font-size:8.5pt; color:#5b6b7c; }
  .stats { display:grid; grid-template-columns:repeat(4,1fr); gap:6px 12px; margin:11px 0;
           padding:9px 12px; border:1px solid #d8e0e7; border-radius:8px; background:#f8fafb; }
  .stat { text-align:center; }
  .stat .v { font-size:14pt; font-weight:700; color:#12405c; font-family:ui-monospace,monospace }
  .stat .l { font-size:7.5pt; color:#6b7a89; margin-top:2px }
  table { width:100%; border-collapse:collapse; font-size:8.5pt; }
  th, td { padding:4px 6px; border-bottom:1px solid #e8edf2; }
  th { color:#5b6b7c; font-size:8pt; }
  td.t { text-align:right; } td.c, td.n, td.b { text-align:center; font-family:ui-monospace,monospace }
  td.n.done { color:#0f7a5f; font-weight:700 }
  footer { margin-top:14px; border-top:1px solid #d8e0e7; padding-top:7px; font-size:7.5pt; color:#6b7a89; }
</style></head>
<body>
  <header>
    <div class="logo">♥</div>
    <div>
      <h1>خلاصهٔ پیشرفت — بانک کیس</h1>
      <div class="sub">${appName} · عملکرد محلیِ شما</div>
    </div>
    <div class="sub" style="margin-inline-start:auto">تاریخ: ${date}</div>
  </header>

  <div class="stats">
    <div class="stat"><div class="v">${faNum(stats.total || 0)}</div><div class="l">کل کیس</div></div>
    <div class="stat"><div class="v">${faNum(stats.done || 0)}</div><div class="l">کیس کامل‌شده</div></div>
    <div class="stat"><div class="v">${pct(stats.avg || 0)}</div><div class="l">میانگین دقت</div></div>
    <div class="stat"><div class="v">${faNum(stats.tries || 0)}</div><div class="l">تعداد تلاش</div></div>
  </div>

  <table>
    <thead><tr><th style="text-align:right">کیس</th><th>سطح</th><th>تمرکز</th><th>پیشرفت</th><th>تلاش</th><th>بهترین</th></tr></thead>
    <tbody>${row}</tbody>
  </table>

  <footer>${appName} · پیشرفت در دستگاه شما ذخیره شده · خروجی خودکار</footer>
</body></html>`;
}

/** برگه خلاصه پیشرفت را می‌سازد و چاپ می‌کند. */
export function printProgress(opts) {
  return printHTML(buildProgressHTML(opts));
}
