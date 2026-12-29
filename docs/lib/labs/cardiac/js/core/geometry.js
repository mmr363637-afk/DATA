/* ============================================================================
 * geometry.js — torso model, electrode placement and derivation of the 12 lead
 * vectors.
 *
 * SCIENTIFIC BASIS
 * ----------------
 * The heart is represented as an equivalent current dipole  P(t) = [Px,Py,Pz]
 * placed at the electrical centre of the heart (Einthoven's dipole hypothesis,
 * refined by Burger & van Milaan and by Gabor & Nelson). The potential recorded
 * at a body-surface electrode e is, to first order,
 *
 *      φ(e) = k · ( P · û_e ) / |r_e|^α
 *
 * where û_e is the unit vector from the heart centre to the electrode, r_e its
 * distance and α an empirical attenuation exponent (<2 because the torso is a
 * bounded, heterogeneous volume conductor that "compresses" the 1/r² far field).
 *
 * Because every lead is a fixed linear combination of electrode potentials,
 * each lead reduces to a single LEAD VECTOR  L  with  V_lead(t) = P(t) · L.
 * Pre-computing the twelve L vectors makes rendering cheap while keeping the
 * physics exact for the dipole model: moving an electrode, swapping arm leads
 * or changing the heart's orientation immediately and correctly changes every
 * lead that depends on it.
 *
 * Reference values: AHA/ACCF/HRS standardisation recommendations (2007–2009).
 * ==========================================================================*/

import { sub, norm, len, dot, add, mul, frontalAngle, clamp } from './math.js';

/** Default electrode coordinates (cm) in the patient frame. */
export const ELECTRODES = {
  // The three limb electrodes form Einthoven's equilateral triangle around the
  // cardiac electrical centre (RA at −150°, LA at −30°, LL at +90°). Their
  // *distance* does not enter the model: the limbs behave as extended volume
  // conductors, so only the direction of each limb lead axis matters.
  RA: { pos: [-21.65, -12.5, -7], label: 'RA', fa: 'بازوی راست', group: 'limb', kind: 'limb' },
  LA: { pos: [21.65, -12.5, -7], label: 'LA', fa: 'بازوی چپ', group: 'limb', kind: 'limb' },
  LL: { pos: [0, 25, -7], label: 'LL', fa: 'پای چپ', group: 'limb', kind: 'limb' },
  RL: { pos: [0, 25, -2], label: 'RL', fa: 'پای راست (زمین)', group: 'limb', kind: 'ground' },

  V1: { pos: [-3.4, -4.5, -12.6], label: 'V1', fa: 'فضای بین‌دنده‌ای ۴ راست', group: 'chest', kind: 'chest', w: 1.00 },
  V2: { pos: [1.6, -4.0, -13.2], label: 'V2', fa: 'فضای بین‌دنده‌ای ۴ چپ', group: 'chest', kind: 'chest', w: 1.20 },
  V3: { pos: [6.2, -1.5, -12.8], label: 'V3', fa: 'بین V2 و V4', group: 'chest', kind: 'chest', w: 1.35 },
  V4: { pos: [10.2, 2.5, -12.0], label: 'V4', fa: 'فضای بین‌دنده‌ای ۵، خط میدکلاویکولار', group: 'chest', kind: 'chest', w: 1.35 },
  V5: { pos: [13.6, 2.0, -9.6], label: 'V5', fa: 'خط آگزیلاری قدامی', group: 'chest', kind: 'chest', w: 1.15 },
  V6: { pos: [15.4, 1.6, -6.4], label: 'V6', fa: 'خط آگزیلاری میانی', group: 'chest', kind: 'chest', w: 0.95 },

  /* لیدهای خلفی (نگاه به دیوارهٔ خلفی بطن چپ) */
  V7: { pos: [13.4, 3.6, 6.2], label: 'V7', fa: 'فضای بین‌دنده‌ای ۵، خط آگزیلاری خلفی', group: 'chest', kind: 'chest', w: 1.00 },
  V8: { pos: [9.8, 4.2, 11.2], label: 'V8', fa: 'نوک کتف، خط اسکاپولار خلفی', group: 'chest', kind: 'chest', w: 0.95 },
  V9: { pos: [4.6, 4.4, 13.2], label: 'V9', fa: 'خط پاراورتبرال چپ', group: 'chest', kind: 'chest', w: 0.85 },

  /* لیدهای سمت راست (نگاه به بطن راست) */
  V3R: { pos: [-5.6, -1.6, -12.6], label: 'V3R', fa: 'قرینهٔ V3 در سمت راست', group: 'chest', kind: 'chest', w: 1.20 },
  V4R: { pos: [-9.6, 2.2, -12.0], label: 'V4R', fa: 'فضای بین‌دنده‌ای ۵ راست، کنار جناغ', group: 'chest', kind: 'chest', w: 1.25 },
  V5R: { pos: [-12.8, 2.0, -9.8], label: 'V5R', fa: 'خط آگزیلاری قدامی راست', group: 'chest', kind: 'chest', w: 1.05 },
  V6R: { pos: [-14.6, 1.8, -6.8], label: 'V6R', fa: 'خط آگزیلاری میانی راست', group: 'chest', kind: 'chest', w: 0.90 },
};

export const LEAD_NAMES = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
/** لیدهای اضافی: خلفی (V7–V9) و سمت راست (V3R–V6R) — برای نوارهای گسترده */
export const EXT_LEADS = ['V7', 'V8', 'V9', 'V3R', 'V4R', 'V5R', 'V6R'];
export const ALL_LEADS = [...LEAD_NAMES, ...EXT_LEADS];

export const LEAD_INFO = {
  I:   { fa: 'لید I', kind: 'bipolar', poles: ['LA', 'RA'], dir: 'افقی — دیوارهٔ لترال قلب', axis: 0 },
  II:  { fa: 'لید II', kind: 'bipolar', poles: ['LL', 'RA'], dir: 'تحتانی — بهترین لید برای ریتم و محور', axis: 60 },
  III: { fa: 'لید III', kind: 'bipolar', poles: ['LL', 'LA'], dir: 'تحتانی-راست', axis: 120 },
  aVR: { fa: 'aVR', kind: 'augmented', poles: ['RA'], dir: 'به سمت بازوی راست', axis: -150 },
  aVL: { fa: 'aVL', kind: 'augmented', poles: ['LA'], dir: 'به سمت بازوی چپ', axis: -30 },
  aVF: { fa: 'aVF', kind: 'augmented', poles: ['LL'], dir: 'به سمت پا (تحتانی)', axis: 90 },
  V1: { fa: 'V1', kind: 'precordial', poles: ['V1'], dir: 'سپتوم / بطن راست', axis: null },
  V2: { fa: 'V2', kind: 'precordial', poles: ['V2'], dir: 'سپتوم / بطن راست', axis: null },
  V3: { fa: 'V3', kind: 'precordial', poles: ['V3'], dir: 'ناحیهٔ گذر (transition)', axis: null },
  V4: { fa: 'V4', kind: 'precordial', poles: ['V4'], dir: 'آپکس / دیوارهٔ قدامی', axis: null },
  V5: { fa: 'V5', kind: 'precordial', poles: ['V5'], dir: 'دیوارهٔ لترال چپ', axis: null },
  V6: { fa: 'V6', kind: 'precordial', poles: ['V6'], dir: 'دیوارهٔ لترال چپ', axis: null },
  V7: { fa: 'V7', kind: 'precordial', poles: ['V7'], dir: 'دیوارهٔ خلفی بطن چپ', axis: null },
  V8: { fa: 'V8', kind: 'precordial', poles: ['V8'], dir: 'دیوارهٔ خلفی بطن چپ', axis: null },
  V9: { fa: 'V9', kind: 'precordial', poles: ['V9'], dir: 'دیوارهٔ خلفی — نزدیک به پایه', axis: null },
  V3R: { fa: 'V3R', kind: 'precordial', poles: ['V3R'], dir: 'سپتوم / بطن راست (سمت راست)', axis: null },
  V4R: { fa: 'V4R', kind: 'precordial', poles: ['V4R'], dir: 'بطن راست — بهترین لید برای انفارکتوس راست', axis: null },
  V5R: { fa: 'V5R', kind: 'precordial', poles: ['V5R'], dir: 'دیوارهٔ آزاد بطن راست', axis: null },
  V6R: { fa: 'V6R', kind: 'precordial', poles: ['V6R'], dir: 'دیوارهٔ آزاد بطن راست', axis: null },
};

/** Deep copy of the default electrode set (so callers can mutate freely). */
export function defaultElectrodes() {
  const out = {};
  for (const k of Object.keys(ELECTRODES)) out[k] = { ...ELECTRODES[k], pos: [...ELECTRODES[k].pos] };
  return out;
}

/**
 * Compute the twelve lead vectors.
 * @param {object} electrodes  map name → {pos:[x,y,z]}
 * @param {object} opt         {heartPos:[x,y,z], attenExp, limbGain, chestGain, commonMode}
 * @returns {{leads:Object<string,number[]>, pot:Object<string,number[]>, meta:object}}
 */
/** Per-electrode chest sensitivity weights (thoracic geometry / proximity). */
function chestWeight(name) {
  return ELECTRODES[name]?.w ?? 1;
}

function computeRaw(electrodes, opt) {
  const heartPos = opt.heartPos || [0, 0, 0];
  const attenExp = opt.attenExp ?? 0.85;
  const limbGain = opt.limbGain ?? 0.10;    // limb axes: direction only
  const chestGain = opt.chestGain ?? 6.0;
  const commonMode = opt.commonMode ?? 1.0;

  const sens = {};
  const dist = {};
  for (const name of Object.keys(electrodes)) {
    const e = electrodes[name];
    const r = sub(e.pos, heartPos);
    const d = len(r);
    dist[name] = d;
    const isChest = (e.kind || (name.startsWith('V') ? 'chest' : 'limb')) === 'chest';
    const g = isChest
      ? (chestGain * chestWeight(name)) / Math.pow(d, attenExp)
      : limbGain;
    sens[name] = mul(norm(r), g);
  }

  const lin = (pairs) => pairs.reduce((v, [n, c]) => add(v, mul(sens[n], c)), [0, 0, 0]);
  const leadVec = {
    I:   lin([['LA', 1], ['RA', -1]]),
    II:  lin([['LL', 1], ['RA', -1]]),
    III: lin([['LL', 1], ['LA', -1]]),
    aVR: lin([['RA', 1], ['LA', -0.5], ['LL', -0.5]]),
    aVL: lin([['LA', 1], ['RA', -0.5], ['LL', -0.5]]),
    aVF: lin([['LL', 1], ['RA', -0.5], ['LA', -0.5]]),
  };
  for (const n of [...LEAD_NAMES, ...EXT_LEADS]) {
    if (!n.startsWith('V')) continue;
    leadVec[n] = lin([[n, 1], ['RA', -commonMode / 3], ['LA', -commonMode / 3], ['LL', -commonMode / 3]]);
  }
  return { leadVec, sens, dist };
}

/**
 * Auto-calibration reference: a 1-unit dipole pointing at +60° should produce
 * exactly 1.0 mV in lead II, and the precordial vectors are scaled so that a
 * lateral dipole produces the classic 1.3× limb-lead amplitude in V5.
 */
function nominalFactors(electrodes, opt) {
  const { leadVec } = computeRaw(defaultElectrodes(), opt);
  const ref = [Math.cos(Math.PI / 3), Math.sin(Math.PI / 3), 0]; // +60°
  const sII = dot(ref, leadVec.II) || 1;
  const gII = 1 / sII;
  const gV5 = Math.abs(dot(ref, leadVec.V5)) * gII;
  const chestTarget = opt.chestArmRatio ?? 1.0;
  return { gII, chestScale: chestTarget / (gV5 || 1) };
}

export function leadVectors(electrodes, opt = {}) {
  const heartPos = opt.heartPos || [0, 0, 0];
  const { leadVec, sens, dist } = computeRaw(electrodes, opt);
  const F = opt.nominal || nominalFactors(electrodes, opt);
  const out = {};
  const meta = { distances: dist, frontal: {} };
  for (const name of ALL_LEADS) {
    const isChest = name.startsWith('V');
    out[name] = mul(leadVec[name], F.gII * (isChest ? F.chestScale : 1));
  }
  for (const n of ['I', 'II', 'III', 'aVR', 'aVL', 'aVF']) {
    meta.frontal[n] = { angle: frontalAngle(out[n]), mag: len(out[n]) };
  }
  return { leads: out, sens, meta };
}

/** Project a dipole onto a lead vector (mV, before global gain). */
export const projectLead = (dipole, L) => dot(dipole, L);

/** Mean frontal QRS axis of a dipole trajectory (peak-vector method). */
export function axisFromDipole(series) {
  // series: [{t, p:[x,y,z]}] — use the vector with maximal frontal magnitude.
  let best = null, bestMag = -1;
  for (const s of series) {
    const m = Math.hypot(s.p[0], s.p[1]);
    if (m > bestMag) { bestMag = m; best = s.p; }
  }
  if (!best) return { angle: NaN, mag: 0 };
  return { angle: frontalAngle(best), mag: bestMag };
}

/**
 * Frontal axis the way a clinician estimates it: from the net QRS deflection in
 * leads I and aVF (then refined with II). Returns degrees, plus the category.
 */
export function axisFromLeads(netI, netAVF) {
  const angle = Math.atan2(netAVF, netI) * 180 / Math.PI;
  return { angle, ...axisCategory(angle) };
}

export function axisCategory(angle) {
  const a = ((angle + 540) % 360) - 180; // wrap to (−180,180]
  if (a >= -30 && a <= 90) {
    let label = 'نرمال';
    if (a < 0) label = 'نرمال (محور افقی‌تر از حد معمول)';
    return { code: 'normal', label, fa: 'محور طبیعی (−۳۰° تا +۹۰°)' };
  }
  if (a > 90 && a <= 180) return { code: 'rad', label: 'انحراف محور به راست', fa: 'انحراف محور به راست (RAD)' };
  if (a > -90 && a < -30) return { code: 'lad', label: 'انحراف محور به چپ', fa: 'انحراف محور به چپ (LAD)' };
  return { code: 'extreme', label: 'انحراف شدید محور', fa: 'محور نامشخص / extreme axis (−۹۰° تا −۱۸۰°)' };
}

/**
 * Lead I / II / III are not independent: III = II − I. This helper returns the
 * three "Einthoven relationships" so the UI can let students verify them.
 */
export function einthovenCheck(leads) {
  return [
    { name: 'I + III = II', value: Math.max(Math.abs(leads.I + leads.III - leads.II)) },
    { name: 'aVR + aVL + aVF = 0', value: Math.abs(leads.aVR + leads.aVL + leads.aVF) },
    { name: 'II = I + III', value: Math.abs(leads.II - leads.I - leads.III) },
  ];
}

/** Convenience: rotate an electrode around the heart (used by the 2D torso UI). */
export function rotateElectrode(e, deg, pivot = [0, 0, 0]) {
  const r = sub(e.pos, pivot);
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return { ...e, pos: add([r[0] * c - r[1] * s, r[0] * s + r[1] * c, r[2]], pivot) };
}

export const clampAxis = (a) => clamp(a, -180, 180);
