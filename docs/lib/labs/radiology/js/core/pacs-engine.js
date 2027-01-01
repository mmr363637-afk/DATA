// RadioLab Studio — Interactive PACS Workstation Engine v4.0
// Features: AbortController cleanup, Zoom/Pan/Rotate/FlipH/FlipV, Live Orientation Markers (L/R/S/I),
// W/L Drag (Right-click or W/L tool), Live WW/WL Sliders & True Multi-Window Map switching,
// Invert, 3x Loupe, 2-Point Caliper, Automatic CTR (A/B), 3-Point Angle Tool, Oval ROI Density/HU Stats,
// Slide-to-Compare Wipe + 1x2 Split Layout with Synced Crosshair, Multi-Slice Filmstrip & Cine Playback,
// Export Annotated PNG, and PACS Keyboard Shortcuts.

export const WL_PRESETS = {
  standard:    { label: 'استاندارد',   ww: 100, wc: 50,   brightness: 100, contrast: 100, gamma: 1.0 },
  lung:        { label: 'ریه (Lung)',  ww: 1500, wc: -600, brightness: 106, contrast: 132, gamma: 1.0 },
  mediastinum: { label: 'مدیاستن',     ww: 400, wc: 40,   brightness: 95,  contrast: 145, gamma: 1.0 },
  bone:        { label: 'استخوان',     ww: 1800, wc: 400,  brightness: 92,  contrast: 155, gamma: 1.0 },
  brain:       { label: 'مغز (Brain)', ww: 80,  wc: 40,   brightness: 102, contrast: 124, gamma: 1.0 },
  stroke:      { label: 'سکته حاد',    ww: 35,  wc: 35,   brightness: 100, contrast: 175, gamma: 1.0 },
  subdural:    { label: 'خونریزی',     ww: 150, wc: 65,   brightness: 98,  contrast: 150, gamma: 1.0 },
  abdomen:     { label: 'شکم / کبد',   ww: 350, wc: 50,   brightness: 98,  contrast: 136, gamma: 1.0 },
};

export function createPacsViewport(container, options = {}) {
  if (container.__pacsAbort) {
    try { container.__pacsAbort.abort(); } catch { /* ignore */ }
  }
  const abortCtrl = new AbortController();
  const { signal } = abortCtrl;
  container.__pacsAbort = abortCtrl;

  const state = {
    src: options.src || '',
    windowMap: options.windowMap || null,
    compareSrc: options.compareSrc || '',
    compareLabel: options.compareLabel || 'مقایسه',
    compareActive: Boolean(options.compareActive && options.compareSrc),
    layoutMode: options.layoutMode || '1x1', // '1x1' | '1x2'
    crosshair: options.crosshair || null,   // { x, y } in %
    wipePct: 50,
    zoom: 1,
    panX: 0,
    panY: 0,
    rotate: 0,
    flipH: false,
    flipV: false,
    invert: false,
    preset: options.preset || 'standard',
    brightness: WL_PRESETS[options.preset || 'standard']?.brightness ?? 100,
    contrast: WL_PRESETS[options.preset || 'standard']?.contrast ?? 100,
    wlDragMode: false,
    loupe: false,
    rulerMode: false,
    rulerPoints: [],
    ctrMode: false,
    ctrPoints: [],
    angleMode: false,
    anglePoints: [], // up to 3 points: [A, Vertex, C]
    roiMode: false,
    roiBox: null,    // { cx, cy, rx, ry } in %
    roiStats: null,  // { mean, sd, min, max, areaPct, areaCm2, unit }
    dicomValues: options.dicomValues || null, // optional Float32Array of HU
    dicomDims: options.dicomDims || null,     // optional { cols, rows }
    pixelSpacing: options.pixelSpacing || null, // optional [rowMm, colMm]
    showLabels: options.showLabels !== false,
    showOverlayMasks: options.showOverlayMasks !== false,
    pinOpacity: options.pinOpacity ?? 1,
    activePinId: options.activePinId || null,
    pins: options.pins || [],
    hiddenLayers: new Set(options.hiddenLayers || []),
    stack: options.stack || null,
    sliceIndex: options.sliceIndex || 0,
    cinePlaying: false,
    cineFps: 5,
    showHelp: false,
    hudTopLeft: options.hudTopLeft || '',
    hudTopRight: options.hudTopRight || '',
    hudBottomLeft: options.hudBottomLeft || '',
    onPinSelect: options.onPinSelect || null,
    onSliceChange: options.onSliceChange || null,
    onTransformChange: options.onTransformChange || null,
  };

  let dragging = false;
  let wiping = false;
  let wlDragging = false;
  let roiDragging = false;
  let roiStart = null;
  let suppressSyncEmit = false;
  let cineTimer = null;
  let dragStart = { x: 0, y: 0, panX: 0, panY: 0, b: 100, c: 100 };

  abortCtrl.signal.addEventListener('abort', () => {
    if (cineTimer) clearInterval(cineTimer);
  });

  container.innerHTML = `
    <div class="pacs-shell" tabindex="0">
      <div class="pacs-toolbar" data-role="toolbar"></div>
      <div class="pacs-stages-row" data-role="stagesRow">
        <div class="pacs-stage-wrap" data-role="stage">
          <div class="pacs-hud-top">
            <span data-hud="tl"></span>
            <span data-hud="tr"></span>
          </div>
          <div class="pacs-orient pacs-orient-top" data-orient="top">S</div>
          <div class="pacs-orient pacs-orient-bottom" data-orient="bottom">I</div>
          <div class="pacs-orient pacs-orient-left" data-orient="left">R</div>
          <div class="pacs-orient pacs-orient-right" data-orient="right">L</div>
          <div class="pacs-canvas-layer" data-role="canvasLayer">
            <img class="pacs-img" data-role="mainImg" alt="تصویر رادیولوژی" draggable="false" />
            <div class="pacs-compare-overlay" data-role="compareOverlay" style="display:none">
              <img class="pacs-img" data-role="compareImg" alt="تصویر مقایسه" draggable="false" />
            </div>
            <svg class="pacs-overlay-svg" data-role="overlaySvg" viewBox="0 0 100 100" preserveAspectRatio="none"></svg>
            <div data-role="pinsLayer" style="position:absolute;inset:0;z-index:12;pointer-events:none;"></div>
          </div>
          <div class="pacs-compare-divider" data-role="divider" style="display:none">
            <div class="pacs-compare-handle" title="بکشید برای مقایسه">↔</div>
          </div>
          <div class="pacs-loupe" data-role="loupe"></div>
          <div class="pacs-hud-bottom">
            <span data-hud="bl"></span>
            <span data-hud="br"></span>
          </div>
          <div class="pacs-help-pop" data-role="helpPop" style="display:none"></div>
        </div>
        <div class="pacs-stage-wrap pacs-split-pane" data-role="splitStage" style="display:none">
          <div class="pacs-hud-top">
            <span data-hud="splitTL">مرجع / مقایسه</span>
            <span class="badge cyan" style="font-size:10px">1×2 Synced</span>
          </div>
          <div class="pacs-canvas-layer" data-role="splitCanvasLayer">
            <img class="pacs-img" data-role="splitImg" alt="نمای مقایسه PACS" draggable="false" />
            <svg class="pacs-overlay-svg" data-role="splitOverlaySvg" viewBox="0 0 100 100" preserveAspectRatio="none"></svg>
          </div>
          <div class="pacs-hud-bottom">
            <span data-hud="splitBL"></span>
            <span>Crosshair Sync</span>
          </div>
        </div>
      </div>
      <div class="pacs-ctr-banner" data-role="ctrBanner" style="display:none"></div>
      <div class="pacs-ctr-banner" data-role="roiBanner" style="display:none"></div>
      <div class="pacs-wl-bar" data-role="wlBar"></div>
      <div class="filmstrip-bar" data-role="filmstrip" style="display:none"></div>
    </div>
  `;

  const el = {
    shell: container.querySelector('.pacs-shell'),
    toolbar: container.querySelector('[data-role="toolbar"]'),
    stagesRow: container.querySelector('[data-role="stagesRow"]'),
    stage: container.querySelector('[data-role="stage"]'),
    canvasLayer: container.querySelector('[data-role="canvasLayer"]'),
    mainImg: container.querySelector('[data-role="mainImg"]'),
    compareOverlay: container.querySelector('[data-role="compareOverlay"]'),
    compareImg: container.querySelector('[data-role="compareImg"]'),
    divider: container.querySelector('[data-role="divider"]'),
    overlaySvg: container.querySelector('[data-role="overlaySvg"]'),
    pinsLayer: container.querySelector('[data-role="pinsLayer"]'),
    loupe: container.querySelector('[data-role="loupe"]'),
    helpPop: container.querySelector('[data-role="helpPop"]'),
    splitStage: container.querySelector('[data-role="splitStage"]'),
    splitCanvasLayer: container.querySelector('[data-role="splitCanvasLayer"]'),
    splitImg: container.querySelector('[data-role="splitImg"]'),
    splitOverlaySvg: container.querySelector('[data-role="splitOverlaySvg"]'),
    splitTL: container.querySelector('[data-hud="splitTL"]'),
    splitBL: container.querySelector('[data-hud="splitBL"]'),
    ctrBanner: container.querySelector('[data-role="ctrBanner"]'),
    roiBanner: container.querySelector('[data-role="roiBanner"]'),
    wlBar: container.querySelector('[data-role="wlBar"]'),
    filmstrip: container.querySelector('[data-role="filmstrip"]'),
    hudTL: container.querySelector('[data-hud="tl"]'),
    hudTR: container.querySelector('[data-hud="tr"]'),
    hudBL: container.querySelector('[data-hud="bl"]'),
    hudBR: container.querySelector('[data-hud="br"]'),
    oTop: container.querySelector('[data-orient="top"]'),
    oBottom: container.querySelector('[data-orient="bottom"]'),
    oLeft: container.querySelector('[data-orient="left"]'),
    oRight: container.querySelector('[data-orient="right"]'),
  };

  function getCurrentSrc() {
    if (state.stack && state.stack.length) {
      const s = state.stack[state.sliceIndex] || state.stack[0];
      return s.src;
    }
    if (state.windowMap && state.windowMap[state.preset]) {
      return state.windowMap[state.preset];
    }
    return state.src;
  }

  function getOrientationLabels() {
    // Base radiological view: top=S, bottom=I, left=R, right=L
    let top = 'S', bottom = 'I', left = 'R', right = 'L';
    const steps = ((state.rotate % 360) + 360) % 360 / 90;
    for (let i = 0; i < steps; i++) {
      const nt = left, nr = top, nb = right, nl = bottom;
      top = nt; right = nr; bottom = nb; left = nl;
    }
    if (state.flipH) [left, right] = [right, left];
    if (state.flipV) [top, bottom] = [bottom, top];
    return { top, bottom, left, right };
  }

  function emitTransform() {
    if (!suppressSyncEmit && state.onTransformChange) {
      state.onTransformChange({
        zoom: state.zoom,
        panX: state.panX,
        panY: state.panY,
        rotate: state.rotate,
        flipH: state.flipH,
        flipV: state.flipV,
        invert: state.invert,
      });
    }
  }

  function applyFilterAndTransform() {
    const usingTrueWindow = Boolean(state.windowMap && state.windowMap[state.preset]);
    const bVal = usingTrueWindow ? 100 : state.brightness;
    const cVal = usingTrueWindow ? 100 : state.contrast;
    const filterStr = `brightness(${bVal}%) contrast(${cVal}%) invert(${state.invert ? 1 : 0})`;
    el.mainImg.style.filter = filterStr;
    el.compareImg.style.filter = filterStr;
    el.splitImg.style.filter = filterStr;

    const sx = state.flipH ? -state.zoom : state.zoom;
    const sy = state.flipV ? -state.zoom : state.zoom;
    const tfm = `translate(${state.panX}px, ${state.panY}px) scale(${sx}, ${sy}) rotate(${state.rotate}deg)`;
    el.canvasLayer.style.transform = tfm;
    el.splitCanvasLayer.style.transform = tfm;

    const ori = getOrientationLabels();
    el.oTop.textContent = ori.top;
    el.oBottom.textContent = ori.bottom;
    el.oLeft.textContent = ori.left;
    el.oRight.textContent = ori.right;

    const p = WL_PRESETS[state.preset] || WL_PRESETS.standard;
    const adjWC = Math.round(p.wc + (100 - state.brightness) * 4);
    const adjWW = Math.max(20, Math.round(p.ww * (100 / Math.max(40, state.contrast))));
    const winTag = usingTrueWindow ? ' [پنجره واقعی]' : '';
    el.hudBR.textContent = `Z:${state.zoom.toFixed(1)}× | W/L:${adjWW}/${adjWC}${winTag}${state.invert ? ' INV' : ''}`;
    el.hudTL.textContent = state.hudTopLeft;
    el.hudTR.textContent = state.stack && state.stack.length
      ? `Slice ${state.sliceIndex + 1}/${state.stack.length}`
      : state.hudTopRight;
    el.hudBL.textContent = state.stack && state.stack.length
      ? (state.stack[state.sliceIndex]?.label || state.hudBottomLeft)
      : state.hudBottomLeft;

    const showSplit = state.layoutMode === '1x2' && Boolean(state.compareSrc);
    el.stagesRow.classList.toggle('split-1x2', showSplit);
    el.splitStage.style.display = showSplit ? 'block' : 'none';
    if (showSplit) {
      el.splitTL.textContent = state.compareLabel || 'مقایسه';
      el.splitBL.textContent = state.compareLabel || 'نمای مرجع';
    }

    if (!showSplit && state.compareActive && state.compareSrc) {
      el.compareOverlay.style.display = 'block';
      el.divider.style.display = 'block';
      el.compareOverlay.style.clipPath = `inset(0 0 0 ${state.wipePct}%)`;
      el.divider.style.left = `${state.wipePct}%`;
    } else {
      el.compareOverlay.style.display = 'none';
      el.divider.style.display = 'none';
    }
    emitTransform();
  }

  function renderToolbar() {
    const hasPins = state.pins && state.pins.length > 0;
    const hasCompare = Boolean(state.compareSrc);
    const hasStack = Boolean(state.stack && state.stack.length > 1);
    el.toolbar.innerHTML = `
      <button type="button" class="pacs-tool-btn" data-act="zoomIn" title="بزرگنمایی">➕ زوم</button>
      <button type="button" class="pacs-tool-btn" data-act="zoomOut" title="کوچک‌نمایی">➖</button>
      <button type="button" class="pacs-tool-btn" data-act="rotate" title="چرخش ۹۰ درجه">↻ چرخش</button>
      <button type="button" class="pacs-tool-btn ${state.flipH ? 'active' : ''}" data-act="flipH" title="قرینه افقی (H)">↔ قرینه</button>
      <button type="button" class="pacs-tool-btn ${state.flipV ? 'active' : ''}" data-act="flipV" title="قرینه عمودی (V)">↕</button>
      <button type="button" class="pacs-tool-btn ${state.invert ? 'active' : ''}" data-act="invert" title="نگاتیو (I)">◐ نگاتیو</button>
      <button type="button" class="pacs-tool-btn ${state.wlDragMode ? 'active' : ''}" data-act="wlDrag" title="کشیدن موس برای W/L (کلید W)">🌓 W/L</button>
      <button type="button" class="pacs-tool-btn ${state.loupe ? 'active' : ''}" data-act="loupe" title="ذره‌بین ۳× (کلید L)">🔍 ذره‌بین</button>
      <button type="button" class="pacs-tool-btn ${state.rulerMode ? 'active' : ''}" data-act="ruler" title="خط‌کش (کلید R)">📏 خط‌کش</button>
      <button type="button" class="pacs-tool-btn ${state.angleMode ? 'active' : ''}" data-act="angle" title="زاویه‌سنج ۳ نقطه‌ای (کلید A)">∠ زاویه</button>
      <button type="button" class="pacs-tool-btn ${state.roiMode ? 'active' : ''}" data-act="roi" title="بیضی سنجش چگالی ROI (کلید O)">⭕ ROI</button>
      <button type="button" class="pacs-tool-btn ${state.ctrMode ? 'active' : ''}" data-act="ctr" title="نسبت قلبی-سینه‌ای CTR">📐 CTR</button>
      ${hasPins ? `<button type="button" class="pacs-tool-btn ${state.showLabels ? 'active' : ''}" data-act="labels">🏷️ برچسب‌ها</button>` : ''}
      ${hasCompare ? `<button type="button" class="pacs-tool-btn ${state.compareActive && state.layoutMode === '1x1' ? 'active' : ''}" data-act="compare">◫ مقایسه کشویی</button>` : ''}
      ${hasCompare ? `<button type="button" class="pacs-tool-btn ${state.layoutMode === '1x2' ? 'active' : ''}" data-act="layout1x2" title="چیدمان دوپنجره‌ای همزمان">⊞ 1×2</button>` : ''}
      ${hasStack ? `<button type="button" class="pacs-tool-btn ${state.cinePlaying ? 'active' : ''}" data-act="cineToggle" title="پخش خودکار استک (Space)">${state.cinePlaying ? '⏸ توقف' : '▶ Cine'}</button>` : ''}
      <button type="button" class="pacs-tool-btn" data-act="exportPng" title="خروجی تصویر PNG">📸 ذخیره</button>
      <button type="button" class="pacs-tool-btn ${state.showHelp ? 'active' : ''}" data-act="help" title="میانبرهای کیبورد (?)">?</button>
      <button type="button" class="pacs-tool-btn" data-act="reset" style="margin-right:auto">⟲ ریست</button>
    `;
  }

  function renderWLBar() {
    const presetChips = Object.entries(WL_PRESETS).map(([k, v]) => {
      const hasTrue = Boolean(state.windowMap && state.windowMap[k]);
      return `<button type="button" class="pacs-tool-btn ${state.preset === k ? 'active' : ''}" data-preset="${k}">${v.label}${hasTrue ? ' ★' : ''}</button>`;
    }).join('');
    el.wlBar.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center">${presetChips}</div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-right:auto">
        <label>Level <input type="range" min="45" max="170" value="${state.brightness}" data-slider="brightness"></label>
        <label>Window <input type="range" min="55" max="230" value="${state.contrast}" data-slider="contrast"></label>
      </div>
    `;
  }

  function renderHelpPop() {
    if (!state.showHelp) {
      el.helpPop.style.display = 'none';
      return;
    }
    el.helpPop.style.display = 'block';
    el.helpPop.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <strong>⌨️ میانبرهای ورک‌استیشن PACS</strong>
        <button type="button" class="pacs-tool-btn" data-close-help>✕</button>
      </div>
      <div class="pacs-help-grid">
        <span><kbd>W</kbd> تغییر W/L با درگ</span>
        <span><kbd>R</kbd> خط‌کش ۲ نقطه‌ای</span>
        <span><kbd>A</kbd> زاویه‌سنج ۳ نقطه‌ای</span>
        <span><kbd>O</kbd> بیضی ROI چگالی</span>
        <span><kbd>L</kbd> ذره‌بین ۳×</span>
        <span><kbd>I</kbd> نگاتیو</span>
        <span><kbd>H</kbd> / <kbd>V</kbd> قرینه افقی/عمودی</span>
        <span><kbd>Space</kbd> پخش/توقف Cine</span>
        <span><kbd>←</kbd> / <kbd>→</kbd> اسلایس قبلی/بعدی</span>
        <span><kbd>کلیک راست</kbd> کشیدن زنده W/L</span>
      </div>
    `;
  }

  function renderCtrBanner() {
    if (!state.ctrMode) {
      el.ctrBanner.style.display = 'none';
      return;
    }
    el.ctrBanner.style.display = 'flex';
    const n = state.ctrPoints.length;
    if (n < 2) {
      el.ctrBanner.innerHTML = `<span>📐 <strong>گام ۱ از ۲ (عرض قلب A):</strong> دو نقطه در پهن‌ترین حاشیه راست و چپ قلب کلیک کنید (${n}/2).</span>`;
    } else if (n < 4) {
      el.ctrBanner.innerHTML = `<span>📐 <strong>گام ۲ از ۲ (عرض داخلی قفسه سینه B):</strong> دو نقطه در لبه داخلی دنده‌ها کلیک کنید (${n - 2}/2).</span>`;
    } else {
      const [h1, h2, r1, r2] = state.ctrPoints;
      const distA = Math.hypot(h2.x - h1.x, h2.y - h1.y);
      const distB = Math.max(0.1, Math.hypot(r2.x - r1.x, r2.y - r1.y));
      const ctr = distA / distB;
      const badgeCls = ctr >= 0.5 ? 'danger' : 'emerald';
      const statusTxt = ctr >= 0.5 ? 'کاردیومگالی (در نمای PA ≥ 0.50)' : 'طبیعی (< 0.50 در نمای PA)';
      el.ctrBanner.innerHTML = `
        <span>📐 <strong>نتیجه CTR = A / B:</strong> <span class="mono" style="font-weight:900">${ctr.toFixed(2)}</span> (${Math.round(ctr * 100)}%)</span>
        <span class="badge ${badgeCls}">${statusTxt}</span>
        <button type="button" class="pacs-tool-btn" data-ctr-clear style="margin-right:auto">اندازه‌گیری مجدد</button>
      `;
    }
  }

  function renderRoiBanner() {
    if (!state.roiMode && !state.roiStats) {
      el.roiBanner.style.display = 'none';
      return;
    }
    el.roiBanner.style.display = 'flex';
    if (!state.roiStats) {
      el.roiBanner.innerHTML = `<span>⭕ <strong>حالت ROI فعال است:</strong> با کشیدن موس یک دایره یا بیضی روی ناحیه موردنظر بکشید تا میانگین چگالی و انحراف معیار محاسبه شود.</span>`;
      return;
    }
    const st = state.roiStats;
    const areaTxt = st.areaCm2 ? `${st.areaCm2.toFixed(2)} cm² (${st.areaPct.toFixed(1)}%)` : `${st.areaPct.toFixed(1)}%`;
    el.roiBanner.innerHTML = `
      <span>⭕ <strong>آمار ROI:</strong> Mean: <span class="mono" style="font-weight:900">${st.mean.toFixed(1)} ${st.unit}</span> · SD: <span class="mono">${st.sd.toFixed(1)}</span> · Min/Max: <span class="mono">${st.min.toFixed(0)}/${st.max.toFixed(0)}</span> · Area: <span class="mono">${areaTxt}</span></span>
      <button type="button" class="pacs-tool-btn" data-roi-clear style="margin-right:auto">پاک کردن ROI</button>
    `;
  }

  function computeRoiStats(box) {
    if (!box || box.rx < 0.8 || box.ry < 0.8) return null;
    const areaPct = Math.PI * box.rx * box.ry / 100; // % of 100x100 viewport
    let areaCm2 = null;
    if (state.pixelSpacing && state.dicomDims) {
      const rxMm = (box.rx / 100) * state.dicomDims.cols * state.pixelSpacing[1];
      const ryMm = (box.ry / 100) * state.dicomDims.rows * state.pixelSpacing[0];
      areaCm2 = (Math.PI * rxMm * ryMm) / 100;
    }
    // Use real DICOM HU values when attached
    if (state.dicomValues && state.dicomDims) {
      const { cols, rows } = state.dicomDims;
      const x0 = Math.max(0, Math.floor(((box.cx - box.rx) / 100) * cols));
      const x1 = Math.min(cols - 1, Math.ceil(((box.cx + box.rx) / 100) * cols));
      const y0 = Math.max(0, Math.floor(((box.cy - box.ry) / 100) * rows));
      const y1 = Math.min(rows - 1, Math.ceil(((box.cy + box.ry) / 100) * rows));
      let sum = 0, sumSq = 0, cnt = 0, mn = Infinity, mx = -Infinity;
      for (let y = y0; y <= y1; y++) {
        const ny = ((y / rows) * 100 - box.cy) / box.ry;
        for (let x = x0; x <= x1; x++) {
          const nx = ((x / cols) * 100 - box.cx) / box.rx;
          if (nx * nx + ny * ny <= 1) {
            const v = state.dicomValues[y * cols + x];
            sum += v; sumSq += v * v; cnt++;
            if (v < mn) mn = v;
            if (v > mx) mx = v;
          }
        }
      }
      if (!cnt) return null;
      const mean = sum / cnt;
      const sd = Math.sqrt(Math.max(0, sumSq / cnt - mean * mean));
      return { mean, sd, min: mn, max: mx, areaPct, areaCm2, unit: 'HU' };
    }
    // Otherwise sample rendered image pixels onto an offscreen canvas
    const img = el.mainImg;
    if (!img.complete || !img.naturalWidth) return null;
    try {
      const cw = 256, ch = 256;
      const c = document.createElement('canvas');
      c.width = cw; c.height = ch;
      const ctx2 = c.getContext('2d');
      ctx2.drawImage(img, 0, 0, cw, ch);
      const data = ctx2.getImageData(0, 0, cw, ch).data;
      const x0 = Math.max(0, Math.floor(((box.cx - box.rx) / 100) * cw));
      const x1 = Math.min(cw - 1, Math.ceil(((box.cx + box.rx) / 100) * cw));
      const y0 = Math.max(0, Math.floor(((box.cy - box.ry) / 100) * ch));
      const y1 = Math.min(ch - 1, Math.ceil(((box.cy + box.ry) / 100) * ch));
      let sum = 0, sumSq = 0, cnt = 0, mn = 255, mx = 0;
      for (let y = y0; y <= y1; y++) {
        const ny = ((y / ch) * 100 - box.cy) / box.ry;
        for (let x = x0; x <= x1; x++) {
          const nx = ((x / cw) * 100 - box.cx) / box.rx;
          if (nx * nx + ny * ny <= 1) {
            const idx = (y * cw + x) * 4;
            const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
            sum += lum; sumSq += lum * lum; cnt++;
            if (lum < mn) mn = lum;
            if (lum > mx) mx = lum;
          }
        }
      }
      if (!cnt) return null;
      const mean = sum / cnt;
      const sd = Math.sqrt(Math.max(0, sumSq / cnt - mean * mean));
      return { mean, sd, min: mn, max: mx, areaPct, unit: 'SI' };
    } catch {
      return null;
    }
  }

  function renderOverlays() {
    const svgParts = [];
    const pinAlpha = Math.max(0, Math.min(1, Number(state.pinOpacity ?? 1)));
    if (state.showLabels && state.showOverlayMasks && state.pins.length && pinAlpha > 0.02) {
      for (const pin of state.pins) {
        if (pin.layer && state.hiddenLayers.has(pin.layer)) continue;
        const active = pin.id === state.activePinId;
        const col = pin.color || '#22d3ee';
        if (pin.box) {
          svgParts.push(`<ellipse cx="${pin.x}" cy="${pin.y}" rx="${pin.box.rx || 5}" ry="${pin.box.ry || 4}" fill="${col}" fill-opacity="${(active ? 0.28 : 0.12) * pinAlpha}" stroke="${col}" stroke-opacity="${pinAlpha}" stroke-width="${active ? 0.7 : 0.35}" stroke-dasharray="${active ? '' : '1.2 1'}"/>`);
        }
        if (typeof pin.lx === 'number' && typeof pin.ly === 'number') {
          svgParts.push(`<line x1="${pin.x}" y1="${pin.y}" x2="${pin.lx}" y2="${pin.ly}" stroke="${active ? '#10b981' : col}" stroke-width="${active ? 0.65 : 0.38}" stroke-opacity="${0.9 * pinAlpha}"/>`);
        }
      }
    }

    // Ruler
    if (state.rulerPoints.length === 1) {
      const p1 = state.rulerPoints[0];
      svgParts.push(`<circle cx="${p1.x}" cy="${p1.y}" r="1.2" fill="#f59e0b"/>`);
    } else if (state.rulerPoints.length === 2) {
      const [p1, p2] = state.rulerPoints;
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      let labelTxt = `${dist.toFixed(1)}%`;
      if (state.pixelSpacing && state.dicomDims) {
        const dxMm = ((p2.x - p1.x) / 100) * state.dicomDims.cols * state.pixelSpacing[1];
        const dyMm = ((p2.y - p1.y) / 100) * state.dicomDims.rows * state.pixelSpacing[0];
        const mm = Math.hypot(dxMm, dyMm);
        labelTxt = mm >= 100 ? `${(mm / 10).toFixed(1)} cm` : `${mm.toFixed(1)} mm`;
      }
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      svgParts.push(`
        <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#f59e0b" stroke-width="0.65"/>
        <circle cx="${p1.x}" cy="${p1.y}" r="1.1" fill="#f59e0b"/>
        <circle cx="${p2.x}" cy="${p2.y}" r="1.1" fill="#f59e0b"/>
        <rect x="${midX - 10}" y="${midY - 3.6}" width="20" height="5" rx="1.2" fill="rgba(2,6,15,0.88)" stroke="#f59e0b" stroke-width="0.3"/>
        <text x="${midX}" y="${midY - 0.3}" fill="#fde68a" font-size="2.6" font-family="monospace" text-anchor="middle">${labelTxt}</text>
      `);
    }

    // 3-Point Angle Tool
    if (state.anglePoints.length >= 1) {
      const [a, v, c] = state.anglePoints;
      svgParts.push(`<circle cx="${a.x}" cy="${a.y}" r="1.1" fill="#38bdf8"/>`);
      if (v) {
        svgParts.push(`<line x1="${a.x}" y1="${a.y}" x2="${v.x}" y2="${v.y}" stroke="#38bdf8" stroke-width="0.65"/>`);
        svgParts.push(`<circle cx="${v.x}" cy="${v.y}" r="1.3" fill="#22d3ee"/>`);
      }
      if (v && c) {
        svgParts.push(`<line x1="${v.x}" y1="${v.y}" x2="${c.x}" y2="${c.y}" stroke="#38bdf8" stroke-width="0.65"/>`);
        svgParts.push(`<circle cx="${c.x}" cy="${c.y}" r="1.1" fill="#38bdf8"/>`);
        const v1x = a.x - v.x, v1y = a.y - v.y;
        const v2x = c.x - v.x, v2y = c.y - v.y;
        const mag = Math.max(1e-5, Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y));
        const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / mag));
        const deg = (Math.acos(cos) * 180) / Math.PI;
        svgParts.push(`
          <rect x="${v.x - 9}" y="${v.y - 7.5}" width="18" height="5.2" rx="1.2" fill="rgba(2,6,15,0.9)" stroke="#38bdf8" stroke-width="0.35"/>
          <text x="${v.x}" y="${v.y - 3.9}" fill="#7dd3fc" font-size="2.8" font-family="monospace" text-anchor="middle">${deg.toFixed(1)}°</text>
        `);
      }
    }

    // ROI Oval
    if (state.roiBox) {
      const b = state.roiBox;
      svgParts.push(`<ellipse cx="${b.cx}" cy="${b.cy}" rx="${b.rx}" ry="${b.ry}" fill="rgba(16,185,129,0.14)" stroke="#10b981" stroke-width="0.6" stroke-dasharray="1.4 0.9"/>`);
      if (state.roiStats) {
        svgParts.push(`
          <rect x="${b.cx - 12}" y="${Math.max(1, b.cy - b.ry - 6)}" width="24" height="5" rx="1.1" fill="rgba(2,6,15,0.9)" stroke="#10b981" stroke-width="0.3"/>
          <text x="${b.cx}" y="${Math.max(4.5, b.cy - b.ry - 2.5)}" fill="#6ee7b7" font-size="2.5" font-family="monospace" text-anchor="middle">${state.roiStats.mean.toFixed(0)} ${state.roiStats.unit}</text>
        `);
      }
    }

    // CTR A & B Lines
    const cp = state.ctrPoints;
    if (cp.length >= 1) svgParts.push(`<circle cx="${cp[0].x}" cy="${cp[0].y}" r="1.2" fill="#22d3ee"/>`);
    if (cp.length >= 2) {
      const dA = Math.hypot(cp[1].x - cp[0].x, cp[1].y - cp[0].y);
      svgParts.push(`
        <line x1="${cp[0].x}" y1="${cp[0].y}" x2="${cp[1].x}" y2="${cp[1].y}" stroke="#22d3ee" stroke-width="0.8"/>
        <circle cx="${cp[1].x}" cy="${cp[1].y}" r="1.2" fill="#22d3ee"/>
        <text x="${(cp[0].x + cp[1].x) / 2}" y="${(cp[0].y + cp[1].y) / 2 - 1.4}" fill="#67e8f9" font-size="2.8" font-family="monospace" text-anchor="middle">A:${dA.toFixed(1)}</text>
      `);
    }
    if (cp.length >= 3) svgParts.push(`<circle cx="${cp[2].x}" cy="${cp[2].y}" r="1.2" fill="#fbbf24"/>`);
    if (cp.length === 4) {
      const dA = Math.hypot(cp[1].x - cp[0].x, cp[1].y - cp[0].y);
      const dB = Math.max(0.1, Math.hypot(cp[3].x - cp[2].x, cp[3].y - cp[2].y));
      const ctr = (dA / dB).toFixed(2);
      svgParts.push(`
        <line x1="${cp[2].x}" y1="${cp[2].y}" x2="${cp[3].x}" y2="${cp[3].y}" stroke="#fbbf24" stroke-width="0.8"/>
        <circle cx="${cp[3].x}" cy="${cp[3].y}" r="1.2" fill="#fbbf24"/>
        <rect x="${(cp[2].x + cp[3].x) / 2 - 12}" y="${(cp[2].y + cp[3].y) / 2 + 1}" width="24" height="5.5" rx="1.2" fill="rgba(2,6,15,0.9)" stroke="#fbbf24" stroke-width="0.35"/>
        <text x="${(cp[2].x + cp[3].x) / 2}" y="${(cp[2].y + cp[3].y) / 2 + 4.8}" fill="#fde68a" font-size="2.8" font-family="monospace" text-anchor="middle">CTR=${ctr}</text>
      `);
    }

    // Synced Crosshair in 1x2 Split Mode
    let crossSvg = '';
    if (state.layoutMode === '1x2' && state.crosshair) {
      const { x, y } = state.crosshair;
      crossSvg = `
        <line x1="${x}" y1="0" x2="${x}" y2="100" stroke="rgba(34,211,238,0.65)" stroke-width="0.35" stroke-dasharray="1.5 1.5"/>
        <line x1="0" y1="${y}" x2="100" y2="${y}" stroke="rgba(34,211,238,0.65)" stroke-width="0.35" stroke-dasharray="1.5 1.5"/>
        <circle cx="${x}" cy="${y}" r="1.2" fill="none" stroke="#22d3ee" stroke-width="0.4"/>
      `;
    }
    el.overlaySvg.innerHTML = svgParts.join('') + crossSvg;
    el.splitOverlaySvg.innerHTML = crossSvg;

    if (!state.showLabels || !state.pins.length || pinAlpha <= 0.02) {
      el.pinsLayer.innerHTML = '';
    } else {
      el.pinsLayer.style.opacity = String(pinAlpha);
      el.pinsLayer.innerHTML = state.pins
        .filter((pin) => !pin.layer || !state.hiddenLayers.has(pin.layer))
        .map((pin) => {
          const active = pin.id === state.activePinId ? 'active' : '';
          const px = typeof pin.lx === 'number' ? pin.lx : pin.x;
          const py = typeof pin.ly === 'number' ? pin.ly : pin.y;
          return `
            <button type="button" class="pacs-pin-dot ${active}" data-pin-id="${pin.id}" style="left:${pin.x}%;top:${pin.y}%;pointer-events:auto;${pin.color ? `border-color:${pin.color}` : ''}" title="${pin.name}"></button>
            <button type="button" class="pacs-pin-pill ${active}" data-pin-id="${pin.id}" style="left:${px}%;top:${py}%;pointer-events:auto">${pin.name}</button>
          `;
        }).join('');
    }
    renderCtrBanner();
    renderRoiBanner();
  }

  function renderFilmstrip() {
    if (!state.stack || !state.stack.length) {
      el.filmstrip.style.display = 'none';
      el.filmstrip.innerHTML = '';
      return;
    }
    el.filmstrip.style.display = 'flex';
    el.filmstrip.innerHTML = `
      <button type="button" class="pacs-tool-btn ${state.cinePlaying ? 'active' : ''}" data-cine-toggle title="پخش/توقف Cine">${state.cinePlaying ? '⏸' : '▶'}</button>
      <select data-cine-fps title="سرعت Cine" style="background:rgba(15,23,42,0.9);color:#e2e8f0;border:1px solid rgba(148,163,184,0.3);border-radius:6px;padding:2px 4px;font-size:10.5px">
        ${[2, 4, 5, 8, 10].map((f) => `<option value="${f}" ${f === state.cineFps ? 'selected' : ''}>${f} fps</option>`).join('')}
      </select>
      <button type="button" class="pacs-tool-btn" data-slice-step="-1">◀</button>
      <input type="range" min="0" max="${state.stack.length - 1}" value="${state.sliceIndex}" data-slice-range style="width:105px;accent-color:#22d3ee;flex-shrink:0" />
      <button type="button" class="pacs-tool-btn" data-slice-step="1">▶</button>
      ${state.stack.map((sl, idx) => `
        <button type="button" class="filmstrip-thumb ${idx === state.sliceIndex ? 'active' : ''}" data-slice-idx="${idx}" title="${sl.label || `Slice ${idx + 1}`}">
          <img src="${sl.src}" alt="اسلایس ${idx + 1}" loading="lazy" />
          <span>${idx + 1}</span>
        </button>
      `).join('')}
    `;
    const activeThumb = el.filmstrip.querySelector('.filmstrip-thumb.active');
    if (activeThumb) activeThumb.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function setSlice(idx) {
    if (!state.stack || !state.stack.length) return;
    const clamped = ((idx % state.stack.length) + state.stack.length) % state.stack.length;
    state.sliceIndex = clamped;
    el.mainImg.src = getCurrentSrc();
    if (state.roiBox) state.roiStats = computeRoiStats(state.roiBox);
    applyFilterAndTransform();
    renderOverlays();
    renderFilmstrip();
    if (state.onSliceChange) state.onSliceChange(clamped, state.stack[clamped]);
  }

  function setCinePlaying(play) {
    if (cineTimer) { clearInterval(cineTimer); cineTimer = null; }
    state.cinePlaying = Boolean(play && state.stack && state.stack.length > 1);
    if (state.cinePlaying) {
      cineTimer = setInterval(() => {
        setSlice(state.sliceIndex + 1);
      }, Math.round(1000 / Math.max(1, state.cineFps)));
    }
    renderToolbar();
    renderFilmstrip();
  }

  function exportAnnotatedPng() {
    const img = el.mainImg;
    if (!img.complete || !img.naturalWidth) return;
    const w = Math.min(1200, img.naturalWidth);
    const h = Math.round(w * (img.naturalHeight / img.naturalWidth));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx2 = c.getContext('2d');
    const usingTrueWindow = Boolean(state.windowMap && state.windowMap[state.preset]);
    const bVal = usingTrueWindow ? 100 : state.brightness;
    const cVal = usingTrueWindow ? 100 : state.contrast;
    ctx2.fillStyle = '#000';
    ctx2.fillRect(0, 0, w, h);
    ctx2.save();
    ctx2.translate(w / 2, h / 2);
    ctx2.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
    ctx2.rotate((state.rotate * Math.PI) / 180);
    ctx2.filter = `brightness(${bVal}%) contrast(${cVal}%) invert(${state.invert ? 1 : 0})`;
    ctx2.drawImage(img, -w / 2, -h / 2, w, h);
    ctx2.restore();

    // Draw SVG overlay + orientation labels
    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 100 100" preserveAspectRatio="none">${el.overlaySvg.innerHTML}</svg>`;
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const ov = new Image();
    ov.onload = () => {
      ctx2.drawImage(ov, 0, 0, w, h);
      URL.revokeObjectURL(url);
      const ori = getOrientationLabels();
      ctx2.font = 'bold 14px monospace';
      ctx2.fillStyle = '#22d3ee';
      ctx2.fillText(ori.top, w / 2 - 4, 18);
      ctx2.fillText(ori.bottom, w / 2 - 4, h - 8);
      ctx2.fillText(ori.left, 8, h / 2);
      ctx2.fillText(ori.right, w - 18, h / 2);
      ctx2.font = '12px monospace';
      ctx2.fillStyle = 'rgba(255,255,255,0.85)';
      ctx2.fillText(`RadioLab Studio PACS · ${state.hudTopLeft || ''}`, 10, 18);
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = `radiolab-pacs-${Date.now()}.png`;
      a.click();
    };
    ov.src = url;
  }

  function clearActivePointerTools(except) {
    if (except !== 'wlDrag') state.wlDragMode = false;
    if (except !== 'ruler') { state.rulerMode = false; if (except) state.rulerPoints = []; }
    if (except !== 'angle') { state.angleMode = false; if (except) state.anglePoints = []; }
    if (except !== 'roi') state.roiMode = false;
    if (except !== 'ctr') { state.ctrMode = false; if (except) state.ctrPoints = []; }
  }

  function handleAction(act) {
    if (act === 'zoomIn') state.zoom = Math.min(5, +(state.zoom + 0.35).toFixed(2));
    else if (act === 'zoomOut') state.zoom = Math.max(0.8, +(state.zoom - 0.35).toFixed(2));
    else if (act === 'rotate') state.rotate = (state.rotate + 90) % 360;
    else if (act === 'flipH') state.flipH = !state.flipH;
    else if (act === 'flipV') state.flipV = !state.flipV;
    else if (act === 'invert') state.invert = !state.invert;
    else if (act === 'wlDrag') {
      const next = !state.wlDragMode;
      clearActivePointerTools('wlDrag');
      state.wlDragMode = next;
    }
    else if (act === 'loupe') {
      state.loupe = !state.loupe;
      if (!state.loupe) el.loupe.style.display = 'none';
    }
    else if (act === 'ruler') {
      const next = !state.rulerMode;
      clearActivePointerTools('ruler');
      state.rulerMode = next;
      if (!state.rulerMode) state.rulerPoints = [];
      renderOverlays();
    }
    else if (act === 'angle') {
      const next = !state.angleMode;
      clearActivePointerTools('angle');
      state.angleMode = next;
      if (!state.angleMode) state.anglePoints = [];
      renderOverlays();
    }
    else if (act === 'roi') {
      const next = !state.roiMode;
      clearActivePointerTools('roi');
      state.roiMode = next;
      renderOverlays();
    }
    else if (act === 'ctr') {
      const next = !state.ctrMode;
      clearActivePointerTools('ctr');
      state.ctrMode = next;
      if (!state.ctrMode) state.ctrPoints = [];
      renderOverlays();
    }
    else if (act === 'labels') {
      state.showLabels = !state.showLabels;
      renderOverlays();
    }
    else if (act === 'compare') {
      state.layoutMode = '1x1';
      state.compareActive = !state.compareActive;
    }
    else if (act === 'layout1x2') {
      state.layoutMode = state.layoutMode === '1x2' ? '1x1' : '1x2';
      renderOverlays();
    }
    else if (act === 'cineToggle') {
      setCinePlaying(!state.cinePlaying);
      return;
    }
    else if (act === 'exportPng') {
      exportAnnotatedPng();
      return;
    }
    else if (act === 'help') {
      state.showHelp = !state.showHelp;
      renderHelpPop();
    }
    else if (act === 'reset') {
      setCinePlaying(false);
      state.zoom = 1; state.panX = 0; state.panY = 0; state.rotate = 0;
      state.flipH = false; state.flipV = false; state.invert = false;
      state.rulerPoints = []; state.ctrPoints = []; state.anglePoints = [];
      state.roiBox = null; state.roiStats = null; state.crosshair = null;
      clearActivePointerTools(null);
      const p = WL_PRESETS[state.preset] || WL_PRESETS.standard;
      state.brightness = p.brightness; state.contrast = p.contrast;
      renderWLBar();
      renderOverlays();
    }
    renderToolbar();
    applyFilterAndTransform();
  }

  el.toolbar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    handleAction(btn.dataset.act);
  });

  el.helpPop.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-help]')) {
      state.showHelp = false;
      renderHelpPop();
      renderToolbar();
    }
  });

  el.ctrBanner.addEventListener('click', (e) => {
    if (e.target.closest('[data-ctr-clear]')) {
      state.ctrPoints = [];
      renderOverlays();
    }
  });

  el.roiBanner.addEventListener('click', (e) => {
    if (e.target.closest('[data-roi-clear]')) {
      state.roiBox = null;
      state.roiStats = null;
      renderOverlays();
    }
  });

  el.wlBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    const key = btn.dataset.preset;
    const p = WL_PRESETS[key];
    if (!p) return;
    state.preset = key;
    state.brightness = p.brightness;
    state.contrast = p.contrast;
    if (state.windowMap) {
      el.mainImg.src = getCurrentSrc();
    }
    renderWLBar();
    applyFilterAndTransform();
  });

  el.wlBar.addEventListener('input', (e) => {
    const sl = e.target.closest('[data-slider]');
    if (!sl) return;
    state[sl.dataset.slider] = Number(sl.value);
    applyFilterAndTransform();
  });

  el.pinsLayer.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pin-id]');
    if (!btn) return;
    e.stopPropagation();
    state.activePinId = btn.dataset.pinId;
    renderOverlays();
    const found = state.pins.find((p) => p.id === state.activePinId);
    if (found && state.onPinSelect) state.onPinSelect(found);
  });

  el.filmstrip.addEventListener('click', (e) => {
    if (e.target.closest('[data-cine-toggle]')) return setCinePlaying(!state.cinePlaying);
    const thumb = e.target.closest('[data-slice-idx]');
    if (thumb) return setSlice(Number(thumb.dataset.sliceIdx));
    const step = e.target.closest('[data-slice-step]');
    if (step) return setSlice(state.sliceIndex + Number(step.dataset.sliceStep));
  });

  el.filmstrip.addEventListener('change', (e) => {
    if (e.target.matches('[data-cine-fps]')) {
      state.cineFps = Number(e.target.value) || 5;
      if (state.cinePlaying) setCinePlaying(true);
    }
  });

  el.filmstrip.addEventListener('input', (e) => {
    if (e.target.matches('[data-slice-range]')) setSlice(Number(e.target.value));
  });

  el.divider.addEventListener('pointerdown', (e) => {
    wiping = true;
    el.divider.setPointerCapture(e.pointerId);
    e.stopPropagation();
  });

  window.addEventListener('pointermove', (e) => {
    if (wiping) {
      const rect = el.stage.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      state.wipePct = Math.max(4, Math.min(96, pct));
      applyFilterAndTransform();
    } else if (wlDragging) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      state.contrast = Math.max(40, Math.min(250, Math.round(dragStart.c + dx * 0.6)));
      state.brightness = Math.max(40, Math.min(180, Math.round(dragStart.b - dy * 0.45)));
      const cSl = el.wlBar.querySelector('[data-slider="contrast"]');
      const bSl = el.wlBar.querySelector('[data-slider="brightness"]');
      if (cSl) cSl.value = state.contrast;
      if (bSl) bSl.value = state.brightness;
      applyFilterAndTransform();
    }
  }, { signal });

  window.addEventListener('pointerup', () => {
    if (roiDragging && state.roiBox) {
      state.roiStats = computeRoiStats(state.roiBox);
      renderOverlays();
    }
    wiping = false;
    dragging = false;
    wlDragging = false;
    roiDragging = false;
  }, { signal });

  function clientToNormalized(clientX, clientY, stageEl = el.stage) {
    const sRect = stageEl.getBoundingClientRect();
    if (!sRect.width || !sRect.height) return { x: 50, y: 50 };
    const cx = sRect.left + sRect.width / 2 + state.panX;
    const cy = sRect.top + sRect.height / 2 + state.panY;
    const sx = state.flipH ? -state.zoom : state.zoom;
    const sy = state.flipV ? -state.zoom : state.zoom;
    const dx1 = (clientX - cx) / sx;
    const dy1 = (clientY - cy) / sy;
    const rad = (-state.rotate * Math.PI) / 180;
    const ux = dx1 * Math.cos(rad) - dy1 * Math.sin(rad);
    const uy = dx1 * Math.sin(rad) + dy1 * Math.cos(rad);
    return {
      x: Math.max(0, Math.min(100, 50 + (ux / sRect.width) * 100)),
      y: Math.max(0, Math.min(100, 50 + (uy / sRect.height) * 100)),
    };
  }

  el.stage.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  el.stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('[data-pin-id]') || e.target.closest('[data-role="divider"]') || e.target.closest('[data-role="helpPop"]')) return;
    if (e.button === 2 || state.wlDragMode) {
      wlDragging = true;
      dragStart = { x: e.clientX, y: e.clientY, b: state.brightness, c: state.contrast };
      return;
    }

    const { x, y } = clientToNormalized(e.clientX, e.clientY);

    if (state.ctrMode) {
      if (state.ctrPoints.length >= 4) state.ctrPoints = [{ x, y }];
      else state.ctrPoints.push({ x, y });
      renderOverlays();
      return;
    }
    if (state.angleMode) {
      if (state.anglePoints.length >= 3) state.anglePoints = [{ x, y }];
      else state.anglePoints.push({ x, y });
      renderOverlays();
      return;
    }
    if (state.rulerMode) {
      if (state.rulerPoints.length >= 2) state.rulerPoints = [{ x, y }];
      else state.rulerPoints.push({ x, y });
      renderOverlays();
      return;
    }
    if (state.roiMode) {
      roiDragging = true;
      roiStart = { x, y };
      state.roiBox = { cx: x, cy: y, rx: 1, ry: 1 };
      state.roiStats = null;
      renderOverlays();
      return;
    }
    dragging = true;
    dragStart = { x: e.clientX, y: e.clientY, panX: state.panX, panY: state.panY };
  });

  el.stage.addEventListener('pointermove', (e) => {
    if (roiDragging && roiStart) {
      const { x, y } = clientToNormalized(e.clientX, e.clientY);
      state.roiBox = {
        cx: (roiStart.x + x) / 2,
        cy: (roiStart.y + y) / 2,
        rx: Math.max(1, Math.abs(x - roiStart.x) / 2),
        ry: Math.max(1, Math.abs(y - roiStart.y) / 2),
      };
      renderOverlays();
      return;
    }
    if (dragging) {
      state.panX = dragStart.panX + (e.clientX - dragStart.x);
      state.panY = dragStart.panY + (e.clientY - dragStart.y);
      applyFilterAndTransform();
    }
    if (state.layoutMode === '1x2') {
      state.crosshair = clientToNormalized(e.clientX, e.clientY, el.stage);
      renderOverlays();
    }
    if (state.loupe) {
      const sRect = el.stage.getBoundingClientRect();
      const iRect = el.mainImg.getBoundingClientRect();
      const lx = e.clientX - sRect.left;
      const ly = e.clientY - sRect.top;
      if (e.clientX >= iRect.left && e.clientX <= iRect.right && e.clientY >= iRect.top && e.clientY <= iRect.bottom) {
        const relX = ((e.clientX - iRect.left) / iRect.width) * 100;
        const relY = ((e.clientY - iRect.top) / iRect.height) * 100;
        el.loupe.style.display = 'block';
        el.loupe.style.left = `${lx - 70}px`;
        el.loupe.style.top = `${ly - 70}px`;
        el.loupe.style.backgroundImage = `url("${getCurrentSrc()}")`;
        el.loupe.style.backgroundSize = `${iRect.width * 2.8}px ${iRect.height * 2.8}px`;
        el.loupe.style.backgroundPosition = `${relX}% ${relY}%`;
        el.loupe.style.filter = el.mainImg.style.filter;
      } else {
        el.loupe.style.display = 'none';
      }
    }
  });

  el.stage.addEventListener('pointerleave', () => {
    el.loupe.style.display = 'none';
  });

  el.stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (state.stack && state.stack.length && !e.ctrlKey && !e.shiftKey) {
      setSlice(state.sliceIndex + (e.deltaY > 0 ? 1 : -1));
      return;
    }
    const delta = e.deltaY < 0 ? 0.18 : -0.18;
    state.zoom = Math.max(0.8, Math.min(5, +(state.zoom + delta).toFixed(2)));
    applyFilterAndTransform();
  }, { passive: false });

  el.splitStage.addEventListener('pointermove', (e) => {
    if (state.layoutMode === '1x2') {
      state.crosshair = clientToNormalized(e.clientX, e.clientY, el.splitStage);
      renderOverlays();
    }
  });
  el.splitStage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.18 : -0.18;
    state.zoom = Math.max(0.8, Math.min(5, +(state.zoom + delta).toFixed(2)));
    applyFilterAndTransform();
  }, { passive: false });

  // Keyboard shortcuts when PACS shell or page is active (skip inputs/selects)
  window.addEventListener('keydown', (e) => {
    if (!document.body.contains(container)) return;
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'w') { e.preventDefault(); handleAction('wlDrag'); }
    else if (k === 'r') { e.preventDefault(); handleAction('ruler'); }
    else if (k === 'a') { e.preventDefault(); handleAction('angle'); }
    else if (k === 'o') { e.preventDefault(); handleAction('roi'); }
    else if (k === 'l') { e.preventDefault(); handleAction('loupe'); }
    else if (k === 'i') { e.preventDefault(); handleAction('invert'); }
    else if (k === 'h') { e.preventDefault(); handleAction('flipH'); }
    else if (k === 'v') { e.preventDefault(); handleAction('flipV'); }
    else if (e.key === '?') { e.preventDefault(); handleAction('help'); }
    else if (e.key === ' ' && state.stack && state.stack.length > 1) { e.preventDefault(); handleAction('cineToggle'); }
    else if (e.key === 'ArrowRight' && state.stack && state.stack.length > 1) { e.preventDefault(); setSlice(state.sliceIndex + 1); }
    else if (e.key === 'ArrowLeft' && state.stack && state.stack.length > 1) { e.preventDefault(); setSlice(state.sliceIndex - 1); }
  }, { signal });

  function update(next = {}) {
    Object.assign(state, next);
    if (next.hiddenLayers) state.hiddenLayers = new Set(next.hiddenLayers);
    if (next.preset && WL_PRESETS[next.preset] && next.brightness === undefined) {
      state.brightness = WL_PRESETS[next.preset].brightness;
      state.contrast = WL_PRESETS[next.preset].contrast;
    }
    if (next.src !== undefined || next.stack !== undefined || next.windowMap !== undefined) {
      setCinePlaying(false);
      state.zoom = 1; state.panX = 0; state.panY = 0; state.rotate = 0;
      state.flipH = false; state.flipV = false;
      state.rulerPoints = []; state.ctrPoints = []; state.anglePoints = [];
      state.roiBox = null; state.roiStats = null;
      el.mainImg.src = getCurrentSrc();
    }
    if (next.compareSrc !== undefined) {
      el.compareImg.src = next.compareSrc || '';
      el.splitImg.src = next.compareSrc || '';
      state.compareActive = Boolean(next.compareActive && next.compareSrc);
    }
    renderToolbar();
    renderWLBar();
    renderOverlays();
    renderFilmstrip();
    applyFilterAndTransform();
  }

  el.mainImg.src = getCurrentSrc();
  if (state.compareSrc) {
    el.compareImg.src = state.compareSrc;
    el.splitImg.src = state.compareSrc;
  }
  renderToolbar();
  renderWLBar();
  renderOverlays();
  renderFilmstrip();
  applyFilterAndTransform();

  return {
    update,
    setSlice,
    syncTransform(t) {
      suppressSyncEmit = true;
      state.zoom = t.zoom;
      state.panX = t.panX;
      state.panY = t.panY;
      state.rotate = t.rotate;
      state.flipH = Boolean(t.flipH);
      state.flipV = Boolean(t.flipV);
      state.invert = Boolean(t.invert);
      applyFilterAndTransform();
      suppressSyncEmit = false;
    },
    setActivePin(pinId) {
      state.activePinId = pinId;
      renderOverlays();
    },
    toggleLayer(layerKey, visible) {
      if (visible) state.hiddenLayers.delete(layerKey);
      else state.hiddenLayers.add(layerKey);
      renderOverlays();
    },
    setPinOpacity(alpha) {
      state.pinOpacity = Math.max(0, Math.min(1, Number(alpha)));
      renderOverlays();
    },
    setShowLabels(v) {
      state.showLabels = v;
      renderToolbar();
      renderOverlays();
    },
    exportPng: exportAnnotatedPng,
    destroy() {
      abortCtrl.abort();
    },
    getState: () => state,
  };
}
