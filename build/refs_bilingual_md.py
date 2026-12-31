#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ساخت نسخهٔ مارک‌داونِ دوزبانه از یک مرجع (برای پیش‌نمایش/ارسال سریع).

صفحهٔ HTML کتابخانه بهترین نمایش را دارد، اما بعضی نمایشگرها HTML بیرونی
(با CSS و فونت جدا) را نشان نمی‌دهند. این ابزار همان متنِ هم‌تراز را به یک
فایل مارک‌داون تبدیل می‌کند: هر بند فارسی، زیرش بند انگلیسی در نقل‌قول.

اجرا:
    python3 build/refs_bilingual_md.py harrison-ch466
    # → content/refs/harrison-ch466.md
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "build"))

import refs_build as R  # noqa: E402


def strip(html: str) -> str:
    txt = R.strip_tags(html or "")
    return re.sub(r"[ \t]{2,}", " ", txt).strip()


def render(slug: str) -> Path:
    folder = ROOT / "refs" / slug
    meta = R.load_meta(folder, slug, [])
    source, fa_file = R.find_sources(folder, ROOT / "raw_src" / "refs" / slug)
    blocks = R.parse_md(R.read_text(source), None)
    fa_blocks = R.parse_md(R.read_text(fa_file), None) if fa_file else []
    if blocks and blocks[0]["kind"] == "h":
        blocks, fa_blocks = blocks[1:], fa_blocks[1:]
    blocks, _ = R.pair(blocks, fa_blocks)

    out = [f"# {meta['title_fa']}", "", f"*{meta['title_en']}*", ""]
    src = meta.get("source") or {}
    line = " · ".join(str(x) for x in (src.get("book"), f"ویرایش {src.get('edition')}" if src.get("edition") else "",
                                       f"فصل {src.get('chapter')}" if src.get("chapter") else "",
                                       src.get("pages")) if x)
    if line:
        out += [f"**منبع:** {line}", ""]
    if meta.get("summary_fa"):
        out += [f"> {meta['summary_fa']}", ""]

    for b in blocks:
        kind = b["kind"]
        if kind == "page":
            out += ["---", f"*— صفحهٔ {R.fa_num(b.get('page', 0))} —*", ""]
            continue
        if kind == "hr":
            out += ["---", ""]
            continue
        fa = strip(b.get("fa"))
        en = strip(b["html"])
        if kind == "h":
            fa = re.sub(r"^■\s*", "■ ", fa)
            out += [f"## {fa}", "", f"#### {en}", ""]
            continue
        if kind == "fig":
            out += [f"![{en}](media/{slug})", ""] if False else [f"**{fa or en}**", ""]
            continue
        out += [fa or "_(ترجمه نیامده)_", "", f"> {en}", ""]

    dest = ROOT / "content" / "refs" / f"{slug}.md"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text("\n".join(out), encoding="utf-8")
    return dest


def main(argv=None) -> int:
    argv = argv if argv is not None else sys.argv[1:]
    if not argv:
        sys.exit("نام مرجع را بده: python3 build/refs_bilingual_md.py <slug>")
    for slug in argv:
        p = render(slug)
        print(f"✓ {p.relative_to(ROOT)} ({p.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
