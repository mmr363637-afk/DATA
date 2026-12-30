// RadioLab Studio — PowerPoint-style FLIP + ViewTransition MORPH Engine
// Captures [data-morph-id] elements before a view or case swap and smoothly morphs geometry/opacity.

const prefersReduced = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function captureMorphSnapshot(root = document) {
  const map = new Map();
  if (!root || prefersReduced()) return map;
  root.querySelectorAll('[data-morph-id]').forEach((el) => {
    const id = el.getAttribute('data-morph-id');
    if (!id) return;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const cs = getComputedStyle(el);
    map.set(id, {
      rect,
      borderRadius: cs.borderRadius,
      background: cs.backgroundColor,
    });
  });
  return map;
}

export function playMorphTransition(snapshot, root = document, duration = 560) {
  if (!snapshot || !snapshot.size || prefersReduced()) return;
  requestAnimationFrame(() => {
    root.querySelectorAll('[data-morph-id]').forEach((target) => {
      const id = target.getAttribute('data-morph-id');
      const prev = snapshot.get(id);
      if (!prev) return;
      const nextRect = target.getBoundingClientRect();
      if (nextRect.width < 2 || nextRect.height < 2) return;

      const dx = prev.rect.left - nextRect.left;
      const dy = prev.rect.top - nextRect.top;
      const sx = prev.rect.width / nextRect.width;
      const sy = prev.rect.height / nextRect.height;

      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.02 && Math.abs(sy - 1) < 0.02) {
        return;
      }

      target.style.transformOrigin = 'top left';
      target.animate(
        [
          {
            transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
            borderRadius: prev.borderRadius,
            opacity: 0.84,
          },
          {
            transform: 'translate(0, 0) scale(1, 1)',
            opacity: 1,
          },
        ],
        {
          duration,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'both',
        }
      );
    });
  });
}

export function runWithViewMorph(updateFn, root = document) {
  const snap = captureMorphSnapshot(root);
  if (!prefersReduced() && typeof document.startViewTransition === 'function') {
    const vt = document.startViewTransition(() => {
      updateFn();
    });
    vt.ready.then(() => {
      playMorphTransition(snap, root, 540);
    }).catch(() => {});
    return vt;
  }
  updateFn();
  playMorphTransition(snap, root, 540);
  return null;
}
