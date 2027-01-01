// RadioLab Studio — Section A: Interactive Radiology Anatomy Lab
// 8 Systems, Multi-View Real Scans, Layer Filter Drawer, Leader Lines,
// Slide-to-Compare Wipe, and Spot-Identification Quiz.

import { createPacsViewport } from '../core/pacs-engine.js?v=4.0';
import { store } from '../core/state.js?v=4.0';

export function renderAnatomyView(container, ctx) {
  const systems = ctx.anatomy || [];
  let sysIdx = 0;
  let viewIdx = 0;
  let selectedPinId = null;
  let spotTarget = null; // when in Spot Quiz mode
  let spotFeedback = null;
  let spotMisses = 0;
  let hiddenLayers = new Set();
  let pinOpacity = 1;
  let pacs = null;

  function currentSystem() { return systems[sysIdx] || systems[0]; }
  function currentView() {
    const sys = currentSystem();
    return sys.views[viewIdx] || sys.views[0];
  }

  function pickNextSpotTarget() {
    const v = currentView();
    if (!v.pins.length) return null;
    const candidates = v.pins.filter((p) => !hiddenLayers.has(p.layer));
    const pool = candidates.length ? candidates : v.pins;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function render() {
    const sys = currentSystem();
    const view = currentView();
    const isExam = store.state.mode === 'exam';
    const activePin = view.pins.find((p) => p.id === selectedPinId) || view.pins[0];

    container.innerHTML = `
      <div class="section-hero" style="padding:14px 18px;margin-bottom:12px">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px">
          <div>
            <h2 style="margin:0;font-size:17.5px">🧭 آزمایشگاه آناتومی رادیولوژی <span class="ltr" style="font-size:12px;color:var(--text-2)">(${sys.enTitle})</span></h2>
            <p style="margin-top:3px">${sys.summary}</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn sm ${spotTarget ? 'primary' : ''}" id="anatSpotQuizBtn">
              ${spotTarget ? '🎯 خروج از آزمون نقطه‌یابی' : '🎯 آزمون نقطه‌یابی آناتومی'}
            </button>
          </div>
        </div>
        <div class="chip-row" style="margin-top:10px" id="anatSystemChips">
          ${systems.map((s, i) => `
            <button type="button" class="chip ${i === sysIdx ? 'active' : ''}" data-sys="${i}">
              <span>${s.icon}</span><span>${s.title}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="workstation-grid">
        <div>
          <div class="card" style="padding:10px 12px;margin-bottom:10px">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px">
              <div class="chip-row" id="anatViewChips">
                ${sys.views.map((v, i) => `
                  <button type="button" class="chip emerald ${i === viewIdx ? 'active' : ''}" data-view="${i}">
                    ${v.title} <span class="badge" style="font-size:10px">${v.modality}</span>
                  </button>
                `).join('')}
              </div>
              <span class="badge cyan">${view.pins.length} ساختار تاییدشده</span>
            </div>
          </div>

          ${spotTarget ? `
            <div class="callout ${spotFeedback ? (spotFeedback.ok ? 'emerald' : 'danger') : 'cyan'}" style="margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
              <div>
                <strong>🎯 ساختار هدف را روی تصویر پیدا و کلیک کنید:</strong>
                <span style="font-size:14px;font-weight:900;margin-right:6px">${spotTarget.name}</span>
                <span class="ltr" style="font-size:12px;color:var(--text-2)">(${spotTarget.en})</span>
                ${spotFeedback ? `<div style="margin-top:4px;font-weight:700">${spotFeedback.msg}</div>` : ''}
              </div>
              <button type="button" class="btn sm primary" id="anatNextSpotBtn">ساختار بعدی ↻</button>
            </div>
          ` : ''}

          <div id="anatPacsHost"></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">📑 لایه‌های آناتومیک (Layer Menu)</h3>
              <div style="display:flex;gap:4px;align-items:center">
                <button type="button" class="btn sm" id="anatAllLayersBtn" style="padding:3px 7px;font-size:10.5px">همه</button>
                <button type="button" class="btn sm" id="anatNoneLayersBtn" style="padding:3px 7px;font-size:10.5px">هیچ‌کدام</button>
                <span class="badge">${sys.layers.length} لایه</span>
              </div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;margin-bottom:8px;border-radius:9px;background:var(--bg-2);font-size:11.5px">
              <span>👁️ شفافیت برچسب/ساختار (See-Through):</span>
              <div style="display:flex;align-items:center;gap:6px">
                <input type="range" id="anatSeeThroughSlider" min="0" max="100" value="${Math.round(pinOpacity * 100)}" style="width:90px;accent-color:var(--accent)" />
                <span class="mono" id="anatSeeThroughPct" style="min-width:34px;text-align:left">${Math.round(pinOpacity * 100)}%</span>
              </div>
            </div>
            <div class="layer-list" id="anatLayerList">
              ${sys.layers.map((L) => {
                const on = !hiddenLayers.has(L.key);
                const cnt = view.pins.filter((p) => p.layer === L.key).length;
                return `
                  <label class="layer-item ${on ? 'active' : ''}">
                    <span style="display:flex;align-items:center;gap:8px">
                      <span class="layer-swatch" style="background:${L.color}"></span>
                      <span>${L.label}</span>
                      <span class="badge" style="font-size:10px;padding:1px 6px">${cnt}</span>
                    </span>
                    <input type="checkbox" data-layer-toggle="${L.key}" ${on ? 'checked' : ''} style="accent-color:var(--accent)" />
                  </label>
                `;
              }).join('')}
            </div>
          </div>

          <div class="card" id="anatPinDetailCard">
            <div class="card-header">
              <h3 class="card-title">📌 مشخصات ساختار انتخاب‌شده</h3>
              <span class="badge emerald">${activePin ? activePin.en : ''}</span>
            </div>
            ${isExam && !spotTarget ? `
              <div class="callout warn">در <strong>حالت آزمون OSCE</strong> برچسب‌های آناتومی برای خودارزیابی مخفی شده‌اند. برای دیدن توضیحات به «حالت آموزش» برگردید یا روی نقاط تصویر کلیک کنید.</div>
            ` : activePin ? `
              <div class="callout cyan">
                <div style="font-size:15px;font-weight:800;margin-bottom:4px">${activePin.name}</div>
                <p style="margin:0;line-height:1.75">${activePin.detail}</p>
              </div>
            ` : '<p class="text-2">روی هر پین روی تصویر کلیک کنید.</p>'}

            <div style="margin-top:12px">
              <div style="font-size:12px;font-weight:700;color:var(--text-2);margin-bottom:6px">فهرست ساختارهای این نما:</div>
              <div class="chip-row" id="anatPinList">
                ${view.pins.filter((p) => !hiddenLayers.has(p.layer)).map((p) => `
                  <button type="button" class="chip ${activePin && p.id === activePin.id ? 'active' : ''}" data-select-pin="${p.id}" style="font-size:11.5px;padding:4px 10px">
                    ${isExam ? '• ساختار مخفی' : p.name}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">✅ چک‌لیست خواندن سیستماتیک</h3>
            </div>
            <ul style="margin:0;padding-right:18px;font-size:12.5px;display:flex;flex-direction:column;gap:5px">
              ${(view.checklist || []).map((c) => `<li>${c}</li>`).join('')}
            </ul>
          </div>
        </div>
      </div>
    `;

    // Mount PACS Viewport
    const host = container.querySelector('#anatPacsHost');
    pacs = createPacsViewport(host, {
      src: view.src,
      compareSrc: view.compareSrc || '',
      compareLabel: view.compareLabel || 'مقایسه',
      preset: view.preset || 'standard',
      pins: view.pins,
      hiddenLayers,
      pinOpacity,
      activePinId: activePin?.id || null,
      showLabels: !isExam && !spotTarget,
      hudTopLeft: `${sys.enTitle} · ${view.modality}`,
      hudTopRight: view.compareSrc ? `Dual Compare Available` : 'Verified Clinical Anatomy',
      hudBottomLeft: view.title,
      onPinSelect: (pin) => {
        selectedPinId = pin.id;
        store.markPinVisited(`${view.id}:${pin.id}`);
        if (spotTarget) {
          if (pin.id === spotTarget.id) {
            spotMisses = 0;
            spotFeedback = { ok: true, msg: `✅ آفرین! دقیقاً ساختار «${pin.name}» را پیدا کردید.` };
          } else {
            spotMisses += 1;
            let extraHint = '';
            if (spotMisses >= 2) {
              const vPos = spotTarget.y < 38 ? 'بخش فوقانی' : spotTarget.y > 65 ? 'بخش تحتانی' : 'بخش میانی';
              const hPos = spotTarget.x < 38 ? 'سمت چپ تصویر' : spotTarget.x > 62 ? 'سمت راست تصویر' : 'نزدیک خط وسط';
              const layerObj = currentSystem().layers.find((L) => L.key === spotTarget.layer);
              extraHint = ` 💡 راهنمای کمکی: این ساختار در «${vPos} / ${hPos}» و در لایه «${layerObj?.label || spotTarget.layer}» قرار دارد.`;
            }
            spotFeedback = { ok: false, msg: `❌ روی «${pin.name}» کلیک کردید. دوباره ساختار «${spotTarget.name}» را جستجو کنید.${extraHint}` };
          }
          render();
          return;
        }
        // Update detail panel smoothly without resetting zoom
        const card = container.querySelector('#anatPinDetailCard');
        if (card) {
          renderPinCardOnly(card, pin, view, isExam);
        }
      },
    });

    // Wire Controls
    container.querySelector('#anatSystemChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sys]');
      if (!b) return;
      sysIdx = Number(b.dataset.sys);
      viewIdx = 0;
      hiddenLayers = new Set();
      selectedPinId = null;
      spotTarget = null;
      spotFeedback = null;
      render();
    });

    container.querySelector('#anatViewChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-view]');
      if (!b) return;
      viewIdx = Number(b.dataset.view);
      selectedPinId = null;
      spotTarget = null;
      spotFeedback = null;
      render();
    });

    container.querySelector('#anatLayerList').addEventListener('change', (e) => {
      const cb = e.target.closest('[data-layer-toggle]');
      if (!cb) return;
      const key = cb.dataset.layerToggle;
      if (cb.checked) hiddenLayers.delete(key);
      else hiddenLayers.add(key);
      if (pacs) pacs.toggleLayer(key, cb.checked);
      cb.closest('.layer-item').classList.toggle('active', cb.checked);
    });

    container.querySelector('#anatAllLayersBtn').addEventListener('click', () => {
      hiddenLayers.clear();
      render();
    });

    container.querySelector('#anatNoneLayersBtn').addEventListener('click', () => {
      hiddenLayers = new Set(sys.layers.map((L) => L.key));
      render();
    });

    container.querySelector('#anatSeeThroughSlider').addEventListener('input', (e) => {
      pinOpacity = Number(e.target.value) / 100;
      const lbl = container.querySelector('#anatSeeThroughPct');
      if (lbl) lbl.textContent = `${e.target.value}%`;
      if (pacs) pacs.setPinOpacity(pinOpacity);
    });

    container.querySelector('#anatPinList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-select-pin]');
      if (!b) return;
      selectedPinId = b.dataset.selectPin;
      const pin = view.pins.find((p) => p.id === selectedPinId);
      if (pin && pacs) {
        pacs.setActivePin(pin.id);
        store.markPinVisited(`${view.id}:${pin.id}`);
        renderPinCardOnly(container.querySelector('#anatPinDetailCard'), pin, view, isExam);
      }
    });

    container.querySelector('#anatSpotQuizBtn').addEventListener('click', () => {
      if (spotTarget) {
        spotTarget = null;
        spotFeedback = null;
        spotMisses = 0;
      } else {
        spotTarget = pickNextSpotTarget();
        spotFeedback = null;
        spotMisses = 0;
      }
      render();
    });

    const nextSpot = container.querySelector('#anatNextSpotBtn');
    if (nextSpot) {
      nextSpot.addEventListener('click', () => {
        spotTarget = pickNextSpotTarget();
        spotFeedback = null;
        spotMisses = 0;
        render();
      });
    }
  }

  function renderPinCardOnly(card, pin, view, isExam) {
    const badge = card.querySelector('.badge.emerald');
    if (badge) badge.textContent = pin.en;
    const callout = card.querySelector('.callout.cyan');
    if (callout && !isExam) {
      callout.innerHTML = `
        <div style="font-size:15px;font-weight:800;margin-bottom:4px">${pin.name}</div>
        <p style="margin:0;line-height:1.75">${pin.detail}</p>
      `;
    }
    card.querySelectorAll('[data-select-pin]').forEach((el) => {
      el.classList.toggle('active', el.dataset.selectPin === pin.id);
    });
  }

  render();
}
