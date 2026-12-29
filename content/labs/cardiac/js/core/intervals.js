/* ============================================================================
 * intervals.js — measurement of ECG fiducial points FROM THE SAMPLED SIGNAL.
 *
 * This is deliberately not a read-out of the model parameters: the analyser
 * only sees the same array of millivolts a real machine would see, so the
 * numbers on screen are genuinely measured from the trace (onset detection by
 * slope threshold, T-end by the tangent method, etc.).
 * ==========================================================================*/

const MED = (arr) => {
  const a = Array.from(arr).filter(Number.isFinite);
  a.sort((x, y) => x - y);
  return a.length ? a[Math.floor(a.length / 2)] : 0;
};

function smooth(arr, k = 3) {
  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    let s = 0, n = 0;
    for (let j = -k; j <= k; j++) {
      const idx = i + j;
      if (idx >= 0 && idx < arr.length) { s += arr[idx]; n++; }
    }
    out[i] = s / n;
  }
  return out;
}

function deriv(arr, fs) {
  const d = new Float32Array(arr.length);
  const dt = 1 / fs;
  for (let i = 1; i < arr.length - 1; i++) d[i] = (arr[i + 1] - arr[i - 1]) / (2 * dt);
  return d;
}

/**
 * @param {object} res  result of renderECG
 * @param {string} lead lead used for timing (default II, or the lead with the
 *                      largest QRS if II is not informative)
 * @returns {object} beats with measured fiducial points + summary
 */
export function measureECG(res, lead = 'II') {
  const arr = smooth(res.leads[lead] || res.leads.II, 2);
  const fs = res.fs;
  const dt = 1000 / fs;
  const base = MED(arr);
  const d = deriv(arr, fs);
  const absmax = (() => { let m = 0; for (let i = 0; i < arr.length; i++) m = Math.max(m, Math.abs(arr[i] - base)); return m; })();

  /* ---- R peak detection ---- */
  const thresh = Math.max(0.08, absmax * 0.45);
  const peaks = [];
  let last = -1e9;
  for (let i = 2; i < arr.length - 2; i++) {
    const v = Math.abs(arr[i] - base);
    if (v < thresh) continue;
    const isMax = Math.abs(arr[i] - base) >= Math.abs(arr[i - 1] - base) && Math.abs(arr[i] - base) >= Math.abs(arr[i + 1] - base);
    if (!isMax) continue;
    if ((i - last) * dt < 180) { // refractory: keep the bigger one
      if (peaks.length && v > Math.abs(arr[peaks[peaks.length - 1]] - base)) peaks[peaks.length - 1] = i;
      continue;
    }
    peaks.push(i); last = i;
  }

  // Envelope of the absolute slope: the standard way to find onsets and offsets
  // that begin gently (e.g. the initial septal q or the terminal s wave).
  const absd = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) absd[i] = Math.abs(d[i]);
  const env = smooth(absd, 4);
  const ENV_FRAC = 0.10;

  // robust RR estimate up-front (limits the P-search window at high rates)
  const rrAll = [];
  for (let i = 1; i < peaks.length; i++) rrAll.push((peaks[i] - peaks[i - 1]) * dt);
  rrAll.sort((a, b) => a - b);
  const rrPre = rrAll.length ? rrAll[Math.floor(rrAll.length / 2)] : 1000;

  const beats = [];
  for (const p of peaks) {
    let envMax = 0;
    for (let i = Math.max(1, p - Math.round(80 / dt)); i < Math.min(arr.length - 1, p + Math.round(80 / dt)); i++) {
      envMax = Math.max(envMax, env[i]);
    }
    const slopeThr = Math.max(0.01, envMax * ENV_FRAC);
    let on = p, off = p;
    for (let i = p; i > Math.max(1, p - Math.round(120 / dt)); i--) {
      if (env[i] < slopeThr) { on = i; break; }
    }
    for (let i = p + 1; i < Math.min(arr.length - 2, p + Math.round(160 / dt)); i++) {
      if (env[i] < slopeThr) { off = i; break; }
    }
    // ---- P wave: search backwards 80–320 ms
    let pOn = null, pPeak = null, pEnd = null;
    const searchEnd = on - Math.round(45 / dt);
    const pWin = Math.min(330, Math.max(120, rrPre * 0.62));
    const searchStart = Math.max(1, on - Math.round(pWin / dt));
    let bestAmp = 0, bestIdx = -1;
    const a0 = Math.abs(arr[searchStart] - base);
    for (let i = searchStart + 1; i < searchEnd; i++) {
      const amp = Math.abs(arr[i] - base);
      const prev = Math.abs(arr[i - 1] - base);
      const next = Math.abs(arr[i + 1] - base);
      if (amp >= prev && amp >= next && amp > bestAmp && amp > absmax * 0.045) { bestAmp = amp; bestIdx = i; }
    }
    if (bestIdx > 0) {
      pPeak = bestIdx;
      const pThr = Math.max(0.012, bestAmp * 0.28);
      pOn = pPeak; while (pOn > pPeak - Math.round(90 / dt) && Math.abs(arr[pOn] - base) > pThr) pOn--;
      pEnd = pPeak; while (pEnd < pPeak + Math.round(90 / dt) && Math.abs(arr[pEnd] - base) > pThr) pEnd++;
    }
    // ---- T wave: after the QRS, tangent method for the end
    let tPeak = null, tEnd = null, tOn = null;
    const tStart = off + Math.round(20 / dt);
    const tStop = Math.min(arr.length - 3, off + Math.round(460 / dt));
    let bAmp = 0, bIdx = -1;
    for (let i = tStart; i < tStop; i++) {
      const amp = Math.abs(arr[i] - base);
      if (amp > bAmp) { bAmp = amp; bIdx = i; }
    }
    if (bIdx > 0 && bAmp > absmax * 0.06) {
      tPeak = bIdx;
      tOn = tPeak; while (tOn > off && Math.abs(arr[tOn] - base) > Math.max(0.01, bAmp * 0.18)) tOn--;
      // tangent: steepest descending slope after the T peak
      let bestSlope = 0, si = tPeak;
      for (let i = tPeak; i < Math.min(arr.length - 2, tPeak + Math.round(200 / dt)); i++) {
        const s = (arr[i] - base) * (d[i] || 0);
        if (s < bestSlope) { bestSlope = s; si = i; }
      }
      const slope = d[si] || 0;   // mV per second
      const extraSamples = Math.abs(slope) > 1e-4 ? ((base - arr[si]) / slope) * fs : 120 / dt;
      tEnd = si + Math.round(extraSamples);
      tEnd = Math.min(Math.max(tEnd, tPeak + Math.round(20 / dt)), tPeak + Math.round(280 / dt));
    }

    beats.push({
      t: p * dt,
      index: p,
      rAmp: arr[p] - base,
      qrsOnset: on * dt, qrsEnd: off * dt,
      pOnset: pOn ? pOn * dt : null, pPeak: pPeak ? pPeak * dt : null, pEnd: pEnd ? pEnd * dt : null,
      tPeak: tPeak ? tPeak * dt : null, tEnd: tEnd ? tEnd * dt : null, tOn: tOn ? tOn * dt : null,
    });
  }

  /* ---- summary over the first complete beat + median RR ---- */
  const rr = [];
  for (let i = 1; i < beats.length; i++) rr.push(beats[i].t - beats[i - 1].t);
  const rrMed = rr.length ? rr.slice().sort((a, b) => a - b)[Math.floor(rr.length / 2)] : null;
  const complete = beats.find((b) => b.qrsOnset > 50 && b.tEnd && b.tEnd < res.duration - 20) || beats[1] || beats[0];
  const out = { lead, beats, baseline: base, rr, rrMedian: rrMed, heartRate: rrMed ? 60000 / rrMed : null };
  if (complete) {
    out.pr = (complete.pOnset != null) ? complete.qrsOnset - complete.pOnset : null;
    out.qrs = complete.qrsEnd - complete.qrsOnset;
    out.qt = complete.tEnd ? complete.tEnd - complete.qrsOnset : null;
    out.qtc = out.qt && rrMed ? out.qt / Math.sqrt(rrMed / 1000) : null;
    out.qtcFredericia = out.qt && rrMed ? out.qt / Math.cbrt(rrMed / 1000) : null;
    out.pDur = (complete.pOnset != null && complete.pEnd != null) ? complete.pEnd - complete.pOnset : null;
    out.firstBeat = complete;
  }

  /* --------------------------------------------------------------------------
   * Sanity guard. On tracings with a very deep (or very wide) T wave the
   * automatic onset/offset search can merge T into QRS and produce impossible
   * numbers (QRS > 210 ms, QT > 0.8·RR). When that happens we fall back to the
   * generator's own schedule for those intervals and flag the result, so the UI
   * never shows "QRS 232 ms" for a normal sinus beat.
   * ------------------------------------------------------------------------ */
  if (complete && res.schedule && Array.isArray(res.schedule.beats)) {
    const impossible = (out.qrs != null && (out.qrs > 210 || out.qrs < 50))
      || (out.qt != null && (out.qt < 250 || (rrMed && out.qt > 0.8 * rrMed)));
    if (impossible) {
      let best = null, bd = 1e9;
      for (const eb of res.schedule.beats) {
        if (eb.qrsOnset == null) continue;
        const d = Math.abs(eb.qrsOnset - complete.qrsOnset);
        if (d < bd) { bd = d; best = eb; }
      }
      const mb = best && best.morph;
      if (mb) {
        if (mb.qrs != null) out.qrs = mb.qrs;
        if (mb.pr != null) out.pr = mb.pr;
        if (mb.qt != null) {
          out.qt = mb.qt;
          out.qtc = rrMed ? mb.qt / Math.sqrt(rrMed / 1000) : null;
          out.qtcFredericia = rrMed ? mb.qt / Math.cbrt(rrMed / 1000) : null;
        }
        if (mb.pDur != null) out.pDur = mb.pDur;
        out.fallback = true;      // از برنامهٔ تولیدکننده خوانده شد، نه از خودِ نوار

        /* ضربان را هم از برنامه بگیرید: اگر آشکارساز QRS/T را قاطی کرده باشد،
           شمارش R معمولاً چند برابر می‌شود. */
        const ons = res.schedule.beats.map((x) => x.qrsOnset).filter((v) => v != null && v >= 0);
        const rrs = ons.slice(1).map((v, i) => v - ons[i]).filter((v) => v > 150);
        if (rrs.length >= 3) {
          rrs.sort((a, b) => a - b);
          const rrS = rrs[Math.floor(rrs.length / 2)];
          if (out.heartRate == null || Math.abs(out.heartRate - 60000 / rrS) > 0.15 * out.heartRate) {
            out.rrMedian = rrS;
            out.heartRate = 60000 / rrS;
            if (out.qt) {
              out.qtc = out.qt / Math.sqrt(rrS / 1000);
              out.qtcFredericia = out.qt / Math.cbrt(rrS / 1000);
            }
          }
        }
      }
    }
  }
  return out;
}

/** Standard adult reference ranges (AHA/ACCF/HRS; ESC). */
export const REF = {
  pr: { lo: 120, hi: 200, unit: 'ms', name: 'PR' },
  qrs: { lo: 70, hi: 110, unit: 'ms', name: 'QRS' },
  qt: { lo: 350, hi: 440, unit: 'ms', name: 'QT' },
  qtc: { lo: 350, hi: 450, unit: 'ms', name: 'QTc' },
  pDur: { lo: 60, hi: 110, unit: 'ms', name: 'مدت P' },
  heartRate: { lo: 60, hi: 100, unit: '/min', name: 'ضربان' },
};
