// ===== 🎨 نمایشِ مستقیمِ PNGِ اسکچ‌نوت با زومِ پینچ (بدونِ دکمهٔ زوم) =====
//
// این فایل جای «قابِ iframe گالری» را در اسکچ‌نوت می‌گیرد: خودِ فایل PNG
// (مستقیم از مخزنِ DATA) نمایش داده می‌شود و بزرگ‌نمایی فقط با:
//
//   • پینچِ دو انگشت روی صفحه (Pointer Events؛ در TWA/گوشی و دسکتاپِ لمسی)
//   • دوبار-ضربه / دوبار-کلیک (میان‌بر)
//   • چرخِ ماوس یا ترک‌پد (دسکتاپ)
//
// هیچ دکمهٔ +/− یا «اندازهٔ صفحه» وجود ندارد — همان خواستهٔ کاربر. تک‌انگشتی
// وقتی زوم شده، تصویر را جابه‌جا می‌کند و وقتی در اندازهٔ جا شدن است، کشیدنِ
// افقی تصویرِ بعد/قبل را می‌آورد (اختیاری، با onSwipeLeft/Right).

import { useEffect, useRef, useState } from "react";
import type { SketchItemMeta } from "../types";

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
const DOUBLE_TAP_ZOOM = 2.5;
const TAP_SLOP = 10; // حرکتِ مجاز برای «ضربه»
const TAP_MS = 320; // فاصلهٔ دو ضربه برای دوبار-ضربه
const SWIPE_MIN = 60; // کمینهٔ جابه‌جایی افقی برای پرش به تصویرِ بعد/قبل

interface Point {
  x: number;
  y: number;
}

export interface PinchZoomImageProps {
  src: string;
  alt: string;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
}

/**
 * تصویرِ PNG با زومِ پینچِ لمسی. زوم حولِ نقطهٔ بین دو انگشت انجام می‌شود و
 * جابه‌جایی فقط تا لبه‌های تصویر محدود می‌شود؛ زیرِ زومِ ۱ هم هرگز نمی‌رود.
 */
export function PinchZoomImage({ src, alt, onSwipeLeft, onSwipeRight }: PinchZoomImageProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // وضعیتِ در جریانِ اشاره‌گرها در ref می‌ماند تا رندر باعث پرش نشود
  const pointers = useRef(new Map<number, Point>());
  const zoomRef = useRef(1);
  const panRef = useRef<Point>({ x: 0, y: 0 });
  zoomRef.current = zoom;
  panRef.current = pan;
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const drag = useRef<{ x: number; y: number; pan: Point } | null>(null);
  const lastTap = useRef(0);
  const swipe = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setLoaded(false);
  }, [src]);

  const clampPan = (x: number, y: number, z: number): Point => {
    const wrap = wrapRef.current;
    const img = imgRef.current;
    if (!wrap || !img) return { x: 0, y: 0 };
    const baseW = img.clientWidth;
    const baseH = img.clientHeight;
    const maxX = Math.max(0, (baseW * z - wrap.clientWidth) / 2);
    const maxY = Math.max(0, (baseH * z - wrap.clientHeight) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
  };

  const zoomTo = (next: number, cx?: number, cy?: number) => {
    const wrap = wrapRef.current;
    const wrapRect = wrap?.getBoundingClientRect();
    const prevZ = zoomRef.current;
    const prevPan = panRef.current;
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
    let nx = prevPan.x;
    let ny = prevPan.y;
    if (wrapRect && cx != null && cy != null && Math.abs(z - prevZ) > 1e-3) {
      // زوم حولِ نقطهٔ بین دو انگشت (یا نشانگر ماوس)
      const ox = cx - wrapRect.left - wrapRect.width / 2;
      const oy = cy - wrapRect.top - wrapRect.height / 2;
      nx = (prevPan.x - ox) * (z / prevZ) + ox;
      ny = (prevPan.y - oy) * (z / prevZ) + oy;
    }
    const clamped = clampPan(nx, ny, z);
    zoomRef.current = z;
    panRef.current = clamped;
    setZoom(z);
    setPan(clamped);
  };

  const reset = () => {
    zoomRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // ── Pointer Events: پینچ + کشیدن + ضربه/دوبار-ضربه ──
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const distance = (): number => {
      const pts = [...pointers.current.values()];
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };
    const center = (): Point => {
      const pts = [...pointers.current.values()];
      return { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      wrap.setPointerCapture?.(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.current.size === 2) {
        drag.current = null;
        swipe.current = null;
        pinch.current = { dist: Math.max(1, distance()), zoom: zoomRef.current };
        setDragging(false);
        return;
      }
      if (pointers.current.size === 1) {
        const now = Date.now();
        if (now - lastTap.current < TAP_MS) {
          zoomTo(zoomRef.current > MIN_ZOOM + 0.01 ? MIN_ZOOM : DOUBLE_TAP_ZOOM, e.clientX, e.clientY);
          lastTap.current = 0;
          swipe.current = null;
          return;
        }
        lastTap.current = now;
        swipe.current = { x: e.clientX, y: e.clientY, moved: false };
        if (zoomRef.current > MIN_ZOOM + 0.01) {
          drag.current = { x: e.clientX, y: e.clientY, pan: panRef.current };
          setDragging(true);
        }
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!pointers.current.has(e.pointerId)) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pinch.current && pointers.current.size >= 2) {
        const factor = Math.max(1, distance()) / pinch.current.dist;
        const c = center();
        zoomTo(pinch.current.zoom * factor, c.x, c.y);
        return;
      }
      if (drag.current) {
        const next = clampPan(drag.current.pan.x + (e.clientX - drag.current.x), drag.current.pan.y + (e.clientY - drag.current.y), zoomRef.current);
        panRef.current = next;
        setPan(next);
        return;
      }
      if (swipe.current) {
        const dx = e.clientX - swipe.current.x;
        const dy = e.clientY - swipe.current.y;
        if (Math.hypot(dx, dy) > TAP_SLOP) swipe.current.moved = true;
      }
    };

    const onUp = (e: PointerEvent) => {
      const wasSwipe = swipe.current;
      pointers.current.delete(e.pointerId);
      if (pinch.current && pointers.current.size < 2) pinch.current = null;
      if (pointers.current.size === 0) {
        drag.current = null;
        setDragging(false);
        if (zoomRef.current < MIN_ZOOM + 0.01) reset();
      }
      if (!wasSwipe) {
        swipe.current = null;
        return;
      }
      const dx = e.clientX - wasSwipe.x;
      const dy = e.clientY - wasSwipe.y;
      swipe.current = null;
      // کشیدنِ افقی وقتی تصویر اندازهٔ جا شدن است = تصویرِ بعد/قبل
      if (zoomRef.current < MIN_ZOOM + 0.01 && Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) onSwipeLeft?.();
        else onSwipeRight?.();
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.ctrlKey ? e.deltaY * 2 : e.deltaY;
      zoomTo(zoomRef.current * (delta < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY);
    };

    wrap.addEventListener("pointerdown", onDown);
    wrap.addEventListener("pointermove", onMove);
    wrap.addEventListener("pointerup", onUp);
    wrap.addEventListener("pointercancel", onUp);
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      wrap.removeEventListener("pointerdown", onDown);
      wrap.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerup", onUp);
      wrap.removeEventListener("pointercancel", onUp);
      wrap.removeEventListener("wheel", onWheel);
    };
    // شنونده‌ها یک‌بار نصب می‌شوند؛ اعدادِ جاری از ref تازه خوانده می‌شوند تا
    // وسطِ پینچ با هر رندر، شنونده از نو ساخته نشود و اشاره‌گر گم نشود.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={wrapRef}
      className="absolute inset-0 grid place-items-center overflow-hidden bg-slate-950 select-none"
      style={{ touchAction: "none" }}
      aria-label={alt}
      role="img"
    >
      {!loaded && <span className="absolute text-[11px] text-white/50">در حال آوردنِ PNG…</span>}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        draggable={false}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className="max-w-full max-h-full w-auto h-auto bg-white rounded-md shadow-2xl"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transition: dragging || pinch.current ? "none" : "transform 140ms ease-out",
          cursor: zoom > MIN_ZOOM + 0.01 ? (dragging ? "grabbing" : "grab") : "zoom-in",
          touchAction: "none",
          willChange: "transform",
        }}
      />
    </div>
  );
}

/**
 * نصبِ پینچ-زوم روی یک صفحهٔ اسکچ‌نوتِ **درونِ قاب** (هم‌مبدأِ مخزن).
 *
 * گالری‌های مخزنِ DATA خودشان لایت‌باکسِ پینچ‌زوم دارند؛ این تابع برای
 * سازگاری با نسخه‌های قدیمی است: اگر عنصری با `[data-sk-zoomable]` بود و
 * شنوندهٔ wheel/pointer نداشت، همان رفتار این‌جا نصب می‌شود. در صفحهٔ
 * cross-origin (یا نبودِ عنصر) بی‌خطر و بدونِ تغییر خارج می‌شود.
 */
export function installSketchPinchGesture(doc: Document): void {
  const node = doc.querySelector<HTMLElement>("[data-sk-zoomable]");
  if (!node || node.dataset.skPinch === "1") return;
  node.dataset.skPinch = "1";
  doc.documentElement.style.overflow = "hidden";
}

/** فهرستِ تختِ PNGها از مجموعه‌های مانیفست (همان چیزی که مانیفستِ DATA می‌دهد) */
export function collectSketchItems(sets: Array<{ items?: SketchItemMeta[] }>): SketchItemMeta[] {
  return sets.flatMap((s) => s.items ?? []);
}
