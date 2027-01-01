/* ============================================================================
 * core/patient.js — موتور بیمار مجازی v3.0 (Virtual Patient Engine).
 *
 * شامل ۶ پرونده بالینی شامل تله‌های مهلک جراحی (دیسکسیون حاد آئورت نوع A
 * و تامپوناد حاد قلبی)، بررسی تداخل‌های کشنده (Contraindicated Drugs)
 * و جریمهٔ بالینی فوری هنگام خطای مهلک.
 * ==========================================================================*/

export class VirtualPatient {
  constructor(config) {
    this.id = config.id;
    this.name = config.name;
    this.age = config.age;
    this.sex = config.sex;
    this.chief = config.chief;
    this.history = config.history || [];
    this.vitals = { ...config.vitals };
    this.ecgPattern = config.ecgPattern;
    this.dx = config.dx;
    this.contraindicated = config.contraindicated || [];
    this.requiredActions = config.requiredActions || [];
    this.media = config.media || null;
    this.meds = [];
    this.actions = [];
    this.fatalMistakes = [];
    this.status = 'stable';
    this.trend = 0;
    this.timeline = [];
    this.startTime = Date.now();
  }

  get vitals() { return { ...this._vitals }; }
  set vitals(v) { this._vitals = { ...v }; }

  get bp() { return this._vitals?.bp || '—'; }
  get hr() { return this._vitals?.hr || '—'; }
  get spo2() { return this._vitals?.spo2 || '—'; }
  get temp() { return this._vitals?.temp || '—'; }
  get rr() { return this._vitals?.rr || '—'; }

  giveDrug(name, dose, effect = {}) {
    this.meds.push({ name, dose, at: Date.now() });

    const trap = this.contraindicated.find((c) => name.toLowerCase().includes(c.match.toLowerCase()));
    if (trap) {
      this.fatalMistakes.push(trap.reason);
      this.trend -= 6;
      this._vitals.bp = this._adjustBP(-38);
      this._vitals.hr = Math.min(175, (parseInt(this._vitals.hr) || 100) + 32);
      this.status = 'deteriorating';
      this.timeline.push({ at: Date.now(), type: 'fatal_error', name, reason: trap.reason });
      return { ...this.getState(), fatal: trap.reason };
    }

    if (effect.hr) this._vitals.hr = Math.max(35, (parseInt(this._vitals.hr) || 75) + effect.hr);
    if (effect.spo2) this._vitals.spo2 = Math.min(100, (parseInt(this._vitals.spo2) || 92) + effect.spo2) + '٪';
    if (effect.bp) this._vitals.bp = this._adjustBP(effect.bp);
    this.trend += effect.trend || 0;
    this.status = this.trend < -2 ? 'deteriorating' : this.trend > 2 ? 'recovering' : 'stable';
    this.timeline.push({ at: Date.now(), type: 'drug', name, effect });
    return this.getState();
  }

  performAction(action, params = {}) {
    this.actions.push({ action, params, at: Date.now() });

    const trap = this.contraindicated.find((c) => action.toLowerCase() === c.match.toLowerCase());
    if (trap) {
      this.fatalMistakes.push(trap.reason);
      this.trend -= 6;
      this._vitals.bp = this._adjustBP(-35);
      this._vitals.hr = Math.min(170, (parseInt(this._vitals.hr) || 100) + 28);
      this.status = 'deteriorating';
      this.timeline.push({ at: Date.now(), type: 'fatal_error', action, reason: trap.reason });
      return { ...this.getState(), fatal: trap.reason };
    }

    if (action === 'oxygen') {
      const sp = parseInt(String(this._vitals.spo2).replace(/[^\d]/g, '')) || 90;
      this._vitals.spo2 = Math.min(100, sp + 6) + '٪';
      this.trend += 1;
    } else if (action === 'ecg') {
      this.timeline.push({ at: Date.now(), type: 'ecg', pattern: this.ecgPattern });
    } else if (action === 'iv_access') {
      this.timeline.push({ at: Date.now(), type: 'iv' });
    } else if (action === 'fluid_bolus') {
      this._vitals.bp = this._adjustBP(22);
      this._vitals.hr = Math.max(60, (parseInt(this._vitals.hr) || 110) - 14);
      this.trend += 3;
      this.timeline.push({ at: Date.now(), type: 'action', name: 'بولوس نرمال‌سالین ۵۰۰ mL' });
    } else if (action === 'pericardiocentesis') {
      if (this.id === 'vp6') {
        this._vitals.bp = '112/72';
        this._vitals.hr = 88;
        this.trend += 6;
        this.timeline.push({ at: Date.now(), type: 'action', name: 'پریکاردوسنتز اورژانسی (تخلیه خون پریکارد)' });
      } else {
        this.trend -= 3;
        this.timeline.push({ at: Date.now(), type: 'action', name: 'پریکاردوسنتز بدون اندیکاسیون' });
      }
    } else if (action === 'ct_angio') {
      this.timeline.push({ at: Date.now(), type: 'action', name: 'CTA اورژانسی آئورت و قفسه سینه' });
      if (this.id === 'vp5') this.trend += 2;
    } else if (action === 'cardiac_surgery') {
      this.timeline.push({ at: Date.now(), type: 'action', name: 'اعزام فوری اتاق عمل جراحی قلب' });
      if (this.id === 'vp5') this.trend += 5;
    } else if (action === 'cpr') {
      this._vitals.hr = 60; this.trend -= 3;
    } else if (action === 'defibrillation') {
      this.timeline.push({ at: Date.now(), type: 'defib', rhythm: 'converted' });
      this._vitals.hr = 75; this.trend += 4;
    } else if (action === 'nitroglycerin') {
      this._vitals.bp = this._adjustBP(-15);
    } else if (action === 'aspirin') {
      this.trend += 1;
    }

    this.status = this.trend < -2 ? 'deteriorating' : this.trend > 2 ? 'recovering' : 'stable';
    return this.getState();
  }

  _adjustBP(delta) {
    const [s, d] = String(this._vitals.bp).split('/').map(Number);
    const nS = Math.max(55, Math.min(230, (s || 110) + delta));
    const nD = Math.max(30, Math.min(130, (d || 70) + Math.round(delta * 0.5)));
    return `${nS}/${nD}`;
  }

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
      fatalMistakes: this.fatalMistakes,
      status: this.status,
      trend: this.trend,
      timeline: this.timeline,
      elapsed: Math.round((Date.now() - this.startTime) / 1000),
    };
  }

  deteriorate(reason) {
    this.trend -= 4;
    this._vitals.hr = Math.min(180, (parseInt(this._vitals.hr) || 100) + 20);
    const sp = parseInt(String(this._vitals.spo2).replace(/[^\d]/g, '')) || 95;
    this._vitals.spo2 = Math.max(70, sp - 8) + '٪';
    this._vitals.bp = this._adjustBP(-20);
    this.status = 'deteriorating';
    this.timeline.push({ at: Date.now(), type: 'deterioration', reason });
    return this.getState();
  }

  complication(name) {
    this.timeline.push({ at: Date.now(), type: 'complication', name });
    if (name === 'cardiogenic_shock') {
      this._vitals.bp = '70/40';
      this._vitals.hr = Math.min(160, (parseInt(this._vitals.hr) || 100) + 30);
      this.trend -= 5;
    }
    if (name === 'pulmonary_edema') {
      this._vitals.spo2 = '82٪';
      this._vitals.rr = 32;
    }
    if (name === 'arrhythmia') {
      this.ecgPattern = 'vt';
      this._vitals.hr = 160;
      this.trend -= 3;
    }
    this.status = this.trend < -2 ? 'deteriorating' : 'stable';
    return this.getState();
  }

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
    if (this.fatalMistakes.length) {
      return `⛔ خطای مهلک ثبت شد (${this.fatalMistakes[this.fatalMistakes.length - 1]}) — وضعیت ناپایدار!`;
    }
    const hr = parseInt(this._vitals.hr) || 0;
    const sbp = parseInt(String(this._vitals.bp).split('/')[0]) || 0;
    if (this.status === 'deteriorating') return 'وضعیت حاد، نیاز به اصلاح فوری مسیر درمان';
    if (sbp < 90) return 'ناپایدار همودینامیک — افت شدید فشار';
    if (hr > 130) return 'تاکی‌کاردی شدید — نیاز به کنترل ریتم/فشار';
    if (hr < 50) return 'برادی‌کاردی علامت‌دار — بررسی بلوک AV و آتروپین/پیس‌میکر';
    return 'وضعیت در حال پایدارسازی و قابل پایش';
  }

  _plan() {
    if (this.id === 'vp5') return 'تلهٔ ACS را بشناسید: کنترل فوری ضربان و فشار با بتابلاکر IV (Esmolol) پیش از وازودیلاتور، CTA آئورت و جراحی قلب اورژانسی (منع مطلق ضدانعقاد!).';
    if (this.id === 'vp6') return 'احیای پره‌لود با بولوس سرم IV + پریکاردوسنتز اورژانسی هدایت‌شده با اکو (منع مطلق نیتروگلیسیرین و دیورتیک!).';
    const plans = [];
    const hr = parseInt(this._vitals.hr) || 0;
    const sbp = parseInt(String(this._vitals.bp).split('/')[0]) || 0;
    if (sbp < 90) plans.push('فعال‌سازی مسیر اورژانس و حمایت فشار');
    if (hr > 130) plans.push('ارزیابی ریتم و کنترل پاسخ بطنی');
    if (hr < 50) plans.push('آتروپین / آماده‌سازی پیس‌میکر');
    if (!plans.length) plans.push('پایش مستمر ECG و معاینه مجدد');
    return plans.join('؛ ');
  }
}

export const VIRTUAL_PATIENTS = [
  {
    id: 'vp1',
    name: 'مردِ ۵۸ ساله (ACS)',
    age: 58, sex: 'مرد',
    chief: 'درد فشرده قفسهٔ سینه از ۲ ساعت پیش، انتشار به فک پایین و تعریق سرد.',
    history: ['پرفشاری خون مزمن', 'دیابت نوع ۲', 'مصرف سیگار (۱۵ بسته-سال)'],
    vitals: { bp: '160/95', hr: 105, spo2: '۹۳٪', temp: '۳۶٫۹', rr: 22 },
    ecgPattern: 'stemi_inf',
    dx: 'STEMI تحتانی (انسداد حاد RCA)',
  },
  {
    id: 'vp2',
    name: 'زنِ ۶۴ ساله (تاکی‌آریتمی)',
    age: 64, sex: 'زن',
    chief: 'خستگی شدید، تنگی نفس و تپش قلب نامنظم از ۱ هفته پیش.',
    history: ['نارسایی قلبی (NYHA III)', 'سابقه AFib', 'دیابت'],
    vitals: { bp: '95/60', hr: 138, spo2: '۸۸٪', temp: '۳۶٫۶', rr: 26 },
    ecgPattern: 'af',
    dx: 'فیبریلاسیون دهلیزی با پاسخ بطنی سریع (RVR)',
  },
  {
    id: 'vp3',
    name: 'مردِ ۴۵ ساله (سنکوپ)',
    age: 45, sex: 'مرد',
    chief: 'سبکی سر شدید و دوره‌های مکرر سنکوپ در منزل.',
    history: ['سابقهٔ تنگی آئورت / CAD', 'برادی‌کاردی مقاوم'],
    vitals: { bp: '104/64', hr: 36, spo2: '۹۶٪', temp: '۳۶٫۷', rr: 16 },
    ecgPattern: 'avb3',
    dx: 'بلوک کامل AV (درجهٔ سوم)',
    contraindicated: [
      { match: 'Metoprolol', reason: 'بتابلاکر در بلوک کامل AV باعث آسیستولی کشنده می‌شود!' },
    ],
  },
  {
    id: 'vp4',
    name: 'زنِ ۵۲ ساله (تپش حاد)',
    age: 52, sex: 'زن',
    chief: 'تپش قلب ناگهانی با شروع و پایان آنی پس از استرس کاری.',
    history: ['سابقهٔ حملات PSVT', 'بدون افت فشار'],
    vitals: { bp: '120/78', hr: 165, spo2: '۹۸٪', temp: '۳۶٫۸', rr: 18 },
    ecgPattern: 'svt',
    dx: 'تاکی‌کاردی فوق‌بطنی (SVT — AVNRT)',
  },
  {
    id: 'vp5',
    name: 'مردِ ۶۲ ساله (تلهٔ جراحی آئورت)',
    age: 62, sex: 'مرد',
    chief: 'درد ناگهانی و «پاره‌کننده» (Tearing) از قفسه سینه با انتشار به بین دو کتف؛ اختلاف فشار ۲۰ mmHg بین دو بازو + سوفل جدید AR.',
    history: ['پرفشاری خون کنترل‌نشده طولانی‌مدت', 'مدیاستن پهن در گرافی قفسه سینه', 'تروپونین اولیه منفی/لب‌مرزی'],
    vitals: { bp: '198/110', hr: 112, spo2: '۹۵٪', temp: '۳۶٫۸', rr: 24 },
    ecgPattern: 'lvh',
    dx: 'دیسکسیون حاد آئورت نوع A (Stanford Type A) — اورژانس جراحی قلب!',
    media: { type: 'img', src: 'assets/media/cta-aortic-dissection-a.webp', label: 'CTA واقعی بیمار: فلپ اینتیمال در آئورت صعودی' },
    contraindicated: [
      { match: 'aspirin', reason: 'تلهٔ مهلک! دادن آسپرین/ضدانعقاد در دیسکسیون آئورت باعث پارگی فاجعه‌بار در پریکارد می‌شود!' },
      { match: 'Heparin', reason: 'تلهٔ مهلک! هپارین در دیسکسیون نوع A خونریزی و تامپوناد کشنده ایجاد می‌کند!' },
      { match: 'nitroglycerin', reason: 'خطای همودینامیک! وازودیلاتور پیش از بتابلاکر باعث تاکی‌کاردی رفلکسی و گسترش پارگی (↑dP/dt) می‌شود!' },
    ],
  },
  {
    id: 'vp6',
    name: 'زنِ ۴۹ ساله (تلهٔ تامپوناد)',
    age: 49, sex: 'زن',
    chief: 'تنگی نفس پیشرونده، اتساع وریدهای گردن (JVD)، صداهای خفهٔ قلب، و پالس پارادوکسوس ۱۸ mmHg پس از پریکاردیت اخیر.',
    history: ['سابقهٔ پریکاردیت حاد ۲ هفته پیش', 'سایه قلب بطری‌آب در CXR', 'افت فشار مقاوم به نیترات'],
    vitals: { bp: '78/52', hr: 128, spo2: '۹۰٪', temp: '۳۷٫۲', rr: 28 },
    ecgPattern: 'pericarditis',
    dx: 'تامپوناد حاد قلبی (Beck\'s Triad + قلب رقصان در اکو) — پریکاردوسنتز فوری!',
    media: { type: 'video', src: 'assets/media/echo-tamponade.webm', label: 'اکو واقعی بیمار: افیوژن عظیم و Swinging Heart' },
    contraindicated: [
      { match: 'nitroglycerin', reason: 'تلهٔ مهلک! نیتروگلیسیرین پره‌لود قلب راست را نابود کرده و باعث کلاپس کامل و ایست قلبی می‌شود!' },
      { match: 'Furosemide', reason: 'تلهٔ مهلک! دیورتیک در تامپوناد حجم داخل‌عروقی را کم کرده و فشار را سقوط می‌دهد!' },
      { match: 'Metoprolol', reason: 'خطای همودینامیک! برون‌ده در تامپوناد کاملاً وابسته به تاکی‌کاردی جبرانی است؛ بتابلاکر کشنده است!' },
    ],
  },
];
