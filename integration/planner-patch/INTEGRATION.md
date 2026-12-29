# اتصال Planner — نمایش مستقیم PNG اسکچ‌نوت با پینچ‌زوم

این پوشه پچِ آماده برای ریپوی `mmr363637-afk/planner` است (منبع: برنچ `main`، نسخهٔ ۱.۲۷.۵).
در نشستِ فعلی فقط روی برنچ همین ریپوی `DATA` کار می‌شود؛ بنابراین پچ این‌جا آماده شده تا
در یک PR جدا (فقط ۵ فایل) روی Planner اعمال شود.

## چه چیزی تغییر می‌کند؟

مخزن `DATA` از این نسخه، در `sketches/sketch-manifest.json` برای هر مجموعه یک فهرستِ
تختِ `items` هم منتشر می‌کند:

```json
"sets": {
  "ent": {
    "count": 32,
    "items": [
      {
        "slug": "01-ent01-patient-imaging-heme",
        "png": "content/sketches/img/ent/01-ent01-patient-imaging-heme.png",
        "title": "ارزیابی بیمار، تصویربرداری سر و گردن و هماتولوژی",
        "kicker": "درس ۱",
        "lesson": "ent/01-1-0-to-1-2-patient-approach-imaging-hematology.html",
        "w": 3960, "h": 4008, "bytes": 416607
      }
    ]
  }
}
```

Planner باید همین `items` را بخواند و **خودِ PNG** را در پنجرهٔ تمام‌صفحه نشان دهد؛
هیچ iframeی از صفحهٔ گالری و هیچ صفحهٔ HTML واسطه‌ای در کار نیست (صفحه‌های تک‌تصویرِ
قبلی در `DATA` حذف شده‌اند).

## فایل‌های این پچ

| فایل | مقصد در Planner | تغییر |
|---|---|---|
| `contentHub.ts` | `src/lib/contentHub.ts` | خواندن `items`، نرمال‌سازی، `sketchPngUrl()`، `sketchItems()`، `sketchHasDirectPng()`، رنگ/آیکون سه مجموعهٔ تازه (جراحی، اورولوژی، ENT) و اصلاح hue ارتوپدی به ۱۶ |
| `types.ts` | `src/types.ts` | `SketchItemMeta` + `items?` در `SketchSetMeta` |
| `ContentHub.tsx` | `src/components/ContentHub.tsx` | کارت هر مجموعه دکمهٔ «بازکردن تصاویر» + نوار پیش‌نمایش ۸ PNG؛ خوانندهٔ تمام‌صفحه به‌جای iframe، `PinchZoomImage` با خود PNG؛ فهرست/بعدی-قبلی |
| `SketchPinchViewer.tsx` | `src/components/SketchPinchViewer.tsx` (تازه) | نمایش PNG با پینچ دو انگشت، جابه‌جایی، دوبار-ضربه و چرخ ماوس — **بدون هیچ دکمهٔ زوم**؛ کشیدن افقی در حالت جا‌شده = تصویر بعد/قبل |
| `content-hub.test.tsx` | `src/__tests__/content-hub.test.tsx` | تست‌ها با رفتار تازه هم‌خط شدند: نبودِ iframe، `src` برابر خود PNG، نبودِ دکمهٔ زوم، مجموعهٔ تازهٔ ENT |

## اعمال

```bash
git clone https://github.com/mmr363637-afk/planner.git && cd planner
git switch -c feat/sketches-direct-png-pinch-zoom
cp /path/to/DATA/integration/planner-patch/SketchPinchViewer.tsx src/components/
cp /path/to/DATA/integration/planner-patch/contentHub.ts      src/lib/
cp /path/to/DATA/integration/planner-patch/types.ts           src/
cp /path/to/DATA/integration/planner-patch/ContentHub.tsx      src/components/
cp /path/to/DATA/integration/planner-patch/content-hub.test.tsx src/__tests__/
npm ci
npm run typecheck
npx vitest run src/__tests__/content-hub.test.tsx
git add -A && git commit -m "feat(sketches): direct PNG viewer with pinch-zoom, no zoom buttons" && git push -u origin HEAD
gh pr create --title "feat(sketches): PNG مستقیم با پینچ‌زوم" --body "..."
```

## نکته‌های رفتاری

- **پینچ دو انگشت** روی خود تصویر (Pointer Events؛ `touch-action: none`)؛ زوم حول نقطهٔ
  بین دو انگشت، دامنهٔ ۱× تا ۸×.
- **تک‌انگشتی** وقتی زوم شده جابه‌جا می‌کند؛ وقتی در اندازهٔ جا شدن است، کشیدن افقی
  (< ۶۰px) تصویر بعد/قبل را می‌آورد. کلیدهای ← → هم کار می‌کنند.
- **هیچ دکمهٔ + / − / «اندازهٔ صفحه»** وجود ندارد؛ روی دسکتاپ دوبار-کلیک و چرخ ماوس
  جایگزین لمسی‌اند.
- «↗ PNG» فایل خام را در تب تازه باز می‌کند (همان چیزی که مستقیم در مخزن است).
- ثبت زمان مطالعه، «تمام شد»، اتصال به مبحث و کشِ آفلاین مانیفست همان‌طور که بودند کار
  می‌کنند؛ فقط منبع نمایش عوض شده است.
- گالری HTMLِ مخزن (صفحه‌های `sketches/<subject>.html`) هم بدون تغییر مسیر باقی است؛
  دکمهٔ «↗» در کارت مجموعه همان را در تب تازه باز می‌کند — ولی مسیر پیش‌فرضِ داخل اپ
  اکنون خود PNG است.

## هماهنگی آزمایشگاه قلب با CardioLab (جایگزینی شبیه‌ساز تک‌فایلی)

در مخزن DATA شبیه‌ساز تک‌فایلی قلب (`labs/cardiac/simulator.html`، ۱۸ سناریو) با بستهٔ
چندفایلی **CardioLab** (آزمایشگاه مجازی قلب و ECG) جایگزین شده است. قرارداد اپ با
مانیفست عوض نشده و این پچ فقط همان را به‌روز می‌کند:

- **کلید آزمایشگاه همان `cardiac` است**؛ پس پیشرفت کاربر (`lab:cardiac`)، زمان مطالعه و
  اتصال به مباحث قلب (`cardiology-nematpour`، `internal-cecil`) دست‌نخورده می‌مانند.
- ردیف مانیفست (`labs/labs-manifest.json`) حالا `type: "modular-pwa"` با
  `entry === app === "cardiac/index.html"` است؛ یعنی کارت مستقیم برنامه را در قاب باز
  می‌کند و دکمهٔ جداگانهٔ «معرفی» ندارد (دقیقاً مثل PulmoLab). مسیرها مثل همیشه از
  مانیفست خوانده می‌شوند و هیچ‌جا در اپ hardcode نیستند.
- شمارش‌ها از مانیفست می‌آیند: `counts.cases = 310` (همان «سناریو» در کارت) و شمارندهٔ
  تازهٔ `counts.patterns = 63` با چیپ «۶۳ الگوی ECG» در کارت نشان داده می‌شود.
- عنوان نمایشی در `LAB_INFO.cardiac` به نام خود برنامه («آزمایشگاه مجازی قلب و ECG» /
  Cardiac Observatory) و بلرب تازه به‌روز شده؛ آیکون، hue و `appSubjectKeys` همان قبلی‌اند.
- تست `content-hub.test.tsx` با مانیفست واقعی تازه هم‌خط شده (بازشدن مستقیم
  `labs/cardiac/index.html` در قاب + چیپ‌های شمارش).
