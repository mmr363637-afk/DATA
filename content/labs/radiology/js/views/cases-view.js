// RadioLab Studio — Section G: Comprehensive 1000-Case Bank & OSCE Exam
// Sharded Loader, Spoiler-Free Sidebar, Stepwise Hint, Identification Method & Clinical Reasoning,
// Structured Reporting, 7-Day Internship Track, Leitner SRS Queue, Clean OSCE Mode, and Synced 2-Case Compare.

import { createPacsViewport } from '../core/pacs-engine.js?v=4.0';
import { store } from '../core/state.js?v=4.0';
import { runWithViewMorph } from '../core/morph-engine.js?v=4.0';

function buildCaseReasoningSteps(c) {
  const mods = ['X-Ray (رادیوگرافی ساده)', 'CT اسکن (توموگرافی کامپیوتری)', 'MRI (رزونانس مغناطیسی)', 'سونوگرافی / پزشکی هسته‌ای'];
  const trueModIdx = /CT/i.test(c.modality) ? 1 : /MRI/i.test(c.modality) ? 2 : /US|PET|NM|Echo/i.test(c.modality) ? 3 : 0;
  const trueFinding = (c.findings && c.findings[0]) ? c.findings[0] : (c.hint || `نمای تیپیک ${c.modality} در ناحیه ${c.region}`);
  const altFindings = [
    'نمای کاملا طبیعی بدون هیچ‌گونه تغییر دانسیته، شکستگی یا افیوژن',
    'آرتیفکت حرکتی خالص بدون اهمیت پاتولوژیک بالینی',
    'کلسیفیکاسیون فیزیولوژیک قدیمی بدون ارتباط با شکایت حاد بیمار',
  ];
  const step1Raw = [trueFinding, ...altFindings];
  let seed = 0;
  for (let i = 0; i < (c.id || '').length; i++) seed = (seed * 31 + c.id.charCodeAt(i)) >>> 0;
  const rot = (arr, targetIdx) => {
    const out = arr.slice(1);
    const ans = arr[0];
    out.splice(targetIdx, 0, ans);
    return out;
  };
  const s1Ans = seed % 4;
  const step1Opts = rot(step1Raw, s1Ans);

  const diffList = Array.isArray(c.differentials) ? c.differentials.filter(Boolean) : [];
  const step3True = c.structuredReport?.impression
    ? `تایید گزارش ساختارمند (${c.structuredReport.impression}) و همبستگی با معاینه و درمان هدفمند`
    : `ثبت تشخیص «${c.options[c.answer]}» و آغاز مدیریت بالینی متناسب با سناریو`;
  const step3Raw = [
    step3True,
    'ترخیص فوری بیمار بدون ثبت گزارش رادیولوژی یا پیگیری بالینی',
    'تکرار بدون اندیکاسیون تصویربرداری با همان پروتکل پیشین پیش از هر ارزیابی',
    diffList[0] ? `درمان کورکورانه بر اساس تشخیص ردشده «${diffList[0]}»` : 'نادیده گرفتن یافته‌های بحرانی و عدم اطلاع‌رسانی به تیم درمان',
  ];
  const s3Ans = (seed + 2) % 4;
  const step3Opts = rot(step3Raw, s3Ans);

  return [
    {
      title: 'گام ۱: الگوشناسی و نشانه رادیولوژیک',
      prompt: `بر اساس ${c.modality} ناحیه ${c.region} (${mods[trueModIdx]})، مهم‌ترین یافته یا سرنخ کلیدی تصویر کدام است؟`,
      options: step1Opts,
      answer: s1Ans,
      rationale: c.identificationMethod?.[0] || c.hint || trueFinding,
    },
    {
      title: 'گام ۲: تشخیص افتراقی و جمع‌بندی قطعی',
      prompt: c.question || 'با تلفیق سناریوی بالینی و یافته تصویر، محتمل‌ترین تشخیص کدام است؟',
      options: c.options || [],
      answer: c.answer ?? 0,
      rationale: c.clinicalReasoning || c.explanation || '',
    },
    {
      title: 'گام ۳: گزارش ساختارمند و اقدام بالینی',
      prompt: 'پس از تثبیت تشخیص، صحیح‌ترین جمع‌بندی گزارش و گام بالینی بعدی چیست؟',
      options: step3Opts,
      answer: s3Ans,
      rationale: c.structuredReport?.impression || c.teachingPoints?.[0] || c.explanation || '',
    },
  ];
}

const TRACK_DAYS = [
  { day: 'ALL', label: 'همه روزها' },
  { day: 1, label: 'روز ۱: CXR پایه' },
  { day: 2, label: 'روز ۲: توراکس پیشرفته' },
  { day: 3, label: 'روز ۳: شکم و GI' },
  { day: 4, label: 'روز ۴: نورورادیولوژی و ENT' },
  { day: 5, label: 'روز ۵: ارتوپدی و ستون فقرات' },
  { day: 6, label: 'روز ۶: عروق، قلب و اطفال' },
  { day: 7, label: 'روز ۷: پستان، هسته‌ای و زنان' },
];

export function renderCasesView(container, ctx) {
  const cases = ctx.cases || [];
  let subMode = 'browser'; // 'browser' | 'exam' | 'compare'
  let regionFilter = 'ALL';
  let modFilter = 'ALL';
  let diffFilter = 'ALL';
  let dayFilter = 'ALL';
  let statusFilter = 'ALL'; // 'ALL' | 'mistakes' | 'bookmarks' | 'unsolved' | 'srs'
  let flowStage = 'quiz'; // 'explore' | 'quiz' | 'repetition'
  let morningMode = false;
  let query = '';
  let activeCaseId = cases[0]?.id || '';
  let hintShownMap = {}; // { [caseId]: boolean }
  let revealedMap = {}; // { [caseId]: boolean }
  let stepProgressMap = {}; // { [caseId]: { step: 0|1|2, picks: {} } }

  // Side-by-side compare state
  let cmpAId = cases[0]?.id || '';
  let cmpBId = cases[1]?.id || '';
  let cmpQueryA = '';
  let cmpQueryB = '';
  let cmpSyncLock = true;

  // Timed Exam state
  let examConfig = { count: 10, region: 'ALL', secondsLeft: 0, active: false, list: [], idx: 0, answers: {}, timerId: null, finished: false };

  function getFilteredCases() {
    const q = query.trim().toLowerCase();
    return cases.filter((c) => {
      if (regionFilter !== 'ALL' && c.region !== regionFilter) return false;
      if (modFilter !== 'ALL' && c.modality !== modFilter) return false;
      if (diffFilter !== 'ALL' && c.difficulty !== diffFilter) return false;
      if (dayFilter !== 'ALL' && Number(c.curriculumDay || 7) !== Number(dayFilter)) return false;
      if (statusFilter === 'mistakes' && !store.state.mistakes.includes(c.id)) return false;
      if (statusFilter === 'bookmarks' && !store.state.bookmarks.includes(c.id)) return false;
      if (statusFilter === 'unsolved' && store.state.solvedCases[c.id]) return false;
      if (statusFilter === 'srs' && !store.isSrsDue(c.id)) return false;
      if (q) {
        const hay = `${c.id} ${c.title} ${c.region} ${c.modality} ${c.topic} ${c.scenario} ${c.explanation} ${c.clinicalReasoning || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function render() {
    if (examConfig.timerId && subMode !== 'exam') {
      clearInterval(examConfig.timerId);
      examConfig.timerId = null;
    }

    container.innerHTML = `
      <div class="section-hero" style="padding:14px 18px;margin-bottom:12px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
          <div>
            <h2 style="margin:0">📋 بانک جامع کیس‌های بالینی رادیولوژی (${cases.length} کیس یکتا)</h2>
            <p style="margin-top:3px">هر کیس دارای تصویر واقعی مستقل، روش سیستماتیک شناسایی و تشخیص، استدلال بالینی، گزارش ساختارمند و مرور فاصله‌دار SRS است.</p>
          </div>
          <div class="chip-row" id="caseSubModes">
            <button type="button" class="chip ${subMode === 'browser' ? 'active' : ''}" data-sm="browser">🗂️ مرور و حل کیس‌ها</button>
            <button type="button" class="chip ${subMode === 'exam' ? 'active' : ''}" data-sm="exam">⏱️ آزمون زمان‌دار OSCE</button>
            <button type="button" class="chip ${subMode === 'compare' ? 'active' : ''}" data-sm="compare">◫ مقایسه دو کیس</button>
          </div>
        </div>
      </div>
      <div id="caseBody"></div>
    `;

    const body = container.querySelector('#caseBody');
    if (subMode === 'browser') renderBrowser(body);
    else if (subMode === 'exam') renderExam(body);
    else renderCompare(body);

    container.querySelector('#caseSubModes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sm]');
      if (!b) return;
      subMode = b.dataset.sm;
      render();
    });
  }

  function renderBrowser(body) {
    const filtered = getFilteredCases();
    const activeCase = filtered.find((c) => c.id === activeCaseId) || filtered[0];
    if (activeCase) activeCaseId = activeCase.id;
    const activeIdx = filtered.indexOf(activeCase);

    const regions = ['ALL', ...Object.keys(ctx.casesIndex?.regions || {})];
    const mods = ['ALL', ...Object.keys(ctx.casesIndex?.modalities || {})];
    const diffs = ['ALL', 'آسان', 'متوسط', 'دشوار'];
    const dueSrsCount = store.getDueSrsCount(cases);

    const solvedInfo = activeCase ? store.state.solvedCases[activeCase.id] : null;
    const isBookmarked = activeCase ? store.state.bookmarks.includes(activeCase.id) : false;
    const isRevealed = activeCase ? Boolean(flowStage === 'explore' || revealedMap[activeCase.id] || solvedInfo) : false;
    const isHintShown = activeCase ? Boolean(hintShownMap[activeCase.id]) : false;
    const activeSteps = activeCase ? buildCaseReasoningSteps(activeCase) : [];
    const stProg = activeCase ? (stepProgressMap[activeCase.id] || { step: isRevealed ? 2 : 0, picks: {} }) : { step: 0, picks: {} };
    if (activeCase && isRevealed && stProg.picks[1] === undefined && solvedInfo) {
      stProg.picks[1] = solvedInfo.chosen;
    }

    body.innerHTML = `
      <div class="card" style="padding:12px;margin-bottom:12px">
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px">
          <input type="search" id="cbSearchInput" value="${query}" placeholder="جستجو در ${cases.length} کیس (پنوموتوراکس، اسکافوئید، PE، PET، ماموگرافی، آشالازی...)"
            style="flex:1;min-width:210px;padding:7px 12px;border-radius:9px;border:1px solid var(--border);background:var(--bg-2)" />
          <select id="cbRegionSel" style="padding:7px 10px;border-radius:9px;border:1px solid var(--border);background:var(--bg-2)">
            ${regions.map((r) => `<option value="${r}" ${r === regionFilter ? 'selected' : ''}>${r === 'ALL' ? 'همه ۱۲ زیرتخصص' : r}</option>`).join('')}
          </select>
          <select id="cbModSel" style="padding:7px 10px;border-radius:9px;border:1px solid var(--border);background:var(--bg-2)">
            ${mods.map((m) => `<option value="${m}" ${m === modFilter ? 'selected' : ''}>${m === 'ALL' ? 'همه مدالیتی‌ها' : m}</option>`).join('')}
          </select>
          <select id="cbDiffSel" style="padding:7px 10px;border-radius:9px;border:1px solid var(--border);background:var(--bg-2)">
            ${diffs.map((d) => `<option value="${d}" ${d === diffFilter ? 'selected' : ''}>${d === 'ALL' ? 'همه سطوح' : d}</option>`).join('')}
          </select>
          <button type="button" class="btn sm primary" id="cbRandomBtn">🎲 کیس تصادفی</button>
        </div>

        <div class="chip-row" id="cbStatusChips" style="margin-bottom:8px">
          <button type="button" class="chip ${statusFilter === 'ALL' ? 'active' : ''}" data-st="ALL">همه (${cases.length})</button>
          <button type="button" class="chip ${statusFilter === 'unsolved' ? 'active' : ''}" data-st="unsolved">حل‌نشده</button>
          <button type="button" class="chip ${statusFilter === 'srs' ? 'active' : ''}" data-st="srs">🧠 مرور SRS آماده (${dueSrsCount})</button>
          <button type="button" class="chip ${statusFilter === 'mistakes' ? 'active' : ''}" data-st="mistakes">❌ نیاز به مرور (${store.state.mistakes.length})</button>
          <button type="button" class="chip ${statusFilter === 'bookmarks' ? 'active' : ''}" data-st="bookmarks">⭐ نشان‌شده (${store.state.bookmarks.length})</button>
          <button type="button" class="btn sm ${morningMode ? 'primary' : ''}" id="cbMorningBtn" style="margin-right:auto">🖥️ ارائه مورنینگ</button>
          <span class="badge emerald">${filtered.length} نتیجه منطبق</span>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px;padding:6px 10px;border-radius:10px;background:var(--bg-2);border:1px solid var(--border)" id="cbFlowBar">
          <span style="font-size:11px;font-weight:800;color:var(--text-2)">چرخه یادگیری:</span>
          <button type="button" class="chip ${flowStage === 'explore' ? 'active' : ''}" data-flow="explore" style="font-size:11px;padding:3px 9px">1️⃣ Explore (مشاهده آزاد)</button>
          <button type="button" class="chip ${flowStage === 'quiz' ? 'active' : ''}" data-flow="quiz" style="font-size:11px;padding:3px 9px">2️⃣ Quiz (آزمون مرحله‌ای)</button>
          <button type="button" class="chip ${flowStage === 'repetition' ? 'active' : ''}" data-flow="repetition" style="font-size:11px;padding:3px 9px">3️⃣ Repetition (تکرار خطاها/SRS)</button>
        </div>

        <div style="font-size:11.5px;color:var(--text-2);font-weight:700;margin-bottom:4px">📅 مسیر ۷ روزه اینترنی:</div>
        <div class="chip-row" id="cbTrackChips">
          ${TRACK_DAYS.map((td) => `
            <button type="button" class="chip emerald ${String(dayFilter) === String(td.day) ? 'active' : ''}" data-day="${td.day}" style="font-size:11px;padding:4px 9px">${td.label}</button>
          `).join('')}
        </div>
      </div>

      ${!activeCase ? `
        <div class="card"><p>کیسی با فیلترهای انتخابی یافت نشد. فیلترها را بازنشانی کنید.</p></div>
      ` : `
        <div class="workstation-sidebar-grid" style="${morningMode ? 'grid-template-columns:1fr' : ''}">
          <div class="card" style="padding:10px;max-height:76vh;overflow-y:auto;${morningMode ? 'display:none' : ''}">
            <div style="font-size:12px;font-weight:800;margin-bottom:8px;color:var(--text-2)">فهرست کیس‌ها (${activeIdx + 1} / ${filtered.length}) — عناوین تا زمان پاسخ مخفی‌اند</div>
            <div style="display:flex;flex-direction:column;gap:5px" id="cbCaseList">
              ${filtered.slice(0, 150).map((c, idx) => {
                const sv = store.state.solvedCases[c.id];
                const rev = Boolean(revealedMap[c.id] || sv);
                const mark = sv ? (sv.correct ? '✅' : '❌') : '🔒';
                const star = store.state.bookmarks.includes(c.id) ? '⭐' : '';
                const labelTxt = rev ? c.title : `کیس #${idx + 1} · ${c.region}`;
                return `
                  <button type="button" class="nav-item ${c.id === activeCase.id ? 'active' : ''}" data-cid="${c.id}" style="padding:7px 9px;font-size:12px">
                    <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${mark}${star} ${labelTxt}</span>
                    <span class="badge ltr" style="font-size:9.5px">${c.modality}</span>
                  </button>
                `;
              }).join('')}
              ${filtered.length > 150 ? `<div style="font-size:11px;color:var(--text-3);padding:6px">نمایش ۱۵۰ کیس اول از ${filtered.length} مورد — از جستجو، فیلتر یا دکمه «بعدی» استفاده کنید.</div>` : ''}
            </div>
          </div>

          <div class="workstation-grid">
            <div>
              <div id="cbPacsHost"></div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;flex-wrap:wrap">
                <div style="display:flex;gap:6px">
                  <button type="button" class="btn sm" id="cbPrevBtn" ${activeIdx <= 0 ? 'disabled' : ''}>◀ قبلی</button>
                  <button type="button" class="btn sm" id="cbNextBtn" ${activeIdx >= filtered.length - 1 ? 'disabled' : ''}>بعدی ▶</button>
                </div>
                <div style="display:flex;gap:6px">
                  <button type="button" class="btn sm" id="cbBookmarkBtn">${isBookmarked ? '⭐ حذف نشان' : '☆ نشان‌کردن'}</button>
                  <button type="button" class="btn sm" id="cbSendCompareBtn">◫ ارسال به مقایسه</button>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div style="display:flex;gap:5px;flex-wrap:wrap">
                  <span class="badge cyan">${activeCase.region}</span>
                  <span class="badge indigo ltr">${activeCase.modality}</span>
                  <span class="badge warn">${activeCase.difficulty}</span>
                  <span class="badge">روز ${activeCase.curriculumDay || 1}</span>
                  ${activeCase.imageType === 'reconstructed-multispectral' ? '<span class="badge">بازسازی چندطیفی</span>' : ''}
                  ${activeCase.hasBakedAnnotation ? '<span class="badge warn">دارای نشانگر آموزشی</span>' : ''}
                </div>
                <span class="mono" style="font-size:11px;color:var(--text-3)">${activeCase.id}</span>
              </div>

              <div class="callout" style="margin-bottom:10px">
                <strong>🏥 سناریوی بالینی:</strong>
                <p style="margin:4px 0 0">${activeCase.scenario}</p>
                ${(activeCase.labContext && activeCase.labContext.length) ? `
                  <div class="lab-chips-row" style="margin-top:8px;margin-bottom:0">
                    ${activeCase.labContext.map((lc) => `<span class="lab-chip ${lc.status || ''}">${lc.label}: <span class="mono">${lc.value}</span></span>`).join('')}
                  </div>
                ` : ''}
              </div>

              <!-- 3-Step Clinical Reasoning Stepper (Multi-step Diagnostic Flow) -->
              <div id="cbStepper" style="margin-bottom:12px;padding:10px 12px;border-radius:12px;background:var(--bg-2);border:1px solid var(--border)">
                <div class="reasoning-stepper">
                  ${activeSteps.map((st, si) => {
                    const done = stProg.picks[si] !== undefined;
                    const cls = si === stProg.step ? 'active' : (done ? 'done' : '');
                    return `<button type="button" class="reasoning-step-pill ${cls}" data-cb-step="${si}">${done ? '✓ ' : `${si + 1}. `}${st.title.split(':')[0]}</button>`;
                  }).join('')}
                </div>
                <div style="font-size:12.5px;font-weight:800;margin-bottom:4px;color:var(--accent)">${activeSteps[stProg.step]?.title || ''}</div>
                <div style="font-size:12px;font-weight:700;margin-bottom:8px">${activeSteps[stProg.step]?.prompt || ''}</div>
                <div class="quiz-options" id="cbStepOpts">
                  ${(activeSteps[stProg.step]?.options || []).map((opt, oi) => {
                    const picked = stProg.picks[stProg.step];
                    const hasPicked = picked !== undefined;
                    let cls = '';
                    if (hasPicked || isRevealed) {
                      if (oi === activeSteps[stProg.step].answer) cls = 'correct';
                      else if (oi === picked) cls = 'wrong';
                    }
                    return `
                      <button type="button" class="quiz-opt ${cls}" data-cb-step-opt="${oi}" ${(hasPicked && stProg.step !== 1) || (stProg.step === 1 && isRevealed) ? 'disabled' : ''}>
                        <span class="opt-key">${String.fromCharCode(65 + oi)}</span>
                        <span>${opt}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
                ${stProg.picks[stProg.step] !== undefined ? `
                  <div class="callout emerald" style="margin-top:8px;font-size:12px">
                    <strong>منطق بالینی گام ${stProg.step + 1}:</strong> ${activeSteps[stProg.step].rationale}
                    ${stProg.step < 2 ? `<div style="margin-top:6px"><button type="button" class="btn sm primary" id="cbStepNextBtn">ادامه به گام ${stProg.step + 2} ◀</button></div>` : ''}
                  </div>
                ` : ''}
              </div>

              <div style="font-weight:800;margin-bottom:6px">${activeCase.question}</div>

              ${!isRevealed ? `
                <div style="margin-bottom:10px">
                  <button type="button" class="btn sm" id="cbHintBtn">${isHintShown ? '💡 راهنمای جست‌وجوی تصویر:' : '💡 دریافت راهنمای مرحله‌ای قبل از پاسخ'}</button>
                  ${isHintShown && activeCase.hint ? `
                    <div class="callout cyan" style="margin-top:6px;font-size:12.5px">
                      <strong>🧭 سرنخ جست‌وجوی سیستماتیک:</strong> ${activeCase.hint}
                    </div>
                  ` : ''}
                </div>
              ` : ''}

              <div class="quiz-options" id="cbQuizOpts">
                ${activeCase.options.map((opt, oi) => {
                  let cls = '';
                  if (isRevealed) {
                    if (oi === activeCase.answer) cls = 'correct';
                    else if (solvedInfo && oi === solvedInfo.chosen) cls = 'wrong';
                  }
                  return `
                    <button type="button" class="quiz-opt ${cls}" data-pick-opt="${oi}" ${isRevealed ? 'disabled' : ''}>
                      <span class="opt-key">${String.fromCharCode(65 + oi)}</span>
                      <span>${opt}</span>
                    </button>
                  `;
                }).join('')}
              </div>

              ${!isRevealed ? `
                <button type="button" class="btn primary" id="cbRevealBtn" style="margin-top:10px;width:100%">👁️ نمایش پاسخ، روش تشخیص و استدلال بالینی</button>
              ` : `
                <div style="margin-top:12px;display:flex;flex-direction:column;gap:8px">
                  <div class="callout emerald">
                    <strong>✅ پاسخ صحیح: ${activeCase.options[activeCase.answer]}</strong>
                    <p style="margin:4px 0 0">${activeCase.explanation}</p>
                  </div>

                  ${activeCase.identificationMethod?.length ? `
                    <div class="callout cyan">
                      <strong>🧭 روش شناسایی و تشخیص گام‌به‌گام:</strong>
                      <ol style="margin:4px 0 0;padding-right:18px">
                        ${activeCase.identificationMethod.map((step) => `<li>${step}</li>`).join('')}
                      </ol>
                    </div>
                  ` : ''}

                  ${activeCase.clinicalReasoning ? `
                    <div class="callout">
                      <strong>🩺 استدلال بالینی و چرایی تشخیص:</strong>
                      <p style="margin:4px 0 0">${activeCase.clinicalReasoning}</p>
                    </div>
                  ` : ''}

                  <div class="callout">
                    <strong>🔍 یافته‌های کلیدی تصویر:</strong>
                    <ul style="margin:4px 0 0;padding-right:18px">
                      ${(activeCase.findings || []).map((f) => `<li>${f}</li>`).join('')}
                    </ul>
                  </div>

                  ${activeCase.structuredReport ? `
                    <div class="callout" style="font-size:12px">
                      <strong>📝 گزارش ساختارمند رادیولوژی (Structured Report):</strong>
                      <div style="margin-top:4px"><strong>Technique:</strong> ${activeCase.structuredReport.technique}</div>
                      <div><strong>Findings:</strong> ${activeCase.structuredReport.findings}</div>
                      <div><strong>Impression:</strong> ${activeCase.structuredReport.impression}</div>
                    </div>
                  ` : ''}

                  <div class="callout">
                    <strong>💡 نکات آموزشی و تشخیص‌های افتراقی:</strong>
                    <ul style="margin:4px 0 0;padding-right:18px">
                      ${(activeCase.teachingPoints || []).map((t) => `<li>${t}</li>`).join('')}
                    </ul>
                    <div style="margin-top:6px;font-size:12px;color:var(--text-2)"><strong>افتراقی‌ها:</strong> ${(activeCase.differentials || []).join(' · ')}</div>
                  </div>
                  <div style="font-size:11px;color:var(--text-3);line-height:1.5">
                    <div><strong>منبع علمی:</strong> ${activeCase.reference}</div>
                    <div><strong>اعتبار تصویر:</strong> ${activeCase.attribution}</div>
                  </div>
                </div>
              `}
            </div>
          </div>
        </div>
      `}
    `;

    if (activeCase) {
      createPacsViewport(body.querySelector('#cbPacsHost'), {
        src: activeCase.image,
        stack: activeCase.stack || null,
        compareSrc: activeCase.compareSrc || '',
        compareLabel: activeCase.compareLabel || 'نمای نرمال مرجع',
        preset: activeCase.modality === 'CT' && activeCase.region === 'قفسه سینه' ? 'lung' : 'standard',
        hudTopLeft: `${activeCase.modality} · ${activeCase.region}`,
        hudTopRight: activeCase.stack ? `${activeCase.stack.length}-Slice Stack` : activeCase.id,
        hudBottomLeft: isRevealed ? activeCase.title : 'حالت مطالعه / تشخیص تصویر',
      });
    }

    body.querySelector('#cbMorningBtn')?.addEventListener('click', () => {
      morningMode = !morningMode;
      renderBrowser(body);
    });
    body.querySelector('#cbFlowBar')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-flow]');
      if (!b) return;
      flowStage = b.dataset.flow;
      if (flowStage === 'repetition') statusFilter = 'mistakes';
      else if (statusFilter === 'mistakes') statusFilter = 'ALL';
      renderBrowser(body);
    });

    body.querySelector('#cbSearchInput').addEventListener('input', (e) => {
      const pos = e.target.selectionStart ?? e.target.value.length;
      query = e.target.value;
      renderBrowser(body);
      const nextInp = body.querySelector('#cbSearchInput');
      if (nextInp) {
        nextInp.focus();
        try { nextInp.setSelectionRange(pos, pos); } catch { /* ignore */ }
      }
    });
    body.querySelector('#cbRegionSel').addEventListener('change', (e) => { regionFilter = e.target.value; renderBrowser(body); });
    body.querySelector('#cbModSel').addEventListener('change', (e) => { modFilter = e.target.value; renderBrowser(body); });
    body.querySelector('#cbDiffSel').addEventListener('change', (e) => { diffFilter = e.target.value; renderBrowser(body); });
    body.querySelector('#cbStatusChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-st]');
      if (!b) return;
      statusFilter = b.dataset.st;
      renderBrowser(body);
    });
    body.querySelector('#cbTrackChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-day]');
      if (!b) return;
      dayFilter = b.dataset.day;
      renderBrowser(body);
    });
    body.querySelector('#cbRandomBtn').addEventListener('click', () => {
      if (!filtered.length) return;
      const pick = filtered[Math.floor(Math.random() * filtered.length)];
      activeCaseId = pick.id;
      renderBrowser(body);
    });
    body.querySelector('#cbCaseList')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cid]');
      if (!b) return;
      activeCaseId = b.dataset.cid;
      renderBrowser(body);
    });
    body.querySelector('#cbPrevBtn')?.addEventListener('click', () => {
      if (activeIdx > 0) { activeCaseId = filtered[activeIdx - 1].id; renderBrowser(body); }
    });
    body.querySelector('#cbNextBtn')?.addEventListener('click', () => {
      if (activeIdx < filtered.length - 1) { activeCaseId = filtered[activeIdx + 1].id; renderBrowser(body); }
    });
    body.querySelector('#cbBookmarkBtn')?.addEventListener('click', () => {
      if (activeCase) { store.toggleBookmark(activeCase.id); renderBrowser(body); }
    });
    body.querySelector('#cbSendCompareBtn')?.addEventListener('click', () => {
      if (activeCase) {
        cmpBId = cmpAId;
        cmpAId = activeCase.id;
        subMode = 'compare';
        render();
      }
    });
    body.querySelector('#cbHintBtn')?.addEventListener('click', () => {
      if (activeCase) { hintShownMap[activeCase.id] = !hintShownMap[activeCase.id]; renderBrowser(body); }
    });
    body.querySelectorAll('[data-cb-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeCase) return;
        const cur = stepProgressMap[activeCase.id] || { step: 0, picks: {} };
        cur.step = Number(btn.dataset.cbStep);
        stepProgressMap[activeCase.id] = cur;
        runWithViewMorph(() => renderBrowser(body), body);
      });
    });
    body.querySelector('#cbStepOpts')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cb-step-opt]');
      if (!b || !activeCase) return;
      const chosen = Number(b.dataset.cbStepOpt);
      const cur = stepProgressMap[activeCase.id] || { step: 0, picks: {} };
      cur.picks[cur.step] = chosen;
      stepProgressMap[activeCase.id] = cur;
      if (cur.step === 1) {
        store.recordCaseAttempt(activeCase.id, chosen, activeCase.answer);
        revealedMap[activeCase.id] = true;
      }
      if (cur.step === 2) {
        revealedMap[activeCase.id] = true;
      }
      renderBrowser(body);
    });
    body.querySelector('#cbStepNextBtn')?.addEventListener('click', () => {
      if (!activeCase) return;
      const cur = stepProgressMap[activeCase.id] || { step: 0, picks: {} };
      cur.step = Math.min(2, cur.step + 1);
      stepProgressMap[activeCase.id] = cur;
      runWithViewMorph(() => renderBrowser(body), body);
    });
    body.querySelector('#cbQuizOpts')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick-opt]');
      if (!b || !activeCase) return;
      const chosen = Number(b.dataset.pickOpt);
      store.recordCaseAttempt(activeCase.id, chosen, activeCase.answer);
      revealedMap[activeCase.id] = true;
      renderBrowser(body);
    });
    body.querySelector('#cbRevealBtn')?.addEventListener('click', () => {
      if (activeCase) { revealedMap[activeCase.id] = true; renderBrowser(body); }
    });
  }

  function renderExam(body) {
    const cleanPool = cases.filter((c) => !c.hasBakedAnnotation);
    const regions = ['ALL', ...Object.keys(ctx.casesIndex?.regions || {})];

    if (!examConfig.active && !examConfig.finished) {
      const scopedPool = examConfig.region === 'ALL'
        ? cleanPool
        : cleanPool.filter((c) => c.region === examConfig.region);
      body.innerHTML = `
        <div class="card" style="max-width:680px;margin:0 auto">
          <div class="card-header">
            <h3 class="card-title">⏱️ راه‌اندازی آزمون زمان‌دار OSCE رادیولوژی</h3>
            <span class="badge emerald">${scopedPool.length} کیس بدون برچسب (ضد اسپویل)</span>
          </div>
          <p>در آزمون OSCE فقط تصاویر پاک و بدون فلش/برچسب داخلی (${cleanPool.length} از ${cases.length} کیس) شرکت داده می‌شوند تا تشخیص شما کاملاً واقعی باشد.</p>

          <div style="margin:10px 0">
            <label style="font-size:12.5px;font-weight:700">حوزه آزمون:
              <select id="examRegSel" style="margin-right:8px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg-2)">
                ${regions.map((r) => `<option value="${r}" ${r === examConfig.region ? 'selected' : ''}>${r === 'ALL' ? 'آزمون جامع همه ۱۲ زیرتخصص' : r}</option>`).join('')}
              </select>
            </label>
          </div>

          <div class="chip-row" style="margin:12px 0" id="examSizeChips">
            <button type="button" class="chip ${examConfig.count === 10 ? 'active' : ''}" data-cnt="10">۱۰ کیس (۸ دقیقه)</button>
            <button type="button" class="chip ${examConfig.count === 20 ? 'active' : ''}" data-cnt="20">۲۰ کیس (۱۵ دقیقه)</button>
            <button type="button" class="chip ${examConfig.count === 30 ? 'active' : ''}" data-cnt="30">۳۰ کیس (۲۲ دقیقه)</button>
          </div>
          <button type="button" class="btn primary" id="startExamBtn">🚀 شروع آزمون OSCE</button>
        </div>
      `;
      body.querySelector('#examRegSel').addEventListener('change', (e) => {
        examConfig.region = e.target.value;
        renderExam(body);
      });
      body.querySelector('#examSizeChips').addEventListener('click', (e) => {
        const b = e.target.closest('[data-cnt]');
        if (!b) return;
        examConfig.count = Number(b.dataset.cnt);
        renderExam(body);
      });
      body.querySelector('#startExamBtn').addEventListener('click', () => {
        const pool = [...scopedPool].sort(() => Math.random() - 0.5).slice(0, Math.min(examConfig.count, scopedPool.length));
        examConfig.list = pool;
        examConfig.idx = 0;
        examConfig.answers = {};
        examConfig.secondsLeft = Math.round(pool.length * 45);
        examConfig.active = true;
        examConfig.finished = false;
        examConfig.timerId = setInterval(() => {
          examConfig.secondsLeft -= 1;
          const clock = document.querySelector('#examClock');
          if (clock) {
            const m = Math.floor(examConfig.secondsLeft / 60);
            const s = examConfig.secondsLeft % 60;
            clock.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
          }
          if (examConfig.secondsLeft <= 0) {
            finishExam();
            renderExam(body);
          }
        }, 1000);
        renderExam(body);
      });
      return;
    }

    if (examConfig.finished) {
      const score = examConfig.list.filter((c) => examConfig.answers[c.id] === c.answer).length;
      const pct = examConfig.list.length ? Math.round((score / examConfig.list.length) * 100) : 0;
      body.innerHTML = `
        <div class="card" style="max-width:780px;margin:0 auto">
          <div class="card-header">
            <h3 class="card-title">🏆 کارنامه آزمون OSCE رادیولوژی</h3>
            <span class="badge ${pct >= 70 ? 'emerald' : 'warn'}">${pct}% (${score} از ${examConfig.list.length})</span>
          </div>
          <p>موارد اشتباه به صورت خودکار به فهرست <strong>«❌ نیاز به مرور»</strong> و سیستم مرور فاصله‌دار SRS اضافه شدند.</p>
          <div style="display:flex;flex-direction:column;gap:8px;max-height:440px;overflow-y:auto;margin:12px 0">
            ${examConfig.list.map((c, i) => {
              const ch = examConfig.answers[c.id];
              const ok = ch === c.answer;
              return `
                <div class="callout ${ok ? 'emerald' : 'danger'}">
                  <div><strong>${i + 1}. ${c.title}</strong> (${c.modality})</div>
                  <div style="font-size:12px;margin-top:3px">پاسخ شما: ${ch !== undefined ? c.options[ch] : 'بی‌پاسخ'} | پاسخ صحیح: <strong>${c.options[c.answer]}</strong></div>
                  ${!ok && c.clinicalReasoning ? `<div style="font-size:11.5px;margin-top:4px;color:var(--text-1)"><strong>استدلال بالینی:</strong> ${c.clinicalReasoning}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
          <button type="button" class="btn primary" id="resetExamBtn">آزمون جدید ↻</button>
        </div>
      `;
      body.querySelector('#resetExamBtn').addEventListener('click', () => {
        examConfig.active = false;
        examConfig.finished = false;
        renderExam(body);
      });
      return;
    }

    const cur = examConfig.list[examConfig.idx];
    const m = Math.floor(examConfig.secondsLeft / 60);
    const s = examConfig.secondsLeft % 60;

    body.innerHTML = `
      <div class="card" style="padding:10px 14px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div style="display:flex;gap:8px;align-items:center">
          <span class="badge cyan">سوال ${examConfig.idx + 1} از ${examConfig.list.length}</span>
          <span class="badge warn mono" id="examClock">${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}</span>
        </div>
        <div style="display:flex;gap:6px">
          <button type="button" class="btn sm" id="exPrev" ${examConfig.idx === 0 ? 'disabled' : ''}>◀ قبلی</button>
          <button type="button" class="btn sm" id="exNext" ${examConfig.idx >= examConfig.list.length - 1 ? 'disabled' : ''}>بعدی ▶</button>
          <button type="button" class="btn sm emerald" id="exFinish">پایان و نمره نهایی ✓</button>
        </div>
      </div>

      <div class="workstation-grid">
        <div id="exPacsHost"></div>
        <div class="card">
          <div class="card-header">
            <span class="badge indigo ltr">${cur.modality} · ${cur.region}</span>
          </div>
          <p style="font-weight:700">${cur.scenario}</p>
          <div style="margin:8px 0;font-weight:800">${cur.question}</div>
          <div class="quiz-options" id="exOpts">
            ${cur.options.map((o, oi) => `
              <button type="button" class="quiz-opt ${examConfig.answers[cur.id] === oi ? 'correct' : ''}" data-ex-opt="${oi}">
                <span class="opt-key">${String.fromCharCode(65 + oi)}</span>
                <span>${o}</span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    createPacsViewport(body.querySelector('#exPacsHost'), {
      src: cur.image,
      hudTopLeft: `OSCE · ${cur.modality}`,
      hudBottomLeft: `سوال ${examConfig.idx + 1}`,
    });

    body.querySelector('#exOpts').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ex-opt]');
      if (!b) return;
      examConfig.answers[cur.id] = Number(b.dataset.exOpt);
      renderExam(body);
    });
    body.querySelector('#exPrev').addEventListener('click', () => { if (examConfig.idx > 0) { examConfig.idx--; renderExam(body); } });
    body.querySelector('#exNext').addEventListener('click', () => { if (examConfig.idx < examConfig.list.length - 1) { examConfig.idx++; renderExam(body); } });
    body.querySelector('#exFinish').addEventListener('click', () => { finishExam(); renderExam(body); });
  }

  function finishExam() {
    if (examConfig.timerId) { clearInterval(examConfig.timerId); examConfig.timerId = null; }
    examConfig.active = false;
    examConfig.finished = true;
    let score = 0;
    for (const c of examConfig.list) {
      const ch = examConfig.answers[c.id];
      if (ch !== undefined) store.recordCaseAttempt(c.id, ch, c.answer);
      if (ch === c.answer) score++;
    }
    store.addExamResult({ total: examConfig.list.length, score, seconds: Math.round(examConfig.list.length * 45) - examConfig.secondsLeft });
  }

  function renderCompare(body) {
    const cA = cases.find((c) => c.id === cmpAId) || cases[0];
    const cB = cases.find((c) => c.id === cmpBId) || cases[1];
    const filterOpts = (q) => {
      const t = q.trim().toLowerCase();
      const matched = t
        ? cases.filter((c) => `${c.title} ${c.region} ${c.modality} ${c.id}`.toLowerCase().includes(t))
        : cases;
      return matched.slice(0, 120);
    };
    const optsA = filterOpts(cmpQueryA);
    const optsB = filterOpts(cmpQueryB);

    body.innerHTML = `
      <div class="card" style="padding:12px;margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <span style="font-size:12.5px;font-weight:700">جستجوی زنده در تمام ${cases.length} کیس بالینی برای مقایسه هم‌زمان:</span>
          <button type="button" class="chip ${cmpSyncLock ? 'active' : ''}" id="cmpSyncBtn">
            ${cmpSyncLock ? '🔗 قفل زوم و پن هم‌زمان: روشن' : '🔓 قفل زوم و پن هم‌زمان: خاموش'}
          </button>
        </div>
        <div class="compare-grid">
          <div style="display:flex;flex-direction:column;gap:5px">
            <input type="search" id="cmpSearchA" value="${cmpQueryA}" placeholder="فیلتر کیس اول (مثلاً: اپیدورال، CT، اسکافوئید...)"
              style="padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg-2);font-size:12px" />
            <select id="cmpSelA" style="width:100%;padding:7px;border-radius:9px;border:1px solid var(--border);background:var(--bg-2)">
              ${!optsA.some((x) => x.id === cA?.id) && cA ? `<option value="${cA.id}" selected>[${cA.modality}] ${cA.title}</option>` : ''}
              ${optsA.map((c) => `<option value="${c.id}" ${c.id === cA?.id ? 'selected' : ''}>[${c.modality}] ${c.title}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px">
            <input type="search" id="cmpSearchB" value="${cmpQueryB}" placeholder="فیلتر کیس دوم (مثلاً: ساب‌دورال، نرمال، MRI...)"
              style="padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg-2);font-size:12px" />
            <select id="cmpSelB" style="width:100%;padding:7px;border-radius:9px;border:1px solid var(--border);background:var(--bg-2)">
              ${!optsB.some((x) => x.id === cB?.id) && cB ? `<option value="${cB.id}" selected>[${cB.modality}] ${cB.title}</option>` : ''}
              ${optsB.map((c) => `<option value="${c.id}" ${c.id === cB?.id ? 'selected' : ''}>[${c.modality}] ${c.title}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <div class="compare-grid">
        <div class="card" style="padding:10px">
          <div style="font-weight:800;margin-bottom:6px">${cA?.title} <span class="badge cyan ltr">${cA?.modality}</span></div>
          <div id="cmpCaseAPacs"></div>
          <p style="font-size:12px;margin:8px 0 0">${cA?.clinicalReasoning || cA?.explanation}</p>
        </div>
        <div class="card" style="padding:10px">
          <div style="font-weight:800;margin-bottom:6px">${cB?.title} <span class="badge emerald ltr">${cB?.modality}</span></div>
          <div id="cmpCaseBPacs"></div>
          <p style="font-size:12px;margin:8px 0 0">${cB?.clinicalReasoning || cB?.explanation}</p>
        </div>
      </div>
    `;

    let vpA = null;
    let vpB = null;
    if (cA) {
      vpA = createPacsViewport(body.querySelector('#cmpCaseAPacs'), {
        src: cA.image,
        hudTopLeft: cA.modality,
        hudBottomLeft: cA.title,
        onTransformChange: (t) => { if (cmpSyncLock && vpB) vpB.syncTransform(t); },
      });
    }
    if (cB) {
      vpB = createPacsViewport(body.querySelector('#cmpCaseBPacs'), {
        src: cB.image,
        hudTopLeft: cB.modality,
        hudBottomLeft: cB.title,
        onTransformChange: (t) => { if (cmpSyncLock && vpA) vpA.syncTransform(t); },
      });
    }

    body.querySelector('#cmpSyncBtn').addEventListener('click', () => { cmpSyncLock = !cmpSyncLock; renderCompare(body); });
    body.querySelector('#cmpSearchA').addEventListener('input', (e) => { cmpQueryA = e.target.value; renderCompare(body); });
    body.querySelector('#cmpSearchB').addEventListener('input', (e) => { cmpQueryB = e.target.value; renderCompare(body); });
    body.querySelector('#cmpSelA').addEventListener('change', (e) => { cmpAId = e.target.value; renderCompare(body); });
    body.querySelector('#cmpSelB').addEventListener('change', (e) => { cmpBId = e.target.value; renderCompare(body); });
  }

  render();
}
