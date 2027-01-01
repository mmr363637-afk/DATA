/* i18n.js — لایهٔ بین‌المللی‌سازی سبک v3.0 برای UI chrome و کلیدهای پرکاربرد. */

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
  document.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
}

function applyLang() {
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === 'en' ? 'ltr' : 'rtl';
}

const STRINGS = {
  fa: {
    'app.title': 'آزمایشگاه مجازی قلب و ECG',
    'ui.search': 'جستجو (Ctrl+K)',
    'ui.search.ph': 'جستجوی الگوهای ECG، صداهای قلب، آناتومی، بخش‌ها...',
    'ui.station': 'ایستگاه',
    'ui.theme.light': '☀️ روشن',
    'ui.theme.dark': '🌙 تاریک',
    'ui.loading': 'در حال بارگذاری…',
    'ui.menu': 'منو',
    'nav.orient': 'رهنمود',
    'nav.foundation': 'بنیاد قلبی',
    'nav.ep': 'الکتروفیزیولوژی',
    'nav.patterns': 'الگوها',
    'nav.clinical': 'بالینی',
    'nav.practice': 'تمرین',
    'nav.assess': 'ارزیابی',
    'nav.about': 'روش‌شناسی و منابع',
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
    'nav.angio': 'آنژیوگرافی C-Arm',
    'nav.library': 'کتابخانهٔ الگوها',
    'nav.compare': 'مقایسهٔ دو الگو',
    'nav.cases': 'بانک کیس',
    'nav.workup': 'کیس تعاملی',
    'nav.calc': 'ماشین‌حساب قلبی',
    'nav.quiz': 'آزمون و پیشرفت',
    'nav.drills': 'تمرینات هوشمند',
    'nav.review': 'مرور فاصله‌دار',
    'nav.auscultation': 'آزمایشگاه سمع',
    'nav.exam': 'تمرین‌ساز معلم',
  },
  en: {
    'app.title': 'CardioLab Studio v3.0 · Heart & ECG',
    'ui.search': 'Search (Ctrl+K)',
    'ui.search.ph': 'Search ECG patterns, heart sounds, anatomy, modules...',
    'ui.station': 'Station',
    'ui.theme.light': '☀️ Light',
    'ui.theme.dark': '🌙 Dark',
    'ui.loading': 'Loading…',
    'ui.menu': 'Menu',
    'nav.orient': 'Orientation',
    'nav.foundation': 'Heart Foundation',
    'nav.ep': 'Electrophysiology & Cath',
    'nav.patterns': 'ECG Patterns',
    'nav.clinical': 'Clinical Cases',
    'nav.practice': 'Practice & Auscultation',
    'nav.assess': 'Assessment',
    'nav.about': 'Methodology & Sources',
    'nav.home': 'Home & Roadmap',
    'nav.pretest': 'Pre-test',
    'nav.patient': 'Virtual Patient',
    'nav.interpret': 'Free Interpretation',
    'nav.path': 'Learning Path',
    'nav.anatomy': 'Heart Anatomy & Surgery',
    'nav.physiology': 'Cardiac Cycle',
    'nav.conduction': 'Conduction System',
    'nav.lab': 'ECG Lab',
    'nav.leads': 'Leads & Axis',
    'nav.monitor': 'Monitor & Holter',
    'nav.angio': 'C-Arm Cath Lab',
    'nav.library': 'Pattern Library',
    'nav.compare': 'Compare Patterns',
    'nav.cases': 'Case Bank',
    'nav.workup': 'Interactive Case',
    'nav.calc': 'Cardiology Calculators',
    'nav.quiz': 'Quiz & Progress',
    'nav.drills': 'Smart Drills',
    'nav.review': 'Spaced Review',
    'nav.auscultation': 'Real Auscultation Lab',
    'nav.exam': 'Exam Builder',
  },
};

export function t(key) {
  return (STRINGS[lang] && STRINGS[lang][key]) || (STRINGS.fa[key]) || key;
}

export function tr(key, fallback) {
  return t(key) || fallback || key;
}
