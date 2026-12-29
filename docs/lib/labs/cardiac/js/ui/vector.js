/* ============================================================================
 * vector.js — frontal-plane "electrical axis" widgets.
 *   • Hexaxial: Baileys' six-axis reference circle with a live dipole vector.
 *   • BodyMap : 2-D torso with the four limb electrodes and V1–V6, draggable.
 *   • HorizontalPlane: نمای افقی (x–z) با حلقهٔ QRS و الکترودهای V1–V6.
 * Everything is plain SVG so it scales crisply and stays interactive.
 * ==========================================================================*/

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  for (const c of kids.flat()) if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return n;
};

export const LIMB_AXES = [
  { id: 'I', angle: 0, label: 'I', sign: 1 },
  { id: 'II', angle: 60, label: 'II', sign: 1 },
  { id: 'III', angle: 120, label: 'III', sign: 1 },
  { id: 'aVR', angle: -150, label: 'aVR', sign: -1 },
  { id: 'aVL', angle: -30, label: 'aVL', sign: -1 },
  { id: 'aVF', angle: 90, label: 'aVF', sign: 1 },
];

const polar = (deg, r) => [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r];

/* ------------------------------------------------------------- hexaxial --- */
export function hexaxial(opts = {}) {
  const size = opts.size || 320;
  const R = 82;
  const svg = el('svg', {
    class: 'hexaxial', viewBox: '-110 -110 220 220', width: size, height: size,
    style: 'overflow:visible;max-width:100%;height:auto',
  });

  const defs = el('defs', {},
    el('marker', { id: 'arrowHead', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' },
      el('path', { d: 'M0 0 L10 5 L0 10 z', fill: '#2fe0c2' })),
    el('marker', { id: 'arrowHeadAmber', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' },
      el('path', { d: 'M0 0 L10 5 L0 10 z', fill: '#ffb347' })),
    el('radialGradient', { id: 'hxCore', cx: '50%', cy: '50%', r: '50%' },
      el('stop', { offset: '0', 'stop-color': '#2fe0c2', 'stop-opacity': '.35' }),
      el('stop', { offset: '1', 'stop-color': '#2fe0c2', 'stop-opacity': '0' })));
  svg.appendChild(defs);

  // normal-axis sector (−30° … +90°)
  const a0 = polar(-30, R), a1 = polar(90, R);
  svg.appendChild(el('path', {
    d: `M0 0 L${a0[0]} ${a0[1]} A${R} ${R} 0 0 1 ${a1[0]} ${a1[1]} Z`,
    fill: 'rgba(47,224,194,.07)', stroke: 'none',
  }));

  svg.appendChild(el('circle', { cx: 0, cy: 0, r: R, fill: 'url(#hxCore)', 'fill-opacity': '.25', stroke: '#27405b', 'stroke-width': '1' }));
  svg.appendChild(el('circle', { cx: 0, cy: 0, r: R * 0.55, fill: 'none', stroke: 'rgba(255,255,255,.07)', 'stroke-dasharray': '2 4' }));

  // degrees
  for (let d = 0; d < 360; d += 30) {
    const p = polar(d, R), q = polar(d, R + (d % 90 === 0 ? 6 : 3));
    svg.appendChild(el('line', { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: 'rgba(255,255,255,.18)', 'stroke-width': d % 90 === 0 ? 1.2 : .7 }));
  }

  // the six axes
  for (const ax of LIMB_AXES) {
    const [x, y] = polar(ax.angle, R);
    const col = ax.id === 'I' ? '#4aa8ff' : ax.id === 'aVF' ? '#ffb347' : 'rgba(194,212,232,.42)';
    svg.appendChild(el('line', { x1: -x, y1: -y, x2: x, y2: y, stroke: col, 'stroke-width': ax.id.length === 1 ? 1.5 : 1, 'stroke-dasharray': ax.id.length === 1 ? 'none' : '5 4' }));
    const [lx, ly] = polar(ax.angle, R + 17);
    const t = el('text', {
      x: lx, y: ly + 4, 'text-anchor': 'middle', 'font-size': '11.5', 'font-weight': '600',
      fill: ax.id === 'I' ? '#8ec8ff' : ax.id === 'aVF' ? '#ffcf8a' : 'rgba(194,212,232,.75)',
      'font-family': 'ui-monospace, monospace',
    }, ax.label);
    svg.appendChild(t);
    // polarity dot at the exploring end
    if (ax.sign > 0) {
      const [dx, dy] = polar(ax.angle, R - 7);
      svg.appendChild(el('circle', { cx: dx, cy: dy, r: 2.2, fill: col, opacity: '.8' }));
    }
  }

  // live vector + mean-axis pointer
  const vecLine = el('line', { x1: 0, y1: 0, x2: 0, y2: 0, stroke: '#2fe0c2', 'stroke-width': '2.6', 'marker-end': 'url(#arrowHead)', opacity: '.95' });
  const projX = el('line', { x1: 0, y1: 0, x2: 0, y2: 0, stroke: '#4aa8ff', 'stroke-width': '1.4', 'stroke-dasharray': '3 3', opacity: '.85' });
  const projY = el('line', { x1: 0, y1: 0, x2: 0, y2: 0, stroke: '#ffb347', 'stroke-width': '1.4', 'stroke-dasharray': '3 3', opacity: '.85' });
  const meanLine = el('line', { x1: 0, y1: 0, x2: 0, y2: 0, stroke: '#ffb347', 'stroke-width': '1.6', 'marker-end': 'url(#arrowHeadAmber)', opacity: '.9' });
  const tip = el('circle', { cx: 0, cy: 0, r: 3.2, fill: '#e9f2ff' });
  svg.append(projX, projY, meanLine, vecLine, tip);

  const angleTxt = el('text', {
    x: 0, y: -R - 26, 'text-anchor': 'middle', 'font-size': '12', 'font-weight': '700',
    fill: '#2fe0c2', 'font-family': 'ui-monospace, monospace',
  }, '—');
  svg.appendChild(angleTxt);

  const api = {
    svg,
    update({ vec = null, mean = null, showProj = true } = {}) {
      if (vec) {
        const mag = Math.hypot(vec[0], vec[1]);
        const r = Math.min(1, mag) * R;
        const [x, y] = polar((Math.atan2(vec[1], vec[0]) * 180) / Math.PI, r);
        vecLine.setAttribute('x2', x); vecLine.setAttribute('y2', y);
        tip.setAttribute('cx', x); tip.setAttribute('cy', y);
        projX.setAttribute('x2', x); projX.setAttribute('y2', 0);
        projY.setAttribute('x2', 0); projY.setAttribute('y2', y);
        projX.style.opacity = showProj ? 1 : 0;
        projY.style.opacity = showProj ? 1 : 0;
        angleTxt.textContent = `${Math.round((Math.atan2(vec[1], vec[0]) * 180) / Math.PI)}°`;
      }
      if (mean) {
        const [x, y] = polar(mean.angle || 0, Math.min(1, Math.abs(mean.mag ?? 0.8)) * R);
        meanLine.setAttribute('x2', x); meanLine.setAttribute('y2', y);
      }
    },
  };
  return api;
}

/* --------------------------------------------------- horizontal plane --- */
/**
 * نمای افقی (ترانسورس) بردار قلب — دید از بالای سر بیمار.
 * محور افقی صفحه = x (چپ بیمار → راست تصویر)، محور عمودی = −z (قدام → بالا).
 * حلقهٔ QRS همان چیزی است که لیدهای V1–V6 آن را از زوایای مختلف می‌بینند.
 */
export function horizontalPlane(opts = {}) {
  const size = opts.size || 300;
  const R = 84;
  const K = 5.2;               // px per cm (thorax ~۳۲×۲۶ cm)
  const svg = el('svg', {
    class: 'hplane', viewBox: '-110 -110 220 220', width: size, height: size,
    style: 'overflow:visible;max-width:100%;height:auto',
  });

  svg.appendChild(el('defs', {},
    el('marker', { id: 'hpHead', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' },
      el('path', { d: 'M0 0 L10 5 L0 10 z', fill: '#e9f2ff' })),
    el('radialGradient', { id: 'hpCore', cx: '50%', cy: '50%', r: '50%' },
      el('stop', { offset: '0', 'stop-color': '#4aa8ff', 'stop-opacity': '.22' }),
      el('stop', { offset: '1', 'stop-color': '#4aa8ff', 'stop-opacity': '0' }))));

  /* قفسهٔ سینه از بالا: بیضی با قطر طولی (چپ-راست) و عرضی (قدام-خلف) */
  const rx = 15.4 * K * 0.95, ry = 13.4 * K * 0.98;
  svg.appendChild(el('ellipse', { cx: 0, cy: 0, rx, ry, fill: 'url(#hpCore)', stroke: '#27405b', 'stroke-width': '1.2' }));
  svg.appendChild(el('ellipse', { cx: 0, cy: 0, rx: rx * 0.62, ry: ry * 0.62, fill: 'none', stroke: 'rgba(255,255,255,.06)', 'stroke-dasharray': '2 4' }));
  /* جناغ (قدام) و ستون فقرات (خلف) */
  svg.appendChild(el('line', { x1: 0, y1: -ry * 0.96, x2: 0, y2: -ry * 0.5, stroke: 'rgba(194,212,232,.5)', 'stroke-width': '2' }));
  svg.appendChild(el('line', { x1: 0, y1: ry * 0.55, x2: 0, y2: ry * 0.95, stroke: 'rgba(194,212,232,.32)', 'stroke-width': '3', 'stroke-dasharray': '3 3' }));
  /* برچسب جهت‌ها */
  svg.appendChild(el('text', { x: -rx * 0.58, y: -ry * 0.52, 'text-anchor': 'middle', 'font-size': '10', fill: 'rgba(194,212,232,.55)', 'font-family': 'Tahoma, sans-serif' }, 'قدام'));
  svg.appendChild(el('text', { x: rx * 0.5, y: ry + 14, 'text-anchor': 'middle', 'font-size': '10', fill: 'rgba(194,212,232,.45)', 'font-family': 'Tahoma, sans-serif' }, 'خلف'));
  svg.appendChild(el('text', { x: rx + 6, y: 4, 'text-anchor': 'start', 'font-size': '10', fill: 'rgba(194,212,232,.6)', 'font-family': 'Tahoma, sans-serif' }, 'چپ'));
  svg.appendChild(el('text', { x: -rx - 6, y: 4, 'text-anchor': 'end', 'font-size': '10', fill: 'rgba(194,212,232,.6)', 'font-family': 'Tahoma, sans-serif' }, 'راست'));

  /* الکترودهای پره‌کوردیال روی همان صفحه (x, z) */
  const spotG = el('g', {});
  svg.appendChild(spotG);
  const spots = {};
  for (let i = 1; i <= 6; i++) {
    const g = el('g', {});
    const dot = el('circle', { cx: 0, cy: 0, r: 3.4, fill: '#4aa8ff', opacity: '.85' });
    const side = i <= 2 ? -1 : 1;
    const lbl = el('text', {
      x: side * 7, y: -6 + (i === 3 ? -3 : 0), 'text-anchor': side < 0 ? 'end' : 'start',
      'font-size': '9.5', fill: '#8ec8ff', 'font-family': 'ui-monospace, monospace',
    }, 'V' + i);
    g.append(dot, lbl);
    spotG.appendChild(g);
    spots['V' + i] = g;
  }

  /* حلقهٔ بردار: مسیر کل ضربان + حلقهٔ پررنگ QRS + سر متحرک */
  const wholePath = el('path', { fill: 'none', stroke: 'rgba(233,242,255,.16)', 'stroke-width': '1.2' });
  const qrsPath = el('path', { fill: 'none', stroke: '#2fe0c2', 'stroke-width': '2.2', 'stroke-linejoin': 'round', opacity: '.95' });
  const tPath = el('path', { fill: 'none', stroke: '#ffb347', 'stroke-width': '1.6', opacity: '.8' });
  const vecLine = el('line', { x1: 0, y1: 0, x2: 0, y2: 0, stroke: '#e9f2ff', 'stroke-width': '1.8', 'marker-end': 'url(#hpHead)', opacity: '.9' });
  svg.append(wholePath, tPath, qrsPath, vecLine);

  const info = el('text', { x: -rx, y: ry + 26, 'text-anchor': 'start', 'font-size': '11', 'font-weight': '700', fill: '#2fe0c2', 'font-family': 'ui-monospace, monospace', style: 'direction:ltr;unicode-bidi:isolate' }, '—');
  svg.appendChild(info);

  const api = {
    svg,
    /** electrodes: {V1:{pos:[x,y,z]}} — قالب پیش‌فرض کافی است */
    setElectrodes(electrodes) {
      for (const id of Object.keys(spots)) {
        const e = electrodes && electrodes[id];
        if (!e) { spots[id].style.display = 'none'; continue; }
        spots[id].style.display = '';
        spots[id].setAttribute('transform', `translate(${e.pos[0] * K} ${e.pos[2] * K})`);
      }
    },
    /**
     * dipoles: {x,y,z} آرایه‌های هم‌زمان · fs نمونه‌برداری · beat: {pOnset,qrsOnset,qrsEnd,tEnd}
     * بازهٔ نمایش بر حسب میلی‌ثانیه (نسبت به شروع نوار).
     */
    update({ dipoles, fs = 500, beat, t0 = null, t1 = null, scale = null }) {
      if (!dipoles || !beat) return;
      const ms = (i) => (i / fs) * 1000;
      const i0 = Math.max(0, Math.round(((t0 ?? beat.pOnset ?? beat.qrsOnset - 120) / 1000) * fs));
      const i1 = Math.min(dipoles.x.length - 1, Math.round(((t1 ?? beat.tEnd ?? beat.qrsEnd + 320) / 1000) * fs));
      let maxMag = 0;
      for (let i = i0; i <= i1; i++) maxMag = Math.max(maxMag, Math.hypot(dipoles.x[i], dipoles.z[i]));
      const k = scale ?? (maxMag > 1e-6 ? (R * 0.82) / maxMag : 1);
      const pt = (i) => [dipoles.x[i] * k, dipoles.z[i] * k];
      const seg = (a, b) => {
        const pts = [];
        for (let i = a; i <= b; i++) { const [X, Y] = pt(i); pts.push(`${i === a ? 'M' : 'L'}${X.toFixed(1)} ${Y.toFixed(1)}`); }
        return pts.join(' ');
      };
      const iq0 = Math.round(((beat.qrsOnset ?? beat.qrsEnd - 90) / 1000) * fs);
      const iq1 = Math.round(((beat.qrsEnd ?? beat.qrsOnset + 90) / 1000) * fs);
      const it0 = Math.round(((beat.tOnset ?? beat.qrsEnd + 120) / 1000) * fs);
      const it1 = Math.round(((beat.tEnd ?? beat.qrsEnd + 320) / 1000) * fs);
      wholePath.setAttribute('d', seg(i0, i1));
      qrsPath.setAttribute('d', seg(Math.max(i0, iq0), Math.min(i1, iq1)));
      tPath.setAttribute('d', seg(Math.max(i0, it0), Math.min(i1, it1)));
      /* بردار پایان QRS (محور افقی) */
      const iPeak = Math.min(i1, iq1);
      const [px, py] = pt(iPeak);
      vecLine.setAttribute('x2', px); vecLine.setAttribute('y2', py);
      const ang = (Math.atan2(-py, px) * 180) / Math.PI;
      info.textContent = `${Math.round(ang)}°`;
      void ms;
    },
  };
  return api;
}

/* ------------------------------------------------------------- body map --- */
/** Anatomical torso with the 4 limb electrodes and the 6 precordial ones. */
export function bodyMap(opts = {}) {
  const size = opts.size || 300;
  const svg = el('svg', { class: 'bodymap', viewBox: '0 0 300 300', width: size, height: size, style: 'max-width:100%;height:auto' });

  // torso silhouette (shoulders → waist), viewed from the front
  svg.appendChild(el('path', {
    d: 'M62 58 C74 40 96 30 122 28 L178 28 C204 30 226 40 238 58 L246 120 C248 150 244 190 240 226 C238 250 232 266 226 276 L74 276 C68 266 62 250 60 226 C56 190 52 150 54 120 Z',
    fill: 'rgba(18,30,44,.75)', stroke: 'rgba(74,168,255,.28)', 'stroke-width': '1.2',
  }));
  // sternum + rib hints
  svg.appendChild(el('path', { d: 'M150 46 L150 210', stroke: 'rgba(255,255,255,.08)', 'stroke-width': '3', 'stroke-linecap': 'round' }));
  for (let i = 0; i < 6; i++) {
    const y = 70 + i * 26;
    svg.appendChild(el('path', {
      d: `M150 ${y} C132 ${y + 8} 112 ${y + 14} 96 ${y + 12} M150 ${y} C168 ${y + 8} 188 ${y + 14} 204 ${y + 12}`,
      stroke: 'rgba(255,255,255,.06)', 'stroke-width': '2.4', fill: 'none', 'stroke-linecap': 'round',
    }));
  }
  // heart outline in the correct position (left of midline, behind the sternum)
  svg.appendChild(el('path', {
    d: 'M152 108 C168 96 190 104 194 126 C198 150 182 176 160 188 C142 196 128 186 126 168 C124 146 136 118 152 108 Z',
    fill: 'rgba(255,93,108,.14)', stroke: 'rgba(255,93,108,.45)', 'stroke-width': '1.1',
  }));

  const groups = { limb: '#ffb347', chest: '#4aa8ff' };
  const nodes = [];
  for (const [id, e] of Object.entries(opts.electrodes || {})) {
    const isChest = id.startsWith('V');
    const g = el('g', { class: 'elec', 'data-id': id, style: 'cursor:grab' });
    g.appendChild(el('circle', { cx: e.sx ?? 0, cy: e.sy ?? 0, r: 9, fill: groups[isChest ? 'chest' : 'limb'], 'fill-opacity': '.18', stroke: groups[isChest ? 'chest' : 'limb'], 'stroke-width': '1.6' }));
    g.appendChild(el('circle', { cx: e.sx ?? 0, cy: e.sy ?? 0, r: 3.4, fill: groups[isChest ? 'chest' : 'limb'] }));
    const t = el('text', { x: e.sx ?? 0, y: (e.sy ?? 0) - 14, 'text-anchor': 'middle', 'font-size': '9.5', fill: '#c2d4e8', 'font-family': 'ui-monospace, monospace', style: 'pointer-events:none' }, id);
    g.appendChild(t);
    nodes.push({ id, g, t });
    svg.appendChild(g);
  }

  const api = {
    svg,
    /** Move a node's screen position (called after a drag). */
    move(id, x, y) {
      const n = nodes.find((k) => k.id === id);
      if (!n) return;
      n.g.querySelectorAll('circle').forEach((c) => { c.setAttribute('cx', x); c.setAttribute('cy', y); });
      n.t.setAttribute('x', x); n.t.setAttribute('y', y - 14);
    },
    /** Hide an electrode node (used for the optional posterior/right leads). */
    hide(id) {
      const n = nodes.find((k) => k.id === id);
      if (n) n.g.style.display = 'none';
    },
    /** Show it again. */
    show(id, x, y) {
      const n = nodes.find((k) => k.id === id);
      if (!n) return;
      n.g.style.display = '';
      if (x != null) api.move(id, x, y);
    },
    /** Enable dragging; onMove(id, x, y) in svg coordinates. */
    draggable(onMove) {
      let drag = null;
      const toSvg = (evt) => {
        const r = svg.getBoundingClientRect();
        return [((evt.clientX - r.left) / r.width) * 300, ((evt.clientY - r.top) / r.height) * 300];
      };
      svg.addEventListener('pointerdown', (evt) => {
        const g = evt.target.closest('.elec');
        if (!g) return;
        drag = g.dataset.id;
        svg.setPointerCapture(evt.pointerId);
      });
      svg.addEventListener('pointermove', (evt) => {
        if (!drag) return;
        const [x, y] = toSvg(evt);
        api.move(drag, x, y);
        onMove?.(drag, x, y);
      });
      svg.addEventListener('pointerup', () => { drag = null; });
      svg.addEventListener('pointercancel', () => { drag = null; });
    },
  };
  return api;
}
