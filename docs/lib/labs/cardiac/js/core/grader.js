/* ============================================================================
 * core/grader.js — موتور ارزیابی تفسیر آزاد (Free-text ECG interpretation).
 *
 * کاربر یک نوار را می‌بیند و تشخیص آزاد می‌نویسد. موتور با تطبیق الگوهای
 * واژگانی، صحت تشخیص را با امتیاز و بازخورد دقیق ارزیابی می‌کند.
 * این موتور، تفسیر آزاد را ممکن می‌سازد — نه فقط چندگزینه‌ای.
 * ==========================================================================*/

import { PATTERNS } from '../data/patterns.js';

/* واژگانِ کلیدی هر الگو — برای تطبیق متن کاربر با تشخیص‌های محتمل */
const KEYWORDS = {
  normal: ['طبیعی', 'normal', 'منظم', 'سینوسی', 'نرمال'],
  young_athlete: ['ورزشکار', 'athlete', 'طوال ریتم', 'برادی'],
  sinus_brady: ['برادی', 'brady', 'کندی', 'ضربان پایین'],
  sinus_tachy: ['تاکی', 'tachy', 'ضربان بالا', 'accelerated'],
  af: ['فیبریلاسیون', 'af', 'fib', 'بی‌نظم', 'نامرتب', 'abf'],
  flutter: ['فلوتر', 'flutter', 'پله', 'sawtooth'],
  svt: ['svt', 'avnrt', 'فوق بطنی', 'supraventricular', 'تاکی فوق بطنی'],
  junctional: ['جانکشنال', 'junctional'],
  pvc: ['انقباض زودرس', 'pvc', 'extrasystole', 'وب', 'premature'],
  bigeminy: ['بیگمینی', 'bigeminy', 'تکرار زودهنگام'],
  vt: ['تاکی بطنی', 'vt', 'v-tach', 'بطنی سریع'],
  vf: ['فیبریلاسیون بطنی', 'vf', 'v-fib', 'آپک'],
  avb1: ['بلوک av درجهٔ یک', 'avb1', 'پر طولانی', 'first degree'],
  avb2_m1: ['موبیتز', 'mobitz', 'ونکباخ', 'wenckebach', 'بلوک دو mobitz I'],
  avb2_m2: ['موبیتز دوم', 'mobitz ii', 'mobitz 2', 'بلوک دو mobitz II'],
  avb3: ['بلوک کامل', 'avb3', 'complete heart block', 'بلوک AV کامل'],
  lbbb: ['بلوک شاخه چپ', 'lbbb', 'left bundle'],
  rbbb: ['بلوک شاخه راست', 'rbbb', 'right bundle'],
  lafb: ['بلوک قدامی چپ', 'lafb', 'left anterior'],
  wpw: ['wpw', 'وولف', 'پارکینسون', 'وایت', 'pre-excitation'],
  lvh: ['هیپرتروفی بطن چپ', 'lvh', 'left ventricular hypertrophy', 'بزرگ بطن چپ'],
  rvh: ['هیپرتروفی بطن راست', 'rvh', 'right ventricular hypertrophy'],
  stemi_ant: ['stemi قدامی', 'stemi ant', 'انفارکتوس قدامی', 'anterior stemi'],
  stemi_inf: ['stemi تحتانی', 'stemi inf', 'انفارکتوس تحتانی', 'inferior stemi'],
  stemi_lat: ['stemi لترال', 'stemi lat', 'انفارکتوس جانبی', 'lateral stemi'],
  posterior_mi: ['انفارکتوس خلفی', 'posterior mi', 'خلفی'],
  stemi_rv: ['انفارکتوس بطن راست', 'rv infarct', 'stemi rv'],
  nstemi: ['nstemi', 'ایسکمی', 'subendocardial', 'زیراندوکاردی'],
  old_mi: ['انفارکتوس قدیمی', 'old mi', 'سکته قدیمی'],
  pericarditis: ['پریکاردیت', 'pericarditis', 'پریکارد'],
  hyperkalaemia: ['هیپرکالمی', 'hyperkalemia', 'کالیم بالا'],
  hypokalaemia: ['هیپوکالمی', 'hypokalemia', 'کالیم پایین'],
  hypercalcaemia: ['هیپرکلسمی', 'hypercalcemia'],
  hypocalcaemia: ['هیپوکلسمی', 'hypocalcemia'],
  digoxin: ['دیگوکسین', 'digoxin'],
  long_qt: ['qt طولانی', 'long qt', 'طولانی qt'],
  paced: ['پیس میکر', 'paced', 'پmkdir'],
  vsd: ['vsd', 'سور بین بطنی'],
  asd: ['asd', 'سور بین دهلیز'],
  tetralogy: ['تترالوژی', 'tetralogy', 'فالو'],
};

/* موضوعات مهم برای تشخیص بالینی (از نقد نویسنده کتاب) */
const DIFFERENTIAL_TOPICS = {
  stemi_ant: {
    fa: 'افتراق STEMI قدامی',
    differentials: [
      { name: 'پریکاردیت حاد', why: 'ST محدب و منتشر، افت متقابل ندارد، PR کاهش‌یابنده است.' },
      { name: 'بازسازی زودهنگام', why: 'ST محدب در V2-V3، نقطهٔ J بالا رفته و موج T بلند؛ در لیدهای تحتانی تغییر ندارد.' },
      { name: 'بلوک شاخه چپ', why: 'LBBB ST را غیرقابل تفسیر می‌کند؛ در LBBB واقعی، ST تغییرات قدامی افزایش می‌یابد.' },
    ],
  },
  stemi_inf: {
    fa: 'افتراق STEMI تحتانی',
    differentials: [
      { name: 'ایسکمی زیراندوکاردی', why: 'ST کاهش در لیدهای تحتانی؛ STEMI با ST افزایش مشخص می‌شود.' },
      { name: 'انفارکتوس بطن راست', why: 'ST افزایش در V4R = درگیری بطن راست؛ نیاز به کاهش preload (نیترات).' },
      { name: 'انفارکتوس خلفی', why: 'ST کاهش در V1-V3، ST افزایش در V7-V9؛ نیازمند لیدهای خلفی است.' },
    ],
  },
  stemi_lat: {
    fa: 'افتراق STEMI لترال',
    differentials: [
      { name: 'ایسکمی زیراندوکاردی لترال', why: 'ST کاهش در I/aVL/V5/V6؛ STEMI با ST افزایش در همان لیدها.' },
      { name: 'LVH با strain', why: 'ST کاهش و T معکوس در لیدهای لترال؛ ولی ST افزایشی وجود ندارد.' },
      { name: 'بیماری شریان کرونری äää', why: 'بدونST elevation؛ ST تغییرات منتشر در لیدهای جانبی.' },
    ],
  },
  af: {
    fa: 'افتراق فیبریلاسیون دهلیزی',
    differentials: [
      { name: 'فلوتر دهلیزی', why: 'موج F منظم و sawtooth؛ AF بی‌نظم است.' },
      { name: 'تاکیکاردی دهلیزی', why: 'AT موج P مشخص دارد، AF موج P ندارد.' },
      { name: 'PAT', why: 'PAT با P wave مشخص و PR ثابت؛ AF با P غیاب و RR بی‌نظم.' },
    ],
  },
  flutter: {
    fa: 'افتراق فلوتر دهلیزی',
    differentials: [
      { name: 'فیبریلاسیون', why: 'AF بی‌نظم و P wave ندارد؛ فلوتر موج F منظم و sawtooth.' },
      { name: 'تاکیکاردی دهلیزی', why: 'AT با P wave مشخص؛ فلوتر با موج F sawtooth.' },
      { name: 'بلوک AV', why: 'بلوک AV در فلوتر: موج F وجود دارد اما بطنیها کمتر از F موج می‌آیند.' },
    ],
  },
  svt: {
    fa: 'افتراق SVT/AVNRT',
    differentials: [
      { name: 'AT', why: 'AT با P wave مشخص (معکوس در II/III/aVF در بطنی); AVNRT P wave پوشیده.' },
      { name: 'AVRT', why: 'AVRT با P wave بعد از QRS (RP > PR); AVNRT با RP کوتاه.' },
      { name: 'TACH سینוסי', why: 'سینوس با P wave طبیعی و PR ثابت در تمام لیدها.' },
    ],
  },
  vt: {
    fa: 'افتراق تاکیکاردی بطنی',
    differentials: [
      { name: 'SVT با ABBB', why: 'SVT با wide QRS: P wave ممکن است دیده شود، historically hard.' },
      { name: 'Aflutter with 1:1', why: 'فلوتر با conduction 1:1 ممکن است wide QRS ایجاد کند.' },
      { name: 'PVC درباره', why: 'PVC واحد: یک beat premature با wide QRS؛ VT: سه یا أكثر beat.' },
    ],
  },
  hyperkalaemia: {
    fa: 'افتراق هیپرکالمی',
    differentials: [
      { name: 'LVH', why: 'LVH با ولتاژ بالای QRS و تغییرات ثانویهٔ ST-T؛ هیپرکالمی با wide QRS و T sharp/peaked.' },
      { name: 'LBBB', why: 'LBBB با wide QRS و T discordant؛ هیپرکالمی با T peaked در تمام لیدها.' },
      { name: 'دیگوکسین', why: 'دیگوکسین: T reverse و ST depression (scooped); هیپرکالمی: T peaked.' },
    ],
  },
  hypokalaemia: {
    fa: 'افتراق هیپوکالمی',
    differentials: [
      { name: 'ایسکمی', why: 'ایسکمی: ST depression و T inversion؛ هیپوکالمی: U wave prominent.' },
      { name: 'LVH', why: 'LVH strain: ST-T changes در لیدهای جانبی؛ هیپوکالمی: U wave در V2-V4.' },
      { name: 'دیگوکسین', why: 'دیگوکسین: T reverse و ST scooped; هیپوکالمی: U wave.' },
    ],
  },
  wpw: {
    fa: 'افتراق WPW',
    differentials: [
      { name: 'LBBB', why: 'LBBB: wide QRS با paused conduction؛ WPW: delta wave و PR کاهش‌یابنده.' },
      { name: 'PVC', why: 'PVC: single premature beat با wide QRS و no delta wave.' },
      { name: 'LVH', why: 'LVH با ولتاژ بالا اما PR طبیعی و بدون موج دلتا.' },
    ],
  },
  lvh: {
    fa: 'افتراق LVH',
    differentials: [
      { name: 'LVH با strain', why: 'LVH با strain: ST depression و T inversion در لیدهای جانبی.' },
      { name: 'WPW', why: 'WPW: delta wave و PR کاهش‌یابنده؛ LVH با QRS طبیعی و PR طبیعی.' },
      { name: 'infarct قدیمی', why: 'Q wave در لیدهای جانبی؛ LVH بدون Q wave پاتولوژیک.' },
    ],
  },
  rbbb: {
    fa: 'افتراق RBBB',
    differentials: [
      { name: 'RVH', why: 'RVH با R در V1 و S در V5-V6، بدون rSR در V1.' },
      { name: 'ANT MI', why: 'انفارکتوس قدامی: Q wave در V1-V3 و ST changes؛ RBBB با rSR در V1.' },
      { name: 'PAC', why: 'PAC ممکن است rSR در V1 ایجاد کند؛ RBBB مداوم است.' },
    ],
  },
  lbbb: {
    fa: 'افتراق LBBB',
    differentials: [
      { name: 'LVH', why: 'LVH با QRS باریک و high voltage؛ LBBB با QRS > 120ms.' },
      { name: 'infarct قدیمی', why: 'Q wave در لیدهای جانبی با QRS باریک؛ LBBB با QRS wide و no Q.' },
      { name: 'paced rhythm', why: 'paced: wide QRS با pacing spike; LBBB بدون spike.' },
    ],
  },
  pericarditis: {
    fa: 'افتراق پریکاردیت',
    differentials: [
      { name: 'STEMI', why: 'STEMI: ST elevation محدود به یک territory؛ پریکاردیت: منتشر.' },
      { name: 'early repol', why: 'early repol: بالا رفتن مقعر ST در V2-V3؛ پریکاردیت: افت قطعهٔ PR و صعود منتشر ST.' },
      { name: 'LVH', why: 'LVH: high voltage و ST-T changes در لیدهای جانبی.' },
    ],
  },
  long_qt: {
    fa: 'افتراق QT طولانی',
    differentials: [
      { name: 'hypokalaemia', why: 'هیپوکالمی ممکن است QT طولانی و U wave ایجاد کند؛ long QT بدون U prominent.' },
      { name: 'hypocalcaemia', why: 'هیپوکلسمی: QT طولانی به‌دنبال QT و T؛ long QT با QTc > 450.' },
      { name: 'digoxin', why: 'دیگوکسین: ST scooped و T reverse؛ long QT با QTc طولانی.' },
    ],
  },
};

export function gradeInterpretation(text, patternId) {
  if (!text || !text.trim()) {
    return { score: 0, correct: false, matched: [], feedback: 'متن خالی است. تشخیص خود را بنویسید.' };
  }
  const lower = text.toLowerCase().replace(/\s+/g, ' ');
  const pattern = PATTERNS.find((p) => p.id === patternId);
  const targetKeywords = KEYWORDS[patternId] || [];

  // Find all matching keywords
  const matched = targetKeywords.filter((kw) => lower.includes(kw.toLowerCase()));
  const score = Math.min(100, Math.round((matched.length / Math.max(targetKeywords.length, 1)) * 100));
  const correct = matched.length > 0 && score >= 50;

  // Feedback
  let feedback = '';
  if (correct) {
    feedback = `تشخیص شما با الگوی ${pattern?.fa || patternId} همخوانی دارد. Keywords یافت‌شده: ${matched.join('، ')}.`;
    if (score < 100) {
      feedback += ` اما برای تسلط کامل، تمامی ویژگی‌های کلیدی را اضافه کنید: ${targetKeywords.filter((k) => !matched.includes(k)).join('، ')}.`;
    }
  } else {
    feedback = `تشخیص شما با الگوی ${pattern?.fa || patternId} همخوانی ندارد.`;
    if (targetKeywords.length) {
      feedback += ` کلمات کلیدی موردنیاز: ${targetKeywords.slice(0, 4).join('، ')}.`;
    }
  }

  // Add differential diagnosis if available
  const diff = DIFFERENTIAL_TOPICS[patternId];
  if (diff) {
    feedback += `\n\n📋 افتراق: ${diff.differentials.map((d) => d.name + ' (' + d.why + ')').join('  |  ')}`;
  }

  return { score, correct, matched, feedback, pattern: pattern?.fa || patternId };
}

export function getDifferentials(patternId) {
  return DIFFERENTIAL_TOPICS[patternId] || null;
}
