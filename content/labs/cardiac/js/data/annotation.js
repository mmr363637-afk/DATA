/* annotation.js — پایگاه‌داده‌ی علامت‌گذاری زنده برای تصاویر واقعی قلب v3.0.
 * شامل تصاویر واقعی اتوپسی، نمای ۳بعدی تمیز، مقطع کرونال ۴ حفره‌ای،
 * دریچه‌های قلب، تشریح مثلث کُخ (الکتروفیزیولوژی و جراحی دریچه) و جراحی CABG/MVR.
 */

export const HEART_VIEWS = [
  {
    id: 'clean_3d',
    fa: 'نمای سه‌بعدی تمیز (3D)',
    img: 'assets/heart-real.webp',
    desc: 'نمای قدامی تمیز بدون برچسب چاپی — با پین‌های تعاملی فارسی و اسلایدر شفاف‌سازی See-Through روی سیستم هدایت.',
    spots: [
      { id: 'svc', fa: 'ورید اجوف فوقانی (SVC)', en: 'Superior Vena Cava', x: 35, y: 17, fn: 'ورود خون وریدی بدون اکسیژن از نیمهٔ فوقانی بدن به دهلیز راست.' },
      { id: 'aorta', fa: 'قوس آئورت', en: 'Aortic Arch', x: 48, y: 14, fn: 'خروج خون اکسیژنه از بطن چپ به گردش سیستمیک.' },
      { id: 'pulmonary_a', fa: 'تنهٔ ریوی', en: 'Pulmonary Trunk', x: 58, y: 29, fn: 'هدایت خون بدون اکسیژن از بطن راست به ریه‌ها.' },
      { id: 'ra', fa: 'دهلیز راست', en: 'Right Atrium', x: 31, y: 46, fn: 'پذیرش خون وریدی از SVC و IVC؛ محل قرارگیری گره SA و مثلث کُخ.' },
      { id: 'la', fa: 'دهلیز چپ', en: 'Left Atrium', x: 67, y: 34, fn: 'دریافت خون اکسیژنه از ۴ ورید ریوی.' },
      { id: 'rv', fa: 'بطن راست', en: 'Right Ventricle', x: 46, y: 67, fn: 'پمپاژ خون به گردش ریوی؛ دیوارهٔ نازک‌تر (۳–۵ mm).' },
      { id: 'lv', fa: 'بطن چپ', en: 'Left Ventricle', x: 67, y: 63, fn: 'پمپاژ خون به آئورت؛ ضخیم‌ترین حفرهٔ قلب (۸–۱۲ mm).' },
      { id: 'lad', fa: 'شریان LAD', en: 'LAD Artery', x: 56, y: 55, fn: 'خون‌رسانی دیوارهٔ قدامی بطن چپ و دو سوم قدامی سپتوم + فاسیکل قدامی چپ.' },
      { id: 'rca', fa: 'شریان RCA', en: 'RCA Artery', x: 36, y: 58, fn: 'خون‌رسانی دهلیز/بطن راست، گره SA (~۶۰٪) و گره AV (~۸۵٪) و دیوارهٔ تحتانی.' },
      { id: 'apex', fa: 'آپکس قلب', en: 'Cardiac Apex', x: 70, y: 84, fn: 'نوک قلب در فضای پنجم بین‌دنده‌ای چپ (نقطهٔ ضربان PMI).' },
    ],
  },
  {
    id: 'autopsy',
    fa: 'قلب واقعی (اتوپسی)',
    img: 'assets/media/heart-autopsy.webp',
    desc: 'عکس واقعی قلب انسان بالغ از نمونهٔ اتوپسی (بدون برچسب چاپی) — مشاهدهٔ چربی اپی‌کاردیال، شیار بین‌بطنی و عروق کرونری واقعی.',
    spots: [
      { id: 'aorta', fa: 'آئورت صعودی (برش‌خورده)', en: 'Ascending Aorta', x: 56, y: 20, fn: 'ریشه و تنهٔ آئورت صعودی با دیوارهٔ الاستیک ضخیم.' },
      { id: 'pulmonary_a', fa: 'تنهٔ شریان ریوی', en: 'Pulmonary Trunk', x: 68, y: 35, fn: 'در جلو و چپ آئورت صعودی قرار می‌گیرد.' },
      { id: 'ra', fa: 'دهلیز و گوشک راست', en: 'Right Atrium / Auricle', x: 26, y: 40, fn: 'در مجاورت قدامی-راست ریشه آئورت و محل گره SA.' },
      { id: 'rv', fa: 'بطن راست (اپی‌کارد چرب)', en: 'Right Ventricle', x: 35, y: 60, fn: 'بخش عمدهٔ نمای قدامی (Sternocostal surface) قلب را می‌سازد.' },
      { id: 'lad', fa: 'شریان LAD در شیار بین‌بطنی', en: 'LAD in Anterior Interventricular Sulcus', x: 55, y: 60, fn: 'درون بافت چربی شیار بین‌بطنی قدامی به‌سوی آپکس می‌رود (تارگت اصلی پیوند LIMA).' },
      { id: 'lv', fa: 'بطن چپ', en: 'Left Ventricle', x: 68, y: 66, fn: 'تشکیل‌دهندهٔ لبهٔ چپ و آپکس واقعی قلب.' },
      { id: 'apex', fa: 'آپکس واقعی قلب', en: 'Cardiac Apex', x: 48, y: 84, fn: 'بخش انتهایی بطن چپ که به‌سمت چپ، پایین و جلو متمایل است.' },
    ],
  },
  {
    id: 'coronal_4ch',
    fa: 'برش ۴ حفره‌ای داخلی',
    img: 'assets/media/heart-coronal-4ch.webp',
    desc: 'برش کرونال داخلی حفره‌ها: ضخامت دیواره LV (۸–۱۲ mm) vs RV (۳–۵ mm)، عضلات پاپیلاری، طناب‌های وتری، سپتوم و اسکلت فیبری.',
    spots: [
      { id: 'aorta', fa: 'ریشه و دریچه آئورت', en: 'Aortic Root & Valve', x: 37, y: 44, fn: 'دارای سه سینوس والسالوا؛ استیای کرونری چپ و راست بالای لت‌ها باز می‌شوند.' },
      { id: 'pulmonary_a', fa: 'تنهٔ ریوی و دریچه ریوی', en: 'Pulmonary Trunk', x: 54, y: 40, fn: 'خروج جریان از infundibulum بطن راست به گردش ریوی کم‌فشار.' },
      { id: 'ra', fa: 'دهلیز راست', en: 'Right Atrium', x: 21, y: 55, fn: 'دارای عضلات شانه‌ای (Pectinate) و کریستا ترمینالیس.' },
      { id: 'la', fa: 'دهلیز چپ', en: 'Left Atrium', x: 66, y: 47, fn: 'دیوارهٔ صاف و پشتی‌ترین حفرهٔ قلب (مجاورت مستقیم با مری).' },
      { id: 'tricuspid', fa: 'دریچه تریکوسپید و طناب‌های وتری', en: 'Tricuspid Valve & Chordae', x: 26, y: 67, fn: '۳ لت (قدامی، خلفی، سپتال)؛ لت سپتال ضلع قدامی-پایینی مثلث کُخ را می‌سازد.' },
      { id: 'mitral', fa: 'دریچه میترال و عضلات پاپیلاری', en: 'Mitral Valve & Papillary Muscles', x: 57, y: 62, fn: '۲ لت و ۲ عضلهٔ پاپیلاری (قدامی-جانبی با خون‌رسانی دوگانه و خلفی-میانی آسیب‌پذیر از PDA).' },
      { id: 'septum', fa: 'سپتوم بین‌بطنی (غشایی و عضلانی)', en: 'Interventricular Septum', x: 43, y: 64, fn: 'تنهٔ هیس از بخش غشایی عبور کرده به شاخهٔ راست و دو فاسیکل چپ (LAFB / LPFB) تقسیم می‌شود.' },
      { id: 'rv', fa: 'بطن راست (دیواره نازک + باند معتدل)', en: 'Right Ventricle & Moderator Band', x: 30, y: 80, fn: 'دیوارهٔ ۳–۵ mm؛ ترابکول سپتومارژینال (Moderator band) حامل شاخهٔ راست هیس.' },
      { id: 'lv', fa: 'بطن چپ (دیواره ضخیم)', en: 'Left Ventricle', x: 74, y: 72, fn: 'دیوارهٔ ضخیم ۸–۱۲ mm برای غلبه بر مقاومت عروق سیستمیک.' },
    ],
  },
  {
    id: 'valves',
    fa: 'دریچه‌ها و جراحی CABG',
    img: 'assets/media/heart-valves-anterior.webp',
    desc: 'رابطهٔ فضایی ۴ دریچه قلب روی اسکلت فیبری (Fibrous Skeleton) + در بخش کناری مشاهدهٔ تصویر CABG و تعویض دریچه.',
    spots: [
      { id: 'aortic_v', fa: 'دریچهٔ آئورت (Aortic)', en: 'Aortic Valve', x: 50, y: 38, fn: 'در مرکز اسکلت فیبری قلب؛ در تعویض دریچه (AVR) نزدیکی به بدنهٔ مرکزی فیبری و گره AV حیاتی است.' },
      { id: 'pulmonary_v', fa: 'دریچهٔ ریوی (Pulmonic)', en: 'Pulmonary Valve', x: 49, y: 26, fn: 'قدامی‌ترین و فوقانی‌ترین دریچه؛ در عمل Ross به‌عنوان اتوگرافت جایگزین آئورت استفاده می‌شود.' },
      { id: 'tricuspid', fa: 'دریچهٔ سه‌لتی (Tricuspid)', en: 'Tricuspid Valve', x: 39, y: 58, fn: 'سمت راست؛ آنولوس آن در مجاورت گره AV و شریان RCA قرار دارد.' },
      { id: 'mitral', fa: 'دریچهٔ میترال و طناب‌های وتری', en: 'Mitral Valve & Chordae', x: 64, y: 56, fn: 'لت قدامی پیوسته با ریشه آئورت است؛ در MVR خطر بخیه زدن به شریان LCx در ناودان دهلیزی-بطنی چپ وجود دارد.' },
      { id: 'ra', fa: 'دهلیز راست', en: 'Right Atrium', x: 28, y: 42, fn: 'محل کانولاسیون وریدی در جراحی قلب باز (CPB).' },
      { id: 'la', fa: 'گوشک دهلیز چپ (LAA)', en: 'Left Atrial Appendage', x: 66, y: 34, fn: 'محل ۹۰٪ لخته‌ها در فیبریلاسیون دهلیزی (هدف بستن جراحی یا Watchman).' },
    ],
  },
  {
    id: 'koch_triangle',
    fa: 'مثلث کُخ (جراحی و EP)',
    img: 'assets/media/heart-koch-triangle.webp',
    desc: 'تشریح واقعی دهلیز راست: مرزهای مثلث کُخ برای ابلیشن AVNRT و پیشگیری از بلوک کامل AV در جراحی دریچهٔ تریکوسپید و میترال.',
    spots: [
      { id: 'av_node', fa: 'گره AV (رأس مثلث کُخ)', en: 'AV Node (Apex of Koch)', x: 58, y: 32, fn: 'در رأس مثلث کُخ، مجاور جسم فیبری مرکزی؛ آسیب بخیه جراحی در این نقطه = بلوک کامل دائمی.' },
      { id: 'tricuspid', fa: 'لت سپتال دریچه تریکوسپید (STV)', en: 'Septal Leaflet of Tricuspid', x: 75, y: 55, fn: 'مرز قدامی-پایینی مثلث کُخ را تشکیل می‌دهد.' },
      { id: 'coronary_sinus', fa: 'اوستیوم سینوس کرونری (CSO)', en: 'Coronary Sinus Ostium', x: 40, y: 50, fn: 'مرز پایینی مثلث؛ بین CSO و لت سپتال محل مسیر کُند (Slow Pathway) در ابلیشن AVNRT است.' },
      { id: 'his', fa: 'تاندون تودارو (TT) و مسیر سریع', en: 'Tendon of Todaro', x: 50, y: 34, fn: 'مرز خلفی-فوقانی مثلث کُخ؛ امتداد دریچهٔ ایوستاشی به جسم فیبری مرکزی.' },
    ],
  },
  {
    id: 'cabg_surgical',
    fa: 'جراحی قلب (CABG & MVR)',
    img: 'assets/media/heart-cabg-valve.webp',
    desc: 'نمای اتاق عمل: سمت چپ تعویض دریچهٔ مکانیکی دو‌لتی میترال (MVR)؛ سمت راست پیوند بای‌پس LIMA → LAD و ورید صافن (SVG).',
    spots: [
      { id: 'mitral', fa: 'دریچهٔ مکانیکی دولتی میترال', en: 'Bileaflet Mechanical MVR', x: 29, y: 49, fn: 'نیازمند ضدانعقاد دائم وارفارین (INR ۲٫۵–۳٫۵)؛ خطر گیر افتادن لت یا همولیز.' },
      { id: 'lad', fa: 'پیوند شریان پستانی داخلی چپ (LIMA → LAD)', en: 'LIMA to LAD Graft', x: 84, y: 50, fn: 'استاندارد طلایی جراحی بای‌پس کرونری با ماندگاری >۹۰٪ در ۱۰ سال.' },
      { id: 'rca', fa: 'پیوند ورید صافن (SVG → RCA)', en: 'Saphenous Vein Graft to RCA', x: 58, y: 30, fn: 'آناستوموز پروگزیمال روی آئورت صعودی و دیستال به PDA یا RCA دیستال.' },
      { id: 'lcx', fa: 'پیوند به شاخهٔ OM / LCx', en: 'Graft to Obtuse Marginal', x: 85, y: 34, fn: 'بای‌پس قلمرو جانبی بطن چپ؛ نیازمند کیفیت خوب بستر دیستال (Distal Runoff).' },
    ],
  },
  {
    id: 'posterior',
    fa: 'نمای خلفی (Posterior)',
    img: 'assets/heart-back.webp',
    desc: 'قلب از پشت: دیوارهٔ تحتانی، PDA، سینوس کرونری و وریدهای ریوی — معادل لیدهای تحتانی (II, III, aVF) و خلفی (V7–V9).',
    spots: [
      { id: 'inf_wall', fa: 'دیواره تحتانی', en: 'Inferior Wall', x: 56, y: 80, fn: 'غذای RCA (در ۸۵٪) و PDA؛ انفارکتوس تحتانی.' },
      { id: 'pda_post', fa: 'PDA (خلفی)', en: 'Posterior Descending Artery', x: 48, y: 60, fn: 'در ۸۵٪ از RCA می‌آید (Right Dominant)؛ غذای ۱/۳ خلفی سپتوم و پاپیلاری خلفی-میانی.' },
      { id: 'rca_post', fa: 'RCA (خلفی)', en: 'Right Coronary Artery (posterior)', x: 76, y: 55, fn: 'عبور در ناودان دهلیزی-بطنی خلفی راست.' },
      { id: 'posterior_lv', fa: 'دیواره خلفی بطن چپ', en: 'Posterior LV Wall', x: 34, y: 64, fn: 'غذای LCx یا RCA؛ در انفارکتوس خلفی افت ST در V1–V3 دیده می‌شود.' },
      { id: 'coronary_sinus', fa: 'سینوس کرونری', en: 'Coronary Sinus', x: 40, y: 45, fn: 'جمع‌کننده خون وریدی قلب به دهلیز راست؛ محل قرارگیری لید بطن چپ در CRT.' },
    ],
  },
];

export const ANNOTATION_CATS = [
  { id: 'all', fa: 'همه' },
  { id: 'chambers', fa: 'حفره‌ها' },
  { id: 'vessels', fa: 'عروق' },
  { id: 'conduction', fa: 'هدایت' },
];
