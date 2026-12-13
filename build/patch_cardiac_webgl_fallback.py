#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""وصلهٔ «شبیه‌ساز قلب بدون وب‌گل هم بالا بیاید».

چه چیزی را درست می‌کند؟
  در `content/labs/cardiac/simulator.html` سازندهٔ `ThreeView` مستقیم
  `new THREE.WebGLRenderer(...)` می‌زند. اگر مرورگر/دستگاه وب‌گل ندهد
  (اگرام داخل iframe، حالت کم‌مصرف، شتاب سخت‌افزاری خاموش، مرورگر قدیمی)،
  این خط استثنا می‌دهد و چون `new ThreeView(...)` داخل `boot()` بدون
  try/catch است، **کل boot می‌میرد**: نمودارها، انتخاب سناریو، صدا و
  همودینامیک هم بالا نمی‌آیند و صفحه برای همیشه روی «۱۵٪ — ساخت مدل و
  شبیه‌سازی گردش خون…» گیر می‌کند. کاربر این را «شبیه‌ساز خراب است» می‌بیند.

راه‌حل (کوچک و برگشت‌پذیر):
  ۱) `ThreeView` اگر وب‌گل نداشت، یک «صحنهٔ غیرفعال» می‌سازد
     (renderer=null + همهٔ متدهای عمومی no-op) و پرچم `this.disabled=true`
     می‌گذارد؛ هیچ استثنایی بیرون نمی‌دهد.
  ۲) `boot()` بعد از ساخت، اگر `three.disabled` بود، به‌جای توقف:
       - یک کارت فارسی روی `#stage` نشان می‌دهد («نمای سه‌بعدی در این
         مرورگر باز نشد؛ بقیهٔ شبیه‌ساز کار می‌کند» + دکمهٔ تلاش دوباره)،
       - `load()` و `FlowSystem` را رد می‌کند (فقط نمای سه‌بعدی می‌رود)،
       - بقیهٔ boot (نمودارها، سناریوها، صدا، کنترل‌ها) کامل اجرا می‌شود.
  ۳) دکمه‌های مربوط به نمای سه‌بعدی (آناتومی/اشعه، لایه‌ها، برش) با
     `data-gl-only` علامت می‌خورند تا غیرفعال شوند و کاربر دنبال دکمهٔ
     بی‌اثر نگردد؛ خود کارت هم دکمهٔ «تلاش دوباره» دارد.

اجرا (idempotent — بار دوم صفر تغییر):
    python3 build/patch_cardiac_webgl_fallback.py --check   # فقط بررسی
    python3 build/patch_cardiac_webgl_fallback.py           # اعمال
    python3 build/patch_cardiac_webgl_fallback.py --revert  # برگشت به اصل بسته

بعد از اعمال، برای انتشار:
    python3 build/build_labs.py && python3 build/sync_docs.py
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGETS = [
    ROOT / "content" / "labs" / "cardiac" / "simulator.html",
    ROOT / "docs" / "lib" / "labs" / "cardiac" / "simulator.html",
]


# ── ۵) جاهای دیگری که به renderer دست می‌زنند (در حالت غیرفعال بی‌خطر شوند) ──
HINT_OLD = """    three.renderer.domElement.addEventListener('pointerdown', hideHint, { once: true });"""
HINT_NEW = """    if (!three.disabled) three.renderer.domElement.addEventListener('pointerdown', hideHint, { once: true });"""

LABELS_OLD = """    if (!show) return;
    buildLabelEls();
    const cv = three.renderer.domElement;"""
LABELS_NEW = """    if (!show || three.disabled) return;   /* webgl-fallback */
    buildLabelEls();
    const cv = three.renderer.domElement;"""

QUALITY_OLD = """      three.renderer.setPixelRatio(+b.dataset.value === 1 ? Math.min(devicePixelRatio || 1, 1.75) : 1);"""
QUALITY_NEW = """      if (three.disabled) return;   /* webgl-fallback */
      three.renderer.setPixelRatio(+b.dataset.value === 1 ? Math.min(devicePixelRatio || 1, 1.75) : 1);"""

HOVER_OLD = """      const tip = els.tooltip;
      if (hit) {
        const info = STRUCT_INFO[hit];
        tip.textContent = info ? (info.fa + ' · ' + info.en) : hit;
        const rect = three.renderer.domElement.getBoundingClientRect();"""
HOVER_NEW = """      const tip = els.tooltip;
      if (hit) {
        const info = STRUCT_INFO[hit];
        tip.textContent = info ? (info.fa + ' · ' + info.en) : hit;
        if (three.disabled) return;   /* webgl-fallback: tooltip سه‌بعدی وجود ندارد */
        const rect = three.renderer.domElement.getBoundingClientRect();"""

MARKER = "/* webgl-fallback */"
# برای تشخیص «وصله شده» فقط همین نشانهٔ سازنده کافی است
PATCH_MARK = "let renderer = null;"

# ── ۱) سازندهٔ ThreeView: اگر وب‌گل نبود، صحنهٔ غیرفعال ────────────────────────
CTOR_OLD = """      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });"""

CTOR_NEW = """      /* webgl-fallback */
      /* اگر مرورگر/دستگاه وب‌گل ندهد (iframe محدود، حالت کم‌مصرف، شتاب سخت‌افزاری
         خاموش، مرورگر قدیمی) این‌جا استثنا می‌داد و کل boot می‌مرد — نمودارها و
         سناریوها هم بالا نمی‌آمدند. حالا صفحهٔ سه‌بعدی غیرفعال می‌شود ولی بقیهٔ
         شبیه‌ساز کامل کار می‌کند (کارت توضیح روی استیج + دکمهٔ تلاش دوباره). */
      let renderer = null;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      } catch (err) {
        console.warn('[simulator] WebGL در دسترس نیست — نمای سه‌بعدی غیرفعال شد.', err);
        this.disabled = true;
        this.scene = null;
        this.camera = null;
        this.orbit = { az: -0.52, el: 0.10, dist: 372, target: null };
        this.orbitHome = Object.assign({}, this.orbit);
        this.autoRotate = false;
        this.flow = null;
        this.thorax = null;
        this.bodyOn = false;
        this.root = null;
        this.renderer = null;
        this._noop = () => {};
        return;
      }"""

# ── ۲) متدهای عمومی: در حالت غیرفعال بی‌خطر باشند ─────────────────────────────
RENDER_OLD = """    render(dt) {
      // gentle pulse highlight for the current selection"""

RENDER_NEW = """    render(dt) {
      if (this.disabled) return;   /* webgl-fallback: صحنهٔ سه‌بعدی غیرفعال است */
      // gentle pulse highlight for the current selection"""

RESIZE_OLD = """    _resize() {
      const r = this.container.getBoundingClientRect();"""

RESIZE_NEW = """    _resize() {
      if (this.disabled) return;   /* webgl-fallback */
      const r = this.container.getBoundingClientRect();"""

SETQUALITY_OLD = """    setQuality(level) {
      // level 0 = high, 1 = low (drop antialias-equivalent resolution)"""

SETQUALITY_NEW = """    setQuality(level) {
      if (this.disabled) return;   /* webgl-fallback */
      // level 0 = high, 1 = low (drop antialias-equivalent resolution)"""

LOAD_OLD = """    async load(url, onProgress) {
      let buf = null;"""

LOAD_NEW = """    async load(url, onProgress) {
      if (this.disabled) return null;   /* webgl-fallback */
      let buf = null;"""

# ── ۳) boot(): بدون وب‌گل هم ادامه بده + کارت توضیح ───────────────────────────
BOOT_OLD = """    // three view
    three = new ThreeView($('#stage'));
    three.camera.up.set(0, 0, 1);
    three._applyCamera();
    try {
      await three.load('assets/heart.bin', setProgress);
    } catch (e) {
      console.error(e);
      setProgress(1, 'خطا در بارگذاری مدل سه\u200cبعدی');
    }
    try {
      three.flow = new FlowSystem(three.scene, three.bounds, three.parts);"""

BOOT_NEW = """    // three view  (webgl-fallback: اگر وب‌گل نبود، سه‌بعدی می‌رود ولی بقیهٔ اپ می‌ماند)
    three = new ThreeView($('#stage'));
    if (three.disabled) {
      showNoWebGL($('#stage'));
    } else {
      three.camera.up.set(0, 0, 1);
      three._applyCamera();
      try {
        await three.load('assets/heart.bin', setProgress);
      } catch (e) {
        console.error(e);
        setProgress(1, 'خطا در بارگذاری مدل سه\u200cبعدی');
      }
    }
    // اگر نمای سه‌بعدی غیرفعال است، بخش گردش خون هم ساخته نمی‌شود (وابسته به صحنه است)
    if (!three.disabled) try {
      three.flow = new FlowSystem(three.scene, three.bounds, three.parts);"""

# ── ۴) تابع ساخت کارت «بدون وب‌گل» + علامت‌گذاری کنترل‌های سه‌بعدی ───────────────
HELPER = r"""
  /* webgl-fallback */
  /* کارت فارسیِ «نمای سه‌بعدی باز نشد». عمداً روی خود استیج می‌نشیند تا کاربر
     بداند فقط مدل سه‌بعدی غایب است — نه اینکه کل شبیه‌ساز خراب شده باشد. */
  function showNoWebGL(stage) {
    if (!stage || stage.querySelector('.gl-fallback')) return;
    stage.classList.add('gl-off');
    const card = document.createElement('div');
    card.className = 'gl-fallback';
    card.innerHTML = `
      <div class="gl-fallback__in">
        <b>نمای سه‌بعدی در این مرورگر باز نشد</b>
        <p>این دستگاه یا این قاب، شتاب گرافیکی (WebGL) نمی‌دهد؛ معمولاً با خاموش‌بودن
           شتاب سخت‌افزاری یا بازکردن صفحه در قاب تنگ رخ می‌دهد.
           <b>بقیهٔ شبیه‌ساز کار می‌کند</b>: نمودار ECG، فشار و حجم، پویانمایی دریچه‌ها،
           سناریوها، صداها و توضیح بالینی پایین صفحه.</p>
        <div class="gl-fallback__acts">
          <button type="button" class="gl-fallback__btn" data-gl-retry>تلاش دوباره</button>
          <a class="gl-fallback__btn gl-fallback__btn--ghost"
             href="simulator.html" target="_blank" rel="noopener">بازکردن در پنجرهٔ کامل ↗</a>
        </div>
        <small>در پنجرهٔ کامل یا مرورگری با WebGL روشن، مدل سه‌بعدی قلبی هم نمایش داده می‌شود.</small>
      </div>`;
    stage.appendChild(card);
    card.querySelector('[data-gl-retry]').addEventListener('click', () => location.reload());
    // کنترل‌های مخصوص مدل سه‌بعدی دیگر بی‌اثرند — غیرفعال و با توضیح علامت می‌خورند
    document.querySelectorAll(
      '#sec-toggle, #sec-range, #mode-anatomy, #mode-xray, #body-toggle, #elec-toggle, #layer-list input'
    ).forEach((el) => {
      el.disabled = true;
      el.setAttribute('title', 'فقط با فعال‌بودن WebGL کار می‌کند');
      el.closest('.layer, label, .field')?.classList.add('is-disabled');
    });
  }

  async function boot() {"""

BOOT_SIG = "  async function boot() {"

STYLE = """
/* webgl-fallback: کارت «نمای سه‌بعدی باز نشد» */
.stage.gl-off .stage-bg{opacity:.5}
.gl-fallback{position:absolute;inset:0;z-index:6;display:grid;place-items:center;padding:18px;
  background:radial-gradient(120% 90% at 50% 0%,rgba(13,21,38,.82),rgba(13,21,38,.94))}
.gl-fallback__in{max-width:440px;background:#111c31;color:#e8eefb;border:1px solid #2a3a58;
  border-radius:16px;padding:18px 20px;box-shadow:0 18px 50px rgba(0,0,0,.45)}
.gl-fallback__in b{display:block;font-size:1rem;margin-bottom:8px;color:#ffd9a3}
.gl-fallback__in p{margin:0;font-size:.85rem;line-height:2;color:#c8d5ea}
.gl-fallback__acts{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
.gl-fallback__btn{font-family:inherit;font-size:.82rem;font-weight:700;cursor:pointer;
  padding:8px 14px;border-radius:10px;border:1px solid #3b5c86;background:#1d3a5f;color:#fff;text-decoration:none}
.gl-fallback__btn--ghost{background:transparent;color:#b8cdea}
.gl-fallback__in small{display:block;margin-top:10px;font-size:.74rem;color:#8fa4c2;line-height:1.9}
.is-disabled{opacity:.45;pointer-events:none}
"""


def patch_text(text: str) -> str:
    if PATCH_MARK in text:
        return text
    missing = [
        name for name, old in (
            ("CTOR", CTOR_OLD), ("RENDER", RENDER_OLD), ("RESIZE", RESIZE_OLD),
            ("SETQUALITY", SETQUALITY_OLD), ("LOAD", LOAD_OLD), ("BOOT", BOOT_OLD),
            ("BOOT_SIG", BOOT_SIG), ("HINT", HINT_OLD), ("LABELS", LABELS_OLD),
            ("QUALITY", QUALITY_OLD), ("HOVER", HOVER_OLD), ("</style>", "</style>"),
        ) if old not in text
    ]
    if missing:
        raise SystemExit("!! قطعه‌های لازم پیدا نشد: " + ", ".join(missing))

    text = text.replace(CTOR_OLD, CTOR_NEW, 1)
    text = text.replace(RENDER_OLD, RENDER_NEW, 1)
    text = text.replace(RESIZE_OLD, RESIZE_NEW, 1)
    text = text.replace(SETQUALITY_OLD, SETQUALITY_NEW, 1)
    text = text.replace(LOAD_OLD, LOAD_NEW, 1)
    text = text.replace(BOOT_OLD, BOOT_NEW, 1)
    text = text.replace(BOOT_SIG, HELPER, 1)
    text = text.replace(HINT_OLD, HINT_NEW, 1)
    text = text.replace(LABELS_OLD, LABELS_NEW, 1)
    text = text.replace(QUALITY_OLD, QUALITY_NEW, 1)
    text = text.replace(HOVER_OLD, HOVER_NEW, 1)
    text = text.replace("</style>", STYLE + "</style>", 1)
    return text


def main() -> int:
    check = "--check" in sys.argv
    revert = "--revert" in sys.argv
    total = 0
    for path in TARGETS:
        if not path.exists():
            print(f"! نیست: {path.relative_to(ROOT)}")
            continue
        text = path.read_text(encoding="utf-8")
        if revert:
            if PATCH_MARK not in text:
                print(f"= برگشت لازم نیست (وصله نیست): {path.relative_to(ROOT)}")
                continue
            if not check:
                path.write_text(undo(text), encoding="utf-8")
            print((" [check] " if check else "✓ ") + f"برگشت: {path.relative_to(ROOT)}")
            total += 1
            continue
        if PATCH_MARK in text:
            print(f"= از قبل وصله شده: {path.relative_to(ROOT)}")
            continue
        new = patch_text(text)
        if check:
            print(f" [check] نیاز به وصله دارد: {path.relative_to(ROOT)}")
            total += 1
            continue
        path.write_text(new, encoding="utf-8")
        print(f"✓ وصله شد: {path.relative_to(ROOT)}")
        total += 1
    if not total:
        print("✓ همه‌چیز به‌روز است (یا چیزی برای انجام نبود)")
    elif check:
        print(f"✗ {total} فایل باید وصله شود: python3 build/patch_cardiac_webgl_fallback.py")
        return 1
    return 0


def undo(text: str) -> str:
    """برگشت دقیق: هر بلوک وصله با متن اصلی خودش عوض می‌شود."""
    pairs = [
        (CTOR_NEW, CTOR_OLD), (RENDER_NEW, RENDER_OLD), (RESIZE_NEW, RESIZE_OLD),
        (SETQUALITY_NEW, SETQUALITY_OLD), (LOAD_NEW, LOAD_OLD), (BOOT_NEW, BOOT_OLD),
        (HELPER, BOOT_SIG),
        (HINT_NEW, HINT_OLD), (LABELS_NEW, LABELS_OLD),
        (QUALITY_NEW, QUALITY_OLD), (HOVER_NEW, HOVER_OLD),
    ]
    for new, old in pairs:
        text = text.replace(new, old, 1)
    # CSS اضافه‌شده: از نشانهٔ خودش تا </style> حذف می‌شود (مقاوم به تفاوت فاصله)
    if STYLE.strip() in text:
        text = text.replace(STYLE, "", 1)
    else:
        i = text.find("/* webgl-fallback: کارت")
        if i != -1:
            j = text.find("</style>", i)
            if j != -1:
                text = text[:i] + text[j:]
    return text


if __name__ == "__main__":
    raise SystemExit(main())
