export const MOON: Readonly<{
  id: 'moon'; name: string; site: string; latitude: number; longitude: number;
  gm: number; radius: number; sunAzimuth: number; sunElevation: number;
  startHeight: number; startSpeed: number; thrust: number; soft: number; rough: number;
}>;
export const sky: Readonly<{
  azimuth: number; elevation: number; distanceKm: number; diameter: number;
  moonDiameter: number; ratio: number; lit: number; shadowRatio: number;
  horizon: number; moonDrop: number; earthDrop: number;
}>;
export function gravity(height?: number): number;
export const STEP:number;
export type DescentCard = {gm:number; radius:number; startHeight:number; startSpeed:number; thrust:number; soft:number; rough:number};
export type DescentState = {card:DescentCard; height:number; speed:number; power:number; elapsed:number; auto:boolean; usedAuto:boolean; rescues:number; safety:null|'brake'|'rise'; result:null|'soft'|'rough'; autoBurn:boolean; remainder:number};
export function createDescent(options?:{auto?:boolean; card?:DescentCard}):DescentState;
export function advance(state:DescentState,dt:number,held?:boolean):DescentState;
