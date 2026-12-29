/* ============================================================================
 * ui/glass.js — افکت «شکستن شیشه» برای پاسخ نادرست.
 *
 * یک بوم تمام‌صفحه روی همه‌چیز، ترک‌های شعاعی از نقطهٔ کلیک و چند ده خرده‌شیشه
 * که با سرعت شعاعی + چرخش + گرانش پرواز می‌کنند و محو می‌شوند. صدا هم با
 * WebAudio سنتز می‌شود (بدون فایل صوتی).
 *
 * همه‌چیز موقتی است: بوم پس از پایان انیمیشن حذف می‌شود و هیچ ردی در DOM
 * نمی‌ماند. با prefers-reduced-motion فقط یک فلاش کوتاه نشان داده می‌شود.
 * ==========================================================================*/

let audioCtx = null;

const reducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/* --------------------------------------------------------------- صدای شکستن */
function crackSound(volume = 0.5) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const ctx = audioCtx;
    if (ctx.state === 'suspended') ctx.resume();
    const t0 = ctx.currentTime;

    /* ۱) نویز کوتاه با فیلتر بالاگذر = «ترق» شیشه */
    const len = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 3.2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const bp = ctx.createBiquadFilter();
    bp.type = 'peaking';
    bp.frequency.value = 3200;
    bp.gain.value = 8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume * 0.55, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    src.connect(hp).connect(bp).connect(g).connect(ctx.destination);
    src.start(t0);

    /* ۲) دو «تیز» کوتاه فلزی برای حس خرده‌شیشه */
    [1760, 2640, 3520].forEach((f, i) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t0 + i * 0.012);
      o.frequency.exponentialRampToValueAtTime(f * 0.55, t0 + 0.16 + i * 0.012);
      og.gain.setValueAtTime(0.0001, t0 + i * 0.012);
      og.gain.exponentialRampToValueAtTime(volume * (0.10 - i * 0.022), t0 + i * 0.012 + 0.006);
      og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26 + i * 0.012);
      o.connect(og).connect(ctx.destination);
      o.start(t0 + i * 0.012);
      o.stop(t0 + 0.34 + i * 0.012);
    });
  } catch { /* صدا اختیاری است */ }
}

/* ------------------------------------------------------------ هندسهٔ ترک‌ها */
function shards(cx, cy, W, H, rings, spokes) {
  const R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * 1.05;
  const radii = [];
  for (let i = 0; i < rings; i++) {
    const f = (i + 1) / rings;
    radii.push(R * Math.pow(f, 1.35) * (0.9 + Math.random() * 0.22));
  }
  const angles = [];
  for (let i = 0; i < spokes; i++) {
    angles.push((i / spokes) * Math.PI * 2 + (Math.random() - 0.5) * (Math.PI / spokes) * 0.7);
  }
  const out = [];
  for (let s = 0; s < spokes; s++) {
    const a0 = angles[s];
    const a1 = angles[(s + 1) % spokes] + (s === spokes - 1 ? Math.PI * 2 : 0);
    let rIn = 6 + Math.random() * 10;
    for (let r = 0; r < rings; r++) {
      const rOut = radii[r];
      const jitter = (Math.random() - 0.5) * rOut * 0.18;
      const pts = [
        [cx + Math.cos(a0) * rIn, cy + Math.sin(a0) * rIn],
        [cx + Math.cos(a0 + 0.04) * (rOut + jitter), cy + Math.sin(a0 + 0.04) * (rOut + jitter)],
        [cx + Math.cos(a1) * (rOut + jitter * 0.6), cy + Math.sin(a1) * (rOut + jitter * 0.6)],
        [cx + Math.cos(a1 - 0.03) * rIn, cy + Math.sin(a1 - 0.03) * rIn],
      ];
      const mx = pts.reduce((a, p) => a + p[0], 0) / 4;
      const my = pts.reduce((a, p) => a + p[1], 0) / 4;
      const ang = Math.atan2(my - cy, mx - cx);
      const dist = Math.hypot(mx - cx, my - cy);
      const speed = 0.55 + Math.random() * 0.9 + (dist / R) * 1.6;
      out.push({
        pts, mx, my,
        vx: Math.cos(ang) * speed * (2.6 + Math.random() * 2.4),
        vy: Math.sin(ang) * speed * (2.6 + Math.random() * 2.4) - 1.4,
        rot: 0,
        vr: (Math.random() - 0.5) * 0.28,
        size: Math.hypot(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1]),
        delay: (r / rings) * 0.06,
        hue: Math.random() < 0.25 ? 'rgba(180,225,255,' : 'rgba(235,248,255,',
      });
      rIn = rOut * (0.92 + Math.random() * 0.06);
    }
  }
  return out;
}

function flash(cx, cy) {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
  document.body.appendChild(cv);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  g.beginPath();
  g.arc(cx, cy, 220, 0, Math.PI * 2);
  const grd = g.createRadialGradient(cx, cy, 0, cx, cy, 220);
  grd.addColorStop(0, 'rgba(255,120,130,.45)');
  grd.addColorStop(1, 'rgba(255,120,130,0)');
  g.fillStyle = grd; g.fill();
  setTimeout(() => cv.remove(), 220);
}

/* ------------------------------------------------------------------- عمومی */
/** شکستن شیشه. x/y نقطهٔ برخورد (اختیاری؛ پیش‌فرض وسط صفحه). */
export function shatter(x, y, opts = {}) {
  const cx = Number.isFinite(x) ? x : innerWidth / 2;
  const cy = Number.isFinite(y) ? y : innerHeight / 2;

  if (!opts.silent) crackSound(opts.volume ?? 0.5);
  if (reducedMotion()) { flash(cx, cy); return; }

  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
  document.body.appendChild(cv);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = innerWidth;
  const H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);

  const parts = shards(cx, cy, W, H, 5, 16);
  const t0 = performance.now();
  const DUR = 1250;
  let raf = 0;

  const draw = (now) => {
    const t = (now - t0) / 1000;
    const life = Math.min(1, (now - t0) / DUR);
    g.clearRect(0, 0, W, H);

    /* درخشش اولیه در نقطهٔ برخورد */
    if (life < 0.6) {
      const a = (1 - life / 0.6) * 0.85;
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, 90 + life * 340);
      grd.addColorStop(0, `rgba(255,255,255,${a * 0.75})`);
      grd.addColorStop(0.45, `rgba(190,230,255,${a * 0.22})`);
      grd.addColorStop(1, 'rgba(190,230,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);
    }

    for (const p of parts) {
      const lt = t - p.delay;
      if (lt < 0) continue;
      const alpha = Math.max(0, 1 - life * 1.05);
      if (alpha <= 0.01) continue;
      const px = p.mx + p.vx * lt * 42;
      const py = p.my + p.vy * lt * 42 + 0.5 * 1500 * lt * lt;
      const rot = p.vr * lt * 5;

      g.save();
      g.translate(px, py);
      g.rotate(rot);
      g.beginPath();
      p.pts.forEach(([sx, sy], i) => {
        const rx = sx - p.mx;
        const ry = sy - p.my;
        i ? g.lineTo(rx, ry) : g.moveTo(rx, ry);
      });
      g.closePath();
      g.fillStyle = p.hue + (alpha * 0.24).toFixed(3) + ')';
      g.fill();
      g.strokeStyle = p.hue + (alpha * 0.9).toFixed(3) + ')';
      g.lineWidth = 1.1;
      g.stroke();
      /* رگهٔ نور روی شیشه */
      g.beginPath();
      g.moveTo(p.pts[0][0] - p.mx, p.pts[0][1] - p.my);
      g.lineTo(p.pts[2][0] - p.mx, p.pts[2][1] - p.my);
      g.strokeStyle = `rgba(255,255,255,${(alpha * 0.5).toFixed(3)})`;
      g.lineWidth = 0.7;
      g.stroke();
      g.restore();
    }

    if (now - t0 < DUR) raf = requestAnimationFrame(draw);
    else { cancelAnimationFrame(raf); cv.remove(); }
  };

  raf = requestAnimationFrame(draw);
  /* شبکهٔ ایمنی: اگر tab در پس‌زمینه رفت، انیمیشن معلق می‌شود */
  setTimeout(() => { cancelAnimationFrame(raf); cv.remove(); }, DUR + 1500);
}

/** شکستن شیشه از مرکز یک عنصر (مثلاً دکمهٔ گزینهٔ نادرست). */
export function shatterAt(el, opts) {
  if (!el || !el.getBoundingClientRect) return shatter(undefined, undefined, opts);
  const r = el.getBoundingClientRect();
  shatter(r.left + r.width / 2, r.top + r.height / 2, opts);
}

/** صدای شیشه بدون افکت بصری (برای پیش‌نمایش در بخش «درباره»). */
export function crackOnly(volume = 0.5) { crackSound(volume); }
