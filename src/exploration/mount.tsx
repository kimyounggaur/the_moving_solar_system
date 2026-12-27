import React from 'react';
import { createRoot } from 'react-dom/client';
import { KuiperScreen, type KuiperFlightJournal } from './KuiperScreen';
import { SurfaceEntry } from './SurfaceEntry';
import { ExplorationScreen } from './ExplorationScreen';
import { beltViewOf } from './asteroid-belt-routing';
import { BeltEntry } from './BeltEntry';
import { JupiterSystemEntry } from './JupiterSystemEntry';
import { jovianViewOf } from './jupiter-system-routing';
import type { GasLandingHandoff, LandingOrigin } from '../surface/ui/probe-handoff';
import { dashboardSurfaceDestination } from './dashboard-route';

export interface MountExplorationOptions {
  onBack: () => void;
  probeArrival?: boolean;
  landingSurface?: import('../landing/remaster/contracts').SurfaceArrival;
  landingProbe?: GasLandingHandoff;
  landingOrigin?: LandingOrigin;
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
export function mountExploration(container: HTMLElement, { onBack, landingSurface, landingProbe, landingOrigin, probeArrival, initialTarget, initialActivityId, initialReferenceRecordId, onFirstViewReady, onFirstViewError, canKuiperObserve=true, onKuiperFlightTarget, kuiperFlight, onBeltArchive }: MountExplorationOptions) {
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
  const destination = dashboardSurfaceDestination(initialActivityId);
  const kuiperView = initialActivityId==='kuiper-end' ? 'end' : initialActivityId==='kuiper-side' ? 'side' : undefined;
  root.render(destination ? <SurfaceEntry destination={destination} landingProbe={landingProbe} landingSurface={landingSurface} landingOrigin={landingOrigin} arrival={Boolean(probeArrival)} reduced={reduced} forceLightweight={!gl} onBack={onBack}/> : jovianView ? <JupiterSystemEntry onBack={onBack} initialView={jovianView}/> : beltView ? <BeltEntry onBack={onBack} initialView={beltView} onOpenArchive={onBeltArchive}/> : initialActivityId==='kuiper-map'||initialActivityId==='kuiper-journal'||kuiperView?<KuiperScreen onBack={onBack} canObserve={canKuiperObserve} initialJournal={initialActivityId==='kuiper-journal'} initialObserve={Boolean(kuiperView)} initialView={kuiperView} onFlightTarget={onKuiperFlightTarget} kuiperFlight={kuiperFlight}/>:<ExplorationScreen landingOrigin={landingOrigin} gl={gl} reduced={reduced} onBack={onBack} initialTarget={initialTarget} initialActivityId={initialActivityId} initialReferenceRecordId={initialReferenceRecordId} onFirstViewReady={firstViewReady} onKuiperFlightTarget={onKuiperFlightTarget} />);
  return () => {
    if(disposed)return;
    disposed=true;
    root.unmount();
    container.classList.remove('exploration-mount');
  };
}
