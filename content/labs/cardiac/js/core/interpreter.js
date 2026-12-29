/* ============================================================================
 * interpreter.js — educational, rule-based ECG reader.
 *
 * The rules below implement the standard reading sequence taught in
 * "The ECG Made Easy" / AHA-ACCF-HRS recommendations:
 *   rate → rhythm → axis → intervals → hypertrophy → ischaemia/infarction →
 *   other (electrolytes, conduction, ectopy).
 *
 * ⚠ It is a teaching aid, not a diagnostic device.
 * ==========================================================================*/

import { computeAxis, qrsPeaks } from './engine.js';
import { morph as M } from './morphology.js';

/** A well-formed beat in the middle of the strip (P visible, not cut off). */
function pickBeat(res) {
  return res.beats.find((b) => b.qrsOnset != null && b.pOnset != null && b.qrsOnset > 400)
    || res.beats.find((b) => b.qrsOnset != null && b.qrsOnset > 400)
    || res.beats.find((b) => b.qrsOnset != null) || null;
}

const SEV = { normal: 'ok', info: 'violet', warn: 'warn', crit: 'bad' };

function mean(arr, i0, i1) {
  let s = 0, k = 0;
  for (let i = Math.max(0, i0); i < Math.min(arr.length, i1); i++) { s += arr[i]; k++; }
  return k ? s / k : 0;
}

/**
 * Iso-electric reference for one beat.
 * Preference order (as taught for ST measurement):
 *   1. TP segment — from the end of the previous T to the onset of the P;
 *      only accepted if it is long enough (≥ 2 samples beyond the T).
 *   2. PR segment — used at fast rates where the TP segment disappears.
 */
function beatBaseline(res, beat, leadName) {
  const arr = res.leads[leadName], fs = res.fs;
  const idx = (t) => Math.round((t / 1000) * fs);
  const prev = res.beats.filter((b) => b !== beat && b.tEnd != null && b.tEnd < (beat.qrsOnset ?? 0)).pop();
  const pOn = beat.pOnset;
  if (pOn != null) {
    const lo = Math.max(prev ? prev.tEnd + 10 : 0, pOn - 70);
    const hi = pOn - 18;
    if (idx(hi) - idx(lo) >= 3) return mean(arr, idx(lo), idx(hi));
  }
  if (beat.qrsOnset != null) return mean(arr, idx(beat.qrsOnset - 34), idx(beat.qrsOnset - 6));
  return mean(arr, 0, 40);
}

/** ST level (mV) at J+60 ms, relative to the TP segment, for every lead. */
export function stLevels(res) {
  const beat = pickBeat(res);
  if (!beat) return {};
  const out = {};
  for (const name of Object.keys(res.leads)) {
    const arr = res.leads[name];
    const t = beat.qrsEnd + 60;
    const i = Math.min(arr.length - 1, Math.round((t / 1000) * res.fs));
    out[name] = arr[i] - beatBaseline(res, beat, name);
  }
  return out;
}

/** T-wave polarity in every lead (from the model's fiducial points). */
export function tPolarity(res) {
  const beat = pickBeat(res);
  if (!beat) return {};
  const out = {};
  for (const name of Object.keys(res.leads)) {
    const arr = res.leads[name];
    const base = beatBaseline(res, beat, name);
    let mx = -9, mn = 9;
    const i0 = Math.round(((beat.tOn ?? beat.qrsEnd + 60) / 1000) * res.fs);
    const i1 = Math.min(arr.length - 1, Math.round(beat.tEnd / 1000 * res.fs));
    for (let i = i0; i <= i1; i++) { mx = Math.max(mx, arr[i] - base); mn = Math.min(mn, arr[i] - base); }
    out[name] = { max: mx, min: mn };
  }
  return out;
}

export function qWaveDepth(res) {
  const beat = pickBeat(res);
  if (!beat) return {};
  const out = {};
  for (const name of Object.keys(res.leads)) {
    const arr = res.leads[name], base = beatBaseline(res, beat, name);
    const i0 = Math.round((beat.qrsOnset / 1000) * res.fs);
    const i1 = Math.round(((beat.qrsEnd) / 1000) * res.fs);
    // first significant deflection determines whether a Q wave exists at all
    let first = 0, j = i0;
    for (; j <= i1; j++) if (Math.abs(arr[j] - base) > 0.05) { first = arr[j] - base; break; }
    let q = 0, qDur = 0, r = 0;
    if (first < 0) {
      let k = j;
      for (; k <= i1 && arr[k] - base < 0; k++) q = Math.min(q, arr[k] - base);
      qDur = (k - j) / res.fs * 1000;
    }
    for (let k = i0; k <= i1; k++) r = Math.max(r, arr[k] - base);
    out[name] = { q, qDur, r };
  }
  return out;
}

const TERRITORY = {
  anterior: { leads: ['V1', 'V2', 'V3', 'V4'], fa: 'قدامی (LAD)', art: 'شریان بین‌بطنی قدامی' },
  anteroseptal: { leads: ['V1', 'V2', 'V3'], fa: 'قدامی-سپتال', art: 'LAD پروکسیمال' },
  inferior: { leads: ['II', 'III', 'aVF'], fa: 'تحتانی (RCA/LCx)', art: 'کرونر راست یا سیرکومفلکس' },
  lateral: { leads: ['I', 'aVL', 'V5', 'V6'], fa: 'لترال', art: 'سیرکومفلکس یا شاخهٔ قطری', atLeastOne: ['I', 'aVL'] },
  posterior: { leads: ['V1', 'V2', 'V3'], fa: 'خلفی', art: 'RCA یا LCx', inverted: true },
};

/**
 * @param {object} res  renderECG result
 * @param {object} meta {rhythm, morph, rate}
 * @returns {{findings:Array, axis:object, hr:number}}
 */
export function interpret(res, meta = {}) {
  const F = [];
  const add = (group, label, severity, detail, evidence) => F.push({ group, label, severity, detail, evidence });
  const m = meta.morph || res.morph || M({});
  const beat = res.beats.find((b) => b.qrsOnset != null && b.pOnset != null && b.qrsOnset > 400)
    || res.beats.find((b) => b.qrsOnset != null && b.qrsOnset > 400) || res.beats[0];

  /* ---------------- rate ---------------- */
  const qb = res.beats.filter((b) => b.qrsOnset != null);
  const rrs = qb.slice(1).map((b, i) => b.qrsOnset - qb[i].qrsOnset).filter((x) => x > 100);
  rrs.sort((a, b) => a - b);
  const rr = rrs.length ? rrs[Math.floor(rrs.length / 2)] : null;
  const hr = rr ? 60000 / rr : 0;
  const irregular = rrs.length > 2 && (Math.max(...rrs) - Math.min(...rrs)) > 0.25 * rr;

  if (!qb.length) {
    add('میزان ضربان', 'بدون فعالیت الکتریکی مؤثر', 'crit', 'هیچ کمپلکس QRS قابل‌تشخیصی وجود ندارد.', '—');
  } else if (hr < 60) {
    add('میزان ضربان', `برادی‌کاردی (${Math.round(hr)}/دقیقه)`, 'warn', 'ضربان کمتر از ۶۰ در دقیقه.', `${Math.round(hr)} bpm`);
  } else if (hr > 100) {
    add('میزان ضربان', `تاکی‌کاردی (${Math.round(hr)}/دقیقه)`, 'warn', 'ضربان بیش از ۱۰۰ در دقیقه.', `${Math.round(hr)} bpm`);
  } else {
    add('میزان ضربان', `ضربان طبیعی (${Math.round(hr)}/دقیقه)`, 'normal', '۶۰ تا ۱۰۰ در دقیقه.', `${Math.round(hr)} bpm`);
  }

  /* ---------------- rhythm ---------------- */
  const rhythmFa = {
    sinus: 'ریتم سینوسی', sinus_brady: 'برادی‌کاردی سینوسی', sinus_tachy: 'تاکی‌کاردی سینوسی',
    sinus_arrhythmia: 'آریتمی سینوسی تنفسی', af: 'فیبریلاسیون دهلیزی', flutter: 'فلوتر دهلیزی',
    svt: 'تاکی‌کاردی فوق‌بطنی', at: 'تاکی‌کاردی دهلیزی', junctional: 'ریتم جانکشنال',
    avb1: 'بلوک AV درجهٔ یک', avb2_m1: 'بلوک AV درجهٔ دو (موبیتز I)',
    avb2_m2: 'بلوک AV درجهٔ دو (موبیتز II)', avb3: 'بلوک AV کامل',
    pvc: 'ریتم سینوسی با انقباض زودرس بطنی', bigeminy: 'بیگمینی', vt: 'تاکی‌کاردی بطنی',
    vf: 'فیبریلاسیون بطنی', asystole: 'آسیستول',
  }[meta.rhythm || 'sinus'] || 'ریتم';
  const rhythmSev = ['af', 'flutter', 'svt', 'vt', 'vf', 'asystole', 'avb2_m1', 'avb2_m2', 'avb3', 'bigeminy', 'pvc', 'at', 'junctional'].includes(meta.rhythm)
    ? (meta.rhythm === 'vf' || meta.rhythm === 'asystole' || meta.rhythm === 'vt' || meta.rhythm === 'avb3' ? 'crit' : 'warn') : 'normal';
  add('ریتم', rhythmFa, rhythmSev,
    irregular ? 'فاصلهٔ RR بین کمپلکس‌ها نامنظم است.' : 'فاصلهٔ RR بین کمپلکس‌ها منظم است.',
    `RR ≈ ${rr ? Math.round(rr) : '—'} ms`);

  /* ---------------- axis ---------------- */
  const axis = computeAxis(res);
  if (axis) {
    add('محور الکتریکی', axis.cat.fa, axis.cat.code === 'normal' ? 'normal' : 'warn',
      `محور از لیدهای I و aVF محاسبه شد: ${axis.angle}°.`, `${axis.angle}°`);
  }

  /* ---------------- intervals ---------------- */
  if (beat) {
    const pr = beat.pr, qrs = beat.qrs, qt = beat.qt;
    if (pr != null) {
      if (pr > 200) add('فواصل', `PR طولانی (${Math.round(pr)} ms)`, 'warn', 'PR بالای ۲۰۰ میلی‌ثانیه = بلوک درجهٔ یک AV (یا دارو/واگ).', `${Math.round(pr)} ms`);
      else if (pr < 120) add('فواصل', `PR کوتاه (${Math.round(pr)} ms)`, 'warn', 'PR کمتر از ۱۲۰ میلی‌ثانیه: فکر کردن به مسیر فرعی (WPW) یا ریتم جانکشنال/دهلیزی تحتانی.', `${Math.round(pr)} ms`);
      else add('فواصل', `PR طبیعی (${Math.round(pr)} ms)`, 'normal', 'محدودهٔ طبیعی ۱۲۰–۲۰۰ میلی‌ثانیه.', `${Math.round(pr)} ms`);
    }
    if (qrs != null) {
      if (qrs >= 120) add('فواصل', `QRS پهن (${Math.round(qrs)} ms)`, 'warn', 'QRS ≥ ۱۲۰ میلی‌ثانیه: بلوک شاخه‌ای، ضربان بطنی یا هیپرکالمی.', `${Math.round(qrs)} ms`);
      else if (qrs >= 110) add('فواصل', `QRS مرزی (${Math.round(qrs)} ms)`, 'info', '۱۱۵–۱۱۹: تأخیر هدایت داخل بطنی غیراختصاصی.', `${Math.round(qrs)} ms`);
      else add('فواصل', `QRS باریک (${Math.round(qrs)} ms)`, 'normal', 'هدایت داخل بطنی طبیعی.', `${Math.round(qrs)} ms`);
    }
    if (qt != null && rr) {
      const qtc = qt / Math.sqrt(rr / 1000);
      const sev = qtc > 500 ? 'crit' : qtc > 450 ? 'warn' : qtc < 340 ? 'warn' : 'normal';
      const txt = qtc > 500 ? 'QTc بالای ۵۰۰ میلی‌ثانیه: خطر بالای تورساد دو پوینت.'
        : qtc > 450 ? 'QTc طولانی (آستانه: مرد ۴۵۰، زن ۴۶۰).'
          : qtc < 340 ? 'QTc کوتاه.' : 'QTc طبیعی.';
      add('فواصل', `QTc = ${Math.round(qtc)} ms`, sev, txt, `QT ${Math.round(qt)} / √RR`);
    }
  }

  /* ---------------- hypertrophy & voltage ---------------- */
  const pk = qrsPeaks(res);
  const sV1 = -pk.V1.min, rV5 = pk.V5.max, rV6 = pk.V6.max, rV1 = pk.V1.max;
  const sokolow = sV1 + Math.max(rV5, rV6);
  if (sokolow > 3.5) {
    add('هیپرتروفی', 'معیار ولتاژی هیپرتروفی بطن چپ', 'warn',
      `S در V1 + R در V5/V6 = ${sokolow.toFixed(1)} میلی‌ولت (آستانه ۳٫۵) — معیار سوکولو-لیون؛ به تنهایی تشخیص LVH نیست.`, `${sokolow.toFixed(1)} mV`);
  }
  if (rV1 > 0.7 && (axis?.angle ?? 0) > 100) {
    add('هیپرتروفی', 'الگوی هیپرتروفی بطن راست', 'warn', 'R بلند در V1 همراه با انحراف محور به راست.', `R_V1 ${rV1.toFixed(2)} mV`);
  }
  const lowV = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF'].every((n) => pk[n].ptp < 0.5);
  if (lowV) add('هیپرتروفی', 'ولتاژ پایین در لیدهای اندامی', 'info', 'همهٔ لیدهای اندامی کمتر از ۰٫۵ میلی‌ولت: افیوژن، آمفیزم، چاقی…', '< 0.5 mV');

  /* ---------------- ST / T ---------------- */
  const st = stLevels(res);
  const tpol = tPolarity(res);
  const el = {};
  for (const [code, t] of Object.entries(TERRITORY)) {
    const hi = t.leads.filter((l) => st[l] > (l.startsWith('V') ? 0.16 : 0.1));
    const lo = t.leads.filter((l) => st[l] < -0.12);
    const okReq = !t.atLeastOne || t.atLeastOne.some((l) => hi.includes(l) || lo.includes(l));
    if (t.inverted) {
      // posterior injury is seen as reciprocal ST *depression* in V1–V3
      if (lo.length >= 2) el[code] = { type: 'elev', leads: lo, reciprocal: true };
    } else if (hi.length >= 2 && okReq) el[code] = { type: 'elev', leads: hi };
    else if (lo.length >= 2 && okReq) el[code] = { type: 'depress', leads: lo };
  }
  for (const [code, e] of Object.entries(el)) {
    const t = TERRITORY[code];
    if (e.reciprocal) {
      add('ایسکمی', 'الگوی انفارکتوس خلفی (تصویر آینه‌ای)', 'crit',
        `افت ST در ${e.leads.join('، ')} نشانهٔ آسیب دیوارهٔ خلفی است؛ تأیید با لیدهای V7–V9.`,
        e.leads.map((l) => `${l} ${st[l].toFixed(2)}`).join(' / '));
    } else if (e.type === 'elev') {
      add('ایسکمی', `بالا رفتن قطعهٔ ST در ${t.fa}`, 'crit',
        `در لیدهای ${e.leads.join('، ')} — الگوی آسیب حاد میوکارد (STEMI) در قلمرو ${t.art}. نیازمند اقدام فوری.`,
        e.leads.map((l) => `${l} +${st[l].toFixed(2)}`).join(' / '));
    } else {
      add('ایسکمی', `افتادگی قطعهٔ ST در ${t.fa}`, 'warn',
        `در لیدهای ${e.leads.join('، ')} — ایسکمی زیراندوکاردی، اثر متقابل (reciprocal) یا اثر دیگوکسین.`,
        e.leads.map((l) => `${l} ${st[l].toFixed(2)}`).join(' / '));
    }
  }
  const tInvLeads = ['V2', 'V3', 'V4', 'V5', 'V6', 'I', 'aVL'].filter((l) => tpol[l] && tpol[l].min < -0.12 && tpol[l].max < 0.1);
  if (tInvLeads.length >= 2) {
    add('ایسکمی', 'معکوس شدن موج T', 'warn', `در لیدهای ${tInvLeads.join('، ')} — ایسکمی، هیپرتروفی بطنی یا اثر دارو.`, tInvLeads.join(', '));
  }
  if (m.tAmp > 1.5) {
    add('الکترولیت', 'امواج T بلند و نوک‌تیز', 'crit',
      'الگوی هیپرکالمی: T متقارن و نوک‌تیز که با شدت گرفتن کالمی، P تحلیل می‌رود، QRS پهن می‌شود و در نهایت به سینویس wave و fibrillation می‌انجامد. نیازمند فوریت درمان.',
      `دامنهٔ T ×${(+m.tAmp).toFixed(1)}`);
  }
  if (m.uAmp && m.uAmp > 0.1) {
    add('الکترولیت', 'موج U برجسته', 'warn',
      'موج U برجسته — الگوی هیپوکالمی: به‌همراه ST پایین و T کوچک در لیدهای mamayaght. برای K<3.5 بررسی کنید.',
      `U ×${m.uAmp.toFixed(2)}`);
  }

  /* ---------------- Q waves ---------------- */
  const qw = qWaveDepth(res);
  const QTERR = [['II', 'III', 'aVF'], ['V2', 'V3', 'V4'], ['I', 'aVL', 'V5', 'V6']];
  const isPathoQ = (l) => qw[l] && qw[l].qDur > 32 && qw[l].q < -0.2 && qw[l].q < -0.33 * Math.max(0.2, qw[l].r);
  const pathoQ = QTERR.map((g) => g.filter(isPathoQ)).find((g) => g.length >= 2) || [];
  if (pathoQ.length) {
    add('انفارکتوس', 'موج Q پاتولوژیک', 'warn', `در لیدهای ${pathoQ.join('، ')} — نشانهٔ نکروز میوکارد (انفارکتوس قدیمی).`, pathoQ.join(', '));
  }

  /* ---------------- conduction / other ---------------- */
  if (m.lvDelay > 20) add('هدایت', 'الگوی بلوک شاخهٔ چپ (LBBB)', 'warn', 'تأخیر فعال‌سازی بطن چپ؛ QRS پهن با الگوی V1 منفی و V6 مثبت.', `lvDelay +${m.lvDelay} ms`);
  if (m.rvDelay > 20) add('هدایت', 'الگوی بلوک شاخهٔ راست (RBBB)', 'warn', 'تأخیر فعال‌سازی بطن راست؛ rSR′ در V1.', `rvDelay +${m.rvDelay} ms`);
  if (m.deltaAmp > 0.1) add('هدایت', 'موج دلتا (پیش‌تحریک)', 'warn', 'مسیر جانبی (WPW): PR کوتاه + بالارفتن لغزان QRS.', `delta ${m.deltaAmp}`);
  const pvcCount = res.beats.filter((b) => b.kind === 'pvc').length;
  if (pvcCount) add('اکتوپی', `${pvcCount} انقباض زودرس بطنی`, 'warn', 'کمپلکس پهن و زودرس بدون موج P با پاوز جبرانی.', `${pvcCount}`);

  /* ---- normal summary when nothing abnormal ---- */
  const abnormal = F.filter((f) => f.severity === 'warn' || f.severity === 'crit');
  if (!abnormal.length) {
    F.push({
      group: 'جمع‌بندی', label: 'الکتروکاردیوگرام در محدودهٔ طبیعی', severity: 'normal',
      detail: 'ریتم سینوسی، محور و فواصل طبیعی، بدون تغییرات ایسکمی یا هیپرتروفی قابل‌توجه.',
      evidence: '',
    });
  } else {
    F.push({
      group: 'جمع‌بندی', label: `${String(abnormal.length).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])} یافتهٔ نیازمند توجه`, severity: abnormal.some((f) => f.severity === 'crit') ? 'crit' : 'warn',
      detail: 'همیشه یافته‌های ECG را با وضعیت بالینی بیمار تطبیق دهید و با نوارهای قبلی مقایسه کنید.',
      evidence: '',
    });
  }

  return { findings: F, axis, hr, st, tpol, qtc: beat && rr ? beat.qt / Math.sqrt(rr / 1000) : null };
}

export { SEV };
