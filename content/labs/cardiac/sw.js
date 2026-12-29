/* sw.js — سرویس‌ورکر آزمایشگاه مجازی قلب و ECG: کارکرد آفلاین و نصب به‌عنوان اپلیکیشن. */
const VERSION = 'heart-ecg-v23';
const ASSETS = ["./README.md", "./assets/heart-back.png", "./assets/heart-real.png", "./assets/heart-anatomy-anterior.jpg", "./assets/heart-anatomy-coronary.jpg", "./assets/heart-anatomy-labeled.jpg", "./assets/heart-anatomy-coronary2.png", "./css/app.css", "./css/components.css", "./css/layout.css", "./css/tokens.css", "./icons/apple-touch-icon.png", "./icons/icon-192.png", "./icons/icon-512.png", "./index.html", "./js/app.js", "./js/core/engine.js", "./js/core/geometry.js", "./js/core/interpreter.js", "./js/core/intervals.js", "./js/core/math.js", "./js/core/morphology.js", "./js/core/rhythms.js", "./js/data/casebank.js", "./js/data/cases.js", "./js/data/drills.js", "./js/data/emergencies.js", "./js/data/heart.js", "./js/data/patterns.js", "./js/data/quiz.js", "./js/data/studio.js", "./js/data/workup.js", "./js/ui/activation.js", "./js/ui/glass.js", "./js/ui/kit.js", "./js/ui/holter.js", "./js/ui/ladder.js", "./js/ui/paper.js", "./js/ui/report.js", "./js/ui/strip.js", "./js/ui/vector.js", "./js/views/about.js", "./js/views/anatomy.js", "./js/views/auscultation.js", "./js/views/cases.js", "./js/views/compare.js", "./js/views/conduction.js", "./js/views/drills.js", "./js/views/exam.js", "./js/views/home.js", "./js/views/lab.js", "./js/views/leads.js", "./js/views/monitor.js", "./js/views/library.js", "./js/views/path.js", "./js/views/physiology.js", "./js/views/quiz.js", "./js/views/review.js", "./js/views/workup.js", "./js/data/annotation.js"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

/* network-first با پشتیبان کش: همیشه تازه، و در نبود شبکه از کش */
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const res = await fetch(req);
      if (res && res.status === 200) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
