/* ============================================================================
 * views/auscultation.js — آزمایشگاه سمع قلب با سنتز صدا (WebAudio).
 *
 * هیچ فایل صوتی‌ای در پروژه نیست: S1/S2/کلیک‌ها با نوسانگر و سوفل‌ها با
 * نویز فیلترشده و پوش (envelope) فیزیولوژیک ساخته می‌شوند. هم‌زمان یک
 * فونوکاردیوگرام و نقشهٔ نقاط سمع رسم می‌شود.
 * ==========================================================================*/

import { h, clear, panel, faNum, slider, segmented, toast } from '../ui/kit.js';

/* ---------------------------------------------------------------- مدل صدا */
/* هر صدا: مجموعه‌ای از اجزا با زمان شروع نسبت به S1 (ثانیه) */
const SOUNDS = [
  {
    id: 'normal', fa: 'صدای طبیعی قلب', en: 'Normal S1–S2', best: 'apex', hr: 72, level: 1,
    comps: [{ t: 0, kind: 's1' }, { t: 0.31, kind: 's2' }],
    desc: 'بسته‌شدن دریچه‌های میترال و سه‌لتی (S1) و سپس آئورت و ریوی (S2). S2 در دم دو شاخه می‌شود (فیزیولوژیک).',
    keys: ['S1 در نوک قلب بلندتر است', 'S2 در قاعدهٔ قلب بلندتر است', 'فاصلهٔ S1–S2 (سیستول) کوتاه‌تر از S2–S1 (دیاستول)'],
  },
  {
    id: 'as', fa: 'تنگی آئورت', en: 'Aortic stenosis', best: 'aortic', hr: 76, level: 3,
    comps: [{ t: 0, kind: 's1', gain: 0.75 }, { t: 0.02, kind: 'ejectClick' },
      { t: 0.05, kind: 'murmur', shape: 'diamond', dur: 0.26, f0: 620, q: 2.2, gain: 0.5 },
      { t: 0.32, kind: 's2', gain: 0.45 }],
    desc: 'سوفل سیستولیک جهشی (crescendo–decrescendo) با کلیک جهش، منتشر به عروق گردن؛ S2 نرم یا تک‌شاخه.',
    keys: ['بهترین محل: فضای بین‌دندهٔ دوم راست', 'انتشار به کاروتیدها', 'کلیک جهشی در تنگی مادرزادی', 'S2 نرم = شدت بیشتر'],
  },
  {
    id: 'mr', fa: 'نارسایی میترال', en: 'Mitral regurgitation', best: 'apex', hr: 80, level: 3,
    comps: [{ t: 0, kind: 's1', gain: 0.55 }, { t: 0.03, kind: 'murmur', shape: 'plateau', dur: 0.30, f0: 900, q: 1.6, gain: 0.55 },
      { t: 0.34, kind: 's2', gain: 0.7 }],
    desc: 'سوفل سیستولیک تمام‌سیستول (holosystolic) با شدت یکنواخت، از S1 شروع و به S2 می‌رسد؛ انتشار به زیر بغل.',
    keys: ['بهترین محل: نوک قلب', 'انتشار به آگزیلا', 'S1 نرم', 'S3 در نارسایی شدید'],
  },
  {
    id: 'ar', fa: 'نارسایی آئورت', en: 'Aortic regurgitation', best: 'aortic', hr: 74, level: 3,
    comps: [{ t: 0, kind: 's1', gain: 0.85 }, { t: 0.30, kind: 's2', gain: 0.5 },
      { t: 0.31, kind: 'murmur', shape: 'decrescendo', dur: 0.34, f0: 520, q: 1.8, gain: 0.42 }],
    desc: 'سوفل دیاستولیک زودرس با شروع بلند و افت تدریجی (decrescendo)، در وضعیت نشسته و خم به جلو بهتر شنیده می‌شود.',
    keys: ['بهترین محل: لبهٔ چپ جناغ در فضای دوم', 'نفس پایان‌بازدم و نشستن خمیده', 'نبض پرشی و فشار نبض پهن', 'سوفل آستین (Austin Flint) در نوک'],
  },
  {
    id: 'ms', fa: 'تنگی میترال', en: 'Mitral stenosis', best: 'apex', hr: 78, level: 3,
    comps: [{ t: 0, kind: 's1', gain: 0.95 }, { t: 0.32, kind: 's2', gain: 0.8 },
      { t: 0.42, kind: 'click', f: 780, gain: 0.42 }, { t: 0.46, kind: 'murmur', shape: 'rumble', dur: 0.40, f0: 190, q: 3.4, gain: 0.5 }],
    desc: 'S1 بلند (کوتاه‌شدن فاصلهٔ Q–S1)، کلیک بازشدن و سپس سوفل غرزشی میانی-پایانی دیاستول با افزایش پیش از S1.',
    keys: ['بهترین محل: نوک قلب با زنگ گوشی', 'در وضعیت خوابیده به پهلوی چپ', 'S1 بلند و کلیک بازشدن', 'P2 بلند در فشار ریوی'],
  },
  {
    id: 'vsd', fa: 'نقص دیوارهٔ بین‌بطنی', en: 'Ventricular septal defect', best: 'tricuspid', hr: 84, level: 3,
    comps: [{ t: 0, kind: 's1', gain: 0.8 }, { t: 0.01, kind: 'murmur', shape: 'plateau', dur: 0.30, f0: 1100, q: 1.4, gain: 0.6 },
      { t: 0.33, kind: 's2', gain: 0.8 }],
    desc: 'سوفل تمام‌سیستول خشن و بلند در لبهٔ چپ جناغ؛ شدت با اندازهٔ نقص رابطهٔ معکوس دارد.',
    keys: ['لبهٔ چپ جناغ، فضای سوم-چهارم', 'همراه با لرزش (thrill)', 'S2 گشاد و ثابت در فشار ریوی بالا'],
  },
  {
    id: 'pda', fa: 'مجرای شریانی باز', en: 'Patent ductus arteriosus', best: 'pulmonic', hr: 82, level: 3,
    comps: [{ t: 0, kind: 's1', gain: 0.8 }, { t: 0.30, kind: 's2', gain: 0.7 },
      { t: 0.28, kind: 'murmur', shape: 'continuous', dur: 0.62, f0: 760, q: 1.7, gain: 0.5 }],
    desc: 'سوفل پیوستهٔ «ماشینی» که سیستول و دیاستول را می‌پوشاند و در پایان سیستول به اوج می‌رسد.',
    keys: ['زیر ترقوهٔ چپ', 'نبض جهنده', 'فشار نبض پهن', 'در نوزادان نارس شایع'],
  },
  {
    id: 'rub', fa: 'سوفل سیستولیک بی‌گناه', en: 'Innocent systolic murmur', best: 'pulmonic', hr: 88, level: 1,
    comps: [{ t: 0, kind: 's1', gain: 0.9 }, { t: 0.04, kind: 'murmur', shape: 'diamond', dur: 0.20, f0: 480, q: 2.6, gain: 0.24 },
      { t: 0.30, kind: 's2', gain: 0.9 }],
    desc: 'سوفل نرم ۱/۶ تا ۲/۶ با اوج میان‌سیستول در کودکان و جوانان سالم؛ با ایستادن کم‌تر و با چمباتمه بلندتر می‌شود.',
    keys: ['صرفه‌جویی در نوجوانان سالم', 'بدون کلیک، بدون S3', 'با ورزش تشدید نمی‌شود'],
  },
];

const SITES = [
  { id: 'aortic', fa: 'قاعدهٔ آئورت', x: 44, y: 32, note: 'فضای بین‌دندهٔ دوم راست، کنار جناغ' },
  { id: 'pulmonic', fa: 'قاعدهٔ ریوی', x: 56, y: 32, note: 'فضای بین‌دندهٔ دوم چپ، کنار جناغ' },
  { id: 'tricuspid', fa: 'سه‌لتی', x: 47, y: 52, note: 'فضای بین‌دندهٔ چهارم-پنجم چپ، کنار جناغ' },
  { id: 'apex', fa: 'نوک (میترال)', x: 63, y: 63, note: 'فضای پنجم، خط میدانوکلاویکولار چپ' },
  { id: 'axilla', fa: 'زیر بغل', x: 78, y: 58, note: 'انتشار سوفل نارسایی میترال' },
  { id: 'carotid', fa: 'کاروتید', x: 57, y: 16, note: 'انتشار تنگی آئورت' },
];

/* ------------------------------------------------------------- سنتز صدا */
class HeartAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.timer = 0;
    this.playing = false;
    this.nextBeat = 0;
    this.cycle = 0;
    this.sound = SOUNDS[0];
    this.hr = 72;
    this.volume = 0.8;
    this.onBeat = null;
    this._noise = null;
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6;
    this.master.connect(comp).connect(this.ctx.destination);
    return this.ctx;
  }

  noiseBuffer() {
    if (this._noise) return this._noise;
    const sr = this.ctx.sampleRate, len = Math.floor(sr * 2);
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = buf;
    return buf;
  }

  /** ضربهٔ کم‌فرکانس (بسته‌شدن دریچه) */
  thump(at, { f0 = 62, f1 = 34, dur = 0.11, gain = 0.9 } = {}) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.8);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.7;
    o.connect(g).connect(lp).connect(this.master);
    o.start(at); o.stop(at + dur + 0.02);
    // لایهٔ نویز کوتاه برای «کلیک» بسته‌شدن
    this.noise(at, { dur: dur * 0.55, f0: 320, q: 1.1, gain: gain * 0.28, shape: 'decrescendo' });
  }

  /** نویز باند-پس با پوش زمانی */
  noise(at, { dur = 0.25, f0 = 600, q = 2, gain = 0.4, shape = 'plateau' } = {}) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(f0, at); bp.Q.value = q;
    const g = c.createGain();
    const N = 24;
    g.gain.setValueAtTime(0.0001, at);
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const env = envAt(shape, u);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, gain * env), at + u * dur);
    }
    g.gain.linearRampToValueAtTime(0.0001, at + dur);
    src.connect(bp).connect(g).connect(this.master);
    src.start(at); src.stop(at + dur + 0.03);
  }

  /** کلیک (کلیک بازشدن/جهش) */
  click(at, { f = 800, gain = 0.4 } = {}) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(f * 0.55, at + 0.035);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300;
    o.connect(g).connect(hp).connect(this.master);
    o.start(at); o.stop(at + 0.06);
  }

  scheduleBeat(at) {
    const s = this.sound;
    for (const cp of s.comps) {
      const t = at + cp.t;
      if (cp.kind === 's1') this.thump(t, { f0: 64, f1: 33, dur: 0.12, gain: 0.9 * (cp.gain ?? 1) });
      else if (cp.kind === 's2') this.thump(t, { f0: 96, f1: 52, dur: 0.085, gain: 0.72 * (cp.gain ?? 1) });
      else if (cp.kind === 'click') this.click(t, { f: cp.f ?? 800, gain: cp.gain ?? 0.4 });
      else if (cp.kind === 'ejectClick') this.click(t, { f: 640, gain: 0.28 });
      else if (cp.kind === 'murmur') this.noise(t, { dur: cp.dur, f0: cp.f0, q: cp.q, gain: cp.gain, shape: cp.shape });
    }
    this.cycle = (this.cycle + 1) % 1000;
    this.onBeat && this.onBeat(at);
  }

  start() {
    this.ensure();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.playing = true;
    this.nextBeat = this.ctx.currentTime + 0.08;
    this.t0 = this.nextBeat;
    const tick = () => {
      if (!this.playing) return;
      const ahead = this.ctx.currentTime + 0.25;
      while (this.nextBeat < ahead) {
        this.scheduleBeat(this.nextBeat);
        this.nextBeat += 60 / this.hr;
      }
      this.timer = setTimeout(tick, 60);
    };
    tick();
  }

  stop() {
    this.playing = false;
    clearTimeout(this.timer);
    if (this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.02);
      const c = this.ctx;
      setTimeout(() => { if (c.state === 'running') c.suspend(); c && (this.master.gain.value = this.volume); }, 260);
    }
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  oneBeat() {
    this.ensure();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.scheduleBeat(this.ctx.currentTime + 0.05);
  }

  destroy() { this.stop(); if (this.ctx) this.ctx.close(); this.ctx = null; }
}

/** پوش نسبی هر شکل سوفل در بازهٔ ۰..۱ */
function envAt(shape, u) {
  switch (shape) {
    case 'diamond': return Math.pow(Math.sin(Math.PI * u), 1.1);
    case 'decrescendo': return Math.pow(1 - u, 1.6);
    case 'crescendo': return Math.pow(u, 1.6);
    case 'rumble': return 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.1));
    case 'continuous': return Math.sin(Math.PI * Math.pow(u, 0.75));
    default: return 0.85 + 0.15 * Math.sin(Math.PI * u); // plateau
  }
}

/* ---------------------------------------------------------------- نمای صفحه */
export function mount(root) {
  const audio = new HeartAudio();
  let sound = SOUNDS[0];
  let site = 'apex';
  let playing = false;
  let vol = 0.8;
  let beatPulse = 0;
  let raf = 0;

  const siteBox = h('div');
  const infoBox = h('div');
  const listBox = h('div.col', { style: 'gap:6px' });
  const pcg = h('canvas', { style: 'width:100%;height:150px;display:block;border-radius:10px' });
  const controls = h('div.row', { style: 'gap:10px;flex-wrap:wrap' });

  root.append(
    h('div.row', { style: 'margin-bottom:14px' },
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'آزمایشگاه سمع قلب'),
        h('div.small.muted', {}, 'صداها با WebAudio سنتز می‌شوند؛ فایل صوتی در پروژه وجود ندارد.')),
      h('div.spacer'),
      h('span.chip.violet', {}, 'سنتز زنده'),
      h('span.chip', {}, 'فونوکاردیوگرام')),

    h('div.grid.g-side', {},
      h('div.col', {},
        h('section.panel', {},
          h('header.panel-head', {}, h('h2', {}, 'فونوکاردیوگرام'), h('span.sub', {}, 'یک چرخهٔ قلبی'), h('div.spacer')),
          h('div.panel-body', {}, pcg, controls)),
        h('section.panel', {},
          h('header.panel-head', {}, h('h2', {}, 'نقاط سمع'), h('span.sub', {}, 'برای انتخاب محل کلیک کنید'), h('div.spacer')),
          h('div.panel-body', {}, siteBox))),
      h('aside.col', {},
        panel('صداهای آموزشی', 'هشت یافتهٔ کلاسیک', listBox),
        panel('جزئیات', 'صدای انتخاب‌شده', infoBox))));

  /* ---- دکمه‌ها ---- */
  function buildControls() {
    clear(controls);
    const btn = h('button.btn.sm.primary', {
      onclick: () => { playing ? stopAll() : startAll(); },
    }, playing ? 'توقف صدا' : 'پخش صدا');
    controls.append(
      btn,
      h('button.btn.sm', { onclick: () => audio.oneBeat() }, 'یک ضربان'),
      segmented([{ value: '60', label: '۶۰' }, { value: '72', label: '۷۲' }, { value: '90', label: '۹۰' }, { value: '110', label: '۱۱۰' }],
        String(audio.hr), (v) => { audio.hr = +v; if (sound.hr && !playing) { } drawPCG(); }, 'tiny'),
      h('span.small.muted', {}, 'ضربان'),
      slider({
        label: 'بلندی صدا', min: 0, max: 100, step: 5, value: Math.round(vol * 100), unit: '٪',
        onInput: (v) => { vol = v / 100; audio.setVolume(vol); },
      }),
      h('span.small.muted', { style: 'margin-inline-start:auto' },
        'توصیه: با هدفون گوش کنید؛ بلندی را از کم شروع کنید.'));
  }

  function startAll() {
    audio.sound = sound;
    audio.hr = +audio.hr;
    audio.start();
    playing = true;
    buildControls();
    raf = requestAnimationFrame(loop);
  }
  function stopAll() {
    audio.stop();
    playing = false;
    cancelAnimationFrame(raf);
    buildControls();
    drawPCG();
  }

  /* ---- فونوکاردیوگرام ---- */
  function cycleTimes() {
    const RR = 60 / audio.hr;
    const s1 = sound.comps.find((c) => c.kind === 's1');
    const s2 = sound.comps.find((c) => c.kind === 's2');
    return { RR, s2t: s2 ? s2.t : RR * 0.36, s1t: s1 ? s1.t : 0 };
  }

  function drawPCG(now = 0) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = pcg.clientWidth || 640;
    const H = 150;
    pcg.width = W * dpr; pcg.height = H * dpr;
    pcg.style.height = H + 'px';
    const ctx = pcg.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b1219';
    ctx.fillRect(0, 0, W, H);

    const { RR, s2t } = cycleTimes();
    const padL = 34, padR = 12, base = H * 0.62;
    const x = (t) => padL + (t / RR) * (W - padL - padR);

    // شبکه
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1;
    for (let k = 0; k <= 10; k++) {
      const xx = padL + (k / 10) * (W - padL - padR);
      ctx.beginPath(); ctx.moveTo(xx, 10); ctx.lineTo(xx, H - 18); ctx.stroke();
    }
    // برچسب فازها
    ctx.fillStyle = 'rgba(194,212,232,.55)'; ctx.font = '10px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('سیستول', x(s2t / 2), 18);
    ctx.fillText('دیاستول', x((s2t + RR) / 2), 18);

    // اجزا
    for (const c of sound.comps) {
      if (c.kind === 'murmur') {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, 'rgba(167,139,250,.12)');
        g.addColorStop(1, 'rgba(167,139,250,.42)');
        ctx.fillStyle = g;
        ctx.beginPath();
        const steps = 60;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const xx = x(c.t + u * c.dur);
          const yy = base - envAt(c.shape, u) * 46 * (c.gain / 0.5);
          i === 0 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy);
        }
        ctx.lineTo(x(c.t + c.dur), base); ctx.lineTo(x(c.t), base); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(167,139,250,.9)'; ctx.lineWidth = 1.4; ctx.stroke();
      } else if (c.kind === 's1' || c.kind === 's2') {
        const w = c.kind === 's1' ? 15 : 11;
        const hgt = (c.kind === 's1' ? 40 : 32) * (c.gain ?? 1);
        ctx.strokeStyle = c.kind === 's1' ? '#22d3a6' : '#4ea8ff';
        ctx.lineWidth = w / 3.2;
        ctx.beginPath();
        const cx = x(c.t);
        ctx.moveTo(cx - w, base);
        ctx.quadraticCurveTo(cx, base - hgt, cx + w, base);
        ctx.stroke();
        ctx.fillStyle = c.kind === 's1' ? '#22d3a6' : '#4ea8ff';
        ctx.font = '700 10px system-ui';
        ctx.fillText(c.kind.toUpperCase(), cx, base - hgt - 6);
      } else if (c.kind === 'click' || c.kind === 'ejectClick') {
        const cx = x(c.t);
        ctx.strokeStyle = '#ffb84d'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, base); ctx.lineTo(cx, base - 22); ctx.stroke();
        ctx.fillStyle = '#ffb84d'; ctx.font = '9px system-ui';
        ctx.fillText('کلیک', cx, base - 27);
      }
    }

    // خط پایه
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.beginPath(); ctx.moveTo(padL, base); ctx.lineTo(W - padR, base); ctx.stroke();

    // نشانگر چرخه
    if (playing) {
      const el = audio.ctx ? Math.max(0, audio.ctx.currentTime - (audio.t0 || 0)) : now / 1000;
      const ph = (el % RR) / RR;
      const xx = padL + ph * (W - padL - padR);
      ctx.strokeStyle = 'rgba(47,224,194,.85)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(xx, 10); ctx.lineTo(xx, H - 18); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(194,212,232,.5)'; ctx.font = '9px system-ui'; ctx.textAlign = 'right';
    ctx.fillText(faNum(audio.hr) + ' bpm', W - padR, H - 5);
  }

  function loop(ts) {
    if (!playing) return;
    drawPCG(ts);
    raf = requestAnimationFrame(loop);
  }

  /* ---- نقشهٔ سمع ---- */
  function buildSiteMap() {
    clear(siteBox);
    const W = 320, H = 300;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('style', 'width:100%;max-width:340px;display:block;margin:0 auto');
    svg.innerHTML = `
      <defs>
        <linearGradient id="tor1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#1b2b3b"/><stop offset="1" stop-color="#0e1822"/>
        </linearGradient>
      </defs>
      <path d="M92 34C78 46 70 70 68 100C66 140 70 190 80 228C86 250 96 268 108 276
               L212 276C224 268 234 250 240 228C250 190 254 140 252 100C250 70 242 46 228 34
               C204 22 116 22 92 34Z" fill="url(#tor1)" stroke="#2b3f54" stroke-width="1.6"/>
      <!-- استرنوم -->
      <rect x="146" y="46" width="28" height="196" rx="10" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.12)"/>
      <line x1="160" y1="52" x2="160" y2="238" stroke="rgba(255,255,255,.10)" stroke-dasharray="4 5"/>
      <!-- دنده‌ها -->
      ${[70, 96, 122, 148, 174, 200].map((y) => `<path d="M${112} ${y}C${132} ${y + 8} ${188} ${y + 8} ${208} ${y}" stroke="rgba(255,255,255,.10)" stroke-width="2" fill="none"/>`).join('')}
      <!-- قلب -->
      <ellipse cx="160" cy="150" rx="42" ry="52" fill="rgba(214,90,90,.14)" stroke="rgba(214,90,90,.35)" transform="rotate(-18 160 150)"/>
    `;
    for (const s of SITES) {
      const cx = (s.x / 100) * W, cy = (s.y / 100) * H;
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('style', 'cursor:pointer');
      const on = site === s.id;
      g.innerHTML = `
        <circle cx="${cx}" cy="${cy}" r="${on ? 10 : 7}" fill="${on ? 'rgba(47,224,194,.9)' : 'rgba(47,224,194,.25)'}" stroke="${on ? '#7ef0da' : 'rgba(47,224,194,.6)'}" stroke-width="1.5"/>
        <circle cx="${cx}" cy="${cy}" r="2.4" fill="#04121a"/>
        <text x="${cx}" y="${cy - 15}" text-anchor="middle" font-size="10.5" fill="${on ? '#dff6f2' : '#8fa8c4'}">${s.fa}</text>`;
      g.addEventListener('click', () => { site = s.id; buildSiteMap(); buildList(); });
      svg.appendChild(g);
    }
    siteBox.append(svg, h('div.small.muted', { style: 'text-align:center;margin-top:8px;line-height:1.9' },
      SITES.find((x) => x.id === site)?.note || ''));
  }

  /* ---- فهرست صداها ---- */
  function buildList() {
    clear(listBox);
    for (const s of SOUNDS) {
      const on = s.id === sound.id;
      listBox.appendChild(h('button.path-item' + (on ? '.active' : ''), {
        onclick: () => {
          sound = s; audio.sound = s; audio.hr = s.hr;
          if (playing) { audio.stop(); playing = false; cancelAnimationFrame(raf); startAll(); }
          buildList(); buildInfo(); buildControls(); drawPCG();
        },
      },
        h('span.path-body', {},
          h('span.path-t', {}, s.fa),
          h('span.path-d', {}, `${s.en} · ${SITES.find((x) => x.id === s.best)?.fa || ''}`)),
        h('span.chip' + (s.level >= 3 ? '.warn' : '.ok'), {}, 'سطح ' + faNum(s.level))));
    }
  }

  function buildInfo() {
    clear(infoBox);
    infoBox.append(
      h('div', { style: 'font-weight:700;font-size:14px' }, sound.fa),
      h('div.small.muted', { style: 'direction:ltr;text-align:right;margin-bottom:8px' }, sound.en),
      h('div.small', { style: 'line-height:1.95' }, sound.desc),
      h('div.col', { style: 'gap:6px;margin-top:10px' }, sound.keys.map((k) =>
        h('div.row', { style: 'align-items:flex-start;gap:8px' },
          h('span', { style: 'color:var(--accent)' }, '◆'), h('span.small', {}, k)))),
      h('div.note', { style: 'margin-top:12px' },
        h('h4', {}, 'بهترین محل سمع'),
        h('div.small.muted', {}, SITES.find((x) => x.id === sound.best)?.note || '—')));
  }

  if (typeof window !== 'undefined') window.__ausc = audio;
  buildSiteMap(); buildList(); buildInfo(); buildControls();
  requestAnimationFrame(() => drawPCG());
  let rsT = null;
  const onResize = () => { clearTimeout(rsT); rsT = setTimeout(drawPCG, 150); };
  window.addEventListener('resize', onResize);

  return { destroy() { cancelAnimationFrame(raf); clearTimeout(rsT); window.removeEventListener('resize', onResize); audio.destroy(); } };
}
