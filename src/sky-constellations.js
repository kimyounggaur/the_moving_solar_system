import * as THREE from 'three';
import { sceneDirection, readPoint } from './sky-stars.js';

import { zodiac, koNames } from './sky-names.js';
export { zodiac, koNames };

export function decodeLines(data) {
  const ids=Object.keys(koNames).sort();
  const view=new DataView(data.buffer??data,data.byteOffset??0,data.byteLength);
  let offset=0;
  const groups=[];
  while(offset<view.byteLength) {
    const id=ids[view.getUint8(offset++)], n=view.getUint8(offset++);
    if(!id || !n) throw Error('Invalid group');
    const paths=Array.from({length:n},()=>{
      const count=view.getUint8(offset++);
      if(count<2) throw Error('Incomplete path');
      return Array.from({length:count},()=>{
        const {ra,dec}=readPoint(view,offset);
        offset+=4;
        return sceneDirection(ra,dec);
      });
    });
    const center=paths.flat().reduce((p,d)=>p.add(d),new THREE.Vector3()).normalize();
    groups.push({id, name:koNames[id], highlight:zodiac.includes(id), paths, center});
  }
  if(groups.length!==89 || offset!==3900) throw Error('Incomplete constellation file');
  return groups;
}

function makeLines(groups) {
  const pos=[],end=[],sides=[],emphasis=[];
  for (const group of groups) for (const path of group.paths) for(let i=1;i<path.length;i++){
    // Two triangles per segment, not WebGL lineWidth (unsupported on many mobile GPUs).
    for(const corner of [0,1,2,2,1,3]){
      pos.push(...path[i-1].toArray());
      end.push(...path[i].toArray());
      sides.push(corner>>1,corner%2?1:-1);
      emphasis.push(group.highlight?1:0);
    }
  }
  const geometry=new THREE.BufferGeometry();
  for(const [name,values,size] of [['position',pos,3],['endPoint',end,3],['edge',sides,2],['emphasis',emphasis,1]])
    geometry.setAttribute(name,new THREE.Float32BufferAttribute(values,size));
  const material=new THREE.ShaderMaterial({
    uniforms:{viewportSize:{value:new THREE.Vector2()}}, transparent:true, depthWrite:false, side:THREE.DoubleSide,
    vertexShader:`attribute vec3 endPoint;
      attribute vec2 edge;
      attribute float emphasis;
      varying float v;
      uniform vec2 viewportSize;
      void main() {
        v=emphasis;
        vec3 a=mat3(viewMatrix)*position;
        vec3 b=mat3(viewMatrix)*endPoint;
        vec4 p=projectionMatrix*vec4(a,1.);
        vec4 q=projectionMatrix*vec4(b,1.);
        vec2 d=(p.xy*q.w-q.xy*p.w)*viewportSize;
        vec2 n=vec2(-d.y,d.x)/max(.0001,length(d));
        gl_Position=mix(p,q,edge.x);
        gl_Position.xy+=edge.y*n*(.95+v*.55)*gl_Position.w/viewportSize;
        gl_Position.z=gl_Position.w*.9999999;
      }`,
    fragmentShader:`varying float v;
      void main() {gl_FragColor=mix(vec4(.45,.68,.95,.34),vec4(1.,.8,.47,.56),v);}`,
  });
  material.forceSinglePass=true;
  const mesh=new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=-1001;
  return mesh;
}

export async function createConstellations(parent,layout) {
  const response=await fetch('./sky/lines.bin');
  if(!response.ok) throw Error('Unable to read lines');
  const groups=decodeLines(await response.arrayBuffer()).sort((a,b)=>Number(b.highlight)-Number(a.highlight));
  const mesh=makeLines(groups);
  parent.add(mesh);
  const layer=document.createElement('div');
  layer.className='sky-name-layer';
  layer.style.cssText='pointer-events:none;position:fixed;inset:0;overflow:hidden;z-index:2';
  layer.setAttribute('aria-hidden','true');
  for(const group of groups) {
    const el=group.label=document.createElement('span');
    el.hidden=true;
    el.textContent=group.name;
    el.style.cssText='position:absolute;white-space:nowrap;font-size:13px;text-shadow:0 1px 3px #00101a;color:'+(group.highlight?'#ffe4b4':'#aed2f2');
    layer.append(el);
  }
  document.body.append(layer);
  const vec=new THREE.Vector3(), sunVec=new THREE.Vector3();
  const overlap=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
  mesh.onBeforeRender=(renderer,scene,camera)=>{
    mesh.material.uniforms.viewportSize.value.set(innerWidth,innerHeight);
    const {blocked,labels,sun}=layout();
    const bounds=blocked.slice();
    for(const {el,width} of labels) {
      const x=parseFloat(el.style.left),y=parseFloat(el.style.top);
      if(el.style.display!=='none' && Number.isFinite(x+y)) bounds.push({left:x-width/2-6,right:x+width/2+6,top:y-18,bottom:y+18});
    }
    const origin=camera.getWorldPosition(vec);
    sun.getWorldPosition(sunVec).sub(origin);
    const cutoff=Math.sqrt(Math.max(0,1-(sun.geometry.parameters.radius/sunVec.length())**2));
    sunVec.normalize();
    for (const {label,center,name} of groups) {
      vec.copy(center).transformDirection(camera.matrixWorldInverse);
      if(vec.z>=0 || center.dot(sunVec)>cutoff){label.hidden=true;continue;}
      vec.applyMatrix4(camera.projectionMatrix);
      const w=name.length*14+10,x=(vec.x+1)*innerWidth/2, y=(1-vec.y)*innerHeight/2+10;
      const box={left:x-w/2, right:x+w/2, top:y-4, bottom:y+21};
      label.hidden=box.left<0 || box.right>innerWidth || box.top<0 || box.bottom>innerHeight || bounds.some(r=>overlap(r,box));
      if(label.hidden) continue;
      bounds.push(box);
      label.style.transform='translate('+Math.round(box.left+5)+'px,'+Math.round(y)+'px)';
    }
  };
  return {
    show(enabled){ mesh.visible=enabled; layer.hidden=!enabled; },
    dispose(){ mesh.removeFromParent(); mesh.material.dispose();mesh.geometry.dispose();layer.remove(); },
  };
}
