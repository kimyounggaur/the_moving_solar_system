import * as THREE from 'three';
import { drawLandingGround } from '../remaster/ground-art.js';
import { gravity } from '../landing-core.js';
import { frameHeight, smooth01 } from './path.js';
import { shadowOffset } from './camera.js';
import { graphicsEnabled } from '../../graphics/config.js';

const clamp = THREE.MathUtils.clamp;
const crater=(x,z,cx,cz,r,depth) => {
  const u=Math.hypot(x-cx,z-cz)/r;
  return u<1.4 ? -depth*Math.max(0,1-u*u)+depth*.38*Math.exp(-(((u-1)/.13)**2)) : 0;
};
const grooves=(x,z,f=.04) => Math.sin((x+z*.31)*f + Math.sin(z*.015)*1.4);
export function terrainSample(card,x,z) {
  const d=Math.hypot(x,z), flatten=smooth01((d-18)/38);
  const seed=[...card.id].reduce((s,c)=>s+c.charCodeAt(0),0)*.017;
  let h=2.1*Math.sin(x*.019+seed)*Math.cos(z*.023-seed)+.6*Math.sin((x+z)*.09), tone=.0;
  switch(card.id) {
    case 'mercury': h+=crater(x,z,105,105,57,13)+crater(x,z,-230,-180,143,28); tone=h*.019; break;
    case 'io': {
      const r=Math.hypot(x-280,z+450);
      const cone=Math.max(0,1-r/160);
      h+=58*cone-18*Math.exp(-((r/21)**2));
      tone=.28*Math.sin(x*.009+Math.sin(z*.02)*2); break;
    }
    case 'europa': {
      const y=grooves(x,z,.054), vein=Math.exp(-Math.abs(y)*14);
      h-=.95*vein; tone=-.50*vein+.12*Math.sin(z*.023); break;
    }
    case 'ganymede': h+=5*grooves(x,z,.027); tone=.35*(Math.tanh((x+z*.4)/60))+.12*grooves(x,z); break;
    case 'callisto': h+=crater(x,z,86,-93,53,10)+crater(x,z,-124,106,79,16)+crater(x,z,99,250,42,6)+crater(x,z,-390,-320,164,24); tone=h*.017; break;
    case 'enceladus': {const vein=Math.exp(-Math.abs(grooves(x,z,.022))*8); h-=3.6*vein; tone=-.48*vein+.12; break;}
    case 'pluto': {const cells=Math.cos(x*.033)+Math.cos(z*.031)+Math.cos((x+z)*.024); h+=1.9*Math.sin(cells); tone=.18*cells; break;}
    case 'charon': h+=7*grooves(x,z,.013)+crater(x,z,180,180,54,11); tone=.23*Math.sin((x-z)*.009); break;
    case 'phobos': h+=4.4*grooves(x,z,.038)+crater(x,z,120,100,75,15); tone=.17*grooves(x,z,.038); break;
    case 'deimos': h*=.5; h+=.9*Math.sin((x-z)*.008); tone=.13*Math.sin((x-z)*.015); break;
    case 'earth': h*=.52; tone=.10*Math.sin(x*.019)*Math.cos(z*.018); break;
    case 'mars': h+=6*Math.sin(x*.007)*Math.cos(z*.008)+crater(x,z,-640,-410,245,40); tone=.19*Math.sin(x*.016+z*.009); break;
    case 'titan': h*=.33; tone=.12*Math.cos((x-z)*.041); break;
    default: break;
  }
  const curve=d*d/(2*card.radius);
  return {height:flatten*h-curve*flatten,tone:clamp(tone,-1,1)};
}

export function buildSurface(world,card,mobile,remaster) {
  if (remaster?.ground) return drawLandingGround(world,card,mobile,remaster);
  const group=new THREE.Group();group.name='terrain patch '+card.id;world.add(group);
  const size=card.mode==='dock'?1800:4200, cells=mobile?96:144;
  const geom=new THREE.PlaneGeometry(size,size,cells,cells).rotateX(-Math.PI/2);
  const pos=geom.attributes.position;
  const colors=new Float32Array(pos.count*3);
  const base=new THREE.Color(card.ground.base), dark=new THREE.Color(card.ground.dark), light=new THREE.Color(card.ground.light);
  const c=new THREE.Color();
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),q=terrainSample(card,x,z);
    pos.setY(i,q.height);
    const grit=.13*Math.sin(x*1.17+z*2.41)*Math.sin(x*.731-z*1.151);
    const tone=clamp(q.tone+grit,-1,1);
    c.copy(base).lerp(tone<0?dark:light,Math.abs(tone));
    c.toArray(colors,3*i);
  }
  // Dedicated finely sampled deck preserves the actual contact plane and
  // allows readable grooves/pebbles near the craft at mobile LOD. The
  // surrounding coarse mesh reaches the horizon.
  const inner=new THREE.PlaneGeometry(360,360,mobile?82:122,mobile?82:122).rotateX(-Math.PI/2);
  const pp=inner.attributes.position, cc=new Float32Array(pp.count*3);
  for(let i=0;i<pp.count;i++){
    const x=pp.getX(i),z=pp.getZ(i),q=terrainSample(card,x,z);
    pp.setY(i,q.height+.006*smooth01(Math.hypot(x,z)/20));
    const grit=.10*Math.sin(x*2.17+z*.634)+.05*Math.sin(x*3.4-z*1.7);
    const tone=clamp(q.tone+grit,-1,1);
    c.copy(base).lerp(tone<0?dark:light,Math.abs(tone)).toArray(cc,3*i);
  }
  geom.setAttribute('color',new THREE.BufferAttribute(colors,3)); geom.computeVertexNormals();
  inner.setAttribute('color',new THREE.BufferAttribute(cc,3)); inner.computeVertexNormals();
  // Remove coarse triangles wholly under the finer patch (no flicker).
  const coarseIndex=geom.index.array, kept=[];
  for(let i=0;i<coarseIndex.length;i+=3){
    const covered=[coarseIndex[i],coarseIndex[i+1],coarseIndex[i+2]].every(v=>Math.abs(pos.getX(v))<165&&Math.abs(pos.getZ(v))<165);
    if(!covered)kept.push(coarseIndex[i],coarseIndex[i+1],coarseIndex[i+2]);
  }
  geom.setIndex(kept);
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:card.id==='europa'?.72:.95});
  group.add(new THREE.Mesh(geom,mat),new THREE.Mesh(inner,mat));
  let seed=[...card.id].reduce((s,c)=>Math.imul(s,31)+c.charCodeAt(0),1);
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const count=mobile?card.mobileRocks:card.rocks;
  const stones=new THREE.InstancedMesh(card.id==='titan'?new THREE.IcosahedronGeometry(1,1):new THREE.DodecahedronGeometry(1),
    new THREE.MeshStandardMaterial({roughness:.96,color:0xffffff,flatShading:card.id!=='titan'}),count);
  const transform=new THREE.Object3D();
  for(let i=0;i<count;i++){
    const a=random()*Math.PI*2,r=21+random()**1.9*245,x=Math.sin(a)*r,z=Math.cos(a)*r;
    const rockSize=card.id==='titan'?.14+random()**2*.56:.18+random()**2.8*2.2;
    transform.position.set(x,terrainSample(card,x,z).height+rockSize*.25+.006,z);
    transform.rotation.set(random()*.7,random()*6,random()*.3);
    transform.scale.set(rockSize,rockSize*(.38+random()*.4),rockSize*(.65+random()*.55));
    transform.updateMatrix(); stones.setMatrixAt(i,transform.matrix); stones.setColorAt(i,c.copy(dark).lerp(light,random()*.72));
  }
  group.add(stones);
  return {group,heightAt:(x,z)=>terrainSample(card,x,z).height+.006*smooth01(Math.hypot(x,z)/20),stones};
}

export function makeSurfaceEffects(world,vessel,card,sun,heightAt,mobile,remaster) {
  const projected=remaster?.ground?.updateShadow;
  const contactEnhanced=!!projected&&graphicsEnabled('contactShade',card.id);
  const actualFeet=contactEnhanced?[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]:undefined;
  const shadeMat = new THREE.MeshBasicMaterial({color:new THREE.Color(card.ground.dark).multiplyScalar(.35),side:THREE.DoubleSide});
  const shade = new THREE.Group(); shade.name='projected contact silhouette'; world.add(shade);
  const parts=new Map();
  // Only the vessel/gear silhouettes; no dust, glowing jets or parachute.
  if (!projected) vessel.traverse(node=>{
    if(!node.isMesh||node.material?.transparent||node.material?.isShaderMaterial||node.name.includes('nozzle'))return;
    if(node.parent?.name==='Ship plasma thrusters')return;
    if(node.name.includes('parachute')||node.name==='radio dish')return;
    const copy=new THREE.Mesh(node.geometry,shadeMat); copy.matrixAutoUpdate=false; copy.frustumCulled=false;
    shade.add(copy); parts.set(node,copy);
  });
  const matrix = new THREE.Matrix4();
  const skyValid=sun.y>0;
  const count=mobile?Math.min(140,card.mobileRocks*2):Math.min(230,card.rocks*2);
  const particles=new Float32Array(count*3), velocities=new Float32Array(count*3), ages=new Float32Array(count);
  let seed=17713; const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<count;i++){
    const angle=random()*Math.PI*2, speed=2+random()*7;
    velocities.set([Math.cos(angle)*speed,.8+random()*2.2,Math.sin(angle)*speed],i*3);
    ages[i]=random();
  }
  const particleGeometry=new THREE.BufferGeometry();
  particleGeometry.setAttribute('position',new THREE.BufferAttribute(particles,3).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.PointsMaterial({color:new THREE.Color(card.ground.light),size: .13,transparent:true,
    opacity:.35,depthWrite:false,sizeAttenuation:true});
  const dust=new THREE.Points(particleGeometry,material);dust.name='surface ejecta';dust.frustumCulled=false;
  world.add(dust);
  const g=gravity(0,card), dustStrength=card.mode==='dock'?.25:card.id==='europa'||card.id==='enceladus'?.5:1;
  const base=heightAt(0,0), sx=skyValid?sun.x/Math.max(.035,sun.y):0, sz=skyValid?sun.z/Math.max(.035,sun.y):0;
  let lastJet=0,coast=0,lastTime=0;
  function update(view) {
    const h=frameHeight(view),delta=shadowOffset(h,sun);
    shade.visible=skyValid&&delta&&h<55&&!(view.phase==='approach'||view.phase==='departure');
    if(shade.visible){
      // Planar projection is restricted to the near pad; distant cast
      // shadows are deliberately suppressed on rough terrain.
      matrix.set(1,-sx,0,0, 0,0,0,base+.017, 0,-sz,1,0, 0,0,0,1);
      vessel.updateWorldMatrix(true,true);
      for(const [node,copy] of parts){
        let visible=true;for(let n=node;n&&n!==vessel;n=n.parent)visible&&=n.visible;
        copy.visible=visible;
        copy.matrix.multiplyMatrices(matrix,node.matrixWorld);
        copy.matrix.elements[13]=heightAt(copy.matrix.elements[12],copy.matrix.elements[14])+.017;
        copy.matrixWorldNeedsUpdate=true;
      }
    }
    const jet = (card.thrust>0 && card.id!=='titan' && !(card.mode==='dock'&&view.dockCommand>0))
      ? (view.power??0)*(1-smooth01(h/11)) : 0;
    if(contactEnhanced){
      const nodes=remaster.ground.graphicsContactNodes;
      const visible = h<55&&!(view.phase==='approach'||view.phase==='departure');
      // The rig lives in the current local landing surface while descending.
      // Ignore hidden/stowed supports and read their exact bottom transforms.
      if(visible&&nodes){
        vessel.updateWorldMatrix(true,true);
        for(let i=0;i<3;i++){
          const n=nodes[i];
          let shown=!!n;
          for(let p=n;p&&p!==vessel;p=p.parent) shown=shown&&p.visible;
          if(shown) n.getWorldPosition(actualFeet[i]);
          else actualFeet[i].set(NaN,NaN,NaN);
        }
      }
      projected(h,jet,visible,nodes?actualFeet:[]);
    } else projected?.(h,jet,shade.visible);
    const contact = view.phase!=='touchdown'||card.id==='titan' ? 0 : .72*(1-smooth01((view.time??0)/1.05));
    const now=view.sceneTime??view.time??0;
    if (now<lastTime || view.reduced || h>12) { lastJet=0; coast=0; }
    if (jet>.01) { lastJet=jet; coast=0; }
    else coast+=Math.max(0,now-lastTime);
    lastTime=now;
    const fading=lastJet*(1-smooth01(coast/.75));
    const intensity = dustStrength*Math.max(jet,contact,fading);
    dust.visible = intensity>.008&&!view.reduced;
    if(!dust.visible)return;
    material.opacity=.47*intensity;
    for(let i=0;i<count;i++){
      const j=i*3;
      const t=contact>Math.max(jet,fading) ? Math.max(0,view.time??0)*(.5+ages[i]*.5)
        : ((now-coast)*.9+ages[i])%1+coast;
      const x=velocities[j]*t+Math.sign(velocities[j])*2.35;
      const z=velocities[j+2]*t;
      particles[j]=x;particles[j+2]=z;
      const ballistic=velocities[j+1]*t-g*t*t*.5;
      particles[j+1]=heightAt(x,z)+(ballistic<0||t>1?-.6:.055+ballistic);
    }
    particleGeometry.attributes.position.needsUpdate=true;
  }
  return {update,shade,dust,dispose(){shade.removeFromParent();shadeMat.dispose();dust.removeFromParent();particleGeometry.dispose();material.dispose();}};
}

// Small emissive remote plume in a didactic scene: never linked to the ship.
export function makeRemotePlume(world,card,mobile,heightAt,remaster) {
  if(!['io','enceladus'].includes(card.id))return ()=>{};
  const p=remaster?.ground?.plume;
  const fallback=card.id==='io'?{x:280,z:-450}:{x:-450,z:-260};
  const {x,z}=p??remaster?.ground?.toLocal(fallback.x,fallback.z)??fallback;
  const count=mobile?72:140;
  const positions=new Float32Array(count*3), geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  const mat=new THREE.PointsMaterial({color:card.id==='io'?0xe3a56b:0xc4e9f5,size:card.id==='io'?2.2:3,transparent:true,opacity:.48,depthWrite:false});
  const dots=new THREE.Points(geo,mat);dots.frustumCulled=false;world.add(dots);const base=p?.y??heightAt(x,z);
  return view=>{
    dots.visible=true;
    const t=view.reduced?0:view.sceneTime??view.time??0;
    for(let i=0;i<count;i++){
      const life=((i/count+t*.31)%1)*2,angle=i*2.39996;
      const r=life*(card.id==='io'?12:5);
      positions[i*3]=x+r*Math.cos(angle);positions[i*3+1]=base+life*37-life*life*13;positions[i*3+2]=z+r*Math.sin(angle);
    }
    geo.attributes.position.needsUpdate=true;
  };
}
