// RadioLab Studio — Section E: Interactive MRI Lab
// T1, T2, FLAIR, DWI, ADC Sequences + Synced Comparison + Interactive Tissue Signal Intensity Matrix

import { createPacsViewport } from '../core/pacs-engine.js?v=3.2';

export function renderMriView(container, ctx) {
  const mriLab = ctx.studies?.mriLab || { studies: [], tissueMatrix: [] };
  let activeIdx = 0;
  let seqFilter = 'ALL';
  let highlightTissue = null;

  function render() {
    const seqs = ['ALL', 'T1', 'T2', 'FLAIR', 'DWI', 'T1+C'];
    const filtered = seqFilter === 'ALL' ? mriLab.studies : mriLab.studies.filter((s) => s.seq.includes(seqFilter));
    const item = filtered[activeIdx] || filtered[0] || mriLab.studies[0];
    if (!item) return;

    container.innerHTML = `
      <div class="section-hero" style="padding:14px 18px;margin-bottom:12px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
          <div>
            <h2 style="margin:0">🧲 آزمایشگاه تعاملی MRI چندسکانسی</h2>
            <p style="margin-top:3px">بررسی تغییرات سیگنال بافت‌ها در سکانس‌های <span class="ltr">T1, T2, FLAIR, DWI, ADC, T1+C</span> و مقایسه کشویی هم‌زمان.</p>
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
                  <span class="badge indigo" style="font-size:10px">${s.seq}</span> ${s.title}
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
            <div class="callout cyan">
              <strong>🔍 تحلیل سکانس و یافته بالینی:</strong>
              <p style="margin:5px 0 0">${item.finding}</p>
            </div>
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

    createPacsViewport(container.querySelector('#mriPacsHost'), {
      src: item.src,
      compareSrc: item.compareSrc || '',
      compareLabel: item.compareLabel || 'مقایسه سکانس',
      compareActive: Boolean(item.compareSrc),
      preset: 'standard',
      hudTopLeft: `MRI · ${item.seq}`,
      hudTopRight: item.compareSrc ? 'Synced Wipe Compare Active' : 'Clinical MRI',
      hudBottomLeft: item.title,
    });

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
