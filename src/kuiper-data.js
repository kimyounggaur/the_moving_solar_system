import { BODIES, K } from './data.js';
import { PLUTO_CONFIG, plutoOrbitPoint } from './pluto-system.js';
import { Vector3 } from 'three';
export const NEPTUNE = BODIES.find(b=>b.id==='neptune').orbitD*K;
export const auToU = au => NEPTUNE+(au-30.1)*(PLUTO_CONFIG.semiMajorAxis-NEPTUNE)/(39-30.1);
export const uToAU = u => 30.1+(u-NEPTUNE)*(39-30.1)/(PLUTO_CONFIG.semiMajorAxis-NEPTUNE);
export const KUIPER_INNER_U = auToU(30);
export const KUIPER_OUTER_U = auToU(50);
export function distribution(count=1200,seed=13891) {
  let s=seed>>>0; const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  return Array.from({length:count},()=>{const r=auToU(30+20*rnd()),a=rnd()*Math.PI*2,n=rnd()*Math.PI*2,i=(rnd()<.75?2+6*rnd():8+12*rnd())*Math.PI/180;
    const x=r*Math.cos(a),y=r*Math.sin(a)*Math.sin(i),z=r*Math.sin(a)*Math.cos(i);return [x*Math.cos(n)+z*Math.sin(n),y,-x*Math.sin(n)+z*Math.cos(n)];});
}
export const plutoLine=()=>Array.from({length:257},(_,i)=>plutoOrbitPoint(i/256).toArray());
export const arrokothPoint=[auToU(44.6)*Math.cos(.7),auToU(44.6)*.06,auToU(44.6)*Math.sin(.7)];
// Both shipped LODs fit a model-origin sphere of radius 0.5 before scaling.
// This radius is stable before loading, between LODs and during capture.
export const ARROKOTH_WORLD_SCALE = 0.08;
export const ARROKOTH_WORLD_RADIUS = 0.04;
export const ARROKOTH_LENGTH_U = ARROKOTH_WORLD_SCALE;
export const ARROKOTH_RADIUS_U = ARROKOTH_WORLD_RADIUS;

export function createArrokothFlightBody() {
  const center = new Vector3(...arrokothPoint);
  const cfg = {
    id: 'arrokoth', cn: '아로코스', en: 'Arrokoth', kind: '카이퍼 벨트 천체', type: 'kuiper-object',
    R: ARROKOTH_WORLD_RADIUS / K, orbitD: center.length() / K, dia: '약 35 km (긴 축)',
    brief: '두 덩이가 좁은 목으로 이어진 카이퍼 벨트 천체입니다.',
    intro: '뉴허라이즌스가 2019년 1월 1일 근접 관측했습니다. 직접 다른 위치로 날아가 두 덩이의 모양을 비교하세요.',
    facts: ['태양 거리 · 교육용 대표 배치 44.6 AU', '실제 크기를 확대한 근접 관측 모형', '끝에서 본 윤곽과 옆에서 본 윤곽의 비교'],
    sources: ['NASA · 뉴허라이즌스'],
    more: [{ t: 'NASA 아로코스', u: 'https://science.nasa.gov/solar-system/kuiper-belt/arrokoth-2014-mu69/facts/' }],
    tiers: [], highlights: [],
  };
  return { id: cfg.id, cfg, name: cfg.cn, parentId: 'sun', mesh: null,
    center, velocity: new Vector3(), radius: ARROKOTH_WORLD_RADIUS, orbitRadius: center.length(),
    ringNormal: null, system: null };
}
export function direction(q,gap) {return !Number.isFinite(q)||q<0||q>1||!Number.isFinite(gap)?null:q>=.9&&gap<=.1?'end':q<=.25&&gap>=.35?'side':null;}
export function validArrokothEvidence(r) {
  const m = r?.measurement?.arrokoth;
  return r?.photo?.size > 0 && r.bodyId === 'arrokoth' && r.instrument === 'optical' &&
    r.measurement?.kind === 'education_model' && r.measurement.scenario === 'arrokoth-shape-v1' &&
    r.world?.aimed === true && r.world?.visible === true && r.world?.available === true && r.world?.mode === 1 &&
    Number.isFinite(r.world.surfaceDistance) && r.world.surfaceDistance > 0 && m?.frameValid === true &&
    Number.isFinite(m.frameRatio) && m.frameRatio >= .25 && m.frameRatio <= .75 && Array.isArray(m.margins) &&
    m.margins.length === 4 && m.margins.every(x => Number.isFinite(x) && x >= .05) && m.modelVersion === 'arrokoth-v1' &&
    ['webgl', 'preset-image'].includes(m.captureMode) && (m.view === 'end' || m.view === 'side') &&
    direction(m.axisAlignment, m.centerSeparationOverWidth) === m.view && r.featureId === 'arrokoth_' + m.view;
}
export function evidencePair(a,b){
  if(!validArrokothEvidence(a)||!validArrokothEvidence(b)||a.id===b.id)return '유효한 서로 다른 모형 사진 두 장이 필요해요.';
  if(a.measurement.arrokoth.view===b.measurement.arrokoth.view)return a.measurement.arrokoth.view==='end'?'끝 사진이 두 장이에요. 옆에서 한 장을 더 찍으세요.':'옆 사진이 두 장이에요. 끝에서 한 장을 더 찍으세요.';
  return null;
}
