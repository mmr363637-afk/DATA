/* views/home.js — نقشهٔ استودیو: ایستگاه‌های متصل‌به‌هم + wayfinding.
   Cardiac Observatory design system — no inline styles, all token-driven. */
import { h, panel, icon, faNum, clear } from '../ui/kit.js';
import { heartSVG } from '../data/heart.js';
import { PATTERNS } from '../data/patterns.js';
import { STATIONS } from '../data/studio.js';
import { bloomProgress, BLOOM_LEVELS } from '../core/bloom.js';
import { Gamify } from '../core/gamify.js';

function loadDone() {
  try {
    const learn = JSON.parse(localStorage.getItem('heartecg.learn') || '{}');
    const cprog = JSON.parse(localStorage.getItem('heartecg.caseProgress') || '{}');
    const wup = JSON.parse(localStorage.getItem('heartecg.workup') || '{}');
    const qhist = JSON.parse(localStorage.getItem('heartecg.quizHistory') || '[]');
    const srs = JSON.parse(localStorage.getItem('heartecg.srs') || '{}');
    const res = JSON.parse(localStorage.getItem('heartecg.results') || '[]');
    const dr = JSON.parse(localStorage.getItem('heartecg.drills') || '{}');
    const v = learn.visited || {};
    return {
      home: v.home ? 1 : 0.3,
      path: v.path ? 0.6 : 0,
      anatomy: v.anatomy ? 0.5 : 0,
      physiology: v.physiology ? 0.5 : 0,
      conduction: v.conduction ? 0.5 : 0,
      lab: v.lab ? 0.4 : 0,
      leads: v.leads ? 0.4 : 0,
      monitor: v.monitor ? 0.3 : 0,
      library: v.library ? 0.3 : 0,
      compare: v.compare ? 0.3 : 0,
      cases: Object.keys(cprog).length ? 0.5 : 0,
      workup: Object.keys(wup).length ? 0.5 : 0,
      quiz: qhist.length ? 0.6 : 0,
      drills: Object.keys(dr).length ? 0.5 : 0,
      review: Object.keys(srs).length ? 0.5 : 0,
      auscultation: 0.2,
      exam: res.length ? 0.6 : 0,
      about: v.about ? 0.3 : 0,
    };
  } catch { return {}; }
}

function heroArt() {
  return h('div.hero-art', {
    class: 'hero-art',
  }, h('img', {
    src: 'assets/heart-real.webp',
    alt: 'نمای قدامی قلب انسان',
    class: 'hero-heart-img',
    width: 900, height: 1080, decoding: 'async',
    onerror: (e) => {
      const div = h('div', { class: 'hero-heart-fallback' });
      div.innerHTML = heartSVG({ coronaries: true, labels: false, cls: 'hero-heart' });
      e.target.replaceWith(div);
    },
  }));
}

function bloomPanel() {
  const learn = JSON.parse(localStorage.getItem('heartecg.learn') || '{}');
  const visited = learn.visited || {};
  const bp = bloomProgress(visited);
  return h('section.panel', { style: 'margin-top:14px' },
    h('header.panel-head', {},
      h('h2', {}, 'نقشهٔ بلوم — تسلط شناختی'),
      h('span.sub', {}, `${faNum(bp.pct)}٪ از طبقات، ${faNum(bp.touched.length)} / ${faNum(bp.total)}`),
      h('div.spacer'),
      h('span.chip.ok', {}, `${faNum(bp.touched.length)} طبقهٔ راه‌یافته`)),
    h('div.panel-body', { style: 'padding:10px' },
      h('div.row', { style: 'gap:6px;flex-wrap:wrap' },
        BLOOM_LEVELS.map((l) => h('div', {
          style: `flex:1 1 auto;min-width:${100/6}%;text-align:center;padding:8px;border-radius:8px;background:${bp.touched.includes(l.id) ? 'var(--teal-dim)' : 'var(--bg-void)'};border:1px solid ${bp.touched.includes(l.id) ? 'var(--teal)' : 'var(--line-1)'}`
        },
          h('div', { style: `font-size:${l.id}px;font-weight:700;color:${bp.touched.includes(l.id) ? 'var(--teal-bright)' : 'var(--ink-3)'}` }, faNum(l.id)),
          h('div.small', { style: `color:${bp.touched.includes(l.id) ? 'var(--ink-1)' : 'var(--ink-3)'};font-size:10px;margin-top:2px` }, l.fa)
        ))
      )
    )
  );
}

function gamifyPanel() {
  const g = Gamify.getStats();
  const badges = Gamify.getBadges();
  return h('section.panel', { style: 'margin-top:14px' },
    h('header.panel-head', {},
      h('h2', {}, 'دستاوردان و پیشرفت'),
      h('span.sub', {}, `${faNum(g.points)} امتیاز  ·  ${faNum(g.badges)}/${faNum(g.totalBadges)} badge`),
      h('div.spacer'),
      h('span.chip.gold', {}, `📈 استقامت: ${faNum(g.streak)}`)),
    h('div.panel-body', { style: 'padding:10px' },
      h('div.row', { style: 'gap:6px;flex-wrap:wrap' },
        badges.map((b) => h('div', {
          style: `flex:1 1 auto;min-width:${100/10}%;text-align:center;padding:10px 6px;border-radius:8px;background:${b.earned ? 'var(--teal-dim)' : 'var(--bg-void)'};border:1px solid ${b.earned ? 'var(--teal)' : 'var(--line-1)'};opacity:${b.earned ? '1' : '0.4'}`
        },
          h('div', { style: 'font-size:20px;margin-bottom:4px' }, b.earned ? '🏅' : '🔒'),
          h('div.small', { style: `font-weight:700;color:${b.earned ? 'var(--teal-bright)' : 'var(--ink-3)'}` }, b.fa),
          h('div.small', { style: 'font-size:9px;color:var(--ink-3);margin-top:2px' }, b.desc)
        ))
      )
    )
  );
}

function pathButton(ctx) {
  let st = null;
  try { st = JSON.parse(localStorage.getItem('heartecg.learn') || 'null'); } catch { st = null; }
  const n = st ? Object.keys(st.visited || {}).length : 0;
  return h('button.btn.ghost', { onclick: () => ctx.navigate('path') },
    n ? `مسیر یادگیری — ${faNum(n)} بخش بازدید‌شده` : 'مسیر یادگیری');
}

function stationIcon(st, size) {
  const s = h('span');
  s.innerHTML = icon(st.ico, size);
  return s.firstChild;
}

function statCard(v, k, d) {
  return h('div.stat', {},
    h('div.v', {}, v),
    h('div.k', {}, k),
    h('div.d', {}, d));
}

function howtoCard() {
  return panel('چطور از این استودیو استفاده کنم؟', 'سه الگوی کار',
    h('div.col', { class: 'howto-col' },
      h('div.howto-item', {},
        h('span.chip.violet', {}, '۱'),
        h('div', {}, h('div.howto-t', {}, 'مفهوم را ببینید'),
          h('div.small.muted', {}, 'در ایستگاه بنیاد، ساختارها را انتخاب کنید تا توضیح و نقش آن‌ها را ببینید.'))),
      h('div.howto-item', {},
        h('span.chip.violet', {}, '۲'),
        h('div', {}, h('div.howto-t', {}, 'دستکاری کنید'),
          h('div.small.muted', {}, 'در ایستگاه الکتروفیزیولوژی، محور یا الکترودها را تغییر دهید و ببینید کدام لیدها و چرا تغییر می‌کنند.'))),
      h('div.howto-item', {},
        h('span.chip.violet', {}, '۳'),
        h('div', {}, h('div.howto-t', {}, 'تمرین کنید'),
          h('div.small.muted', {}, 'در ایستگاه بالینی و تمرین، کیس‌ها را بخوانید، تفسیر خود را بنویسید و با پاسخ تشریحی مقایسه کنید.')))));
}

function aboutCard(ctx) {
  return panel('دربارهٔ علمی', 'شفافیت مدل',
    h('div.small.muted', { style: 'line-height:1.9' },
      'مدل: دایپل معادل جریان (Einthoven؛ بسط Burger–van Milaan) با منابع زمانی برای دپلاریزاسیون دهلیزی، سپتوم، بطن راست، بطن چپ، بازوی پایه و رپلاریزاسیون؛ ',
      'و کالیبراسیون دامنه بر پایهٔ توصیه‌های AHA/ACCF/HRS. '),
    h('button.btn.sm.ghost', { class: 'about-detail-btn', onclick: () => ctx.navigate('about') }, 'جزئیات روش و منابع'));
}

export function mount(root, ctx) {
  const done = loadDone();
  const firstStop = (st) => ctx.navigate(st.stops[0]);

  const hero = h('section.hero', {},
    h('div.hero-txt', {},
      h('div.chip.ok', {}, 'استودیو قلب و ECG · آموزش پزشکی'),
      h('h1', {}, 'از آناتومی قلب تا تفسیر نوار — در یک استودیوی تعاملی'),
      h('p.muted', {}, 'این استودیو، سیگنال ECG را «تولید» می‌کند: یک مدل دایپل قلبی، فعالیت الکتریکی را می‌سازد و همان فعالیت روی محور هر لید تصویر می‌شود. با تغییر محور قلب، جای الکترود، سرعت هدایت یا ضربان، شکل موج‌ها به‌طور سازگار و فیزیولوژیک درست تغییر می‌کنند.'),
      h('div.row', {},
        h('button.btn.primary', { onclick: () => ctx.navigate('lab') }, 'ورود به آزمایشگاه ECG'),
        h('button.btn.ghost', { onclick: () => ctx.navigate('anatomy') }, 'شروع از آناتومی'),
        h('button.btn.ghost', { onclick: () => ctx.navigate('pretest') }, '🎯 تست سطح من'),
        pathButton(ctx)),
      h('div.hero-art', {}, heroArt())));

  const stats = h('div.grid.g4.stat-grid', {},
    statCard('۱۲', 'لید استاندارد', 'هر لید از همان یک بردار قلب ساخته می‌شود'),
    statCard(faNum(PATTERNS.length), 'الگوی آماده', 'همه با مدل تولید می‌شوند، نه تصویر ذخیره‌شده'),
    statCard('۵۰۰', 'نمونه در ثانیه', 'بالاتر از حداقل ۲۵۰ Hz توصیه‌شده'),
    statCard('۲۵', 'میلی‌متر بر ثانیه', 'کاغذ با مقیاس واقعی ۱ mm = ۰٫۰۴ s'));

  const flow = panel('نقشهٔ استودیو', '۸ ایستگاه متصل‌به‌هم',
    h('div.studio-flow', {},
      STATIONS.map((st, i) => {
        const vals = st.stops.map((sid) => done[sid]).filter((v) => v != null);
        const prog = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        const cls = prog >= 0.99 ? 'done' : prog > 0 ? 'partial' : '';
        const node = h('button', { class: 'station-node ' + cls, onclick: () => firstStop(st) },
          h('span.station-ico', {}, stationIcon(st, 20)),
          h('span.station-num', {}, faNum(i + 1)),
          h('span.station-fa', {}, st.fa),
          h('span.station-desc', {}, st.desc));
        const sep = i < STATIONS.length - 1 ? h('span.station-sep', {}, '→') : null;
        return h('div.station-step', {}, node, sep);
      })));

  root.append(
    hero,
    h('div.stat-section', {}, stats),
    bloomPanel(),
    gamifyPanel(),
    flow,
    h('div.grid.g2.home-lower', {}, howtoCard(), aboutCard(ctx))
  );

  // onboarding overlay
  let onb = null;
  try { onb = localStorage.getItem('heartecg.onboarded'); } catch { onb = null; }
  if (!onb) {
    const steps = [
      { t: 'خوش‌آمدید به استودیو قلب', d: 'این استودیو، مدل‌محور ECG را آموزش می‌دهد: از آناتومی و فیزیولوژی تا تفسیر کیس‌های بالینی.' },
      { t: '۸ ایستگاه آموزشی', d: 'مسیر شما در نقشهٔ پایین نمایش داده شده: بنیاد قلبی، الکتروفیزیولوژی، الگوها، بالینی، تمرین، ارزیابی.' },
      { t: 'تولید نوار، نه نمایش تصویر', d: 'هر الگو با تغییر محور/الکترود/ضربان، نوار واقعی‌یی تولید می‌کند — کاملاً آفلاین و محلی.' },
      { t: 'شروع کنید', d: 'ورود به آزمایشگاه ECG یا شروع از آناتومی. هر وقت خواستید می‌توانید از این راهنما عبور کنید.' },
    ];
    let si = 0;
    const obOverlay = h('div.ob-overlay', {
      onclick: (e) => { if (e.target === obOverlay) dismiss(); },
    });
    const obCard = h('div.ob-card');
    function renderOb() {
      clear(obCard);
      const st = steps[si];
      obCard.append(
        h('div.ob-icon', {}, si < steps.length - 1 ? '🫀' : '🚀'),
        h('div.ob-progress', {}, `${faNum(si + 1)} / ${faNum(steps.length)}`),
        h('h2.ob-title', {}, st.t),
        h('p.ob-desc', {}, st.d),
        h('div.ob-btns', {},
          h('button.btn.sm.ghost', {
            onclick: () => { si = Math.max(0, si - 1); renderOb(); },
            disabled: si === 0,
          }, 'قبلی'),
          h('button.btn.primary', {
            onclick: () => {
              if (si < steps.length - 1) { si++; renderOb(); }
              else dismiss();
            },
          }, si < steps.length - 1 ? 'بعدی' : 'شروع کار')
        )
      );
    }
    function dismiss() {
      try { localStorage.setItem('heartecg.onboarded', '1'); } catch {}
      if (obOverlay.parentNode) obOverlay.parentNode.removeChild(obOverlay);
    }
    obOverlay.appendChild(obCard);
    root.appendChild(obOverlay);
    renderOb();
  }
  return {};
}
