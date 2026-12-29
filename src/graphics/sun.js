import * as T from 'three';
const bound = v=>T.MathUtils.clamp(v,0,1);
const finite = v=>v && Number.isFinite(v.x+v.y+v.z);
// A sphere intersects a finite ray when its forward entry is before the sun.
function hit(dir, offset, radius, distance){
  const b=offset.dot(dir), c=offset.lengthSq()-radius*radius;
  if(c<=0)return true;
  const discriminant=b*b-c;
  if(b<=0 || discriminant<0)return false;
  return b-Math.sqrt(discriminant)<distance;
}
export function visibleSolarDisk(eye, sun, blockers, ring=null, sampleCount=32) {
  if(!finite(eye)||!finite(sun?.center)||!(sun.radius>0))return 1;
  const axis=sun.center.clone().sub(eye), distance=axis.length();
  if(distance<=sun.radius)return 1;
  axis.multiplyScalar(1/distance);
  const angular=Math.asin(Math.min(.999999,sun.radius/distance));
  const near=[];
  for(const b of blockers){
    if(b===sun||b.id==='sun'||!finite(b.center)||!(b.radius>0))continue;
    const offset=b.center.clone().sub(eye), d=offset.length();
    if(d<=b.radius)return 0;
    if(offset.dot(axis)<=0||d-b.radius>=distance)continue;
    const radiusAngle=Math.asin(Math.min(1,b.radius/d));
    const separation=Math.acos(T.MathUtils.clamp(offset.dot(axis)/d,-1,1));
    if(separation>radiusAngle+angular)continue;
    if(radiusAngle>=separation+angular && d<distance)return 0;
    near.push({offset,radius:b.radius});
  }
  const ringOffset=ring?.center?.clone().sub(eye);
  const canRing=ringOffset&&ring.sample&&finite(ring.normal)&&ring.normal.lengthSq()>.5&&ring.radius>0;
  if(!near.length&&!canRing)return 1;
  const x=new T.Vector3().crossVectors(axis,Math.abs(axis.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize();
  const y=new T.Vector3().crossVectors(axis,x);
  const dir=new T.Vector3(), cross=new T.Vector3(), span=Math.tan(angular);
  const n=sampleCount===16?16:32;
  let sum=0;
  for(let i=0;i<n;i++){
    const r=Math.sqrt((Math.floor(i/2)+.5)/(n/2))*span;
    const a=Math.floor(i/2)*2.399963229728653+(i%2)*Math.PI;
    dir.copy(axis).addScaledVector(x,r*Math.cos(a)).addScaledVector(y,r*Math.sin(a)).normalize();
    const b=distance*axis.dot(dir);
    const target=b-Math.sqrt(Math.max(0,b*b-distance*distance+sun.radius*sun.radius));
    if(near.some(p=>hit(dir,p.offset,p.radius,target)))continue;
    let transmission=1;
    if(canRing){
      const denom=ring.normal.dot(dir);
      const t=Math.abs(denom)>1e-7?ring.normal.dot(ringOffset)/denom:-1;
      if(t>0 && t<target){
        const rr=cross.copy(dir).multiplyScalar(t).sub(ringOffset).length()/ring.radius;
        if(rr>=1.24&&rr<=2.27)transmission=1-bound(ring.sample(rr)||0);
      }
    }
    sum+=transmission;
  }
  return bound(sum/n);
}
export function solarScreenWeight(camera, center) {
  const p=center.clone().applyMatrix4(camera.matrixWorldInverse);
  if(p.z>=0)return 0;
  p.applyMatrix4(camera.projectionMatrix);
  return 1-T.MathUtils.smoothstep(Math.max(Math.abs(p.x),Math.abs(p.y)),.92,1.12);
}
