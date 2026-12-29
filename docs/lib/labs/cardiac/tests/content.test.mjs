/* Phase 8 — Content validation: cases, emergencies, patterns, drills.
 * Run: node tests/content.test.mjs
 * Verifies: every case has ≥1 question, 4 options, a correct answer,
 * non-empty "why"; no duplicate IDs; every emergency references a valid
 * pattern; every pattern has required engine fields. */
import { PATTERNS, byId } from '../js/data/patterns.js';
import { CASES } from '../js/data/cases.js';
import { EMERGENCIES } from '../js/data/emergencies.js';
import { CASE_BANK } from '../js/data/casebank.js';
import { DRILL_TYPES, buildDrill } from '../js/data/drills.js';
import { WORKUPS } from '../js/data/workup.js';
import { STATIONS } from '../js/data/studio.js';

const ok = [], bad = [];
const chk = (name, cond, info = '') =>
  (cond ? ok : bad).push(`${cond ? '✔' : '✘'} ${name}${info ? ' — ' + info : ''}`);

/* ---------- patterns ---------- */
const REQUIRED_P = ['id', 'fa', 'en', 'cat', 'level', 'rhythm', 'desc', 'features'];
chk(`patterns count = ${PATTERNS.length}`, PATTERNS.length >= 40, `${PATTERNS.length} patterns`);
const pIds = PATTERNS.map(p => p.id);
chk('patterns: no duplicate IDs', pIds.length === new Set(pIds).size, `${pIds.length - new Set(pIds).size} dupes`);
for (const p of PATTERNS) {
  const missing = REQUIRED_P.filter(f => !p[f]);
  chk(`pattern ${p.id}: required fields`, missing.length === 0, missing.length ? missing.join(',') : '');
}
// every pattern's rhythm must be a known engine rhythm
const { RHYTHMS } = await import('../js/core/rhythms.js');
for (const p of PATTERNS) {
  chk(`pattern ${p.id}: valid rhythm`, !!RHYTHMS[p.rhythm], `rhythm=${p.rhythm}`);
}

/* ---------- cases (hand-written) ---------- */
chk(`cases count = ${CASES.length}`, CASES.length === 12);
const cIds = CASES.map(c => c.id);
chk('cases: no duplicate IDs', cIds.length === new Set(cIds).size);
for (const c of CASES) {
  chk(`case ${c.id}: has questions`, Array.isArray(c.questions) && c.questions.length >= 1);
  for (const [qi, q] of (c.questions || []).entries()) {
    const opts = q.options || [];
    chk(`case ${c.id} q${qi + 1}: 4 options`, opts.length === 4, `got ${opts.length}`);
    chk(`case ${c.id} q${qi + 1}: has answer index`, typeof q.answer === 'number');
    chk(`case ${c.id} q${qi + 1}: has why`, !!q.why);
    chk(`case ${c.id} q${qi + 1}: answer in range`, q.answer >= 0 && q.answer < opts.length);
  }
}

/* ---------- emergencies ---------- */
chk(`emergencies count = ${EMERGENCIES.length}`, EMERGENCIES.length >= 10);
const eIds = EMERGENCIES.map(e => e.id);
chk('emergencies: no duplicate IDs', eIds.length === new Set(eIds).size);
for (const e of EMERGENCIES) {
  chk(`emergency ${e.id}: valid pattern`, !!byId(e.pattern), `pattern=${e.pattern}`);
  chk(`emergency ${e.id}: has questions`, Array.isArray(e.questions) && e.questions.length >= 1);
  chk(`emergency ${e.id}: has teaching`, !!e.teaching);
  chk(`emergency ${e.id}: is emergency flag`, e.emergency === true);
  for (const [qi, q] of (e.questions || []).entries()) {
    const opts = q.options || [];
    chk(`emergency ${e.id} q${qi + 1}: 4 options`, opts.length === 4, `got ${opts.length}`);
    chk(`emergency ${e.id} q${qi + 1}: has answer`, typeof q.answer === 'number');
    chk(`emergency ${e.id} q${qi + 1}: has why`, !!q.why);
  }
}

/* ---------- casebank ---------- */
chk(`casebank count = ${CASE_BANK.length}`, CASE_BANK.length === 278);
for (const c of CASE_BANK.slice(0, 50)) {
  chk(`casebank ${c.id}: has title`, !!c.title);
}
// verify a sample of casebank questions
for (const c of CASE_BANK) {
  if (!c.questions) continue;
  for (const [qi, q] of c.questions.entries()) {
    const opts = q.options || [];
    if (opts.length !== 4) {
      chk(`casebank ${c.id} q${qi + 1}: 4 options`, false, `got ${opts.length}`);
      break;
    }
  }
}

/* ---------- drills ---------- */
chk(`drill types = ${DRILL_TYPES.length}`, DRILL_TYPES.length === 4);
for (const dt of DRILL_TYPES) {
  chk(`drill ${dt.id}: has id/fa`, !!dt.id && !!dt.fa);
}
for (const dt of DRILL_TYPES) {
  const d = buildDrill(dt.id);
  chk(`drill ${dt.id}: builds`, !!d);
  if (d && Array.isArray(d.questions)) {
    chk(`drill ${dt.id}: question count`, d.questions.length >= 3, `${d.questions.length} q`);
    for (const [qi, q] of d.questions.entries()) {
      const opts = q.options || q.opts || [];
      chk(`drill ${dt.id} q${qi+1}: 4 options`, opts.length === 4, `got ${opts.length}`);
      chk(`drill ${dt.id} q${qi+1}: has answer`, typeof (q.answer ?? q.correct) === 'number');
    }
  }
}

/* ---------- workups ---------- */
chk(`workups count = ${WORKUPS.length}`, WORKUPS.length >= 3);
for (const w of WORKUPS) {
  chk(`workup ${w.id}: has steps`, Array.isArray(w.steps) && w.steps.length >= 2, `${w.steps.length} steps`);
  for (const [si, st] of w.steps.entries()) {
    chk(`workup ${w.id} step${si+1}: has q/opts`, !!st.q && Array.isArray(st.opts) && st.opts.length >= 2);
    const hasOk = st.opts.some(o => o.ok === true);
    chk(`workup ${w.id} step${si+1}: has correct option`, hasOk);
  }
}

/* ---------- studio ---------- */
chk(`studio stations = ${STATIONS.length}`, STATIONS.length === 8);

/* ---------- totals ---------- */
const total = CASES.length + EMERGENCIES.length + CASE_BANK.length;
chk(`total cases = ${total}`, total >= 300, `${total} total`);

console.log(`\n${'='.repeat(60)}`);
console.log(`PASS: ${ok.length}  |  FAIL: ${bad.length}`);
if (bad.length) {
  console.log('\n--- FAILURES ---');
  bad.forEach(b => console.log(' ' + b));
  process.exit(1);
} else {
  console.log('\n✅ All content checks passed.');
}
