/* ============================================================================
 * rhythms.js — the rhythm generator.
 *
 * A rhythm is a SCHEDULE OF BEATS, not a picture of an ECG. Each beat carries
 * its own morphology, so the same lead geometry produces all twelve leads of
 * every rhythm for free. Rhythms that are not beat-based (atrial fibrillation,
 * flutter, ventricular fibrillation) additionally supply a low-amplitude
 * oscillating "atrial/ventricular background" dipole.
 *
 * Beat object: { qrsOnset, pOnset, morph, kind }
 *   qrsOnset   absolute time (ms) of the beginning of the QRS
 *   pOnset     absolute time of the beginning of the P wave (null = no P)
 *   morph      per-beat morphology (merged over the study default)
 *   kind       'sinus' | 'pvc' | 'escape' | 'paced' | 'pOnly' | ...
 * ==========================================================================*/

import { morph as M, DEFAULT_MORPH } from './morphology.js';
import { rng } from './math.js';

export const RHYTHMS = {
  sinus:         { fa: 'ریتم سینوسی طبیعی',            cat: 'سینوسی',     rate: 66 },
  sinus_brady:   { fa: 'برادی‌کاردی سینوسی',           cat: 'سینوسی',     rate: 46 },
  sinus_tachy:   { fa: 'تاکی‌کاردی سینوسی',            cat: 'سینوسی',     rate: 124 },
  sinus_arrhythmia: { fa: 'آریتمی سینوسی تنفسی',       cat: 'سینوسی',     rate: 68 },
  af:            { fa: 'فیبریلاسیون دهلیزی',           cat: 'فوق‌بطنی',   rate: 92 },
  flutter:       { fa: 'فلوتر دهلیزی',                 cat: 'فوق‌بطنی',   rate: 75 },
  svt:           { fa: 'تاکی‌کاردی فوق‌بطنی (AVNRT)',   cat: 'فوق‌بطنی',   rate: 178 },
  at:            { fa: 'تاکی‌کاردی دهلیزی کانونی',     cat: 'فوق‌بطنی',   rate: 165 },
  junctional:    { fa: 'ریتم جانکشنال',                cat: 'سینوسی',     rate: 46 },
  avb1:          { fa: 'بلوک AV درجهٔ یک',             cat: 'بلوک',       rate: 62 },
  avb2_m1:       { fa: 'بلوک AV درجهٔ دو – موبیتز I',   cat: 'بلوک',       rate: 58 },
  avb2_m2:       { fa: 'بلوک AV درجهٔ دو – موبیتز II',  cat: 'بلوک',       rate: 56 },
  avb3:          { fa: 'بلوک AV درجهٔ سه (کامل)',       cat: 'بلوک',       rate: 38 },
  pvc:           { fa: 'انقباض زودرس بطنی (PVC)',       cat: 'بطنی',       rate: 64 },
  bigeminy:      { fa: 'بیگمینی (PVC یک‌درمیان)',       cat: 'بطنی',       rate: 62 },
  vt:            { fa: 'تاکی‌کاردی بطنی (VT)',          cat: 'بطنی',       rate: 172 },
  vf:            { fa: 'فیبریلاسیون بطنی (VF)',         cat: 'بطنی',       rate: 0 },
  asystole:      { fa: 'آسیستول',                      cat: 'بطنی',       rate: 0 },
};

export const RHYTHM_CATEGORIES = ['سینوسی', 'فوق‌بطنی', 'بلوک', 'بطنی'];

/** Morphology used for ventricular ectopy / ventricular rhythms. */
const VENT_MORPH = {
  qrs: 152, axis: -35, pAmp: 0, tInvert: 1, tAmp: 1.5,
  lvAmp: 0.7, rvAmp: 1.25, sepAmp: 0.5, baseAmp: 0.3, tilt: -18,
};

/**
 * Build a beat schedule.
 * @param {object} o {rhythm, rate, duration, base (morph), seed, resp, hrv}
 */
export function schedule(o = {}) {
  const rhythm = o.rhythm || 'sinus';
  const base = o.base || DEFAULT_MORPH;
  const duration = o.duration ?? 10000;
  const R = rng(o.seed ?? 7);
  const def = RHYTHMS[rhythm] || RHYTHMS.sinus;
  const rate = o.rate ?? def.rate;
  const beats = [];
  const osc = [];
  const meta = { rhythm, rate, notes: [] };

  const rrBase = rate > 0 ? 60000 / rate : 1000;
  const pad = 3 * rrBase;
  const t0 = -pad, t1 = duration + pad;

  const pushBeat = (qrsOnset, pOnset, over = {}, kind = 'sinus') =>
    beats.push({ qrsOnset, pOnset, morph: M({ ...base, ...over }), kind });

  /* ------------------------------------------------------------------ */
  switch (rhythm) {
    case 'sinus':
    case 'sinus_brady':
    case 'sinus_tachy':
    case 'sinus_arrhythmia': {
      const resp = rhythm === 'sinus_arrhythmia' ? 0.14 : (o.resp ?? 0.025);
      let t = t0;
      let k = 0;
      while (t < t1) {
        // respiratory modulation of rate + tiny beat-to-beat variability
        const mod = 1 + resp * Math.sin((2 * Math.PI * t) / 4200) + (R() - 0.5) * 0.02;
        const rr = rrBase * mod;
        const pr = base.pr + (R() - 0.5) * 6;
        pushBeat(t, t - pr, { pr }, 'sinus');
        t += rr; k++;
      }
      meta.notes.push('هر P با یک QRS دنبال می‌شود؛ RR متناسب با ضربان.');
      break;
    }

    case 'af': {
      // irregularly irregular, no P waves, fibrillatory baseline
      let t = t0;
      while (t < t1) {
        pushBeat(t, null, { pAmp: 0 }, 'sinus');
        const rr = rrBase * (0.62 + 0.9 * R());
        t += rr;
      }
      osc.push({ f: 6.4, amp: 0.046, phase: R() * 6.28, dir: [0.25, 0.10, -0.95] });
      osc.push({ f: 8.1, amp: 0.033, phase: R() * 6.28, dir: [0.85, 0.15, -0.40] });
      osc.push({ f: 4.7, amp: 0.025, phase: R() * 6.28, dir: [0.10, 0.60, -0.60] });
      meta.notes.push('امواج P وجود ندارد؛ پاسخ بطنی نامنظم است (irregularly irregular).');
      break;
    }

    case 'flutter': {
      // atrial rate 300/min, 4:1 conduction → ventricular ~75
      const fRate = o.atrialRate ?? 300;
      const peri = 60000 / fRate;
      const ratio = Math.max(2, Math.round(fRate / rrBase));
      const rr = peri * ratio;
      // sawtooth: fundamental + harmonics, negative in inferior leads
      for (let n = 1; n <= 4; n++) {
        osc.push({
          f: (fRate / 60) * n, amp: 0.115 / n, phase: (n % 2 ? 0 : 0.4),
          dir: [-0.12, -0.86, -0.49],
        });
      }
      let t = t0;
      while (t < t1) { pushBeat(t, null, { pAmp: 0 }, 'sinus'); t += rr; }
      meta.notes.push(`بال‌های فلوتر با سرعت دهلیزی ~${fRate}/دقیقه؛ هدایت ${ratio}:1.`);
      break;
    }

    case 'svt': {
      // AVNRT: fast, regular, retrograde P buried in / just after the QRS
      let t = t0;
      while (t < t1) {
        pushBeat(t, t + 0.45 * base.qrs, { pAmp: -0.7, pr: 0 }, 'sinus');
        t += rrBase;
      }
      meta.notes.push('P رتروگراد در انتهای QRS یا کمی بعد از آن پنهان شده است.');
      break;
    }

    case 'at': {
      let t = t0;
      while (t < t1) {
        pushBeat(t, t - 130, { pAmp: 0.55, pDur: 80, axis: base.axis }, 'sinus');
        t += rrBase;
      }
      meta.notes.push('موج P غیرطبیعی (محور/شکل متفاوت) پیش از هر QRS.');
      break;
    }

    case 'junctional': {
      let t = t0;
      while (t < t1) {
        pushBeat(t, t + 0.7 * base.qrs, { pAmp: -0.65, pr: 0 }, 'sinus');
        t += rrBase;
      }
      meta.notes.push('P معکوس با فاصلهٔ بسیار کوتاه، یا بدون P؛ QRS باریک.');
      break;
    }

    case 'avb1': {
      let t = t0;
      while (t < t1) { pushBeat(t, t - 290, { pr: 290 }, 'sinus'); t += rrBase; }
      meta.notes.push('PR ثابت اما >۲۰۰ میلی‌ثانیه؛ هر P یک QRS دارد.');
      break;
    }

    case 'avb2_m1': {
      let t = t0; let i = 0;
      const prs = [200, 270, 350];
      while (t < t1) {
        const k = i % 4;
        if (k === 3) {
          beats.push({ qrsOnset: null, pOnset: t - 200, morph: M({ ...base }), kind: 'pOnly' });
        } else {
          pushBeat(t, t - prs[k], { pr: prs[k] }, 'sinus');
        }
        t += rrBase; i++;
      }
      meta.notes.push('PR پیش‌رونده طولانی می‌شود تا یک QRS حذف شود (الگوی ونکه‌باخ).');
      break;
    }

    case 'avb2_m2': {
      let t = t0; let i = 0;
      while (t < t1) {
        if (i % 3 === 2) {
          beats.push({ qrsOnset: null, pOnset: t - 180, morph: M({ ...base }), kind: 'pOnly' });
        } else {
          pushBeat(t, t - 180, { pr: 180 }, 'sinus');
        }
        t += rrBase; i++;
      }
      meta.notes.push('PR ثابت است اما هر سومین P بدون QRS می‌ماند (موبیتز II).');
      break;
    }

    case 'avb3': {
      const pRate = o.atrialRate ?? 88;
      const vRate = rate;
      // independent atrial and ventricular clocks → AV dissociation
      for (let t = t0; t < t1; t += 60000 / pRate) {
        beats.push({ qrsOnset: null, pOnset: t, morph: M({ ...base, pr: base.pr }), kind: 'pOnly' });
      }
      for (let t = t0; t < t1; t += 60000 / vRate) {
        pushBeat(t, null, { ...VENT_MORPH, qrs: 140, axis: -20, tInvert: 1, tAmp: 1.1 }, 'escape');
      }
      meta.notes.push('دهلیز و بطن مستقل از هم فعال می‌شوند (AV dissociation)؛ QRS پهن و کند.');
      break;
    }

    case 'pvc': {
      let t = t0; let i = 0;
      while (t < t1) {
        pushBeat(t, t - base.pr, {}, 'sinus');
        if (i === 2 || i % 5 === 4) {
          const pt = t + rrBase * 0.62;
          pushBeat(pt, null, VENT_MORPH, 'pvc');
          t += rrBase * 1.35; // compensatory pause
        } else {
          t += rrBase;
        }
        i++;
      }
      meta.notes.push('QRS پهن و زودرس بدون P؛ موج T در جهت مخالف و پاوز جبرانی.');
      break;
    }

    case 'bigeminy': {
      let t = t0; let i = 0;
      while (t < t1) {
        pushBeat(t, t - base.pr, {}, 'sinus');
        pushBeat(t + rrBase * 0.55, null, VENT_MORPH, 'pvc');
        t += rrBase * 1.75; i++;
      }
      meta.notes.push('یک سینوس و یک PVC به‌صورت یک‌درمیان.');
      break;
    }

    case 'vt': {
      let t = t0;
      while (t < t1) {
        pushBeat(t, null, { ...VENT_MORPH, qrs: 150, axis: -60, tAmp: 1.6 }, 'pvc');
        t += rrBase;
      }
      meta.notes.push('QRS پهن، منظم و سریع؛ P مستقل دیده نمی‌شود.');
      break;
    }

    case 'vf': {
      osc.push({ f: 3.2, amp: 0.55, phase: 0.4, dir: [0.3, 0.5, -0.8] });
      osc.push({ f: 4.9, amp: 0.42, phase: 2.1, dir: [0.6, 0.2, -0.7] });
      osc.push({ f: 6.7, amp: 0.33, phase: 4.4, dir: [-0.4, 0.4, -0.8] });
      osc.push({ f: 2.1, amp: 0.30, phase: 1.2, dir: [0.1, 0.9, -0.4] });
      meta.notes.push('فعالیت الکتریکی کاملاً آشفته؛ هیچ کمپلکس قابل‌تشخیصی وجود ندارد.');
      break;
    }

    case 'asystole':
      meta.notes.push('هیچ فعالیت الکتریکی قابل‌ثبت وجود ندارد.');
      break;

    default:
      break;
  }

  beats.sort((a, b) => (a.qrsOnset ?? a.pOnset) - (b.qrsOnset ?? b.pOnset));

  /* ---- rate adaptation of the QT interval (Bazett-consistent) ----
     A real ventricle shortens its action potential when the rate rises, so the
     QT must follow RR; otherwise a tachycardia would show a spuriously long
     QTc.  QT = QT(RR=1s) · √(RR/1s), clamped to a physiological window. */
  const qbeats = beats.filter((b) => b.qrsOnset != null);
  qbeats.forEach((b, i) => {
    if (!b.morph.qtAuto) return;
    const prev = qbeats[i - 1], next = qbeats[i + 1];
    let rr = next ? next.qrsOnset - b.qrsOnset : (prev ? b.qrsOnset - prev.qrsOnset : 1000);
    if (!Number.isFinite(rr) || rr <= 0) rr = 1000;
    const f = Math.sqrt(rr / 1000);
    b.morph = { ...b.morph, qt: Math.max(0.62 * b.morph.qt, Math.min(1.18 * b.morph.qt, b.morph.qt * f)) };
  });

  return { beats, osc, meta };
}
