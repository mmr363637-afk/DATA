/* views/about.js — روش‌شناسی، منابع علمی، وضعیت پروژه و درخواست منابع. */
import { h, panel, faNum, toast } from '../ui/kit.js';
import { Store } from '../core/store.js';

const CHIP = { ok: 'chip ok', warn: 'chip warn', violet: 'chip violet' };

function statusRow(name, d, kind) {
  return h('div.row', { style: 'justify-content:space-between;gap:10px' },
    h('span', { style: 'font-size:12.5px' }, name),
    h('span', { class: CHIP[kind] || 'chip', style: 'font-size:10.5px' }, d));
}

const PARA = (t) => h('p', { style: 'margin:0 0 10px;line-height:2' }, t);
const LI = (t) => h('li', { style: 'margin-bottom:6px' }, t);

export function mount(root) {
  root.append(h('div', { style: 'margin-bottom:14px' },
    h('div', { style: 'font-size:20px;font-weight:700' }, 'روش‌شناسی، منابع و وضعیت پروژه'),
    h('div.small.muted', {}, 'شفافیت کامل دربارهٔ مدل علمی، محدودیت‌ها و آنچه برای تکمیل لازم است.')));

  /* ---------------- 1. forward model ---------------- */
  const p1 = panel('اصل طراحی: سیگنال از مدل، نه از تصویر', 'Physiological forward model',
    h('div.small', {},
      PARA('هیچ نوار ECG در این پروژه به‌صورت آماده ذخیره نشده است. زنجیرهٔ تولید سیگنال چنین است:'),
      h('ol', { style: 'margin:0 0 10px;padding-inline-start:18px;line-height:2.1' },
        LI('زمان‌بندی ریتم: مجموعه‌ای از ضربان‌ها با زمان شروع P و QRS ساخته می‌شود.'),
        LI('منابع دایپل: هر ضربان به چند مولد با زمان، پهنا، دامنه و جهت تبدیل می‌شود (دهلیز، سپتوم، بطن راست، بطن چپ، بازوی پایه، رپلاریزاسیون).'),
        LI('جمع برداری: برای هر نمونهٔ زمانی، مجموع این مولدها بردار دوقطبی قلب P(t) را می‌سازد.'),
        LI('هندسهٔ لید: از محل الکترودها روی تنه، بردار هر لید محاسبه می‌شود.'),
        LI('تصویر: پتانسیل هر لید = P(t)·L؛ پس تغییر محور، الکترود یا سرعت هدایت، همهٔ لیدها را سازگار تغییر می‌دهد.'),
        LI('آرتیفکت: نوسان خط پایه، نویز عضلانی و اختیاری تداخل ۵۰ هرتز.')),
      h('div.note', {},
        h('h4', {}, 'مبنای علمی'),
        h('div.small.muted', { style: 'line-height:1.9' },
          'فرض دایپل معادل (Einthoven) و تصحیح آن برای حجم‌رسانای محدود تنه (Burger و van Milaan)؛ توالی فعال‌سازی بطنی بر پایهٔ Durrer و Sodi-Pallares؛ دامنه‌ها و محدوده‌های طبیعی بر پایهٔ AHA/ACCF/HRS (۲۰۰۷ و ۲۰۰۹).'))));

  /* ---------------- 2. module status ---------------- */
  const p2 = panel('وضعیت ماژول‌ها (نسخهٔ v3.0)', 'Real Media + Harrison 22nd',
    statusRow('مدل ریتم و مورفولوژی', '۲۰ ریتم، ۴۰ الگو، ۱۹ لید، ۲۲ الگوی دارای مقلد', 'ok'),
    statusRow('سمع قلب بالینی (Real Audio)', '۱۶ ضبط واقعی (PhysioNet, Yaseen, UW, Wikimedia) + فیلتر Bell/Diaphragm', 'ok'),
    statusRow('آناتومی، جراحی و تصویربرداری', '۷ نمای واقعی (اتوپسی، ۴ حفره، مثلث کُخ، CABG) + Echo/CMR/CXR/CTA', 'ok'),
    statusRow('کت‌لب C-Arm و فیزیک پرتو', 'چالش کور، دوز DAP، Dominance، Ramus، گراف CABG + گالری واقعی', 'ok'),
    statusRow('بیمار مجازی اورژانس', '۶ بیمار شامل تله‌های مهلک دیسکسیون نوع A و تامپوناد', 'ok'),
    statusRow('بانک کیس و آزمون', '۲۷۸ کیس (رفع باگ answer:0) + راهنمای دو مرحله‌ای Drills', 'ok'),
    statusRow('ذخیرهٔ پیشرفت و آفلاین PWA', 'محلی در مرورگر · Ctrl+K جستجوی سراسری', 'ok'));

  /* ---------------- 3. resources ---------------- */
  const p3 = panel('برای تکمیل به چه منابعی نیاز دارم؟', 'درخواست مشخص',
    h('div.small', {},
      PARA('دو ویدئوی انیمیشن فعالیت الکتریکی، اطلس جامع ECG/لیدها، اپلیکیشن مرجع و کتاب‌های تفسیر که معرفی کردید، در فضای کاری این پروژه موجود نیستند؛ آنچه ساخته شده بر پایهٔ منابع علمی مرجع و استانداردهای منتشرشده است. برای ارتقای محتوا این موارد بیشترین کمک را می‌کنند:'),
      h('ul', { style: 'margin:0 0 10px;padding-inline-start:18px;line-height:2.1' },
        LI('یک کتاب تفسیر مقدماتی: Hampton & Adlam، ECG Made Easy ویرایش ۱۰ (۲۰۲۴) یا Dubin ویرایش ۶.'),
        LI('یک مجموعهٔ کیس: 160 ECG Cases (۲۰۲۴) یا Mattu & Brady جلد ۱ (۲۰۲۴).'),
        LI('یک مرجع تخصصی: Goldberger یا Chou’s برای دامنه‌ها و معیارها.'),
        LI('ویدئوها و اپلیکیشن مرجع (فایل یا لینک) برای تطبیق سبک روایت.')),
      h('div.note.warn', {},
        h('h4', {}, 'توجه حقوقی'),
        h('div.small.muted', { style: 'line-height:1.9' },
          'کتاب‌ها فقط برای استخراج دانش به‌کار می‌روند: متن‌ها بازنویسی می‌شوند و همهٔ نوارها با مدل خودمان تولید می‌شوند؛ هیچ تصویر یا نوار اسکن‌شده‌ای از کتاب‌ها در محصول قرار نمی‌گیرد.'))));

  /* ---------------- 4. limitations ---------------- */
  const p4 = panel('محدودیت‌ها و صداقت علمی', 'بدانید که…',
    h('ul', { style: 'margin:0;padding-inline-start:18px;line-height:2.1' },
      LI('مدل دایپل تقریبی است و همهٔ جزئیات نوار بیماران واقعی را بازتولید نمی‌کند.'),
      LI('تفسیر خودکار صرفاً آموزشی است و جای تشخیص بالینی را نمی‌گیرد.'),
      LI('اندازه‌گیری خودکار در ضربان‌های بالا که P با T قبلی ادغام می‌شود خطا دارد؛ مرجع نمایش، نشانه‌گذاری خود مدل است.'),
      LI('تصویرگری آناتومی نسخهٔ اول است و برای رسیدن به سطح اطلس چاپی به بازنگری هنری بیشتری نیاز دارد.'),
      LI('همهٔ محاسبات محلی در مرورگر انجام می‌شود؛ هیچ داده‌ای ارسال نمی‌شود.')));

  /* ---------------- 5. architecture ---------------- */
  const arch = [
    'js/core/    مدل علمی: ریتم، مورفولوژی، هندسه، موتور، اندازه‌گیری، تفسیر',
    'js/data/    دادهٔ آناتومی، الگوها، کیس‌ها، پرسش‌ها',
    'js/ui/      کیت رابط، کاغذ ECG، ویجت‌های برداری',
    'js/views/   هر بخش یک ماژول مستقل با mount/destroy',
    'tests/      آزمون خودکار موتور',
  ].join('\n');
  const p5 = panel('معماری و توسعهٔ آینده', 'Modular by design',
    h('pre', {
      style: 'background:rgba(255,255,255,.03);padding:12px;border-radius:10px;overflow:auto;direction:ltr;text-align:left;line-height:1.8;font-size:11.5px;margin:0 0 10px',
    }, arch),
    h('div.small.muted', { style: 'line-height:1.9' },
      'افزودن آزمایشگاه‌های آیندهٔ رادیولوژی و سونوگرافی فقط نیاز به یک مسیر ناوبری و یک ماژول view دارد؛ هستهٔ علمی و کیت رابط مشترک می‌ماند.'));

  /* ---------------- 6. references ---------------- */
  const refs = [
    'Kligfield P, et al. Recommendations for the standardization and interpretation of the electrocardiogram. Circulation. 2007;115:1306-1324.',
    'Rautaharju PM, et al. AHA/ACCF/HRS recommendations, Part IV: ST segment, T and U waves, QT interval. Circulation. 2009.',
    'Durrer D, et al. Total excitation of the isolated human heart. Circulation. 1970;41:899-912.',
    'Sodi-Pallares D, Calder RM. New Bases of Electrocardiography. Mosby; 1956.',
    'Burger HC, van Milaan JB. Heart-vector and leads. Br Heart J. 1946-1948.',
    'Gima K, Rudy Y. Ionic current basis of electrocardiographic waveforms. Circ Res. 2002;90:889-896.',
    'Grant RP. Left axis deviation. Circulation. 1957.',
    'Hampton J, Adlam D. The ECG Made Easy. 10th ed. Elsevier; 2024.',
    'Goldberger AL, et al. Clinical Electrocardiography. 9th ed.',
    'Harrison TR, et al. Harrison\'s Principles of Internal Medicine. 21st ed. McGraw-Hill; 2022 — مرجع اصلی بالینی برای محتوا، الگوریتم‌ها و اعداد طلایی کیس‌ها (CHA₂DS₂-VASc، بار PVC، کد کتاب).',
  ];
  const p6 = panel('منابع علمی', 'References',
    h('ul', { style: 'margin:0;padding-inline-start:18px;line-height:1.9;direction:ltr;text-align:left;font-size:12px' },
      ...refs.map((r) => h('li', { style: 'margin-bottom:6px' }, r))));

  const backupFile = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });

  const p7 = panel('backup و restore داده‌ها', 'ت menyimpan و انتقال',
    h('div.col', { style: 'gap:10px' },
      h('div.small', { style: 'line-height:1.8' },
        'تمام پیشرفت شما (مرور SRS، پیشرفت کیس، نمرهٔ آزمون، زبان) به‌صورت محلی در مرورگر ذخیره می‌شود. با backing up، می‌توانید داده‌ها را به دیگر مرورگر یا دستگاه منتقل کنید.'),
      h('div.row', { style: 'gap:8px' },
        h('button.btn.primary', {
          onclick: async () => {
            try {
              const json = await Store.exportJSON();
              const blob = new Blob([json], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = h('a', { href: url, download: 'heartecg-backup.json' });
              document.body.appendChild(a);
              a.click();
              a.remove();
              URL.revokeObjectURL(url);
              toast('backup با موفقیت دانلود شد', 'ok');
            } catch (e) {
              toast('خطای backup: ' + e, 'warn');
            }
          },
        }, '⬇ Backup (دانلود JSON)'),
        h('button.btn.ghost', { onclick: () => backupFile.click() }, '⬆ Restore (بارگذاری)'),
        backupFile),
      h('div.note', { style: 'margin-top:4px' },
        h('div.small.muted', { style: 'line-height:1.7' },
          'Restore: فایل JSON backup را انتخاب کنید تا پیشرفت شما بازسازی شود. این عمل داده‌های فعلی رایج جابه‌جا نمی‌کند؛ فقط افزوده می‌شود.'))));

  backupFile.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await Store.importJSON(text);
      if (res.ok) {
        toast(`${res.count} آیتم restore شد`, 'ok');
        location.reload();
      } else {
        toast('خطا در restore: ' + res.error, 'warn');
      }
    } catch (err) {
      toast('خطا در خواندن فایل', 'warn');
    }
    e.target.value = '';
  });

  root.append(h('div.grid.g2', {}, p1, h('div.col', {}, p2, p3), p4, p5, h('div.col', {}, p6, p7)));
  return {};
}
