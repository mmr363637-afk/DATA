// RadioLab Studio — Interactive PACS Workstation Engine v2
// Supports AbortController listener cleanup, Zoom/Pan/Rotate, Live Window-Level (WW/WL),
// True Multi-Window Map switching, Invert, 3x Loupe, 2-Point Caliper & Automatic CTR (A/B),
// Slide-to-Compare Wipe, Anatomical Pins/Layers, Multi-Slice Filmstrip, and Dual-Viewport Sync Lock.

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
    windowMap: options.windowMap || null, // optional { lung: '...', mediastinum: '...', bone: '...' }
    compareSrc: options.compareSrc || '',
    compareLabel: options.compareLabel || 'مقایسه',
    compareActive: Boolean(options.compareActive && options.compareSrc),
    wipePct: 50,
    zoom: 1,
    panX: 0,
    panY: 0,
    rotate: 0,
    invert: false,
    preset: options.preset || 'standard',
    brightness: WL_PRESETS[options.preset || 'standard']?.brightness ?? 100,
    contrast: WL_PRESETS[options.preset || 'standard']?.contrast ?? 100,
    loupe: false,
    rulerMode: false,
    rulerPoints: [],
    ctrMode: false,
    ctrPoints: [], // up to 4 points: [heartL, heartR, ribL, ribR]
    showLabels: options.showLabels !== false,
    showOverlayMasks: options.showOverlayMasks !== false,
    activePinId: options.activePinId || null,
    pins: options.pins || [],
    hiddenLayers: new Set(options.hiddenLayers || []),
    stack: options.stack || null, // [{ src, label, note }]
    sliceIndex: options.sliceIndex || 0,
    hudTopLeft: options.hudTopLeft || '',
    hudTopRight: options.hudTopRight || '',
    hudBottomLeft: options.hudBottomLeft || '',
    onPinSelect: options.onPinSelect || null,
    onSliceChange: options.onSliceChange || null,
    onTransformChange: options.onTransformChange || null,
  };

  let dragging = false;
  let wiping = false;
  let suppressSyncEmit = false;
  let dragStart = { x: 0, y: 0, panX: 0, panY: 0 };

  container.innerHTML = `
    <div class="pacs-shell">
      <div class="pacs-toolbar" data-role="toolbar"></div>
      <div class="pacs-stage-wrap" data-role="stage">
        <div class="pacs-hud-top">
          <span data-hud="tl"></span>
          <span data-hud="tr"></span>
        </div>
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
      </div>
      <div class="pacs-ctr-banner" data-role="ctrBanner" style="display:none"></div>
      <div class="pacs-wl-bar" data-role="wlBar"></div>
      <div class="filmstrip-bar" data-role="filmstrip" style="display:none"></div>
    </div>
  `;

  const el = {
    toolbar: container.querySelector('[data-role="toolbar"]'),
    stage: container.querySelector('[data-role="stage"]'),
    canvasLayer: container.querySelector('[data-role="canvasLayer"]'),
    mainImg: container.querySelector('[data-role="mainImg"]'),
    compareOverlay: container.querySelector('[data-role="compareOverlay"]'),
    compareImg: container.querySelector('[data-role="compareImg"]'),
    divider: container.querySelector('[data-role="divider"]'),
    overlaySvg: container.querySelector('[data-role="overlaySvg"]'),
    pinsLayer: container.querySelector('[data-role="pinsLayer"]'),
    loupe: container.querySelector('[data-role="loupe"]'),
    ctrBanner: container.querySelector('[data-role="ctrBanner"]'),
    wlBar: container.querySelector('[data-role="wlBar"]'),
    filmstrip: container.querySelector('[data-role="filmstrip"]'),
    hudTL: container.querySelector('[data-hud="tl"]'),
    hudTR: container.querySelector('[data-hud="tr"]'),
    hudBL: container.querySelector('[data-hud="bl"]'),
    hudBR: container.querySelector('[data-hud="br"]'),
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

  function emitTransform() {
    if (!suppressSyncEmit && state.onTransformChange) {
      state.onTransformChange({
        zoom: state.zoom,
        panX: state.panX,
        panY: state.panY,
        rotate: state.rotate,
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
    el.canvasLayer.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom}) rotate(${state.rotate}deg)`;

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

    if (state.compareActive && state.compareSrc) {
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
    el.toolbar.innerHTML = `
      <button type="button" class="pacs-tool-btn" data-act="zoomIn" title="بزرگنمایی">➕ زوم</button>
      <button type="button" class="pacs-tool-btn" data-act="zoomOut" title="کوچک‌نمایی">➖</button>
      <button type="button" class="pacs-tool-btn" data-act="rotate" title="چرخش ۹۰ درجه">↻ چرخش</button>
      <button type="button" class="pacs-tool-btn ${state.invert ? 'active' : ''}" data-act="invert" title="معکوس‌سازی نگاتیو">◐ نگاتیو</button>
      <button type="button" class="pacs-tool-btn ${state.loupe ? 'active' : ''}" data-act="loupe" title="ذره‌بین ۳ برابر">🔍 ذره‌بین</button>
      <button type="button" class="pacs-tool-btn ${state.rulerMode ? 'active' : ''}" data-act="ruler" title="اندازه‌گیری خط‌کش">📏 خط‌کش</button>
      <button type="button" class="pacs-tool-btn ${state.ctrMode ? 'active' : ''}" data-act="ctr" title="محاسبه خودکار نسبت قلبی-سینه‌ای (CTR = A / B)">📐 CTR</button>
      ${hasPins ? `<button type="button" class="pacs-tool-btn ${state.showLabels ? 'active' : ''}" data-act="labels">🏷️ برچسب‌ها</button>` : ''}
      ${hasCompare ? `<button type="button" class="pacs-tool-btn ${state.compareActive ? 'active' : ''}" data-act="compare">◫ مقایسه کشویی</button>` : ''}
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
      el.ctrBanner.innerHTML = `<span>📐 <strong>گام ۲ از ۲ (عرض داخلی قفسه سینه B):</strong> دو نقطه در لبه داخلی دنده‌ها در پهن‌ترین سطح دیافراگم کلیک کنید (${n - 2}/2).</span>`;
    } else {
      const [h1, h2, r1, r2] = state.ctrPoints;
      const distA = Math.hypot(h2.x - h1.x, h2.y - h1.y);
      const distB = Math.max(0.1, Math.hypot(r2.x - r1.x, r2.y - r1.y));
      const ctr = distA / distB;
      const badgeCls = ctr >= 0.5 ? 'danger' : 'emerald';
      const statusTxt = ctr >= 0.5 ? 'کاردیومگالی (در نمای PA ایستاده ≥ 0.50)' : 'طبیعی (< 0.50 در نمای PA)';
      el.ctrBanner.innerHTML = `
        <span>📐 <strong>نتیجه CTR = A / B:</strong> <span class="mono" style="font-weight:900">${ctr.toFixed(2)}</span> (${Math.round(ctr * 100)}%)</span>
        <span class="badge ${badgeCls}">${statusTxt}</span>
        <button type="button" class="pacs-tool-btn" data-ctr-clear style="margin-right:auto">اندازه‌گیری مجدد</button>
      `;
    }
  }

  function renderOverlays() {
    const svgParts = [];
    if (state.showLabels && state.showOverlayMasks && state.pins.length) {
      for (const pin of state.pins) {
        if (pin.layer && state.hiddenLayers.has(pin.layer)) continue;
        const active = pin.id === state.activePinId;
        const col = pin.color || '#22d3ee';
        if (pin.box) {
          svgParts.push(`<ellipse cx="${pin.x}" cy="${pin.y}" rx="${pin.box.rx || 5}" ry="${pin.box.ry || 4}" fill="${col}" fill-opacity="${active ? 0.28 : 0.12}" stroke="${col}" stroke-width="${active ? 0.7 : 0.35}" stroke-dasharray="${active ? '' : '1.2 1'}"/>`);
        }
        if (typeof pin.lx === 'number' && typeof pin.ly === 'number') {
          svgParts.push(`<line x1="${pin.x}" y1="${pin.y}" x2="${pin.lx}" y2="${pin.ly}" stroke="${active ? '#10b981' : col}" stroke-width="${active ? 0.65 : 0.38}" stroke-opacity="0.9"/>`);
        }
      }
    }

    // Ruler lines
    if (state.rulerPoints.length === 1) {
      const p1 = state.rulerPoints[0];
      svgParts.push(`<circle cx="${p1.x}" cy="${p1.y}" r="1.2" fill="#f59e0b"/>`);
    } else if (state.rulerPoints.length === 2) {
      const [p1, p2] = state.rulerPoints;
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      svgParts.push(`
        <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#f59e0b" stroke-width="0.65"/>
        <circle cx="${p1.x}" cy="${p1.y}" r="1.1" fill="#f59e0b"/>
        <circle cx="${p2.x}" cy="${p2.y}" r="1.1" fill="#f59e0b"/>
        <rect x="${midX - 9}" y="${midY - 3.6}" width="18" height="5" rx="1.2" fill="rgba(2,6,15,0.88)" stroke="#f59e0b" stroke-width="0.3"/>
        <text x="${midX}" y="${midY - 0.3}" fill="#fde68a" font-size="2.7" font-family="monospace" text-anchor="middle">${dist.toFixed(1)}%</text>
      `);
    }

    // CTR A & B Lines
    const cp = state.ctrPoints;
    if (cp.length >= 1) {
      svgParts.push(`<circle cx="${cp[0].x}" cy="${cp[0].y}" r="1.2" fill="#22d3ee"/>`);
    }
    if (cp.length >= 2) {
      const dA = Math.hypot(cp[1].x - cp[0].x, cp[1].y - cp[0].y);
      svgParts.push(`
        <line x1="${cp[0].x}" y1="${cp[0].y}" x2="${cp[1].x}" y2="${cp[1].y}" stroke="#22d3ee" stroke-width="0.8"/>
        <circle cx="${cp[1].x}" cy="${cp[1].y}" r="1.2" fill="#22d3ee"/>
        <text x="${(cp[0].x + cp[1].x) / 2}" y="${(cp[0].y + cp[1].y) / 2 - 1.4}" fill="#67e8f9" font-size="2.8" font-family="monospace" text-anchor="middle">A:${dA.toFixed(1)}</text>
      `);
    }
    if (cp.length >= 3) {
      svgParts.push(`<circle cx="${cp[2].x}" cy="${cp[2].y}" r="1.2" fill="#fbbf24"/>`);
    }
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
    el.overlaySvg.innerHTML = svgParts.join('');

    if (!state.showLabels || !state.pins.length) {
      el.pinsLayer.innerHTML = '';
    } else {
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
  }

  function renderFilmstrip() {
    if (!state.stack || !state.stack.length) {
      el.filmstrip.style.display = 'none';
      el.filmstrip.innerHTML = '';
      return;
    }
    el.filmstrip.style.display = 'flex';
    el.filmstrip.innerHTML = `
      <button type="button" class="pacs-tool-btn" data-slice-step="-1">◀</button>
      <input type="range" min="0" max="${state.stack.length - 1}" value="${state.sliceIndex}" data-slice-range style="width:110px;accent-color:#22d3ee;flex-shrink:0" />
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
    const clamped = Math.max(0, Math.min(state.stack.length - 1, idx));
    state.sliceIndex = clamped;
    el.mainImg.src = getCurrentSrc();
    applyFilterAndTransform();
    renderFilmstrip();
    if (state.onSliceChange) state.onSliceChange(clamped, state.stack[clamped]);
  }

  el.toolbar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'zoomIn') state.zoom = Math.min(5, +(state.zoom + 0.35).toFixed(2));
    else if (act === 'zoomOut') state.zoom = Math.max(0.8, +(state.zoom - 0.35).toFixed(2));
    else if (act === 'rotate') state.rotate = (state.rotate + 90) % 360;
    else if (act === 'invert') state.invert = !state.invert;
    else if (act === 'loupe') {
      state.loupe = !state.loupe;
      if (!state.loupe) el.loupe.style.display = 'none';
    }
    else if (act === 'ruler') {
      state.rulerMode = !state.rulerMode;
      if (state.rulerMode) state.ctrMode = false;
      if (!state.rulerMode) state.rulerPoints = [];
      renderOverlays();
    }
    else if (act === 'ctr') {
      state.ctrMode = !state.ctrMode;
      if (state.ctrMode) state.rulerMode = false;
      if (!state.ctrMode) state.ctrPoints = [];
      renderOverlays();
    }
    else if (act === 'labels') {
      state.showLabels = !state.showLabels;
      renderOverlays();
    }
    else if (act === 'compare') {
      state.compareActive = !state.compareActive;
    }
    else if (act === 'reset') {
      state.zoom = 1; state.panX = 0; state.panY = 0; state.rotate = 0;
      state.invert = false; state.rulerPoints = []; state.ctrPoints = [];
      const p = WL_PRESETS[state.preset] || WL_PRESETS.standard;
      state.brightness = p.brightness; state.contrast = p.contrast;
      renderWLBar();
      renderOverlays();
    }
    renderToolbar();
    applyFilterAndTransform();
  });

  el.ctrBanner.addEventListener('click', (e) => {
    if (e.target.closest('[data-ctr-clear]')) {
      state.ctrPoints = [];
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
    const thumb = e.target.closest('[data-slice-idx]');
    if (thumb) return setSlice(Number(thumb.dataset.sliceIdx));
    const step = e.target.closest('[data-slice-step]');
    if (step) return setSlice(state.sliceIndex + Number(step.dataset.sliceStep));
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
    if (!wiping) return;
    const rect = el.stage.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    state.wipePct = Math.max(4, Math.min(96, pct));
    applyFilterAndTransform();
  }, { signal });

  window.addEventListener('pointerup', () => { wiping = false; dragging = false; }, { signal });

  el.stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('[data-pin-id]') || e.target.closest('[data-role="divider"]')) return;
    const rect = el.canvasLayer.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    if (state.ctrMode) {
      if (state.ctrPoints.length >= 4) state.ctrPoints = [{ x, y }];
      else state.ctrPoints.push({ x, y });
      renderOverlays();
      return;
    }
    if (state.rulerMode) {
      if (state.rulerPoints.length >= 2) state.rulerPoints = [{ x, y }];
      else state.rulerPoints.push({ x, y });
      renderOverlays();
      return;
    }
    dragging = true;
    dragStart = { x: e.clientX, y: e.clientY, panX: state.panX, panY: state.panY };
  });

  el.stage.addEventListener('pointermove', (e) => {
    if (dragging) {
      state.panX = dragStart.panX + (e.clientX - dragStart.x);
      state.panY = dragStart.panY + (e.clientY - dragStart.y);
      applyFilterAndTransform();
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

  function update(next = {}) {
    Object.assign(state, next);
    if (next.hiddenLayers) state.hiddenLayers = new Set(next.hiddenLayers);
    if (next.preset && WL_PRESETS[next.preset] && next.brightness === undefined) {
      state.brightness = WL_PRESETS[next.preset].brightness;
      state.contrast = WL_PRESETS[next.preset].contrast;
    }
    if (next.src !== undefined || next.stack !== undefined || next.windowMap !== undefined) {
      state.zoom = 1; state.panX = 0; state.panY = 0; state.rotate = 0;
      state.rulerPoints = []; state.ctrPoints = [];
      el.mainImg.src = getCurrentSrc();
    }
    if (next.compareSrc !== undefined) {
      el.compareImg.src = next.compareSrc || '';
      state.compareActive = Boolean(next.compareActive && next.compareSrc);
    }
    renderToolbar();
    renderWLBar();
    renderOverlays();
    renderFilmstrip();
    applyFilterAndTransform();
  }

  el.mainImg.src = getCurrentSrc();
  if (state.compareSrc) el.compareImg.src = state.compareSrc;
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
      state.invert = t.invert;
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
    setShowLabels(v) {
      state.showLabels = v;
      renderToolbar();
      renderOverlays();
    },
    destroy() {
      abortCtrl.abort();
    },
    getState: () => state,
  };
}
