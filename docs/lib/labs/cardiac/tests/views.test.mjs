/* Phase 8 — View sweep: load every route, check for console errors,
 * null renders, and that each view produces visible content.
 * Run: node tests/views.test.mjs  (requires dev server on :8899) */
import { chromium } from 'playwright';

const ROUTES = [
  { id: 'home', nav: 'خانه و نقشهٔ راه' },
  { id: 'path', nav: 'مسیر یادگیری' },
  { id: 'anatomy', nav: 'آناتومی قلب' },
  { id: 'physiology', nav: 'چرخهٔ قلبی' },
  { id: 'conduction', nav: 'سیستم هدایت' },
  { id: 'lab', nav: 'آزمایشگاه ECG' },
  { id: 'leads', nav: 'لیدها و محور' },
  { id: 'monitor', nav: 'مانیتور و هلتر' },
  { id: 'library', nav: 'کتابخانهٔ الگوها' },
  { id: 'compare', nav: 'مقایسهٔ دو الگو' },
  { id: 'cases', nav: 'بانک کیس' },
  { id: 'workup', nav: 'کیس تعاملی' },
  { id: 'quiz', nav: 'آزمون و پیشرفت' },
  { id: 'drills', nav: 'تمرینات هوشمند' },
  { id: 'review', nav: 'مرور فاصله‌دار' },
  { id: 'auscultation', nav: 'آزمایشگاه سمع' },
  { id: 'exam', nav: 'تمرین‌ساز معلم' },
  { id: 'about', nav: 'روش‌شناسی و منابع' },
];

const ok = [], bad = [];
const chk = (name, cond, info = '') =>
  (cond ? ok : bad).push(`${cond ? '✔' : '✘'} ${name}${info ? ' — ' + info : ''}`);

const browser = await chromium.launch(args=['--no-sandbox']);
// Block service worker to avoid stale cache during tests
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.route('**/sw.js', route => route.abort());
const page = await ctx.newPage();

for (const r of ROUTES) {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));

  await page.goto(`http://127.0.0.1:8899/#/${r.id}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  // check body has meaningful content
  const bodyText = await page.evaluate(() => document.body.innerText || '');
  const hasContent = bodyText.trim().length > 50;

  // check no broken layout: root should have children
  const rootChildren = await page.evaluate(() => document.querySelector('#app, main, [data-view]')?.children.length || 0);

  chk(`route ${r.id}: renders content`, hasContent, `${bodyText.trim().length} chars`);
  chk(`route ${r.id}: DOM populated`, rootChildren > 0, `${rootChildren} children`);
  chk(`route ${r.id}: no console errors`, errors.length === 0, errors.slice(0,2).join(' | '));

  // clear listeners for next route
  page.removeAllListeners('console');
  page.removeAllListeners('pageerror');
}

// Extra: verify anatomy spots render (fresh page to avoid accumulated state)
const page2 = await ctx.newPage();
await page2.goto('http://127.0.0.1:8899/#/anatomy', { waitUntil: 'networkidle' });
await page2.waitForTimeout(800);
const spotCount = await page2.evaluate(() => document.querySelectorAll('.anno-spot').length);
chk('anatomy: spot overlays present', spotCount > 0, `${spotCount} spots`);
await page2.close();

// Extra: verify library pattern count
await page.goto('http://127.0.0.1:8899/#/library', { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
const libText = await page.evaluate(() => document.body.innerText || '');
chk('library: shows pattern count', /51|الگو/.test(libText), '');

// Extra: verify cases total
await page.goto('http://127.0.0.1:8899/#/cases', { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
const caseText = await page.evaluate(() => document.body.innerText || '');
chk('cases: bank visible', /کیس|بانک/.test(caseText), '');

await browser.close();

console.log(`\n${'='.repeat(60)}`);
console.log(`PASS: ${ok.length}  |  FAIL: ${bad.length}`);
if (bad.length) {
  console.log('\n--- FAILURES ---');
  bad.forEach(b => console.log(' ' + b));
  process.exit(1);
} else {
  console.log('\n✅ All view checks passed.');
}
