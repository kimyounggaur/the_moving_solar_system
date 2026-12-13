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
