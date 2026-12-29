import * as T from 'three';
const mod=(x,n)=>((x%n)+n)%n;
const smooth=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
export const CLOUD_PERIOD=12;
export const phaseAt=time=>mod(Number.isFinite(time)?time/CLOUD_PERIOD:0,1);
export function phaseBlend(phase){
  const a=mod(phase,1),b=mod(a+.5,1);
  return {a,b,wa:1-Math.abs(2*a-1),wb:1-Math.abs(2*b-1)};
}
// x/y are periodic normalized cloud-map coordinates. The optical streaks
// are illustrative direction vectors without measured velocity units.
export function flowDirection(body,x,y){
  const ax=mod(x,1), ay=mod(y,1);
  let u=body==='jupiter'?Math.tanh(Math.sin(ay*Math.PI*4)*6)*.78:
    body==='neptune'?.88:body==='uranus'?.18:.56;
  let v=body==='saturn'?.035*Math.sin(ax*Math.PI*2)*Math.sin(ay*Math.PI*2):0;
  if(body==='jupiter'||body==='neptune'){
    const dx=(mod(ax-.5+.5,1)-.5)/.19;
    const dy=(ay-.28)/.1;
    const r=Math.hypot(dx,dy);
    const w=(1-smooth(r,.45,1.5))*smooth(r,0,.24)*.85;
    if(r>1e-8){u+=-dy/r*w;v+=dx/r*w*.65;}
  }
  return [T.MathUtils.clamp(u,-1,1),T.MathUtils.clamp(v,-1,1)];
}
export function makeFlowTexture(body,mobile){
  const n=mobile?128:256, bytes=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const [u,v]=flowDirection(body,(x+.5)/n,(y+.5)/n);
    bytes.set([Math.round((u*.5+.5)*255),Math.round((v*.5+.5)*255),0,255],(y*n+x)*4);
  }
  const texture=new T.DataTexture(bytes,n,n);
  texture.colorSpace=T.NoColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}
export function pressureMix(pressure){return T.MathUtils.clamp(Math.log(Math.max(1,Number.isFinite(pressure)?pressure:1))/Math.log(20),0,1);}
export function cloudHandoff(body,phase,seed,clock,verticalOffset){
  return Object.freeze({bodyId:body,phase:mod(phase,1),seed,
    clock:Number.isFinite(clock)?clock:mod(phase,1)*CLOUD_PERIOD,
    verticalOffset:Number.isFinite(verticalOffset)?verticalOffset:0});
}
export function validCloudHandoff(value,body,seed) {
  return value?.bodyId===body&&value.seed===seed&&Number.isFinite(value.phase)&&value.phase>=0&&value.phase<1;
}
export function continuationPhase(handoff,body,seed,depth){
  return mod((validCloudHandoff(handoff,body,seed)?handoff.phase:phaseAt((seed%100)/100))+phaseAt(Math.max(0,Number.isFinite(depth)?depth:0)*.003),1);
}
export function opticalTransmittance(density,distance,sigma=1){
  return Math.exp(-Math.max(0,Number.isFinite(density)?density:0)*Math.max(0,Number.isFinite(distance)?distance:0)*Math.max(0,Number.isFinite(sigma)?sigma:0));
}

// Density of rendered droplets/veil, not the atmospheric mass density used
// for descent. Smooth only a 1-km band centred on each lesson boundary.
export function venusCloudDensity(z,{base=48,top=68,hazeBottom=32}={}){
  if(!Number.isFinite(z))return 0;
  return Math.max(0,.03+.07*smooth(z,hazeBottom-.5,hazeBottom+.5)
    +.75*smooth(z,base-.5,base+.5)
    -.23*smooth(z,50,51)-.20*smooth(z,56,57)
    -.42*smooth(z,top-.5,top+.5));
}
