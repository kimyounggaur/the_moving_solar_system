import { earthBoundary, earthInclination, earthRelativePosition, pressureNose } from './earthMagnetic';
import type { EarthMagneticMeasurement, MissionId, Observation, PressureLevel, Vec3 } from './types';

export const EARTH_MAGNETIC_MODEL = 'earth-mag-lesson-v1';
export type MagneticMissionId = 'earth-inclination' | 'earth-pressure';
type MagneticRecord = Observation & { measurement: Observation['measurement'] & { earthMagnetic: EarthMagneticMeasurement } };
type InclinationRecord = MagneticRecord & { measurement: Observation['measurement'] & { earthMagnetic: Extract<EarthMagneticMeasurement,{experiment:'inclination'}> } };
type PressureRecord = MagneticRecord & { measurement: Observation['measurement'] & { earthMagnetic: Extract<EarthMagneticMeasurement,{experiment:'pressure'}> } };

export function isMagneticMission(id: MissionId | null | undefined): id is MagneticMissionId {
  return id === 'earth-inclination' || id === 'earth-pressure';
}

function vector(value: unknown): value is Vec3 {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
}
function separation(a: Vec3, b: Vec3) {
  return Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
}
function angle(a: Vec3,b: Vec3) {
  const den = Math.hypot(...a)*Math.hypot(...b);
  if (!(den > 0)) return Infinity;
  const cosine=(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/den;
  return Math.acos(Math.max(-1,Math.min(1,cosine)))*180/Math.PI;
}
function longitudeDistance(a: number,b: number) {
  return Math.abs(((a-b+180)%360+360)%360-180);
}
function close(a: number,b: number,tolerance: number) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b)<=tolerance+1e-9;
}

// Grade the coordinates and conditions recorded by the instrument. Old records
// remain readable, but cannot acquire missing data by adopting current settings.
function magneticRecord(record: Observation, mission: MagneticMissionId): record is MagneticRecord {
  const data=record.measurement?.earthMagnetic;
  const experiment=mission==='earth-inclination'?'inclination':'pressure';
  if (!data || data.modelVersion!==EARTH_MAGNETIC_MODEL || record.bodyId!=='earth' || record.instrument!=='magnetometer'
    || record.world?.bodyId!=='earth' || record.measurement.kind!=='education_model' || !record.world.available
    || record.measurement.quality!=='valid' || record.measurement.scenario!==`earth-mag-${experiment}-v1`
    || record.world.earthLesson?.experiment!==experiment || record.world.earthLesson.moving || record.world.earthLesson.transitioning
    || !vector(data.shipRE) || data.experiment!==experiment
    || !vector(record.world.ship) || !vector(record.world.center)) return false;
  const p=earthRelativePosition(record.world);
  return p!==null && separation(p,data.shipRE)<=1e-5 && close(Math.hypot(...p),data.radiusRE,1e-5);
}

function inclinationRecord(record: Observation): record is InclinationRecord {
  if (!magneticRecord(record,'earth-inclination')) return false;
  const data=record.measurement.earthMagnetic;
  if (data.experiment!=='inclination') return false;
  const read=earthInclination(data.shipRE);
  return Boolean(read && read.magLongitudeDeg!==null && data.magLongitudeDeg!==null
    && close(data.magLatitudeDeg,read.magLatitudeDeg,1e-5)
    && longitudeDistance(data.magLongitudeDeg,read.magLongitudeDeg)<=1e-5
    && close(data.inclinationDeg,read.inclinationDeg,1e-5)
    && vector(data.fieldRelative) && separation(data.fieldRelative,read.fieldRelative)<=1e-5
    && close(data.radiusRE,1.4,.01));
}
function pressureRecord(record: Observation): record is PressureRecord {
  if (!magneticRecord(record,'earth-pressure')) return false;
  const data=record.measurement.earthMagnetic;
  if (data.experiment!=='pressure' || !['normal','high'].includes(data.pressureLevel)
    || !vector(data.sunDirection) || !close(Math.hypot(...data.sunDirection),1,1e-5)
    || typeof data.comparisonId!=='string' || !data.comparisonId || !close(data.radiusRE,6.5,.01)
    || angle(data.shipRE,data.sunDirection)>.5) return false;
  const boundary=earthBoundary(data.shipRE,data.sunDirection,pressureNose(data.pressureLevel));
  const world=record.world.earthLesson;
  return Boolean(world?.experiment==='pressure' && !world.transitioning && !world.moving
    && world.comparisonId===data.comparisonId && world.pressure===data.pressureLevel
    && close(world.noseRE,pressureNose(data.pressureLevel),1e-5)
    && vector(world.sunDirection) && angle(world.sunDirection,data.sunDirection)<=1e-5
    && boundary && close(boundary.boundaryRE,data.boundaryRE,1e-5)
    && boundary.boundaryRegion===data.boundaryRegion
    && data.boundaryRegion===(data.pressureLevel==='normal'?'inside':'outside'));
}

function atLatitude(record: InclinationRecord, latitude: number) {
  return close(record.measurement.earthMagnetic.magLatitudeDeg,latitude,.5);
}

export function inclinationEvidence(a: Observation,b: Observation): string | null {
  if (!inclinationRecord(a) || !inclinationRecord(b)) return '같은 고도에서 자기 적도와 북반구 고위도의 유효한 기록을 얻어 주세요.';
  const equator=atLatitude(a,0)?a:b;
  const north=equator===a?b:a;
  if (!atLatitude(equator,0) || !atLatitude(north,50)) return '자기위도 0°와 북반구 고위도 +50°에서 각각 기록하세요.';
  const e=equator.measurement.earthMagnetic, n=north.measurement.earthMagnetic;
  if (e.magLongitudeDeg===null || n.magLongitudeDeg===null || longitudeDistance(e.magLongitudeDeg,n.magLongitudeDeg)>.5
    || !close(e.radiusRE,n.radiusRE,.01)) return '같은 자기 경도와 중심 거리에서 다시 관측하세요.';
  return null;
}

export function pressureEvidence(a: Observation,b: Observation): string | null {
  if (!pressureRecord(a) || !pressureRecord(b)) return '압력 전환이 끝난 고정 관측점에서 보통과 높음의 유효한 기록을 얻어 주세요.';
  const p=a.measurement.earthMagnetic,q=b.measurement.earthMagnetic;
  if (p.comparisonId!==q.comparisonId || !close(p.radiusRE,q.radiusRE,.01) || angle(p.shipRE,q.shipRE)>.5 || angle(p.sunDirection,q.sunDirection)>.5)
    return '같은 고정 관측에서 보통과 높은 압력을 다시 기록하세요.';
  if (p.pressureLevel===q.pressureLevel) return '보통 압력과 높은 압력의 기록을 하나씩 선택하세요.';
  return null;
}

export function orderedMagneticRecords(records: readonly Observation[]) {
  // The cards keep their physical comparison order even if acquired in reverse.
  return [...records].sort((a,b)=>{
    const x=a.measurement.earthMagnetic,y=b.measurement.earthMagnetic;
    if (x?.experiment==='inclination' && y?.experiment==='inclination') return x.magLatitudeDeg-y.magLatitudeDeg;
    if (x?.experiment==='pressure' && y?.experiment==='pressure') return Number(x.pressureLevel==='high')-Number(y.pressureLevel==='high');
    return 0;
  });
}

export function suggestedMagneticRecords(id: MagneticMissionId, records: readonly Observation[], comparisonId?: string): string[] {
  if (id==='earth-inclination') {
    const candidates=records.filter(inclinationRecord);
    for (const eq of candidates.filter(r=>atLatitude(r,0))) {
      const other=candidates.find(r=>atLatitude(r,50) && r.id!==eq.id && r.measurement.scenario===eq.measurement.scenario && !inclinationEvidence(eq,r));
      if (other) return [eq.id,other.id];
    }
    const partial=candidates.find(r=>atLatitude(r,0) || atLatitude(r,50));
    return partial?[partial.id]:[];
  }
  const candidates=records.filter(pressureRecord).filter(r=>!comparisonId || r.measurement.earthMagnetic.comparisonId===comparisonId);
  for (const normal of candidates.filter(r=>r.measurement.earthMagnetic.pressureLevel==='normal')) {
    const high=candidates.find(r=>r.measurement.earthMagnetic.pressureLevel==='high' && r.id!==normal.id && r.measurement.scenario===normal.measurement.scenario && !pressureEvidence(normal,r));
    if (high) return [normal.id,high.id];
  }
  return candidates[0]?[candidates[0].id]:[];
}

export function magneticObservationAction(id: MagneticMissionId, records: readonly Observation[]): {siteId:string; pressure?:PressureLevel; label:string} {
  if (id==='earth-inclination') {
    if (records.some(r=>inclinationRecord(r)&&atLatitude(r,0))) return {siteId:'mag_north',label:'북반구 고위도에서 다시 관측'};
    return {siteId:'mag_equator',label:'자기 적도에서 다시 관측'};
  }
  if (records.some(r=>pressureRecord(r)&&r.measurement.earthMagnetic.pressureLevel==='normal'))
    return {siteId:'mag_pressure',pressure:'high',label:'같은 고정 관측의 높은 압력으로 이동'};
  return {siteId:'mag_pressure',pressure:'normal',label:'같은 고정 관측의 보통 압력으로 이동'};
}
