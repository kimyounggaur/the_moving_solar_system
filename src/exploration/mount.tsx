import React from 'react';
import { createRoot } from 'react-dom/client';
import { KuiperScreen, type KuiperFlightJournal } from './KuiperScreen';
import { SurfaceEntry } from './SurfaceEntry';
import { ExplorationScreen } from './ExplorationScreen';
import { beltViewOf } from './asteroid-belt-routing';
import { BeltEntry } from './BeltEntry';
import { JupiterSystemEntry } from './JupiterSystemEntry';
import { jovianViewOf } from './jupiter-system-routing';
import { getSurfaceCard } from '../surface/cards';
import type { LandingCard } from '../landing/landing-journal';

export interface MountExplorationOptions {
  onBack: () => void;
  landingProbe?: { card:LandingCard; kind:'gas-probe'; state?:{elapsed:number; speed:number; usedAuto:boolean; rescues:number} };
  canKuiperObserve?: boolean;
  initialTarget?: string;
  initialActivityId?: string;
  initialReferenceRecordId?: string;
  onFirstViewReady?: (focusTarget: HTMLElement) => void;
  onFirstViewError?: (error: unknown) => void;
  onKuiperFlightTarget?: () => void;
  kuiperFlight?: KuiperFlightJournal;
  onBeltArchive?: (bodyId:'vesta')=>void;
}

/** Mount only while the original application's scene is suspended. The caller
 * owns the host and uses the returned cleanup before resuming its own scene. */
export function mountExploration(container: HTMLElement, { onBack, landingProbe, initialTarget, initialActivityId, initialReferenceRecordId, onFirstViewReady, onFirstViewError, canKuiperObserve=true, onKuiperFlightTarget, kuiperFlight, onBeltArchive }: MountExplorationOptions) {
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
  const beltView=beltViewOf(initialActivityId);
  const jovianView=jovianViewOf(initialActivityId);
  const requestedSurface = initialActivityId?.startsWith('surface-') ? initialActivityId.slice(8) : '';
  const destination = requestedSurface === 'list' ? 'list' : getSurfaceCard(requestedSurface) ? requestedSurface : null;
  root.render(destination ? <SurfaceEntry destination={destination} landingProbe={landingProbe} reduced={reduced} forceLightweight={!gl} onBack={onBack}/> : jovianView ? <JupiterSystemEntry onBack={onBack} initialView={jovianView}/> : beltView ? <BeltEntry onBack={onBack} initialView={beltView} onOpenArchive={onBeltArchive}/> : initialActivityId==='kuiper-map'||initialActivityId==='kuiper-journal'?<KuiperScreen onBack={onBack} canObserve={canKuiperObserve} initialJournal={initialActivityId==='kuiper-journal'} onFlightTarget={onKuiperFlightTarget} kuiperFlight={kuiperFlight}/>:<ExplorationScreen gl={gl} reduced={reduced} onBack={onBack} initialTarget={initialTarget} initialActivityId={initialActivityId} initialReferenceRecordId={initialReferenceRecordId} onFirstViewReady={firstViewReady} onKuiperFlightTarget={onKuiperFlightTarget} />);
  return () => {
    if(disposed)return;
    disposed=true;
    root.unmount();
    container.classList.remove('exploration-mount');
  };
}
