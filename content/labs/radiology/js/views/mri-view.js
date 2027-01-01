// RadioLab Studio — Section E: Interactive MRI Lab v4.0
// T1, T2, FLAIR, DWI, ADC, PD-FS, STIR, PET/CT + Multi-Slice Stack + Mini-Scout Localizer + Synced Comparison

import { createPacsViewport } from '../core/pacs-engine.js?v=4.0';

function buildMriScout(isSagittal, pct) {
  const c = Math.max(0.08, Math.min(0.92, pct));
  const pos = (10 + c * 48).toFixed(1);
  return `
    <svg class="scout-svg" viewBox="0 0 68 76" aria-hidden="true">
      <rect x="1" y="1" width="66" height="74" rx="6" fill="#040914" stroke="rgba(148,179,224,0.22)"/>
      ${isSagittal ? `
        <path d="M26 10 C38 10 42 22 40 38 C38 52 44 64 42 70" fill="none" stroke="rgba(148,179,224,0.45)" stroke-width="6" stroke-dasharray="4 2"/>
        <line x1="${pos}" y1="6" x2="${pos}" y2="70" stroke="#22d3ee" stroke-width="2"/>
        <circle cx="${pos}" cy="38" r="2.3" fill="#22d3ee"/>
        <text x="5" y="72" fill="#7dd3fc" font-size="6.5" font-family="monospace">SAG-L</text>
      ` : `
        <ellipse cx="34" cy="36" rx="18" ry="24" fill="rgba(34,211,238,0.06)" stroke="rgba(148,179,224,0.4)" stroke-width="1.4"/>
        <line x1="12" y1="${pos}" x2="56" y2="${pos}" stroke="#22d3ee" stroke-width="2"/>
        <text x="5" y="72" fill="#7dd3fc" font-size="6.5" font-family="monospace">AX</text>
      `}
    </svg>
  `;
}

export function renderMriView(container, ctx) {
  const mriLab = ctx.studies?.mriLab || { studies: [], tissueMatrix: [] };
  let activeIdx = 0;
  let seqFilter = 'ALL';
  let highlightTissue = null;

  function render() {
    const seqs = ['ALL', 'T1', 'T2', 'FLAIR', 'DWI', 'T1+C', 'PD', 'PET'];
    const filtered = seqFilter === 'ALL'
      ? mriLab.studies
      : mriLab.studies.filter((s) => (s.seq || '').toUpperCase().includes(seqFilter));
    const item = filtered[activeIdx] || filtered[0] || mriLab.studies[0];
    if (!item) return;

    const hasStack = Boolean(item.stack && item.stack.length > 1);

    container.innerHTML = `
      <div class="section-hero" style="padding:14px 18px;margin-bottom:12px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
          <div>
            <h2 style="margin:0">🧲 آزمایشگاه تعاملی MRI چندسکانسی</h2>
            <p style="margin-top:3px">بررسی تغییرات سیگنال بافت‌ها در سکانس‌های <span class="ltr">T1, T2, FLAIR, DWI, PD-FS, STIR, T1+C</span>، استک برش‌های کمر و مقایسه کشویی/دوپنجره‌ای.</p>
          </div>
          <div class="chip-row" id="mriSeqChips">
            ${seqs.map((sq) => `
              <button type="button" class="chip ${seqFilter === sq ? 'active' : ''}" data-seq="${sq}">${sq === 'ALL' ? 'همه سکانس‌ها' : sq}</button>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="workstation-grid">
        <div>
          <div class="card" style="padding:10px 12px;margin-bottom:10px">
            <div class="chip-row" id="mriStudyChips">
              ${filtered.map((s, i) => `
                <button type="button" class="chip emerald ${s.id === item.id ? 'active' : ''}" data-mri-idx="${i}">
                  <span class="badge indigo" style="font-size:10px">${s.seq}</span> ${s.title}${s.stack ? ' 📚' : ''}
                </button>
              `).join('')}
            </div>
          </div>
          <div id="mriPacsHost"></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">${item.title}</h3>
              <span class="badge indigo ltr">${item.seq}</span>
            </div>
            ${hasStack ? `
              <div class="scout-widget">
                <div id="mriScoutSlot">${buildMriScout(true, 0.5)}</div>
                <div style="font-size:12px;line-height:1.6">
                  <div style="font-weight:800;color:var(--accent)">Mini-Scout Localizer</div>
                  <div id="mriStackSliceLabel">${item.stack[0]?.label || ''}</div>
                  <div class="badge cyan ltr" id="mriStackSliceCount" style="margin-top:4px">Slice 1 / ${item.stack.length}</div>
                </div>
              </div>
            ` : ''}
            <div class="callout cyan">
              <strong>🔍 تحلیل سکانس و یافته بالینی:</strong>
              <p style="margin:5px 0 0">${item.finding}</p>
            </div>
            ${(item.labContext && item.labContext.length) ? `
              <div class="lab-chips-row" style="margin-top:8px">
                ${item.labContext.map((lc) => `<span class="lab-chip ${lc.status || ''}">${lc.label}: <span class="mono">${lc.value}</span></span>`).join('')}
              </div>
            ` : ''}
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">📊 ماتریس تعاملی شدت سیگنال بافت‌ها</h3>
              <span class="badge">روی هر سطر کلیک کنید</span>
            </div>
            <div style="overflow-x:auto">
              <table class="data-table" id="mriMatrixTable">
                <thead>
                  <tr>
                    <th>بافت / پاتولوژی</th>
                    <th class="ltr">T1</th>
                    <th class="ltr">T2</th>
                    <th class="ltr">FLAIR</th>
                    <th class="ltr">DWI</th>
                    <th class="ltr">ADC</th>
                  </tr>
                </thead>
                <tbody>
                  ${mriLab.tissueMatrix.map((row, ri) => `
                    <tr data-row="${ri}" style="cursor:pointer;${highlightTissue === ri ? 'background:var(--accent-soft);font-weight:700' : ''}">
                      <td>${row.tissue}</td>
                      <td>${row.t1}</td>
                      <td>${row.t2}</td>
                      <td>${row.flair}</td>
                      <td>${row.dwi}</td>
                      <td>${row.adc}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
            <div class="callout emerald" style="margin-top:10px;font-size:12px">
              <strong>قاعده طلایی DWI / ADC:</strong> برای تایید محدودیت انتشار واقعی (سکته ایسکمیک حاد یا آبسه چرکی)، ضایعه باید <strong>در DWI روشن (سفید) و در ADC تیره (سیاه)</strong> باشد؛ اگر در هر دو روشن باشد «T2 Shine-Through» است!
            </div>
          </div>
        </div>
      </div>
    `;

    const initIdx = hasStack ? Math.floor(item.stack.length / 2) : 0;
    createPacsViewport(container.querySelector('#mriPacsHost'), {
      src: item.src,
      stack: hasStack ? item.stack : null,
      sliceIndex: initIdx,
      compareSrc: item.compareSrc || '',
      compareLabel: item.compareLabel || 'مقایسه سکانس',
      compareActive: Boolean(item.compareSrc && !hasStack),
      preset: 'standard',
      hudTopLeft: `MRI · ${item.seq}`,
      hudTopRight: hasStack ? `${item.stack.length}-Slice Stack` : (item.compareSrc ? 'Synced Wipe & 1×2 Compare' : 'Clinical MRI'),
      hudBottomLeft: item.title,
      onSliceChange: (idx, sl) => {
        const lbl = container.querySelector('#mriStackSliceLabel');
        const cnt = container.querySelector('#mriStackSliceCount');
        const scout = container.querySelector('#mriScoutSlot');
        if (lbl) lbl.textContent = sl?.label || '';
        if (cnt) cnt.textContent = `Slice ${idx + 1} / ${item.stack.length}`;
        if (scout) scout.innerHTML = buildMriScout(true, idx / Math.max(1, item.stack.length - 1));
      },
    });

    if (hasStack) {
      const lbl = container.querySelector('#mriStackSliceLabel');
      const cnt = container.querySelector('#mriStackSliceCount');
      const scout = container.querySelector('#mriScoutSlot');
      if (lbl) lbl.textContent = item.stack[initIdx]?.label || '';
      if (cnt) cnt.textContent = `Slice ${initIdx + 1} / ${item.stack.length}`;
      if (scout) scout.innerHTML = buildMriScout(true, initIdx / Math.max(1, item.stack.length - 1));
    }

    container.querySelector('#mriSeqChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-seq]');
      if (!b) return;
      seqFilter = b.dataset.seq;
      activeIdx = 0;
      render();
    });

    container.querySelector('#mriStudyChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mri-idx]');
      if (!b) return;
      activeIdx = Number(b.dataset.mriIdx);
      render();
    });

    container.querySelector('#mriMatrixTable').addEventListener('click', (e) => {
      const tr = e.target.closest('[data-row]');
      if (!tr) return;
      highlightTissue = Number(tr.dataset.row);
      render();
    });
  }

  render();
}
