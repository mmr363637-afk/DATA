/* sw.js — سرویس‌ورکر آزمایشگاه مجازی قلب و ECG: کارکرد آفلاین و نصب به‌عنوان اپلیکیشن. */
const VERSION = 'cardiolab-studio-v3.0';
const ASSETS = ["./README.md", "./USAGE.txt", "./assets/ATTRIBUTION.json", "./assets/fonts/Vazirmatn-Black.woff2", "./assets/fonts/Vazirmatn-Bold.woff2", "./assets/fonts/Vazirmatn-ExtraBold.woff2", "./assets/fonts/Vazirmatn-Medium.woff2", "./assets/fonts/Vazirmatn-Regular.woff2", "./assets/audio/afib.wav", "./assets/audio/ar.wav", "./assets/audio/ar_diastolic.wav", "./assets/audio/as.wav", "./assets/audio/asd.wav", "./assets/audio/hf_crackles.wav", "./assets/audio/innocent.wav", "./assets/audio/mr.wav", "./assets/audio/ms.wav", "./assets/audio/mvp.wav", "./assets/audio/normal.wav", "./assets/audio/pda.wav", "./assets/audio/pericardial_rub.wav", "./assets/audio/s3.wav", "./assets/audio/s4.wav", "./assets/audio/tr.wav", "./assets/audio/vsd.wav", "./assets/heart-back.webp", "./assets/heart-real.webp", "./assets/media/angio-lad-stenosis.jpg", "./assets/media/angio-lad-stent.gif", "./assets/media/angio-lcx-stemi.jpg", "./assets/media/angio-left-normal.jpg", "./assets/media/angio-rca-ptca.jpg", "./assets/media/cmr-4chamber.gif", "./assets/media/cta-aortic-dissection-a.webp", "./assets/media/cxr-cardiomegaly.jpg", "./assets/media/cxr-pulmonary-edema.jpg", "./assets/media/cxr-tamponade-waterbottle.jpg", "./assets/media/echo-a4c.webm", "./assets/media/echo-plax.webm", "./assets/media/echo-tamponade.webm", "./assets/media/heart-autopsy.webp", "./assets/media/heart-cabg-valve.webp", "./assets/media/heart-coronal-4ch.webp", "./assets/media/heart-koch-triangle.webp", "./assets/media/heart-valves-anterior.webp", "./css/app.css", "./css/components.css", "./css/layout.css", "./css/tokens.css", "./heart-back-view.svg", "./icons/apple-touch-icon.png", "./icons/icon-192.png", "./icons/icon-512.png", "./index.html", "./js/app.js", "./js/core/bloom.js", "./js/core/engine.js", "./js/core/events.js", "./js/core/gamify.js", "./js/core/geometry.js", "./js/core/grader.js", "./js/core/interpreter.js", "./js/core/intervals.js", "./js/core/math.js", "./js/core/morphology.js", "./js/core/patient.js", "./js/core/rhythms.js", "./js/core/srs.js", "./js/core/store.js", "./js/data/annotation.js", "./js/data/casebank.js", "./js/data/cases.js", "./js/data/drills.js", "./js/data/emergencies.js", "./js/data/heart.js", "./js/data/patterns.js", "./js/data/quiz.js", "./js/data/studio.js", "./js/data/workup.js", "./js/i18n.js", "./js/ui/activation.js", "./js/ui/glass.js", "./js/ui/holter.js", "./js/ui/kit.js", "./js/ui/ladder.js", "./js/ui/paper.js", "./js/ui/report.js", "./js/ui/strip.js", "./js/ui/vector.js", "./js/views/about.js", "./js/views/anatomy.js", "./js/views/angio.js", "./js/views/auscultation.js", "./js/views/calc.js", "./js/views/cases.js", "./js/views/compare.js", "./js/views/conduction.js", "./js/views/drills.js", "./js/views/exam.js", "./js/views/home.js", "./js/views/interpret.js", "./js/views/lab.js", "./js/views/leads.js", "./js/views/library.js", "./js/views/monitor.js", "./js/views/path.js", "./js/views/patient.js", "./js/views/physiology.js", "./js/views/pretest.js", "./js/views/quiz.js", "./js/views/review.js", "./js/views/workup.js", "./manifest.webmanifest", "./package.json"];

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
