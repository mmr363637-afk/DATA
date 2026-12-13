#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""سازندهٔ درسنامه‌های «غدد» (Endocrinology) برای کتابخانهٔ مدیکال DATA

این اسکریپت پوستهٔ واقعی خانوادهٔ «مغز و اعصاب» (که خودش با قالب خود کتابخانه
ساخته شده) را می‌گیرد و آن را به یک صفحهٔ خودبسندهٔ «غدد» تبدیل می‌کند:

  • تم رنگی درس غدد: --h:270 --c:66 --a:12  (build/subjects.json، نه هاوی تازه)
  • فونت‌های وتعبیه‌شدهٔ Vazirmatn به‌صورت data:font/woff2 (زیرمجموعه؛ بدون CDN)
  • سه موتور کتابخانه (medx-core.js/medx-reader.js/medx-exam.js) و CSS آن‌ها
    به‌صورت درون‌خطی، بایت‌به‌بایت از assets/theme
  • لایهٔ نمایشی اختصاصی endoscopic (tpl/demo.css + tpl/demo.js)
  • ساختار بخش‌ها: .sec[data-sec-id] + .sec__head/.sec__body + qx + fx

ورودی: build/lessons/*.py  (هر فصل یک ماژول با L = {...})
خروجی: dist/content/endo/<slug>.html  و  dist/content/endo/manifest.json
"""
from __future__ import annotations

import importlib.util
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path('/home/user/endo-build')
SRC = ROOT / 'src'
TPL = ROOT / 'tpl'
DIST = ROOT / 'dist'
LESSONS_DIR = ROOT / 'lessons'

sys.path.insert(0, str(LESSONS_DIR))
sys.path.insert(0, str(ROOT))

AUTHOR = 'مهدی محمدرحیمی'
SUBJECT = 'endo'
SUBJECT_NAME = 'غدد'
SUBJECT_NAME_EN = 'Endocrinology'
HUE, CHROMA, ACCENT = 270, 66, 12
BOOKS = {
    'harrison': ('Harrison’s Principles of Internal Medicine', '22nd edition (2025)',
                 'Joseph Loscalzo, Anthony S. Fauci, Dennis L. Kasper, Stephen L. Hauser, '
                 'Dan L. Longo, J. Larry Jameson', 'McGraw Hill'),
    'cecil': ('Cecil Essentials of Medicine', '10th edition (2022)',
              'Edward J. Wing, Fred J. Schiffman', 'Elsevier'),
}

# ─────────────────────────────────────────────────────────── خواندن دارایی‌ها
def read(p: Path) -> str:
    return p.read_text(encoding='utf-8')


FONTS = {w: (SRC / 'fonts' / f'Vazirmatn-{w}-sub.woff2').read_bytes() for w in
         ('Regular', 'Medium', 'Bold', 'ExtraBold', 'Black')}
import base64 as _b64


def font_faces() -> str:
    weights = {'Regular': 400, 'Medium': 500, 'Bold': 700, 'ExtraBold': 800, 'Black': 900}
    out = []
    for name, w in weights.items():
        b = _b64.b64encode(FONTS[name]).decode('ascii')
        out.append('@font-face{font-family:"Vazirmatn";font-style:normal;font-weight:%d;'
                   'font-display:swap;src:url(data:font/woff2;base64,%s) format("woff2")}' % (w, b))
    return ''.join(out)


THEME_JS = '\n'.join(read(SRC / f) for f in ('medx-core.js', 'medx-reader.js', 'medx-exam.js'))
THEME_CSS = font_faces() + '\n' + read(TPL / 'medx-inline.css') + '\n' + read(TPL / 'demo.css')
DEMO_JS = read(TPL / 'demo.js')

HEAD_TPL = read(TPL / 'head.html')
PREFIX = read(TPL / 'prefix.html')
MAIN_OPEN = read(TPL / 'mainopen.txt').strip()
TAIL = read(TPL / 'tail.html')


def hsl_scale(h: int, c: int, a: int) -> str:
    """مقیاس رنگ --b-* دقیقاً با همان فرمول قالب کتابخانه (روشنایی ثابت)."""
    l = {50: 97.5, 100: 95, 200: 90, 300: 80, 400: 67, 500: 56, 600: 46, 700: 38, 800: 29, 900: 19}
    parts = [f'--h:{h};--c:{c};--a:{a}']
    for k, v in l.items():
        sat = c if k != 900 else round(c * 0.85, 1)
        parts.append(f'--b-{k}:hsl({h} {sat}% {v}%)')
    parts.append(f'--b-glow:hsl({h} {c}% 50% / 0.22)')
    parts.append(f'--b-wash:hsl({h} {c}% 50% / 0.075)')
    parts.append(f'--a-500:hsl({a} {c}% 58%)')
    parts.append(f'--a-700:hsl({a} {round(c*0.9,1)}% 38%)')
    return ';'.join(parts)


# ────────────────────────────────────────────────────── ابزارک‌های ساخت HTML
def fa(n) -> str:
    return str(n).translate(str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹'))


FA_DIGITS_OUT = str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹')


def fa_num(n) -> str:
    return str(n).translate(FA_DIGITS_OUT)


STOOL_ICONS = {
    'read': '<svg aria-hidden="true" fill="none" height="15" stroke="currentColor" stroke-linecap="round" '
            'stroke-linejoin="round" stroke-width="2.4" viewbox="0 0 24 24" width="15"><path d="m4.5 12.5 5 5 10-11"/></svg>',
    'star': '<svg aria-hidden="true" fill="none" height="15" stroke="currentColor" stroke-linecap="round" '
            'stroke-linejoin="round" stroke-width="1.8" viewbox="0 0 24 24" width="15"><path d="m12 3.6 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 17.1l-5.3 2.7 1.1-5.9-4.3-4.1 5.9-.8Z"/></svg>',
    'bookmark': '<svg aria-hidden="true" fill="none" height="15" stroke="currentColor" stroke-linejoin="round" '
                'stroke-width="1.9" viewbox="0 0 24 24" width="15"><path d="M6.5 3.5h11v17l-5.5-4.2-5.5 4.2Z"/></svg>',
    'note': '<svg aria-hidden="true" fill="none" height="15" stroke="currentColor" stroke-linecap="round" '
            'stroke-linejoin="round" stroke-width="1.8" viewbox="0 0 24 24" width="15"><path d="M4.5 5.5A2 2 0 0 1 6.5 3.5h7L20 10v8.5a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2Z"/><path d="M13 3.5V10h6.5"/></svg>',
    'collapse': '<svg aria-hidden="true" fill="none" height="15" stroke="currentColor" stroke-linecap="round" '
                'stroke-linejoin="round" stroke-width="2" viewbox="0 0 24 24" width="15"><path d="m6 9.5 6 6 6-6"/></svg>',
}


def sec_tools() -> str:
    return ('<div class="sec__tools no-print">'
            f'<button aria-label="علامت‌گذاری خوانده‌شده" aria-pressed="false" class="stool stool--read" title="علامت‌گذاری به‌عنوان خوانده‌شده" type="button">{STOOL_ICONS["read"]}</button>'
            f'<button aria-label="ستاره‌دار کردن بخش" aria-pressed="false" class="stool stool--star" title="ستاره‌دار کردن بخش" type="button">{STOOL_ICONS["star"]}</button>'
            f'<button aria-label="گذاشتن نشانک" aria-pressed="false" class="stool stool--bookmark" title="گذاشتن نشانک" type="button">{STOOL_ICONS["bookmark"]}</button>'
            f'<button aria-label="یادداشت شخصی" class="stool stool--note" title="یادداشت شخصی" type="button">{STOOL_ICONS["note"]}</button>'
            f'<button aria-expanded="true" aria-label="جمع‌کردن بخش" class="stool" data-collapse="" title="جمع‌کردن بخش" type="button">{STOOL_ICONS["collapse"]}</button>'
            '</div>')


def section(no: int, sec: dict, total: int) -> str:
    sid = f's{no}'
    title = sec['title']
    meta = sec.get('meta', '')
    meta_html = f'<span>{meta}</span>' if meta else ''
    body = sec['body']
    return (f'<div class="sec" data-sec-id="{sid}" data-sec-title="{title}" id="{sid}">'
            f'<div class="sec__head"><div aria-hidden="true" class="sec__no">{fa_num(no)}</div>'
            f'<div class="sec__titles"><h2 class="sec__title">{title}</h2>'
            f'<div class="sec__meta">{meta_html}</div></div>{sec_tools()}</div>'
            f'<div class="sec__body">{body}</div></div>')


def qx_block(sec: dict, lesson_id: str, sid: str) -> str:
    qs = sec['questions']
    n = len(qs)
    minutes = max(5, round(n * 1.4))
    arts = []
    for i, q in enumerate(qs):
        opts = ''.join(
            f'<button class="qx__opt" data-k="{k}" type="button"><span class="qx__key">{k}</span>'
            f'<span class="qx__txt">{t}</span><span class="mark-ico"></span></button>'
            for k, t in zip('ABCD', q['options']))
        whys = ''.join(f'<li><b dir="ltr">{k}</b>: {w}</li>' for k, w in q['why'].items())
        arts.append(
            f'<article class="qx__q" data-answer="{q["answer"]}" data-i="{i}">'
            f'<div class="qx__qhead"><span class="qx__n">سؤال {fa_num(i+1)}</span>'
            f'<button aria-pressed="false" class="qx__flag" data-qx-flag="" type="button">علامت برای مرور</button></div>'
            f'<div class="qx__stem">{q["stem"]}</div>'
            f'<div class="qx__opts">{opts}</div>'
            f'<div class="qx__sol" hidden=""><div class="qx__solhead"><b>پاسخ تشریحی</b>'
            f'<span class="qx__keychip">کلید: گزینهٔ {q["answer"]}</span></div>'
            f'<div class="qx__solbody"><ul>{whys}</ul><p><b>نکتهٔ آموزشی:</b> {q["pearl"]} '
            f'<a href="#{q.get("ref", "s1")}">مرور بخش مرتبط</a>.</p></div></div></article>')
    return (f'<div class="qx" data-exam-key="{lesson_id}:{sid}" data-qx="" data-sec="{sid}">'
            f'<div class="qx__top"><div class="qx__title"><svg aria-hidden="true" class="uicon" fill="none" height="17" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" viewbox="0 0 24 24" width="17"><path d="M9 9.2a3.1 3.1 0 1 1 4.6 2.8c-.9.5-1.6 1.2-1.6 2.2v.6"></path><circle cx="12" cy="18.4" r="1.1"></circle><rect height="17" rx="4" width="17" x="3.5" y="3.5"></rect></svg><span>آزمون تعاملی</span></div>'
            f'<div class="qx__stats"><span><b data-qx-total="">{fa_num(n)}</b> سؤال</span><span class="sep"></span>'
            f'<span>زمان پیشنهادی <b>{fa_num(minutes)}</b> دقیقه</span><span class="sep"></span>'
            f'<span data-qx-state="">آمادهٔ شروع</span></div></div>'
            f'<div aria-label="پیمایش سؤالات" class="qx__dots" data-qx-dots="" role="group"></div>'
            f'<div class="qx__stage">{"".join(arts)}</div>'
            f'<div class="qx__nav"><button class="btn btn--ghost btn--sm" data-qx-prev="" type="button">قبلی</button>'
            f'<div class="qx__progress">پاسخ‌داده: <b data-qx-answered="">۰</b> از {fa_num(n)}'
            f'<div aria-hidden="true" class="bar bar--thin"><i></i></div></div><span class="spacer"></span>'
            f'<button class="btn btn--ghost btn--sm" data-qx-finish="" type="button">پایان آزمون</button>'
            f'<button class="btn btn--brand btn--sm" data-qx-next="" type="button">بعدی</button></div>'
            f'<div class="qx__res" data-qx-res="" hidden=""></div></div>')


def fx_block(sec: dict) -> str:
    cards = []
    for i, c in enumerate(sec['cards']):
        cards.append(f'<div class="fx" data-fx=""><button aria-expanded="false" class="fx__q" type="button">'
                     f'<span class="fx__n">کارت {fa_num(i+1)}</span><span class="fx__t">{c["q"]}</span>'
                     f'<span class="fx__cue">نمایش پاسخ</span></button>'
                     f'<div class="fx__a" hidden="">{c["a"]}</div></div>')
    n = len(cards)
    return ('<div class="fx-toolbar" data-ui="1">'
            f'<span class="fx-count">{fa_num(n)} فلش‌کارت</span>'
            '<span class="fx-hint">روی هر کارت بزن تا پاسخ باز شود</span>'
            '<button class="btn btn--ghost btn--sm" data-fx-all="1" type="button">بازکردن همه</button></div>'
            f'<div class="fx-deck">{"".join(cards)}</div>')


# ─────────────────────────────────────────────────────────── اطلس تصویری
ATLAS_LIB: dict = {}
_atlas_py = LESSONS_DIR / '_atlas.py'
if _atlas_py.exists():
    _spec = importlib.util.spec_from_file_location('_atlas', _atlas_py)
    _mod = importlib.util.module_from_spec(_spec)
    _spec.loader.exec_module(_mod)
    ATLAS_LIB = getattr(_mod, 'ATLAS', {})


def fa_digits(n) -> str:
    return str(n).translate(str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹'))


def atlas_card(slug: str, no: int) -> str:
    """یک تصویر بالینی با چارچوب، زیرنویس سه‌لایه و اعتبارنامهٔ کامل."""
    c = ATLAS_LIB[slug]
    lic = c['license']
    lic_url = c.get('licenseUrl', '')
    lic_html = (f'<a href="{lic_url}" rel="noopener" target="_blank">{lic}</a>' if lic_url else lic)
    w, h = c['w'], c['h']
    tw, th = c['tw'], c['th']
    cap = (
        f'<b>یافتهٔ تصویر:</b> {c["finding"]} '
        f'<b>پیوند تشخیصی:</b> {c["link"]} '
        f'<b>نکتهٔ بالینی:</b> {c["pearl"]}'
        f'<span class="lic">تصویر {fa_digits(no)} از اطلس — پدیدآور: {c["artist"]} · مجوز: {lic_html} · '
        f'منبع: <a href="{c["page"]}" rel="noopener" target="_blank">ویکی‌انبار</a> (بدون تغییر، فقط فشرده‌سازی)</span>'
    )
    return (
        f'<figure class="atlas" id="atlas-{slug}">'
        f'<div class="atlas__frame"><img alt="{c["alt"]}" class="demo-zoom" decoding="async" '
        f'fetchpriority="low" loading="lazy" src="../assets/img/endo/atlas/{slug}.jpg" '
        f'srcset="../assets/img/endo/atlas/{slug}-thumb.jpg {tw}w, ../assets/img/endo/atlas/{slug}.jpg {w}w" '
        f'sizes="(max-width: 720px) 96vw, 760px" width="{w}" height="{h}" '
        f'data-full="../assets/img/endo/atlas/{slug}.jpg" role="button" tabindex="0"></div>'
        f'<figcaption>{cap}</figcaption></figure>')


def atlas_body(L: dict) -> str:
    keys = L.get('atlas', [])
    if not keys:
        return ''
    cards = ''.join(atlas_card(k, i) for i, k in enumerate(keys, 1))
    n = len(keys)
    note = L.get('atlasNote', '')
    note_html = f'<p style="font-size:.86em;color:var(--ink-3);margin:0 0 10px">{note}</p>' if note else ''
    return (f'<div class="atlas-grid" data-atlas="{n}">{note_html}'
            f'<div class="atlas-strip">{cards}</div></div>')


# ─────────────────────────────────────────────────────────── مونتاژ صفحه
def build_page(L: dict) -> tuple[str, dict]:
    n_sections = len(L['sections'])
    # شاخص بخش‌ها برای TOC/rail
    toc_items = []
    for i, s in enumerate(L['sections'], 1):
        toc_items.append(f'<a class="tocs" data-toc-for="s{i}" href="#s{i}"><span class="n">{fa_num(i)}</span>'
                         f'<span class="t">{s["title"]}</span></a>')
    toc_html = ('<nav aria-label="فهرست بخش‌ها" class="tocstrip no-print">\n<div class="wrap tocstrip__in">'
                + ''.join(toc_items) + '</div>\n</nav>')

    rail_items = []
    for i, s in enumerate(L['sections'], 1):
        rail_items.append(f'<a data-rail-for="s{i}" href="#s{i}"><span class="n">{fa_num(i)}</span>'
                          f'<span>{s["title"]}</span><span class="chk"><svg aria-hidden="true" class="uicon" fill="none" height="12" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" viewbox="0 0 24 24" width="12"><path d="m4.5 12.5 5 5 10-11"></path></svg></span></a>')

    # HTML بدنهٔ بخش‌ها
    blocks = []
    for i, s in enumerate(L['sections'], 1):
        sid = f's{i}'
        if s.get('kind') == 'exam':
            s = dict(s, body=qx_block(s, L['id'], sid))
        elif s.get('kind') == 'flash':
            s = dict(s, body=fx_block(s))
        elif s.get('kind') == 'identity':
            s = dict(s, body=identity_body(L))
        elif s.get('kind') == 'atlas':
            s = dict(s, body=atlas_body(L))
        blocks.append(section(i, s, n_sections))
    main_html = MAIN_OPEN + ''.join(blocks) + '</main>'

    # سر صفحه
    head = HEAD_TPL
    head = head.replace('<html data-medx="2" data-subject="neurology" dir="rtl" lang="fa" style="--h:292;--c:74;--a:12;'
                        '--b-50:hsl(292 40.7% 97.5%);--b-100:hsl(292 74% 95%);--b-200:hsl(292 74% 90%);--b-300:hsl(292 74% 80%);'
                        '--b-400:hsl(292 74% 67%);--b-500:hsl(292 74% 56%);--b-600:hsl(292 74% 46%);--b-700:hsl(292 74% 38%);'
                        '--b-800:hsl(292 74% 29%);--b-900:hsl(292 62.9% 19%);--b-glow:hsl(292 74% 50% / 0.22);'
                        '--b-wash:hsl(292 74% 50% / 0.075);--a-500:hsl(12 74% 58%);--a-700:hsl(12 66.6% 38%)">',
                        f'<html data-medx="2" data-subject="endo" dir="rtl" lang="fa" style="{hsl_scale(HUE, CHROMA, ACCENT)}">')
    # عنوان و متا
    title_fa = L['title']
    head = re.sub(r'<title>.*?</title>', f'<title>{title_fa} | غدد — کتابخانهٔ مدیکال</title>', head, flags=re.S)
    head = re.sub(r'<meta content="[^"]*" name="description"/>',
                  f'<meta content="درسنامهٔ غدد: {title_fa} — {L["titleEn"]}" name="description"/>', head, count=1)
    head = re.sub(r'<meta content="hsl\([^"]*\)" name="theme-color"/>',
                  f'<meta content="hsl({HUE} {CHROMA}% 42%)" name="theme-color"/>', head, count=1)
    # حذف تمام @font-faceهای base64 قدیمی و <style> و scriptهای درون‌سر
    head = re.sub(r'<style[^>]*>.*?</style>', '', head, flags=re.S)
    head = re.sub(r'<script[^>]*>.*?</script>', '', head, flags=re.S)
    head = re.sub(r'<link[^>]*fonts[^>]*>', '', head)
    # استایل و ld+json و فونت‌ها
    ld = json.dumps({"@context": "https://schema.org", "@type": "LearningResource", "name": title_fa,
                     "inLanguage": "fa-IR", "about": "غدد", "educationalLevel": "پزشکی",
                     "author": {"@type": "Person", "name": AUTHOR}}, ensure_ascii=False)
    head = head.replace('</head>',
                        f'<script type="application/ld+json">{ld}</script>'
                        f'<style>{THEME_CSS}</style></head>')

    # بدنه: نوار بالا و هیرو از prefix
    prefix = PREFIX
    prefix = re.sub(r'<body class="reader"[^>]*>',
                    f'<body class="reader" data-lesson="{L["id"]}" data-minutes="{L["minutes"]}" '
                    f'data-secs="{n_sections}" data-subject="endo" data-subject-name="غدد" '
                    f'data-title="{title_fa}">', prefix, count=1)
    prefix = prefix.replace('<small>مغز و اعصاب</small>', '<small>غدد</small>')
    prefix = prefix.replace('<a class="brand" href="#reader-content">',
                            '<a class="brand" href="../index.html">')
    # هیرو
    prefix = re.sub(r'<span class="hm"><b>فصل [^<]*</b></span>',
                    f'<span class="hm"><b>{L["bookLabel"]} · فصل {fa_num(L["chapter"])}</b></span>', prefix)
    prefix = re.sub(r'<span class="hm"><b>[۰-۹0-9]+</b> سؤال</span>',
                    f'<span class="hm"><b>{fa_num(len(L.get("_exam", [])))}</b> سؤال</span>', prefix)
    prefix = re.sub(r'<h1>.*?</h1>', f'<h1>{title_fa}</h1>', prefix, count=1, flags=re.S)
    prefix = re.sub(r'<p class="lesson-hero__lede">.*?</p>',
                    f'<p class="lesson-hero__lede">{L["titleEn"]} — {L["lede"]}</p>', prefix, count=1, flags=re.S)
    prefix = re.sub(r'data-star-lesson="[^"]*"', f'data-star-lesson="{L["id"]}"', prefix)
    # TOC جایگزین
    prefix = re.sub(r'<nav aria-label="فهرست بخش‌ها" class="tocstrip no-print">.*?</nav>', toc_html, prefix,
                    count=1, flags=re.S)

    # tail: جایگزینی rail-nav، لینک‌های کتابخانه، فوتر
    tail = TAIL
    tail = re.sub(r'<nav aria-label="بخش‌های درسنامه" class="rail-nav">.*?</nav>',
                  '<nav aria-label="بخش‌های درسنامه" class="rail-nav">' + ''.join(rail_items) + '</nav>',
                  tail, count=1, flags=re.S)
    tail = re.sub(r'<nav class="ml-nav".*?</nav>', library_nav(), tail, count=1, flags=re.S)
    tail = tail.replace('<span class="pill pill--line">مغز و اعصاب</span>',
                        '<span class="pill pill--line">غدد</span>')
    # اسکریپت‌ها: موتورهای کتابخانه + لایهٔ نمایشی
    tail = re.sub(r'<script[^>]*>.*?</script>', '', tail, flags=re.S)
    tail = re.sub(r'<dialog[^>]*neuro-zoom-dialog.*?</dialog>', '', tail, flags=re.S)
    tail += zoom_dialog()
    tail += f'<script>{THEME_JS}</script>\n<script>{DEMO_JS}</script>\n</body></html>'
    # موتورها باید پیش از DOMContentLoaded بارگذاری شوند؛ چون در انتهای body هستند
    # و medx-core.js از پیش DOM را می‌بیند، اسکریپت‌ها را به ترتیب نگه می‌داریم.

    html = head + '\n' + prefix + main_html + tail

    # آمار برای manifest
    words = len(re.sub(r'<[^>]+>', ' ', re.sub(r'(?s)<(script|style|svg)\b.*?</\1>', ' ', html)).split())
    exam = next((s for s in L['sections'] if s.get('kind') == 'exam'), None)
    flash = next((s for s in L['sections'] if s.get('kind') == 'flash'), None)
    row = {
        'id': L['id'], 'subject': SUBJECT, 'bookChapterNumber': L['chapter'],
        'title': title_fa, 'titleEn': L['titleEn'], 'path': f'endo/{L["slug"]}.html',
        'estimatedStudyMinutes': L['minutes'], 'minutes': L['minutes'], 'order': L['order'],
        'sections': n_sections, 'words': words,
        'tables': html.count('<table'), 'mcq': len(exam['questions']) if exam else 0,
        'flashcards': len(flash['cards']) if flash else 0,
        'figures': html.count('<figure'), 'atlasImages': html.count('<figure class="atlas"'),
        'cases': html.count('data-caseq='), 'algorithms': html.count('figure.demo'),
        'sourcePages': L.get('sourcePages', ''),
        'source': L['source'],
    }
    return html, row


def library_nav() -> str:
    return ('<nav class="ml-nav" aria-label="پیوندهای کتابخانه"><a href="../index.html">کتابخانهٔ مدیکال</a>'
            '<a href="../subject/endo.html">داشبورد غدد</a>'
            '<a href="manifest.json">شناسنامهٔ خانواده</a></nav>')


def zoom_dialog() -> str:
    return ('<dialog aria-labelledby="demo-zoom-title" id="demo-zoom" style="max-width:96vw;width:min(1100px,96vw);'
            'border:1px solid var(--line);border-radius:16px;padding:0;background:#fff">'
            '<div style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line)">'
            '<b id="demo-zoom-title" style="flex:1">بزرگ‌نمایی نمودار / تصویر</b>'
            '<button data-zoom-close="" type="button" class="btn btn--ghost btn--sm">بستن</button></div>'
            '<div data-zoom-host="" style="padding:10px 14px;background:#fff;display:flex;justify-content:center"></div>'
            '<div data-zoom-cap="" style="padding:10px 14px 14px;font-size:.8rem;line-height:1.9;color:var(--ink-3);'
            'border-top:1px solid var(--line)"></div></dialog>')


def identity_body(L: dict) -> str:
    b = BOOKS[L['book']]
    rows = [
        ('عنوان فصل', f'{fa_num(L["chapter"])}. {L["titleEn"]} — {L["title"]}'),
        ('کتاب', f'{b[0]}، {b[1]}'),
        ('نویسندگان کتاب', b[2]),
        ('ناشر', b[3]),
        ('صفحات کتاب', L.get('sourcePages', '—')),
        ('نویسندهٔ مجموعهٔ درسنامه‌ها', AUTHOR),
        ('زمان تخمینی مطالعه', f'حدود {fa_num(L["minutes"])} دقیقه؛ برآورد با سرعت ۱۳۰ واژه در دقیقه به‌همراه '
                              'زمان آزمون و مرور. زمان واقعی اندازه‌گیری نشده است.'),
        ('منابع تصویری', L.get('imageNote',
                               'نمودارها و الگوریتم‌های این درسنامه اختصاصی و بر پایهٔ ساختار فصل کتاب‌اند؛ '
                               'تصویرهای بالینی (در صورت وجود) از Wikimedia Commons با ذکر پدیدآور و مجوز و '
                               'بدون تغییر درج شده‌اند.')),
        ('هم‌پوشانی و مرز محتوا', L.get('overlapNote',
                                        'این درسنامه جایگزین متن کتاب مرجع نیست؛ برای تصمیم بالینی، '
                                        'راهنمای جاری مرکز و نسخهٔ کامل فصل مرجع را ببینید.')),
    ]
    dl = ''.join(f'<dt>{k}</dt><dd>{v}</dd>' for k, v in rows)
    refs = L.get('refs', [])
    ref_html = ''
    if refs:
        ref_html = ('<p>منابع تکمیلی به‌روز (جدا از کتاب مرجع): '
                    + '؛ '.join(f'<a href="{u}" rel="noopener" target="_blank">{t}</a>' for t, u in refs) + '.</p>')
    return f'<dl class="identity-list">{dl}</dl>{ref_html}'


def main(only: list[str] | None = None):
    LESSONS_DIR.mkdir(parents=True, exist_ok=True)
    out_dir = DIST / 'content' / 'endo'
    out_dir.mkdir(parents=True, exist_ok=True)
    files = sorted(LESSONS_DIR.glob('*.py'))
    rows = []
    for f in files:
        if f.name.startswith('__'):
            continue
        spec = importlib.util.spec_from_file_location(f.stem, f)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        L = getattr(mod, 'L', None)
        if not L:
            continue
        if only and L['slug'] not in only:
            continue
        L.setdefault('order', L['chapter'])
        L.setdefault('bookLabel', 'هریسون ۲۰۲۵' if L['book'] == 'harrison' else 'سیسیل ۲۰۲۲')
        L.setdefault('source', f'درسنامهٔ غدد — {BOOKS[L["book"]][0]}, {BOOKS[L["book"]][1]} · فصل {L["chapter"]}')
        html, row = build_page(L)
        (out_dir / f'{L["slug"]}.html').write_text(html, encoding='utf-8')
        rows.append(row)
        print(f'  ✓ {L["slug"]:<46} {len(html)//1024:>4} KB  {row["words"]:>6} واژه  '
              f'{row["sections"]:>2} بخش  {row["mcq"]:>2} سؤال')
    if not only:
        rows.sort(key=lambda r: r['order'])
        manifest = {
            'schema': 'med-library/1', 'updatedAt': '2026-12-02', 'subject': SUBJECT,
            'name': SUBJECT_NAME, 'nameEn': SUBJECT_NAME_EN,
            'book': {
                'note': '۹ فصل از هریسون ویراست ۲۲ (۲۰۲۵) و ۷ فصل از سیسیل ویراست ۱۰ (۲۰۲۲)؛ '
                        'هر درسنامه یک فصل مستقل با آزمون تعاملی، فلش‌کارت، کیس مرحله‌ای، '
                        'ابزار تفسیر آزمایش و الگوریتم است.',
            },
            'lessonCount': len(rows), 'author': AUTHOR,
            'quizBankPolicy': 'lesson-local-only',
            'progressStorageKey': 'medx.state.v1',
            'lessons': rows,
        }
        (out_dir / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1),
                                               encoding='utf-8')
        print(f'\n  manifest: {len(rows)} درس')


if __name__ == '__main__':
    args = sys.argv[1:]
    main(args or None)
