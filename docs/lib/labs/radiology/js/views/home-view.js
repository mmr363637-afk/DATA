// RadioLab Studio — Dribbble UI Graphics & Guided Onboarding Home v4.1

import { store } from '../core/state.js?v=4.0';

const HERO_PREVIEWS = [
  {
    id: 'ctpa',
    tabLabel: '🫁 CTPA ریه',
    badgeLeft: 'CTPA · Mediastinum Window',
    badgeRight: 'WW: 450 / WL: 50',
    floatTop: 'D-dimer: 3.4 µg/mL',
    floatBottom: 'آمبولی زینی شریان ریوی · سری چندبرشی',
    route: 'ct',
    slices: [
      { img: 'media/pacs_expansion/pacs_037_ctpa_saddle_pe_ax.webp', tag: 'Axial CTPA · Saddle PE' },
      { img: 'media/pacs_expansion/pacs_036_ctpa_saddle_pe.webp', tag: 'Pulmonary Bifurcation' },
    ],
  },
  {
    id: 'mri',
    tabLabel: '🧠 MRI مغز',
    badgeLeft: 'MRI Brain · T1 + Contrast',
    badgeRight: 'Multiparametric Series',
    floatTop: 'Ring-Enhancing GBM',
    floatBottom: 'مقایسه سکانس‌های تومور مغزی',
    route: 'mri',
    slices: [
      { img: 'media/pacs_expansion/pacs_044_mri_glioblastoma_t1.webp', tag: 'T1 + Gadolinium' },
      { img: 'media/pacs_expansion/pacs_046_mri_ring_enhancing_gbm.webp', tag: 'Ring Enhancement' },
      { img: 'media/pacs_expansion/pacs_045_mri_glioblastoma_multiparametric.webp', tag: 'Multiparametric' },
    ],
  },
  {
    id: 'cta',
    tabLabel: '🫀 CTA آئورت',
    badgeLeft: 'CTA Aortic Dissection',
    badgeRight: '1×2 Crosshair Sync',
    floatTop: 'Stanford Type A/B',
    floatBottom: 'دایسکشن آئورت و قوس عروق گردنی',
    route: 'cases',
    slices: [
      { img: 'media/pacs_expansion/pacs_031_cta_aortic_dissection_type_a.webp', tag: 'Type A Intimal Flap' },
      { img: 'media/pacs_expansion/pacs_032_cta_aortic_dissection_type_b.webp', tag: 'Type B Descending' },
      { img: 'media/pacs_expansion/pacs_033_cta_supraaortic_arch.webp', tag: 'Supraaortic Arch' },
    ],
  },
  {
    id: 'petct',
    tabLabel: '🔥 PET-CT لنفوم',
    badgeLeft: '18F-FDG PET/CT Fusion',
    badgeRight: 'SUVmax Hot-Metal',
    floatTop: 'FDG-Avid Mediastinal Mass',
    floatBottom: 'پکس هیبریدی رنگی · کورونال، آکسیال و 3D',
    route: 'cases',
    slices: [
      { img: 'media/pacs_expansion/pacs_040_petct_lymphoma_coronal_ax.webp', tag: 'Coronal + Axial Crosshair' },
      { img: 'media/pacs_expansion/pacs_039_petct_lymphoma_mediastinal_2.webp', tag: 'Mediastinal Axial Fusion' },
      { img: 'media/pacs_expansion/pacs_041_petct_lymphoma_supraclav.webp', tag: 'Supraclavicular Node' },
      { img: 'media/pacs_expansion/pacs_042_petct_lymphoma_chest_3d.webp', tag: '3D MIP Whole-Body' },
    ],
  },
  {
    id: 'knee',
    tabLabel: '🦴 MRI زانو (ACL)',
    badgeLeft: 'MSK MRI · Sagittal PD-FS / STIR',
    badgeRight: 'Ortho Trauma Series',
    floatTop: 'ACL Tear vs Intact',
    floatBottom: 'پکس ارتوپدی زانو · مقایسه پارگی ACL با نرمال',
    route: 'mri',
    slices: [
      { img: 'media/pacs_expansion/pacs_048_mri_knee_acl_stir_tear.webp', tag: 'STIR · Complete ACL Tear' },
      { img: 'media/pacs_expansion/pacs_047_mri_knee_acl_partial_tear.webp', tag: 'PD-FS · Partial ACL Tear' },
      { img: 'media/pacs_expansion/pacs_049_mri_knee_acl_pdf_normal.webp', tag: 'Normal Intact ACL Reference' },
    ],
  },
];

export function renderHomeView(container, ctx) {
  const stats = store.getStats();
  const totalCases = ctx.casesIndex?.total || ctx.cases?.length || 1052;
  const totalImages = ctx.attribution?.summary?.totalAvailableImages || 1055;
  const usCount = ctx.ultrasoundCases?.cases?.length || 346;
  const subspecialtyCount = Object.keys(ctx.casesIndex?.regions || {}).length || 12;
  const dueSrs = store.getDueSrsCount(ctx.cases || []);
  let activeMockIdx = 0;
  let activeSliceIdx = 0;

  const renderHeroMockup = () => {
    const pv = HERO_PREVIEWS[activeMockIdx] || HERO_PREVIEWS[0];
    const slices = pv.slices || [];
    const safeSlice = ((activeSliceIdx % slices.length) + slices.length) % slices.length;
    const cur = slices[safeSlice] || { img: '', tag: '' };
    const frame = container.querySelector('#heroMockupFrame');
    if (!frame) return;
    frame.innerHTML = `
      <div class="hero-mockup-top">
        <div class="hero-mockup-dots">
          <span style="background:#f43f5e"></span>
          <span style="background:#f59e0b"></span>
          <span style="background:#10b981"></span>
        </div>
        <span class="mono ltr" style="font-size:10.5px;color:#7dd3fc">${pv.badgeLeft}</span>
        <span class="badge cyan ltr" style="font-size:9.5px;padding:1px 7px">${pv.badgeRight}</span>
      </div>
      <div class="hero-mockup-stage">
        <img src="${cur.img}" alt="${pv.floatBottom}" />
        <div class="hero-scan-beam"></div>
        <div class="hero-float-badge ltr" style="top:12px;left:12px;border-color:rgba(244,63,94,0.5);color:#fda4af">● ${pv.floatTop}</div>
        <div class="hero-float-badge ltr" style="top:12px;right:12px;border-color:rgba(56,189,248,0.45);color:#bae6fd">${cur.tag}</div>
        <div class="hero-float-badge" style="bottom:12px;right:12px;left:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span>${pv.floatBottom}</span>
          <div style="display:flex;align-items:center;gap:6px">
            <div class="hero-slice-pager ltr">
              <button type="button" data-slice-dir="-1" title="برش قبلی">◀</button>
              <span class="mono" style="font-size:10px;color:#7dd3fc">${safeSlice + 1}/${slices.length}</span>
              <button type="button" data-slice-dir="1" title="برش بعدی">▶</button>
            </div>
            <button type="button" class="btn sm primary" data-go="${pv.route}" style="padding:3px 10px;font-size:11px">ورود به کارگاه ↗</button>
          </div>
        </div>
      </div>
      <div class="hero-mockup-tabs">
        ${HERO_PREVIEWS.map((item, i) => `
          <button type="button" class="hero-mock-tab ${i === activeMockIdx ? 'active' : ''}" data-mock-idx="${i}">${item.tabLabel}</button>
        `).join('')}
      </div>
    `;
  };

  container.innerHTML = `
    <!-- 1. Dribbble-Inspired Interactive Hero Showcase -->
    <section class="dribbble-hero">
      <div class="dribbble-hero-grid">
        <div>
          <span class="hero-eyebrow">
            <span class="hero-eyebrow-dot"></span>
            <span>نسخه ۴.۰ · ایستگاه کاری تعاملی رادیولوژی و سونوگرافی</span>
          </span>
          <h1 class="hero-headline">
            رادیولوژی را روی <span class="grad">اسکن‌های واقعی بیمارستان</span> تمرین کنید، نه جزوه‌های خشک!
          </h1>
          <p class="hero-lead">
            همه ابزارهای یک PACS واقعی را مستقیماً در مرورگر تجربه کنید: از <strong>${totalCases} کیس بالینی یکتا</strong> و <strong>${usCount} سینه‌لوپ زنده سونوگرافی</strong> تا شبیه‌ساز سه بعدی <strong>C-Arm کرونری</strong> و بازکردن فایل‌های واقعی <strong>DICOM (.dcm)</strong> بدون ارسال داده به سرور.
          </p>

          <div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn primary" data-go="cases" style="padding:10px 18px;font-size:13.5px">⚡ شروع حل کیس بالینی (${totalCases})</button>
            <button type="button" class="btn emerald" data-go="anatomy" style="padding:10px 16px;font-size:13px">🧭 یادگیری از پایه (آناتومی)</button>
            <button type="button" class="btn" data-go="simulator" style="padding:9px 14px;font-size:12.5px">📂 بازکردن فایل DICOM</button>
            <button type="button" class="btn sm" id="offlineDownloadBtn" title="ذخیره برای استفاده بدون اینترنت">📥 دانلود آفلاین</button>
          </div>

          <div class="hero-trust-row">
            <div class="hero-trust-pill">🩻 <strong>${totalImages}+</strong> تصویر تاییدشده بدون واترمرک</div>
            <div class="hero-trust-pill">📡 <strong>${usCount}</strong> ویدیوی واقعی Echo & POCUS</div>
            <div class="hero-trust-pill">📚 <strong>31</strong> فصل از ۶ کتاب مرجع</div>
            <div class="hero-trust-pill">🧠 دقت شما: <strong class="mono">${stats.accuracy}%</strong> (${stats.totalAttempted}/${totalCases})</div>
          </div>

          <div id="offlineDownloadBar" style="display:none;margin-top:12px;background:var(--bg-2);border:1px solid var(--border);border-radius:10px;padding:8px 12px;font-size:12px">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px">
              <span id="offlineStatusTxt">در حال آماده‌سازی فایل‌های آفلاین...</span>
              <span class="mono" id="offlineCountTxt">0%</span>
            </div>
            <div style="height:8px;background:var(--bg-3);border-radius:999px;overflow:hidden">
              <div id="offlineProgFill" style="width:0%;height:100%;background:var(--accent-2);transition:width .2s"></div>
            </div>
          </div>
        </div>

        <div class="hero-mockup-frame" id="heroMockupFrame"></div>
      </div>
    </section>

    <!-- 2. Guided Onboarding ("Where should I start?") -->
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 0 10px;flex-wrap:wrap">
      <div>
        <h2 style="font-size:16px;font-weight:900;margin:0">🎯 از کجا شروع کنم؟ (مسیر پیشنهادی شما)</h2>
        <span style="font-size:12px;color:var(--text-2)">به‌جای گشتن در منوهای پیچیده، بر اساس هدف فعلی‌تان یکی از ۳ مسیر زیر را انتخاب کنید:</span>
      </div>
      ${dueSrs > 0 ? `<button type="button" class="badge warn" data-go="cases" style="cursor:pointer">🧠 ${dueSrs} کیس آماده مرور SRS دارید ↗</button>` : ''}
    </div>

    <div class="persona-grid">
      <div class="persona-card" style="--track-grad:linear-gradient(90deg,#06b6d4,#38bdf8)">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="badge cyan">مسیر ۱ · پایه و استاجری</span>
          <span style="font-size:20px">🧭</span>
        </div>
        <h3>تازه می‌خواهم ساختارهای نرمال را بشناسم</h3>
        <p>اول با ۸ سیستم آناتومی و شفافیت لایه‌ها (See-Through) جای دقیق ساختارها را یاد بگیرید و بعد در کارگاه X-Ray نرمال را با پاتولوژی مقایسه کنید.</p>
        <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">
          <button type="button" class="btn sm primary" data-go="anatomy">۱. آناتومی لایه‌ای</button>
          <button type="button" class="btn sm" data-go="xray">۲. کارگاه X-Ray</button>
        </div>
      </div>

      <div class="persona-card" style="--track-grad:linear-gradient(90deg,#10b981,#34d399)">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="badge emerald">مسیر ۲ · اینترنی، کشیک و OSCE</span>
          <span style="font-size:20px">🔥</span>
        </div>
        <h3>برای کشیک اورژانس و آزمون آماده می‌شوم</h3>
        <p>کیس‌های واقعی را با استدلال ۳ مرحله‌ای و چیپ‌های آزمایشگاهی (<span class="ltr">Lab Context</span>) حل کنید، خطاها را مرور کنید و دام‌های کشیک را بخوانید.</p>
        <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">
          <button type="button" class="btn sm emerald" data-go="cases">۱. بانک ${totalCases} کیس</button>
          <button type="button" class="btn sm" data-go="survival">۲. دام‌های کشیک</button>
        </div>
      </div>

      <div class="persona-card" style="--track-grad:linear-gradient(90deg,#818cf8,#c084fc)">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="badge indigo">مسیر ۳ · مهارت عملی و شبیه‌ساز</span>
          <span style="font-size:20px">🎛️</span>
        </div>
        <h3>می‌خواهم با ویدئو سونو، C-Arm و DICOM کار کنم</h3>
        <p>پروب سونوگرافی را روی مدل بدن جابجا کنید، مقایسه دوقابی نرمال/پاتولوژیک ببینید، زاویه آنژیوگرافی ببندید یا فایل <span class="mono">.dcm</span> خودتان را باز کنید.</p>
        <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">
          <button type="button" class="btn sm primary" data-go="ultrasound">۱. سونوگرافی ${usCount} کلیپ</button>
          <button type="button" class="btn sm" data-go="simulator">۲. C-Arm و DICOM</button>
        </div>
      </div>
    </div>

    <!-- 3. Dribbble-style Bento Gallery of All Modules -->
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 0 10px">
      <h2 style="font-size:16px;font-weight:900;margin:0">🧩 کلکسیون ابزارها و کارگاه‌های آزمایشگاه</h2>
      <span style="font-size:11.5px;color:var(--text-2)">کلیک روی هر کارت = ورود مستقیم به کارگاه</span>
    </div>

    <div class="bento-grid">
      <button type="button" class="bento-card bento-span-6" data-go="ultrasound" style="background:linear-gradient(135deg, rgba(6,182,212,0.11), transparent 60%), var(--bg-1)">
        <div class="bento-thumb-row">
          <div>
            <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
              <span class="badge cyan">I. سونوگرافی و اکو 2D</span>
              <span class="badge emerald">${usCount} ویدیوی واقعی</span>
            </div>
            <h3 style="margin:0 0 4px;font-size:15px;font-weight:900">کارگاه زنده POCUS با مقایسه Dual-Loop</h3>
            <p style="margin:0;font-size:12px;color:var(--text-2);line-height:1.65">پخش هم‌زمان کلیپ نرمال کنار پاتولوژیک، کنترل فریم‌به‌فریم ۱f، کالیپر عمق پروب و نقشه حرکت پروب روی بدن.</p>
          </div>
          <div class="bento-visual">
            <img src="media/anatomy_ref/body_torso_ref.jpg" alt="سونوگرافی زنده" />
            <span style="position:absolute;bottom:4px;right:4px;background:rgba(2,6,15,0.85);color:#22d3ee;font-size:9.5px;padding:1px 6px;border-radius:6px;font-weight:800">▶ Dual</span>
          </div>
        </div>
      </button>

      <button type="button" class="bento-card bento-span-6" data-go="simulator" style="background:linear-gradient(135deg, rgba(129,140,248,0.12), transparent 60%), var(--bg-1)">
        <div class="bento-thumb-row">
          <div>
            <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
              <span class="badge indigo">F. شبیه‌ساز ۵گانه</span>
              <span class="badge warn">C-Arm + .dcm</span>
            </div>
            <h3 style="margin:0 0 4px;font-size:15px;font-weight:900">آنژیوگرافی C-Arm، فیزیک پرتو و DICOM Viewer</h3>
            <p style="margin:0;font-size:12px;color:var(--text-2);line-height:1.65">چرخاندن کمان <span class="ltr">LAO/RAO &amp; CRA/CAU</span> با تزریق کنتراست، منحنی <span class="ltr">T1/T2</span> و بازکردن فایل‌های <span class="mono">.dcm</span> با اندازه‌گیری <span class="mono">HU</span>.</p>
          </div>
          <div class="bento-visual" style="display:flex;align-items:center;justify-content:center;background:#040914">
            <svg viewBox="0 0 80 62" style="width:82px;height:62px">
              <path d="M 18 46 A 24 24 0 1 1 62 46" fill="none" stroke="#22d3ee" stroke-width="4" stroke-linecap="round"/>
              <circle cx="40" cy="34" r="6" fill="#818cf8" opacity="0.5"/>
              <path d="M 38 14 Q 42 28 36 44 M 40 24 L 54 34" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round"/>
            </svg>
          </div>
        </div>
      </button>

      <button type="button" class="bento-card bento-span-4" data-go="ct">
        <div class="bento-thumb-row">
          <div>
            <span class="badge emerald" style="margin-bottom:6px">D. کارگاه CT اسکن</span>
            <h3 style="margin:0 0 4px;font-size:14px;font-weight:800">۱۵۱ برش (۷ سری) + Mini-Scout</h3>
            <p style="margin:0;font-size:11.5px;color:var(--text-2)">اسکرول Axial/Coronal/Sagittal با لوکالایزر زنده و ۲۰ پاتولوژی.</p>
          </div>
          <div class="bento-visual">
            <img src="media/ct_thorax/slice_13.webp" alt="CT قفسه سینه" />
          </div>
        </div>
      </button>

      <button type="button" class="bento-card bento-span-4" data-go="mri">
        <div class="bento-thumb-row">
          <div>
            <span class="badge indigo" style="margin-bottom:6px">E. کارگاه MRI</span>
            <h3 style="margin:0 0 4px;font-size:14px;font-weight:800">۱۵ مطالعه + استک کمری</h3>
            <p style="margin:0;font-size:11.5px;color:var(--text-2)">مقایسه <span class="ltr">DWI/ADC/FLAIR</span>، استک ۹ برشی کمر و ماتریس سیگنال.</p>
          </div>
          <div class="bento-visual">
            <img src="media/mri_sequences/mri_sequences_001_normal_axial_t2_weighted_mr_image_of_the_brain.webp" alt="MRI مغز" />
          </div>
        </div>
      </button>

      <button type="button" class="bento-card bento-span-4" data-go="xray">
        <div class="bento-thumb-row">
          <div>
            <span class="badge cyan" style="margin-bottom:6px">C. کارگاه X-Ray</span>
            <h3 style="margin:0 0 4px;font-size:14px;font-weight:800">۲۰ رادیوگرافی + CTR</h3>
            <p style="margin:0;font-size:11.5px;color:var(--text-2)">محاسبه‌گر قلبی-سینه‌ای، زاویه‌سنج و چیدمان <span class="ltr">1×2</span>.</p>
          </div>
          <div class="bento-visual">
            <img src="media/pacs_expansion/pacs_025_john_thomas_sign.webp" alt="رادیوگرافی" />
          </div>
        </div>
      </button>

      <button type="button" class="bento-card bento-span-4" data-go="cases" style="background:linear-gradient(135deg, rgba(244,63,94,0.10), transparent 65%), var(--bg-1)">
        <div class="bento-thumb-row">
          <div>
            <span class="badge warn" style="margin-bottom:6px">🔥 پکس هیبریدی PET-CT</span>
            <h3 style="margin:0 0 4px;font-size:14px;font-weight:800">انکولوژی رنگی و لنفوم</h3>
            <p style="margin:0;font-size:11.5px;color:var(--text-2)">تلفیق متابولیک <span class="ltr">18F-FDG</span> با برش آکسیال، کورونال و <span class="ltr">3D MIP</span>.</p>
          </div>
          <div class="bento-visual">
            <img src="media/pacs_expansion/pacs_040_petct_lymphoma_coronal_ax.webp" alt="PET-CT لنفوم" />
          </div>
        </div>
      </button>

      <button type="button" class="bento-card bento-span-4" data-go="cases" style="background:linear-gradient(135deg, rgba(16,185,129,0.10), transparent 65%), var(--bg-1)">
        <div class="bento-thumb-row">
          <div>
            <span class="badge emerald" style="margin-bottom:6px">🩺 پکس ۴نمای استاندارد</span>
            <h3 style="margin:0 0 4px;font-size:14px;font-weight:800">ماموگرافی و ارتوپدی زانو</h3>
            <p style="margin:0;font-size:11.5px;color:var(--text-2)">مقایسه همزمان <span class="ltr">RCC/LCC/RMLO/LMLO</span> و پارگی <span class="ltr">ACL</span> زانو.</p>
          </div>
          <div class="bento-visual">
            <img src="media/pacs_expansion/pacs_043_mammo_4view_standard.webp" alt="ماموگرافی ۴ نما" />
          </div>
        </div>
      </button>

      <button type="button" class="bento-card bento-span-4" data-go="anatomy">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="badge cyan">A. آناتومی رادیولوژیک</span>
          <span style="font-size:11px;color:var(--text-2)">۲۲ نما · ۱۳۴ پین</span>
        </div>
        <h3 style="margin:0;font-size:14px;font-weight:800">۸ سیستم بدن با اسلایدر See-Through</h3>
        <p style="margin:0;font-size:11.5px;color:var(--text-2)">تفکیک لایه‌ای عروق، اسکلت، احشا و آزمون نقطه‌یابی بدون راهنما.</p>
      </button>

      <button type="button" class="bento-card bento-span-6" data-go="modalities">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="badge indigo">B. مدالیتی‌ها</span>
          <span style="font-size:11px;color:var(--text-2)">فیزیک + انتخاب روش</span>
        </div>
        <h3 style="margin:0;font-size:14px;font-weight:800">کدام روش تصویربرداری را درخواست دهم؟</h3>
        <p style="margin:0;font-size:11.5px;color:var(--text-2)">مقایسه X-Ray، CT، MRI، فلوروسکوپی و ماموگرافی همراه با قفل زوم.</p>
      </button>

      <button type="button" class="bento-card bento-span-6" data-go="survival">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="badge warn">H. آکادمی و کتابخانه</span>
          <span style="font-size:11px;color:var(--text-2)">۳۱ فصل · ۶ کتاب مرجع</span>
        </div>
        <h3 style="margin:0;font-size:14px;font-weight:800">درس‌نامه‌های جامع، کشیک و پوزیشنینگ</h3>
        <p style="margin:0;font-size:11.5px;color:var(--text-2)">Felson، Raby، Merrill، Bontrager، اصول کشیک و پوزیشن‌های استاندارد.</p>
      </button>
    </div>

    <!-- 4. Visual HU Spectrum Strip (Replaces dry static table) -->
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">📏 طیف بصری هونسفیلد (HU) و سیگنال در یک نگاه</h3>
        <span class="badge">CT · X-Ray · T1/T2 MRI</span>
      </div>
      <div class="hu-spectrum-bar">
        <div class="hu-tile">
          <div class="hu-swatch" style="background:#020617;border:1px solid rgba(255,255,255,0.2)"></div>
          <strong style="font-size:12px">هوا (ریه/گاز)</strong>
          <span class="mono" style="font-size:11px;color:var(--accent)">-1000 HU</span>
          <span style="font-size:10.5px;color:var(--text-2)">T1: سیاه · T2: سیاه</span>
        </div>
        <div class="hu-tile">
          <div class="hu-swatch" style="background:#334155"></div>
          <strong style="font-size:12px">چربی</strong>
          <span class="mono" style="font-size:11px;color:var(--accent)">-100 .. -50 HU</span>
          <span style="font-size:10.5px;color:var(--text-2)">T1: سفید · T2: روشن</span>
        </div>
        <div class="hu-tile">
          <div class="hu-swatch" style="background:#64748b"></div>
          <strong style="font-size:12px">آب / CSF</strong>
          <span class="mono" style="font-size:11px;color:var(--accent)">0 .. +15 HU</span>
          <span style="font-size:10.5px;color:var(--text-2)">T1: تیره · T2: درخشان</span>
        </div>
        <div class="hu-tile">
          <div class="hu-swatch" style="background:#94a3b8"></div>
          <strong style="font-size:12px">بافت نرم / کبد</strong>
          <span class="mono" style="font-size:11px;color:var(--accent)">+30 .. +60 HU</span>
          <span style="font-size:10.5px;color:var(--text-2)">T1/T2: خاکستری</span>
        </div>
        <div class="hu-tile">
          <div class="hu-swatch" style="background:#cbd5e1"></div>
          <strong style="font-size:12px">خون حاد (لخته)</strong>
          <span class="mono" style="font-size:11px;color:var(--accent)">+60 .. +85 HU</span>
          <span style="font-size:10.5px;color:var(--text-2)">NCCT: هایپردنس</span>
        </div>
        <div class="hu-tile">
          <div class="hu-swatch" style="background:#f8fafc"></div>
          <strong style="font-size:12px">استخوان کورتیکال</strong>
          <span class="mono" style="font-size:11px;color:var(--accent)">+400 .. +1000+</span>
          <span style="font-size:10.5px;color:var(--text-2)">T1/T2: سیاه مطلق</span>
        </div>
      </div>
    </div>
  `;

  renderHeroMockup();

  container.addEventListener('click', (e) => {
    const sliceBtn = e.target.closest('[data-slice-dir]');
    if (sliceBtn) {
      activeSliceIdx += Number(sliceBtn.dataset.sliceDir || 0);
      renderHeroMockup();
      return;
    }
    const tab = e.target.closest('[data-mock-idx]');
    if (tab) {
      activeMockIdx = Number(tab.dataset.mockIdx);
      activeSliceIdx = 0;
      renderHeroMockup();
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) {
      ctx.navigate(go.dataset.go);
    }
  });

  const dlBtn = container.querySelector('#offlineDownloadBtn');
  dlBtn?.addEventListener('click', async () => {
    const bar = container.querySelector('#offlineDownloadBar');
    const txt = container.querySelector('#offlineStatusTxt');
    const cnt = container.querySelector('#offlineCountTxt');
    const fill = container.querySelector('#offlineProgFill');
    bar.style.display = 'block';
    dlBtn.disabled = true;

    const urls = new Set();
    (ctx.cases || []).forEach((c) => { if (c.image) urls.add(c.image); });
    (ctx.anatomy || []).forEach((sys) => sys.views.forEach((v) => {
      if (v.src) urls.add(v.src);
      if (v.compareSrc) urls.add(v.compareSrc);
    }));
    const list = Array.from(urls);

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      const handler = (ev) => {
        if (ev.data?.type !== 'RADIOLAB_PRECACHE_PROGRESS') return;
        const pct = ev.data.total ? Math.round((ev.data.done / ev.data.total) * 100) : 100;
        txt.textContent = ev.data.finished
          ? `✅ تمام ${ev.data.total} تصویر و کیس برای استفاده آفلاین ذخیره شد!`
          : `در حال دانلود تصاویر بالینی (${ev.data.done} از ${ev.data.total})...`;
        cnt.textContent = `${pct}%`;
        fill.style.width = `${pct}%`;
        if (ev.data.finished) {
          dlBtn.disabled = false;
          dlBtn.textContent = '✅ آماده استفاده آفلاین';
          navigator.serviceWorker.removeEventListener('message', handler);
        }
      };
      navigator.serviceWorker.addEventListener('message', handler);
      navigator.serviceWorker.controller.postMessage({ type: 'RADIOLAB_PRECACHE_ALL', urls: list });
    } else {
      try {
        const cache = await caches.open('radiolab-studio-v4.1');
        let done = 0;
        for (let i = 0; i < list.length; i += 6) {
          await Promise.all(list.slice(i, i + 6).map(async (u) => {
            try { await cache.add(u); } catch { /* ignore */ }
            done++;
          }));
          const pct = Math.round((done / list.length) * 100);
          txt.textContent = `در حال ذخیره آفلاین (${done} از ${list.length})...`;
          cnt.textContent = `${pct}%`;
          fill.style.width = `${pct}%`;
        }
        txt.textContent = `✅ تمام ${list.length} فایل برای استفاده آفلاین ذخیره شد!`;
        dlBtn.textContent = '✅ آماده استفاده آفلاین';
      } catch {
        txt.textContent = '⚠️ مرورگر اجازه دسترسی به Cache API را نداد (در HTTPS کامل فعال است).';
      }
      dlBtn.disabled = false;
    }
  });
}
