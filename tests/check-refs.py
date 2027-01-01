#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""راستی‌آزمایی بخش «مراجع دوزبانه».

چه چیزی را بررسی می‌کند؟
  ۱) هر پوشهٔ مرجع (به‌جز `_…`): `meta.json` معتبر + کلیدهای اجباری + فایل منبع + ترجمه
  ۲) هم‌ترازی: تعداد بندهای متن اصلی و ترجمه (بندهای خودکار مثل نشانگر صفحه استثنا هستند)
  ۳) خروجی ساخته‌شده: `content/refs/<slug>.html` وجود دارد و …
       • `refs.css` و `refs.js` و `medx-tts.js` را بار می‌کند
       • `<meta name="author">` دارد (قرارداد ممیزی کتابخانه)
       • دکمه‌های سه‌حالته و بخش‌های `sec[data-sec-id]` را دارد
       • همهٔ `img`ها فایل موجود و محلی دارند و `alt` دارند
  ۴) `manifest.json` با صفحه‌های موجود هم‌خوان است

اجرا (از ریشهٔ مخزن):
    python3 tests/check-refs.py            # گزارش + کد خروج ۱ اگر ایراد باشد
    python3 tests/check-refs.py --quiet     # فقط ایرادها
    python3 tests/check-refs.py --include-example
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "build"))

import refs_build as R  # noqa: E402

QUIET = "--quiet" in sys.argv
problems: list[str] = []
checks = 0


def ok(cond: bool, msg: str) -> None:
    global checks
    checks += 1
    if not cond:
        problems.append(msg)


def say(msg: str) -> None:
    if not QUIET:
        print(msg)


def check_meta(slug: str, folder: Path) -> dict:
    meta_path = folder / "meta.json"
    ok(meta_path.is_file(), f"{slug}: meta.json نیست")
    if not meta_path.is_file():
        return {}
    try:
        meta = json.loads(R.read_text(meta_path))
    except json.JSONDecodeError as exc:
        problems.append(f"{slug}: meta.json معتبر نیست ({exc})")
        return {}
    for key in ("title_fa", "title_en", "kind", "rights"):
        ok(bool(meta.get(key)), f"{slug}: meta.{key} خالی است")
    ok(meta.get("kind") in R.KIND_LABEL, f"{slug}: meta.kind ناشناخته «{meta.get('kind')}»")
    ok(meta.get("rights") in R.RIGHTS_OK, f"{slug}: meta.rights ناشناخته «{meta.get('rights')}»")
    for term in meta.get("terms") or []:
        ok(bool(term.get("en") and term.get("fa")), f"{slug}: اصطلاح ناقص در terms: {term}")
    return meta


def check_alignment(slug: str, folder: Path) -> None:
    source, fa_file = R.find_sources(folder, R.RAW_SRC / slug)
    ok(source is not None, f"{slug}: فایل source پیدا نشد")
    ok(fa_file is not None, f"{slug}: فایل source.fa.md پیدا نشد")
    if not source or not fa_file:
        return
    suffix = source.suffix.lower()
    media = R.Media.__new__(R.Media)  # بدون کپی؛ فقط برای امضای توابع
    media.out, media.copied, media.missing, media.external = Path("/tmp"), [], [], []
    media._seen = {}
    media.local = lambda src: src  # noqa: E731
    try:
        if suffix in (".md", ".markdown", ".txt"):
            blocks = R.parse_md(R.read_text(source), None)
        elif suffix in (".html", ".htm"):
            blocks = R.parse_html_doc(R.read_text(source), None)
        elif suffix == ".pdf":
            blocks = R.parse_pdf(source, None, lambda m: None)
        elif suffix == ".docx":
            blocks = R.parse_docx(source, None, lambda m: None)
        else:
            problems.append(f"{slug}: پسوند پشتیبانی‌نشده {suffix}")
            return
        fa_blocks = R.parse_md(R.read_text(fa_file), None)
    except Exception as exc:  # pragma: no cover - دفاعی
        problems.append(f"{slug}: استخراج متن شکست خورد ({exc})")
        return
    translatable = [b for b in blocks if b["kind"] not in R.AUTO_KINDS]
    ok(len(translatable) > 0, f"{slug}: هیچ بند قابل‌ترجمه‌ای در منبع نیست")
    if len(fa_blocks) > len(translatable):
        problems.append(f"{slug}: {len(fa_blocks) - len(translatable)} بند فارسی اضافه است "
                        f"({len(fa_blocks)} ترجمه برای {len(translatable)} بند)")
    elif len(fa_blocks) < len(translatable):
        say(f"  · {slug}: {len(translatable) - len(fa_blocks)} بند هنوز ترجمه نشده "
            f"({len(fa_blocks)}/{len(translatable)})")


def check_page(slug: str) -> None:
    page = R.REFS_OUT / f"{slug}.html"
    ok(page.is_file(), f"{slug}: صفحهٔ ساخته‌شده نیست ({page.relative_to(ROOT)})")
    if not page.is_file():
        return
    text = R.read_text(page)
    for needle, label in (("refs.css", "refs.css"), ("refs.js", "refs.js"),
                          ("medx-tts.js", "TTS"), ('name="author"', "meta author"),
                          ('data-rf-mode="fa"', "کلید فارسی"), ('data-rf-mode="en"', "کلید English"),
                          ('class="rf-doc"', "بدنهٔ دوزبانه")):
        ok(needle in text, f"{slug}: صفحه {label} ندارد")
    ok('class="rf-sec sec"' in text, f"{slug}: بخش‌های sec برای TTS نیست")
    for m in re.finditer(r'<img\b[^>]*>', text):
        tag = m.group(0)
        ok("alt=" in tag, f"{slug}: تصویر بدون alt ({tag[:60]}…)")
        src = re.search(r'src="([^"]+)"', tag)
        if not src:
            problems.append(f"{slug}: تصویر بدون src")
            continue
        url = src.group(1)
        ok(not re.match(r"^(https?:)?//", url), f"{slug}: تصویر بیرونی {url}")
        if url.startswith("media/"):
            target = R.REFS_OUT / url
            ok(target.is_file(), f"{slug}: فایل تصویر نیست: {url}")
    ok(not re.search(r"<script[^>]+src=\"https?://", text), f"{slug}: اسکریپت بیرونی دارد")


def check_manifest(slugs: set[str]) -> None:
    path = R.REFS_OUT / "manifest.json"
    ok(path.is_file(), "content/refs/manifest.json نیست")
    if not path.is_file():
        return
    try:
        data = json.loads(R.read_text(path))
    except json.JSONDecodeError as exc:
        problems.append(f"manifest.json معتبر نیست ({exc})")
        return
    listed = {item["slug"] for item in data.get("refs", [])}
    said = {item["slug"] for item in data.get("refs", [])}
    for slug in sorted(slugs):
        ok(slug in listed, f"manifest: مرجع «{slug}» نیامده")
    for slug in sorted(said - slugs):
        if slug.startswith("_") and "--include-example" not in sys.argv:
            continue  # نمونه‌ها به‌طور پیش‌فرض بازسازی نمی‌شوند
        if (R.REFS_OUT / f"{slug}.html").is_file():
            problems.append(f"manifest: «{slug}» هست ولی پوشه‌اش در refs/ نیست")
    ok(data.get("counts", {}).get("refs") == len(listed), "manifest: counts.refs ناهم‌خوان")
    index = R.REFS_OUT / "index.html"
    ok(index.is_file(), "content/refs/index.html نیست")
    if index.is_file():
        text = R.read_text(index)
        for slug in sorted(listed):
            ok(f'href="{slug}.html"' in text, f"آرشیو: پیوند «{slug}» نیست")


def main() -> int:
    include_example = "--include-example" in sys.argv
    dirs = R.slug_dirs(include_example)
    say(f"بررسی {len(dirs)} پوشهٔ مرجع …\n")
    slugs = set()
    for slug, folder in dirs:
        check_meta(slug, folder)
        check_alignment(slug, folder)
        slugs.add(slug)
    for slug in sorted(slugs):
        check_page(slug)
    # local-only.html صفحهٔ توضیحِ «چرا فصل پروانه‌دار در سایت نیست» است، نه یک مرجع.
    all_pages = {p.stem for p in R.REFS_OUT.glob("*.html")
                 if p.stem not in ("index", "local-only")}
    built = {s for s in all_pages if not s.startswith("_")}
    if include_example:
        check_manifest(all_pages)
    for slug in sorted(built - slugs):
        say(f"  · صفحهٔ یتیم (پوشه‌اش نیست): {slug}.html")

    print()
    if problems:
        for p in problems:
            print("  ✗", p)
        print(f"\n✗ {len(problems)} ایراد (از {checks} بررسی)")
        return 1
    print(f"✓ همهٔ {checks} بررسی گذشت")
    return 0


if __name__ == "__main__":
    sys.exit(main())
