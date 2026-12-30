// RadioLab Studio — Section B: Imaging Modalities
// X-Ray, CT, MRI, Fluoroscopy, Mammography + Cross-Modality Regional Comparator + What to Order When

import { createPacsViewport } from '../core/pacs-engine.js?v=3.2';

export function renderModalitiesView(container, ctx) {
  const data = ctx.modalities || { modalities: [], crossComparisons: [], whatToOrder: [] };
  let tab = 'overview'; // 'overview' | 'compare' | 'order'
  let activeModIdx = 0;
  let activeCmpIdx = 0;
  let cmpSyncLock = true;
  let orderAnswers = {}; // { [id]: chosenIdx }

  function render() {
    container.innerHTML = `
      <div class="section-hero" style="padding:16px 20px;margin-bottom:14px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
          <div>
            <h2 style="margin:0">⚛️ مدالیتی‌های تصویربرداری پزشکی</h2>
            <p style="margin-top:3px">مبانی فیزیک، کاربرد بالینی، نماهای استاندارد، دوز تابشی، مقایسه هم‌ناحیه و انتخاب هوشمند روش تشخیصی (What to Order When).</p>
          </div>
          <div class="chip-row" id="modTabBar">
            <button type="button" class="chip ${tab === 'overview' ? 'active' : ''}" data-tab="overview">🔬 مشخصات ۵ مدالیتی</button>
            <button type="button" class="chip ${tab === 'compare' ? 'active' : ''}" data-tab="compare">◫ مقایسه هم‌ناحیه</button>
            <button type="button" class="chip ${tab === 'order' ? 'active' : ''}" data-tab="order">🧠 چه روشی درخواست کنیم؟ (${data.whatToOrder.length})</button>
          </div>
        </div>
      </div>

      <div id="modTabBody"></div>
    `;

    const body = container.querySelector('#modTabBody');
    if (tab === 'overview') renderOverview(body);
    else if (tab === 'compare') renderCompare(body);
    else renderWhatToOrder(body);

    container.querySelector('#modTabBar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      tab = b.dataset.tab;
      render();
    });
  }

  function renderOverview(body) {
    const mod = data.modalities[activeModIdx] || data.modalities[0];
    body.innerHTML = `
      <div class="chip-row" style="margin-bottom:12px" id="modSelectChips">
        ${data.modalities.map((m, i) => `
          <button type="button" class="chip ${i === activeModIdx ? 'active' : ''}" data-mod="${i}">
            <span>${m.icon}</span><span>${m.name}</span>
          </button>
        `).join('')}
      </div>

      <div class="workstation-grid">
        <div>
          <div id="modSamplePacs"></div>
          <div class="callout cyan" style="margin-top:10px">
            <strong>نمونه تصویر واقعی:</strong> ${mod.sampleCaption}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">${mod.icon} ${mod.name}</h3>
              <span class="badge warn ltr">${mod.dose}</span>
            </div>
            <div class="callout" style="margin-bottom:10px">
              <strong>⚛️ فیزیک تشکیل تصویر:</strong>
              <p style="margin:4px 0 0">${mod.physics}</p>
            </div>
            <div style="margin-bottom:10px">
              <strong style="font-size:12.5px">📐 نماها و پروتکل‌های استاندارد:</strong>
              <ul style="margin:4px 0 0;padding-right:18px;font-size:12.5px">
                ${mod.views.map((v) => `<li>${v}</li>`).join('')}
              </ul>
            </div>
            <div>
              <strong style="font-size:12.5px">🏥 کاربردهای بالینی کلیدی:</strong>
              <ul style="margin:4px 0 0;padding-right:18px;font-size:12.5px">
                ${mod.indications.map((x) => `<li>${x}</li>`).join('')}
              </ul>
            </div>
          </div>

          <div class="compare-grid">
            <div class="card">
              <h4 style="margin:0 0 6px;color:var(--accent-2);font-size:13.5px">✅ مزایا</h4>
              <ul style="margin:0;padding-right:16px;font-size:12px">
                ${mod.pros.map((p) => `<li>${p}</li>`).join('')}
              </ul>
            </div>
            <div class="card">
              <h4 style="margin:0 0 6px;color:var(--danger);font-size:13.5px">⚠️ محدودیت‌ها و منع‌ها</h4>
              <ul style="margin:0;padding-right:16px;font-size:12px">
                ${mod.cons.map((c) => `<li>${c}</li>`).join('')}
              </ul>
            </div>
          </div>
        </div>
      </div>
    `;

    createPacsViewport(body.querySelector('#modSamplePacs'), {
      src: mod.sampleImage,
      hudTopLeft: mod.enName,
      hudTopRight: mod.dose,
      hudBottomLeft: mod.name,
    });

    body.querySelector('#modSelectChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mod]');
      if (!b) return;
      activeModIdx = Number(b.dataset.mod);
      renderOverview(body);
    });
  }

  function renderCompare(body) {
    const cmp = data.crossComparisons[activeCmpIdx] || data.crossComparisons[0];
    body.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
        <div class="chip-row" id="cmpRegionChips">
          ${data.crossComparisons.map((c, i) => `
            <button type="button" class="chip emerald ${i === activeCmpIdx ? 'active' : ''}" data-cmp="${i}">
              ${c.title}
            </button>
          `).join('')}
        </div>
        <button type="button" class="chip ${cmpSyncLock ? 'active' : ''}" id="modCmpSyncBtn">
          ${cmpSyncLock ? '🔗 قفل زوم و پن هم‌زمان: روشن' : '🔓 قفل زوم و پن هم‌زمان: خاموش'}
        </button>
      </div>

      <div class="callout cyan" style="margin-bottom:12px">
        <strong>🔍 نکته مقایسه‌ای (${cmp.region}):</strong> ${cmp.takeaway}
      </div>

      <div class="compare-grid">
        <div class="card" style="padding:10px">
          <div style="font-weight:800;margin-bottom:8px;color:var(--accent)">${cmp.leftLabel}</div>
          <div id="cmpLeftPacs"></div>
        </div>
        <div class="card" style="padding:10px">
          <div style="font-weight:800;margin-bottom:8px;color:var(--accent-2)">${cmp.rightLabel}</div>
          <div id="cmpRightPacs"></div>
        </div>
      </div>
    `;

    let leftVp = null;
    let rightVp = null;
    leftVp = createPacsViewport(body.querySelector('#cmpLeftPacs'), {
      src: cmp.leftSrc,
      hudTopLeft: cmp.leftLabel,
      hudBottomLeft: cmp.region,
      onTransformChange: (t) => { if (cmpSyncLock && rightVp) rightVp.syncTransform(t); },
    });
    rightVp = createPacsViewport(body.querySelector('#cmpRightPacs'), {
      src: cmp.rightSrc,
      hudTopLeft: cmp.rightLabel,
      hudBottomLeft: cmp.region,
      onTransformChange: (t) => { if (cmpSyncLock && leftVp) leftVp.syncTransform(t); },
    });

    body.querySelector('#modCmpSyncBtn').addEventListener('click', () => {
      cmpSyncLock = !cmpSyncLock;
      renderCompare(body);
    });

    body.querySelector('#cmpRegionChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cmp]');
      if (!b) return;
      activeCmpIdx = Number(b.dataset.cmp);
      renderCompare(body);
    });
  }

  function renderWhatToOrder(body) {
    const answeredCount = Object.keys(orderAnswers).length;
    const correctCount = data.whatToOrder.filter((q) => orderAnswers[q.id] === q.answer).length;
    body.innerHTML = `
      <div class="card" style="margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <strong>🎯 سناریوهای انتخاب روش تصویربرداری مناسب (ACR Appropriateness / Herring App. H)</strong>
            <div style="font-size:12px;color:var(--text-2)">بهترین و دقیق‌ترین مدالیتی خط اول را برای هر بیمار انتخاب کنید.</div>
          </div>
          <span class="badge emerald">امتیاز: ${correctCount} / ${answeredCount} پاسخ داده‌شده</span>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px">
        ${data.whatToOrder.map((q, qi) => {
          const chosen = orderAnswers[q.id];
          const done = chosen !== undefined;
          return `
            <div class="card" data-wto-id="${q.id}">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                <span class="badge cyan">سناریو ${qi + 1}</span>
                ${done ? (chosen === q.answer ? '<span class="badge emerald">✓ صحیح</span>' : '<span class="badge danger">✗ نیاز به مرور</span>') : ''}
              </div>
              <p style="margin:0 0 8px;font-weight:700">${q.scenario}</p>
              <div class="quiz-options">
                ${q.options.map((opt, oi) => {
                  let cls = '';
                  if (done) {
                    if (oi === q.answer) cls = 'correct';
                    else if (oi === chosen) cls = 'wrong';
                  }
                  return `
                    <button type="button" class="quiz-opt ${cls}" data-pick-wto="${q.id}" data-opt="${oi}" ${done ? 'disabled' : ''}>
                      <span class="opt-key">${String.fromCharCode(65 + oi)}</span>
                      <span>${opt}</span>
                    </button>
                  `;
                }).join('')}
              </div>
              ${done ? `<div class="callout ${chosen === q.answer ? 'emerald' : 'warn'}" style="margin-top:10px">${q.explanation}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;

    body.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pick-wto]');
      if (!btn) return;
      orderAnswers[btn.dataset.pickWto] = Number(btn.dataset.opt);
      renderWhatToOrder(body);
    });
  }

  render();
}
