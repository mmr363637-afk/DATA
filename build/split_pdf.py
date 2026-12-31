#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""برشِ PDF بزرگ به فصل/بخشِ قابل‌آپلود (برای مراجع حجیم مثل هریسون).

چرا؟ GitHub هر فایل بیش از ۱۰۰ مگابایت را نمی‌پذیرد و کل کتاب هم برای
`refs/<slug>/source.en.pdf` لازم نیست؛ فقط همان فصل/بخشی که ترجمه می‌شود.

اجرا (هرجایی که پایتون ۳ و pypdf دارد: لپ‌تاپ، Termux، Colab):

    python3 build/split_pdf.py "harrison.pdf" --info
    python3 build/split_pdf.py "harrison.pdf" --list
    python3 build/split_pdf.py "harrison.pdf" --from 1980 --to 1995 \\
        --out refs/harrison-asthma-2025/source.en.pdf
    python3 build/split_pdf.py "harrison.pdf" --chapter 286 --out-dir refs/_split

`--chapter N` شمارهٔ فصل را روی فهرست (outline) یا روی متن صفحه جست‌وجو می‌کند؛
اگر مطمئن نیستی، `--list` را بگیر و بازهٔ صفحه را دستی بده.

نصب: pip install pypdf
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

FAS = "۰۱۲۳۴۵۶۷۸۹"


def fa(n) -> str:
    return "".join(FAS[int(c)] if c.isdigit() else c for c in str(n))


def load_reader(path: Path):
    try:
        from pypdf import PdfReader
    except ImportError:
        sys.exit("pypdf نصب نیست: pip install pypdf")
    if not path.is_file():
        sys.exit(f"فایل پیدا نشد: {path}")
    return PdfReader(str(path))


def walk_outline(reader, items=None, depth=0):
    """فهرست تودرتوی PDF را تخت می‌کند: (سطح، عنوان، شمارهٔ صفحه)."""
    rows = []
    for item in items if items is not None else (reader.outline or []):
        if isinstance(item, list):
            rows += walk_outline(reader, item, depth + 1)
            continue
        try:
            page = reader.get_destination_page_number(item) + 1
        except Exception:
            page = 0
        rows.append((depth, str(getattr(item, "title", "")).strip(), page))
    return rows


def info(reader, path: Path) -> None:
    meta = reader.metadata or {}
    print(f"فایل: {path}  ({path.stat().st_size / 1e6:.1f} MB)")
    print(f"صفحه‌ها: {fa(len(reader.pages))}")
    for key, label in (("/Title", "عنوان"), ("/Author", "نویسنده"), ("/Producer", "سازنده")):
        if meta.get(key):
            print(f"{label}: {meta.get(key)}")


def list_outline(reader) -> None:
    rows = walk_outline(reader)
    if not rows:
        print("این PDF فهرست (outline) ندارد؛ با --from/--to بازهٔ صفحه بده.")
        return
    for depth, title, page in rows:
        print(f"{'  ' * depth}{title}  →  ص {fa(page) if page else '؟'}")


def find_chapter(reader, number: str) -> tuple[int, int] | None:
    """بازهٔ صفحهٔ یک فصل را از outline یا از سرصفحهٔ صفحه‌ها پیدا می‌کند."""
    pat = re.compile(rf"(?:chapter|فصل)\s*{re.escape(number)}\b", re.I)
    rows = walk_outline(reader)
    hits = [(page, title) for _d, title, page in rows if pat.search(title)]
    if hits:
        hits.sort()
        start = hits[0][0]
        nxt = [p for _d, t, p in rows if p > start]
        end = (min(nxt) - 1) if nxt else len(reader.pages)
        print(f"فصل {fa(number)}: «{hits[0][1]}» — صفحه‌های {fa(start)} تا {fa(end)}")
        return start, end
    # جست‌وجوی متنی در ۴۰ صفحهٔ اول هر بخش (کند ولی کارساز)
    for idx, page in enumerate(reader.pages, start=1):
        try:
            text = page.extract_text() or ""
        except Exception:
            continue
        if pat.search(text[:400]):
            print(f"فصل {fa(number)} در صفحهٔ {fa(idx)} پیدا شد (از سرصفحه).")
            return idx, min(idx + 24, len(reader.pages))
    print(f"فصل {fa(number)} پیدا نشد؛ با --list بازهٔ صفحه را دستی بده.")
    return None


def write_range(reader, start: int, end: int, out: Path) -> None:
    from pypdf import PdfWriter
    total = len(reader.pages)
    start = max(1, min(start, total))
    end = max(start, min(end, total))
    writer = PdfWriter()
    for i in range(start - 1, end):
        writer.add_page(reader.pages[i])
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "wb") as fh:
        writer.write(fh)
    size = out.stat().st_size / 1e6
    flag = "  ⚠ بیش از ۱۰۰ مگابایت — GitHub ردش می‌کند" if size > 100 else ""
    print(f"✓ {out}  ·  صفحه‌های {fa(start)}–{fa(end)}  ·  {size:.1f} MB{flag}")
    if size > 25:
        print("  راهنما: بازهٔ کوچک‌تری بردار (هر فصل معمولاً ۸ تا ۲۰ صفحه است).")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="برش PDF به فصل/بازهٔ صفحه برای refs/")
    ap.add_argument("pdf", help="مسیر فایل PDF اصلی")
    ap.add_argument("--info", action="store_true", help="اطلاعات کلی فایل")
    ap.add_argument("--list", action="store_true", help="نمایش فهرست (outline) با شمارهٔ صفحه")
    ap.add_argument("--chapter", help="شمارهٔ فصل برای پیدا کردن بازه")
    ap.add_argument("--from", dest="start", type=int, help="از صفحه (۱-based)")
    ap.add_argument("--to", dest="end", type=int, help="تا صفحه (شامل)")
    ap.add_argument("--out", help="مسیر فایل خروجی، مثلاً refs/<slug>/source.en.pdf")
    ap.add_argument("--out-dir", help="پوشهٔ خروجی (نام فایل از عنوان فصل ساخته می‌شود)")
    args = ap.parse_args(argv)

    path = Path(args.pdf)
    reader = load_reader(path)
    want = any((args.list, args.chapter, args.start, args.out, args.out_dir))
    if args.info or not want:
        info(reader, path)
    if not want:
        return 0
    if args.list:
        list_outline(reader)
        return 0

    start, end = args.start, args.end
    if args.chapter:
        found = find_chapter(reader, args.chapter)
        if not found:
            return 1
        start, end = start or found[0], end or found[1]
    if not start:
        print("بازهٔ صفحه لازم است: --from و --to (یا --chapter)")
        return 1
    end = end or (start + 19)

    out = Path(args.out) if args.out else None
    if out is None and args.out_dir:
        slug = f"chapter-{args.chapter or start}-{end}.pdf"
        out = Path(args.out_dir) / slug
    if out is None:
        print("مسیر خروجی لازم است: --out یا --out-dir")
        return 1
    write_range(reader, start, end, out)
    print("\nگام بعد: فایل را در ریپو بگذار (یا با ورک‌فلوی «Download File from URL»)، "
          "بعد meta.json و source.fa.md را بساز و:")
    print("    python3 build/refs_build.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
