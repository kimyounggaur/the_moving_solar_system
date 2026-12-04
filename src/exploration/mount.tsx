import React from 'react';
import { createRoot } from 'react-dom/client';
import { KuiperScreen } from './KuiperScreen';
import { ExplorationScreen } from './ExplorationScreen';

export interface MountExplorationOptions {
  onBack: () => void;
  canKuiperObserve?: boolean;
  initialTarget?: string;
  initialActivityId?: string;
  onFirstViewReady?: (focusTarget: HTMLElement) => void;
  onFirstViewError?: (error: unknown) => void;
}

/** Mount only while the original application's scene is suspended. The caller
 * owns the host and uses the returned cleanup before resuming its own scene. */
export function mountExploration(container: HTMLElement, { onBack, initialTarget, initialActivityId, onFirstViewReady, onFirstViewError, canKuiperObserve=true }: MountExplorationOptions) {
  let disposed = false;
  let awaitingFirstView = true;
  const root = createRoot(container, onFirstViewError ? {
    onUncaughtError(error) {
      if (disposed) return;
      if (awaitingFirstView) {
        awaitingFirstView = false;
        onFirstViewError(error);
      } else if (typeof window.reportError === 'function') {
        window.reportError(error);
      } else {
        console.error(error);
      }
    },
  } : undefined);
  const firstViewReady = onFirstViewReady || onFirstViewError ? (focusTarget: HTMLElement) => {
    if (disposed || !awaitingFirstView) return;
    awaitingFirstView = false;
    onFirstViewReady?.(focusTarget);
  } : undefined;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = typeof WebGL2RenderingContext !== 'undefined';
  container.classList.add('exploration-mount');
  root.render(initialActivityId==='kuiper-map'?<KuiperScreen onBack={onBack} canObserve={canKuiperObserve}/>:<ExplorationScreen gl={gl} reduced={reduced} onBack={onBack} initialTarget={initialTarget} initialActivityId={initialActivityId} onFirstViewReady={firstViewReady} />);
  return () => {
    if(disposed)return;
    disposed=true;
    root.unmount();
    container.classList.remove('exploration-mount');
  };
}
