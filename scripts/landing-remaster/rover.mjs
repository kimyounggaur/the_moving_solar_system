// Reduced deployment mesh derived from the project's NASA Mars 2020 GLB.
// Preserve moving reference frames exactly, merge only rigid descendants.
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {MeshoptSimplifier} from 'meshoptimizer';
import {model,steel,gold,carbon,ivory,glass,alloy} from './model-kit.mjs';

await MeshoptSimplifier.ready;
const pivot=/^(chassis|wheel_..|steer_..|bogie_[LR]|rocker_[LR]|mast_yaw|mast_pitch|mastcam-z|rimfax)$/;
export function rover(mobile) {
  const bytes=readFileSync(new URL('../../public/remaster/mars-2020-perseverance/mobile.glb',import.meta.url));
  const end=20+bytes.readUInt32LE(12);
  const data=JSON.parse(bytes.subarray(20,end));
  function read(i) {
    const a=data.accessors[i],v=data.bufferViews[a.bufferView];
    const Type=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
    if(v.byteStride||!Type)throw Error('Unexpected Mars rover buffer layout');
    return new Type(bytes.buffer,bytes.byteOffset+end+8+(v.byteOffset??0)+(a.byteOffset??0),a.count*(a.type==='SCALAR'?1:3));
  }
  const result=model('Perseverance',mobile);
  function visit(index,parent,base) {
    const n=data.nodes[index];
    const mat=base.clone().multiply(new T.Matrix4().compose(new T.Vector3(...(n.translation??[])),
      new T.Quaternion(...(n.rotation??[])),new T.Vector3(1,1,1)));
    if(pivot.test(n.name)){
      parent=parent.node(n.name,new T.Vector3().setFromMatrixPosition(mat).toArray(),'alloy',new T.Quaternion().setFromRotationMatrix(mat));
      mat.identity();
    }
    for(const p of data.meshes[n.mesh]?.primitives??[]) {
      const paint=data.materials[p.material]?.name??'';
      const tint=/brass|gold|foil|bronze/.test(paint)?gold:/glass|lens/.test(paint)?glass:
        /black|dark|spring/.test(paint)?carbon:/gunmetal|hub|grey/.test(paint)?steel:
        /wheel|suspension|rocker|bogie/.test(n.name)?alloy:ivory;
      const pos=read(p.attributes.POSITION);
      let ids=Uint32Array.from(read(p.indices));
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.BufferAttribute(pos.slice(),3));
      if(mobile && ids.length>90){
        // Weld across the old UV seams, retaining the original wheel extents.
        const keys=new Map();
        ids=ids.map(i=>{
          const key=[0,1,2].map(k=>Math.round(pos[3*i+k]*1e5)).join(',');
          if(!keys.has(key))keys.set(key,i);
          return keys.get(key);
        });
        const target=3*Math.floor(ids.length*.39/3);
        const [simplified]=MeshoptSimplifier.simplify(ids,pos,3,target,.045);
        if(simplified.length)ids=simplified;
      }
      geo.setIndex(new T.BufferAttribute(ids,1));
      geo.applyMatrix4(mat);
      geo.computeVertexNormals();
      parent.add(geo,tint);
    }
    for(const child of n.children??[])visit(child,parent,mat);
  }
  for(const i of data.scenes[0].nodes)visit(i,result,new T.Matrix4());
  return result;
}
