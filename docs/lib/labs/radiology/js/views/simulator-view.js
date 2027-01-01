// RadioLab Studio — Section F: Interactive Radiology Simulator v4.0
// 1. X-Ray Parameters (kVp, mAs, Projection PA/AP/Lat, SID 100/180cm, Anti-Scatter Grid, Anode Heel Effect, Collimation)
// 2. CT Protocol & HU Windowing Clinical Simulator
// 3. MRI Pulse Sequence (TR, TE, FLAIR IR, DWI b-value) + Live Canvas T1 Recovery & T2 Decay Curves
// 4. Coronary Angiography C-Arm (LAO/RAO, CRA/CAU, Contrast Injection Timeline & Stenosis)
// 5. Client-Side Local DICOM (.dcm) Drag & Drop Workstation

import { createPacsViewport } from '../core/pacs-engine.js?v=4.0';
import { parseDicomArrayBuffer } from '../core/dicom-parser.js?v=4.0';

export function renderSimulatorView(container, ctx) {
  let simTab = 'xray'; // 'xray' | 'ct' | 'mri' | 'carm' | 'dicom'

  // C-Arm Coronary Angiography state
  let carmLao = -30; // negative=RAO, positive=LAO (-50..+50)
  let carmCra = 25;  // negative=CAU, positive=CRA (-35..+35)
  let contrastPhase = 78; // 0..100% bolus fill
  let contrastPlaying = false;
  let contrastTimer = null;
  let targetVessel = 'LAD';
  let stenosisPct = 75;

  // Local DICOM state
  let parsedDicom = null;
  let dicomFrameIdx = 0;
  let dicomWW = 400;
  let dicomWL = 40;
  let dicomError = '';
  let dicomPacs = null;

  // X-ray simulator state
  let kvp = 110;
  let mas = 6;
  let projection = 'PA'; // PA | AP | LAT
  let sidCm = 180; // 180 | 100
  let gridOn = true;
  let heelEffect = false;
  let collimation = 100; // 65..100%

  // CT simulator state
  let ctCaseIdx = 0;
  let ctWW = 400;
  let ctWL = 40;
  let ctContrastChoice = 'iv';

  // MRI simulator state
  let tr = 550;
  let te = 18;
  let flairOn = false;
  let dwiB = 0;

  const CT_SCENARIOS = [
    {
      title: 'ضربه سر و کاهش سطح هوشیاری (شک به هماتوم ساب‌دورال حاد)',
      src: '../neurolab/media/neuroimaging/neuro_ct_subdural.jpg',
      idealContrast: 'ncct',
      idealWW: 150, idealWL: 65,
      hint: 'برای خونریزی حاد، NCCT (بدون کنتراست) و پنجره Subdural (WW≈130–200, WL≈50–75) بهترین کنتراست را بین استخوان جمجمه و لخته هماتوم می‌سازد.'
    },
    {
      title: 'تنگی نفس حاد و D-dimer بالا (شک به آمبولی ریه)',
      src: 'media/ct_thorax/slice_13.webp',
      idealContrast: 'cta',
      idealWW: 450, idealWL: 50,
      hint: 'نیازمند پروتکل CTA شریانی ریه (CTPA) و پنجره مدیاستن/آنژیو (WW≈400–600, WL≈40–60) است؛ در پنجره ریه عروق به درستی ارزیابی نمی‌شوند.'
    },
    {
      title: 'سرفه مزمن و شک به برونشکتازی / بیماری بینابینی',
      src: 'media/ct_thorax/slice_14.webp',
      idealContrast: 'ncct',
      idealWW: 1500, idealWL: -600,
      hint: 'پروتکل HRCT بدون کنتراست با پنجره ریه (WW≈1500, WL≈-600) جزئیات برونش و پارانشیم را نشان می‌دهد.'
    },
    {
      title: 'درد شکم حاد و تب (ارزیابی احشای توپر شکم)',
      src: 'media/ct_abdomen_ax/slice_06.webp',
      idealContrast: 'iv',
      idealWW: 350, idealWL: 50,
      hint: 'فاز وریدی پورتال با کنتراست IV و پنجره شکم (WW≈350, WL≈50) بهترین تمایز کبد، کلیه‌ها و التهاب را می‌دهد.'
    }
  ];

  function render() {
    container.innerHTML = `
      <div class="section-hero" style="padding:14px 18px;margin-bottom:12px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
          <div>
            <h2 style="margin:0">🎛️ شبیه‌ساز تعاملی فیزیک و پارامترهای تصویربرداری</h2>
            <p style="margin-top:3px">آزمایش زنده <span class="ltr">kVp / mAs / SID / Grid / Anode Heel</span> در X-Ray، پنجره‌گذاری HU در CT، و منحنی‌های زنده <span class="ltr">T1 / T2 / TR / TE</span> در MRI.</p>
          </div>
          <div class="chip-row" id="simTabs">
            <button type="button" class="chip ${simTab === 'xray' ? 'active' : ''}" data-sim-tab="xray">🩻 شبیه‌ساز X-Ray</button>
            <button type="button" class="chip ${simTab === 'ct' ? 'active' : ''}" data-sim-tab="ct">🖥️ شبیه‌ساز CT و HU</button>
            <button type="button" class="chip ${simTab === 'mri' ? 'active' : ''}" data-sim-tab="mri">🧲 شبیه‌ساز فیزیک MRI</button>
            <button type="button" class="chip ${simTab === 'carm' ? 'active' : ''}" data-sim-tab="carm">🩺 C-Arm و آنژیوگرافی</button>
            <button type="button" class="chip ${simTab === 'dicom' ? 'active' : ''}" data-sim-tab="dicom">📂 بازکردن فایل DICOM (.dcm)</button>
            <button type="button" class="chip" data-sim-go="ultrasound" style="border-color:rgba(6,182,212,0.5);color:var(--accent-1)">📡 سونوگرافی 2D (۳۴۶ ویدیو) ↗</button>
          </div>
        </div>
      </div>
      <div id="simBody"></div>
    `;

    const body = container.querySelector('#simBody');
    if (contrastTimer && simTab !== 'carm') {
      clearInterval(contrastTimer);
      contrastTimer = null;
      contrastPlaying = false;
    }
    if (simTab === 'xray') renderXraySim(body);
    else if (simTab === 'ct') renderCtSim(body);
    else if (simTab === 'mri') renderMriSim(body);
    else if (simTab === 'carm') renderCarmSim(body);
    else renderDicomSim(body);

    container.querySelector('#simTabs').addEventListener('click', (e) => {
      const goBtn = e.target.closest('[data-sim-go]');
      if (goBtn) {
        if (ctx?.navigate) ctx.navigate(goBtn.dataset.simGo);
        else window.location.hash = `#${goBtn.dataset.simGo}`;
        return;
      }
      const b = e.target.closest('[data-sim-tab]');
      if (!b) return;
      simTab = b.dataset.simTab;
      render();
    });
  }

  function renderXraySim(body) {
    const srcMap = {
      PA: '../pulmolab/media/cxr/cxr_normal_pa.jpg',
      AP: '../pulmolab/media/cxr/cxr_normal_ap.jpg',
      LAT: '../pulmolab/media/cxr/cxr_normal_lat.jpg',
    };
    const exposure = (mas / 6) * Math.pow(kvp / 110, 2.2) * (gridOn ? 1.0 : 1.18);
    const brightness = Math.max(48, Math.min(168, 100 * Math.pow(exposure, 0.45)));
    const gridContrastFactor = gridOn ? 1.0 : 0.76; // scatter haze lowers contrast when grid is off
    const contrast = Math.max(58, Math.min(190, (130 - (kvp - 70) * 0.55) * gridContrastFactor));
    const magScale = sidCm === 100 ? 1.12 : 1.0; // shorter SID (100cm) increases geometric magnification
    const doseMsv = +(0.02 * (mas / 6) * Math.pow(kvp / 110, 2) * (collimation / 100) * (gridOn ? 1.35 : 0.7) * (sidCm === 100 ? 1.25 : 1.0)).toFixed(3);
    const cropPct = (100 - collimation) / 2;

    let statusBadge = '<span class="badge emerald">✓ کیفیت تشخیصی استاندارد (Optimal CXR)</span>';
    let feedback = 'تنظیمات kVp بالا (100–125)، فاصله استاندارد SID = 180cm و وجود گرید ضدهدررفت، نفوذ متعادل و کنتراست تشخیصی مطلوب را فراهم می‌کند.';
    if (!gridOn) {
      statusBadge = '<span class="badge warn">⚠️ بدون گرید ضدهدررفت (Scatter Haze)</span>';
      feedback = 'در نبود گرید در نواحی ضخیم (توراکس/شکم)، پرتوهای پراکنده کمپتون کنتراست تصویر را کاهش می‌دهند (مه خاکستری)، گرچه دوز بیمار کمتر است.';
    } else if (sidCm === 100) {
      statusBadge = '<span class="badge warn">⚠️ بزرگ‌نمایی هندسی بالا (SID = 100 cm)</span>';
      feedback = 'فاصله کوتاه‌تر تیوب تا دتکتور (مثل پرتابل AP در 100cm) واگرایی پرتو را بیشتر کرده و اندازه قلب را به‌صورت کاذب ۱۲–۱۵٪ بزرگ‌تر نشان می‌دهد!';
    } else if (kvp < 85) {
      statusBadge = '<span class="badge warn">⚠️ kVp پایین (High Contrast / نفوذ ضعیف مدیاستن)</span>';
      feedback = 'در kVp پایین فوتون‌ها نفوذ کافی ندارند؛ دنده‌ها بیش از حد سفید و فضای پشت قلب غیرقابل ارزیابی می‌شود.';
    } else if (exposure > 1.7) {
      statusBadge = '<span class="badge danger">⚠️ نوردهی بیش از حد (Overexposed / Burnout)</span>';
      feedback = 'بیمار دوز اشعه غیرضروری دریافت کرده و عروق محیطی ریه در سیاهی بیش از حد محو می‌شوند.';
    } else if (exposure < 0.55) {
      statusBadge = '<span class="badge warn">⚠️ نوردهی ناکافی (Underexposed / نویز بالا)</span>';
      feedback = 'تصویر بیش از حد کم‌نفوذ است و ممکن است کدورت کاذب پنومونی یا ادم ریوی تقلید شود!';
    }

    body.innerHTML = `
      <div class="workstation-grid">
        <div class="pacs-shell">
          <div class="pacs-stage-wrap" style="background:#000;overflow:hidden">
            <div class="pacs-hud-top">
              <span class="ltr">${projection} · SID:${sidCm}cm · ${gridOn ? 'GRID' : 'NO-GRID'}</span>
              <span class="ltr">${kvp} kVp · ${mas} mAs · ~${doseMsv} mSv</span>
            </div>
            <img src="${srcMap[projection]}" alt="شبیه‌سازی X-Ray" class="pacs-img"
              style="filter:brightness(${brightness.toFixed(0)}%) contrast(${contrast.toFixed(0)}%);clip-path:inset(${cropPct}%);transform:scale(${magScale});transition:transform .25s ease" />
            ${heelEffect ? `<div style="position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(0,0,0,0.0) 50%, rgba(0,0,0,0.22) 100%)"></div>` : ''}
            <div class="pacs-hud-bottom">
              <span>${heelEffect ? 'Anode Heel: بخش آند (فوقانی) شدت پرتو کمتر' : (sidCm === 100 ? 'بزرگ‌نمایی هندسی قلب ~۱۲٪+' : 'فاصله استاندارد 180cm')}</span>
              <span>کلیماسیون: ${collimation}%</span>
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">⚙️ کنترل پنل تیوب، هندسه و گرید</h3>
              ${statusBadge}
            </div>

            <div style="display:flex;flex-direction:column;gap:11px">
              <div>
                <div style="font-size:12.5px;font-weight:700">پوزیشن و فاصله تیوب (Projection & SID):</div>
                <div class="chip-row" style="margin-top:6px" id="simProjChips">
                  <button type="button" class="chip ${projection === 'PA' ? 'active' : ''}" data-proj="PA">PA ایستاده</button>
                  <button type="button" class="chip ${projection === 'AP' ? 'active' : ''}" data-proj="AP">AP خوابیده</button>
                  <button type="button" class="chip ${projection === 'LAT' ? 'active' : ''}" data-proj="LAT">Lateral</button>
                  <button type="button" class="chip emerald ${sidCm === 180 ? 'active' : ''}" data-sid="180">SID 180cm</button>
                  <button type="button" class="chip emerald ${sidCm === 100 ? 'active' : ''}" data-sid="100">SID 100cm</button>
                </div>
              </div>

              <div class="chip-row" id="simOpticsChips">
                <button type="button" class="chip ${gridOn ? 'active' : ''}" id="simGridBtn">🕸️ گرید ضدهدررفت: ${gridOn ? 'روشن' : 'خاموش'}</button>
                <button type="button" class="chip ${heelEffect ? 'active' : ''}" id="simHeelBtn">📐 اثر پاشنه آند (Heel Effect): ${heelEffect ? 'فعال' : 'خاموش'}</button>
              </div>

              <label style="display:flex;flex-direction:column;gap:4px">
                <div style="display:flex;justify-content:space-between;font-size:12.5px">
                  <span>ولتاژ تیوب (<span class="ltr">kVp</span> — قدرت نفوذ و کنتراست):</span>
                  <strong class="mono">${kvp} kVp</strong>
                </div>
                <input type="range" min="55" max="135" value="${kvp}" id="simKvp" style="accent-color:var(--accent)">
              </label>

              <label style="display:flex;flex-direction:column;gap:4px">
                <div style="display:flex;justify-content:space-between;font-size:12.5px">
                  <span>جریان-زمان (<span class="ltr">mAs</span> — تعداد فوتون و دوز):</span>
                  <strong class="mono">${mas} mAs</strong>
                </div>
                <input type="range" min="1" max="20" value="${mas}" id="simMas" style="accent-color:var(--accent)">
              </label>

              <label style="display:flex;flex-direction:column;gap:4px">
                <div style="display:flex;justify-content:space-between;font-size:12.5px">
                  <span>محدودسازی میدان پرتو (<span class="ltr">Collimation</span>):</span>
                  <strong class="mono">${collimation}%</strong>
                </div>
                <input type="range" min="65" max="100" value="${collimation}" id="simCollim" style="accent-color:var(--accent-2)">
              </label>
            </div>

            <div class="callout cyan" style="margin-top:12px">
              <strong>تحلیل فیزیک پزشکی:</strong> ${feedback}
            </div>
            <div class="callout" style="margin-top:8px;font-size:11.5px;color:var(--text-2)">
              <strong>شفافیت شبیه‌ساز:</strong> تصاویر نمایش‌داده‌شده رادیوگرافی‌های واقعی بالینی هستند و تغییر kVp/mAs/SID/Grid با مدل تقریبی Beer-Lambert و هندسه واگرایی پرتو نمایش داده می‌شود.
            </div>
          </div>
        </div>
      </div>
    `;

    body.querySelector('#simProjChips').addEventListener('click', (e) => {
      const p = e.target.closest('[data-proj]');
      if (p) { projection = p.dataset.proj; renderXraySim(body); return; }
      const s = e.target.closest('[data-sid]');
      if (s) { sidCm = Number(s.dataset.sid); renderXraySim(body); }
    });
    body.querySelector('#simGridBtn').addEventListener('click', () => { gridOn = !gridOn; renderXraySim(body); });
    body.querySelector('#simHeelBtn').addEventListener('click', () => { heelEffect = !heelEffect; renderXraySim(body); });
    body.querySelector('#simKvp').addEventListener('input', (e) => { kvp = Number(e.target.value); renderXraySim(body); });
    body.querySelector('#simMas').addEventListener('input', (e) => { mas = Number(e.target.value); renderXraySim(body); });
    body.querySelector('#simCollim').addEventListener('input', (e) => { collimation = Number(e.target.value); renderXraySim(body); });
  }

  function renderCtSim(body) {
    const sc = CT_SCENARIOS[ctCaseIdx];
    const bright = Math.max(45, Math.min(170, 100 - (ctWL - 40) * 0.08));
    const contr = Math.max(60, Math.min(220, 100 + (800 / Math.max(80, ctWW)) * 22));
    const contrastOk = ctContrastChoice === sc.idealContrast;
    const windowOk = Math.abs(ctWW - sc.idealWW) < 350 && Math.abs(ctWL - sc.idealWL) < 200;

    body.innerHTML = `
      <div class="chip-row" style="margin-bottom:12px" id="ctSimCases">
        ${CT_SCENARIOS.map((c, i) => `
          <button type="button" class="chip emerald ${i === ctCaseIdx ? 'active' : ''}" data-ct-sc="${i}">سناریو ${i + 1}: ${c.title.split('(')[0]}</button>
        `).join('')}
      </div>

      <div class="workstation-grid">
        <div class="pacs-shell">
          <div class="pacs-stage-wrap" style="background:#000">
            <div class="pacs-hud-top">
              <span class="ltr">CT PROTOCOL: ${ctContrastChoice.toUpperCase()}</span>
              <span class="ltr">WW:${ctWW} / WL:${ctWL}</span>
            </div>
            <img src="${sc.src}" alt="شبیه‌ساز CT" class="pacs-img"
              style="filter:brightness(${bright.toFixed(0)}%) contrast(${contr.toFixed(0)}%)" />
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${sc.title}</h3>
          </div>

          <div style="margin-bottom:12px">
            <strong style="font-size:12.5px">۱. انتخاب پروتکل کنتراست:</strong>
            <div class="chip-row" style="margin-top:6px" id="ctSimContrast">
              <button type="button" class="chip ${ctContrastChoice === 'ncct' ? 'active' : ''}" data-c="ncct">NCCT (بدون کنتراست)</button>
              <button type="button" class="chip ${ctContrastChoice === 'iv' ? 'active' : ''}" data-c="iv">CECT وریدی پورتال</button>
              <button type="button" class="chip ${ctContrastChoice === 'cta' ? 'active' : ''}" data-c="cta">CTA شریانی</button>
            </div>
          </div>

          <div style="margin-bottom:12px">
            <strong style="font-size:12.5px">۲. تنظیم پیش‌فرض یا دستی Window / Level:</strong>
            <div class="chip-row" style="margin-top:6px" id="ctSimPreset">
              <button type="button" class="chip" data-ww="1500" data-wl="-600">Lung (1500/-600)</button>
              <button type="button" class="chip" data-ww="400" data-wl="40">Mediastinum (400/40)</button>
              <button type="button" class="chip" data-ww="150" data-wl="65">Subdural (150/65)</button>
              <button type="button" class="chip" data-ww="350" data-wl="50">Abdomen (350/50)</button>
              <button type="button" class="chip" data-ww="1800" data-wl="400">Bone (1800/400)</button>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">
              <label style="font-size:12px">Window Width (<span class="mono">${ctWW}</span>)
                <input type="range" min="35" max="2200" value="${ctWW}" id="ctSimWW" style="width:100%;accent-color:var(--accent)">
              </label>
              <label style="font-size:12px">Window Level (<span class="mono">${ctWL}</span>)
                <input type="range" min="-700" max="600" value="${ctWL}" id="ctSimWL" style="width:100%;accent-color:var(--accent)">
              </label>
            </div>
          </div>

          <div class="callout ${contrastOk && windowOk ? 'emerald' : 'warn'}">
            <div><strong>ارزیابی پروتکل:</strong> ${contrastOk ? '✅ انتخاب کنتراست صحیح است.' : '⚠️ نوع کنتراست را بازبینی کنید!'} ${windowOk ? '✅ پنجره HU مناسب این پاتولوژی است.' : '⚠️ پنجره HU فعلی کنتراست هدف را بهینه نشان نمی‌دهد.'}</div>
            <p style="margin:6px 0 0">${sc.hint}</p>
          </div>
        </div>
      </div>
    `;

    body.querySelector('#ctSimCases').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ct-sc]');
      if (!b) return;
      ctCaseIdx = Number(b.dataset.ctSc);
      renderCtSim(body);
    });
    body.querySelector('#ctSimContrast').addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]');
      if (!b) return;
      ctContrastChoice = b.dataset.c;
      renderCtSim(body);
    });
    body.querySelector('#ctSimPreset').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ww]');
      if (!b) return;
      ctWW = Number(b.dataset.ww);
      ctWL = Number(b.dataset.wl);
      renderCtSim(body);
    });
    body.querySelector('#ctSimWW').addEventListener('input', (e) => { ctWW = Number(e.target.value); renderCtSim(body); });
    body.querySelector('#ctSimWL').addEventListener('input', (e) => { ctWL = Number(e.target.value); renderCtSim(body); });
  }

  function renderMriSim(body) {
    const tissues = [
      { name: 'CSF', t1: 3000, t2: 1500, pd: 1.0, adc: 3.0, col: '#38bdf8' },
      { name: 'چربی (Fat)', t1: 260, t2: 85, pd: 0.9, adc: 0.2, col: '#fbbf24' },
      { name: 'ماده سفید', t1: 600, t2: 80, pd: 0.72, adc: 0.8, col: '#a78bfa' },
      { name: 'ماده خاکستری', t1: 950, t2: 100, pd: 0.82, adc: 0.9, col: '#34d399' },
      { name: 'سکته حاد / ادم', t1: 1400, t2: 160, pd: 0.95, adc: 0.35, col: '#fb7185' },
    ];

    function calcSig(t) {
      let s = t.pd * (1 - Math.exp(-tr / t.t1)) * Math.exp(-te / t.t2);
      if (flairOn && t.name === 'CSF') s *= 0.05;
      if (dwiB > 0) s *= Math.exp(-(dwiB / 1000) * t.adc);
      return Math.max(0, Math.min(1, s));
    }

    let weighting = 'Mixed / Intermediate';
    if (dwiB >= 800) weighting = 'DWI (انتشار-وزن‌دار — حساس به سکته حاد)';
    else if (flairOn) weighting = 'FLAIR (T2 با سرکوب سیگنال CSF)';
    else if (tr < 900 && te < 35) weighting = 'T1-Weighted (آناتومیک: چربی سفید، CSF سیاه)';
    else if (tr > 1800 && te > 70) weighting = 'T2-Weighted (پاتولوژیک: آب و CSF سفید)';
    else if (tr > 1800 && te < 35) weighting = 'Proton Density (PD-Weighted)';

    const matchedReal = dwiB >= 800
      ? '../neurolab/media/neuroimaging/neuro_dwi_acute_stroke.jpg'
      : flairOn
        ? '../neurolab/media/neuroimaging/neuro_mri_ms_flair.jpg'
        : (tr < 900 && te < 35)
          ? '../neurolab/media/neuroimaging/neuro_normal_mri_t1_sag.jpg'
          : '../neurolab/media/neuroimaging/neuro_normal_mri_t2_ax.jpg';

    body.innerHTML = `
      <div class="workstation-grid">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">📈 شبیه‌ساز MRI: <span class="ltr mono">S ∝ PD(1 - e⁻ᵀᴿ/ᵀ¹)e⁻ᵀᴱ/ᵀ²</span></h3>
            <span class="badge indigo">${weighting}</span>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px">
            <div style="background:var(--bg-0);border:1px solid var(--border);border-radius:10px;padding:8px">
              <div style="font-size:11px;font-weight:700;color:var(--text-2);margin-bottom:4px">منحنی بازیابی T1 (<span class="ltr">Mz vs TR</span>)</div>
              <canvas id="mriT1Canvas" width="280" height="125" style="width:100%;height:auto;display:block"></canvas>
            </div>
            <div style="background:var(--bg-0);border:1px solid var(--border);border-radius:10px;padding:8px">
              <div style="font-size:11px;font-weight:700;color:var(--text-2);margin-bottom:4px">منحنی واپاشی T2 (<span class="ltr">Mxy vs TE</span>)</div>
              <canvas id="mriT2Canvas" width="280" height="125" style="width:100%;height:auto;display:block"></canvas>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px">
            ${tissues.map((t) => {
              const sig = Math.round(calcSig(t) * 100);
              return `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:3px">
                    <span>${t.name}</span>
                    <span class="mono">${sig}%</span>
                  </div>
                  <div style="height:11px;background:var(--bg-3);border-radius:999px;overflow:hidden">
                    <div style="width:${sig}%;height:100%;background:${t.col};transition:width .2s"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label style="font-size:12.5px">TR = <strong class="mono">${tr} ms</strong>
              <input type="range" min="300" max="4500" step="50" value="${tr}" id="mriSimTr" style="width:100%;accent-color:var(--accent)">
            </label>
            <label style="font-size:12.5px">TE = <strong class="mono">${te} ms</strong>
              <input type="range" min="10" max="140" step="2" value="${te}" id="mriSimTe" style="width:100%;accent-color:var(--accent)">
            </label>
          </div>

          <div class="chip-row" style="margin-top:12px" id="mriSimPresets">
            <button type="button" class="chip ${tr < 900 && !flairOn && dwiB === 0 ? 'active' : ''}" data-mri-p="t1">پیش‌فرض T1 (TR 550 / TE 18)</button>
            <button type="button" class="chip ${tr > 2000 && te > 70 && !flairOn && dwiB === 0 ? 'active' : ''}" data-mri-p="t2">پیش‌فرض T2 (TR 3500 / TE 100)</button>
            <button type="button" class="chip ${flairOn ? 'active' : ''}" data-mri-p="flair">پالس سرکوب CSF (FLAIR)</button>
            <button type="button" class="chip ${dwiB >= 800 ? 'active' : ''}" data-mri-p="dwi">گرادیان انتشار DWI (b=1000)</button>
          </div>

          <div class="callout" style="margin-top:12px;font-size:11.5px;color:var(--text-2)">
            <strong>محدودیت علمی:</strong> منحنی‌های فوق از معادله کلاسیک اسپین-اکو در 1.5T و ADC محاسبه می‌شوند و تصویر سمت چپ نمونه واقعی هم‌ارز همان سکانس است.
          </div>
        </div>

        <div class="pacs-shell">
          <div class="pacs-stage-wrap" style="background:#000">
            <div class="pacs-hud-top">
              <span class="ltr">${weighting.split('(')[0]}</span>
              <span class="ltr">TR:${tr} · TE:${te} · b:${dwiB}</span>
            </div>
            <img src="${matchedReal}" alt="MRI واقعی متناظر" class="pacs-img" />
            <div class="pacs-hud-bottom">
              <span>نمونه واقعی متناظر با وزن سکانس فعلی</span>
            </div>
          </div>
        </div>
      </div>
    `;

    // Draw T1 Recovery & T2 Decay Live Canvas Curves
    const drawCurves = () => {
      const c1 = body.querySelector('#mriT1Canvas');
      const c2 = body.querySelector('#mriT2Canvas');
      if (c1 && c1.getContext) {
        const ctx1 = c1.getContext('2d');
        const w = c1.width, h = c1.height;
        ctx1.clearRect(0, 0, w, h);
        ctx1.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx1.strokeRect(20, 8, w - 28, h - 24);
        for (const t of tissues) {
          ctx1.beginPath();
          ctx1.strokeStyle = t.col;
          ctx1.lineWidth = 1.6;
          for (let px = 0; px <= 60; px++) {
            const ms = (px / 60) * 4500;
            const yVal = 1 - Math.exp(-ms / t.t1);
            const x = 20 + (px / 60) * (w - 28);
            const y = (h - 16) - yVal * (h - 28);
            if (px === 0) ctx1.moveTo(x, y); else ctx1.lineTo(x, y);
          }
          ctx1.stroke();
        }
        const trX = 20 + (tr / 4500) * (w - 28);
        ctx1.setLineDash([4, 3]);
        ctx1.strokeStyle = '#ffffff';
        ctx1.beginPath(); ctx1.moveTo(trX, 8); ctx1.lineTo(trX, h - 16); ctx1.stroke();
        ctx1.setLineDash([]);
        ctx1.fillStyle = '#e2e8f0'; ctx1.font = '10px monospace';
        ctx1.fillText(`TR=${tr}`, Math.min(w - 54, trX + 3), 18);
      }

      if (c2 && c2.getContext) {
        const ctx2 = c2.getContext('2d');
        const w = c2.width, h = c2.height;
        ctx2.clearRect(0, 0, w, h);
        ctx2.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx2.strokeRect(20, 8, w - 28, h - 24);
        for (const t of tissues) {
          ctx2.beginPath();
          ctx2.strokeStyle = t.col;
          ctx2.lineWidth = 1.6;
          for (let px = 0; px <= 60; px++) {
            const ms = (px / 60) * 160;
            const yVal = Math.exp(-ms / t.t2);
            const x = 20 + (px / 60) * (w - 28);
            const y = (h - 16) - yVal * (h - 28);
            if (px === 0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
          }
          ctx2.stroke();
        }
        const teX = 20 + (te / 160) * (w - 28);
        ctx2.setLineDash([4, 3]);
        ctx2.strokeStyle = '#ffffff';
        ctx2.beginPath(); ctx2.moveTo(teX, 8); ctx2.lineTo(teX, h - 16); ctx2.stroke();
        ctx2.setLineDash([]);
        ctx2.fillStyle = '#e2e8f0'; ctx2.font = '10px monospace';
        ctx2.fillText(`TE=${te}`, Math.min(w - 50, teX + 3), 18);
      }
    };
    drawCurves();

    body.querySelector('#mriSimTr').addEventListener('input', (e) => { tr = Number(e.target.value); renderMriSim(body); });
    body.querySelector('#mriSimTe').addEventListener('input', (e) => { te = Number(e.target.value); renderMriSim(body); });
    body.querySelector('#mriSimPresets').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mri-p]');
      if (!b) return;
      const p = b.dataset.mriP;
      if (p === 't1') { tr = 550; te = 18; flairOn = false; dwiB = 0; }
      else if (p === 't2') { tr = 3500; te = 100; flairOn = false; dwiB = 0; }
      else if (p === 'flair') { tr = 4000; te = 105; flairOn = true; dwiB = 0; }
      else if (p === 'dwi') { tr = 3800; te = 90; flairOn = false; dwiB = 1000; }
      renderMriSim(body);
    });
  }

  function renderCarmSim(body) {
    const buildCarmVisualHtml = () => {
      const viewName =
        carmLao >= 35 && carmCra <= -20 ? 'Spider View (LAO Caudal — بهترین نما برای LM/LCx/LAD Prox)'
        : carmLao <= -20 && carmCra >= 15 ? 'RAO Cranial — بهترین نما برای Mid/Distal LAD و Diagonals'
        : carmLao >= 25 && carmCra >= 15 ? 'LAO Cranial — بازشدن سپتوم، LAD و D1 از LCx'
        : carmLao <= -20 && carmCra <= -15 ? 'RAO Caudal — بهترین نما برای LCx و Obtuse Marginal'
        : 'نمای سفارشی C-Arm';
      const laoTxt = carmLao === 0 ? 'AP (0°)' : (carmLao > 0 ? `LAO ${carmLao}°` : `RAO ${Math.abs(carmLao)}°`);
      const craTxt = carmCra === 0 ? '0°' : (carmCra > 0 ? `CRA ${carmCra}°` : `CAU ${Math.abs(carmCra)}°`);

      const ry = (carmLao * Math.PI) / 180;
      const rx = (carmCra * Math.PI) / 180;
      const proj = (x, y, z) => {
        const x1 = x * Math.cos(ry) + z * Math.sin(ry);
        const z1 = -x * Math.sin(ry) + z * Math.cos(ry);
        const y2 = y * Math.cos(rx) - z1 * Math.sin(rx);
        return [170 + x1 * 2.1, 145 + y2 * 2.1];
      };
      const pts = {
        catheterTip: proj(0, -45, 0),
        lmEnd: proj(8, -22, 10),
        ladMid: proj(16, 10, 32),
        ladDist: proj(20, 48, 42),
        d1End: proj(36, 22, 16),
        lcxMid: proj(-18, -4, -18),
        lcxDist: proj(-32, 26, -30),
        om1End: proj(-42, 14, -12),
      };
      const fillAlpha = contrastPhase < 12 ? 0.08
        : contrastPhase < 45 ? 0.1 + ((contrastPhase - 12) / 33) * 0.85
        : contrastPhase < 78 ? 0.95
        : Math.max(0.12, 0.95 - ((contrastPhase - 78) / 22) * 0.8);
      const estFfr = stenosisPct < 40 ? 0.96 : Math.max(0.45, +(1 - (stenosisPct / 100) * 0.52).toFixed(2));
      const lesRad = Math.max(0.8, 5.4 * (1 - stenosisPct / 100));

      const pos = targetVessel === 'LM' ? [(pts.catheterTip[0] + pts.lmEnd[0]) / 2, (pts.catheterTip[1] + pts.lmEnd[1]) / 2]
        : targetVessel === 'LCx' ? pts.lcxMid
        : targetVessel === 'D1' ? [(pts.ladMid[0] + pts.d1End[0]) / 2, (pts.ladMid[1] + pts.d1End[1]) / 2]
        : pts.ladMid;

      return {
        laoTxt, craTxt, estFfr,
        topBadges: `
          <span class="badge cyan ltr">${laoTxt} · ${craTxt}</span>
          <span class="badge ${estFfr < 0.8 ? 'danger' : 'emerald'} ltr">Est. FFR ≈ ${estFfr} · ${targetVessel} Stenosis ${stenosisPct}%</span>
        `,
        svgGrid: `
          <svg viewBox="0 0 340 290" style="width:100%;height:280px;background:radial-gradient(circle,#141d2e 0%,#050912 100%);border-radius:12px;border:1px solid rgba(148,179,224,0.22)">
            <circle cx="170" cy="145" r="128" fill="none" stroke="rgba(148,163,184,0.16)" stroke-dasharray="4 3"/>
            <ellipse cx="172" cy="155" rx="64" ry="74" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.08)"/>
            <path d="M 110 20 Q 150 38 ${pts.catheterTip[0]} ${pts.catheterTip[1]}" fill="none" stroke="#94a3b8" stroke-width="3.2" stroke-linecap="round"/>
            <line x1="${pts.catheterTip[0]}" y1="${pts.catheterTip[1]}" x2="${pts.lmEnd[0]}" y2="${pts.lmEnd[1]}"
              stroke="#020617" stroke-opacity="${fillAlpha}" stroke-width="${targetVessel === 'LM' ? lesRad * 2 : 7.2}" stroke-linecap="round"/>
            <path d="M ${pts.lmEnd[0]} ${pts.lmEnd[1]} Q ${(pts.lmEnd[0] + pts.ladMid[0]) / 2} ${(pts.lmEnd[1] + pts.ladMid[1]) / 2} ${pts.ladMid[0]} ${pts.ladMid[1]} L ${pts.ladDist[0]} ${pts.ladDist[1]}"
              fill="none" stroke="#cbd5e1" stroke-opacity="${fillAlpha * 0.72}" stroke-width="3.4" stroke-linecap="round"/>
            <line x1="${pts.ladMid[0]}" y1="${pts.ladMid[1]}" x2="${pts.d1End[0]}" y2="${pts.d1End[1]}"
              stroke="#cbd5e1" stroke-opacity="${fillAlpha * 0.68}" stroke-width="${targetVessel === 'D1' ? lesRad : 2.6}" stroke-linecap="round"/>
            <path d="M ${pts.lmEnd[0]} ${pts.lmEnd[1]} Q ${pts.lcxMid[0]} ${pts.lcxMid[1]} ${pts.lcxDist[0]} ${pts.lcxDist[1]}"
              fill="none" stroke="#cbd5e1" stroke-opacity="${fillAlpha * 0.7}" stroke-width="3.2" stroke-linecap="round"/>
            <line x1="${pts.lcxMid[0]}" y1="${pts.lcxMid[1]}" x2="${pts.om1End[0]}" y2="${pts.om1End[1]}"
              stroke="#cbd5e1" stroke-opacity="${fillAlpha * 0.6}" stroke-width="2.4" stroke-linecap="round"/>
            <circle cx="${pos[0]}" cy="${pos[1]}" r="9" fill="none" stroke="#f43f5e" stroke-width="1.4" stroke-dasharray="2.5 2"/>
            <text x="${pos[0] + 12}" y="${pos[1] - 4}" fill="#fda4af" font-size="10" font-family="monospace">${targetVessel} (${stenosisPct}%)</text>
            <text x="12" y="22" fill="#7dd3fc" font-size="10.5" font-family="monospace">LM</text>
            <text x="${pts.ladDist[0] + 6}" y="${pts.ladDist[1]}" fill="#7dd3fc" font-size="10.5" font-family="monospace">LAD</text>
            <text x="${pts.lcxDist[0] - 24}" y="${pts.lcxDist[1]}" fill="#7dd3fc" font-size="10.5" font-family="monospace">LCx</text>
            <text x="10" y="278" fill="#94a3b8" font-size="9.5" font-family="monospace">Contrast Bolus: ${contrastPhase}% · ${laoTxt} ${craTxt}</text>
          </svg>
          <div style="display:flex;flex-direction:column;align-items:center;gap:6px">
            <svg viewBox="0 0 160 175" style="width:100%;max-width:165px;background:#040914;border-radius:10px;border:1px solid rgba(148,179,224,0.2)">
              <rect x="42" y="92" width="76" height="10" rx="3" fill="#334155"/>
              <circle cx="80" cy="84" r="10" fill="#1e293b" stroke="#64748b"/>
              <g transform="translate(80,86) rotate(${carmLao * 0.8})">
                <path d="M -46 -25 A 52 52 0 1 1 46 -25" fill="none" stroke="#22d3ee" stroke-width="6" stroke-linecap="round"/>
                <rect x="-18" y="-66" width="36" height="14" rx="3" fill="#0ea5e9"/>
                <rect x="-12" y="48" width="24" height="14" rx="3" fill="#f59e0b"/>
              </g>
              <text x="8" y="165" fill="#7dd3fc" font-size="9" font-family="monospace">${laoTxt} / ${craTxt}</text>
            </svg>
            <div style="font-size:11px;color:var(--text-2);text-align:center">${viewName}</div>
          </div>
        `,
        calloutHtml: `
          <div class="callout ${estFfr < 0.8 ? 'danger' : 'emerald'}" style="font-size:12px">
            <strong>تفسیر همودینامیک:</strong>
            ${stenosisPct >= 70
              ? `تنگی شدید (≥70%) در ${targetVessel} با FFR تخمینی ${estFfr} (< 0.80) — از نظر فیزیولوژیک قابل‌توجه و کاندید مداخله/PCI.`
              : stenosisPct >= 50
              ? `تنگی مرزی (50–69%) در ${targetVessel} با FFR تخمینی ${estFfr} — بررسی در نماهای متعامد یا اندازه‌گیری iFR/FFR توصیه می‌شود.`
              : `تنگی خفیف (<50%) در ${targetVessel} بدون افت فشار قابل‌توجه (FFR ≈ ${estFfr}).`}
          </div>
        `,
      };
    };

    const init = buildCarmVisualHtml();
    body.innerHTML = `
      <div class="carm-grid">
        <div class="carm-stage">
          <div id="carmTopBadges" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">${init.topBadges}</div>
          <div id="carmSvgGrid" style="display:grid;grid-template-columns:1.4fr 0.85fr;gap:10px;align-items:center">${init.svgGrid}</div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:rgba(15,23,42,0.85);padding:8px 10px;border-radius:10px;border:1px solid rgba(148,179,224,0.2)">
            <button type="button" class="btn sm primary" id="carmInjectBtn">${contrastPlaying ? '⏸ مکث تزریق' : '💉 تزریق کنتراست (Cine)'}</button>
            <input type="range" id="carmContrastSlider" min="0" max="100" value="${contrastPhase}" style="flex:1;accent-color:#22d3ee" />
            <span class="mono" id="carmBolusLbl" style="font-size:11px">Bolus: ${contrastPhase}%</span>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3 class="card-title">🎛️ زوایای C-Arm و ارزیابی تنگی</h3></div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div>
              <div style="font-size:12px;font-weight:700;margin-bottom:6px">پروجکشن‌های استاندارد کاتتر:</div>
              <div class="chip-row" id="carmPresets">
                <button type="button" class="chip" data-lao="45" data-cra="-30">🕷️ Spider (LAO 45° / CAU 30°)</button>
                <button type="button" class="chip" data-lao="-30" data-cra="25">RAO 30° / CRA 25°</button>
                <button type="button" class="chip" data-lao="40" data-cra="25">LAO 40° / CRA 25°</button>
                <button type="button" class="chip" data-lao="-25" data-cra="-25">RAO 25° / CAU 25°</button>
              </div>
            </div>
            <label style="font-size:12px">
              <div style="display:flex;justify-content:space-between"><span>زاویه عرضی (RAO ← → LAO):</span><strong class="mono" id="carmLaoVal">${init.laoTxt}</strong></div>
              <input type="range" id="carmLaoSlider" min="-50" max="50" value="${carmLao}" style="width:100%;accent-color:#22d3ee" />
            </label>
            <label style="font-size:12px">
              <div style="display:flex;justify-content:space-between"><span>زاویه طولی (CAU ← → CRA):</span><strong class="mono" id="carmCraVal">${init.craTxt}</strong></div>
              <input type="range" id="carmCraSlider" min="-35" max="35" value="${carmCra}" style="width:100%;accent-color:#f59e0b" />
            </label>
            <div>
              <div style="font-size:12px;font-weight:700;margin-bottom:6px">رگ هدف و درصد تنگی لومن:</div>
              <div class="chip-row" id="carmVessels" style="margin-bottom:8px">
                ${['LM', 'LAD', 'D1', 'LCx'].map((v) => `<button type="button" class="chip ${targetVessel === v ? 'active' : ''}" data-vessel="${v}">${v}</button>`).join('')}
              </div>
              <label style="font-size:12px">
                <div style="display:flex;justify-content:space-between"><span>درصد تنگی (Diameter Stenosis):</span><strong class="mono" id="carmStenVal">${stenosisPct}%</strong></div>
                <input type="range" id="carmStenSlider" min="0" max="95" step="5" value="${stenosisPct}" style="width:100%;accent-color:#f43f5e" />
              </label>
            </div>
            <div id="carmReadoutSlot">${init.calloutHtml}</div>
          </div>
        </div>
      </div>
    `;

    const refreshCarm = () => {
      const next = buildCarmVisualHtml();
      const b1 = body.querySelector('#carmTopBadges');
      const g1 = body.querySelector('#carmSvgGrid');
      const r1 = body.querySelector('#carmReadoutSlot');
      if (b1) b1.innerHTML = next.topBadges;
      if (g1) g1.innerHTML = next.svgGrid;
      if (r1) r1.innerHTML = next.calloutHtml;
      const lv = body.querySelector('#carmLaoVal'); if (lv) lv.textContent = next.laoTxt;
      const cv = body.querySelector('#carmCraVal'); if (cv) cv.textContent = next.craTxt;
      const sv = body.querySelector('#carmStenVal'); if (sv) sv.textContent = `${stenosisPct}%`;
      const bl = body.querySelector('#carmBolusLbl'); if (bl) bl.textContent = `Bolus: ${contrastPhase}%`;
      const csl = body.querySelector('#carmContrastSlider'); if (csl) csl.value = String(contrastPhase);
    };

    body.querySelector('#carmLaoSlider').addEventListener('input', (e) => { carmLao = Number(e.target.value); refreshCarm(); });
    body.querySelector('#carmCraSlider').addEventListener('input', (e) => { carmCra = Number(e.target.value); refreshCarm(); });
    body.querySelector('#carmContrastSlider').addEventListener('input', (e) => { contrastPhase = Number(e.target.value); refreshCarm(); });
    body.querySelector('#carmStenSlider').addEventListener('input', (e) => { stenosisPct = Number(e.target.value); refreshCarm(); });

    body.querySelector('#carmPresets').addEventListener('click', (e) => {
      const b = e.target.closest('[data-lao]');
      if (!b) return;
      carmLao = Number(b.dataset.lao);
      carmCra = Number(b.dataset.cra);
      body.querySelector('#carmLaoSlider').value = String(carmLao);
      body.querySelector('#carmCraSlider').value = String(carmCra);
      refreshCarm();
    });
    body.querySelector('#carmVessels').addEventListener('click', (e) => {
      const b = e.target.closest('[data-vessel]');
      if (!b) return;
      targetVessel = b.dataset.vessel;
      body.querySelectorAll('#carmVessels .chip').forEach((ch) => ch.classList.toggle('active', ch.dataset.vessel === targetVessel));
      refreshCarm();
    });
    body.querySelector('#carmInjectBtn').addEventListener('click', (e) => {
      if (contrastPlaying) {
        clearInterval(contrastTimer);
        contrastTimer = null;
        contrastPlaying = false;
        e.currentTarget.textContent = '💉 تزریق کنتراست (Cine)';
        return;
      }
      contrastPlaying = true;
      contrastPhase = 0;
      e.currentTarget.textContent = '⏸ مکث تزریق';
      contrastTimer = setInterval(() => {
        contrastPhase = (contrastPhase + 5) % 105;
        if (simTab !== 'carm') { clearInterval(contrastTimer); contrastTimer = null; contrastPlaying = false; return; }
        refreshCarm();
      }, 140);
    });
  }

  function renderDicomSim(body) {
    body.innerHTML = `
      <div class="workstation-grid">
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="carm-dropzone" id="dcmDropZone">
            <div style="font-size:28px;margin-bottom:6px">📂</div>
            <div style="font-weight:800;font-size:14px">فایل DICOM واقعی (<span class="mono">.dcm</span>) را اینجا بکشید و رها کنید</div>
            <p style="font-size:12px;color:var(--text-2);margin:6px 0 10px">کاملاً آفلاین و محلی در مرورگر (بدون ارسال هیچ داده‌ای به سرور). از W/L واقعی، Multi-frame و خواندن مستقیم HU با ابزار ROI پشتیبانی می‌کند.</p>
            <input type="file" id="dcmFileInput" accept=".dcm,application/dicom" style="display:none" />
            <button type="button" class="btn sm primary" id="dcmPickBtn">انتخاب فایل .dcm از دستگاه</button>
          </div>
          ${dicomError ? `<div class="callout danger"><strong>⚠️ خطا در خواندن فایل DICOM:</strong> ${dicomError}</div>` : ''}
          <div id="dcmPacsHost"></div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">🏷️ متادیتا و پارامترهای DICOM</h3>
            <span class="badge cyan ltr">${parsedDicom ? (parsedDicom.meta.Modality || 'DCM') : 'Waiting'}</span>
          </div>
          ${parsedDicom ? `
            <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px">
              ${parsedDicom.frames > 1 ? `
                <label style="font-size:12px">
                  <div style="display:flex;justify-content:space-between"><span>فریم (Multi-frame):</span><strong class="mono">${dicomFrameIdx + 1} / ${parsedDicom.frames}</strong></div>
                  <input type="range" id="dcmFrameSlider" min="0" max="${parsedDicom.frames - 1}" value="${dicomFrameIdx}" style="width:100%;accent-color:#22d3ee" />
                </label>
              ` : ''}
              <label style="font-size:12px">
                <div style="display:flex;justify-content:space-between"><span>DICOM Window Center (WL):</span><strong class="mono">${dicomWL}</strong></div>
                <input type="range" id="dcmWlSlider" min="${Math.floor(parsedDicom.minHu)}" max="${Math.ceil(parsedDicom.maxHu)}" value="${dicomWL}" style="width:100%;accent-color:#22d3ee" />
              </label>
              <label style="font-size:12px">
                <div style="display:flex;justify-content:space-between"><span>DICOM Window Width (WW):</span><strong class="mono">${dicomWW}</strong></div>
                <input type="range" id="dcmWwSlider" min="10" max="${Math.max(400, Math.ceil(parsedDicom.maxHu - parsedDicom.minHu) * 2)}" value="${dicomWW}" style="width:100%;accent-color:#06b6d4" />
              </label>
            </div>
            <table class="data-table">
              <tbody>
                <tr><td>ابعاد ماتریس</td><td class="mono">${parsedDicom.cols} × ${parsedDicom.rows} (${parsedDicom.frames} فریم)</td></tr>
                <tr><td>محدوده پیکسل (HU/SI)</td><td class="mono">${parsedDicom.minHu.toFixed(0)} .. ${parsedDicom.maxHu.toFixed(0)}</td></tr>
                ${Object.entries(parsedDicom.meta).map(([k, v]) => `<tr><td class="ltr">${k}</td><td class="mono ltr">${String(v)}</td></tr>`).join('')}
              </tbody>
            </table>
          ` : `
            <div class="callout cyan" style="font-size:12.5px">
              <strong>نحوه استفاده:</strong>
              <ul style="margin:6px 0 0;padding-right:18px;display:flex;flex-direction:column;gap:4px">
                <li>یک فایل <span class="mono">.dcm</span> غیرفشرده (Explicit یا Implicit Little Endian) را در کادر کنار رها کنید.</li>
                <li>پس از بارگذاری، با ابزار <strong>⭕ ROI</strong> می‌توانید میانگین واقعی <strong>Hounsfield Unit (HU)</strong> هر بافت را اندازه بگیرید!</li>
              </ul>
            </div>
          `}
        </div>
      </div>
    `;

    const dz = body.querySelector('#dcmDropZone');
    const fi = body.querySelector('#dcmFileInput');
    const pickBtn = body.querySelector('#dcmPickBtn');

    const loadDicomFile = async (file) => {
      if (!file) return;
      dicomError = '';
      try {
        const buf = await file.arrayBuffer();
        parsedDicom = parseDicomArrayBuffer(buf);
        dicomFrameIdx = 0;
        dicomWW = parsedDicom.defaultWW;
        dicomWL = parsedDicom.defaultWL;
        renderDicomSim(body);
      } catch (err) {
        parsedDicom = null;
        dicomError = err?.message || 'خطای نامشخص در پردازش فایل DICOM.';
        renderDicomSim(body);
      }
    };

    pickBtn.addEventListener('click', () => fi.click());
    fi.addEventListener('change', () => loadDicomFile(fi.files[0]));
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      loadDicomFile(e.dataTransfer.files[0]);
    });

    if (parsedDicom) {
      const rendered = parsedDicom.renderFrameDataUrl(dicomFrameIdx, dicomWW, dicomWL);
      dicomPacs = createPacsViewport(body.querySelector('#dcmPacsHost'), {
        src: rendered.dataUrl,
        dicomValues: rendered.values,
        dicomDims: { cols: parsedDicom.cols, rows: parsedDicom.rows },
        pixelSpacing: parsedDicom.pixelSpacing,
        hudTopLeft: `DICOM · ${parsedDicom.meta.Modality || 'IMG'}`,
        hudTopRight: `${parsedDicom.cols}×${parsedDicom.rows}`,
        hudBottomLeft: parsedDicom.meta.StudyDescription || parsedDicom.meta.SeriesDescription || 'Local Study',
      });

      const refreshDcmCanvas = () => {
        const next = parsedDicom.renderFrameDataUrl(dicomFrameIdx, dicomWW, dicomWL);
        if (dicomPacs) {
          dicomPacs.update({
            src: next.dataUrl,
            dicomValues: next.values,
            dicomDims: { cols: parsedDicom.cols, rows: parsedDicom.rows },
            pixelSpacing: parsedDicom.pixelSpacing,
          });
        }
      };

      body.querySelector('#dcmFrameSlider')?.addEventListener('input', (e) => {
        dicomFrameIdx = Number(e.target.value);
        renderDicomSim(body);
      });
      body.querySelector('#dcmWlSlider')?.addEventListener('input', (e) => {
        dicomWL = Number(e.target.value);
        e.target.previousElementSibling.querySelector('strong').textContent = String(dicomWL);
        refreshDcmCanvas();
      });
      body.querySelector('#dcmWwSlider')?.addEventListener('input', (e) => {
        dicomWW = Number(e.target.value);
        e.target.previousElementSibling.querySelector('strong').textContent = String(dicomWW);
        refreshDcmCanvas();
      });
    }
  }

  render();
}
