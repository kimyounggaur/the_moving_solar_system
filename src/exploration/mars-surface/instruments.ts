import type { Vec3 } from '../types';
import type { DriveSnapshot } from './scene';

export type SurfaceInstrument = 'optical' | 'spectrometer' | 'radar';
export type SurfaceContext = {
  runId: string;
  mapId: string;
  mapVersion: number;
  poseM: Vec3;
  headingDeg: number;
  origin: 'simulation' | 'lightweight';
};
type UV = readonly [number, number];
export type SurfaceAnnotation = { start: UV; end: UV };
type ResultBase = SurfaceContext & { schema: 1; siteId: 'A' | 'B' | 'C' | 'free' };
export type OpticalPhoto = ResultBase & {
  kind: 'opticalPhoto';
  captureSize: readonly [number, number];
  cameraDirection: Vec3;
  cameraFov: number;
  targetId: string | null;
  annotation: SurfaceAnnotation | null;
  captureMode: 'webgl' | 'preset-image';
};
export type RockTarget = {
  id: 'B-light' | 'B-dark';
  pointM: Vec3;
  channels: readonly number[];
};
export type RockPair = ResultBase & {
  kind: 'rockPair';
  signalVersion: 1;
  targets: readonly RockTarget[];
};
export type Position2 = { x: number; z: number };
export type Interval = readonly [number, number];
export type RadarLine = ResultBase & {
  kind: 'radarLine';
  lineId: 'C';
  signalVersion: 1;
  intervals: readonly (readonly Interval[])[];
  columns: readonly (readonly number[] | null)[];
  track: readonly (readonly Position2[])[];
  selectedColumn: number | null;
  distanceM: number;
  complete: boolean;
};
export type SurfaceResult = OpticalPhoto | RockPair | RadarLine;

export const C_LINE = { x: 71, z: 42, length: 20, halfWidth: 1.5, spacing: 0.25, depthM: 4, rows: 64, count: 80 } as const;
export const ROCK_SIGNALS = {
  'B-light': [0.25, 0.70, 0.40, 0.35],
  'B-dark': [0.55, 0.32, 0.65, 0.28]
} as const;
export const MARS_SURFACE_SOURCES = {
  kodiak: 'https://science.nasa.gov/resource/perseverance-captures-image-of-kodiak/',
  instruments: 'https://science.nasa.gov/mission/mars-2020-perseverance/science-instruments/',
  radar: 'https://science.nasa.gov/resource/perseverances-traverse-seen-from-above-and-below/'
} as const;

const EPS = 1e-9;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function createPhoto(ctx: SurfaceContext, captureSize: OpticalPhoto['captureSize'],
  cameraDirection: Vec3, cameraFov: number, hitId: string | null): OpticalPhoto {
  return {
    ...ctx, schema: 1, siteId: hitId === 'A' ? 'A' : 'free', kind: 'opticalPhoto',
    captureSize, cameraDirection, cameraFov, targetId: hitId, annotation: null,
    captureMode: ctx.origin === 'simulation' ? 'webgl' : 'preset-image'
  };
}

export function addRockTarget(ctx: SurfaceContext, pair: RockPair | null,
  id: RockTarget['id'], pointM: Vec3): RockPair {
  const target: RockTarget = { id, pointM, channels: ROCK_SIGNALS[id] };
  const targets = pair?.runId === ctx.runId ? pair.targets.filter(item => item.id !== id) : [];
  return {
    ...ctx, schema: 1, kind: 'rockPair', siteId: 'B', signalVersion: 1,
    targets: [...targets, target].sort((a,b) => a.id === b.id ? 0 : a.id === 'B-light' ? -1 : 1)
  };
}

export function createRadar(ctx: SurfaceContext): RadarLine {
  return {
    ...ctx, schema: 1, kind: 'radarLine', siteId: 'C', lineId: 'C', signalVersion: 1,
    intervals: Array.from({ length: C_LINE.count }, () => []),
    columns: Array.from({ length: C_LINE.count }, () => null),
    track: [], selectedColumn: null, distanceM: 0, complete: false
  };
}

export function radarColumnPoint(index: number): Position2 | null {
  return Number.isInteger(index) && index >= 0 && index < C_LINE.count
    ? { x: C_LINE.x + (index + 0.5) * C_LINE.spacing, z: C_LINE.z } : null;
}

export function radarProgress(state: RadarLine): number {
  return state.complete ? 100 : Math.min(99, Math.floor(state.distanceM * 100 / C_LINE.length));
}

/** Clip the actual path segment to the finite C survey corridor. */
export function clipRadarPath(a: Position2, b: Position2): readonly [Position2, Position2] | null {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dz = b.z - a.z;
  const planes = [
    [-dx, a.x - C_LINE.x], [dx, C_LINE.x + C_LINE.length - a.x],
    [-dz, a.z - C_LINE.z + C_LINE.halfWidth], [dz, C_LINE.z + C_LINE.halfWidth - a.z]
  ];
  for (const [p,q] of planes) {
    if (Math.abs(p) < EPS) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  return [
    { x: a.x + t0 * dx, z: a.z + t0 * dz },
    { x: a.x + t1 * dx, z: a.z + t1 * dz }
  ];
}

function mergeInterval(old: readonly Interval[], next: Interval): readonly Interval[] {
  const sorted = [...old, next].sort((a,b) => a[0] - b[0]);
  const merged: Interval[] = [];
  for (const x of sorted) {
    const last = merged.at(-1);
    if (!last || x[0] > last[1] + EPS) merged.push(x);
    else if (x[1] > last[1]) merged[merged.length - 1] = [last[0], x[1]];
  }
  return merged;
}

function coverage(intervals: RadarLine['intervals']): { distanceM: number; complete: boolean } {
  const distanceM = clamp(intervals.flat().reduce((s,[a,b]) => s + b-a, 0), 0, C_LINE.length);
  const complete = distanceM >= C_LINE.length - .01 - EPS && intervals.every((cell,i) => {
    const start = i*C_LINE.spacing, end = start+C_LINE.spacing;
    return cell.length === 1 && cell[0][0] <= start + (i === 0 ? .01 : EPS)
      && cell[0][1] >= end - (i === C_LINE.count-1 ? .01 : EPS);
  });
  return { distanceM, complete };
}

function radarColumn(mapId: string, mapVersion: number, index: number): readonly number[] {
  let seed = (index + 1) ^ Math.imul(mapVersion, 2654435761);
  for (const c of mapId) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  function random() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; }
  const s = (index + .5) * C_LINE.spacing;
  const layers = [0.72 + .021*s + .12*Math.sin(s/3), 1.70 + .04*s + .1*Math.cos(s/2.8), 3.1 - .024*s + .15*Math.sin(s/2.4)];
  return Array.from({ length: C_LINE.rows }, (_,i) => {
    const depth = (i+.5)*C_LINE.depthM/C_LINE.rows;
    const band = layers.reduce((amplitude,y,j) => amplitude + (0.55-j*.08)*Math.exp(-0.5*((depth-y)/.06)**2),0);
    return clamp(Math.round((.05 + .11*random() + band)*255)/255,0,1);
  });
}

function closePoint(a: Position2,b: Position2): boolean {
  return Math.hypot(a.x-b.x,a.z-b.z) < EPS;
}

/** Preserve accepted antenna positions, coalescing straight lines without inventing path across a gap. */
function appendTrack(track: RadarLine['track'], a: Position2, b: Position2): RadarLine['track'] {
  if (closePoint(a,b)) return track;
  const last = track.at(-1);
  if (!last || !closePoint(last.at(-1)!,a)) return [...track, [a,b]];
  const prior = last.at(-2)!;
  const abx = a.x-prior.x, abz = a.z-prior.z, bcx = b.x-a.x, bcz = b.z-a.z;
  const forward = abx*bcx + abz*bcz >= 0;
  const collinear = Math.abs(abx*bcz-abz*bcx) < EPS;
  return [...track.slice(0,-1), forward && collinear ? [...last.slice(0,-1),b] : [...last,b]];
}

/** Accumulate a physically continuous antenna movement. Coordinates and intervals are in meters. */
export function addRadarSegment(state: RadarLine, a: Position2, b: Position2): RadarLine {
  if (![a.x,a.z,b.x,b.z].every(Number.isFinite)) return state;
  const clipped = clipRadarPath(a,b);
  if (!clipped) return state;
  const [u,v] = clipped;
  const lo = clamp(Math.min(u.x,v.x)-C_LINE.x,0,C_LINE.length);
  const hi = clamp(Math.max(u.x,v.x)-C_LINE.x,0,C_LINE.length);
  const track = appendTrack(state.track,u,v);
  if (hi-lo <= EPS) return track === state.track ? state : {...state,track};
  const intervals = state.intervals.slice();
  let columns = state.columns;
  const first = Math.min(C_LINE.count-1,Math.floor(lo/C_LINE.spacing));
  const last = Math.min(C_LINE.count-1,Math.floor(hi/C_LINE.spacing));
  for (let index=first; index<=last; index++) {
    const start = index*C_LINE.spacing, end = start+C_LINE.spacing;
    const from = Math.max(start,lo), to = Math.min(end,hi);
    if (to-from > EPS) intervals[index] = mergeInterval(intervals[index],[from,to]);
    const center = start+C_LINE.spacing/2;
    if (columns[index] === null && center >= lo-EPS && center <= hi+EPS) {
      const nextColumns = columns.slice();
      nextColumns[index] = radarColumn(state.mapId,state.mapVersion,index);
      columns = nextColumns;
    }
  }
  return {...state,intervals,columns,track,...coverage(intervals)};
}

/** A step is sampled only when both samples belong to the active low-speed continuous traverse. */
export function advanceRadar(state: RadarLine, previous: DriveSnapshot | null, next: DriveSnapshot): RadarLine {
  if (!previous || previous.discontinuity || next.discontinuity || !previous.moving || !next.moving) return state;
  if ([previous.speed,next.speed].some(speed => !Number.isFinite(speed) || Math.abs(speed) < .02 || Math.abs(speed) > .8)) return state;
  if (Math.hypot(next.pose.x-previous.pose.x,next.pose.z-previous.pose.z) < EPS) return state;
  // Fixed 60Hz drive steps cannot move this far even at full game speed.
  if (Math.hypot(next.pose.x-previous.pose.x,next.pose.z-previous.pose.z) > .1) return state;
  return addRadarSegment(state, previous.antenna, next.antenna);
}

const finiteArray = (arr: unknown,length:number): boolean => Array.isArray(arr) && arr.length === length && arr.every(Number.isFinite);
function validUv(value: unknown): boolean {
  return finiteArray(value,2) && (value as number[]).every(n=>n>=0 && n<=1);
}
export function validSurfaceResult(result: SurfaceResult | undefined | null, photo?: Blob, forMission=false): boolean {
  if (!result || result.schema !== 1 || !result.runId || !result.mapId || !Number.isInteger(result.mapVersion)
      || !finiteArray(result.poseM,3) || !Number.isFinite(result.headingDeg)
      || !['simulation','lightweight'].includes(result.origin)) return false;
  if (result.kind === 'opticalPhoto') {
    const validAnnotation = result.annotation !== null && validUv(result.annotation?.start) && validUv(result.annotation?.end)
      && Math.hypot(result.annotation.end[0]-result.annotation.start[0],result.annotation.end[1]-result.annotation.start[1]) > EPS;
    return !!photo?.size && typeof photo.type === 'string' && photo.type.startsWith('image/') && finiteArray(result.captureSize,2) && result.captureSize.every(v=>Number.isInteger(v)&&v>0)
      && finiteArray(result.cameraDirection,3) && Math.hypot(...result.cameraDirection)>EPS
      && Number.isFinite(result.cameraFov) && result.cameraFov > 0 && result.cameraFov <= 180
      && result.captureMode === (result.origin === 'simulation' ? 'webgl' : 'preset-image')
      && result.siteId === (result.targetId === 'A' ? 'A' : 'free')
      && (!result.annotation || validAnnotation) && (!forMission || (result.siteId === 'A' && validAnnotation));
  }
  if (result.kind === 'rockPair') {
    return result.siteId === 'B' && result.signalVersion === 1 && Array.isArray(result.targets) && result.targets.length === 2
      && result.targets.every((t:RockTarget)=>t && Object.hasOwn(ROCK_SIGNALS,t.id) && finiteArray(t.pointM,3) && finiteArray(t.channels,4)
        && t.channels.every((n,i)=>n===ROCK_SIGNALS[t.id][i]))
      && new Set(result.targets.map((t:RockTarget)=>t.id)).size===2;
  }
  if (result.kind !== 'radarLine' || result.siteId !== 'C' || result.lineId !== 'C' || result.signalVersion !== 1
      || !Array.isArray(result.intervals) || result.intervals.length !== C_LINE.count
      || !Array.isArray(result.columns) || result.columns.length !== C_LINE.count || !Array.isArray(result.track)) return false;
  for (let i=0;i<C_LINE.count;i++) {
    const cell = result.intervals[i];
    const start = i*C_LINE.spacing, end = start+C_LINE.spacing;
    if (!Array.isArray(cell) || !cell.every((v,j)=> finiteArray(v,2) && v[0]>=start-EPS && v[1]<=end+EPS && v[1]>v[0] && (j===0||v[0]>cell[j-1][1]))) return false;
    const column = result.columns[i];
    const center = start+C_LINE.spacing/2;
    if (column === null) {
      if (cell.some(v=>v[0]<=center&&v[1]>=center)) return false;
    } else if (!finiteArray(column,C_LINE.rows) || column.some((v:number)=>v<0||v>1) || !cell.some(v=>v[0]<=center+EPS&&v[1]>=center-EPS)) return false;
  }
  const measured = coverage(result.intervals);
  return measured.distanceM > 0 && Math.abs(result.distanceM-measured.distanceM)<EPS && result.complete === measured.complete
    && result.track.every(part=>Array.isArray(part)&&part.length>=2&&part.every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)))
    && (result.selectedColumn === null || radarColumnPoint(result.selectedColumn) !== null)
    && (!forMission || measured.complete);
}
