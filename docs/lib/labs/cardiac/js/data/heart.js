/* ============================================================================
 * heart.js — 2D anatomical illustrations (pure SVG, no raster, no 3D).
 *
 *   heartSVG()      external anterior view, atlas style, with optional
 *                   coronary / conduction / atrial / ventricular overlays
 *   schematicSVG()  four-chamber functional cross-section used for blood flow,
 *                   valve states and the cardiac cycle animation
 *
 * Every anatomical element carries data-part="<id>" so the UI can highlight it
 * and cross-reference the structure database below.
 * ==========================================================================*/

/* ---------------------------------------------------------------- metadata */
export const PARTS = {
  ra: {
    fa: 'دهلیز راست', en: 'Right atrium', cat: 'حفرات',
    fn: 'دریافت خون بدون اکسیژن از بدن (SVC، IVC و سینوس کرونری) و انتقال آن به بطن راست از طریق دریچهٔ سه‌لتی.',
    key: ['محل گره SA در سقف آن', 'فشار ۲–۶ میلی‌متر جیوه', 'دیوارهٔ نازک (~۲ میلی‌متر)'],
  },
  rv: {
    fa: 'بطن راست', en: 'Right ventricle', cat: 'حفرات',
    fn: 'پمپ خون به گردش خون ریوی؛ دیوارهٔ نازک‌تر (۳–۵ میلی‌متر) چون مقاومت ریوی پایین است.',
    key: ['فشار سیستولیک ۱۵–۳۰ میلی‌متر جیوه', 'سپتوم بین‌بطنی از نوع عضلانی', 'ترابکول‌های عضلانی و باند مُدراتور'],
  },
  la: {
    fa: 'دهلیز چپ', en: 'Left atrium', cat: 'حفرات',
    fn: 'دریافت خون اکسیژنه از چهار ورید ریوی و انتقال آن به بطن چپ از طریق دریچهٔ میترال.',
    key: ['خلفی‌ترین حفرهٔ قلب', 'فشار ۸–۱۲ میلی‌متر جیوه', 'منشأ شایع فیبریلاسیون دهلیزی'],
  },
  lv: {
    fa: 'بطن چپ', en: 'Left ventricle', cat: 'حفرات',
    fn: 'پمپ خون به آئورت و کل بدن؛ ضخیم‌ترین دیواره (۸–۱۲ میلی‌متر) و مخروطی‌شکل با آپکس.',
    key: ['فشار سیستولیک ۱۰۰–۱۴۰ میلی‌متر جیوه', 'تولید بردار اصلی QRS', 'کسر جهشی ۵۵–۷۰٪'],
  },
  apex: {
    fa: 'آپکس قلب', en: 'Cardiac apex', cat: 'حفرات',
    fn: 'نوک قلب که عمدتاً از بطن چپ ساخته می‌شود؛ محل ضربان آپیکال و گوش دادن به صداهای میترال.',
    key: ['فضای بین‌ضلعی پنجم، خط میدانوکلاویکولار چپ', 'جابه‌جایی آن نشانهٔ بزرگ‌شدن بطن چپ است', 'در این نقطه ضخامت دیواره بیشترین است'],
  },
  septum: {
    fa: 'سپتوم بین‌بطنی', en: 'Interventricular septum', cat: 'حفرات',
    fn: 'جداسازی بطن‌ها؛ بخش فوقانی غشایی و بخش تحتانی عضلانی. مسیر شاخه‌های چپ هدایتی از درون آن می‌گذرد.',
    key: ['اولین ناحیه‌ای که دپلاریزه می‌شود (چپ→راست)', 'نقص غشایی شایع‌ترین نقص مادرزادی'],
  },
  tricuspid: {
    fa: 'دریچهٔ سه‌لتی', en: 'Tricuspid valve', cat: 'دریچه‌ها',
    fn: 'بین دهلیز و بطن راست؛ در دیاستول باز و در سیستول بسته است تا از بازگشت خون جلوگیری کند.',
    key: ['سه لت', 'محل سمع: لبهٔ چپ جناغ، فضای بین‌دنده‌ای ۴–۵', 'صدای S1'],
  },
  mitral: {
    fa: 'دریچهٔ میترال (دو‌لتی)', en: 'Mitral valve', cat: 'دریچه‌ها',
    fn: 'بین دهلیز و بطن چپ؛ تنها دریچهٔ دو‌لتی بدن با دستگاه طنابی (کوردا و پاپیلاری) پیچیده.',
    key: ['محل سمع: آپکس (فضای بین‌دنده‌ای ۵، خط میدکلاویکولار)', 'بسته‌شدن ⇒ S1', 'تنگی/نارسایی شایع'],
  },
  pulmonary_v: {
    fa: 'دریچهٔ ریوی', en: 'Pulmonary valve', cat: 'دریچه‌ها',
    fn: 'در خروجی بطن راست؛ سه لت نیم‌هلالی، در سیستول باز می‌شود.',
    key: ['محل سمع: فضای بین‌دنده‌ای ۲ چپ', 'بسته‌شدن ⇒ S2 (جزء P2)'],
  },
  aortic_v: {
    fa: 'دریچهٔ آئورت', en: 'Aortic valve', cat: 'دریچه‌ها',
    fn: 'در خروجی بطن چپ؛ سه لت نیم‌هلالی. سینوس‌های والسالوا منشأ شریان‌های کرونر هستند.',
    key: ['محل سمع: فضای بین‌دنده‌ای ۲ راست', 'بسته‌شدن ⇒ S2 (جزء A2)', 'تنگی آئورت ⇒ سوفل سیستولیک'],
  },
  aorta: {
    fa: 'آئورت', en: 'Aorta', cat: 'عروق بزرگ',
    fn: 'بزرگ‌ترین شریان بدن؛ آئورت صعودی، قوس و آئورت نزولی. خون اکسیژنه را به گردش خون سیستمیک می‌رساند.',
    key: ['قوس سه شاخه: براکیوسفالیک، کاروتید مشترک چپ، ساب‌کلاوین چپ', 'کشسان‌ترین شریان بدن', 'فشار نبضی'],
  },
  pulmonary_a: {
    fa: 'تنهٔ ریوی و شریان‌های ریوی', en: 'Pulmonary trunk & arteries', cat: 'عروق بزرگ',
    fn: 'تنها شریان‌های بدن که خون بدون اکسیژن حمل می‌کنند؛ خون را به دو ریه می‌برد.',
    key: ['تنه از بطن راست', 'شاخهٔ چپ و راست', 'فشار ریوی ۲۵/۱۰ میلی‌متر جیوه'],
  },
  svc: {
    fa: 'ورید اجوف فوقانی', en: 'Superior vena cava', cat: 'عروق بزرگ',
    fn: 'خون بدون اکسیژن سر، گردن و اندام‌های فوقانی را به دهلیز راست می‌آورد.',
    key: ['محل گره SA در محل اتصال آن به دهلیز راست', 'در تصویر رادیوگرافی لبهٔ راست قلب'],
  },
  ivc: {
    fa: 'ورید اجوف تحتانی', en: 'Inferior vena cava', cat: 'عروق بزرگ',
    fn: 'خون بدون اکسیژن تنه و اندام‌های تحتانی را به دهلیز راست می‌آورد.',
    key: ['بزرگ‌ترین ورید بدن', 'دریچهٔ اکوستا-کیاری در دهانهٔ آن'],
  },
  pulmonary_veins: {
    fa: 'وریدهای ریوی', en: 'Pulmonary veins', cat: 'عروق بزرگ',
    fn: 'چهار ورید که خون اکسیژنه را از ریه‌ها به دهلیز چپ می‌آورند (تنها وریدهای اکسیژنهٔ بدن).',
    key: ['دو ورید از هر ریه', 'محل ورود آنها در تصویر، خلفی است'],
  },
  lad: {
    fa: 'شریان بین‌بطنی قدامی (LAD)', en: 'Left anterior descending', cat: 'کرونر',
    fn: 'شریان حیاتی تغذیه‌کنندهٔ دیوارهٔ قدامی بطن چپ و دو‌سوم قدامی سپتوم.',
    key: ['«بیوه‌ساز» — انسداد آن وسیع‌ترین سکته را می‌دهد', 'ST elevation در V1–V4'],
  },
  rca: {
    fa: 'شریان کرونر راست', en: 'Right coronary artery', cat: 'کرونر',
    fn: 'تغذیهٔ بطن راست، دیوارهٔ تحتانی بطن چپ و در ۶۰٪ افراد گره SA و AV.',
    key: ['انسداد ⇒ انفارکتوس تحتانی (II، III، aVF)', 'بلوک AV در انفارکتوس تحتانی'],
  },
  lcx: {
    fa: 'شریان سیرکومفلکس چپ', en: 'Left circumflex', cat: 'کرونر',
    fn: 'تغذیهٔ دیوارهٔ لترال و خلفی بطن چپ.',
    key: ['انسداد ⇒ تغییرات در I، aVL، V5–V6'],
  },
  sa_node: {
    fa: 'گره سینوسی-دهلیزی (SA)', en: 'Sinoatrial node', cat: 'سیستم هدایت',
    fn: 'پیسمیکر طبیعی قلب با سرعت ۶۰–۱۰۰ ضربان در دقیقه؛ محل شروع موج P.',
    key: ['محل: اتصال SVC به دهلیز راست', 'تأمین خونی از RCA در ۶۰٪', 'تأثیر مستقیم عصب واگ'],
  },
  av_node: {
    fa: 'گره دهلیزی-بطنی (AV)', en: 'Atrioventricular node', cat: 'سیستم هدایت',
    fn: 'دروازهٔ تأخیر (~۹۰ میلی‌ثانیه) بین دهلیز و بطن؛ تنها مسیر طبیعی عبور تحریک.',
    key: ['سرعت هدایت بسیار کند (~۰٫۰۵ متر/ثانیه)', 'سطح آستانهٔ بلوک‌های AV', 'پیسمیکر پشتیبان با سرعت ۴۰–۶۰'],
  },
  his: {
    fa: 'دستهٔ هیس', en: 'Bundle of His', cat: 'سیستم هدایت',
    fn: 'هدایت تحریک از گره AV به شاخه‌های راست و چپ در سپتوم.',
    key: ['سرعت ~۲ متر/ثانیه', 'محل بلوک درجهٔ دو (موبیتز)'],
  },
  bundles: {
    fa: 'شاخه‌های دسته (چپ و راست)', en: 'Bundle branches', cat: 'سیستم هدایت',
    fn: 'شاخهٔ راست به بطن راست و شاخهٔ چپ (دو تقسیم قدامی/خلفی) به بطن چپ می‌رود.',
    key: ['بلوک شاخهٔ راست ⇒ QRS پهن با rSR′ در V1', 'بلوک شاخهٔ چپ ⇒ QRS پهن با R دندانه‌دار در V6'],
  },
  purkinje: {
    fa: 'الیاف پورکینژ', en: 'Purkinje fibres', cat: 'سیستم هدایت',
    fn: 'سریع‌ترین مسیر هدایت (۴–۵ متر/ثانیه)؛ دپلاریزاسیون هم‌زمان کل میوکارد بطنی.',
    key: ['شروع از اندوکارد به اپی‌کارد', 'باعث هم‌زمانی انقباض بطن‌ها'],
  },
  myocardium: {
    fa: 'میوکارد', en: 'Myocardium', cat: 'لایه‌ها',
    fn: 'لایهٔ عضلانی ضخیم قلب؛ سلول‌های انقباضی با دیسک‌های بین‌سلولی و اتصالات Gap.',
    key: ['ضخامت: بطن چپ ۸–۱۲، بطن راست ۳–۵ میلی‌متر', 'مصرف ۷۰٪ اکسیژن خون کرونر در حالت استراحت'],
  },
  endocardium: {
    fa: 'اندوکارد', en: 'Endocardium', cat: 'لایه‌ها',
    fn: 'لایهٔ نازک اندوتلیالی داخلی که حفرات و دریچه‌ها را می‌پوشاند.',
    key: ['محل شروع اندوکاردیت', 'بستر ترومبوز در انفارکتوس'],
  },
  epicardium: {
    fa: 'اپی‌کارد (پری‌کارد احشایی)', en: 'Epicardium', cat: 'لایه‌ها',
    fn: 'لایهٔ خارجی؛ شریان‌های کرونر در آن قرار دارند.',
    key: ['التهاب آن ⇒ پری‌کاردیت با ST elevation منتشر'],
  },
  pericardium: {
    fa: 'کیسهٔ پری‌کارد', en: 'Pericardium', cat: 'لایه‌ها',
    fn: 'کیسهٔ دولایه با ۱۵–۵۰ میلی‌لیتر مایع روان‌کننده که قلب را در جای خود نگه می‌دارد.',
    key: ['تامپوناد ⇒ کاهش پرشدگی و افت فشار', 'پری‌کاردیت ⇒ درد پلورتیک و اصطکاک'],
  },
};

/* ---------------------------------------------------------------- palette */
/* پالت از نمونه‌برداری رنگ تصویر مرجع آناتومی (Blausen) گرفته شده است */
const C = {
  myo1: '#f0a58e', myo2: '#d4705a', myo3: '#a8442f', myo4: '#6b2418',
  atrium1: '#f2b49c', atrium2: '#c06a52',
  vein1: '#8f9ce8', vein2: '#6169c8', vein3: '#33368a', vein4: '#22245e',
  art1: '#f0664a', art2: '#cf2417', art3: '#8f1a10',
  fat1: '#f6dbaa', fat2: '#d8b878', fat3: '#a88a4e',
  nerve: '#f6e6b0',
};

/* ---- geometry helpers ---------------------------------------------------- */
/** Catmull-Rom → cubic Bézier, closed. Keeps the illustration editable as a
 *  short list of anatomical landmarks instead of opaque path data. */
function smoothClosed(pts, tension = 1) {
  const n = pts.length;
  const P = (i) => pts[(i + n) % n];
  let d = `M${P(0)[0]} ${P(0)[1]}`;
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = [p1[0] + ((p2[0] - p0[0]) / 6) * tension, p1[1] + ((p2[1] - p0[1]) / 6) * tension];
    const c2 = [p2[0] - ((p3[0] - p1[0]) / 6) * tension, p2[1] - ((p3[1] - p1[1]) / 6) * tension];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return d + 'Z';
}
const smoothOpen = (pts) => {
  const n = pts.length;
  const P = (i) => pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M${P(0)[0]} ${P(0)[1]}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return d;
};

/* ---- the cardiac silhouette (anterior view, patient's right = image left) - */
const SIL_PTS = [
  [404, 376], [350, 398], [310, 448], [302, 520], [328, 596], [370, 686],
  [436, 756], [520, 796], [600, 806], [664, 780], [718, 712], [744, 626],
  [740, 544], [716, 470], [692, 420], [656, 392], [610, 386], [556, 406], [500, 400], [452, 388],
];
const SILHOUETTE = smoothClosed(SIL_PTS);
const CLIP = 'clipPathSil';

/* landmark list keeps every overlay honest: no stray lines outside the mass */
const IV_GROOVE = smoothOpen([[600, 500], [584, 566], [588, 650], [598, 726], [604, 792]]);
const AV_GROOVE = smoothOpen([[700, 462], [640, 500], [560, 522], [470, 540], [396, 556], [330, 596]]);

/* striations: curved muscle bundles that follow the ventricular surface */
function fibrePaths() {
  let out = '';
  for (let i = 0; i < 19; i++) {
    const y = 400 + i * 23;
    const bow = 10 + (i % 5) * 7;
    const sag = (i % 2 ? 1 : -1) * (4 + (i % 3) * 4);
    const d = `M296 ${y + sag}C404 ${y - bow}, 566 ${y + bow * 0.75}, 770 ${y - 8 + sag}`;
    out += `<path d="${d}" stroke="#7a2a17" stroke-opacity=".075" stroke-width="${(1 + (i % 3) * 0.4).toFixed(1)}" fill="none"/>`;
    if (i % 3 === 0) out += `<path d="${d}" transform="translate(0 3.5)" stroke="#ffe2d2" stroke-opacity=".05" stroke-width="1.4" fill="none"/>`;
  }
  return out;
}

export function heartSVG(opts = {}) {
  const { coronaries = true, conduction = false, labels = false, lungs = false, valves = false, cls = '', beat = 0 } = opts;

  /* vessel helper: a tube drawn as a thick stroke + a soft inner sheen */
  const tube = (d, w, kind = 'art', extra = '') => {
    const fill = kind === 'art' ? 'url(#artG)' : 'url(#veinG)';
    const edge = kind === 'art' ? '#5e1018' : '#17325c';
    return `<g ${extra}>
      <path d="${d}" stroke="${edge}" stroke-width="${w + 5}" fill="none" stroke-linecap="round"/>
      <path d="${d}" stroke="${fill}" stroke-width="${w}" fill="none" stroke-linecap="round"/>
      <path d="${d}" stroke="#ffffff" stroke-opacity=".2" stroke-width="${Math.max(2.5, w * 0.22)}" fill="none"
            stroke-linecap="round" transform="translate(${-w * 0.15} ${-w * 0.15})"/>
      <path d="${d}" stroke="#0b1a2e" stroke-opacity=".22" stroke-width="${Math.max(2, w * 0.16)}" fill="none"
            stroke-linecap="round" transform="translate(${w * 0.2} ${w * 0.16})"/>
    </g>`;
  };

  const defs = `
  <defs>
    <clipPath id="${CLIP}"><path d="${SILHOUETTE}"/></clipPath>
    <linearGradient id="baseG" x1=".12" y1="0" x2=".88" y2="1">
      <stop offset="0" stop-color="#f2ad95"/><stop offset=".3" stop-color="#dc7d64"/>
      <stop offset=".66" stop-color="#b9523a"/><stop offset="1" stop-color="#8a3a26"/>
    </linearGradient>
    <radialGradient id="raG" cx=".34" cy=".26" r=".92">
      <stop offset="0" stop-color="#f4baa2" stop-opacity=".96"/><stop offset="1" stop-color="#c06a52" stop-opacity=".3"/>
    </radialGradient>
    <radialGradient id="rvG" cx=".4" cy=".3" r=".95">
      <stop offset="0" stop-color="#eda489" stop-opacity=".88"/><stop offset="1" stop-color="#b05c45" stop-opacity=".2"/>
    </radialGradient>
    <radialGradient id="lvG" cx=".42" cy=".3" r="1">
      <stop offset="0" stop-color="#e08d72" stop-opacity=".55"/><stop offset="1" stop-color="#8e3b26" stop-opacity=".9"/>
    </radialGradient>
    <linearGradient id="veinG" x1="0" y1="0" x2="1" y2=".25">
      <stop offset="0" stop-color="#3a3f8e"/><stop offset=".3" stop-color="#98a4ee"/>
      <stop offset=".62" stop-color="#6169c8"/><stop offset="1" stop-color="#33368a"/>
    </linearGradient>
    <linearGradient id="artG" x1="0" y1="0" x2="1" y2=".25">
      <stop offset="0" stop-color="#8f1a10"/><stop offset=".3" stop-color="#f0664a"/>
      <stop offset=".62" stop-color="#cf2417"/><stop offset="1" stop-color="#8f1a10"/>
    </linearGradient>
    <radialGradient id="shine" cx=".3" cy=".18" r=".8">
      <stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".5" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vig" cx=".52" cy=".44" r=".66">
      <stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#3a1008" stop-opacity=".62"/>
    </radialGradient>
    <linearGradient id="fatG" x1="0" y1="0" x2=".6" y2="1">
      <stop offset="0" stop-color="#f9e4b6"/><stop offset=".55" stop-color="#eccd8e"/><stop offset="1" stop-color="#c8a561"/>
    </linearGradient>
    <linearGradient id="laaG" x1=".1" y1="0" x2=".9" y2="1">
      <stop offset="0" stop-color="#f6c2ae"/><stop offset=".6" stop-color="#e09480"/><stop offset="1" stop-color="#b96250"/>
    </linearGradient>
    <filter id="texF" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.014 0.05" numOctaves="4" seed="13"/>
      <feColorMatrix type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope=".55"/></feComponentTransfer>
    </filter>
    <filter id="soft2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="soft6" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="10"/></filter>
    <filter id="glow" x="-70%" y="-70%" width="240%" height="240%">
      <feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="drop" x="-25%" y="-20%" width="150%" height="150%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000" flood-opacity=".45"/></filter>
  </defs>`;

  const lungsG = lungs ? `
  <g data-part="lungs" opacity=".5">
    <path d="M300 250C244 208 166 196 118 238c-44 38-56 130-50 236 8 132 44 244 108 300 46 40 94 34 122-14 24-42 22-128 16-208-6-86 6-160-14-302Z" fill="#274867" opacity=".2" stroke="#3d6b96" stroke-width="2"/>
    <path d="M700 250c56-42 134-54 182-12 44 38 56 130 50 236-8 132-44 244-108 300-46 40-94 34-122-14-24-42-22-128-16-208 6-86 10-160 14-302Z" fill="#274867" opacity=".16" stroke="#3d6b96" stroke-width="2"/>
  </g>` : '';

  return `<svg viewBox="0 0 1000 1000" class="heart-svg ${cls}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="نمای قدامی قلب انسان">
  ${defs}
  ${lungsG}
  <ellipse cx="520" cy="856" rx="250" ry="34" fill="#000" opacity=".35" filter="url(#soft6)"/>

  <!-- ============ 1. structures BEHIND the heart (drawn first, so the mass
                        naturally hides their intra-cardiac segments) ======= -->
  <!-- pulmonary veins: enter the left atrium from behind -->
  <g data-part="pulmonary_veins">
    ${tube('M690 392C760 384 812 380 852 386', 26, 'vein')}
    ${tube('M694 432C762 440 812 448 852 456', 26, 'vein')}
  </g>

  <!-- aorta: ONE continuous tube, root → ascending → arch → descending -->
  <g data-part="aorta">
    ${tube('M562 520C550 448 548 380 562 328C576 274 614 250 660 254C706 258 726 290 724 340C722 402 716 464 710 524', 58, 'art')}
    ${tube('M596 282C586 236 580 196 576 160', 25, 'art')}
    ${tube('M576 164C564 146 548 136 530 132', 17, 'art')}
    ${tube('M576 164C582 144 586 126 588 106', 17, 'art')}
    ${tube('M662 254C660 214 662 176 666 138', 22, 'art')}
    ${tube('M708 292C718 250 726 212 732 174', 20, 'art')}
  </g>

  <!-- right pulmonary artery: passes BEHIND the ascending aorta -->
  <g data-part="pulmonary_a">${tube('M548 402C516 406 482 414 454 426', 32, 'vein')}</g>

  <!-- pulmonary trunk + left pulmonary artery: cross IN FRONT of the aorta -->
  <g data-part="pulmonary_a">
    ${tube('M516 560C506 494 514 434 548 398', 58, 'vein')}
    ${tube('M548 400C590 374 638 364 686 366C716 368 736 376 752 388', 34, 'vein')}
  </g>

  <!-- superior & inferior vena cava (their intra-atrial ends are hidden below) -->
  <g data-part="svc">${tube('M408 28C394 120 380 240 386 372', 56, 'vein')}</g>
  <g data-part="ivc">${tube('M410 918C400 856 396 786 402 700', 64, 'vein')}</g>

  <!-- ============ 2. the cardiac mass ============ -->
  <g data-part="myocardium">
    <path d="${SILHOUETTE}" fill="url(#baseG)" stroke="#4d131b" stroke-width="3.4"/>
    <g clip-path="url(#${CLIP})">
      <!-- chamber volumes read through the surface -->
      <ellipse data-part="ra" cx="374" cy="452" rx="88" ry="112" fill="url(#raG)"/>
      <ellipse data-part="rv" cx="446" cy="668" rx="142" ry="132" fill="url(#rvG)" opacity=".72"/>
      <ellipse data-part="lv" cx="626" cy="614" rx="128" ry="164" fill="url(#lvG)" opacity=".78" transform="rotate(-12 626 614)"/>
      <!-- انحنای آزاد دیوارهٔ چپ: نور از بالا-چپ -->
      <path d="M700 470C752 540 758 640 726 726C706 780 668 806 620 812" stroke="#3f1108" stroke-opacity=".3" stroke-width="34" fill="none" filter="url(#soft6)"/>
      <ellipse data-part="la" cx="652" cy="414" rx="78" ry="56" fill="url(#raG)" opacity=".75"/>
      <!-- striations: curved muscle bundles -->
      <g opacity=".9">${fibrePaths()}</g>
      <!-- micro-grain of the myocardial surface -->
      <rect x="0" y="0" width="1000" height="1000" filter="url(#texF)" opacity=".13" style="mix-blend-mode:overlay"/>
      <!-- interventricular + atrioventricular grooves: deep folds -->
      <path d="${IV_GROOVE}" stroke="#5b1c10" stroke-width="26" stroke-opacity=".34" fill="none" filter="url(#soft6)"/>
      <path d="${AV_GROOVE}" stroke="#5b1c10" stroke-width="30" stroke-opacity=".28" fill="none" filter="url(#soft6)"/>
      <!-- ambient occlusion at the apex and under the great vessels -->
      <ellipse cx="540" cy="800" rx="220" ry="90" fill="#5b1c10" opacity=".22" filter="url(#soft6)"/>
      <ellipse cx="470" cy="400" rx="140" ry="60" fill="#4a150c" opacity=".26" filter="url(#soft6)"/>
      <!-- key light (upper left) + rim light (upper left contour) -->
      <path d="${SILHOUETTE}" fill="url(#shine)"/>
      <ellipse cx="404" cy="560" rx="120" ry="200" fill="#ffd2bb" opacity=".22" filter="url(#soft6)" transform="rotate(-8 404 560)"/>
      <ellipse cx="690" cy="740" rx="150" ry="170" fill="#4a150c" opacity=".3" filter="url(#soft6)"/>
      <path d="M404 376C350 398 310 448 302 520C298 560 302 600 312 636" stroke="#ffd9c4" stroke-opacity=".34"
            stroke-width="12" fill="none" stroke-linecap="round" filter="url(#soft2)"/>
      <path d="${SILHOUETTE}" fill="url(#vig)"/>
    </g>
    <path d="${SILHOUETTE}" fill="none" stroke="#3f0e15" stroke-width="3.4" opacity=".85"/>
  </g>

  <!-- ============ 3. atrial appendages (surface, on top of the mass) ======= -->
  <g data-part="ra">
    <path d="M408 380C392 362 360 360 348 380C338 397 346 418 366 426C386 434 404 424 408 406C412 394 412 386 408 380Z"
          fill="url(#laaG)" stroke="#8a3a26" stroke-width="1.8"/>
    <path d="M398 382C384 370 362 368 350 376" fill="none" stroke="#7d2f1e" stroke-opacity=".45" stroke-width="2"/>
    <path d="M392 396C378 392 364 394 356 402" fill="none" stroke="#7d2f1e" stroke-opacity=".35" stroke-width="1.6"/>
    <path d="M404 374C386 360 362 358 344 368M332 386C336 396 344 404 356 408" fill="none" stroke="#5f1a22" stroke-opacity=".3" stroke-width="2.6"/>
    <path d="M330 380C336 372 348 366 360 366" fill="none" stroke="#f6d5d2" stroke-opacity=".3" stroke-width="3" stroke-linecap="round"/>
  </g>
  <g data-part="la">
    <path d="M662 392C682 374 706 378 714 398C721 417 710 435 690 439C674 442 662 432 660 416C658 406 658 398 662 392Z"
          fill="url(#laaG)" stroke="#8a3a26" stroke-width="1.8"/>
    <path d="M672 396C684 388 698 390 706 398" fill="none" stroke="#7d2f1e" stroke-opacity=".4" stroke-width="1.8"/>
    <path d="M668 392C682 384 698 386 706 396" fill="none" stroke="#f6d5d2" stroke-opacity=".26" stroke-width="2.8" stroke-linecap="round"/>
  </g>

  <!-- ============ 4. epicardial fat pads in the grooves ============ -->
  <g data-part="fat" fill="none" stroke-linecap="round">
    <path d="${AV_GROOVE}" stroke="#8a4028" stroke-width="22" stroke-opacity=".34" filter="url(#soft2)"/>
    <path d="${AV_GROOVE}" stroke="url(#fatG)" stroke-width="11" stroke-opacity=".82" filter="url(#soft2)"/>
    <path d="${IV_GROOVE}" stroke="#8a4028" stroke-width="20" stroke-opacity=".3" filter="url(#soft2)"/>
    <path d="${IV_GROOVE}" stroke="url(#fatG)" stroke-width="10" stroke-opacity=".8" filter="url(#soft2)"/>
    ${[
      [604, 566, 15, 8], [598, 640, 13, 7], [608, 706, 11, 6],
      [496, 476, 13, 7], [430, 506, 11, 6], [700, 484, 12, 7],
    ].map(([x, y, rx, ry], i) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#fatG)" opacity=".62" filter="url(#soft2)" transform="rotate(${-16 + (i % 4) * 8} ${x} ${y})"/>`).join('')}
  </g>

  <!-- ============ 5. coronary arteries ============ -->
  ${coronaries ? `
  <g data-part="coronaries" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <g data-part="lad">
      <path d="${IV_GROOVE}" stroke="#7d150c" stroke-width="12" stroke-opacity=".55"/>
      <path d="${IV_GROOVE}" stroke="url(#artG)" stroke-width="8.5"/>
      <path d="${IV_GROOVE}" stroke="#ffb9a2" stroke-width="2" stroke-opacity=".5" transform="translate(-2 0)"/>
      <path d="M590 596c30-10 58-6 82 8M596 668c30-8 56-2 78 12M602 736c26-4 48 4 66 16M596 566c-28-8-52-4-72 10"
            stroke="url(#artG)" stroke-width="4.6"/>
      <path d="M612 604c22 8 38 22 50 40M622 682c20 8 34 20 44 36M600 750c16 12 26 28 30 46"
            stroke="#cf2417" stroke-width="3.2" opacity=".92"/>
      <path d="M614 606c18 6 30 16 42 30M624 684c14 6 26 16 34 28" stroke="#ff9d88" stroke-width="1.3" opacity=".5"/>
    </g>
    <g data-part="lcx">
      <path d="M688 472C666 488 640 496 612 500" stroke="#7d150c" stroke-width="11" stroke-opacity=".5"/>
      <path d="M688 472C666 488 640 496 612 500" stroke="url(#artG)" stroke-width="8"/>
      <path d="M700 480c14 26 18 54 12 80M690 548c-4 24-12 46-24 64M706 512c16 14 26 32 30 52"
            stroke="#cf2417" stroke-width="4" opacity=".95"/>
      <path d="M702 528c12 10 20 24 24 40" stroke="#ff9d88" stroke-width="1.4" opacity=".45"/>
    </g>
    <g data-part="rca">
      <path d="M560 524C486 540 410 556 356 590" stroke="#7d150c" stroke-width="11" stroke-opacity=".5"/>
      <path d="M560 524C486 540 410 556 356 590" stroke="url(#artG)" stroke-width="8"/>
      <path d="M560 524C486 540 410 556 356 590" stroke="#ffb9a2" stroke-width="2" stroke-opacity=".4" transform="translate(0 -3)"/>
      <path d="M368 584c-16 14-26 32-30 52M352 606c-26 30-40 66-44 106M420 560c-8 22-10 44-6 66"
            stroke="#cf2417" stroke-width="4.2" opacity=".95"/>
      <path d="M340 642c-8 20-12 40-12 60" stroke="#cf2417" stroke-width="2.8" opacity=".9"/>
    </g>
    <!-- cardiac veins, running with the arteries -->
    <path data-part="cardiac_veins" d="M612 606c-14 26-18 54-16 82M600 700c-10 24-12 48-8 70M470 512c-30 14-58 30-80 50"
          stroke="url(#veinG)" stroke-width="3.4" opacity=".8"/>
    <path data-part="coronary_sinus" d="M330 604c60-22 140-34 214-40" stroke="#5a63c0" stroke-width="7" opacity=".8"/>
  </g>` : ''}

  <!-- ============ 6. conduction system ============ -->
  ${conduction ? `
  <g data-part="conduction" filter="url(#glow)">
    <g data-part="sa_node"><ellipse cx="398" cy="372" rx="17" ry="12" fill="#ffd166" stroke="#a8761c" stroke-width="2"/></g>
    <g data-part="av_node"><ellipse cx="560" cy="512" rx="15" ry="11" fill="#ffd166" stroke="#a8761c" stroke-width="2"/></g>
    <path data-part="his" d="M560 524c4 18 8 32 10 44" stroke="#ffd166" stroke-width="6" stroke-linecap="round" fill="none"/>
    <g data-part="bundles" stroke="#ffd166" stroke-width="4.4" fill="none" stroke-linecap="round">
      <path d="M570 568c-18 24-32 52-40 82"/><path d="M572 568c20 22 34 52 42 86"/>
    </g>
    <g data-part="purkinje" stroke="#ffe9a8" stroke-width="2.4" fill="none" opacity=".95">
      <path d="M530 650c-24 32-40 70-48 112M556 654c24 26 40 64 46 106"/>
      <path d="M520 700c22 18 46 26 74 26M540 750c20 14 44 18 68 16"/>
    </g>
  </g>` : ''}

  <!-- ============ 7. valve markers (surface projection) ============ -->
  ${valves ? `
  <g data-part="valves">
    <g data-part="tricuspid"><ellipse cx="462" cy="534" rx="30" ry="10" fill="#7be0ff" opacity=".45" stroke="#a8ecff" stroke-width="2" transform="rotate(-14 462 534)"/></g>
    <g data-part="mitral"><ellipse cx="572" cy="512" rx="30" ry="10" fill="#7be0ff" opacity=".45" stroke="#a8ecff" stroke-width="2" transform="rotate(-10 572 512)"/></g>
    <g data-part="pulmonary_v"><ellipse cx="512" cy="470" rx="24" ry="9" fill="#7be0ff" opacity=".4" stroke="#a8ecff" stroke-width="2"/></g>
    <g data-part="aortic_v"><ellipse cx="556" cy="470" rx="24" ry="9" fill="#7be0ff" opacity=".4" stroke="#a8ecff" stroke-width="2"/></g>
  </g>` : ''}

  <!-- ============ 8. labels ============ -->
  ${labels ? `
  <g class="hb-labels" font-family="system-ui, Tahoma" font-size="17" fill="#cfe4ff">
    ${[
      ['آئورت', 792, 150, 690, 300, 'start'],
      ['تنهٔ ریوی', 258, 372, 512, 468, 'end'],
      ['ورید اجوف فوقانی', 148, 120, 372, 130, 'end'],
      ['دهلیز راست', 148, 470, 328, 452, 'end'],
      ['بطن راست', 168, 700, 440, 690, 'end'],
      ['بطن چپ', 872, 700, 716, 690, 'start'],
      ['دهلیز چپ', 884, 372, 690, 404, 'start'],
      ['ورید اجوف تحتانی', 168, 880, 396, 860, 'end'],
    ].map(([t, tx, ty, lx, ly, an]) => `
      <g opacity=".95">
        <line x1="${an === 'end' ? tx + 8 : tx - 8}" y1="${ty - 6}" x2="${lx}" y2="${ly}" stroke="#6f8bab" stroke-width="1.3" stroke-dasharray="4 4"/>
        <text x="${tx}" y="${ty}" text-anchor="${an}" font-weight="600">${t}</text>
      </g>`).join('')}
  </g>` : ''}
  </svg>`;
}

/* ==========================================================================
 * Four-chamber functional schematic (cross-section).
 * Coordinates are chosen so the four chambers read like a textbook diagram.
 * ========================================================================*/
export function schematicSVG(opts = {}) {
  const { conduction = false, flow = false } = opts;
  return `<svg viewBox="0 0 900 700" xmlns="http://www.w3.org/2000/svg" class="schematic-svg">
  <defs>
    <linearGradient id="sRa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b6ea8"/><stop offset="1" stop-color="#22436b"/></linearGradient>
    <linearGradient id="sRv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f5b91"/><stop offset="1" stop-color="#1b3457"/></linearGradient>
    <linearGradient id="sLa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b8565f"/><stop offset="1" stop-color="#8a3038"/></linearGradient>
    <linearGradient id="sLv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c76a6f"/><stop offset="1" stop-color="#96313c"/></linearGradient>
    <filter id="sGlow"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <marker id="arrowOx" markerWidth="10" markerHeight="10" refX="7" refY="3" orient="auto">
      <path d="M0 0l7 3-7 3Z" fill="#ff6b7a"/></marker>
    <marker id="arrowDe" markerWidth="10" markerHeight="10" refX="7" refY="3" orient="auto">
      <path d="M0 0l7 3-7 3Z" fill="#6aa5ef"/></marker>
  </defs>

  <!-- vessel stubs -->
  <g stroke-width="3">
    <path d="M196 150c-40-16-72-24-96-20v92c24-4 56 4 96 20Z" fill="url(#sRa)" stroke="#173050" data-part="svc"/>
    <path d="M196 470c-40 12-72 26-96 44v66c26-18 58-30 96-38Z" fill="url(#sRa)" stroke="#173050" data-part="ivc"/>
    <path d="M700 210c56-14 96-14 130 0v58c-34-14-74-14-130 0Z" fill="url(#sLa)" stroke="#6b1f27" data-part="pulmonary_veins"/>
    <path d="M508 132c-6-40-4-70 8-92h52c-12 24-14 54-8 92Z" fill="url(#sLv)" stroke="#6b1f27" data-part="aorta"/>
    <path d="M430 138c-4-36-2-64 8-84h44c-10 22-12 48-8 84Z" fill="url(#sRv)" stroke="#173050" data-part="pulmonary_a"/>
  </g>

  <!-- chambers -->
  <g data-part="ra"><path d="M196 150c86-24 168-14 196 40 16 30 14 76-4 112-22 44-70 72-118 72-46 0-74-24-74-70Z" fill="url(#sRa)" stroke="#173050" stroke-width="3"/></g>
  <g data-part="rv"><path d="M196 452c52-26 122-24 164 14 44 40 40 122-2 164-34 34-92 42-134 18-36-20-40-70-40-108 0-34 2-70 12-88Z" fill="url(#sRv)" stroke="#173050" stroke-width="3"/></g>
  <g data-part="la"><path d="M470 190c76-30 168-20 216 24 32 30 26 84-8 112-38 32-118 40-176 14-30-14-46-46-40-80 4-28 8-56 8-70Z" fill="url(#sLa)" stroke="#6b1f27" stroke-width="3"/></g>
  <g data-part="lv"><path d="M470 348c64-24 156-16 194 40 34 50 22 134-20 182-38 44-104 58-152 30-40-24-50-78-44-130 4-44 10-90 22-122Z" fill="url(#sLv)" stroke="#6b1f27" stroke-width="3"/></g>

  <!-- septum -->
  <g data-part="septum"><path d="M430 176c14 76 18 152 14 228-4 76-16 140-30 190 22 12 46 12 66 0 14-52 24-118 26-196 2-78-4-152-16-222Z" fill="#4a2028" stroke="#2f1216" stroke-width="3" opacity=".95"/></g>

  <!-- valves -->
  <g class="valves" stroke="#dfe9f5" stroke-width="3.4" fill="none">
    <g data-part="tricuspid"><path d="M392 300c14-10 30-10 44 0"/><path d="M392 300l6 18M436 300l-6 18"/></g>
    <g data-part="mitral"><path d="M470 300c16-12 34-12 50 0"/><path d="M470 300l7 19M520 300l-7 19"/></g>
    <path data-part="pulmonary_v" d="M452 132c10-10 22-10 32 0" />
    <path data-part="aortic_v" d="M528 132c10-10 22-10 32 0" />
  </g>

  ${conduction ? `
  <g filter="url(#sGlow)">
    <circle data-part="sa_node" cx="236" cy="170" r="11" fill="#ffd166" stroke="#a8791a" stroke-width="2"/>
    <circle data-part="av_node" cx="424" cy="286" r="10" fill="#ffd166" stroke="#a8791a" stroke-width="2"/>
    <path data-part="his" d="M424 296v26" stroke="#ffd166" stroke-width="5" stroke-linecap="round"/>
    <path data-part="bundles" d="M424 322c-14 16-24 36-30 56M424 322c14 16 22 36 28 58" stroke="#ffd166" stroke-width="4" fill="none"/>
    <path data-part="purkinje" d="M394 378c-14 34-22 76-22 120M452 380c12 34 18 74 18 116" stroke="#ffe9a8" stroke-width="2.4" fill="none"/>
    <circle data-part="sa_node_pulse" cx="236" cy="170" r="11" fill="none" stroke="#ffd166" stroke-width="2" opacity="0"/>
  </g>` : ''}

  ${flow ? `
  <g class="flow" stroke-width="3.6" fill="none" stroke-linecap="round">
    <path data-flow="venous" d="M120 196c60-6 96 20 100 60 4 40-6 90 10 140" stroke="#6aa5ef" marker-end="url(#arrowDe)" stroke-dasharray="9 7"/>
    <path data-flow="pulm" d="M300 340c30 40 62 62 96 70 40 10 66-6 82-30" stroke="#6aa5ef" marker-end="url(#arrowDe)" stroke-dasharray="9 7"/>
    <path data-flow="pulmback" d="M700 232c-60-6-108 10-140 46" stroke="#ff6b7a" marker-end="url(#arrowOx)" stroke-dasharray="9 7"/>
    <path data-flow="systemic" d="M540 132c-4-40 4-70 22-88" stroke="#ff6b7a" marker-end="url(#arrowOx)" stroke-dasharray="9 7"/>
  </g>` : ''}
  </svg>`;
}

/* ==========================================================================
 * circulationSVG() — نمودار گردش خون (دو گردش)، خطی و آشکار.
 *
 * به‌جای نمودار چهار‌حفره با خط‌های جریان نامرتب، یک مسیر کامل خطی ساخته می‌شود:
 *   بدن → وریدها → RA → RV → تنهٔ ریوی → ریه‌ها → وریدهای ریوی → LA → LV
 *   → آئورت → بدن
 * رنگ: آبی = خون بدون اکسیژن (ورید)، قرمز = خون اکسیژنه (شریان). هر بخش
 * data-part دارد تا قابل انتخاب/هایلایت باشد.
 * ==========================================================================*/
export function circulationSVG(opts = {}) {
  // نمودار گردش خون به‌صورت figure-of-eight استاندارد کتاب‌های درسی:
  // قلب در مرکز، گردش ریوی (کوچک) بالای قلب، گردش سیستمیک (بزرگ) پایین قلب.
  // آبی = خون بی‌اکسیژن، قرمز = خون اکسیژن‌دار؛ تغییر رنگ در ریه‌ها و بدن رخ می‌دهد.
  const OX = '#3b7fd4';   // آبی — خون بی‌اکسیژن
  const AX = '#e2504a';   // قرمز — خون اکسیژن‌دار
  const flow = (d, color, marker) =>
    `<path d="${d}" stroke="${color}" stroke-width="9" fill="none" stroke-linecap="round" marker-end="url(#${marker})"/>`;

  return `<svg viewBox="0 0 1000 660" xmlns="http://www.w3.org/2000/svg" class="heart-svg circulation" role="img" aria-label="نمودار گردش خون در قلب">
  <defs>
    <marker id="cA" markerWidth="12" markerHeight="12" refX="8" refY="3.5" orient="auto">
      <path d="M0,0 L8,3.5 L0,7 Z" fill="${OX}"/>
    </marker>
    <marker id="cB" markerWidth="12" markerHeight="12" refX="8" refY="3.5" orient="auto">
      <path d="M0,0 L8,3.5 L0,7 Z" fill="${AX}"/>
    </marker>
  </defs>

  <!-- عنوان‌های دو گردش -->
  <text x="500" y="46" text-anchor="middle" font-family="system-ui, Tahoma" font-size="20" font-weight="700" fill="#5a7fb8" pointer-events="none">گردش ریوی (کوچک)</text>
  <text x="500" y="630" text-anchor="middle" font-family="system-ui, Tahoma" font-size="20" font-weight="700" fill="#c9504a" pointer-events="none">گردش سیستمیک (بزرگ)</text>

  <!-- ===== گردش ریوی (بالای قلب) ===== -->
  <!-- تنهٔ ریوی: RV → ریه‌ها (آبی) -->
  <g data-part="pulmonary_artery">
    ${flow('M430 262 C 430 175 465 128 500 108', OX, 'cA')}
  </g>
  <text x="372" y="172" font-family="system-ui, Tahoma" font-size="15" font-weight="600" fill="#5a7fb8" pointer-events="none">تنهٔ ریوی</text>

  <!-- ریه‌ها -->
  <g data-part="lungs">
    <ellipse cx="470" cy="100" rx="38" ry="30" fill="#9fd0a8" stroke="#4e8a5e" stroke-width="3"/>
    <ellipse cx="530" cy="100" rx="38" ry="30" fill="#9fd0a8" stroke="#4e8a5e" stroke-width="3"/>
    <text x="500" y="150" text-anchor="middle" font-family="system-ui, Tahoma" font-size="15" font-weight="700" fill="#3d6b4a" pointer-events="none">ریه‌ها</text>
  </g>

  <!-- وریدهای ریوی: ریه‌ها → LA (قرمز) -->
  <g data-part="pulmonary_veins">
    ${flow('M500 108 C 535 128 570 175 570 262', AX, 'cB')}
  </g>
  <text x="628" y="172" font-family="system-ui, Tahoma" font-size="15" font-weight="600" fill="#c9504a" pointer-events="none">وریدهای ریوی</text>

  <!-- ===== قلب در مرکز ===== -->
  <!-- نیم‌کُل راست (دهلیز و بطن راست — آبی) در سمت چپ تصویر -->
  <path data-part="ra" d="M500 262 C 442 262 402 302 402 342 C 402 382 442 412 500 432 L 500 262 Z" fill="${OX}" opacity=".75" stroke="#1e4f86" stroke-width="3"/>
  <path data-part="rv" d="M500 382 C 455 382 418 400 418 425 C 418 450 455 470 500 482 L 500 382 Z" fill="#2f63a8" opacity=".85" stroke="#1e4f86" stroke-width="3"/>
  <!-- نیم‌کُل چپ (دهلیز و بطن چپ — قرمز) در سمت راست تصویر -->
  <path data-part="la" d="M500 262 C 558 262 598 302 598 342 C 598 382 558 412 500 432 L 500 262 Z" fill="${AX}" opacity=".75" stroke="#8f2f29" stroke-width="3"/>
  <path data-part="lv" d="M500 382 C 545 382 582 400 582 425 C 582 450 545 470 500 482 L 500 382 Z" fill="#c9504a" opacity=".85" stroke="#8f2f29" stroke-width="3"/>
  <!-- سپتوم بین دو نیم‌کُل -->
  <line x1="500" y1="262" x2="500" y2="482" stroke="#3a2422" stroke-width="4" stroke-opacity=".6"/>
  <!-- برچسب حفره‌ها -->
  <text x="448" y="330" text-anchor="middle" font-family="system-ui, Tahoma" font-size="17" font-weight="700" fill="#fff" pointer-events="none">RA</text>
  <text x="458" y="428" text-anchor="middle" font-family="system-ui, Tahoma" font-size="17" font-weight="700" fill="#fff" pointer-events="none">RV</text>
  <text x="552" y="330" text-anchor="middle" font-family="system-ui, Tahoma" font-size="17" font-weight="700" fill="#fff" pointer-events="none">LA</text>
  <text x="542" y="428" text-anchor="middle" font-family="system-ui, Tahoma" font-size="17" font-weight="700" fill="#fff" pointer-events="none">LV</text>

  <!-- ===== گردش سیستمیک (پایین قلب) ===== -->
  <!-- آئورت: LV → بدن (قرمز) -->
  <g data-part="aorta">
    ${flow('M570 402 C 570 470 532 522 500 552', AX, 'cB')}
  </g>
  <text x="628" y="472" font-family="system-ui, Tahoma" font-size="15" font-weight="600" fill="#c9504a" pointer-events="none">آئورت</text>

  <!-- بدن -->
  <g data-part="body">
    <rect x="452" y="540" width="96" height="72" rx="14" fill="#e8c9a0" stroke="#a9825a" stroke-width="3"/>
    <text x="500" y="584" text-anchor="middle" font-family="system-ui, Tahoma" font-size="15" font-weight="700" fill="#7a5a36" pointer-events="none">بدن</text>
  </g>

  <!-- وریدهای اجوف: بدن → RA (آبی) -->
  <g data-part="vena_cava">
    ${flow('M500 552 C 468 522 430 470 430 402', OX, 'cA')}
  </g>
  <text x="372" y="472" font-family="system-ui, Tahoma" font-size="15" font-weight="600" fill="#5a7fb8" pointer-events="none">ورید اجوف</text>

  <!-- legend -->
  <g pointer-events="none">
    <rect x="24" y="24" width="20" height="14" rx="3" fill="${OX}"/>
    <text x="52" y="36" font-family="system-ui, Tahoma" font-size="14" fill="#445">خون بی‌اکسیژن</text>
    <rect x="24" y="48" width="20" height="14" rx="3" fill="${AX}"/>
    <text x="52" y="60" font-family="system-ui, Tahoma" font-size="14" fill="#445">خون اکسیژن‌دار</text>
  </g>
</svg>`;
}
