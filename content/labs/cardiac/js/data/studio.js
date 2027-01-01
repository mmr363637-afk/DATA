/* ============================================================================
 * data/studio.js — معماری «استودیو» با ایستگاه‌های متصل‌به‌هم.
 *
 * الگو از NeuroLab Studio گرفته شده: به جای فهرست ناوبری صنعتی، همه بخش‌ها
 * در ایستگاه‌های آموزشی مرتب می‌شوند و یک مسیر خطی منطقی (wayfinding)
 * بین آن‌ها وجود دارد. هر ایستگاه یک «مرکز» است که بخش‌های مرتبط را در
 * خود دارد و کاربر از ایستگاه‌ها در یک خط متصل عبور می‌کند.
 *
 * تمام بخش‌های فعلی پروژه در ایستگاه‌ها قرار می‌گیرند؛ هیچ محتوایی حذف
 * نمی‌شود، فقط نظم و wayfinding افزوده می‌شود.
 * ==========================================================================*/

/** ایستگاه‌های استودیو، به‌صورت یک مسیر آموزشی خطی. */
export const STATIONS = [
  {
    id: 'orient', fa: 'ایستگاهِ مبدأ', ico: 'compass',
    desc: 'نقشهٔ راه، مسیر یادگیری و عادت روزانه — از اینجا شروع کنید.',
    stops: ['home', 'path'],
  },
  {
    id: 'foundation', fa: 'ایستگاهِ بنیاد قلبی', ico: 'layers',
    desc: 'آناتومی، چرخهٔ قلبی و سیستم هدایت — پایه‌های الکتروفیزیولوژی.',
    stops: ['anatomy', 'physiology', 'conduction'],
  },
  {
    id: 'ep', fa: 'ایستگاهِ الکتروفیزیولوژی', ico: 'activity',
    desc: 'آزمایشگاه ECG زنده، لیدها و محور، مانیتور، هلتر و آنژیوگرافی C-Arm.',
    stops: ['lab', 'leads', 'monitor', 'angio'],
  },
  {
    id: 'patterns', fa: 'ایستگاهِ الگوها', ico: 'book',
    desc: 'کتابخانهٔ الگوها و مقایسهٔ دوتایی — تناظرها را ببینید.',
    stops: ['library', 'compare'],
  },
  {
    id: 'clinical', fa: 'ایستگاهِ بالینی', ico: 'steth',
    desc: 'بانک ۳۱۰+ کیس، کیس تعاملی، بیمار مجازی و ماشین‌حساب‌های قلبی.',
    stops: ['cases', 'workup', 'patient', 'calc'],
  },
  {
    id: 'practice', fa: 'ایستگاهِ تمرین', ico: 'target',
    desc: 'آزمون تطبیقی، تمرینات هوشمند، مرور فاصله‌دار و سمع.',
    stops: ['quiz', 'drills', 'review', 'auscultation'],
  },
  {
    id: 'assess', fa: 'ایستگاهِ ارزیابی', ico: 'grid',
    desc: 'تمرین‌ساز معلم با زمان محدود، کارنامه و برگه‌های چاپی.',
    stops: ['exam'],
  },
  {
    id: 'about', fa: 'ایستگاهِ درباره', ico: 'info',
    desc: 'روش‌شناسی، مبنای علمی مدل، منابع و محدودیت‌ها.',
    stops: ['about'],
  },
];

/** وضعیت کامل‌شدگی هر ایستگاه بر پایهٔ پیشرفت محلی. */
export function stationProgress(getDone) {
  // getDone(stopId) → عدد بین ۰ و ۱ (پیشرفت آن بخش) یا null
  return STATIONS.map((st) => {
    const vals = st.stops.map((sid) => getDone(sid)).filter((v) => v != null);
    const done = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    const fully = vals.filter((v) => v >= 0.99).length;
    return { ...st, done, fully, total: vals.length };
  });
}

/** ایستگاه فعلی بر پایهٔ idِ بخش. */
export function stationOf(stopId) {
  return STATIONS.find((st) => st.stops.includes(stopId)) || null;
}

/** ایستگاه‌های قبل و بعد از یک ایستگاه (برای wayfinding). */
export function stationNeighbors(stationId) {
  const i = STATIONS.findIndex((s) => s.id === stationId);
  return {
    prev: i > 0 ? STATIONS[i - 1] : null,
    next: i < STATIONS.length - 1 ? STATIONS[i + 1] : null,
    index: i,
    total: STATIONS.length,
  };
}
