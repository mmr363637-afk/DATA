/* ============================================================================
 * data/drills.js — تمرینات هوشمند (drills): محور، سرعت کاغذ، intervals و ST.
 *
 * هر تمرین چند پرسش دارد و هر پرسش یک نوار ایستاده (با ECGPaper) و چهار گزینه
 * با پاسخِ درست و توضیح «چرا» دارد. سوالات از همان ۳۹ الگوی مدل‌محور و دانش
 * استاندارد هاریسون/ACLS ساخته شده‌اند؛ متن با زبان و ساختار خود ما است.
 * ============================================================================*/

import { PATTERNS, byId } from './patterns.js';

/* ------------------------------------------------------------------ ابزار */
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rngOf(seed) {
  let a = hash(seed);
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, seed) {
  const a = arr.slice();
  const r = rngOf(seed);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function arrange(correct, distractors, seed) {
  const uniq = [];
  for (const d of distractors) if (d && d !== correct && !uniq.includes(d)) uniq.push(d);
  // اگه‌ی گزینه‌های افتراقی کمتر از ۳ بود، با‌های generique تکمیل می‌کنیم
  const fallbacks = ['متغیر', 'بدون تغییر', 'نامشخص', 'غیرقابل تفسیر'];
  let i = 0;
  while (uniq.length < 3) {
    const f = fallbacks[i % fallbacks.length];
    i++;
    if (f && f !== correct && !uniq.includes(f)) uniq.push(f);
    if (i > 20) break;
  }
  const opts = shuffle([correct, ...uniq.slice(0, 3)], seed);
  return { options: opts, answer: opts.indexOf(correct) };
}

/** پیکربندی نوار برای نمایش. */
function ecg(p, speed = 25) {
  return { rhythm: p.rhythm, rate: p.rate, morph: p.morph || {}, duration: 9000, sampleRate: 500, paperSpeed: speed };
}

/* =================================================================== محور */
const AXIS_FA = {
  normal: 'طبیعی (در محدودهٔ ۳۰− تا ۹۰+)',
  left: 'انحراف به چپ',
  right: 'انحراف به راست',
  extreme: 'محور extreme (عقب‌نشین به چپ یا راست دور)',
};
function buildAxisDrill() {
  const cases = [
    ['normal', 'normal', 'محور الکتریکی این نوار طبیعی چگونه است؟'],
    ['young_athlete', 'normal', 'در قلب ورزشکار، محور چگونه است؟'],
    ['lafb', 'left', 'انحراف محور این نوار به کدام سمت است؟'],
    ['lpfb', 'right', 'محور این نوار به کدام سمت انحراف دارد؟'],
    ['normal', 'normal', 'برای تعیین محور، از کدام لیدها استفاده می‌کنید و محور طبيعي چقدر است؟'],
  ];
  const qs = [];
  for (const [pid, correctKey, q] of cases) {
    const p = byId(pid);
    const correct = AXIS_FA[correctKey];
    const others = Object.values(AXIS_FA).filter((v) => v !== correct);
    const { options, answer } = arrange(correct, others, pid + 'axis');
    qs.push({ q, ecg: ecg(p), options, answer, why: `${correct}. ${p.desc} ${p.features ? p.features.join('؛ ') + '.' : ''}` });
  }
  return qs;
}

/* ============================================================== سرعت کاغذ */
function buildSpeedDrill() {
  const p = byId('normal');
  const qs = [];
  for (const speed of [25, 50]) {
    const correct = `${speed} mm/s`;
    const others = ['۱۰ mm/s', '۲۵ mm/s', '۵۰ mm/s'].filter((x) => x !== correct);
    const { options, answer } = arrange(correct, others, 'speed' + speed);
    qs.push({
      q: `سرعت کاغذ این نوار چقدر است؟ (در استاندارد، معمولاً ۲۵ mm/s است؛ در تمرین سرعت می‌تواند ۵۰ mm/s باشد)`,
      ecg: ecg(p, speed), options, answer,
      why: `سرعت کاغذ ${correct}. در سرعت ۵۰ mm/s، کمپلکس‌ها در زمان پهن‌تر و در ۲۵ mm/s، فشرده‌تر دیده می‌شوند. استانداردکف ۲۵ mm/s و ۱۰ mm/mV است.`,
    });
  }
  // add a couple of the same with different rhythm for variety
  for (const pid of ['svt', 'af']) {
    const pp = byId(pid);
    for (const speed of [25, 50]) {
      const correct = `${speed} mm/s`;
      const others = ['۱۰ mm/s', '۲۵ mm/s', '۵۰ mm/s'].filter((x) => x !== correct);
      const { options, answer } = arrange(correct, others, pid + 'sp' + speed);
      qs.push({
        q: `سرعت کاغذ این نوار (${pp.fa}) چقدر است؟`,
        ecg: ecg(pp, speed), options, answer,
        why: `سرعت کاغذ ${correct}. عدد استاندارد ۲۵ mm/s است؛ در تمرین سرعت، ۵۰ mm/s هم دیده می‌شود.`,
      });
    }
  }
  return qs;
}

/* ================================================================== intervals */
function buildIntervalsDrill() {
  const defs = [
    ['normal', 'QRS در این نوار چه ویژگی دارد؟', 'باریک (کمتر از ۱۲۰ میلی‌ثانیه)',
      'پهن (۱۲۰ میلی‌ثانیه یا بیشتر)', 'P-QRS-T کامل'],
    ['pvc', 'عرض QRS در یک PVC چگونه است؟', 'پهن (>۱۲۰ میلی‌ثانیه)',
      'باریک (<۱۲۰ میلی‌ثانیه)', 'متغیر'],
    ['lbbb', 'عرض QRS در LBBB چقدر است؟', 'پهن (>۱۲۰ میلی‌ثانیه)',
      'باریک', 'متغیر'],
    ['normal', 'فاصله PR در نوار طبیعی چقدر است؟', 'طبیعی (۱۲۰ تا ۲۰۰ میلی‌ثانیه)',
      'زیر ۱۲۰ میلی‌ثانیه', 'بالای ۲۵۰ میلی‌ثانیه'],
    ['avb1', 'PR در AV بلوک درجهٔ ۱ چگونه است؟', 'PR ثابت بالای ۲۰۰ میلی‌ثانیه',
      'PR زیر ۱۲۰ میلی‌ثانیه', 'PR متغیر بدون QRS افتاده'],
    ['normal', 'QT در نوار طبیعی چگونه است؟', 'طبیعی (QTc در محدودهٔ طبیعی)',
      'بسیار طولانی (QTc >۵۰۰ ms)', 'بسیار کوتاه'],
    ['long_qt', 'QT در QT طولانی چگونه است؟', 'طولانی — QTc >۵۰۰ ms (خطر TdP)',
      'طبیعی', 'کوتاه'],
    ['hyperkalaemia', 'در هیپرکالمی، کدام تغییر QT/T دیده می‌شود؟', 'T بلند نوک‌تیز و بعد QRS پهن',
      'QT کوتاه', 'T معکوس انتشاری'],
    ['young_athlete', 'PR در برادی‌کاردی ورزشکار چگونه است؟', 'PR نسبتاً طولانی (تا ۲۲۰ ms) قابل قبول',
      'PR کوتاه', 'PR >۲۵۰ ms'],
    ['af', 'در AF، از نظر intervals چه متفاوت است؟', 'RR کاملاً نامنظم و P غایب',
      'PR ثابت', 'QRS پهن'],
  ];
  const qs = [];
  for (const [pid, q, correct, d1, d2] of defs) {
    const p = byId(pid);
    const { options, answer } = arrange(correct, [d1, d2, 'متغیر'], pid + 'int');
    qs.push({ q, ecg: ecg(p), options, answer, why: `${correct}. ${p.desc} ${p.features ? p.features.join('؛ ') + '.' : ''}` });
  }
  return qs;
}

/* =========================================================================== ST */
function buildStDrill() {
  const defs = [
    ['stemi_ant', 'ST در لیدهای قدامی (V1–V4) چگونه است؟', 'بالا رفتن ST (elevation)',
      'افت ST (depression)', 'بدون تغییر'],
    ['nstemi', 'ST در NSTEMI چگونه است؟', 'افت ST (depression)',
      'بالا رفتن ST', 'بدون تغییر'],
    ['stemi_inf', 'ST در STEMI تحتانی (II، III، aVF) چگونه است؟', 'بالا رفتن ST',
      'افت ST', 'بدون تغییر'],
    ['stemi_lat', 'ST در STEMI لترال (I، aVL، V5، V6) چگونه است؟', 'بالا رفتن ST',
      'افت ST', 'بدون تغییر'],
    ['stemi_ant', 'کدام لیدها، قلمرو قدامی STEMI را نشان می‌دهند؟', 'V1–V4',
      'II، III، aVF', 'V7–V9'],
    ['stemi_inf', 'کدام لیدها، قلمرو تحتانی را نشان می‌دهند؟', 'II، III، aVF',
      'V1–V4', 'I، aVL'],
    ['posterior_mi', 'در انفارکتوس خلفی، ST در V1–V3 چگونه است؟', 'افت ST با R بلند (آینه‌ای)',
      'بالا رفتن ST', 'بدون تغییر'],
    ['old_mi', 'در انفارکتوس قدیمی، کدام یافته دیده می‌شود؟', 'موج Q پاتولوژیک',
      'بالا رفتن ST', 'افت ST'],
    ['pericarditis', 'ST در پریکاردیت چگونه است؟', 'بالا رفتن ST منتشر (غیرقلمروی)',
      'افت ST قلمرویی', 'بدون تغییر'],
    ['stemi_ant', 'در STEMI قدامی، بالا رفتن ST در دو لید مجاور چگونه تعریف می‌شود؟', '≥۲ mm در لیدهای پره‌کوردیال',
      '≥۱ mm در لیدهای بالایی', 'بدون احتیاط'],
  ];
  const qs = [];
  for (const [pid, q, correct, d1, d2] of defs) {
    const p = byId(pid);
    const { options, answer } = arrange(correct, [d1, d2, 'بدون تغییر'], pid + 'st' + q.length);
    qs.push({ q, ecg: ecg(p), options, answer, why: `${correct}. ${p.desc} ${p.features ? p.features.join('؛ ') + '.' : ''}` });
  }
  return qs;
}

export const DRILL_TYPES = [
  { id: 'axis', fa: 'دریل محور', icon: 'target', desc: 'تشخیص محور الکتریکی از نوار', build: buildAxisDrill },
  { id: 'speed', fa: 'دریل سرعت کاغذ', icon: 'chart', desc: 'تخمین سرعت کاغذ (۲۵ یا ۵۰ mm/s)', build: buildSpeedDrill },
  { id: 'intervals', fa: 'دریل intervals', icon: 'activity', desc: 'PR، QRS، QT و تغییرات آن‌ها', build: buildIntervalsDrill },
  { id: 'st', fa: 'دریل ST', icon: 'zap', desc: 'تشخیص بالا/افت رفتن ST و قلمرو', build: buildStDrill },
];

/** ساخت Semua سوالات یک تمرین. */
export function buildDrill(typeId) {
  const t = DRILL_TYPES.find((x) => x.id === typeId);
  return t ? t.build() : [];
}

/** شمارش سوالات هر تمرین — برای نمایش. */
export function drillCounts() {
  const out = {};
  for (const t of DRILL_TYPES) out[t.id] = t.build().length;
  return out;
}
