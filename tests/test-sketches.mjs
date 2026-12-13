/* راستی‌آزمایی رفتاری گالری اسکچ‌نوت (jsdom)
   برای هر ۶ صفحه (آرشیو + ۵ درس) می‌سنجد:
     ۱) هر کارت یک .sk-item با دکمهٔ بازکردن لایت‌باکس است
     ۲) کلیک کارت → لایت‌باکس باز می‌شود و عنوان «… — ۱ از N» دارد
     ۳) پینچ دو انگشت (Pointer Events) تصویر را واقعاً زوم می‌کند
     ۴) هیچ دکمهٔ زوم (+, −, «اندازهٔ صفحه») در نوار لایت‌باکس نیست
     ۵) هیچ لینک .html داخل کارت‌ها نیست — کارت‌ها و «PNG اصلی» مستقیم به PNG می‌روند
     ۶) هیچ خطای اجرایی در صفحه رخ نمی‌دهد

اجرا:
    cd tests && npm install jsdom && node test-sketches.mjs
*/
import { JSDOM } from "jsdom";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SETS = ["infectious", "surgery", "ent", "urology", "orthopedics"];
const EXPECTED = { index: 156, infectious: 47, surgery: 29, ent: 32, urology: 28, orthopedics: 20 };
const ZOOM_BTN = /[+＋−]|بزرگ‌تر|کوچک‌تر|اندازه|zoom/i;

let failed = 0;
const check = (ok, label) => {
  console.log(`  ${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failed++;
};

for (const page of ["index", ...SETS]) {
  const file = path.join(ROOT, "content/sketches", `${page}.html`);
  console.log(`\n▸ ${page}.html`);
  const dom = new JSDOM(fs.readFileSync(file, "utf8"), {
    runScripts: "dangerously",
    pretendToBeVisual: true,
    url: "http://localhost/sketches/x.html",
  });
  const { window } = dom;
  const { document } = window;
  const errors = [];
  window.addEventListener("error", (e) => errors.push(e.message));
  await new Promise((r) => setTimeout(r, 120));

  const items = [...document.querySelectorAll(".sk-item")];
  check(items.length === EXPECTED[page], `تعداد کارت‌ها ${items.length} (انتظار ${EXPECTED[page]})`);
  check(
    items.every((it) => it.querySelector(".sk-item__btn") && it.querySelector(".sk-item__png a[href$='.png']")),
    "هر کارت دکمهٔ بازکردن + لینک مستقیم PNG دارد",
  );
  check(
    !items.some((it) => [...it.querySelectorAll("a")].some((a) => /\.html($|[#?])/.test(a.getAttribute("href") || ""))),
    "هیچ لینک .htmlی داخل کارت‌ها نیست (بدون صفحهٔ واسطه)",
  );

  // لایت‌باکس
  const lb = document.querySelector("[data-sk-lb]");
  items[0].querySelector(".sk-item__btn").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  check(lb.hasAttribute("open"), "کلیک کارت لایت‌باکس را باز می‌کند");
  const title = document.querySelector("[data-sk-title]").textContent;
  check(new RegExp(`۱ از ${EXPECTED[page] === 156 ? "۱۵۶" : `[۰-۹]+`}`).test(title), `عنوان شامل شمارهٔ تصویر: «${title.slice(0, 48)}…»`);

  const buttons = [...document.querySelectorAll(".sk-lb__bar button")].map((b) => (b.textContent || "").trim());
  check(!buttons.some((b) => ZOOM_BTN.test(b)), `بدون دکمهٔ زوم (دکمه‌ها: ${buttons.join(" · ")})`);

  // پینچ: چیدمان ثابت تا clamp کار کند
  const stage = document.querySelector("[data-sk-stage]");
  const im = document.querySelector("[data-sk-img]");
  const rect = (w, h) => ({ left: 0, top: 0, width: w, height: h, right: w, bottom: h });
  stage.getBoundingClientRect = () => rect(800, 600);
  Object.defineProperty(stage, "clientWidth", { value: 800 });
  Object.defineProperty(stage, "clientHeight", { value: 600 });
  im.getBoundingClientRect = () => ({ left: 100, top: 0, width: 600, height: 600, right: 700, bottom: 600 });
  Object.defineProperty(im, "clientWidth", { value: 600 });
  Object.defineProperty(im, "clientHeight", { value: 600 });
  const fire = (type, ptrs) =>
    ptrs.forEach(([id, x, y]) => {
      const e = new window.Event(type, { bubbles: true, cancelable: true });
      Object.assign(e, { pointerId: id, clientX: x, clientY: y, pointerType: "touch", button: 0, isPrimary: id === 1 });
      stage.dispatchEvent(e);
    });
  const before = im.getAttribute("style") || "";
  fire("pointerdown", [[1, 300, 300], [2, 500, 300]]);
  fire("pointermove", [[1, 300, 300], [2, 700, 300]]);
  const after = im.getAttribute("style") || "";
  fire("pointerup", [[1, 300, 300], [2, 700, 300]]);
  check(/scale\(([2-9]|1\.[2-9])/.test(after) && before !== after, `پینچ دو انگشت زوم کرد (${(after.match(/scale\([^)]*\)/) || [])[0] || "—"})`);

  // دوبار-کلیک = بزرگ‌نمایی میان‌بر دسکتاپ (نه دکمه)
  stage.dispatchEvent(new window.MouseEvent("dblclick", { bubbles: true, clientX: 400, clientY: 300 }));
  check(/scale/.test(im.getAttribute("style") || ""), "دوبار-کلیک میان‌بر زوم است");

  check(errors.length === 0, `بدون خطای اجرایی${errors.length ? " — " + errors.join("; ") : ""}`);
  window.close();
}

console.log(failed ? `\n✗ ${failed} مورد شکست خورد` : "\n✓ همهٔ راستی‌آزمایی‌های اسکچ‌نوت پاس شدند");
process.exit(failed ? 1 : 0);
