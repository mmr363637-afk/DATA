// RadioLab Studio — Section C: Interactive X-Ray Lab
// Chest (PA/AP/Lat), Bone & Spine, Abdomen + Normal vs Pathological Compare + Caliper/CTR & ABCDE Checklist

import { createPacsViewport } from '../core/pacs-engine.js?v=4.0';

export function renderXrayView(container, ctx) {
  const xLab = ctx.studies?.xrayLab || { categories: [], items: [] };
  let activeCat = 'chest';
  let activeItemId = xLab.items[0]?.id;

  function render() {
    const filtered = xLab.items.filter((x) => x.cat === activeCat);
    const item = filtered.find((x) => x.id === activeItemId) || filtered[0] || xLab.items[0];
    if (!item) return;
    activeItemId = item.id;

    container.innerHTML = `
      <div class="section-hero" style="padding:14px 18px;margin-bottom:12px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
          <div>
            <h2 style="margin:0">🩻 آزمایشگاه تعاملی X-Ray</h2>
            <p style="margin-top:3px">بررسی رادیوگرافی‌های قفسه سینه (PA, AP, Lateral)، استخوان و شکم با ابزارهای کامل PACS، خط‌کش CTR، ذره‌بین ۳× و مقایسه با نرمال.</p>
          </div>
          <div class="chip-row" id="xrCatChips">
            ${xLab.categories.map((c) => `
              <button type="button" class="chip ${c.key === activeCat ? 'active' : ''}" data-cat="${c.key}">${c.label}</button>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="workstation-grid">
        <div>
          <div class="card" style="padding:10px 12px;margin-bottom:10px">
            <div class="chip-row" id="xrItemChips">
              ${filtered.map((it) => `
                <button type="button" class="chip emerald ${it.id === item.id ? 'active' : ''}" data-xrid="${it.id}">
                  ${it.title}
                </button>
              `).join('')}
            </div>
          </div>
          <div id="xrPacsHost"></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">${item.title}</h3>
              <span class="badge cyan ltr">${item.view}</span>
            </div>
            <div style="margin-bottom:10px">
              <strong style="font-size:12.5px">🔍 یافته‌های کلیدی رادیوگرافی:</strong>
              <ul style="margin:6px 0 0;padding-right:18px;font-size:12.5px;display:flex;flex-direction:column;gap:4px">
                ${item.findings.map((f) => `<li>${f}</li>`).join('')}
              </ul>
            </div>
            ${(item.labContext && item.labContext.length) ? `
              <div style="margin-bottom:10px">
                <div style="font-size:11.5px;font-weight:700;color:var(--text-2)">🧪 زمینه آزمایشگاهی مرتبط (Lab Context):</div>
                <div class="lab-chips-row">
                  ${item.labContext.map((lc) => `<span class="lab-chip ${lc.status || ''}">${lc.label}: <span class="mono">${lc.value}</span></span>`).join('')}
                </div>
              </div>
            ` : ''}
            <div class="callout emerald">
              <strong>💡 مروارید بالینی:</strong> ${item.pearl}
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">📏 راهنمای ابزارهای PACS این کارگاه</h3>
            </div>
            <ul style="margin:0;padding-right:18px;font-size:12px;color:var(--text-1);display:flex;flex-direction:column;gap:5px">
              <li><strong>📏 خط‌کش CTR:</strong> روی دکمه «خط‌کش» کلیک کنید؛ عرض قلب و سپس عرض داخلی قفسه سینه را اندازه بگیرید (نرمال در PA &lt; 0.50).</li>
              <li><strong>◫ مقایسه کشویی:</strong> روی «مقایسه کشویی» بزنید تا عکس پاتولوژیک یا AP مستقیماً روی تصویر استاندارد لغزیده و مقایسه شود.</li>
              <li><strong>◐ نگاتیو و W/L:</strong> برای دیدن شکستگی‌های مویی و خطوط پلورال از «نگاتیو» و «پنجره استخوان» استفاده کنید.</li>
            </ul>
          </div>
        </div>
      </div>
    `;

    createPacsViewport(container.querySelector('#xrPacsHost'), {
      src: item.src,
      compareSrc: item.compareSrc || '',
      compareLabel: item.compareLabel || 'مقایسه',
      preset: activeCat === 'bone' ? 'bone' : 'standard',
      hudTopLeft: `X-RAY · ${item.view}`,
      hudTopRight: item.compareSrc ? 'Compare Mode Ready' : 'Diagnostic Radiograph',
      hudBottomLeft: item.title,
    });

    container.querySelector('#xrCatChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]');
      if (!b) return;
      activeCat = b.dataset.cat;
      activeItemId = null;
      render();
    });

    container.querySelector('#xrItemChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-xrid]');
      if (!b) return;
      activeItemId = b.dataset.xrid;
      render();
    });
  }

  render();
}
