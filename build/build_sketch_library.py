#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ساخت بخش «اسکچ‌نوت» — آرشیو مستقل خلاصه‌های تصویری (PNG دست‌نویس)

این بخش از درس‌نامه‌ها کاملاً جداست:
  • محتوا:      content/sketches/index.html  (برگهٔ آرشیو؛ فهرست همهٔ تصاویر)
                content/sketches/<subject>.html (یک صفحه برای هر درس)
  • تصاویر:     content/sketches/img/<subject>/NN-<slug>.png   (اندازهٔ اصلی، بدون تغییر، ۴۰۸۰px)
  • مشتق‌ها:    content/sketches/thumb/<subject>/*.jpg  (۶۰۰px، کارت‌ها)
                content/sketches/mid/<subject>/*.webp   (۱۶۰۰px، پیش‌نمایش سبک)
  • انتشار:     docs/lib/... با همان مسیرهای نسبی، بدون هیچ ویرایشی

اصل طراحی (از نسخهٔ ۲ — «PNG مستقیم، بدون صفحهٔ واسطه»)
  هر تصویر فقط از طریق خودِ فایل PNG باز می‌شود (lightbox روی همین صفحه‌ها یا
  لینک مستقیم PNG). برای هیچ اسکچ‌نوتی صفحهٔ HTML جدا ساخته نمی‌شود؛ نسخهٔ قبلی
  برای هر تصویر یک «صفحهٔ تک‌تصویر» می‌ساخت که حذف شد. عنوان هر تصویر از عنوان
  درسنامهٔ متناظر (h1) می‌آید و جای دیگری تکرار نمی‌شود.

  در لایت‌باکس، بزرگ‌نمایی فقط با «پینچ دو انگشت» (TouchEvent با دو اشاره‌گر)،
  دو-ضربه و چرخ ماوس/ترک‌پد انجام می‌شود؛ هیچ دکمهٔ زوم (+/−/اندازهٔ صفحه) وجود
  ندارد. تک‌انگشتی تصویر را جابه‌جا می‌کند.

منبع تصاویر، زیپ‌های آپلودشده در ریشهٔ مخزن یا خود processall.zip:
    orthopedics-sketchnotes-20-png.zip     → ۲۰ تصویر، فصل ۱–۲۳ ارتوپدی
    infectious-sketchnotes-47-png(1).zip   → ۴۷ تصویر، درس ۱۲۴–۳۱۵ عفونی + سل ۱۴۰۳
    processall.zip (سه زیپ درونش):
        ent-sketchnotes-32-png (1).zip     → ۳۲ تصویر، ۳۲ درسنامهٔ ENT
        surgery-sketchnotes-29-png (1).zip → ۲۹ تصویر، ۲۸ فصل جراحی + ۱ درس تخصصی
        urology-sketchnotes-28-png (1).zip → ۲۸ تصویر، ۲۸ درسنامهٔ اورولوژی

اجرا:
    python3 build/build_sketch_library.py             # بازسازی کامل
    python3 build/build_sketch_library.py --check     # فقط بررسی هم‌خوانی، بدون نوشتن
    python3 build/build_sketch_library.py --thumbs-only  # فقط مشتق‌ها (بدون بازنویسی صفحات)
"""
from __future__ import annotations

import html
import json
import re
import shutil
import struct
import subprocess
import sys
import unicodedata
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
OUT = CONTENT / "sketches"
IMG = OUT / "img"
THUMB = OUT / "thumb"
MID = OUT / "mid"
AUTHOR = "مهدی محمدرحیمی"

# ── رنگ/تم هر درس — از content/manifest.json خوانده می‌شود ─────────────────────
# یک منبعِ رنگ برای کل کتابخانه: هر درس همان hue/chroma/نامی را می‌گیرد که
# صفحهٔ خانه و صفحهٔ درسش دارند. مقادیر زیر فقط fallback‌اند (اگر مانیفست نبود
# یا درس تازه بود). اعداد هم‌خوان با build/subjects.json و بررسی‌شده‌اند:
# ارتوپدی ۱۶ · عفونی ۱۶۸ · جراحی ۲۴۰ · اورولوژی ۴۴ · ENT ۲۷۲.
THEME_FALLBACK = {
    "orthopedics": {"h": 16, "c": 62, "a": 214, "name": "ارتوپدی", "en": "Orthopedics"},
    "infectious": {"h": 168, "c": 62, "a": 174, "name": "عفونی", "en": "Infectious Diseases"},
    "surgery": {"h": 240, "c": 46, "a": 214, "name": "جراحی", "en": "Surgery"},
    "urology": {"h": 44, "c": 72, "a": 174, "name": "اورولوژی", "en": "Urology"},
    "ent": {"h": 272, "c": 58, "a": 174, "name": "گوش، حلق و بینی", "en": "Otolaryngology (ENT)"},
}


def load_theme() -> dict[str, dict]:
    """hue/chroma/نام هر درس را از manifest ریشهٔ کتابخانه می‌خواند (fallback ثابت)."""
    theme = {k: dict(v) for k, v in THEME_FALLBACK.items()}
    man = CONTENT / "manifest.json"
    if man.exists():
        try:
            rows = json.loads(man.read_text(encoding="utf-8")).get("subjects", [])
        except (ValueError, OSError):
            rows = []
        for row in rows:
            key = row.get("key")
            if key not in theme:
                continue
            if isinstance(row.get("hue"), int):
                theme[key]["h"] = row["hue"]
            if isinstance(row.get("chroma"), int):
                theme[key]["c"] = row["chroma"]
            if row.get("name"):
                theme[key]["name"] = row["name"]
            if row.get("nameEn"):
                theme[key]["en"] = row["nameEn"]
    return theme


THEME = load_theme()

# ترتیب نمایش در برگهٔ آرشیو — مثل ترتیب درس‌ها در صفحهٔ خانه
ORDER = ("infectious", "surgery", "ent", "urology", "orthopedics")

SETS = [
    {
        "key": "orthopedics",
        "zip": ROOT / "orthopedics-sketchnotes-20-png.zip",
        "prefix": "",
        "lesson": "orthopedics",
        "page": "subject/orthopedics.html",
        "note": "۲۰ اسکچ‌نوت · فصل ۱ تا ۲۳",
    },
    {
        "key": "infectious",
        "zip": ROOT / "infectious-sketchnotes-47-png(1).zip",
        "prefix": "",
        "lesson": "infectious",
        "page": "subject/infectious.html",
        "note": "۴۷ اسکچ‌نوت · درس ۱۲۴ تا ۳۱۵ + سل ۱۴۰۳",
    },
    # سه مجموعهٔ تازه — درون processall.zip هستند (اگر مستقلاً در ریشه باشند، همان‌ها مبنا می‌شوند)
    {
        "key": "ent",
        "zip": ROOT / "processall.zip",
        "member_prefix": "ent-sketchnotes-32-png (1).zip",
        "inner_prefix": "ent",
        "lesson": "ent",
        "page": "subject/ent.html",
        "note": "۳۲ اسکچ‌نوت · ۳۲ درسنامهٔ هندبوک اتولارینگولوژی",
    },
    {
        "key": "surgery",
        "zip": ROOT / "processall.zip",
        "member_prefix": "surgery-sketchnotes-29-png (1).zip",
        "inner_prefix": "surg",
        "lesson": "surgery",
        "page": "subject/surgery.html",
        "note": "۲۹ اسکچ‌نوت · ۲۸ فصل جراحی + عوارض بارداری",
    },
    {
        "key": "urology",
        "zip": ROOT / "processall.zip",
        "member_prefix": "urology-sketchnotes-28-png (1).zip",
        "inner_prefix": "uro",
        "lesson": "urology",
        "page": "subject/urology.html",
        "note": "۲۸ اسکچ‌نوت · ۲۸ درسنامهٔ اورولوژی سیم‌فروش",
    },
]

FA_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")


def fa(n: int | str) -> str:
    return str(n).translate(FA_DIGITS)


def norm(s: str) -> str:
    """یکسان‌سازی ساده برای تطبیق نام‌ها."""
    s = unicodedata.normalize("NFC", s)
    return re.sub(r"[\s\-_]+", "", s).lower()


# ── استخراج عنوان درس از صفحات درس‌نامه (بدون وابستگی به کتابخانهٔ بیرونی) ────
def page_titles() -> dict[str, dict[str, str]]:
    titles: dict[str, dict[str, str]] = {}
    for key in THEME:
        d = CONTENT / key
        titles[key] = {}
        if not d.is_dir():
            continue
        for f in d.glob("*.html"):
            t = f.read_text(encoding="utf-8", errors="ignore")
            m = re.search(r"<h1[^>]*>(.*?)</h1>", t, re.S)
            if not m:
                continue
            title = re.sub(r"<[^>]+>", "", m.group(1)).strip()
            m2 = re.search(r"<small>(.*?)</small>", t, re.S)
            sub = re.sub(r"<[^>]+>", "", m2.group(1)).strip() if m2 else ""
            titles[key][f.name] = {"title": title, "sub": sub}
    return titles


def ortho_lesson_for(png_name: str) -> str | None:
    """01-ch01-basics.png → chapter-01.html"""
    m = re.match(r"\d+-ch(\d+)-", png_name)
    return f"chapter-{m.group(1)}.html" if m else None


def inf_lesson_for(png_name: str) -> str | None:
    """03-131-pneumonia.png → 131-pneumonia.html ؛ 45-tb-1403-treatment.png → tb-1403-treatment.html"""
    m = re.match(r"\d+-(.+)\.png$", png_name)
    return f"{m.group(1)}.html" if m else None


def ent_lesson_for(png_name: str) -> str | None:
    """01-ent01-patient-imaging-heme.png → 01-1-0-to-1-2-patient-approach-imaging-hematology.html

    اسکچ‌نوت‌های ENT با شمارهٔ ترتیب درس صفحه‌گذاری شده‌اند (ent01 … ent32) و
    درسنامه‌ها هم با همان ترتیب در content/ent/ هستند.
    """
    m = re.match(r"\d+-ent(\d+)-", png_name)
    if not m:
        return None
    n = int(m.group(1))
    files = sorted(p.name for p in (CONTENT / "ent").glob("*.html"))
    return files[n - 1] if 1 <= n <= len(files) else None


def surgery_lesson_for(png_name: str) -> str | None:
    """01-surg01-perioperative-care.png → 01-perioperative-care.html
    29-surg29-gi-renal-pregnancy-complications.png → gastrointestinal-renal-and-surgical-complications.html
    """
    m = re.match(r"\d+-surg(\d+)-(.+)\.png$", png_name)
    if not m:
        return None
    n, slug = int(m.group(1)), m.group(2)
    candidate = f"{n:02d}-{slug}.html"
    if (CONTENT / "surgery" / candidate).exists():
        return candidate
    if n == 29:
        return "gastrointestinal-renal-and-surgical-complications.html"
    return None


def urology_lesson_for(png_name: str) -> str | None:
    """01-uro01-emergencies.png → chapter-01.html ؛ 06-uro07-nonspecific-uti.png → chapter-07.html"""
    m = re.match(r"\d+-uro(\d+)-", png_name)
    return f"chapter-{m.group(1)}.html" if m else None


def lesson_for(key: str, png_name: str) -> str | None:
    return {
        "orthopedics": ortho_lesson_for,
        "infectious": inf_lesson_for,
        "ent": ent_lesson_for,
        "surgery": surgery_lesson_for,
        "urology": urology_lesson_for,
    }[key](png_name)


def label_for(key: str, png_name: str, titles: dict[str, dict[str, str]]) -> tuple[str, str]:
    """(برچسب کوتاه، عنوان کامل) برای هر اسکچ‌نوت."""
    lesson = lesson_for(key, png_name)
    info = titles.get(key, {}).get(lesson or "", {})
    title = info.get("title") or Path(png_name).stem
    if key == "orthopedics":
        m = re.match(r"\d+-ch(\d+)-", png_name)
        num = m.group(1) if m else ""
        return (f"فصل {fa(int(num))}" if num else "فصل —"), title
    if key == "infectious":
        m = re.match(r"\d+-(\d+)-", png_name)
        if m:
            return f"درس {fa(int(m.group(1)))}", title
        if "tb-1403" in png_name:
            return "سل ۱۴۰۳", title
    if key == "surgery":
        m = re.match(r"\d+-surg(\d+)-", png_name)
        if m:
            n = int(m.group(1))
            return ("عوارض بارداری" if n == 29 else f"فصل {fa(n)}"), title
    if key == "urology":
        m = re.match(r"\d+-uro(\d+)-", png_name)
        if m:
            return f"فصل {fa(int(m.group(1)))}", title
    if key == "ent":
        m = re.match(r"\d+-ent(\d+)-", png_name)
        if m:
            n = int(m.group(1))
            return f"درس {fa(n)}", title
    return "—", title


# ── فهرست تصاویر درون زیپ‌ها ─────────────────────────────────────────────────
def zip_png_names(spec: dict) -> list[str]:
    """نام فایل‌های PNG یک مجموعه؛ چه زیپ مستقیم باشد چه زیپی درون processall.zip."""
    if "member_prefix" in spec:
        outer = spec["zip"]
        if not outer.exists():
            return []
        with zipfile.ZipFile(outer) as z:
            member = next((n for n in z.namelist() if n.startswith(spec["member_prefix"])), None)
            if member is None:
                return []
            import io

            with zipfile.ZipFile(io.BytesIO(z.read(member))) as inner:
                return sorted(n for n in inner.namelist() if n.lower().endswith(".png"))
    if not spec["zip"].exists():
        return []
    with zipfile.ZipFile(spec["zip"]) as z:
        return sorted(n for n in z.namelist() if n.lower().endswith(".png"))


def read_png(spec: dict, name: str) -> bytes:
    """بایت‌های یک PNG — بایت‌به‌بایت از همان زیپ."""
    if "member_prefix" in spec:
        import io

        with zipfile.ZipFile(spec["zip"]) as z:
            member = next(n for n in z.namelist() if n.startswith(spec["member_prefix"]))
            with zipfile.ZipFile(io.BytesIO(z.read(member))) as inner:
                return inner.read(name)
    with zipfile.ZipFile(spec["zip"]) as z:
        return z.read(name)


# ── CSS اختصاصی بخش (فقط روی صفحات اسکچ‌نوت بار می‌شود) ───────────────────────
CSS = """
/* ===== کتابخانهٔ اسکچ‌نوت — لایهٔ مستقل روی medx-core.css ===== */
body.sk{--sk-h:var(--h);--sk-c:var(--c);--sk-a:var(--a)}
.sk .wrap{max-width:1280px}

/* سربرگ */
.sk-top{position:sticky;top:0;z-index:40;background:linear-gradient(135deg,hsl(var(--h) var(--c) 26%),hsl(var(--h) var(--c) 34%));color:#fff;
  box-shadow:0 6px 22px -12px rgba(15,23,42,.5)}
.sk-top__in{display:flex;align-items:center;gap:12px;min-height:60px;flex-wrap:wrap;padding-block:8px}
.sk-brand{display:flex;align-items:center;gap:9px;color:#fff;text-decoration:none;font-weight:800}
.sk-brand:hover{text-decoration:none;opacity:.92}
.sk-brand small{display:block;font-weight:500;font-size:.72rem;opacity:.78}
.sk-top__nav{display:flex;gap:4px;margin-inline-start:8px;flex-wrap:wrap}
.sk-top__nav a{color:#fff;text-decoration:none;font-size:.83rem;padding:6px 11px;border-radius:var(--r-full);background:rgba(255,255,255,.1);transition:.15s}
.sk-top__nav a:hover,.sk-top__nav a[aria-current]{background:rgba(255,255,255,.22);text-decoration:none}
.sk-top__sp{flex:1 1 auto}

/* هدر صفحه */
.sk-hero{padding-block:26px 10px}
.sk-hero .eyebrow{display:inline-block;font-size:.76rem;font-weight:700;letter-spacing:.02em;color:hsl(var(--h) var(--c) 38%);
  background:var(--b-100);border-radius:var(--r-full);padding:4px 12px}
.sk-hero h1{margin:10px 0 6px;font-size:clamp(1.6rem,3.6vw,2.2rem);line-height:1.35}
.sk-hero p{margin:0;color:var(--ink-3);max-width:70ch;font-size:.95rem}

/* شبکهٔ کارت‌ها (برگهٔ آرشیو) */
.sk-grid{display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(268px,1fr));padding-block:18px 8px}
.sk-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);overflow:hidden;text-decoration:none;
  color:inherit;box-shadow:var(--sh-1);transition:transform .18s,box-shadow .18s,border-color .18s;display:flex;flex-direction:column}
.sk-card:hover,.sk-card:focus-visible{transform:translateY(-3px);box-shadow:var(--sh-3);border-color:var(--b-300);text-decoration:none;outline:none}
.sk-card__thumb{position:relative;aspect-ratio:4/3;overflow:hidden;background:var(--surface-3);border-bottom:1px solid var(--line-2)}
.sk-card__thumb img{width:100%;height:100%;object-fit:cover;object-position:top center;display:block;transition:transform .35s}
.sk-card:hover .sk-card__thumb img{transform:scale(1.04)}
.sk-card__badge{position:absolute;inset-inline-start:10px;top:10px;background:rgba(17,24,39,.72);color:#fff;font-size:.7rem;font-weight:700;
  padding:3px 9px;border-radius:var(--r-full);backdrop-filter:blur(4px)}
.sk-card__body{padding:12px 14px 14px;display:flex;flex-direction:column;gap:6px;flex:1}
.sk-card__kicker{font-size:.72rem;font-weight:700;color:hsl(var(--h) var(--c) 42%)}
.sk-card__title{font-size:.95rem;font-weight:700;line-height:1.6;margin:0}
.sk-card__foot{margin-top:auto;display:flex;align-items:center;gap:8px;font-size:.74rem;color:var(--ink-4);padding-top:6px}
.sk-card__foot span:last-child{margin-inline-start:auto;color:hsl(var(--h) var(--c) 42%);font-weight:700}

/* نوار ابزار گالری */
.sk-tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding-block:16px 6px}
.sk-search{position:relative;flex:1 1 260px;max-width:420px}
.sk-search input{width:100%;padding:9px 36px 9px 14px;border-radius:var(--r-full);border:1px solid var(--line);
  background:var(--surface);font:inherit;font-size:.88rem;color:var(--ink)}
.sk-search input:focus{outline:none;border-color:var(--b-400);box-shadow:var(--focus-ring)}
.sk-search svg{position:absolute;inset-inline-end:12px;top:50%;transform:translateY(-50%);color:var(--ink-4)}
.sk-chip{font-size:.8rem;padding:6px 13px;border-radius:var(--r-full);border:1px solid var(--line);background:var(--surface);
  color:var(--ink-2);cursor:pointer;font-family:inherit}
.sk-chip:hover{border-color:var(--b-300);background:var(--b-50)}
.sk-chip[aria-pressed="true"]{background:hsl(var(--h) var(--c) 34%);border-color:transparent;color:#fff;font-weight:700}
.sk-count{font-size:.78rem;color:var(--ink-4);margin-inline-start:auto}

/* گالری تصاویر — خود PNG، بدون هیچ صفحهٔ واسطه */
.sk-gallery{display:grid;gap:20px;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));padding-block:10px 40px}
.sk-item{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);overflow:hidden;box-shadow:var(--sh-1);
  display:flex;flex-direction:column;scroll-margin-top:80px}
.sk-item__btn{display:block;width:100%;padding:0;border:0;background:var(--surface-3);cursor:zoom-in;position:relative;line-height:0}
.sk-item__btn img{width:100%;height:auto;display:block}
.sk-item__btn::after{content:"⤢ تمام‌صفحه";position:absolute;inset-inline-end:10px;bottom:10px;background:rgba(17,24,39,.74);color:#fff;
  font-size:.72rem;font-weight:700;padding:4px 10px;border-radius:var(--r-full);opacity:0;transform:translateY(4px);transition:.18s;
  font-family:var(--font);line-height:1.7}
.sk-item__btn:hover::after,.sk-item__btn:focus-visible::after{opacity:1;transform:none}
.sk-item__cap{padding:10px 14px 12px;display:flex;gap:10px;align-items:flex-start;border-top:1px solid var(--line-2)}
.sk-item__no{flex:0 0 auto;width:26px;height:26px;border-radius:8px;display:grid;place-items:center;font-size:.74rem;font-weight:800;
  background:var(--b-100);color:hsl(var(--h) var(--c) 34%)}
.sk-item__txt{min-width:0;flex:1}
.sk-item__txt b{display:block;font-size:.9rem;line-height:1.6}
.sk-item__txt a{font-size:.74rem;color:var(--ink-3);text-decoration:none;border-bottom:1px dashed var(--line)}
.sk-item__txt a:hover{color:hsl(var(--h) var(--c) 40%);border-color:currentColor;text-decoration:none}
.sk-item__png{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:6px;font-size:.72rem}
.sk-item__png a{color:hsl(var(--h) var(--c) 40%);font-weight:700;border:0}
.sk-item__png code{font-size:.68rem;color:var(--ink-4);direction:ltr;unicode-bidi:embed}

/* لایت‌باکس — زوم فقط با پینچ/دوبار-ضربه/چرخ ماوس */
.sk-lb{position:fixed;inset:0;z-index:120;background:rgba(10,14,22,.94);display:none;flex-direction:column;touch-action:none}
.sk-lb[open]{display:flex}
.sk-lb__bar{display:flex;align-items:center;gap:10px;padding:10px 14px;color:#fff;flex-wrap:wrap}
.sk-lb__ttl{font-size:.86rem;font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sk-lb__sp{flex:1 1 auto}
.sk-lb__btn{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);color:#fff;font:inherit;font-size:.82rem;
  padding:6px 12px;border-radius:var(--r-full);cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.sk-lb__btn:hover{background:rgba(255,255,255,.24)}
.sk-lb__btn[disabled]{opacity:.35;cursor:not-allowed}
.sk-lb__stage{flex:1 1 auto;overflow:hidden;display:grid;place-items:center;padding:0;overscroll-behavior:contain;touch-action:none;position:relative}
.sk-lb__stage img{max-width:none;display:block;transform-origin:center center;background:#fff;border-radius:6px;
  box-shadow:0 24px 70px -20px rgba(0,0,0,.7);cursor:grab;touch-action:none;will-change:transform;
  max-width:100vw;max-height:calc(100dvh - 108px);width:auto;height:auto}
.sk-lb__stage img.is-drag{cursor:grabbing}
.sk-lb__hint{padding:0 14px 10px;color:rgba(255,255,255,.55);font-size:.74rem;text-align:center}
@media (max-width:620px){
  .sk-lb__hint{display:none}
  .sk-gallery{grid-template-columns:1fr}
}
@media print{
  .sk-top,.sk-tools,.sk-lb,.sk-hero .sk-print-hide{display:none!important}
  .sk-gallery{grid-template-columns:1fr 1fr}
  .sk-item{break-inside:avoid}
}
@media (prefers-reduced-motion:reduce){
  .sk-card,.sk-card__thumb img,.sk-item__btn::after{transition:none}
}
"""

# ── JS گالری: جست‌وجو/فیلتر + لایت‌باکس با پینچ-زوم (بدون دکمهٔ زوم) ─────────
JS = r"""
(function () {
  'use strict';
  var d = document;
  var gallery = d.querySelector('[data-sk-gallery]') || d.querySelector('main');
  if (!gallery) return;

  /* ---- لایهٔ پایداری: اگر نسخهٔ مشتق (thumb/mid) در دسترس نبود،
         همان PNG اصلی بارگذاری شود تا هیچ‌وقت آیکون شکسته دیده نشود. ---- */
  function guard(img) {
    if (img.__guarded) return;
    img.__guarded = true;
    img.addEventListener('error', function () {
      var fb = img.getAttribute('data-fallback') || img.getAttribute('data-full');
      if (fb && img.src.indexOf(fb) === -1) img.src = fb;
    });
  }
  function guardMid(node) {
    if (node.__midGuarded) return;
    node.__midGuarded = true;
    node.addEventListener('error', function () {
      var fb = node.getAttribute('data-mid-fallback') || node.getAttribute('data-full');
      if (fb && node.src.indexOf(fb) === -1) node.src = fb;
    });
  }
  [].slice.call(d.querySelectorAll('img[data-fallback]')).forEach(guard);

  /* برگهٔ آرشیو برای هر درس یک گالری دارد، پس قلم‌ها از کل سند جمع می‌شوند */
  var items = [].slice.call(d.querySelectorAll('.sk-item'));
  var listMode = Boolean(d.querySelector('[data-sk-section]'));
  var chips = [].slice.call(d.querySelectorAll('[data-sk-filter]'));
  var search = d.querySelector('[data-sk-search]');
  var countEl = d.querySelector('[data-sk-count]');
  var state = { group: 'all', q: '' };

  function faNum(n) {
    return String(n).replace(/[0-9]/g, function (c) { return '۰۱۲۳۴۵۶۷۸۹'[+c]; });
  }

  function apply() {
    var q = state.q.trim().toLowerCase();
    var shown = 0;
    items.forEach(function (it) {
      var okG = state.group === 'all' || it.getAttribute('data-group') === state.group;
      var okQ = !q || (it.getAttribute('data-search') || '').indexOf(q) !== -1;
      var ok = okG && okQ;
      it.hidden = !ok;
      if (ok) shown++;
    });
    /* در حالت فهرست، سرتیتر هر درس اگر هیچ کارتی از آن نمانده پنهان می‌شود */
    if (listMode) {
      [].slice.call(d.querySelectorAll('[data-sk-section]')).forEach(function (sec) {
        var any = [].slice.call(sec.querySelectorAll('.sk-item')).some(function (it) { return !it.hidden; });
        sec.hidden = !any;
      });
    }
    if (countEl) countEl.textContent = faNum(shown) + ' تصویر';
  }

  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      state.group = c.getAttribute('data-sk-filter');
      chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o === c)); });
      apply();
    });
  });
  if (search) {
    search.addEventListener('input', function () { state.q = search.value; apply(); });
  }
  apply();

  /* ---------- لایت‌باکس (روی خود PNG؛ بدون هیچ صفحهٔ واسطه) ---------- */
  var lb = d.querySelector('[data-sk-lb]');
  if (!lb) return;
  var stage = lb.querySelector('[data-sk-stage]');
  var im = lb.querySelector('[data-sk-img]');
  var ttl = lb.querySelector('[data-sk-title]');
  var prevBtn = lb.querySelector('[data-sk-prev]');
  var nextBtn = lb.querySelector('[data-sk-next]');
  var linkEl = lb.querySelector('[data-sk-link]');
  var idx = -1, zoom = 1, px = 0, py = 0, drag = null;
  /* حالت پایه: تصویر در اندازهٔ «جا شدن در صفحه» است و پینچ از همان بزرگ می‌کند.
     هیچ دکمهٔ زومی وجود ندارد — فقط پینچ دو انگشت، دوبار-ضربه و چرخ ماوس. */
  var MIN = 1, MAX = 8;
  var pointers = {};
  var pinch = null;
  var lastTap = 0;

  function visible() {
    return items.filter(function (i) { return !i.hidden; });
  }
  function clampPan() {
    if (zoom <= 1.01) { px = 0; py = 0; return; }
    var ir = im.getBoundingClientRect();
    var baseW = ir.width / zoom, baseH = ir.height / zoom;
    var maxX = Math.max(0, (baseW * zoom - stage.clientWidth) / 2);
    var maxY = Math.max(0, (baseH * zoom - stage.clientHeight) / 2);
    px = Math.min(maxX, Math.max(-maxX, px));
    py = Math.min(maxY, Math.max(-maxY, py));
  }
  function paint() {
    im.style.transform = 'translate(' + px + 'px,' + py + 'px) scale(' + zoom + ')';
  }
  function setZoom(z, cx, cy) {
    var prev = zoom;
    zoom = Math.min(MAX, Math.max(MIN, z));
    /* زوم حول نقطهٔ بین دو انگشت (یا نشانگر ماوس) */
    if (cx != null && cy != null && prev !== zoom) {
      var r = stage.getBoundingClientRect();
      var ox = cx - r.left - r.width / 2;
      var oy = cy - r.top - r.height / 2;
      px = (px - ox) * (zoom / prev) + ox;
      py = (py - oy) * (zoom / prev) + oy;
    }
    clampPan();
    paint();
  }
  function reset() { px = 0; py = 0; zoom = 1; paint(); }

  function show(i) {
    var list = visible();
    if (!list.length) return;
    idx = (i + list.length) % list.length;
    var it = list[idx];
    var img = it.querySelector('img');
    var t = it.querySelector('.sk-item__txt b');
    var full = img.getAttribute('data-full') || img.src;
    im.setAttribute('data-full', full);
    im.setAttribute('data-mid', img.getAttribute('data-fit') || full);
    guardMid(im);
    im.src = im.getAttribute('data-mid');
    im.alt = img.alt || '';
    if (ttl) {
      var b = t ? t.textContent.replace(/\s*—\s*\d+\/\d+\s*$/, '') : '';
      ttl.textContent = b + (list.length > 1 ? ' — ' + faNum(idx + 1) + ' از ' + faNum(list.length) : '');
    }
    if (linkEl) { linkEl.href = full; }
    if (prevBtn) prevBtn.hidden = prevBtn.disabled = list.length < 2;
    if (nextBtn) nextBtn.hidden = nextBtn.disabled = list.length < 2;
    reset();
  }

  function open(i) {
    lb.setAttribute('open', '');
    d.documentElement.style.overflow = 'hidden';
    lb.setAttribute('aria-hidden', 'false');
    show(i);
  }
  function close() {
    lb.removeAttribute('open');
    lb.setAttribute('aria-hidden', 'true');
    d.documentElement.style.overflow = '';
    pointers = {}; pinch = null; drag = null;
    im.removeAttribute('src');
    var opener = items[idx];
    if (opener) opener.querySelector('.sk-item__btn').focus({ preventScroll: true });
  }

  items.forEach(function (it) {
    it.querySelector('.sk-item__btn').addEventListener('click', function () {
      open(visible().indexOf(it));
    });
  });

  lb.addEventListener('click', function (e) {
    if (e.target === lb || e.target === stage) { close(); return; }
    if (e.target.closest('[data-sk-close]')) { close(); return; }
    if (e.target.closest('[data-sk-prev]')) { show(idx - 1); return; }
    if (e.target.closest('[data-sk-next]')) { show(idx + 1); return; }
  });

  /* ---------- پینچ دو انگشت (Pinch to Zoom) ---------- */
  function dist() {
    var ids = Object.keys(pointers);
    if (ids.length < 2) return 0;
    var a = pointers[ids[0]], b = pointers[ids[1]];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  function center() {
    var ids = Object.keys(pointers);
    var a = pointers[ids[0]], b = pointers[ids[1]];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  stage.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (Object.keys(pointers).length === 2) {
      drag = null;
      var c = center();
      pinch = { startDist: Math.max(1, dist()), startZoom: zoom };
      im.classList.remove('is-drag');
      e.preventDefault();
      return;
    }
    if (Object.keys(pointers).length === 1) {
      if (e.pointerType === 'mouse') {
        var now = Date.now();
        if (now - lastTap < 300) {
          /* دوبار-کلیک ماوس = زوم/بازگشت — همان رفتار لمسی */
          setZoom(zoom > 1.01 ? 1 : 2.5, e.clientX, e.clientY);
          lastTap = 0;
          e.preventDefault();
          return;
        }
        lastTap = now;
      }
      if (zoom > 1.01) {
        drag = { x: e.clientX, y: e.clientY, px: px, py: py };
        im.classList.add('is-drag');
      }
    }
  }, { passive: false });

  stage.addEventListener('pointermove', function (e) {
    if (!(e.pointerId in pointers)) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (pinch) {
      var c = center();
      var factor = Math.max(1, dist()) / pinch.startDist;
      setZoom(pinch.startZoom * factor, c.x, c.y);
      e.preventDefault();
      return;
    }
    if (drag) {
      px = drag.px + (e.clientX - drag.x);
      py = drag.py + (e.clientY - drag.y);
      clampPan();
      paint();
      e.preventDefault();
    }
  }, { passive: false });

  function endPointer(e) {
    delete pointers[e.pointerId];
    if (pinch && Object.keys(pointers).length < 2) pinch = null;
    if (Object.keys(pointers).length === 0) drag = null;
    im.classList.toggle('is-drag', Boolean(drag));
    if (zoom < 1.02) reset();
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  stage.addEventListener('lostpointercapture', function (e) {
    delete pointers[e.pointerId];
    if (pinch && Object.keys(pointers).length < 2) pinch = null;
  });

  /* چرخ ماوس/ترک‌پد = زوم، با نگه‌داشتن نقطهٔ زیر نشانگر (روی دسکتاپ) */
  stage.addEventListener('wheel', function (e) {
    e.preventDefault();
    var delta = e.ctrlKey ? e.deltaY * 2 : e.deltaY;
    setZoom(zoom * (delta < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY);
  }, { passive: false });

  /* دو-ضربه = زوم/بازگشت (میان‌بر لمسی و ماوس) */
  im.addEventListener('dblclick', function (e) {
    setZoom(zoom > 1.01 ? 1 : 2.5, e.clientX, e.clientY);
  });

  d.addEventListener('keydown', function (e) {
    if (!lb.hasAttribute('open')) return;
    if (e.key === 'Escape') { close(); }
    else if (e.key === 'ArrowRight') { show(idx - 1); }
    else if (e.key === 'ArrowLeft') { show(idx + 1); }
    else { return; }
    e.preventDefault();
  });
})();
"""


def shell(*, title: str, desc: str, h: int, c: int, a: int, rel: str,
          body: str, extra_head: str = "", nav_current: str = "") -> str:
    """قالب مشترک صفحه‌های بخش اسکچ‌نوت."""
    nav = [(f"{key}.html", THEME[key]["name"], key) for key in ORDER]
    nav.append(("../index.html", "درس‌نامه‌ها", "lib"))
    nav.append(("../qbank/index.html", "بانک سؤال", "qbank"))
    nav_html = "".join(
        f'<a href="{hp}"{" aria-current=page" if cur == nav_current else ""}>{lbl}</a>'
        for hp, lbl, cur in nav
    )
    return f"""<!DOCTYPE html>
<html lang="fa" dir="rtl" style="--h:{h};--c:{c};--a:{a}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<meta name="theme-color" content="#1f2937">
<meta name="color-scheme" content="light">
<meta name="author" content="{AUTHOR}">
<meta name="creator" content="{AUTHOR}">
<meta property="article:author" content="{AUTHOR}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%232e3a5f'/%3E%3Cpath d='M8 9.5c3-1.4 5.7-1.3 8 .7 2.3-2 5-2.1 8-.7v13c-3-1.4-5.7-1.3-8 .7-2.3-2-5-2.1-8-.7Z' fill='none' stroke='%23fff' stroke-width='2' stroke-linejoin='round'/%3E%3C/svg%3E">
<link rel="stylesheet" href="{rel}assets/theme/medx-core.css?v=5">
<style>{CSS}</style>
{extra_head}
</head>
<body class="sk">
<a class="skip-link" href="#gallery">رفتن به گالری تصاویر</a>
<header class="sk-top">
  <div class="wrap sk-top__in">
    <a class="sk-brand" href="index.html">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6.5c3-1.5 6-1.5 8.5.5 2.5-2 5.5-2 8.5-.5v11c-3-1.5-6-1.5-8.5.5-2.5-2-5.5-2-8.5-.5Z"/><path d="M12 7v11.5"/></svg>
      <span><b>کتابخانهٔ اسکچ‌نوت</b><small>خلاصه‌های تصویری دست‌نویس</small></span>
    </a>
    <nav class="sk-top__nav" aria-label="ناوبری بخش اسکچ‌نوت">{nav_html}</nav>
    <span class="sk-top__sp"></span>
  </div>
</header>
<main>
{body}
</main>
<footer class="mx-foot">
  <div class="wrap mx-foot__in">
    <span class="mx-foot__brand">کتابخانهٔ اسکچ‌نوت</span>
    <span class="mx-foot__author">نویسنده: <b>{AUTHOR}</b></span>
    <span>محتوای آموزشی است و جایگزین قضاوت بالینی نیست.</span>
    <a href="{rel}index.html">خانهٔ کتابخانه</a>
  </div>
</footer>
<script>{JS}</script>
</body>
</html>
"""


def lb_html() -> str:
    """لایت‌باکس مشترک — بدون هیچ دکمهٔ زوم؛ فقط بستن/قبلی/بعدی/PNG اصلی."""
    return """
<div class="sk-lb" data-sk-lb role="dialog" aria-modal="true" aria-label="نمایش تمام‌صفحهٔ اسکچ‌نوت" aria-hidden="true">
  <div class="sk-lb__bar">
    <button type="button" class="sk-lb__btn" data-sk-close aria-label="بستن (Esc)">✕ بستن</button>
    <span class="sk-lb__ttl" data-sk-title></span>
    <span class="sk-lb__sp"></span>
    <button type="button" class="sk-lb__btn" data-sk-prev aria-label="تصویر قبلی">‹</button>
    <button type="button" class="sk-lb__btn" data-sk-next aria-label="تصویر بعدی">›</button>
    <a class="sk-lb__btn" data-sk-link href="#" target="_blank" rel="noopener">PNG اصلی ↗</a>
  </div>
  <div class="sk-lb__stage" data-sk-stage><img data-sk-img alt=""></div>
  <p class="sk-lb__hint">بزرگ‌نمایی با پینچ دو انگشت (یا چرخ ماوس/دوبار-ضربه) · تک‌انگشتی برای جابه‌جایی وقتی زوم شده · ← → تصویر قبل/بعد · Esc بستن</p>
</div>
"""


def collect(titles) -> list[dict]:
    out = []
    for s in SETS:
        key = s["key"]
        th = THEME[key]
        names = zip_png_names(s)
        for n in names:
            lesson = lesson_for(key, n)
            kicker, title = label_for(key, n, titles)
            dest_dir = IMG / key
            dest_dir.mkdir(parents=True, exist_ok=True)
            dest = dest_dir / n
            w = hgt = 0
            if dest.exists():
                head = dest.read_bytes()[:26]
                if head[:8] == b"\x89PNG\r\n\x1a\n":
                    w, hgt = struct.unpack(">II", head[16:24])
            out.append({
                "w": w, "h": hgt,
                "key": key, "spec": s, "name": n, "dest": dest,
                "lesson": lesson, "kicker": kicker, "title": title,
                "theme": th, "set": s,
            })
    return out


def search_blob(rec: dict, titles) -> str:
    info = titles.get(rec["key"], {}).get(rec["lesson"] or "", {})
    parts = [rec["title"], rec["kicker"], rec["name"], info.get("title", ""), info.get("sub", "")]
    return norm(" ".join(parts))


def _imagemagick() -> list[str] | None:
    if shutil.which("magick"):
        return ["magick"]
    if shutil.which("convert"):
        return ["convert"]
    return None


def make_thumbs(records: list[dict]) -> None:
    """بندانگشتی ۶۰۰px برای کارت‌ها و نسخهٔ میانی ۱۶۰۰px برای پیش‌نمایش.

    PNG اصلی (۴۰۸۰px) دست‌نخورده می‌ماند و همان چیزی است که لینک مستقیم و
    «PNG اصلی» در لایت‌باکس باز می‌کنند؛ مشتق‌ها فقط برای سبک‌ماندن کارت‌ها و
    بارگذاری اولیهٔ لایت‌باکس‌اند.
    """
    conv = _imagemagick()
    if not conv:
        print("! ImageMagick نیست — بندانگشتی ساخته نشد (کارت‌ها از تصویر اصلی استفاده می‌کنند)")
        return

    made = mid_made = 0
    for r in records:
        th_dir = THUMB / r["key"]
        th_dir.mkdir(parents=True, exist_ok=True)
        out = th_dir / (r["name"][:-4] + ".jpg")
        if out.exists() and out.stat().st_mtime >= r["dest"].stat().st_mtime:
            r["thumb"] = out
        else:
            cmd = conv + [str(r["dest"]), "-resize", "600x", "-strip",
                          "-sampling-factor", "4:2:0", "-interlace", "JPEG",
                          "-quality", "72", str(out)]
            if subprocess.run(cmd, capture_output=True).returncode != 0:
                r["thumb"] = None
            else:
                r["thumb"] = out
                made += 1

        mid_dir = MID / r["key"]
        mid_dir.mkdir(parents=True, exist_ok=True)
        mout = mid_dir / (r["name"][:-4] + ".webp")
        if mout.exists() and mout.stat().st_mtime >= r["dest"].stat().st_mtime:
            r["mid"] = mout
        else:
            cmd = conv + [str(r["dest"]), "-resize", "1600x", "-strip", "-quality", "78", str(mout)]
            if subprocess.run(cmd, capture_output=True).returncode != 0 or not mout.exists():
                r["mid"] = None
            else:
                r["mid"] = mout
                mid_made += 1
    print(f"✓ {made} بندانگشتی ۶۰۰px و {mid_made} نسخهٔ میانی ۱۶۰۰px")


def mid_rel(r: dict) -> str:
    """نسخهٔ میانی برای پیش‌نمایش داخل لایت‌باکس؛ اگر نبود، تصویر اصلی."""
    if r.get("mid") and Path(r["mid"]).exists():
        return f"mid/{r['key']}/{r['name'][:-4]}.webp"
    return f"img/{r['key']}/{r['name']}"


def fallback_attr(r: dict) -> str:
    """نشانی پشتیبان: اگر مشتق در دسترس نبود، PNG اصلی بارگذاری شود."""
    return f' data-fallback="img/{r["key"]}/{r["name"]}"'


def thumb_rel(r: dict) -> str:
    """مسیر نسبی بندانگشتی برای کارت؛ اگر نبود، تصویر اصلی."""
    if r.get("thumb") and Path(r["thumb"]).exists():
        return f"thumb/{r['key']}/{r['name'][:-4]}.jpg"
    return f"img/{r['key']}/{r['name']}"


def item_html(r: dict, i: int, titles) -> str:
    """یک قلم گالری — خود PNG، بدون هیچ صفحهٔ واسطه."""
    key = r["key"]
    rel_img = f"img/{key}/{r['name']}"
    return f"""      <figure class="sk-item" id="{r['name'][:-4]}" data-group="{key}" data-search="{html.escape(search_blob(r, titles))}">
        <button type="button" class="sk-item__btn" aria-label="بزرگ‌نمایی: {html.escape(r['title'])}">
          <img src="{thumb_rel(r)}"{fallback_attr(r)} data-fit="{mid_rel(r)}" data-mid-fallback="{rel_img}" data-full="{rel_img}" alt="{html.escape(r['kicker'] + ' — ' + r['title'])}" width="{r['w']}" height="{r['h']}" loading="lazy" decoding="async">
        </button>
        <figcaption class="sk-item__cap">
          <span class="sk-item__no">{fa(i)}</span>
          <span class="sk-item__txt">
            <b>{html.escape(r['title'])}</b>
            <span class="sk-item__png">
              <a href="{rel_img}" target="_blank" rel="noopener" type="image/png">PNG اصلی ↗</a>
              <code>{html.escape(rel_img)}</code>
            </span>
          </span>
        </figcaption>
      </figure>"""


def write_pages(records: list[dict], titles) -> None:
    # ── صفحهٔ هر درس ─────────────────────────────────────────────────────────
    for key in ORDER:
        th = THEME[key]
        recs = [r for r in records if r["key"] == key]
        cards = [item_html(r, i, titles) for i, r in enumerate(recs, 1)]
        chips = "".join(
            f'<button class="sk-chip" type="button" data-sk-filter="{k}" aria-pressed="{"true" if k == key else "false"}">{THEME[k]["name"]}</button>'
            for k in ORDER
        )
        body = f"""
<section class="wrap sk-hero">
  <span class="eyebrow">{th['name']} · {th['en']}</span>
  <h1>اسکچ‌نوت‌های {th['name']}</h1>
  <p>{fa(len(recs))} خلاصهٔ تصویری فارسی، به ترتیب فصل/درس. هر تصویر در اندازهٔ اصلی خودش (حدود ۴۰۸۰ پیکسل) با فرمت PNG ذخیره شده است؛
     روی تصویر بزنید تا تمام‌صفحه باز شود و با پینچ دو انگشت بزرگ/کوچک کنید. لینک «PNG اصلی» فایل خام را در تبِ تازه باز می‌کند.</p>
  <div class="sk-tools">
    <label class="sk-search">
      <input type="search" data-sk-search placeholder="جست‌وجو در عنوان‌ها…" aria-label="جست‌وجو در اسکچ‌نوت‌ها">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
    </label>
    {chips}
    <span class="sk-count" data-sk-count>{fa(len(recs))} تصویر</span>
  </div>
</section>

<section class="wrap" id="gallery">
  <div class="sk-gallery" data-sk-gallery>
{chr(10).join(cards)}
  </div>
</section>
{lb_html()}
"""
        (OUT / f"{key}.html").write_text(shell(
            title=f"اسکچ‌نوت‌های {th['name']} — کتابخانهٔ مدیکال",
            desc=f"{len(recs)} خلاصهٔ تصویری دست‌نویس فارسی از {th['name']}؛ هر تصویر PNG مستقیم با پینچ-زوم تمام‌صفحه.",
            h=th["h"], c=th["c"], a=th["a"], rel="../", body=body, nav_current=key,
        ), encoding="utf-8")

    # ── برگهٔ آرشیو ─── فهرست همهٔ تصاویر، هر کارت → خود PNG (بدون صفحهٔ واسطه)
    #
    # این برگه «فهرست» است، نه گالری: کارت‌ها همان PNG را در تبِ تازه باز می‌کنند
    # (Planner هم همین را می‌خواهد)؛ لایت‌باکسِ پینچ-زوم هم دارد تا بدون ترک
    # صفحه، بزرگ‌نمایی ممکن باشد. ترتیب کارت‌ها = ترتیب ORDER (همان ترتیب درس‌ها).
    total = len(records)
    per_set = {k: len([r for r in records if r["key"] == k]) for k in ORDER if records}
    sections = []
    for key in ORDER:
        recs = [r for r in records if r["key"] == key]
        if not recs:
            continue
        th = THEME[key]
        cards = [item_html(r, i, titles) for i, r in enumerate(recs, 1)]
        sections.append(f"""
  <section class="wrap" id="{key}" data-sk-section style="--h:{th['h']};--c:{th['c']}">
    <div class="sec-title" style="margin-top:26px">
      <div><span class="eyebrow">{th['en']}</span><h2>اسکچ‌نوت‌های {th['name']}</h2>
      <p>{fa(len(recs))} تصویر PNG · پیوند به گالری درس و درسنامهٔ هر مبحث</p></div>
      <a class="btn btn--brand" href="{key}.html">گالری {th['name']} ←</a>
    </div>
    <div class="sk-gallery" data-sk-gallery>
{chr(10).join(cards)}
    </div>
  </section>""")

    parts = "".join(
        f'<a class="qpart" href="#{k}">{THEME[k]["name"]} — {fa(per_set[k])} اسکچ‌نوت<b>{fa(per_set[k])}</b></a>'
        for k in ORDER if per_set.get(k)
    )
    body = f"""
<section class="wrap sk-hero">
  <span class="eyebrow">بخش مستقل · جدا از درس‌نامه‌ها</span>
  <h1>کتابخانهٔ اسکچ‌نوت</h1>
  <p>{fa(total)} خلاصهٔ تصویری دست‌نویس در {fa(len(per_set))} درس ({'، '.join(THEME[k]['name'] for k in ORDER if per_set.get(k))}).
     هر فایل PNG در اندازهٔ اصلی (حدود ۴۰۸۰ پیکسل) است؛ هر کارت مستقیم همان PNG را باز می‌کند و داخل همین صفحه هم
     با پینچ دو انگشت تمام‌صفحه بزرگ می‌شود. هیچ صفحهٔ HTML واسطه‌ای برای تصاویر وجود ندارد.</p>
  <div class="sk-tools">
    <label class="sk-search">
      <input type="search" data-sk-search placeholder="جست‌وجو در همهٔ اسکچ‌نوت‌ها…" aria-label="جست‌وجو در اسکچ‌نوت‌ها">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
    </label>
    <button class="sk-chip" type="button" data-sk-filter="all" aria-pressed="true">همه</button>
    {"".join(f'<button class="sk-chip" type="button" data-sk-filter="{k}" aria-pressed="false">{THEME[k]["name"]}</button>' for k in ORDER if per_set.get(k))}
    <span class="sk-count" data-sk-count>مجموع {fa(total)} تصویر</span>
  </div>
  <div class="sk-tools" style="padding-top:0">{parts}</div>
</section>
{''.join(sections)}
{lb_html()}
"""
    (OUT / "index.html").write_text(shell(
        title="کتابخانهٔ اسکچ‌نوت — خلاصه‌های تصویری",
        desc=f"{total} خلاصهٔ تصویری دست‌نویس فارسی در {len(per_set)} درس؛ فایل‌های PNG مستقیم با پینچ-زوم.",
        h=262, c=44, a=24, rel="../", body=body, nav_current="all",
    ), encoding="utf-8")


# ── پیوند دادن بخش به درگاه کتابخانه (idempotent) ────────────────────────────
PORTAL_HOME = CONTENT / "index.html"


def portal_block(records: list[dict]) -> str:
    per_set = {k: len([r for r in records if r["key"] == k]) for k in ORDER}
    total = len(records)
    parts = "".join(
        f'<a class="qpart" href="sketches/{k}.html">{THEME[k]["name"]} — {fa(per_set[k])} اسکچ‌نوت<b>{fa(per_set[k])}</b></a>'
        for k in ORDER if per_set[k]
    )
    parts += f'<a class="qpart" href="sketches/index.html">همهٔ اسکچ‌نوت‌ها<b>{fa(total)}</b></a>'
    return (
        '<div class="qband">\n      <div>\n'
        '        <div class="qband__title"><span class="ico"><svg class="uicon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6.5c3-1.5 6-1.5 8.5.5 2.5-2 5.5-2 8.5-.5v11c-3-1.5-6-1.5-8.5.5-2.5-2-5.5-2-8.5-.5Z"/><path d="M12 7v11.5"/></svg></span>'
        '<h2>کتابخانهٔ اسکچ‌نوت</h2></div>\n'
        f'        <p>{fa(total)} خلاصهٔ تصویری دست‌نویس در {fa(len([k for k in ORDER if per_set[k]]))} درس، جدا از درس‌نامه‌ها. '
        'هر فایل PNG در اندازهٔ اصلی (حدود ۴۰۸۰ پیکسل) و مستقیم — با بزرگ‌نمایی پینچ دو انگشت.</p>\n'
        f'        <div class="qband__parts">{parts}</div>\n'
        '      </div>\n      <div class="qband__act">\n'
        '        <a class="btn btn--brand" href="sketches/index.html">ورود به اسکچ‌نوت‌ها</a>\n'
        f'        <span class="muted" style="font-size:.72rem;text-align:center">{fa(total)} تصویر · {fa(len([k for k in ORDER if per_set[k]]))} درس</span>\n'
        '      </div>\n    </div>\n    '
    )


SKETCH_BAR_RE = re.compile(
    r'<section class="wrap" style="padding-block:8px 4px">\s*'
    r'<div class="card" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:16px 18px">\s*'
    r'<span class="ico"[^>]*>✎</span>\s*'
    r'<div style="flex:1 1 260px;min-width:0">\s*'
    r'<h2[^>]*>اسکچ‌نوت‌های این درس</h2>.*?</section>',
    re.S,
)


def sketch_bar(key: str, n: int) -> str:
    """نوار یکسان «اسکچ‌نوت‌های این درس» برای صفحهٔ هر درس (idempotent)."""
    return (
        '<section class="wrap" style="padding-block:8px 4px">\n'
        '  <div class="card" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:16px 18px">\n'
        '    <span class="ico" aria-hidden="true" style="font-size:1.3rem">✎</span>\n'
        '    <div style="flex:1 1 260px;min-width:0">\n'
        '      <h2 style="margin:0 0 4px;font-size:1rem">اسکچ‌نوت‌های این درس</h2>\n'
        f'      <p style="margin:0;color:var(--ink-3);font-size:.86rem">{fa(n)} اسکچ‌نوت تصویری PNG در اندازهٔ اصلی، با بزرگ‌نمایی پینچ دو انگشت — بخشی جدا از درس‌نامه‌ها.</p>\n'
        '    </div>\n'
        f'    <a class="btn btn--brand" href="../sketches/{key}.html">دیدن اسکچ‌نوت‌ها ←</a>\n'
        '  </div>\n'
        '</section>\n'
    )


def patch_portal(records: list[dict]) -> list[str]:
    """بلوک اسکچ‌نوتِ صفحهٔ خانه و نوار هر صفحهٔ درس را idempotent به‌روز می‌کند."""
    changed = []
    if PORTAL_HOME.exists():
        h = PORTAL_HOME.read_text(encoding="utf-8")
        orig = h
        block = portal_block(records)
        start = h.find('<div class="qband__title">')
        while start != -1:
            # فقط بلوکی که عنوانش «کتابخانهٔ اسکچ‌نوت» است
            head = h[start:start + 900]
            if "کتابخانهٔ اسکچ‌نوت" in head:
                qstart = h.rfind('<div class="qband">', 0, start)
                qend = h.find('<div class="qband">', start)
                if qstart != -1 and qend != -1:
                    h = h[:qstart] + block + h[qend:]
                break
            start = h.find('<div class="qband__title">', start + 1)
        else:
            anchor = '<div class="qband">'
            if anchor in h:
                h = h.replace(anchor, block + h[h.find(anchor):], 1)
        if h != orig:
            PORTAL_HOME.write_text(h, encoding="utf-8")
            changed.append("content/index.html")

    # نوار «اسکچ‌نوت‌های این درس» در صفحهٔ هر درس — با شمار و پیوند تازه
    for s in SETS:
        key = s["key"]
        p = CONTENT / "subject" / f"{key}.html"
        if not p.exists():
            continue
        n = len([r for r in records if r["key"] == key])
        if not n:
            continue
        h = p.read_text(encoding="utf-8")
        orig = h
        block = sketch_bar(key, n)
        if SKETCH_BAR_RE.search(h):
            # بلوکِ بیلد قبلی را عیناً با بلوک تازه عوض کن (تکرارپذیر، بدون دوباره‌کاری)
            h = SKETCH_BAR_RE.sub(lambda m: block, h, count=1)
        else:
            m = re.search(r"<h2>بانک سؤال این درس</h2>", h)
            start = h.rfind("<section", 0, m.start()) if m else -1
            if start < 0:
                # بعضی صفحه‌ها (مثل ENT) بلوک بانک سؤال ندارند؛ نوار اسکچ‌نوت
                # درست قبل از فوتر/اسکریپت پایانی می‌نشیند.
                anchor = h.find('<footer')
                start = anchor if anchor != -1 else h.rfind('</main>')
            if start >= 0:
                h = h[:start] + block + h[start:]
        if h != orig:
            p.write_text(h, encoding="utf-8")
            changed.append(f"content/subject/{key}.html")
    return changed


def clean_legacy(records: list[dict]) -> list[str]:
    """پاک‌سازی آثار نسخهٔ قبلی: صفحهٔ تک‌تصویرِ هر اسکچ‌نوت و مجموعه‌های حذف‌شده.

    نسخهٔ قدیمی برای هر PNG یک فایل HTML هم‌نام می‌ساخت (مثل
    01-124-approach-infectious-disease.html) و برگهٔ آرشیو را به آن‌ها وصل می‌کرد.
    این صفحه‌ها باید بروند تا هیچ صفحهٔ واسطه‌ای باقی نماند. فایل PNG دست‌نخورده
    می‌ماند.
    """
    removed: list[str] = []
    keep_pages = {f"{k}.html" for k in ORDER} | {"index.html"}
    names = {r["name"][:-4] for r in records}
    for f in sorted(OUT.glob("*.html")):
        if f.name in keep_pages:
            continue
        if f.stem in names:
            f.unlink()
            removed.append(f"content/sketches/{f.name}")
    # پوشهٔ مجموعه‌هایی که دیگر در SETS نیستند (اگر PNG‌ای نداشته باشند)
    for base in (IMG, THUMB, MID):
        if not base.is_dir():
            continue
        for d in sorted(base.iterdir()):
            if not d.is_dir() or d.name in THEME:
                continue
            if any(d.iterdir()):
                continue
            d.rmdir()
            removed.append(str(d.relative_to(ROOT)))
    return removed


def main() -> int:
    check = "--check" in sys.argv
    # رنگ/نام درس‌ها از manifest خوانده می‌شود؛ در حالت --check هم باید تازه باشد
    global THEME
    THEME = load_theme()
    thumbs_only = "--thumbs-only" in sys.argv
    titles = page_titles()
    OUT.mkdir(parents=True, exist_ok=True)
    IMG.mkdir(parents=True, exist_ok=True)

    records = collect(titles)

    # بررسی هم‌خوانی
    problems = []
    for r in records:
        if not r["lesson"] or not (CONTENT / r["key"] / r["lesson"]).exists():
            problems.append(f"درسنامه پیدا نشد: {r['name']} ← {r['lesson']}")
    if problems:
        print("\n".join("✗ " + p for p in problems))
        if check:
            return 1
    if check:
        print(f"✓ {len(records)} اسکچ‌نوت، همه با درسنامهٔ متناظر جفت شدند.")
        return 0

    # استخراج تصاویر (اندازهٔ اصلی، بایت‌به‌بایت) — فقط اگر نبودند یا عوض شده‌اند
    extracted = 0
    for r in records:
        if not r["dest"].exists():
            r["dest"].write_bytes(read_png(r["spec"], r["name"]))
            head = r["dest"].read_bytes()[:26]
            if head[:8] == b"\x89PNG\r\n\x1a\n":
                r["w"], r["h"] = struct.unpack(">II", head[16:24])
            extracted += 1

    make_thumbs(records)
    if thumbs_only:
        print(f"✓ مشتق‌ها به‌روز شد ({extracted} PNG تازه استخراج شد)")
        return 0

    removed = clean_legacy(records)
    write_pages(records, titles)
    changed = patch_portal(records)

    # گزارش/مانیفست ساخت — پیش از آینه‌سازی نوشته می‌شود تا docs/lib یکی باشد
    per_set = {k: len([r for r in records if r["key"] == k]) for k in ORDER}
    rep = {
        "built": "content/sketches",
        "total": len(records),
        "sets": {
            k: {
                "count": per_set[k],
                "bytes": sum(r["dest"].stat().st_size for r in records if r["key"] == k),
                "name": THEME[k]["name"],
                "nameEn": THEME[k]["en"],
                "theme": {"h": THEME[k]["h"], "c": THEME[k]["c"], "a": THEME[k]["a"]},
                "pages": [f"content/sketches/{k}.html"],
                # فهرست تختِ همین PNG‌ها — برای هر مصرف‌کننده‌ای (مثل اپ Planner)
                # که بخواهد بی‌واسطه خود فایل PNG را باز کند، نه صفحهٔ گالری را.
                "items": [
                    {
                        "slug": r["name"][:-4],
                        "png": f"content/sketches/img/{r['key']}/{r['name']}",
                        "title": r["title"],
                        "kicker": r["kicker"],
                        "lesson": f"{r['key']}/{r['lesson']}" if r["lesson"] else "",
                        "w": r["w"],
                        "h": r["h"],
                        "bytes": r["dest"].stat().st_size,
                    }
                    for r in records if r["key"] == k
                ],
            } for k in ORDER if per_set[k]
        },
    }
    (OUT / "sketch-manifest.json").write_text(
        json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")

    # اگر docs/lib (خروجی منتشرشده) وجود دارد، فقط پوشهٔ اسکچ‌نوت را هم‌گام کن.
    # عمداً کل docs/lib بازسازی نمی‌شود تا بقیهٔ درس‌نامه‌ها دست‌نخورده بمانند.
    lib = ROOT / "docs" / "lib"
    if lib.is_dir():
        dst = lib / "sketches"
        if dst.exists():
            shutil.rmtree(dst)
        shutil.copytree(OUT, dst)
        # گزارش ساخت بعد از کپی نوشته می‌شود؛ آینه باید همان لحظه یکی شود
        man_src = OUT / "sketch-manifest.json"
        if man_src.exists():
            shutil.copy2(man_src, dst / "sketch-manifest.json")
        # همان فایل‌های درگاهی که ویرایش شدند (docs/lib آینهٔ content است)
        mirrors = ["index.html"] + [f"subject/{k}.html" for k in THEME]
        for rel in mirrors:
            src, dst2 = CONTENT / rel, lib / rel
            if src.exists() and dst2.parent.is_dir():
                shutil.copy2(src, dst2)
        print("✓ docs/lib/sketches و صفحه‌های درگاهی هم‌گام شد")

    # گزارش
    print(f"✓ {len(records)} اسکچ‌نوت در content/sketches/img/ ({extracted} تازه)")
    for k, v in rep["sets"].items():
        print(f"   {k}: {v['count']} تصویر، {v['bytes'] / 1048576:.1f} مگابایت")
    print("✓ صفحه‌ها: content/sketches/{index,<subject>}.html — بدون صفحهٔ تک‌تصویر")
    if removed:
        print(f"✓ {len(removed)} فایل/پوشهٔ قدیمی پاک شد (صفحه‌های واسطه)")
    if changed:
        print("✓ لینک‌های درگاه: " + "، ".join(changed))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
