import type { SurfaceBodyCard, SurfaceSite, VehicleKind } from '../cards/types';
import type { TerrainSource } from '../core/terrain/source';
import type { VehicleState } from '../core/vehicles/state';
import type { DustParticle } from '../core/dust';
import type { LandingView } from '../core/landing/final';
import type { CloudHandoff } from '../../graphics/clouds.js';

export type StageCamera = 'chase' | 'side' | 'sky' | 'flat';
export type StageView = {
  state: VehicleState;
  view: StageCamera | 'ground';
  landing?: LandingView;
  dust?: readonly DustParticle[];
  big?: boolean;
  testTrack?: boolean;
  depthM?: number;
};
export type StageMount = {
  card: SurfaceBodyCard;
  site: SurfaceSite;
  terrain: TerrainSource;
  rig: VehicleKind;
  cloudHandoff?: CloudHandoff;
};
export type StageOptions = {
  reducedMotion: boolean;
  forceFlat?: boolean;
  cloudHandoff?: CloudHandoff;
  onFallback?: (reason: string) => void;
};
export type SurfaceStage = {
  mount(card: SurfaceBodyCard, site: SurfaceSite, terrain: TerrainSource, rig: VehicleKind): void;
  frame(dtReal: number, view: StageView): void;
  resize(w: number, h: number): void;
  capture(): Promise<Blob | null>;
  dispose(): void;
  readonly quality: 'standard' | 'software-low' | 'flat';
};

export const DEG = Math.PI / 180;
export type SkyDirection = {azimuthDeg:number; altitudeDeg:number};
export function direction({azimuthDeg: az, altitudeDeg: alt}: SkyDirection) {
  const h = Math.cos(alt * DEG);
  return [h * Math.sin(az * DEG), Math.sin(alt * DEG), -h * Math.cos(az * DEG)] as const;
}

export type Location = {x:number; y:number; z:number};

/** Decimate by distance so frame rate does not determine the length of the trace. */
export function appendTrace(trace: Location[], pose: Location) {
  const prev = trace.at(-1);
  if (prev) {
    const distance = Math.hypot(prev.x-pose.x, prev.y-pose.y, prev.z-pose.z);
    if (distance < 0.07) return false;
    if (distance > 40) trace.length = 0;
  }
  trace.push({x:pose.x, y:pose.y, z:pose.z});
  if (trace.length > 384) trace.shift();
  return true;
}
