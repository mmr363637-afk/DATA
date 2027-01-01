/* ============================================================================
 * views/angio.js — شبیه‌ساز آنژیوگرافی کرونری C-Arm + گالری کت‌لب واقعی v3.0.
 *
 * شامل چالش کور C-Arm (بدون افشای خودکار زاویه)، فیزیک دوز تابش (DAP)
 * و کوتاه‌شدگی (Foreshortening)، همبستگی مستقیم با نوار ۱۲ لید زنده،
 * Ramus Intermedius، Acute Marginal، Dominance راست/چپ، پیوندهای CABG
 * (LIMA→LAD, SVG→OM/PDA) و گالری آنژیوگرافی/استنت واقعی بیماران.
 * ==========================================================================*/
import { h, clear, panel, faNum, toast } from '../ui/kit.js';
import { Gamify } from '../core/gamify.js';
import { PATTERNS } from '../data/patterns.js';
import { renderECG } from '../core/engine.js';
import { drawStrip } from '../ui/strip.js';

const PRESETS = [
  { id: 'ap',         fa: 'AP خنثی (0°/0°)',        rao: 0,   cran: 0,   bestFor: 'نمای پایه (شروع کور)', note: 'در AP ساده، LAD و LCx روی هم می‌افتند (Overlap) و LM مخفی می‌ماند.' },
  { id: 'rao_cran',   fa: 'RAO 30° / Cranial 25°',  rao: 30,  cran: 25,  bestFor: 'Mid/Distal LAD و دیاگونال‌ها (D1)', note: 'بهترین نما برای باز کردن تنه میانی/دیستال LAD و شاخه‌های سپتال و D1 بدون هم‌پوشانی LCx.' },
  { id: 'lao_cran',   fa: 'LAO 45° / Cranial 25°',  rao: -45, cran: 25,  bestFor: 'Proximal LAD و D1 (جدا از سپتال)', note: 'LAD را به سمت چپ تصویر و دیاگونال‌ها را به راست باز می‌کند.' },
  { id: 'rao_caud',   fa: 'RAO 30° / Caudal 25°',   rao: 30,  cran: -25, bestFor: 'LCx، شاخه‌های OM و Ramus Intermedius', note: 'بهترین نما برای دیدن LCx، شاخهٔ OM و دوشاخه شدن LM.' },
  { id: 'spider',     fa: 'LAO 45° / Caudal 30° (Spider)', rao: -45, cran: -30, bestFor: 'تنه‌اصلی چپ (LM)، استیای LAD/LCx و Ramus', note: 'نمای کلاسیک «عنکبوتی»؛ دوز تابش (DAP) بالاتر به‌علت مسیر مایل پرتو در قفسه سینه!' },
  { id: 'lao_rca',    fa: 'LAO 40° / Straight 0°',  rao: -40, cran: 0,   bestFor: 'RCA پروگزیمال/میانی و Acute Marginal', note: 'RCA به شکل حرف C باز دیده می‌شود؛ نمایی کلاسیک برای تنگی وسط RCA.' },
  { id: 'cranial_rca',fa: 'LAO 20° / Cranial 30°',  rao: -20, cran: 30,  bestFor: 'دوشاخه دیستال RCA (PDA و PLV)', note: 'زاویه Cranial تقاطع Crux و منشأ PDA/PLV را از هم باز می‌کند.' },
];

const CASES = [
  {
    id: 'c1', title: 'کیس ۱: درد فشارنده قفسه سینه + تعریق سرد',
    clinical: 'مرد ۵۷ ساله، سیگاری، ST Elevation در V1–V4 و افت متقابل در II, III, aVF.',
    ecgPattern: 'stemi_ant', ecgLead: 'V2',
    bestPreset: 'rao_cran',
    realMedia: 'assets/media/angio-lad-stenosis.jpg',
    realMediaLabel: 'آنژیوگرافی واقعی: تنگی شدید ۹۵٪ پروگزیمال LAD + استنت‌گذاری (angio-lad-stent.gif)',
    realMediaGif: 'assets/media/angio-lad-stent.gif',
    lesionVessel: 'LAD',
    lesions: [{ x: 186, y: 120, severity: 0.92, label: 'تنگی ۹۲٪ پروگزیمال LAD' }],
    q: 'با توجه به نوار V1–V4، رگ مسئول (Culprit) و نمای C-Arm بهینه برای مداخله کدام است؟',
    options: [
      'RCA میانی — نمای LAO Straight',
      'LCx پروگزیمال — نمای Spider',
      'LAD پروگزیمال (Widow-Maker) — نمای RAO/LAO Cranial',
      'شاخهٔ Acute Marginal — نمای AP خنثی',
    ],
    answer: 2,
    why: 'بالا رفتن ST در V1–V4 نشان‌دهندهٔ STEMI قدامی به‌علت انسداد Proximal LAD است. زاویه Cranial هم‌پوشانی با LCx را برطرف کرده و شاخه D1 و سپتال‌ها را باز می‌کند (در صورت شکست یا درگیری LM، پیوند LIMA → LAD استاندارد طلایی است).',
  },
  {
    id: 'c2', title: 'کیس ۲: انفارکتوس تحتانی + افت فشار با نیتروگلیسیرین',
    clinical: 'زن ۶۳ ساله، دیابتی، ST Elevation در II, III, aVF (III > II) و صعود ST در V4R؛ برادی‌کاردی ۴۴ bpm.',
    ecgPattern: 'stemi_inf', ecgLead: 'III',
    bestPreset: 'lao_rca',
    realMedia: 'assets/media/angio-rca-ptca.jpg',
    realMediaLabel: 'آنژیوگرافی واقعی: انسداد حاد RCA و بازگشایی با PTCA/Stent',
    lesionVessel: 'RCA',
    lesions: [{ x: 112, y: 162, severity: 0.95, label: 'انسداد ۹۵٪ RCA میانی (قبل از AM/PDA)' }],
    q: 'کدام رگ و کدام توضیح بالینی صحیح‌تر است؟',
    options: [
      'D1 دیاگونال — نیتروگلیسیرین داروی انتخابی است',
      'RCA پروگزیمال/میانی — همراه با انفارکتوس بطن راست (تله: منع مصرف نیترات!)',
      'LCx دیستال — نیاز به LIMA-LAD اورژانسی',
      'شاخهٔ Ramus Intermedius — نمای RAO Caudal',
    ],
    answer: 1,
    why: 'III > II همراه با صعود ST در V4R و بلوک/برادی‌کاردی (تغذیه گره AV در ۸۵٪ از RCA است) = انفارکتوس RCA پروگزیمال + RVMI. در نمای LAO Straight شریان RCA شکل C کامل دارد؛ نیتروگلیسیرین در RVMI باعث افت فشار فاجعه‌بار می‌شود!',
  },
  {
    id: 'c3', title: 'کیس ۳: شوک کاردیوژنیک ناگهانی در کاتتر',
    clinical: 'مرد ۶۶ ساله با افت فشار ۷۵/۴۵، صعود ST در aVR و V1 (> V6) و افت منتشر ST در ۸ لید.',
    ecgPattern: 'st_dep', ecgLead: 'aVR',
    bestPreset: 'spider',
    realMedia: 'assets/media/angio-left-normal.jpg',
    realMediaLabel: 'نمای آناتومی تنهٔ اصلی چپ (LM) و سه‌شاخه/دوشاخه شدن به LAD, RI, LCx',
    lesionVessel: 'LM',
    lesions: [{ x: 168, y: 86, severity: 0.88, label: 'تنگی ۸۸٪ استیای تنه‌اصلی چپ (LMCA)' }],
    q: 'برای مشاهدهٔ بدون کوتاه‌شدگی (Foreshortening) استیا و دوشاخهٔ LMCA کدام نما ضروری است؟',
    options: [
      'LAO 40° / Straight (نمای استاندارد RCA)',
      'RAO 30° / Cranial 25°',
      'AP 0° / 0° (دوز تابش پایین)',
      'LAO 45° / Caudal 30° (نمای Spider) — رغم DAP بالاتر',
    ],
    answer: 3,
    why: 'صعود ST در aVR + افت منتشر ST نشانهٔ ایسکمی ساب‌اندوکاردی شدید ناشی از تنگی LMCA (یا بیماری سه‌رگی) است. نمای Spider (LAO Caudal) بهترین زاویه برای باز کردن Bifurcation/Trifurcation تنهٔ اصلی چپ است؛ توجه به DAP بالاتر این نما ضروری است.',
  },
  {
    id: 'c4', title: 'کیس ۴: آنژین ناپایدار پس از دوشاخه‌شدن چپ',
    clinical: 'مرد ۵۱ ساله با صعود خفیف ST در I، aVL، V5–V6 و افت متقابل در V1–V2 (درگیری جانبی-خلفی).',
    ecgPattern: 'stemi_lat', ecgLead: 'V6',
    bestPreset: 'rao_caud',
    realMedia: 'assets/media/angio-lcx-stemi.jpg',
    realMediaLabel: 'آنژیوگرافی واقعی بیمار STEMI جانبی-خلفی ناشی از انسداد حاد LCx/OM',
    lesionVessel: 'LCx',
    lesions: [{ x: 218, y: 148, severity: 0.90, label: 'تنگی ۹۰٪ LCx / منشأ OM1' }],
    q: 'این الگوی ECG مطابق کدام شریان و کدام نمای C-Arm است؟',
    options: [
      'LCx و شاخهٔ OM1 — نمای RAO Caudal',
      'RCA دیستال — نمای LAO Cranial',
      'LAD سپتال — نمای LAO Cranial',
      'ورید صافن پیوندی به PDA — نمای AP',
    ],
    answer: 0,
    why: 'لیدهای جانبی فوقانی (I, aVL) و تحتانی-جانبی (V5–V6) قلمرو LCx/OM را نشان می‌دهند و افت ST در V1–V2 آینهٔ خلفی (Posterior involvement) است. RAO Caudal شاخه‌های OM و کل مسیر LCx را از LAD جدا می‌کند.',
  },
  {
    id: 'c5', title: 'کیس ۵: ادم حاد ریه بدون تغییرات واضح در V1–V4',
    clinical: 'زن ۶۹ ساله، دیس‌پنه ناگهانی، سوفل هولوسیستولیک جدید در آپکس بدون صعود ST در قدام؛ فقط افت خفیف ST در V5–V6 و I.',
    ecgPattern: 'lvh', ecgLead: 'V5',
    bestPreset: 'lao_cran',
    realMedia: 'assets/media/angio-lad-stenosis.jpg',
    realMediaLabel: 'بررسی شاخهٔ اول دیاگونال (D1) و Ramus در نمای مایل جمجمه‌ای',
    lesionVessel: 'D1',
    lesions: [{ x: 162, y: 152, severity: 0.85, label: 'تنگی ۸۵٪ استیای دیاگونال اول (D1)' }],
    q: 'تفاوت زاویه LAO Cranial با RAO Caudal برای تفکیک D1 از LCx چیست؟',
    options: [
      'LAO Cranial فقط RCA را نشان می‌دهد',
      'در LAO Cranial دیاگونال‌ها و LAD پروگزیمال جدا می‌شوند، اما در RAO Caudal هم‌پوشانی با OM رخ می‌دهد',
      'در AP ساده همهٔ شاخه‌ها بیشترین طول واقعی را دارند',
      'D1 عضلهٔ پاپیلاری خلفی-میانی را به تنهایی تغذیه می‌کند',
    ],
    answer: 1,
    why: 'شاخه D1 (و در ۳۰٪ افراد شاخهٔ Ramus Intermedius) به دیواره قدامی-جانبی می‌روند. LAO Cranial شاخهٔ D1 را به‌خوبی از تنه LAD باز می‌کند.',
  },
  {
    id: 'c6', title: 'کیس ۶: ارزیابی بای‌پس قلبی (Post-CABG) و Dominance',
    clinical: 'مرد ۷۲ ساله با سابقه CABG از ۸ سال پیش (LIMA→LAD و SVG→PDA)، اکنون با آنژین تیپیک مراجعه کرده است.',
    ecgPattern: 'st_dep', ecgLead: 'II',
    bestPreset: 'cranial_rca',
    realMedia: 'assets/media/angio-rca-ptca.jpg',
    realMediaLabel: 'نمای آنژیوگرافی دوشاخه دیستال RCA و منشأ PDA (Right Dominance)',
    lesionVessel: 'PDA',
    lesions: [{ x: 148, y: 205, severity: 0.86, label: 'تنگی ۸۶٪ تقاطع Crux / منشأ PDA' }],
    q: 'منظور از «غالب بودن راست» (Right Dominance) در ۸۵٪ افراد و ماندگارترین گرافت CABG کدام است؟',
    options: [
      'PDA از LCx می‌آید و گرافت وریدی (SVG) ماندگارتر از LIMA است',
      'PDA از RCA منشأ می‌گیرد؛ گرافت LIMA به LAD بالاترین ماندگاری (>۹۰٪ در ۱۰ سال) را دارد',
      'همهٔ بیماران دارای Ramus و Left Dominance هستند',
      'گرافت SVG مستقیماً از شریان زیرترقوه‌ای جدا می‌شود',
    ],
    answer: 1,
    why: 'تعریف Coronary Dominance (هاریسون فصل کتتریزاسیون): هر شریانی که شاخه PDA (تغذیه ۱/۳ خلفی سپتوم و عضله پاپیلاری خلفی-میانی) را بسازد، غالب است (۸۵٪ RCA، ۸٪ LCx، ۷٪ Co-dominant). گرافت LIMA→LAD به‌دلیل مقاومت ذاتی شریان پستانی داخلی در برابر آترواسکلروز بهترین بقا را دارد.',
  },
];

export function mount(root) {
  let activeCase = CASES[0];
  let rao = 0;         // Start neutral (Blind C-Arm challenge!)
  let cran = 0;
  let kVp = 82;
  let rightDom = true; // Right Dominant (85%) vs Left Dominant (8%)
  let showCABG = false;
  let showOverlay = false;
  let cineOn = true;
  let cinePhase = 0;
  let cineSpeed = 1.0;
  let pickedAns = null;
  let showRealImg = false;
  let dapAccum = 4.2;  // Gy·cm² Dose-Area Product tracking
  let rafId = 0;

  const caseSelBar = h('div.row', { style: 'gap:6px;flex-wrap:wrap' });
  const pan1Host = h('div');
  const pan2Host = h('div');
  const pan3Host = h('div');

  root.append(
    h('div.row', { style: 'margin-bottom:14px;flex-wrap:wrap;gap:10px' },
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:800' }, 'شبیه‌ساز کت‌لب و آنژیوگرافی C-Arm'),
        h('div.small.muted', {}, 'چالش کور زاویه‌یابی · فیزیک تابش DAP و Foreshortening · تسلط راست/چپ، Ramus و گرافت CABG + گالری واقعی')),
      h('div.spacer'),
      caseSelBar),
    h('div.angio-3col', {},
      panel('کنترل C-Arm و فیزیک پرتو', 'زاویه‌یابی بدون افشای خودکار', pan1Host),
      panel('مانیتور فلوروسکوپی زنده + ECG بیمار', 'حرکت کرونری، ضایعه و نوار ۱۲ لید', pan2Host),
      panel('آناتومی، Dominance و پرسش بالینی', 'گالری واقعی کت‌لب', pan3Host))
  );

  function loadCase(c) {
    activeCase = c;
    // Blind mode: reset to AP (0, 0) so the learner must choose the optimal angle themselves!
    rao = 0;
    cran = 0;
    showOverlay = false;
    pickedAns = null;
    showRealImg = false;
    dapAccum = 4.2;
    if (c.id === 'c6') showCABG = true;
    renderAll();
  }

  /* ---------------- Panel 1: C-Arm Gantry Controls + Radiation Physics ---------------- */
  function renderCArm() {
    clear(pan1Host);

    // Calculate current view optimality and Dose-Area Product (DAP)
    const targetPreset = PRESETS.find((p) => p.id === activeCase.bestPreset);
    const angDist = targetPreset
      ? Math.hypot(rao - targetPreset.rao, cran - targetPreset.cran)
      : 99;
    const isOptimal = angDist <= 15;
    const isSteep = Math.abs(rao) >= 40 && Math.abs(cran) >= 20;
    const instDapRate = (1 + (Math.abs(rao) * 0.015 + Math.abs(cran) * 0.018)) * (kVp / 80);

    const viewBadge = isOptimal
      ? h('div.note', { style: 'border-color:var(--emerald);background:var(--emerald-dim)' },
          h('h4', {}, '✓ نمای آنژیوگرافیک بهینه! (بدون Foreshortening)'),
          h('div.small', {}, targetPreset?.note || 'عروق هدف به‌طور کامل از هم باز شده‌اند.'))
      : h('div.note.warn', {},
          h('h4', {}, '⚠️ هم‌پوشانی / کوتاه‌شدگی عروق (Foreshortening)'),
          h('div.small', {}, 'این زاویه هنوز برای رگ مسئول بهینه نیست؛ RAO/LAO و Cranial/Caudal را تنظیم کنید.'));

    const presetsBox = h('div.col', { style: 'gap:5px' },
      h('div.small', { style: 'font-weight:700;margin-bottom:2px' }, 'نماهای استاندارد C-Arm:'),
      PRESETS.map((p) => {
        const isCurrent = Math.abs(rao - p.rao) < 5 && Math.abs(cran - p.cran) < 5;
        return h('button.btn.sm' + (isCurrent ? '.primary' : '.ghost'), {
          style: 'justify-content:space-between;width:100%;font-size:11.5px',
          onclick: () => {
            rao = p.rao;
            cran = p.cran;
            dapAccum = Math.min(180, +(dapAccum + instDapRate * 1.4).toFixed(1));
            renderAll();
          },
        }, h('span', {}, p.fa), h('span.small.muted', {}, `${p.rao > 0 ? 'R' + p.rao : p.rao < 0 ? 'L' + (-p.rao) : '0'}/${p.cran}`));
      }));

    const slidersBox = h('div.col', { style: 'gap:10px;margin-top:8px' },
      h('div.col', { style: 'gap:3px' },
        h('div.row', { style: 'justify-content:space-between' },
          h('span.small', { style: 'font-weight:700' }, 'زاویه افقی (LAO ↔ RAO):'),
          h('span.chip', {}, rao === 0 ? 'AP (0°)' : rao > 0 ? `RAO ${faNum(rao)}°` : `LAO ${faNum(-rao)}°`)),
        h('input', {
          type: 'range', min: '-50', max: '50', step: '5', value: String(rao),
          oninput: (e) => { rao = Number(e.target.value); renderFluoro(); renderCArmLabels(); },
          onchange: () => { dapAccum = +(dapAccum + instDapRate * 0.8).toFixed(1); renderCArm(); },
        })),
      h('div.col', { style: 'gap:3px' },
        h('div.row', { style: 'justify-content:space-between' },
          h('span.small', { style: 'font-weight:700' }, 'زاویه عمودی (Caudal ↔ Cranial):'),
          h('span.chip.violet', {}, cran === 0 ? '0°' : cran > 0 ? `Cranial ${faNum(cran)}°` : `Caudal ${faNum(-cran)}°`)),
        h('input', {
          type: 'range', min: '-35', max: '35', step: '5', value: String(cran),
          oninput: (e) => { cran = Number(e.target.value); renderFluoro(); renderCArmLabels(); },
          onchange: () => { dapAccum = +(dapAccum + instDapRate * 0.8).toFixed(1); renderCArm(); },
        })),
      h('div.col', { style: 'gap:3px' },
        h('div.row', { style: 'justify-content:space-between' },
          h('span.small', { style: 'font-weight:700' }, 'ولتاژ تیوب اشعه X (kVp):'),
          h('span.chip.gold', {}, `${faNum(kVp)} kVp`)),
        h('input', {
          type: 'range', min: '65', max: '110', step: '1', value: String(kVp),
          oninput: (e) => { kVp = Number(e.target.value); renderFluoro(); renderCArmLabels(); },
        })));

    const physicsNote = h('div.note', { style: 'margin-top:4px' },
      h('h4', {}, `☢️ دوز تابش تجمعی (DAP): ${faNum(dapAccum)} Gy·cm²`),
      h('div.small.muted', { style: 'line-height:1.65' },
        isSteep
          ? 'هشدار: در زوایای مایل شدید (LAO Steep + Caudal مثل Spider)، ضخامت بافت عبوری بیشتر است → AEC جریان تیوب و دوز پوست را ۲–۳ برابر می‌کند!'
          : 'فاصله کم دیتکتور تا بیمار، فریم‌ریت ۷٫۵–۱۵ fps و کولیماسیون دوز را کنترل می‌کند.'));

    const anatomyToggles = h('div.col', { style: 'gap:6px;margin-top:4px' },
      h('button.btn.sm' + (rightDom ? '.primary' : '.ghost'), {
        onclick: () => { rightDom = !rightDom; renderAll(); },
      }, rightDom ? 'تسلط کرونری: Right Dominant (۸۵٪)' : 'تسلط کرونری: Left Dominant (۸٪)'),
      h('button.btn.sm' + (showCABG ? '.primary' : '.ghost'), {
        onclick: () => { showCABG = !showCABG; renderAll(); },
      }, showCABG ? '✓ پیوندهای جراحی CABG فعال' : '+ نمایش پیوندهای جراحی CABG'));

    pan1Host.append(viewBadge, presetsBox, slidersBox, anatomyToggles, physicsNote);
  }

  function renderCArmLabels() {
    renderCArm();
  }

  /* ---------------- Panel 2: Live Fluoroscopy + Correlated Patient ECG ---------------- */
  function renderFluoro() {
    clear(pan2Host);
    const crt = h('div.fluoro-crt');
    const svgWrap = h('div');

    if (rafId) cancelAnimationFrame(rafId);

    const drawFrame = (ts) => {
      if (cineOn) cinePhase = (ts / (1000 / cineSpeed)) % 1.0;
      const beatPulse = Math.sin(cinePhase * Math.PI * 2);
      const sx = Math.cos((rao * Math.PI) / 180);
      const syShift = cran * 0.65;
      const contrastAlpha = Math.max(0.35, Math.min(0.95, 1.15 - (kVp - 65) * 0.013));
      const beatStretch = 1 + 0.04 * beatPulse;

      // Vessel paths including LM, LAD, D1, RI (Ramus Intermedius), LCx, OM1, RCA, AM, PDA
      const lm = `M 162 70 Q 170 84 ${176 + rao * 0.14} 95`;
      const lad = `M ${176 + rao * 0.14} 95 Q ${188 - rao * 0.35} ${145 + syShift * 0.5} ${174 - rao * 0.4} ${230 + syShift * 0.8}`;
      const d1 = `M ${183 - rao * 0.22} ${128 + syShift * 0.25} Q ${158 - rao * 0.55} ${146 + syShift * 0.55} ${140 - rao * 0.6} ${178 + syShift * 0.7}`;
      const ri = `M ${176 + rao * 0.14} 95 Q ${198 + rao * 0.12} ${138 - syShift * 0.1} ${194 + rao * 0.15} ${178 - syShift * 0.15}`;
      const lcx = `M ${176 + rao * 0.14} 95 Q ${222 + rao * 0.42} ${128 - syShift * 0.45} ${232 + rao * 0.52} ${204 - syShift * 0.6}`;
      const om1 = `M ${216 + rao * 0.36} ${144 - syShift * 0.3} Q ${242 + rao * 0.45} ${172 - syShift * 0.5} ${250 + rao * 0.5} ${206 - syShift * 0.65}`;
      const rca = `M 142 74 Q ${96 + rao * 0.48} ${126 + syShift * 0.3} ${114 + rao * 0.25} ${192 + syShift * 0.65} Q ${134 + rao * 0.15} ${220 + syShift * 0.75} ${170 + rao * 0.1} ${212 + syShift * 0.65}`;
      const am = `M ${106 + rao * 0.35} ${152 + syShift * 0.4} Q ${86 + rao * 0.3} ${172 + syShift * 0.5} ${80 + rao * 0.25} ${195 + syShift * 0.55}`;
      const pda = rightDom
        ? `M ${156 + rao * 0.14} ${212 + syShift * 0.65} Q ${162 + rao * 0.05} ${232 + syShift * 0.7} ${168} ${248 + syShift * 0.7}`
        : `M ${228 + rao * 0.45} ${194 - syShift * 0.5} Q ${204 + rao * 0.25} ${225 - syShift * 0.2} ${184} ${244}`;

      // Surgical CABG Grafts (LIMA->LAD, SVG->OM, SVG->PDA)
      const cabgSvg = showCABG ? `
        <path d="M 192 22 Q 204 75 ${183 - rao * 0.32} ${152 + syShift * 0.5}" fill="none" stroke="rgba(47,224,194,0.88)" stroke-width="3.2" stroke-dasharray="6 3"/>
        <path d="M 154 50 Q 238 80 ${236 + rao * 0.45} ${175 - syShift * 0.4}" fill="none" stroke="rgba(74,222,128,0.82)" stroke-width="2.8" stroke-dasharray="5 3"/>
        <path d="M 150 56 Q 82 118 ${160 + rao * 0.1} ${224 + syShift * 0.65}" fill="none" stroke="rgba(74,222,128,0.75)" stroke-width="2.8" stroke-dasharray="5 3"/>
      ` : '';

      // IMPORTANT: lesions sit INSIDE the transformed <g> so they rotate coherently with the 3D coronary tree!
      const lesionSvg = activeCase.lesions.map((L) => {
        const lx = L.x + (L.x > 170 ? rao * 0.25 : rao * 0.22);
        const ly = L.y + (L.x > 170 ? -syShift * 0.25 : syShift * 0.35);
        return `
          <circle cx="${lx}" cy="${ly}" r="${showOverlay ? 14 : 5}" fill="${showOverlay ? 'rgba(255,77,109,0.28)' : 'rgba(10,16,24,0.88)'}" stroke="${showOverlay ? '#ff4d6d' : 'rgba(255,255,255,0.45)'}" stroke-width="${showOverlay ? 2.4 : 1.2}"/>
          ${showOverlay ? `<text x="${lx}" y="${ly - 18}" text-anchor="middle" font-size="10" font-weight="700" fill="#ff4d6d">${L.label}</text>` : ''}`;
      }).join('');

      const lblSvg = showOverlay ? `
        <text x="155" y="64" font-size="9.5" fill="#2fe0c2" font-weight="700">LMCA</text>
        <text x="${192 - rao * 0.35}" y="${170 + syShift * 0.5}" font-size="9.5" fill="#4aa8ff" font-weight="700">LAD</text>
        <text x="${135 - rao * 0.55}" y="${168 + syShift * 0.6}" font-size="9" fill="#7cc2ff">D1</text>
        <text x="${196 + rao * 0.14}" y="${165 - syShift * 0.1}" font-size="8.5" fill="#cbd5e1">RI</text>
        <text x="${238 + rao * 0.45}" y="${160 - syShift * 0.4}" font-size="9.5" fill="#a78bfa" font-weight="700">LCx / OM</text>
        <text x="${98 + rao * 0.42}" y="${132 + syShift * 0.3}" font-size="9.5" fill="#ffb347" font-weight="700">RCA</text>
        <text x="${78 + rao * 0.25}" y="${188 + syShift * 0.5}" font-size="8.5" fill="#ffb347">AM</text>
        <text x="172" y="${252 + syShift * 0.5}" font-size="9" fill="#2fe0c2">PDA (${rightDom ? 'R-Dom' : 'L-Dom'})</text>
        ${showCABG ? `<text x="208" y="42" font-size="9" fill="#2fe0c2" font-weight="700">LIMA→LAD</text>` : ''}
      ` : '';

      svgWrap.innerHTML = `
        <svg viewBox="0 0 340 285" style="width:100%;display:block;border-radius:14px;background:radial-gradient(circle at 50% 48%, #2a313a 0%, #10151c 72%, #05080d 100%)">
          <ellipse cx="170" cy="146" rx="112" ry="122" fill="rgba(180,195,215,0.06)" stroke="rgba(180,195,215,0.14)" stroke-width="1.2" transform="scale(${beatStretch.toFixed(3)})" style="transform-origin:170px 146px"/>
          <path d="M 155 18 L 155 72" stroke="rgba(220,235,250,0.45)" stroke-width="5" stroke-linecap="round"/>
          <!-- Coronary Tree + Coherent Lesions inside same transform -->
          <g transform="translate(170,150) scale(${Math.max(0.45, Math.abs(sx)).toFixed(2)}, 1) translate(-170,-150)">
            <path d="${lm}"  fill="none" stroke="rgba(10,16,24,${contrastAlpha})" stroke-width="6.5" stroke-linecap="round"/>
            <path d="${lad}" fill="none" stroke="rgba(10,16,24,${contrastAlpha})" stroke-width="4.5" stroke-linecap="round"/>
            <path d="${d1}"  fill="none" stroke="rgba(10,16,24,${contrastAlpha * 0.85})" stroke-width="3" stroke-linecap="round"/>
            <path d="${ri}"  fill="none" stroke="rgba(10,16,24,${contrastAlpha * 0.72})" stroke-width="2.3" stroke-linecap="round"/>
            <path d="${lcx}" fill="none" stroke="rgba(10,16,24,${contrastAlpha * 0.9})" stroke-width="4" stroke-linecap="round"/>
            <path d="${om1}" fill="none" stroke="rgba(10,16,24,${contrastAlpha * 0.8})" stroke-width="2.6" stroke-linecap="round"/>
            <path d="${rca}" fill="none" stroke="rgba(10,16,24,${contrastAlpha * 0.95})" stroke-width="4.4" stroke-linecap="round"/>
            <path d="${am}"  fill="none" stroke="rgba(10,16,24,${contrastAlpha * 0.78})" stroke-width="2.4" stroke-linecap="round"/>
            <path d="${pda}" fill="none" stroke="rgba(10,16,24,${contrastAlpha * 0.85})" stroke-width="2.8" stroke-linecap="round"/>
            ${cabgSvg}
            ${lesionSvg}
            ${lblSvg}
          </g>
          <text x="16" y="22" font-size="10.5" fill="rgba(226,232,240,0.8)" font-family="monospace">${rao === 0 ? 'AP' : rao > 0 ? 'RAO ' + rao : 'LAO ' + (-rao)} / ${cran === 0 ? '0' : cran > 0 ? 'CRAN ' + cran : 'CAUD ' + (-cran)}</text>
          <text x="324" y="22" text-anchor="end" font-size="10.5" fill="rgba(226,232,240,0.8)" font-family="monospace">${kVp} kVp · ${rightDom ? 'R-DOM' : 'L-DOM'}</text>
          <text x="16" y="272" font-size="10" fill="rgba(47,224,194,0.85)" font-family="monospace">CINE ${cineOn ? 'PLAY' : 'PAUSE'} · DAP ${dapAccum} Gy·cm²</text>
        </svg>`;

      if (cineOn) rafId = requestAnimationFrame(drawFrame);
    };

    crt.append(svgWrap);
    rafId = requestAnimationFrame(drawFrame);

    const ctrls = h('div.row', { style: 'gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center' },
      h('button.btn.sm.primary', {
        onclick: () => { cineOn = !cineOn; renderFluoro(); },
      }, cineOn ? '⏸ توقف فریم' : '▶ پخش Cine'),
      h('button.btn.sm' + (showOverlay ? '.primary' : '.ghost'), {
        onclick: () => { showOverlay = !showOverlay; renderFluoro(); },
      }, showOverlay ? '🙈 پنهان برچسب رگ‌ها' : '🏷️ نقشهٔ شاخه‌ها و تنگی'),
      h('span.small.muted', {}, 'سرعت:'),
      [0.5, 1.0, 1.5].map((sp) =>
        h('button.btn.sm' + (cineSpeed === sp ? '.primary' : '.ghost'), {
          onclick: () => { cineSpeed = sp; renderFluoro(); },
        }, `${faNum(sp)}×`)));

    // Live Correlated 12-Lead Strip for this Patient Case!
    const patObj = PATTERNS.find((p) => p.id === activeCase.ecgPattern) || PATTERNS[0];
    const ecgRes = renderECG({ rhythm: patObj.rhythm, rate: patObj.rate, morph: patObj.morph, duration: 3600, sampleRate: 250 });
    const ecgCv = h('canvas', { style: 'width:100%;height:105px;display:block;border-radius:8px;margin-top:10px' });
    requestAnimationFrame(() => drawStrip(ecgCv, ecgRes, { lead: activeCase.ecgLead || 'II', t0: 250, t1: 3350, height: 105 }));

    const ecgCorrel = h('div.col', { style: 'gap:4px;margin-top:10px' },
      h('div.row', { style: 'justify-content:space-between;align-items:center' },
        h('span.small', { style: 'font-weight:700' }, `📈 همبستگی ECG بیمار (لید ${activeCase.ecgLead})`),
        h('a.btn.sm.ghost', { href: `#/lab?pattern=${patObj.id}` }, 'باز کردن در آزمایشگاه ECG ◀')),
      ecgCv);

    pan2Host.append(crt, ctrls, ecgCorrel);
  }

  /* ---------------- Panel 3: Coronary Map, Real Cath Media & Case Quiz ---------------- */
  function renderAnatomyQuiz() {
    clear(pan3Host);

    const realMediaBox = h('div.col', { style: 'gap:6px;margin-bottom:10px' },
      h('div.row', { style: 'justify-content:space-between;align-items:center' },
        h('span.small', { style: 'font-weight:700' }, '🎞️ آنژیوگرافی واقعی بیمار'),
        h('button.btn.sm.ghost', {
          onclick: () => { showRealImg = !showRealImg; renderAnatomyQuiz(); },
        }, showRealImg ? 'نمایش نقشهٔ شماتیک' : 'مشاهده تصویر واقعی کت‌لب')),
      showRealImg
        ? h('div.col', { style: 'gap:6px' },
            h('img', {
              src: activeCase.realMedia,
              alt: activeCase.realMediaLabel,
              style: 'width:100%;max-height:200px;object-fit:contain;border-radius:10px;background:#050a12',
            }),
            activeCase.realMediaGif
              ? h('img', {
                  src: activeCase.realMediaGif,
                  alt: 'Stent Deployment Before & After',
                  style: 'width:100%;max-height:165px;object-fit:contain;border-radius:10px;background:#050a12',
                })
              : null,
            h('div.small.muted', {}, activeCase.realMediaLabel))
        : (() => {
            const box = h('div');
            box.innerHTML = `
              <svg viewBox="0 0 260 158" style="width:100%;display:block;border-radius:12px;background:#060d18;border:1px solid rgba(120,160,220,0.14)">
                <text x="130" y="18" text-anchor="middle" font-size="10.5" font-weight="700" fill="#9fb3d0">نقشه مرجع شریان‌های کرونری + RI & PDA</text>
                <path d="M 96 40 Q 52 72 64 118 Q 78 138 118 138" fill="none" stroke="${(activeCase.lesionVessel === 'RCA' || activeCase.lesionVessel === 'PDA') && pickedAns !== null ? '#ff4d6d' : '#ffb347'}" stroke-width="3.5" stroke-linecap="round"/>
                <text x="42" y="88" font-size="10" font-weight="700" fill="#ffb347">RCA</text>
                <text x="98" y="146" font-size="9" font-weight="700" fill="#2fe0c2">PDA</text>
                <path d="M 142 36 L 160 52" fill="none" stroke="${activeCase.lesionVessel === 'LM' && pickedAns !== null ? '#ff4d6d' : '#2fe0c2'}" stroke-width="4.5" stroke-linecap="round"/>
                <text x="150" y="34" font-size="10" font-weight="700" fill="#2fe0c2">LM</text>
                <path d="M 160 52 Q 146 92 142 142" fill="none" stroke="${activeCase.lesionVessel === 'LAD' && pickedAns !== null ? '#ff4d6d' : '#4aa8ff'}" stroke-width="3.5" stroke-linecap="round"/>
                <text x="134" y="106" font-size="10" font-weight="700" fill="#4aa8ff" text-anchor="end">LAD</text>
                <path d="M 152 80 L 122 104" fill="none" stroke="${activeCase.lesionVessel === 'D1' && pickedAns !== null ? '#ff4d6d' : '#7cc2ff'}" stroke-width="2.5" stroke-linecap="round"/>
                <text x="118" y="114" font-size="9" font-weight="700" fill="#7cc2ff">D1</text>
                <path d="M 160 52 Q 178 88 176 122" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="3 2"/>
                <text x="176" y="132" font-size="8.5" fill="#94a3b8">RI</text>
                <path d="M 160 52 Q 198 78 212 134" fill="none" stroke="${activeCase.lesionVessel === 'LCx' && pickedAns !== null ? '#ff4d6d' : '#a78bfa'}" stroke-width="3.2" stroke-linecap="round"/>
                <text x="210" y="92" font-size="10" font-weight="700" fill="#a78bfa">LCx</text>
              </svg>`;
            return box;
          })());

    const quizBox = h('div.col', { style: 'gap:8px;margin-top:8px' },
      h('div.note', {},
        h('h4', {}, activeCase.title),
        h('div.small', { style: 'line-height:1.75' }, activeCase.clinical)),
      h('div', { style: 'font-weight:700;font-size:13px;line-height:1.65' }, activeCase.q),
      h('div.col', { style: 'gap:6px' },
        activeCase.options.map((opt, idx) => {
          const isChosen = pickedAns === idx;
          const isRight = pickedAns !== null && idx === activeCase.answer;
          return h('button.btn.sm.ghost', {
            style: `justify-content:flex-start;text-align:right;white-space:normal;height:auto;padding:9px 12px;border-color:${isRight ? 'var(--emerald)' : isChosen ? 'var(--crimson)' : 'var(--line-2)'};background:${isRight ? 'var(--emerald-dim)' : isChosen ? 'var(--crimson-dim)' : ''}`,
            onclick: () => {
              if (pickedAns !== null) return;
              pickedAns = idx;
              showOverlay = true;
              if (idx === activeCase.answer) {
                Gamify.addPoints(12, 'angio_case');
                toast('تشخیص دقیق آنژیوگرافی! (+۱۲ امتیاز)', 'ok');
              } else {
                toast('نادرست — رگ درگیر در فلوروسکوپی علامت‌گذاری شد.', 'warn');
              }
              renderFluoro();
              renderAnatomyQuiz();
            },
          }, opt);
        })),
      pickedAns !== null
        ? h('div.note', {},
            h('h4', {}, pickedAns === activeCase.answer ? '✓ تفسیر صحیح' : '✗ پاسخ صحیح: ' + activeCase.options[activeCase.answer]),
            h('div.small', { style: 'line-height:1.8' }, activeCase.why))
        : null
    );

    pan3Host.append(realMediaBox, quizBox);
  }

  function renderCaseSelector() {
    clear(caseSelBar);
    CASES.forEach((c, idx) => {
      caseSelBar.append(h('button.btn.sm' + (c.id === activeCase.id ? '.primary' : '.ghost'), {
        onclick: () => loadCase(c),
      }, `کیس ${faNum(idx + 1)}`));
    });
  }

  function renderAll() {
    renderCaseSelector();
    renderCArm();
    renderFluoro();
    renderAnatomyQuiz();
  }

  renderAll();
  return {
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
    },
  };
}
