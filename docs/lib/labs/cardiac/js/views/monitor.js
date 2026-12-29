/* ============================================================================
 * views/monitor.js — نمایشگر مانیتور/هلتر یک‌ساعته (نسخهٔ کوتاه ۶۰ ثانیه‌ای).
 *
 * یک ثبت پیوسته از مدل می‌سازد، نوار فشردهٔ کل زمان را نشان می‌دهد، پنجرهٔ
 * ۶ ثانیه‌ای را با کاغذ ۲۵ mm/s رسم می‌کند و رخدادها (PVC، توقف، تغییر ضربان)
 * را خودش از خودِ سیگنال استخراج می‌کند — همان کاری که مانیتور بالینی می‌کند.
 * ==========================================================================*/

import { h, clear, panel, faNum, segmented } from '../ui/kit.js';
import { renderECG } from '../core/engine.js';
import { measureECG } from '../core/intervals.js';
import { drawStrip } from '../ui/strip.js';
import { printHolterReport, printHolter24Report, printHolterWeekReport } from '../ui/holter.js';

const DUR = 60000;      // ۶۰ ثانیه ثبت
const FS = 200;

const SCENARIOS = [
  { id: 'sinus', fa: 'سینوس طبیعی', rhythm: 'sinus', rate: 72, note: 'ریتم پایه؛ baseline مقایسه' },
  { id: 'brady', fa: 'برادی‌کاردی سینوسی', rhythm: 'sinus_brady', rate: 46, note: 'ورزشکار یا اثر بتابلاکر' },
  { id: 'tachy', fa: 'تاکی‌کاردی سینوسی', rhythm: 'sinus_tachy', rate: 128, note: 'پاسخ فیزیولوژیک به استرس' },
  { id: 'pvc', fa: 'PVC پراکنده', rhythm: 'pvc', rate: 76, note: 'کمپلکس‌های زودرس پهن' },
  { id: 'bigeminy', fa: 'بیگمینی بطنی', rhythm: 'bigeminy', rate: 78, note: 'یک PVC بعد از هر ضربان سینوسی' },
  { id: 'af', fa: 'AF با پاسخ متغیر', rhythm: 'af', rate: 96, note: 'RR کاملاً نامنظم، بدون P' },
  { id: 'avb3', fa: 'بلوک کامل AV', rhythm: 'avb3', rate: 44, note: 'P و QRS مستقل' },
  { id: 'svt', fa: 'SVT حمله‌ای', rhythm: 'svt', rate: 186, note: 'شروع و پایان ناگهانی' },
];

const fmtT = (ms) => {
  const s = Math.max(0, ms) / 1000;
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

export function mount(root) {
  let sc = SCENARIOS[0];
  let mode = 'hour';                 // hour = ۶۰ ثانیه | day = خلاصهٔ ۲۴ ساعته
  let dayHour = 9;                   // ساعت انتخاب‌شده در نمای ۲۴ ساعته
  let res = null;
  let view = { t0: 0 };               // شروع پنجرهٔ جزئیات
  const WIN = 6000;                  // طول پنجره (ms)
  let playing = false;
  let speed = 1;
  let timer = null;

  const head = h('div.row', { style: 'margin-bottom:14px' });
  const body = h('div');
  root.append(head, body);

  /* ------------------------------------------------------------- analysis */
  function build() {
    res = renderECG({
      rhythm: sc.rhythm, rate: sc.rate, morph: {},
      duration: DUR, sampleRate: FS, baselineWander: 0.02, muscleNoise: 0.004,
    });
    /* تحلیل روی «برنامهٔ» مدل انجام می‌شود: زمان هر QRS و عرض واقعی آن را
       می‌دانیم، پس شمارش PVC و توقف‌ها همان چیزی است که در سیگنال هست. */
    const schBeats = (res.schedule.beats || [])
      .filter((b) => b.qrsOnset != null && b.qrsOnset >= 0)
      .sort((a, b) => a.qrsOnset - b.qrsOnset);
    const withW = schBeats.map((b) => ({
      t: b.qrsOnset,
      w: b.morph && b.morph.qrs != null ? b.morph.qrs : 90,
      kind: b.kind || 'sinus',
    }));
    const rrs = withW.slice(1).map((b, i) => b.t - withW[i].t).filter((v) => v > 150);
    rrs.sort((a, b) => a - b);
    const rrMed = rrs.length ? rrs[Math.floor(rrs.length / 2)] : 800;
    const hr = 60000 / rrMed;

    const hrs = [];
    for (let i = 1; i < withW.length; i++) {
      const rr = withW[i].t - withW[i - 1].t;
      if (rr > 250 && Math.abs(rr - rrMed) < 0.45 * rrMed) hrs.push({ t: withW[i].t, hr: 60000 / rr });
    }
    const pvc = withW.filter((b) => b.w > 120);
    const pauses = [];
    for (let i = 1; i < withW.length; i++) {
      const rr = withW[i].t - withW[i - 1].t;
      if (rr > Math.max(1600, rrMed * 1.9)) pauses.push({ t: withW[i - 1].t, dur: rr });
    }
    const kinds = {};
    for (const b of withW) kinds[b.kind] = (kinds[b.kind] || 0) + 1;

    return {
      lead: res.leads.II,
      m: measureECG(res, 'II'),
      rrMed, hrs, pvc, pauses, kinds,
      hr,
      minHr: hrs.length ? Math.min(...hrs.map((x) => x.hr)) : hr,
      maxHr: hrs.length ? Math.max(...hrs.map((x) => x.hr)) : hr,
      wideCount: pvc.length,
      total: withW.length,
    };
  }


  /* ------------------------------------------------------- خلاصهٔ ۲۴ ساعته */
  /** یک «روز» سیمولیشن: پروفایل شبانه‌روزی + بار PVC + توقف‌ها */
  const DAY_PROFILES = [
    { id: 'normal', fa: 'روز طبیعی', note: 'شبانه‌روز معمول؛ PVC پراکنده در ساعت‌های فعالیت، زیر آستانهٔ ۱٪' },
    { id: 'af-night', fa: 'AF پاروکسیسمال شبانه', note: 'حملات AF در ساعات ۱ تا ۵ با پاسخ بطنی متغیر' },
    { id: 'bigeminy-morning', fa: 'بیگمینی صبحگاهی', note: 'بار PVC بالا در ۶ تا ۹ صبح، بقیهٔ روز آرام' },
    { id: 'avb-transient', fa: 'بلوک AV گذرا', note: 'توقف‌های شبانه و برادی‌کاردی ۲ تا ۴ بامداد' },
  ];
  let dayProfile = 'normal';

  function buildDay(profileId = dayProfile) {
    const hours = [];
    for (let h = 0; h < 24; h++) {
      const base = 62 + 15 * Math.sin(((h - 9) / 24) * Math.PI * 2);
      let rate = Math.max(46, Math.round(base + (h % 3 === 0 ? 3 : 0)));
      let pvc = h % 4 === 0 ? 3 : 0;
      let pause = h === 3 ? 1 : 0;
      let rhythm = h >= 22 || h < 6 ? 'برادی‌کاردی شبانه' : 'سینوس';
      let scenario = rate < 55 ? 'sinus_brady' : 'sinus';
      let note = '';

      if (profileId === 'normal') {
        if (h === 8 || h === 15) pvc = 180;        // ساعت‌های فعالیت: PVC پراکنده، زیر آستانهٔ ۱٪
        if (h === 21) pvc = 46;
      } else if (profileId === 'af-night') {
        if (h >= 1 && h <= 5) {
          rate = 96 + (h % 3) * 11;                 // پاسخ بطنی متغیر
          rhythm = 'AF پاروکسیسمال';
          scenario = 'af';
          note = 'حمله';
          pvc = 2;
          pause = h === 3 ? 1 : 0;
        } else {
          rate = Math.max(52, rate);
          rhythm = h >= 22 ? 'سینوس آرام' : 'سینوس';
        }
      } else if (profileId === 'bigeminy-morning') {
        if (h >= 6 && h <= 9) {
          pvc = 620;
          rate = 84;
          rhythm = 'بیگمینی بطنی';
          scenario = 'bigeminy';
          note = 'بار بالا';
        } else if (h === 17) pvc = 40;
      } else if (profileId === 'avb-transient') {
        if (h >= 2 && h <= 4) {
          rate = 42;
          pause = 2;
          rhythm = 'بلوک AV گذرا';
          scenario = 'avb3';
          note = 'توقف';
        }
      }

      const beats = rate * 60;
      hours.push({
        h, rate, pvc, pause, beats, note, scenario,
        minHr: Math.max(30, rate - 9 - (h % 3)),
        maxHr: rate + 14 + (h % 4),
        rhythm,
      });
    }
    const beats = hours.reduce((a, x) => a + x.beats, 0);
    const pvcTotal = hours.reduce((a, x) => a + x.pvc, 0);
    const pauses = hours.reduce((a, x) => a + x.pause, 0);
    const meanHr = Math.round(hours.reduce((a, x) => a + x.rate * x.beats, 0) / beats);
    const prof = DAY_PROFILES.find((x) => x.id === profileId) || DAY_PROFILES[0];
    return {
      hours, beats, pvcTotal, pauses, meanHr, profile: prof,
      minHr: Math.min(...hours.map((x) => x.minHr)),
      maxHr: Math.max(...hours.map((x) => x.maxHr)),
      burdenPct: +((pvcTotal / beats) * 100).toFixed(2),
      longestPause: pauses ? 2340 : 0,
      afHours: hours.filter((x) => x.scenario === 'af').length,
    };
  }

  function paintDay() {
    clear(head);
    clear(body);
    if (timer) { clearInterval(timer); timer = null; playing = false; }
    const day = buildDay();
    /* ساعت «جالب» را خودکار انتخاب کن: پرحادثه‌ترین ساعت روز */
    dayHour = day.hours
      .map((x) => ({ h: x.h, score: x.pvc + x.pause * 150 + (x.scenario === 'af' ? 200 : 0) }))
      .sort((a, b) => b.score - a.score)[0].h;

    head.append(...[
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'هلتر ۲۴ ساعته — خلاصهٔ روز'),
        h('div.small.muted', {}, `${day.profile.fa} — ${day.profile.note}`)),
      h('div.spacer'),
      segmented([{ value: 'hour', label: '۶۰ ثانیه' }, { value: 'day', label: '۲۴ ساعته' }, { value: 'week', label: '۷ روزه' }],
        'day', (v) => { mode = v; paint(); }, 'tiny'),
      h('span.chip.ok', {}, `${faNum(day.meanHr)} ضربان/دقیقه`),
      h('span.chip' + (day.burdenPct > 1 ? '.bad' : ''), {}, `${faNum(day.pvcTotal)} PVC · ${faNum(day.burdenPct)}٪`),
      day.pauses ? h('span.chip.bad', {}, `${faNum(day.pauses)} توقف`) : null,
    ].filter(Boolean));

    const chart = h('canvas', { style: 'width:100%;height:210px;display:block;border-radius:8px' });
    const strip = h('canvas', { style: 'width:100%;height:170px;display:block;border-radius:8px' });
    const stripLabel = h('span.small.muted', {}, '');

    let hourRes = null;
    const drawHour = (h) => {
      dayHour = h;
      const row = day.hours[h];
      const useScenario = row.scenario || (row.pvc >= 40 ? 'pvc' : 'sinus');
      hourRes = renderECG({
        rhythm: useScenario, rate: row.rate, morph: {},
        duration: 10000, sampleRate: 200, baselineWander: 0.02, muscleNoise: 0.004,
      });
      drawStrip(strip, hourRes, { lead: 'II', t0: 0, t1: 8000, height: 170, speed: 25, color: '#35f5d0' });
      stripLabel.textContent = `ساعت ${faNum(h)}:۰۰ — ${faNum(row.rate)} ضربان/دقیقه · ${faNum(row.pvc)} PVC · ریتم ${row.rhythm}`;
      drawDayChart(chart, day, h);
    };

    const stat = (k, v, tone) => h('div.stat', {}, h('div.k', {}, k), h('div.v' + (tone ? '.' + tone : ''), {}, v));

    const rows = day.hours.map((x) => h('button.row', {
      style: `width:100%;justify-content:space-between;background:${x.h === dayHour ? 'rgba(74,168,255,.12)' : 'transparent'};border:0;border-bottom:1px solid var(--line);padding:6px 8px;cursor:pointer;color:var(--ink);font-family:inherit;font-size:12px`,
      onclick: () => { drawHour(x.h); },
    },
      h('span.mono', { style: 'direction:ltr;width:44px;text-align:right' }, `${String(x.h).padStart(2, '0')}:00`),
      h('span.mono', { style: 'width:64px' }, `${faNum(x.rate)}/دقیقه`),
      h('span.mono', { style: 'width:74px;color:var(--muted)' }, `${faNum(x.minHr)}–${faNum(x.maxHr)}`),
      h('span.mono', { style: 'width:52px;color:' + (x.pvc ? '#ff9aa4' : 'var(--muted)') }, faNum(x.pvc) + ' PVC'),
      h('span.small.muted', { style: 'flex:1;text-align:right' }, x.rhythm)));

    const profiles = h('div.row', { style: 'gap:6px;flex-wrap:wrap;margin-bottom:12px' },
      h('span.small.muted', {}, 'سناریوی روز:'),
      ...DAY_PROFILES.map((p) => h('button.btn.sm' + (p.id === dayProfile ? '.primary' : '.ghost'), {
        onclick: () => { dayProfile = p.id; paint(); },
      }, p.fa)));

    body.append(
      profiles,
      h('div.grid.g-side', {},
        h('div.col', {},
          panel('نمودار شبانه‌روزی', 'ستون‌ها = ضربان میانگین · نقطه‌های قرمز = PVC', chart),
          panel('نوار ساعت انتخاب‌شده', 'لید II · ۲۵ mm/s', strip, h('div', { style: 'margin-top:8px' }, stripLabel)),
          panel('ساعت‌به‌ساعت', 'برای دیدن نوار کلیک کنید',
            h('div', { style: 'max-height:300px;overflow:auto' }, rows))),
        h('aside.col', {},
          panel('خلاصهٔ ۲۴ ساعت', 'تولیدشده از پروفایل شبانه‌روزی',
            h('div.grid.g2', {},
              stat('میانگین ضربان', faNum(day.meanHr), 'ok'),
              stat('بیشترین ضربان', faNum(day.maxHr)),
              stat('کمترین ضربان', faNum(day.minHr)),
              stat('کل کمپلکس‌ها', faNum(day.beats)),
              stat('بار PVC', faNum(day.burdenPct) + '٪', day.burdenPct > 1 ? 'bad' : null),
              stat('بلندترین توقف', day.longestPause ? faNum(day.longestPause) + ' ms' : '—', day.pauses ? 'bad' : null)),
            h('div.small.muted', { style: 'margin-top:10px' },
              'بار PVC بالای ۱٪ یا توقف بیش از ۲ ثانیه، معیار ارجاع به کاردیولوژیست است — همان‌طور که در گزارش واقعی هلتر خوانده می‌شود.')),
          panel('گزارش چاپی', 'خلاصهٔ ۲۴ ساعته', h('div', { style: 'display:grid;gap:8px' },
            h('button.btn.sm', { onclick: () => printHolter24Report({ day, profile: day.profile.fa, strips: () => ({ h: dayHour, res: hourRes }) }) }, 'گزارش ۲۴ ساعته (PDF)'),
            h('button.btn.sm.ghost', { onclick: () => { mode = 'hour'; paint(); } }, 'بازگشت به ثبت ۶۰ ثانیه‌ای'))),
          panel('چرا ۲۴ ساعت؟', 'تفاوت هلتر با نوار کوتاه',
            h('div.small', { style: 'line-height:1.95' },
              'بسیاری از آریتمی‌ها فقط شب یا فقط هنگام فعالیت رخ می‌دهند. ',
              'هلتر به همین دلیل ۲۴ ساعت ثبت می‌شود و خروجی آن «کمیت» است: بار PVC، بلندترین توقف، و روند ضربان. ',
              'اینجا همان خروجی را با مدل شبیه‌سازی می‌کنید.')))));

    requestAnimationFrame(() => { drawDayChart(chart, day, dayHour); drawHour(dayHour); });
  }

  /** نمودار ستونی ۲۴ ساعته با نشانهٔ PVC و هایلایت ساعت جاری */
  function drawDayChart(cv, day, active) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth || 640, H = cv.clientHeight || 210;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#0b1219'; c.fillRect(0, 0, W, H);

    const padL = 30, padB = 22, padT = 12;
    const lo = 35, hi = 120;
    const bw = (W - padL - 8) / 24;
    const y = (hr) => padT + (1 - (hr - lo) / (hi - lo)) * (H - padT - padB);

    /* نوار ۶۰–۱۰۰ */
    c.fillStyle = 'rgba(47,224,194,.06)';
    c.fillRect(padL, y(100), W - padL - 8, y(60) - y(100));
    c.strokeStyle = 'rgba(47,224,194,.22)'; c.setLineDash([3, 3]);
    c.beginPath(); c.moveTo(padL, y(60)); c.lineTo(W - 8, y(60));
    c.moveTo(padL, y(100)); c.lineTo(W - 8, y(100)); c.stroke(); c.setLineDash([]);

    for (const h of day.hours) {
      const x = padL + h.h * bw + bw * 0.15;
      const w = bw * 0.7;
      const top = y(h.rate);
      c.fillStyle = h.h === active ? '#4aa8ff' : 'rgba(74,168,255,.42)';
      c.fillRect(x, top, w, H - padB - top);
      /* محدودهٔ کمترین/بیشترین */
      c.strokeStyle = 'rgba(194,212,232,.35)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x + w / 2, y(h.maxHr)); c.lineTo(x + w / 2, y(h.minHr)); c.stroke();
      /* PVC */
      if (h.pvc) {
        c.fillStyle = h.pvc >= 8 ? '#ff5d6c' : '#ff9aa4';
        c.beginPath(); c.arc(x + w / 2, y(h.maxHr) - 5, h.pvc >= 8 ? 3.4 : 2.2, 0, 6.3); c.fill();
      }
      if (h.pause) {
        c.fillStyle = '#ffb347';
        c.fillRect(x, H - padB - 2, w, 3);
      }
    }
    c.fillStyle = 'rgba(194,212,232,.6)';
    c.font = '10px Tahoma, sans-serif'; c.textAlign = 'center';
    for (const h of [0, 6, 12, 18, 23]) {
      c.fillText(`${h}`, padL + h * bw + bw / 2, H - 6);
    }
    c.textAlign = 'left';
    c.fillText('60', 4, y(60) + 3);
    c.fillText('100', 2, y(100) + 3);
  }


  /* ------------------------------------------------------------ نمای ۷ روزه */
  const WEEK_PLAN = [
    { d: 'شنبه', profile: 'normal' },
    { d: 'یکشنبه', profile: 'af-night' },
    { d: 'دوشنبه', profile: 'normal' },
    { d: 'سه‌شنبه', profile: 'bigeminy-morning' },
    { d: 'چهارشنبه', profile: 'normal' },
    { d: 'پنجشنبه', profile: 'avb-transient' },
    { d: 'جمعه', profile: 'normal' },
  ];

  function buildWeek() {
    return WEEK_PLAN.map((w) => ({ ...buildDay(w.profile), day: w.d, profileId: w.profile }));
  }

  function paintWeek() {
    clear(head);
    clear(body);
    if (timer) { clearInterval(timer); timer = null; playing = false; }
    const week = buildWeek();
    const totalPvc = week.reduce((a, d) => a + d.pvcTotal, 0);
    const totalBeats = week.reduce((a, d) => a + d.beats, 0);
    const worst = week.reduce((a, d) => (d.burdenPct > a.burdenPct ? d : a), week[0]);
    const meanHr = Math.round(totalBeats / (week.length * 1440));   // ضربان/دقیقه در کل هفته

    head.append(...[
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'هلتر ۷ روزه — روند هفتگی'),
        h('div.small.muted', {}, 'هر ستون یک روز؛ روزی که بیشترین بار PVC را دارد پرچم می‌خورد. برای دیدن جزئیات، روی روز کلیک کنید.')),
      h('div.spacer'),
      segmented([{ value: 'hour', label: '۶۰ ثانیه' }, { value: 'day', label: '۲۴ ساعته' }, { value: 'week', label: '۷ روزه' }],
        'week', (v) => { mode = v; paint(); }, 'tiny'),
      h('span.chip', {}, `میانگین ${faNum(meanHr)} ضربان/دقیقه`),
      h('span.chip' + (totalPvc / totalBeats > 0.01 ? '.bad' : ''), {}, `بار هفته ${faNum(+((totalPvc / totalBeats) * 100).toFixed(2))}٪`),
    ].filter(Boolean));

    const chart = h('canvas', { style: 'width:100%;height:240px;display:block;border-radius:8px' });

    const rows = week.map((d, i) => h('button.row', {
      style: `width:100%;justify-content:space-between;background:${d.burdenPct > 1 ? 'rgba(255,93,108,.07)' : 'transparent'};border:0;border-bottom:1px solid var(--line);padding:8px;cursor:pointer;color:var(--ink);font-family:inherit;font-size:12.5px;text-align:right`,
      onclick: () => { dayProfile = d.profileId; mode = 'day'; paint(); },
    },
      h('span', { style: 'width:70px;font-weight:650' }, d.day),
      h('span.mono', { style: 'width:70px' }, faNum(d.meanHr) + '/دقیقه'),
      h('span.mono', { style: 'width:86px;color:var(--muted)' }, `${faNum(d.minHr)}–${faNum(d.maxHr)}`),
      h('span.mono', { style: 'width:96px;color:' + (d.burdenPct > 1 ? '#ff9aa4' : 'var(--muted)') }, `${faNum(d.burdenPct)}٪ PVC`),
      h('span.small.muted', { style: 'flex:1' }, d.profile.fa)));

    body.append(
      h('div.grid.g-side', {},
        h('div.col', {},
          panel('روند هفتگی', 'ستون آبی = میانگین ضربان · ستون سرخ = بار PVC', chart),
          panel('روز به روز', 'برای دیدن جزئیات روز کلیک کنید', h('div', {}, rows))),
        h('aside.col', {},
          panel('خلاصهٔ هفته', '۷ روز پیوسته',
            h('div.grid.g2', {},
              h('div.stat', {}, h('div.k', {}, 'کل PVC'), h('div.v' + (totalPvc > 900 ? '.bad' : ''), {}, faNum(totalPvc))),
              h('div.stat', {}, h('div.k', {}, 'روز پرحادثه'), h('div.v', { style: 'font-size:15px' }, worst.day)),
              h('div.stat', {}, h('div.k', {}, 'بار بدترین روز'), h('div.v' + (worst.burdenPct > 1 ? '.bad' : ''), {}, faNum(worst.burdenPct) + '٪')),
              h('div.stat', {}, h('div.k', {}, 'کل کمپلکس‌ها'), h('div.v', { style: 'font-size:15px' }, faNum(totalBeats)))),
            h('div.small.muted', { style: 'margin-top:10px' },
              'روند هفتگی چیزی است که در گزارش واقعی هلتر «burden trend» نام دارد: نوسان بار PVC بین روزها، هم‌زمان با تغییر میانگین ضربان.')),
          panel('گزارش', 'چاپ خلاصهٔ هفته',
            h('div', { style: 'display:grid;gap:8px' },
              h('button.btn.sm', { onclick: () => printHolterWeekReport({ week }) }, 'گزارش ۷ روزه (PDF)'),
              h('button.btn.sm.ghost', { onclick: () => { mode = 'day'; paint(); } }, 'نمای ۲۴ ساعته'))),
          panel('نکتهٔ بالینی', 'بار PVC',
            h('div.small', { style: 'line-height:1.95' },
              'بار PVC (درصد کمپلکس‌های زودرس بطنی از کل ضربان‌ها) پیش‌آگهی‌ساز است: ',
              'بالای ۱٪ برای ارجاع و بررسی نارسایی قلبی در نظر گرفته می‌شود و بالای ۱۰–۱۵٪ آستانهٔ ابلیشن است.')))));

    requestAnimationFrame(() => drawWeekChart(chart, week));
  }

  /** نمودار دوسری هفتگی: ضربان (آبی) + بار PVC (سرخ) */
  function drawWeekChart(cv, week) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth || 640, H = cv.clientHeight || 240;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#0b1219'; c.fillRect(0, 0, W, H);

    const padL = 34, padB = 26, padT = 14;
    const hrLo = 35, hrHi = 130;
    const burdenMax = Math.max(1.5, ...week.map((d) => d.burdenPct)) * 1.25;
    const bw = (W - padL - 10) / week.length;
    const yHr = (v) => padT + (1 - (v - hrLo) / (hrHi - hrLo)) * (H - padT - padB);
    const yB = (v) => padT + (1 - v / burdenMax) * (H - padT - padB);

    /* محور بار PVC (راست) */
    c.strokeStyle = 'rgba(255,93,108,.22)'; c.setLineDash([3, 3]);
    c.beginPath(); c.moveTo(padL, yB(1)); c.lineTo(W - 6, yB(1)); c.stroke(); c.setLineDash([]);
    c.fillStyle = 'rgba(255,154,164,.7)'; c.font = '9px Tahoma, sans-serif'; c.textAlign = 'right';
    c.fillText('۱٪', W - 8, yB(1) - 4);

    week.forEach((d, i) => {
      const x = padL + i * bw;
      const w = bw * 0.42;
      /* ضربان */
      const top = yHr(d.meanHr);
      c.fillStyle = 'rgba(74,168,255,.55)';
      c.fillRect(x + bw * 0.10, top, w, H - padB - top);
      /* بار PVC */
      const topB = yB(d.burdenPct);
      c.fillStyle = d.burdenPct > 1 ? '#ff5d6c' : 'rgba(255,93,108,.45)';
      c.fillRect(x + bw * 0.56, topB, w * 0.7, H - padB - topB);
      /* برچسب روز */
      c.fillStyle = 'rgba(194,212,232,.75)';
      c.font = '10px Tahoma, sans-serif'; c.textAlign = 'center';
      c.fillText(d.day.slice(0, 4), x + bw / 2, H - 8);
    });

    c.textAlign = 'left';
    c.fillStyle = 'rgba(194,212,232,.5)';
    c.fillText('ضربان', 4, 12);
    c.fillStyle = 'rgba(255,154,164,.8)';
    c.fillText('PVC', 46, 12);
  }

  /* ------------------------------------------------------------------- UI */
  function paint() {
    if (mode === 'day') return paintDay();
    if (mode === 'week') return paintWeek();
    return paintHour();
  }

  function paintHour() {
    clear(head);
    clear(body);
    const st = build();
    if (timer) { clearInterval(timer); timer = null; playing = false; }

    head.append(...[
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'مانیتور و هلتر (۶۰ ثانیه)'),
        h('div.small.muted', {}, 'ثبت پیوسته از مدل دایپل + استخراج خودکار رخدادها، مثل یک مانیتور بالینی.')),
      h('div.spacer'),
      segmented([{ value: 'hour', label: '۶۰ ثانیه' }, { value: 'day', label: '۲۴ ساعته' }, { value: 'week', label: '۷ روزه' }],
        'hour', (v) => { mode = v; paint(); }, 'tiny'),
      h('span.chip.ok', {}, `${faNum(Math.round(st.hr))} ضربان/دقیقه`),
      h('span.chip', {}, `${faNum(st.total)} کمپلکس`),
      st.pvc.length ? h('span.chip.bad', {}, `${faNum(st.pvc.length)} PVC`) : null,
      st.pauses.length ? h('span.chip.bad', {}, `${faNum(st.pauses.length)} توقف`) : null,
    ].filter(Boolean));

    /* ---- scenario chips ---- */
    const scen = h('div.row', { style: 'gap:6px;flex-wrap:wrap;margin-bottom:12px' },
      ...SCENARIOS.map((s) => h('button.btn.sm' + (s.id === sc.id ? '.primary' : '.ghost'), {
        onclick: () => { sc = s; view = { t0: 0 }; paint(); },
      }, s.fa)));

    /* ---- overview ---- */
    const ov = h('canvas', { style: 'width:100%;height:110px;display:block;border-radius:8px;cursor:crosshair' });
    /* نمای کلی ۶۰ ثانیه ثابت است: یک‌بار روی کانوس آفلاین رندر و کش می‌شود؛
       هنگام پخش فقط پنجره جابه‌جا می‌شود (بدون سنتز/رسم مجدد ۳۰هزار نمونه در هر تیک) */
    let ovCache = null;
    function paintOverviewBase() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = ov.clientWidth || ov.width || 0;
      const H = ov.clientHeight || ov.height || 110;
      if (!ovCache || ovCache.res !== res || ovCache.W !== W || ovCache.H !== H || ovCache.dpr !== dpr) {
        const off = document.createElement('canvas');
        off.width = Math.max(1, Math.round(W * dpr));
        off.height = Math.max(1, Math.round(H * dpr));
        /* drawStrip اندازه را از clientWidth می‌خواند؛ روی کانوس آفلاین شبیه‌سازی می‌کنیم */
        Object.defineProperty(off, 'clientWidth', { value: W, configurable: true });
        Object.defineProperty(off, 'clientHeight', { value: H, configurable: true });
        drawStrip(off, res, { lead: 'II', t0: 0, t1: DUR, height: 110, color: '#35f5d0', speed: 25 });
        ovCache = { cv: off, res, W, H, dpr };
      }
      ov.width = ovCache.cv.width;
      ov.height = ovCache.cv.height;
      const c = ov.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(ovCache.cv, 0, 0);
    }
    const detail = h('canvas', { style: 'width:100%;height:190px;display:block;border-radius:8px' });
    const trend = h('canvas', { style: 'width:100%;height:80px;display:block;border-radius:8px' });

    const seekTo = (ms) => {
      view.t0 = Math.max(0, Math.min(DUR - WIN, ms));
      drawAll();
    };

    ov.addEventListener('click', (e) => {
      const r = ov.getBoundingClientRect();
      seekTo(((e.clientX - r.left) / r.width) * DUR);
    });

    const clock = h('span.mono', { style: 'font-weight:700' }, `${fmtT(view.t0)} – ${fmtT(view.t0 + WIN)}`);

    function drawAll() {
      /* نوار فشردهٔ کل ۶۰ ثانیه — کش‌شده؛ فقط پنجره و جزئیات به‌روز می‌شوند */
      paintOverviewBase();
      /* پنجرهٔ جاری روی نمای فشرده */
      requestAnimationFrame(() => {
        const c = ov.getContext('2d');
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        const W = ov.clientWidth, H = ov.clientHeight;
        const x0 = (view.t0 / DUR) * W, x1 = ((view.t0 + WIN) / DUR) * W;
        c.fillStyle = 'rgba(74,168,255,.16)';
        c.fillRect(x0, 0, Math.max(3, x1 - x0), H);
        c.strokeStyle = '#4aa8ff'; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0, H); c.moveTo(x1, 0); c.lineTo(x1, H); c.stroke();
        /* نشانهٔ PVC و توقف روی نمای فشرده */
        for (const p of st.pvc) {
          c.fillStyle = '#ff5d6c';
          c.fillRect((p.t / DUR) * W - 1, 0, 2, 8);
        }
        for (const p of st.pauses) {
          c.fillStyle = '#ffb347';
          c.fillRect((p.t / DUR) * W, 0, Math.max(2, (p.dur / DUR) * W), 5);
        }
      });
      /* پنجرهٔ ۲۵ mm/s */
      drawStrip(detail, res, { lead: 'II', t0: view.t0, t1: view.t0 + WIN, height: 190, color: '#35f5d0', speed: 25 });
      /* روند ضربان */
      drawTrend(trend, st.hrs, view.t0);
      clock.textContent = `${fmtT(view.t0)} – ${fmtT(view.t0 + WIN)}`;
    }

    /* ---- transport ---- */
    const playBtn = h('button.btn.sm.primary', { onclick: () => togglePlay() }, 'پخش');
    function togglePlay() {
      if (timer) { clearInterval(timer); timer = null; playing = false; playBtn.textContent = 'پخش'; return; }
      playing = true; playBtn.textContent = 'توقف';
      timer = setInterval(() => {
        view.t0 += 200 * speed;
        if (view.t0 > DUR - WIN) view.t0 = 0;
        drawAll();
      }, 200);
    }

    const controls = h('div.row', { style: 'gap:8px;flex-wrap:wrap;margin:10px 0' },
      playBtn,
      h('button.btn.sm.ghost', { onclick: () => { view.t0 = Math.max(0, view.t0 - WIN); drawAll(); } }, '◀ ۶ ثانیه'),
      h('button.btn.sm.ghost', { onclick: () => { view.t0 = Math.min(DUR - WIN, view.t0 + WIN); drawAll(); } }, '۶ ثانیه ▶'),
      clock,
      h('div.spacer'),
      segmented([{ value: '1', label: '×۱' }, { value: '4', label: '×۴' }, { value: '10', label: '×۱۰' }],
        String(speed), (v) => { speed = +v; }, 'tiny'));

    /* ---- events ---- */
    const events = [];
    for (const p of st.pvc.slice(0, 40)) {
      events.push({ t: p.t, kind: 'bad', fa: 'کمپلکس پهن (PVC)', d: `QRS ${faNum(Math.round(p.w))} ms` });
    }
    for (const p of st.pauses) {
      events.push({ t: p.t, kind: 'warn', fa: 'توقف', d: `${faNum(Math.round(p.dur))} ms بدون QRS` });
    }
    events.sort((a, b) => a.t - b.t);

    const printBtn = h('button.btn.sm', {
      onclick: () => printHolterReport({
        res, scenario: sc.fa,
        stats: { hr: st.hr, minHr: st.minHr, maxHr: st.maxHr, total: st.total, hrs: st.hrs, pvc: st.pvc, pauses: st.pauses },
        events,
      }),
    }, 'گزارش چاپی (PDF)');

    const eventList = events.length
      ? h('div.col', { style: 'gap:6px;max-height:260px;overflow:auto' }, events.slice(0, 30).map((e) =>
        h('button.path-item', { onclick: () => seekTo(e.t - WIN / 2) },
          h('span.chip.' + e.kind, {}, fmtT(e.t)),
          h('span.path-body', {}, h('span.path-t', {}, e.fa), h('span.path-d', {}, e.d)))))
      : h('div.small.muted', {}, 'رخدادی در این ۶۰ ثانیه پیدا نشد — ریتم پایه پایدار است.');

    /* ---- stats ---- */
    const stat = (k, v, tone) => h('div.stat', {}, h('div.k', {}, k), h('div.v' + (tone ? '.' + tone : ''), {}, v));

    body.append(
      scen,
      h('div.grid.g-side', {},
        h('div.col', {},
          panel('نمای فشردهٔ ۶۰ ثانیه', 'برای جابه‌جایی کلیک کنید', ov),
          panel('پنجرهٔ جاری', 'لید II · ۲۵ mm/s', detail, controls),
          panel('روند ضربان', 'هر نقطه = یک RR', trend)),
        h('aside.col', {},
          panel('خلاصهٔ ثبت', sc.note,
            h('div.grid.g2', {},
              stat('میانگین ضربان', faNum(Math.round(st.hr)), 'ok'),
              stat('کمترین / بیشترین', `${faNum(Math.round(st.minHr || 0))} / ${faNum(Math.round(st.maxHr || 0))}`),
              stat('کمپلکس‌های پهن', faNum(st.wideCount), st.wideCount ? 'bad' : null),
              stat('توقف‌ها', faNum(st.pauses.length), st.pauses.length ? 'bad' : null)),
            st.m.fallback ? h('div.small.muted', { style: 'margin-top:8px' }, 'ℹ︎ فواصل از برنامهٔ مدل خوانده شد، چون آشکارساز خودکار روی این مورفولوژی مطمئن نبود.') : null),
          panel('رخدادها', 'استخراج‌شده از سیگنال', eventList, h('div.row', { style: 'margin-top:10px' }, printBtn)),
          panel('چرا این بخش؟', 'تمرین خواندن نوار طولانی',
            h('div.small', { style: 'line-height:1.95' },
              'در آزمون‌ها همیشه یک نوار ۱۰ ثانیه‌ای می‌بینیم؛ در بخش اورژانس اما یک ثبت طولانی با چند رخداد می‌بینید. ',
              'اینجا یاد می‌گیرید اول نمای کلی را ببینید، بعد روی رخداد زوم کنید — همان کاری که با دستگاه هلتر می‌کنید.')))));

    requestAnimationFrame(drawAll);
  }

  /* روند ضربان: خط + نقاط، با هایلایت پنجرهٔ جاری */
  function drawTrend(cv, hrs, t0) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth || 600, H = cv.clientHeight || 80;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#0b1219'; c.fillRect(0, 0, W, H);

    const vals = hrs.map((x) => x.hr);
    const lo = Math.min(...vals, 40) * 0.9, hi = Math.max(...vals, 100) * 1.1;
    const y = (hr) => H - 8 - ((hr - lo) / Math.max(1, hi - lo)) * (H - 16);
    const x = (t) => 6 + (t / DUR) * (W - 12);

    /* ناحیهٔ طبیعی ۶۰–۱۰۰ */
    c.fillStyle = 'rgba(47,224,194,.06)';
    c.fillRect(0, y(100), W, y(60) - y(100));
    c.strokeStyle = 'rgba(47,224,194,.25)'; c.setLineDash([3, 3]);
    c.beginPath(); c.moveTo(0, y(60)); c.lineTo(W, y(60));
    c.moveTo(0, y(100)); c.lineTo(W, y(100)); c.stroke(); c.setLineDash([]);

    /* پنجرهٔ جاری */
    c.fillStyle = 'rgba(74,168,255,.10)';
    c.fillRect(x(t0), 0, x(t0 + WIN) - x(t0), H);

    c.strokeStyle = '#4aa8ff'; c.lineWidth = 1.3;
    c.beginPath();
    hrs.forEach((p, i) => (i ? c.lineTo(x(p.t), y(p.hr)) : c.moveTo(x(p.t), y(p.hr))));
    c.stroke();
    c.fillStyle = '#2fe0c2';
    for (const p of hrs) { c.beginPath(); c.arc(x(p.t), y(p.hr), 1.6, 0, 6.3); c.fill(); }

    c.fillStyle = 'rgba(194,212,232,.55)';
    c.font = '10px Tahoma, sans-serif'; c.textAlign = 'left';
    c.fillText(`${Math.round(hi)}`, 2, 10);
    c.fillText(`${Math.round(lo)}`, 2, H - 2);
  }

  paint();
  return { destroy() { if (timer) clearInterval(timer); } };
}
