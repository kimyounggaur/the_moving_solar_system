import type {SurfaceBodyCard, SurfaceSite} from '../../cards/types';
import {readDem} from './dem.ts';
import {compositeHeight, modelHeight, scatterRocks, type Rock} from './composite.ts';
import {MAP_ID, MAP_LABEL, OBSTACLES, terrainHeight, terrainNormal, terrainSlope, trafficWarning, type GroundPoint} from './recipe.ts';

type Height = (x:number,z:number)=>number;
type GroundEvidence = 'education'|'observation'|'mixed';
export type GroundSnapshot = {
  bodyId:string; siteId:string; mapId:string; mapVersion:number;
  terrainVersion:string; seed:number; sourceIds:readonly string[]; evidence:GroundEvidence;
  extentM:readonly [number,number,number,number]; anchor:GroundPoint; headingRad:number;
  landmarks:readonly (GroundPoint & {id:string;asset:string;yaw:number;scale:number;collisionRadiusM:number;required:boolean})[];
};
export type TerrainSource = {
  surveyExtentM?:GroundSnapshot['extentM'];
  evidenceAt?:(x:number,z:number)=>GroundEvidence;
  remasterSnapshot?:GroundSnapshot;
  remasterField?:{position:Float32Array;index:Uint16Array|Uint32Array};
  remasterBorrowed?:Set<{dispose():void}>;
  remasterView?:{landmarkId:string;cameraYawRad:number;cameraPitchRad:number};
  remasterSun?:{sunAzimuth:number;sunElevation:number};
  remasterPart?:(id:string)=>import('three').Group|null;
  remasterPose?:{
    datumY:number; offsetY:number; tiltNormal:number[];
    contacts:(GroundPoint & {y:number;normal:number[]})[];
  };
  exitPose?:GroundPoint & {headingRad:number};
  height:Height;
  slope:Height;
  normal:(x:number,z:number)=>[number,number,number];
  hazard:(x:number,z:number,radiusM?:number)=>string|null;
  fast:Height;
  rocks: readonly Rock[];
  provenance: {
    kind:'education_model'|'public_observation'|'mixed';
    label:string;
    cellM?:number;
    sourceIds:readonly string[];
  };
};

/** Half-metre grid for grains, filled on demand. Never used to decide liftoff. */
function fastLookup(height:Height) {
  const cols=481, rows=401;
  const cache=new Float32Array(cols*rows).fill(NaN);
  function sample(i:number,j:number) {
    const k=j*cols+i;
    return Number.isNaN(cache[k]) ? cache[k]=height(i*.5-120,j*.5-100) : cache[k];
  }
  return (x:number,z:number) => {
    if(x < -120 || z < -100 || x >=120 || z >=100)return height(x,z);
    const u=(x+120)*2, v=(z+100)*2;
    const i=Math.floor(u),j=Math.floor(v),tx=u-i,tz=v-j;
    return (sample(i,j)*(1-tx)+sample(i+1,j)*tx)*(1-tz) + (sample(i,j+1)*(1-tx)+sample(i+1,j+1)*tx)*tz;
  };
}

export function sweepHazard(terrain:TerrainSource, a:GroundPoint,b:GroundPoint,radiusM=.9) {
  const length=Math.hypot(b.x-a.x,b.z-a.z);
  if(!Number.isFinite(length))return '지도 경계입니다. 후진하거나 우회하세요.';
  const steps=Math.max(1,Math.ceil(length/.18));
  for(let i=1;i<=steps;i++){
    const t=i/steps;
    const warning=terrain.hazard(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,radiusM);
    if(warning)return warning;
  }
  return null;
}

export function assemble(height:Height, rocks:readonly Rock[], provenance:TerrainSource['provenance'],surveyExtentM?:GroundSnapshot['extentM']):TerrainSource {
  const difference=.12;
  function normal(x:number,z:number):[number,number,number] {
    const dx=(height(x+difference,z)-height(x-difference,z))/(2*difference);
    const dz=(height(x,z+difference)-height(x,z-difference))/(2*difference);
    const norm=Math.hypot(dx,1,dz);
    return [-dx/norm,1/norm,-dz/norm];
  }
  function slope(x:number,z:number) {
    return Math.acos(normal(x,z)[1])*180/Math.PI;
  }
  function hazard(x:number,z:number,radiusM=.9) {
    if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>120-radiusM||Math.abs(z)>100-radiusM)
      return '지도 경계입니다. 후진하거나 우회하세요.';
    for(const rock of rocks) {
      if(rock.r>=.35 && (x-rock.x)**2+(z-rock.z)**2 < (rock.r+radiusM)**2)
        return '큰 암석이 있습니다. 후진하거나 우회하세요.';
    }
    return slope(x,z)>18 ? '급경사입니다. 후진하거나 우회하세요.' : null;
  }
  return {height,slope,normal,hazard,fast:fastLookup(height),rocks,provenance,surveyExtentM};
}

/** A separate artificial lane, never folded into a measured elevation map.
 * At the top y'' = -1/3. The Gaussian tapers across a 7 m wide path. */
export function createTestTrack(card:SurfaceBodyCard):TerrainSource {
  const height=(x:number,z:number)=>{
    const t=Math.min(1,Math.max(0,(Math.abs(x)-3.5)/3));
    return .6*Math.exp(-z*z/3.6)*(1-t*t*(3-2*t));
  };
  return assemble(height,[],{kind:'education_model',label:'교육용 시험로 · 높이 0.6 m, 꼭대기 반지름 3 m인 시험 둔덕',sourceIds:card.sourceIds});
}

/** Synchronous classroom terrain; use loadTerrain for measured elevation. */
export function createTerrain(card:SurfaceBodyCard,site=card.sites[0]):TerrainSource {
  if(card.bodyId==='mars' && site.id===MAP_ID){
    return {height:terrainHeight,slope:terrainSlope,normal:terrainNormal,hazard:trafficWarning,fast:fastLookup(terrainHeight),
      rocks:OBSTACLES.map(({x,z,radius})=>({x,z,r:radius})),
      provenance:{kind:'education_model',label:MAP_LABEL,sourceIds:['mars-surface-terrain']}};
  }
  const label=site.terrain.kind==='recipe' ? site.label : '고도 자료를 불러오지 못해 교육용 지형으로 표시합니다.';
  return assemble(modelHeight(card,site),scatterRocks(card,site),{kind:'education_model',label,sourceIds:card.sourceIds});
}

export async function loadTerrain(card:SurfaceBodyCard,site=card.sites[0],signal?:AbortSignal,bounded=false):Promise<TerrainSource>{
  signal?.throwIfAborted();
  const spec=site.terrain;
  if(spec.kind==='recipe')return createTerrain(card,site);
  try{
    const patch=await readDem(spec,site,signal,bounded);
    const {origin,cols,rows,cellM,cellXM=cellM}=patch.meta;
    const extent=[origin.x,origin.z,origin.x+cellXM*(cols-1),origin.z+cellM*(rows-1)] as const;
    const mixed=spec.kind==='dem+detail';
    // Blend the measured regional relief with the classroom microterrain.
    // A coarse survey cannot resolve features the size of a rover.
    if (mixed && spec.detail==='regional') {
      const local=modelHeight(card,site);
      const center=local(0,0);
      const height=(x:number,z:number)=>patch.height(x,z)+local(x,z)-center;
      const grid=Math.round(spec.cellM);
      return assemble(height,scatterRocks(card,site),{
        kind:'mixed',cellM:spec.cellM,sourceIds:[patch.meta.source.id],
        label:'큰 굴곡은 실제 고도 · 약 '+grid+' m 격자 · 돌과 잔굴곡은 교육용 지형 모형',
      },extent);
    }
    const label=card.bodyId==='moon' ? 'LROC' : 'HiRISE';
    return assemble(compositeHeight(patch,mixed ? spec.detail : undefined), mixed ? scatterRocks(card,site) : [], {
      kind:mixed?'mixed':'public_observation',
      label:label+' 실제 고도 · '+spec.cellM+' m 격자'+(mixed?' · 돌과 잔굴곡은 교육용 모형':''),
      cellM:spec.cellM, sourceIds:[patch.meta.source.id],
    },extent);
  }catch{
    signal?.throwIfAborted();
    return createTerrain(card,site);
  }
}
