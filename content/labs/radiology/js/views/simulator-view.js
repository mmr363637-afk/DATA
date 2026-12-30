// RadioLab Studio — Section F: Interactive Radiology Simulator v2
// 1. X-Ray Parameters (kVp, mAs, Projection PA/AP/Lat, SID 100/180cm, Anti-Scatter Grid, Anode Heel Effect, Collimation)
// 2. CT Protocol & HU Windowing Clinical Simulator
// 3. MRI Pulse Sequence (TR, TE, FLAIR IR, DWI b-value) + Live Canvas T1 Recovery & T2 Decay Curves

export function renderSimulatorView(container, ctx) {
  let simTab = 'xray'; // 'xray' | 'ct' | 'mri'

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
            <button type="button" class="chip" data-sim-go="ultrasound" style="border-color:rgba(6,182,212,0.5);color:var(--accent-1)">📡 سونوگرافی 2D (۳۰۰ ویدیو زنده) ↗</button>
          </div>
        </div>
      </div>
      <div id="simBody"></div>
    `;

    const body = container.querySelector('#simBody');
    if (simTab === 'xray') renderXraySim(body);
    else if (simTab === 'ct') renderCtSim(body);
    else renderMriSim(body);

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

  render();
}
