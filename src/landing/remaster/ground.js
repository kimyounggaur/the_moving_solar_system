import { getSurfaceCard } from '../../surface/cards/index.ts';
import { hashString } from '../../surface/core/random.ts';
import { assemble, loadTerrain, sweepHazard } from '../../surface/core/terrain/source.ts';
import { buildField, candidateSurface } from './ground-field.js';
import { LANDER_RADIUS, siteTransform, solveSite } from './site-solver.js';
import { makeRelief, landmarksFor } from './ground-relief.js';

const VERSION='terrain-v1.1';
// Generated from the measured contact search recorded in contact-report.json.
// The input hash, site and solver version gate this hint. It is always tested
// against the active triangle samples, obstacles, leg limits and rollout path.
const HINTS={
  'apollo11/terrain-v1.1/918d4dd65d5b97542e1a6bf3fd03b776772073c70c8124ca70a2fcbb2cb8520c':[-6.25,2.25,0],
};
const DEG=Math.PI/180;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const dock=id=>id==='phobos'||id==='deimos';

// The first point is outside the swept volume of the lander. The rollout
// probe includes the wheels and 50 cm of additional lateral clearance.
export function findExit(terrain,anchor,headingRad,radiusM=1.08) {
  const margin=radiusM+.5;
  for (const distance of [8,10,12]) for (const turn of [0,-30,30,-60,60,-90,90]) {
    const yaw=headingRad+turn*DEG;
    const point=d=>({x:anchor.x+d*Math.sin(yaw),z:anchor.z-d*Math.cos(yaw)});
    const start=point(LANDER_RADIUS+margin+.01), end=point(distance);
    if (distance<=LANDER_RADIUS+margin || terrain.hazard(start.x,start.z,margin)) continue;
    if (!sweepHazard(terrain,start,end,margin)) return {...end,headingRad:yaw};
  }
  return null;
}

function localGround(terrain,pose) {
  const {anchor,headingRad,datumY}=pose;
  const transform=siteTransform(anchor,headingRad);
  const at=transform.localSampler(terrain.height), c=Math.cos(headingRad), s=Math.sin(headingRad);
  return {
    ...transform,
    height:(x,z)=>at(x,z)-datumY,
    normal(x,z) {
      const p=transform.toMap(x,z), n=terrain.normal(p.x,p.z);
      return [n[0]*c+n[2]*s,n[1],n[2]*c-n[0]*s];
    },
    evidenceAt(x,z) {
      const p=transform.toMap(x,z);
      return terrain.evidenceAt(p.x,p.z);
    },
    hazard(x,z,radiusM) {
      const p=transform.toMap(x,z);
      return terrain.hazard(p.x,p.z,radiusM);
    },
    rocks:terrain.rocks.map(({x,z,r})=>({...transform.toLocal(x,z),r})),
  };
}

async function readDockFrame(body,site,signal) {
  if (!dock(body.bodyId)) return null;
  try {
    const {makeDockFrame}=await import('./rig-dock.js');
    signal?.throwIfAborted();
    return makeDockFrame({id:body.bodyId,siteId:site.id,radius:body.radiusM,latitude:site.latDeg,longitude:site.lonDeg});
  } catch {
    signal?.throwIfAborted();
    return null;
  }
}

export async function prepareGround(bodyId,siteId,signal,{fullSearch=false}={}) {
  signal?.throwIfAborted();
  const body=getSurfaceCard(bodyId), site=body?.sites.find(s=>s.id===siteId);
  if (bodyId==='venus') throw Error('금성은 샛별호의 독립 착륙 수업을 이용해 주세요.');
  if (!site || body.families[0]==='probe') throw Error('지상 착륙 지점을 확인하세요.');
  const [source,dockFrame]=await Promise.all([loadTerrain(body,site,signal,true),readDockFrame(body,site,signal)]);
  signal?.throwIfAborted();
  // V1 names the classroom run. V2 includes the occupied lander footprint.
  const {mapId}=site;
  const mapVersion=site.mapVersion+1;
  const survey=source.surveyExtentM;
  const terrainVersion=[VERSION,dockFrame?.shapeVersion ?? (survey?site.terrain.sha256:'model')].join('/');
  const seed=hashString([bodyId,siteId,mapId,mapVersion,terrainVersion].join('/'));
  const evidence=survey||dockFrame?'mixed':'education';
  const extentM=survey ?? (dockFrame?[-896,-896,896,896]:[-120,-100,120,100]);
  const provenance=dockFrame ?
    {kind:'mixed',sourceIds:[bodyId+'-pds'],label:'위성 모양은 관측 자료, 발밑 지형과 고정 장치는 상상 모형이에요.'} :
    {...source.provenance,sourceIds:survey?[...source.provenance.sourceIds]:[]};
  const {landmarks,rocks}=landmarksFor(bodyId,source.rocks);
  // Preserve the unmodified survey. Any artificial pad is blended only in
  // the derived view, never in the source grid, its datum or its hash.
  const original=makeRelief(body,source,dockFrame,seed);
  const stationary=body.families[0]==='lander', fixed=dock(bodyId);
  const radius=bodyId==='mars'?1.65:1.08;
  const hint=fullSearch?null:HINTS[siteId+'/'+terrainVersion];
  const options={hint,rocks,moon:bodyId==='moon',fixed,headingDeg:site.spawn.headingDeg,maxCompression:fixed?.045:.19};
  function solve(sample,adjusted=false) {
    const height=candidateSurface(sample);
    const trial=assemble(height,rocks,provenance);
    const canExit=stationary||adjusted?null:p=>findExit(trial,p.anchor,p.headingRad,radius);
    return solveSite({...options,height,canExit});
  }
  let sample=original, pose=solve(sample), adjustment=null;
  if (pose.reject) {
    const center=original(0,0);
    adjustment={innerM:6,outerM:15,deltaM:0,rejected:pose.report};
    sample=(x,z)=>{
      const h=original(x,z);
      const change=(center-h)*(1-smooth((Math.hypot(x,z)-6)/9));
      adjustment.deltaM=Math.max(adjustment.deltaM,Math.abs(change));
      return h+change;
    };
    pose=solve(sample,true);
    if (pose.reject) throw Error('안전하게 지지할 수 있는 착륙 지점을 찾지 못했어요.');
    provenance.label+=' · 접촉 구역은 수업용으로 조정했어요.';
  }
  signal?.throwIfAborted();
  const {anchor,headingRad}=pose;
  const field=buildField(sample,anchor,bodyId);
  const terrain=assemble(field.height,rocks,provenance,survey);
  const snapshot={bodyId,siteId,mapId,mapVersion,terrainVersion,seed,anchor,headingRad,landmarks,
    evidence,sourceIds:provenance.sourceIds,extentM,adjustment};
  terrain.remasterField=field;
  terrain.remasterPose=pose;
  terrain.remasterSun={sunAzimuth:site.sun.azimuthDeg,sunElevation:site.sun.altitudeDeg};
  terrain.remasterSnapshot=snapshot;
  terrain.evidenceAt=(x,z)=> {
    if (adjustment && Math.hypot(x,z)<=6) return 'education';
    return x<extentM[0]||z<extentM[1]||x>extentM[2]||z>extentM[3]?'education':evidence;
  };
  if (!stationary) {
    const hazard=terrain.hazard;
    terrain.hazard=(x,z,r=.9)=>Math.hypot(x-anchor.x,z-anchor.z)<LANDER_RADIUS+r
      ? '착륙선이 있어요. 방향을 바꿔 우회하세요.' : hazard(x,z,r);
  }
  const exitPose=stationary?null:findExit(terrain,anchor,headingRad,radius);
  if (exitPose) terrain.exitPose=exitPose;
  const ground={...pose,...localGround(terrain,pose),snapshot,terrain,provenance,dockFrame,exitPose};
  return ground;
}
