#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""بازسازی جدول‌های PDF به مارک‌داون از روی مختصات خطوط.

جدول‌های هریسون گاهی تمام‌عرض‌اند و استخراج معمولی ستون‌ها را در هم می‌ریزد.
این ابزار برای یک ناحیهٔ صفحه (یا کل صفحه) خطوط را بر پایهٔ y به سطر و بر پایهٔ
شکاف‌های x به ستون گروه می‌کند و مارک‌داون می‌دهد.

    from pdf_tables import table_md
    md = table_md("source.pdf", page_index=14, y0=100, y1=700, cols=3)

خروجی برای هر سطر: | خانه | خانه | … |
"""
from __future__ import annotations

from pathlib import Path

import pymupdf


def _lines(pdf: str | Path, page_index: int, y0: float, y1: float):
    doc = pymupdf.open(str(pdf))
    page = doc[page_index]
    out = []
    for block in page.get_text("dict")["blocks"]:
        if block.get("type") != 0:
            continue
        for ln in block.get("lines", []):
            x0, ly0, x1, ly1 = ln["bbox"]
            if ly0 < y0 or ly1 > y1:
                continue
            txt = " ".join(s["text"] for s in ln["spans"]).strip()
            if not txt:
                continue
            out.append((round(ly0, 1), round(x0, 1), round(x1, 1), txt))
    doc.close()
    return sorted(out)


def _rows(lines, tol: float = 4.0):
    rows, cur, cur_y = [], [], None
    for y, x0, x1, txt in lines:
        if cur_y is None or abs(y - cur_y) <= tol:
            cur.append((x0, x1, txt))
            cur_y = y if cur_y is None else cur_y
        else:
            rows.append(sorted(cur))
            cur, cur_y = [(x0, x1, txt)], y
    if cur:
        rows.append(sorted(cur))
    return rows


def table_md(pdf: str | Path, page_index: int, y0: float = 0, y1: float = 10_000,
             cols: int = 2, min_cell: float = 0.0) -> str:
    """ناحیه‌ای از صفحه را به مارک‌داون جدول با `cols` ستون تبدیل می‌کند."""
    rows = _rows(_lines(pdf, page_index, y0, y1))
    grid: list[list[str]] = []
    for row in rows:
        if len(row) == 1:
            grid.append([row[0][2]])
            continue
        # تقسیم بر پایهٔ شکاف‌های x0
        xs = sorted({c[0] for c in row})
        bands, start = [], xs[0]
        for prev, nxt in zip(xs, xs[1:]):
            if nxt - prev > 8:
                bands.append((start, nxt))
                start = nxt
        bands.append((start, 10_000))
        cells = ["" for _ in bands]
        for x0, x1, txt in row:
            for i, (b0, b1) in enumerate(bands):
                if b0 - 0.5 <= x0 < b1:
                    cells[i] = (cells[i] + " " + txt).strip()
                    break
        grid.append(cells)
    if not grid:
        return ""
    width = max(len(r) for r in grid)
    fixed = []
    for r in grid:
        if len(r) < width:
            r = r + [""] * (width - len(r))
        fixed.append(r)
    head, body = fixed[0], fixed[1:]
    out = ["| " + " | ".join(head) + " |", "|" + "---|" * width]
    for r in body:
        out.append("| " + " | ".join(c.replace("|", "/") for c in r) + " |")
    return "\n".join(out)


def main(argv=None) -> int:  # pragma: no cover - ابزار دستی
    import argparse

    ap = argparse.ArgumentParser(description="بازسازی جدول PDF به مارک‌داون")
    ap.add_argument("pdf")
    ap.add_argument("page", type=int, help="شمارهٔ صفحه از ۱")
    ap.add_argument("--y0", type=float, default=0)
    ap.add_argument("--y1", type=float, default=10_000)
    a = ap.parse_args(argv)
    print(table_md(a.pdf, a.page - 1, a.y0, a.y1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
