import { BODIES, K } from './data.js';
import { PLUTO_CONFIG, plutoOrbitPoint } from './pluto-system.js';
export const NEPTUNE = BODIES.find(b=>b.id==='neptune').orbitD*K;
export const auToU = au => NEPTUNE+(au-30.1)*(PLUTO_CONFIG.semiMajorAxis-NEPTUNE)/(39-30.1);
export function distribution(count=1200,seed=13891) {
  let s=seed>>>0; const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  return Array.from({length:count},()=>{const r=auToU(30+20*rnd()),a=rnd()*Math.PI*2,n=rnd()*Math.PI*2,i=(rnd()<.75?2+6*rnd():8+12*rnd())*Math.PI/180;
    const x=r*Math.cos(a),y=r*Math.sin(a)*Math.sin(i),z=r*Math.sin(a)*Math.cos(i);return [x*Math.cos(n)+z*Math.sin(n),y,-x*Math.sin(n)+z*Math.cos(n)];});
}
export const plutoLine=()=>Array.from({length:257},(_,i)=>plutoOrbitPoint(i/256).toArray());
export const arrokothPoint=[auToU(44.6)*Math.cos(.7),auToU(44.6)*.06,auToU(44.6)*Math.sin(.7)];
export function direction(q,gap) {return !Number.isFinite(q)||q<0||q>1||!Number.isFinite(gap)?null:q>=.9&&gap<=.1?'end':q<=.25&&gap>=.35?'side':null;}
export function evidencePair(a,b){
  const valid=r=>{const m=r?.measurement?.arrokoth;return r?.photo?.size>0&&r.bodyId==='arrokoth'&&r.instrument==='optical'&&r.measurement.kind==='education_model'&&r.measurement.scenario==='arrokoth-shape-v1'&&r.world?.aimed===true&&r.world?.visible===true&&r.world?.available===true&&r.world?.mode===1&&Number.isFinite(r.world.surfaceDistance)&&r.world.surfaceDistance>0&&m?.frameValid===true&&Number.isFinite(m.frameRatio)&&m.frameRatio>=.25&&m.frameRatio<=.75&&Array.isArray(m.margins)&&m.margins.length===4&&m.margins.every(x=>Number.isFinite(x)&&x>=.05)&&m.modelVersion==='arrokoth-v1'&&['webgl','preset-image'].includes(m.captureMode)&&direction(m.axisAlignment,m.centerSeparationOverWidth)===m.view&&r.featureId==='arrokoth_'+m.view;};
  if(!valid(a)||!valid(b)||a.id===b.id)return '유효한 서로 다른 모형 사진 두 장이 필요해요.';
  if(a.measurement.arrokoth.view===b.measurement.arrokoth.view)return a.measurement.arrokoth.view==='end'?'끝 사진이 두 장이에요. 옆에서 한 장을 더 찍으세요.':'옆 사진이 두 장이에요. 끝에서 한 장을 더 찍으세요.';
  return null;
}
