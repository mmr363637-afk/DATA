/* ============================================================================
 * core/bloom.js — نقشهٔ بلوم (Bloom's Taxonomy mapping).
 *
 * هر عنصر آموزشی را در یک طبقهٔ شناختی (Remember → Create) قرار می‌دهد
 * و برای هر کیس/الگو/تمرین، جدول درجهٔ هدف و رسیدن به آن را ارائه می‌دهد.
 * ==========================================================================*/

export const BLOOM_LEVELS = [
  { id: 1, fa: 'به یاد آوردن', en: 'Remember', desc: 'يادگیری واقعيات و مفاهيمِ پایه' },
  { id: 2, fa: 'فهیدن', en: 'Understand', desc: 'تفسیر و خلاصه‌سازی' },
  { id: 3, fa: 'اجرا کردن', en: 'Apply', desc: 'استفاده در بافت بالینی' },
  { id: 4, fa: 'تحليل کردن', en: 'Analyze', desc: 'تفكيك وبرابری اطلاعات' },
  { id: 5, fa: 'بررسی کردن', en: 'Evaluate', desc: 'قضاوت و تاييد' },
  { id: 6, fa: 'ساختن', en: 'Create', desc: 'طرحی جديد و ادغام' },
];

/* برچسب دهی هر عنصر آموزشی به طبقهٔ بلوم */
export const BLOOM_MAP = {
  anatomy: 2,
  physiology: 2,
  conduction: 2,
  leads: 3,
  lab: 3,
  monitor: 3,
  library: 1,
  compare: 4,
  cases: 4,
  workup: 5,
  patient: 5,
  quiz: 2,
  drills: 3,
  review: 3,
  auscultation: 3,
  exam: 6,
};

/* Returns label for a view id */
export function bloomLabel(viewId) {
  const lvl = BLOOM_MAP[viewId];
  if (!lvl) return null;
  return BLOOM_LEVELS[lvl - 1];
}

/* Returns progress: which levels have been touched */
export function bloomProgress(visited) {
  const touched = new Set();
  for (const [k, v] of Object.entries(visited || {})) {
    if (v && BLOOM_MAP[k]) touched.add(BLOOM_MAP[k]);
  }
  return {
    touched: [...touched].sort((a, b) => a - b),
    total: BLOOM_LEVELS.length,
    pct: BLOOM_LEVELS.length ? Math.round((touched.size / BLOOM_LEVELS.length) * 100) : 0,
    levels: BLOOM_LEVELS.map((l) => ({ ...l, reached: touched.has(l.id) })),
  };
}
