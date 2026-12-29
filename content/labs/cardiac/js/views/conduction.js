/* ============================================================================
 * views/conduction.js — سیستم هدایت و انتشار جبههٔ دپلاریزاسیون.
 * ==========================================================================*/

import { h, clear, panel, faNum } from '../ui/kit.js';
import { heartSVG } from '../data/heart.js';
import { activationChart } from '../ui/activation.js';

const NS = 'http://www.w3.org/2000/svg';

/* activation routes, in heartSVG coordinates */
const ROUTES = [
  {
    id: 'atria', fa: 'انتشار دهلیزی', from: 0, dur: 70, color: '#ffd166', width: 5,
    d: 'M398 372C440 366 480 380 512 402C536 418 548 436 556 456',
    note: 'از گره SA در سقف دهلیز راست به سمت دهلیز چپ؛ دپلاریزاسیون دهلیزی = موج P (≈۸۰–۱۰۰ ms).',
  },
  {
    id: 'av', fa: 'تأخیر گره AV', from: 70, dur: 90, color: '#ff8a5c', width: 5,
    d: 'M556 456C556 478 558 496 560 512',
    note: 'تأخیر ۸۰–۱۲۰ میلی‌ثانیه‌ای گره AV: فرصت پرشدن بطن؛ روی ECG به‌صورت قطعهٔ PR دیده می‌شود.',
  },
  {
    id: 'his', fa: 'دستهٔ هیس', from: 160, dur: 30, color: '#a3e635', width: 5,
    d: 'M560 524C562 540 566 552 570 566',
    note: 'تنها مسیر طبیعی عبور از اسکلت فیبروز به بطن‌ها.',
  },
  {
    id: 'bundles', fa: 'شاخه‌های چپ و راست', from: 190, dur: 30, color: '#a3e635', width: 4,
    d: 'M570 568C552 592 538 620 530 650M570 568C590 590 604 620 612 654',
    note: 'شاخهٔ چپ به دو فاسیکول قدامی و خلفی تقسیم می‌شود؛ بلوک هر شاخه، QRS را پهن می‌کند.',
  },
  {
    id: 'purkinje', fa: 'شبکهٔ پورکنژ', from: 220, dur: 40, color: '#ffe9a8', width: 3,
    d: 'M530 650C506 682 490 720 482 762M612 654C636 680 652 718 658 760M520 700C542 718 566 726 594 726M540 750C560 764 584 768 608 764',
    note: 'هدایت ۲–۴ متر بر ثانیه: فعال‌سازی سریع اندوکارد به اپی‌کارد؛ دپلاریزاسیون بطنی = QRS (≈۹۰ ms).',
  },
  {
    id: 'repol', fa: 'رپلاریزاسیون', from: 380, dur: 160, color: '#a78bfa', width: 3,
    d: 'M600 806C660 780 712 712 740 626C740 590 736 560 730 530',
    note: 'بازگشت سلول‌ها به حالت استراحت (اپی‌کارد → اندوکارد) = موج T.',
  },
];

const STAGES = [
  { t: 0, fa: 'گره سینوسی', d: 'خودبخودی دپلاریزه می‌شود (اتوماسیسیته)؛ ضربان‌ساز طبیعی با ۶۰–۱۰۰ در دقیقه.' },
  { t: 40, fa: 'میوکارد دهلیزی', d: 'موج دپلاریزاسیون در هر دو دهلیز منتشر می‌شود و انقباض دهلیزی رخ می‌دهد.' },
  { t: 130, fa: 'گره AV', d: 'تأخیر هدایتی؛ سرعت هدایت ~۰٫۰۵ m/s در برابر ۱ m/s در دهلیز.' },
  { t: 200, fa: 'دستهٔ هیس و شاخه‌ها', d: 'عبور از سپتوم بین‌بطنی؛ دپلاریزاسیون سپتوم از چپ به راست.' },
  { t: 250, fa: 'پورکنژ و میوکارد بطنی', d: 'فعال‌سازی از آپکس به پایه؛ بزرگ‌ترین بردار QRS از بطن چپ.' },
  { t: 400, fa: 'رپلاریزاسیون', d: 'بازگشت به پتانسیل استراحت؛ موج T و آغاز دیاستول.' },
];

export function mount(root) {
  let t = 0;
  let playing = true;
  let raf = 0, lastTs = 0;

  const stage = h('div.heart-stage', { style: 'position:relative' });
  const noteRow = h('div');
  const stageInfo = h('div');
  const playBtn = h('button.btn.sm', { onclick: () => { playing = !playing; syncPlay(); paint(); } }, 'توقف');
  const syncPlay = () => { playBtn.textContent = playing ? 'توقف' : 'پخش'; };
  const stripBox = h('div');
  const actBox = h('div');
  const stateLegend = h('div.row', { style: 'gap:12px;flex-wrap:wrap;padding:8px 4px 2px' });

  root.append(
    h('div.row', { style: 'margin-bottom:14px' },
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'سیستم هدایت و فعال‌سازی بطنی'),
        h('div.small.muted', {}, 'از گره سینوسی تا پورکنژ: چگونه یک ضربان الکتریکی، یک QRS می‌سازد.')),
      h('div.spacer'),
      playBtn,
      h('button.btn.sm.ghost', { onclick: () => { t = 0; } }, 'از نو')),

    h('div.grid.g-side', {},
      h('div.col', {},
        h('section.panel', {},
          h('header.panel-head', {}, h('h2', {}, 'انتشار فعال‌سازی'), h('span.sub', {}, 'نمای قدامی'), h('div.spacer')),
          h('div.panel-body', { style: 'padding:8px' }, stage,
            h('div.row', { style: 'gap:14px;flex-wrap:wrap;align-items:center;padding:4px 4px 0' }, stateLegend, h('div.spacer'), stageInfo),
            noteRow)),
        panel('موج P و QRS در همان لحظه', 'لید II', stripBox),
        h('section.panel', {},
          h('header.panel-head', {}, h('h2', {}, 'زمان فعال‌سازی هر ناحیه'), h('span.sub', {}, 'Activation time · از مدل دایپل'), h('div.spacer')),
          h('div.panel-body', {}, actBox,
            h('div.small.muted', { style: 'margin-top:8px;line-height:1.9' },
              'هر ردیف: بازهٔ فعال‌شدن آن ناحیه. تأخیر گره AV و دیرترین ناحیه (پایهٔ قلب) تعیین‌کنندهٔ عرض QRS و محورند؛ در بلوک شاخه‌ای این تأخیرها بزرگ می‌شوند.')))),
      h('aside.col', {},
        panel('ایستگاه‌های هدایت', 'مراحل کلیدی', h('div.col', {}, STAGES.map((s, i) =>
          h('button.path-item', { onclick: () => { t = s.t; playing = false; syncPlay(); paint(); } },
            h('span.path-n', {}, faNum(i + 1)),
            h('span.path-body', {}, h('span.path-t', {}, s.fa), h('span.path-d', {}, s.d)))))))));

  // base heart
  const base = h('div');
  base.innerHTML = heartSVG({ conduction: true, coronaries: true });
  base.style.position = 'relative';
  stage.appendChild(base);

  // overlay svg for the moving wavefronts
  const ov = document.createElementNS(NS, 'svg');
  ov.setAttribute('viewBox', '0 0 1000 1000');
  ov.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none');
  const defs = document.createElementNS(NS, 'defs');
  defs.innerHTML = `<filter id="wg" x="-80%" y="-80%" width="260%" height="260%">
      <feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <linearGradient id="gFront" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff3c4" stop-opacity="0"/>
      <stop offset=".55" stop-color="#fffbe8" stop-opacity=".62"/>
      <stop offset="1" stop-color="#ffd166" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="gAtria" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#ffd166" stop-opacity=".42"/>
      <stop offset=".7" stop-color="#ffb84d" stop-opacity=".26"/>
      <stop offset="1" stop-color="#ffb84d" stop-opacity="0"/>
    </radialGradient>`;
  ov.appendChild(defs);
  const paths = {};
  for (const r of ROUTES) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', r.d);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', r.color);
    p.setAttribute('stroke-width', String(r.width));
    p.setAttribute('stroke-opacity', '.28');
    p.setAttribute('stroke-linecap', 'round');
    ov.appendChild(p);
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', String(r.width * 1.5));
    dot.setAttribute('fill', r.color);
    dot.setAttribute('filter', 'url(#wg)');
    dot.setAttribute('opacity', '0');
    ov.appendChild(dot);
    paths[r.id] = { path: p, dot, route: r, len: 0 };
  }
  /* ---- لایهٔ «حالت الکتریکی»: جبههٔ دپلاریزاسیون از آپکس به پایه و بازگشت ---- */
  const stG = document.createElementNS(NS, 'g');
  const srcClip = base.querySelector('#clipPathSil');
  if (srcClip) {
    const cp = srcClip.cloneNode(true);
    cp.setAttribute('id', 'clipSilOverlay');
    defs.appendChild(cp);
    stG.setAttribute('clip-path', 'url(#clipSilOverlay)');
  }
  const mk = (tag, attrs) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    stG.appendChild(e);
    return e;
  };
  const depolRect = mk('rect', { x: 296, y: 830, width: 470, height: 0, fill: '#ffb84d', opacity: 0 });
  const frontRect = mk('rect', { x: 296, y: 830, width: 470, height: 30, fill: 'url(#gFront)', opacity: 0 });
  const repolRect = mk('rect', { x: 296, y: 396, width: 470, height: 0, fill: '#a78bfa', opacity: 0 });
  const atriaT = mk('circle', { cx: 468, cy: 424, r: 104, fill: 'url(#gAtria)', opacity: 0 });
  ov.appendChild(stG);
  stage.appendChild(ov);

  /* ---- نمودار زمان فعال‌سازی (یک‌بار ساخته می‌شود) ---- */
  const act = activationChart({ morph: { pr: 160, qrs: 92, qt: 400, pDur: 96 }, tMax: 600 });
  actBox.appendChild(act.svg);

  /* ---- راهنمای حالت الکتریکی (الگو گرفته از اپ مرجع) ---- */
  for (const [c, label] of [
    ['#7b1e28', 'در حال استراحت'],
    ['#fff3c4', 'جبههٔ دپلاریزاسیون'],
    ['#ffb84d', 'دپلاریزه'],
    ['#a78bfa', 'در حال رپلاریزاسیون'],
  ]) {
    stateLegend.appendChild(h('span.row', { style: 'gap:6px;align-items:center' },
      h('span', { style: `width:11px;height:11px;border-radius:3px;background:${c};display:inline-block;box-shadow:0 0 8px ${c}66` }),
      h('span.small.muted', {}, label)));
  }

  requestAnimationFrame(() => {
    for (const k of Object.keys(paths)) paths[k].len = paths[k].path.getTotalLength();
    paint();
  });

  function paint() {
    for (const k of Object.keys(paths)) {
      const P = paths[k];
      const local = (t - P.route.from) / P.route.dur;
      P.path.setAttribute('stroke-opacity', local > 0 ? '.62' : '.18');
      if (local < 0 || local > 1) { P.dot.setAttribute('opacity', '0'); continue; }
      const pt = P.path.getPointAtLength(P.len * local);
      P.dot.setAttribute('cx', pt.x); P.dot.setAttribute('cy', pt.y);
      P.dot.setAttribute('opacity', '.95');
    }
    /* ---- حالت الکتریکی ---- */
    const c01 = (x) => Math.max(0, Math.min(1, x));
    const dep = c01((t - 212) / 108);          // پیشروی جبهه از آپکس (y≈830) به پایه (y≈430)
    const rep = c01((t - 380) / 190);          // رپلاریزاسیون از پایه به آپکس
    const yDep = 830 - dep * 400;
    const yRep = 400 + rep * 430;
    const fadeAll = c01((t - 570) / 60);       // بازگشت به استراحت
    const depOn = (dep > 0 && t < 600) ? (1 - fadeAll) : 0;
    depolRect.setAttribute('y', yDep.toFixed(1));
    depolRect.setAttribute('height', Math.max(0, 880 - yDep).toFixed(1));
    depolRect.setAttribute('opacity', (0.30 * depOn * (1 - 0.55 * rep)).toFixed(3));
    frontRect.setAttribute('y', (yDep - 26).toFixed(1));
    frontRect.setAttribute('opacity', (dep > 0 && dep < 1 ? 0.72 : 0).toFixed(2));
    repolRect.setAttribute('height', Math.max(0, yRep - 396).toFixed(1));
    repolRect.setAttribute('opacity', (0.36 * rep * (1 - fadeAll)).toFixed(3));
    const atrOn = t < 132 ? (t < 70 ? 1 : 1 - (t - 70) / 62) : 0;
    atriaT.setAttribute('opacity', atrOn.toFixed(2));
    atriaT.setAttribute('r', String(92 + 26 * c01(t / 70)));

    // current station
    let cs = STAGES[0];
    for (const s of STAGES) if (t >= s.t) cs = s;
    clear(stageInfo);
    stageInfo.append(h('span.chip.violet', {}, `${cs.fa} · ${faNum(Math.round(t))} ms`));

    clear(noteRow);
    const cur = ROUTES.find((r) => t >= r.from && t <= r.from + r.dur);
    noteRow.appendChild(h('div.small.muted', { style: 'margin-top:8px;line-height:1.9' },
      cur ? cur.note : STAGES.find((x) => x.fa === cs.fa)?.d || ''));

    act.update(t);
    clear(stripBox);
    const cv = h('canvas', { style: 'width:100%;height:110px;display:block;border-radius:8px' });
    stripBox.appendChild(cv);
    drawBeatStrip(cv, t);
  }

  /* a hand-drawn one-beat ECG with the current instant marked */
  function drawBeatStrip(cv, now) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = cv.clientWidth || 400, H = 110;
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b1219'; ctx.fillRect(0, 0, W, H);
    const tMax = 800, base = H * 0.62;
    const x = (ms) => 8 + (ms / tMax) * (W - 16);
    // P at 0-80, QRS 220-310, T 380-560 (approximate teaching landmarks)
    const f = (ms) => {
      let v = 0;
      if (ms > 0 && ms < 90) v += 0.16 * Math.sin(((ms - 0) / 90) * Math.PI);
      if (ms > 218 && ms < 312) {
        const u = (ms - 218) / 94;
        v += u < 0.18 ? -0.12 * Math.sin((u / 0.18) * Math.PI)
          : u < 0.42 ? 1.0 * Math.sin(((u - 0.18) / 0.24) * Math.PI)
            : u < 0.6 ? -0.28 * Math.sin(((u - 0.42) / 0.18) * Math.PI) : 0;
      }
      if (ms > 380 && ms < 570) {
        const u = (ms - 380) / 190;
        v += 0.44 * Math.sin(u * Math.PI) ** 1.2;
      }
      return v;
    };
    ctx.strokeStyle = 'rgba(255,255,255,.06)';
    for (let ms = 0; ms <= tMax; ms += 40) {
      ctx.beginPath(); ctx.moveTo(x(ms), 8); ctx.lineTo(x(ms), H - 8); ctx.stroke();
    }
    ctx.strokeStyle = '#35f5d0'; ctx.lineWidth = 1.8; ctx.beginPath();
    for (let ms = 0; ms <= tMax; ms += 2) {
      const y = base - f(ms) * 48;
      ms === 0 ? ctx.moveTo(x(ms), y) : ctx.lineTo(x(ms), y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x(Math.min(now, tMax)), 6); ctx.lineTo(x(Math.min(now, tMax)), H - 6); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(194,212,232,.8)'; ctx.font = '10px system-ui';
    ctx.fillText('P', x(30), 20); ctx.fillText('QRS', x(240), 20); ctx.fillText('T', x(450), 20);
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = lastTs ? Math.min(60, ts - lastTs) : 16;
    lastTs = ts;
    if (!playing) return;
    t = (t + dt * 0.42) % 800;
    paint();
  }
  raf = requestAnimationFrame(frame);

  return { destroy() { cancelAnimationFrame(raf); } };
}
