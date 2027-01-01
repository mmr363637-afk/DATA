/* ============================================================================
 * core/store.js — IndexedDB backing store + backup/restore.
 *
 * محلی و آفلاین: تمام داده‌های کاربر (SRS، پیشرفت کیس، آزمون، etc.) در
 * IndexedDB ذخیره می‌شود و امکان پشتیبان‌گیری (خروجی JSON) و بازیابی (ورودی JSON) دارد.
 * ==========================================================================*/

const DB_NAME = 'heartecg-db';
const DB_VERSION = 1;
const STORE = 'state';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => { resolve(req.result); db.close(); };
    req.onerror = () => { reject(req.error); db.close(); };
  });
}

async function dbSet(key, val) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(val, key);
    tx.oncomplete = () => { resolve(true); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
  });
}

async function dbAll() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => { resolve(req.result || []); db.close(); };
    req.onerror = () => { reject(req.error); db.close(); };
  });
}

/* مدیریت کلی state */
export const Store = {
  async get(key) {
    // First try IndexedDB, fallback to localStorage
    try {
      const v = await dbGet(key);
      if (v !== undefined) return v;
    } catch { /* IDB not available */ }
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
  },

  async set(key, val) {
    try { await dbSet(key, val); } catch { /* IDB not available */ }
    // Always mirror to localStorage for fast access
    try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* ignore */ }
  },

  async all() {
    try {
      const items = await dbAll();
      if (items && items.length) return items;
    } catch { /* IDB not available */ }
    // Collect from localStorage
    const result = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('heartecg.')) {
        try { result.push({ key: k, value: JSON.parse(localStorage.getItem(k)) }); } catch { /* ignore */ }
      }
    }
    return result;
  },

  /* Export all data as JSON string */
  async exportJSON() {
    const items = await this.all();
    return JSON.stringify({
      version: 1,
      exportedAt: Date.now(),
      data: items,
    }, null, 2);
  },

  /* Import data from JSON string */
  async importJSON(jsonStr) {
    try {
      const obj = JSON.parse(jsonStr);
      const items = obj.data || [];
      for (const item of items) {
        if (item.key && item.value !== undefined) {
          await this.set(item.key, item.value);
        }
      }
      return { ok: true, count: items.length };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  },

  /* Clear all data */
  async clear() {
    const keys = ['heartecg.learn', 'heartecg.srs', 'heartecg.caseProgress',
      'heartecg.workup', 'heartecg.drills', 'heartecg.quizHistory',
      'heartecg.exams', 'heartecg.results', 'heartecg.lang'];
    for (const k of keys) {
      try { await dbSet(k, null); } catch { /* ignore */ }
      try { localStorage.removeItem(k); } catch { /* ignore */ }
    }
  },
};
