/* annotation.js — پایگاه‌داده‌ی علامت‌گذاری زنده برای تصاویر واقعی قلب.
 * هر تصویر واقعی قلب، یک canvas است؛ روی آن hotspotهای قابل‌کلیک/هوور
 * افراشته می‌شوند. این hotspotها، برچسب‌های statik نیستند — تعاملی و پویا
 * هستند: هوور = glow + tooltip، کلیک = panel جزئیات.
 *
 * مختصات x/y درصدی از خود تصویر دارایی است و بر اساس چیدمان واقعی
 * هر دارایی نگاشته شده است (صفحهٔ «قدامی» شامل دیاگرام قدامی در ربع
 * بالا-چپ و دیاگرام خلفی در پایین-راست است). */

export const HEART_VIEWS = [
  {
    id: 'anterior',
    fa: 'نمای قدامی (Anterior)',
    img: 'assets/heart-anatomy-anterior.jpg',
    desc: 'قلب از جلو: دهلیز/بطن راست در چپ، دهلیز/بطن چپ در راست. آئورت و تنهٔ ریوی از بالای قلب خارج می‌شوند. معادل لیدهای V1–V6.',
    spots: [
      { id: 'svc', fa: 'ورید اجوف فوقانی', en: 'Superior Vena Cava', x: 21, y: 15, fn: 'ورود خون بدون اکسیژن از سر و بازوها به دهلیز راست.' },
      { id: 'aorta', fa: 'آئورت صعودی', en: 'Ascending Aorta', x: 30, y: 11, fn: 'خون اکسیژنه از بطن چپ خارج می‌شود؛ منبع کرونرها.' },
      { id: 'pulmonary_a', fa: 'تنهٔ ریوی', en: 'Pulmonary Trunk', x: 36, y: 23, fn: 'خون بدون اکسیژن از بطن راست به ریه‌ها می‌رود.' },
      { id: 'pulmonary_veins', fa: 'وریدهای ریوی', en: 'Pulmonary Veins', x: 46, y: 20, fn: 'خون اکسیژنه از ریه‌ها به دهلیز چپ برمی‌گردد (۴ ورید).' },
      { id: 'ra', fa: 'دهلیز راست', en: 'Right Atrium', x: 22, y: 33, fn: 'پذیرش خون بدون اکسیژن از SVC و IVC؛ گره SA در بالای آن.' },
      { id: 'la', fa: 'دهلیز چپ', en: 'Left Atrium', x: 44, y: 26, fn: 'پذیرش خون اکسیژنه از وریدهای ریوی؛ کوچک‌ترین حفره.' },
      { id: 'rca', fa: 'شریان کرونر راست (RCA)', en: 'Right Coronary Artery', x: 25, y: 36, fn: 'غذای دهلیز/بطن راست، گره SA/AV، و دیوارهٔ تحتانی (PDA در ۸۵٪).' },
      { id: 'lcx', fa: 'شریان سیرکومفلکس (LCx)', en: 'Left Circumflex Artery', x: 41, y: 27, fn: 'غذای دیوارهٔ جانبی/خلفی بطن چپ و دهلیز چپ.' },
      { id: 'rv', fa: 'بطن راست', en: 'Right Ventricle', x: 30, y: 41, fn: 'پمپ خون بدون اکسیژن به ریه‌ها؛ دیواره‌ی نازک.' },
      { id: 'lv', fa: 'بطن چپ', en: 'Left Ventricle', x: 43, y: 39, fn: 'پمپ خون اکسیژنه به بدن؛ دیواره‌ی ضخیم (۸–۱۲ mm).' },
      { id: 'lad', fa: 'شریان بین‌بطنی قدامی (LAD)', en: 'LAD / Anterior Interventricular', x: 38, y: 36, fn: 'غذای دیوارهٔ قدامی بطن چپ و دو سوم قدامی سپتوم؛ معروف به «شریان قاتل».' },
      { id: 'ivc', fa: 'ورید اجوف تحتانی', en: 'Inferior Vena Cava', x: 24, y: 43, fn: 'ورود خون بدون اکسیژن از پایین‌تنه به دهلیز راست.' },
      { id: 'apex', fa: 'آپکس قلب', en: 'Apex', x: 38, y: 47, fn: 'نوک قلب، به طرف چپ و پایین؛ محل استماع قلب.' },
      { id: 'sa_node', fa: 'گره SA (میکرو)', en: 'SA Node', x: 23, y: 24, fn: 'ریتم‌ساز طبیعی قلب؛ در بالای دهلیز راست، نزدیک ورودی SVC.' },
      { id: 'av_node', fa: 'گره AV (میکرو)', en: 'AV Node', x: 32, y: 35, fn: 'تأخیر هدایت دهلیزی‌بطنی در مرکز قلب؛ محل بلوک AV.' },
    ],
  },
  {
    id: 'coronary',
    fa: 'عروق کرونری (Coronary)',
    img: 'assets/heart-anatomy-coronary.jpg',
    desc: 'توزیع کرونرها روی سطح قلب: LAD، LCx، RCA، و شاخه‌های مرزی.',
    spots: [
      { id: 'lad', fa: 'LAD', en: 'LAD', x: 60, y: 52, fn: 'شاخهٔ بین‌بطنی قدامی: دیوارهٔ قدامی بطن چپ و سپتوم؛ گرفتاری‌اش یعنی MI قدامی.' },
      { id: 'lcx', fa: 'Circumflex', en: 'Circumflex', x: 72, y: 34, fn: 'شاخهٔ چپ LCA: دیوارهٔ جانبی/خلفی LV و LA.' },
      { id: 'rca', fa: 'RCA', en: 'RCA', x: 27, y: 47, fn: 'غذای RA، RV، گره‌های SA/AV، دیوارهٔ تحتانی.' },
      { id: 'om', fa: 'شاخهٔ OM (obtuse marginal)', en: 'Obtuse Marginal', x: 78, y: 55, fn: 'شاخهٔ LCx: دیوارهٔ جانبی بطن چپ.' },
      { id: 'pdA', fa: 'PDA', en: 'PDA', x: 60, y: 82, fn: 'Posterior descending: دیوارهٔ تحتانی و ۱/۳ خلفی سپتوم.' },
      { id: 'diag', fa: 'شاخهٔ Diagonal', en: 'Diagonal Branch', x: 53, y: 47, fn: 'شاخهٔ LAD: دیوارهٔ قدامی LV.' },
    ],
  },
  {
    id: 'labeled',
    fa: 'قلب برچسب‌دار (Labeled)',
    img: 'assets/heart-anatomy-labeled.jpg',
    desc: 'قلب آناتومیک با برچسب‌های رگ‌ها و حفره‌ها.',
    spots: [
      { id: 'aorta', fa: 'آئورت', en: 'Aorta', x: 42, y: 15, fn: 'بزرگترین شریان؛ خون اکسیژنه از LV.' },
      { id: 'pulmonary_a', fa: 'تنهٔ ریوی', en: 'Pulmonary Trunk', x: 52, y: 16, fn: 'خون بدون اکسیژن از RV به ریه‌ها.' },
      { id: 'ra', fa: 'دهلیز راست', en: 'Right Atrium', x: 33, y: 40, fn: 'پذیرش خون وریدی.' },
      { id: 'la', fa: 'دهلیز چپ', en: 'Left Atrium', x: 47, y: 19, fn: 'پذیرش خون ریوی.' },
      { id: 'rv', fa: 'بطن راست', en: 'Right Ventricle', x: 38, y: 70, fn: 'پمپ به ریه‌ها.' },
      { id: 'lv', fa: 'بطن چپ', en: 'Left Ventricle', x: 64, y: 68, fn: 'پمپ به بدن.' },
      { id: 'rca', fa: 'RCA', en: 'RCA', x: 33, y: 52, fn: 'کرونر راست.' },
      { id: 'lcx', fa: 'LCx', en: 'LCx', x: 63, y: 26, fn: 'کرونر چپ-سیرکومفلکس.' },
    ],
  },
  {
    id: 'posterior',
    fa: 'نمای خلفی (Posterior)',
    img: 'assets/heart-back.webp',
    desc: 'قلب از پشت: دیواره تحتانی، PDA، و کرونر خلفی. این نمای معادل لیدهای تحتانی (II, III, aVF) است.',
    spots: [
      { id: 'inf_wall', fa: 'دیواره تحتانی', en: 'Inferior Wall', x: 56, y: 80, fn: 'غذای RCA (در ۸۵٪) و PDA؛ انفارکتوس تحتانی.' },
      { id: 'pda_post', fa: 'PDA (خلفی)', en: 'Posterior Descending Artery', x: 48, y: 60, fn: 'در ۸۵٪ از RCA می‌آید؛ غذای ۱/۳ خلفی سپتوم و دیوارهٔ تحتانی.' },
      { id: 'rca_post', fa: 'RCA (خلفی)', en: 'Right Coronary Artery (posterior)', x: 76, y: 55, fn: 'غذای دهلیز/بطن راست و گره‌های هدایت.' },
      { id: 'posterior_lv', fa: 'دیواره خلفی بطن چپ', en: 'Posterior LV Wall', x: 34, y: 64, fn: 'غذای LCx در ۸۵٪؛ انفارکتوس خلفی (V7-V9).' },
      { id: 'coronary_sinus', fa: 'سینوس کرونری', en: 'Coronary Sinus', x: 40, y: 45, fn: 'جریان وریدی کرونری: جمع‌کننده خون بدون اکسیژن قلب به دهلیز راست.' },
      { id: 'posterior_mi_territory', fa: 'قلمرو انفارکتوس خلفی', en: 'Posterior MI territory', x: 35, y: 56, fn: 'انفارکتوس خلفی: ST کاهش در V1-V3 و ST افزایش در V7-V9.' },
    ],
  },
];

/* دسته‌بندی spotها برای filter */
export const ANNOTATION_CATS = [
  { id: 'all', fa: 'همه' },
  { id: 'chambers', fa: 'حفره‌ها' },
  { id: 'vessels', fa: 'عروق' },
  { id: 'conduction', fa: 'هدایت' },
];
