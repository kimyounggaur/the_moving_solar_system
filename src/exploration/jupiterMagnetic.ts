import type { Measurement, Vec3 } from './types';

export type JupiterPhase = 'A' | 'B';
/** On the north map, [u,v] are rightward/upward in units of its radius. Lon/lat pairs are degrees. */
export type JupiterUV = readonly [number, number];
export type JupiterRenderMode = 'webgl' | '2d' | 'text';
export type JupiterPick = 'spot' | 'oval' | 'dark' | 'outside';
export type JupiterInputMethod = 'pointer' | 'candidate';

export const JUPITER_MODEL_VERSION = 'jupiter-tilted-dipole-v1' as const;
export const JUPITER_MAP_ID = 'jupiter-north-aeqd-40-v1' as const;
export const JUPITER_SCENARIO = 'jupiter-io-footprint-v1' as const;
export const JUPITER_HUBBLE_SOURCE_ID = 'hubble-io-footprint-1998' as const;
export const JUPITER_SOURCE_IDS = [JUPITER_HUBBLE_SOURCE_ID, 'juno-mag-instrument', 'juno-uvs-lead-angle'] as const;
export const JUPITER_PROBE: Vec3 = [2, 0, 0];
export const JUPITER_TILT_DEG = 10;
export const JUPITER_IO_RADIUS = 5.9;
export const JUPITER_IO_LONGITUDES = { A: 35, B: 115 } as const;
export const JUPITER_MAP_COLATITUDE_DEG = 50;
export const JUPITER_OVAL_COLATITUDE_DEG = 15;
export const JUPITER_OVAL_HALF_WIDTH_DEG = 1.5;
export const JUPITER_SPOT_CORE_RADIUS = .045;
export const JUPITER_SPOT_PICK_RADIUS = .20;

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const EPSILON = 1e-10;
const SIN_TILT = Math.sin(JUPITER_TILT_DEG * RAD);
const COS_TILT = Math.cos(JUPITER_TILT_DEG * RAD);
const INITIAL_MOMENT: Vec3 = [SIN_TILT, COS_TILT, 0];

function clampUnit(n:number) { return Math.max(-1, Math.min(1, n)); }
function wrapDeg(n:number) { return ((n % 360) + 360) % 360; }
function dot(a:Vec3,b:Vec3) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
function scale(v:Vec3,s:number):Vec3 { return [v[0]*s,v[1]*s,v[2]*s]; }
function combine(a:Vec3,sa:number,b:Vec3,sb:number):Vec3 {
  return [a[0]*sa+b[0]*sb,a[1]*sa+b[1]*sb,a[2]*sa+b[2]*sb];
}
function distance2(a:JupiterUV,b:JupiterUV) { return Math.hypot(a[0]-b[0],a[1]-b[1]); }

/** +Y is north; positive right-handed rotation carries +X toward -Z. */
export function jupiterMoment(phaseDeg:number):Vec3 {
  const phase = wrapDeg(phaseDeg)*RAD;
  return [SIN_TILT*Math.cos(phase),COS_TILT,-SIN_TILT*Math.sin(phase)];
}

export function jupiterField(position:Vec3,phaseDeg:number) {
  const r = Math.hypot(...position);
  if (!Number.isFinite(r) || r<=1 || !Number.isFinite(phaseDeg)) return null;
  const radial = scale(position,1/r);
  const moment = jupiterMoment(phaseDeg);
  const vector = combine(radial,3*dot(moment,radial)/(r*r*r),moment,-1/(r*r*r));
  const magnitude = Math.hypot(...vector);
  if (!Number.isFinite(magnitude) || magnitude<=0) return null;
  return {vector,direction:scale(vector,1/magnitude),magnitude};
}

export function jupiterProbe(phaseDeg:number) {
  const field = jupiterField(JUPITER_PROBE,phaseDeg);
  if (!field) throw new RangeError('Invalid Jupiter rotation phase');
  const start = jupiterField(JUPITER_PROBE,0)!;
  const angleFromStartDeg = Math.acos(clampUnit(dot(start.direction,field.direction)))*DEG;
  return {...field,angleFromStartDeg,position:JUPITER_PROBE,phaseDeg:wrapDeg(phaseDeg)};
}

/** Each analytic field line lies in the plane through the moment and the seed. */
function dipoleShell(seed:Vec3,moment:Vec3) {
  const r = Math.hypot(...seed);
  if (!Number.isFinite(r) || r<=1 || !moment.every(Number.isFinite)) return null;
  const radial = scale(seed,1/r);
  const q = clampUnit(dot(moment,radial));
  const sinSquared = 1-q*q;
  if (sinSquared<=EPSILON) return null;
  const e = scale(combine(radial,1,moment,-q),1/Math.sqrt(sinSquared));
  const shellL = r/sinSquared;
  const thetaSeed = Math.acos(q);
  const thetaSurface = Math.asin(Math.sqrt(1/shellL));
  const point = (theta:number):Vec3 => {
    const sin = Math.sin(theta);
    return combine(moment,shellL*sin*sin*Math.cos(theta),e,shellL*sin*sin*sin);
  };
  return {shellL,thetaSeed,thetaSurface,point};
}

/** Closed near-field line from north to south surface, passing through seed. */
export function jupiterFieldLine(seed:Vec3,phaseDeg:number,segments=128):Vec3[] {
  const shell = dipoleShell(seed,jupiterMoment(phaseDeg));
  if (!shell || !Number.isFinite(segments)) return [];
  const {thetaSurface,thetaSeed,point} = shell;
  const count = Math.max(4,Math.min(512,Math.round(segments)));
  const southTheta = Math.PI-thetaSurface;
  const firstCount = Math.max(1,Math.min(count-1,Math.round(count*(thetaSeed-thetaSurface)/(southTheta-thetaSurface))));
  const secondCount = count-firstCount;
  const points = Array.from({length:count+1},(_,i) =>
    i<=firstCount ? point(thetaSurface+(thetaSeed-thetaSurface)*i/firstCount)
      : point(thetaSeed+(southTheta-thetaSeed)*(i-firstCount)/secondCount)
  );
  // Keep the designated sample and exact surface intersections in one common geometry.
  points[firstCount]=seed;
  return points;
}

/** Project any north-map surface direction to right/up map-radius coordinates. */
export function projectJupiterNorth(position:Vec3):JupiterUV|null {
  const r = Math.hypot(...position);
  if (!Number.isFinite(r) || r===0) return null;
  const c = Math.acos(clampUnit(position[1]/r));
  const rho = c/(JUPITER_MAP_COLATITUDE_DEG*RAD);
  if (rho>1+EPSILON) return null;
  const longitude = Math.atan2(-position[2],position[0]);
  const distance = Math.min(1,rho);
  return [distance*Math.cos(longitude),distance*Math.sin(longitude)];
}

export function unprojectJupiterNorth(uv:JupiterUV):JupiterUV|null {
  const rho = Math.hypot(...uv);
  if (!Number.isFinite(rho) || rho>1) return null;
  const longitude = rho===0 ? 0 : wrapDeg(Math.atan2(uv[1],uv[0])*DEG);
  return [longitude,90-JUPITER_MAP_COLATITUDE_DEG*rho];
}

export function jupiterLonLatToVector(lonLat:JupiterUV):Vec3 {
  const [longitude,latitude] = lonLat.map(n=>n*RAD);
  const horizontal = Math.cos(latitude);
  return [horizontal*Math.cos(longitude),Math.sin(latitude),-horizontal*Math.sin(longitude)];
}

export function jupiterFootprint(phase:JupiterPhase) {
  const ioLongitudeDeg = JUPITER_IO_LONGITUDES[phase];
  if (!Number.isFinite(ioLongitudeDeg)) throw new RangeError('Invalid Jupiter Io phase');
  const ioPosition:Vec3 = [JUPITER_IO_RADIUS*Math.cos(ioLongitudeDeg*RAD),0,-JUPITER_IO_RADIUS*Math.sin(ioLongitudeDeg*RAD)];
  const shell = dipoleShell(ioPosition,INITIAL_MOMENT)!;
  const {shellL,thetaSeed,thetaSurface,point} = shell;
  const footprint = point(thetaSurface);
  const uv = projectJupiterNorth(footprint)!;
  const lonLatDeg = unprojectJupiterNorth(uv)!;
  // From Io toward the northern footpoint, using exactly 64 intervals.
  const connection = Array.from({length:65},(_,i)=>point(thetaSeed+(thetaSurface-thetaSeed)*i/64));
  connection[0]=ioPosition;
  connection[64]=footprint;
  return {phaseId:phase,ioLongitudeDeg,ioPosition,footprint,uv,lonLatDeg,connection,shellL,magneticColatitudeDeg:thetaSurface*DEG};
}

/** A fixed oval centered on the tilted magnetic axis, reused by both A/B scenes. */
export function jupiterOvalVectors(colatitudeDeg=JUPITER_OVAL_COLATITUDE_DEG):Vec3[] {
  const theta = colatitudeDeg*RAD;
  const sin = Math.sin(theta), cos = Math.cos(theta);
  const east:Vec3 = [COS_TILT,-SIN_TILT,0];
  return Array.from({length:129},(_,i)=>{
    const angle = i/128*2*Math.PI;
    const axisOffset:Vec3 = [east[0]*Math.cos(angle),east[1]*Math.cos(angle),-Math.sin(angle)];
    return combine(INITIAL_MOMENT,cos,axisOffset,sin);
  });
}

export function jupiterOval():JupiterUV[] {
  return jupiterOvalVectors().map(p=>projectJupiterNorth(p)!);
}

/** Classification depends only on the model map; the display size and saved pins are irrelevant. */
export function classifyJupiterPick(phase:JupiterPhase,uv:JupiterUV):JupiterPick {
  const lonLat = unprojectJupiterNorth(uv);
  if (!lonLat) return 'outside';
  const distance = distance2(uv,jupiterFootprint(phase).uv);
  if (distance<=JUPITER_SPOT_CORE_RADIUS) return 'spot';
  const colatitude = Math.acos(clampUnit(dot(jupiterLonLatToVector(lonLat),INITIAL_MOMENT)))*DEG;
  if (Math.abs(colatitude-JUPITER_OVAL_COLATITUDE_DEG)<=JUPITER_OVAL_HALF_WIDTH_DEG+EPSILON) return 'oval';
  return distance<=JUPITER_SPOT_PICK_RADIUS+EPSILON ? 'spot' : 'dark';
}

export type JupiterCandidate = {id:string;uv:JupiterUV;label:string};

function locationDescription(uv:JupiterUV):string {
  const [u,v] = uv;
  const vertical = v>.12 ? '위쪽' : v<-.12 ? '아래쪽' : '';
  const horizontal = u>.12 ? '오른쪽' : u<-.12 ? '왼쪽' : '';
  return [horizontal,vertical].filter(Boolean).join(' ') || '중앙 부근';
}

/** Keyboard/reader candidates use visible features and spatial ordering, with no answer-specific IDs. */
export function jupiterCandidates(phase:JupiterPhase):JupiterCandidate[] {
  const points = [
    {uv:jupiterFootprint(phase).uv,description:'주변보다 밝은 작은 점'},
    {uv:projectJupiterNorth(jupiterOvalVectors()[32])!,description:'길게 이어진 밝은 띠'},
    {uv:[-.38,-.66] as JupiterUV,description:'밝은 무늬가 거의 없는 어두운 영역'},
  ];
  points.sort((a,b)=>b.uv[1]-a.uv[1] || a.uv[0]-b.uv[0]);
  return points.map(({uv,description},i)=>({id:'candidate-'+(i+1),uv,label:'지도 '+locationDescription(uv)+' · '+description}));
}

export type JupiterMagneticMeasurement = {
  modelVersion:typeof JUPITER_MODEL_VERSION;
  mapId:typeof JUPITER_MAP_ID;
  channel:'uv-reconstruction';
  comparisonId:string;
  phaseId:JupiterPhase;
  ioLongitudeDeg:number;
  targetLonLatDeg:JupiterUV;
  selectedLonLatDeg:JupiterUV;
  inputMethod:JupiterInputMethod;
  renderMode:JupiterRenderMode;
};

function validComparisonId(value:unknown):value is string {
  return typeof value==='string' && value.length>0 && value.length<=128 && /^[A-Za-z0-9_-]+$/.test(value);
}
function validLonLat(value:unknown):value is JupiterUV {
  return Array.isArray(value) && value.length===2 && value.every(Number.isFinite)
    && value[0]>=0 && value[0]<360 && value[1]>=40 && value[1]<=90;
}

export function jupiterRecordId(comparisonId:string,phase:JupiterPhase):string {
  return 'jupiter:'+comparisonId+':'+phase;
}

/** Verify old persisted input without trusting its claimed hit, model, or target. */
export function isJupiterMagneticMeasurement(value:unknown):value is JupiterMagneticMeasurement {
  if (typeof value!=='object' || value===null) return false;
  const data = value as Partial<JupiterMagneticMeasurement>;
  if (data.modelVersion!==JUPITER_MODEL_VERSION || data.mapId!==JUPITER_MAP_ID || data.channel!=='uv-reconstruction'
    || !validComparisonId(data.comparisonId) || (data.phaseId!=='A' && data.phaseId!=='B')
    || !validLonLat(data.targetLonLatDeg) || !validLonLat(data.selectedLonLatDeg)
    || (data.inputMethod!=='pointer' && data.inputMethod!=='candidate')
    || (data.renderMode!=='webgl' && data.renderMode!=='2d' && data.renderMode!=='text')) return false;
  const target = jupiterFootprint(data.phaseId);
  if (data.ioLongitudeDeg!==target.ioLongitudeDeg || distance2(data.targetLonLatDeg,target.lonLatDeg)>1e-5) return false;
  const uv = projectJupiterNorth(jupiterLonLatToVector(data.selectedLonLatDeg));
  return uv!==null && classifyJupiterPick(data.phaseId,uv)==='spot'
    && (data.inputMethod==='pointer' || distance2(uv,target.uv)<=EPSILON);
}

export type JupiterLessonMeasurement = Measurement & {jupiterMagnetic:JupiterMagneticMeasurement};

export function makeJupiterMeasurement(comparisonId:string,phase:JupiterPhase,uv:JupiterUV,inputMethod:JupiterInputMethod,renderMode:JupiterRenderMode):JupiterLessonMeasurement|null {
  if (classifyJupiterPick(phase,uv)!=='spot') return null;
  const target = jupiterFootprint(phase);
  const selected = unprojectJupiterNorth(uv)!;
  const data:JupiterMagneticMeasurement = {
    modelVersion:JUPITER_MODEL_VERSION, mapId:JUPITER_MAP_ID, channel:'uv-reconstruction',
    comparisonId, phaseId:phase, ioLongitudeDeg:target.ioLongitudeDeg, targetLonLatDeg:target.lonLatDeg,
    selectedLonLatDeg:selected,inputMethod,renderMode,
  };
  return measureJupiterFootprint(data);
}

export function measureJupiterFootprint(data:JupiterMagneticMeasurement):JupiterLessonMeasurement|null {
  if (!isJupiterMagneticMeasurement(data)) return null;
  const phase = data.phaseId;
  const target = jupiterFootprint(phase);
  const selected = data.selectedLonLatDeg;
  return {
    title:'북극 자외선 재현 · 위치 '+phase,kind:'education_model',quality:'valid',scenario:JUPITER_SCENARIO,
    summary:'같은 북극 지도에서 이오의 상대 위치 '+phase+'에 따른 작은 빛점을 찾아 표시했어요.',
    unit:'°',labels:['모형 경도','모형 위도'],values:[...selected],
    sourceIds:JUPITER_SOURCE_IDS,
    details:[
      {label:'관측 채널',value:'북극 자외선 교육 재현'},
      {label:'이오의 모형 상대 위치',value:target.ioLongitudeDeg+'°'},
      {label:'내 표식 · 모형 경위도',value:selected.map(n=>n.toFixed(2)+'°').join(' / ')},
      {label:'광점 중심 · 모형 경위도',value:target.lonLatDeg.map(n=>n.toFixed(2)+'°').join(' / ')},
      {label:'지도 기준',value:'북극 방위정거 도법 · 위도 40°까지'},
    ],
    jupiterMagnetic:data,
  };
}
