import type { SurfaceBodyCard, TerrainSpec } from '../surface/cards/types';

export type LandingCard = Readonly<{
  id: string; name: string; site: string; siteId: string; latitude: number; longitude: number;
  mode: 'retro' | 'atmosphere' | 'dock' | 'probe';
  method: '역추진' | '대기 제동' | '접안' | '대기 강하';
  vehicle: 'ship' | 'venus' | 'probe'; button: string;
  gm: number; radius: number; sunAzimuth: number; sunElevation: number;
  skyBody: null | {
    id: string; name: string; diameter: number; radius: number; distance: number;
    azimuth?: number; elevation?: number;
  };
  assumed: boolean; visited: boolean; history: string; sourceIds: readonly string[];
  atmosphere: SurfaceBodyCard['atmosphere']; ground: SurfaceBodyCard['ground'];
  terrain: string; surfaceTerrain: TerrainSpec; rocks: number; mobileRocks: number;
  startHeight: number; startSpeed: number; thrust: number; soft: number; rough: number;
  entryHeight?: number; entrySpeed?: number; terminalSpeed?: number; parachuteSpeed?: number; chuteSpeed?: number;
}>;
export const MOON: LandingCard & Readonly<{
  id: 'moon'; siteSource: string; sunSource: string; gearSource: string;
}>;
export const LANDING_CARDS: Readonly<Record<string, LandingCard>>;
export const STEP: number;
export type LandingSky = Readonly<{
  name: string; visible: boolean; azimuth: number; elevation: number; distanceKm: number; diameter: number;
  moonDiameter: number; ratio: number; lit: number; shadowRatio: number;
  horizon: number; moonDrop: number; earthDrop: number; dropTime: number; escapeSpeed: number;
}>;
export const sky: LandingSky;
export type DescentMotionEvent = Readonly<{
  seq: number; kind: 'chute' | 'bounce-reset';
  fromHeight: number; fromSpeed: number; toHeight: number; toSpeed: number;
}>;
export type DescentState = {
  card: LandingCard; height: number; speed: number; power: number; elapsed: number;
  stage: 'chute' | 'burn' | 'coast' | 'dock'; parachute: boolean; locked: boolean; bounceTime: number;
  auto: boolean; usedAuto: boolean; rescues: number; safety: null | 'brake' | 'rise' | 'bounce';
  dockCommand: -1 | 0 | 1; impactMps: number | null; motionSeq: number; motionEvent: DescentMotionEvent | null;
  result: null | 'soft' | 'rough' | 'released'; autoBurn: boolean; remainder: number;
};
export function gravity(height?: number, card?: Pick<LandingCard, 'gm' | 'radius'>): number;
export function siteSky(card?: LandingCard): LandingSky;
export function approach(u: number, card?: LandingCard): {
  latitude: number; longitude: number; altitude: number; heightKm: number; distanceKm: number;
};
export function fov(aspect: number): number;
export function recommended(height: number, card?: LandingCard): number;
export function dangerSpeed(state: DescentState): number;
export function speedBand(state: DescentState): 'green' | 'yellow' | 'red';
export function createDescent(options?: { auto?: boolean; card?: LandingCard }): DescentState;
export function canDeploy(state: DescentState): boolean;
export function sampleMotion(event: DescentMotionEvent, seconds: number): {duration: number;done: boolean;visualHeight: number;canopy01: number};
export function deployParachute(state: DescentState): boolean;
export function advance(state: DescentState, dt: number, input?: boolean | {burn?: boolean; approach?: boolean}, options?: {stopOnEvent?: boolean}): DescentState;
