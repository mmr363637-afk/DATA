#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""نگهبان «PNG مستقیم + پینچ-زوم» اسکچ‌نوت.

سه چیزی را قفل می‌کند (خواستهٔ صریح کاربر):
  ۱) هر ارجاعِ تصویر (thumb/mid/img) فایل واقعی داشته باشد — همان باگ ۴۰۴ قبلی.
  ۲) هیچ صفحهٔ HTML واسطه‌ای برای تصاویر نباشد: درخت content/sketches و
     docs/lib/sketches فقط index و <subject>.html و sketch-manifest.json را
     دارند؛ هیچ فایل هم‌نام با PNG (صفحهٔ تک‌تصویرِ نسخهٔ قبلی) نمانده باشد و
     هیچ لینک داخلی به «<slug>.html» نباشد.
  ۳) لایت‌باکس بدون دکمهٔ زوم باشد و پینچ دو انگشت داشته باشد
     (data-sk-in / data-sk-out / data-sk-reset ممنوع؛ pointerdown با دو اشاره‌گر لازم).

اجرا:
    python3 tests/check-sketch-refs.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TREES = ["content/sketches", "docs/lib/sketches"]
PATTERN = re.compile(r'(?:src|data-fit|data-full|data-fallback|data-mid-fallback)="((?:thumb|mid|img)/[^"]+)"')
FORBIDDEN_ZOOM = ("data-sk-in", "data-sk-out", "data-sk-reset")
ALLOWED_PAGES = {"index.html"}
SUMMARY_PAGES = {"infectious", "orthopedics", "surgery", "urology", "ent"}


def main() -> int:
    checked = 0
    bad: list[str] = []

    for tree in TREES:
        root = ROOT / tree
        if not root.is_dir():
            print(f"! درخت نیست: {tree}")
            continue

        # ۱) ارجاع‌های تصویر
        for f in sorted(root.glob("*.html")):
            h = f.read_text(encoding="utf-8", errors="ignore")
            for m in PATTERN.finditer(h):
                checked += 1
                if not (f.parent / m.group(1)).exists():
                    bad.append(f"{tree}/{f.name} → {m.group(1)}")

        # ۲) نبودِ صفحهٔ واسطه
        pages = {p.name for p in root.glob("*.html")}
        extra = pages - ALLOWED_PAGES - {f"{k}.html" for k in SUMMARY_PAGES}
        for p in sorted(extra):
            bad.append(f"{tree}/{p} ← صفحهٔ واسطهٔ اضافی (باید حذف شود)")
        if (root / "index.html").exists():
            idx = (root / "index.html").read_text(encoding="utf-8", errors="ignore")
            for m in re.finditer(r'href="((?:img|thumb|mid)/[^"]+)\.png"', idx):
                pass  # لینک مستقیم PNG مجاز است
            for m in re.finditer(r'href="([^":]+\.html)(?:#[^"]*)?"', idx):
                target = m.group(1)
                if target.startswith("../") or target.endswith("index.html"):
                    continue
                if Path(target).stem not in SUMMARY_PAGES:
                    bad.append(f"{tree}/index.html → لینک به صفحهٔ غیرمجاز: {target}")

        # ۳) لایت‌باکس: پینچ بله، دکمهٔ زوم نه
        for f in sorted(root.glob("*.html")):
            h = f.read_text(encoding="utf-8", errors="ignore")
            if "data-sk-lb" not in h:
                continue
            for token in FORBIDDEN_ZOOM:
                if token in h:
                    bad.append(f"{tree}/{f.name} ← دکمهٔ زوم ممنوع ({token})")
            if "pointerdown" not in h or "'[data-sk-stage]'" not in h.replace('"', "'"):
                bad.append(f"{tree}/{f.name} ← هندلر پینچ (pointerdown روی stage) پیدا نشد")

    print(f"{checked} ارجاع بررسی شد؛ {len(bad)} مورد ایراد")
    for b in bad[:20]:
        print("  ✗", b)
    if bad:
        print("\n✗ بخش اسکچ‌نوت را با «python3 build/build_sketch_library.py» بازسازی کنید.")
        return 1

    # ۴) مانیفست: هر مجموعه فهرست تخت PNG داشته باشد
    man = ROOT / "content/sketches/sketch-manifest.json"
    if man.exists():
        data = json.loads(man.read_text(encoding="utf-8"))
        missing = [
            k for k, v in data.get("sets", {}).items()
            if not isinstance(v.get("items"), list) or len(v.get("items", [])) != v.get("count")
        ]
        if missing:
            print(f"✗ مانیفست برای این مجموعه‌ها فهرست items کامل ندارد: {', '.join(missing)}")
            return 1
        print(f"✓ مانیفست: {data.get('total')} تصویر در {len(data.get('sets', {}))} مجموعه، با فهرست items")

    print("✓ PNG مستقیم است (بدون صفحهٔ واسطه)، همهٔ ارجاع‌ها فایل دارند و لایت‌باکس فقط پینچ-زوم دارد.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
