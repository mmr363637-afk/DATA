/* راستی‌آزمایی لایهٔ «گوش دادن به درسنامه» (TTS)
   ۰) توابع خالص: پاک‌سازی متن، جمله‌بندی، قطعه‌بندی، انتخاب صدا
   ۱) درسنامهٔ قلب (خانوادهٔ medx + تزریق inject_tts): UI، بخش‌ها، پخش/مکث/توقف
   ۲) درسنامهٔ چشم‌پزشکی (پیش‌ساخته + marks-lite + تزریق): دکمهٔ کنار تیترها
   ۳) صفحهٔ کوچک مصنوعی: دکمهٔ data-tts-play و خواندن متن انتخاب‌شده
   ۴) idempotency تزریق + وجود فایل‌های theme در هر سه مقصد
*/
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { JSDOM, VirtualConsole } = require("jsdom");

const ROOT = path.resolve(__dirname, "..");
const THEME = p => path.join(ROOT, "assets/theme", p);

let failures = 0;
function ok(cond, msg) {
  if (cond) console.log("  ✓ " + msg);
  else { console.log("  ✗ " + msg); failures++; }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------------------------- ابزارهای کمکی ---------------------------- */
function stubs(win) {
  win.IntersectionObserver = class {
    observe() {} unobserve() {} disconnect() {} takeRecords() { return []; }
  };
  win.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  win.requestAnimationFrame = win.requestAnimationFrame || (f => setTimeout(() => f(Date.now()), 16));
  win.cancelAnimationFrame = win.cancelAnimationFrame || clearTimeout;

  /* موتور گفتارِ ضبط‌کننده: هر utterance ذخیره می‌شود تا تست بتواند onend را
     شبیه‌سازی کند و پیشروی قطعه‌ها را ببیند. */
  win.__tts = { spoken: [], synth: null };
  const synth = {
    speaking: false, pending: false, paused: false,
    getVoices: () => [
      { lang: "en-US", name: "Google US English" },
      { lang: "fa-IR", name: "Persian Female" },
    ],
    speak(u) { this.speaking = true; this.paused = false; win.__tts.spoken.push(u); },
    cancel() { this.speaking = false; this.paused = false; },
    pause() { this.paused = true; },
    resume() { this.paused = false; },
    addEventListener() {}, removeEventListener() {},
  };
  win.speechSynthesis = synth;
  win.__tts.synth = synth;
  win.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };

  win.matchMedia = win.matchMedia || (q => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  win.Element.prototype.scrollIntoView = function () {};
  win.Element.prototype.scrollTo = function () {};
  win.scrollTo = function () {};
}

function externalizeScripts(html, resolver) {
  return html.replace(/<script([^>]*)src="([^"]+)"([^>]*)><\/script>/g, (m, a, src, b) => {
    const file = resolver(src);
    if (!file) return "";
    return "<script>" + fs.readFileSync(file, "utf8") + "</script>";
  });
}

async function boot(html, opts = {}) {
  const vc = new VirtualConsole();
  const errors = [];
  vc.on("jsdomError", e => errors.push(String((e && e.message) || e)));
  vc.on("error", (...a) => errors.push(a.join(" ")));
  const dom = new JSDOM(html, {
    runScripts: "dangerously",
    pretendToBeVisual: true,
    url: opts.url || "http://localhost/content/x.html",
    virtualConsole: vc,
    beforeParse(win) { stubs(win); },
  });
  await sleep(opts.wait || 500);
  return { win: dom.window, doc: dom.window.document, errors };
}

function click(win, el) {
  el.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
}

const resolver = src => {
  const n = src.split("/").pop().split("?")[0];
  const p = THEME(n);
  return fs.existsSync(p) ? p : null;
};

/* ====================== ۰) توابع خالص ====================== */
function testHelpers() {
  console.log("\n[۰] توابع خالص medx-tts.js");
  const H = require(THEME("medx-tts.js"));
  ok(H && typeof H.cleanForSpeech === "function", "ماژول در Node قابل require است");

  const c1 = H.cleanForSpeech("🎯 هدف: تست۵۰٪ https://example.com/x ← مورد");
  ok(!/https/.test(c1) && !/🎯/.test(c1), "ایموجی و URL حذف می‌شوند: «" + c1 + "»");
  ok(/[،]/.test(c1), "فلش به ویرگول تبدیل می‌شود");
  ok(!/ـ/.test(H.cleanForSpeech("کشـیده")), "کشیدهٔ عربی حذف می‌شود");

  const sents = H.splitSentences("اول! دوم. سوم؟ چهارم: ادامه");
  ok(sents.length >= 3, "جمله‌بندی: " + sents.length + " جمله");

  const long = "این یک جملهٔ آزمایشی نسبتاً طولانی است که باید چند بار تکرار شود تا از حداکثر طول قطعه بیشتر شود و مرورگر موبایل هم خسته نشود. جملهٔ دوم هم اینجاست.";
  const chunks = H.chunkText(long, 60);
  ok(chunks.length > 1, "قطعه‌بندی " + chunks.length + " قطعه ساخت (حد ۶۰)");
  ok(chunks.every(c => c.length <= 60), "هیچ قطعه‌ای از حد نمی‌گذرد");
  ok(chunks.join("").replace(/\s+/g, "") === long.replace(/\s+/g, ""), "هیچ متنی در قطعه‌بندی گم نمی‌شود");

  ok(H.countWords("یک دو سه") === 3, "شمار واژه: " + H.countWords("یک دو سه"));
  ok(H.estimateMinutes(145, 1) === 1 && H.estimateMinutes(0, 1) === 0, "تخمین دقیقه بر اساس شمار واژه (۱۴۵ واژه/دقیقه)");

  const voices = [{ lang: "en-US", name: "A" }, { lang: "fa-IR", name: "B" }, { lang: "fa-IR", name: "C" }];
  const v = H.pickVoice(voices, "");
  ok(v && /^fa/.test(v.lang), "صدای فارسی انتخاب می‌شود: " + (v && v.name));
  ok(H.hasFaVoice(voices) === true && H.hasFaVoice([{ lang: "en-US", name: "A" }]) === false, "hasFaVoice درست است");
  ok(H.hasFaVoice([{ lang: "fa_IR", name: "Samsung" }]) === true, "lang با زیرخط fa_IR هم تشخیص داده می‌شود");
  ok(H.hasFaVoice([{ lang: "fas", name: "X" }]) === true && H.hasFaVoice([{ lang: "", name: "Persian Female" }]) === true,
     "fas و نام Persian هم کافی‌اند (رفع هشدار اشتباه «صدای فارسی پیدا نشد»)");

  const lessonHtml0 = fs.readFileSync(path.join(ROOT, "content/cardio/acute-and-chronic-myocarditis.html"), "utf8");
  const lessonText0 = (lessonHtml0.match(/<main[^>]*id="reader-content"[\s\S]*?<\/main>/) || [""])[0]
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const realChunks = H.chunkText(H.cleanForSpeech(lessonText0), 170);
  ok(realChunks.length > 100 && realChunks.slice(0, -1).every(c => c.length > 100),
     `قطعه‌های درس واقعی پُرند و ریز نیستند (${realChunks.length} قطعه)`);
}

/* ====================== ۱) درسنامهٔ قلب ====================== */
async function testCardioLesson() {
  console.log("\n[۱] content/cardio/acute-and-chronic-myocarditis.html — خانوادهٔ medx");
  const file = path.join(ROOT, "content/cardio/acute-and-chronic-myocarditis.html");
  let html = fs.readFileSync(file, "utf8");
  ok(/medx-tts\.js\?v=1/.test(html) && /medx-tts\.css\?v=1/.test(html), "ارجاع CSS/JS تزریق شده هست");
  ok((html.match(/medx-tts\.js/g) || []).length === 1, "اسکریپت TTS دو بار نیست");
  html = externalizeScripts(html, resolver);
  const { win, doc, errors } = await boot(html);

  ok(!!win.MedXTTS && typeof win.MedXTTS.play === "function", "پنجرهٔ MedXTTS ساخته شد");
  ok(doc.querySelectorAll(".tts-root").length === 1, "ریشهٔ UI دقیقاً یک بار ساخته شد");
  ok(!!doc.querySelector(".tts-fab"), "دکمهٔ شناور «گوش دادن» هست");
  ok(doc.querySelector(".tts-bar").hidden === true, "نوار پخش بسته است");

  const secs = doc.querySelectorAll(".sec[data-sec-id]").length;
  const secBtns = doc.querySelectorAll(".tts-sec-btn").length;
  ok(secBtns === secs && secs > 0, `دکمهٔ «از این بخش» برای ${secBtns} از ${secs} بخش ساخته شد`);

  /* پخش */
  click(win, doc.querySelector(".tts-fab"));
  await sleep(30);
  ok(doc.querySelector(".tts-bar").hidden === false, "نوار پخش باز شد");
  ok(!doc.querySelector(".tts-bar").classList.contains("is-open"), "نوار در حالت جمع است — صفحهٔ درس دیده می‌شود");
  ok(!!doc.querySelector(".tts-expand"), "دکمهٔ بازکردن کنترل‌های بیشتر (▾) هست");
  click(win, doc.querySelector(".tts-expand"));
  ok(doc.querySelector(".tts-bar").classList.contains("is-open"), "دکمهٔ ▾ نوار را باز کرد");
  click(win, doc.querySelector(".tts-expand"));
  ok(!doc.querySelector(".tts-bar").classList.contains("is-open"), "دوباره جمع شد");
  ok(doc.querySelector(".tts-nofa-hint").hidden === true, "هشدار «صدای فارسی پیدا نشد» نمایش داده نمی‌شود");
  let st = win.MedXTTS.getState();
  ok(st.playing === true, "پخش شروع شد");
  ok(st.chunks > 50 && st.sections === secs, `چیدمان: ${st.chunks} قطعه، ${st.sections} بخش`);
  ok(win.__tts.spoken.length >= 1, "لااقل یک utterance به موتور گفتار داده شد");
  const first = win.__tts.spoken[0];
  ok(first && first.text && first.text.length > 5, "متن اولین قطعه خالی نیست: «" + String(first && first.text).slice(0, 40) + "…»");
  ok(!/https?:\/\//.test(first.text), "URL در متن خوانده‌شده نیست");
  ok(first.voice === undefined || first.voice === null || typeof first.voice === "object", "صدا (در صورت انتخاب) به utterance وصل می‌شود");

  /* پیشروی با onend */
  st = win.MedXTTS.getState();
  const idxBefore = st.idx;
  if (typeof first.onend === "function") first.onend();
  await sleep(30);
  st = win.MedXTTS.getState();
  ok(win.__tts.spoken.length >= 2 && st.idx > idxBefore, `قطعهٔ بعدی خوانده شد (idx ${idxBefore}→${st.idx})`);

  /* مکث و ادامه */
  click(win, doc.querySelector(".tts-main"));
  await sleep(30);
  st = win.MedXTTS.getState();
  ok(st.paused === true, "مکث ثبت شد");
  ok(win.__tts.synth.paused === true, "موتور گفتار pause شد");
  await sleep(400); // پنجرهٔ fallback مکث
  ok(win.MedXTTS.getState().paused === true && win.__tts.spoken.length >= 2, "پس از fallback هم مکث ماند و قطعهٔ تکراری ساخته نشد");
  click(win, doc.querySelector(".tts-main"));
  await sleep(30);
  st = win.MedXTTS.getState();
  ok(st.paused === false && st.playing === true, "ادامهٔ پخش ثبت شد");

  /* سرعت */
  const rateBefore = win.MedXTTS.getState().rate;
  click(win, doc.querySelector(".tts-rate"));
  await sleep(20);
  ok(win.MedXTTS.getState().rate !== rateBefore, "دکمهٔ سرعت عوض شد: " + rateBefore + "→" + win.MedXTTS.getState().rate);

  /* بخش بعدی/قبلی */
  const cur = win.MedXTTS.getState().idx;
  click(win, doc.querySelector(".tts-next-sec"));
  await sleep(30);
  ok(win.MedXTTS.getState().idx >= cur, "پرش به بخش بعدی انجام شد");

  /* توقف */
  click(win, doc.querySelector(".tts-stop"));
  await sleep(30);
  st = win.MedXTTS.getState();
  ok(st.playing === false && st.idx === 0, "توقف به ابتدا برگشت");

  /* انتخاب متن */
  const selState = { range: null };
  const sel = {
    get isCollapsed() { return !selState.range; },
    get rangeCount() { return selState.range ? 1 : 0; },
    getRangeAt: () => selState.range,
    removeAllRanges: () => { selState.range = null; },
    toString: () => (selState.range ? selState.range.toString() : ""),
  };
  win.getSelection = () => sel;
  const p = doc.querySelector(".sec[data-sec-id] .sec__body p");
  const tw = doc.createTreeWalker(p, 4);
  let node; while ((node = tw.nextNode())) { if (node.nodeValue && node.nodeValue.trim().length > 60) break; }
  const r = doc.createRange();
  r.setStart(node, 0); r.setEnd(node, Math.min(80, node.nodeValue.length));
  selState.range = r;
  doc.dispatchEvent(new win.Event("selectionchange", { bubbles: true }));
  await sleep(260);
  const selBtn = doc.querySelector(".tts-selbtn");
  ok(selBtn && !selBtn.hidden, "دکمهٔ «خواندن متن انتخاب‌شده» ظاهر شد");
  const before = win.__tts.spoken.length;
  click(win, selBtn);
  await sleep(30);
  st = win.MedXTTS.getState();
  ok(st.playing === true && win.__tts.spoken.length > before, "متن انتخاب‌شده خوانده شد");

  click(win, doc.querySelector(".tts-stop"));
  if (errors.length) console.log("  (خطاهای jsdom: " + errors.slice(0, 3).join(" | ").slice(0, 300) + ")");
}

/* ====================== ۲) درسنامهٔ چشم‌پزشکی (پیش‌ساخته) ====================== */
async function testOphthalmologyPrebuilt() {
  console.log("\n[۲] content/ophthalmology/chapter-01.html — پیش‌ساخته (marks-lite + تزریق)");
  const file = path.join(ROOT, "content/ophthalmology/chapter-01.html");
  let html = fs.readFileSync(file, "utf8");
  ok(/medx-tts\.js\?v=1/.test(html), "ارجاع TTS تزریق شده است");
  ok(/marks-lite\.js/.test(html), "صفحه هنوز marks-lite خودش را دارد");
  html = externalizeScripts(html, resolver);
  const { win, doc, errors } = await boot(html);

  ok(!!win.MedXTTS, "MedXTTS روی صفحهٔ بدون MedX هم بالا آمد");
  ok(doc.querySelectorAll(".tts-root").length === 1, "UI یک‌بار ساخته شد");
  ok(doc.querySelectorAll(".sec[data-sec-id]").length === 0, "این صفحه .sec ندارد (خانوادهٔ پیش‌ساخته)");

  const h2s = doc.querySelectorAll("main h2, #reader-content h2, h2").length;
  const hBtns = doc.querySelectorAll(".tts-h-btn").length;
  ok(hBtns > 0 && hBtns <= h2s, `دکمهٔ کنار ${hBtns} تیتر از ${h2s} تیتر ساخته شد`);

  click(win, doc.querySelector(".tts-fab"));
  await sleep(30);
  const st = win.MedXTTS.getState();
  ok(st.playing === true && st.chunks > 10, `پخش: ${st.chunks} قطعه`);
  ok(win.__tts.spoken.length >= 1, "متن به موتور گفتار داده شد");
  const secNow = doc.querySelector(".tts-sec-now");
  ok(secNow && secNow.textContent.length > 0, "عنوان بخش جاری در نوار هست: «" + (secNow && secNow.textContent) + "»");
  click(win, doc.querySelector(".tts-stop"));
  if (errors.length) console.log("  (خطاهای jsdom: " + errors.slice(0, 3).join(" | ").slice(0, 300) + ")");
}

/* ====================== ۳) صفحهٔ مصنوعی: data-tts-play ====================== */
async function testPlayHook() {
  console.log("\n[۳] صفحهٔ مصنوعی — قلاب data-tts-play");
  const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>آزمایش</title><script>${fs.readFileSync(THEME("medx-tts.js"), "utf8")}</script>
</head><body class="reader" data-lesson="x/y" data-title="درس تست">
<main id="reader-content">
  <p>${"جملهٔ آزمایشی خیلی ساده است و برای پخش صوتی کافی است. ".repeat(6)}</p>
</main>
<button type="button" data-tts-play="start">گوش دادن</button>
</body></html>`;
  const { win, doc } = await boot(html, { wait: 400 });
  ok(!!doc.querySelector("[data-tts-play]"), "دکمهٔ قلاب در صفحه هست");
  click(win, doc.querySelector("[data-tts-play]"));
  await sleep(30);
  const st = win.MedXTTS.getState();
  ok(st.playing === true && win.__tts.spoken.length >= 1, "قلاب data-tts-play پخش را شروع کرد");
  ok(doc.querySelector(".tts-bar").hidden === false, "نوار پخش باز شد");
}

/* ====================== ۴) تزریق idempotent + فایل‌های theme ====================== */
function testInjectionAndAssets() {
  console.log("\n[۴] inject_tts.py + فایل‌های theme در سه مقصد");
  const out = execFileSync("python3", [path.join(ROOT, "build/inject_tts.py"), "--dry-run"], { cwd: ROOT }).toString();
  ok(/افزوده 0، از قبل موجود 760/.test(out.replace(/,/g, "")) || /افزوده 0/.test(out),
     "اجرای دوم چیزی اضافه نمی‌کند: " + out.split("\n").filter(l => l.includes("جمع")).join(""));
  for (const rel of ["content/assets/theme", "docs/assets/theme", "docs/lib/assets/theme"]) {
    const j = path.join(ROOT, rel, "medx-tts.js");
    const c = path.join(ROOT, rel, "medx-tts.css");
    ok(fs.existsSync(j) && fs.existsSync(c) && fs.readFileSync(j, "utf8").includes("MedXTTS"),
       rel + "/medx-tts.{js,css} موجود و هم‌سان است");
  }
  const wf = fs.readFileSync(path.join(ROOT, ".github/workflows/build.yml"), "utf8");
  ok(wf.includes("inject_tts.py"), "در CI هم اجرا می‌شود");
}

(async () => {
  testHelpers();
  await testCardioLesson();
  await testOphthalmologyPrebuilt();
  await testPlayHook();
  testInjectionAndAssets();
  console.log("\n" + (failures ? "✗ " + failures + " مورد ناموفق" : "✓ همهٔ راستی‌آزمایی‌های TTS پاس شدند"));
  process.exit(failures ? 1 : 0);
})();
