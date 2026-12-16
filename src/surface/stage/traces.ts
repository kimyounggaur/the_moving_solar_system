import * as T from 'three';
import type { Location, StageView } from './types';

/** Allocate GPU buffers once, then change just their visible ranges. */
export function makeTraces(scene:T.Scene, low:boolean) {
  const dots=new T.BufferGeometry(), path=new T.BufferGeometry();
  const dust=new T.BufferAttribute(new Float32Array((low?220:420)*3),3).setUsage(T.DynamicDrawUsage);
  const trail=new T.BufferAttribute(new Float32Array(384*3),3).setUsage(T.DynamicDrawUsage);
  dots.setAttribute('position',dust); path.setAttribute('position',trail);
  const particles=new T.Points(dots,new T.PointsMaterial({
    color:0xffe5aa, size:low?3:4, sizeAttenuation:false, toneMapped:false,
  }));
  const route=new T.Line(path,new T.LineBasicMaterial({
    color:0x74efde, transparent:true, opacity:.78, toneMapped:false,
  }));
  // A moving cloud must not be culled against a stale bounding sphere.
  route.frustumCulled=particles.frustumCulled=false;
  scene.add(particles,route);
  return (view:StageView,trace:Location[],changed:boolean)=>{
    const batch=view.dust??[];
    const count=Math.min(batch.length,dust.count);
    for(let i=0;i<count;i++) dust.setXYZ(i,batch[i].x,batch[i].y+.014,batch[i].z);
    dust.needsUpdate=count>0;
    dots.setDrawRange(0,count);
    if(changed) {
      for(let i=0;i<trace.length;i++) trail.setXYZ(i,trace[i].x,trace[i].y+.043,trace[i].z);
      trail.needsUpdate=true;
      path.setDrawRange(0,trace.length);
    }
  };
}
