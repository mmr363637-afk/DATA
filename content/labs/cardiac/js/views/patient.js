/* ============================================================================
 * views/patient.js — بیمار مجازی (Virtual Patient) v3.0.
 *
 * ۶ پرونده بالینی شامل تله‌های مهلک جراحی (دیسکسیون نوع A و تامپوناد)،
 * هشدار فوری + کسر امتیاز در صورت تجویز داروی منع‌مصرف (مثل هپارین در
 * دیسکسیون یا نیترات/دیورتیک در تامپوناد)، نوار ECG زنده و اکو/CTA واقعی.
 * ==========================================================================*/

import { h, clear, panel, faNum, toast } from '../ui/kit.js';
import { VirtualPatient, VIRTUAL_PATIENTS } from '../core/patient.js';
import { PATTERNS } from '../data/patterns.js';
import { renderECG } from '../core/engine.js';
import { drawStrip } from '../ui/strip.js';
import { Events } from '../core/events.js';
import { Gamify } from '../core/gamify.js';
import { shatterAt } from '../ui/glass.js';

export function mount(root) {
  let patient = null;
  let selectedId = null;
  let revealDx = false;

  const head = h('div.row', { style: 'margin-bottom:14px;flex-wrap:wrap;gap:8px' });
  const body = h('div');
  root.append(head, body);

  function listPatients() {
    return h('div.grid.g2', {},
      VIRTUAL_PATIENTS.map((cfg) => {
        const pat = new VirtualPatient(cfg);
        const isTrap = cfg.id === 'vp5' || cfg.id === 'vp6';
        return h('button.path-item', {
          style: `text-align:right;cursor:pointer;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:16px;${isTrap ? 'border-color:rgba(255,77,109,0.4)' : ''}`,
          onclick: () => selectPatient(cfg.id),
        },
          h('div', { style: 'display:flex;width:100%;justify-content:space-between;align-items:center;gap:6px' },
            h('span.path-t', { style: 'font-size:15px' }, pat.name),
            h('div.row', { style: 'gap:4px' },
              isTrap ? h('span.chip.bad', { style: 'font-size:10px' }, 'تلهٔ جراحی') : null,
              h('span.chip', { style: 'font-size:11px' }, `HR ${faNum(cfg.vitals.hr)} · BP ${cfg.vitals.bp}`))),
          h('span.path-d', { style: 'line-height:1.6' }, pat.chief),
          h('span.small', { style: 'color:var(--teal);font-weight:700' }, 'معاینه، ثبت ECG و مدیریت بالینی ◀')
        );
      }));
  }

  function selectPatient(id) {
    const cfg = VIRTUAL_PATIENTS.find((p) => p.id === id);
    if (!cfg) return;
    selectedId = id;
    revealDx = false;
    patient = new VirtualPatient(cfg);
    render();
  }

  function handleFatalWarning(el, msg) {
    shatterAt(el, { volume: 0.45 });
    Gamify.addPoints(-10, 'patient_fatal_trap');
    toast('⛔ خطای مهلک (-۱۰ امتیاز): ' + msg, 'bad');
  }

  function render() {
    clear(head);
    clear(body);
    if (!patient) {
      head.append(
        h('div', {},
          h('div', { style: 'font-size:20px;font-weight:800' }, 'بیمار مجازی اورژانس و جراحی قلب'),
          h('div.small.muted', {}, '۶ بیمار پویا شامل تله‌های مهلک (دیسکسیون آئورت و تامپوناد)؛ مراقب داروهای مرگبار باشید!')));
      body.append(panel('فهرست بیماران بخش اورژانس و کلینیک', 'برای شروع ویزیت، یک پرونده را انتخاب کنید (تشخیص تا زمان درخواست شما پنهان می‌ماند)', listPatients()));
      return;
    }

    const st = patient.getState();
    const cfg = VIRTUAL_PATIENTS.find((p) => p.id === selectedId);
    const pPattern = PATTERNS.find((p) => p.id === cfg.ecgPattern) || PATTERNS[0];
    const lead = 'II';

    const statusBadge = st.status === 'stable'
      ? h('span.chip.ok', {}, 'وضعیت: پایدار')
      : st.status === 'deteriorating'
        ? h('span.chip.bad', {}, 'وضعیت: بحرانی / وخیم!')
        : h('span.chip.gold', {}, 'وضعیت: رو به بهبود');

    head.append(
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:800' }, st.name),
        h('div.small.muted', {}, `${faNum(st.age)} ساله · ${st.sex} · ${revealDx ? 'تشخیص: ' + st.dx : 'تشخیص: در حال بررسی بالینی'}`)),
      h('div.spacer'),
      statusBadge,
      h('span.chip', {}, `${faNum(st.elapsed)} ثانیه`),
      h('button.btn.sm.ghost', { onclick: () => { revealDx = !revealDx; render(); } }, revealDx ? '🙈 پنهان‌کردن تشخیص' : '👁️ افشای تشخیص'),
      h('button.btn.sm.ghost', { onclick: () => { patient = null; render(); } }, 'بیمار دیگر'));

    const hrVal = parseInt(st.vitals.hr) || 75;
    const sbpVal = parseInt(String(st.vitals.bp).split('/')[0]) || 120;
    const vitalsMonitor = h('div.vitals-bar', {},
      h('div.vital-tile', {},
        h('span.vital-lbl', {}, 'HR · ضربان قلب'),
        h('span.vital-val', { style: `color:${hrVal > 120 || hrVal < 50 ? '#ff4d6d' : '#4ade80'}` }, `${st.vitals.hr} bpm`)),
      h('div.vital-tile', {},
        h('span.vital-lbl', {}, 'NIBP · فشار خون'),
        h('span.vital-val', { style: `color:${sbpVal < 90 || sbpVal > 180 ? '#ff4d6d' : '#ffb347'}` }, `${st.vitals.bp} mmHg`)),
      h('div.vital-tile', {},
        h('span.vital-lbl', {}, 'SpO₂ · اشباع اکسیژن'),
        h('span.vital-val', { style: 'color:#4aa8ff' }, String(st.vitals.spo2))),
      h('div.vital-tile', {},
        h('span.vital-lbl', {}, 'RR · تنفس / دما'),
        h('span.vital-val', { style: 'color:#2fe0c2' }, `${st.vitals.rr}/min · ${st.vitals.temp}°`)));

    const res = renderECG({ rhythm: pPattern.rhythm, rate: hrVal || pPattern.rate, morph: pPattern.morph, duration: 4200, sampleRate: 250 });
    const cv = h('canvas', { style: 'width:100%;height:120px;display:block;border-radius:8px' });
    requestAnimationFrame(() => drawStrip(cv, res, { lead, t0: 300, t1: 3900, height: 120 }));

    const medsBox = h('div.col', { style: 'gap:4px' },
      st.meds.length
        ? st.meds.map((m) => h('div.thr-row', {}, h('span.thr-a', {}, m.name), h('span.thr-b', {}, m.dose || '')))
        : h('div.small.muted', {}, 'هنوز دارویی تجویز نشده است.'));

    const actions = [
      { id: 'oxygen', fa: 'اکسیژن‌رسانی', desc: 'بهبود SpO₂' },
      { id: 'iv_access', fa: 'رگ‌گیری وریدی (IV)', desc: 'برقراری دو مسیر وریدی مطمئن' },
      { id: 'fluid_bolus', fa: 'بولوس سرم نرمال‌سالین ۵۰۰ mL', desc: 'حمایت پره‌لود در افت فشار/تامپوناد' },
      { id: 'ecg', fa: 'ثبت نوار ۱۲ لید', desc: 'پایش ریتم و تغییرات ST' },
      { id: 'ct_angio', fa: 'CTA اورژانسی آئورت و توراکس', desc: 'تشخیص قطعی دیسکسیون/آمبولی' },
      { id: 'pericardiocentesis', fa: 'پریکاردوسنتز اورژانسی با گاید اکو', desc: 'تخلیه فوری افیوژن فشارنده' },
      { id: 'cardiac_surgery', fa: 'اعزام فوری اتاق عمل جراحی قلب', desc: 'ترمیم دیسکسیون نوع A' },
      { id: 'nitroglycerin', fa: 'نیتروگلیسیرین زیرزبانی/وریدی', desc: 'کاهش پره‌لود و فشار (مراقب تله‌ها!)' },
      { id: 'aspirin', fa: 'آسپیرین ۳۲۵ mg', desc: 'ضدپلاکت حاد ACS (ممنوع در دیسکسیون!)' },
      { id: 'defibrillation', fa: 'شوک الکتریکی / کاردیوورژن', desc: 'اصلاح آریتمی ناپایدار' },
    ];

    const actionsBox = h('div.col', { style: 'gap:6px' },
      actions.map((a) => h('button.btn.sm.ghost', {
        style: 'justify-content:flex-start;text-align:right;width:100%',
        onclick: (e) => {
          const out = patient.performAction(a.id);
          if (out.fatal) handleFatalWarning(e.currentTarget, out.fatal);
          else {
            toast(`${a.fa} انجام شد`, 'ok');
            Gamify.addPoints(3, 'patient');
          }
          Events.log('patient_action', { action: a.id });
          render();
        },
      }, h('span', {}, a.fa + ' — ' + a.desc))));

    const drugs = [
      { fa: 'Esmolol / Labetalol IV', dose: 'کنترل HR و dP/dt (-20 bpm, -25 BP)', hr: -20, bp: -25, trend: 3 },
      { fa: 'Metoprolol 25mg', dose: 'بتابلاکر خوراکی (-15 bpm)', hr: -15, trend: 2 },
      { fa: 'Furosemide 40mg IV', dose: 'دیورتیک (-10 mmHg)', bp: -10, trend: 2 },
      { fa: 'Heparin (UFH)', dose: 'ضدانعقاد وریدی ACS', trend: 1 },
      { fa: 'Atorvastatin 80mg', dose: 'دوز بارگیری ACS', trend: 1 },
    ];

    const drugsBox = h('div.col', { style: 'gap:6px' },
      drugs.map((d) => h('button.btn.sm.ghost', {
        style: 'justify-content:flex-start;text-align:right;width:100%',
        onclick: (e) => {
          const out = patient.giveDrug(d.fa, d.dose, { hr: d.hr, bp: d.bp, trend: d.trend });
          if (out.fatal) handleFatalWarning(e.currentTarget, out.fatal);
          else {
            Gamify.addPoints(3, 'patient');
            toast(`داروی ${d.fa} تجویز شد`, 'ok');
          }
          Events.log('patient_drug', { drug: d.fa });
          render();
        },
      }, h('span', {}, d.fa + ' — ' + d.dose))));

    const tlBox = h('div.col', { style: 'gap:4px' },
      st.timeline.length
        ? st.timeline.map((ev) => h('div.thr-row', {},
            h('span.thr-a', { style: ev.type === 'fatal_error' ? 'color:#ff4d6d;font-weight:700' : '' },
              ev.type === 'fatal_error' ? '⛔ خطای مهلک' : ev.type === 'drug' ? 'دارو' : ev.type === 'ecg' ? 'ثبت ECG' : 'اقدام'),
            h('span.thr-b', {}, ev.reason || ev.name || ev.action || ev.rhythm || '')))
        : h('div.small.muted', {}, 'هنوز اقدامی ثبت نشده است.'));

    const mediaPanel = cfg.media
      ? panel('تصویربرداری فوری کنار بالین (Bedside Echo / CTA)', cfg.media.label,
          cfg.media.type === 'video'
            ? h('video', { src: cfg.media.src, autoplay: true, loop: true, muted: true, playsinline: true, controls: true, style: 'width:100%;max-height:220px;border-radius:10px;background:#040a14' })
            : h('img', { src: cfg.media.src, alt: cfg.media.label, style: 'width:100%;max-height:220px;object-fit:contain;border-radius:10px;background:#040a14' }))
      : null;

    const evalData = patient.evaluate();
    const assessPanel = panel('ارزیابی بالینی و برنامهٔ درمان', 'Clinical Reasoning',
      h('div.col', { style: 'gap:8px' },
        st.fatalMistakes.length
          ? h('div.note.warn', { style: 'border-color:#ff4d6d;background:rgba(255,77,109,0.12)' },
              h('h4', {}, `⛔ هشدار ایمنی بیمار (${faNum(st.fatalMistakes.length)} خطای مهلک)`),
              h('div.small', {}, st.fatalMistakes[st.fatalMistakes.length - 1]))
          : null,
        h('div.thr-row', {}, h('span.thr-a', {}, 'وضعیت کلی'), h('span.thr-b', {}, evalData.status === 'stable' ? 'پایدار' : evalData.status === 'deteriorating' ? 'بحرانی' : 'رو به بهبود')),
        h('div.thr-row', {}, h('span.thr-a', {}, 'تشخیص نهایی'), h('span.thr-b', {}, revealDx ? st.dx : 'پنهان (برای بررسی دکمه «افشای تشخیص» را بزنید)')),
        h('div.thr-row', {}, h('span.thr-a', {}, 'جمع‌بندی'), h('span.thr-b', {}, evalData.assessment)),
        h('div.thr-row', {}, h('span.thr-a', {}, 'پروتکل صحیح'), h('span.thr-b', {}, evalData.plan))));

    body.append(
      vitalsMonitor,
      h('div.grid.g-side', {},
        h('div.col', {},
          panel('نوار ECG مانیتور بیمار', revealDx ? `لید ${lead} · ${pPattern.fa}` : `لید ${lead} · ریتم ناشناس — تفسیر کنید`, cv,
            revealDx ? h('div.small.muted', { style: 'margin-top:6px' }, pPattern.desc) : h('div.small.muted', { style: 'margin-top:6px' }, 'موج P، عرض QRS، ارتفاع ولتاژ، نظم RR و قطعه ST را بررسی کنید.')),
          mediaPanel,
          panel('شرح حال و سوابق بالینی', st.chief,
            h('div.col', { style: 'gap:6px;margin-top:8px' },
              st.history.map((hst) => h('div.small', { style: 'line-height:1.7' }, '• ' + hst)))),
          assessPanel),
        h('aside.col', {},
          panel('داروهای فعال', 'ثبت در پرونده', medsBox),
          panel('اقدامات اورژانس و جراحی', 'کلیک برای اجرا', actionsBox),
          panel('تجویز دارو', 'با پایش همودینامیک و تله‌های مرگبار', drugsBox),
          panel('روند اقدامات (Timeline)', 'گزارش زمانی', tlBox))));
  }

  render();
  return { destroy() {} };
}
