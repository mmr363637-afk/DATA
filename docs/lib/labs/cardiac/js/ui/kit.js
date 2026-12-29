/* ============================================================================
 * kit.js — tiny UI toolkit (no framework, no build step).
 * ==========================================================================*/

/** Create an element: h('div.cls#id', {props}, children) */
export function h(sel, props = {}, ...children) {
  const m = sel.match(/^([a-z0-9-]+)?(#[^.]+)?((?:\.[^.#]+)*)$/i) || [];
  const tag = m[1] || 'div';
  const el = document.createElement(tag);
  if (m[2]) el.id = m[2].slice(1);
  if (m[3]) el.className = m[3].split('.').filter(Boolean).join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'class') el.className += ' ' + v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && k !== 'list') { try { el[k] = v; } catch { el.setAttribute(k, v); } }
    else el.setAttribute(k, v);
  }
  for (const c of children.flat(4)) {
    if (c == null || c === false) continue;
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return el;
}

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

/* ------------------------------------------------------------------ icons */
const ICONS = {
  heart: '<path d="M12 20s-7-4.6-7-9.4A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7 3.6C19 15.4 12 20 12 20Z"/>',
  activity: '<path d="M2 12h4l2.5-7 3.5 14 3-9 2 2h5"/>',
  zap: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22V4.5Z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  steth: '<path d="M6 3v6a4 4 0 0 0 8 0V3"/><path d="M10 13v3a4 4 0 0 0 8 0v-2"/><circle cx="18" cy="9" r="2"/>',
  chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-5M12 16V7M16 16v-9M20 16v-3"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
  award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5 7 22l5-3 5 3-1.5-8.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.3c-.7.4-1.1 1-1.1 1.8v.4"/><path d="M12 17h.01"/>',
  play: '<path d="M7 4.5 19 12 7 19.5Z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  check: '<path d="m4 12.5 5 5L20 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6h.01"/>',
  sliders: '<path d="M4 8h10M18 8h2M4 16h4M12 16h8"/><circle cx="16" cy="8" r="2"/><circle cx="10" cy="16" r="2"/>',
  eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/>',
  drop: '<path d="M12 3s6 6.4 6 10.2A6 6 0 0 1 6 13.2C6 9.4 12 3 12 3Z"/>',
  lungs: '<path d="M12 3v8"/><path d="M9 9c-3 1-4.5 4-4.5 7.5 0 2 1 3 2.6 3 1.7 0 2.9-1.2 2.9-3V9Z"/><path d="M15 9c3 1 4.5 4 4.5 7.5 0 2-1 3-2.6 3-1.7 0-2.9-1.2-2.9-3V9Z"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5.5-5.5 2 2-5.5 5.5-2Z"/>',
  ruler: '<path d="m4 15 11-11 5 5L9 20Z"/><path d="M8 11l2 2M11 8l2 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};

export function icon(name, size = 18, cls = '') {
  const p = ICONS[name] || ICONS.info;
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
}
export const iconEl = (n, s, c) => { const d = h('span'); d.innerHTML = icon(n, s, c); return d.firstChild; };

/* ------------------------------------------------------------------ widgets */
export function panel(title, sub, ...body) {
  return h('section.panel', {},
    h('header.panel-head', {}, h('h2', {}, title), sub ? h('span.sub', {}, sub) : null, h('div.spacer')),
    h('div.panel-body', {}, ...body));
}

export function slider({ label, min, max, step = 1, value, unit = '', onInput, format }) {
  const val = h('span.val');
  const inp = h('input', { type: 'range', min, max, step, value });
  const paint = () => {
    const pct = ((inp.value - min) / (max - min)) * 100;
    inp.style.setProperty('--pct', pct + '%');
    val.textContent = (format ? format(+inp.value) : inp.value) + (unit ? ' ' + unit : '');
  };
  let pendingVal = null, rafPending = 0;
  inp.addEventListener('input', () => {
    paint();
    pendingVal = +inp.value;
    if (rafPending) return;
    rafPending = requestAnimationFrame(() => {
      rafPending = 0;
      const v = pendingVal; pendingVal = null;
      if (v != null) onInput?.(v);
    });
  });
  paint();
  const el = h('label.field', {}, h('div.lbl', {}, h('span', {}, label), val), inp);
  el.setValue = (v) => { inp.value = v; paint(); };
  el.setMax = (m) => { inp.max = m; paint(); };
  return el;
}

export function segmented(options, value, onChange, cls = '') {
  const el = h('div.seg ' + cls);
  const btns = options.map((o) => {
    const b = h('button', { type: 'button', title: o.title || '' }, o.label);
    b.dataset.v = o.value;
    b.onclick = () => { [...el.children].forEach((c) => c.classList.remove('on')); b.classList.add('on'); onChange?.(o.value); };
    if (o.value === value) b.classList.add('on');
    return b;
  });
  el.append(...btns);
  el.setValue = (v) => { [...el.children].forEach((c) => c.classList.toggle('on', c.dataset.v === v)); };
  return el;
}

export function stat(k, v, cls = '') {
  return h('div.stat', {}, h('div.k', {}, k), h('div.v ' + cls, {}, v));
}

let toastTimer;
export function toast(msg, ms = 2200) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = h('div.toast', {}, msg);
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), ms);
}

export function modal(...content) {
  let esc;
  const close = () => { back.remove(); document.removeEventListener('keydown', esc); };
  const back = h('div.modal-back', { onclick: (e) => { if (e.target === back) close(); } },
    h('div.modal', {}, h('div.panel-body', {}, ...content,
      h('div.row', { style: { justifyContent: 'flex-end', marginTop: '14px' } },
        h('button.btn.ghost', { onclick: () => close() }, 'بستن')))));
  esc = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc);
  document.body.appendChild(back);
  return back;
}

/* ------------------------------------------------------------------ storage */
export const store = {
  key: 'heartecg.v1',
  read() { try { return JSON.parse(localStorage.getItem(this.key)) || {}; } catch { return {}; } },
  write(o) { try { localStorage.setItem(this.key, JSON.stringify(o)); } catch { /* private mode */ } },
  get(k, dflt = null) { const s = this.read(); return k in s ? s[k] : dflt; },
  set(k, v) { const s = this.read(); s[k] = v; this.write(s); },
  mark(topic) { const s = this.read(); s.seen = s.seen || {}; s.seen[topic] = Date.now(); this.write(s); },
  seen(topic) { return !!(this.read().seen || {})[topic]; },
  patch(k, obj) { this.set(k, { ...(this.get(k) || {}), ...obj }); },
};

/* ------------------------------------------------------------------ utils */
export const faNum = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const fmt = (n, d = 0) => (Number.isFinite(n) ? n.toFixed(d) : '—');
export function download(name, text, mime = 'text/plain') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime })), download: name });
  a.click();
}
