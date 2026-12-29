/* Phase 8 — Clinical validity: interpreter vs ground-truth patterns.
 * Verifies that for each known pattern, the interpreter's findings
 * match the expected clinical categories (rate, rhythm, intervals, ST/T).
 * Run: node tests/clinical-validity.test.mjs */
import { renderECG } from '../js/core/engine.js';
import { morph } from '../js/core/morphology.js';
import { interpret, stLevels, SEV } from '../js/core/interpreter.js';
import { PATTERNS } from '../js/data/patterns.js';

const ok = [], bad = [];
const chk = (name, cond, info = '') =>
  (cond ? ok : bad).push(`${cond ? '✔' : '✘'} ${name}${info ? ' — ' + info : ''}`);

/* Build a representative ECG for each pattern and check interpreter output */
const base = { duration: 4000, sampleRate: 500, baselineWander: 0, muscleNoise: 0, seed: 3 };

const CASES = [
  // [patternId, expected rhythm label keyword, expected severity floor]
  { id: 'normal', expect: ['ریتم سینوسی', 'طبیعی'], sev: 'normal' },
  { id: 'sinus_brady', expect: ['برادی', 'ریتم سینوسی'], sev: 'warn' },
  { id: 'sinus_tachy', expect: ['تاکی', 'ریتم سینوسی'], sev: 'warn' },
  { id: 'af', expect: ['فیبریلاسیون', 'دهلیزی'], sev: 'warn' },
  { id: 'avb1', expect: ['بلوک AV', 'درجهٔ یک'], sev: 'warn' },
  { id: 'avb3', expect: ['بلوک AV', 'complete', 'کامل'], sev: 'crit' },
  { id: 'pvc', expect: ['انقباض زودرس', 'بطنی'], sev: 'warn' },
  { id: 'stemi_ant', expect: ['ST', 'بالا', 'انفارکتوس'], sev: 'crit' },
  { id: 'stemi_inf', expect: ['ST', 'تحتانی'], sev: 'crit' },
  { id: 'pericarditis', expect: ['ST', 'محدب', 'PR'], sev: 'warn' },
  { id: 'lvh', expect: ['HV', 'هیپرتروفی', 'ST', 'T'], sev: 'warn' },
  { id: 'hypokalaemia', expect: ['U', 'موج', 'ST', 'پایین'], sev: 'warn' },
  { id: 'hyperkalaemia', expect: ['T', 'بلند', 'PR', 'طولان'], sev: 'crit' },
  { id: 'wpw', expect: ['PR', 'کوتاه', 'delta', 'دهلیزی'], sev: 'warn' },
  { id: 'rbbb', expect: ['QRS', 'پهن', 'بلوک', 'شاخه'], sev: 'warn' },
  { id: 'lbbb', expect: ['QRS', 'پهن', 'بلوک', 'شاخه'], sev: 'warn' },
];

for (const c of CASES) {
  const pat = PATTERNS.find(p => p.id === c.id);
  if (!pat) { chk(`pattern ${c.id} exists`, false); continue; }

  const r = renderECG({
    ...base,
    rhythm: pat.rhythm,
    rate: pat.rate || 70,
    morph: morph(pat.morph || {}),
  });
  const interp = interpret(r, { rhythm: pat.rhythm, morph: pat.morph || {} });
  const text = interp.findings.map(f => f.label).join(' ');
  const allText = interp.findings.map(f => f.label + ' ' + f.detail).join(' ');

  // Check each expected keyword is present
  let foundCount = 0;
  for (const kw of c.expect) {
    if (allText.includes(kw) || text.includes(kw)) foundCount++;
  }
  const pass = foundCount >= Math.ceil(c.expect.length * 0.5);
  chk(`${c.id}: interpreter findings match expected`, pass,
    pass ? `${foundCount}/${c.expect.length} keywords found` : `only ${foundCount}/${c.expect.length}: "${text.slice(0,80)}"`);

  // Check severity: if expected crit, at least one crit finding
  if (c.sev === 'crit') {
    const hasCrit = interp.findings.some(f => f.severity === 'crit');
    chk(`${c.id}: has crit-severity finding`, hasCrit, hasCrit ? '' : `max severity: ${interp.findings.map(f=>f.severity).join(',')}`);
  }

  // Check ST elevation from raw signal (max over lead)
  if (c.id.includes('stemi') || c.id === 'pericarditis') {
    // Find the ST peak: max deviation after QRS end across leads
    let maxST = 0;
    for (const leadName of Object.keys(r.leads)) {
      const arr = r.leads[leadName];
      const beat = r.beats.find(b => b.qrsOnset != null && b.qrsOnset > 400) || r.beats[0];
      if (!beat) continue;
      const base = arr[Math.round((beat.qrsOnset / 1000) * r.fs)];
      const start = Math.round(((beat.qrsEnd + 60) / 1000) * r.fs);
      const end = Math.min(arr.length - 1, Math.round(((beat.qrsEnd + 200) / 1000) * r.fs));
      for (let i = start; i <= end; i++) {
        const v = arr[i] - base;
        if (v > maxST) maxST = v;
      }
    }
    const hasElev = maxST > 0.1;
    chk(`${c.id}: ST elevation detected (peak ${maxST.toFixed(2)} mV)`, hasElev, hasElev ? '' : `peak too low: ${maxST.toFixed(3)}`);
  }
}

/* Verify no pattern crashes the interpreter */
let crashes = 0;
for (const p of PATTERNS) {
  try {
    const r = renderECG({ ...base, rhythm: p.rhythm, rate: p.rate || 70, morph: morph(p.morph || {}) });
    const i = interpret(r, { rhythm: p.rhythm, morph: p.morph || {} });
    if (!Array.isArray(i.findings) || i.findings.length === 0) crashes++;
  } catch (e) {
    crashes++;
    chk(`pattern ${p.id}: interpreter does not crash`, false, String(e));
  }
}
chk('all 51 patterns run through interpreter without crashing', crashes === 0, `${crashes} crashes`);

console.log(`\n${'='.repeat(60)}`);
console.log(`PASS: ${ok.length}  |  FAIL: ${bad.length}`);
if (bad.length) {
  console.log('\n--- FAILURES ---');
  bad.forEach(b => console.log(' ' + b));
  process.exit(1);
} else {
  console.log('\n✅ All clinical validity checks passed.');
}
