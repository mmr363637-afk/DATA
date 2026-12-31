#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ساخت نسخهٔ «تک‌فایلی» از یک صفحهٔ مرجع.

صفحه‌های ساختهٔ `refs_build.py` به CSS/JS/فونتِ پوشهٔ `assets/theme` وصل
می‌شوند. وقتی فایل را تنها در نمایشگر باز می‌کنی (بدون سرور) یا می‌خواهی
یک فایل را برای کسی بفرستی، همان صفحه با همهٔ دارایی‌ها درون خودش لازم است.
این ابزار همان CSS و JS و فونت‌ها را داخل یک فایل HTML جاسازی می‌کند.

اجرا:
    python3 build/refs_standalone.py content/refs/harrison-ch466.html
    # → content/refs/harrison-ch466-standalone.html  (یا --out مسیر دلخواه)
"""
from __future__ import annotations

import argparse
import base64
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MIME = {".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf",
        ".css": "text/css", ".js": "text/javascript"}


def _data_uri(path: Path) -> str:
    mime = MIME.get(path.suffix.lower(), "application/octet-stream")
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def inline(src: Path, out: Path) -> tuple[int, int]:
    html = src.read_text(encoding="utf-8")
    base = src.parent
    n_css = n_js = 0

    def sub_link(m: re.Match) -> str:
        nonlocal n_css
        href = m.group(1).split("?")[0].split("#")[0]
        if href.startswith(("data:", "http:", "https:")):
            return m.group(0)
        p = (base / href).resolve()
        if not p.exists():
            return m.group(0)
        n_css += 1
        css = p.read_text(encoding="utf-8")
        # فونت‌های داخل CSS را هم جاسازی کن
        css = re.sub(r'url\(["\']?([^"\')]+\.(?:woff2|woff|ttf))["\']?\)',
                     lambda mm: (f'url("{_data_uri((p.parent / mm.group(1)).resolve())}")'
                                 if (p.parent / mm.group(1)).resolve().exists() else mm.group(0)),
                     css)
        return f"<style>\n{css}\n</style>"

    html = re.sub(r'<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>', sub_link, html)

    def sub_script(m: re.Match) -> str:
        nonlocal n_js
        src_attr = m.group(1).split("?")[0].split("#")[0]
        p = (base / src_attr).resolve()
        if not p.exists():
            return m.group(0)
        n_js += 1
        return f"<script>\n{p.read_text(encoding='utf-8')}\n</script>"

    html = re.sub(r'<script[^>]*src="([^"]+)"[^>]*>\s*</script>', sub_script, html)
    # لینک‌های preload/manifest بیرونی در نسخهٔ تک‌فایلی لازم نیست
    html = re.sub(r'<link[^>]*rel="(?:preload|manifest)"[^>]*>', "", html)
    out.write_text(html, encoding="utf-8")
    return n_css, n_js


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="جاسازی CSS/JS/فونت در یک صفحهٔ مرجع")
    ap.add_argument("page")
    ap.add_argument("--out")
    a = ap.parse_args(argv)
    src = Path(a.page)
    if not src.is_absolute():
        src = ROOT / src
    if not src.exists():
        sys.exit(f"پیدا نشد: {src}")
    out = Path(a.out) if a.out else src.with_name(src.stem + "-standalone.html")
    css, js = inline(src, out)
    print(f"✓ {out.relative_to(ROOT) if out.is_relative_to(ROOT) else out} "
          f"({css} CSS، {js} JS جاسازی شد، {out.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
