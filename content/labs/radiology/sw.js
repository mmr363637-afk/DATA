// RadioLab Studio Service Worker v4.1 (Offline-first shell + On-demand Full Offline Precache)
const CACHE = 'radiolab-studio-v4.1';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './css/morph.css',
  './js/app.js',
  './js/core/state.js',
  './js/core/pacs-engine.js',
  './js/core/morph-engine.js',
  './js/core/dicom-parser.js',
  './js/views/home-view.js',
  './js/views/anatomy-view.js',
  './js/views/modalities-view.js',
  './js/views/xray-view.js',
  './js/views/ct-view.js',
  './js/views/mri-view.js',
  './js/views/simulator-view.js',
  './js/views/survival-view.js',
  './js/views/ultrasound-view.js',
  './js/views/cases-view.js',
  './media/anatomy_ref/body_torso_ref.jpg',
  './media/anatomy_ref/body_msk_ref.jpg',
  './media/anatomy_ref/probe_phased.jpg',
  './media/anatomy_ref/probe_curvilinear.jpg',
  './media/anatomy_ref/probe_linear.jpg',
  './media/anatomy_ref/probe_endocavitary.jpg',
  './data/anatomy.json',
  './data/modalities.json',
  './data/studies.json',
  './data/cases-index.json',
  './data/survival_guide.json',
  './data/textbook_courses.json',
  './data/ultrasound_cases.json',
  './data/ATTRIBUTION.json',
  './data/cases-1.json',
  './data/cases-2.json',
  './data/cases-3.json',
  './data/cases-4.json',
  './data/cases-5.json',
  './data/cases-6.json',
  './data/cases-7.json',
  './data/cases-8.json',
  './data/cases-9.json',
  './data/cases-10.json',
  './data/cases-11.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const isCodeOrData = /\.(html|js|css|json)(\?.*)?$/i.test(url.pathname) || url.pathname.endsWith('/');
  if (isCodeOrData) {
    // Network-first for code and data so updates always appear immediately on refresh
    e.respondWith(
      fetch(e.request, { cache: 'no-cache' }).then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(e.request))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res && res.ok) {
        const clone = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, clone)).catch(() => {});
      }
      return res;
    }).catch(() => hit))
  );
});

self.addEventListener('message', async (e) => {
  if (!e.data || e.data.type !== 'RADIOLAB_PRECACHE_ALL') return;
  const urls = Array.isArray(e.data.urls) ? e.data.urls : [];
  const cache = await caches.open(CACHE);
  let done = 0;
  const total = urls.length;
  const broadcast = async (finished = false) => {
    const clients = await self.clients.matchAll();
    for (const cl of clients) {
      cl.postMessage({ type: 'RADIOLAB_PRECACHE_PROGRESS', done, total, finished });
    }
  };
  const CONCURRENCY = 6;
  for (let i = 0; i < total; i += CONCURRENCY) {
    const batch = urls.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(async (u) => {
      try {
        const existing = await cache.match(u);
        if (!existing) {
          const res = await fetch(u);
          if (res && res.ok) await cache.put(u, res);
        }
      } catch { /* ignore individual miss */ }
      done++;
    }));
    await broadcast(false);
  }
  await broadcast(true);
});
