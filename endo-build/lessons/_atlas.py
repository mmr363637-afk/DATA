# -*- coding: utf-8 -*-
"""دادهٔ اطلس تصویری درسنامه‌های غدد — یک رکورد برای هر تصویر

هر رکورد می‌گوید تصویر چه چیزی را نشان می‌دهد (یافته)، به کدام مفهوم درس
پیوند می‌خورد و چه نکتهٔ بالینی‌ای از آن برمی‌آید. متن‌ها بر پایهٔ همان
پاراگراف‌های درسنامه نوشته شده‌اند تا تصویر و متن در گفتن یک حرف هم‌راستا
باشند. اندازه‌های w/h/tw/th از همان فایل‌های ذخیره‌شده خوانده شده‌اند.

اعتبارنامه (پدیدآور، مجوز، نشانی منبع) از atlas-credits.json می‌آید که
build/fetch_atlas.py از API ویکی‌انبار ساخته است.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path('/home/user')
IMGDIR = ROOT / 'content' / 'assets' / 'img' / 'endo' / 'atlas'
CREDITS = json.loads((IMGDIR / 'atlas-credits.json').read_text(encoding='utf-8'))

try:
    from PIL import Image
except Exception:  # pragma: no cover
    Image = None

_TEXT = {
 'thyroid-follicles': dict(
    alt='بافت‌شناسی فولیکول‌های تیروئید: حفره‌های پرشده از کلوئید با اپیتلیوم مکعبی',
    finding='فولیکول‌ها واحد ساختاری-عملکردی غده‌اند: یک لایه سلول اپیتلیال گرداگرد حفرهٔ کلوئید؛ کلوئید همان ذخیرهٔ خارج‌سلولی تیروگلوبولین است.',
    link='جمع‌شدن کلوئید و ارتفاع اپیتلیوم نشانهٔ فعالیت غده است؛ در هیپرتیروئیدیسم اپیتلیوم بلند و حفره کم‌کلوئید و در کم‌کاری اپیتلیوم پهن و حفره پر است.',
    pearl='تیروگلوبولین تنها پروتئین ذخیره‌سازی هورمون در بدن است؛ همین ذخیرهٔ خارج‌سلولی، ید را برای هفته‌ها در دسترس نگه می‌دارد.',
    artist='Uwe Gille', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3AThyroid-histology.jpg'),
 'thyroid-colloid-goiter': dict(
    alt='نمونهٔ میکروسکوپی گواتر کلوئیدی: فولیکول‌های بسیار بزرگ و پرکلوئید',
    finding='فولیکول‌ها به‌شکل چشمگیر بزرگ و از کلوئید پر شده‌اند؛ اپیتلیوم مسطح و غیرفعال است.',
    link='تصویر کلاسیک گواتر کلوئیدی (گواتر آندمیک وابسته به کمبود ید): بزرگ‌شدن غده با تولید کم یا طبیعی هورمون.',
    pearl='در کمبود مزمن ید، TSH بالا برای جبران، سبب هیپرپلازی و بزرگ‌شدن غده می‌شود؛ گواتر می‌تواند از نرم به سفت و ندولار تغییر کند.',
    artist='علاء', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3AColloid_goiter_slide.jpg'),
 'goiter-clinical': dict(
    alt='عکس تاریخی زنی با گواتر بزرگ گردنی، نروژ اوایل قرن بیستم',
    finding='بزرگ‌شدن منتشر و پیشروندهٔ غدهٔ تیروئید در ناحیهٔ پیش‌گردنی که در معاینه هم قابل دیدن و هم لمس است.',
    link='نمونهٔ بالینی گواتر ناشی از کمبود ید؛ همین الگوی ندولار در ارزیابی گرهٔ تیروئید و سرطان تیروئید دوباره دیده می‌شود.',
    pearl='اندازهٔ گواتر با عملکرد غده موازی نیست: گواتر یوتیروئید می‌تواند پرفشار و انسدادی شود و گواتر سمی با گره‌های فعال همراه باشد.',
    artist='Martin Finborud', license='Public domain', licenseUrl='',
    page='https://commons.wikimedia.org/wiki/File%3AKone_med_stor_struma.jpg'),
 'hashimoto-histology': dict(
    alt='بافت‌شناسی تیروئیدیت هاشیموتو: نفوذ گستردهٔ لنفوسیت‌ها و فولیکول‌های لنفوئیدی',
    finding='نفوذ لنفوسیتی دسته‌جمعی و مراکز ژرمینال درون غده، با تخریب فولیکول‌ها و بقایای سلول‌های هرتل.',
    link='بستر پاتولوژیک کم‌کاری خودایمن تیروئید: تخریب ایمنی‌واسطهٔ فولیکول‌ها + آنتی‌بادی ضد TPO و ضد تیروگلوبولین.',
    pearl='هاشیموتو می‌تواند در فاز اول با «هاشیتوکسیکوز» گذرا تیروتوکسیک باشد؛ سپس به کم‌کاری پایدار برسد — تصویر بافت‌شناسی توضیح می‌دهد چرا عملکرد در طول زمان تغییر می‌کند.',
    artist='Librepath', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3AHashimoto_thyroiditis_--_low_mag.jpg'),
 'subacute-thyroiditis': dict(
    alt='بافت‌شناسی تیروئیدیت تحت‌حاد: گرانولوم با سلول‌های ژانت چند‌هسته‌ای',
    finding='ارتشاح التهابی گرانولوماتوزی با سلول‌های ژانت اطراف بقایای کلوئید.',
    link='تیروئیدیت دو کروین (تحت‌حاد): درد گردن، تب، ESR بالا و فاز تیروتوکسیک ناشی از نشت هورمون با برداشت ید پایین.',
    pearl='در این تیروئیدیت‌ها داروی ضدتیروئید ندهید؛ هورمون از غدهٔ آسیب‌دیده نشت می‌کند و سنتز تازه دلیل مشکل نیست. درمان نشانه‌ای با NSAID/استروئید و بتابلاکر است.',
    artist='Nephron', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3ASubacute_thyroiditis_-_intermed_mag.jpg'),
 'papillary-fna': dict(
    alt='اسمیر آسپیراسیون با سوزن باریک از کارسینوم پاپیلار تیروئید (رنگ‌آمیزی پاپ)',
    finding='توده‌های سلولی با هستهٔ بزرگ، نامنظم و شفاف (Orphan Annie) و اجسام پس‌زامی در پس‌زمینهٔ کلوئیدی.',
    link='FNA و سیستم Bethesda ستون تصمیم‌گیری گرهٔ تیروئید است؛ این اسمیر در دستهٔ تشخیصی-بدخیمی قرار می‌گیرد.',
    pearl='FNA هنوز کم‌هزینه‌ترین گام تعیین‌کنندهٔ جراحی است؛ یافتهٔ بدخیمی آشکار، تیروئیدکتومی را بدون نیاز به آزمون مولکولی مسجل می‌کند.',
    artist='Ed Uthman', license='CC BY 2.0', licenseUrl='https://creativecommons.org/licenses/by/2.0/',
    page='https://commons.wikimedia.org/wiki/File%3APapillary_Thyroid_Carcinoma%2C_FNA%2C_Pap_stain_%2810190009594%29.jpg'),
 'thyroid-scintigraphy': dict(
    alt='پنج تصویر برداشت ید تیروئید: نرمال، گریوز، گرهٔ سرد، گواتر مولتی‌ندولار و تیروئیدیت',
    finding='الگوی برداشت از یکنواخت طبیعی تا منتشرِ پرفعالیت (گریوز)، تا گرهٔ گرم/سرد و برداشت پایین در تیروئیدیت متغیر است.',
    link='«کلید افتراق» تیروتوکسیکوز: برداشت بالا و یکنواخت (گریوز)، کانونی (گرهٔ توکسیک)، و پایین (تیروئیدیت یا هورمون برون‌زا).',
    pearl='گرید بررسی: اسکن تیروئید پیش از تجویز ید رادیواکتیو در تیروتوکسیکوز، هم تشخیص را قطعی می‌کند و هم دوز را هدایت می‌کند.',
    artist='Petros Perros', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3AThyroid_scintigraphy.jpg'),
 'thyroid-ultrasound': dict(
    alt='سونوگرافی تیروئید: گرهٔ هیپواکو با نشانگر اندازه‌گیری، همراه با غدهٔ ناهمگون',
    finding='گرهٔ جامد با اکوی پایین در لوب تیروئید؛ اندازه و اجزای آن با کالیپر و در دو نمای عرضی/طولی اندازه‌گیری شده است.',
    link='مبنای TI-RADS: ترکیب اکوژنیسیتی، حاشیه، شکل، کانون‌های اکوی روشن و اندازه به دستهٔ خطر و آستانهٔ FNA می‌رسد.',
    pearl='سونوگرافی هیچ‌گاه سرطان را «رد» نمی‌کند؛ گره‌های بسیار کم‌خطر را می‌توان پایش کرد، اما هر گرهٔ مشکوک به FNA نیاز دارد.',
    artist='Nephron', license='CC BY-SA 4.0', licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3APapillaeres_Schilddruesenkarzinom_mit_Organueberschreitung_38W_-_US_-_001.jpg'),
 'thyroid-follicle-model': dict(
    alt='مدل شماتیک فولیکول تیروئید: سلول‌های فولیکولی، کلوئید و سلول C',
    finding='نمودار ساختمان فولیکول: اپیتلیوم تک‌لایه، حفرهٔ کلوئیدی و سلول‌های پارافولیکولار (C) در غشای پایه.',
    link='پایهٔ فیزیولوژی سنتز هورمون: تیروگلوبولین در حفره یددار می‌شود و سلول C کلسی‌تونین می‌سازد.',
    pearl='جدا بودن نیچ سلول C توضیح می‌دهد چرا کارسینوم مدولاری تیروئید (منشأ سلول C) رفتار و پیگیری متفاوت از سرطان‌های فولیکولی دارد.',
    artist='Calebiro D و همکاران', license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AThe_thyroid_follicle_model.png'),
 'hyperthyroid-face': dict(
    alt='عکس تاریخی بیمار با تیروتوکسیکوز و اگزوفتالمی؛ چهرهٔ هیپرپاروتیروئیدی',
    finding='پروپتوز و عقب‌کشیدن پلک بالا با نگاه خیره در عکسی از بیمار مبتلا به پرکاری تیروئید.',
    link='تظاهر کلاسیک گریوز؛ پروپتوز نه از پرکاری هورمون بلکه از فرایند خودایمن اوربیتال (IGF-1R/TSHR) می‌آید.',
    pearl='افتالموپاتی می‌تواند مستقل از سطح هورمون پیشرفت کند؛ سیگار کشیدن، قوی‌ترین عامل خطر قابل‌تغییر است.',
    artist='William Seaman Bainbridge', license='Public domain', licenseUrl='',
    page='https://commons.wikimedia.org/wiki/File%3AHyperthyroidism_2.jpg'),
 'graves-orbitopathy': dict(
    alt='نمودار پاتوژنز گریوز و افتالموپاتی گریوز: فعال‌سازی لنفوسیت T و فیبروبلاست‌های اوربیتال',
    finding='شبیه‌سازی مسیر ایمنی: آنتی‌بادی‌های محرک گیرندهٔ TSH، فعال‌سازی لنفوسیت T درون اوربیت و تولید گلیکوزآمینوگلیکان/کلاژن در فیبروبلاست.',
    link='توضیح می‌دهد چرا TRAb هم تیروتوکسیکوز می‌سازد و هم بیماری چشمی؛ هدف‌های درمانی جدید (تپروتوموماب، ایمونوگلوبولین وریدی) از همین شکل برمی‌آیند.',
    pearl='در افتالموپاتی فعال، ید رادیواکتیو به‌تنهایی می‌تواند بیماری چشمی را بدتر کند؛ پروتکل‌های همراه با گلوکوکورتیکوئید این خطر را مدیریت می‌کنند.',
    artist='He Q و همکاران', license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AFphar-13-862831-g001.jpg'),
 'islet-cells': dict(
    alt='نمودار انواع سلول‌های جزیرهٔ لانگرهانس: بتا، آلفا، دلتا، PP و اپسیلون',
    finding='توزیع سلول‌های جزیره با هورمون‌هایشان: بتا (انسولین)، آلفا (گلوکاگون)، دلتا (سوماتواستاتین) و PP (پلی‌پپتید پانکراس).',
    link='پایهٔ فیزیولوژی: از دست رفتن سلول بتا در نوع ۱ و کاهش عملکرد/تودهٔ بتا در نوع ۲.',
    pearl='مهار گلوکاگون (آلفا) در دیابت پراهمیت است؛ آمیگلین و اینکرتین‌ها چهرهٔ جدید درمانی همین جزیره را نشان می‌دهند.',
    artist='Carroll J و همکاران', license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AA_schematic_representation_of_various_cell_types_within_the_pancreatic_islet.png'),
 'human-islet-if': dict(
    alt='ایمونوفلورسانس جزیرهٔ پانکراس انسان: بتا (سبز) و دلتا (سفید) در هسته‌های آبی',
    finding='سلول‌های بتای انسولین‌مثبت (سبز) در مرکز جزیره، همراه با سلول‌های دلتا و هسته‌های DAPI.',
    link='شاهد بافتی تولید انسولین در انسان سالم؛ مرجع برای فهم تخریب بتا در دیابت نوع ۱.',
    pearl='در نوع ۱، نفوذ لنفوسیت‌های T به جزیره (اینسولیت) پیش از ظهور هایپرگلیسمی رخ می‌دهد؛ تشخیص زودهنگام با اتوآنتی‌بادی همین مرحلهٔ پیش‌بالینی را می‌گیرد.',
    artist='Scienceporium', license='CC0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',
    page='https://commons.wikimedia.org/wiki/File%3AHuman_Pancreatic_Islet.tif'),
 'insulin-resistance': dict(
    alt='نمودار مکانیسم مقاومت به انسولین در بافت چربی و کبد',
    finding='مسیرهای سیگنالینگ انسولین و نقاط نقص آن در چاقی: واسطه‌های التهابی، لیپوتوکسیسیتی و اختلال IRS-1/PI3K.',
    link='پاتوژنز نوع ۲ و سندروم متابولیک: مقاومت بافتی ← هیپرانسولینمی جبرانی ← فرسایش بتا.',
    pearl='کاهش ۵–۱۰٪ وزن بدن حساسیت به انسولین را پیش از هر دارویی بهبود می‌دهد؛ در این نمودار نقطهٔ مداخله دقیقاً همین سیگنالینگ است.',
    artist='Cai Y و همکاران', license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AInsulin_resistance.webp'),
 'diabetic-retinopathy': dict(
    alt='فوندوسکوپی رتینوپاتی دیابتی: خونریزی‌های نقطه‌ای، ماکروآنوریسم و اگزودای سخت',
    finding='خونریزی‌های دور‌نقطه‌ای، نقاط قرمز کوچک (ماکروآنوریسم) و رسوبات زرد اگزودای سخت در قطب خلفی.',
    link='رتینوپاتی غیرپرولیفراتیو؛ نشانهٔ آسیب میکروواسکولار مشترک با نفروپاتی و نوروپاتی.',
    pearl='غربالگری سالانهٔ فوندوس از لحظهٔ تشخیص نوع ۲ (و ۵ سال پس از تشخیص نوع ۱) آغاز می‌شود؛ درمان با کنترل قند و لیزر/آنتی‌VEGF در مراحل پیشرفته.',
    artist='Hao S و همکاران', license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AFundus_-_diabetic_retinopathy.png'),
 'diabetic-foot': dict(
    alt='زخم پای دیابتی پس از درمان جراحی: زخم کف پا با بافت گرانولاسیون',
    finding='زخم کف پا در محل فشار با بستر گرانولاسیون و اسکار درمانی؛ نمای پس از دبریدمان و پیوند.',
    link='پای دیابتی: نوروپاتی محیطی + ایسکمی + عفونت؛ غربالگری پا و مراقبت زخم.',
    pearl='بیشتر زخم‌های پای دیابتی در نقاط پرتنش کف پا ایجاد می‌شوند؛ آموزش پوشش مناسب و معاینهٔ روزانهٔ پا بخشی از درمان، نه اضافه بر آن است.',
    artist='Intermedichbo', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3ADiabetic_foot_syndrome.JPG'),
 'diabetic-glomerulosclerosis': dict(
    alt='بافت‌شناسی نفروپاتی دیابتی: گلومرول با گره‌های کیمل‌اشتایل-ویلسون',
    finding='اتساع مزانژیال به‌شکل ندولار و ضخیم‌شدن غشای پایه در گلومرول (نمای H&E).',
    link='نودولار گلومرولواسکلروزیس دیابتی؛ همبستهٔ پروتئینوری پیشرونده و کاهش GFR.',
    pearl='اولین نشانهٔ بالینی، میکروآلبومینوری است؛ مهار سیستم رنین-آنژیوتانسین و مهار SGLT2 پیشرفت را کند می‌کند.',
    artist='KGH', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3ADiabetic_glomerulosclerosis_%281%29_HE.jpg'),
 'atherosclerosis-plaque': dict(
    alt='بافت‌شناسی پلاک آترواسکلروتیک: هستهٔ نکروتیک و کلاهک فیبری در شریان',
    finding='مقطع شریان با هستهٔ لیپیدی نکروتیک، سلول‌های فومی و کلاهک فیبری نازک یا ضخیم.',
    link='پایهٔ کلان‌عروقی دیس‌لیپیدمی و دیابت؛ خطر پارگی کلاهک نازک بیشتر است.',
    pearl='LDL-C علّت علیتی است: هر ۱ mmol/L کاهش، خطر حوادث قلبی-عروقی را حدود ۲۲٪ می‌کاهد؛ رژیم و استاتین از همین پلاک اثر می‌گیرند.',
    artist='OpenStax College', license='CC BY 3.0', licenseUrl='https://creativecommons.org/licenses/by/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3A2113ab_Atherosclerosis.jpg'),
 'xanthoma-hand': dict(
    alt='زانتوم‌های متعدد دست در بیمار ۱۸ ساله (گزارش مورد)',
    finding='پاپول‌های زرد‌رنگ روی تاندون‌ها و پوست دست، بارز در مفاصل.',
    link='زانتومای تاندونی و پوستی، نشانهٔ خارج‌پوستی هیپرلیپیدمی شدید (خانوادگی یا ثانویه).',
    pearl='زانتومای تاندونی در هایپرکلسترولمی خانوادگی (FH) هتروزیگوت شایع است و باید غربالگری خانواده را راه بیندازد؛ در FH، درمان زودهنگام استاتین از پانکراس و کرونر محافظت می‌کند.',
    artist='Kumar AA و همکاران', license='CC BY 2.0', licenseUrl='https://creativecommons.org/licenses/by/2.0/',
    page='https://commons.wikimedia.org/wiki/File%3AMultiple_hand_xanthomas_18_yo_case_report.jpg'),
 'dyslipidemia-art': dict(
    alt='اثر هنری مولکول‌های کلسترول بداخل رگ خونی',
    finding='نمایش مولکول‌های LDL درون مجرا و دیوارهٔ شریان.',
    link='آموزش بیمار: تفاوت LDL و HDL و نقش رسوب در دیواره؛ پل به مبحث آترواسکلروز.',
    pearl='در توضیح به بیمار، به‌جای عدد خالص، «LDL پایین‌تر = پلاک کمتر» را با همین تصویر منتقل کنید.',
    artist='TLECOATL ZYANYA', license='CC BY-SA 4.0', licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3ADislipidemias1.jpg'),
 'atherogenic-dyslipidemia': dict(
    alt='نمودار دیس‌لیپیدمی آتروژنیک دیابت: سندرم لیپیدی آتروژنیک با LDL کوچک و متراکم',
    finding='شبکهٔ سه‌گانهٔ دیس‌لیپیدمی: TG بالا، HDL پایین و LDL کوچک و متراکم.',
    link='الگوی لیپیدی سندروم متابولیک/دیابت نوع ۲؛ خطر آتروژنیک بالا حتی با LDL «نزدیک به هدف».',
    pearl='در این الگو، غیرHDL-C و ApoB هدف دقیق‌تری از LDL-C است؛ ترکیب استاتین + کنترل TG لازم است.',
    artist='Almoisten', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3AAtherogenic_Dyslipidemia._The_lipid_profile_which_is_typical_for_patients_with_type_2_diabetes_and_the_metabolic_syndrome.jpg'),
 'hypoglycemia-3d': dict(
    alt='تصویر سه‌بعدی هیپوگلیسمی در برابر قند خون طبیعی',
    finding='مقایسهٔ دو نمای رگ خونی در قند پایین و قند طبیعی.',
    link='آستانه‌های نوروژنیک/نوروگلیکوپنیک هیپوگلیسمی و مثلث ویپل.',
    pearl='هیپوگلیسمی در دیابت نوع ۱ شایع‌تر است؛ آموزش «قانون ۱۵–۱۵» و در دسترس بودن گلوکاگون از بستری پیشگیری می‌کند.',
    artist='Scientific Animations', license='CC BY-SA 4.0', licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AHypoglycemia.jpg'),
 'glucose-test': dict(
    alt='اندازه‌گیری قند خون با گلوکومتر از نوک انگشت',
    finding='نمای واقعی پایش خانگی قند با گلوکومتر و نوار تست.',
    link='آستانه‌های تشخیص دیابت (FPG، OGTT، HbA1c) و خودپایشی.',
    pearl='گلوکومتر خانگی برای تشخیص کافی نیست؛ برای تشخیص، نمونهٔ آزمایشگاهی و معیارهای استاندارد لازم است.',
    artist='Erik1980', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3AGlucose_test.JPG'),
 'hypoglycemia-monitor': dict(
    alt='گلوکومتر و دستگاه سوراخ‌کنندهٔ انگشت',
    finding='دستگاه پایش قند خون و سرنگ/لنست همراه.',
    link='ابزار روزمرهٔ پایش و رفتار درمانی در دیابت؛ آموزش بیمار.',
    pearl='سطح HbA1c و پایش روزانه مکمل هم‌اند، نه جایگزین؛ الگوی قند پایین شبانه با ادامهٔ روند صبحگاهی، نشانهٔ Somogyi است.',
    artist='formulatehealth', license='CC BY 2.0', licenseUrl='https://creativecommons.org/licenses/by/2.0/',
    page='https://commons.wikimedia.org/wiki/File%3A%2820250417%29_Blood_glucose_meter_05.jpg'),
 'insulin-pen': dict(
    alt='قلم انسولین برچسب‌دار: درجه‌بندی واحد و شمارهٔ دوز',
    finding='قلم انسولین با برچسب‌های آموزشی برای تنظیم دوز.',
    link='درمان انسولین در دیابت نوع ۱ و پیشرفتهٔ نوع ۲؛ دقت در تیتراسیون.',
    pearl='قلم‌های انسولین تا ۳۰ روز پس از شروع در دمای اتاق پایدارند؛ تغییر مکان تزریق مانع لیپودیس‌تروفی می‌شود.',
    artist='Wesalius', license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AInsulin_pen_%28labeled%29.jpg'),
 'insulin-pen-2': dict(
    alt='دو قلم انسولین پیش‌پر و سرنگ: نمای نزدیک',
    finding='نمای واقعی دو نوع قلم انسولین و سرنگ.',
    link='انتخاب روش تزریق و آموزش بیمار.',
    pearl='شمارش واحدها و تطبیق با نوار تست، بخشی از «آموزش خودمدیریتی» است؛ اشتباه دوز، شایع‌ترین خطای درمانی در بیمار بستری.',
    artist='PerPlex', license='Public domain', licenseUrl='',
    page='https://commons.wikimedia.org/wiki/File%3AInsulin_pen_2.JPG'),
 'glp1-signaling': dict(
    alt='نمودار سیگنالینگ GLP-1 در بدن: روده، پانکراس و مغز',
    finding='مسیرهای اثر GLP-1 بر ترشح انسولین، مهار گلوکاگون، تأخیر تخلیهٔ معده و سیری.',
    link='مبنای داروهای آگونیست GLP-1 و مهارکننده‌های SGLT2 در درمان چاقی/دیابت.',
    pearl='مهار SGLT2 و آگونیست GLP-1 به‌طور مستقل از وزن در کاهش حوادث قلبی-عروقی سهیم‌اند؛ اثر وزن، تنها یکی از مکانیسم‌هاست.',
    artist='Myluckynumber7', license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AGLP-1_Signaling_in_the_Body.jpg'),
 'obesity-anthropometry': dict(
    alt='نمودار شاخص تودهٔ بدنی (BMI) با رده‌بندی وزنی',
    finding='نمودار مرجع BMI با قاب نمای شاخص تودهٔ بدنی و رنگ رده‌ها.',
    link='طبقه‌بندی چاقی و آستانه‌های مداخله؛ محدودیت BMI در ورزشکاران و سالمندان.',
    pearl='BMI تشخیص چاقی نیست: توزیع چربی (دور کمر)، بیماری‌های همراه و ترکیب بدن تصمیم درمان را تعیین می‌کند.',
    artist='DrV-Amar', license='CC BY-SA 4.0', licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3ABody_Mass_Index.jpg'),
 'obesity-medication': dict(
    alt='داروهای چاقی: جعبهٔ اورلیستات (Xenical) و قرص‌های ریبون',
    finding='بسته‌بندی تجاری اورلیستات و اسلیم‌فست قدیمی.',
    link='دارودرمانی چاقی؛ جایگاه اورلیستات در مقابل آگونیست‌های GLP-1.',
    pearl='اورلیستات چربی مصرفی را مهار می‌کند و با ویتامین‌های محلول در چربی تداخل دارد؛ در مقالهٔ امروز، از داروهای خط اول چاقی نیست.',
    artist='James Heilman', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3AObesity_Med2008.JPG'),
 'pituitary-macroadenoma-mri': dict(
    alt='MRI ماکروآدنوم هیپوفیز در آکرومگالی: تودهٔ بزرگ سلا با گسترش فوق‌سلا',
    finding='تودهٔ هیپوفیزی بزرگ‌تر از ۱ سانتی‌متر با جابه‌جایی کیاسم بینایی.',
    link='آکرومگالی: تشخیص بیوشیمیایی (IGF-1، OGTT) و عمل جراحی ترانس‌اسفنوئیدال.',
    pearl='در هر ماکروآدنوم، ارزیابی میدان بینایی و سندرم توده‌ای لازم است؛ هیپرپرولاکتینمی ناشی از «اثر ساقه» می‌تواند گمراه‌کننده باشد.',
    artist='Philippe Chanson، Sylvie Salenave', license='CC BY 2.0', licenseUrl='https://creativecommons.org/licenses/by/2.0/',
    page='https://commons.wikimedia.org/wiki/File%3AAcromegaly_pituitary_macroadenoma.JPEG'),
 'prolactinoma-mri': dict(
    alt='MRI سلا در پرولاکتینوما: میکروآدنوم هیپوفیز',
    finding='آدنوم کوچک هیپوفیز با تغییر سیگنال در تصویر ساژیتال.',
    link='پرولاکتینوما: تشخیص با پرولاکتین بالا و درمان با آگونیست‌های دوپامین.',
    pearl='پرولاکتین بالای ۲۰۰ ng/mL تقریباً همیشه آدنوم است؛ سطح ۱۰۰–۲۰۰ ممکن است اثر ساقه باشد. آگونیست دوپامین، درمان خط اول است، حتی در ماکروآدنوم.',
    artist='S Bhimji', license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AProlactinomaMRI.jpg'),
 'acromegaly-hands': dict(
    alt='دست‌های بیمار مبتلا به آکرومگالی (مجموعهٔ Welcome)',
    finding='پهن‌شدن انگشتان و ضخامت بافت نرم دست با اسپاچولاسیون.',
    link='تظاهر کلاسیک آکرومگالی؛ تغییر حلقه، کفش و ویژگی‌های صورت.',
    pearl='در آکرومگالی، IGF-1 برای غربالگری و پایش به کار می‌رود؛ درمان پس از جراحی، مشابهت با سوماتواستاتین آنالوگ و پگویسومانت دارد.',
    artist='Welcome Collection', license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AHands_of_a_man_with_acromegaly_Wellcome_L0062533.jpg'),
 'acromegaly-dulles': dict(
    alt='عکس تاریخی بیمار آکرومگالی پیش و پس از درمان (پروندهٔ دالس)',
    finding='مقایسهٔ پیش و پس از درمان با کاهش تورم بافت نرم صورت.',
    link='سیر بالینی آکرومگالی و پاسخ به درمان.',
    pearl='تغییر ظاهر، «تشخیص از عکس قدیمی» است؛ در تاریخ پزشکی این پرونده نمونهٔ کلاسیک همین نکته است.',
    artist='Charles Winslow Dulles', license='Public domain', licenseUrl='',
    page='https://commons.wikimedia.org/wiki/File%3AAcromegaly_Dulles_B%26A.jpg'),
 'adrenal-histology': dict(
    alt='بافت‌شناسی قشر آدرنال: زونا گلومروزولا، فاسیکولاتا و رتیکولاریس',
    finding='سه لایهٔ قشر با آرایش سلولی متفاوت: گلومروزولا زیر کپسول، فاسیکولاتای شعاعی و رتیکولاریس شبکه‌ای.',
    link='هر لایه هورمون خود را می‌سازد (آلدوسترون، گلوکوکورتیکوئید، آندروژن)؛ پایهٔ تفسیر آلدوسترون/کورتیزول.',
    pearl='آلدوسترون تحت تنظیم رنین-آنژیوتانسین است، کورتیزول تحت ACTH؛ همین تفکیک، مبنای آزمون‌های مهار و تحریک است.',
    artist='Jpogi', license='CC0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',
    page='https://commons.wikimedia.org/wiki/File%3AAdrenal_cortex_labelled.jpg'),
 'cushing-striae': dict(
    alt='استریای وسیع بنفش شکم در سندرم کوشینگ',
    finding='استریای پهن، بنفش-قرمز و بدون خط‌های روشن، روی شکم و پهلوها.',
    link='تظاهر پوستی کوشینگ: کاتابولیسم کلاژن و افزایش وزن مرکزی.',
    pearl='استریا در کوشینگ «پهن (>۱ سانتی‌متر)، بنفش و در تنه» است؛ استریای بارداری و بلوغ معمولاً روشن و باریک‌اند. تشخیص کوشینگ با ۱mg دکسامتازون و کورتیزول آزاد ادراری/شبانه.',
    artist='Masryyy', license='CC BY-SA 4.0', licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AStraie_with_cushing_syndrome_new_photo.jpg'),
 'addison-pigmentation': dict(
    alt='تصویر تاریخی بیمار آدیسون: رنگ‌شدگی برنزی پوست و مخاط',
    finding='هیپرپیگمانتاسیون منتشر و برنزی پوست، بارز در نواحی در معرض نور و چین‌های کف دست.',
    link='نارسایی اولیهٔ آدرنال: افزایش ACTH و MSH → هیپرپیگمانتاسیون.',
    pearl='POMC بالا هم ACTH و هم MSH می‌سازد؛ هیپرپیگمانتاسیون، «مهر» نارسایی اولیه است و در نارسایی ثانویه (کمبود ACTH) دیده نمی‌شود.',
    artist='Alfred Loomis، William Thompson', license='Public domain', licenseUrl='',
    page='https://commons.wikimedia.org/wiki/File%3AAddisons_disease.jpg'),
 'pheochromocytoma-ct': dict(
    alt='CT محوری شکم: فئوکروموسیتوم آدرنال',
    finding='تودهٔ آدرنال با نمای هتروژن در برش محوری.',
    link='تومور مدولای آدرنال: سه‌گانهٔ سردرد، تپش و تعرق؛ تشخیص با متانفرین‌های پلاسما/ادرار.',
    pearl='پیش از هر عمل یا بیهوشی در بیمار با فشار حملات، فئوکروموسیتوم را رد کنید؛ آماده‌سازی با بلوک آلفا پیش از بتا، حیاتی است.',
    artist='Drahreg01', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3APhaeochromozytoma_CT.jpg'),
 'conn-adenoma-histology': dict(
    alt='بافت‌شناسی آدنوم آدرنال در سندرم کان: ندول کپسول‌دار سلول‌های شفاف',
    finding='ندول کپسول‌دار از سلول‌های شفاف لیپیددار در مجاورت قشر طبیعی.',
    link='هیپرآلدوسترونیسم اولیه: آلدوسترون بالا، رنین پایین و پتاسیم پایین/طبیعی.',
    pearl='غربالگری کان در هر بیمار مقاوم به فشار خون با هیپوکالمی غیرقابل توجیه است؛ نسبت آلدوسترون/رنین مطمئن‌ترین آزمون غربالگری است.',
    artist='Michael Feldman', license='CC BY 2.0', licenseUrl='https://creativecommons.org/licenses/by/2.0/',
    page='https://commons.wikimedia.org/wiki/File%3AAdrenal_gland_Conn_syndrome4.jpg'),
 'gynecomastia-clinical': dict(
    alt='ژنیکوماستی مردانه: بزرگ‌شدن دوطرفهٔ پستان',
    finding='بزرگ‌شدن دوطرفه و متقارن پستان مرد با حفظ ظاهر نوک.',
    link='عدم تعادل استروژن/آندروژن؛ ارزیابی با hCG، LH، تستوسترون و استرادیول در موارد جدید و دردناک.',
    pearl='ژنیکوماستی مرکزی حول نوک و بدون تثبیت است؛ تودهٔ یک‌طرفه، سخت و خارج از مرکز باید سرطان پستان مرد را مطرح کند.',
    artist='ProloSozz', license='CC BY-SA 4.0', licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AGynaecomastia.jpeg'),
 'varicocele-clinical': dict(
    alt='وارسوسل چپ: وریدهای گشادشدهٔ اسکروتال (برچسب‌دار)',
    finding='اتساع وریدهای پامپینی‌فورم در سمت چپ اسکروتوم، بیشتر در سمت چپ.',
    link='شایع‌ترین علت قابل‌درمان ناباروری مرد: افزایش دمای بیضه و اختلال اسپرماتوژنز.',
    pearl='وارسوسل در سمت چپ شایع‌تر است؛ یافتهٔ «کیسهٔ کرم‌مانند» با مانور والسالوا بزرگ‌تر می‌شود و در گرید بالاتر با آتروفی بیضه همراه است.',
    artist='Devtura', license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3APhoto_varicocele_testicule_gauche_l%C3%A9gend%C3%A9.jpg'),
 'hirsutism': dict(
    alt='هیرسوتیسم: پرمویی مردانه در ناحیهٔ چانه (نمای نزدیک)',
    finding='رشد موهای ضخیم و تیره در نواحی وابسته به آندروژن در زن.',
    link='هیرسوتیسم به‌عنوان نشانهٔ هیپرآندروژنیسم؛ ارزیابی PCOS، هیپرپلازی آدرنال و تومورهای ترشحی.',
    pearl='هیرسوتیسم باید از هیپرتریکوزیس (موهای ولوسی بدون افزایش آندروژن) جدا شود؛ تنها هیرسوتیسم با آزمون آندروژن ارزش بررسی دارد.',
    artist='Drhan9394', license='CC0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',
    page='https://commons.wikimedia.org/wiki/File%3AHirsutism.png'),
 'klinefelter-karyotype': dict(
    alt='کاریوتایپ XXY در سندرم کلاین‌فلتر',
    finding='۴۷ کروموزوم با کروموزوم X اضافی (۴۷,XXY) در کنار جفت جنسی.',
    link='کلاین‌فلتر: شایع‌ترین علت مادرزادی هیپوگنادیسم اولیه؛ بیضهٔ کوچک و سفت، ژنیکوماستی و آزواسپرمی.',
    pearl='کاریوتایپ فقط ژنوتیپ را نشان می‌دهد؛ تصمیم بالینی با LH/FSH بالا، تستوسترون پایین و بیضهٔ کوچک کامل می‌شود. تستوسترون درمانی از بلوغ برای استخوان و ترکیب بدن.',
    artist='Nami-ja', license='Public domain', licenseUrl='',
    page='https://commons.wikimedia.org/wiki/File%3AHuman_chromosomesXXY01.png'),
 'osteoporosis-spine': dict(
    alt='ستون فقرات با شکستگی فشاری مهره‌ها (تصویر آموزشی سرویه)',
    finding='کاهش ارتفاع مهره‌ها با گوه‌شدگی و کیفوز پیش‌رونده.',
    link='شکستگی فشاری، پیامد اصلی پوکی استخوان؛ T-score و FRAX تصمیم درمان را هدایت می‌کنند.',
    pearl='شکستگی مهره‌ای می‌تواند بی‌درد رخ دهد؛ کاهش قد بیش از ۴ سانتی‌متر یا کیفوز جدید، رادیوگرافی ستون را ایجاب می‌کند.',
    artist='Laboratoires Servier', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3AVertebral_fracture_-_Compression_of_the_vertebrae_1_--_Smart-Servier.png'),
 'compression-fracture-patterns': dict(
    alt='الگوهای شکستگی فشاری مهره: گوه‌ای، دوقعر و فشرده',
    finding='سه الگوی ریخت‌شناختی گوه، دوقعر (biconcave) و کرش (crush).',
    link='مورفومتری شکستگی در تصویربرداری پوکی استخوان (VFA) و تصمیم درمان.',
    pearl='الگوی گوه‌ای در مهره‌های سینه‌ای و دوقعر در کمری شایع‌تر است؛ وجود شکستگی، خطر شکستگی بعدی را چند برابر می‌کند.',
    artist='Ro016281', license='CC BY-SA 4.0', licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/',
    page='https://commons.wikimedia.org/wiki/File%3AVertebral_Compression_Fracture_Patterns.png'),
 'paget-histology': dict(
    alt='بافت‌شناسی بیماری پاژه استخوان: موزائیک سیمانی خطوط چسبنده',
    finding='الگوی «موزائیک» خطوط سیمانی نامنظم با استئوکلاست و استئوبلاست فراوان.',
    link='پاژه: چرخهٔ سریع بازسازی استخوان با استخوان شکنندهٔ اسکلروتیک.',
    pearl='پاژه با آلکالن فسفاتاز بالا و کلسیم/فسفر نرمال است؛ درگیری جمجمه، ستون و لگن ویژگی دارد. بیس‌فسفونات درمان اصلی است.',
    artist='Nephron', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3APaget_disease_of_bone_-_intermed_mag.jpg'),
 'rickets-xray': dict(
    alt='رادیوگرافی مچ دست کودک مبتلا به راشیتیسم',
    finding='پهن‌شدن، سایش و نامنظمی صفحهٔ رشد؛ زنگ‌زدگی انتهای استخوان‌ها.',
    link='راشیتیسم = کمبود ویتامین D/فسفر در حال رشد؛ استئومالاسی همان فرایند در بزرگسال.',
    pearl='در راشیتیسم، ALP بالا و کلسیم/فسفر پایین؛ درمان با ویتامین D و اصلاح فسفر. تشخیص افتراقی: هیپوفسفاتمی ارثی مقاوم به ویتامین D.',
    artist='Frank Gaillard', license='CC BY-SA 3.0', licenseUrl='https://creativecommons.org/licenses/by-sa/3.0/',
    page='https://commons.wikimedia.org/wiki/File%3ARicketsXray.jpg'),
 'parathyroid-adenoma-fna': dict(
    alt='آسپیراسیون آدنوم پاراتیروئید: خوشه‌های سلول‌های یکنواخت',
    finding='سلول‌های یکنواخت با سیتوپلاسم روشن در خوشه‌های منظم.',
    link='هیپرپاراتیروئیدی اولیهٔ تک‌غده‌ای (آدنوم) در برابر هیپرپلازی چهارغده‌ای.',
    pearl='در هیپرپاراتیروئیدی، PTH بالا با کلسیم بالا؛ سینتی‌گرافی سستامیبی + سونوگرافی پیش از جراحی مینیمال کمک می‌کند. سندرم MEN را با شرح‌حال یائسگی/سنگ کلیه در نظر بگیرید.',
    artist='Ed Uthman', license='CC BY 2.0', licenseUrl='https://creativecommons.org/licenses/by/2.0/',
    page='https://commons.wikimedia.org/wiki/File%3AParathyroid_Adenoma%2C_FNA_%285691039645%29.jpg'),
}


def _dims(slug: str) -> tuple[int, int, int, int]:
    p = IMGDIR / f'{slug}.jpg'
    if Image is None:
        return 960, 640, 480, 320
    w, h = Image.open(p).size
    t = IMGDIR / f'{slug}-thumb.jpg'
    tw, th = Image.open(t).size if t.exists() else (w, h)
    return w, h, tw, th


ATLAS: dict[str, dict] = {}
for slug, t in _TEXT.items():
    if t is None:
        continue
    c = CREDITS.get(slug)
    if not c:
        raise SystemExit(f'تصویر {slug} در atlas-credits.json نیست')
    w, h, tw, th = _dims(slug)
    ATLAS[slug] = {**t, **c, 'w': w, 'h': h, 'tw': tw, 'th': th}
    # اعتبارنامهٔ رسمی مقدم است بر متن دستی؛ چند نام تازه‌سازی‌شده
    _FIX = {
        'scientificanimations': 'Scientific Animations',
        'http://www.scientificanimations.com': 'Scientific Animations',
        'no machine-readable author provided. kgh assum': 'KGH (ویکی‌انبار)',
        'no machine-readable author provided. perplex': 'PerPlex (ویکی‌انبار)',
        'user:wesalius , labeled by user:berchanhimez': 'Wesalius؛ برچسب‌گذاری: Berchanhimez',
        'user:wesalius, labeled by user:berchanhimez': 'Wesalius؛ برچسب‌گذاری: Berchanhimez',
        'philippe chanson and sylvie salenave': 'Philippe Chanson و Sylvie Salenave',
        'michael feldman, md, phd university of pennsylvani': 'Michael Feldman (دانشگاه پنسیلوانیا)',
    }
    art = (c.get('artist') or t['artist']).strip()
    art = _FIX.get(art.lower(), _FIX.get(art.lower()[:52], art))
    # پاک‌سازی نام‌های ویکی‌انباری: «( talk )»، «User:» و تکرار نام
    art = re.sub(r'\s*\(\s*talk\s*\)', '', art)
    art = re.sub(r'(?i)^user:', '', art)
    art = re.sub(r'^(.{3,40}?)\s*\(\s*\1\s*\)', r'\1', art)
    art = re.sub(r'(?i)no machine-readable author provided\.?\s*', '', art)
    art = re.sub(r'(?i)\s*assumed\s*\(based on copyright claims\)\.?', '', art)
    ATLAS[slug]['artist'] = art.strip(' .,;') or 'ویکی‌انبار'
    ATLAS[slug]['license'] = c.get('license') or t['license']
    ATLAS[slug]['licenseUrl'] = c.get('licenseUrl') or t.get('licenseUrl', '')
    ATLAS[slug]['page'] = c.get('page') or t['page']
