import { useEffect, useRef } from 'react';

/** A lesson clock pauses while hidden or covered. It never catches up elapsed wall time. */
export function useJovianAnimation(active: boolean, suspended: boolean, advance: (seconds: number) => void) {
  const callback = useRef(advance);
  callback.current = advance;
  useEffect(() => {
    if (!active || suspended) return;
    let frame: number | null = null;
    let last: number | null = null;
    let disposed = false;
    const tick = (now: number) => {
      frame = null;
      if (disposed || document.hidden) return;
      if (last !== null) callback.current(Math.min(0.1, Math.max(0, (now - last) / 1000)));
      last = now;
      frame = requestAnimationFrame(tick);
    };
    const visibility = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      last = null;
      frame = document.hidden ? null : requestAnimationFrame(tick);
    };
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return () => {
      disposed = true;
      if (frame !== null) cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [active, suspended]);
}

export const kmNumber = (value: number) => Math.round(value).toLocaleString('ko-KR');
