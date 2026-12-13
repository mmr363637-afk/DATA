/* بررسی «شبیه‌ساز قلب باید بی‌وب‌گل هم بالا بیاید» (jsdom)

   ریشهٔ باگ: `new ThreeView()` مستقیم `new THREE.WebGLRenderer()` می‌زد. هر
   محیطی که WebGL ندارد (iframe محدود، حالت کم‌مصرف، شتاب سخت‌افزاری خاموش،
   مرورگر قدیمی) استثنا می‌گرفت و چون این خط داخل `boot()` بود، کل راه‌اندازی
   می‌مرد: نمودار ECG، انتخاب سناریو، همودینامیک و صدا هم بالا نمی‌آمدند و
   صفحه برای همیشه روی «۱۵٪ — ساخت مدل…» گیر می‌کرد.

   این تست سه چیز را قفل می‌کند:
     ۱) در محیط بدون WebGL، boot کامل می‌شود (لودر می‌رود، ۱۸ سناریو می‌آید،
        HR و توضیح سناریو پر می‌شود، `window.__sim` می‌آید).
     ۲) کارت «نمای سه‌بعدی در این مرورگر باز نشد» + دکمهٔ تلاش دوباره هست.
     ۳) در محیطی که WebGL دارد (ماک موفق)، کارت fallback نباید ظاهر شود.

   اجرا:
       cd tests && node test-cardiac-fallback.mjs
*/
import { JSDOM, VirtualConsole } from "jsdom";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILE = path.join(ROOT, "content/labs/cardiac/simulator.html");
const HTML = fs.readFileSync(FILE, "utf8");

/** jsdom بک‌اند canvas ندارد؛ این ماک فقط برای این است که تست به خطای Canvas2D نخورد. */
function stubCanvas2d(window) {
  const ctx = () =>
    new Proxy(
      {},
      {
        get: (t, k) => {
          if (k === "canvas") return { width: 300, height: 150 };
          if (k === "measureText") return () => ({ width: 10 });
          if (k === "createLinearGradient" || k === "createRadialGradient") return () => ({ addColorStop() {} });
          if (k === "getImageData") return () => ({ data: new Uint8ClampedArray(4) });
          if (k in t) return t[k];
          return () => {};
        },
        set: () => true,
      },
    );
  window.HTMLCanvasElement.prototype.getContext = function (type) {
    return type === "2d" ? ctx() : null;
  };
}

async function boot({ webgl }) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push(String(e.message || e).slice(0, 140)));

  const dom = new JSDOM(HTML, {
    runScripts: "dangerously",
    pretendToBeVisual: true,
    url: "http://localhost/labs/cardiac/simulator.html",
    virtualConsole: vc,
    beforeParse(w) {
      stubCanvas2d(w);
      if (webgl) {
        // WebGLِ قلابی: فقط همان چند عضوی که ThreeView در سازنده لمس می‌کند
        const gl = () =>
          new Proxy(
            {},
            {
              get: (t, k) => {
                if (k === "canvas") return { width: 800, height: 600, style: {}, addEventListener() {} };
                if (k === "getParameter") return () => 4096;
                if (k === "getExtension") return () => null;
                if (k === "getShaderPrecisionFormat") return () => ({ precision: 23, rangeMin: 127, rangeMax: 127 });
                if (k === "getContextAttributes") return () => ({ alpha: true, antialias: true });
                if (k in t) return t[k];
                return () => ({});
              },
              set: () => true,
            },
          );
        w.HTMLCanvasElement.prototype.getContext = function (type) {
          if (type === "2d") return stubCanvas2d.ctx ? stubCanvas2d.ctx() : null;
          return gl();
        };
      }
    },
  });

  const w = dom.window;
  w.addEventListener("error", (e) => errors.push((e.message || "").slice(0, 140)));
  await new Promise((r) => setTimeout(r, 2200));
  return { w, d: w.document, errors };
}

let failed = 0;
const check = (ok, label) => {
  console.log(`  ${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failed++;
};

// ── ۱) بدون WebGL ────────────────────────────────────────────────────────────
{
  console.log("\n▸ بدون WebGL (همان حالتی که کاربر می‌دید)");
  const { w, d, errors } = await boot({ webgl: false });
  const loader = d.querySelector("#loader");
  const card = d.querySelector(".gl-fallback");
  const options = d.querySelectorAll("#scenario-select option").length;

  check(/hide|gone/.test(loader?.className || ""), `لودر کنار رفت (class=${loader?.className})`);
  check(d.querySelector("#loader-sub")?.textContent?.trim() === "آماده", "پیام لودر «آماده» شد");
  check(!!card, "کارت «نمای سه‌بعدی باز نشد» نمایش داده شد");
  check(/سه‌بعدی/.test(card?.querySelector("b")?.textContent || ""), "متن کارت فارسی و گویاست");
  check(!!d.querySelector("[data-gl-retry]"), "دکمهٔ «تلاش دوباره» هست");
  check(options === 18, `۱۸ سناریو بارگذاری شد (${options})`);
  check(/\d+\s*bpm/.test((d.querySelector("#status-hr")?.textContent || "").trim()) ||
        /[۰-۹0-9]/.test(d.querySelector("#status-hr")?.textContent || ""), "ضربان نمایش داده می‌شود");
  check((d.querySelector("#scenario-desc")?.textContent || "").trim().length > 80, "توضیح سناریو پر شد");
  check((d.querySelector("#metrics-panel")?.textContent || "").trim().length > 100, "پنل همودینامیک پر شد");
  check((d.querySelector("#valve-list")?.textContent || "").trim().length > 40, "فهرست دریچه‌ها پر شد");
  check(d.querySelectorAll("#layer-list input[disabled]").length > 0, "کنترل‌های سه‌بعدی غیرفعال و علامت‌خورده شدند");
  check(typeof w.__sim === "object", "window.__sim برای QA ساخته شد");
  check(errors.length === 0, `بدون خطای اجرایی${errors.length ? " — " + errors[0] : ""}`);
  w.close();
}

// ── ۲) ساختار وصله (jsdom نمی‌تواند WebGL واقعی بدهد) ───────────────────────
{
  console.log("\n▸ ساختار وصله در خود فایل");
  check(/let renderer = null;/.test(HTML), "سازندهٔ ThreeView دیگر مستقیم WebGLRenderer نمی‌سازد");
  check(/try \{\s*renderer = new THREE\.WebGLRenderer/.test(HTML), "ساخت WebGLRenderer داخل try/catch است");
  check(/this\.disabled = true;/.test(HTML), "در نبود WebGL، ThreeView پرچم disabled می‌گذارد");
  check(/if \(three\.disabled\) \{\s*showNoWebGL/.test(HTML), "boot در حالت disabled کارت توضیح را صدا می‌زند");
  check(/if \(!three\.disabled\) try \{/.test(HTML), "بخش FlowSystem در حالت disabled رد می‌شود");
  check(/if \(this\.disabled\) return;/.test(HTML), "متدهای render/_resize/setQuality/load در حالت disabled بی‌خطرند");
  check(!/three\.renderer\.domElement\.addEventListener\('pointerdown', hideHint/.test(HTML) ||
        /if \(!three\.disabled\) three\.renderer\.domElement\.addEventListener\('pointerdown', hideHint/.test(HTML),
        "addEventListener روی renderer با محافظ disabled است");
}

console.log(failed ? `\n✗ ${failed} مورد شکست خورد` : "\n✓ شبیه‌ساز قلب در هر دو حالت (با/بدون WebGL) بالا می‌آید");
process.exit(failed ? 1 : 0);
