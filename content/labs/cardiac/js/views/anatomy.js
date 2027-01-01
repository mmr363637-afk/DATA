/* ============================================================================
 * views/anatomy.js — آناتومی و جراحی قلب v3.0: تصاویر واقعی اتوپسی + تشریح + Echo/CMR/CXR/CTA.
 *
 * ۷ نمای واقعی تمیز (3D، اتوپسی، مقطع ۴ حفره‌ای، دریچه‌ها، مثلث کُخ، CABG، خلفی)
 * + گالری تصویربرداری واقعی (Echo PLAX/A4C/Tamponade، CMR، CXR ادم ریه و تامپوناد، CTA دیسکسیون)
 * + خون‌رسانی فاسیکل‌ها (LAFB vs LPFB) و نکات جراحی دریچه و بای‌پس.
 * ==========================================================================*/
import { h, clear, panel, segmented, faNum, toast } from '../ui/kit.js';
import { heartSVG, PARTS, circulationSVG } from '../data/heart.js';
import { HEART_VIEWS } from '../data/annotation.js';
import { shatterAt } from '../ui/glass.js';

const GROUPS = [
  { cat: 'حفره‌ها و دیواره', ids: ['ra', 'rv', 'la', 'lv', 'septum', 'apex', 'inf_wall', 'posterior_lv'] },
  { cat: 'دریچه‌ها و اسکلت فیبری', ids: ['tricuspid', 'pulmonary_v', 'mitral', 'aortic_v'] },
  { cat: 'عروق بزرگ و کرونرها', ids: ['aorta', 'pulmonary_a', 'svc', 'ivc', 'pulmonary_veins', 'lad', 'rca', 'lcx', 'pda_post', 'rca_post', 'coronary_sinus'] },
  { cat: 'سیستم هدایت و مثلث کُخ', ids: ['sa_node', 'av_node', 'his', 'bundles', 'purkinje'] },
  { cat: 'لایه‌های دیواره', ids: ['pericardium', 'epicardium', 'myocardium', 'endocardium'] },
];

const LAYERS = [
  ['پری‌کارد', 'pericardium', 'کیسهٔ فیبروز-سروز؛ لنگرگاه قلب، ۱۵–۵۰ mL مایع', '#8fa8c4'],
  ['میوکارد', 'myocardium', 'عضلهٔ قلبی؛ ضخامت بطن چپ ۸–۱۲ mm و بطن راست ۳–۵ mm', '#c05d63'],
  ['اندوکارد', 'endocardium', 'آندوتلیوم + بافت پیوندی زیراندوتلیال', '#e0a2a4'],
  ['اپی‌کارد', 'epicardium', 'لایهٔ احشایی سروز؛ محل عبور کرونرها و چربی اپی‌کاردیال', '#e8cf98'],
];

const LEAD_MAP = {
  ra: ['V1', 'V2'], rv: ['V1', 'V2', 'V3R', 'V4R'], la: ['II', 'III', 'aVF'],
  lv: ['V5', 'V6', 'I', 'aVL'], apex: ['V4', 'V5', 'V6'],
  aorta: ['I', 'aVL', 'V5', 'V6'], pulmonary_a: ['II', 'III', 'aVF'],
  svc: ['II', 'aVF'], ivc: ['II', 'aVF', 'III'],
  rca: ['II', 'III', 'aVF', 'V3R', 'V4R'], rca_post: ['II', 'III', 'aVF'],
  pda_post: ['II', 'III', 'aVF'], inf_wall: ['II', 'III', 'aVF'],
  lcx: ['I', 'aVL', 'V5', 'V6', 'V7–V9'], posterior_lv: ['V1–V3 (آینه)', 'V7–V9'],
  lad: ['V1', 'V2', 'V3', 'V4', 'V5'],
  sa_node: ['II'], av_node: ['II', 'III', 'aVF'], his: ['V1', 'II'],
  tricuspid: ['V1', 'V2'], mitral: ['V5', 'V6', 'I', 'aVL'],
  aortic_v: ['II', 'III', 'aVF'], pulmonary_v: ['V1', 'V2', 'V3'],
  septum: ['V1', 'V2', 'V3', 'V4'], coronary_sinus: ['V1', 'II'],
};

const IMAGING_ATLAS = [
  {
    id: 'cmr', type: 'img', src: 'assets/media/cmr-4chamber.gif',
    fa: 'CMR ۴ حفره‌ای زنده', tag: 'Cardiac MRI',
    note: 'نمای واقعی Cine MRI چهارحفره‌ای: مقایسه هم‌زمان ضخامت و انقباض بطن چپ (LV) و راست (RV) و حرکت دریچه‌های میترال و تریکوسپید.',
  },
  {
    id: 'echo_plax', type: 'video', src: 'assets/media/echo-plax.webm',
    fa: 'اکو PLAX واقعی', tag: 'TTE PLAX',
    note: 'Parasternal Long-Axis: ریشه آئورت، دریچه آئورت، دهلیز چپ، دریچه میترال، دیواره خلفی LV و سپتوم بین‌بطنی.',
  },
  {
    id: 'echo_tamp', type: 'video', src: 'assets/media/echo-tamponade.webm',
    fa: 'تامپوناد (قلب رقصان)', tag: 'اورژانس',
    note: 'اکوی واقعی افیوژن عظیم پریکارد و نوسان آونگی قلب («Swinging Heart») همراه با کلاپس دیاستولی دهلیز و بطن راست — نیازمند پریکاردوسنتز فوری!',
  },
  {
    id: 'cxr_edema', type: 'img', src: 'assets/media/cxr-pulmonary-edema.jpg',
    fa: 'CXR ادم حاد ریه', tag: 'رادیوگرافی',
    note: 'احتقان وریدی ریوی، خطوط افقی Kerley B در قاعده، نمای «بال خفاش» (Bat-wing) ناف ریه و پلورال افیوژن در نارسایی حاد LV.',
  },
  {
    id: 'cxr_cardio', type: 'img', src: 'assets/media/cxr-cardiomegaly.jpg',
    fa: 'CXR کاردیومگالی', tag: 'رادیوگرافی',
    note: 'نسبت کاردیوتوراسیک (CTR > 0.50 در نمای PA) به‌همراه صاف‌شدن قوس چپ یا برجستگی گوشک دهلیز چپ.',
  },
  {
    id: 'cxr_tamp', type: 'img', src: 'assets/media/cxr-tamponade-waterbottle.jpg',
    fa: 'CXR بطری آب (افیوژن)', tag: 'پریکارد',
    note: 'شکل کروی و متقارن سایه قلب شبیه «بطری آب» (Water-Bottle Sign) با ریه‌های نسبتاً پاک — نشانه افیوژن وسیع پریکارد.',
  },
  {
    id: 'cta_diss', type: 'img', src: 'assets/media/cta-aortic-dissection-a.webp',
    fa: 'CTA دیسکسیون آئورت نوع A', tag: 'جراحی اورژانس',
    note: 'فلپ اینتیمال (Intimal Flap) با تفکیک لومن حقیقی و کاذب در آئورت صعودی — تله: منع مطلق ضدانعقاد/ترومبولیتیک و نیاز به ترمیم جراحی فوری.',
  },
];

export function mount(root, ctx = {}) {
  let toggles = { coronaries: true, conduction: false, labels: false, valves: false, lungs: false };
  let active = 'lv';
  let mode = 'photo';
  const initView = ctx?.params?.view && HEART_VIEWS.some((v) => v.id === ctx.params.view) ? ctx.params.view : 'clean_3d';
  let viewId = initView;
  const initViewObj = HEART_VIEWS.find((v) => v.id === viewId);
  if (initViewObj && !initViewObj.spots.some((s) => s.id === active) && initViewObj.spots[0]) {
    active = initViewObj.spots[0].id;
  }
  let imgTab = 'cmr';
  let seeThrough = 92;
  let hovered = null;
  let quizMode = false;
  let quizSpots = [];
  let quizRevealed = false;

  const stage = h('div.heart-stage');
  const info = h('div');
  const listBox = h('div');
  const flowBox = h('div');
  const imagingBox = h('div');

  root.append(
    h('div.row', { style: 'margin-bottom:14px;flex-wrap:wrap;gap:8px' },
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, 'آناتومی، جراحی و تصویربرداری قلب'),
        h('div.small.muted', {}, 'تصاویر واقعی اتوپسی و تشریح (مثلث کُخ، CABG، برش ۴ حفره‌ای) + Echo/CMR/CXR/CTA واقعی.')),
      h('div.spacer'),
      segmented([{ value: 'photo', label: 'تصویر واقعی' }, { value: 'diagram', label: 'نمودار لایه‌دار' }],
        mode, (v) => { mode = v; render(); }, 'tiny'),
      mode === 'photo'
        ? h('div.row', { style: 'gap:4px;flex-wrap:wrap' },
          HEART_VIEWS.map((v) =>
            h('button.btn.sm' + (viewId === v.id ? '.primary' : '.ghost'), {
              onclick: () => {
                viewId = v.id;
                quizMode = false;
                if (!v.spots.some((s) => s.id === active) && v.spots[0]) active = v.spots[0].id;
                render();
              },
            }, v.fa)))
        : toggleChips(),
      mode === 'photo'
        ? h('button.btn.sm' + (quizMode ? '.primary' : '.ghost'), {
          onclick: () => {
            quizMode = !quizMode;
            if (quizMode) startQuiz();
            render();
          },
        }, quizMode ? '✕ خارج از چالش' : '🎯 چالش شناسایی')
        : null),

    h('div.grid.g-side', {},
      h('div.col', {},
        h('section.panel', {},
          h('header.panel-head', {},
            h('h2', {}, 'قلب و عروق بزرگ'),
            h('span.sub', {}, HEART_VIEWS.find((v) => v.id === viewId)?.fa || ''),
            h('div.spacer'),
            quizMode ? h('span.chip.gold', {}, 'وضعیت: چالش') : h('span.small.muted', {}, 'هوور برای نام انگلیسی · کلیک برای آناتومی و ECG')),
          h('div.panel-body', { style: 'padding:8px' }, stage)),
        panel('اطلس تصویربرداری غیرتهاجمی واقعی (Echo · CMR · CXR · CTA)', 'مقایسه مستقیم تصاویر بالینی با آناتومی قلب', imagingBox),
        h('div.grid.g2', {},
          panel('مسیر گردش خون', 'شیمای دو گردش + انیمیشن', flowBox),
          panel('لایه‌های دیوارهٔ قلب + خون‌رسانی فاسیکل‌ها', 'LAFB vs LPFB و نکات جراحی',
            h('div', {},
              LAYERS.map(([fa, id, d, c]) =>
                h('button.path-item', { onclick: () => select(id) },
                  h('span', { style: `width:10px;height:34px;border-radius:4px;background:${c};flex:0 0 10px` }),
                  h('span.path-body', {}, h('span.path-t', {}, fa), h('span.path-d', {}, d)))),
              h('div.note', { style: 'margin-top:10px' },
                h('h4', {}, '⚡ خون‌رسانی سیستم هدایت (هاریسون)'),
                h('div.small.muted', { style: 'line-height:1.8' },
                  '• گره SA: ۶۰٪ RCA و ۴۰٪ LCx | گره AV: ۸۵٪ RCA و ۱۵٪ LCx.\n'
                  + '• فاسیکل قدامی چپ (LAFB): نازک و تک‌خونی فقط از شاخه‌های سپتال LAD → بسیار آسیب‌پذیر در MI قدامی!\n'
                  + '• فاسیکل خلفی چپ (LPFB): پهن با خون‌رسانی دوگانه (LAD + PDA) → بلوک ایزولهٔ آن بسیار نادر است و نشانهٔ درگیری چندرگی شدید است.')))))
      ),
      h('aside.col', {},
        panel('ساختارها', quizMode ? 'برای پاسخ به چالش کلیک کنید' : 'برای هایلایت کلیک کنید', listBox),
        panel('جزئیات بالینی و جراحی', 'ساختار انتخاب‌شده', info)))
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
    quizSpots = [...v.spots].sort(() => Math.random() - 0.5).slice(0, 3);
    quizRevealed = false;
    toast('چالش: روی ساختار خواسته‌شده در تصویر واقعی کلیک کنید.', 'info');
  }

  function render() {
    clear(stage);
    if (mode === 'photo') renderPhoto();
    else renderDiagram();
    highlight();
    renderList();
    renderInfo();
    renderFlow();
    renderImaging();
  }

  function renderPhoto() {
    const v = HEART_VIEWS.find((x) => x.id === viewId);
    if (!v) return;

    const seeBar = h('div.row', { style: 'gap:10px;padding:6px 8px 10px;align-items:center' },
      h('span.small', { style: 'font-weight:700;white-space:nowrap' }, '🔍 شفافیت لایه (See-Through):'),
      h('input', {
        type: 'range', min: '25', max: '100', value: String(seeThrough),
        style: 'max-width:190px',
        oninput: (e) => {
          seeThrough = Number(e.target.value);
          const im = stage.querySelector('.annotation-img');
          if (im) im.style.opacity = String(seeThrough / 100);
          const lbl = stage.querySelector('.see-val');
          if (lbl) lbl.textContent = faNum(seeThrough) + '٪';
        },
      }),
      h('span.chip.see-val', {}, faNum(seeThrough) + '٪'),
      h('span.small.muted', {}, 'کاهش شفافیت، سیستم هدایت و دریچه‌های زیرین را آشکار می‌کند'));
    stage.appendChild(seeBar);

    const box = h('div.photo-stage.annotation-stage', { style: 'position:relative;overflow:hidden' });
    const under = h('div', { style: 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0.95;padding:18px' });
    under.innerHTML = heartSVG({ coronaries: true, conduction: true, valves: true, labels: false, cls: 'atlas' });
    box.appendChild(under);

    const img = h('img.annotation-img', {
      src: v.img,
      alt: v.fa,
      decoding: 'async',
      style: `position:relative;z-index:1;opacity:${seeThrough / 100};transition:opacity 0.15s ease`,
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
        style: `left:${spot.x}%;top:${spot.y}%;z-index:3`,
        title: spot.fa,
        onclick: (e) => {
          e.stopPropagation();
          if (quizMode) {
            if (quizRevealed) return;
            quizRevealed = true;
            if (spot.id === quizSpots[0]?.id) toast('✓ درست! ' + spot.fa, 'ok');
            else {
              toast('✗ این ساختار ' + spot.fa + ' است، هدف: ' + quizSpots[0]?.fa, 'warn');
              shatterAt(e.currentTarget, { volume: 0.4 });
            }
            render();
          } else {
            select(spot.id);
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

  function renderImaging() {
    clear(imagingBox);
    const cur = IMAGING_ATLAS.find((x) => x.id === imgTab) || IMAGING_ATLAS[0];
    imagingBox.append(
      h('div.row', { style: 'gap:4px;flex-wrap:wrap;margin-bottom:10px' },
        IMAGING_ATLAS.map((it) =>
          h('button.btn.sm' + (it.id === cur.id ? '.primary' : '.ghost'), {
            onclick: () => { imgTab = it.id; renderImaging(); },
          }, it.fa))),
      h('div.grid.g2', { style: 'gap:12px;align-items:center' },
        cur.type === 'video'
          ? h('video', {
              src: cur.src, autoplay: true, loop: true, muted: true, playsinline: true, controls: true,
              style: 'width:100%;max-height:250px;border-radius:10px;background:#050b14',
            })
          : h('img', {
              src: cur.src, alt: cur.fa, decoding: 'async',
              style: 'width:100%;max-height:260px;object-fit:contain;border-radius:10px;background:#050b14',
            }),
        h('div.col', { style: 'gap:8px' },
          h('div.row', { style: 'gap:8px;align-items:center' },
            h('span', { style: 'font-weight:800;font-size:15px' }, cur.fa),
            h('span.chip.violet', {}, cur.tag)),
          h('div.small', { style: 'line-height:1.9' }, cur.note)))
    );
  }

  function highlight() {
    for (const el of stage.querySelectorAll('[data-part]')) {
      el.classList.toggle('hl', el.dataset.part === active);
    }
  }

  function renderList() {
    clear(listBox);
    const v = HEART_VIEWS.find((x) => x.id === viewId);
    const spotIds = mode === 'photo' && v ? v.spots.map((s) => s.id) : Object.keys(PARTS);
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
        listBox.appendChild(h('button.path-item', {
          class: active === id ? 'active' : '',
          onclick: () => { if (quizMode) quizMode = false; select(id); },
        },
          h('span.path-body', {}, h('span.path-t', {}, spot?.fa || p.fa), h('span.path-d', {}, spot?.en || p.en || ''))));
      }
    }
  }

  function renderInfo() {
    clear(info);
    const v = HEART_VIEWS.find((x) => x.id === viewId);
    const spot = v ? v.spots.find((x) => x.id === active) : null;
    const p = PARTS[active] || spot;
    if (!p) return;
    const leads = LEAD_MAP[active] || [];
    info.append(
      h('div', { style: 'font-weight:700;font-size:14px;margin-bottom:2px' }, spot?.fa || p.fa),
      h('div.small.muted', { style: 'direction:ltr;text-align:right' }, spot?.en || p.en || ''),
      h('div.small', { style: 'margin:10px 0;line-height:1.9' }, spot?.fn || p.fn || ''),
      leads.length ? h('div.note', { style: 'margin-top:10px' },
        h('div', { style: 'font-weight:700;margin-bottom:4px' }, '⚖️ لیدهای مرتبط ECG:'),
        h('div.row', { style: 'gap:4px;flex-wrap:wrap' },
          leads.map((ld) => h('span.chip.violet', {}, ld)))) : null,
      (p.key || []).length ? h('div.col', { style: 'gap:6px;margin-top:8px' }, (p.key || []).map((k) =>
        h('div.row', { style: 'align-items:flex-start;gap:8px' },
          h('span', { style: 'color:var(--accent);flex:0 0 auto' }, '◆'),
          h('span.small', {}, k)))) : null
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
        h('div', { style: 'font-weight:700;margin-top:6px' }, 'گردش ریوی: RV → دریچه ریوی → شریان ریوی → ریه‌ها → وریدهای ریوی → LA → میترال → LV.'),
        h('div', { style: 'font-weight:700;margin-top:4px' }, 'گردش سیستمیک: LV → دریچه آئورت → آئورت → بافت‌ها → SVC/IVC → RA → تریکوسپید → RV.'))
    );
  }

  function select(id) {
    active = id;
    render();
  }

  render();
  return {};
}
