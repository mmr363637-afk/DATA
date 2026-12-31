#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""استخراج متنِ PDF (به‌ویژه فصل‌های چندستونهٔ کتاب مرجع) با ترتیب خواندنِ درست.

v2 — بر پایهٔ PyMuPDF
  • هر بلوک متن را با مختصات و فونت می‌گیرد، ستون‌ها را از هم جدا می‌کند،
    بلوک‌های تمام‌عرض (عنوان، جدول) را سر جای خودشان می‌گذارد.
  • عنوان‌ها را از فونت (بزرگ‌تر یا سیاه) تشخیص می‌دهد و با «##» نشان می‌دهد.
  • شکست هجایی پایان خط را می‌چسباند («rever-\\nsal» → «reversal»).
  • سرصفحه/پاصفحه (شمارهٔ صفحه، «PART 13 Neurologic Disorders»، نام فصل) را
    حذف می‌کند.

استفاده:
    python3 build/pdf_extract.py FILE.pdf                 # نمایش خوانا
    python3 build/pdf_extract.py FILE.pdf --marks         # با <!--page:N-->
    python3 build/pdf_extract.py FILE.pdf --pages 3-5 --out /tmp/ch.txt
"""
from __future__ import annotations

import argparse
import re
import sys

try:
    import pymupdf
except ImportError:  # pragma: no cover
    try:
        import fitz as pymupdf  # type: ignore
    except ImportError:
        sys.exit("PyMuPDF لازم است:  pip install pymupdf --break-system-packages")


HEADER_RATIO = 0.0        # سرصفحه با الگو حذف می‌شود، نه با مختصات
FOOTER_RATIO = 0.02       # فقط نوار بسیار باریک پایین
CAPTION_RE = re.compile(r"^(FIGURE|TABLE|BOX|FIG\.)\s*[0-9A-Z]")
BOLD = 1 << 4             # پرچم «سیاه» در PyMuPDF


def _dehyphen(text: str) -> str:
    """چسباندن شکست هجایی:  recep-\ntors → receptors"""
    text = re.sub(r"(?<=[A-Za-z\u0600-\u06FF])[-\u00ad]\s*\n\s*(?=[a-z\u0600-\u06FF])", "", text)
    return text


def _spans(block):
    out = []
    for line in block.get("lines", []):
        for span in line.get("spans", []):
            if span.get("text", "").strip():
                out.append(span)
    return out


def _line_text(line) -> str:
    return "".join(sp.get("text", "") for sp in line.get("spans", [])).rstrip()


def _line_size(line):
    spans = [sp for sp in line.get("spans", []) if sp.get("text", "").strip()]
    if not spans:
        return 0.0, False
    sizes = {}
    for sp in spans:
        sizes[round(sp["size"], 1)] = sizes.get(round(sp["size"], 1), 0) + len(sp["text"])
    size = max(sizes.items(), key=lambda kv: kv[1])[0]
    bold = all(sp["flags"] & BOLD for sp in spans)
    return size, bold


def _units(block, body: float):
    """بلوک را به واحدهای «عنوان» و «پاراگراف» می‌شکند."""
    units = []
    buf: list[str] = []
    def flush():
        if buf:
            raw = _dehyphen("\n".join(buf))
            raw = re.sub(r"\s*\n\s*", " ", raw)
            raw = re.sub(r"\s{2,}", " ", raw).strip()
            if raw:
                units.append(("para", raw))
            buf.clear()
    for line in block.get("lines", []):
        txt = _line_text(line)
        if not txt.strip():
            continue
        size, bold = _line_size(line)
        heading = (size >= body * 1.12 or (bold and len(txt.strip()) <= 90)) and len(txt.strip()) <= 120
        if heading:
            flush()
            units.append(("head", txt.strip()))
        else:
            buf.append(txt)
    flush()
    return units


def _dominant(spans):
    """(اندازهٔ غالب، آیا همه سیاه‌اند)"""
    if not spans:
        return 0.0, False
    sizes = {}
    for s in spans:
        sizes[round(s["size"], 1)] = sizes.get(round(s["size"], 1), 0) + len(s["text"])
    size = max(sizes.items(), key=lambda kv: kv[1])[0]
    bold = all(s["flags"] & BOLD for s in spans)
    return size, bold


def _page_blocks(page):
    return [b for b in page.get_text("dict")["blocks"] if b.get("type") == 0 and b.get("lines")]


def _body_size(pages_blocks) -> float:
    hist = {}
    for blocks in pages_blocks:
        for b in blocks:
            for s in _spans(b):
                hist[round(s["size"], 1)] = hist.get(round(s["size"], 1), 0) + len(s["text"])
    return max(hist.items(), key=lambda kv: kv[1])[0] if hist else 10.0


def extract(path: str, pages: set[int] | None = None, drop_headers=True):
    doc = pymupdf.open(path)
    sel = [i for i in range(len(doc)) if not pages or (i + 1) in pages]
    all_blocks = [_page_blocks(doc[i]) for i in sel]
    body = _body_size(all_blocks)

    result = []
    for idx, blocks in zip(sel, all_blocks):
        page = doc[idx]
        pw, ph = page.rect.width, page.rect.height
        top, bottom = ph * HEADER_RATIO, ph * (1 - FOOTER_RATIO)
        mid = _column_split(items_bbox(blocks), pw)
        items = []
        for b in blocks:
            x0, y0, x1, y1 = b["bbox"]
            if drop_headers and (y1 <= top or y0 >= bottom):
                continue
            units = _units(b, body)
            if not units:
                continue
            wide = (x1 - x0) > 0.72 * pw
            items.append(dict(units=units, x0=x0, y0=y0, x1=x1, wide=wide))

        # ترتیب: بلوک‌های تمام‌عرض مرزهای «بخش» می‌سازند؛ درون هر بخش ستون‌به‌ستون
        wide_items = sorted([i for i in items if i["wide"]], key=lambda i: i["y0"])
        narrow = [i for i in items if not i["wide"]]
        out = []
        cursor_y = -1.0
        for w in wide_items:
            seg = [n for n in narrow if cursor_y < n["y0"] < w["y0"]]
            out.extend(_col_order(seg, mid))
            out.append(w)
            cursor_y = w["y0"]
        out.extend(_col_order([n for n in narrow if n["y0"] > cursor_y], mid))

        lines = []
        for it in out:
            for kind, txt in it["units"]:
                if kind == "head":
                    lines.append("\n## " + txt + "\n")
                elif CAPTION_RE.match(txt):
                    lines.append("\n[[CAPTION]] " + txt)
                else:
                    lines.append("\n" + txt + "\n")
        result.append((idx + 1, "".join(lines).strip()))
    return result


def items_bbox(blocks):
    return [(b["bbox"][0], b["bbox"][2]) for b in blocks if b.get("lines")]


def _column_split(boxes, pw: float) -> float:
    """مرز ستون‌ها را از توزیع x0 بلوک‌ها پیدا می‌کند (نه از وسط کاغذ).

    در بسیاری از صفحه‌ها ستون دوم از وسط کاغذ کمی چپ‌تر شروع می‌شود؛ اگر مرز
    را وسط بگذاریم، بلوک‌های ستون راست به ستون چپ می‌چسبند و ترتیب می‌خورد.
    """
    xs = sorted(x0 for x0, x1 in boxes if (x1 - x0) < 0.7 * pw)
    if len(xs) < 4:
        return pw / 2
    best_gap, best_mid = 0.0, pw / 2
    for a, b in zip(xs, xs[1:]):
        gap = b - a
        if gap > best_gap and 0.15 * pw < (a + b) / 2 < 0.85 * pw:
            best_gap, best_mid = gap, (a + b) / 2
    return best_mid if best_gap > 0.12 * pw else pw / 2


def _col_order(items, mid):
    """درون یک بخش: اول ستون چپ (بالا→پایین)، بعد ستون راست."""
    left = sorted([i for i in items if i["x0"] < mid], key=lambda i: i["y0"])
    right = sorted([i for i in items if i["x0"] >= mid], key=lambda i: i["y0"])
    return left + right


def _parse_pages(spec):
    if not spec:
        return None
    out = set()
    for part in spec.split(","):
        part = part.strip()
        if "-" in part:
            a, b = part.split("-", 1)
            out.update(range(int(a), int(b) + 1))
        elif part:
            out.add(int(part))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="استخراج متن PDF با ترتیب خواندنِ درست")
    ap.add_argument("pdf")
    ap.add_argument("--pages", help="مثلاً 1-3,7 (شمارهٔ صفحهٔ فایل، از ۱)")
    ap.add_argument("--marks", action="store_true", help="درج <!--page:N-->")
    ap.add_argument("--keep-headers", action="store_true")
    ap.add_argument("--out")
    a = ap.parse_args(argv)

    blocks = extract(a.pdf, _parse_pages(a.pages), drop_headers=not a.keep_headers)
    if not blocks:
        sys.exit("متنی استخراج نشد")
    chunks = []
    for i, t in blocks:
        if a.marks:
            chunks.append(f"<!--page:{i}-->\n{t}\n")
        else:
            chunks.append(f"===== صفحهٔ {i} =====\n{t}\n")
    text = "\n".join(chunks)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(text)
        print(f"{len(text)} chars → {a.out}")
    else:
        print(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
