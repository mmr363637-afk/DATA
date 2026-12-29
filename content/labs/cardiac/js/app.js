/* ============================================================================
 * app.js — shell، راتور hash و بارگذاری بخش‌ها.
 *
 * معماری «استودیو» (بر مبنای الگوی NeuroLab Studio): همه بخش‌ها در ایستگاه‌های
 * آموزشی مرتب می‌شوند و یک مسیر خطی منطقی بین آن‌ها وجود دارد. نوار کنار
 * بر اساس ایستگاه‌ها دسته‌بندی می‌شود و topbar یک wayfinding (ایستگاه فعلی +
 * عقب/جلو) ارائه می‌دهد.
 * ==========================================================================*/

import { h, clear, icon, faNum } from './ui/kit.js';
import { STATIONS, stationOf, stationNeighbors } from './data/studio.js';
import { initLang, getLang, setLang, t, LANGS } from './i18n.js';

/** همه بخش‌ها (stops) با ایستگاه owning آن‌ها. */
const ROUTES = [
  { id: 'home',          fa: 'خانه و نقشهٔ راه',   ico: 'compass', group: 'orient' },
  { id: 'pretest',       fa: 'تست پیش‌تشخیصی',     ico: 'target',   group: 'orient' },
  { id: 'path',          fa: 'مسیر یادگیری',       ico: 'target',   group: 'orient' },
  { id: 'anatomy',       fa: 'آناتومی قلب',        ico: 'layers',   group: 'foundation' },
  { id: 'physiology',    fa: 'چرخهٔ قلبی',        ico: 'activity', group: 'foundation' },
  { id: 'conduction',    fa: 'سیستم هدایت',       ico: 'zap',      group: 'foundation' },
  { id: 'lab',           fa: 'آزمایشگاه ECG',      ico: 'chart',    group: 'ep' },
  { id: 'leads',         fa: 'لیدها و محور',       ico: 'target',   group: 'ep' },
  { id: 'monitor',       fa: 'مانیتور و هلتر',      ico: 'activity', group: 'ep' },
  { id: 'library',       fa: 'کتابخانهٔ الگوها',   ico: 'book',     group: 'patterns' },
  { id: 'compare',       fa: 'مقایسهٔ دو الگو',    ico: 'sliders',  group: 'patterns' },
  { id: 'cases',         fa: 'بانک کیس',           ico: 'steth',    group: 'clinical' },
  { id: 'workup',        fa: 'کیس تعاملی',         ico: 'steth',    group: 'clinical' },
  { id: 'patient',       fa: 'بیمار مجازی',        ico: 'user',     group: 'clinical' },
  { id: 'quiz',          fa: 'آزمون و پیشرفت',     ico: 'award',    group: 'practice' },
  { id: 'interpret',     fa: 'تفسیر آزاد',         ico: 'edit',     group: 'practice' },
  { id: 'drills',        fa: 'تمرینات هوشمند',     ico: 'target',   group: 'practice' },
  { id: 'review',        fa: 'مرور فاصله‌دار',     ico: 'refresh',  group: 'practice' },
  { id: 'auscultation',  fa: 'آزمایشگاه سمع',      ico: 'heart',    group: 'practice' },
  { id: 'exam',          fa: 'تمرین‌ساز معلم',      ico: 'grid',     group: 'assess' },
  { id: 'about',         fa: 'روش‌شناسی و منابع',  ico: 'info',     group: 'about' },
];

const routeMap = new Map(ROUTES.map((r) => [r.id, r]));

// --- localization
initLang();

const viewEl = document.getElementById('view');
const navEl = document.getElementById('nav');
const titleEl = document.getElementById('page-title');
const crumbsEl = document.getElementById('page-crumbs');
const actionsEl = document.getElementById('topbar-actions');

let current = null;      // {destroy}
let currentId = null;

/* ------------------------------------------------------------------- nav */
function buildNav() {
  clear(navEl);
  for (const st of STATIONS) {
    const items = ROUTES.filter((r) => r.group === st.id);
    if (!items.length) continue;
    // عنوان ایستگاه با icon و توضیح کوتاه
    navEl.appendChild(h('div.nav-group-label', { style: 'display:flex;align-items:center;gap:6px' },
      (() => { const s = h('span'); s.innerHTML = icon(st.ico); return s.firstChild; })(),
      h('span', {}, t('nav.' + st.id) || st.fa)));
    for (const r of items) {
      const a = h('a.nav-item', { href: '#/' + r.id, dataset: { id: r.id } },
        (() => { const s = h('span.nav-ico'); s.innerHTML = icon(r.ico); return s; })(),
        h('span', {}, t('nav.' + r.id) || r.fa));
      navEl.appendChild(a);
    }
  }
}

function markActive(id) {
  for (const a of navEl.querySelectorAll('.nav-item')) {
    a.classList.toggle('active', a.dataset.id === id);
  }
}

/* ----------------------------------------------------------- wayfinding */
/** نوار ناوبری موبایل در زیر (bottom bar) می‌سازد. */
/* ناوبری پایین موبایل: فقط مقصدهای اصلی + منو (الگوی NeuroLab)؛ بقیه در دراور */
const MOBILE_PRIMARY = [
  { id: 'home', label: 'خانه' },
  { id: 'lab', label: 'آزمایشگاه ECG' },
  { id: 'library', label: 'الگوها' },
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
  mobileMenuBtn = h('button.bnav-menu', { type: 'button', 'aria-label': 'منو', onclick: () => toggleDrawer() },
    (() => { const sp = h('span'); sp.innerHTML = icon('menu', 21); return sp.firstChild; })(),
    h('span', {}, 'منو'));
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

/* ----------------------------------------------------------- دراور موبایل */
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
    document.body.appendChild(backdropEl);
  }
  if (navEl) navEl.addEventListener('click', (e) => { if (e.target.closest('a')) setDrawer(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setDrawer(false); });
}

/** topbar wayfinding را بر اساس ایستگاه فعلی می‌سازد. */
function paintWayfinding(station) {
  clear(actionsEl);
  if (station) {
    const { prev, next, index, total } = stationNeighbors(station.id);
    const pos = h('span.chip.violet', {}, `ایستگاه ${faNum(index + 1)} / ${faNum(total)}`);
    actionsEl.append(pos);
    if (prev) actionsEl.append(h('button.btn.sm.ghost', {
      onclick: () => navigate(prev.stops[0]),
    }, '◀ ' + prev.fa));
    if (next) actionsEl.append(h('button.btn.sm', {
      onclick: () => navigate(next.stops[0]),
    }, next.fa + ' ▶'));
  }
  // language toggle
  const cur = getLang();
  const other = cur === 'fa' ? 'en' : 'fa';
  actionsEl.append(h('button.btn.sm.ghost', {
    title: 'تغییر زبان',
    onclick: () => { setLang(other); buildNav(); route(true); },
  }, LANGS[other] + ' 🌐'));
}

/* ---------------------------------------------------------------- router */
async function route(force = false) {
  const id = (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0];
  const r = routeMap.get(id) || ROUTES[0];
  if (currentId === r.id && !force) return;
  setDrawer(false);

  current?.destroy?.();
  current = null;
  clear(viewEl);
  markActive(r.id);
  markMobileActive();
  titleEl.textContent = t('nav.' + r.id) || r.fa;

  const station = stationOf(r.id);
  const crumbs = station ? STATIONS.findIndex((s) => s.id === station.id) + 1 : 0;
  crumbsEl.textContent = crumbs
    ? STATIONS.slice(0, crumbs).map((s) => s.fa).join(' › ')
    : t('app.title');
  paintWayfinding(station);

  window.scrollTo({ top: 0 });
  import('./views/path.js').then((m) => m.recordVisit && m.recordVisit(r.id)).catch(() => {});

  viewEl.appendChild(h('div.muted.small', {}, 'در حال بارگذاری…'));
  try {
    const mod = await import(`./views/${r.id}.js`);
    clear(viewEl);
    current = (await mod.mount(viewEl, { route: r.id, navigate })) || null;
    currentId = r.id;
  } catch (err) {
    clear(viewEl);
    viewEl.appendChild(h('div.note.warn', {}, h('h4', {}, 'خطا در بارگذاری این بخش'),
      h('div.small.mono', {}, String(err && err.message || err))));
    console.error(err);
  }
}

function navigate(id) { location.hash = '#/' + id; }

window.addEventListener('hashchange', route);
buildNav();
buildNav();
buildMobileNav();
initDrawer();
route();

/* expose for debugging in the console */
window.__cardio = { route, STATIONS };

/* ---------------------------------------------------------------- PWA */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode unavailable */ });
  });
}

/* نصب به‌عنوان اپلیکیشن (Chrome/Edge) — نمایش دکمه در نوار کنار */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const btn = document.createElement('button');
  btn.className = 'btn sm primary';
  btn.id = 'pwa-install';
  btn.textContent = 'نصب برنامه';
  btn.style.margin = '10px 12px';
  btn.onclick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    btn.remove();
  };
  const side = document.querySelector('.sidebar');
  if (side) side.appendChild(btn);
});
window.matchMedia('(display-mode: standalone)').addEventListener?.('change', () => {});
