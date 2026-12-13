// WebGL's default back buffer is cleared after presentation. Render and copy
// in the same task, without enabling preserveDrawingBuffer for normal flight.
export function snapshot(canvas) {
  const still = document.createElement('canvas');
  still.width = canvas.width;
  still.height = canvas.height;
  still.setAttribute('aria-hidden', 'true');
  still.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:31';
  still.getContext('2d')?.drawImage(canvas, 0, 0);
  return still;
}

export function dissolve(still, layer) {
  if (!still) return;
  layer.append(still);
  const animation = still.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 700, easing: 'ease-in-out', fill: 'forwards',
  });
  animation.finished.catch(() => {}).finally(() => still.remove());
}

// Measure wall-clock frame gaps, never the capped simulation step. Once the
// budget is exceeded stay at the lower resolution until this flight resumes.
export function qualityMonitor(renderer, mobile) {
  const budget = (mobile ? 34 : 22) * 1.15;
  let frames = 0, total = 0, reduced = false;
  return gap => {
    if (reduced || !gap) return;
    if (++frames <= 8) return;
    total += gap;
    if (frames === 38) {
      if (total / 30 > budget) {
        reduced = true;
        renderer.setPixelRatio(renderer.getPixelRatio() * .66);
      }
      frames = total = 0;
    }
  };
}
