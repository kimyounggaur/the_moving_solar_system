import * as T from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { SHIP_LENGTH } from '../flight.js';
export function createTrailBuffer({mobile=false}={}){
  const lifetime=mobile?1.2:2, interval=mobile?.05:1/30, capacity=mobile?25:61;
  const points=[], drift=new T.Vector3(), previous=new T.Vector3();
  let last=-Infinity, tick=null, key=null;
  function clear(){points.length=0;drift.set(0,0,0);last=-Infinity;tick=null;key=null;}
  function update({time,position,reference,epoch,allowed}){
    if(!allowed||!Number.isFinite(time)||!position||!reference||
       !Number.isFinite(position.lengthSq()+reference.lengthSq())){clear();return;}
    if(tick!==null&&(epoch!==key||time<tick||time-tick>.2||previous.distanceTo(position)>((time-tick)*25+.08)))clear();
    if(tick!==null)drift.addScaledVector(reference,time-tick);
    tick=time;key=epoch;previous.copy(position);
    while(points.length&&time-points[0].time>lifetime)points.shift();
    if(time-last<interval-1e-5)return;
    const local=position.clone().sub(drift), newest=points.at(-1);
    if(!newest||newest.position.distanceTo(local)>=SHIP_LENGTH*.05){
      points.push({time,position:local});last=time;
      if(points.length>capacity)points.shift();
    }
  }
  return {update,clear,points,drift,lifetime,capacity};
}
export function createFlightTrail(scene,{mobile=false}={}){
  const buffer=createTrailBuffer({mobile});
  const geo=new LineGeometry();
  // Create fixed-size instance arrays once. Reuse buffer attributes every draw.
  const max=buffer.capacity-1;
  geo.setPositions(new Float32Array((max+1)*3));
  geo.setColors(new Float32Array((max+1)*3));
  const mat=new LineMaterial({color:0xffffff,vertexColors:true,linewidth:2.1,transparent:true,
    opacity:.74,depthTest:true,depthWrite:false,toneMapped:false,worldUnits:false});
  mat.fragmentShader=mat.fragmentShader.replace('gl_FragColor = vec4( diffuseColor.rgb, alpha );',
    'gl_FragColor = vec4( .22, .79, 1., alpha * vColor.b );');
  const line=new Line2(geo,mat);line.frustumCulled=false;line.visible=false;
  line.name='Recent flight path (model reference frame)';scene.add(line);
  const p0=geo.attributes.instanceStart,p1=geo.attributes.instanceEnd,c0=geo.attributes.instanceColorStart,c1=geo.attributes.instanceColorEnd;
  const p=new T.Vector3(), q=new T.Vector3();
  const clear=()=>{buffer.clear();line.visible=false;geo.instanceCount=0;};
  return {clear,update(input){
    buffer.update(input);const points=buffer.points;
    line.visible=points.length>=2;geo.instanceCount=Math.max(0,points.length-1);
    for(let i=0;i<geo.instanceCount;i++){
      p.copy(points[i].position).add(buffer.drift);q.copy(points[i+1].position).add(buffer.drift);
      p0.setXYZ(i,p.x,p.y,p.z);p1.setXYZ(i,q.x,q.y,q.z);
      const a=Math.max(.02,1-(input.time-points[i].time)/buffer.lifetime);
      const b=Math.max(.02,1-(input.time-points[i+1].time)/buffer.lifetime);
      c0.setXYZ(i,.22*a,.79*a,a);c1.setXYZ(i,.22*b,.79*b,b);
    }
    p0.data.needsUpdate=true;c0.data.needsUpdate=true;
  },get visible(){return line.visible;},dispose(){clear();line.removeFromParent();geo.dispose();mat.dispose();}};
}
