// RadioLab Studio — Section D: Interactive CT Lab
// Axial, Coronal, Sagittal Multi-Slice Stacks + Filmstrip + HU Windowing + CT Pathology & Contrast Comparison

import { createPacsViewport } from '../core/pacs-engine.js?v=3.2';

export function renderCtView(container, ctx) {
  const ctLab = ctx.studies?.ctLab || { stacks: [], pathologyCases: [] };
  let mode = 'stacks'; // 'stacks' | 'pathology'
  let stackIdx = 0;
  let pathIdx = 0;

  function render() {
    container.innerHTML = `
      <div class="section-hero" style="padding:14px 18px;margin-bottom:12px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
          <div>
            <h2 style="margin:0">🖥️ آزمایشگاه تعاملی CT اسکن (Multi-Planar & HU Windowing)</h2>
            <p style="margin-top:3px">اسکرول برش‌های واقعی Axial، Coronal و Sagittal با اسکرولر موس و نوار Filmstrip، تنظیم پنجره‌های هونسفیلد و مقایسه کنتراست‌دار با بدون کنتراست.</p>
          </div>
          <div class="chip-row" id="ctModeBar">
            <button type="button" class="chip ${mode === 'stacks' ? 'active' : ''}" data-ct-mode="stacks">📚 اسکرول چندسطحی استک‌ها (۱۰۵ برش)</button>
            <button type="button" class="chip ${mode === 'pathology' ? 'active' : ''}" data-ct-mode="pathology">🩺 پاتولوژی‌ها و مقایسه کنتراست</button>
          </div>
        </div>
      </div>
      <div id="ctBody"></div>
    `;

    const body = container.querySelector('#ctBody');
    if (mode === 'stacks') renderStacks(body);
    else renderPathology(body);

    container.querySelector('#ctModeBar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ct-mode]');
      if (!b) return;
      mode = b.dataset.ctMode;
      render();
    });
  }

  function renderStacks(body) {
    const stack = ctLab.stacks[stackIdx] || ctLab.stacks[0];
    if (!stack) return;

    body.innerHTML = `
      <div class="chip-row" style="margin-bottom:12px" id="ctStackChips">
        ${ctLab.stacks.map((s, i) => `
          <button type="button" class="chip emerald ${i === stackIdx ? 'active' : ''}" data-st="${i}">
            ${s.title}
          </button>
        `).join('')}
      </div>

      <div class="workstation-grid">
        <div>
          <div id="ctStackPacs"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">📍 سطح برش فعلی</h3>
              <span class="badge cyan ltr" id="ctSliceBadge">Slice 1 / ${stack.slices.length}</span>
            </div>
            <div class="callout cyan" id="ctSliceNote">${stack.slices[0]?.label || ''}</div>
            <p style="font-size:12px;color:var(--text-2);margin:10px 0 0">
              💡 <strong>نکته تعاملی:</strong> چرخ موس را روی تصویر بچرخانید، از اسلایدر پایین یا تصاویر کوچک نوار Filmstrip استفاده کنید تا از بالا به پایین یا از قدام به خلف حرکت کنید.
            </p>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">🎚️ راهنمای انتخاب پنجره (WW / WL)</h3>
            </div>
            <table class="data-table">
              <thead><tr><th>پنجره</th><th>WW / WL</th><th>کاربرد اصلی</th></tr></thead>
              <tbody>
                <tr><td>ریه (Lung)</td><td class="mono">1500 / -600</td><td>پارانشیم ریه، برونش، پنوموتوراکس</td></tr>
                <tr><td>مدیاستن</td><td class="mono">400 / 40</td><td>آئورت، آمبولی ریه (CTPA)، گره‌های لنفاوی</td></tr>
                <tr><td>شکم / کبد</td><td class="mono">350 / 50</td><td>کبد، طحال، پانکراس، آپاندیسیت</td></tr>
                <tr><td>مغز (Brain)</td><td class="mono">80 / 40</td><td>تمایز ماده خاکستری و سفید</td></tr>
                <tr><td>سکته حاد</td><td class="mono">35 / 35</td><td>بزرگنمایی افتراق ایسکمی زودرس (نوار باریک)</td></tr>
                <tr><td>استخوان (Bone)</td><td class="mono">1800 / 400</td><td>کورتکس، شکستگی جمجمه، دنده‌ها</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    createPacsViewport(body.querySelector('#ctStackPacs'), {
      stack: stack.slices,
      sliceIndex: Math.floor(stack.slices.length / 2),
      preset: stack.preset || 'standard',
      hudTopLeft: `CT · ${stack.plane}`,
      onSliceChange: (idx, sl) => {
        const badge = body.querySelector('#ctSliceBadge');
        const note = body.querySelector('#ctSliceNote');
        if (badge) badge.textContent = `Slice ${idx + 1} / ${stack.slices.length}`;
        if (note) note.textContent = sl?.label || '';
      },
    });

    // Update initial level badge to mid-slice
    const midIdx = Math.floor(stack.slices.length / 2);
    body.querySelector('#ctSliceBadge').textContent = `Slice ${midIdx + 1} / ${stack.slices.length}`;
    body.querySelector('#ctSliceNote').textContent = stack.slices[midIdx]?.label || '';

    body.querySelector('#ctStackChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-st]');
      if (!b) return;
      stackIdx = Number(b.dataset.st);
      renderStacks(body);
    });
  }

  function renderPathology(body) {
    const cases = ctLab.pathologyCases || [];
    const item = cases[pathIdx] || cases[0];
    if (!item) return;

    body.innerHTML = `
      <div class="chip-row" style="margin-bottom:12px" id="ctPathChips">
        ${cases.map((c, i) => `
          <button type="button" class="chip emerald ${i === pathIdx ? 'active' : ''}" data-ct-path="${i}">${c.title}</button>
        `).join('')}
      </div>

      <div class="workstation-grid">
        <div id="ctPathPacs"></div>
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${item.title}</h3>
            <span class="badge cyan">${item.protocol}</span>
          </div>
          <div class="callout emerald" style="margin-bottom:12px">
            <strong>🔍 یافته تشخیصی کلیدی:</strong>
            <p style="margin:4px 0 0">${item.finding}</p>
          </div>
          <div class="callout">
            <strong>💉 نقش کنتراست وریدی یددار:</strong>
            <ul style="margin:6px 0 0;padding-right:18px;font-size:12.5px">
              <li><strong>NCCT (بدون کنتراست):</strong> خونریزی حاد مغزی، سنگ ادراری کلسیفیه، پنوموتوراکس.</li>
              <li><strong>فاز شریانی (CTA):</strong> آمبولی ریه (CTPA)، دیسکسیون آئورت، خونریزی فعال گوارشی.</li>
              <li><strong>فاز وریدی پورتال (~۶۵ ثانیه):</strong> آپاندیسیت، آبسه، پارگی طحال/کبد و متاستازهای کبدی.</li>
            </ul>
          </div>
        </div>
      </div>
    `;

    createPacsViewport(body.querySelector('#ctPathPacs'), {
      src: item.src,
      compareSrc: item.compareSrc || '',
      compareLabel: item.compareLabel || 'مقایسه',
      preset: item.preset || 'abdomen',
      hudTopLeft: `CT · ${item.protocol}`,
      hudBottomLeft: item.title,
    });

    body.querySelector('#ctPathChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ct-path]');
      if (!b) return;
      pathIdx = Number(b.dataset.ctPath);
      renderPathology(body);
    });
  }

  render();
}
