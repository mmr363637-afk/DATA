/* i18n.js — لایه ی بین‌المللی‌سازی سبک برای UI chrome.
 * زبانِ محتوای آموزشی (درس، کیس، الگو) فارسی می‌ماند؛ این لایه فقط
 * برچسب‌های رابط کاربری (ناوبری، ایستگاه‌ها، topbar) را پوشش می‌دهد.
 * زبان از localStorage ('heartecg.lang') یا لهارِ <html> برمی‌گردد. */

export const LANGS = { fa: 'فارسی', en: 'English' };
const KEY = 'heartecg.lang';

let lang = 'fa';

export function initLang() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && LANGS[saved]) { lang = saved; }
  } catch { /* ignore */ }
  applyLang();
}

export function getLang() { return lang; }

export function setLang(l) {
  if (!LANGS[l]) return;
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  applyLang();
  //notify views to re-render labels if they listen
  document.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
}

function applyLang() {
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === 'en' ? 'ltr' : 'rtl';
}

/* متون UI chrome */
const STRINGS = {
  fa: {
    'app.title': 'آزمایشگاه مجازی قلب و ECG',
    'nav.orient': 'رهنمود',
    'nav.foundation': 'بنیاد قلبی',
    'nav.ep': 'الکتروفیزیولوژی',
    'nav.patterns': 'الگوها',
    'nav.clinical': 'بالینی',
    'nav.practice': 'تمرین',
    'nav.assess': 'ارزیابی',
    'nav.about': 'درباره',
    'nav.home': 'خانه و نقشهٔ راه',
    'nav.pretest': 'تست پیش‌تشخیصی',
    'nav.patient': 'بیمار مجازی',
    'nav.interpret': 'تفسیر آزاد',
    'nav.path': 'مسیر یادگیری',
    'nav.anatomy': 'آناتومی قلب',
    'nav.physiology': 'چرخهٔ قلبی',
    'nav.conduction': 'سیستم هدایت',
    'nav.lab': 'آزمایشگاه ECG',
    'nav.leads': 'لیدها و محور',
    'nav.monitor': 'مانیتور و هلتر',
    'nav.library': 'کتابخانهٔ الگوها',
    'nav.compare': 'مقایسهٔ دو الگو',
    'nav.cases': 'بانک کیس',
    'nav.workup': 'کیس تعاملی',
    'nav.quiz': 'آزمون و پیشرفت',
    'nav.drills': 'تمرینات هوشمند',
    'nav.review': 'مرور فاصله‌دار',
    'nav.auscultation': 'آزمایشگاه سمع',
    'nav.exam': 'تمرین‌ساز معلم',
    'nav.about': 'روش‌شناسی و منابع',
  },
  en: {
    'app.title': 'Virtual Heart & ECG Lab',
    'nav.orient': 'Orientation',
    'nav.foundation': 'Heart Foundation',
    'nav.ep': 'Electrophysiology',
    'nav.patterns': 'Patterns',
    'nav.clinical': 'Clinical',
    'nav.practice': 'Practice',
    'nav.assess': 'Assessment',
    'nav.about': 'About',
    'nav.home': 'Home & Map',
    'nav.pretest': 'Pre-test',
    'nav.patient': 'Virtual Patient',
    'nav.interpret': 'Free Interpretation',
    'nav.path': 'Learning Path',
    'nav.anatomy': 'Heart Anatomy',
    'nav.physiology': 'Cardiac Cycle',
    'nav.conduction': 'Conduction System',
    'nav.lab': 'ECG Lab',
    'nav.leads': 'Leads & Axis',
    'nav.monitor': 'Monitor & Holter',
    'nav.library': 'Pattern Library',
    'nav.compare': 'Compare Two',
    'nav.cases': 'Case Bank',
    'nav.workup': 'Interactive Case',
    'nav.quiz': 'Quiz & Progress',
    'nav.drills': 'Smart Drills',
    'nav.review': 'Spaced Review',
    'nav.auscultation': 'Auscultation Lab',
    'nav.exam': 'Exam Builder',
    'nav.about': 'Methodology & Sources',
  },
};

export function t(key) {
  return (STRINGS[lang] && STRINGS[lang][key]) || (STRINGS.fa[key]) || key;
}

export function tr(key, fallback) {
  return t(key) || fallback || key;
}
