#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ساخت بخش «مراجع»: متن کامل منبع + ترجمهٔ فارسیِ بند‌به‌بند + تصویرهای خودِ منبع.

ورودی (هر مرجع یک پوشه):
    refs/<slug>/meta.json            فراداده (عنوان، منبع، مجوز، اصطلاح‌ها)
    refs/<slug>/source.(md|txt|html|pdf|docx)   متن اصلی (انگلیسی)
    refs/<slug>/source.fa.md         ترجمهٔ فارسی، بند‌به‌بند و هم‌ترتیب با متن اصلی
    refs/<slug>/media/**             تصویرهای منبع (یا همان‌جایی که source ارجاع می‌دهد)
    raw_src/refs/<slug>/**           جایگزین خصوصی برای فایل‌های خام (در .gitignore)

خروجی:
    content/refs/<slug>.html         خوانندهٔ دوزبانه (هر دو / فارسی / انگلیسی)
    content/refs/media/<slug>/**     تصویرهای کپی‌شده (آفلاین، نسبی)
    content/refs/index.html          برگهٔ آرشیو مراجع
    content/refs/manifest.json       فراداده + آمار برای اپ/کتابخانه
    build/refs-report.json           گزارش هم‌ترازی و هشدارها

اجرا (از ریشهٔ مخزن):
    python3 build/refs_build.py                      # ساخت همه + همگام‌سازی docs
    python3 build/refs_build.py --only harrison-asthma
    python3 build/refs_build.py --check              # فقط بازرسی (کد خروج ۱ اگر ایراد)
    python3 build/refs_build.py --include-example    # پوشه‌های _example هم ساخته شوند
    python3 build/refs_build.py --no-sync            # بدون همگام‌سازی docs/lib

قواعد:
  • متن اصلی هیچ‌وقت دست‌کاری نمی‌شود؛ فقط از قالب پاک‌سازی می‌شود.
  • ترجمه بند‌به‌بند و هم‌ترتیب است: بندِ n از source ← بندِ n از source.fa.md.
  • هر بندِ بی‌ترجمه با نشان «ترجمه نیامده» رندر می‌شود؛ با --strict خطا می‌دهد.
  • مجوز (rights) اجباری است؛ rights=private صفحه را noindex می‌کند.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
import zipfile
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
REFS_SRC = ROOT / "refs"
RAW_SRC = ROOT / "raw_src" / "refs"
CONTENT = ROOT / "content"
REFS_OUT = CONTENT / "refs"
MEDIA_OUT = REFS_OUT / "media"
ASSETS = ROOT / "assets"
REPORT = ROOT / "build" / "refs-report.json"

sys.path.insert(0, str(ROOT / "build"))
from medx import data as D  # noqa: E402
from medx import html as H  # noqa: E402

ASSET_V = "?v=1"
THEME_EXTRA = ("refs.css", "refs.js")

KIND_LABEL = {
    "chapter": "فصل کتاب", "guideline": "گایدلاین", "paper": "مقاله",
    "lecture": "جزوه/اسلاید", "note": "یادداشت", "other": "مرجع",
}
RIGHTS_LABEL = {
    "private": "فقط استفادهٔ شخصی", "licensed": "دارای مجوز بازنشر",
    "public-domain": "مالکیت عمومی", "cc-by": "CC BY", "cc-by-sa": "CC BY-SA",
}
RIGHTS_OK = set(RIGHTS_LABEL)

SOURCE_RE = re.compile(r"^source(?:\.en)?\.(md|markdown|txt|html|htm|pdf|docx)$", re.I)
FA_RE = re.compile(r"^(?:source\.)?fa\.(md|markdown|txt)$", re.I)
SKIP_DIRS = {"media", "img", "images", "assets"}


# ---------------------------------------------------------------------------
# ابزارهای عمومی
# ---------------------------------------------------------------------------
def fa_num(value) -> str:
    return "".join("۰۱۲۳۴۵۶۷۸۹"[int(c)] if c.isdigit() else c for c in str(value))


def strip_tags(markup: str) -> str:
    text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", markup or "", flags=re.S | re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = escape(text, quote=False).replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
    return re.sub(r"\s+", " ", text).strip()


def words(markup: str) -> int:
    return len([w for w in re.split(r"\s+", strip_tags(markup)) if w])


def _norm(text: str) -> str:
    """نرمال‌سازی برای مقایسهٔ عنوان‌ها (حروف کوچک، بدون نشانه و فاصلهٔ اضافه)."""
    text = re.sub(r"[\u200c\u200f\u200e]", "", text or "")
    text = re.sub(r"[^0-9A-Za-z\u0600-\u06FF]+", " ", text.lower())
    return re.sub(r"\s+", " ", text).strip()


def same_title(a: str, b: str) -> bool:
    from difflib import SequenceMatcher
    a, b = _norm(a), _norm(b)
    if not a or not b:
        return False
    if a == b:
        return True
    return SequenceMatcher(None, a, b).ratio() >= 0.82


def read_text(path: Path) -> str:
    for enc in ("utf-8", "utf-8-sig", "cp1256", "latin-1"):
        try:
            return path.read_text(encoding=enc)
        except UnicodeDecodeError:
            continue
    return path.read_text(encoding="utf-8", errors="replace")


# ---------------------------------------------------------------------------
# رسانه: کپی امن تصویرها از پوشهٔ مرجع به content/refs/media/<slug>/
# ---------------------------------------------------------------------------
class Media:
    """مسیرهای نسبی تصویرهای منبع را به نشانی محلیِ آفلاین تبدیل می‌کند."""

    def __init__(self, slug: str, roots: list[Path]):
        self.slug = slug
        self.roots = [r for r in roots if r.is_dir()]
        self.out = MEDIA_OUT / slug
        self.copied: list[str] = []
        self.missing: list[str] = []
        self.external: list[str] = []
        self._seen: dict[str, bytes] = {}

    def local(self, src: str | None) -> str | None:
        """فایل محلی را کپی می‌کند و نشانی نسبی برمی‌گرداند (`media/<slug>/x`)."""
        if not src:
            return None
        if re.match(r"^(https?:)?//", src, re.I):
            self.external.append(src)
            return None
        if src.startswith("data:"):
            return src
        clean = src.split("?")[0].split("#")[0]
        candidates = []
        for root in self.roots:
            candidates.append(root / clean)
            candidates.append(root / "media" / clean)
            candidates.append(root / clean.lstrip("/"))
        for cand in candidates:
            try:
                cand = cand.resolve()
            except OSError:
                continue
            if cand.is_file():
                return self._copy(cand)
        self.missing.append(src)
        return None

    def _copy(self, path: Path) -> str:
        data = path.read_bytes()
        name = re.sub(r"[^A-Za-z0-9._-]+", "-", path.name).strip("-") or "asset"
        stem, dot, ext = name.rpartition(".")
        base, i = (stem, 1) if dot else (name, 1)
        while True:
            candidate = f"{base}.{ext}" if dot else base
            if candidate not in self._seen or self._seen[candidate] == data:
                self._seen[candidate] = data
                break
            i += 1
            candidate = f"{base}-{i}.{ext}" if dot else f"{base}-{i}"
        self.out.mkdir(parents=True, exist_ok=True)
        (self.out / candidate).write_bytes(data)
        url = f"media/{self.slug}/{candidate}"
        if url not in self.copied:
            self.copied.append(url)
        return url


# ---------------------------------------------------------------------------
# مارک‌داون کوچک (بدون وابستگی): سرتیتر، بند، فهرست، جدول، نقل، تصویر، کد
# ---------------------------------------------------------------------------
INLINE_RAW = re.compile(r"</?(?:sup|sub|br|b|i|em|strong|u|small|mark|del)\s*/?>", re.I)
HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*#*$")
LIST_RE = re.compile(r"^\s*(?:[-*+]|\d+[.)])\s+")
FENCE_RE = re.compile(r"^\s*```")
IMG_LINE_RE = re.compile(r"^!\[(.*?)\]\(([^)\s]+)(?:\s+\"([^\"]*)\")?\)\s*$")
TABLE_SEP_RE = re.compile(r"^\s*\|?[\s:|-]+\|[\s:|-]*$")


def split_row(line: str) -> list[str]:
    row = line.strip().strip("|")
    return [c.strip() for c in row.split("|")]


def starts_block(line: str) -> bool:
    s = line.strip()
    if not s:
        return True
    return bool(HEADING_RE.match(s) or LIST_RE.match(line) or s.startswith((">", "```"))
                or re.fullmatch(r"(?:-{3,}|\*{3,}|_{3,})", s) or IMG_LINE_RE.match(s)
                or (s.startswith("|") and TABLE_SEP_RE.match(s)))


def safe_href(href: str, media: Media | None) -> str | None:
    if re.match(r"^(https?:|mailto:|tel:)", href, re.I):
        return href
    if href.startswith("#"):
        return href
    if media is not None:
        return media.local(href)
    return None


def inline(text: str, media: Media | None = None) -> str:
    holds: list[str] = []

    def hold(m):
        holds.append(m.group(0))
        return "\x01%d\x01" % (len(holds) - 1)

    text = INLINE_RAW.sub(hold, text)
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    def img(m):
        alt, src, title = m.group(1), m.group(2), m.group(3)
        url = media.local(src) if media is not None else None
        if not url:
            return escape(alt or "", quote=False)
        attrs = f'src="{escape(url, quote=True)}" alt="{escape(alt or "", quote=True)}" loading="lazy"'
        if title:
            attrs += f' title="{escape(title, quote=True)}"'
        return f"<img {attrs}>"

    text = re.sub(r"!\[([^\]]*)\]\(([^)\s]+)(?:\s+\"([^\"]*)\")?\)", img, text)
    text = re.sub(r"`([^`]+)`", r"<code>\1</code>", text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", text)
    text = re.sub(r"~~(.+?)~~", r"<del>\1</del>", text)

    def link(m):
        label, href = m.group(1), m.group(2)
        url = safe_href(href, media)
        if not url:
            return label
        return f'<a href="{escape(url, quote=True)}">{label}</a>'

    text = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", link, text)
    for _ in range(3):
        if not re.search(r"\x01(\d+)\x01", text):
            break
        text = re.sub(r"\x01(\d+)\x01", lambda m: holds[int(m.group(1))], text)
    return text


def figure_html(url: str | None, alt: str, media: Media | None) -> str:
    if not url:
        alt_html = inline(alt, media) if alt else ""
        return f'<p class="rf-fig-missing">{alt_html}</p>' if alt_html else ""
    cap = f"<figcaption>{inline(alt, media)}</figcaption>" if alt else ""
    return (f'<div class="rf-fig"><figure>'
            f'<img src="{escape(url, quote=True)}" alt="{escape(alt or "", quote=True)}" loading="lazy">'
            f"{cap}</figure></div>")


def parse_md(text: str, media: Media | None) -> list[dict]:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = text.split("\n")
    blocks: list[dict] = []
    i, n = 0, len(lines)

    while i < n:
        line = lines[i]
        s = line.strip()
        if not s or s == "<!--#-->":
            i += 1
            continue

        # نشانگر صفحهٔ کتاب:  <!--page:3686-->  → «— صفحهٔ ۳۶۸۶ —»
        mpg = re.fullmatch(r"<!--\s*page\s*:\s*(\d+)\s*-->", s)
        if mpg:
            n_page = int(mpg.group(1))
            # html باید ناتهی بماند تا در فیلتر انتهایی parse_md حذف نشود
            blocks.append({"kind": "page", "page": n_page,
                           "html": f'<p class="rf-pagemark">— صفحهٔ {fa_num(n_page)} —</p>'})
            i += 1
            continue

        if re.fullmatch(r"(?:-{3,}|\*{3,}|_{3,})", s):
            blocks.append({"kind": "hr", "html": "<hr>"})
            i += 1
            continue

        m = HEADING_RE.match(s)
        if m:
            lvl = min(len(m.group(1)) + 1, 6)
            blocks.append({"kind": "h", "level": lvl,
                           "html": f"<h{lvl}>{inline(m.group(2), media)}</h{lvl}>"})
            i += 1
            continue

        if FENCE_RE.match(s):
            j = i + 1
            buf = []
            while j < n and not FENCE_RE.match(lines[j]):
                buf.append(lines[j])
                j += 1
            code = escape("\n".join(buf))
            blocks.append({"kind": "code", "html": f"<pre><code>{code}</code></pre>"})
            i = j + 1
            continue

        mi = IMG_LINE_RE.match(s)
        if mi:
            alt, src, _title = mi.group(1), mi.group(2), mi.group(3)
            url = media.local(src) if media is not None else None
            html_fig = figure_html(url, alt, media)
            if html_fig:
                blocks.append({"kind": "fig", "html": html_fig})
            i += 1
            continue

        if s.startswith(">"):
            buf = []
            while i < n and lines[i].strip().startswith(">"):
                buf.append(re.sub(r"^\s*>\s?", "", lines[i]))
                i += 1
            paras = [p for p in re.split(r"\n\s*\n", "\n".join(buf)) if p.strip()]
            body = "".join(f"<p>{inline(p.strip(), media)}</p>" for p in paras)
            blocks.append({"kind": "quote", "html": f"<blockquote>{body}</blockquote>"})
            continue

        if "|" in s and i + 1 < n and TABLE_SEP_RE.match(lines[i + 1] or ""):
            header = split_row(s)
            j = i + 2
            rows = []
            while j < n and lines[j].strip() and "|" in lines[j]:
                rows.append(split_row(lines[j]))
                j += 1
            head = "".join(f"<th>{inline(c, media)}</th>" for c in header)
            body = "".join(
                "<tr>" + "".join(f"<td>{inline(c, media)}</td>" for c in row) + "</tr>"
                for row in rows
            )
            blocks.append({"kind": "table", "html":
                           f'<div class="rf-table-wrap"><table><thead><tr>{head}</tr></thead>'
                           f"<tbody>{body}</tbody></table></div>"})
            i = j
            continue

        if LIST_RE.match(line):
            ordered = bool(re.match(r"^\s*\d", line))
            items = []
            while i < n and LIST_RE.match(lines[i]):
                item = LIST_RE.sub("", lines[i]).strip()
                j = i + 1
                while (j < n and lines[j].strip() and not LIST_RE.match(lines[j])
                       and not starts_block(lines[j])):
                    item += " " + lines[j].strip()
                    j += 1
                items.append(item)
                i = j
            tag = "ol" if ordered else "ul"
            body = "".join(f"<li>{inline(it, media)}</li>" for it in items)
            blocks.append({"kind": "list", "html": f"<{tag}>{body}</{tag}>"})
            continue

        buf = [s]
        j = i + 1
        while j < n and lines[j].strip() and not starts_block(lines[j]):
            buf.append(lines[j].strip())
            j += 1
        blocks.append({"kind": "p", "html": f"<p>{inline(' '.join(buf), media)}</p>"})
        i = j

    return [b for b in blocks if b.get("html", "").strip()]


# ---------------------------------------------------------------------------
# HTML منبع: پاک‌سازی و استخراج بندهای معنایی
# ---------------------------------------------------------------------------
class HtmlExtractor(HTMLParser):
    DROP = {"script", "style", "noscript", "iframe", "object", "embed", "form", "input",
            "button", "select", "textarea", "svg", "nav", "header", "footer", "aside",
            "link", "meta", "template", "canvas"}
    BLOCK = {"h1", "h2", "h3", "h4", "h5", "h6", "p", "ul", "ol", "table", "figure",
             "blockquote", "pre", "dl"}
    INLINE = {"a", "b", "i", "em", "strong", "u", "sup", "sub", "code", "br", "small",
              "mark", "del", "span"}
    STRUCT = {"ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr", "th", "td",
              "caption", "dl", "dt", "dd", "figure", "figcaption"}

    def __init__(self, media: Media | None):
        super().__init__(convert_charrefs=True)
        self.media = media
        self.blocks: list[dict] = []
        self.buf: list[str] | None = None
        self.kind = "p"
        self.level = 0
        self.depth = 0
        self.drop = 0

    # -- internals ---------------------------------------------------------
    def _start(self, tag: str):
        self.buf = []
        self.depth = 0
        if tag.startswith("h") and tag[1:].isdigit():
            self.kind, self.level = "h", min(int(tag[1]) + 1, 6)
        elif tag in ("ul", "ol", "dl"):
            self.kind = "list"
        elif tag == "table":
            self.kind = "table"
        elif tag == "figure":
            self.kind = "fig"
        elif tag == "blockquote":
            self.kind = "quote"
        elif tag == "pre":
            self.kind = "code"
        else:
            self.kind = "p"

    def _flush(self):
        if self.buf is None:
            return
        html_frag = "".join(self.buf).strip()
        self.buf = None
        self.depth = 0
        if not html_frag:
            return
        if re.fullmatch(r"(<br\s*/?>|\s)*", html_frag) and "<img" not in html_frag:
            return
        block = {"kind": self.kind, "html": html_frag}
        if self.kind == "h":
            block["level"] = self.level
        self.blocks.append(block)

    def _open(self, tag: str, attrs):
        keep = {}
        for k, v in attrs:
            if tag == "a" and k == "href":
                url = safe_href(v or "", self.media)
                if url:
                    keep["href"] = url
            elif tag == "img":
                if k in ("src", "alt", "title"):
                    keep[k] = v
            elif tag in ("td", "th") and k in ("colspan", "rowspan"):
                keep[k] = v
            elif tag == "span" and k == "dir":
                keep[k] = v
            elif tag == "a" and k == "title":
                keep["title"] = v
        if tag == "img":
            url = self.media.local(keep.get("src")) if self.media else None
            if not url:
                return ""
            alt = keep.get("alt") or ""
            out = f'<img src="{escape(url, quote=True)}" alt="{escape(alt, quote=True)}" loading="lazy">'
            if keep.get("title"):
                out = out.replace(" loading=", f' title="{escape(keep["title"], quote=True)}" loading=')
            return out
        attrs_txt = "".join(f' {k}="{escape(str(v or ""), quote=True)}"' for k, v in keep.items())
        return f"<{tag}{attrs_txt}>"

    # -- parser hooks ------------------------------------------------------
    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if tag in self.DROP:
            self.drop += 1
            return
        if self.drop:
            return
        if tag in ("hr",):
            self._flush()
            self.blocks.append({"kind": "hr", "html": "<hr>"})
            return
        if tag in ("img", "br"):
            if self.buf is None:
                if tag == "br":
                    return
                self._start("figure")
            if self.buf is not None:
                self.buf.append(self._open(tag, attrs))
            return
        if tag in self.BLOCK:
            if self.buf is None:
                self._start(tag)
            else:
                self.depth += 1
                frag = self._open(tag, attrs)
                if tag in self.STRUCT or tag in self.BLOCK:
                    self.buf.append(frag)
            return
        if tag in self.INLINE or tag in self.STRUCT:
            if self.buf is None:
                self._start("p")
            if self.buf is not None:
                self.buf.append(self._open(tag, attrs))

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in self.DROP:
            self.drop = max(0, self.drop - 1)
            return
        if self.drop or self.buf is None:
            return
        if tag in ("img", "br", "hr"):
            return
        if tag in self.BLOCK:
            if self.depth > 0:
                self.depth -= 1
                if self.kind == "fig" or tag in ("ul", "ol"):
                    self.buf.append(f"</{tag}>")
                elif tag in self.STRUCT:
                    self.buf.append(f"</{tag}>")
                return
            self._flush()
            return
        if tag in self.INLINE or tag in self.STRUCT:
            self.buf.append(f"</{tag}>")

    def handle_data(self, data):
        if self.drop:
            return
        text = re.sub(r"[ \t\r\n\f\v]+", " ", data)
        if not text:
            return
        if self.buf is None:
            if not text.strip():
                return
            self._start("p")
        self.buf.append(escape(text, quote=False))

    def close(self):
        super().close()
        while self.buf is not None:
            self._flush()

    def result(self) -> list[dict]:
        keep = []
        for block in self.blocks:
            if block["kind"] == "hr" or strip_tags(block["html"]) or "<img" in block["html"]:
                keep.append(block)
        return keep


def parse_html_doc(text: str, media: Media | None) -> list[dict]:
    ext = HtmlExtractor(media)
    ext.feed(text)
    ext.close()
    return ext.result()


# ---------------------------------------------------------------------------
# PDF / DOCX
# ---------------------------------------------------------------------------
def parse_pdf(path: Path, media: Media | None, warn) -> list[dict]:
    try:
        from pypdf import PdfReader  # noqa: WPS433
    except ImportError:
        warn("pypdf نصب نیست: pip install pypdf — PDF خوانده نشد")
        return []
    reader = PdfReader(str(path))
    blocks: list[dict] = []
    empty_pages = 0
    for idx, page in enumerate(reader.pages, start=1):
        try:
            raw = page.extract_text() or ""
        except Exception as exc:  # pragma: no cover - دفاعی
            warn(f"صفحهٔ {idx}: استخراج متن ناموفق ({exc})")
            raw = ""
        raw = raw.replace("\u00ad", "").replace("\r", "\n")
        raw = re.sub(r"(\w)-\n(\w)", r"\1\2", raw)          # شکستن کلمه با خط‌تیره
        raw = re.sub(r"[ \t]+", " ", raw)
        paras = [p.strip() for p in re.split(r"\n\s*\n", raw) if p.strip()]
        if not paras:
            empty_pages += 1
            continue
        blocks.append({"kind": "page", "page": idx, "html": ""})
        for para in paras:
            joined = re.sub(r"\n+", " ", para).strip()
            if not joined:
                continue
            if len(joined) < 70 and re.fullmatch(r"[A-Z0-9«»\s,.\-:()]+", joined) and joined.isupper():
                lvl = 3
                blocks.append({"kind": "h", "level": lvl, "html": f"<h{lvl}>{inline(joined)}</h{lvl}>"})
            else:
                blocks.append({"kind": "p", "html": f"<p>{inline(joined)}</p>"})
    if empty_pages:
        warn(f"{empty_pages} صفحه لایهٔ متنی ندارد (اسکن؟). تصویرها را دستی در media/ بگذار")
    return blocks


W = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
     "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
     "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
     "rel": "http://schemas.openxmlformats.org/package/2006/relationships"}


def parse_docx(path: Path, media: Media | None, warn) -> list[dict]:
    blocks: list[dict] = []
    try:
        zf = zipfile.ZipFile(path)
    except zipfile.BadZipFile:
        warn("فایل DOCX سالم نیست")
        return []
    with zf:
        names = set(zf.namelist())
        if "word/document.xml" not in names:
            warn("word/document.xml در فایل نیست")
            return []
        rels: dict[str, str] = {}
        if "word/_rels/document.xml.rels" in names:
            root = ET.fromstring(zf.read("word/_rels/document.xml.rels"))
            for rel in root:
                rels[rel.get("Id")] = rel.get("Target") or ""
        root = ET.fromstring(zf.read("word/document.xml"))
        body = root.find("w:body", W)
        if body is None:
            return []

        def media_from_zip(target: str) -> str | None:
            member = "word/" + target.lstrip("/")
            if member not in names:
                return None
            data = zf.read(member)
            name = re.sub(r"[^A-Za-z0-9._-]+", "-", Path(member).name)
            media.out.mkdir(parents=True, exist_ok=True)
            (media.out / name).write_bytes(data)
            url = f"media/{media.slug}/{name}"
            if url not in media.copied:
                media.copied.append(url)
            return url

        for el in body:
            tag = el.tag.split("}")[-1]
            if tag == "p":
                ppr = el.find("w:pPr", W)
                style = ""
                if ppr is not None:
                    ps = ppr.find("w:pStyle", W)
                    if ps is not None:
                        style = ps.get("{%s}val" % W["w"]) or ""
                txt = "".join(t.text or "" for t in el.iter("{%s}t" % W["w"])).strip()
                if style.lower().startswith("heading") or style.lower() in ("title", "subtitle"):
                    digits = re.sub(r"\D", "", style.split()[-1] if style.split() else "") or "1"
                    lvl = min(int(digits) + 1, 6)
                    if txt:
                        blocks.append({"kind": "h", "level": lvl,
                                       "html": f"<h{lvl}>{inline(txt)}</h{lvl}>"})
                elif txt:
                    blocks.append({"kind": "p", "html": f"<p>{inline(txt)}</p>"})
                for blip in el.iter("{%s}blip" % W["a"]):
                    rid = blip.get("{%s}embed" % W["r"])
                    target = rels.get(rid or "")
                    url = media_from_zip(target) if target else None
                    if url:
                        blocks.append({"kind": "fig", "html": figure_html(url, "", media)})
            elif tag == "tbl":
                rows = []
                for tr in el.iter("{%s}tr" % W["w"]):
                    cells = []
                    for tc in tr.iter("{%s}tc" % W["w"]):
                        cells.append("".join(t.text or "" for t in tc.iter("{%s}t" % W["w"])).strip())
                    rows.append(cells)
                if rows:
                    head = "".join(f"<th>{inline(c)}</th>" for c in rows[0])
                    body = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>"
                                   for r in rows[1:])
                    blocks.append({"kind": "table", "html":
                                   f'<div class="rf-table-wrap"><table><thead><tr>{head}</tr></thead>'
                                   f"<tbody>{body}</tbody></table></div>"})
    return blocks


# ---------------------------------------------------------------------------
# کشف مراجع و فراداده
# ---------------------------------------------------------------------------
def slug_dirs(include_example: bool) -> list[tuple[str, Path]]:
    found: list[tuple[str, Path]] = []
    if not REFS_SRC.is_dir():
        return found
    for item in sorted(REFS_SRC.iterdir()):
        if not item.is_dir() or item.name.startswith("."):
            continue
        if item.name.startswith("_") and not include_example:
            continue
        found.append((item.name, item))
    return found


def find_sources(folder: Path, private: Path | None) -> tuple[Path | None, Path | None]:
    """(فایل منبع، فایل ترجمه) — اول پوشهٔ عمومی، بعد raw_src/refs/<slug>/."""
    roots = [folder] + ([private] if private and private.is_dir() else [])
    source = fa_file = None
    for root in roots:
        for path in sorted(root.rglob("*")):
            if not path.is_file():
                continue
            rel_parts = set(path.relative_to(root).parts[:-1])
            if rel_parts & SKIP_DIRS:
                continue
            if fa_file is None and FA_RE.match(path.name):
                fa_file = path
            elif source is None and SOURCE_RE.match(path.name):
                source = path
    if source is None:  # هر فایل تنها با پسوند پشتیبانی‌شده
        for root in roots:
            for path in sorted(root.rglob("*")):
                if not path.is_file() or FA_RE.match(path.name) or path.name == "meta.json":
                    continue
                if path.suffix.lower() in (".md", ".markdown", ".txt", ".html", ".htm", ".pdf", ".docx"):
                    source = path
                    break
            if source:
                break
    return source, fa_file


def load_meta(folder: Path, slug: str, problems: list[str]) -> dict:
    meta_path = folder / "meta.json"
    meta: dict = {}
    if meta_path.is_file():
        try:
            meta = json.loads(read_text(meta_path))
        except json.JSONDecodeError as exc:
            problems.append(f"{slug}: meta.json معتبر نیست ({exc})")
    else:
        problems.append(f"{slug}: meta.json نیست")
    meta.setdefault("title_fa", slug)
    meta.setdefault("title_en", meta["title_fa"])
    meta.setdefault("kind", "other")
    meta.setdefault("subject", "")
    meta.setdefault("source", {})
    meta.setdefault("terms", [])
    meta.setdefault("summary_fa", "")
    if meta["kind"] not in KIND_LABEL:
        problems.append(f"{slug}: kind ناشناخته «{meta['kind']}»")
    rights = str(meta.get("rights", "")).strip()
    if not rights:
        problems.append(f"{slug}: rights تعیین نشده (private/licensed/public-domain/cc-by)")
    elif rights not in RIGHTS_OK:
        problems.append(f"{slug}: rights ناشناخته «{rights}»")
    meta["rights"] = rights
    return meta


# ---------------------------------------------------------------------------
# هم‌ترازی بند‌ها
# ---------------------------------------------------------------------------
AUTO_KINDS = {"page", "hr"}


def auto_fa(block: dict) -> str:
    if block["kind"] == "page":
        return f'<p class="rf-pagemark">— صفحهٔ {fa_num(block.get("page", 0))} —</p>'
    return ""


def pair(blocks: list[dict], fa_blocks: list[dict]) -> tuple[list[dict], list[str]]:
    """به هر بندِ انگلیسی، بندِ فارسیِ هم‌شماره را می‌چسباند."""
    misaligned = []
    fa_idx = 0
    for block in blocks:
        if block["kind"] in AUTO_KINDS:
            block["fa"] = auto_fa(block)
            block["fa_missing"] = False
            continue
        if fa_idx < len(fa_blocks):
            block["fa"] = fa_blocks[fa_idx]["html"]
            block["fa_kind"] = fa_blocks[fa_idx]["kind"]
            block["fa_missing"] = False
            fa_idx += 1
        else:
            block["fa"] = ""
            block["fa_missing"] = True
    extra = len(fa_blocks) - fa_idx
    if extra > 0:
        misaligned.append(f"{extra} بند فارسی اضافه است (بیشتر از بندهای متن اصلی)")
    return blocks, misaligned


# ---------------------------------------------------------------------------
# رندر صفحه
# ---------------------------------------------------------------------------
def subject_of(meta: dict) -> dict:
    key = str(meta.get("subject") or "")
    if key in D.SUBJECT_BY_KEY:
        return D.SUBJECT_BY_KEY[key]
    custom = {s["key"]: s for s in D.SUBJECTS}
    return custom.get(key) or {"key": "refs", "name": "مراجع", "nameEn": "References",
                               "hue": 222, "chroma": 58, "accent": 258, "icon": "chart",
                               "motif": "book", "tagline": "", "soon": False}


def source_pills(meta: dict) -> list[str]:
    src = meta.get("source") or {}
    pills = []
    if src.get("book"):
        pills.append(str(src["book"]))
    if src.get("edition"):
        pills.append(f"ویراست {src['edition']}")
    if src.get("year"):
        pills.append(fa_num(src["year"]))
    if src.get("chapter"):
        pills.append(f"فصل {fa_num(src['chapter'])}")
    if src.get("pages"):
        pills.append(f"ص {fa_num(src['pages'])}")
    if src.get("publisher"):
        pills.append(str(src["publisher"]))
    return pills


def head_html(meta: dict, subject: dict, base: str, noindex: bool) -> str:
    title = f"{meta['title_fa']} — مرجع دوزبانه"
    desc = (meta.get("summary_fa") or "").strip() or f"{meta['title_fa']} — متن کامل منبع و ترجمهٔ فارسی"
    head = H.head(title, desc[:180], base, subject, extra_css=("refs.css", "medx-tts.css"))
    if noindex:
        head += '\n<meta name="robots" content="noindex,nofollow">'
    return head


def topbar(base: str, extra_nav: str = "") -> str:
    nav = f"""<nav class="mx-top__nav" aria-label="ناوبری اصلی">
      <a href="{base}index.html">کتابخانه</a>
      <a href="{base}refs/index.html" aria-current="page">مراجع</a>
      <a href="{base}qbank/index.html">بانک سؤال</a>
      {extra_nav}
    </nav>"""
    return f"""<header class="mx-top">
  <div class="wrap mx-top__bar">
    {H.brand(base + "index.html", "درسنامه و مرجع دوزبانه")}
    {nav}
    <span class="mx-top__spacer"></span>
    {H.app_link()}
    <a class="iconbtn" href="{base}refs/index.html" title="همهٔ مراجع" aria-label="همهٔ مراجع">{H.ico('book', 17)}</a>
  </div>
</header>"""


def footer(base: str, subject: dict) -> str:
    return f"""<footer class="mx-foot">
  <div class="wrap mx-foot__in">
    <span class="mx-foot__brand">{H.ico('chart', 16)} {H.BRAND}</span>
    <span class="pill pill--line">مراجع · {escape(subject['name'])}</span>
    <span class="mx-foot__author">نویسنده: <b>{H.AUTHOR}</b></span>
    <span>متن اصلی دست‌نخورده؛ ترجمهٔ فارسی بند‌به‌بند.</span>
    <a href="{base}refs/index.html">همهٔ مراجع</a>
    <a href="{base}index.html">خانه</a>
  </div>
</footer>"""


def render_pair(block: dict) -> str:
    kind = block["kind"]
    en = block["html"]
    fa_html = block.get("fa") or ""
    missing = block.get("fa_missing")
    if kind == "hr":
        return '<hr class="rf-hr">'
    if kind == "page":
        return f'<div class="rf-pagebreak">{fa_html}</div>'
    if kind == "h":
        lvl = block.get("level", 3)
        fa_head = (f'<h{lvl} class="rf-head__fa">{unwrap(fa_html)}</h{lvl}>'
                   if not missing else
                   f'<h{lvl} class="rf-head__fa is-missing">ترجمه نیامده — {strip_tags(en)[:80]}</h{lvl}>')
        return (f'<div class="rf-head">{fa_head}'
                f'<p class="rf-head__en" lang="en" dir="ltr">{unwrap(en)}</p></div>')
    if kind == "fig":
        imgs = re.findall(r"<img\b[^>]*>", en, re.I)
        if not imgs:
            return ""
        fa_cap = (f'<span class="rf-cap__fa">{unwrap(fa_html)}</span>' if not missing
                  else '<span class="rf-cap__fa is-missing">ترجمهٔ زیرنویس نیامده</span>')
        en_cap = unwrap(_en_caption(en))
        cap = ""
        if strip_tags(fa_cap) or strip_tags(en_cap):
            cap = (f"<figcaption>{fa_cap}"
                   f'<span class="rf-cap__en" lang="en" dir="ltr">{en_cap}</span></figcaption>')
        return f'<div class="rf-fig"><figure>{"".join(imgs)}{cap}</figure></div>'
    en_cell = f'<div class="rf-cell rf-cell--en" lang="en" dir="ltr"><span class="rf-cell__tag">EN</span>{en}</div>'
    if missing:
        fa_cell = ('<div class="rf-cell rf-cell--fa is-missing" lang="fa" dir="rtl">'
                   '<span class="rf-cell__tag">FA</span>ترجمه نیامده</div>')
    else:
        fa_cell = (f'<div class="rf-cell rf-cell--fa" lang="fa" dir="rtl">'
                   f'<span class="rf-cell__tag">فارسی</span>{fa_html}</div>')
    return f'<div class="rf-pair">{en_cell}{fa_cell}</div>'


def _en_caption(en_html: str) -> str:
    m = re.search(r"<figcaption>(.*?)</figcaption>", en_html, re.S)
    return m.group(1) if m else ""


def unwrap(markup: str) -> str:
    """اگر کل قطعه یک <p> یا <h*> بود، پوسته‌اش را برمی‌دارد (برای سرتیتر/زیرنویس)."""
    markup = (markup or "").strip()
    m = re.fullmatch(r"<(p|h[1-6])>(.*)</\1>", markup, re.S)
    return m.group(2).strip() if m else markup


def render_page(slug: str, meta: dict, blocks: list[dict], media: Media,
                stats: dict, subject: dict, base: str = "../") -> str:
    noindex = meta.get("rights") == "private"
    pills = source_pills(meta)
    kind_label = KIND_LABEL.get(meta["kind"], "مرجع")
    rights = RIGHTS_LABEL.get(meta.get("rights", ""), "نامشخص")
    terms = [t for t in (meta.get("terms") or []) if t.get("en") or t.get("fa")]

    # بخش‌بندی: هر سرتیتر یک <section class="sec"> برای ناوبری TTS و پرش
    secs: list[list[dict]] = [[]]
    titles: list[str] = [meta["title_fa"]]
    for block in blocks:
        if block["kind"] == "h" and secs[-1]:
            secs.append([])
            titles.append(strip_tags(block.get("fa") or "") or strip_tags(block["html"]))
        secs[-1].append(block)

    sec_html = []
    for idx, (title, rows) in enumerate(zip(titles, secs), start=1):
        body = "".join(render_pair(b) for b in rows)
        if not body.strip():
            continue
        sec_html.append(
            f'<section class="rf-sec sec" id="sec-{idx}" data-sec-id="s{idx}" '
            f'data-sec-title="{escape(title, quote=True)}">{body}</section>'
        )

    terms_html = ""
    if terms:
        rows = "".join(
            f'<tr><td class="en">{inline(str(t.get("en", "")))}</td>'
            f'<td>{inline(str(t.get("fa", "")))}</td></tr>'
            for t in terms
        )
        terms_html = f"""<section class="rf-terms">
      <h2>اصطلاح‌نامهٔ همین مرجع</h2>
      <table><thead><tr><th>Latin / English</th><th>فارسی</th></tr></thead><tbody>{rows}</tbody></table>
    </section>"""

    notes = []
    notes.append(f"<b>حدود کاربرد:</b> این صفحه متن کامل منبع و ترجمهٔ فارسیِ آن است؛ "
                 f"جایگزین قضاوت بالینی نیست.")
    if meta.get("rights") == "private":
        notes.append("<b>انتشار:</b> این مرجع با مجوز «فقط استفادهٔ شخصی» علامت خورده و "
                     "برای موتورهای جست‌وجو بسته است (noindex).")
    if stats.get("missing", 0):
        notes.append(f"<b>{fa_num(stats['missing'])} بند</b> هنوز ترجمه نشده و با نشان "
                     "«ترجمه نیامده» مشخص است.")
    if media.missing:
        notes.append(f"<b>{fa_num(len(media.missing))} تصویر</b> در پوشهٔ مرجع پیدا نشد: "
                     + "، ".join(escape(m) for m in media.missing[:6]))
    if media.external:
        notes.append(f"<b>{fa_num(len(media.external))} تصویر</b> نشانی بیرونی داشت و برای "
                     "آفلاین‌بودن صفحه حذف شد؛ فایلش را در media/ بگذار.")
    note_parts = []
    for note in notes:
        warn_cls = " rf-note--warn" if ("ترجمه نشده" in note or "پیدا نشد" in note) else ""
        note_parts.append(f'<p class="rf-note{warn_cls}">{note}</p>')
    note_html = "".join(note_parts)

    src_line = meta.get("source_text") or " · ".join(pills) or "—"
    return f"""<!DOCTYPE html>
<html lang="fa" dir="rtl" style="{H.svar(subject)}">
<head>
{head_html(meta, subject, base, noindex)}
</head>
<body class="rf-page" data-title="{escape(meta['title_fa'], quote=True)}"
      data-subject-name="{escape(subject['name'], quote=True)}">
<a class="skip-link" href="#doc">رفتن به متن</a>
{topbar(base)}

<section class="rf-hero">
  <div class="wrap">
    <div class="rf-hero__kicker">
      <span class="pill">{escape(kind_label)}</span>
      <span class="pill pill--line">{escape(rights)}</span>
      <span class="pill pill--line">متن کامل + ترجمهٔ فارسی</span>
    </div>
    <h1>{escape(meta['title_fa'])}</h1>
    <p class="rf-hero__en" lang="en" dir="ltr">{escape(meta['title_en'])}</p>
    {f'<p class="rf-hero__lede">{inline(meta["summary_fa"])}</p>' if meta.get('summary_fa') else ''}
    <div class="rf-pills">
      <span class="pill pill--ghost" style="background:var(--b-100);border-color:var(--b-200);color:var(--b-800)">
        منبع: {escape(src_line)}
      </span>
    </div>
    <div class="rf-hero__stats">
      <div class="rf-stat"><b>{fa_num(stats['pairs'])}</b><span>بند دوزبانه</span></div>
      <div class="rf-stat"><b>{fa_num(stats['words_en'])}</b><span>واژهٔ انگلیسی</span></div>
      <div class="rf-stat"><b>{fa_num(stats['words_fa'])}</b><span>واژهٔ فارسی</span></div>
      <div class="rf-stat"><b>{fa_num(stats['figures'])}</b><span>تصویر منبع</span></div>
      <div class="rf-stat"><b>{fa_num(stats['coverage'])}٪</b><span>پوشش ترجمه</span></div>
    </div>
  </div>
</section>

<div class="rf-toolbar">
  <div class="wrap rf-toolbar__in">
    <div class="rf-seg" role="group" aria-label="زبان نمایش">
      <button type="button" data-rf-mode="both" aria-pressed="true">هر دو</button>
      <button type="button" data-rf-mode="fa" aria-pressed="false">فارسی</button>
      <button type="button" data-rf-mode="en" aria-pressed="false">English</button>
    </div>
    <div class="rf-seg" role="group" aria-label="اندازهٔ متن">
      <button type="button" data-rf-zoom="sm" aria-pressed="false">کوچک</button>
      <button type="button" data-rf-zoom="md" aria-pressed="true">معمولی</button>
      <button type="button" data-rf-zoom="lg" aria-pressed="false">بزرگ</button>
    </div>
    <span class="rf-toolbar__spacer"></span>
    <button class="rf-tool" type="button" data-rf-print>چاپ / PDF</button>
    <a class="rf-tool" href="index.html">همهٔ مراجع</a>
  </div>
</div>

<main class="rf-main" id="doc">
  <div class="wrap">
    <div class="rf-doc" data-mode="both" data-zoom="md">
      {''.join(sec_html)}
    </div>
    {terms_html}
    {note_html}
  </div>
</main>

{footer(base, subject)}
<script src="{base}assets/theme/refs.js{ASSET_V}" defer></script>
<script src="{base}assets/theme/medx-tts.js{ASSET_V}" defer></script>
</body>
</html>
"""


def render_index(entries: list[dict], subject: dict, base: str = "../") -> str:
    cards = []
    for e in sorted(entries, key=lambda x: (x["title_fa"])):
        meta_bits = [f'{fa_num(e["pairs"])} بند', f'{fa_num(e["figures"])} تصویر',
                     f'{fa_num(e["coverage"])}٪ ترجمه']
        cards.append(f"""<a class="rf-card" href="{escape(e['path'].split('/')[-1], quote=True)}">
  <div class="rf-card__top"><span class="rf-card__kind">{escape(KIND_LABEL.get(e['kind'], 'مرجع'))}</span>
    <span class="pill pill--line">{escape(RIGHTS_LABEL.get(e['rights'], '—'))}</span></div>
  <h3>{escape(e['title_fa'])}</h3>
  <p class="rf-card__en" lang="en" dir="ltr">{escape(e['title_en'])}</p>
  <p class="rf-card__src">{escape(e.get('source_line') or '—')}</p>
  <div class="rf-card__meta">{''.join(f'<span class="lc-badge">{m}</span>' for m in meta_bits)}</div>
  <span class="rf-card__go">خواندن دوزبانه ←</span>
</a>""")
    total_pairs = sum(e["pairs"] for e in entries)
    total_words = sum(e["words_en"] for e in entries)
    body = "".join(cards) or ('<p class="rf-empty">هنوز مرجعی ساخته نشده است. یک پوشه در '
                              '<code>refs/</code> بگذار و <code>python3 build/refs_build.py</code> را اجرا کن.</p>')
    return f"""<!DOCTYPE html>
<html lang="fa" dir="rtl" style="{H.svar(subject)}">
<head>
{H.head("مراجع دوزبانه — کتابخانهٔ مدیکال",
          "متن کامل منابع پزشکی همراه ترجمهٔ فارسی بند‌به‌بند و تصویرهای خودِ منبع.",
          base, subject, extra_css=("refs.css", "medx-tts.css"))}
</head>
<body class="rf-page">
<a class="skip-link" href="#refs">رفتن به فهرست مراجع</a>
{topbar(base)}
<section class="rf-hero">
  <div class="wrap">
    <div class="rf-hero__kicker"><span class="pill">مراجع</span>
      <span class="pill pill--line">متن کامل + ترجمهٔ فارسی</span></div>
    <h1>مراجعِ دوزبانه</h1>
    <p class="rf-hero__lede">هر مرجع با متن اصلی انگلیسیِ دست‌نخورده و ترجمهٔ فارسیِ بند‌به‌بند،
      همراه تصویرهای خودِ منبع. اصطلاحات پزشکی در متن فارسی حفظ می‌شوند.</p>
    <p class="rf-hero__note" style="margin:14px 0 0;padding:10px 14px;border-radius:12px;background:rgba(46,58,95,.06);font-size:.82rem;line-height:1.9">
      فصل‌های هریسون متن پروانه‌دار (licensed) هستند و به‌عمد از مخزن git بیرون نگه داشته می‌شوند؛
      بنابراین فقط در ساخت محلی دیده می‌شوند و در نسخهٔ منتشرشدهٔ سایت وجود ندارند.</p>
    <div class="rf-hero__stats">
      <div class="rf-stat"><b>{fa_num(len(entries))}</b><span>مرجع</span></div>
      <div class="rf-stat"><b>{fa_num(total_pairs)}</b><span>بند دوزبانه</span></div>
      <div class="rf-stat"><b>{fa_num(total_words)}</b><span>واژهٔ انگلیسی</span></div>
    </div>
  </div>
</section>
<main class="rf-main" id="refs">
  <div class="wrap">
    <div class="mx-search" style="max-width:420px;margin-bottom:16px">
      {H.ico('search', 15)}
      <input type="search" data-rf-search placeholder="جست‌وجو در مراجع…" aria-label="جست‌وجو در مراجع">
    </div>
    <div class="rf-cards">{body}</div>
    <p class="rf-empty" data-rf-empty hidden>مرجعی با این عبارت پیدا نشد.</p>
    <p class="rf-note">هر مرجع از یک پوشه در <code>refs/</code> ساخته می‌شود:
      <code>meta.json</code> + <code>source.*</code> + <code>source.fa.md</code>.
      راهنما: <code>refs/README.md</code>.</p>
  </div>
</main>
{footer(base, subject)}
<script src="{base}assets/theme/refs.js{ASSET_V}" defer></script>
</body>
</html>
"""


# ---------------------------------------------------------------------------
# ساخت
# ---------------------------------------------------------------------------
def build_one(slug: str, folder: Path, problems: list[str], strict: bool) -> dict | None:
    meta = load_meta(folder, slug, problems)
    private = RAW_SRC / slug
    source, fa_file = find_sources(folder, private)
    if source is None:
        problems.append(f"{slug}: فایل source پیدا نشد (md/txt/html/pdf/docx)")
        return None
    if fa_file is None:
        problems.append(f"{slug}: فایل ترجمه (source.fa.md) پیدا نشد — همه بندها «ترجمه نیامده»")

    roots = [source.parent] + ([private] if private.is_dir() else []) + [folder]
    media = Media(slug, roots)
    warnings: list[str] = []

    def warn(msg: str) -> None:
        warnings.append(msg)

    suffix = source.suffix.lower()
    media_outbacks = REFS_OUT / "media" / slug
    if media_outbacks.is_dir():
        shutil.rmtree(media_outbacks)

    if suffix in (".md", ".markdown", ".txt"):
        blocks = parse_md(read_text(source), media)
        lang_note = "markdown"
    elif suffix in (".html", ".htm"):
        blocks = parse_html_doc(read_text(source), media)
        lang_note = "html"
    elif suffix == ".pdf":
        blocks = parse_pdf(source, media, warn)
        lang_note = "pdf"
    elif suffix == ".docx":
        blocks = parse_docx(source, media, warn)
        lang_note = "docx"
    else:
        problems.append(f"{slug}: پسوند پشتیبانی‌نشده {suffix}")
        return None

    if not blocks:
        problems.append(f"{slug}: هیچ بندی از منبع استخراج نشد")
        return None

    fa_blocks = parse_md(read_text(fa_file), None) if fa_file else []
    # اگر منبع با سرتیتری هم‌نامِ خودِ مرجع شروع شود، تکرارش در هدر لازم نیست
    if blocks and blocks[0]["kind"] == "h":
        first_en = strip_tags(blocks[0]["html"])
        fa_head = strip_tags(fa_blocks[0]["html"]) if fa_blocks else ""
        if (same_title(first_en, meta.get("title_en", ""))
                or (fa_head and same_title(fa_head, meta.get("title_fa", "")))):
            blocks = blocks[1:]
            if fa_blocks:
                fa_blocks = fa_blocks[1:]
    blocks, misaligned = pair(blocks, fa_blocks)
    if misaligned:
        problems.append(f"{slug}: {'؛ '.join(misaligned)}")

    translatable = [b for b in blocks if b["kind"] not in AUTO_KINDS]
    missing = sum(1 for b in translatable if b.get("fa_missing"))
    coverage = round(100 * (len(translatable) - missing) / max(1, len(translatable)))
    stats = {
        "pairs": len(translatable),
        "words_en": sum(words(b["html"]) for b in blocks),
        "words_fa": sum(words(b.get("fa") or "") for b in blocks),
        "figures": sum(1 for b in blocks if b["kind"] == "fig" and "<img" in b["html"]),
        "coverage": coverage,
        "missing": missing,
    }
    if strict and missing:
        problems.append(f"{slug}: {missing} بند ترجمه‌نشده (حالت --strict)")

    subject = subject_of(meta)
    page = render_page(slug, meta, blocks, media, stats, subject)
    REFS_OUT.mkdir(parents=True, exist_ok=True)
    out_path = REFS_OUT / f"{slug}.html"
    out_path.write_text(page, encoding="utf-8")

    if warnings:
        problems.extend(f"{slug}: {w}" for w in warnings)

    return {
        "slug": slug,
        "path": f"refs/{slug}.html",
        "title_fa": meta["title_fa"],
        "title_en": meta["title_en"],
        "kind": meta["kind"],
        "rights": meta.get("rights", ""),
        "subject": meta.get("subject", ""),
        "source": meta.get("source", {}),
        "source_line": meta.get("source_text") or " · ".join(source_pills(meta)),
        "summary_fa": meta.get("summary_fa", ""),
        "format": lang_note,
        "source_file": source.name,
        "translation_file": fa_file.name if fa_file else "",
        "pairs": stats["pairs"],
        "words_en": stats["words_en"],
        "words_fa": stats["words_fa"],
        "figures": stats["figures"],
        "coverage": stats["coverage"],
        "missing": stats["missing"],
        "media": media.copied,
        "media_missing": media.missing,
        "media_external": media.external,
        "terms": len(meta.get("terms") or []),
    }


def sync_theme() -> None:
    dst = CONTENT / "assets" / "theme"
    dst.mkdir(parents=True, exist_ok=True)
    for name in THEME_EXTRA:
        src = ASSETS / "theme" / name
        if src.is_file():
            shutil.copy2(src, dst / name)


def ensure_portal_link() -> bool:
    """پیوند «مراجع» را در نوار بالای صفحهٔ خانه می‌نشاند (تکرارپذیر)."""
    home = CONTENT / "index.html"
    if not home.is_file():
        return False
    text = home.read_text(encoding="utf-8")
    if 'href="refs/index.html"' in text:
        return False
    anchor = '<a href="qbank/index.html">بانک سؤال</a>'
    link = '\n      <a href="refs/index.html">مراجع</a>'
    if anchor in text:
        text = text.replace(anchor, anchor + link, 1)
        home.write_text(text, encoding="utf-8")
        return True
    start = text.find('<a href="qbank/index.html"')
    if start == -1:
        return False
    end = text.find("</a>", start)
    if end == -1:
        return False
    end += 4
    text = text[:end] + link + text[end:]
    home.write_text(text, encoding="utf-8")
    return True


def write_index(entries: list[dict]) -> None:
    subject = subject_of({})
    if entries:
        keys = [e["subject"] for e in entries if e.get("subject")]
        if keys:
            subject = subject_of({"subject": keys[0]})
    page = render_index(entries, subject)
    REFS_OUT.mkdir(parents=True, exist_ok=True)
    (REFS_OUT / "index.html").write_text(page, encoding="utf-8")


def write_manifest(entries: list[dict]) -> None:
    manifest = {
        "schema": "medx-refs/1",
        "updatedAt": time.strftime("%Y-%m-%d"),
        "basePath": "",
        "index": "refs/index.html",
        "note": "هر مرجع: متن اصلی دست‌نخورده + ترجمهٔ فارسیِ بند‌به‌بند + تصویرهای خود منبع.",
        "counts": {
            "refs": len(entries),
            "pairs": sum(e["pairs"] for e in entries),
            "wordsEn": sum(e["words_en"] for e in entries),
            "wordsFa": sum(e["words_fa"] for e in entries),
            "figures": sum(e["figures"] for e in entries),
        },
        "refs": entries,
    }
    (REFS_OUT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def sync_docs(verbose: bool = True) -> None:
    script = ROOT / "build" / "sync_docs.py"
    try:
        subprocess.run([sys.executable, str(script)], check=True,
                       stdout=subprocess.DEVNULL if not verbose else None)
        if verbose:
            print("✓ docs/lib و docs/assets همگام شد")
    except Exception as exc:  # pragma: no cover - دفاعی
        print(f"! همگام‌سازی docs انجام نشد: {exc}")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="ساخت مراجع دوزبانه (متن کامل + ترجمه)")
    ap.add_argument("--only", help="فقط یک مرجع (نام پوشه)")
    ap.add_argument("--check", action="store_true", help="فقط بازرسی؛ چیزی نوشته نمی‌شود")
    ap.add_argument("--strict", action="store_true", help="بند ترجمه‌نشده = خطا")
    ap.add_argument("--include-example", action="store_true", help="پوشه‌های _example هم ساخته شوند")
    ap.add_argument("--no-sync", action="store_true", help="بدون همگام‌سازی docs")
    args = ap.parse_args(argv)

    started = time.time()
    problems: list[str] = []
    entries: list[dict] = []
    targets = slug_dirs(args.include_example)
    if args.only:
        targets = [(s, p) for s, p in targets if s == args.only]
        if not targets:
            print(f"! مرجعی با نام «{args.only}» پیدا نشد")
            return 1
    if not targets:
        print("! هیچ پوشه‌ای در refs/ نیست — راهنما: refs/README.md")

    for slug, folder in targets:
        if args.check:
            meta = load_meta(folder, slug, problems)
            source, fa_file = find_sources(folder, RAW_SRC / slug)
            if source is None:
                problems.append(f"{slug}: فایل source پیدا نشد")
            if fa_file is None:
                problems.append(f"{slug}: فایل source.fa.md پیدا نشد")
            print(f"  · {slug:<34} منبع={source.name if source else '—':<18} "
                  f"ترجمه={fa_file.name if fa_file else '—'}")
            continue
        entry = build_one(slug, folder, problems, args.strict)
        if entry:
            entries.append(entry)
            print(f"  ✓ {slug:<34} بند={entry['pairs']:<4} تصویر={entry['figures']:<3} "
                  f"ترجمه={entry['coverage']}%  ({entry['format']})")

    if args.check:
        for p in problems:
            print("  ✗", p)
        print(f"\nبازرسی: {len(problems)} ایراد" + ("" if problems else " — همه‌چیز مرتب است"))
        return 1 if problems else 0

    if entries:
        # مراجع ساخته‌شده در این اجرا + آن‌هایی که از قبل در manifest هستند
        known = {}
        manifest_path = REFS_OUT / "manifest.json"
        if manifest_path.is_file():
            try:
                for item in json.loads(read_text(manifest_path)).get("refs", []):
                    if (REFS_OUT / f"{item['slug']}.html").is_file():
                        known[item["slug"]] = item
            except json.JSONDecodeError:
                pass
        for item in entries:
            known[item["slug"]] = item
        all_entries = list(known.values())
        sync_theme()
        write_index(all_entries)
        write_manifest(all_entries)
        changed = ensure_portal_link()
        print(f"✓ {len(entries)} مرجع ساخته شد · {len(all_entries)} در آرشیو"
              + (" · پیوند «مراجع» به صفحهٔ خانه اضافه شد" if changed else ""))
        if not args.no_sync:
            sync_docs()

    REPORT.write_text(json.dumps({
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "problems": problems,
        "refs": entries,
    }, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    if problems:
        print("\n⚠ هشدارها:")
        for p in problems[:40]:
            print("  -", p)
    print(f"\nپایان در {time.time() - started:.1f} ثانیه")
    return 1 if (args.strict and problems) else 0


if __name__ == "__main__":
    sys.exit(main())
