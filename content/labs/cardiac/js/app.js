/* ============================================================================
 * app.js — shell، راتور hash پارامتریک، سایدبار آکاردئونی و جستجوی Ctrl+K (v3.0).
 * ==========================================================================*/

import { h, clear, icon, faNum } from './ui/kit.js';
import { STATIONS, stationOf, stationNeighbors } from './data/studio.js';
import { PATTERNS } from './data/patterns.js';
import { HEART_VIEWS } from './data/annotation.js';
import { initLang, getLang, setLang, t, LANGS } from './i18n.js';

const ROUTES = [
  { id: 'home',          fa: 'خانه و نقشهٔ راه',   en: 'Home & Roadmap',       ico: 'compass', group: 'orient' },
  { id: 'pretest',       fa: 'تست پیش‌تشخیصی',     en: 'Pre-test',             ico: 'target',  group: 'orient' },
  { id: 'path',          fa: 'مسیر یادگیری',       en: 'Learning Path',        ico: 'target',  group: 'orient' },
  { id: 'anatomy',       fa: 'آناتومی قلب',        en: 'Heart Anatomy',        ico: 'layers',  group: 'foundation' },
  { id: 'physiology',    fa: 'چرخهٔ قلبی',        en: 'Cardiac Cycle',        ico: 'activity',group: 'foundation' },
  { id: 'conduction',    fa: 'سیستم هدایت',       en: 'Conduction System',    ico: 'zap',     group: 'foundation' },
  { id: 'lab',           fa: 'آزمایشگاه ECG',      en: 'ECG Lab',              ico: 'chart',   group: 'ep' },
  { id: 'leads',         fa: 'لیدها و محور',       en: 'Leads & Axis',         ico: 'target',  group: 'ep' },
  { id: 'monitor',       fa: 'مانیتور و هلتر',      en: 'Monitor & Holter',     ico: 'activity',group: 'ep' },
  { id: 'angio',         fa: 'آنژیوگرافی C-Arm',    en: 'C-Arm Cath Lab',       ico: 'zap',     group: 'ep' },
  { id: 'library',       fa: 'کتابخانهٔ الگوها',   en: 'Pattern Library',      ico: 'book',    group: 'patterns' },
  { id: 'compare',       fa: 'مقایسهٔ دو الگو',    en: 'Compare Patterns',     ico: 'sliders', group: 'patterns' },
  { id: 'cases',         fa: 'بانک کیس',           en: 'Case Bank',            ico: 'steth',   group: 'clinical' },
  { id: 'workup',        fa: 'کیس تعاملی',         en: 'Interactive Case',     ico: 'steth',   group: 'clinical' },
  { id: 'patient',       fa: 'بیمار مجازی',        en: 'Virtual Patient',      ico: 'user',    group: 'clinical' },
  { id: 'calc',          fa: 'ماشین‌حساب قلبی',    en: 'Calculators',          ico: 'grid',    group: 'clinical' },
  { id: 'quiz',          fa: 'آزمون و پیشرفت',     en: 'Quiz & Progress',      ico: 'award',   group: 'practice' },
  { id: 'interpret',     fa: 'تفسیر آزاد',         en: 'Free Interpretation',  ico: 'edit',    group: 'practice' },
  { id: 'drills',        fa: 'تمرینات هوشمند',     en: 'Smart Drills',         ico: 'target',  group: 'practice' },
  { id: 'review',        fa: 'مرور فاصله‌دار',     en: 'Spaced Review',        ico: 'refresh', group: 'practice' },
  { id: 'auscultation',  fa: 'آزمایشگاه سمع',      en: 'Auscultation Lab',     ico: 'heart',   group: 'practice' },
  { id: 'exam',          fa: 'تمرین‌ساز معلم',      en: 'Exam Builder',         ico: 'grid',    group: 'assess' },
  { id: 'about',         fa: 'روش‌شناسی و منابع',  en: 'About & Sources',      ico: 'info',    group: 'about' },
];

const SOUND_INDEX = [
  { id: 'as', fa: 'سمع: تنگی آئورت (AS)', en: 'Aortic Stenosis' },
  { id: 'ar', fa: 'سمع: نارسایی آئورت (AR)', en: 'Aortic Regurgitation' },
  { id: 'ms', fa: 'سمع: تنگی میترال + Opening Snap (MS)', en: 'Mitral Stenosis' },
  { id: 'mr', fa: 'سمع: نارسایی میترال (MR)', en: 'Mitral Regurgitation' },
  { id: 'mvp', fa: 'سمع: پرولاپس میترال + کلیک (MVP)', en: 'Mitral Valve Prolapse' },
  { id: 'tr', fa: 'سمع: نارسایی تریکوسپید (TR Carvallo)', en: 'Tricuspid Regurgitation' },
  { id: 'vsd', fa: 'سمع: نقص دیواره بین‌بطنی (VSD)', en: 'VSD Murmur' },
  { id: 'pda', fa: 'سمع: مجرای شریانی باز (PDA ماشینی)', en: 'PDA Machinery' },
  { id: 'asd', fa: 'سمع: نقص بین‌دهلیزی (ASD Fixed Split)', en: 'ASD Fixed Split S2' },
  { id: 's3', fa: 'سمع: صدای سوم قلبی (S3 Gallop)', en: 'S3 Gallop' },
  { id: 's4', fa: 'سمع: صدای چهارم قلبی (S4 Gallop)', en: 'S4 Gallop' },
  { id: 'pericardial_rub', fa: 'سمع: مالش پریکارد سه‌فازی', en: 'Pericardial Friction Rub' },
  { id: 'hf_crackles', fa: 'سمع: رال‌های ریوی نارسایی قلبی', en: 'HF Pulmonary Crackles' },
];

const routeMap = new Map(ROUTES.map((r) => [r.id, r]));

initLang();
function initTheme() {
  try {
    const saved = localStorage.getItem('cardiolab.theme');
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.dataset.theme = saved;
    }
  } catch { /* ignore */ }
}
function toggleTheme() {
  const cur = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  const next = cur === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('cardiolab.theme', next); } catch { /* ignore */ }
  paintWayfinding(stationOf(currentId));
}
initTheme();

const viewEl = document.getElementById('view');
const navEl = document.getElementById('nav');
const titleEl = document.getElementById('page-title');
const crumbsEl = document.getElementById('page-crumbs');
const actionsEl = document.getElementById('topbar-actions');

let current = null;
let currentId = null;
let currentHashFull = null;
const openGroups = new Set(['orient', 'foundation', 'ep']);

/* ----------------------------------------------------- Sidebar Accordions */
function buildNav() {
  clear(navEl);
  const activeStation = stationOf(currentId || 'home');
  if (activeStation) openGroups.add(activeStation.id);

  for (const st of STATIONS) {
    const items = ROUTES.filter((r) => r.group === st.id);
    if (!items.length) continue;
    const isOpen = openGroups.has(st.id) || items.some((r) => r.id === (currentId || 'home'));

    const acc = h('div.nav-acc' + (isOpen ? '' : '.collapsed'), {});
    const btn = h('button.nav-acc-btn' + (isOpen ? '.open' : ''), {
      type: 'button',
      onclick: () => {
        if (openGroups.has(st.id)) openGroups.delete(st.id);
        else openGroups.add(st.id);
        acc.classList.toggle('collapsed');
        btn.classList.toggle('open');
        const chev = btn.querySelector('.acc-chev');
        if (chev) chev.textContent = acc.classList.contains('collapsed') ? '▸' : '▾';
      },
    },
      h('span', { style: 'display:flex;align-items:center;gap:6px' },
        (() => { const s = h('span'); s.innerHTML = icon(st.ico); return s.firstChild; })(),
        h('span', {}, t('nav.' + st.id) || st.fa)),
      h('span.acc-chev', {}, isOpen ? '▾' : '▸'));

    const body = h('div.nav-acc-body', {});
    for (const r of items) {
      const a = h('a.nav-item', { href: '#/' + r.id, dataset: { id: r.id } },
        (() => { const s = h('span.nav-ico'); s.innerHTML = icon(r.ico); return s; })(),
        h('span', {}, t('nav.' + r.id) || r.fa));
      body.appendChild(a);
    }

    acc.append(btn, body);
    navEl.appendChild(acc);
  }
}

function markActive(id) {
  const activeSt = stationOf(id);
  if (activeSt) openGroups.add(activeSt.id);
  buildNav();
  for (const a of navEl.querySelectorAll('.nav-item')) {
    a.classList.toggle('active', a.dataset.id === id);
  }
}

/* ----------------------------------------------------- Ctrl+K Command Palette */
let cmdkBackdrop = null;
function openSearch() {
  if (cmdkBackdrop) return;
  const searchPool = [
    ...ROUTES.map((r) => ({ title: getLang() === 'en' ? r.en : r.fa, sub: r.en, tag: 'بخش', href: '#/' + r.id })),
    ...PATTERNS.map((p) => ({ title: p.fa, sub: `${p.en} · ${p.cat} · ${p.desc || ''}`, tag: 'ECG', href: `#/lab?pattern=${p.id}` })),
    ...SOUND_INDEX.map((s) => ({ title: s.fa, sub: s.en, tag: 'سمع', href: `#/auscultation?sound=${s.id}` })),
    ...HEART_VIEWS.map((v) => ({ title: 'آناتومی: ' + v.fa, sub: v.desc.slice(0, 60), tag: 'آناتومی', href: `#/anatomy?view=${v.id}` })),
  ];

  const listEl = h('div.cmdk-list', {});
  const input = h('input.cmdk-input', { type: 'text', placeholder: t('ui.search.ph') });

  function close() {
    if (cmdkBackdrop) { cmdkBackdrop.remove(); cmdkBackdrop = null; }
  }

  function renderResults(q) {
    clear(listEl);
    const term = q.trim().toLowerCase();
    const hits = term
      ? searchPool.filter((it) => it.title.toLowerCase().includes(term) || it.sub.toLowerCase().includes(term) || it.tag.toLowerCase().includes(term)).slice(0, 14)
      : searchPool.slice(0, 10);

    if (!hits.length) {
      listEl.append(h('div.small.muted', { style: 'padding:16px;text-align:center' }, 'موردی یافت نشد.'));
      return;
    }
    for (const it of hits) {
      listEl.append(h('button.cmdk-item', {
        type: 'button',
        onclick: () => { location.hash = it.href; close(); },
      },
        h('div', { style: 'display:flex;flex-direction:column;gap:2px' },
          h('span', { style: 'font-weight:700;font-size:13px' }, it.title),
          h('span.small.muted', {}, it.sub)),
        h('span.chip.violet', { style: 'font-size:10px' }, it.tag)));
    }
  }

  input.addEventListener('input', () => renderResults(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Enter') {
      const first = listEl.querySelector('.cmdk-item');
      if (first) first.click();
    }
  });

  cmdkBackdrop = h('div.cmdk-backdrop', {
    onclick: (e) => { if (e.target === cmdkBackdrop) close(); },
  },
    h('div.cmdk-modal', {},
      h('div.cmdk-head', {},
        h('span', {}, '🔍'),
        input,
        h('button.btn.sm.ghost', { type: 'button', onclick: close }, 'ESC')),
      listEl));

  document.body.appendChild(cmdkBackdrop);
  renderResults('');
  requestAnimationFrame(() => input.focus());
}

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openSearch();
  }
});

/* ----------------------------------------------------------- Mobile Nav */
const MOBILE_PRIMARY = [
  { id: 'home', label: 'خانه' },
  { id: 'lab', label: 'آزمایشگاه ECG' },
  { id: 'auscultation', label: 'سمع قلب' },
  { id: 'cases', label: 'کیس‌ها' },
];
let mobileMenuBtn = null;

function buildMobileNav() {
  const mn = document.getElementById('mobile-nav');
  if (!mn) return;
  clear(mn);
  for (const p of MOBILE_PRIMARY) {
    const r = routeMap.get(p.id);
    if (!r) continue;
    const a = h('a', { href: '#/' + r.id, dataset: { id: r.id } },
      (() => { const sp = h('span'); sp.innerHTML = icon(r.ico, 21); return sp.firstChild; })(),
      h('span', {}, p.label));
    a.dataset.id = r.id;
    mn.appendChild(a);
  }
  mobileMenuBtn = h('button.bnav-menu', { type: 'button', 'aria-label': t('ui.menu'), onclick: () => toggleDrawer() },
    (() => { const sp = h('span'); sp.innerHTML = icon('menu', 21); return sp.firstChild; })(),
    h('span', {}, t('ui.menu')));
  mn.appendChild(mobileMenuBtn);
  markMobileActive();
}
function markMobileActive() {
  const id = currentId || 'home';
  document.querySelectorAll('.mobile-nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.id === id);
  });
  if (mobileMenuBtn) {
    mobileMenuBtn.classList.toggle('is-current-section', !MOBILE_PRIMARY.some((p) => p.id === id));
  }
}

/* ----------------------------------------------------------- Mobile Drawer */
const sidebarEl = document.querySelector('.sidebar');
let backdropEl = null;

function setDrawer(open) {
  if (sidebarEl) sidebarEl.classList.toggle('open', open);
  if (backdropEl) backdropEl.classList.toggle('open', open);
  document.body.classList.toggle('drawer-open', open);
}
function toggleDrawer(force) {
  const open = force !== undefined ? force : !(sidebarEl && sidebarEl.classList.contains('open'));
  setDrawer(open);
}
function initDrawer() {
  const topbar = document.querySelector('.topbar');
  if (topbar && !topbar.querySelector('.mobile-menu-btn')) {
    const btn = h('button.mobile-menu-btn', { type: 'button', 'aria-label': 'باز کردن منو', onclick: () => toggleDrawer() },
      (() => { const s = h('span'); s.innerHTML = icon('menu', 20); return s.firstChild; })());
    topbar.prepend(btn);
  }
  if (!backdropEl) {
    backdropEl = h('div.drawer-backdrop', { onclick: () => setDrawer(false) });
    const appEl = document.querySelector('.app');
    if (appEl && sidebarEl) appEl.insertBefore(backdropEl, sidebarEl);
    else document.body.appendChild(backdropEl);
  }
  if (navEl) navEl.addEventListener('click', (e) => { if (e.target.closest('a')) setDrawer(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setDrawer(false); });
}

/* ----------------------------------------------------------- Wayfinding */
function paintWayfinding(station) {
  clear(actionsEl);
  actionsEl.append(h('button.btn.sm.ghost', {
    title: t('ui.search'),
    onclick: () => openSearch(),
  }, '🔍 ' + t('ui.search')));

  if (station) {
    const { prev, next, index, total } = stationNeighbors(station.id);
    const pos = h('span.chip.violet', {}, `${t('ui.station')} ${faNum(index + 1)} / ${faNum(total)}`);
    actionsEl.append(pos);
    if (prev) actionsEl.append(h('button.btn.sm.ghost', {
      onclick: () => navigate(prev.stops[0]),
    }, '◀ ' + (getLang() === 'en' ? t('nav.' + prev.id) : prev.fa)));
    if (next) actionsEl.append(h('button.btn.sm', {
      onclick: () => navigate(next.stops[0]),
    }, (getLang() === 'en' ? t('nav.' + next.id) : next.fa) + ' ▶'));
  }

  const isLight = document.documentElement.dataset.theme === 'light';
  actionsEl.append(h('button.btn.sm.ghost.theme-btn', {
    title: isLight ? t('ui.theme.dark') : t('ui.theme.light'),
    onclick: () => toggleTheme(),
  }, isLight ? t('ui.theme.dark') : t('ui.theme.light')));

  const cur = getLang();
  const other = cur === 'fa' ? 'en' : 'fa';
  actionsEl.append(h('button.btn.sm.ghost.lang-btn', {
    title: 'تغییر زبان',
    onclick: () => { setLang(other); buildNav(); route(true); },
  }, LANGS[other] + ' 🌐'));
}

/* ---------------------------------------------------------------- Parametric Router */
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '') || 'home';
  const [idPart, queryPart] = raw.split('?');
  const params = {};
  if (queryPart) {
    const usp = new URLSearchParams(queryPart);
    for (const [k, v] of usp.entries()) params[k] = v;
  }
  return { raw, id: idPart || 'home', params };
}

async function route(force = false) {
  const { raw, id, params } = parseHash();
  const r = routeMap.get(id) || ROUTES[0];
  if (currentHashFull === raw && currentId === r.id && !force) return;
  setDrawer(false);

  current?.destroy?.();
  current = null;
  clear(viewEl);
  currentId = r.id;
  currentHashFull = raw;
  markActive(r.id);
  markMobileActive();
  titleEl.textContent = t('nav.' + r.id) || r.fa;

  const station = stationOf(r.id);
  const crumbs = station ? STATIONS.findIndex((s) => s.id === station.id) + 1 : 0;
  crumbsEl.textContent = crumbs
    ? STATIONS.slice(0, crumbs).map((s) => getLang() === 'en' ? t('nav.' + s.id) : s.fa).join(' › ')
    : t('app.title');
  paintWayfinding(station);

  window.scrollTo({ top: 0 });
  import('./views/path.js').then((m) => m.recordVisit && m.recordVisit(r.id)).catch(() => {});

  viewEl.appendChild(h('div.muted.small', {}, t('ui.loading')));
  try {
    const mod = await import(`./views/${r.id}.js`);
    clear(viewEl);
    current = (await mod.mount(viewEl, { route: r.id, params, navigate })) || null;
  } catch (err) {
    clear(viewEl);
    viewEl.appendChild(h('div.note.warn', {}, h('h4', {}, 'خطا در بارگذاری این بخش'),
      h('div.small.mono', {}, String(err && err.message || err))));
    console.error(err);
  }
}

function navigate(id) { location.hash = '#/' + id; }

window.addEventListener('hashchange', () => route());
buildNav();
buildMobileNav();
initDrawer();
route();

window.__cardio = { route, STATIONS, openSearch };

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

window.matchMedia('(display-mode: standalone)').addEventListener?.('change', () => {});
