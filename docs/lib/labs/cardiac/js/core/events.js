/* ============================================================================
 * core/events.js — سیستم لاگ‌گذاری تعاملات کاربر (Event Logging).
 *
 * هر تعامل کاربر (پاسخ، کلیک hotspot، شروع کیس، etc.) به‌صورت event
 * در یک ring buffer محلی ثبت می‌شود. این داده‌ها می‌توانند برای تحلیل
 * آموزشی و شخصی‌سازی استخراج شوند.
 * ==========================================================================*/

const KEY = 'heartecg.events';
const MAX = 500;  // حداکثر eventها در buffer

export const Events = {
  log(type, data = {}) {
    try {
      const all = this.all();
      all.push({ type, data, at: Date.now() });
      if (all.length > MAX) all.splice(0, all.length - MAX);
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch { /* ignore */ }
  },

  all() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
  },

  clear() {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  },

  /* تجزیه و تحلیل: تعداد پاسخ‌های درست در هر دسته */
  summary() {
    const all = this.all();
    const summary = { total: all.length, byType: {}, correct: 0, incorrect: 0 };
    for (const e of all) {
      summary.byType[e.type] = (summary.byType[e.type] || 0) + 1;
      if (e.data?.correct === true) summary.correct++;
      if (e.data?.correct === false) summary.incorrect++;
    }
    return summary;
  },
};
