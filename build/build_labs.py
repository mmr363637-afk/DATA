#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ساخت بخش «آزمایشگاه تعاملی» — شبیه‌سازها و ابزارهای مستقل کتابخانه

این بخش از درس‌نامه‌ها و از بخش اسکچ‌نوت جداست:
  labs/index.html                  برگهٔ آرشیو آزمایشگاه‌ها
  labs/cardiac/**                  آزمایشگاه قلب و ECG (بستهٔ چندفایلی، بدون ویرایش)
  labs/pulmolab/**                 آزمایشگاه ریه (بستهٔ چندفایلی، بدون ویرایش)
  labs/neurolab/**                 آزمایشگاه نورولوژی (بستهٔ چندفایلی، بدون ویرایش)
  labs/radiology/**                آزمایشگاه رادیولوژی (RadioLab Studio، پنج زیپ)

دو شکل ابزار پشتیبانی می‌شود:
  • wrapper — یک فایل HTML خودبسنده که صفحهٔ معرفی و قاب ایزولهٔ آن را همین
    اسکریپت می‌سازد (ابزار فعلی با این شکل در مخزن نیست؛ شبیه‌ساز قدیمی قلب
    همین شکل را داشت و با CardioLab جایگزین شد).
  • pwa — بستهٔ چندفایلی با manifest و service worker خودش که بایت‌به‌بایت از
    زیپِ ریشه بیرون می‌آید و کارت‌ها مستقیم به خودِ برنامه پیوند می‌خورند
    (بدون قاب، چون تمام‌صفحه و آفلاین است). منابع:
    CardioLab-Studio-Offline.zip و PulmoLab-Studio-Offline.zip و
    NeuroLab-Studio-Offline.zip و پنج زیپ RadioLab Studio.

اجرا:
    python3 build/build_labs.py                        # ساخت/به‌روزرسانی
    python3 build/build_labs.py --check                # فقط بررسی وضعیت
    python3 build/build_labs.py --refresh-pulmolab     # بازنویسی همهٔ بسته‌ها از زیپ
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import zipfile
import zlib
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
OUT = CONTENT / "labs"
PORTAL_HOME = CONTENT / "index.html"
AUTHOR = "مهدی محمدرحیمی"
FA_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")

# بستهٔ آفلاین PulmoLab: از زیپِ ریشه فقط زیرِ content/labs/pulmolab/ وارد
# کتابخانه می‌شود. بقیهٔ اجزای زیپ (server.mjs، run-*.bat/.command، نسخهٔ
# تک‌فایلی، assets/ تکراری و labs/index.html خودشان) برای اجرای محلی‌اند و
# در ساختار این مخزن جایی ندارند.
PULMO_ZIP = ROOT / "PulmoLab-Studio-Offline.zip"
PULMO_PREFIX = "PulmoLab-Studio-Offline/content/labs/pulmolab/"
PULMO_DEST = OUT / "pulmolab"
PULMO_MANIFEST = PULMO_DEST / "data" / "manifest.json"

# بستهٔ آفلاین NeuroLab Studio: همین قرارداد را دارد، ولی مسیر داخلی زیپ
# مستقیماً docs/lib/labs/neurolab/ است. فقط همان پوشه وارد bookخانه می‌شود؛
# نسخهٔ تک‌فایلی، build و اسکریپت پچ (integration/) برای اجرای محلی‌اند.
NEURO_ZIP = ROOT / "NeuroLab-Studio-Offline.zip"
NEURO_PREFIX = "docs/lib/labs/neurolab/"
NEURO_DEST = OUT / "neurolab"
NEURO_MANIFEST = NEURO_DEST / "data" / "manifest.json"

# بستهٔ آفلاین CardioLab (آزمایشگاه مجازی قلب و ECG): زیپِ ریشه فقط پوشهٔ
# `cardio-lab/` را دارد که عیناً زیرِ `content/labs/cardiac/` می‌نشیند. کلید و
# پوشه از نام قبلی (`cardiac`) حفظ شده‌اند تا نشانی `labs/cardiac/index.html` و
# کلید پیشرفت `lab:cardiac` در اپ Planner نشکند؛ فقط شکل ابزار از `wrapper`
# به `pwa` عوض شده است. تنها اصلاح این بسته نسبت به زیپ خامی که نویسنده تحویل
# داد، یک خط در خودِ زیپ است: نمای خلفی در js/data/annotation.js به فایل
# ناموجودِ `assets/heart-back-real.jpg` اشاره می‌کرد و به `assets/heart-back.png`
# موجود اصلاح شد (وگرنه هر بیلد آن را برمی‌گرداند). بقیهٔ بسته دست‌نخورده است
# و --check همان را با CRC ثابت نگه می‌دارد.
CARDIO_ZIP = ROOT / "CardioLab-Studio-Offline.zip"
CARDIO_PREFIX = "cardio-lab/"
CARDIO_DEST = OUT / "cardiac"
CARDIO_MANIFEST = CARDIO_DEST / "manifest.webmanifest"

# بستهٔ آفلاین RadioLab Studio v3.2: هستهٔ برنامه/داده/تصاویر در یک زیپ و
# ۳۴۶ سینه‌لوپ سونوگرافی در چهار زیپ دیگر قرار دارند. همهٔ این پنج زیپ
# دقیقاً زیرِ `labs/radiology/` می‌نشینند و باید با هم استخراج شوند.
RADIO_ZIPS = [
    ROOT / "01_RadioLab_Core_App_Data_and_Images.zip",
    ROOT / "02_Ultrasound_Cine_Part1_of_4.zip",
    ROOT / "03_Ultrasound_Cine_Part2_of_4.zip",
    ROOT / "04_Ultrasound_Cine_Part3_of_4.zip",
    ROOT / "05_Ultrasound_Cine_Part4_of_4.zip",
]
RADIO_PREFIX = "labs/radiology/"
RADIO_DEST = OUT / "radiology"
RADIO_MANIFEST = RADIO_DEST / "manifest.webmanifest"
RADIO_BUNDLES = [
    {"zip": path, "prefix": RADIO_PREFIX, "dest": RADIO_DEST}
    for path in RADIO_ZIPS
]

# آیکون کارت هر ابزار (خطی، هم‌خانواده با بقیهٔ آیکن‌های کتابخانه)
ART_BRAIN = ('<path d="M12 4.2a3 3 0 0 0-3 3 2.6 2.6 0 0 0-1.6 4.6A3 3 0 0 0 8 17.4a2.8 2.8 0 0 0 4 2.2"/>'
            '<path d="M12 4.2a3 3 0 0 1 3 3 2.6 2.6 0 0 1 1.6 4.6A3 3 0 0 1 16 17.4a2.8 2.8 0 0 1-4 2.2"/>'
            '<path d="M12 4.2v15.4"/><path d="M9.4 8.2h1.6"/><path d="M13 8.2h1.6"/>'
            '<path d="M9 12.4h1.8"/><path d="M13.2 12.4H15"/><path d="M9.8 16.4h1.4"/><path d="M12.8 16.4h1.4"/>')

ART_HEART_ECG = ('<path d="M12 21s-7.5-4.6-9.3-9.4C1.2 7.4 3.6 4 7 4c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 '
                 '3.4 0 5.8 3.4 4.3 7.6C19.5 16.4 12 21 12 21z"/><path d="M4 12.5h4l1.6-3.4L12 15l2-6 '
                 '1.8 3.5H20"/>')
ART_LUNGS = ('<path d="M12 3v8.6"/><path d="M12 10.4 9.9 12.4"/><path d="M12 10.4l2.1 2"/>'
             '<path d="M12 8.4c-.5-1.5-1.5-2.4-2.9-2.4-1.9 0-3 1.5-3.3 3.6-.3 2-1 3.3-1.6 5-.7 2-.2 4 '
             '1.4 4.9 1.6.9 3.7.1 4.7-1.5.9-1.4 1.4-3.1 1.5-4.9"/>'
             '<path d="M12 8.4c.5-1.5 1.5-2.4 2.9-2.4 1.9 0 3 1.5 3.3 3.6.3 2 1 3.3 1.6 5 .7 2 .2 4-1.4 '
             '4.9-1.6.9-3.7.1-4.7-1.5-.9-1.4-1.4-3.1-1.5-4.9"/>')
ART_RADIOLOGY = ('<rect x="4" y="4" width="16" height="16" rx="3"/>'
                 '<circle cx="12" cy="12" r="3.6"/>'
                 '<path d="M12 6v2M12 16v2M6 12h2M16 12h2"/>')

# هر ابزار: `kind` شکل آن است (wrapper/pwa)، `entry` نشانی خودِ برنامه،
# `cardHref` نشانی‌ای که کارت فهرست به آن پیوند می‌خورد، و `portal*` متن‌هایی
# که در نوار «آزمایشگاه تعاملی» صفحهٔ خانهٔ کتابخانه می‌نشیند.
LABS = [
    {
        "key": "cardiac",
        "kind": "pwa",
        "src": CARDIO_ZIP,
        "prefix": CARDIO_PREFIX,
        "dest": CARDIO_DEST,
        "manifestPath": CARDIO_MANIFEST,
        "name": "آزمایشگاه مجازی قلب و ECG",
        "nameEn": "Cardiac Observatory",
        "h": 351, "c": 68, "a": 12,
        "art": ART_HEART_ECG,
        "entry": "cardiac/index.html",
        "cardHref": "cardiac/index.html",
        "portalLabel": "CardioLab — آزمایشگاه قلب و ECG",
        "portalBadge": "۸ ایستگاه",
        "portalStat": "۶۳ الگوی ECG · ۳۱۰ کیس",
        "portalBlurb": "آزمایشگاه مجازی قلب و ECG با نوار مدل‌محور ۱۲ لید، ۶۳ الگو، ۳۱۰ کیس و هلتر ۲۴ ساعته",
        "blurb": "آزمایشگاه مجازی قلب و الکتروفیزیولوژی در هشت ایستگاه: آناتومی تعاملی قلب، "
                 "چرخهٔ قلبی و سیستم هدایت، تولید مدل‌محور نوار ECG در ۱۲ لید با ۶۳ الگو، "
                 "مانیتور و خلاصهٔ هلتر ۲۴ ساعته با گزارش چاپی، ۳۱۰ کیس بالینی، کیس تعاملی "
                 "چندگامی با پیامد، آزمون و تمرین فاصله‌دار و آزمایشگاه سمع قلب — کاملاً آفلاین.",
        "tags": ["۸ ایستگاه", "۶۳ الگوی ECG", "۳۱۰ کیس", "ECG ۱۲ لید", "هلتر ۲۴ ساعته",
                 "سمع قلب", "آفلاین"],
        "licenseNote": """<section class="wrap" style="padding-bottom:44px">
  <div class="lb-hl" style="border-color:var(--b-200);background:var(--b-50)">
    <b>یادداشت منابع و روش</b>
    <span>همهٔ نوارهای ECG این آزمایشگاه با مدل فیزیولوژیک خود برنامه (مدل دایپل قلب) تولید
      می‌شوند؛ هیچ نوار یا تصویر اسکن‌شده‌ای از کتاب‌ها در بسته نیست و متن‌های بالینی
      بازنویسی آموزشی‌اند. ارجاع‌های علمی کامل (Einthoven، Burger، Durrer، توصیه‌های
      AHA/ACCF/HRS و هاریسون) در بخش «درباره» خود برنامه آمده است. خروجی‌ها تجسم آموزشی‌اند
      و جایگزین قضاوت بالینی یا دستگاه ECG واقعی نیستند.</span>
  </div>
</section>""",
        "highlights": [
            ("مدل دایپل، نه تصویر آماده", "هر نوار از مدل فیزیولوژیک ساخته می‌شود: "
                                          "تغییر ریتم، محور، الکترود یا سرعت هدایت، همهٔ ۱۲ لید "
                                          "(و لیدهای خلفی/راست) را سازگار تغییر می‌دهد."),
            ("۶۳ الگوی ECG", "کتابخانهٔ الگوها با سازوکار، یافته‌ها و مقلدها/دام‌های بالینی؛ "
                             "مقایسهٔ دو الگو روی یک لید و صفحهٔ افقی بردار قلب."),
            ("۳۱۰ کیس بالینی", "۱۲ کیس طلایی + ۲۰ کیس اورژانسی دست‌نویس + ۲۷۸ کیس بانک "
                               "بناشده، به‌علاوهٔ کیس تعاملی چندگامی با پیامد و برگهٔ چاپی."),
            ("مانیتور و هلتر ۲۴ ساعته", "ثبت ۶۰ ثانیه‌ای با رخدادهای PVC و توقف‌ها، "
                                       "خلاصهٔ هلتر ۲۴ ساعته و گزارش چاپی A4 با روند ضربان "
                                       "و جدول رخدادها."),
            ("آفلاین کامل", "برنامهٔ چندفایلی با manifest و service worker خودش؛ همهٔ "
                            "محاسبات و ذخیرهٔ پیشرفت روی دستگاه انجام می‌شود و سروری در کار نیست."),
        ],
    },
    {
        "key": "pulmolab",
        "kind": "pwa",
        "src": PULMO_ZIP,
        # RadioLab برای ارجاع مشترک، شناسنامهٔ داده را هم می‌خواهد.
        "keep": ["data/ATTRIBUTION.json"],
        "name": "آزمایشگاه تعاملی ریه",
        "nameEn": "PulmoLab Studio",
        "h": 197, "c": 74, "a": 172,
        "art": ART_LUNGS,
        "entry": "pulmolab/index.html",
        "cardHref": "pulmolab/index.html",
        "portalLabel": "PulmoLab — آزمایشگاه ریه",
        "portalBadge": "۸ ایستگاه",
        "portalStat": "۷۰ رادیوگرافی · ۱۲ صدای سمع",
        "portalBlurb": "آزمایشگاه ریهٔ PulmoLab با سمع تعاملی، اطلس ۷۰ رادیوگرافی و اسپیرومتری پویا",
        "blurb": "استودیوی آموزش و شبیه‌سازی ریه در هشت ایستگاه: سمع تعاملی روی نقشهٔ قفسهٔ سینه با "
                 "طیف‌نگار زندهٔ صدا، اطلس PACS با ۷۰ رادیوگرافی واقعی، اسپیرومتری و PFT پویا، "
                 "کتابخانهٔ ۳۰ بیماری تنفسی، شبیه‌ساز معاینهٔ قفسهٔ سینه، هشت کیس بالینی ICU/ER با "
                 "مانیتور علائم حیاتی، جستجوی یکپارچه و مدیریت حافظهٔ آفلاین.",
        "tags": ["۸ ایستگاه", "۷۰ رادیوگرافی", "۱۲ صدای سمع", "۳۰ بیماری", "اسپیرومتری",
                 "۸ کیس ICU/ER", "آفلاین"],
        "licenseNote": """<section class="wrap" style="padding-bottom:44px">
  <div class="lb-hl" style="border-color:var(--b-200);background:var(--b-50)">
    <b>یادداشت منابع و مجوز</b>
    <span>۷۰ رادیوگرافی قفسهٔ سینه و ۱۴ صدای سمع این آزمایشگاه از منابع آزاد
      (ویکی‌انبار و بانک‌های صوتی با مجوز باز) گرفته شده‌اند: <b>CC BY-SA 4.0</b> ۴۸ مورد،
      <b>CC BY-SA 3.0</b> ۱۰، <b>CC0</b> ۷، <b>CC BY</b> ۴ و <b>Public Domain</b> ۱.
      شناسنامهٔ منبع، پدیدآور و مجوز تک‌تک فایل‌ها در
      <b>media/cxr/ATTRIBUTION.json</b> و <b>media/audio/ATTRIBUTION.json</b> داخل خود بسته ثبت شده است.</span>
  </div>
</section>""",
        "highlights": [
            ("سمع روی آناتومی", "۱۲ صدای ریوی روی نقشهٔ قفسهٔ سینه با طیف‌نگار زنده و توضیح "
                                "بالینی هر صدا؛ ۱۴ فایل صوتی واقعی."),
            ("اطلس PACS", "۷۰ رادیوگرافی قفسهٔ سینه با بزرگ‌نمایی، مقایسهٔ دو تصویر و شناسنامهٔ "
                          "منبع و مجوز هر تصویر."),
            ("اسپیرومتری پویا", "۱۲ الگوی PFT و ۶ تمرین تفسیر منحنی حجم–زمان و جریان–حجم."),
            ("کیس‌های ICU/ER", "۸ کیس بالینی با مانیتور علائم حیاتی، بازخورد بالینی و مسیر تصمیم."),
            ("آفلاین کامل", "service worker و IndexedDB خودش؛ پس از نخستین بارگذاری بدون شبکه "
                            "کار می‌کند و بسته‌های صوتی/تصویری جداگانه دارد."),
        ],
    },
    {
        "key": "neurolab",
        "kind": "pwa",
        "src": NEURO_ZIP,
        "keep": ["data/ATTRIBUTION.json"],
        "prefix": NEURO_PREFIX,
        "dest": NEURO_DEST,
        "manifestPath": NEURO_MANIFEST,
        "name": "آزمایشگاه جامع نورولوژی",
        "nameEn": "NeuroLab Studio",
        "h": 245, "c": 76, "a": 192,
        "art": ART_BRAIN,
        "entry": "neurolab/index.html",
        "cardHref": "neurolab/index.html",
        "portalLabel": "NeuroLab — آزمایشگاه نورولوژی",
        "portalBadge": "۸ ایستگاه",
        "portalStat": "۸۳ اسکن PACS · ۳۶ کیس سخت",
        "portalBlurb": "آزمایشگاه نورولوژی با ۸۳ اسکن PACS خام، کشیک شب و بورد ۷۰ سؤالی",
        "blurb": "استودیوی نورولوژی بالینی در هشت ایستگاه: معاینهٔ عصبی، لوکالیزاسیون ضایعه، ایستگاه "
                 "PACS با ۸۳ اسکن واقعی خام، کشیک شب نورورادیولوژی، EEG/EMG زنده، ۲۰ کیس چندبیماری، "
                 "۳۵ بیماری و آزمون شبه‌بورد ۷۰ سؤالی — با پشتیبانی کامل آفلاین.",
        "tags": ["۸ ایستگاه", "۸۳ اسکن PACS", "۴۷ اسکن تله‌دار", "۱۲ کانال EEG", "۳۵ بیماری",
                 "بورد ۷۰ سؤالی", "آفلاین"],
        "highlights": [
            ("ایستگاه PACS نوروایمیجینگ", "۸۳ اسکن واقعی و کاملاً خام (۴۷ مورد سخت و تله‌دار) با "
                                         "زوم/پن، خط‌کش، ABC/2، حالت Peek Overlay و ۱۴ استک "
                                         "چندسکانسی با اسکرول چرخ ماوس."),
            ("کشیک شب و کیس‌های سخت", "شبیه‌ساز چهار شیفت شش‌بیماره با تریاژ STAT/URGENT/NORMAL و "
                                      "سنجش Overcall، به‌همراه تورنمنت ۳۶ کیس فوق‌سخت در چهار شاخه."),
            ("معاینه و لوکالیزاسیون", "هفت حوزهٔ معاینه، ۱۲ عصب کرانیال، هشت گیت، GCS/FOUR، "
                                      "نوروافتالمولوژی، شبیه‌ساز مانور Epley و HINTS Plus."),
            ("EEG / EMG زنده", "شبیه‌ساز ۱۲ کاناله با سوئیچ Double Banana ↔ A1/A2، نقشهٔ ۱۰-۲۰ و "
                               "سینتی‌سایزر صوتی سوزن EMG با Web Audio."),
            ("بورد و کیس", "۲۰ کیس چندبیماری با افشای مرحله‌ای، ۶۰ فلش‌کارت، آزمون ۷۰ سؤالی زمان‌دار "
                           "و ذخیرهٔ پیشرفت در IndexedDB."),
        ],
        "licenseNote": """<section class="wrap" style="padding-bottom:44px">
  <div class="lb-hl" style="border-color:var(--b-200);background:var(--b-50)">
    <b>یادداشت منابع و مجوز</b>
    <span>هر ۸۳ اسکن نورورادیولوژی این آزمایشگاه تصویر واقعی با مجوز آزاد است
      (<b>CC BY-SA 4.0</b> ۲۲ مورد، <b>CC BY-SA 3.0</b> ۴۱، <b>CC BY</b> ۱۱،
      <b>Public Domain</b> ۷ و <b>CC0</b> ۲) و شناسنامهٔ منبع، پدیدآور و مجوز
      تک‌تک تصاویر در فایل <b>media/neuroimaging/ATTRIBUTION.json</b> داخل خود بسته ثبت شده است.
      سایر بخش‌ها (EEG، لوکالیزاسیون، کیس‌ها و آزمون) شبیه‌سازی و تجسم آموزشی‌اند
      و جایگزین قضاوت بالینی یا داده بیمار واقعی نیستند.</span>
  </div>
</section>""",
    },
    {
        "key": "radiology",
        "kind": "pwa",
        "src": RADIO_ZIPS[0],
        "bundles": RADIO_BUNDLES,
        "prefix": RADIO_PREFIX,
        "dest": RADIO_DEST,
        "manifestPath": RADIO_MANIFEST,
        "keep": ["README_DEPLOY.txt"],
        "sourceLabel": "RadioLab Studio v3.2 · ۵ ZIP",
        "name": "آزمایشگاه جامع رادیولوژی",
        "nameEn": "RadioLab Studio",
        "h": 190, "c": 88, "a": 172,
        "art": ART_RADIOLOGY,
        "entry": "radiology/index.html",
        "cardHref": "radiology/index.html",
        "portalLabel": "RadioLab — آزمایشگاه رادیولوژی",
        "portalBadge": "۷ بخش",
        "portalStat": "۱۰۰۰ کیس · ۳۴۶ سینه‌لوپ",
        "portalBlurb": "آزمایشگاه جامع RadioLab با ۱۰۰۰ کیس رادیولوژی، ۳۴۶ سینه‌لوپ سونوگرافی و کارگاه‌های PACS",
        "blurb": "استودیوی دانشگاهی آموزش رادیولوژی و تصویربرداری پزشکی در هفت بخش یکپارچه: "
                 "آناتومی رادیولوژی ۸ سیستم (۱۹ نما و ۱۱۴ ساختار) با لایه‌های تفکیکی، "
                 "مدالیتی‌های تصویربرداری و راهنمای درخواست آزمون، کارگاه تعاملی X-Ray با "
                 "محاسبه‌گر خودکار CTR، اسکرولر چندسطحی CT با ۱۰۵ برش واقعی، مقایسهٔ "
                 "سکانس‌های MRI، شبیه‌ساز kVp/mAs/SID/Grid و منحنی‌های T1/T2، و بانک "
                 "۱۰۰۰ کیس بالینی غیرتکراری در ۱۲ زیرتخصص با روش تشخیص و استدلال بالینی، "
                 "همراه با ۳۴۶ سینه‌لوپ واقعی سونوگرافی.",
        "tags": ["۷ بخش", "۱۰۰۰ کیس یکتا", "۱۲ زیرتخصص", "۱۰۵ اسلایس CT",
                 "۸ سیستم آناتومی", "۳۴۶ سینه‌لوپ سونوگرافی", "MRI چندسکانسی",
                 "شبیه‌ساز فیزیک", "آفلاین"],
        "licenseNote": """<section class="wrap" style="padding-bottom:44px">
  <div class="lb-hl" style="border-color:var(--b-200);background:var(--b-50)">
    <b>یادداشت منابع و اصالت تصاویر</b>
    <span>تمامی تصاویر و برش‌های بالینی این آزمایشگاه از منابع معتبر با مجوز باز
      (Wikimedia Commons CC0/CC-BY/PD، بانک ارتوپدی و مجموعه تصاویر مشترک PulmoLab و NeuroLab)
      با ثبت شناسنامه در فایل <b>data/ATTRIBUTION.json</b> گردآوری شده‌اند. شناسنامهٔ
      کلیپ‌های سونوگرافی نیز در <b>data/ultrasound_cases.json</b> ثبت شده است. بخش
      شبیه‌ساز فیزیک، تجسم آموزشی است و جایگزین قضاوت بالینی نمی‌شود.</span>
  </div>
</section>""",
    },
]


def fa(n: int | str) -> str:
    return str(n).translate(FA_DIGITS)


# ── استخراج فهرست سناریوها از خودِ فایل (بدون اجرای جاوااسکریپت) ──────────────
def read_scenarios(path: Path) -> tuple[list[dict], list[dict]]:
    h = path.read_text(encoding="utf-8", errors="ignore")
    block = re.search(r"SCENARIOS\s*=\s*\{(.*?)\n?\s*\};", h, re.S)
    items: dict[str, dict] = {}
    if block:
        for m in re.finditer(
            r"(\w+)\s*:\s*\{\s*id:\s*'([^']*)'\s*,\s*name:\s*'([^']*)'\s*,\s*fa:\s*'([^']*)'",
            block.group(1),
        ):
            items[m.group(2)] = {"id": m.group(2), "name": m.group(3), "fa": m.group(4)}
    groups: list[dict] = []
    gb = re.search(r"SCEN_GROUPS\s*=\s*\[(.*?)\];", h, re.S)
    if gb:
        for g in re.finditer(
            r"\{\s*fa:\s*'([^']*)'\s*,\s*en:\s*'([^']*)'\s*,\s*ids:\s*\[([^\]]*)\]", gb.group(1)
        ):
            ids = re.findall(r"'([^']+)'", g.group(3))
            groups.append({
                "fa": g.group(1), "en": g.group(2),
                "items": [items[i] for i in ids if i in items],
            })
    return list(items.values()), groups


# ── بستهٔ چندفایلی (kind="pwa"): کپی بایت‌به‌بایت از زیپ ریشه ──────────────────
def bundle_entries(bundle: dict) -> list[zipfile.ZipInfo]:
    """فایل‌های یک بستهٔ pwa داخل زیپ (همهٔ بسته‌ها از همین تابع رد می‌شوند)."""
    with zipfile.ZipFile(bundle["zip"]) as z:
        infos = [i for i in z.infolist()
                 if i.filename.startswith(bundle["prefix"]) and not i.filename.endswith("/")]
    return sorted(infos, key=lambda i: i.filename)


def pulmo_entries() -> list[zipfile.ZipInfo]:
    return bundle_entries({"zip": PULMO_ZIP, "prefix": PULMO_PREFIX})


def extract_bundle(bundle: dict, refresh: bool = False) -> tuple[int, int, int]:
    """یک بستهٔ pwa را از زیپ ریشه بیرون می‌آورد — بدون هیچ ویرایشی.

    مسیرهای نسبی عیناً حفظ می‌شوند (همهٔ ارجاع‌های خودِ برنامه نسبی‌اند). فایلی
    که اندازه و CRC-32ش با زیپ یکی است دوباره نوشته نمی‌شود تا git و آینهٔ
    docs/lib بی‌جهت تغییر نکنند.
    برمی‌گرداند: (تعداد فایل، تعداد بازنویسی‌شده، جمع بایت).
    """
    zip_path, prefix, dest_root = bundle["zip"], bundle["prefix"], bundle["dest"]
    if not zip_path.exists():
        raise SystemExit(f"✗ زیپ منبع نیست: {zip_path.name}")
    infos = bundle_entries(bundle)
    if not infos:
        raise SystemExit(f"✗ در {zip_path.name} مسیری زیر {prefix} پیدا نشد")
    wrote = total = 0
    with zipfile.ZipFile(zip_path) as z:
        for info in infos:
            dest = dest_root / info.filename[len(prefix):]
            total += info.file_size
            if (not refresh and dest.exists() and dest.stat().st_size == info.file_size
                    and zlib.crc32(dest.read_bytes()) == info.CRC):
                continue
            dest.parent.mkdir(parents=True, exist_ok=True)
            with z.open(info) as src, open(dest, "wb") as fh:
                shutil.copyfileobj(src, fh)
            wrote += 1
    return len(infos), wrote, total


def extract_pulmolab(refresh: bool = False) -> tuple[int, int, int, list[str]]:
    return extract_bundle({"zip": PULMO_ZIP, "prefix": PULMO_PREFIX, "dest": PULMO_DEST}, refresh)


def bundle_status(bundle: dict) -> dict:
    """وضعیت یک بسته روی دیسک نسبت به زیپ — بدون نوشتن (برای --check)."""
    zip_path, prefix, dest_root = bundle["zip"], bundle["prefix"], bundle["dest"]
    if not zip_path.exists():
        return {"zip": False, "files": 0, "bytes": 0, "missing": [], "differing": [], "extra": []}
    infos = bundle_entries(bundle)
    missing, differing, total = [], [], 0
    with zipfile.ZipFile(zip_path) as z:
        for info in infos:
            rel = info.filename[len(prefix):]
            dest = dest_root / rel
            total += info.file_size
            if not dest.exists():
                missing.append(rel)
            elif (dest.stat().st_size != info.file_size
                  or zlib.crc32(dest.read_bytes()) != info.CRC):
                differing.append(rel)
    in_zip = {dest_root / i.filename[len(prefix):] for i in infos}
    extra = (sorted(str(f.relative_to(dest_root)) for f in dest_root.rglob("*")
                    if f.is_file() and f not in in_zip)
             if dest_root.is_dir() else [])
    return {"zip": True, "files": len(infos), "bytes": total,
            "missing": missing, "differing": differing, "extra": extra}


def pulmo_status() -> dict:
    return bundle_status({"zip": PULMO_ZIP, "prefix": PULMO_PREFIX, "dest": PULMO_DEST})


def lab_bundles(lab: dict) -> list[dict]:
    """همهٔ زیپ‌های یک ابزار؛ RadioLab پنج زیپ و بقیه فقط یک زیپ دارند."""
    if lab.get("bundles"):
        return lab["bundles"]
    return [{
        "zip": lab["src"],
        "prefix": lab.get("prefix", PULMO_PREFIX),
        "dest": lab.get("dest", PULMO_DEST),
    }]


def lab_status(lab: dict) -> dict:
    """وضعیت روی دیسک برای یک یا چند زیپ، بدون نوشتن فایل."""
    bundles = lab_bundles(lab)
    if len(bundles) == 1:
        status = bundle_status(bundles[0])
        keep = set(lab.get("keep", []))
        if keep:
            status["extra"] = [name for name in status["extra"] if name not in keep]
        return status

    # چند زیپ می‌توانند زیر یک پوشه باشند. برخلاف فراخوانی مستقل
    # bundle_status، فایل‌های زیپ دیگر را «اضافی» حساب نمی‌کنیم.
    expected: set[Path] = set()
    roots: list[Path] = []
    missing, differing, duplicates = [], [], []
    total_bytes = 0
    for bundle in bundles:
        zip_path, prefix, dest_root = bundle["zip"], bundle["prefix"], bundle["dest"]
        if dest_root not in roots:
            roots.append(dest_root)
        if not zip_path.exists():
            return {"zip": False, "files": 0, "bytes": 0,
                    "missing": [zip_path.name], "differing": [], "extra": [],
                    "duplicates": []}
        for info in bundle_entries(bundle):
            rel = info.filename[len(prefix):]
            dest = dest_root / rel
            if dest in expected:
                duplicates.append(f"{zip_path.name}:{rel}")
            expected.add(dest)
            total_bytes += info.file_size
            if not dest.exists():
                missing.append(f"{zip_path.name}:{rel}")
            elif (dest.stat().st_size != info.file_size
                  or zlib.crc32(dest.read_bytes()) != info.CRC):
                differing.append(f"{zip_path.name}:{rel}")

    extra: list[str] = []
    for root in roots:
        root_expected = {p for p in expected if p == root or root in p.parents}
        if root.is_dir():
            extra.extend(
                str(f.relative_to(root)) for f in root.rglob("*")
                if f.is_file() and f not in root_expected
            )
    keep = set(lab.get("keep", []))
    if keep:
        extra = [name for name in extra if name not in keep]
    return {"zip": True, "files": len(expected), "bytes": total_bytes,
            "missing": missing, "differing": differing, "extra": sorted(extra),
            "duplicates": duplicates}


def bundle_counts(manifest_path: Path) -> dict:
    if not manifest_path.exists():
        return {}
    try:
        return json.loads(manifest_path.read_text(encoding="utf-8")).get("counts") or {}
    except (json.JSONDecodeError, OSError):
        return {}


def pulmo_counts() -> dict:
    """شمارش‌های خودِ بسته (pulmolab/data/manifest.json) — منبع آمار کارت‌ها."""
    return bundle_counts(PULMO_MANIFEST)


def neurolab_counts(dest: Path) -> dict:
    """شمارش‌های واقعی NeuroLab از فایل‌های دادهٔ خودش.

    manifest این بسته (برخلاف PulmoLab) بخش counts ندارد، پس آمار از خود
    داده‌ها گرفته می‌شود تا هیچ عددی دستی و کهنه نشود.
    """
    d = dest / "data"

    def load(name):
        try:
            return json.loads((d / name).read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}

    img = load("neuroimaging.json")
    dz = load("diseases.json")
    eeg = load("eeg.json")
    loc = load("localization.json")
    cases = load("cases.json")
    stroke = load("stroke.json")
    exam = load("exam.json")
    counts = {
        "studies": len(img.get("studies") or []),
        "scansHard": sum(1 for x in (img.get("studies") or []) if x.get("hardCase")),
        "diseases": len(dz.get("diseases") or []),
        "diseaseCategories": len(dz.get("categories") or []),
        "cases": len(cases if isinstance(cases, list) else (cases.get("cases") or [])),
        "eegPatterns": len(eeg.get("patterns") or []),
        "neurophys": len(eeg.get("neurophys") or []),
        "localizationSyndromes": len(loc.get("syndromes") or []),
        "strokeEmergencies": len(stroke.get("emergencies") or []),
        "examDomains": len(exam.get("domains") or []),
    }
    return counts


def radiolab_counts(dest: Path) -> dict:
    """آمار RadioLab را از داده‌های خود بسته می‌خواند، نه از متن کارت."""
    d = dest / "data"

    def load(name, default):
        try:
            return json.loads((d / name).read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return default

    cases = load("cases-index.json", {})
    anatomy = load("anatomy.json", [])
    studies = load("studies.json", {})
    ultrasound = load("ultrasound_cases.json", {})
    attribution = load("ATTRIBUTION.json", {})
    courses = load("textbook_courses.json", [])
    ct_stacks = studies.get("ctLab", {}).get("stacks", [])
    ct_slices = sum(len(stack.get("slices") or []) for stack in ct_stacks)
    case_list = cases.get("shards") or []
    case_total = cases.get("total") or sum(shard.get("count", 0) for shard in case_list)
    ultrasound_cases = ultrasound.get("cases") or []
    return {
        "cases": case_total,
        "images": attribution.get("summary", {}).get("totalAvailableImages", 0),
        "anatomySystems": len(anatomy),
        "ctSlices": ct_slices,
        "stations": 7,
        "ultrasoundCases": ultrasound.get("totalCases") or len(ultrasound_cases),
        "lessons": sum(len(course.get("chapters") or []) for course in courses),
    }


def _js_array_entries(text: str, export_name: str) -> int:
    """شمارش مدخل‌های آرایهٔ `export const NAME = [` (fallback ایستا، بدون اجرای JS)."""
    i = text.find(f"export const {export_name}")
    if i < 0:
        return 0
    seg = text[i:]
    end = seg.find("\n];")
    if end > 0:
        seg = seg[:end]
    return len(re.findall(r"(?m)^[ \t]*\{\s*\n[ \t]*id:\s*'", seg))


def _cardiolab_sounds(dest: Path) -> int:
    """شمارش صداهای آزمایشگاه سمع (آرایهٔ SOUNDS صادر نمی‌شود؛ از روی خود فایل)."""
    try:
        text = (dest / "js" / "views" / "auscultation.js").read_text(encoding="utf-8")
    except OSError:
        return 0
    i = text.find("const SOUNDS = [")
    if i < 0:
        return 0
    seg = text[i:]
    end = seg.find("\n];")
    if end > 0:
        seg = seg[:end]
    return len(re.findall(r"(?m)^[ \t]*\{\s*\n[ \t]*id:\s*'", seg))


def cardiolab_counts(dest: Path) -> dict:
    """شمارش‌های واقعی CardioLab از ماژول‌های دادهٔ خودش.

    manifest این بسته (برخلاف PulmoLab) بخش counts ندارد و بانک کیس هم در زمان
    اجرا از الگوها ساخته می‌شود؛ پس شمارش دقیق با واردکردنِ همان ماژول‌ها انجام
    می‌شود (با node — همان ابزاری که تست‌های خود بسته با آن اجرا می‌شوند). اگر
    node در دسترس نباشد، شمارش ایستا از روی آرایه‌های دست‌نویس انجام می‌شود و
    `cases` فقط کیس‌های دست‌نویس (طلایی + اورژانسی) را می‌شمارد.
    """
    raw: dict = {}
    node = shutil.which("node")
    if node:
        script = (
            "import {pathToFileURL} from 'node:url';\n"
            "import {join} from 'node:path';\n"
            "const imp = (p) => import(pathToFileURL(join(process.cwd(), p)).href);\n"
            "const patterns = await imp('js/data/patterns.js');\n"
            "const casebank = await imp('js/data/casebank.js');\n"
            "const cases = await imp('js/data/cases.js');\n"
            "const emergencies = await imp('js/data/emergencies.js');\n"
            "const quiz = await imp('js/data/quiz.js');\n"
            "const drills = await imp('js/data/drills.js');\n"
            "const workup = await imp('js/data/workup.js');\n"
            "const studio = await imp('js/data/studio.js');\n"
            "console.log(JSON.stringify({"
            "patterns: patterns.PATTERNS.length,"
            "bankCases: casebank.CASE_BANK.length,"
            "cases: cases.CASES.length + emergencies.EMERGENCIES.length + casebank.CASE_BANK.length,"
            "emergencies: emergencies.EMERGENCIES.length,"
            "quizQuestions: quiz.QUIZ.length,"
            "drillQuestions: Object.values(drills.drillCounts()).reduce((a, b) => a + b, 0),"
            "workupCases: workup.WORKUPS.length,"
            "stations: studio.STATIONS.length}));\n"
        )
        try:
            out = subprocess.run([node, "--input-type=module", "-e", script],
                                 cwd=dest, capture_output=True, text=True, timeout=60)
            lines = [ln for ln in out.stdout.strip().splitlines() if ln.strip()]
            if out.returncode == 0 and lines:
                raw = json.loads(lines[-1])
        except (OSError, subprocess.SubprocessError, json.JSONDecodeError):
            raw = {}
    if not raw.get("patterns"):
        def load(rel: str) -> str:
            try:
                return (dest / rel).read_text(encoding="utf-8")
            except OSError:
                return ""

        golden = _js_array_entries(load("js/data/cases.js"), "CASES")
        emerg = _js_array_entries(load("js/data/emergencies.js"), "EMERGENCIES")
        raw = {
            "patterns": _js_array_entries(load("js/data/patterns.js"), "PATTERNS"),
            "cases": golden + emerg,
            "emergencies": emerg,
            "quizQuestions": _js_array_entries(load("js/data/quiz.js"), "QUIZ"),
            "workupCases": _js_array_entries(load("js/data/workup.js"), "WORKUPS"),
            "stations": _js_array_entries(load("js/data/studio.js"), "STATIONS"),
        }
    sounds = _cardiolab_sounds(dest)
    if sounds:
        raw["sounds"] = sounds
    order = ["patterns", "cases", "bankCases", "emergencies", "sounds",
             "quizQuestions", "drillQuestions", "workupCases", "stations"]
    return {k: int(raw[k]) for k in order if raw.get(k)}

# ── قالب صفحه ─────────────────────────────────────────────────────────────────
def shell(*, title: str, desc: str, h: int, c: int, a: int, body: str,
          nav_current: str, up: str = "", upn: str = "..", extra_css: str = "") -> str:
    # صفحه‌های این بخش یک پله زیر content/ هستند (labs/index.html و labs/cardiac/index.html)
    nav = [
        (f"{upn}/labs/index.html", "همهٔ آزمایشگاه‌ها", "all"),
        (f"{upn}/labs/cardiac/index.html", "آزمایشگاه قلب", "cardiac"),
        (f"{upn}/labs/pulmolab/index.html", "آزمایشگاه ریه", "pulmolab"),
        (f"{upn}/labs/neurolab/index.html", "آزمایشگاه نورولوژی", "neurolab"),
        (f"{upn}/labs/radiology/index.html", "آزمایشگاه رادیولوژی", "radiology"),
        (f"{upn}/sketches/index.html", "اسکچ‌نوت", "sk"),
        (f"{upn}/index.html", "درس‌نامه‌ها", "lib"),
    ]
    nav_html = "".join(
        f'<a href="{hp}"{" aria-current=page" if cur == nav_current else ""}>{lbl}</a>'
        for hp, lbl, cur in nav
    )
    return f"""<!DOCTYPE html>
<html lang="fa" dir="rtl" style="--h:{h};--c:{c};--a:{a}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{escape(title)}</title>
<meta name="description" content="{escape(desc)}">
<meta name="theme-color" content="#26324f">
<meta name="color-scheme" content="light">
<meta name="author" content="{AUTHOR}">
<meta name="creator" content="{AUTHOR}">
<meta property="article:author" content="{AUTHOR}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%232e3a5f'/%3E%3Cpath d='M5 17h4l2-5 3 10 3-7 2 2h8' fill='none' stroke='%23fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E">
<link rel="stylesheet" href="{upn}/assets/theme/medx-core.css?v=5">
<style>
.lb-top{{position:sticky;top:0;z-index:40;background:linear-gradient(135deg,hsl(var(--h) var(--c) 26%),hsl(var(--h) var(--c) 34%));color:#fff;box-shadow:0 6px 22px -12px rgba(15,23,42,.5)}}
.lb-top__in{{display:flex;align-items:center;gap:12px;min-height:60px;flex-wrap:wrap;padding-block:8px}}
.lb-brand{{display:flex;align-items:center;gap:9px;color:#fff;text-decoration:none;font-weight:800}}
.lb-brand:hover{{text-decoration:none;opacity:.92}}
.lb-brand small{{display:block;font-weight:500;font-size:.72rem;opacity:.78}}
.lb-nav{{display:flex;gap:4px;margin-inline-start:8px;flex-wrap:wrap}}
.lb-nav a{{color:#fff;text-decoration:none;font-size:.83rem;padding:6px 11px;border-radius:var(--r-full);background:rgba(255,255,255,.1)}}
.lb-nav a:hover,.lb-nav a[aria-current]{{background:rgba(255,255,255,.24);text-decoration:none}}
.lb-sp{{flex:1 1 auto}}
.lb-hero{{padding-block:26px 8px}}
.lb-hero .eyebrow{{display:inline-block;font-size:.76rem;font-weight:700;color:hsl(var(--h) var(--c) 38%);background:var(--b-100);border-radius:var(--r-full);padding:4px 12px}}
.lb-hero h1{{margin:10px 0 6px;font-size:clamp(1.6rem,3.6vw,2.2rem);line-height:1.35}}
.lb-hero p{{margin:0;color:var(--ink-3);max-width:72ch;font-size:.95rem}}
.lb-card{{display:flex;gap:18px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);
  padding:18px;box-shadow:var(--sh-1);text-decoration:none;color:inherit;transition:transform .18s,box-shadow .18s,border-color .18s;flex-wrap:wrap}}
.lb-card:hover{{transform:translateY(-3px);box-shadow:var(--sh-3);border-color:var(--b-300);text-decoration:none}}
.lb-card__art{{flex:0 0 132px;height:132px;border-radius:var(--r-md);display:grid;place-items:center;
  background:hsl(var(--h) var(--c) 95%);color:hsl(var(--h) var(--c) 34%)}}
.lb-card__body{{flex:1 1 320px;min-width:0}}
.lb-card__body h3{{margin:0 0 4px;font-size:1.02rem}}
.lb-card__body p{{margin:0 0 10px;color:var(--ink-3);font-size:.87rem;line-height:1.85}}
.lb-tags{{display:flex;gap:6px;flex-wrap:wrap}}
.lb-tag{{font-size:.72rem;padding:3px 9px;border-radius:var(--r-full);background:var(--surface-3);color:var(--ink-2);border:1px solid var(--line)}}
.lb-frame-wrap{{border:1px solid var(--line);border-radius:var(--r-lg);overflow:hidden;background:#0d1526;box-shadow:var(--sh-2)}}
.lb-frame{{display:block;width:100%;height:min(88vh,1000px);min-height:640px;border:0;background:#0d1526}}
.lb-note{{font-size:.82rem;color:var(--ink-3);margin:10px 0 0}}
.lb-grid{{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));padding-block:10px 30px}}
.lb-hl{{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-md);padding:14px 16px}}
.lb-hl b{{display:block;font-size:.92rem;margin-bottom:4px}}
.lb-hl span{{font-size:.83rem;color:var(--ink-3);line-height:1.85}}
.lb-scen{{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr))}}
.lb-scen__g{{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-md);padding:14px 16px}}
.lb-scen__g h4{{margin:0 0 8px;font-size:.9rem;color:hsl(var(--h) var(--c) 38%)}}
.lb-scen__g ul{{margin:0;padding:0;list-style:none}}
.lb-scen__g li{{font-size:.84rem;padding:4px 0;border-bottom:1px dashed var(--line-2);display:flex;gap:8px;align-items:baseline}}
.lb-scen__g li:last-child{{border:0}}
.lb-scen__g li b{{font-weight:700}}
.lb-scen__g li i{{font-style:normal;color:var(--ink-4);font-size:.76rem;margin-inline-start:auto;white-space:nowrap;direction:ltr}}
.lb-actions{{display:flex;gap:10px;flex-wrap:wrap;padding-block:14px 6px}}
.lb-sec-h{{display:flex;align-items:baseline;gap:10px;margin:26px 0 12px;flex-wrap:wrap}}
.lb-sec-h h2{{margin:0;font-size:1.12rem}}
.lb-sec-h span{{font-size:.8rem;color:var(--ink-4)}}
@media (max-width:640px){{
  .lb-frame{{min-height:520px;height:78vh}}
  .lb-card__art{{flex:0 0 84px;height:84px}}
}}
{extra_css}
</style>
</head>
<body>
<a class="skip-link" href="#main">رفتن به محتوا</a>
<header class="lb-top">
  <div class="wrap lb-top__in">
    <a class="lb-brand" href="{upn}/index.html">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6M10 3v5.2L5.4 17A3 3 0 0 0 8 21h8a3 3 0 0 0 2.6-4L14 8.2V3"/><path d="M7.6 14.6h8.8"/></svg>
      <span><b>آزمایشگاه تعاملی</b><small>شبیه‌سازهای بالینی کتابخانه</small></span>
    </a>
    <nav class="lb-nav" aria-label="ناوبری بخش آزمایشگاه">{nav_html}</nav>
    <span class="lb-sp"></span>
  </div>
</header>
<main id="main">
{body}
</main>
<footer class="mx-foot">
  <div class="wrap mx-foot__in">
    <span class="mx-foot__brand">آزمایشگاه تعاملی</span>
    <span class="mx-foot__author">نویسنده: <b>{AUTHOR}</b></span>
    <span>محتوای آموزشی است و جایگزین قضاوت بالینی نیست.</span>
    <a href="{upn}/index.html">خانهٔ کتابخانه</a>
  </div>
</footer>
</body>
</html>
"""


def build_index(labs: list[dict]) -> None:
    cards = []
    for lab in labs:
        tags = "".join(f'<span class="lb-tag">{escape(t)}</span>' for t in lab["tags"])
        # رنگ هویت همان ابزار روی آیکن کارت می‌نشیند (--h/--c فقط برای این المان)
        art_style = f' style="--h:{lab["h"]};--c:{lab["c"]};--a:{lab["a"]}"'
        cards.append(f"""    <a class="lb-card" href="{lab['cardHref']}">
      <span class="lb-card__art"{art_style} aria-hidden="true">
        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">{lab['art']}</svg>
      </span>
      <span class="lb-card__body">
        <h3>{escape(lab['name'])} <span style="font-weight:500;font-size:.8rem;color:var(--ink-4)">{escape(lab['nameEn'])}</span></h3>
        <p>{escape(lab['blurb'])}</p>
        <span class="lb-tags">{tags}</span>
      </span>
    </a>""")

    # یادداشت منابع/مجوز هر ابزار، یک‌جا زیر کارت‌ها (پیش‌تر فقط در صفحهٔ
    # میزبانِ ابزارهای تک‌فایلی می‌آمد و برای بسته‌های چندفایلی هرگز دیده نمی‌شد).
    note_parts = []
    for lab in labs:
        if lab.get("licenseNote"):
            inner = re.sub(r"^\s*<section[^>]*>|</section>\s*$", "", lab["licenseNote"].strip())
            note_parts.append(inner.strip())
    pwa_names = "، ".join(l["nameEn"] for l in labs if l.get("kind") == "pwa") or "بستهٔ چندفایلی"
    notes = ("\n".join(f'<section class="wrap" style="padding-bottom:28px">{n}</section>'
                        for n in note_parts))

    body = f"""
<section class="wrap lb-hero">
  <span class="eyebrow">بخش مستقل · جدا از درس‌نامه‌ها و اسکچ‌نوت‌ها</span>
  <h1>آزمایشگاه تعاملی</h1>
  <p>شبیه‌سازهای بالینی تعاملی که با درس‌نامه‌ها کار می‌کنند ولی مستقل از آن‌ها هستند.
     ابزارهای تک‌فایلی در صفحهٔ خودشان و در یک قاب ایزوله اجرا می‌شوند، پس سرعت و رفتارشان
     به کتابخانه کاری ندارد؛ ابزارهای چندفایلی ({pwa_names}) هر یک برنامهٔ کامل خودشان
     هستند — با manifest و service worker مستقل — و مستقیم در پنجرهٔ خودشان باز می‌شوند.
     برای دیدن راهنمای سناریوها و نکات آموزشی هر ابزار، صفحهٔ آن را باز کنید.</p>
</section>

<section class="wrap" style="padding-bottom:34px">
  <div style="display:grid;gap:18px">
{chr(10).join(cards)}
  </div>
</section>
{notes}
"""
    d = OUT
    d.mkdir(parents=True, exist_ok=True)
    (d / "index.html").write_text(shell(
        title="آزمایشگاه تعاملی — شبیه‌سازهای بالینی",
        desc=("شبیه‌سازها و آزمایشگاه‌های بالینی تعاملی کتابخانهٔ مدیکال: "
              + "؛ ".join(f"{l['name']} ({l['nameEn']})" for l in labs) + "."),
        h=258, c=46, a=200, body=body, nav_current="all", up="", upn="..",
    ), encoding="utf-8")


def build_lab_page(lab: dict, scenarios, groups) -> None:
    """صفحهٔ معرفی + قاب ایزولهٔ اجرا (فقط ابزارهای `wrapper`).

    ابزارهای `pwa` بستهٔ کامل خودشان هستند (manifest، service worker، لایهٔ
    نمایش) و صفحهٔ جدا نمی‌گیرند؛ کارت فهرست مستقیم به خود برنامه پیوند می‌خورد.
    """
    if lab.get("kind", "wrapper") != "wrapper":
        return
    entry = Path(lab["entry"]).name
    hl = "".join(
        f'<div class="lb-hl"><b>{escape(t)}</b><span>{escape(d)}</span></div>' for t, d in lab["highlights"]
    )
    grp_html = []
    for g in groups:
        rows = "".join(
            f'<li><b>{escape(i["fa"])}</b><i>{escape(i["name"])}</i></li>' for i in g["items"]
        )
        grp_html.append(
            f'<div class="lb-scen__g"><h4>{escape(g["fa"])} · {escape(g["en"])}</h4>'
            f'<ul>{rows}</ul></div>'
        )
    n_sc = sum(len(g["items"]) for g in groups)

    body = f"""
<section class="wrap lb-hero">
  <nav aria-label="مسیر" style="font-size:.8rem;color:var(--ink-3);margin-bottom:10px">
    <a href="../index.html">آزمایشگاه</a> › {escape(lab['name'])}
  </nav>
  <span class="eyebrow">شبیه‌ساز تعاملی · {fa(n_sc)} سناریوی بالینی</span>
  <h1>{escape(lab['name'])}</h1>
  <p>{escape(lab['blurb'])}</p>
  <div class="lb-actions">
    <a class="btn btn--brand" href="{entry}" target="_blank" rel="noopener">باز کردن در پنجرهٔ کامل ↗</a>
    <a class="btn btn--ghost" href="{entry}">اجرا در همین صفحه</a>
    <a class="btn btn--ghost" href="../index.html">بازگشت به آزمایشگاه</a>
  </div>
</section>

<section class="wrap">
  <div class="lb-frame-wrap">
    <iframe class="lb-frame" src="{entry}" title="{escape(lab['name'])} — شبیه‌ساز تعاملی"
            loading="lazy" allow="fullscreen" referrerpolicy="no-referrer"></iframe>
  </div>
  <p class="lb-note">اگر قاب بالا در دستگاه شما کند بود، «باز کردن در پنجرهٔ کامل» را بزنید.
     شبیه‌ساز به وب‌گل (WebGL) نیاز دارد؛ روی مرورگرهای قدیمی یا بدون شتاب سخت‌افزاری ممکن است کند اجرا شود.
     همهٔ محاسبات داخل خود شبیه‌ساز و روی دستگاه شما انجام می‌شود — هیچ داده‌ای جایی فرستاده نمی‌شود.</p>
</section>

<section class="wrap">
  <div class="lb-sec-h"><h2>چه چیزی داخل شبیه‌ساز هست</h2><span>{len(lab['highlights'])} قابلیت اصلی</span></div>
  <div class="lb-grid">{hl}</div>
</section>

<section class="wrap" style="padding-bottom:34px">
  <div class="lb-sec-h"><h2>سناریوهای بالینی</h2><span>{fa(n_sc)} سناریو در {fa(len(groups))} خانواده</span></div>
  <p class="lb-note" style="margin-bottom:12px">سناریو را از فهرست بالای شبیه‌ساز انتخاب کنید. هر سناریو
     ریتم، الکتروکاردیوگرام، همودینامیک، صداهای قلب و توضیح بالینی خودش را دارد.</p>
  <div class="lb-scen">{''.join(grp_html)}</div>
</section>

{lab.get("licenseNote", "")}
"""
    d = OUT / lab["key"]
    d.mkdir(parents=True, exist_ok=True)
    (d / "index.html").write_text(shell(
        title=f"{lab['name']} — آزمایشگاه تعاملی",
        desc=lab.get("pageDesc") or f"{lab['name']}: {n_sc} سناریوی بالینی و شبیه‌سازی تعاملی.",
        h=lab["h"], c=lab["c"], a=lab["a"], body=body, nav_current=lab["key"], up="", upn="../..",
    ), encoding="utf-8")


# ── پیوند بخش به صفحهٔ خانهٔ کتابخانه (idempotent) ────────────────────────────
# medx_build.py صفحهٔ خانه را از نو می‌سازد و فقط نوار «آزمون‌های چهارگزینه‌ای»
# را دارد؛ نوار اسکچ‌نوت را build_sketch_library.py برمی‌گرداند و نوار
# آزمایشگاه را همین‌جا. اگر نوار باشد به‌روز می‌شود، اگر نباشد درج می‌شود.
PORTAL_H2 = "<h2>آزمایشگاه تعاملی</h2>"
PORTAL_NAV = '<a href="labs/index.html">آزمایشگاه</a>'
PORTAL_BAND_OPEN = '<div class="qband">'
ICO_LABS = ('<svg class="uicon" width="20" height="20" viewBox="0 0 24 24" fill="none" '
            'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" '
            'stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6M10 3v5.2L5.4 17A3 3 0 0 0 8 21h8'
            'a3 3 0 0 0 2.6-4L14 8.2V3"/><path d="M7.6 14.6h8.8"/></svg>')


def portal_band(labs: list[dict]) -> str:
    """نوار «آزمایشگاه تعاملی» صفحهٔ خانه، با همان قالب نوارهای دیگر."""
    parts = "".join(
        f'<a class="qpart" href="labs/{l["cardHref"]}">{escape(l["portalLabel"])}'
        f'<b>{l["portalBadge"]}</b></a>'
        for l in labs
    )
    parts += (f'<a class="qpart" href="labs/index.html">همهٔ آزمایشگاه‌ها'
              f'<b>{fa(len(labs))}</b></a>')
    stats = " · ".join(l["portalStat"] for l in labs)
    # نوار خانه متن کوتاه می‌خواهد؛ blurb کاملِ کارت برای اینجا بیش از حد بلند
    # است. پس portalBlurb هر ابزار (یک بند کوتاه) به کار می‌رود و با افزودن ابزار
    # تازه خودکار به‌روز می‌شود.
    blurbs = [l.get("portalBlurb", "").strip() for l in labs if l.get("portalBlurb")]
    if len(blurbs) == 1:
        blurb = blurbs[0] + "."
    elif blurbs:
        cleaned = [re.sub(r"[.۔۔\s]+$", "", b) for b in blurbs]
        blurb = ("شبیه‌سازها و آزمایشگاه‌های بالینی مستقل از درس‌نامه‌ها: "
                 + "؛ و ".join(cleaned) + ".")
    else:
        blurb = "شبیه‌سازها و آزمایشگاه‌های بالینی مستقل از درس‌نامه‌ها."
    return f"""{PORTAL_BAND_OPEN}
      <div>
        <div class="qband__title"><span class="ico">{ICO_LABS}</span>{PORTAL_H2}</div>
        <p>{blurb}</p>
        <div class="qband__parts">{parts}</div>
      </div>
      <div class="qband__act">
        <a class="btn btn--brand" href="labs/index.html">ورود به آزمایشگاه‌ها</a>
        <span class="muted" style="font-size:.72rem;text-align:center">{fa(len(labs))} ابزار · {stats}</span>
      </div>
    </div>"""


def _portal_bands(text: str) -> list[tuple[int, int]]:
    """بازهٔ هر نوار qband (از `<div class="qband">` تا پیش از نوار بعدی)."""
    starts = [m.start() for m in re.finditer(re.escape(PORTAL_BAND_OPEN), text)]
    return list(zip(starts, starts[1:] + [len(text)]))


def patch_portal(labs: list[dict]) -> bool:
    """پیوند و نوار آزمایشگاه را در content/index.html می‌نشاند (تکرارپذیر)."""
    if not PORTAL_HOME.exists() or not labs:
        return False
    text = PORTAL_HOME.read_text(encoding="utf-8")
    orig = text

    # ۱) پیوند ناوبری: بعد از اسکچ‌نوت، وگرنه بعد از بانک سؤال
    if 'href="labs/index.html">آزمایشگاه<' not in text:
        for anchor in ('<a href="sketches/index.html">اسکچ‌نوت</a>',
                       '<a href="qbank/index.html">بانک سؤال</a>'):
            if anchor in text:
                text = text.replace(anchor, anchor + "\n      " + PORTAL_NAV, 1)
                break

    # ۲) نوار: به‌روزرسانی در جا، یا درج پیش از نوار بانک سؤال
    band = portal_band(labs)
    bands = _portal_bands(text)
    for st, en in bands:
        seg = text[st:en]
        if PORTAL_H2 in seg:
            text = text[:st] + band + seg[len(seg.rstrip()):] + text[en:]
            break
    else:
        if bands:
            # پس از نوار اسکچ‌نوت؛ وگرنه پیش از نخستین نوار
            at = None
            for st, en in bands:
                if "کتابخانهٔ اسکچ‌نوت</h2>" in text[st:en]:
                    at = st + len(text[st:en].rstrip())
            if at is None:
                text = text[:bands[0][0]] + band + "\n    " + text[bands[0][0]:]
            else:
                text = text[:at] + "\n    " + band + text[at:]

    if text != orig:
        PORTAL_HOME.write_text(text, encoding="utf-8")
        return True
    return False


def source_label(lab: dict) -> str:
    return lab.get("sourceLabel") or lab["src"].name


def lab_line(lab: dict) -> str:
    """یک سطر گزارش برای هر ابزار."""
    if lab.get("kind", "wrapper") == "pwa":
        c = lab.get("counts") or {}
        parts = []
        img = c.get('radiographs', c.get('studies', c.get('images', 0)))
        if img:
            parts.append(f"{fa(img)} تصویر")
        if c.get('patterns'):
            parts.append(f"{fa(c['patterns'])} الگوی ECG")
        sig = c.get('sounds', c.get('eegPatterns', 0))
        if sig:
            parts.append(f"{fa(sig)} سیگنال/صدا")
        if c.get('diseases'):
            parts.append(f"{fa(c['diseases'])} بیماری")
        if c.get('cases'):
            parts.append(f"{fa(c['cases'])} کیس")
        if c.get('ultrasoundCases'):
            parts.append(f"{fa(c['ultrasoundCases'])} سینه‌لوپ سونوگرافی")
        tail = (" · " + "، ".join(parts)) if parts else ""
        return (f"{lab['name']}: {fa(lab['files'])} فایل · "
                f"{lab['bytes'] / 1048576:.1f} مگابایت از {source_label(lab)}{tail}")
    return (f"{lab['name']}: {lab['n']} سناریو · "
            f"{lab['dest'].stat().st_size / 1048576:.1f} مگابایت از {lab['src'].name}")


def main() -> int:
    check = "--check" in sys.argv
    refresh = "--refresh-pulmolab" in sys.argv or "--refresh" in sys.argv
    labs = []
    problems = []
    for lab in LABS:
        src = lab["src"]
        kind = lab.get("kind", "wrapper")
        source_paths = ([bundle["zip"] for bundle in lab_bundles(lab)]
                        if kind == "pwa" else [src])
        missing_sources = [path for path in source_paths if not path.exists()]
        if missing_sources:
            problems.append("فایل منبع نیست: " + "، ".join(path.name for path in missing_sources))
            continue

        if kind == "pwa":
            bundles = lab_bundles(lab)
            if not check or refresh:
                for bundle in bundles:
                    extract_bundle(bundle, refresh)
            st = lab_status(lab)
            if st["missing"] or st["differing"]:
                problems.append(f"{lab['key']}: {len(st['missing'])} فایل جاافتاده و "
                                f"{len(st['differing'])} فایل ناهمسان با {source_label(lab)}")
            if st.get("duplicates"):
                problems.append(f"{lab['key']}: مسیر تکراری در زیپ‌های منبع: "
                                + "، ".join(st["duplicates"][:4]))
            counts = bundle_counts(lab.get("manifestPath", PULMO_MANIFEST))
            if not counts and lab["key"] == "neurolab":
                counts = neurolab_counts(lab.get("dest", NEURO_DEST))
            if not counts and lab["key"] == "cardiac":
                counts = cardiolab_counts(lab.get("dest", CARDIO_DEST))
            if not counts and lab["key"] == "radiology":
                counts = radiolab_counts(lab.get("dest", RADIO_DEST))
            if not counts:
                problems.append(f"{lab['key']}: manifest بسته خوانده نشد "
                                f"({lab.get('manifestPath', PULMO_MANIFEST).relative_to(ROOT)})")
            # زیپِ منبع نباید هرگز داخل بستهٔ منتشرشده بیفتد
            stray_zips = [x for x in st["extra"] if x.endswith(".zip")]
            if stray_zips:
                problems.append(f"{lab['key']}: زیپ منبع داخل بسته افتاده: "
                                + "، ".join(stray_zips))
            if st["extra"]:
                print(f"! {lab['key']}: {len(st['extra'])} فایل بیرون از زیپ در "
                      f"{lab.get('dest', PULMO_DEST).relative_to(ROOT)} (دست‌نخورده ماند): "
                      + "، ".join(st["extra"][:4]))
            labs.append({**lab, "n": None, "groups": [], "counts": counts,
                         "files": st["files"], "bytes": st["bytes"]})
            continue

        scenarios, groups = read_scenarios(src)
        if len(scenarios) < 2 or not groups:
            problems.append(f"فهرست سناریوها خوانده نشد: {src.name}")
        dest = OUT / lab["key"] / "simulator.html"
        labs.append({**lab, "tags": [f"{fa(len(scenarios))} سناریو", "مدل سه‌بعدی",
                                     "ECG ۱۲ لید", "همودینامیک", "خودبسنده"],
                     "n": len(scenarios), "dest": dest, "groups": groups})
    if problems:
        print("\n".join("✗ " + p for p in problems))
        return 1

    portal_synced = (PORTAL_HOME.exists()
                     and portal_band(labs) in PORTAL_HOME.read_text(encoding="utf-8"))
    if check:
        for lab in labs:
            print("✓ " + lab_line(lab))
        print(("✓" if portal_synced else "!") + " نوار آزمایشگاه در صفحهٔ خانهٔ کتابخانه: "
              + ("همگام است" if portal_synced else "به‌روزرسانی می‌خواهد"))
        return 0

    # خودِ ابزارها: کپی دست‌نخورده (هیچ ویرایشی روی محتوای شما انجام نمی‌شود)
    # فقط ابزارهای wrapper یک فایل مقصد دارند؛ برای pwa مقصد یک *پوشه* است و
    # منبعش زیپ — کپی‌کردن زیپ روی پوشه، خود زیپ را داخل بسته می‌ریزد (باگ).
    for lab in labs:
        if lab.get("kind", "wrapper") != "wrapper" or not lab.get("dest"):
            continue
        lab["dest"].parent.mkdir(parents=True, exist_ok=True)
        if (not lab["dest"].exists()
                or lab["dest"].stat().st_size != lab["src"].stat().st_size):
            shutil.copy2(lab["src"], lab["dest"])

    build_index(labs)
    for lab in labs:
        build_lab_page(lab, None, lab.get("groups") or [])

    rep = {"built": "content/labs", "labs": []}
    for l in labs:
        row = {
            "key": l["key"], "name": l["name"], "nameEn": l["nameEn"],
            "type": "modular-pwa" if l.get("kind") == "pwa" else "self-contained-html",
            "theme": {"h": l["h"], "c": l["c"], "a": l["a"]},
            "entry": l["cardHref"], "app": l["entry"], "source": source_label(l),
        }
        if l.get("bundles"):
            row["sources"] = [bundle["zip"].name for bundle in l["bundles"]]
        if l.get("kind") == "pwa":
            row.update({
                "manifest": str(l.get("manifestPath", PULMO_MANIFEST).relative_to(OUT)),
                "files": l["files"], "bytes": l["bytes"], "counts": l["counts"],
            })
        else:
            row.update({"scenarios": l["n"], "bytes": l["dest"].stat().st_size})
        rep["labs"].append(row)
    (OUT / "labs-manifest.json").write_text(
        json.dumps(rep, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    if patch_portal(labs):
        print("✓ نوار و پیوند آزمایشگاه در content/index.html به‌روز شد")
    else:
        print("= نوار آزمایشگاه در صفحهٔ خانه تغییری نکرد")

    lib = ROOT / "docs" / "lib"
    if lib.is_dir():
        dst = lib / "labs"
        if dst.exists():
            shutil.rmtree(dst)
        shutil.copytree(OUT, dst)
        # صفحهٔ خانهٔ کتابخانه آینه شود (لینک و نوار آزمایشگاه)
        home = CONTENT / "index.html"
        if home.exists() and (lib / "index.html").parent.is_dir():
            shutil.copy2(home, lib / "index.html")
        print("✓ docs/lib/labs و صفحهٔ خانه هم‌گام شد")

    for l in labs:
        print("✓ " + lab_line(l))
    print("✓ صفحه‌ها: " + "، ".join(f"content/labs/{l['cardHref']}" for l in labs)
          + " و content/labs/index.html")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
