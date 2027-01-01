// RadioLab Studio — Section I: Live Real-Video 2D Ultrasound Workstation (300 Clinical Cineloops · v3.1)
// Zero-jitter video updates (no DOM rebuild on INSPECT/Pin/Reasoning clicks),
// Morphing Body Probe Placement, Calibrated Physics Caliper (48/160/180mm), TGC Depth Control,
// 3-Step Clinical Diagnostic Reasoning on all 300 cases, and Windowed Case List for instant load.

import { store } from '../core/state.js?v=4.0';

const STORAGE_KEY = 'radiolab_us_progress_v2';

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveProgress(prog) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prog));
  } catch { /* ignore */ }
}

// Pixel-exact Same-Frame Acoustic Tissue & Edge-Enhanced map
function renderSameFrameTissueMap(videoEl, outCanvas, mirrorOn) {
  if (!videoEl || !outCanvas || !videoEl.videoWidth || !videoEl.videoHeight) return false;
  const w = videoEl.videoWidth;
  const h = videoEl.videoHeight;
  outCanvas.width = w;
  outCanvas.height = h;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  ctx.save();
  if (mirrorOn) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(videoEl, 0, 0, w, h);
  ctx.restore();

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const lum = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    lum[p] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const i = p * 4;
      const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
      const maxC = Math.max(r0, g0, b0);
      const minC = Math.min(r0, g0, b0);
      if (maxC - minC > 28 && maxC > 55) {
        d[i] = Math.min(255, r0 * 1.15);
        d[i + 1] = Math.min(255, g0 * 1.15);
        d[i + 2] = Math.min(255, b0 * 1.15);
        continue;
      }

      const v = lum[p];
      const gx = Math.abs(lum[p + 1] - lum[p - 1]);
      const gy = Math.abs(lum[p + w] - lum[p - w]);
      const edge = Math.min(255, (gx + gy) * 1.35);

      if (v < 26) {
        d[i] = 6 + (edge >> 3);
        d[i + 1] = 28 + (v >> 1) + (edge >> 2);
        d[i + 2] = 58 + v + (edge >> 1);
      } else if (v < 95) {
        const t = (v - 26) / 69;
        d[i] = Math.min(255, Math.round(70 + t * 125 + edge * 0.35));
        d[i + 1] = Math.min(255, Math.round(38 + t * 72 + edge * 0.25));
        d[i + 2] = Math.min(255, Math.round(28 + t * 38 + edge * 0.15));
      } else if (v < 170) {
        const t = (v - 95) / 75;
        d[i] = Math.min(255, Math.round(195 + t * 55));
        d[i + 1] = Math.min(255, Math.round(150 + t * 75));
        d[i + 2] = Math.min(255, Math.round(78 + t * 90));
      } else {
        d[i] = Math.min(255, 225 + (edge >> 3));
        d[i + 1] = 248;
        d[i + 2] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return true;
}

const TONE_HEX = {
  sky: { bg: '#0284c7', border: '#7dd3fc', glow: 'rgba(56,189,248,0.55)' },
  amber: { bg: '#d97706', border: '#fcd34d', glow: 'rgba(251,191,36,0.6)' },
  emerald: { bg: '#059669', border: '#6ee7b7', glow: 'rgba(52,211,153,0.55)' },
};

export function renderUltrasoundView(container, ctx) {
  const payload = ctx.ultrasoundCases || { cases: [], categories: [] };
  const allCases = Array.isArray(payload.cases) ? payload.cases : [];
  const categories = Array.isArray(payload.categories) ? payload.categories : [];

  if (!allCases.length) {
    container.innerHTML = `<div class="callout warn"><strong>در حال آماده‌سازی کیس‌های ویدیویی سونوگرافی...</strong> داده‌ای یافت نشد.</div>`;
    return;
  }

  let activeCat = 'all';
  let statusFilter = 'all'; // 'all' | 'normal' | 'pathological'
  let reviewFilter = 'all'; // 'all' | 'unsolved' | 'wrong'
  let diffFilter = 'all';   // 'all' | 'Core' | 'Intermediate' | 'Advanced'
  let searchQuery = '';
  let visibleLimit = 60;
  let filtered = [...allCases];
  let activeCaseIdx = 0;
  let progress = loadProgress();

  // Viewport & PACS physics state
  let viewTab = 'live'; // 'live' | 'compare' | 'dualloop'
  let dualActivePane = 'primary'; // 'primary' | 'normal'
  let morningMode = false;
  let playbackRate = 1;
  let gainVal = 105;
  let contrastVal = 112;
  let tgcFarVal = 0; // -40..+40% far-field TGC compensation
  let invertOn = false;
  let mirrorOn = false;
  let showAnnotations = true;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let compareSplit = 50;
  let caliperMode = false;
  let caliperPts = [];
  let activeInspectIdx = 0;
  let activeReasoningStep = 0; // 0..2 for 3-step clinical reasoning

  function findMatchingNormal(c) {
    const normals = allCases.filter((x) => x.status === 'normal' && x.id !== c.id);
    if (!normals.length) return allCases[0];
    const sameCat = normals.filter((x) => x.category === c.category);
    const pool = sameCat.length ? sameCat : normals;
    // Prefer matching window keyword if possible
    const winKey = String(c.window || '').split(' ')[0].toLowerCase();
    const byWin = pool.find((x) => String(x.window || '').toLowerCase().includes(winKey));
    return byWin || pool[0];
  }

  function getProbeInfo(c) {
    if (c.probe && typeof c.probe === 'object') return c.probe;
    return {
      type: 'curvilinear',
      name: String(c.probe || 'Curvilinear (2–5 MHz)'),
      shortName: String(c.probe || 'Curvilinear'),
      photo: 'media/anatomy_ref/probe_curvilinear.jpg',
      footprint: 'Wide curved footprint',
      frequency: '2–5 MHz',
      depthCm: '14–22 cm',
    };
  }

  function getBodyPlacement(c) {
    return c.bodyPlacement || {
      windowLabel: c.window || 'Standard POCUS Window',
      regionLabel: 'Torso',
      x: 50,
      y: 52,
      angleDeg: 0,
      markerDirection: "Towards patient's right or head",
      patientPosition: 'Supine',
      scanTip: 'Align probe orientation marker with clinical convention.',
    };
  }

  function getCaliperDepthMm(c) {
    if (c.caliperMaxDepthMm) return Number(c.caliperMaxDepthMm);
    const pt = getProbeInfo(c).type;
    if (pt === 'linear') return 48;
    if (pt === 'endocavitary') return 90;
    if (pt === 'phased') return 160;
    return 180;
  }

  function isCaseCompleted(cId) {
    const p = progress[cId];
    return Boolean(p && (p.step3Done || p.answeredLegacy));
  }

  function isCaseCorrect(cId) {
    const p = progress[cId];
    return Boolean(p && p.correct);
  }

  function applyFilter() {
    const q = searchQuery.trim().toLowerCase();
    filtered = allCases.filter((c) => {
      if (activeCat !== 'all' && c.category !== activeCat) return false;
      if (statusFilter !== 'all' && (c.status || 'pathological') !== statusFilter) return false;
      if (diffFilter !== 'all' && (c.difficulty || 'Intermediate') !== diffFilter) return false;
      if (reviewFilter === 'unsolved' && isCaseCompleted(c.id)) return false;
      if (reviewFilter === 'wrong' && (!progress[c.id] || progress[c.id].correct)) return false;
      if (!q) return true;
      const probeTxt = typeof c.probe === 'object' ? `${c.probe.name} ${c.probe.shortName}` : String(c.probe || '');
      const bpTxt = c.bodyPlacement ? `${c.bodyPlacement.windowLabel} ${c.bodyPlacement.regionLabel}` : '';
      return `${c.title} ${c.diagnosis} ${c.vignette} ${c.window} ${c.protocolTag || ''} ${c.sourceTitle} ${probeTxt} ${bpTxt}`.toLowerCase().includes(q);
    });
    if (!filtered.length) filtered = [allCases[0]];
    if (activeCaseIdx >= filtered.length) activeCaseIdx = 0;
  }

  function currentCase() {
    return filtered[activeCaseIdx] || allCases[0];
  }

  function countSolved() {
    const ids = Object.keys(progress);
    const attempted = ids.filter((id) => isCaseCompleted(id)).length;
    const correct = ids.filter((id) => isCaseCorrect(id)).length;
    return { attempted, correct };
  }

  function getInspectItems(c) {
    const anns = Array.isArray(c.annotations) ? c.annotations : [];
    const probe = getProbeInfo(c);
    const bp = getBodyPlacement(c);
    return [
      ...anns.map((a, idx) => ({
        annIdx: idx,
        label: a.label,
        role: a.role || 'landmark',
        tone: a.tone || 'sky',
        detail: a.desc || '',
      })),
      {
        annIdx: -1,
        label: `پنجره و پروب: ${bp.windowLabel}`,
        role: 'probe',
        tone: 'sky',
        detail: `پروب ${probe.name} · عمق کالیبره ${getCaliperDepthMm(c)}mm · ${bp.markerDirection} · وضعیت: ${bp.patientPosition}. ${bp.scanTip}`,
      },
    ];
  }

  // Initial shell build (only re-runs when changing filters or leaving/entering route; case changes update smoothly!)
  function renderShell() {
    applyFilter();
    const normalCount = allCases.filter((x) => x.status === 'normal').length;
    const pathCount = allCases.length - normalCount;
    const solved = countSolved();

    container.innerHTML = `
      <div class="section-hero morph-enter">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px">
          <div>
            <span class="badge cyan">Real Clinical Cineloops · 3-Step Reasoning · Morph Workstation v3.1</span>
            <h1 style="margin-top:8px">I. کارگاه سونوگرافی و اکوکاردیوگرافی زنده (<span class="mono">${allCases.length}</span> کیس ویدیویی واقعی)</h1>
            <p>مجهز به <strong>استدلال بالینی ۳ مرحله‌ای</strong> برای تمام ${allCases.length} کیس، مدل آناتومی بدن با <strong>انتقال Morph پروب</strong>، خط‌کش کالیپر کالیبره‌شده بر پایه فیزیک پروب، تنظیم عمقی <strong>TGC</strong> و نشانگرهای همگام با <strong>INSPECT</strong>.</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <div class="mode-switch" role="group" aria-label="فیلتر طبیعی یا پاتولوژیک">
              <button type="button" class="mode-btn ${statusFilter === 'all' ? 'active' : ''}" data-us-status="all">همه (${allCases.length})</button>
              <button type="button" class="mode-btn ${statusFilter === 'normal' ? 'active' : ''}" data-us-status="normal">طبیعی (${normalCount})</button>
              <button type="button" class="mode-btn ${statusFilter === 'pathological' ? 'active' : ''}" data-us-status="pathological">پاتولوژیک (${pathCount})</button>
            </div>
            <span class="badge emerald" id="usSolvedBadge">حل‌شده: <strong class="mono">${solved.attempted}/${allCases.length}</strong></span>
            <button type="button" class="btn sm ${morningMode ? 'primary' : ''}" id="usMorningBtn" title="نمای تمام‌عرض برای ارائه مورنینگ">🖥️ ارائه مورنینگ</button>
            <button type="button" class="btn sm" id="usRandomBtn">🎲 تصادفی</button>
          </div>
        </div>

        <div class="chip-row" style="margin-top:10px" id="usCatChips">
          <button type="button" class="chip ${activeCat === 'all' ? 'active' : ''}" data-us-cat="all">همه (${allCases.length})</button>
          ${categories.map((cat) => {
            const cnt = allCases.filter((x) => x.category === cat.id).length;
            return `<button type="button" class="chip ${activeCat === cat.id ? 'active' : ''}" data-us-cat="${cat.id}">${cat.label.split('(')[0].trim()} (${cnt})</button>`;
          }).join('')}
        </div>

        <!-- Secondary Student Filters: Progress & Difficulty -->
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center">
          <span style="font-size:11px;color:var(--text-2);font-weight:700">فیلتر مطالعه:</span>
          ${[
            ['all', 'همه'],
            ['unsolved', 'حل‌نشده‌ها'],
            ['wrong', 'غلط‌زده‌ها (مرور)'],
          ].map(([id, lbl]) => `
            <button type="button" class="chip ${reviewFilter === id ? 'active' : ''}" data-us-rev="${id}" style="font-size:11px;padding:4px 9px">${lbl}</button>
          `).join('')}
          <span style="font-size:11px;color:var(--text-2);font-weight:700;margin-right:6px">سطح:</span>
          ${['all', 'Core', 'Intermediate', 'Advanced'].map((d) => `
            <button type="button" class="chip ${diffFilter === d ? 'active' : ''}" data-us-diff="${d}" style="font-size:11px;padding:4px 9px">${d === 'all' ? 'همه سطوح' : d}</button>
          `).join('')}
        </div>
      </div>

      <div class="us-workstation-grid">
        <!-- Column 1: Probe Placement (visible immediately!) + Vignette + Windowed Case List -->
        <div style="display:flex;flex-direction:column;gap:10px">
          <div class="card" id="usProbePlacementCard" data-morph-id="probe-card">
            <div class="card-header" style="margin-bottom:6px">
              <h3 class="card-title">📍 محل پروب روی بدن و نوع پروب</h3>
              <span class="badge emerald ltr" id="usProbeBadge">--</span>
            </div>
            <div style="display:grid;grid-template-columns:116px 1fr;gap:10px;align-items:start">
              <!-- Real anatomical torso model with Morphing gliding probe marker -->
              <div style="position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--border);background:#ffffff" id="usBodyModelBox">
                <img id="usBodyModelImg" src="media/anatomy_ref/body_torso_ref.jpg" alt="محل قرارگیری پروب روی مدل آناتومی بدن" style="width:100%;height:auto;display:block;transition:opacity 0.22s ease" />
                <div class="morph-body-probe" id="usMorphBodyProbe" style="left:50%;top:50%;transform:translate(-50%,-50%) rotate(0deg)">
                  <div class="morph-body-probe-ring"></div>
                  <div style="width:24px;height:7px;border-radius:4px;background:linear-gradient(90deg,#facc15 0%,#0284c7 40%,#0284c7 100%);border:1.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.65)" title="نقطه زرد = Probe Marker"></div>
                </div>
                <div id="usBodyRegionTag" style="position:absolute;bottom:4px;left:4px;right:4px;background:rgba(2,6,23,0.84);color:#e2e8f0;font-size:9.5px;text-align:center;padding:2px 4px;border-radius:6px" class="ltr">--</div>
              </div>

              <div style="display:flex;flex-direction:column;gap:5px;font-size:11px;line-height:1.5">
                <div style="border-radius:9px;overflow:hidden;border:1px solid var(--border);background:#ffffff;padding:3px">
                  <img id="usProbePhoto" class="morph-probe-transducer-img" src="media/anatomy_ref/probe_curvilinear.jpg" alt="Transducer" style="width:100%;height:72px;object-fit:contain;display:block" />
                </div>
                <div style="font-weight:800;color:var(--text-1)" class="ltr" id="usProbeName">--</div>
                <div style="font-size:10.5px;color:var(--text-2)" class="ltr" id="usProbeSpec">--</div>
                <div style="background:var(--bg-2);border:1px solid var(--border);border-radius:8px;padding:5px 7px;font-size:10.5px;line-height:1.5" id="usProbeOrientBox">--</div>
              </div>
            </div>
            <p style="font-size:11px;color:var(--text-2);margin:6px 0 0;line-height:1.5" id="usScanTip">--</p>
          </div>

          <div class="card" id="usVignetteCard">
            <div class="card-header" style="margin-bottom:5px">
              <h3 class="card-title">🩺 شرح حال بالینی بیمار</h3>
              <span class="badge indigo ltr" id="usWindowBadge">--</span>
            </div>
            <p style="font-size:12px;line-height:1.65;color:var(--text-1);margin:0 0 6px" id="usVignetteText">--</p>
            <div style="display:flex;flex-wrap:wrap;gap:5px;font-size:10.5px;color:var(--text-2)" id="usMetaBadges"></div>
          </div>

          <div class="card">
            <div class="card-header" style="margin-bottom:6px">
              <h3 class="card-title">🗂️ فهرست کیس‌ها (<span class="mono" id="usFilteredCount">${filtered.length}</span>)</h3>
              <span class="mono" style="font-size:11px;color:var(--text-2)" id="usIndexCounter">1 / ${filtered.length}</span>
            </div>
            <input type="search" id="usSearchInput" value="${searchQuery.replace(/"/g, '&quot;')}" placeholder="جستجو (ریه، کلیه، صفرا، جنین، چشم، eFAST...)"
              style="width:100%;padding:7px 10px;border-radius:10px;border:1px solid var(--border);background:var(--bg-2);color:var(--text-1);font-size:11.5px;margin-bottom:6px" />
            <div id="usCaseList" style="max-height:175px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;padding-left:2px"></div>
            <button type="button" class="btn sm" id="usShowMoreBtn" style="display:none;margin-top:6px;width:100%">نمایش موارد بیشتر...</button>
          </div>
        </div>

        <!-- Column 2: Real Clinical Video PACS Viewport + Non-Reloading Annotations & Caliper & TGC -->
        <div class="card" style="padding:12px" data-morph-id="video-stage-card">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="badge cyan" id="usStatusBadge">Pathology</span>
              <strong style="font-size:13px" id="usCaseHeading">--</strong>
            </div>
            <div style="display:flex;gap:5px">
              <button type="button" class="btn sm" id="usPrevBtn" title="کیس قبلی">◀ قبلی</button>
              <button type="button" class="btn sm" id="usNextBtn" title="کیس بعدی">بعدی ▶</button>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;background:var(--bg-2);padding:4px;border-radius:10px;border:1px solid var(--border)">
            <button type="button" class="btn sm emerald" id="usTabLiveBtn" style="width:100%">▶ پخش زنده</button>
            <button type="button" class="btn sm" id="usTabCompareBtn" style="width:100%">◧ تفکیک بافت فریم</button>
            <button type="button" class="btn sm" id="usTabDualLoopBtn" style="width:100%">◫ مقایسه دوگانه نرمال</button>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-bottom:8px;padding:6px 8px;background:var(--bg-2);border:1px solid var(--border);border-radius:10px">
            <button type="button" class="btn sm primary" id="usPlayBtn">⏸ مکث (Space)</button>
            <button type="button" class="btn sm" id="usPrevFrameBtn" title="یک فریم عقب">◀ 1f</button>
            <button type="button" class="btn sm" id="usNextFrameBtn" title="یک فریم جلو">▶ 1f</button>
            <div style="display:flex;gap:3px" id="usSpeedBtns">
              ${[0.25, 0.5, 1, 1.5].map((sp) => `
                <button type="button" class="btn sm ${playbackRate === sp ? 'emerald' : ''}" data-us-speed="${sp}">${sp}×</button>
              `).join('')}
            </div>
            <button type="button" class="btn sm emerald" id="usToggleAnnBtn">🏷️ نشانگرها (3)</button>
            <button type="button" class="btn sm" id="usZoomInBtn" title="بزرگ‌نمایی">🔍+</button>
            <button type="button" class="btn sm" id="usZoomOutBtn" title="کوچک‌نمایی">🔍−</button>
            <button type="button" class="btn sm" id="usInvertBtn" title="معکوس خاکستری">🌓 نگاتیو</button>
            <button type="button" class="btn sm" id="usMirrorBtn" title="وارونه‌سازی پروب‌مارکر">↔️ پروب‌مارکر</button>
            <button type="button" class="btn sm" id="usCaliperBtn" title="خط‌کش کالیپر کالیبره‌شده">📏 کالیپر</button>
            <button type="button" class="btn sm" id="usSnapBtn" title="ذخیره تصویر فریم فعلی">📸 فریم PNG</button>
            <button type="button" class="btn sm" id="usResetBtn">↺ ریست</button>
          </div>

          <div id="usDualWrap" style="display:none;margin-bottom:8px;border-radius:12px;overflow:hidden;border:1px solid var(--border)">
            <div class="us-dual-grid">
              <div class="us-dual-pane active" id="usDualPrimaryPane">
                <span class="us-dual-badge" id="usDualPrimaryTag">کیس فعلی</span>
                <video id="usDualPrimaryVideo" autoplay loop muted playsinline preload="metadata"></video>
              </div>
              <div class="us-dual-pane" id="usDualNormalPane">
                <span class="us-dual-badge" id="usDualNormalTag" style="border-color:#10b981;color:#6ee7b7">مرجع نرمال هم‌دسته</span>
                <video id="usDualNormalVideo" autoplay loop muted playsinline preload="metadata"></video>
              </div>
            </div>
            <div class="us-frame-bar">
              <span style="font-size:11px;color:var(--text-2)" id="usDualCompareInfo">هر دو کلیپ همزمان در حال پخش هستند؛ روی هر کادر کلیک کنید تا هایلایت فعال جابجا شود.</span>
            </div>
          </div>

          <div id="usVideoStage" style="position:relative;width:100%;aspect-ratio:4/3;background:#020617;border-radius:12px;overflow:hidden;border:1px solid var(--border);user-select:none;touch-action:none;cursor:default">
            <video id="usCineVideo" autoplay loop muted playsinline disableRemotePlayback preload="metadata" crossorigin="anonymous"
              style="width:100%;height:100%;object-fit:contain;display:block;transform-origin:center center;transition:transform 0.08s linear"></video>

            <!-- TGC Depth Gain Compensation Overlay (Near-to-Far Acoustic Gain) -->
            <div id="usTgcOverlay" style="position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;opacity:0"></div>

            <!-- Same-Frame Tissue & Edge Map -->
            <div id="usCompareOverlay" style="display:none;position:absolute;inset:0;pointer-events:none;overflow:hidden;clip-path:inset(0 50% 0 0)">
              <canvas id="usTissueCanvas" style="width:100%;height:100%;object-fit:contain;display:block;transform-origin:center center"></canvas>
              <div style="position:absolute;bottom:10px;left:10px;background:rgba(245,158,11,0.92);color:#020617;font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:999px">تفکیک بافتی همان فریم</div>
            </div>

            <div id="usCompareDivider" style="display:none;position:absolute;top:0;bottom:0;left:50%;width:2px;background:#facc15;box-shadow:0 0 12px rgba(250,204,21,0.85);pointer-events:none">
              <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:34px;height:34px;border-radius:50%;background:#ffffff;color:#020617;font-weight:900;font-size:14px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,0.6);border:2px solid #facc15">↔</div>
              <div style="position:absolute;bottom:10px;left:12px;background:rgba(2,6,23,0.82);color:#38bdf8;font-size:10.5px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap;border:1px solid rgba(56,189,248,0.35)">B-Mode خام</div>
            </div>

            <!-- Interactive Annotation Layer (updates WITHOUT touching <video>) -->
            <div id="usAnnotationLayer" style="position:absolute;inset:0;pointer-events:none;transform-origin:center center"></div>

            <!-- Caliper Overlay -->
            <div id="usCaliperLayer" style="position:absolute;inset:0;pointer-events:none"></div>

            <!-- Live Physics HUD -->
            <div style="position:absolute;top:8px;left:10px;display:flex;gap:6px;pointer-events:none;flex-wrap:wrap" id="usLiveHud"></div>
            <div style="position:absolute;bottom:8px;right:10px;background:rgba(2,6,23,0.78);color:#cbd5e1;font-size:10.5px;padding:2px 8px;border-radius:8px;pointer-events:none" class="mono ltr" id="usTimeHud">
              0.0s / 0.0s
            </div>
          </div>

          <div id="usCompareNote" class="callout cyan" style="display:none;margin-top:8px;font-size:11.5px;padding:7px 10px">
            <strong>The same frame, two views:</strong> مستقیماً روی تصویر بکشید تا فریم خام سونوگرافی را با نقشه تفکیک بافتیِ <strong>دقیقاً همان فریم</strong> مقایسه کنید.
          </div>

          <!-- Frame Scrubber + Gain / Contrast / TGC Far-Field Controls -->
          <div style="margin-top:8px;display:flex;flex-direction:column;gap:8px;background:var(--bg-2);border:1px solid var(--border);border-radius:10px;padding:9px 11px">
            <div style="display:flex;align-items:center;gap:10px">
              <span style="font-size:11.5px;font-weight:700;min-width:92px">🎞️ اسکرابر فریم</span>
              <input type="range" id="usFrameSlider" min="0" max="1000" value="0" style="flex:1;accent-color:#06b6d4" />
              <span class="mono" id="usFrameVal" style="font-size:11px;min-width:44px;text-align:left">0%</span>
            </div>

            <div id="usCompareSliderRow" style="display:none;align-items:center;gap:10px">
              <span style="font-size:11.5px;font-weight:700;min-width:92px">◧ جداکننده فریم</span>
              <input type="range" id="usCompareSlider" min="0" max="100" value="50" style="flex:1;accent-color:#facc15" />
              <span class="mono" id="usCompareTxt" style="font-size:11px;min-width:44px;text-align:left">50%</span>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px">
              <label style="display:flex;flex-direction:column;gap:3px;font-size:11px">
                <div style="display:flex;justify-content:space-between"><span>☀️ گین (Gain)</span><span class="mono" id="usGainTxt">${gainVal}%</span></div>
                <input type="range" id="usGainSlider" min="55" max="190" value="${gainVal}" style="width:100%;accent-color:#38bdf8" />
              </label>
              <label style="display:flex;flex-direction:column;gap:3px;font-size:11px">
                <div style="display:flex;justify-content:space-between"><span>🎚️ کنتراست</span><span class="mono" id="usContrastTxt">${contrastVal}%</span></div>
                <input type="range" id="usContrastSlider" min="60" max="210" value="${contrastVal}" style="width:100%;accent-color:#38bdf8" />
              </label>
              <label style="display:flex;flex-direction:column;gap:3px;font-size:11px">
                <div style="display:flex;justify-content:space-between"><span>📶 TGC عمقی (Far)</span><span class="mono" id="usTgcTxt">${tgcFarVal}%</span></div>
                <input type="range" id="usTgcSlider" min="-35" max="55" value="${tgcFarVal}" style="width:100%;accent-color:#06b6d4" />
              </label>
            </div>
          </div>

          <div style="margin-top:8px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:11px;color:var(--text-2)" id="usFooterMeta"></div>
        </div>

        <!-- Column 3: Synced INSPECT Panel + 3-Step Clinical Reasoning Engine + Reference -->
        <div style="display:flex;flex-direction:column;gap:10px">
          <div class="card" id="usInspectCard">
            <div class="card-header" style="margin-bottom:6px">
              <h3 class="card-title">🔎 INSPECT · ساختارهای تصویر</h3>
              <span class="badge" id="usInspectBadge">همگام با نشانگر</span>
            </div>
            <div id="usInspectBody"></div>
          </div>

          <div class="card" id="usReasoningCard" data-morph-id="reasoning-card">
            <div class="card-header" style="margin-bottom:8px">
              <h3 class="card-title">🧠 استدلال بالینی ۳ مرحله‌ای (OSCE)</h3>
              <span class="badge warn" id="usQuizStatusBadge">گام ۱ از ۳</span>
            </div>
            <div id="usReasoningBody"></div>
          </div>

          <div class="card">
            <div class="card-header" style="margin-bottom:6px">
              <h3 class="card-title">📖 نمای مرجع نرمال این دسته</h3>
              <span class="badge">Reference</span>
            </div>
            <div style="border-radius:10px;overflow:hidden;border:1px solid var(--border);background:#020617">
              <img id="usRefImg" src="" alt="نمای مرجع نرمال" style="width:100%;height:102px;object-fit:cover;display:block" />
            </div>
          </div>
        </div>
      </div>
    `;

    bindShellEvents();
    renderCaseList();
    loadActiveCaseIntoUI(true);
  }

  function renderCaseList() {
    applyFilter();
    const listEl = container.querySelector('#usCaseList');
    const cntEl = container.querySelector('#usFilteredCount');
    const idxEl = container.querySelector('#usIndexCounter');
    const moreBtn = container.querySelector('#usShowMoreBtn');
    const isExamMode = store.state.mode === 'exam';
    if (cntEl) cntEl.textContent = String(filtered.length);
    if (idxEl) idxEl.textContent = `${activeCaseIdx + 1} / ${filtered.length}`;
    if (!listEl) return;

    const slice = filtered.slice(0, Math.max(visibleLimit, activeCaseIdx + 12));
    listEl.innerHTML = slice.map((item, i) => {
      const st = progress[item.id];
      const badge = isCaseCompleted(item.id)
        ? (st.correct ? '✅' : '⚠️')
        : (item.status === 'normal' ? '🟢' : '▶');
      const displayTitle = isExamMode && !isCaseCompleted(item.id)
        ? `کیس بالینی #${item.id.replace('us-', '')} · ${item.window}`
        : item.title;
      return `
        <button type="button" class="layer-item ${i === activeCaseIdx ? 'active' : ''}" data-us-idx="${i}" style="text-align:right;padding:6px 8px;font-size:11.5px;display:flex;align-items:center;gap:6px">
          <span>${badge}</span>
          <span style="flex:1;line-height:1.4">${displayTitle}</span>
        </button>
      `;
    }).join('');

    if (moreBtn) {
      if (slice.length < filtered.length) {
        moreBtn.style.display = 'block';
        moreBtn.textContent = `نمایش ۶۰ مورد بیشتر (${slice.length} از ${filtered.length})`;
      } else {
        moreBtn.style.display = 'none';
      }
    }

    listEl.querySelectorAll('[data-us-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        activeCaseIdx = Number(b.dataset.usIdx);
        activeInspectIdx = 0;
        activeReasoningStep = 0;
        caliperPts = [];
        loadActiveCaseIntoUI(false);
      });
    });
  }

  // Updates video source & glides probe marker cleanly via CSS Morph transitions
  function loadActiveCaseIntoUI(isInitial = false) {
    const c = currentCase();
    const isExamMode = store.state.mode === 'exam';
    const completed = isCaseCompleted(c.id);
    const revealInfo = !isExamMode || completed;
    const probe = getProbeInfo(c);
    const bp = getBodyPlacement(c);
    const meta = c.clipMeta || { width: 640, height: 480, fps: 25, durationSec: 4 };
    const depthMm = getCaliperDepthMm(c);

    // Highlight active item in list without rebuilding list DOM
    container.querySelectorAll('#usCaseList [data-us-idx]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.usIdx) === activeCaseIdx);
    });
    const idxEl = container.querySelector('#usIndexCounter');
    if (idxEl) idxEl.textContent = `${activeCaseIdx + 1} / ${filtered.length}`;

    // Morphing Body Model switch (MSK Extremity Full-Body vs Torso) & Probe Marker glide!
    const bodyImg = container.querySelector('#usBodyModelImg');
    const targetBodySrc = bp.bodyModel === 'msk'
      ? 'media/anatomy_ref/body_msk_ref.jpg'
      : 'media/anatomy_ref/body_torso_ref.jpg';
    if (bodyImg && bodyImg.getAttribute('src') !== targetBodySrc) {
      bodyImg.style.opacity = '0.35';
      setTimeout(() => {
        bodyImg.src = targetBodySrc;
        bodyImg.style.opacity = '1';
      }, isInitial ? 0 : 90);
    }
    const probeMarker = container.querySelector('#usMorphBodyProbe');
    if (probeMarker) {
      probeMarker.style.left = `${bp.x}%`;
      probeMarker.style.top = `${bp.y}%`;
      probeMarker.style.transform = `translate(-50%, -50%) rotate(${bp.angleDeg}deg)`;
    }
    const probePhoto = container.querySelector('#usProbePhoto');
    if (probePhoto && probePhoto.getAttribute('src') !== probe.photo) {
      probePhoto.style.opacity = '0.35';
      probePhoto.style.transform = 'scale(0.92)';
      setTimeout(() => {
        probePhoto.src = probe.photo;
        probePhoto.style.opacity = '1';
        probePhoto.style.transform = 'scale(1)';
      }, isInitial ? 0 : 120);
    }

    container.querySelector('#usBodyRegionTag').textContent = bp.regionLabel;
    container.querySelector('#usProbeBadge').textContent = probe.shortName;
    container.querySelector('#usProbeName').textContent = probe.name;
    container.querySelector('#usProbeSpec').textContent = `${probe.frequency} · Calibrated Depth ${depthMm} mm`;
    container.querySelector('#usProbeOrientBox').innerHTML = `
      <div><strong>پنجره:</strong> <span class="ltr">${bp.windowLabel}</span></div>
      <div><strong>مارکر:</strong> <span class="ltr">${bp.markerDirection}</span></div>
      <div><strong>پوزیشن:</strong> <span class="ltr">${bp.patientPosition}</span></div>
    `;
    container.querySelector('#usScanTip').innerHTML = `💡 <span class="ltr">${bp.scanTip}</span>`;

    container.querySelector('#usWindowBadge').textContent = c.window;
    container.querySelector('#usVignetteText').textContent = c.vignette;
    container.querySelector('#usMetaBadges').innerHTML = `
      <span class="badge cyan ltr">${c.protocolTag || 'POCUS'}</span>
      <span class="badge">${c.difficulty || 'Intermediate'}</span>
      <span class="badge mono">${meta.width}×${meta.height} · ${meta.fps}fps · ${meta.durationSec}s</span>
    `;

    const stBadge = container.querySelector('#usStatusBadge');
    stBadge.className = `badge ${c.status === 'normal' ? 'emerald' : 'cyan'}`;
    stBadge.textContent = c.status === 'normal' ? 'Normal' : 'Pathology';

    container.querySelector('#usCaseHeading').textContent = revealInfo
      ? c.title
      : `کیس مجهول #${c.id.replace('us-', '')} (${c.categoryLabel.split('(')[0].trim()})`;

    container.querySelector('#usFooterMeta').innerHTML = `
      <span>منبع: <strong class="ltr">${c.sourceTitle}</strong> (${c.license})</span>
      <span>میانبر: <kbd>Space</kbd> مکث/پخش · <kbd>←/→</kbd> فریم</span>
    `;

    const refImg = container.querySelector('#usRefImg');
    if (refImg) refImg.src = c.refImage;

    // Load video only when switching cases (never when clicking INSPECT/Pins!)
    const video = container.querySelector('#usCineVideo');
    if (video && video.getAttribute('data-loaded-id') !== c.id) {
      video.setAttribute('data-loaded-id', c.id);
      video.src = c.videoUrl;
      video.load();
      if (viewTab === 'live') video.play().catch(() => {});
    }

    // Update Dual-Loop Normal-vs-Pathology pane sources
    const normMatch = findMatchingNormal(c);
    const dPrim = container.querySelector('#usDualPrimaryVideo');
    const dNorm = container.querySelector('#usDualNormalVideo');
    const dPrimTag = container.querySelector('#usDualPrimaryTag');
    const dNormTag = container.querySelector('#usDualNormalTag');
    if (dPrimTag) dPrimTag.textContent = `${c.status === 'normal' ? 'نرمال' : 'پاتولوژیک'}: ${revealInfo ? c.title : c.window}`;
    if (dNormTag && normMatch) dNormTag.textContent = `مرجع نرمال: ${normMatch.title}`;
    if (dPrim && dPrim.getAttribute('data-loaded-id') !== c.id) {
      dPrim.setAttribute('data-loaded-id', c.id);
      dPrim.src = c.videoUrl;
      dPrim.load();
      if (viewTab === 'dualloop') dPrim.play().catch(() => {});
    }
    if (dNorm && normMatch && dNorm.getAttribute('data-loaded-id') !== normMatch.id) {
      dNorm.setAttribute('data-loaded-id', normMatch.id);
      dNorm.src = normMatch.videoUrl;
      dNorm.load();
      if (viewTab === 'dualloop') dNorm.play().catch(() => {});
    }

    syncVideoAppearance();
    syncHud();
    renderAnnotationsOnly();
    renderCalipersOnly();
    renderInspectOnly();
    renderReasoningOnly();
  }

  function syncVideoAppearance() {
    const video = container.querySelector('#usCineVideo');
    const tissueCanvas = container.querySelector('#usTissueCanvas');
    const annLayer = container.querySelector('#usAnnotationLayer');
    const tgcEl = container.querySelector('#usTgcOverlay');
    if (!video) return;

    video.playbackRate = playbackRate;
    const sx = mirrorOn ? -zoom : zoom;
    const flt = `brightness(${gainVal}%) contrast(${contrastVal}%) ${invertOn ? 'invert(1)' : ''}`;
    video.style.transform = `translate(${panX}px, ${panY}px) scale(${sx}, ${zoom})`;
    video.style.filter = flt;

    const d1 = container.querySelector('#usDualPrimaryVideo');
    const d2 = container.querySelector('#usDualNormalVideo');
    [d1, d2].forEach((dv) => {
      if (!dv) return;
      dv.playbackRate = playbackRate;
      dv.style.filter = flt;
      dv.style.transform = mirrorOn ? 'scaleX(-1)' : '';
    });

    if (tissueCanvas) {
      tissueCanvas.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom}, ${zoom})`;
      tissueCanvas.style.filter = `brightness(${gainVal}%) contrast(${contrastVal}%) ${invertOn ? 'invert(1)' : ''}`;
    }
    if (annLayer) {
      annLayer.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom}, ${zoom})`;
    }
    if (tgcEl) {
      if (tgcFarVal === 0) {
        tgcEl.style.opacity = '0';
      } else if (tgcFarVal > 0) {
        tgcEl.style.background = `linear-gradient(to bottom, rgba(255,255,255,0) 20%, rgba(224,242,254,${(tgcFarVal / 100).toFixed(2)}) 100%)`;
        tgcEl.style.mixBlendMode = 'screen';
        tgcEl.style.opacity = '1';
      } else {
        tgcEl.style.background = `linear-gradient(to bottom, rgba(2,6,23,0) 20%, rgba(2,6,23,${(Math.abs(tgcFarVal) / 60).toFixed(2)}) 100%)`;
        tgcEl.style.mixBlendMode = 'multiply';
        tgcEl.style.opacity = '1';
      }
    }
  }

  function syncHud() {
    const c = currentCase();
    const depthMm = getCaliperDepthMm(c);
    const hud = container.querySelector('#usLiveHud');
    if (!hud) return;
    hud.innerHTML = `
      <span style="background:rgba(2,6,23,0.82);color:#38bdf8;font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid rgba(56,189,248,0.3)" class="ltr mono">${c.window} · ${playbackRate}× · Depth ${(depthMm / 10).toFixed(1)}cm</span>
      ${viewTab === 'compare' ? '<span style="background:rgba(250,204,21,0.92);color:#020617;font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px">Same Frame · Two Views</span>' : ''}
      ${mirrorOn ? '<span style="background:rgba(245,158,11,0.9);color:#020617;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px">↔️ Flipped</span>' : ''}
    `;
  }

  // Zero-jitter update of pins ONLY (never touches <video>)
  function renderAnnotationsOnly() {
    const c = currentCase();
    const annLayer = container.querySelector('#usAnnotationLayer');
    const toggleBtn = container.querySelector('#usToggleAnnBtn');
    const anns = Array.isArray(c.annotations) ? c.annotations : [];
    const inspectItems = getInspectItems(c);
    const isExamMode = store.state.mode === 'exam';
    const revealInfo = !isExamMode || isCaseCompleted(c.id);

    if (toggleBtn) {
      toggleBtn.textContent = `🏷️ نشانگرها (${anns.length})`;
      toggleBtn.classList.toggle('emerald', showAnnotations);
    }
    if (!annLayer) return;
    annLayer.style.display = showAnnotations && revealInfo ? 'block' : 'none';
    if (!revealInfo) { annLayer.innerHTML = ''; return; }

    annLayer.innerHTML = anns.map((a, idx) => {
      const posX = mirrorOn ? (100 - a.x) : a.x;
      const isActive = inspectItems[activeInspectIdx]?.annIdx === idx;
      const tone = TONE_HEX[a.tone] || TONE_HEX.sky;
      const labelSide = posX > 56 ? 'right:22px;left:auto;' : 'left:22px;right:auto;';
      const isRtlLabel = /[\u0600-\u06FF]/.test(String(a.label || ''));
      return `
        <button type="button" class="us-ann-pin" data-us-ann="${idx}" title="${a.label}"
          style="position:absolute;left:${posX}%;top:${a.y}%;transform:translate(-50%,-50%) scale(${isActive ? 1.07 : 1});pointer-events:auto;border:none;background:transparent;padding:0;cursor:pointer;z-index:${isActive ? 16 : 8}">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:${isActive ? 24 : 20}px;height:${isActive ? 24 : 20}px;border-radius:50%;background:${tone.bg};color:#ffffff;font-size:11px;font-weight:900;border:2px solid ${isActive ? '#ffffff' : tone.border};box-shadow:0 0 ${isActive ? '16px' : '8px'} ${tone.glow}" class="mono">${idx + 1}</span>
          <span dir="${isRtlLabel ? 'rtl' : 'ltr'}" style="position:absolute;top:50%;${labelSide}transform:translateY(-50%);background:${isActive ? 'rgba(2,6,23,0.96)' : 'rgba(2,6,23,0.8)'};color:${isActive ? '#ffffff' : '#e2e8f0'};border:1px solid ${isActive ? tone.border : 'rgba(148,163,184,0.38)'};font-size:10px;font-weight:${isActive ? '800' : '600'};padding:2px 6px;border-radius:6px;white-space:nowrap;max-width:175px;overflow:hidden;text-overflow:ellipsis;box-shadow:0 2px 8px rgba(0,0,0,0.55)">${a.label}</span>
        </button>
      `;
    }).join('');

    annLayer.querySelectorAll('[data-us-ann]').forEach((pin) => {
      pin.addEventListener('pointerdown', (e) => e.stopPropagation());
      pin.addEventListener('click', (e) => {
        e.stopPropagation();
        const annIdx = Number(pin.dataset.usAnn);
        const match = inspectItems.findIndex((it) => it.annIdx === annIdx);
        if (match >= 0) {
          activeInspectIdx = match;
          renderAnnotationsOnly();
          renderInspectOnly();
        }
      });
    });
  }

  // Zero-jitter update of INSPECT panel ONLY
  function renderInspectOnly() {
    const c = currentCase();
    const inspectBody = container.querySelector('#usInspectBody');
    const inspectBadge = container.querySelector('#usInspectBadge');
    const isExamMode = store.state.mode === 'exam';
    const revealInfo = !isExamMode || isCaseCompleted(c.id);
    const inspectItems = getInspectItems(c);
    if (activeInspectIdx >= inspectItems.length) activeInspectIdx = 0;

    if (inspectBadge) inspectBadge.textContent = revealInfo ? 'همگام با نشانگر' : 'OSCE مخفی';
    if (!inspectBody) return;

    if (!revealInfo) {
      inspectBody.innerHTML = `
        <p style="font-size:12px;color:var(--text-2);line-height:1.65;margin:0">
          حالت <strong>آزمون OSCE</strong> فعال است؛ با تکمیل ۳ گام استدلال بالینی، نشانگرهای روی ویدیو و لیست <strong>INSPECT</strong> نمایان می‌شوند.
        </p>
      `;
      return;
    }

    inspectBody.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:4px;margin-bottom:8px">
        ${inspectItems.map((it, idx) => {
          const numBadge = it.annIdx >= 0
            ? `<span class="mono" style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:${(TONE_HEX[it.tone] || TONE_HEX.sky).bg};color:#fff;font-size:10px;font-weight:800;flex-shrink:0">${it.annIdx + 1}</span>`
            : '📡';
          return `
            <button type="button" class="layer-item ${idx === activeInspectIdx ? 'active' : ''}" data-us-inspect="${idx}" style="text-align:right;padding:5px 8px;font-size:11.5px;display:flex;align-items:center;gap:6px">
              ${numBadge}
              <span style="flex:1" class="ltr">${it.label}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="callout cyan" style="font-size:11.5px;line-height:1.6;margin:0">
        <strong>تشخیص: ${c.diagnosis}</strong>
        <p style="margin:4px 0 0">${inspectItems[activeInspectIdx]?.detail || ''}</p>
      </div>
    `;

    inspectBody.querySelectorAll('[data-us-inspect]').forEach((b) => {
      b.addEventListener('click', () => {
        activeInspectIdx = Number(b.dataset.usInspect);
        renderInspectOnly();
        renderAnnotationsOnly();
      });
    });
  }

  // Zero-jitter 3-Step Clinical Diagnostic Reasoning Engine
  function renderReasoningOnly() {
    const c = currentCase();
    const body = container.querySelector('#usReasoningBody');
    const badge = container.querySelector('#usQuizStatusBadge');
    if (!body) return;

    const steps = Array.isArray(c.reasoningSteps) && c.reasoningSteps.length === 3
      ? c.reasoningSteps
      : [{ step: 1, title: 'ارزیابی بالینی', prompt: c.findingQuestion, options: c.options, correctIndex: c.correctIndex, rationale: c.explanation }];

    const p = progress[c.id] || { steps: {} };
    const stepAnswers = p.steps || {};
    if (activeReasoningStep >= steps.length) activeReasoningStep = 0;

    const curStep = steps[activeReasoningStep];
    const curAns = stepAnswers[activeReasoningStep];
    const allDone = steps.every((_, i) => Boolean(stepAnswers[i]));
    const allCorrect = allDone && steps.every((_, i) => stepAnswers[i]?.correct);

    if (badge) {
      if (allDone) {
        badge.className = `badge ${allCorrect ? 'emerald' : 'warn'}`;
        badge.textContent = allCorrect ? 'تکمیل دقیق (۳/۳)' : 'مرور ۳ گام';
      } else {
        badge.className = 'badge cyan';
        badge.textContent = `گام ${activeReasoningStep + 1} از ${steps.length}`;
      }
    }

    body.innerHTML = `
      <div class="reasoning-stepper">
        ${steps.map((st, si) => {
          const sa = stepAnswers[si];
          const cls = `reasoning-step-pill ${si === activeReasoningStep ? 'active' : ''} ${sa ? (sa.correct ? 'done' : 'wrong') : ''}`;
          const icon = sa ? (sa.correct ? '✓' : '!') : `${si + 1}`;
          return `<button type="button" class="${cls}" data-us-rstep="${si}">${icon}. گام ${si + 1}</button>`;
        }).join('')}
      </div>

      <div class="morph-step-panel">
        <div style="font-size:11px;font-weight:800;color:var(--accent-1);margin-bottom:4px">${curStep.title}</div>
        <p style="font-size:12px;font-weight:700;line-height:1.65;margin:0 0 8px">${curStep.prompt}</p>

        <div class="quiz-options">
          ${curStep.options.map((opt, oi) => {
            let cls = 'quiz-opt';
            if (curAns) {
              if (oi === curStep.correctIndex) cls += ' correct';
              else if (oi === curAns.chosenIdx) cls += ' wrong';
            }
            return `<button type="button" class="${cls}" data-us-ropt="${oi}" ${curAns ? 'disabled' : ''}>${opt}</button>`;
          }).join('')}
        </div>

        ${curAns ? `
          <div class="callout ${curAns.correct ? 'emerald' : 'warn'}" style="margin-top:8px;font-size:11.5px;line-height:1.65">
            <strong>${curAns.correct ? '✅ تحلیل صحیح:' : '⚠️ نکته اصلاحی:'}</strong>
            <p style="margin:4px 0 0">${curStep.rationale}</p>
          </div>
          <div style="display:flex;gap:6px;margin-top:8px">
            ${activeReasoningStep < steps.length - 1 ? `
              <button type="button" class="btn primary sm" id="usNextStepBtn" style="flex:1">ادامه به گام ${activeReasoningStep + 2} ◀</button>
            ` : `
              <button type="button" class="btn emerald sm" id="usNextCaseAfterReasonBtn" style="flex:1">کیس ویدیویی بعدی ▶</button>
            `}
          </div>
        ` : ''}
      </div>
    `;

    body.querySelectorAll('[data-us-rstep]').forEach((b) => {
      b.addEventListener('click', () => {
        activeReasoningStep = Number(b.dataset.usRstep);
        renderReasoningOnly();
      });
    });

    body.querySelectorAll('[data-us-ropt]').forEach((b) => {
      b.addEventListener('click', () => {
        const chosenIdx = Number(b.dataset.usRopt);
        const correct = chosenIdx === curStep.correctIndex;
        const prev = progress[c.id] || { steps: {} };
        prev.steps = prev.steps || {};
        prev.steps[activeReasoningStep] = { chosenIdx, correct };
        const finishedAll = steps.every((_, i) => Boolean(prev.steps[i]));
        if (finishedAll) {
          prev.step3Done = true;
          prev.correct = steps.every((_, i) => prev.steps[i]?.correct);
        }
        progress[c.id] = prev;
        saveProgress(progress);

        const solved = countSolved();
        const sb = container.querySelector('#usSolvedBadge');
        if (sb) sb.innerHTML = `حل‌شده: <strong class="mono">${solved.attempted}/${allCases.length}</strong>`;

        if (finishedAll) {
          // Reveal OSCE info & heading without resetting <video>
          const revealHead = container.querySelector('#usCaseHeading');
          if (revealHead) revealHead.textContent = c.title;
          renderAnnotationsOnly();
          renderInspectOnly();
          renderCaseList();
        }
        renderReasoningOnly();
      });
    });

    body.querySelector('#usNextStepBtn')?.addEventListener('click', () => {
      activeReasoningStep = Math.min(steps.length - 1, activeReasoningStep + 1);
      renderReasoningOnly();
    });
    body.querySelector('#usNextCaseAfterReasonBtn')?.addEventListener('click', () => {
      activeCaseIdx = (activeCaseIdx + 1) % filtered.length;
      activeInspectIdx = 0;
      activeReasoningStep = 0;
      caliperPts = [];
      loadActiveCaseIntoUI(false);
    });
  }

  function renderCalipersOnly() {
    const calLayer = container.querySelector('#usCaliperLayer');
    const stage = container.querySelector('#usVideoStage');
    const calBtn = container.querySelector('#usCaliperBtn');
    if (calBtn) calBtn.classList.toggle('emerald', caliperMode);
    if (!calLayer) return;
    if (!caliperPts.length) { calLayer.innerHTML = ''; return; }

    const depthMm = getCaliperDepthMm(currentCase());
    let html = caliperPts.map((pt, i) => `
      <div style="position:absolute;left:${pt.x}%;top:${pt.y}%;width:10px;height:10px;border-radius:50%;background:#facc15;border:2px solid #020617;transform:translate(-50%,-50%)">
        <span style="position:absolute;top:-16px;left:6px;font-size:10px;color:#facc15;font-weight:800" class="mono">${i + 1}</span>
      </div>
    `).join('');

    if (caliperPts.length === 2 && stage) {
      const rect = stage.getBoundingClientRect();
      const dx = ((caliperPts[1].x - caliperPts[0].x) / 100) * rect.width;
      const dy = ((caliperPts[1].y - caliperPts[0].y) / 100) * rect.height;
      const distPx = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx) * (180 / Math.PI);
      const estMm = ((distPx / Math.max(rect.height, 1)) * depthMm / zoom).toFixed(1);
      const mx = (caliperPts[0].x + caliperPts[1].x) / 2;
      const my = (caliperPts[0].y + caliperPts[1].y) / 2;
      html += `
        <div style="position:absolute;left:${caliperPts[0].x}%;top:${caliperPts[0].y}%;width:${distPx}px;height:2px;background:#facc15;transform-origin:0 50%;transform:rotate(${angle}deg);box-shadow:0 0 6px rgba(250,204,21,0.8)"></div>
        <div style="position:absolute;left:${mx}%;top:${my}%;transform:translate(-50%,-130%);background:rgba(2,6,23,0.92);color:#facc15;font-size:11px;font-weight:800;padding:2px 7px;border-radius:6px;border:1px solid #facc15" class="mono ltr">${estMm} mm (${(Number(estMm)/10).toFixed(2)} cm)</div>
      `;
    }
    calLayer.innerHTML = html;
  }

  function bindShellEvents() {
    const video = container.querySelector('#usCineVideo');
    const stage = container.querySelector('#usVideoStage');
    const tissueCanvas = container.querySelector('#usTissueCanvas');
    const frameSlider = container.querySelector('#usFrameSlider');
    const frameVal = container.querySelector('#usFrameVal');
    const timeHud = container.querySelector('#usTimeHud');
    const playBtn = container.querySelector('#usPlayBtn');

    function refreshSameFrameCompare() {
      if (viewTab !== 'compare' || !video || !tissueCanvas) return;
      if (video.readyState < 2 || !video.videoWidth) return;
      if (!video.paused) video.pause();
      renderSameFrameTissueMap(video, tissueCanvas, mirrorOn);
    }

    function applyTabUi() {
      const isCmp = viewTab === 'compare';
      const isDual = viewTab === 'dualloop';
      const dualWrap = container.querySelector('#usDualWrap');
      if (dualWrap) dualWrap.style.display = isDual ? 'block' : 'none';
      if (stage) stage.style.display = isDual ? 'none' : 'block';
      container.querySelector('#usCompareOverlay').style.display = isCmp ? 'block' : 'none';
      container.querySelector('#usCompareDivider').style.display = isCmp ? 'block' : 'none';
      container.querySelector('#usCompareNote').style.display = isCmp ? 'block' : 'none';
      container.querySelector('#usCompareSliderRow').style.display = isCmp ? 'flex' : 'none';
      container.querySelector('#usTabLiveBtn').classList.toggle('emerald', viewTab === 'live');
      container.querySelector('#usTabCompareBtn').classList.toggle('emerald', isCmp);
      container.querySelector('#usTabDualLoopBtn')?.classList.toggle('emerald', isDual);
      const dPrim = container.querySelector('#usDualPrimaryVideo');
      const dNorm = container.querySelector('#usDualNormalVideo');
      if (isDual) {
        if (dPrim) { dPrim.playbackRate = playbackRate; dPrim.play().catch(() => {}); }
        if (dNorm) { dNorm.playbackRate = playbackRate; dNorm.play().catch(() => {}); }
      }
      if (stage) {
        stage.style.cursor = isCmp ? 'ew-resize' : (caliperMode ? 'crosshair' : (zoom > 1 ? 'grab' : 'default'));
      }
      syncHud();
      if (isCmp) refreshSameFrameCompare();
    }

    function setSplit(pct) {
      compareSplit = Math.max(0, Math.min(100, Math.round(pct)));
      container.querySelector('#usCompareOverlay').style.clipPath = `inset(0 ${100 - compareSplit}% 0 0)`;
      container.querySelector('#usCompareDivider').style.left = `${compareSplit}%`;
      container.querySelector('#usCompareSlider').value = String(compareSplit);
      container.querySelector('#usCompareTxt').textContent = `${compareSplit}%`;
    }

    if (video) {
      video.addEventListener('loadeddata', () => { if (viewTab === 'compare') refreshSameFrameCompare(); });
      video.addEventListener('canplay', () => { if (viewTab === 'compare') refreshSameFrameCompare(); });
      video.addEventListener('seeked', () => { if (viewTab === 'compare') refreshSameFrameCompare(); });
      video.addEventListener('timeupdate', () => {
        if (!video.duration || !Number.isFinite(video.duration)) return;
        const pct = Math.round((video.currentTime / video.duration) * 1000);
        if (frameSlider) frameSlider.value = String(pct);
        if (frameVal) frameVal.textContent = `${Math.round(pct / 10)}%`;
        if (timeHud) timeHud.textContent = `${video.currentTime.toFixed(1)}s / ${video.duration.toFixed(1)}s`;
      });
      video.addEventListener('play', () => {
        if (viewTab === 'compare') { viewTab = 'live'; applyTabUi(); }
        if (playBtn) playBtn.textContent = '⏸ مکث (Space)';
      });
      video.addEventListener('pause', () => {
        if (playBtn) playBtn.textContent = '▶ پخش (Space)';
        if (viewTab === 'compare') refreshSameFrameCompare();
      });
    }

    container.querySelector('#usTabLiveBtn')?.addEventListener('click', () => {
      viewTab = 'live';
      applyTabUi();
      if (video && video.paused) video.play().catch(() => {});
    });
    container.querySelector('#usTabCompareBtn')?.addEventListener('click', () => {
      viewTab = 'compare';
      applyTabUi();
    });
    container.querySelector('#usTabDualLoopBtn')?.addEventListener('click', () => {
      viewTab = 'dualloop';
      applyTabUi();
    });

    container.querySelector('#usDualPrimaryPane')?.addEventListener('click', () => {
      dualActivePane = 'primary';
      container.querySelector('#usDualPrimaryPane')?.classList.add('active');
      container.querySelector('#usDualNormalPane')?.classList.remove('active');
    });
    container.querySelector('#usDualNormalPane')?.addEventListener('click', () => {
      dualActivePane = 'normal';
      container.querySelector('#usDualNormalPane')?.classList.add('active');
      container.querySelector('#usDualPrimaryPane')?.classList.remove('active');
    });

    container.querySelector('#usPrevFrameBtn')?.addEventListener('click', () => {
      const target = viewTab === 'dualloop'
        ? [container.querySelector('#usDualPrimaryVideo'), container.querySelector('#usDualNormalVideo')]
        : [video];
      target.forEach((v) => {
        if (!v || !v.duration) return;
        v.pause();
        v.currentTime = Math.max(0, v.currentTime - 1 / 25);
      });
    });

    container.querySelector('#usNextFrameBtn')?.addEventListener('click', () => {
      const target = viewTab === 'dualloop'
        ? [container.querySelector('#usDualPrimaryVideo'), container.querySelector('#usDualNormalVideo')]
        : [video];
      target.forEach((v) => {
        if (!v || !v.duration) return;
        v.pause();
        v.currentTime = Math.min(v.duration, v.currentTime + 1 / 25);
      });
    });

    container.querySelector('#usSnapBtn')?.addEventListener('click', () => {
      if (!video || !video.videoWidth) return;
      const c = document.createElement('canvas');
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      const ctx2 = c.getContext('2d');
      ctx2.filter = `brightness(${gainVal}%) contrast(${contrastVal}%) invert(${invertOn ? 1 : 0})`;
      if (mirrorOn) { ctx2.translate(c.width, 0); ctx2.scale(-1, 1); }
      ctx2.drawImage(video, 0, 0, c.width, c.height);
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = `${currentCase().id}-frame.png`;
      a.click();
    });

    container.querySelector('#usMorningBtn')?.addEventListener('click', (e) => {
      morningMode = !morningMode;
      e.currentTarget.classList.toggle('primary', morningMode);
      const grid = container.querySelector('.us-workstation-grid');
      const probeCard = container.querySelector('#usProbePlacementCard');
      const listCard = container.querySelector('#usCaseList')?.closest('.card');
      const inspectCard = container.querySelector('#usInspectCard');
      if (probeCard) probeCard.style.display = morningMode ? 'none' : '';
      if (listCard) listCard.style.display = morningMode ? 'none' : '';
      if (inspectCard) inspectCard.style.display = morningMode ? 'none' : '';
      if (grid) grid.classList.toggle('us-morning', morningMode);
    });

    playBtn?.addEventListener('click', () => {
      if (viewTab === 'dualloop') {
        const d1 = container.querySelector('#usDualPrimaryVideo');
        const d2 = container.querySelector('#usDualNormalVideo');
        const shouldPlay = d1?.paused;
        [d1, d2].forEach((v) => {
          if (!v) return;
          if (shouldPlay) v.play().catch(() => {});
          else v.pause();
        });
        if (playBtn) playBtn.textContent = shouldPlay ? '⏸ مکث (Space)' : '▶ پخش (Space)';
        return;
      }
      if (!video) return;
      if (video.paused) {
        viewTab = 'live';
        applyTabUi();
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });

    frameSlider?.addEventListener('input', () => {
      if (!video || !video.duration || !Number.isFinite(video.duration)) return;
      video.pause();
      video.currentTime = (Number(frameSlider.value) / 1000) * video.duration;
      if (frameVal) frameVal.textContent = `${Math.round(Number(frameSlider.value) / 10)}%`;
    });

    container.querySelectorAll('[data-us-speed]').forEach((b) => {
      b.addEventListener('click', () => {
        playbackRate = Number(b.dataset.usSpeed);
        container.querySelectorAll('[data-us-speed]').forEach((x) => x.classList.toggle('emerald', Number(x.dataset.usSpeed) === playbackRate));
        syncVideoAppearance();
        syncHud();
      });
    });

    container.querySelector('#usToggleAnnBtn')?.addEventListener('click', () => {
      showAnnotations = !showAnnotations;
      renderAnnotationsOnly();
    });

    container.querySelector('#usZoomInBtn')?.addEventListener('click', () => {
      zoom = Math.min(3, +(zoom + 0.35).toFixed(2));
      syncVideoAppearance();
      renderCalipersOnly();
    });
    container.querySelector('#usZoomOutBtn')?.addEventListener('click', () => {
      zoom = Math.max(1, +(zoom - 0.35).toFixed(2));
      if (zoom === 1) { panX = 0; panY = 0; }
      syncVideoAppearance();
      renderCalipersOnly();
    });
    container.querySelector('#usInvertBtn')?.addEventListener('click', (e) => {
      invertOn = !invertOn;
      e.currentTarget.classList.toggle('emerald', invertOn);
      syncVideoAppearance();
      if (viewTab === 'compare') refreshSameFrameCompare();
    });
    container.querySelector('#usMirrorBtn')?.addEventListener('click', (e) => {
      mirrorOn = !mirrorOn;
      e.currentTarget.classList.toggle('emerald', mirrorOn);
      syncVideoAppearance();
      syncHud();
      renderAnnotationsOnly();
      if (viewTab === 'compare') refreshSameFrameCompare();
    });
    container.querySelector('#usCaliperBtn')?.addEventListener('click', () => {
      caliperMode = !caliperMode;
      if (!caliperMode) caliperPts = [];
      else if (video && !video.paused) video.pause();
      if (stage) stage.style.cursor = viewTab === 'compare' ? 'ew-resize' : (caliperMode ? 'crosshair' : (zoom > 1 ? 'grab' : 'default'));
      renderCalipersOnly();
    });
    container.querySelector('#usCompareSlider')?.addEventListener('input', (e) => setSplit(Number(e.target.value)));

    container.querySelector('#usResetBtn')?.addEventListener('click', () => {
      viewTab = 'live'; playbackRate = 1; gainVal = 105; contrastVal = 112; tgcFarVal = 0;
      invertOn = false; mirrorOn = false; showAnnotations = true; zoom = 1; panX = 0; panY = 0;
      caliperMode = false; caliperPts = []; compareSplit = 50;
      container.querySelector('#usGainSlider').value = '105';
      container.querySelector('#usGainTxt').textContent = '105%';
      container.querySelector('#usContrastSlider').value = '112';
      container.querySelector('#usContrastTxt').textContent = '112%';
      container.querySelector('#usTgcSlider').value = '0';
      container.querySelector('#usTgcTxt').textContent = '0%';
      container.querySelector('#usInvertBtn').classList.remove('emerald');
      container.querySelector('#usMirrorBtn').classList.remove('emerald');
      container.querySelectorAll('[data-us-speed]').forEach((x) => x.classList.toggle('emerald', Number(x.dataset.usSpeed) === 1));
      applyTabUi();
      syncVideoAppearance();
      renderAnnotationsOnly();
      renderCalipersOnly();
      if (video && video.paused) video.play().catch(() => {});
    });

    container.querySelector('#usGainSlider')?.addEventListener('input', (e) => {
      gainVal = Number(e.target.value);
      container.querySelector('#usGainTxt').textContent = `${gainVal}%`;
      syncVideoAppearance();
    });
    container.querySelector('#usContrastSlider')?.addEventListener('input', (e) => {
      contrastVal = Number(e.target.value);
      container.querySelector('#usContrastTxt').textContent = `${contrastVal}%`;
      syncVideoAppearance();
    });
    container.querySelector('#usTgcSlider')?.addEventListener('input', (e) => {
      tgcFarVal = Number(e.target.value);
      container.querySelector('#usTgcTxt').textContent = `${tgcFarVal}%`;
      syncVideoAppearance();
    });

    // Stage pointer interactions
    let dragging = false, dragType = '', startX = 0, startY = 0, origX = 0, origY = 0;
    stage?.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-us-ann]')) return;
      const rect = stage.getBoundingClientRect();
      if (caliperMode) {
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        if (caliperPts.length >= 2) caliperPts = [];
        caliperPts.push({ x, y });
        renderCalipersOnly();
        return;
      }
      if (viewTab === 'compare') {
        dragging = true;
        dragType = 'compare';
        setSplit(((e.clientX - rect.left) / rect.width) * 100);
        return;
      }
      if (zoom > 1) {
        dragging = true;
        dragType = 'pan';
        startX = e.clientX; startY = e.clientY;
        origX = panX; origY = panY;
        stage.style.cursor = 'grabbing';
      }
    });
    stage?.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      if (dragType === 'compare') {
        const rect = stage.getBoundingClientRect();
        setSplit(((e.clientX - rect.left) / rect.width) * 100);
      } else if (dragType === 'pan') {
        panX = origX + (e.clientX - startX);
        panY = origY + (e.clientY - startY);
        syncVideoAppearance();
      }
    });
    const stopDrag = () => {
      if (dragging) {
        dragging = false;
        dragType = '';
        if (stage && !caliperMode && viewTab !== 'compare') stage.style.cursor = zoom > 1 ? 'grab' : 'default';
      }
    };
    stage?.addEventListener('pointerup', stopDrag);
    stage?.addEventListener('pointerleave', stopDrag);

    // Top filters (re-filter list cleanly without full route rebuild)
    container.querySelectorAll('[data-us-status]').forEach((b) => {
      b.addEventListener('click', () => {
        statusFilter = b.dataset.usStatus;
        container.querySelectorAll('[data-us-status]').forEach((x) => x.classList.toggle('active', x.dataset.usStatus === statusFilter));
        activeCaseIdx = 0; activeInspectIdx = 0; activeReasoningStep = 0; caliperPts = [];
        renderCaseList();
        loadActiveCaseIntoUI(false);
      });
    });
    container.querySelectorAll('[data-us-cat]').forEach((b) => {
      b.addEventListener('click', () => {
        activeCat = b.dataset.usCat;
        container.querySelectorAll('[data-us-cat]').forEach((x) => x.classList.toggle('active', x.dataset.usCat === activeCat));
        activeCaseIdx = 0; activeInspectIdx = 0; activeReasoningStep = 0; caliperPts = []; visibleLimit = 60;
        renderCaseList();
        loadActiveCaseIntoUI(false);
      });
    });
    container.querySelectorAll('[data-us-rev]').forEach((b) => {
      b.addEventListener('click', () => {
        reviewFilter = b.dataset.usRev;
        container.querySelectorAll('[data-us-rev]').forEach((x) => x.classList.toggle('active', x.dataset.usRev === reviewFilter));
        activeCaseIdx = 0; activeInspectIdx = 0; activeReasoningStep = 0; caliperPts = [];
        renderCaseList();
        loadActiveCaseIntoUI(false);
      });
    });
    container.querySelectorAll('[data-us-diff]').forEach((b) => {
      b.addEventListener('click', () => {
        diffFilter = b.dataset.usDiff;
        container.querySelectorAll('[data-us-diff]').forEach((x) => x.classList.toggle('active', x.dataset.usDiff === diffFilter));
        activeCaseIdx = 0; activeInspectIdx = 0; activeReasoningStep = 0; caliperPts = [];
        renderCaseList();
        loadActiveCaseIntoUI(false);
      });
    });

    container.querySelector('#usSearchInput')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      activeCaseIdx = 0; activeInspectIdx = 0; activeReasoningStep = 0; caliperPts = [];
      renderCaseList();
      loadActiveCaseIntoUI(false);
    });
    container.querySelector('#usShowMoreBtn')?.addEventListener('click', () => {
      visibleLimit += 60;
      renderCaseList();
    });

    const goNext = () => { activeCaseIdx = (activeCaseIdx + 1) % filtered.length; activeInspectIdx = 0; activeReasoningStep = 0; caliperPts = []; loadActiveCaseIntoUI(false); };
    const goPrev = () => { activeCaseIdx = (activeCaseIdx - 1 + filtered.length) % filtered.length; activeInspectIdx = 0; activeReasoningStep = 0; caliperPts = []; loadActiveCaseIntoUI(false); };
    container.querySelector('#usNextBtn')?.addEventListener('click', goNext);
    container.querySelector('#usPrevBtn')?.addEventListener('click', goPrev);
    container.querySelector('#usRandomBtn')?.addEventListener('click', () => {
      activeCaseIdx = Math.floor(Math.random() * filtered.length);
      activeInspectIdx = 0; activeReasoningStep = 0; caliperPts = [];
      loadActiveCaseIntoUI(false);
    });

    if (window._usKeyHandler) window.removeEventListener('keydown', window._usKeyHandler);
    window._usKeyHandler = (e) => {
      if (store.state.route !== 'ultrasound') return;
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (video) {
          if (video.paused) { viewTab = 'live'; applyTabUi(); video.play().catch(() => {}); }
          else video.pause();
        }
      } else if (e.key === 'ArrowRight' && video && video.paused && video.duration) {
        video.currentTime = Math.min(video.duration, video.currentTime + 0.08);
      } else if (e.key === 'ArrowLeft' && video && video.paused && video.duration) {
        video.currentTime = Math.max(0, video.currentTime - 0.08);
      }
    };
    window.addEventListener('keydown', window._usKeyHandler);
  }

  renderShell();
}
