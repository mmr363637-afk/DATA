#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""نگهبان انتشار — لینک‌های خصوصی در آینهٔ docs/

چرا این ابزار؟
  فصل‌های هریسون (و هر مرجع «پروانه‌دار») به‌عمد در git نیستند
  (نگاه کن به .gitignore: refs/harrison-*، content/refs/harrison-*،
  docs/lib/refs/harrison-*). اما فهرست مراجع و کارت‌های صفحهٔ خانه
  منتشر می‌شوند و به همان صفحه‌های منتشرنشده لینک می‌دهند. نتیجه روی
  GitHub Pages: هر کارت → ۴۰۴.

این ابزار فقط آینهٔ انتشار (docs/lib) را دست می‌زند و هر لینکی را که
مقصدش در git نادیده گرفته شده است به صفحهٔ توضیح
(refs/local-only.html) می‌چرخاند؛ کارت هم برچسب «چرا در سایت نیست؟»
می‌گیرد. ساخت محلی (content/) دست‌نخورده می‌ماند.

اجرا:
    python3 build/publish_guard.py            # docs/lib
    python3 build/publish_guard.py --dry-run  # فقط گزارش
"""
from __future__ import annotations

import posixpath
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
DOCS_LIB = ROOT / "docs" / "lib"

NOTE_PAGE = "refs/local-only.html"          # صفحهٔ توضیح (منتشر می‌شود)
GO_LABEL_OLD = "خواندن دوزبانه ←"
GO_LABEL_NEW = "چرا در سایت نیست؟ ←"
RIGHTS_OLD = "دارای مجوز بازنشر"
RIGHTS_NEW = "فقط نسخهٔ محلی (حق نشر)"
TITLE = "متن این مرجع پروانه‌دار است و در نسخهٔ منتشرشده نیست؛ توضیح در صفحهٔ «فقط نسخهٔ محلی»"

ANCHOR = re.compile(r"<a\b(?P<pre>[^>]*?)href=\"(?P<href>[^\"]+)\"(?P<post>[^>]*)>(?P<inner>.*?)</a>", re.S)

_ignored_cache: dict[str, bool] = {}


def _git_ignored(paths: list[str]) -> set[str]:
    """زیرمجموعه‌ای از مسیرهای نسبی به content/ که git نادیده می‌گیرد."""
    todo = [p for p in paths if p not in _ignored_cache]
    if todo:
        try:
            out = subprocess.run(
                ["git", "check-ignore", "--stdin"],
                cwd=ROOT, input="\n".join(f"content/{p}" for p in todo),
                capture_output=True, text=True, check=False,
            ).stdout
            hit = {line.strip()[len("content/"):] for line in out.splitlines() if line.strip()}
        except Exception:  # pragma: no cover - دفاعی
            hit = set()
        for p in todo:
            _ignored_cache[p] = p in hit
    return {p for p in paths if _ignored_cache.get(p)}


def _missing(paths: list[str]) -> set[str]:
    """صفحه‌هایی که مقصدشان در content/ ساخته نشده است (فایل وجود ندارد)."""
    out: set[str] = set()
    for relpath in paths:
        if not relpath.endswith(".html"):
            continue
        if not (CONTENT / relpath).is_file():
            out.add(relpath)
    return out


def guard(text: str, rel: str) -> tuple[str, int]:
    """لینک‌های خصوصیِ یک صفحه را به صفحهٔ توضیح می‌چرخاند.

    rel: مسیر صفحه نسبت به content/ (مثل «refs/index.html»).
    """
    here = posixpath.dirname(rel)

    # ۱) مقصدهای داخل درخت content را جمع کن
    targets: dict[str, str] = {}
    for m in ANCHOR.finditer(text):
        href = m.group("href").strip()
        if not href or href.startswith(("#", "http://", "https://", "mailto:", "data:", "javascript:")):
            continue
        target = posixpath.normpath(posixpath.join(here, href.split("#")[0].split("?")[0]))
        if target.startswith("..") or target.startswith("/"):
            continue
        # وجود فایل شرط نیست: فایل‌های خصوصی در کلون تازه هم نیستند و
        # تصمیم فقط با الگوهای .gitignore گرفته می‌شود.
        targets[m.group("href")] = target

    private = _git_ignored(sorted(set(targets.values()))) | _missing(
        sorted(set(targets.values())))
    if not private:
        return text, 0

    new_href = posixpath.relpath(NOTE_PAGE, here or ".")
    hits = 0

    def swap(m: re.Match[str]) -> str:
        nonlocal hits
        href = m.group("href")
        if targets.get(href) not in private:
            return m.group(0)
        hits += 1
        parts = [m.group("pre").strip(), f'href="{new_href}"', m.group("post").strip()]
        attrs = " ".join(x for x in parts if x)
        if "title=" not in attrs:
            attrs += f' title="{TITLE}"'
        attrs += ' data-local-only="1"'
        inner = (m.group("inner").replace(GO_LABEL_OLD, GO_LABEL_NEW)
                 .replace(RIGHTS_OLD, RIGHTS_NEW))
        return f"<a {attrs}>{inner}</a>"

    out = ANCHOR.sub(swap, text)
    return out, hits


def guard_file(path: Path, content_rel: str) -> int:
    text = path.read_text(encoding="utf-8")
    new, n = guard(text, content_rel)
    if n:
        path.write_text(new, encoding="utf-8")
    return n


def run(root: Path = DOCS_LIB, dry_run: bool = False, verbose: bool = True) -> int:
    if not root.is_dir():
        if verbose:
            print(f"! پوشهٔ انتشار پیدا نشد: {root}")
        return 0
    total = 0
    for page in sorted(root.rglob("*.html")):
        name = page.name
        if name.startswith("harrison-") or name.startswith("_example"):
            continue
        rel = page.relative_to(root).as_posix()
        if dry_run:
            text = page.read_text(encoding="utf-8")
            _, n = guard(text, rel)
        else:
            n = guard_file(page, rel)
        if n:
            total += n
            if verbose:
                print(f"  · {rel}: {n} لینک خصوصی → {NOTE_PAGE}")
    if verbose:
        print(f"✓ نگهبان انتشار: {total} لینک در آینهٔ docs به صفحهٔ توضیح چرخید")
    return total


def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    dry = "--dry-run" in argv
    args = [a for a in argv if not a.startswith("-")]
    root = Path(args[0]) if args else DOCS_LIB
    ran = run(root, dry_run=dry)
    return 0 if ran >= 0 else 1


if __name__ == "__main__":
    sys.exit(main())
