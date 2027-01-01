// RadioLab Studio — Main Application Controller (v3.1 Fast Route-Aware Loader + PowerPoint Morph Engine)

import { store, initStudyTimer } from './core/state.js?v=4.0';
import { runWithViewMorph } from './core/morph-engine.js?v=4.0';
import { renderHomeView } from './views/home-view.js?v=4.0';
import { renderAnatomyView } from './views/anatomy-view.js?v=4.0';
import { renderModalitiesView } from './views/modalities-view.js?v=4.0';
import { renderXrayView } from './views/xray-view.js?v=4.0';
import { renderCtView } from './views/ct-view.js?v=4.0';
import { renderMriView } from './views/mri-view.js?v=4.0';
import { renderSimulatorView } from './views/simulator-view.js?v=4.0';
import { renderCasesView } from './views/cases-view.js?v=4.0';
import { renderSurvivalView } from './views/survival-view.js?v=4.0';
import { renderUltrasoundView } from './views/ultrasound-view.js?v=4.0';

const ROUTES = {
  home:       { title: 'نمای کلی آزمایشگاه', render: renderHomeView },
  anatomy:    { title: 'A. آناتومی رادیولوژی', render: renderAnatomyView },
  modalities: { title: 'B. مدالیتی‌های تصویربرداری', render: renderModalitiesView },
  xray:       { title: 'C. آزمایشگاه تعاملی X-Ray', render: renderXrayView },
  ct:         { title: 'D. آزمایشگاه تعاملی CT', render: renderCtView },
  mri:        { title: 'E. آزمایشگاه تعاملی MRI', render: renderMriView },
  simulator:  { title: 'F. شبیه‌ساز استنتاج، C-Arm و DICOM', render: renderSimulatorView },
  cases:      { title: 'G. بانک جامع ۱۰۵۲ کیس بالینی', render: renderCasesView },
  survival:   { title: 'H. آکادمی درس‌نامه‌ها، کشیک و پوزیشنینگ', render: renderSurvivalView },
  ultrasound: { title: 'I. کارگاه سونوگرافی دوبعدی تعاملی', render: renderUltrasoundView },
};

const ctx = {
  anatomy: null,
  modalities: null,
  studies: null,
  casesIndex: null,
  cases: [],
  attribution: null,
  survivalGuide: null,
  textbookCourses: [],
  ultrasoundCases: { cases: [], categories: [] },
  navigate,
};

const pendingLoads = {};

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return res.json();
}

function loadOnce(key, loaderFn) {
  if (pendingLoads[key]) return pendingLoads[key];
  pendingLoads[key] = loaderFn().catch((err) => {
    delete pendingLoads[key];
    throw err;
  });
  return pendingLoads[key];
}

const ensureAnatomy = () => loadOnce('anatomy', async () => { ctx.anatomy = await fetchJson('data/anatomy.json'); });
const ensureModalities = () => loadOnce('modalities', async () => { ctx.modalities = await fetchJson('data/modalities.json'); });
const ensureStudies = () => loadOnce('studies', async () => { ctx.studies = await fetchJson('data/studies.json'); });
const ensureAttrib = () => loadOnce('attrib', async () => { ctx.attribution = await fetchJson('data/ATTRIBUTION.json'); });
const ensureUltrasound = () => loadOnce('ultrasound', async () => {
  ctx.ultrasoundCases = await fetchJson('data/ultrasound_cases.json').catch(() => ({ cases: [], categories: [] }));
});
const ensureSurvival = () => loadOnce('survival', async () => {
  const [sg, tc] = await Promise.all([
    fetchJson('data/survival_guide.json').catch(() => ({ pitfalls: [], felsonAxioms: [], positioning: [] })),
    fetchJson('data/textbook_courses.json').catch(() => []),
  ]);
  ctx.survivalGuide = sg;
  ctx.textbookCourses = tc;
});
const ensureCases = () => loadOnce('cases', async () => {
  if (!ctx.casesIndex) ctx.casesIndex = await fetchJson('data/cases-index.json');
  const shards = await Promise.all((ctx.casesIndex.shards || []).map((s) => fetchJson(s.file)));
  ctx.cases = shards.flat();
  updateTopbarStats();
});

async function ensureRouteData(route) {
  if (!ctx.casesIndex) ctx.casesIndex = await fetchJson('data/cases-index.json');
  switch (route) {
    case 'ultrasound':
      await ensureUltrasound();
      break;
    case 'anatomy':
      await ensureAnatomy();
      break;
    case 'modalities':
      await ensureModalities();
      break;
    case 'xray':
    case 'ct':
    case 'mri':
      await ensureStudies();
      break;
    case 'survival':
      await ensureSurvival();
      break;
    case 'cases':
      await ensureCases();
      break;
    case 'simulator':
      await Promise.all([ensureStudies(), ensureCases()]);
      break;
    case 'home':
    default:
      await Promise.all([ensureUltrasound(), ensureSurvival()]);
      break;
  }
}

function warmBackgroundCache() {
  const run = () => {
    Promise.allSettled([
      ensureAnatomy(),
      ensureModalities(),
      ensureStudies(),
      ensureAttrib(),
      ensureUltrasound(),
      ensureSurvival(),
      ensureCases(),
    ]);
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 1800 });
  } else {
    setTimeout(run, 450);
  }
}

function getRouteFromHash() {
  const h = (window.location.hash || '#home').replace('#', '').split('?')[0];
  return ROUTES[h] ? h : 'home';
}

function navigate(route) {
  const r = ROUTES[route] ? route : 'home';
  if (window.location.hash !== `#${r}`) {
    window.location.hash = `#${r}`;
  }
  renderRoute(r);
  closeMobileSidebar();
}

async function renderRoute(route) {
  const r = ROUTES[route] ? route : 'home';
  store.state.route = r;

  document.querySelectorAll('[data-route]').forEach((el) => {
    el.classList.toggle('active', el.dataset.route === r);
  });

  const main = document.getElementById('mainContent');
  if (!main) return;

  await ensureRouteData(r);
  runWithViewMorph(() => {
    ROUTES[r].render(main, ctx);
  }, document.querySelector('.app-shell') || document);
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function updateTopbarStats() {
  const st = store.getStats();
  const total = ctx.cases.length || ctx.casesIndex?.total || 1000;
  const pill = document.getElementById('topbarProgressPill');
  if (pill) {
    pill.innerHTML = `<span class="dot"></span><span class="mono">${st.totalAttempted}/${total}</span> <span>(${st.accuracy}%)</span>`;
  }
  const caseBadge = document.getElementById('navCasesBadge');
  if (caseBadge) caseBadge.textContent = String(total);
}

function closeMobileSidebar() {
  document.getElementById('sidebarNav')?.classList.remove('open');
  document.getElementById('sidebarBackdrop')?.classList.remove('open');
  document.getElementById('mobileMenuBtn')?.setAttribute('aria-expanded', 'false');
}

function setupGlobalSearch() {
  const modal = document.getElementById('searchModal');
  const input = document.getElementById('globalSearchInput');
  const resultsEl = document.getElementById('globalSearchResults');

  async function openSearch() {
    modal.classList.add('open');
    input.value = '';
    await Promise.allSettled([ensureAnatomy(), ensureSurvival(), ensureUltrasound(), ensureCases()]);
    runSearch('');
    setTimeout(() => input.focus(), 40);
  }
  function closeSearch() { modal.classList.remove('open'); }

  function runSearch(q) {
    const term = q.trim().toLowerCase();
    const hits = [];

    if (!term) {
      hits.push(
        { kind: 'بخش', title: 'آناتومی رادیولوژی (۸ سیستم · ۲۲ نما)', route: 'anatomy' },
        { kind: 'آکادمی', title: 'درس‌نامه‌های جامع ۶ کتاب مرجع (۳۱ فصل)', route: 'survival' },
        { kind: 'سونوگرافی', title: '۳۰۰ سینه‌لوپ سونوگرافی + استدلال ۳ مرحله‌ای', route: 'ultrasound' },
        { kind: 'بخش', title: 'آزمایشگاه CT چندسطحی (۱۰۵ اسلایس)', route: 'ct' },
        { kind: 'بخش', title: `بانک ${ctx.cases.length || 1000} کیس بالینی`, route: 'cases' },
      );
    } else {
      for (const b of (ctx.textbookCourses || [])) {
        for (const ch of (b.chapters || [])) {
          const blob = `${ch.title} ${ch.summary} ${ch.pearl} ${(ch.sections || []).map((s) => `${s.heading} ${s.points.join(' ')}`).join(' ')}`.toLowerCase();
          if (blob.includes(term)) {
            hits.push({ kind: `درس‌نامه (${b.title.split('(')[0].trim()})`, title: `${ch.num}: ${ch.title}`, route: 'survival' });
          }
        }
      }
      for (const sys of (ctx.anatomy || [])) {
        for (const v of sys.views) {
          for (const pin of v.pins) {
            if (`${pin.name} ${pin.en} ${pin.detail}`.toLowerCase().includes(term)) {
              hits.push({ kind: `آناتومی (${sys.title})`, title: `${pin.name} — ${v.title}`, route: 'anatomy' });
            }
          }
        }
      }
      for (const u of (ctx.ultrasoundCases?.cases || [])) {
        if (`${u.title} ${u.diagnosis} ${u.window} ${u.vignette}`.toLowerCase().includes(term)) {
          hits.push({ kind: `سونوگرافی زنده (${u.window})`, title: u.title, route: 'ultrasound' });
          if (hits.length >= 25) break;
        }
      }
      for (const c of ctx.cases) {
        if (`${c.title} ${c.region} ${c.modality} ${c.topic} ${c.scenario}`.toLowerCase().includes(term)) {
          hits.push({ kind: `${c.modality} · ${c.region}`, title: c.title, route: 'cases' });
          if (hits.length >= 25) break;
        }
      }
    }

    resultsEl.innerHTML = hits.slice(0, 25).map((h) => `
      <button type="button" class="nav-item" data-search-go="${h.route}">
        <span class="badge cyan">${h.kind}</span>
        <span style="flex:1">${h.title}</span>
      </button>
    `).join('') || '<p style="color:var(--text-2)">موردی یافت نشد.</p>';
  }

  document.getElementById('globalSearchTrigger')?.addEventListener('click', openSearch);
  document.getElementById('closeSearchModal')?.addEventListener('click', closeSearch);
  modal?.addEventListener('click', (e) => { if (e.target === modal) closeSearch(); });
  input?.addEventListener('input', (e) => runSearch(e.target.value));
  resultsEl?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-search-go]');
    if (!b) return;
    closeSearch();
    navigate(b.dataset.searchGo);
  });
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'Escape') {
      closeSearch();
      document.getElementById('attribModal')?.classList.remove('open');
    }
  });
}

function setupAttributionModal() {
  const modal = document.getElementById('attribModal');
  const body = document.getElementById('attribModalBody');
  document.getElementById('openAttribBtn')?.addEventListener('click', async () => {
    await ensureAttrib();
    const s = ctx.attribution?.summary || {};
    body.innerHTML = `
      <div class="callout cyan" style="margin-bottom:10px">
        <strong>📜 سیاست اصالت و ارجاع تصاویر:</strong>
        <p style="margin:4px 0 0">${ctx.attribution?.provenancePolicy || ''}</p>
      </div>
      <ul style="font-size:12.5px;padding-right:18px;display:flex;flex-direction:column;gap:5px">
        <li>تصاویر کلینیکی جمع‌آوری‌شده (Wikimedia Commons CC0 / CC-BY / PD): <strong class="mono">${s.harvestedClinicalImages || 686}</strong></li>
        <li>برش‌های چندسطحی CT / فلوروسکوپی (Mikael Häggström CC0 &amp; Commons): <strong class="mono">${s.multiSliceStackSlices || 119}</strong> اسلایس در <strong class="mono">${s.multiSliceStacks || 6}</strong> استک</li>
        <li>رادیوگرافی‌های MSK استخراج‌شده از بانک ارتوپدی: <strong class="mono">${s.orthoMskRadiographs || 42}</strong></li>
        <li>تصاویر مشترک با آزمایشگاه ریه (<span class="ltr">PulmoLab CXR</span>): <strong class="mono">${s.reusedPulmoLabImages || 70}</strong></li>
        <li>تصاویر مشترک با آزمایشگاه نورولوژی (<span class="ltr">NeuroLab</span>): <strong class="mono">${s.reusedNeuroLabImages || 83}</strong></li>
        <li>کلیپ‌های واقعی سونوگرافی بالینی (<span class="ltr">UOTW, ECHOpedia, POCUS Atlas</span>): <strong class="mono">${ctx.ultrasoundCases?.cases?.length || 346}</strong></li>
      </ul>
      <div class="callout" style="margin-top:10px;font-size:12px">
        <strong>منبع علمی اصلی سرفصل‌ها:</strong> <em>Learning Radiology: Recognizing the Basics</em> (William Herring, 5th Edition) و فهرست اعتبار کامل در فایل <code>data/ATTRIBUTION.json</code>.
      </div>
    `;
    modal.classList.add('open');
  });
  document.getElementById('closeAttribModal')?.addEventListener('click', () => modal.classList.remove('open'));
  modal?.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
}

async function boot() {
  initStudyTimer();
  if ('serviceWorker' in navigator) {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register('./sw.js?v=4.0').then((reg) => {
      reg.update().catch(() => {});
    }).catch(() => {});
  }

  const themeBtn = document.getElementById('themeToggleBtn');
  if (themeBtn) {
    themeBtn.textContent = store.state.theme === 'light' ? '🌙' : '☀️';
    themeBtn.addEventListener('click', () => {
      const next = store.state.theme === 'light' ? 'dark' : 'light';
      store.setTheme(next);
      themeBtn.textContent = next === 'light' ? '🌙' : '☀️';
    });
  }

  document.querySelectorAll('[data-mode-val]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.modeVal === store.state.mode);
    btn.addEventListener('click', () => {
      store.setMode(btn.dataset.modeVal);
      document.querySelectorAll('[data-mode-val]').forEach((b) => b.classList.toggle('active', b.dataset.modeVal === store.state.mode));
      renderRoute(store.state.route);
    });
  });

  document.getElementById('mobileMenuBtn')?.addEventListener('click', () => {
    const sb = document.getElementById('sidebarNav');
    const bd = document.getElementById('sidebarBackdrop');
    const open = !sb.classList.contains('open');
    sb.classList.toggle('open', open);
    bd.classList.toggle('open', open);
    document.getElementById('mobileMenuBtn').setAttribute('aria-expanded', String(open));
  });
  document.getElementById('sidebarBackdrop')?.addEventListener('click', closeMobileSidebar);

  document.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });
  window.addEventListener('hashchange', () => renderRoute(getRouteFromHash()));

  try {
    const initialRoute = getRouteFromHash();
    await renderRoute(initialRoute);
    updateTopbarStats();
    store.subscribe(updateTopbarStats);
    setupGlobalSearch();
    setupAttributionModal();
    warmBackgroundCache();
  } catch (err) {
    console.error(err);
    document.getElementById('mainContent').innerHTML = `
      <div class="callout danger">
        <strong>خطا در بارگذاری داده‌های RadioLab Studio:</strong> ${err.message}
      </div>
    `;
  }
}

boot();
