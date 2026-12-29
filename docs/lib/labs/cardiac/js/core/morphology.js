/* ============================================================================
 * morphology.js — from a cardiac beat to a moving equivalent dipole.
 *
 * Every beat is decomposed into a small set of "dipole generators". Each
 * generator represents one anatomical activation front (a region of myocardium
 * being depolarised or repolarised). A generator has
 *
 *    • a DIRECTION  — the net orientation of the activation front in the
 *                     patient frame (x left, y inferior, z posterior);
 *    • a TIMING     — when the front is active (ms from the start of the beat);
 *    • an AMPLITUDE — proportional to the mass of myocardium it represents.
 *
 * The instantaneous cardiac dipole is the weighted sum
 *
 *      P(t) = Σ_i  A_i · f_i(t) · d_i
 *
 * with f_i a smooth bump (Gaussian) for a propagating wavefront, or a plateau
 * (smoothstep window) for an injury current that persists through the ST
 * segment. The twelve leads are then pure projections of P(t) (geometry.js).
 *
 * PHYSIOLOGICAL ORDER OF ACTIVATION (normal sinus beat)
 *   SA node → atria (P, ~100 ms, vector ≈ +50°) → AV node delay (PR) →
 *   septum left→right (small, ~10 ms) → RV free wall + LV endocardium →
 *   LV free wall / apex (dominant, leftward-posterior-inferior) → base
 *   (terminal, superior-left) → ventricular repolarisation apex→base (T).
 *
 * Directions are "canonical"; the model then rotates the whole system so the
 * mean QRS axis equals the user-selected frontal axis, exactly as required for
 * teaching the electrical axis. The T and P axes follow with a slightly
 * smaller rotation, preserving their normal ~30–45° concordance with QRS.
 *
 * REFERENCES for the activation sequence & vector directions:
 *   Durrer et al., Circulation 1970 (total excitation of the isolated human
 *   heart); Sodi-Pallares & Calder, Am Heart J 1956; Grant, Circulation 1957;
 *   Gima & Rudy, Am J Physiol 2002 (Brugada/repolarisation gradients);
 *   AHA/ACCF/HRS standardisation series, Parts I–VI (2007–2009).
 * ==========================================================================*/

import { rotX, rotZ, norm, frontalAngle, smoothstep, clamp } from './math.js';

/** Default morphology — a healthy 25-year-old, HR 60. */
export const DEFAULT_MORPH = {
  // ---- conduction timing (ms) ----
  pDur: 96,          // P-wave duration
  pr: 160,           // PR interval (P onset → QRS onset)
  qrs: 92,           // QRS duration
  qt: 400,           // QT interval at RR = 1000 ms
  qtAuto: 1,         // scale QT with heart rate (Bazett-consistent behaviour)
  // ---- orientation of the equivalent dipole ----
  axis: 60,          // mean frontal QRS axis (degrees)
  tilt: 0,           // anterior(+)/posterior(−) tilt of the whole dipole
  // ---- amplitudes (relative units) ----
  pAmp: 1,           // atrial depolarisation (P)
  sepAmp: 1,         // septum
  rvAmp: 1,          // right ventricular free wall
  lvAmp: 1,          // left ventricular free wall / apex
  baseAmp: 1,        // terminal basal (superior-left) forces
  tAmp: 1,           // ventricular repolarisation (T)
  tSigma: 1,         // T-wave width multiplier (↑ = broader)
  tShift: 0,         // T-wave timing shift in ms (↑ = longer QT effective)
  uAmp: 0.06,        // U wave
  // ---- conduction delays (bundle branch block etc.) ----
  lvDelay: 0,        // extra ms before LV free-wall activation
  rvDelay: 0,        // extra ms before RV free-wall activation
  sepDelay: 0,
  // ---- regional pathology ----
  qAmp: 0,           // pathological Q wave (0–1)
  qRegion: 'inferior',
  stAmp: 0,          // ST injury current in mV-equivalent (negative = depression)
  stRegion: 'anterior',
  tInvert: 0,        // 0 = concordant T, 1 = fully inverted T
  deltaAmp: 0,       // pre-excitation (WPW delta wave), 0–1
  deltaRegion: 'leftLateral',
  // ---- atrial electrophysiology hooks (used by arrhythmogenic atria) ----
  flutterAmp: 0,
  fibAmp: 0,
};

/** Merge a partial morphology over the defaults. */
export const morph = (over = {}) => ({ ...DEFAULT_MORPH, ...over });

/* --------------------------------------------------------------------------
 * Canonical activation-front directions
 * ------------------------------------------------------------------------*/
export const DIR = {
  atria1: [0.34, 0.86, 0.08],    // SA → inferior/left (right atrium first)
  atria2: [0.86, 0.45, 0.05],    // left atrial activation (slightly later)
  septum: [-0.95, 0.20, -0.26],  // left → right (posterior-inferior septum)
  septumLate: [-0.68, 0.32, -0.30],
  rv: [-0.46, 0.30, -0.86],      // anterior + rightward
  rvLate: [-0.30, 0.50, -0.68],
  lv: [0.727, 0.686, 0.05],      // leftward, inferior, slightly posterior
  lvLate: [0.803, 0.597, 0.05],
  base: [0.30, -0.66, 0.25],     // terminal, superior / slightly right
  twave: [0.78, 0.55, 0.22],     // apex → base repolarisation (net T vector)
};

/* Regional directions for injury currents and Q waves. */
export const REGION_DIR = {
  anterior:      { dir: [0.02, -0.10, -0.99], fa: 'قدامی (V1–V4)', lead: 'V2–V4' },
  anteroseptal:  { dir: [-0.18, -0.06, -0.98], fa: 'قدامی-سپتال (V1–V3)', lead: 'V1–V3' },
  lateral:       { dir: [0.95, 0.16, -0.12], fa: 'لترال (I، aVL، V5–V6)', lead: 'I، aVL، V5–V6' },
  inferior:      { dir: [-0.02, 0.98, 0.10], fa: 'تحتانی (II، III، aVF)', lead: 'II، III، aVF' },
  posterior:     { dir: [0.10, -0.08, 0.98], fa: 'خلفی (V1–V3، معکوس)', lead: 'V1–V3' },
  rightVentricle:{ dir: [-0.62, 0.10, -0.78], fa: 'بطن راست (V1، aVR)', lead: 'V1، aVR' },
  rightInferior: { dir: [-0.45, 0.72, -0.52], fa: 'بطن راست-تحتانی (V4R، III)', lead: 'V4R، III، aVF' },
  leftLateral:   { dir: [0.92, 0.32, -0.20], fa: 'لترالِ بطن چپ', lead: 'I، aVL، V5–V6' },
  apical:        { dir: [0.42, 0.78, -0.46], fa: 'آپیکال (V4–V6، II)', lead: 'V4–V6، II' },
};

/* --------------------------------------------------------------------------
 * buildSources — expand one beat into timed dipole generators
 * ------------------------------------------------------------------------*/

/**
 * @param {object} beat   {qrsOnset:number, pOnset:number|null, morph, kind}
 * @returns {{sources:Array, marks:object}}
 */
export function buildSources(beat) {
  const m = beat.morph || DEFAULT_MORPH;
  const pOn = beat.pOnset;
  const hasQrs = beat.qrsOnset != null;
  const qrsOn = hasQrs ? beat.qrsOnset : null;
  const qrsEnd = hasQrs ? qrsOn + m.qrs : null;
  const tEnd = hasQrs ? qrsOn + m.qt : null;
  const tPeak = hasQrs ? qrsOn + clamp(0.70 * m.qt + m.tShift * 0.35, 0.56 * m.qt, 0.86 * m.qt) : null;
  /* The T body starts only after a true isoelectric ST segment (≈80 ms after
     the J point).  Without this the "T" would begin at the J point and mimic an
     ST elevation in every lead. */
  const tOn = hasQrs ? qrsOn + m.qrs + clamp(0.22 * m.qt + 0.5 * m.tShift, 0.14 * m.qt, 0.34 * m.qt) : null;
  const pEnd = pOn != null ? pOn + m.pDur : null;

  const g = (f) => 0.130 * m.qrs;        // per-source spread within QRS

  /* Rotation needed so that the *area* of the QRS dipole (which is what a
     clinician measures as the electrical axis) points at m.axis.  Two passes:
     build with zero rotation, measure, then rebuild with the exact delta. */
  const buildQrs = (deltaAxis) => {
    const RR = (d) => rotX(rotZ(d, deltaAxis), m.tilt);
    const list = [];
    const add = (t, sigma, amp, dir) => list.push({ kind: 'qrs', t, sigma: Math.max(6, sigma), amp, dir: RR(dir) });
    if (m.deltaAmp > 0) {
      const rd = REGION_DIR[m.deltaRegion] || REGION_DIR.leftLateral;
      add(qrsOn - 0.22 * m.qrs, 0.30 * m.qrs, 0.55 * m.deltaAmp, rd.dir);
    }
    if (m.qAmp > 0) {
      const rd = REGION_DIR[m.qRegion] || REGION_DIR.inferior;
      add(qrsOn + 0.09 * m.qrs, 0.19 * m.qrs, -0.85 * m.qAmp, rd.dir);
    }
    add(qrsOn + 0.10 * m.qrs + m.sepDelay, g(0.10), 0.16 * m.sepAmp, DIR.septum);
    add(qrsOn + 0.22 * m.qrs + m.sepDelay, g(0.22), 0.10 * m.sepAmp, DIR.septumLate);
    add(qrsOn + 0.20 * m.qrs + m.rvDelay, g(0.20), 0.20 * m.rvAmp, DIR.rv);
    add(qrsOn + 0.34 * m.qrs + m.rvDelay, g(0.34), 0.14 * m.rvAmp, DIR.rvLate);
    add(qrsOn + 0.44 * m.qrs + m.lvDelay, g(0.44), 0.95 * m.lvAmp, DIR.lv);
    add(qrsOn + 0.62 * m.qrs + m.lvDelay, g(0.62), 0.88 * m.lvAmp, DIR.lvLate);
    add(qrsOn + 0.86 * m.qrs + Math.max(m.lvDelay, m.rvDelay) * 0.5, g(0.86), 0.40 * m.baseAmp, DIR.base);
    return list;
  };

  // Area of a Gaussian bump is amp·σ·√(2π); because every QRS generator shares
  // the same σ, the QRS *area vector* is simply Σ amp_i·dir_i. The projected
  // lead areas are the projections of that vector, so this is exactly the
  // quantity a clinician integrates to read the electrical axis.
  const qrsAreaAngle = (list) => {
    let ax = 0, ay = 0;
    for (const s of list) { ax += s.amp * s.dir[0]; ay += s.amp * s.dir[1]; }
    return (Math.atan2(ay, ax) * 180) / Math.PI;
  };

  let deltaAxis = 0;
  let qrsSources = [];
  if (hasQrs) {
    qrsSources = buildQrs(0);
    deltaAxis = m.axis - qrsAreaAngle(qrsSources);
    qrsSources = buildQrs(deltaAxis);
  }
  const R = (dir, factor) => rotX(rotZ(dir, deltaAxis * factor), m.tilt);

  const src = [...qrsSources];
  const push = (kind, t, sigma, amp, dir) =>
    src.push({ kind, t, sigma: Math.max(6, sigma), amp, dir: [...dir] });

  /* ---------- atrial depolarisation (P wave) ---------- */
  if (pOn != null && m.pAmp !== 0) {
    const sA = 0.30 * m.pDur;
    push('P1', pOn + 0.30 * m.pDur, sA, 0.135 * m.pAmp, R(DIR.atria1, 0.72));
    push('P2', pOn + 0.62 * m.pDur, sA * 1.05, 0.098 * m.pAmp, R(DIR.atria2, 0.72));
    if (hasQrs) push('Ta', qrsOn - 0.10 * m.qrs, 0.30 * m.qrs, -0.014 * m.pAmp, R(DIR.atria1, 0.72));
  }

  /* ---------- ST injury current (persists through the ST segment) ---------- */
  if (hasQrs && Math.abs(m.stAmp) > 1e-6) {
    const rd = REGION_DIR[m.stRegion] || REGION_DIR.anterior;
    src.push({
      kind: 'ST', t: (qrsEnd + tEnd) / 2, sigma: (tEnd - qrsEnd) / 2,
      amp: m.stAmp, dir: R(rd.dir, 1.0), window: [qrsEnd - 0.03 * m.qrs, tEnd],
    });
  }

  /* ---------- ventricular repolarisation (T wave) ----------
     Asymmetric template: a rounded ascent and an almost linear descent.  A
     linear terminal limb is what makes the clinical "tangent method" for the
     end of the T wave exact, and it matches the shape of real T waves far
     better than a symmetric Gaussian. */
  if (hasQrs && m.tAmp !== 0) {
    const tdir = R(DIR.twave, 0.90);
    const sign = m.tInvert >= 0.5 ? -1 : 1;
    src.push({
      kind: 'T', t: tPeak, sigma: 0.1 * m.qt, amp: 0.60 * m.tAmp * sign, dir: tdir,
      shape: { tOn, tPeak, tEnd },
    });
    /* anterior/right-ventricular repolarisation keeps T upright in V1–V3.
       It re-uses the same compactly supported template so that it cannot leak
       into the TP segment (a Gaussian tail would fake an ST elevation at fast
       rates). */
    src.push({
      kind: 'T', t: tPeak - 0.02 * m.qt, sigma: 0.1 * m.qt, amp: 0.26 * m.tAmp * sign,
      dir: R([-0.18, 0.10, -0.97], 0.90),
      shape: { tOn: tOn + 0.01 * m.qt, tPeak: tPeak - 0.02 * m.qt, tEnd },
    });
    if (m.uAmp) {
      src.push({
        kind: 'T', t: tEnd + 0.10 * m.qt, sigma: 0.05 * m.qt, amp: m.uAmp * m.tAmp * sign, dir: tdir,
        shape: { tOn: tEnd + 0.02 * m.qt, tPeak: tEnd + 0.10 * m.qt, tEnd: tEnd + 0.22 * m.qt },
      });
    }
  }

  return {
    sources: src,
    marks: {
      pOnset: pOn, pEnd, qrsOnset: qrsOn, qrsEnd, tOn, tPeak, tEnd,
      qt: hasQrs ? tEnd - qrsOn : null,
      pr: (pOn != null && hasQrs) ? qrsOn - pOn : null,
      qrs: hasQrs ? qrsEnd - qrsOn : null,
    },
  };
}

/* --------------------------------------------------------------------------
 * Activation timeline — for the conduction animation and for synchronising
 * the animation with the ECG trace.
 * ------------------------------------------------------------------------*/
export function activationTimeline(m) {
  const t = {};
  t.sa = 0;
  t.atriaStart = 0;
  t.atriaEnd = m.pDur;
  t.avNode = m.pr * 0.55;                     // AV nodal delay (slow conduction)
  t.his = m.pr - 0.06 * m.qrs;
  t.bundleStart = m.pr - 0.04 * m.qrs;
  t.septum = m.pr + 0.05 * m.qrs;
  t.purkinje = m.pr + 0.10 * m.qrs;
  t.rvStart = m.pr + 0.20 * m.qrs + (m.rvDelay || 0);
  t.lvStart = m.pr + 0.24 * m.qrs + (m.lvDelay || 0);
  t.lvEnd = m.pr + m.qrs * 0.95;
  t.repolarStart = m.pr + 0.55 * m.qt;
  t.repolarEnd = m.pr + m.qt;
  return t;
}

/** The 6 limb-lead frontal angle of a pure unit vector (teaching helper). */
export const vectorAngle = (v) => frontalAngle(norm([v[0], v[1], 0]));
