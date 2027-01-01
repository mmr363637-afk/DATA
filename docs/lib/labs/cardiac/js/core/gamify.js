/* ============================================================================
 * core/gamify.js — گیمیفیکیشن آموزشی: badgeها، streakها، progression.
 *
 * سیستم امتیاز و نشانه‌های آموزشی: هر فعالیت در اپ، پیشرفت را ثبت می‌کند.
 * badgeها بر اساس حجم فعالیت و تسلط داده می‌شود.
 * ==========================================================================*/

const BADGES = [
  { id: 'first_step', fa: 'گام اول', desc: 'یک بخش را باز کنید', check: (s) => s.visited > 0 },
  { id: 'anatomist', fa: 'آناتومیسته', desc: 'آناتومی قلب را مرور کنید', check: (s) => s.visits.anatomy >= 3 },
  { id: 'pattern_hunter', fa: 'یافتن‌کننده الگو', desc: '۲۰ الگو را مرور کنید', check: (s) => s.patternsSeen >= 20 },
  { id: 'case_solver', fa: 'روش‌شناس کیس', desc: '۱۰ کیس را تفسیر کنید', check: (s) => s.casesSolved >= 10 },
  { id: 'crisis_master', fa: 'استاد بحران', desc: '۵ کیس اورژانسی با تایمر تمام کنید', check: (s) => s.emergenciesSolved >= 5 },
  { id: 'srs_warrior', fa: 'جنگجوی تکرار', desc: '۵۰ کارت مرور انجام دهید', check: (s) => s.reviewCards >= 50 },
  { id: 'interpreter', fa: 'تفسیرگر', desc: '۱۰ تفسیر آزاد انجام دهید', check: (s) => s.interpretDone >= 10 },
  { id: 'quiz_master', fa: 'استاد آزمون', desc: 'آزمون با درصد ۸۵+ نتیجه دهید', check: (s) => s.bestQuiz >= 85 },
  { id: 'patient_care', fa: 'مراقب بیمار', desc: '۱۰ اقدام در بیمار مجازی انجام دهید', check: (s) => s.patientActions >= 10 },
  { id: 'master', fa: 'استاد کامل', desc: 'تمام badgeهای دیگر را بگیرید', check: (s) => s.badges >= 8 },
];

const KEY = 'heartecg.gamify';

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      badges: v.badges || [],
      points: v.points || 0,
      visits: v.visits || {},
      patternsSeen: v.patternsSeen || 0,
      casesSolved: v.casesSolved || 0,
      emergenciesSolved: v.emergenciesSolved || 0,
      reviewCards: v.reviewCards || 0,
      interpretDone: v.interpretDone || 0,
      bestQuiz: v.bestQuiz || 0,
      patientActions: v.patientActions || 0,
      streak: v.streak || 0,
      lastDay: v.lastDay || null,
      daily: v.daily || 0,
    };
  } catch { return { badges: [], points: 0, visits: {}, patternsSeen: 0, casesSolved: 0, emergenciesSolved: 0, reviewCards: 0, interpretDone: 0, bestQuiz: 0, patientActions: 0, streak: 0, lastDay: null, daily: 0 }; }
}

function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

export const Gamify = {
  load: load,
  save: save,

  recordVisit(viewId) {
    const s = this.load();
    s.visits[viewId] = (s.visits[viewId] || 0) + 1;
    s.visited = Object.keys(s.visits).length;
    // Streak
    const today = todayStr();
    if (s.lastDay !== today) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yStr = yesterday.getFullYear() + '-' + (yesterday.getMonth() + 1) + '-' + yesterday.getDate();
      s.streak = s.lastDay === yStr ? s.streak + 1 : 1;
      s.lastDay = today;
    }
    s.daily += 1;
    s.points += 5;
    this._checkBadges(s);
    save(s);
  },

  addPoints(n, reason) {
    const s = this.load();
    s.points += n;
    if (reason === 'case') s.casesSolved++;
    if (reason === 'emergency') s.emergenciesSolved++;
    if (reason === 'review') s.reviewCards++;
    if (reason === 'interpret') s.interpretDone++;
    if (reason === 'quiz_score') s.bestQuiz = Math.max(s.bestQuiz, n);
    if (reason === 'patient') s.patientActions++;
    this._checkBadges(s);
    save(s);
  },

  _checkBadges(s) {
    const newBadges = [];
    for (const b of BADGES) {
      if (!s.badges.includes(b.id) && b.check(s)) {
        s.badges.push(b.id);
        newBadges.push(b);
      }
    }
    s.badges = s.badges;
    s.badgesCount = s.badges.length;
    return newBadges;
  },

  getBadges() {
    const s = this.load();
    return BADGES.map((b) => ({ ...b, earned: s.badges.includes(b.id) }));
  },

  getStats() {
    const s = this.load();
    return {
      points: s.points,
      badges: s.badges.length,
      totalBadges: BADGES.length,
      streak: s.streak,
      daily: s.daily,
      visited: Object.keys(s.visits).length,
      casesSolved: s.casesSolved,
      reviewCards: s.reviewCards,
      interpretDone: s.interpretDone,
      bestQuiz: s.bestQuiz,
    };
  },
};
