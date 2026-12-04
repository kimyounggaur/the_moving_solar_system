export function solarDayPeriod(rotationDays: number, orbitalDays: number): number;
export const VENUS_DAY: Readonly<{
  modelVersion: 'venus-day-v1'; rotationDays: number; orbitalDays: number;
  solarDays: number; cloudDays: number; daysPerSecond: number; cloudDaysPerSecond: number;
}>;
export const VENUS_DAY_PRESETS: readonly Readonly<{id: string; label: string; day: number}>[];
export function clampVenusDay(day: number): number;
export function sampleVenusDay(day: number): {
  day: number; fraction: number; phase: number; surfaceRotation: number; cloudRotation: number;
  cloudLaps: number; sunElevation: number; sunlight: boolean; sunOnWest: boolean;
};
export function advanceVenusDay(day: number, deltaSeconds: number, cloudMode?: boolean): number;
