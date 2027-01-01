/* views/home.js — CardioLab Studio v2.0 Landing & Interactive ECG Hero.
 * Dribbble UI Graphics: Hero + Live ECG Monitor, 3-Track Quick Start,
 * Asymmetric Bento Feature Gallery, Clean Bloom (6-col) & Gamify (5-col),
 * and 8-Station Wayfinding Flow without blocking onboarding blur-wall.
 */
import { h, panel, icon, faNum, clear } from '../ui/kit.js';
import { PATTERNS, byId } from '../data/patterns.js';
import { STATIONS } from '../data/studio.js';
import { bloomProgress, BLOOM_LEVELS } from '../core/bloom.js';
import { Gamify } from '../core/gamify.js';
import { renderECG } from '../core/engine.js';
import { CASES } from '../data/cases.js';
import { EMERGENCIES } from '../data/emergencies.js';
import { CASE_BANK } from '../data/casebank.js';

function loadDone() {
  try {
    const learn = JSON.parse(localStorage.getItem('heartecg.learn') || '{}');
    const cprog = JSON.parse(localStorage.getItem('heartecg.caseProgress') || '{}');
    const wup = JSON.parse(localStorage.getItem('heartecg.workup') || '{}');
    const qhist = JSON.parse(localStorage.getItem('heartecg.quizHistory') || '[]');
    const srs = JSON.parse(localStorage.getItem('heartecg.srs') || '{}');
    const res = JSON.parse(localStorage.getItem('heartecg.results') || '[]');
    const dr = JSON.parse(localStorage.getItem('heartecg.drills') || '{}');
    const v = learn.visited || {};
    return {
      home: v.home ? 1 : 0.3,
      path: v.path ? 0.6 : 0,
      anatomy: v.anatomy ? 0.5 : 0,
      physiology: v.physiology ? 0.5 : 0,
      conduction: v.conduction ? 0.5 : 0,
      lab: v.lab ? 0.4 : 0,
      leads: v.leads ? 0.4 : 0,
      monitor: v.monitor ? 0.3 : 0,
      angio: v.angio ? 0.4 : 0,
      library: v.library ? 0.3 : 0,
      compare: v.compare ? 0.3 : 0,
      cases: Object.keys(cprog).length ? 0.5 : 0,
      workup: Object.keys(wup).length ? 0.5 : 0,
      patient: v.patient ? 0.4 : 0,
      calc: v.calc ? 0.4 : 0,
      quiz: qhist.length ? 0.6 : 0,
      drills: Object.keys(dr).length ? 0.5 : 0,
      review: Object.keys(srs).length ? 0.5 : 0,
      auscultation: v.auscultation ? 0.4 : 0.2,
      exam: res.length ? 0.6 : 0,
      about: v.about ? 0.3 : 0,
    };
  } catch { return {}; }
}

const HERO_PRESETS = [
  { id: 'normal', label: 'سینوسی نرمال', lead: 'II', hr: '72 bpm', axis: '+60°', qtc: '410 ms', tag: 'طبیعی', color: '#2fe0c2' },
  { id: 'stemi_ant', label: 'STEMI قدامی', lead: 'V2', hr: '98 bpm', axis: '+40°', qtc: '445 ms', tag: 'اورژانس LAD', color: '#ff4d6d' },
  { id: 'af', label: 'فیبریلاسیون دهلیزی', lead: 'II', hr: '132 bpm', axis: '+50°', qtc: '420 ms', tag: 'نامنظمِ نامنظم', color: '#ffb347' },
  { id: 'vt', label: 'VT حاد', lead: 'II', hr: '185 bpm', axis: '-65°', qtc: '—', tag: 'QRS پهن بحرانی', color: '#ff4d6d' },
];

function bloomPanel() {
  let visited = {};
  try { visited = (JSON.parse(localStorage.getItem('heartecg.learn') || '{}')).visited || {}; } catch {}
  const bp = bloomProgress(visited);
  return h('section.panel', { style: 'margin-top:16px' },
    h('header.panel-head', {},
      h('h2', {}, 'نقشهٔ بلوم — تسلط شناختی'),
      h('span.sub', {}, `${faNum(bp.pct)}٪ پوشش · ${faNum(bp.touched.length)} / ${faNum(bp.total)}`),
      h('div.spacer'),
      h('span.chip.ok', {}, `${faNum(bp.touched.length)} طبقه فعال`)),
    h('div.panel-body', {},
      h('div.bloom-grid-6', {},
        BLOOM_LEVELS.map((l) => {
          const on = bp.touched.includes(l.id);
          return h('div', { class: 'bloom-cell' + (on ? ' on' : '') },
            h('div.bloom-num', { style: `color:${on ? 'var(--teal-bright)' : 'var(--ink-3)'}` }, faNum(l.id)),
            h('div.bloom-lbl', { style: `color:${on ? 'var(--ink)' : 'var(--ink-2)'}` }, l.fa),
            h('div.small.muted', { style: 'font-size:10.5px;margin-top:3px' }, on ? 'فعال' : 'در انتظار')
          );
        })
      )
    )
  );
}

function gamifyPanel() {
  const g = Gamify.getStats();
  const badges = Gamify.getBadges();
  return h('section.panel', { style: 'margin-top:16px' },
    h('header.panel-head', {},
      h('h2', {}, 'دستاوردها و پیشرفت بالینی'),
      h('span.sub', {}, `${faNum(g.points)} امتیاز · ${faNum(g.badges)}/${faNum(g.totalBadges)} نشان`),
      h('div.spacer'),
      h('span.chip.gold', {}, `🔥 استریک: ${faNum(g.streak)}`)),
    h('div.panel-body', {},
      h('div.badge-grid-5', {},
        badges.map((b) => h('div', { class: 'badge-cell' + (b.earned ? ' on' : ''), style: `opacity:${b.earned ? '1' : '0.68'}` },
          h('div', { style: 'font-size:20px;margin-bottom:4px' }, b.earned ? '🏅' : '🔒'),
          h('div.small', { style: `font-weight:800;color:${b.earned ? 'var(--teal-bright)' : 'var(--ink)'}` }, b.fa),
          h('div.small.muted', { style: 'font-size:10.5px;margin-top:3px;line-height:1.4' }, b.desc)
        ))
      )
    )
  );
}

function pathButton(ctx) {
  let st = null;
  try { st = JSON.parse(localStorage.getItem('heartecg.learn') || 'null'); } catch { st = null; }
  const n = st ? Object.keys(st.visited || {}).length : 0;
  return h('button.btn.ghost', { onclick: () => ctx.navigate('path') },
    n ? `🧭 مسیر یادگیری (${faNum(n)} بخش)` : '🧭 نقشهٔ مسیر یادگیری');
}

function stationIcon(st, size) {
  const s = h('span');
  s.innerHTML = icon(st.ico, size);
  return s.firstChild;
}

function statCard(v, k, d) {
  return h('div.stat', {},
    h('div.v', {}, v),
    h('div.k', {}, k),
    h('div.d', {}, d));
}

export function mount(root, ctx) {
  const done = loadDone();
  const totalCases = CASES.length + EMERGENCIES.length + CASE_BANK.length;
  const firstStop = (st) => ctx.navigate(st.stops[0]);

  /* ---------------- Live ECG Hero Monitor ---------------- */
  let activePreset = HERO_PRESETS[0];
  let simData = null;
  let rafId = null;
  let scanPhase = 0;

  const ecgCanvas = h('canvas', { style: 'width:100%;height:190px;display:block' });
  const tabsWrap = h('div.ecg-hero-tabs');
  const metaWrap = h('div.ecg-hero-meta');

  function rebuildHeroECG() {
    const p = byId(activePreset.id) || PATTERNS[0];
    simData = renderECG({
      rhythm: p.rhythm,
      rate: p.rate || 72,
      morph: p.morph || {},
      duration: 4200,
      sampleRate: 250,
    });
    clear(tabsWrap);
    HERO_PRESETS.forEach((pr) => {
      tabsWrap.append(h('button', {
        class: 'ecg-hero-tab' + (pr.id === activePreset.id ? ' on' : ''),
        onclick: () => { activePreset = pr; rebuildHeroECG(); },
      }, pr.label));
    });
    clear(metaWrap);
    metaWrap.append(
      h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' },
        h('span', { style: 'color:#e2e8f0;font-weight:700' }, h('span.ecg-live-dot'), `لید ${activePreset.lead}`),
        h('span.chip', { style: `border-color:${activePreset.color};color:${activePreset.color};font-size:11px` }, activePreset.tag)),
      h('div', { style: 'display:flex;gap:12px;font-family:var(--font-mono);font-size:11.5px;color:#9fb3d0;direction:ltr' },
        h('span', {}, `HR ${activePreset.hr}`),
        h('span', {}, `Axis ${activePreset.axis}`),
        h('span', {}, `QTc ${activePreset.qtc}`))
    );
  }

  function drawHeroFrame() {
    const W = ecgCanvas.clientWidth || 520;
    const H = 190;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (ecgCanvas.width !== Math.round(W * dpr)) {
      ecgCanvas.width = Math.round(W * dpr);
      ecgCanvas.height = Math.round(H * dpr);
    }
    const c = ecgCanvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Dark monitor grid
    c.fillStyle = '#040912';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(47, 224, 194, 0.08)';
    c.lineWidth = 1;
    for (let x = 0; x < W; x += 22) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y < H; y += 22) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }

    if (simData && simData.leads) {
      const arr = simData.leads[activePreset.lead] || simData.leads.II;
      const startIdx = Math.floor(arr.length * 0.08);
      const endIdx = Math.floor(arr.length * 0.92);
      const len = endIdx - startIdx;
      const midY = H * 0.56;
      const scaleY = H * 0.28;

      scanPhase = (scanPhase + 0.0045) % 1;
      const headX = scanPhase * W;

      // Glow trail
      c.save();
      c.strokeStyle = activePreset.color;
      c.lineWidth = 2.2;
      c.shadowColor = activePreset.color;
      c.shadowBlur = 10;
      c.beginPath();
      for (let i = 0; i < len; i++) {
        const x = (i / (len - 1)) * W;
        // Erase brief wipe gap right ahead of sweep beam
        const dist = (x - headX + W) % W;
        if (dist > 0 && dist < 18) {
          c.stroke();
          c.beginPath();
          continue;
        }
        const y = midY - arr[startIdx + i] * scaleY;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      c.restore();

      // Sweep cursor
      c.strokeStyle = 'rgba(255,255,255,0.28)';
      c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(headX, 0); c.lineTo(headX, H); c.stroke();
    }
    rafId = requestAnimationFrame(drawHeroFrame);
  }

  rebuildHeroECG();
  rafId = requestAnimationFrame(drawHeroFrame);

  const hero = h('section.cl-hero', {},
    h('div', {},
      h('div.chip.ok', {}, 'CardioLab Studio v2.0 · شبیه‌ساز بالینی و الکتروفیزیولوژی'),
      h('h1', {}, 'از آناتومی تا کات‌لب و ECG — استودیوی یکپارچه قلب'),
      h('p.cl-hero-sub', {},
        'سیگنال ECG با مدل ریاضی دایپل قلبی تولید می‌شود، دریچه‌ها را با فونوکاردیوگرام دوقابی مقایسه کنید، آنژیوگرافی کرونری C-Arm را در سه پنل تمرین کنید و بیش از ۳۱۰ کیس بالینی را گام‌به‌گام حل نمایید.'),
      h('div.cl-hero-actions', {},
        h('button.btn.primary', { onclick: () => ctx.navigate('lab') }, '⚡ آزمایشگاه ۱۲ لید ECG'),
        h('button.btn', { onclick: () => ctx.navigate('auscultation') }, '🎧 سمع دوقابی دریچه‌ها'),
        h('button.btn', { onclick: () => ctx.navigate('angio') }, '🫀 آنژیوگرافی C-Arm'),
        pathButton(ctx)
      )
    ),
    h('div.ecg-hero-frame', {},
      tabsWrap,
      h('div.ecg-hero-canvas-wrap', {}, ecgCanvas),
      metaWrap,
      h('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-top:10px' },
        h('span.small', { style: 'color:#6b809e' }, 'تولید زنده با مدل دایپل · ۲۵ mm/s'),
        h('button.btn.sm.primary', { onclick: () => ctx.navigate('lab') }, 'باز کردن در کارگاه کامل ◀')
      )
    )
  );

  /* ---------------- 3-Track "Where to Start" ---------------- */
  const tracks = h('div.quick-start-grid', {},
    h('button.track-card', { onclick: () => ctx.navigate('anatomy') },
      h('span.track-badge', { style: 'background:var(--teal-dim);color:var(--teal-bright)' }, 'مسیر ۱ · پایه و استاجری'),
      h('div.track-title', {}, 'آناتومی لایه‌دار، چرخهٔ ویگرز و هدایت'),
      h('div.track-desc', {}, 'تسلط بر حفره‌ها، دریچه‌ها، نمودار فشار-حجم و انتقال ایمپالس از SA تا پورکنژ.')),
    h('button.track-card', { onclick: () => ctx.navigate('angio') },
      h('span.track-badge', { style: 'background:var(--azure-dim);color:var(--azure-bright)' }, 'مسیر ۲ · کارگاه تخصصی و کات‌لب'),
      h('div.track-title', {}, 'آزمایشگاه ECG + آنژیوگرافی C-Arm + سمع'),
      h('div.track-desc', {}, 'دستکاری محور قلب، نماهای LAO/RAO کات‌لب با تزریق کنتراست، و مقایسه صوتی/تصویری دریچه‌ها.')),
    h('button.track-card', { onclick: () => ctx.navigate('cases') },
      h('span.track-badge', { style: 'background:var(--crimson-dim);color:var(--crimson-bright)' }, 'مسیر ۳ · کشیک و تصمیم بالینی'),
      h('div.track-title', {}, `${faNum(totalCases)} کیس بالینی + بیمار مجازی + فرمول‌ها`),
      h('div.track-desc', {}, 'مدیریت کیس‌های اورژانس، تجویز دارو با تأثیر بر علائم حیاتی و ماشین‌حساب‌های قلبی.')))
  ;

  const stats = h('div.grid.g4.stat-grid', { style: 'margin-top:16px' },
    statCard('۱۲+۷', 'لید استاندارد و تکمیلی', 'محاسبهٔ هم‌زمان V1–V6، اندامی و V7–V9 / V4R'),
    statCard(faNum(PATTERNS.length), 'الگوی پاتولوژیک', 'آریتمی، STEMI، بلوک‌ها، مادرزادی و دریچه‌ای'),
    statCard(faNum(totalCases), 'کیس و سناریوی بالینی', 'شامل ۲۰ اورژانس واقعی و بیمار مجازی تعاملی'),
    statCard('۶', 'ماشین‌حساب و ابزار کات‌لب', 'QTc، CHA₂DS₂-VASc، HEART، HAS-BLED + شبیه‌ساز C-Arm'));

  /* ---------------- Asymmetric Bento Showcase ---------------- */
  const bento = panel('کارگاه‌های ویژهٔ نسخهٔ ۲.۰', 'دسترسی سریع به ماژول‌های تعاملی',
    h('div.bento-grid', {},
      h('button.bento-card.span2', { onclick: () => ctx.navigate('angio') },
        h('div.bento-head', {}, h('span.bento-ico', {}, '🫀'), h('span.chip.violet', {}, 'جدید · کات‌لب ۳پنلی')),
        h('div.bento-title', {}, 'شبیه‌ساز آنژیوگرافی کرونری C-Arm'),
        h('div.bento-desc', {}, 'تنظیم زوایای LAO/RAO و CRA/CAU، تزریق کنتراست زنده در فلوروسکوپی، نمایش تنگی و آزمون تشخیص رگ درگیر.')),
      h('button.bento-card.span2', { onclick: () => ctx.navigate('auscultation') },
        h('div.bento-head', {}, h('span.bento-ico', {}, '🎧'), h('span.chip.ok', {}, 'ارتقایافته · دوقابی')),
        h('div.bento-title', {}, 'آزمایشگاه سمع قلب + مقایسه دوقابی دریچه‌ها'),
        h('div.bento-desc', {}, 'مقایسه هم‌زمان AS/AR و MS/MR با انیمیشن لت‌های دریچه، فیلتر Bell/Diaphragm و اسلایدر See-Through قفسه سینه.')),
      h('button.bento-card', { onclick: () => ctx.navigate('calc') },
        h('div.bento-head', {}, h('span.bento-ico', {}, '🧮'), h('span.chip.gold', {}, '۶ ابزار بالینی')),
        h('div.bento-title', {}, 'هاب ماشین‌حساب‌های قلبی'),
        h('div.bento-desc', {}, 'محاسبه آنی QTc، MAP، CHA₂DS₂-VASc، HAS-BLED، HEART و BSA.')),
      h('button.bento-card', { onclick: () => ctx.navigate('patient') },
        h('div.bento-head', {}, h('span.bento-ico', {}, '🩺'), h('span.chip', {}, 'مانیتور علائم حیاتی')),
        h('div.bento-title', {}, 'بیمار مجازی بدون لو رفتن تشخیص'),
        h('div.bento-desc', {}, 'بررسی شرح حال، ECG و مانیتور علائم حیاتی و تصمیم‌گیری درمانی.')),
      h('button.bento-card', { onclick: () => ctx.navigate('compare') },
        h('div.bento-head', {}, h('span.bento-ico', {}, '⚖️'), h('span.chip', {}, 'تفکیک الگوها')),
        h('div.bento-title', {}, 'مقایسهٔ دو الگوی ECG'),
        h('div.bento-desc', {}, 'افتراق STEMI از پریکاردیت، VT از SVT و بلوک‌ها در یک نما.')),
      h('button.bento-card', { onclick: () => ctx.navigate('review') },
        h('div.bento-head', {}, h('span.bento-ico', {}, '🧠'), h('span.chip', {}, 'SRS هوشمند')),
        h('div.bento-title', {}, 'مرور فاصله‌دار و آزمون تستی'),
        h('div.bento-desc', {}, 'الگوریتم مرور هوشمند برای تثبیت طولانی‌مدت نوارخوانی.'))
    )
  );

  const flow = panel('نقشهٔ ۸ ایستگاه استودیو', 'مسیر خطی آموزش — روی هر ایستگاه کلیک کنید',
    h('div.studio-flow', {},
      STATIONS.map((st, i) => {
        const vals = st.stops.map((sid) => done[sid]).filter((v) => v != null);
        const prog = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        const cls = prog >= 0.99 ? 'done' : prog > 0 ? 'partial' : '';
        const node = h('button', { class: 'station-node ' + cls, onclick: () => firstStop(st) },
          h('span.station-ico', {}, stationIcon(st, 20)),
          h('span.station-num', {}, faNum(i + 1)),
          h('span.station-fa', {}, st.fa),
          h('span.station-desc', {}, st.desc));
        const sep = i < STATIONS.length - 1 ? h('span.station-sep', {}, '→') : null;
        return h('div.station-step', {}, node, sep);
      })));

  root.append(
    hero,
    tracks,
    stats,
    h('div', { style: 'margin-top:16px' }, bento),
    bloomPanel(),
    gamifyPanel(),
    h('div', { style: 'margin-top:16px' }, flow)
  );

  return {
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
    },
  };
}
