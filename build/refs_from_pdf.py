#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""از PDF فصل → اسکلتِ آمادهٔ مرجع (`source.en.md` + `meta.json` + `media/`).

این ابزار همان کاری را می‌کند که دستی و وقت‌گیر است:

  ۱) متن هر صفحه را با ترتیب خواندنِ درست می‌کشد (build/pdf_extract).
  ۲) سرصفحه‌های تکرارشونده («PART 1»، «CHAPTER 465»، نام فصل، شمارهٔ صفحه)
     را حذف می‌کند.
  ۳) بین صفحه‌ها `<!--page:N-->` می‌گذارد (N = شمارهٔ چاپیِ صفحهٔ کتاب).
  ۴) تصویرهای فصل را با کیفیت بالا (پیش‌فرض ۳۰۰ dpi) در `media/` ذخیره
     می‌کند و جای هر تصویر، خط `![](media/…)` با زیرنویس (`FIGURE …`) می‌گذارد.
  ۵) `meta.json` را با حقوق `private` می‌سازد (مخزن عمومی است).

اجرا:
    python3 build/refs_from_pdf.py harrison-ch001 \\
        --pdf raw_src/refs/harrison-ch001/source.pdf \\
        --title "The Practice of Medicine" --chapter 1 --dpi 300

خروجی: refs/<slug>/{source.en.md, meta.json, media/*}
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "build"))

import pdf_extract as PE  # noqa: E402

try:
    import pymupdf
except ImportError:  # pragma: no cover
    import fitz as pymupdf  # type: ignore

PAGENUM_RE = re.compile(r"^\d{1,4}$")
HEADER_RES = [
    re.compile(r"^PART\s+\d{1,2}\b", re.I),
    re.compile(r"^CHAPTER\s+\d{1,3}$", re.I),
    re.compile(r"^(The Profession of Medicine|The Editors)$", re.I),
]


def _printed_page_no(page) -> str:
    """شمارهٔ چاپی صفحه (از نوار بالای صفحه)، وگرنه رشتهٔ خالی."""
    ph = page.rect.height
    for block in page.get_text("dict")["blocks"]:
        if block.get("type") != 0:
            continue
        y0 = block["bbox"][1]
        if y0 > ph * 0.08:
            continue
        txt = " ".join(s["text"] for ln in block.get("lines", []) for s in ln["spans"]).strip()
        if PAGENUM_RE.match(txt):
            return txt
    return ""


def _figures(doc, slug: str, out_media: Path, dpi: int) -> dict[int, list[dict]]:
    """تصویرهای هر صفحه را ذخیره می‌کند: {page_index: [{file, rect}]}"""
    out_media.mkdir(parents=True, exist_ok=True)
    found: dict[int, list[dict]] = {}
    n = 0
    for idx, page in enumerate(doc):
        for img in page.get_images(full=True):
            xref = img[0]
            try:
                rects = page.get_image_rects(xref)
            except Exception:
                rects = []
            if not rects:
                continue
            rect = rects[0]
            if rect.width < 100 or rect.height < 100:     # آیکون/خط تزئینی
                continue
            pix = pymupdf.Pixmap(doc, xref)
            cs_name = getattr(pix.colorspace, "name", "") or ""
            if pix.alpha or not ("DeviceRGB" in cs_name or "DeviceGray" in cs_name):
                pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
            # اگر وضوح کافی نبود، ناحیه را از خود صفحه رندر کن
            target_w = rect.width / 72 * dpi
            if pix.width < target_w * 0.8:
                pix = page.get_pixmap(clip=rect, dpi=dpi)
            n += 1
            name = f"fig-{idx + 1}-{n}.png"
            pix.save(out_media / name)
            found.setdefault(idx, []).append({"file": name, "rect": rect})
    return found


def build(slug: str, pdf: Path, title: str, chapter: str, dpi: int,
          subject: str, part: str) -> Path:
    doc = pymupdf.open(pdf)
    pages = PE.extract(pdf)
    printed = {i: _printed_page_no(doc[i - 1]) for i in range(1, len(doc) + 1)}

    folder = ROOT / "refs" / slug
    folder.mkdir(parents=True, exist_ok=True)
    figs = _figures(doc, slug, folder / "media", dpi)

    # سرصفحه‌های تکرارشونده: هر بندی که در بیش از نیمی از صفحه‌ها عیناً تکرار شده
    heads = Counter()
    for _i, text in pages:
        for para in text.split("\n\n"):
            p = para.strip()
            if p.startswith("## "):
                heads[p] += 1
    repeated = {p for p, c in heads.items() if c >= 3}

    out: list[str] = [f"# {title}", ""]
    for i, text in pages:
        num = printed.get(i) or str(i)
        out.append(f"<!--page:{num}-->\n")
        for para in text.split("\n\n"):
            p = para.strip()
            if not p:
                continue
            is_head = p.startswith("## ")
            body = p[3:].strip() if is_head else p
            body = re.sub(r"\s+", " ", body).strip()

            # سرصفحه‌های تکرارشونده و برچسب‌های صفحه
            if p in repeated or ("## " + body) in repeated:
                continue
            if PAGENUM_RE.match(body) or re.fullmatch(r"(PART|CHAPTER)\s*\d{0,3}", body, re.I):
                continue
            if any(r.match(body) for r in HEADER_RES):
                continue
            if not body:
                continue

            if is_head:
                # عنوان واقعی: کوتاه، با حرف بزرگ شروع می‌شود، نقطه/ویرگول پایانی ندارد
                if (len(body.split()) > 9 or body.endswith((".", ",", ";"))
                        or not body[:1].isupper()):
                    out.append(body + "\n")
                else:
                    if body.lower() == title.lower() or body.lower() == title.split(":")[0].lower():
                        continue
                    out.append(f"## {body}\n")
                continue
            if body.startswith("[[CAPTION]]"):
                cap = body[len("[[CAPTION]]"):].strip()
                cap = re.sub(r"\s*##\s+(The Profession of Medicine|PART \d+|CHAPTER \d+)\s*", " ", cap)
                cap = re.sub(r"\s+(The Profession of Medicine|PART \d+|CHAPTER \d+)\s*$", "", cap)
                cap = re.sub(r"\s{2,}", " ", cap).strip()
                imgs = figs.get(i - 1, [])
                if imgs:
                    f = imgs.pop(0)
                    out.append(f'![{cap}](media/{f["file"]})\n')
                else:
                    out.append(f"> {cap}\n")
                continue
            out.append(body + "\n")

    # چسباندن بندهایی که در شکست ستون/صفحه نصف شده‌اند:
    # اگر بندِ قبلی با نقطه/دونقطه تمام نشده و بند تازه با حرف کوچک شروع شود
    TERMINAL = (".", "!", "?", ":", ";", "”", ")", "]", "…")
    joined: list[str] = []
    for line in out:
        probe = line.strip()
        if (joined and probe and not probe.startswith(("<!--page:", "## ", "![", ">"))
                and re.match(r"^[a-z(\u201c\"'-]", probe)):
            last = None
            for k in range(len(joined) - 1, -1, -1):
                if not joined[k].strip().startswith("<!--page:"):
                    last = k
                    break
            if last is not None and not joined[last].rstrip().endswith(TERMINAL):
                joined[last] = joined[last].rstrip() + " " + probe + "\n"
                continue
        joined.append(line)
    out = joined

    # ادغام عنوان‌هایی که در PDF به دو خط شکسته‌اند
    merged: list[str] = []
    for line in out:
        if (merged and line.startswith("## ") and merged[-1].startswith("## ")
                and not merged[-1].rstrip().endswith((".", ":", "?", "!"))
                and len((merged[-1] + " " + line).split()) <= 14):
            merged[-1] = merged[-1].rstrip() + " " + line[3:].strip() + "\n"
            continue
        merged.append(line)
    out = merged

    src = folder / "source.en.md"
    src.write_text("\n".join(out).strip() + "\n", encoding="utf-8")

    meta_path = folder / "meta.json"
    if not meta_path.exists():
        meta = {
            "slug": slug,
            "title_fa": title,
            "title_en": title,
            "kind": "chapter",
            "subject": subject,
            "rights": "private",
            "summary_fa": "",
            "source": {"book": "Harrison's Principles of Internal Medicine",
                       "edition": "22", "chapter": chapter, "part": part},
            "terms": [],
        }
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return src


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="PDF فصل → اسکلت مرجع")
    ap.add_argument("slug")
    ap.add_argument("--pdf")
    ap.add_argument("--title", default="")
    ap.add_argument("--chapter", default="")
    ap.add_argument("--subject", default="refs")
    ap.add_argument("--part", default="")
    ap.add_argument("--dpi", type=int, default=300)
    a = ap.parse_args(argv)
    pdf = Path(a.pdf) if a.pdf else ROOT / "raw_src" / "refs" / a.slug / "source.pdf"
    if not pdf.exists():
        sys.exit(f"PDF پیدا نشد: {pdf}")
    title = a.title or a.slug
    src = build(a.slug, pdf, title, a.chapter, a.dpi, a.subject, a.part)
    words = len(re.findall(r"\S+", src.read_text(encoding="utf-8")))
    print(f"✓ {src.relative_to(ROOT)}  ({words:,} کلمه)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
