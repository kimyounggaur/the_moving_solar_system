/** Map v1: a local classroom reconstruction. Coordinates are fictional local Cartesian metres. */
export const MAP_ID = 'jezero-classroom';
export const MAP_VERSION = 1;
export const MAP_LABEL = '예제로를 참고한 교육용 지형';
export const MAP_BOUNDS = { width: 120, depth: 100 } as const;
export const TERRAIN_SOURCE = {
  kind: 'education_model',
  title: MAP_LABEL,
  sourceUrl: 'https://www.usgs.gov/data/mars-2020-terrain-relative-navigation-hirise-dtm-mosaic',
  note: 'USGS 원본 DTM의 좌표·유효 범위를 검증하지 못하여 자체 생성한 교육용 모형을 사용했습니다. 실제 예제로의 좌표·고도 및 이동 기록은 아닙니다.',
  provenance: 'Procedural surface, version 1. USGS reference request returned HTTP 403; no raster was imported.',
} as const;
export const SITES = {
  spawn: { x: 12, z: 74 },
  A: { x: 29, z: 64 },
  B: { x: 50, z: 47 },
  C0: { x: 71, z: 42 },
  C1: { x: 91, z: 42 },
} as const;
export const ROUTE = [SITES.spawn, SITES.A, { x: 38, z: 64 }, { x: 45, z: 56 }, SITES.B, { x: 50, z: 51 }, { x: 62, z: 51 }, SITES.C0, SITES.C1] as const;
export type GroundPoint = {x:number; z:number};
export type Point3 = [number,number,number];
export const OBSTACLES = [
  { id: 'A-rock', x: 32, z: 60, radius: 2.05, height: 2.55 },
  { id: 'B-rock', x: 53, z: 44.8, radius: 1.65, height: 1.4 },
  { id: 'detour-rock', x: 39, z: 55, radius: 1.65, height: 1.48 },
  { id: 'boulder-east', x: 99, z: 33, radius: 2.1, height: 1.7 },
  { id: 'boulder-west', x: 17, z: 47, radius: 2.2, height: 1.7 },
  { id: 'boulder-south', x: 74, z: 79, radius: 1.55, height: 1.6 },
] as const;

const clamp = (value:number, min:number, max:number) => Math.max(min, Math.min(max, value));
const smooth = (value:number) => { const t = clamp(value,0,1); return t*t*(3-2*t); };
function distanceToSegment(x:number,z:number,a:GroundPoint,b:GroundPoint) {
  const dx=b.x-a.x, dz=b.z-a.z;
  const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
  return Math.hypot(x-a.x-dx*t,z-a.z-dz*t);
}
export function distanceToRoute(x:number,z:number) {
  let distance = Infinity;
  for (let i=1; i<ROUTE.length; i++) distance=Math.min(distance,distanceToSegment(x,z,ROUTE[i-1],ROUTE[i]));
  return distance;
}
function mound(x:number,z:number,cx:number,cz:number,radius:number,amplitude:number) {
  return amplitude*Math.exp(-((x-cx)**2+(z-cz)**2)/(radius*radius));
}
export function terrainHeight(x:number,z:number) {
  const roadBlend=smooth((distanceToRoute(x,z)-3.4)/8);
  const relief=0.45*Math.sin(x*.12+z*.077)+0.41*Math.sin(z*.17)+0.2*Math.cos(x*.37-z*.26);
  const hills=mound(x,z,21,24,12,8.5)+mound(x,z,105,18,14,11)+mound(x,z,109,85,13,5.1)+mound(x,z,45,81,10,4.4);
  const ripple=0.035*Math.sin(x*1.41+z*.67)*Math.cos(z*1.18)+0.008*Math.sin(x*2.38-z*3.21);
  return roadBlend*(relief+hills+ripple)+ (1-roadBlend)*(.10*Math.sin(x*.06)+.085*Math.cos(z*.07));
}
export function terrainSlope(x:number,z:number) {
  const step=.15;
  const dx=(terrainHeight(x+step,z)-terrainHeight(x-step,z))/(2*step);
  const dz=(terrainHeight(x,z+step)-terrainHeight(x,z-step))/(2*step);
  return Math.atan(Math.hypot(dx,dz))*180/Math.PI;
}
export function terrainNormal(x:number,z:number):Point3 {
  const step=.12;
  const dx=(terrainHeight(x+step,z)-terrainHeight(x-step,z))/(2*step);
  const dz=(terrainHeight(x,z+step)-terrainHeight(x,z-step))/(2*step);
  const length=Math.hypot(dx,1,dz);
  return [-dx/length, 1/length, -dz/length];
}
export const TARGETS = {
  A: {x:32,z:60,y:terrainHeight(32,60)+1.48},
  'B-light': {x:52.65,z:44.57,y:terrainHeight(53,44.8)+1.52},
  'B-dark': {x:53.65,z:45.45,y:terrainHeight(53,44.8)+.95},
} as const;
export type SurfaceTargetId = keyof typeof TARGETS;
/** Conservative swept footprint. The radius encloses the neutral rover and its steered tyres. */
export function trafficWarning(x:number,z:number, radius=1.8):string|null {
  if(!Number.isFinite(x)||!Number.isFinite(z)||x<radius||z<radius||x>MAP_BOUNDS.width-radius||z>MAP_BOUNDS.depth-radius) return '지도 경계입니다. 후진하거나 우회하세요.';
  if(OBSTACLES.some(rock=>Math.hypot(x-rock.x,z-rock.z)<rock.radius+radius)) return '큰 암석이 있습니다. 후진하거나 우회하세요.';
  if(terrainSlope(x,z)>18) return '급경사입니다. 후진하거나 우회하세요.';
  return null;
}
export function sweptWarning(a:GroundPoint,b:GroundPoint,radius=1.8):string|null {
  const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.18));
  for(let i=1;i<=steps;i++){
    const t=i/steps;
    const warning=trafficWarning(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,radius);
    if(warning)return warning;
  }
  return null;
}
