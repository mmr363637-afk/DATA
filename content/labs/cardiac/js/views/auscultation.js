/* ============================================================================
 * views/auscultation.js — آزمایشگاه سمع قلب و دریچه‌ها v3.0 (Real Heart Sounds).
 *
 * پخش ضبط‌های بالینی واقعی (PhysioNet CinC, Yaseen PCG, Univ. of Washington,
 * Wikimedia Commons, PulmoLab) عبوری از فیلتر Bell/Diaphragm در WebAudio
 * به‌همراه فونوکاردیوگرام زنده (PCG)، نقشهٔ کانون‌های سمع، مانورهای بالینی
 * هاریسون (کاروالو، والسالوا، خم‌شدن به جلو، لترال چپ) و اکوکاردیوگرام واقعی.
 * ==========================================================================*/
import { h, clear, panel, slider, segmented, faNum, toast } from '../ui/kit.js';
import { Gamify } from '../core/gamify.js';

const SITES = [
  { id: 'aortic',    fa: 'آئورت (Aortic)',       en: '2nd R ICS', x: 38, y: 31, dx: -12, dy: 0,  align: 'end',
    note: 'فضای دوم بین‌دنده‌ای راست (کنار استرنوم) — کانون تنگی آئورت (AS) و نارسایی آئورت والوولار (AR). انتشار AS به کاروتیدها.' },
  { id: 'pulmonic',  fa: 'ریوی (Pulmonic)',     en: '2nd L ICS', x: 59, y: 31, dx: 12,  dy: 0,  align: 'start',
    note: 'فضای دوم بین‌دنده‌ای چپ — کانون دوگانگی S2، مجرای شریانی باز (PDA زیر کلاویکول چپ) و ASD.' },
  { id: 'erbs',      fa: 'نقطهٔ ارب (Erb\'s)',   en: '3rd L ICS', x: 57, y: 42, dx: 12,  dy: 0,  align: 'start',
    note: 'فضای سوم بین‌دنده‌ای چپ — بهترین نقطه برای شنیدن سوفل دیاستولی AR (در بازدم و خم‌شده به جلو) و مالش پریکارد.' },
  { id: 'tricuspid', fa: 'تریکوسپید (LLSB)',    en: '4th L ICS', x: 56, y: 55, dx: 12,  dy: 2,  align: 'start',
    note: 'حاشیهٔ تحتانی چپ استرنوم — کانون نارسایی تریکوسپید (TR با علامت کاروالو در دم)، VSD و سوفل بی‌خطر Still.' },
  { id: 'apex',      fa: 'نوک قلب / میترال',    en: '5th L MCL', x: 70, y: 69, dx: 12,  dy: 4,  align: 'start',
    note: 'فضای پنجم بین‌دنده‌ای چپ (خط میانی ترقوه) — کانون S1، MS، MR، MVP، S3 و S4 (در وضعیت دمر به پهلوی چپ با زنگ Bell).' },
  { id: 'lung_base', fa: 'قاعدهٔ ریه (Lungs)',   en: 'Posterior/Lat Base', x: 25, y: 68, dx: -10, dy: 4, align: 'end',
    note: 'سمع قاعدهٔ ریه‌ها برای کشف رال‌ها/کراکل‌های ظریف پایان دمی در ادم حاد ریه و نارسایی بطن چپ (Killip ≥ II).' },
];

const SOUNDS = [
  {
    id: 'normal', fa: 'صدای طبیعی قلب (S1–S2)', en: 'Normal Heart Sound (Lub-Dub)',
    audioUrl: 'assets/audio/normal.wav', source: 'PhysioNet / Yaseen Real PCG',
    hr: 68, best: 'apex', recHead: 'diaphragm', cat: 'basic',
    maneuver: 'دم آرام: دوگانگی فیزیولوژیک S2 (تاخیر P2) قابل شنیدن است.',
    desc: 'دو صدای واضح بدون سوفل پاتولوژیک: S1 (بسته‌شدن میترال و تریکوسپید در آغاز سیستول) و S2 (بسته‌شدن آئورت و ریوی در پایان سیستول).',
    keys: ['S1 در نوک قلب بلندتر و کمی بم‌تر از S2 است.', 'S2 در قاعده قلب (Aortic/Pulmonic) واضح‌تر شنیده می‌شود.', 'فاصلهٔ S1→S2 (سیستول) کوتاه‌تر از S2→S1 (دیاستول) است.'],
    comps: [{ kind: 's1', t: 0.04, gain: 0.9 }, { kind: 's2', t: 0.34, gain: 0.75 }],
  },
  {
    id: 'as', fa: 'تنگی آئورت (AS)', en: 'Aortic Stenosis — Crescendo-Decrescendo',
    audioUrl: 'assets/audio/as.wav', source: 'PhysioNet CinC 2016 Real PCG',
    hr: 72, best: 'aortic', recHead: 'diaphragm', cat: 'systolic',
    maneuver: 'ایستادن / والسالوا: کاهش پره‌لود باعث کاهش شدت سوفل AS می‌شود (برخلاف HOCM!). در حالت شدید: نبض Parvus et Tardus و تاخیر یا دوگانگی پارادوکس S2.',
    desc: 'سوفل خشن سیستولیک الماسی‌شکل (Crescendo-Decrescendo) پس از S1 با انتشار واضح به شریان‌های کاروتید (Harrison Ch. 262).',
    keys: ['اوج دیرتر سوفل (Late peaking) و A2 ضعیف یا غایب نشانهٔ AS شدید (AVA < 1.0 cm²) است.', 'انتشار به کاروتیدها (افتراق از MR که به زیر بغل می‌رود)؛ پدیدهٔ Gallavardin در سالمندان به نوک قلب می‌تابد.', 'تریاد کلاسیک هاریسون: آنژین، سنکوپ (به‌ویژه حین فعالیت)، دیس‌پنه/نارسایی قلبی.'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.85 },
      { kind: 'ejectClick', t: 0.085, lbl: 'EC' },
      { kind: 'murmur', t: 0.09, dur: 0.24, shape: 'diamond', f0: 360, q: 1.4, gain: 0.52 },
      { kind: 's2', t: 0.36, gain: 0.45 },
    ],
  },
  {
    id: 'ar', fa: 'نارسایی آئورت (AR)', en: 'Aortic Regurgitation — Early Diastolic',
    audioUrl: 'assets/audio/ar_diastolic.wav', source: 'Univ. of Washington / PhysioNet Real PCG',
    hr: 74, best: 'erbs', recHead: 'diaphragm', cat: 'diastolic',
    maneuver: 'بیمار بنشیند، به جلو خم شود و نفس را در بازدم کامل نگه دارد (Sitting, leaning forward, full expiration)؛ اسکوات (Handgrip/Squatting) افترلود را بالا برده AR را تشدید می‌کند.',
    desc: 'سوفل نرم و زیرِ کاهنده (Early Diastolic Decrescendo) بلافاصله بعد از A2 با فشار نبض عریض و نبض چکشی Corrigan.',
    keys: ['بهترین محل سمع در AR والوولار: نقطهٔ ارب (3rd L ICS)؛ در اتساع ریشه آئورت: 2nd R ICS.', 'در AR شدید مزمن: سوفل Austin Flint (رُمبل مید-دیاستولیک در نوک بدون Opening Snap!).', 'نشانه‌های محیطی هاریسون: فشار نبض باز (SBP-DBP بالا)، نبض Watson Water-hammer، رقص شریان‌ها.'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.8 },
      { kind: 's2', t: 0.33, gain: 0.85 },
      { kind: 'murmur', t: 0.35, dur: 0.36, shape: 'decrescendo', f0: 950, q: 1.8, gain: 0.46 },
    ],
  },
  {
    id: 'ms', fa: 'تنگی میترال (MS + Opening Snap)', en: 'Mitral Stenosis — OS + Diastolic Rumble',
    audioUrl: 'assets/audio/ms.wav', source: 'Yaseen Heart Sound Real PCG',
    hr: 68, best: 'apex', recHead: 'bell', cat: 'diastolic',
    maneuver: 'پهلوی چپ (Left Lateral Decubitus) + زنگ Bell با فشار ملایم؛ فعالیت کوتاه یا سرفه سوفل را برجسته می‌کند.',
    desc: 'S1 کوبنده (Loud S1)، کلیک بازشدن دریچه (Opening Snap) پس از S2 و سوفل بمِ غرش‌مانند دیاستولی (Rumbling) با تشدید پیش‌سیستولیک (در ریتم سینوسی).',
    keys: ['قانون طلایی هاریسون: هرچه فاصلهٔ A2 تا Opening Snap کوتاه‌تر باشد (< 70 ms)، فشار LA بالاتر و MS شدیدتر است!', 'در فیبریلاسیون دهلیزی (AFib) بخش پیش‌سیستولیک از بین می‌رود.', 'با زنگ Bell روی نوک قلب شنیده می‌شود.'],
    comps: [
      { kind: 's1', t: 0.04, gain: 1.15 },
      { kind: 's2', t: 0.35, gain: 0.78 },
      { kind: 'click', t: 0.41, f: 920, gain: 0.5, lbl: 'OS' },
      { kind: 'murmur', t: 0.43, dur: 0.33, shape: 'rumble', f0: 150, q: 1.3, gain: 0.54 },
    ],
  },
  {
    id: 'mr', fa: 'نارسایی میترال (MR)', en: 'Mitral Regurgitation — Holosystolic',
    audioUrl: 'assets/audio/mr.wav', source: 'PhysioNet / Yaseen Real PCG',
    hr: 76, best: 'apex', recHead: 'diaphragm', cat: 'systolic',
    maneuver: 'Handgrip (افزایش افترلود) شدت MR را بیشتر می‌کند (برخلاف AS و MVP)؛ انتشار کلاسیک به زیر بغل چپ.',
    desc: 'سوفل یکنواخت هولوسیستولیک (Holosystolic Plateau) از S1 تا S2 که S1 را می‌پوشاند و به زیر بغل (Axilla) می‌تابد.',
    keys: ['در MR شدید مزمن، S3 به‌علت پرشدگی سریع حجم بالا به گوش می‌رسد.', 'افتراق از AS: سوفل MR یکنواخت (پلاتو) است و تا S2 ادامه دارد، اما AS الماسی و با فاصله از S2 است.', 'در MR حاد (پارگی عضله پاپیلاری خلفی-میانی پس از MI تحتانی از PDA) ممکن است سوفل کوتاه یا بی‌صدا باشد!'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.6 },
      { kind: 'murmur', t: 0.055, dur: 0.3, shape: 'plateau', f0: 560, q: 1.4, gain: 0.48 },
      { kind: 's2', t: 0.36, gain: 0.75 },
    ],
  },
  {
    id: 'mvp', fa: 'پرولاپس دریچه میترال (MVP)', en: 'Mitral Valve Prolapse — Mid-Systolic Click',
    audioUrl: 'assets/audio/mvp.wav', source: 'Wikimedia Commons CC BY-SA 4.0',
    hr: 74, best: 'apex', recHead: 'diaphragm', cat: 'systolic',
    maneuver: 'ایستادن / والسالوا (کاهش حجم LV): کلیک زودتر به S1 نزدیک شده و سوفل طولانی‌تر می‌شود! چمباتمه‌زدن (Squatting): کلیک به S2 نزدیک و سوفل کوتاه‌تر می‌شود.',
    desc: 'کلیک تیز میان‌سیستولیک (Mid-Systolic Click) به‌دنبال آن سوفل دیررس سیستولیک (Late Systolic Crescendo) در نوک قلب.',
    keys: ['تنها بیماری دریچه‌ای با رفتار دینامیک شبیه HOCM در والسالوا و ایستادن.', 'نوار قلب می‌تواند موج T معکوس در لیدهای تحتانی (II, III, aVF) نشان دهد.'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.85 },
      { kind: 'click', t: 0.19, f: 1100, gain: 0.6, lbl: 'Click' },
      { kind: 'murmur', t: 0.20, dur: 0.16, shape: 'crescendo', f0: 620, q: 1.6, gain: 0.42 },
      { kind: 's2', t: 0.36, gain: 0.8 },
    ],
  },
  {
    id: 'tr', fa: 'نارسایی تریکوسپید (TR — علامت کاروالو)', en: 'Tricuspid Regurgitation — Carvallo Sign',
    audioUrl: 'assets/audio/tr.wav', source: 'Wikimedia Commons Real Heart Audio',
    hr: 78, best: 'tricuspid', recHead: 'diaphragm', cat: 'systolic',
    maneuver: 'مانور کاروالو (Carvallo\'s Sign): در دم عمیق (بازگشت وریدی به قلب راست↑) شدت سوفل TR بلندتر می‌شود — کلید افتراق قطعی از MR!',
    desc: 'سوفل هولوسیستولیک در حاشیه تحتانی چپ استرنوم همراه با موج V غول‌آسا در ورید ژوگولار (JVP) و کبد ضربان‌دار.',
    keys: ['در دم بلندتر می‌شود (Carvallo+)؛ در MR شدت در دم تغییر نمی‌کند یا کم می‌شود.', 'در اندوکاردیت مصرف‌کنندگان مواد مخدر تزریقی (IVDU) و هیپرتانسیون ریوی بسیار شایع است.'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.75 },
      { kind: 'murmur', t: 0.06, dur: 0.29, shape: 'plateau', f0: 460, q: 1.4, gain: 0.44 },
      { kind: 's2', t: 0.36, gain: 0.78 },
    ],
  },
  {
    id: 'vsd', fa: 'نقص دیواره بین‌بطنی (VSD)', en: 'Ventricular Septal Defect — Harsh Holosystolic',
    audioUrl: 'assets/audio/vsd.wav', source: 'Wikimedia Commons CC BY-SA 4.0',
    hr: 82, best: 'tricuspid', recHead: 'diaphragm', cat: 'systolic',
    maneuver: 'VSD کوچک‌ و محدودکننده (Maladie de Roger) پرصداترین سوفل و همراه با لرزش (Thrill) در LLSB است؛ VSD بسیار بزرگ با HTN ریوی کم‌صداتر می‌شود.',
    desc: 'سوفل خشن هولوسیستولیک با فرکانس بالا در حاشیه تحتانی چپ استرنوم (۳rd–4th L ICS) بدون انتشار به زیر بغل.',
    keys: ['هرچه سوراخ کوچک‌تر باشد گرادیان فشار بالاتر و سوفل بلندتر است.', 'تلهٔ اورژانس: ظهور ناگهانی سوفل هولوسیستولیک پس از MI قدامی یا تحتانی = پارگی سپتوم بین‌بطنی (VSR) و اورژانس جراحی!'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.75 },
      { kind: 'murmur', t: 0.05, dur: 0.30, shape: 'plateau', f0: 760, q: 1.2, gain: 0.56 },
      { kind: 's2', t: 0.36, gain: 0.75 },
    ],
  },
  {
    id: 'pda', fa: 'مجرای شریانی باز (PDA — ماشینی)', en: 'Patent Ductus Arteriosus — Continuous Machinery',
    audioUrl: 'assets/audio/pda.wav', source: 'Univ. of Washington Real PCG',
    hr: 82, best: 'pulmonic', recHead: 'diaphragm', cat: 'continuous',
    maneuver: 'سمع زیر کلاویکول چپ؛ اوج سوفل دقیقاً روی S2 است و در دیاستول ادامه می‌یابد (افتراق از Venous Hum که با فشار ژوگولار ناپدید می‌شود).',
    desc: 'سوفل پیوستهٔ ماشینی (Continuous Machinery Murmur) در سرتاسر سیستول و دیاستول با اوج حول S2.',
    keys: ['زیرا فشار آئورت هم در سیستول و هم در دیاستول بالاتر از شریان ریوی است.', 'نشانه‌های محیطی شبیه AR: فشار نبض عریض و نبض جهنده.'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.75 },
      { kind: 's2', t: 0.35, gain: 0.85 },
      { kind: 'murmur', t: 0.06, dur: 0.62, shape: 'continuous', f0: 540, q: 1.3, gain: 0.44 },
    ],
  },
  {
    id: 'asd', fa: 'نقص بین‌دهلیزی (ASD — دوگانگی ثابت S2)', en: 'Atrial Septal Defect — Fixed Wide Split S2',
    audioUrl: 'assets/audio/asd.wav', source: 'Univ. of Washington Real PCG',
    hr: 76, best: 'pulmonic', recHead: 'diaphragm', cat: 'extra',
    maneuver: 'دم و بازدم مداوم: در هر دو فاز دم و بازدم فاصلهٔ A2 تا P2 ثابت و باز باقی می‌ماند (Fixed Splitting)!',
    desc: 'دوگانگی پهن و ثابت صدای دوم (Fixed Wide Splitting of S2) همراه با سوفل جریانی سیستولیک خفیف روی دریچه ریوی.',
    keys: ['مکانیسم: شانت چپ-به-راست در دهلیزها حجم پرشدگی قلب راست را هم در دم و هم بازدم ثابت نگه می‌دارد.', 'در ECG در نوع Ostium Secundum اغلب RBBB ناقص و انحراف محور به راست (RAD) دیده می‌شود.'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.85 },
      { kind: 'murmur', t: 0.09, dur: 0.18, shape: 'diamond', f0: 340, q: 1.5, gain: 0.3 },
      { kind: 's2', t: 0.33, gain: 0.75 },
      { kind: 's2', t: 0.40, gain: 0.68 },
    ],
  },
  {
    id: 's3', fa: 'صدای سوم قلبی (S3 Gallop — نارسایی)', en: 'S3 Ventricular Gallop (Kentucky)',
    audioUrl: 'assets/audio/s3.wav', source: 'Xnet Medical Real Heart Audio',
    hr: 88, best: 'apex', recHead: 'bell', cat: 'extra',
    maneuver: 'پهلوی چپ + زنگ Bell روی نوک قلب؛ در تاکی‌کاردی شبیه ضرباهنگ «کن-تاک-کی» (Ken-tuck-y) شنیده می‌شود.',
    desc: 'صدای بمِ اوایل دیاستول (۱۴۰–۱۶۰ ms پس از S2) هم‌زمان با فاز پرشدگی سریع غیرفعال بطن (Rapid Ventricular Filling).',
    keys: ['در افراد زیر ۴۰ سال و بارداری می‌تواند فیزیولوژیک باشد، اما بالای ۴۰ سال نشانهٔ کلاسیک نارسایی سیستولیک (HFrEF) یا اضافه‌بار حجمی (MR/AR شدید) است.', 'فرکانس بسیار پایین دارد → بدون زنگ Bell ممکن است اصلاً شنیده نشود!'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.85 },
      { kind: 's2', t: 0.33, gain: 0.78 },
      { kind: 's1', t: 0.45, gain: 0.55 },
    ],
  },
  {
    id: 's4', fa: 'صدای چهارم قلبی (S4 Gallop — سفتی بطن)', en: 'S4 Atrial Gallop (Tennessee)',
    audioUrl: 'assets/audio/s4.wav', source: 'Xnet Medical Real Heart Audio',
    hr: 76, best: 'apex', recHead: 'bell', cat: 'extra',
    maneuver: 'زنگ Bell روی نوک قلب؛ ریتم «تن-ن-سی» (Ten-nes-see). نکته طلایی: در AFib که انقباض دهلیزی وجود ندارد، S4 کاملاً ناپدید می‌شود!',
    desc: 'صدای بمِ انتهای دیاستول (پیش از S1) ناشی از انقباض قوی دهلیز علیه بطن سفت و غیرقابل‌انبساط.',
    keys: ['همیشه پاتولوژیک (در بالغین) و نشانهٔ کاهش کمپلیانس بطن (هیپرتانسیون طولانی‌مدت، تنگی آئورت شدید، HOCM، ایسکمی حاد).', 'در فیبریلاسیون دهلیزی (AFib) به‌دلیل فقدان موج A دهلیزی وجود ندارد.'],
    comps: [
      { kind: 's2', t: 0.02, gain: 0.48 },
      { kind: 's1', t: 0.11, gain: 0.9 },
      { kind: 's2', t: 0.41, gain: 0.78 },
    ],
  },
  {
    id: 'pericardial_rub', fa: 'مالش پریکارد (Pericardial Friction Rub)', en: 'Pericardial Friction Rub (Triphasic)',
    audioUrl: 'assets/audio/pericardial_rub.wav', source: 'Xnet Medical Real Clinical Recording',
    hr: 84, best: 'erbs', recHead: 'diaphragm', cat: 'extra',
    maneuver: 'پاتوگنومونیک پریکاردیت حاد! با خم شدن به جلو و نگه داشتن نفس (برخلاف مالش پلور که با نگه داشتن نفس قطع می‌شود!) تشدید شده و با دیافراگم محکم در LLSB شنیده می‌شود.',
    desc: 'صدای خشن و خراش‌دهندهٔ سطحی (شبیه ساییدن چرم روی هم) در ۳ فاز چرخه قلبی: سیستول دهلیزی، سیستول بطنی و پرشدگی سریع دیاستولی.',
    keys: ['ممکن است از ساعتی به ساعت دیگر تغییر کند یا محو شود (اگر افیوژن زیاد شود و به تامپوناد برود!).', 'افتراق از پلور: در حبس نفس (Breath hold) مالش پریکارد ادامه می‌یابد ولی پلور متوقف می‌شود.'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.75 },
      { kind: 'murmur', t: 0.08, dur: 0.22, shape: 'plateau', f0: 1100, q: 0.9, gain: 0.5 },
      { kind: 's2', t: 0.35, gain: 0.7 },
      { kind: 'murmur', t: 0.42, dur: 0.18, shape: 'plateau', f0: 1000, q: 0.9, gain: 0.42 },
    ],
  },
  {
    id: 'afib', fa: 'فیبریلاسیون دهلیزی (AFib نامنظم مطلق)', en: 'Atrial Fibrillation — Irregularly Irregular',
    audioUrl: 'assets/audio/afib.wav', source: 'Wikimedia Commons CC BY-SA 3.0',
    hr: 96, best: 'apex', recHead: 'diaphragm', cat: 'extra',
    maneuver: 'هم‌زمان نبض رادیال و نوک قلب را لمس/سمع کنید: کسری نبض (Pulse Deficit ≥ 10 bpm) به‌علت ضربان‌های زودرس با پرشدگی کم!',
    desc: 'فواصل ضربان به ضربان کاملاً غیرقابل‌پیش‌بینی (Irregularly Irregular) با شدت متغیر S1 و فقدان S4.',
    keys: ['شدت S1 از ضربانی به ضربان دیگر بر اساس طول دیاستول قبلی تغییر می‌کند.', 'در تمام بیماران: بررسی ریسک سکته مغزی با CHA₂DS₂-VASc و پرهیز از کاردیوورژن بدون TEE اگر > ۴۸ ساعت از شروع گذشته باشد.'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.9 },
      { kind: 's2', t: 0.30, gain: 0.75 },
      { kind: 's1', t: 0.52, gain: 0.65 },
      { kind: 's2', t: 0.74, gain: 0.72 },
    ],
  },
  {
    id: 'innocent', fa: 'سوفل بی‌خطر / استیل (Innocent Still\'s)', en: 'Innocent Systolic Flow Murmur',
    audioUrl: 'assets/audio/innocent.wav', source: 'Wikimedia Commons CC BY-SA 3.0',
    hr: 82, best: 'tricuspid', recHead: 'diaphragm', cat: 'systolic',
    maneuver: 'در وضعیت خوابیده واضح‌تر است و با ایستادن یا والسالوا به‌سرعت ضعیف/محو می‌شود؛ بدون کلیک، S2 طبیعی، نبض طبیعی.',
    desc: 'سوفل کوتاه زودرس تا میانی سیستول (Grade ≤ 2/6)، موزیکال/ویبراتوری در کودکان و جوانان سالم یا حالات پرگردش (تب، بارداری، آنمی).',
    keys: ['همهٔ سوفل‌های دیاستولیک و هولوسیستولیک پاتولوژیک‌اند، اما سوفل Grade 1–2 زودسیستولیک با S2 طبیعی اغلب بی‌خطر است.'],
    comps: [
      { kind: 's1', t: 0.04, gain: 0.85 },
      { kind: 'murmur', t: 0.08, dur: 0.15, shape: 'diamond', f0: 290, q: 2.2, gain: 0.34 },
      { kind: 's2', t: 0.35, gain: 0.78 },
    ],
  },
  {
    id: 'hf_crackles', fa: 'رال‌های ریوی نارسایی قلبی (Crackles)', en: 'Pulmonary Edema Fine Bibasilar Crackles',
    audioUrl: 'assets/audio/hf_crackles.wav', source: 'PulmoLab Real Clinical Audio',
    hr: 88, best: 'lung_base', recHead: 'diaphragm', cat: 'extra',
    maneuver: 'سمع قاعدهٔ هر دو ریه در فاز دمی؛ همراهی با S3 گالوپ و ارتوپنه = ادم حاد ریه کاردیوژنیک (Killip Class II/III در ACS).',
    desc: 'صداهای ریز و ترق‌تروقی پایان دمی (Fine End-Inspiratory Crackles) ناشی از بازشدن ناگهانی آلوئول‌های پر از مایع.',
    keys: ['با سرفه برطرف نمی‌شود (برخلاف رال‌های خشن ترشحات برونشی).', 'اقدام فوری در ادم حاد کاردیوژنیک: نیترات وریدی، دیورتیک لوپ IV و اکسیژن/NIV.'],
    comps: [
      { kind: 'murmur', t: 0.05, dur: 0.35, shape: 'crescendo', f0: 1400, q: 0.8, gain: 0.42 },
      { kind: 'murmur', t: 0.48, dur: 0.32, shape: 'crescendo', f0: 1450, q: 0.8, gain: 0.36 },
    ],
  },
];

/* --------------------------------------------------- Real + Synth Audio Engine */
class HeartAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.filter = null;
    this.analyser = null;
    this.head = 'diaphragm';
    this.volume = 0.85;
    this.hr = 72;
    this.sound = SOUNDS[0];
    this.playing = false;
    this.timer = 0;
    this.nextBeat = 0;
    this.t0 = 0;
    this.el = null;       // HTMLAudioElement for real WAV playback
    this.srcNode = null;
    this.useReal = true;
    this.onEndedOrFallback = null;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.filter = this.ctx.createBiquadFilter();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.applyHeadFilter();
    this.filter.connect(this.master);
    this.master.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
  }

  applyHeadFilter() {
    if (!this.filter) return;
    if (this.head === 'bell') {
      // Bell accentuates low-frequency S3/S4/MS rumble
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 280;
      this.filter.Q.value = 0.9;
    } else {
      // Diaphragm attenuates sub-100Hz and brings out S2/AR/AS/MR/Rub
      this.filter.type = 'highpass';
      this.filter.frequency.value = 115;
      this.filter.Q.value = 0.7;
    }
  }

  setHead(hMode) {
    this.head = hMode;
    this.applyHeadFilter();
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  /* Real WAV playback routed through WebAudio Bell/Diaphragm filter */
  startReal(url) {
    this.ensure();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (!this.el) {
      this.el = new Audio();
      this.el.loop = true;
      this.el.crossOrigin = 'anonymous';
      this.srcNode = this.ctx.createMediaElementSource(this.el);
      this.srcNode.connect(this.filter);
    }
    this.el.src = url;
    this.el.playbackRate = Math.max(0.65, Math.min(1.45, this.hr / (this.sound.hr || 72)));
    this.master.gain.value = this.volume;
    this.playing = true;
    this.t0 = this.ctx.currentTime;
    this.el.play().catch(() => {
      // Fallback to WebAudio synth if audio file fails in restricted environment
      this.startSynth();
    });
  }

  noiseBuffer() {
    if (this._noise) return this._noise;
    const sr = this.ctx.sampleRate, len = Math.floor(sr * 2);
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = buf;
    return buf;
  }

  thump(at, { f0 = 62, f1 = 34, dur = 0.11, gain = 0.9 } = {}) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.8);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.filter);
    o.start(at); o.stop(at + dur + 0.02);
  }

  noise(at, { dur = 0.25, f0 = 600, q = 2, gain = 0.4, shape = 'plateau' } = {}) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(f0, at); bp.Q.value = q;
    const g = c.createGain();
    const N = 20;
    g.gain.setValueAtTime(0.0001, at);
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      g.gain.linearRampToValueAtTime(Math.max(0.0001, gain * envAt(shape, u)), at + u * dur);
    }
    g.gain.linearRampToValueAtTime(0.0001, at + dur);
    src.connect(bp).connect(g).connect(this.filter);
    src.start(at); src.stop(at + dur + 0.03);
  }

  click(at, { f = 800, gain = 0.4 } = {}) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(f * 0.55, at + 0.035);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    o.connect(g).connect(this.filter);
    o.start(at); o.stop(at + 0.06);
  }

  scheduleBeat(at) {
    for (const cp of this.sound.comps) {
      const t = at + cp.t;
      if (cp.kind === 's1') this.thump(t, { f0: 64, f1: 33, dur: 0.12, gain: 0.9 * (cp.gain ?? 1) });
      else if (cp.kind === 's2') this.thump(t, { f0: 96, f1: 52, dur: 0.085, gain: 0.72 * (cp.gain ?? 1) });
      else if (cp.kind === 'click') this.click(t, { f: cp.f ?? 800, gain: cp.gain ?? 0.4 });
      else if (cp.kind === 'ejectClick') this.click(t, { f: 640, gain: 0.28 });
      else if (cp.kind === 'murmur') this.noise(t, { dur: cp.dur, f0: cp.f0, q: cp.q, gain: cp.gain, shape: cp.shape });
    }
  }

  startSynth() {
    this.ensure();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.playing = true;
    this.nextBeat = this.ctx.currentTime + 0.08;
    this.t0 = this.nextBeat;
    const tick = () => {
      if (!this.playing) return;
      const ahead = this.ctx.currentTime + 0.25;
      while (this.nextBeat < ahead) {
        this.scheduleBeat(this.nextBeat);
        this.nextBeat += 60 / this.hr;
      }
      this.timer = setTimeout(tick, 60);
    };
    tick();
  }

  start() {
    if (this.useReal && this.sound.audioUrl) {
      this.startReal(this.sound.audioUrl);
    } else {
      this.startSynth();
    }
  }

  stop() {
    this.playing = false;
    clearTimeout(this.timer);
    if (this.el) {
      try { this.el.pause(); } catch {}
    }
  }

  oneBeat() {
    this.ensure();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.scheduleBeat(this.ctx.currentTime + 0.05);
  }

  getWaveformSamples(outArr) {
    if (!this.analyser || !this.playing) return false;
    this.analyser.getByteTimeDomainData(outArr);
    return true;
  }

  destroy() {
    this.stop();
    if (this.ctx) this.ctx.close();
    this.ctx = null;
    this.el = null;
  }
}

function envAt(shape, u) {
  switch (shape) {
    case 'diamond': return Math.pow(Math.sin(Math.PI * u), 1.1);
    case 'decrescendo': return Math.pow(1 - u, 1.6);
    case 'crescendo': return Math.pow(u, 1.6);
    case 'rumble': return 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.1));
    case 'continuous': return Math.sin(Math.PI * Math.pow(u, 0.75));
    default: return 0.85 + 0.15 * Math.sin(Math.PI * u);
  }
}

/* ----------------------------------------------------- SVG Valve Animation */
function valveSVG(kind, phase) {
  const isSys = phase < 0.38;
  const sysU = isSys ? Math.sin((phase / 0.38) * Math.PI) : 0;
  const diaU = !isSys ? Math.sin(((phase - 0.38) / 0.62) * Math.PI) : 0;

  let title = '';
  let gap = 0;
  let jetColor = '#ff4d6d';
  let jetDir = 'up';
  let jetStrength = 0;

  if (kind === 'as') {
    title = isSys ? 'سیستول: بازشدن ناقص + جت پرسرعت' : 'دیاستول: بسته و کلسیفیه';
    gap = isSys ? 10 * sysU : 1;
    jetColor = '#ffb347';
    jetDir = 'up';
    jetStrength = isSys ? sysU : 0;
  } else if (kind === 'ar') {
    title = isSys ? 'سیستول: خروج خون به آئورت' : 'دیاستول: نشتی پس‌زننده به LV';
    gap = isSys ? 26 * sysU : 9;
    jetColor = '#ff4d6d';
    jetDir = isSys ? 'up' : 'down';
    jetStrength = isSys ? sysU * 0.55 : diaU;
  } else if (kind === 'ms') {
    title = isSys ? 'سیستول: دریچه بسته' : 'دیاستول: دهانه تنگ گنبدی (Doming)';
    gap = isSys ? 1 : 9 * diaU;
    jetColor = '#a78bfa';
    jetDir = 'down';
    jetStrength = !isSys ? diaU : 0;
  } else if (kind === 'mr') {
    title = isSys ? 'سیستول: پس‌زدن خون به LA' : 'دیاستول: ورود خون به LV';
    gap = isSys ? 10 : 28 * diaU;
    jetColor = '#ff4d6d';
    jetDir = isSys ? 'up' : 'down';
    jetStrength = isSys ? sysU : diaU * 0.55;
  }

  const lx = 110 - gap;
  const rx = 110 + gap;
  const yMid = 72;
  const jetOpacity = Math.min(0.95, Math.max(0.08, jetStrength));

  return `
    <svg viewBox="0 0 220 144" style="width:100%;max-width:260px;display:block">
      <defs>
        <linearGradient id="vwall-${kind}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#4c1d2e"/><stop offset="0.5" stop-color="#7f243b"/><stop offset="1" stop-color="#4c1d2e"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="220" height="144" rx="12" fill="#060d18"/>
      <path d="M55 12 Q65 72 55 132" stroke="url(#vwall-${kind})" stroke-width="14" fill="none" stroke-linecap="round"/>
      <path d="M165 12 Q155 72 165 132" stroke="url(#vwall-${kind})" stroke-width="14" fill="none" stroke-linecap="round"/>
      <path d="${jetDir === 'up'
        ? `M110 ${yMid + 38} L110 ${yMid - 42} M99 ${yMid - 28} L110 ${yMid - 44} L121 ${yMid - 28}`
        : `M110 ${yMid - 38} L110 ${yMid + 42} M99 ${yMid + 28} L110 ${yMid + 44} L121 ${yMid + 28}`}"
        stroke="${jetColor}" stroke-width="${3 + jetStrength * 5}" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="${jetOpacity.toFixed(2)}"/>
      <path d="M58 ${yMid} Q85 ${yMid - (jetDir === 'up' ? 12 : -12)} ${lx} ${yMid - (kind === 'ms' && !isSys ? 10 : 0)}"
        stroke="#f8fafc" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M162 ${yMid} Q135 ${yMid - (jetDir === 'up' ? 12 : -12)} ${rx} ${yMid - (kind === 'ms' && !isSys ? 10 : 0)}"
        stroke="#f8fafc" stroke-width="6" fill="none" stroke-linecap="round"/>
      <rect x="10" y="8" width="66" height="20" rx="10" fill="${isSys ? 'rgba(255,77,109,0.22)' : 'rgba(47,224,194,0.22)'}" stroke="${isSys ? '#ff4d6d' : '#2fe0c2'}"/>
      <text x="43" y="21" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${isSys ? 'SYSTOLE' : 'DIASTOLE'}</text>
      <text x="110" y="136" text-anchor="middle" font-size="10" fill="#cbd5e1">${title}</text>
    </svg>`;
}

/* ---------------------------------------------------------------- Page View */
export function mount(root, ctx = {}) {
  const audio = new HeartAudio();
  let mode = 'explore'; // 'explore' | 'compare' | 'quiz'
  let pairId = 'aortic';
  let catFilter = 'all';
  const initSound = ctx?.params?.sound ? SOUNDS.find((s) => s.id === ctx.params.sound) : null;
  let sound = initSound || SOUNDS[0];
  let site = sound.best || 'apex';
  let playing = false;
  let vol = 0.85;
  let seeThrough = 85;
  let raf = 0;

  let quizSound = SOUNDS[1];
  let quizHidePCG = false;
  let quizPicked = null;
  let quizOpts = [];
  const waveBytes = new Uint8Array(128);

  const modeBar = h('div');
  const stageArea = h('div');

  root.append(
    h('div.row', { style: 'margin-bottom:14px;flex-wrap:wrap;gap:10px' },
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:800' }, 'آزمایشگاه سمع قلب و دریچه‌ها'),
        h('div.small.muted', {}, '۱۶ ضبط بالینی واقعی (PhysioNet / Yaseen / Wikimedia / PulmoLab) · فیلتر Bell/Diaphragm · مانورهای هاریسون و اکوکاردیوگرام')),
      h('div.spacer'),
      modeBar),
    stageArea
  );

  function buildModeBar() {
    clear(modeBar);
    modeBar.append(
      segmented([
        { value: 'explore', label: '🎧 سمع بالینی واقعی' },
        { value: 'compare', label: '⚖️ مقایسهٔ دوقابی + Echo' },
        { value: 'quiz', label: '🎯 آزمون شنوایی' },
      ], mode, (v) => {
        stopAll();
        mode = v;
        if (mode === 'quiz') newQuizQuestion();
        renderAll();
      }, 'tiny')
    );
  }

  function startAll() {
    audio.sound = sound;
    audio.hr = +audio.hr || sound.hr;
    audio.start();
    playing = true;
    raf = requestAnimationFrame(loop);
  }

  function stopAll() {
    audio.stop();
    playing = false;
    cancelAnimationFrame(raf);
  }

  function drawPCGToCanvas(canvasEl, snd, ph) {
    if (!canvasEl) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvasEl.clientWidth || 520;
    const H = Number(canvasEl.dataset.h || 145);
    canvasEl.width = W * dpr; canvasEl.height = H * dpr;
    canvasEl.style.height = H + 'px';
    const ctx = canvasEl.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#070f1b';
    ctx.fillRect(0, 0, W, H);

    const RR = 60 / (snd.hr || audio.hr || 72);
    const s2 = snd.comps.find((c) => c.kind === 's2');
    const s2t = s2 ? s2.t : RR * 0.36;
    const padL = 24, padR = 12, base = H * 0.64;
    const x = (t) => padL + (t / RR) * (W - padL - padR);

    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1;
    for (let k = 0; k <= 10; k++) {
      const xx = padL + (k / 10) * (W - padL - padR);
      ctx.beginPath(); ctx.moveTo(xx, 10); ctx.lineTo(xx, H - 18); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(194,212,232,.6)'; ctx.font = '10px Vazirmatn, system-ui'; ctx.textAlign = 'center';
    ctx.fillText('سیستول', x(s2t / 2), 18);
    ctx.fillText('دیاستول', x((s2t + RR) / 2), 18);

    for (const c of snd.comps) {
      if (c.kind === 'murmur') {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, 'rgba(167,139,250,.15)');
        g.addColorStop(1, 'rgba(167,139,250,.48)');
        ctx.fillStyle = g;
        ctx.beginPath();
        const steps = 60;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const xx = x(c.t + u * c.dur);
          const yy = base - envAt(c.shape, u) * (H * 0.32) * (c.gain / 0.5);
          i === 0 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy);
        }
        ctx.lineTo(x(c.t + c.dur), base); ctx.lineTo(x(c.t), base); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(167,139,250,.95)'; ctx.lineWidth = 1.5; ctx.stroke();
      } else if (c.kind === 's1' || c.kind === 's2') {
        const w = c.kind === 's1' ? 14 : 10;
        const hgt = (c.kind === 's1' ? H * 0.28 : H * 0.22) * (c.gain ?? 1);
        ctx.strokeStyle = c.kind === 's1' ? '#2fe0c2' : '#4aa8ff';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        const cx = x(c.t);
        ctx.moveTo(cx - w, base);
        ctx.quadraticCurveTo(cx, base - hgt, cx + w, base);
        ctx.stroke();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.font = '700 10px system-ui';
        ctx.fillText(c.kind.toUpperCase(), cx, base - hgt - 6);
      } else if (c.kind === 'click' || c.kind === 'ejectClick') {
        const cx = x(c.t);
        ctx.strokeStyle = '#ffb84d'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, base); ctx.lineTo(cx, base - H * 0.16); ctx.stroke();
        ctx.fillStyle = '#ffb84d'; ctx.font = '700 9px system-ui';
        ctx.fillText(c.lbl || 'کلیک', cx, base - H * 0.19);
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.beginPath(); ctx.moveTo(padL, base); ctx.lineTo(W - padR, base); ctx.stroke();

    // Live audio oscilloscope strip at bottom when playing
    if (playing && audio.getWaveformSamples(waveBytes)) {
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < waveBytes.length; i++) {
        const wx = padL + (i / (waveBytes.length - 1)) * (W - padL - padR);
        const wy = H - 14 + ((waveBytes[i] - 128) / 128) * 10;
        i === 0 ? ctx.moveTo(wx, wy) : ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }

    if (ph != null) {
      const xx = padL + ph * (W - padL - padR);
      ctx.strokeStyle = 'rgba(47,224,194,.9)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(xx, 10); ctx.lineTo(xx, H - 18); ctx.stroke();
    }
  }

  let pcgMain = null;
  let compareAnimBoxes = [];

  function loop(ts) {
    const RR = 60 / (sound.hr || audio.hr || 72);
    const ph = playing && audio.ctx
      ? (Math.max(0, audio.ctx.currentTime - (audio.t0 || 0)) % RR) / RR
      : ((ts / 1000) % 1.0);

    if (mode === 'explore' && pcgMain) {
      drawPCGToCanvas(pcgMain, sound, playing ? ph : null);
    } else if (mode === 'compare') {
      for (const item of compareAnimBoxes) {
        item.svgHost.innerHTML = valveSVG(item.snd.id, ph);
        drawPCGToCanvas(item.pcg, item.snd, playing && sound.id === item.snd.id ? ph : null);
      }
    }
    if (playing || mode === 'compare') {
      raf = requestAnimationFrame(loop);
    }
  }

  /* ------------------------------------------------ MODE 1: Explore */
  function renderExplore() {
    const siteBox = h('div');
    const infoBox = h('div');
    const listBox = h('div.col', { style: 'gap:6px' });
    pcgMain = h('canvas', { style: 'width:100%;height:150px;display:block;border-radius:10px' });
    pcgMain.dataset.h = '150';
    const controls = h('div.row', { style: 'gap:10px;flex-wrap:wrap;margin-top:10px' });

    function paintControls() {
      clear(controls);
      controls.append(
        h('button.btn.sm.primary', {
          onclick: () => { playing ? (stopAll(), paintControls(), drawPCGToCanvas(pcgMain, sound, null)) : (startAll(), paintControls()); },
        }, playing ? '⏹ توقف صدا' : '▶ پخش صدای واقعی'),
        h('button.btn.sm', { onclick: () => audio.oneBeat() }, 'یک ضربان سنتزی'),
        segmented([
          { value: 'diaphragm', label: 'دیافراگم (زیر)' },
          { value: 'bell', label: 'زنگ Bell (بم)' },
        ], audio.head, (v) => { audio.setHead(v); paintControls(); }, 'tiny'),
        segmented([
          { value: 'real', label: '🎙️ ضبط واقعی' },
          { value: 'synth', label: '🎛️ شبیه‌ساز' },
        ], audio.useReal ? 'real' : 'synth', (v) => {
          const was = playing;
          if (was) stopAll();
          audio.useReal = (v === 'real');
          if (was) startAll();
          paintControls();
        }, 'tiny'),
        slider({
          label: 'بلندی صدا', min: 0, max: 100, step: 5, value: Math.round(vol * 100), unit: '٪',
          onInput: (v) => { vol = v / 100; audio.setVolume(vol); },
        })
      );
    }

    function paintSites() {
      clear(siteBox);
      const seeBar = h('div.row', { style: 'gap:10px;margin-bottom:10px;align-items:center' },
        h('span.small', { style: 'font-weight:700' }, '🔍 See-Through قفسه سینه:'),
        h('input', {
          type: 'range', min: '15', max: '100', value: String(seeThrough),
          style: 'max-width:170px',
          oninput: (e) => {
            seeThrough = Number(e.target.value);
            const rib = siteBox.querySelector('#chest-ribs');
            if (rib) rib.setAttribute('opacity', String(seeThrough / 100));
            const lbl = siteBox.querySelector('#see-pct');
            if (lbl) lbl.textContent = faNum(seeThrough) + '٪';
          },
        }),
        h('span.chip', { id: 'see-pct' }, faNum(seeThrough) + '٪'));

      const W = 400, H = 310;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('style', 'width:100%;max-width:440px;display:block;margin:0 auto;direction:ltr');
      svg.innerHTML = `
        <defs>
          <linearGradient id="tor2" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#172434"/><stop offset="1" stop-color="#0b131e"/>
          </linearGradient>
        </defs>
        <path d="M115 32C96 46 86 72 84 106C82 150 86 202 98 242C106 266 120 284 134 292
                 L266 292C280 284 294 266 302 242C314 202 318 150 316 106C314 72 304 46 285 32
                 C254 18 146 18 115 32Z" fill="url(#tor2)" stroke="#2b3f54" stroke-width="1.8"/>
        <g opacity="0.92">
          <ellipse cx="212" cy="158" rx="48" ry="58" fill="rgba(225,77,109,0.22)" stroke="rgba(255,77,109,0.55)" stroke-width="1.6" transform="rotate(-18 212 158)"/>
          <path d="M192 98 Q188 64 208 58 Q226 56 226 88" fill="none" stroke="rgba(255,77,109,0.5)" stroke-width="8" stroke-linecap="round"/>
          <path d="M210 105 L228 66" stroke="rgba(74,168,255,0.45)" stroke-width="7" stroke-linecap="round"/>
        </g>
        <g id="chest-ribs" opacity="${seeThrough / 100}">
          <rect x="186" y="48" width="28" height="205" rx="10" fill="rgba(226,232,240,0.08)" stroke="rgba(226,232,240,0.22)"/>
          ${[74, 102, 130, 158, 186, 214].map((y) => `<path d="M126 ${y}C156 ${y + 9} 244 ${y + 9} 274 ${y}" stroke="rgba(226,232,240,0.16)" stroke-width="2.4" fill="none"/>`).join('')}
        </g>
        <text x="112" y="26" font-size="10" fill="#64748b" text-anchor="middle">راست بیمار (R)</text>
        <text x="288" y="26" font-size="10" fill="#64748b" text-anchor="middle">چپ بیمار (L)</text>
      `;

      for (const s of SITES) {
        const cx = (s.x / 100) * W, cy = (s.y / 100) * H;
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('style', 'cursor:pointer');
        const on = site === s.id;
        const isBest = sound.best === s.id;
        g.innerHTML = `
          <circle cx="${cx}" cy="${cy}" r="${on ? 10 : 7}" fill="${on ? 'rgba(47,224,194,.95)' : isBest ? 'rgba(255,179,71,.35)' : 'rgba(47,224,194,.22)'}" stroke="${on ? '#7ef0da' : isBest ? '#ffb347' : 'rgba(47,224,194,.65)'}" stroke-width="1.6"/>
          <circle cx="${cx}" cy="${cy}" r="2.6" fill="#04121a"/>
          <text x="${cx + s.dx}" y="${cy + s.dy}" text-anchor="${s.align}" font-size="10.5" font-weight="${on ? '700' : '500'}" fill="${on ? '#f8fafc' : '#9fb3d0'}">${s.fa}</text>`;
        g.addEventListener('click', () => { site = s.id; paintSites(); });
        svg.appendChild(g);
      }
      siteBox.append(seeBar, svg, h('div.small.muted', { style: 'text-align:center;margin-top:8px;line-height:1.9' },
        SITES.find((x) => x.id === site)?.note || ''));
    }

    function paintList() {
      clear(listBox);
      const cats = [
        { id: 'all', fa: 'همه (۱۶)' },
        { id: 'systolic', fa: 'سیستولی' },
        { id: 'diastolic', fa: 'دیاستولی' },
        { id: 'extra', fa: 'S3/S4/مالش/ریه' },
      ];
      listBox.append(h('div.row', { style: 'gap:4px;flex-wrap:wrap;margin-bottom:6px' },
        cats.map((c) => h('button.btn.sm' + (catFilter === c.id ? '.primary' : '.ghost'), {
          onclick: () => { catFilter = c.id; paintList(); },
        }, c.fa))));

      const filtered = catFilter === 'all' ? SOUNDS : SOUNDS.filter((s) => s.cat === catFilter || (catFilter === 'systolic' && s.cat === 'continuous'));
      for (const s of filtered) {
        const on = s.id === sound.id;
        listBox.appendChild(h('button.path-item' + (on ? '.active' : ''), {
          onclick: () => {
            sound = s; audio.sound = s; audio.hr = s.hr;
            audio.setHead(s.recHead || 'diaphragm');
            site = s.best;
            if (playing) { stopAll(); startAll(); }
            paintList(); paintInfo(); paintControls(); paintSites();
            drawPCGToCanvas(pcgMain, sound, null);
          },
        },
          h('span.path-body', {},
            h('span.path-t', {}, s.fa),
            h('span.path-d', {}, `${s.en} · ${SITES.find((x) => x.id === s.best)?.fa || ''}`)),
          h('span.chip' + (s.recHead === 'bell' ? '.violet' : '.ok'), {}, s.recHead === 'bell' ? 'Bell' : 'Diaph')));
      }
    }

    function paintInfo() {
      clear(infoBox);
      infoBox.append(
        h('div.row', { style: 'justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px' },
          h('div', { style: 'font-weight:800;font-size:15px' }, sound.fa),
          h('span.chip.ok', { style: 'font-size:10px' }, '🎙️ ' + sound.source)),
        h('div.small.muted', { style: 'direction:ltr;text-align:right;margin-bottom:8px' }, sound.en),
        h('div.small', { style: 'line-height:1.9' }, sound.desc),
        sound.maneuver
          ? h('div.note.warn', { style: 'margin-top:10px' },
              h('h4', {}, '🩺 مانور دینامیک هاریسون (Bedside Maneuver)'),
              h('div.small', { style: 'line-height:1.8' }, sound.maneuver))
          : null,
        h('div.col', { style: 'gap:6px;margin-top:10px' }, sound.keys.map((k) =>
          h('div.row', { style: 'align-items:flex-start;gap:8px' },
            h('span', { style: 'color:var(--teal)' }, '◆'), h('span.small', {}, k)))),
        h('div.note', { style: 'margin-top:12px' },
          h('h4', {}, `بهترین کانون سمع (${sound.recHead === 'bell' ? 'با زنگ Bell' : 'با دیافراگم'})`),
          h('div.small.muted', {}, SITES.find((x) => x.id === sound.best)?.note || '—')));
    }

    stageArea.append(
      h('div.grid.g-side', {},
        h('div.col', {},
          panel('فونوکاردیوگرام زنده (PCG + طیف صدای واقعی)', `چرخه قلبی · ${sound.fa}`, pcgMain, controls),
          panel('نقشهٔ آناتومیک سمع و See-Through', 'موقعیت دقیق کانون‌ها و قاعده ریه', siteBox)),
        h('aside.col', {},
          panel('۱۶ صدای بالینی واقعی', 'فیلتر کنید و کلیک کنید تا صدا پخش شود', listBox),
          panel('نکات بالینی و مانور هاریسون', 'صدای انتخاب‌شده', infoBox)))
    );

    paintControls();
    paintSites();
    paintList();
    paintInfo();
    requestAnimationFrame(() => drawPCGToCanvas(pcgMain, sound, null));
  }

  /* ------------------------------------------------ MODE 2: Dual-Valve Compare + Real Echo */
  function renderCompare() {
    compareAnimBoxes = [];
    const pairs = {
      aortic: { ids: ['as', 'ar'], echo: 'assets/media/echo-plax.webm', echoTitle: 'اکوکاردیوگرام واقعی نمای PLAX (دریچه آئورت و میترال)' },
      mitral: { ids: ['ms', 'mr'], echo: 'assets/media/echo-a4c.webm', echoTitle: 'اکوکاردیوگرام واقعی نمای چهارحفره‌ای (Apical 4-Chamber)' },
    };
    const curPair = pairs[pairId];

    const header = h('div.row', { style: 'margin-bottom:14px;gap:10px;flex-wrap:wrap;align-items:center' },
      segmented([
        { value: 'aortic', label: 'تنگی آئورت (AS) vs نارسایی آئورت (AR)' },
        { value: 'mitral', label: 'تنگی میترال (MS) vs نارسایی میترال (MR)' },
      ], pairId, (v) => { stopAll(); pairId = v; renderAll(); }, 'tiny'),
      h('div.spacer'),
      h('span.chip.violet', {}, 'صدای واقعی + انیمیشن لت‌ها + ویدئو اکوکاردیوگرام واقعی'));

    const cards = curPair.ids.map((sid) => {
      const snd = SOUNDS.find((x) => x.id === sid);
      const svgHost = h('div.valve-anim-box');
      const pcg = h('canvas', { style: 'width:100%;height:110px;display:block;border-radius:10px' });
      pcg.dataset.h = '110';
      compareAnimBoxes.push({ snd, svgHost, pcg });

      const playBtn = h('button.btn.sm.primary', {
        onclick: () => {
          if (playing && sound.id === snd.id) {
            stopAll();
            renderAll();
          } else {
            stopAll();
            sound = snd;
            audio.sound = snd;
            audio.hr = snd.hr;
            audio.setHead(snd.recHead || 'diaphragm');
            startAll();
            renderAll();
          }
        },
      }, playing && sound.id === snd.id ? '⏹ توقف صدا' : '🔊 پخش صدای واقعی ' + snd.fa);

      return h('div.valve-card', {},
        h('div.row', { style: 'justify-content:space-between;align-items:center' },
          h('div', {},
            h('div', { style: 'font-size:16px;font-weight:800' }, snd.fa),
            h('div.small.muted', {}, `${snd.en} · کانون: ${SITES.find((x) => x.id === snd.best)?.fa || ''}`)),
          h('span.chip' + (snd.recHead === 'bell' ? '.violet' : '.ok'), {}, snd.recHead === 'bell' ? 'Bell' : 'Diaphragm')),
        svgHost,
        pcg,
        h('div.small', { style: 'line-height:1.75' }, snd.desc),
        h('div.col', { style: 'gap:4px' }, snd.keys.slice(0, 3).map((k) => h('div.small.muted', {}, '• ' + k))),
        h('div.row', { style: 'margin-top:auto' }, playBtn)
      );
    });

    const realEchoCard = panel('اکوکاردیوگرافی بالینی واقعی (Real TTE Clip)', curPair.echoTitle,
      h('div.grid.g2', { style: 'gap:12px;align-items:center' },
        h('video', {
          src: curPair.echo, autoplay: true, loop: true, muted: true, playsinline: true, controls: true,
          style: 'width:100%;max-height:240px;border-radius:10px;background:#040a14',
        }),
        h('div.col', { style: 'gap:8px' },
          h('div.small', { style: 'line-height:1.85' },
            'بررسی هم‌زمان حرکت لت‌های دریچه در نمای اکوکاردیوگرافی واقعی (ECHOpedia CC BY-SA 3.0) در کنار صدای واقعی و انیمیشن شبیه‌ساز. در نمای PLAX، ریشهٔ آئورت، دریچهٔ آئورت، دهلیز چپ و لت قدامی/خلفی میترال دیده می‌شوند.'),
          h('div.note', {},
            h('h4', {}, 'تامپوناد قلبی («قلبِ رقصان» / Swinging Heart)'),
            h('div.small.muted', {}, 'در بخش آناتومی و بیمار مجازی می‌توانید ویدئوی واقعی تامپوناد (echo-tamponade.webm) را هم مشاهده کنید.')))));

    stageArea.append(header, h('div.dual-valve-grid', {}, ...cards), h('div', { style: 'margin-top:14px' }, realEchoCard));
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------ MODE 3: Listening Quiz */
  function newQuizQuestion() {
    const pool = SOUNDS.filter((s) => s.id !== 'normal');
    quizSound = pool[Math.floor(Math.random() * pool.length)];
    const distractors = pool.filter((s) => s.id !== quizSound.id).sort(() => Math.random() - 0.5).slice(0, 3);
    quizOpts = [quizSound, ...distractors].sort(() => Math.random() - 0.5);
    quizPicked = null;
  }

  function renderQuiz() {
    const qPcg = h('canvas', { style: `width:100%;height:140px;display:${quizHidePCG && !quizPicked ? 'none' : 'block'};border-radius:10px;margin-bottom:10px` });
    qPcg.dataset.h = '140';

    const body = h('div.col', { style: 'gap:12px' },
      h('div.row', { style: 'gap:10px;flex-wrap:wrap;align-items:center' },
        h('button.btn.primary', {
          onclick: () => {
            sound = quizSound;
            audio.sound = quizSound;
            audio.hr = quizSound.hr;
            audio.setHead(quizSound.recHead || 'diaphragm');
            playing ? stopAll() : startAll();
            renderAll();
          },
        }, playing ? '⏹ توقف صدا' : '🔊 پخش صدای ناشناس واقعی'),
        h('button.btn.sm.ghost', {
          onclick: () => { quizHidePCG = !quizHidePCG; renderAll(); },
        }, quizHidePCG ? '👁️ نمایش فونوکاردیوگرام' : '🙈 پنهان کردن PCG (حالت کور)'),
        h('button.btn.sm.ghost', {
          onclick: () => { stopAll(); newQuizQuestion(); renderAll(); },
        }, '🔄 سوال جدید')),
      qPcg,
      h('div.grid.g2', { style: 'gap:10px' },
        quizOpts.map((opt) => {
          const isChosen = quizPicked && quizPicked.id === opt.id;
          const isCorrect = quizPicked && opt.id === quizSound.id;
          return h('button.path-item', {
            style: `padding:14px;cursor:pointer;border-color:${isCorrect ? 'var(--emerald)' : isChosen ? 'var(--crimson)' : 'var(--line-2)'};background:${isCorrect ? 'var(--emerald-dim)' : isChosen ? 'var(--crimson-dim)' : ''}`,
            onclick: () => {
              if (quizPicked) return;
              quizPicked = opt;
              if (opt.id === quizSound.id) {
                Gamify.addPoints(10, 'auscultation_quiz');
                toast('آفرین! تشخیص صحیح: ' + quizSound.fa, 'ok');
              } else {
                toast('نادرست — صدای صحیح: ' + quizSound.fa, 'warn');
              }
              renderAll();
            },
          },
            h('span.path-body', {},
              h('span.path-t', {}, opt.fa),
              h('span.path-d', {}, `${opt.en} · ${SITES.find((x) => x.id === opt.best)?.fa || ''}`)));
        })),
      quizPicked
        ? h('div.note', {},
            h('h4', {}, quizPicked.id === quizSound.id ? '✓ پاسخ صحیح' : `✗ پاسخ صحیح: ${quizSound.fa}`),
            h('div.small', { style: 'line-height:1.85' }, `${quizSound.desc} | مانور: ${quizSound.maneuver}`))
        : null
    );

    stageArea.append(panel('آزمون شنوایی سمع قلب (با ضبط واقعی)', 'گوش دهید، Bell/Diaphragm را بسنجید و پاسخ صحیح را انتخاب کنید', body));
    if (!quizHidePCG || quizPicked) {
      requestAnimationFrame(() => drawPCGToCanvas(qPcg, quizSound, null));
    }
  }

  function renderAll() {
    buildModeBar();
    clear(stageArea);
    if (mode === 'explore') renderExplore();
    else if (mode === 'compare') renderCompare();
    else renderQuiz();
  }

  renderAll();
  return {
    destroy() {
      cancelAnimationFrame(raf);
      audio.destroy();
    },
  };
}
