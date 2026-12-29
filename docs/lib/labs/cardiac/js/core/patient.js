/* ============================================================================
 * core/patient.js — موتور بیمار مجازی (Virtual Patient Engine).
 *
 * بیمار مجازی: وضعیت بالینی پویای مبتنی بر پارامترهای حیاتی،
 * پاسخ به اقدامات، و کم‌تر شدن شدت با مدیریت درمان.
 * ==========================================================================*/

export class VirtualPatient {
  constructor(config) {
    this.id = config.id;
    this.name = config.name;
    this.age = config.age;
    this.sex = config.sex;
    this.chief = config.chief;            // شرح اصلی
    this.history = config.history || [];  // شرح حال
    this.vitals = { ...config.vitals };    // { bp, hr, spo2, temp, rr }
    this.ecgPattern = config.ecgPattern;   // الگوی ECG
    this.dx = config.dx;                   // تشخیص اولیه
    this.meds = [];                        // داروهای تجویزشده
    this.actions = [];                     // اقدامات انجام‌شده
    this.status = 'stable';                // stable | deteriorating | recovering
    this.trend = 0;                        // روند: + بهبود، − وخیم‌سازی
    this.timeline = [];                    // رویدادهای زمانی
    this.startTime = Date.now();
  }

  /* درج کلی و علائم */
  get vitals() { return { ...this._vitals }; }
  set vitals(v) { this._vitals = { ...v }; }

  /* getter برای vitals (از constructor) */
  get bp() { return this._vitals?.bp || '—'; }
  get hr() { return this._vitals?.hr || '—'; }
  get spo2() { return this._vitals?.spo2 || '—'; }
  get temp() { return this._vitals?.temp || '—'; }
  get rr() { return this._vitals?.rr || '—'; }

  /* ثبت دارو */
  giveDrug(name, dose, effect = {}) {
    this.meds.push({ name, dose, at: Date.now() });
    if (effect.hr) this._vitals.hr = Math.max(30, this._vitals.hr + effect.hr);
    if (effect.spo2) this._vitals.spo2 = Math.min(100, this._vitals.spo2 + effect.spo2);
    if (effect.bp) this._vitals.bp = this._adjustBP(effect.bp);
    this.trend += effect.trend || 0;
    this.status = this.trend < -2 ? 'deteriorating' : this.trend > 2 ? 'recovering' : 'stable';
    this.timeline.push({ at: Date.now(), type: 'drug', name, effect });
    return this.getState();
  }

  /* اقدام بالینی */
  performAction(action, params = {}) {
    this.actions.push({ action, params, at: Date.now() });
    if (action === 'oxygen') this._vitals.spo2 = Math.min(100, (parseInt(this._vitals.spo2) || 90) + 8);
    if (action === 'ecg') this.timeline.push({ at: Date.now(), type: 'ecg', pattern: this.ecgPattern });
    if (action === 'iv_access') this.timeline.push({ at: Date.now(), type: 'iv' });
    if (action === 'cpr') { this._vitals.hr = 60; this.trend -= 3; }
    if (action === 'defibrillation') { this.timeline.push({ at: Date.now(), type: 'defib', rhythm: 'converted' }); this._vitals.hr = 75; this.trend += 4; }
    if (action === 'nitroglycerin') this._vitals.bp = this._adjustBP(-15);
    if (action === 'aspirin') this.trend += 1;
    this.status = this.trend < -2 ? 'deteriorating' : this.trend > 2 ? 'recovering' : 'stable';
    return this.getState();
  }

  _adjustBP(delta) {
    const [s, d] = String(this._vitals.bp).split('/').map(Number);
    const nS = Math.max(60, Math.min(220, s + delta));
    const nD = Math.max(30, Math.min(130, d + delta * 0.5));
    return `${nS}/${nD}`;
  }

  /* وضعیت فعلی برای UI */
  getState() {
    return {
      id: this.id,
      name: this.name,
      age: this.age,
      sex: this.sex,
      chief: this.chief,
      history: this.history,
      dx: this.dx,
      vitals: { ...this._vitals },
      meds: this.meds,
      actions: this.actions,
      status: this.status,
      trend: this.trend,
      timeline: this.timeline,
      elapsed: Math.round((Date.now() - this.startTime) / 1000),
    };
  }

  /* شرح حال کامل برای نمایش */
  get fullHistory() {
    return {
      demographics: { age: this.age, sex: this.sex },
      chiefComplaint: this.chief,
      history: this.history,
      currentMeds: this.meds,
      allergies: ['هیچ'],
      social: 'غیرمبتنی به مزمن',
    };
  }
  /* وخیم‌سازی (deterioration) */
  deteriorate(reason) {
    this.trend -= 4;
    this._vitals.hr = Math.min(180, (parseInt(this._vitals.hr) || 100) + 20);
    this._vitals.spo2 = Math.max(70, (parseInt(this._vitals.spo2) || 95) - 8);
    this._vitals.bp = this._adjustBP(-20);
    this.status = 'deteriorating';
    this.timeline.push({ at: Date.now(), type: 'deterioration', reason });
    return this.getState();
  }

  /* عوارض (complications) */
  complication(name) {
    this.timeline.push({ at: Date.now(), type: 'complication', name });
    if (name === 'cardiogenic_shock') {
      this._vitals.bp = '70/40';
      this._vitals.hr = Math.min(160, (parseInt(this._vitals.hr) || 100) + 30);
      this.trend -= 5;
    }
    if (name === 'pulmonary_edema') {
      this._vitals.spo2 = '82%';
      this._vitals.rr = 32;
    }
    if (name === 'arrhythmia') {
      this.ecgPattern = 'vt';
      this._vitals.hr = 160;
      this.trend -= 3;
    }
    return this.getState();
  }

  /* تجویز دارو با شکست درمان */
  checkResponse(drugName) {
    const med = this.meds.find((m) => m.name.includes(drugName));
    if (!med) return { ok: false, msg: 'این دارو تجویز نشده است.' };
    const responsive = Math.random() > 0.3;
    if (responsive) {
      this.trend += 2;
      this.status = this.trend > 2 ? 'recovering' : 'stable';
      this.timeline.push({ at: Date.now(), type: 'response', name: drugName, ok: true });
      return { ok: true, msg: 'بیمار به درمان پاسخ داده - وضعیت رو به بهبود است.' };
    } else {
      this.timeline.push({ at: Date.now(), type: 'response', name: drugName, ok: false });
      return { ok: false, msg: 'بیمار به درمان پاسخ نداده. باید بازنگری درمان و انجام اقدامات بعدی.' };
    }
  }

  /* patient evaluation for clinical reasoning */
  evaluate() {
    return {
      vitals: this.getState().vitals,
      status: this.status,
      trend: this.trend,
      dx: this.dx,
      assessment: this._assess(),
      plan: this._plan(),
    };
  }

  _assess() {
    const hr = parseInt(this._vitals.hr) || 0;
    const bpParts = this._vitals.bp.split('/');
    const sbp = parseInt(bpParts[0]) || 0;
    if (this.status === 'deteriorating') return 'وضعیت حاد، نیاز به اقدام فوری';
    if (sbp < 90) return 'ناپایدار hemodinamic - افت فشار';
    if (hr > 130) return 'تاکی‌کاردی - نیاز به درمان';
    if (hr < 50) return 'برادی‌کاردی - بررسی ن钒د';
    return 'وضعیت ثابت و قابل‌انتظار';
  }

  _plan() {
    const plans = [];
    const hr = parseInt(this._vitals.hr) || 0;
    const bpParts = this._vitals.bp.split('/');
    const sbp = parseInt(bpParts[0]) || 0;
    if (sbp < 90) plans.push('فعال‌سازی مسیر اورژانس');
    if (hr > 130) plans.push('ارزیابی ریتم و درمان وریدی');
    if (hr < 50) plans.push('آسیی فلزی/آدرنالین');
    if (this.status === 'deteriorating') plans.push('تجهیز ICU');
    if (!plans.length) plans.push('تعقیب و معاینه مجدد');
    return plans.join('؛ ');
  }
}
export const VIRTUAL_PATIENTS = [
  {
    id: 'vp1',
    name: 'مردِ ۵۸ ساله',
    age: 58, sex: 'مرد',
    chief: 'درد فشرده قفسهٔ سینه از ۲ ساعت پیش، انتشار به فک پایین.',
    history: ['تروم پرکارتحری دهلیزی (PSVT)', 'دیابت type 2', ' سیگارینه ۱۵ سال'],
    vitals: { bp: '160/95', hr: 105, spo2: '۹۳٪', temp: '۳۶٫۹', rr: 22 },
    ecgPattern: 'stemi_inf',
    dx: 'STEMI تحتانی',
  },
  {
    id: 'vp2',
    name: 'زنِ ۶۴ ساله',
    age: 64, sex: 'زن',
    chief: 'خستگی شدید، تنگی نفس وความรู้สึก پری‌ قلبی از ۱ هفته پیش.',
    history: ['نارسایی قلبی (NYHA III)', 'فیبریلاسیون دهلیزی', 'دیابت'],
    vitals: { bp: '95/60', hr: 138, spo2: '۸۸٪', temp: '۳۶٫۶', rr: 26 },
    ecgPattern: 'af',
    dx: 'فیبریلاسیون دهلیزی با پاسخ بطنی سریع',
  },
  {
    id: 'vp3',
    name: 'مردِ ۴۵ ساله',
    age: 45, sex: 'مرد',
    chief: 'سبکی سبکی سر، گیجی و episodes بی‌هوشی موقت.',
    history: ['تصلب شریان‌ها', 'cholesterol بالا', 'استراحت کم'],
    vitals: { bp: '130/82', hr: 58, spo2: '۹۷٪', temp: '۳۶٫۷', rr: 14 },
    ecgPattern: 'avb3',
    dx: 'بلوک AV درجهٔ سوم (complete heart block)',
  },
  {
    id: 'vp4',
    name: 'زنِ ۵۲ ساله',
    age: 52, sex: 'زن',
    chief: 'palpitation و Kหัวใจ قبل از مراسم عروسی، کم‌خونی.',
    history: ['نعرضه پرکارتحری دهلیزی (PSVT)', 'anemia', 'استرس'],
    vitals: { bp: '120/78', hr: 165, spo2: '۹۸٪', temp: '۳۶٫۸', rr: 18 },
    ecgPattern: 'svt',
    dx: 'SVT (تخمین: AVNRT یا AVRT)',
  },
];
