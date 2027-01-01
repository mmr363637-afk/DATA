/* ============================================================================
 * core/srs.js — موتور تکرار با فاصله (Spaced Repetition).
 * الگوریتم BKT (Bayesian Knowledge Tracing) + IRT سبک برای درجهٔ تسلط.
 *
 * هر عنصر آموزشی: { prob, streak, interval, due, lapses }
 *   - prob: احتمال تسلط (۰..۱)
 *   - streak: تعداد پاسخ‌های صحیح پیاپی
 *   - interval: فاصلهٔ روزانهٔ بازبینی بعدی
 *   - due: زمان بازبینی (ms)
 *   - lapses: تعداد لغزش‌ها (پاسخ اشتباه بعد از تسلط)
 *
 * در پاسخ صحیح: prob↑، interval↑، streak++.
 * در پاسخ اشتباه: prob↓، streak=0، interval↓.
 * ==========================================================================*/

const DAY = 86400000;

export function newItem() {
  return { prob: 0.3, streak: 0, interval: 1, due: Date.now() + DAY, lapses: 0 };
}

/* ویرایش وضعیت بعد از پاسخ */
export function updateItem(item, correct, itemDifficulty = 2) {
  const d = Math.max(0.5, Math.min(3, itemDifficulty / 2));
  let { prob, streak, interval, lapses } = item;

  if (correct) {
    /* پنالتی: با هر پاسخ صحیح، prob به ۰٫۹۵ محدود می‌شود */
    const pLearn = 0.2 / d;
    prob = prob + (0.95 - prob) * pLearn;
    streak += 1;
    /* فاصله: دوره‌ای براساس stریک و difficulty */
    if (streak === 1) interval = 1;
    else if (streak === 2) interval = 3;
    else interval = Math.round(interval * (1.6 - 0.1 * d));
    if (interval > 60) interval = 60;
  } else {
    /* پاسخ اشتباه: احتمال کاهش، استریک قطع، فاصلهٔ بازبینی کوتاه می‌شود */
    const pGuess = 0.2 / d;
    prob = prob * (1 - pGuess);
    if (prob < 0.1) prob = 0.1;
    streak = 0;
    interval = Math.max(0.5, Math.round(item.interval / 3));
    lapses += 1;
  }

  return {
    ...item,
    prob,
    streak,
    interval,
    lapses,
    due: Date.now() + interval * DAY,
  };
}

/* برآورد درجهٔ تسلط کل (۰..۱) از یک دسته‌ی عناصر */
export function masteryOf(items) {
  if (!items.length) return 0;
  return items.reduce((a, it) => a + (it.prob || 0.3), 0) / items.length;
}

/* فهرست عناصر نیازمند بازبینی (تا ۱۴ روز آینده) */
export function dueItems(items) {
  const now = Date.now();
  const horizon = now + 14 * DAY;
  return items.filter((it) => (it.due || 0) <= horizon);
}

/* ذخیره و بارگیری */
const KEY = 'heartecg.srs';
export function loadSRS() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}
export function saveSRS(map) {
  try { localStorage.setItem(KEY, JSON.stringify(map)); } catch { /* private mode */ }
}
export function recordSRS(id, correct, difficulty) {
  const all = loadSRS();
  const cur = all[id] || newItem();
  all[id] = updateItem(cur, correct, difficulty);
  saveSRS(all);
  return all[id];
}
export function srsStats() {
  const all = loadSRS();
  const n = Object.keys(all).length;
  if (!n) return { total: 0, due: 0, mastery: 0, mature: 0 };
  const items = Object.values(all);
  const due = dueItems(items).length;
  const mature = items.filter((it) => it.streak >= 3 && it.prob >= 0.7).length;
  return {
    total: n,
    due,
    mastery: masteryOf(items),
    mature,
  };
}
