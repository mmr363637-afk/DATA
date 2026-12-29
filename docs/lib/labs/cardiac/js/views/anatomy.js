/* ============================================================================
 * views/anatomy.js — آناتومی قلب: تصاویر واقعی + علامت‌گذاری زنده 2D.
 *
 * ۴ نما (قدامی، کرونری، برچسب‌دار، خلفی، برش عرضی) + hotspotهای قابل
 * کلیک/هوور + حالت چالش (تشخیص ساختار) + انیمیشن گردش خون + نمایش لید.
 * ==========================================================================*/
import { h, clear, icon, panel, segmented, faNum, toast } from '../ui/kit.js';
import { heartSVG, PARTS, circulationSVG } from '../data/heart.js';
import { HEART_VIEWS } from '../data/annotation.js';
import { shatterAt } from '../ui/glass.js';

const GROUPS = [
  { cat: 'حفره‌ها', ids: ['ra', 'rv', 'la', 'lv', 'septum', 'apex'] },
  { cat: 'دریچه‌ها', ids: ['tricuspid', 'pulmonary_v', 'mitral', 'aortic_v'] },
  { cat: 'عروق بزرگ', ids: ['aorta', 'pulmonary_a', 'svc', 'ivc', 'pulmonary_veins'] },
  { cat: 'عروق کرونر', ids: ['lad', 'rca', 'lcx'] },
  { cat: 'سیستم هدایت', ids: ['sa_node', 'av_node', 'his', 'bundles', 'purkinje'] },
  { cat: 'لایه‌های دیواره', ids: ['pericardium', 'epicardium', 'myocardium', 'endocardium'] },
];

const LAYERS = [
  ['پری‌کارد', 'pericardium', 'کیسهٔ فیبروز-سروز؛ لنگرگاه قلب، ۱۵–۵۰ mL مایع', '#8fa8c4'],
  ['میوکارد', 'myocardium', 'عضلهٔ قلبی؛ ضخامت بطن چپ ۸–۱۲ mm و بطن راست ۳–۵ mm', '#c05d63'],
  ['اندوکارد', 'endocardium', 'آندوتلیوم + بافت پیوندی زیراندوتلیال', '#e0a2a4'],
  ['اپی‌کارد', 'epicardium', 'لایهٔ احشایی سروز؛ محل عبور کرونرها', '#e8cf98'],
];

/* mapping ساختار → لیدهای مرتبط (برای ربط آناتومی به ECG) */
const LEAD_MAP = {
  ra: ['V1', 'V2'], rv: ['V1', 'V2', 'V3R', 'V4R'], la: ['II', 'III', 'aVF'],
  lv: ['V5', 'V6', 'I', 'aVL'], apex: ['V4', 'V5', 'V6'],
  aorta: ['I', 'aVL', 'V5', 'V6'], pulmonary_a: ['II', 'III', 'aVF'],
  svc: ['II', 'aVF'], ivc: ['II', 'aVF', 'III'],
  rca: ['II', 'III', 'aVF', 'V7', 'V8', 'V9'], lcx: ['I', 'aVL', 'V5', 'V6', 'V7', 'V8', 'V9'],
  lad: ['V1', 'V2', 'V3', 'V4', 'V5'],
  sa_node: ['II'], av_node: ['II', 'III', 'aVF'],
  tricuspid: ['V1', 'V2'], mitral: ['V5', 'V6', 'I', 'aVL'],
  aortic_v: ['II', 'III', 'aVF'], pulmonary_v: ['V1', 'V2', 'V3'],
  septum: ['V1', 'V2', 'V3', 'V4'],
};

export function mount(root, ctx) {
  let toggles = { coronaries: true, conduction: false, labels: false, valves: false, lungs: false };
  let active = 'lv';
  let mode = 'photo';
  let viewId = 'anterior';
  let hovered = null;
  let quizMode = false;        // حالت چالش: کاربر ساختار را شناسایی می‌کند
  let quizSpots = [];          // hotspotهایซ่อน‌شده برای تست
  let quizPicked = null;
  let quizRevealed = false;

  const stage = h('div.heart-stage');
  const info = h('div');
  const listBox = h('div');
  const flowBox = h('div');

  root.append(
    h('div.row', { style: 'margin-bottom:14px' },
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'آناتومی قلب'),
        h('div.small.muted', {}, 'تصاویر واقعی از کتب اورژانسی، با علامت‌گذاری زنده، چالش و انیمیشن گردش خون.')),
      h('div.spacer'),
      segmented([{ value: 'photo', label: 'تصویر واقعی' }, { value: 'diagram', label: 'نمودار لایه‌دار' }],
        mode, (v) => { mode = v; render(); }, 'tiny'),
      mode === 'photo'
        ? h('div.row', { style: 'gap:4px' },
          HEART_VIEWS.map((v) =>
            h('button.btn.sm' + (viewId === v.id ? '.primary' : '.ghost'), {
              onclick: () => { viewId = v.id; quizMode = false; render(); },
            }, v.fa)))
        : toggleChips(),
      mode === 'photo'
        ? h('button.btn.sm' + (quizMode ? '.primary' : '.ghost'), {
          onclick: () => {
            quizMode = !quizMode;
            if (quizMode) startQuiz();
            render();
          },
        }, quizMode ? '✕ خارج از چالش' : '⚽ چالش شناسایی')
        : null,
      h('span.chip', {}, 'علامت‌گذاری زنده')),

    h('div.grid.g-side', {},
      h('div.col', {},
        h('section.panel', {},
          h('header.panel-head', {},
            h('h2', {}, 'قلب و عروق بزرگ'),
            h('span.sub', {}, HEART_VIEWS.find((v) => v.id === viewId)?.fa || ''),
            h('div.spacer'),
            quizMode ? h('span.chip.gold', {}, 'وضعیت: چالش') : (mode === 'photo' ? h('span.small.muted', {}, 'هوور بر عناصر برای tooltip، کلیک برای جزئیات') : h('span.small.muted', {}, 'برای لایه‌ها به «نمودار لایه‌دار» بروید'))),
          h('div.panel-body', { style: 'padding:8px' }, stage)),
        h('div.grid.g2', {},
          panel('مسیر گردش خون', 'شیمای دو گردش + انیمیشن', flowBox),
          panel('لایه‌های دیوارهٔ قلب', 'از خارج به داخل', h('div', {}, LAYERS.map(([fa, id, d, c]) =>
            h('button.path-item', { onclick: () => select(id) },
              h('span', { style: `width:10px;height:34px;border-radius:4px;background:${c};flex:0 0 10px` }),
              h('span.path-body', {}, h('span.path-t', {}, fa), h('span.path-d', {}, d)))))))
      ),
      h('aside.col', {},
        panel('ساختارها', quizMode ? 'برای پاسخ به چالش کلیک کنید' : 'برای هایلایت کلیک کنید', listBox),
        panel('جزئیات', 'ساختار انتخاب‌شده', info)))
  );

  function toggleChips() {
    const box = h('div.row', { style: 'gap:4px' });
    const defs = [
      ['coronaries', 'کرونرها'], ['conduction', 'سیستم هدایت'],
      ['valves', 'دریچه‌ها'], ['labels', 'برچسب‌ها'], ['lungs', 'ریه‌ها'],
    ];
    for (const [k, fa] of defs) {
      box.appendChild(h('button.btn.sm' + (toggles[k] ? '.primary' : '.ghost'), {
        onclick: () => { toggles[k] = !toggles[k]; render(); },
      }, fa));
    }
    return box;
  }

  function startQuiz() {
    const v = HEART_VIEWS.find((x) => x.id === viewId);
    if (!v || !v.spots.length) { toast('این تصویر hotspot کافی ندارد', 'warn'); quizMode = false; return; }
    // انتخاب تصادفی ۳ ساختار برای تست
    const shuffled = [...v.spots].sort(() => Math.random() - 0.5);
    quizSpots = shuffled.slice(0, 3);
    quizPicked = null;
    quizRevealed = false;
    toast(`چالش: ۳ ساختار در تصویر پنهان شد. روی هر نقطه کلیک کنید.`, 'info');
  }

  function render() {
    clear(stage);
    if (mode === 'photo') {
      renderPhoto();
    } else {
      renderDiagram();
    }
    highlight();
    renderList();
    renderInfo();
    renderFlow();
  }

  function renderPhoto() {
    const v = HEART_VIEWS.find((x) => x.id === viewId);
    if (!v) return;
    const box = h('div.photo-stage.annotation-stage');

    const img = h('img.annotation-img', {
      src: v.img,
      alt: v.fa,
      decoding: 'async',
      onerror: () => {
        const w = h('div');
        w.innerHTML = heartSVG({ ...toggles, cls: 'atlas' });
        box.appendChild(w);
      },
    });
    box.appendChild(img);

    for (const spot of v.spots) {
      const on = active === spot.id;
      const isHover = hovered === spot.id;
      const isQuiz = quizMode && quizSpots.some((s) => s.id === spot.id);
      const hidden = isQuiz && !quizRevealed;
      const spotBtn = h('button.anno-spot' + (on ? '.on' : '') + (isHover ? '.hover' : ''), {
        style: `left:${spot.x}%;top:${spot.y}%`,
        title: spot.fa,
        onclick: (e) => {
          e.stopPropagation();
          if (quizMode) {
            if (quizRevealed) return;
            quizPicked = spot;
            quizRevealed = true;
            if (spot.id === quizSpots[0]?.id) {
              toast('✓ درست! ' + spot.fa, 'ok');
            } else {
              toast('✗ این ساختار ' + spot.fa + ' است، هدف: ' + quizSpots[0]?.fa, 'warn');
              shatterAt(e.currentTarget, { volume: 0.4 });
            }
            render();
          } else {
            select(spot.id, spot);
          }
        },
        onmouseenter: () => { if (!quizMode || quizRevealed) { hovered = spot.id; refreshSpots(); } },
        onmouseleave: () => { hovered = null; refreshSpots(); },
      },
        h('span.anno-dot'),
        h('span.anno-pulse'),
        hidden ? null : h('span.anno-label', {}, spot.fa),
        h('span.anno-tip', {}, spot.en));
      box.appendChild(spotBtn);
    }

    // Indicator for quiz: which spot to find
    if (quizMode && !quizRevealed) {
      box.appendChild(h('div.anno-quiz-hint', {},
        h('span', {}, '👇 ساختار «' + (quizSpots[0]?.fa || '') + '» را در تصویر پیدا کنید')));
    }

    stage.appendChild(box);
    stage.appendChild(h('div.small.muted', { style: 'padding:6px 4px 2px;line-height:1.9' }, v.desc));
  }

  function refreshSpots() {
    const v = HEART_VIEWS.find((x) => x.id === viewId);
    if (!v) return;
    stage.querySelectorAll('.anno-spot').forEach((el, i) => {
      const spot = v.spots[i];
      if (!spot) return;
      el.classList.toggle('on', active === spot.id);
      el.classList.toggle('hover', hovered === spot.id);
    });
  }

  function renderDiagram() {
    const wrap = h('div');
    wrap.innerHTML = heartSVG({ ...toggles, cls: 'atlas' });
    stage.appendChild(wrap);
    stage.querySelectorAll('[data-part]').forEach((el) => {
      el.style.cursor = 'pointer';
      el.addEventListener('click', (e) => { e.stopPropagation(); select(el.dataset.part); });
      el.addEventListener('mouseenter', () => { hovered = el.dataset.part; });
      el.addEventListener('mouseleave', () => { hovered = null; });
    });
  }

  function highlight() {
    for (const el of stage.querySelectorAll('[data-part]')) {
      el.classList.toggle('hl', el.dataset.part === active);
    }
  }

  function renderList() {
    clear(listBox);
    const v = HEART_VIEWS.find((x) => x.id === viewId);
    const spotIds = v ? v.spots.map((s) => s.id) : [];
    const seen = new Set();
    for (const g of GROUPS) {
      const items = g.ids.filter((id) => spotIds.includes(id) && !seen.has(id));
      if (!items.length) continue;
      listBox.appendChild(h('div.nav-group-label', {}, g.cat));
      for (const id of items) {
        seen.add(id);
        const spot = v ? v.spots.find((s) => s.id === id) : null;
        const p = PARTS[id] || spot;
        if (!p) continue;
        listBox.appendChild(h('button.path-item', { class: active === id ? 'active' : '', onclick: () => { if (quizMode) { quizMode = false; } select(id, spot); } },
          h('span.path-body', {}, h('span.path-t', {}, p.fa || spot?.fa), h('span.path-d', {}, p.en || spot?.en || ''))))
      }
    }
  }

  function renderInfo() {
    clear(info);
    const v = HEART_VIEWS.find((x) => x.id === viewId);
    const spot = v ? v.spots.find((s) => s.id === active) : null;
    const p = PARTS[active] || spot;
    if (!p) return;
    const leads = LEAD_MAP[active] || [];
    info.append(
      h('div', { style: 'font-weight:700;font-size:14px;margin-bottom:2px' }, p.fa || spot?.fa),
      h('div.small.muted', { style: 'direction:ltr;text-align:right' }, p.en || spot?.en || ''),
      h('div.small', { style: 'margin:10px 0;line-height:1.9' }, p.fn || spot?.fn || ''),
      // Leads section — connecting anatomy to ECG
      leads.length ? h('div.note', { style: 'margin-top:10px' },
        h('div', { style: 'font-weight:700;margin-bottom:4px' }, '⚖️ لیدهای مرتبط با این ساختار:'),
        h('div.row', { style: 'gap:4px;flex-wrap:wrap' },
          leads.map((ld) => h('span.chip.violet', {}, ld))
        ),
        h('div.small.muted', { style: 'margin-top:4px;line-height:1.6' },
          'هر ساختار قلب، یک بردار الکتریکی تولید می‌کند که در لیدهای مشخص نمایش داده می‌شود. این ارتباط، بنیان تفسیر ECG است.')) : null,
      (p.key || []).length ? h('div.col', { style: 'gap:6px;margin-top:8px' }, (p.key || []).map((k) =>
        h('div.row', { style: 'align-items:flex-start;gap:8px' },
          h('span', { style: 'color:var(--accent);flex:0 0 auto' }, '◆'),
          h('span.small', {}, k)))) : null,
      spot ? h('div.note', { style: 'margin-top:10px' }, h('div.small.muted', {}, 'این ساختار در تصویر واقعی', spot.en)) : null
    );
  }

  function renderFlow() {
    clear(flowBox);
    const sw = h('div');
    sw.innerHTML = circulationSVG({ animate: true });
    sw.querySelector('svg').style.width = '100%';
    sw.querySelectorAll('[data-part]').forEach((el) => {
      el.style.cursor = 'pointer';
      el.addEventListener('click', (e) => { e.stopPropagation(); select(el.dataset.part); });
    });
    flowBox.append(sw,
      h('div.legend', { style: 'margin-top:10px' },
        h('span', {}, h('i', { style: 'background:#6aa5ef' }), 'خون بدون اکسیژن (ورید)'),
        h('span', {}, h('i', { style: 'background:#ff6b7a' }), 'خون اکسیژنه (شریان)')),
      h('div.small.muted', { style: 'margin-top:8px;line-height:1.9' },
        h('div', { style: 'font-weight:700;margin-top:6px' }, 'گردش ریوی (کوچک): بطن راست → دریچهٔ ریوی → تنهٔ ریوی → ریه‌ها → وریدهای ریوی → دهلیز چپ → دریچهٔ میترال → بطن چپ.'),
        h('div', { style: 'font-weight:700;margin-top:4px' }, 'گردش سیستمیک (بزرگ): بطن چپ → دریچهٔ آئورت → آئورت → تمام بافت‌های بدن → وریدهای سیستمیک (SVC/IVC) → دهلیز راست → دریچهٔ سه‌لتی → بطن راست.'),
        h('div', { style: 'margin-top:4px' }, 'رنگ‌ها: آبی = خون بدون اکسیژن (ورید)، قرمز = خون اکسیژنه (شریان). هر حفره را کلیک کنید تا اطلاعات آن نمایش داده شود.'))
    );
  }

  function select(id, spot) {
    active = id;
    render();
  }

  render();
  return {};
}
