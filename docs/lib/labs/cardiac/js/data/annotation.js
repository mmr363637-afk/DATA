/* annotation.js — پایگاه‌داده‌ی علامت‌گذاری زنده برای تصاویر واقعی قلب.
 * هر تصویر واقعی قلب، یک canvas است؛ روی آن hotspotهای قابل‌کلیک/هوور
 * افراشته می‌شوند. این hotspotها، برچسب‌های statik نیستند — تعاملی و پویا
 * هستند: هوور = glow + tooltip، کلیک = panel جزئیات. */

export const HEART_VIEWS = [
  {
    id: 'anterior',
    fa: 'نمای قدامی (Anterior)',
    img: 'assets/heart-anatomy-anterior.jpg',
    desc: 'قلب از جلو: دهلیز/بطن راست در چپ، دهلیز/بطن چپ در راست. آئورت و تنهٔ ریوی از بالای قلب خارج می‌شوند. معادل لیدهای V1–V6.',
    spots: [
      { id: 'svc', fa: 'ورید اجوف فوقانی', en: 'Superior Vena Cava', x: 28, y: 14, fn: 'ورود خون بدون اکسیژن از سر و بازوها به دهلیز راست.' },
      { id: 'aorta', fa: 'آئورت صعودی', en: 'Ascending Aorta', x: 50, y: 12, fn: 'خون اکسیژنه از بطن چپ خارج می‌شود؛ منبع کرونرها.' },
      { id: 'pulmonary_a', fa: 'تنهٔ ریوی', en: 'Pulmonary Trunk', x: 58, y: 18, fn: 'خون بدون اکسیژن از بطن راست به ریه‌ها می‌رود.' },
      { id: 'pulmonary_veins', fa: 'وریدهای ریوی', en: 'Pulmonary Veins', x: 80, y: 28, fn: 'خون اکسیژنه از ریه‌ها به دهلیز چپ برمی‌گردد (۴  ورید).' },
      { id: 'ra', fa: 'دهلیز راست', en: 'Right Atrium', x: 30, y: 38, fn: 'پذیرش خون بدون اکسیژن از SVC و IVC؛ گره SA در بالای آن.' },
      { id: 'la', fa: 'دهلیز چپ', en: 'Left Atrium', x: 62, y: 34, fn: 'پذیرش خون اکسیژنه از وریدهای ریوی؛ کوچک‌ترین حفره.' },
      { id: 'rca', fa: 'شریان کرونر راست (RCA)', en: 'Right Coronary Artery', x: 16, y: 44, fn: 'غذای دهلیز/بطن راست، گره SA/AV، و دیوارهٔ تحتانی (PDA در ۸۵٪).' },
      { id: 'lcx', fa: 'شریان سیرکومفلکس (LCx)', en: 'Left Circumflex Artery', x: 90, y: 38, fn: 'غذای دیوارهٔ جانبی/خلفی بطن چپ و دهلیز چپ.' },
      { id: 'rv', fa: 'بطن راست', en: 'Right Ventricle', x: 34, y: 66, fn: 'پمپ خون بدون اکسیژن به ریه‌ها؛ دیواره‌ی نازک.' },
      { id: 'lv', fa: 'بطن چپ', en: 'Left Ventricle', x: 64, y: 66, fn: 'پمپ خون اکسیژنه به بدن؛ دیواره‌ی ضخیم (۸–۱۲ mm).' },
      { id: 'lad', fa: 'شریان بین‌بطنی قدامی (LAD)', en: 'LAD / Anterior Interventricular', x: 56, y: 72, fn: 'غذای دیوارهٔ قدامی بطن چپ و ۲/۳ قدامی سپتوم — «شریان  killer».' },
      { id: 'ivc', fa: 'ورید اجوف تحتانی', en: 'Inferior Vena Cava', x: 26, y: 78, fn: 'ورود خون بدون اکسیژن از lower body به دهلیز راست.' },
      { id: 'apex', fa: 'آپکس قلب', en: 'Apex', x: 58, y: 92, fn: 'نوکقلب، به طرف چپ و پایین؛ محل استماع قلب.' },
      { id: 'sa_node', fa: 'گره SA (میکرو)', en: 'SA Node', x: 28, y: 32, fn: 'جت استpop: ریتم‌ساز قلب در دهلیز راست.' },
      { id: 'av_node', fa: 'گره AV (میکرو)', en: 'AV Node', x: 40, y: 52, fn: 'تأخیر هدایت در کَنَل AV؛ نقطه‌ی block.' },
    ],
  },
  {
    id: 'coronary',
    fa: 'عروق کرونری (Coronary)',
    img: 'assets/heart-anatomy-coronary.jpg',
    desc: 'توزيع کرونرها روی سطح قلب: LAD، LCx، RCA، و شاخه‌های مرزی.',
    spots: [
      { id: 'lad', fa: 'LAD', en: 'LAD', x: 48, y: 42, fn: 'آنterior interventricular: دیوارهٔ قدامی LV و سپتوم. انفارکتوس قدامی.' },
      { id: 'lcx', fa: 'Circumflex', en: 'Circumflex', x: 82, y: 38, fn: 'شاخهٔ چپ LCA: دیوارهٔ جانبی/خلفی LV و LA.' },
      { id: 'rca', fa: 'RCA', en: 'RCA', x: 18, y: 48, fn: 'غذای RA، RV، گره‌های SA/AV، دیوارهٔ تحتانی.' },
      { id: 'om', fa: 'شاخهٔ OM (obtuse marginal)', en: 'Obtuse Marginal', x: 88, y: 52, fn: 'شاخهٔ LCx: دیوارهٔ جانبی بطن چپ.' },
      { id: 'pdA', fa: 'PDA', en: 'PDA', x: 42, y: 72, fn: 'Posterior descending: دیوارهٔ تحتانی و ۱/۳ خلفی سپتوم.' },
      { id: 'diag', fa: 'شاخهٔ Diagonal', en: 'Diagonal Branch', x: 62, y: 35, fn: 'شاخهٔ LAD: دیوارهٔ قدامی LV.' },
    ],
  },
  {
    id: 'labeled',
    fa: 'قلب برچسب‌دار (Labeled)',
    img: 'assets/heart-anatomy-labeled.jpg',
    desc: 'قلب آناتومیک با برچسب‌های رگ‌ها و حفره‌ها.',
    spots: [
      { id: 'aorta', fa: 'آئورت', en: 'Aorta', x: 50, y: 14, fn: 'بزرگترین شریان؛ خون اکسیژنه از LV.' },
      { id: 'pulmonary_a', fa: 'تنهٔ ریوی', en: 'Pulmonary Trunk', x: 60, y: 22, fn: 'خون بدون اکسیژن از RV به ریه‌ها.' },
      { id: 'ra', fa: 'دهلیز راست', en: 'Right Atrium', x: 32, y: 40, fn: 'پذیرش خون وریدی.' },
      { id: 'la', fa: 'دهلیز چپ', en: 'Left Atrium', x: 64, y: 38, fn: 'پذیرش خون ریوی.' },
      { id: 'rv', fa: 'بطن راست', en: 'Right Ventricle', x: 36, y: 68, fn: 'پمپ به ریه‌ها.' },
      { id: 'lv', fa: 'بطن چپ', en: 'Left Ventricle', x: 66, y: 68, fn: 'پمپ به بدن.' },
      { id: 'rca', fa: 'RCA', en: 'RCA', x: 20, y: 50, fn: 'کرونر راست.' },
      { id: 'lcx', fa: 'LCx', en: 'LCx', x: 88, y: 45, fn: 'کرونر چپ-سیرکومفلکس.' },
    ],
  },
];

/* دسته‌بندی spotها برای filter */
export const ANNOTATION_CATS = [
  { id: 'all', fa: 'همه' },
  { id: 'chambers', fa: 'حفره‌ها' },
  { id: 'vessels', fa: 'عروق' },
  { id: 'conduction', fa: 'هدایت' },
  {
    id: 'posterior',
    fa: 'نمای خلفی (Posterior)',
    img: 'assets/heart-back.webp',
    desc: 'قلب از پشت: دیواره تحتانی، PDA، و کرونر خلفی. این نمای معادل لیدهای تحتانی (II, III, aVF) است.',
    spots: [
      { id: 'inf_wall', fa: 'دیواره تحتانی', en: 'Inferior Wall', x: 50, y: 45, fn: 'غذای RCA (در ۸۵٪) و PDA؛ انفارکتوس تحتانی.' },
      { id: 'pda_post', fa: 'PDA (خلفی)', en: 'Posterior Descending Artery', x: 42, y: 60, fn: 'در ۸۵٪ از RCA می‌آید؛ غذای ۱/۳ خلفی سپتوم و دیوارهٔ تحتانی.' },
      { id: 'rca_post', fa: 'RCA (خلفی)', en: 'Right Coronary Artery (posterior)', x: 25, y: 40, fn: 'غذای دهلیز/بطن راست و گره‌های هدایت.' },
      { id: 'posterior_lv', fa: 'دیواره خلفی بطن چپ', en: 'Posterior LV Wall', x: 65, y: 50, fn: 'غذای LCx در ۸۵٪؛ انفارکتوس خلفی (V7-V9).' },
      { id: 'coronary_sinus', fa: 'سینوس کرونری', en: 'Coronary Sinus', x: 30, y: 65, fn: 'جریان وریدی کرونری: جمع‌کننده خون بدون اکسیژن قلب به دهلیز راست.' },
      { id: 'posterior_mi_territory', fa: 'قلمرو انفارکتوس خلفی', en: 'Posterior MI territory', x: 55, y: 30, fn: 'انفارکتوس خلفی: ST کاهش در V1-V3 و ST افزایش در V7-V9.' },
    ],
  },
  {
    id: 'cross',
    fa: 'برش عرضی (Short Axis)',
    img: 'assets/heart-anatomy-anterior.jpg',
    desc: 'برش عرضی قلب در سطح میانی بطن: حفره‌ها، دریچه‌ها، و دو کرونر اصلی. این برش، مفهوم لوله‌های قلبی را نشان می‌دهد.',
    spots: [
      { id: 'lv_cavity', fa: 'حفرهٔ بطن چپ', en: 'LV Cavity', x: 62, y: 50, fn: 'حفره قوی‌تر و ضخیم‌تر؛ پمپ به آئورت.' },
      { id: 'rv_cavity', fa: 'حفرهٔ بطن راست', en: 'RV Cavity', x: 35, y: 50, fn: 'حفره نازک‌تر؛ پمپ به تنهٔ ریوی.' },
      { id: 'mitral_valve', fa: 'دریچهٔ میترال', en: 'Mitral Valve', x: 55, y: 35, fn: 'دریچه بین LA و LV؛ ناکی/تنگی آن: MS و MR.' },
      { id: 'aortic_valve', fa: 'دریچهٔ آئورت', en: 'Aortic Valve', x: 55, y: 20, fn: 'دریچه بین LV و آئورت؛ AS یا AR.' },
      { id: 'pulmonary_valve', fa: 'دریچهٔ ریوی', en: 'Pulmonary Valve', x: 30, y: 20, fn: 'دریچه بین RV و تنهٔ ریوی؛ PS یا PR.' },
      { id: 'tricuspid_valve', fa: 'دریچهٔ سه‌لتی', en: 'Tricuspid Valve', x: 30, y: 35, fn: 'دریچه بین RA و RV؛ TR یا تنگی آن.' },
      { id: 'septum', fa: 'سپتوم بین‌بطنی', en: 'Interventricular Septum', x: 48, y: 50, fn: 'جداکننده دو بطن؛ VSD در این مکان رخ می‌دهد.' },
      { id: 'lad_cross', fa: 'LAD (در برش)', en: 'LAD in cross-section', x: 50, y: 45, fn: 'در dalam سپتوم: غذای دیوارهٔ قدامی و سپتوم.' },
    ],
  },
];