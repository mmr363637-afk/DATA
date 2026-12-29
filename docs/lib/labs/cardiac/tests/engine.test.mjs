/* Numerical + ASCII validation of the cardiac engine (run: node tests/engine.test.mjs) */
import { renderECG, computeAxis, qrsPeaks } from '../js/core/engine.js';
import { morph } from '../js/core/morphology.js';
import { defaultElectrodes, LEAD_NAMES } from '../js/core/geometry.js';

const ok = [], bad = [];
const chk = (name, cond, info = '') => (cond ? ok : bad).push(`${cond ? '✔' : '✘'} ${name}${info ? ' — ' + info : ''}`);

function stats(arr) {
  let mx = -9, mn = 9, imx = 0, imn = 0;
  for (let i = 0; i < arr.length; i++) { if (arr[i] > mx) { mx = arr[i]; imx = i; } if (arr[i] < mn) { mn = arr[i]; imn = i; } }
  return { mx, mn, imx, imn, ptp: mx - mn };
}

function ascii(arr, { w = 110, h = 15, from = 0, to = null } = {}) {
  const A = to ? arr.slice(from, to) : arr;
  const step = A.length / w;
  const rows = Array.from({ length: h }, () => Array(w).fill(' '));
  const s = stats(A);
  const mid = h - 1 - Math.round(((0 - s.mn) / (s.ptp || 1)) * (h - 1));
  for (let x = 0; x < w; x++) rows[mid][x] = '·';
  for (let x = 0; x < w; x++) {
    const v = A[Math.floor(x * step)];
    const y = h - 1 - Math.round(((v - s.mn) / (s.ptp || 1)) * (h - 1));
    rows[Math.max(0, Math.min(h - 1, y))][x] = '█';
  }
  return rows.map((r) => r.join('')).join('\n') + `\n range ${s.mn.toFixed(2)} … ${s.mx.toFixed(2)} mV`;
}

const base = { duration: 4000, sampleRate: 500, baselineWander: 0, muscleNoise: 0, seed: 3 };

/* ---------------- 1. normal sinus ---------------- */
const normal = renderECG({ ...base, rhythm: 'sinus', rate: 60, morph: morph({}) });
console.log('=== NORMAL SINUS (HR 60) ===');
console.log(ascii(normal.leads.II, { w: 110, h: 13, from: 900, to: 2200 }));
const pk = qrsPeaks(normal);
console.log('lead II  ptp', pk.II.ptp.toFixed(2), '| V5 ptp', pk.V5.ptp.toFixed(2), '| V1 ptp', pk.V1.ptp.toFixed(2));
const ax = computeAxis(normal);
console.log('axis from leads:', ax.angle, ax.cat.code, '| set axis 60');

chk('lead II R wave 0.8–1.8 mV', pk.II.max > 0.8 && pk.II.max < 1.9, pk.II.max.toFixed(2));
chk('lead aVR predominantly negative (small r allowed ≤0.25)', pk.aVR.max < 0.25 && pk.aVR.min < -0.6, `${pk.aVR.max.toFixed(2)}/${pk.aVR.min.toFixed(2)}`);
chk('V5 R > V1 R', pk.V5.max > pk.V1.max * 2, `${pk.V5.max.toFixed(2)} vs ${pk.V1.max.toFixed(2)}`);
chk('V1 S deep (>0.5 mV)', pk.V1.min < -0.5, pk.V1.min.toFixed(2));
chk('axis ≈ 60° (±12)', Math.abs(ax.angle - 60) <= 12, String(ax.angle));
chk('all 12 leads present', LEAD_NAMES.every((n) => normal.leads[n]), '');

/* ---------------- 2. axis dependence ---------------- */
const left = renderECG({ ...base, morph: morph({ axis: -45 }) });
const leftAxis = computeAxis(left);
chk('axis −45°: aVF net negative', qrsPeaks(left).aVF.max < 0.3 && qrsPeaks(left).aVF.min < -0.2, `aVF max ${qrsPeaks(left).aVF.max.toFixed(2)}`);
chk('axis −45° reproduced', Math.abs(leftAxis.angle + 45) <= 12, String(leftAxis.angle));

/* ---------------- 3. electrode swap RA/LA ---------------- */
const swapEl = defaultElectrodes();
const t = swapEl.RA.pos; swapEl.RA.pos = swapEl.LA.pos; swapEl.LA.pos = t;
const swapped = renderECG({ ...base, electrodes: swapEl });
const sp = qrsPeaks(swapped);
chk('RA/LA reversal inverts lead I', sp.I.min < -0.5 && pk.I.max > 0.2, `I: ${sp.I.max.toFixed(2)}/${sp.I.min.toFixed(2)}`);
chk('RA/LA reversal swaps aVR and aVL',
  Math.abs(sp.aVR.min - pk.aVL.min) < 0.25 && Math.abs(sp.aVL.max - pk.aVR.max) < 0.3,
  `aVRmin ${sp.aVR.min.toFixed(2)} vs aVLmin(normal) ${pk.aVL.min.toFixed(2)}`);

/* ---------------- 4. bundle branch block ---------------- */
const lbbb = renderECG({ ...base, morph: morph({ qrs: 150, lvDelay: 55, axis: -20, tInvert: 1, sepAmp: 0.6 }) });
const lp = qrsPeaks(lbbb);
chk('LBBB: V1 mostly negative (QS)', lp.V1.max < 0.35, `V1 max ${lp.V1.max.toFixed(2)}`);
chk('LBBB: V6 broad positive', lp.V6.max > 0.8, `V6 max ${lp.V6.max.toFixed(2)}`);

/* ---------------- 5. anterior STEMI ---------------- */
const stemi = renderECG({ ...base, morph: morph({ stAmp: 0.45, stRegion: 'anterior' }) });
function segValue(res, lead, ms) {
  const i = Math.round((ms / 1000) * res.fs);
  return res.leads[lead][i];
}
const b = stemi.beats.find((x) => x.qrsOnset > 200);
const stTime = b.qrsEnd + 40;
chk('anterior STEMI: V2 ST elevation', segValue(stemi, 'V2', stTime) > 0.15, segValue(stemi, 'V2', stTime).toFixed(2) + ' mV');
chk('anterior STEMI: reciprocal III depression', segValue(stemi, 'III', stTime) < -0.02, segValue(stemi, 'III', stTime).toFixed(2) + ' mV');

/* ---------------- 6. rate dependence ---------------- */
const fast = renderECG({ ...base, rate: 130 });
chk('tachycardia shortens RR', fast.beats.filter((x) => x.qrsOnset > 0).length >= 8, `${fast.beats.length} beats/4 s`);

/* ---------------- 7. AF ---------------- */
const af = renderECG({ ...base, rhythm: 'af' });
chk('AF: no P waves', af.beats.every((x) => x.pOnset == null));
const rrs = af.beats.map((x) => x.qrsOnset).filter((v) => v != null).slice(2);
const diffs = rrs.slice(1).map((v, i) => v - rrs[i]);
const spread = Math.max(...diffs) - Math.min(...diffs);
chk('AF: irregularly irregular', spread > 120, `RR spread ${spread.toFixed(0)} ms`);

/* ---------------- 8. rhythm catalogue renders ---------------- */
import { RHYTHMS } from '../js/core/rhythms.js';
let failed = [];
for (const id of Object.keys(RHYTHMS)) {
  try {
    const r = renderECG({ ...base, rhythm: id, duration: 6000 });
    if (!LEAD_NAMES.every((n) => Number.isFinite(r.leads[n][100]))) failed.push(id + ':NaN');
  } catch (e) { failed.push(id + ':' + e.message); }
}
chk('every rhythm renders without error', failed.length === 0, failed.join(', '));

/* ---------------- 9. extended leads (posterior V7–V9 / right V3R–V6R) ---------------- */
const ext = renderECG({ ...base, duration: 6000, extraLeads: true });
chk('extended leads: 19 computed', Object.keys(ext.leads).length === 19, Object.keys(ext.leads).length + '');
chk('extended leads: V7..V9 + V3R..V6R finite',
  ['V7', 'V8', 'V9', 'V3R', 'V4R', 'V5R', 'V6R'].every((n) => ext.leads[n] && Number.isFinite(ext.leads[n][100])));

const stAt = (res, lead, ms) => {
  const i = Math.round((ms / 1000) * res.fs);
  return res.leads[lead][i];
};
/* posterior MI: ST↓ in V1–V3 but ST↑ in V7–V9 */
const pmi = renderECG({ ...base, duration: 6000, extraLeads: true, morph: { stAmp: 0.28, stRegion: 'posterior' } });
const b0 = pmi.beats.find((x) => x.qrsEnd != null && x.qrsEnd > 600);
const tST = b0.qrsEnd + 70;
chk('posterior MI: ST depression in V2', stAt(pmi, 'V2', tST) < -0.1, stAt(pmi, 'V2', tST).toFixed(2));
chk('posterior MI: ST elevation in V8', stAt(pmi, 'V8', tST) > 0.1, stAt(pmi, 'V8', tST).toFixed(2));
/* RV MI: V4R elevation exceeds V6R, reciprocal in I */
const rvmi = renderECG({ ...base, duration: 6000, extraLeads: true, morph: { stAmp: 0.32, stRegion: 'rightInferior' } });
const b1 = rvmi.beats.find((x) => x.qrsEnd != null && x.qrsEnd > 600);
const t1 = b1.qrsEnd + 70;
chk('RV MI: ST↑ V4R > 0.3 mV', stAt(rvmi, 'V4R', t1) > 0.3, stAt(rvmi, 'V4R', t1).toFixed(2));
chk('RV MI: reciprocal ST↓ in lead I', stAt(rvmi, 'I', t1) < 0, stAt(rvmi, 'I', t1).toFixed(2));

/* ---------------- report ---------------- */
console.log('\n=== RESULTS ===');
[...ok, ...bad].forEach((l) => console.log(l));
console.log(`\n${ok.length} passed, ${bad.length} failed`);
process.exit(bad.length ? 1 : 0);
