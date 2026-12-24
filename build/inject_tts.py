#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""افزودن لایهٔ «گوش دادن به درسنامه» (TTS) به همهٔ صفحه‌های درسنامه.

چرا این اسکریپت؟
  موتور گفتار (assets/theme/medx-tts.js) صدای خودِ گوشی را می‌خواند. برای اینکه
  روی **همهٔ** درسنامه‌ها باشد — هم آن‌هایی که با قالب medx بازسازی می‌شوند و
  هم خانواده‌های پیش‌ساخته (چشم/ارتوپدی/ENT/…) که قالب‌شان دست‌نخورده می‌ماند —
  کافی است دو خط به هر صفحه اضافه شود: لینک medx-tts.css در <head> و اسکریپت
  medx-tts.js (با defer) پیش از </body>. خودِ ماژول UI را می‌سازد و بخش‌ها را
  پیدا می‌کند، پس هیچ تغییر دیگری در صفحه لازم نیست.

چه می‌کند (idempotent — اجرای دوباره چیزی را دو برابر نمی‌کند):
  ۱) برای هر فایل HTML درسنامه (فایلِ زیرپوشه‌ای که <main> دارد؛ به‌جز
     subject/ و qbank/ و labs/ و sketches/ و خانه) لینک CSS و اسکریپت را اضافه
     می‌کند؛ پیشوند نسبی بر اساس عمق فایل محاسبه می‌شود.
  ۲) اگر ارجاعی از قبل هست دست نمی‌زند.

اجرا (از ریشهٔ مخزن):
    python3 build/inject_tts.py                # content/ و docs/lib/
    python3 build/inject_tts.py --root content # فقط یک درخت
    python3 build/inject_tts.py --dry-run      # فقط گزارش
"""

from __future__ import annotations

import argparse
import os
import re
import sys

VER = "?v=1"
CSS_NAME = "medx-tts.css"
JS_NAME = "medx-tts.js"

# زیرپوشه‌هایی که صفحهٔ درسنامه نیستند (داشبورد درس، بانک سؤال، آزمایشگاه، اسکچ‌نوت)
EXCLUDE_DIRS = {"subject", "qbank", "labs", "sketches"}


def _last_tag_span(text: str, tag: str) -> re.Match | None:
    """آخرین رخداد </tag> را برمی‌گرداند (اسکریپت‌ها معمولاً در انتهای body هستند)."""
    found = None
    for m in re.finditer(r"</\s*" + tag + r"\s*>", text, flags=re.I):
        found = m
    return found


def inject_into(text: str, prefix: str) -> tuple[str, bool]:
    """لینک CSS و اسکریپت TTS را (اگر نیستند) به متن HTML اضافه می‌کند."""
    changed = False

    if CSS_NAME not in text:
        m = _last_tag_span(text, "head")
        if m:
            link = f'<link rel="stylesheet" href="{prefix}assets/theme/{CSS_NAME}{VER}">\n'
            text = text[: m.start()] + link + text[m.start():]
            changed = True

    if JS_NAME not in text:
        m = _last_tag_span(text, "body")
        if m:
            script = f'<script src="{prefix}assets/theme/{JS_NAME}{VER}" defer></script>\n'
            text = text[: m.start()] + script + text[m.start():]
            changed = True

    return text, changed


def is_lesson_page(path: str, root: str) -> bool:
    rel = os.path.relpath(path, root)
    parts = rel.split(os.sep)
    if len(parts) < 2:  # خانهٔ کتابخانه (index.html در ریشه) درسنامه نیست
        return False
    if parts[0] in EXCLUDE_DIRS:
        return False
    if parts[-1] == "index.html":
        return False
    return True


def process_root(root: str, dry_run: bool) -> dict:
    stats = {"scanned": 0, "injected": 0, "already": 0, "skipped": 0}
    if not os.path.isdir(root):
        print(f"! پوشه پیدا نشد (رد شد): {root}")
        return stats
    for dirpath, _dirnames, filenames in os.walk(root):
        for name in filenames:
            if not name.lower().endswith(".html"):
                continue
            path = os.path.join(dirpath, name)
            if not is_lesson_page(path, root):
                continue
            with open(path, encoding="utf-8", errors="ignore") as fh:
                text = fh.read()
            if "<main" not in text:
                stats["skipped"] += 1
                continue
            stats["scanned"] += 1
            if CSS_NAME in text and JS_NAME in text:
                stats["already"] += 1
                continue
            rel = os.path.relpath(path, root)
            depth = len(rel.split(os.sep)) - 1
            prefix = "../" * depth
            new_text, changed = inject_into(text, prefix)
            if not changed:
                stats["skipped"] += 1
                continue
            stats["injected"] += 1
            if not dry_run:
                with open(path, "w", encoding="utf-8") as fh:
                    fh.write(new_text)
    return stats


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="تزریق لایهٔ TTS به درسنامه‌ها")
    ap.add_argument("--root", action="append", default=None,
                    help="درخت HTML (قابل تکرار). پیش‌فرض: content و docs/lib")
    ap.add_argument("--dry-run", action="store_true", help="فقط گزارش، بدون نوشتن")
    args = ap.parse_args(argv)

    repo = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    roots = args.root or [os.path.join(repo, "content"), os.path.join(repo, "docs", "lib")]

    total = {"scanned": 0, "injected": 0, "already": 0, "skipped": 0}
    for root in roots:
        stats = process_root(root, args.dry_run)
        for k in total:
            total[k] += stats[k]
        print(f"{root}: بررسی {stats['scanned']} درسنامه — "
              f"افزوده {stats['injected']}، از قبل موجود {stats['already']}، ردشده {stats['skipped']}")
    print(f"جمع: {total['injected']} فایل تزریق شد، {total['already']} فایل از قبل داشت، "
          f"{total['skipped']} رد شد" + (" (dry-run)" if args.dry_run else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
