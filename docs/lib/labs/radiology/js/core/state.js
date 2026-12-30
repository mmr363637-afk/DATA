// RadioLab Studio — Persistent State, Leitner SRS & Planner Sync

const STORAGE_KEY = 'radiolab.v1';

// Leitner box intervals in hours: Box 1 (4h), Box 2 (24h), Box 3 (72h), Box 4 (168h), Box 5 (336h)
const SRS_HOURS = [0, 4, 24, 72, 168, 336];

const DEFAULT_STATE = {
  theme: 'dark',
  mode: 'learning', // 'learning' | 'exam'
  route: 'home',
  solvedCases: {},   // { [id]: { correct: boolean, chosen: number, attempts: number, ts: number } }
  srs: {},           // { [id]: { box: number, nextDue: number } }
  mistakes: [],      // string[]
  bookmarks: [],     // string[]
  visitedPins: [],   // string[]
  examHistory: [],   // { ts, total, score, seconds, filter }
  studySeconds: 0,
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_STATE,
      ...parsed,
      solvedCases: parsed.solvedCases || {},
      srs: parsed.srs || {},
      mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      visitedPins: Array.isArray(parsed.visitedPins) ? parsed.visitedPins : [],
      examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory : [],
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export const store = {
  state: loadState(),
  listeners: new Set(),

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch { /* quota safe */ }
    this.notify();
    this.postProgressToPlanner();
  },

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },

  notify() {
    for (const fn of this.listeners) {
      try { fn(this.state); } catch (e) { console.error(e); }
    }
  },

  setTheme(theme) {
    this.state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', this.state.theme);
    this.save();
  },

  setMode(mode) {
    this.state.mode = mode === 'exam' ? 'exam' : 'learning';
    document.body.setAttribute('data-mode', this.state.mode);
    this.save();
  },

  recordCaseAttempt(caseId, chosenIdx, correctIdx) {
    const prev = this.state.solvedCases[caseId] || { attempts: 0 };
    const isCorrect = chosenIdx === correctIdx;
    const now = Date.now();
    this.state.solvedCases[caseId] = {
      correct: isCorrect,
      chosen: chosenIdx,
      attempts: (prev.attempts || 0) + 1,
      ts: now,
    };
    const prevBox = this.state.srs[caseId]?.box || 1;
    const nextBox = isCorrect ? Math.min(5, prevBox + 1) : 1;
    this.state.srs[caseId] = {
      box: nextBox,
      nextDue: now + SRS_HOURS[nextBox] * 3600 * 1000,
    };
    if (isCorrect) {
      this.state.mistakes = this.state.mistakes.filter((id) => id !== caseId);
    } else if (!this.state.mistakes.includes(caseId)) {
      this.state.mistakes.push(caseId);
    }
    this.save();
  },

  isSrsDue(caseId) {
    const entry = this.state.srs[caseId];
    if (!entry) return false;
    return Date.now() >= entry.nextDue;
  },

  getDueSrsCount(cases) {
    const now = Date.now();
    return (cases || []).filter((c) => {
      const e = this.state.srs[c.id];
      return e && now >= e.nextDue;
    }).length;
  },

  toggleBookmark(id) {
    const idx = this.state.bookmarks.indexOf(id);
    if (idx >= 0) this.state.bookmarks.splice(idx, 1);
    else this.state.bookmarks.push(id);
    this.save();
  },

  markPinVisited(pinKey) {
    if (!this.state.visitedPins.includes(pinKey)) {
      this.state.visitedPins.push(pinKey);
      this.save();
    }
  },

  addExamResult(entry) {
    this.state.examHistory.unshift({ ...entry, ts: Date.now() });
    if (this.state.examHistory.length > 30) this.state.examHistory.length = 30;
    this.save();
  },

  getStats() {
    const solved = Object.values(this.state.solvedCases);
    const totalAttempted = solved.length;
    const totalCorrect = solved.filter((x) => x.correct).length;
    const accuracy = totalAttempted ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
    return {
      totalAttempted,
      totalCorrect,
      accuracy,
      mistakesCount: this.state.mistakes.length,
      bookmarksCount: this.state.bookmarks.length,
      pinsVisited: this.state.visitedPins.length,
      studyMinutes: Math.round(this.state.studySeconds / 60),
    };
  },

  postProgressToPlanner() {
    try {
      if (window.parent && window.parent !== window) {
        const stats = this.getStats();
        window.parent.postMessage({
          type: 'radiolab:progress',
          lab: 'radiology',
          stats,
        }, '*');
      }
    } catch { /* ignore */ }
  },
};

export function initStudyTimer() {
  document.documentElement.setAttribute('data-theme', store.state.theme);
  document.body.setAttribute('data-mode', store.state.mode);
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      store.state.studySeconds += 5;
      if (store.state.studySeconds % 30 === 0) store.save();
    }
  }, 5000);
}
