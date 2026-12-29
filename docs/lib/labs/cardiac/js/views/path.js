/* ============================================================================
 * views/path.js — مسیر یادگیری گام‌به‌گام + پیگیری عادت روزانه.
 *
 * همه‌چیز محلی است: بازدیدها و روزهای فعالیت در localStorage ذخیره می‌شوند
 * (`heartecg.learn`)، هیچ سرور و احراز هویتی در کار نیست.
 * ==========================================================================*/

import { h, clear, panel, faNum } from '../ui/kit.js';
import { CATEGORIES } from '../data/patterns.js';

const KEY = 'heartecg.learn';

export const PATH = [
  {
    id: 'anatomy', fa: 'آناتومی و جای لیدها', ico: '❤',
    why: 'قبل از خواندن نوار باید بدانید هر الکترود کدام دیواره را می‌بیند.',
    task: 'در اطلس، نمای قدامی و خلفی را ببینید و ۵ نقطه را باز کنید.',
  },
  {
    id: 'physiology', fa: 'چرخهٔ قلبی و فشار–حجم', ico: '↻',
    why: 'موج P، QRS و T از همین رویدادهای مکانیکی/الکتریکی می‌آیند.',
    task: 'حلقهٔ فشار–حجم و نمودار ویگرز را تا انتها ببینید.',
  },
  {
    id: 'conduction', fa: 'سیستم هدایت', ico: '⚡',
    why: 'بلوک‌های AV و تأخیرهای باندل، ریشهٔ بیشتر تغییرات QRS/PR هستند.',
    task: 'جبههٔ دپلاریزاسیون را با لایهٔ «حالت الکتریکی» دنبال کنید.',
  },
  {
    id: 'leads', fa: 'لیدها، محور و صفحهٔ افقی', ico: '◎',
    why: 'محور و صفحهٔ افقی، پل بین بردار قلب و ۱۲ نوار هستند.',
    task: 'الکترودی را جابه‌جا کنید و ببینید محور چطور عوض می‌شود.',
  },
  {
    id: 'lab', fa: 'آزمایشگاه ECG', ico: '📈',
    why: 'اینجا پارامترها را تغییر می‌دهید و اثرش را روی نوار می‌بینید.',
    task: 'یک نوار ۱۲لید بسازید و گزارش چاپی بگیرید.',
  },
  {
    id: 'library', fa: 'کتابخانهٔ الگوها', ico: '📚',
    why: 'الگوها را با سازوکار و یافته‌هایشان بشناسید، نه با حفظ شکل.',
    task: 'سه الگوی ایسکمی را باز کنید و مقلدهایشان را بخوانید.',
  },
  {
    id: 'cases', fa: 'بانک کیس', ico: '🩺',
    why: 'تشخیص در بستر بالینی، نه روی نوار خالی.',
    task: 'دو کیس را کامل کنید و پاسخ‌ها را ببینید.',
  },
  {
    id: 'quiz', fa: 'آزمون و پیشرفت', ico: '🏅',
    why: 'سنجش نهایی و پیدا کردن نقطه‌ضعف‌ها.',
    task: 'آزمون ۱۶ پرسشی را بزنید؛ هدف: بالای ۸۰٪.',
  },
  {
    id: 'review', fa: 'مرور فاصله‌دار', ico: '🔁',
    why: 'آنچه یک بار یاد گرفتید، بدون مرور در دو هفته می‌رود.',
    task: 'کارت‌های امروز را مرور کنید (۵ دقیقه).',
  },
  {
    id: 'exam', fa: 'تمرین معلم / هم‌کلاسی', ico: '🧑‍🏫',
    why: 'تمرین گروهی با برگهٔ چاپی، دانش را تثبیت می‌کند.',
    task: 'یک مجموعهٔ ۵ سؤالی بسازید و لینکش را برای هم‌کلاسی بفرستید.',
  },
];

/* ----------------------------------------------------------- ذخیره‌سازی محلی */
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function loadLearn() {
  let st = {};
  try { st = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { st = {}; }
  return { visited: st.visited || {}, days: Array.isArray(st.days) ? st.days : [], counts: st.counts || {} };
}

function saveLearn(st) {
  try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* ignore */ }
}

/** در هر مسیر بازدیدشده صدا زده می‌شود (از app.js). */
export function recordVisit(route) {
  const st = loadLearn();
  st.visited[route] = { n: (st.visited[route]?.n || 0) + 1, at: Date.now() };
  const t = todayKey();
  if (!st.days.includes(t)) st.days = [...st.days, t].slice(-400);
  saveLearn(st);
  return st;
}

/** تعداد روزهای متوالی فعالیت، تا امروز (یا دیروز اگر امروز باز نشده). */
export function streak(days) {
  if (!days.length) return 0;
  const set = new Set(days);
  const back = (d) => {
    const x = new Date(d); x.setDate(x.getDate() - 1);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  };
  let cursor = todayKey();
  if (!set.has(cursor)) {
    cursor = back(cursor);
    if (!set.has(cursor)) return 0;
  }
  let n = 0;
  while (set.has(cursor)) { n++; cursor = back(cursor); }
  return n;
}

/* --------------------------------------------------------------------- view */
export function mount(root) {
  let st = recordVisit('path');

  const head = h('div.row', { style: 'margin-bottom:14px' });
  const body = h('div');
  root.append(head, body);

  function paint() {
    st = loadLearn();
    const done = PATH.filter((s) => st.visited[s.id]);
    const nextIdx = PATH.findIndex((s) => !st.visited[s.id]);
    const stk = streak(st.days);
    const pct = Math.round((done.length / PATH.length) * 100);

    clear(head);
    head.append(
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'مسیر یادگیری'),
        h('div.small.muted', {}, 'ده گام از آناتومی تا آزمون؛ پیشرفت روی همین دستگاه ذخیره می‌شود.')),
      h('div.spacer'),
      h('span.chip.ok', {}, `${faNum(stk)} روز پیاپی`),
      h('span.chip.violet', {}, `${faNum(pct)}٪ مسیر`),
      h('button.btn.sm.ghost', {
        onclick: () => {
          if (!confirm('پیشرفت مسیر و روزهای فعالیت پاک شود؟')) return;
          localStorage.removeItem(KEY); paint();
        },
      }, 'شروع از نو'));

    clear(body);
    body.append(
      h('div.grid.g-side', {},
        h('div.col', {},
          h('section.panel', {},
            h('header.panel-head', {},
              h('h2', {}, 'گام‌ها'),
              h('span.sub', {}, `${faNum(done.length)} از ${faNum(PATH.length)}` ),
              h('div.spacer'),
              nextIdx >= 0 ? h('a.btn.sm.primary', { href: '#/' + PATH[nextIdx].id, style: 'text-decoration:none' }, 'گام بعدی: ' + PATH[nextIdx].fa) : null),
            h('div.panel-body', {},
              h('div', { style: 'height:8px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden;margin-bottom:14px' },
                h('div', { style: `height:100%;width:${pct}%;background:linear-gradient(90deg,#2fe0c2,#4aa8ff);transition:width .5s` })),
              h('div.col', { style: 'gap:8px' }, PATH.map((s, i) => {
                const v = st.visited[s.id];
                const isNext = i === nextIdx;
                const tone = v ? 'ok' : isNext ? 'next' : 'idle';
                return h('a.step', {
                  href: '#/' + s.id,
                  style: `display:flex;gap:12px;align-items:flex-start;padding:10px 12px;border-radius:11px;text-decoration:none;color:inherit;border:1px solid ${tone === 'ok' ? 'rgba(47,224,194,.35)' : tone === 'next' ? 'rgba(74,168,255,.5)' : 'var(--line)'};background:${tone === 'ok' ? 'rgba(47,224,194,.06)' : tone === 'next' ? 'rgba(74,168,255,.08)' : 'transparent'}`,
                },
                  h('span', {
                    style: `flex:0 0 auto;width:26px;height:26px;border-radius:8px;display:grid;place-items:center;font-size:12px;font-weight:700;background:${tone === 'ok' ? 'rgba(47,224,194,.18)' : 'rgba(255,255,255,.06)'};color:${tone === 'ok' ? 'var(--accent)' : 'var(--muted)'}`,
                  }, v ? '✓' : faNum(i + 1)),
                  h('div', { style: 'min-width:0;flex:1' },
                    h('div', { style: 'font-weight:650;font-size:13.5px' }, s.fa),
                    h('div.small.muted', { style: 'margin-top:2px' }, s.why),
                    h('div.small', { style: 'margin-top:4px;color:var(--accent)' }, '▸ ' + s.task),
                    v ? h('div.small.muted', { style: 'margin-top:3px;font-size:10.5px' }, `بازدید: ${faNum(v.n)} بار`) : null),
                  tone === 'next' ? h('span.chip.ok', { style: 'flex:0 0 auto' }, 'اینجا') : null);
              })))),
          panel('پیگیری عادت', 'فقط روی همین مرورگر',
            h('div.grid.g3', {},
              h('div.stat', {}, h('div.k', {}, 'روز پیاپی'), h('div.v.ok', {}, faNum(stk))),
              h('div.stat', {}, h('div.k', {}, 'گام‌های کامل'), h('div.v', {}, `${faNum(done.length)}/${faNum(PATH.length)}`)),
              h('div.stat', {}, h('div.k', {}, 'کل روزهای فعال'), h('div.v', {}, faNum(st.days.length)))),
            h('div.heat', { style: 'display:flex;gap:3px;margin-top:12px;flex-wrap:wrap' },
              (() => {
                const cells = [];
                const set = new Set(st.days);
                for (let i = 41; i >= 0; i--) {
                  const d = new Date(); d.setDate(d.getDate() - i);
                  const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                  cells.push(h('span', {
                    title: k,
                    style: `width:13px;height:13px;border-radius:3px;background:${set.has(k) ? 'linear-gradient(140deg,#2fe0c2,#4aa8ff)' : 'rgba(255,255,255,.06)'}`,
                  }));
                }
                return cells;
              })()),
            h('div.small.muted', { style: 'margin-top:8px' }, '۴۲ روز اخیر — هر خانه یک روز فعالیت.'))),
        h('aside.col', {},
          panel('هدف امروز', '۵ دقیقه', nextIdx >= 0
            ? h('div', {},
              h('div', { style: 'font-weight:650;margin-bottom:6px' }, PATH[nextIdx].fa),
              h('div.small.muted', {}, PATH[nextIdx].task),
              h('a.btn.primary', { href: '#/' + PATH[nextIdx].id, style: 'margin-top:10px;display:inline-block;text-decoration:none' }, 'رفتن به این گام'))
            : h('div', {},
              h('div', { style: 'font-weight:650;color:var(--accent);margin-bottom:6px' }, 'همهٔ گام‌ها کامل شد 🎉'),
              h('div.small.muted', {}, 'حالا مرور فاصله‌دار و تمرین معلم را تکرار کنید تا دانش تثبیت شود.'))),
          panel('آخرین کارنامه', 'از تمرین‌ساز معلم', (() => {
            let rs = [];
            try { rs = JSON.parse(localStorage.getItem('heartecg.results') || '[]'); } catch { rs = []; }
            if (!rs.length) {
              return h('div', {},
                h('div.small.muted', {}, 'هنوز آزمونی نداده‌اید.'),
                h('a.btn.sm.primary', { href: '#/exam', style: 'margin-top:8px;display:inline-block;text-decoration:none' }, 'ساخت آزمون'));
            }
            const best = rs.reduce((a, b) => (b.pct > a.pct ? b : a), rs[0]);
            return h('div', {},
              h('div.row', { style: 'justify-content:space-between;align-items:baseline' },
                h('div', { style: 'font-size:22px;font-weight:700;color:' + (best.pct >= 80 ? 'var(--accent)' : best.pct >= 50 ? '#ffb347' : '#ff5d6c') }, faNum(best.pct) + '٪'),
                h('div.small.muted', {}, 'بهترین نتیجه')),
              h('div.small', { style: 'margin-top:4px' }, best.title || 'تمرین'),
              h('div.small.muted', { style: 'margin-top:2px' }, `${faNum(best.correct)} از ${faNum(best.total)} · ${new Date(best.at).toLocaleDateString('fa-IR')}`),
              h('div.small.muted', { style: 'margin-top:6px' }, `${faNum(rs.length)} کارنامه ثبت شده`),
              h('a.btn.sm.ghost', { href: '#/exam', style: 'margin-top:8px;display:inline-block;text-decoration:none' }, 'آزمون تازه'));
          })()),
          (() => {
            let rs = [];
            try { rs = JSON.parse(localStorage.getItem('heartecg.results') || '[]'); } catch { rs = []; }
            const agg = {};
            for (const r of rs) {
              for (const [c, v] of Object.entries(r.cats || {})) {
                agg[c] = agg[c] || { ok: 0, n: 0 };
                agg[c].ok += v.ok; agg[c].n += v.n;
              }
            }
            const weak = Object.entries(agg)
              .filter(([, v]) => v.n >= 2)
              .map(([c, v]) => ({ c, ...v, acc: v.ok / v.n }))
              .sort((a, b) => a.acc - b.acc)[0];
            if (!weak) {
              return panel('پیشنهاد تمرین', 'پس از چند آزمون', h('div.small.muted', {},
                'وقتی چند آزمون بدهید، اینجا دستهٔ ضعیف‌ترتان را با میانگین درصد خطا نشان می‌دهیم.'));
            }
            const catFa = CATEGORIES.find((x) => x.id === weak.c)?.fa || weak.c;
            return panel('پیشنهاد تمرین', 'بر اساس کارنامه‌های شما',
              h('div', {},
                h('div.row', { style: 'justify-content:space-between;align-items:baseline' },
                  h('div', { style: 'font-weight:700' }, catFa),
                  h('div', { style: 'font-size:18px;font-weight:700;color:#ff5d6c' }, faNum(Math.round(weak.acc * 100)) + '٪')),
                h('div.small.muted', { style: 'margin-top:4px' },
                  `${faNum(weak.ok)} درست از ${faNum(weak.n)} سؤال این دسته`),
                h('div.small', { style: 'margin-top:8px;line-height:1.85' },
                  'این دسته کمترین دقت را داشته؛ پیشنهاد: الگوهای همین دسته را ببینید و بعد جفت‌های پراشتباه را مقایسه کنید.'),
                h('div.row', { style: 'gap:6px;margin-top:10px;flex-wrap:wrap' },
                  h('a.btn.sm.primary', { href: `#/library?cat=${weak.c}`, style: 'text-decoration:none' }, 'الگوهای این دسته'),
                  h('a.btn.sm.ghost', { href: '#/compare', style: 'text-decoration:none' }, 'مقایسه'))));
          })(),
          panel('چرا مسیر؟', 'اثر یادگیری', 
            h('div.small', { style: 'line-height:1.95' },
              'هر گام پیش‌نیاز گام بعد است؛ پریدن به آزمون قبل از دیدن اطلس، حفظ‌کردن بدون فهم است. ',
              'تعداد بازدید هر بخش محلی ذخیره می‌شود تا اگر جایی گیر کردید، خودتان ببینید کجا کم کار کرده‌اید.')))));
  }

  paint();
  return {};
}
