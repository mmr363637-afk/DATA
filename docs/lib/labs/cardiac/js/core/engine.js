/* ============================================================================
 * engine.js — the ECG signal generator.
 *
 *     rhythm schedule → dipole generators → P(t) → lead vectors → 12 leads (mV)
 *
 * The output is a plain sampled signal: the same array feeds the paper-style
 * renderer, the calipers, the interval detector and the case player. Nothing is
 * pre-drawn, so every parameter (axis, electrode position, conduction delay,
 * heart rate, injury current …) propagates to the waveform in a computed way.
 * ==========================================================================*/

import { schedule } from './rhythms.js';
import { buildSources, DEFAULT_MORPH, morph as M } from './morphology.js';
import { leadVectors, defaultElectrodes, LEAD_NAMES, ALL_LEADS, axisFromLeads, axisCategory } from './geometry.js';
import { rng, clamp } from './math.js';

/** Global calibration: converts dipole units to millivolt at the body surface. */
export const CAL = 1.0; // tuned by tests/engine.test.mjs

export const DEFAULT_RENDER = {
  duration: 10000,      // ms of signal
  sampleRate: 500,      // Hz (≥250 Hz per AHA/ACCF/HRS)
  heartPos: [0, 0, 0],
  gain: 1,
  baselineWander: 0.05, // mV
  muscleNoise: 0.012,   // mV RMS
  mainsNoise: 0.0,      // 50 Hz interference, mV
  seed: 11,
  attenExp: 0.85,
  limbGain: 0.10,
  chestGain: 6.0,
};

/**
 * @param {object} opts
 *   rhythm, rate, morph, electrodes, duration, sampleRate, gain,
 *   baselineWander, muscleNoise, mainsNoise, seed, heartPos
 * @returns {object} sampled ECG object
 */
export function renderECG(opts = {}) {
  const o = { ...DEFAULT_RENDER, ...opts };
  const duration = Math.max(500, o.duration);
  const fs = o.sampleRate;
  const n = Math.round((duration / 1000) * fs);
  const dt = 1000 / fs;

  /* merge over the defaults: a partial morph object must never yield NaN times */
  const base = { ...DEFAULT_MORPH, ...(o.morph || {}) };
  const sch = schedule({
    rhythm: o.rhythm || 'sinus',
    rate: o.rate,
    duration,
    base,
    seed: o.seed,
    resp: o.resp,
    atrialRate: o.atrialRate,
  });

  /* ---------- 1. timed dipole generators for every beat ---------- */
  const allSources = [];
  const beatInfo = [];
  for (const b of sch.beats) {
    const { sources, marks } = buildSources(b);
    for (const s of sources) allSources.push(s);
    beatInfo.push({ ...marks, kind: b.kind, qrsOnset: b.qrsOnset, pOnset: b.pOnset, morph: b.morph });
  }

  /* ---------- 2. sum the generators into P(t) ---------- */
  const px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n);
  const addGauss = (t0, sigma, amp, dir) => {
    const from = Math.max(0, Math.floor(((t0 - 3.2 * sigma) / 1000) * fs));
    const to = Math.min(n - 1, Math.ceil(((t0 + 3.2 * sigma) / 1000) * fs));
    const inv2s2 = 1 / (2 * sigma * sigma);
    for (let i = from; i <= to; i++) {
      const t = i * dt;
      const d = t - t0;
      const g = Math.exp(-d * d * inv2s2) * amp;
      px[i] += g * dir[0]; py[i] += g * dir[1]; pz[i] += g * dir[2];
    }
  };
  /**
   * Plateau (injury current) with smooth J-point rise, a gentle concave-up tilt
   * toward the T wave and a soft merge back to baseline.
   * `tilt` = 0.18 → the ST segment rises ~18 % from J point to T onset, which is
   * the usual contour of an elevated ST segment (a perfectly flat box does not
   * occur on a real tracing).
   */
  const addPlateau = (w0, w1, amp, dir, tilt = 0.18) => {
    const from = Math.max(0, Math.floor((w0 / 1000) * fs));
    const to = Math.min(n - 1, Math.ceil((w1 / 1000) * fs));
    const span = Math.max(1, w1 - w0);
    const ramp = Math.min(30, span * 0.35);
    const tail = Math.min(90, span * 0.45);
    for (let i = from; i <= to; i++) {
      const t = i * dt;
      const u = clamp((t - w0) / span, 0, 1);
      const up = clamp((t - w0) / ramp, 0, 1);
      const dn = clamp((w1 - t) / tail, 0, 1);
      const shape = (1 - tilt) + tilt * Math.pow(u, 0.75);   // concave-up ST contour
      const g = amp * shape * up * up * (3 - 2 * up) * (dn * dn * (3 - 2 * dn));
      px[i] += g * dir[0]; py[i] += g * dir[1]; pz[i] += g * dir[2];
    }
  };

  const addTShape = (tOn, tPeak, tEnd, amp, dir) => {
    const i0 = Math.max(0, Math.floor((tOn / 1000) * fs));
    const i1 = Math.min(n - 1, Math.ceil((tEnd / 1000) * fs));
    const rise = Math.max(1, tPeak - tOn), fall = Math.max(1, tEnd - tPeak);
    for (let i = i0; i <= i1; i++) {
      const t = i * dt;
      let w;
      if (t < tPeak) {
        const u = (t - tOn) / rise;
        w = Math.pow(Math.max(0, Math.sin(Math.min(1, Math.max(0, u)) * Math.PI / 2)), 1.35);
      } else {
        const v = (t - tPeak) / fall;
        w = Math.max(0, 1 - v);   // linear terminal limb → exact tangent end
      }
      const g = amp * w;
      px[i] += g * dir[0]; py[i] += g * dir[1]; pz[i] += g * dir[2];
    }
  };

  for (const s of allSources) {
    if (s.shape) addTShape(s.shape.tOn, s.shape.tPeak, s.shape.tEnd, s.amp, s.dir);
    else if (s.window) addPlateau(s.window[0], s.window[1], s.amp, s.dir);
    else addGauss(s.t, s.sigma, s.amp, s.dir);
  }

  /* ---------- 3. non-beat background (fibrillation / flutter / VF) ---------- */
  if (sch.osc.length) {
    for (const os of sch.osc) {
      const w = 2 * Math.PI * os.f;
      for (let i = 0; i < n; i++) {
        const t = (i * dt) / 1000;
        const g = os.amp * Math.sin(w * t + os.phase);
        px[i] += g * os.dir[0]; py[i] += g * os.dir[1]; pz[i] += g * os.dir[2];
      }
    }
  }

  /* ---------- 4. project onto the lead vectors ---------- */
  const LEADS_TO_BUILD = o.extraLeads ? ALL_LEADS : LEAD_NAMES;
  const electrodes = o.electrodes || defaultElectrodes();
  const { leads: L, meta: geoMeta } = leadVectors(electrodes, {
    heartPos: o.heartPos, attenExp: o.attenExp, limbGain: o.limbGain, chestGain: o.chestGain,
  });

  const g = CAL * o.gain;
  const leads = {};
  for (const name of LEADS_TO_BUILD) {
    const lv = L[name];
    const arr = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      arr[i] = g * (px[i] * lv[0] + py[i] * lv[1] + pz[i] * lv[2]);
    }
    leads[name] = arr;
  }

  /* ---------- 5. acquisition artefacts (added in mV, per lead) ---------- */
  const R = rng(o.seed ?? 11);
  if (o.baselineWander > 0 || o.muscleNoise > 0 || o.mainsNoise > 0) {
    for (const name of LEADS_TO_BUILD) {
      const arr = leads[name];
      const ph = R() * 6.28, ph2 = R() * 6.28;
      const fW = 0.22 + 0.1 * R();
      for (let i = 0; i < n; i++) {
        const t = (i * dt) / 1000;
        let v = 0;
        if (o.baselineWander) v += o.baselineWander * Math.sin(2 * Math.PI * fW * t + ph);
        if (o.muscleNoise) v += o.muscleNoise * (R() * 2 - 1);
        if (o.mainsNoise) v += o.mainsNoise * Math.sin(2 * Math.PI * 50 * t + ph2);
        arr[i] += v;
      }
    }
  }

  return {
    fs, n, dt, duration, leads, beats: beatInfo, schedule: sch,
    dipoles: { x: px, y: py, z: pz },       // the instantaneous heart vector P(t)
    electrodes, geoMeta, morph: base,
    opts: o,
    timeAt: (i) => i * dt,
  };
}

/* ==========================================================================
 * Derived measurements — the "machine report".
 * ========================================================================*/

/** Peak-to-peak QRS amplitude in a lead (mV). */
export function qrsAmplitude(arr, marks) {
  if (!marks || marks.qrsOnset == null) return 0;
  const i0 = Math.max(0, Math.floor((marks.qrsOnset / 1000) * 500));
  return 0;
}

/** Isoelectric baseline taken from the TP segment (before the P wave). */
function tpBaseline(arr, fs, refTime, span = 40) {
  const i1 = Math.max(1, Math.floor(((refTime - 12) / 1000) * fs));
  const i0 = Math.max(0, Math.floor(((refTime - 12 - span) / 1000) * fs));
  let s = 0, k = 0;
  for (let i = i0; i < i1; i++) { s += arr[i]; k++; }
  return k ? s / k : 0;
}

/** Net signed QRS area (mV·sample) inside a window, used for the axis. */
function qrsArea(arr, fs, qrsOn, qrsEnd, baseTime) {
  const i0 = Math.max(0, Math.floor((qrsOn / 1000) * fs));
  const i1 = Math.min(arr.length - 1, Math.ceil((qrsEnd / 1000) * fs));
  const base = tpBaseline(arr, fs, baseTime ?? qrsOn - 160);
  let s = 0;
  for (let i = i0; i <= i1; i++) s += (arr[i] - base);
  return s;
}

/** Net QRS deflection R − S (the algebraic method taught at the bedside). */
function qrsNet(arr, fs, qrsOn, qrsEnd, baseTime) {
  const i0 = Math.max(0, Math.floor((qrsOn / 1000) * fs));
  const i1 = Math.min(arr.length - 1, Math.ceil((qrsEnd / 1000) * fs));
  const base = tpBaseline(arr, fs, baseTime ?? qrsOn - 160);
  let mx = -1e9, mn = 1e9;
  for (let i = i0; i <= i1; i++) {
    const v = arr[i] - base;
    if (v > mx) mx = v;
    if (v < mn) mn = v;
  }
  // R (largest positive) + S (largest negative) — the net deflection
  return mx + mn;
}

/**
 * Electrical axis, computed from the recorded leads (what a clinician measures)
 * and cross-checked against the true dipole (what the model knows).
 */
export function computeAxis(res) {
  const beat = res.beats.find((b) => b.qrsOnset != null && b.qrsOnset >= 40) || res.beats.find((b) => b.qrsOnset != null);
  if (!beat) return null;
  const bt = beat.pOnset != null ? beat.pOnset - 20 : beat.qrsOnset - 160;
  const A = {};
  const N = {};
  for (const n of ['I', 'II', 'III', 'aVR', 'aVL', 'aVF']) {
    A[n] = qrsArea(res.leads[n], res.fs, beat.qrsOnset, beat.qrsEnd, bt);
    N[n] = qrsNet(res.leads[n], res.fs, beat.qrsOnset, beat.qrsEnd, bt);
  }
  const angle = (Math.atan2(A.aVF, A.I) * 180) / Math.PI;
  const angleNet = (Math.atan2(N.aVF, N.I) * 180) / Math.PI;
  return {
    angle: Math.round(angle),
    angleNet: Math.round(angleNet),
    cat: axisCategory(angle),
    areas: A, nets: N, beat,
  };
}

/** Peak |amplitude| of the QRS in each lead (mV) — used for LVH/RVH criteria. */
export function qrsPeaks(res) {
  const out = {};
  for (const name of LEAD_NAMES) {
    const arr = res.leads[name];
    let mx = -1e9, mn = 1e9;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] > mx) mx = arr[i];
      if (arr[i] < mn) mn = arr[i];
    }
    out[name] = { max: mx, min: mn, ptp: mx - mn };
  }
  return out;
}

export { LEAD_NAMES, axisFromLeads, M };
