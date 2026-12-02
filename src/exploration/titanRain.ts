// Titan lesson geometry, camera and evidence are all in the same deterministic
// teaching model. World units are illustrative, not physical kilometres.
export type TitanReach = 'headWest' | 'headEast';
export type TitanPointId = TitanReach | 'junction' | 'mouth' | 'lake' | 'upland' | 'shoreCamp';
export type TitanRiverId = 'west' | 'east' | 'main';
export type TitanRenderMode = 'webgl' | '2d' | 'text';
export type TitanChannel = 'optical' | 'radar';
export type TitanUV = { u: number; v: number };
export type TitanVec3 = [number, number, number];
export type TitanPath = readonly [TitanReach, 'junction', 'mouth', 'lake'];

export const TITAN_MODEL_VERSION = 'titan-rain-v1';
export const TITAN_TERRAIN_ID = 'titan-basin-v1';
export const TITAN_CAMERA_PRESET = 'basin-oblique-v1';
export const TITAN_SCENARIO = 'titan-watershed-v1';
export const TITAN_DESCENT_SECONDS = 24;
export const TITAN_EVENT_SECONDS = 16;
export const TITAN_COMPARE_TIME = 12;
export const TITAN_WATER_HEIGHT = 1;
export const TITAN_WORLD_SIZE = 100;
export const TITAN_SEED = 731;

type TitanCommon = {
  modelVersion: typeof TITAN_MODEL_VERSION;
  comparisonId: string;
  terrainId: typeof TITAN_TERRAIN_ID;
  cameraPreset: typeof TITAN_CAMERA_PRESET;
  eventTimeSec: typeof TITAN_COMPARE_TIME;
  renderMode: TitanRenderMode;
};

export type TitanRadarSamples = { lake: number; upland: number };
export type TitanRainMeasurement = TitanCommon & (
  { channel: 'optical'; tracedPath: TitanPath } |
  { channel: 'radar'; samples: TitanRadarSamples; scale: 'relative-return-0-1' }
);

type TitanPoint = TitanUV & { name: string; height?: number };
export const TITAN_POINTS: Record<TitanPointId, TitanPoint> = {
  headWest: {u: .18, v: .19, height: 8.5, name: '서쪽 상류'},
  headEast: {u: .69, v: .16, height: 9.2, name: '동쪽 상류'},
  junction: {u: .43, v: .44, height: 4.2, name: '합류점'},
  mouth: {u: .56, v: .65, height: 1, name: '하구'},
  lake: {u: .63, v: .77, height: 1, name: '호수 안쪽'},
  upland: {u: .79, v: .37, height: 10, name: '거친 고지'},
  shoreCamp: {u: .36, v: .75, name: '둥근 자갈'},
};

export const TITAN_ROUTE_POINTS = ['headWest', 'headEast', 'junction', 'mouth', 'lake'] as const;
export const TITAN_RADAR_TARGETS = ['lake', 'upland'] as const;
export const TITAN_LAKE_OUTLINE: readonly TitanUV[] = [
  {u: .56, v: .65}, {u: .67, v: .61}, {u: .78, v: .69}, {u: .78, v: .80},
  {u: .68, v: .89}, {u: .55, v: .87}, {u: .48, v: .77},
];

const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (lo: number, hi: number, value: number) => {
  const x = clamp((value - lo) / (hi - lo));
  return x * x * (3 - 2 * x);
};

function modelTime(time: number, limit: number) {
  return Number.isFinite(time) ? clamp(time, 0, limit) : 0;
}

export const clampTitanRainTime = (time: number) => modelTime(time, TITAN_EVENT_SECONDS);
export const clampTitanDescentTime = (time: number) => modelTime(time, TITAN_DESCENT_SECONDS);

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

export type TitanRiverPoint = TitanUV & {height: number; s: number};
export type TitanRiver = {
  id: TitanRiverId;
  points: readonly TitanRiverPoint[];
  width: number;
  startTime: number;
  endTime: number;
  arrivalS: number;
};

type Segment = {
  a: TitanUV;
  b: TitanUV;
  distanceSquared: number;
  du: number;
  dv: number;
};

function segment(a: TitanUV, b: TitanUV): Segment {
  const du = b.u - a.u;
  const dv = b.v - a.v;
  return {a, b, du, dv, distanceSquared: du * du + dv * dv};
}

function projection(seg: Segment, u: number, v: number) {
  return seg.distanceSquared > 0
    ? clamp(((u - seg.a.u) * seg.du + (v - seg.a.v) * seg.dv) / seg.distanceSquared)
    : 0;
}

function distanceSquared(seg: Segment, u: number, v: number, progress: number) {
  return (u - seg.a.u - seg.du * progress) ** 2 + (v - seg.a.v - seg.dv * progress) ** 2;
}

const lakeEdges = TITAN_LAKE_OUTLINE.map((a, i) => segment(a, TITAN_LAKE_OUTLINE[(i + 1) % TITAN_LAKE_OUTLINE.length]));

/** Polygon boundary belongs to the liquid mask, including the mouth. */
function lakeSignedDistance(u: number, v: number) {
  let inside = false, nearest = Infinity;
  for (const edge of lakeEdges) {
    const {a,b} = edge;
    if ((a.v > v) !== (b.v > v) && u < a.u + edge.du * (v - a.v) / edge.dv) inside = !inside;
    nearest = Math.min(nearest, distanceSquared(edge, u, v, projection(edge, u, v)));
  }
  return nearest < 1e-20 ? 0 : Math.sqrt(nearest) * (inside ? -1 : 1);
}

export function titanLakeAt(u: number, v: number): boolean {
  return Number.isFinite(u) && Number.isFinite(v) && lakeSignedDistance(u, v) <= 0;
}

/** 64 equal-parameter subdivisions, with cumulative distance as the flow
 * coordinate. The final reach passes the mouth exactly before entering the lake. */
function makeRiver(id: TitanRiverId, start: TitanPoint, end: TitanPoint, width: number,
                   startTime: number, endTime: number, curve: (s:number)=>TitanUV, mouthIndex?: number): TitanRiver {
  const raw: TitanUV[] = Array.from({length:65}, (_, i) => curve(i / 64));
  const distances = [0];
  for (let i = 1; i < raw.length; i++) {
    distances.push(distances[i - 1] + Math.hypot(raw[i].u - raw[i - 1].u, raw[i].v - raw[i - 1].v));
  }
  const endDistance = distances[64];
  const bottomDistance = mouthIndex === undefined ? endDistance : distances[mouthIndex];
  const points = raw.map((point, i) => ({
    ...point,
    s: distances[i] / endDistance,
    height: lerp(start.height!, end.height!, clamp(distances[i] / bottomDistance)),
  }));
  return {id, width, startTime, endTime, points, arrivalS:bottomDistance/endDistance};
}

function meander(a: TitanUV, b: TitanUV, amount: number, s: number): TitanUV {
  if (s<=0) return {u:a.u,v:a.v};
  if (s>=1) return {u:b.u,v:b.v};
  const wave = amount * Math.sin(Math.PI * s) * Math.sin(2.6 * Math.PI * s);
  const norm = Math.hypot(b.u - a.u, b.v - a.v);
  return {
    u: lerp(a.u, b.u, s) - wave * (b.v - a.v) / norm,
    v: lerp(a.v, b.v, s) + wave * (b.u - a.u) / norm,
  };
}

const junction = TITAN_POINTS.junction;
const mouth = TITAN_POINTS.mouth;
const lakeEntry = {...mouth, u: .575, v: .69};
export const TITAN_RIVERS: readonly TitanRiver[] = [
  makeRiver('west', TITAN_POINTS.headWest, junction, 1.2, 3, 7,
    s => meander(TITAN_POINTS.headWest, junction, .045, s)),
  makeRiver('east', TITAN_POINTS.headEast, junction, 1.2, 4, 7,
    s => meander(TITAN_POINTS.headEast, junction, .036, s)),
  makeRiver('main', junction, mouth, 2.4, 7, 11, s => {
    const mouthProgress = 54/64;
    return s <= mouthProgress
      ? meander(junction, mouth, .027, s / mouthProgress)
      : meander(mouth, lakeEntry, 0, (s - mouthProgress) / (1 - mouthProgress));
  }, 54),
];

const riverSegments = TITAN_RIVERS.flatMap(river => river.points.slice(1).map((b,i) => {
  const a = river.points[i];
  const seg = segment(a,b);
  // A broad bank transition around the narrow active liquid/bed.
  const reach = river.width / TITAN_WORLD_SIZE * 1.7;
  return {
    river, a, b, seg, reach,
    minU: Math.min(a.u,b.u)-reach, maxU: Math.max(a.u,b.u)+reach,
    minV: Math.min(a.v,b.v)-reach, maxV: Math.max(a.v,b.v)+reach,
  };
}));

type NearestRiver = {river: TitanRiver; distance: number; s: number; height: number; reach: number};
function nearestRiver(u: number, v: number): NearestRiver | null {
  let best: NearestRiver | null = null;
  let nearest = Infinity;
  for (const candidate of riverSegments) {
    if (u < candidate.minU || u > candidate.maxU || v < candidate.minV || v > candidate.maxV) continue;
    const t = projection(candidate.seg, u, v);
    const d = distanceSquared(candidate.seg, u, v, t);
    if (d >= nearest || d > candidate.reach ** 2) continue;
    nearest = d;
    best = {
      river: candidate.river, distance: Math.sqrt(d), reach: candidate.reach,
      s: lerp(candidate.a.s, candidate.b.s, t), height: lerp(candidate.a.height, candidate.b.height, t),
    };
  }
  return best;
}

const terrainRand = seededRandom(TITAN_SEED);
const noiseAngles = Array.from({length:4}, () => terrainRand()*2*Math.PI);
function gaussian(u:number,v:number,center: TitanUV,su:number,sv:number) {
  return Math.exp(-(((u-center.u)/su)**2 + ((v-center.v)/sv)**2));
}

export type TitanTerrainSurface = {
  height: number;
  roughness: number;
  channel: TitanRiverId | null;
  channelFactor: number;
  flowS: number;
  shore: number;
};

/** Shared analytic terrain, sampled by both renderers. The fixed profile on each
 * centreline takes priority over noisy banks and ends in the standing-water mask. */
export function titanTerrainSurface(u: number, v: number): TitanTerrainSurface {
  if (!Number.isFinite(u) || !Number.isFinite(v)) {
    return {height:0,roughness:0,channel:null,channelFactor:0,flowS:0,shore:0};
  }
  const signed = lakeSignedDistance(u,v);
  const shore = 1 - smoothstep(0,.035,Math.abs(signed));
  if (signed <= 0) {
    return {
      height: 1 - .06 - .80*smoothstep(0,.11,-signed),
      roughness:.06, channel:null, channelFactor:0, flowS:0, shore,
    };
  }
  const relief = .24*Math.sin(u*21+noiseAngles[0])*Math.cos(v*24+noiseAngles[1])
    + .15*Math.sin(u*48+v*15+noiseAngles[2]) + .09*Math.cos(v*67+noiseAngles[3]);
  const ridgeWest = 2.8*gaussian(u,v,{u:.12,v:.23},.19,.29);
  const ridgeEast = 1.8*gaussian(u,v,{u:.80,v:.35},.19,.22);
  const northRise = 1.4*gaussian(u,v,{u:.47,v:.02},.38,.25);
  // The broad drainage slope also holds the banks above the channel.
  const northSlope = 11.7*clamp((.66-v)/.52);
  const highland = 1.08 + smoothstep(0,.065,signed) * (.6+northSlope+ridgeWest+ridgeEast+northRise+relief);
  const roughness = clamp(.34 + .44*smoothstep(.02,.19,signed)+ .035*Math.sin(u*41+v*28),.27,.9);
  const river = nearestRiver(u,v);
  if (!river) return {height:highland,roughness,channel:null,channelFactor:0,flowS:0,shore};
  const core = river.river.width / TITAN_WORLD_SIZE / 2;
  const channelFactor = 1 - smoothstep(core*.35,core*1.25,river.distance);
  const bankBlend = 1 - smoothstep(core*.3,river.reach,river.distance);
  return {
    height:lerp(highland,river.height,bankBlend),
    roughness:lerp(roughness,.38,channelFactor),
    channel:river.river.id, channelFactor, flowS:river.s, shore,
  };
}

export function titanTerrainHeight(u:number,v:number) {return titanTerrainSurface(u,v).height;}
export function titanSurfaceHeight(u:number,v:number) {
  return titanLakeAt(u,v) ? TITAN_WATER_HEIGHT : titanTerrainHeight(u,v);
}
export function titanWorldPoint(u:number,v:number,height=titanSurfaceHeight(u,v)): TitanVec3 {
  return [(u-.5)*TITAN_WORLD_SIZE,height,(v-.5)*TITAN_WORLD_SIZE];
}

export function titanPointAt(u:number,v:number): TitanPointId|null {
  let hit: TitanPointId|null = null, distance = Infinity;
  for (const id of Object.keys(TITAN_POINTS) as TitanPointId[]) {
    const point = TITAN_POINTS[id];
    const d = Math.hypot(point.u-u, point.v-v);
    if (d <= .036 && d < distance) {
      hit = id; distance = d;
    }
  }
  return hit;
}

/** Fixed look direction, with unit terrain normals and seeded spatial grain.
 * This dimensionless contrast is an analogy for surface backscatter. */
export function titanRadarSignal(u: number, v: number) {
  if (!Number.isFinite(u) || !Number.isFinite(v)) return 0;
  const surface = titanTerrainSurface(u,v);
  const increment = .002;
  const deltaX = (titanSurfaceHeight(u+increment,v)-titanSurfaceHeight(u-increment,v))/(2*increment*TITAN_WORLD_SIZE);
  const deltaZ = (titanSurfaceHeight(u,v+increment)-titanSurfaceHeight(u,v-increment))/(2*increment*TITAN_WORLD_SIZE);
  const normalLength = Math.hypot(deltaX,1,deltaZ);
  const incidence = Math.max(0,(-.42*deltaX+.82-.388*deltaZ)/normalLength);
  const noise = .02*Math.sin(467*u+337*v+noiseAngles[0])*Math.cos(321*v-277*u);
  return clamp(.06+.58*surface.roughness+.24*surface.roughness*incidence+noise);
}

function radarMedian(id: typeof TITAN_RADAR_TARGETS[number]) {
  const point = TITAN_POINTS[id];
  const values:number[] = [];
  // Centre and 24 surrounding samples stay within the defined .015 UV ROI.
  for (let i=-2;i<=2;i++) {
    for (let j=-2;j<=2;j++) {
      values.push(titanRadarSignal(point.u+i*.005,point.v+j*.005));
    }
  }
  return values.sort((a,b)=>a-b)[12];
}

let referenceSamples: TitanRadarSamples | undefined;
export function titanRadarSamples(): TitanRadarSamples {
  referenceSamples ??= {lake:radarMedian('lake'),upland:radarMedian('upland')};
  return {...referenceSamples};
}

export function isTitanPath(value: unknown): value is TitanPath {
  return Array.isArray(value) && value.length === 4 && (value[0] === 'headWest' || value[0] === 'headEast')
    && value[1] === 'junction' && value[2] === 'mouth' && value[3] === 'lake';
}

export function titanRecordId(comparisonId: string, channel: TitanChannel) {
  return `titan:${comparisonId}:${channel}`;
}

export function isTitanRainMeasurement(value:unknown): value is TitanRainMeasurement {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<TitanRainMeasurement>;
  if (data.modelVersion !== TITAN_MODEL_VERSION || data.terrainId !== TITAN_TERRAIN_ID
    || data.cameraPreset !== TITAN_CAMERA_PRESET || data.eventTimeSec !== TITAN_COMPARE_TIME
    || typeof data.comparisonId !== 'string' || !data.comparisonId.trim()
    || !['webgl','2d','text'].includes(data.renderMode ?? '')) return false;
  if (data.channel === 'optical') return isTitanPath(data.tracedPath);
  if (data.channel !== 'radar' || data.scale !== 'relative-return-0-1' || !data.samples) return false;
  const {lake,upland} = data.samples;
  const canonical = titanRadarSamples();
  return Number.isFinite(lake) && Number.isFinite(upland) && lake>=0 && lake<upland && upland<=1
    && Math.abs(lake-canonical.lake)<=1e-9 && Math.abs(upland-canonical.upland)<=1e-9;
}

export type TitanDescentStage = 'orbit' | 'haze' | 'junction' | 'shore';
export type TitanCamera = {eye: TitanVec3; target: TitanVec3; span?: number};
export type TitanDescent = TitanCamera & {
  time:number; stage:TitanDescentStage; haze:number; orbitalBlend:number;
};

const shoreEye = titanWorldPoint(TITAN_POINTS.shoreCamp.u,TITAN_POINTS.shoreCamp.v,
  titanTerrainHeight(TITAN_POINTS.shoreCamp.u,TITAN_POINTS.shoreCamp.v)+1.8);
const descentFrames: readonly {time:number; stage:TitanDescentStage; eye:TitanVec3;target:TitanVec3;haze:number}[] = [
  {time:0, stage:'orbit', eye:[-24,112,85], target:[0,1,-6], haze:.03},
  {time:8, stage:'haze', eye:[-21,104,76], target:[0,2,-5], haze:.023},
  {time:16, stage:'junction', eye:[-16,79,66], target:[-1,2,-5], haze:.008},
  {time:24, stage:'shore', eye:shoreEye, target:[16,3,28], haze:.019},
];

export const TITAN_COMPARE_CAMERA = {
  eye:[-21,103,80] as TitanVec3,
  target:[0,0,0] as TitanVec3,
  span:100,
};

export function titanDescentState(time:number): TitanDescent {
  const t=clampTitanDescentTime(time);
  const index = Math.min(2,Math.floor(t/8));
  const start=descentFrames[index],end=descentFrames[index+1];
  const blend=smoothstep(start.time,end.time,t);
  const eye = start.eye.map((n,i)=>lerp(n,end.eye[i],blend)) as TitanVec3;
  const target = start.target.map((n,i)=>lerp(n,end.target[i],blend)) as TitanVec3;
  eye[1]=Math.max(eye[1],titanSurfaceHeight(eye[0]/TITAN_WORLD_SIZE+.5,eye[2]/TITAN_WORLD_SIZE+.5)+1.2);
  return {
    time:t,
    stage:t === 24?'shore':start.stage,
    eye,target,
    haze:lerp(start.haze,end.haze,blend),
    orbitalBlend:1-smoothstep(7.6,8.4,t),
  };
}

export type TitanRainState = {time:number;intensity:number;cloud:number;wetness:number};
export function titanRainState(time:number): TitanRainState {
  const t=clampTitanRainTime(time);
  const intensity = smoothstep(2,4,t)*(1-smoothstep(6,8,t));
  const cloud = smoothstep(0,2,t)*(1-.8*smoothstep(8,15,t));
  const wetness = smoothstep(3,8,t)*(1-.65*smoothstep(12,16,t));
  return {time:t,intensity,cloud,wetness};
}

export function titanRiverFlow(river: TitanRiver | TitanRiverId,s:number,time:number) {
  const r = typeof river==='string'?TITAN_RIVERS.find(candidate=>candidate.id===river)!:river;
  const t = clampTitanRainTime(time);
  // Reach the mouth at 11s; the last fraction lies just inside standing water.
  const arrival = lerp(r.startTime,r.endTime,clamp(s/r.arrivalS));
  const wet = smoothstep(arrival,arrival+.8,t);
  return {
    wetness:wet*(1-.65*smoothstep(13,16,t)),
    flow:wet*(1-smoothstep(13,16,t)),
  };
}

export type TitanDrop = {
  u:number;v:number;floor:number;phase:number;speed:number;length:number;brightness:number;activation:number;
};

export function makeTitanDrops(count=240): TitanDrop[] {
  const random=seededRandom(TITAN_SEED+97);
  const drops:TitanDrop[]=[];
  for (let i=0;i<Math.min(10000,Number.isFinite(count)?Math.floor(count):0);i++) {
    // Two thirds close to the shore camera. The remainder show the same
    // storm over the surrounding catchment.
    const local=i%3!==0;
    const u=local?.26+.55*random():.08+.84*random();
    const v=local?.55+.40*random():.06+.88*random();
    drops.push({u,v,floor:titanSurfaceHeight(u,v),phase:random(),speed:7+3*random(),
      length:.23+.51*random(),brightness:.48+.52*random(),activation:.85*random()});
  }
  return drops;
}

function dropProgress(drop:TitanDrop,time:number) {
  const period=14/drop.speed;
  return (time/period+drop.phase)%1;
}

export function titanDropAt(drop:TitanDrop,time:number) {
  const {time:t,intensity}=titanRainState(time);
  if (intensity <= drop.activation) return null;
  const height=drop.floor + 14*(1-dropProgress(drop,t));
  return {u:drop.u,v:drop.v,height,tailHeight:height+drop.length,
    opacity:drop.brightness*smoothstep(drop.activation, Math.min(1,drop.activation+.15),intensity)};
}

/** Local liquid impact, independently of the downstream reach's arrival. */
export function titanDropRipple(drop:TitanDrop,time:number) {
  if (!titanLakeAt(drop.u,drop.v) || time<=2 || time>9) return null;
  const age=dropProgress(drop,time)*14/drop.speed;
  const atImpact=titanRainState(time-age).intensity;
  if (age>=.65 || atImpact<=drop.activation) return null;
  return {u:drop.u,v:drop.v,radius:.12+.65*age/.65,opacity:(1-age/.65)*atImpact*.5};
}
