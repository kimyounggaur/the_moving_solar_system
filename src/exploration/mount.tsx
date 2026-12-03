import React from 'react';
import { createRoot } from 'react-dom/client';
import { ExplorationScreen } from './ExplorationScreen';

export interface MountExplorationOptions {
  onBack: () => void;
  initialTarget?: string;
  initialActivityId?: string;
}

/** Mount only while the original application's scene is suspended. The caller
 * owns the host and uses the returned cleanup before resuming its own scene. */
export function mountExploration(container: HTMLElement, { onBack, initialTarget, initialActivityId }: MountExplorationOptions) {
  const root = createRoot(container);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = typeof WebGL2RenderingContext !== 'undefined';
  container.classList.add('exploration-mount');
  root.render(<ExplorationScreen gl={gl} reduced={reduced} onBack={onBack} initialTarget={initialTarget} initialActivityId={initialActivityId} />);
  let disposed = false;
  return () => {
    if(disposed)return;
    disposed=true;
    root.unmount();
    container.classList.remove('exploration-mount');
  };
}
