import * as T from 'three';
import { drawExpeditionGround } from '../../landing/remaster/ground-art.js';
import { makeGasClouds } from '../../landing/remaster/rig-clouds.js';
import { graphicsEnabled } from '../../graphics/config.js';
import { hashString, mulberry32 } from '../core/random';
import type { StageMount } from './types';

function regolith(seed:number) {
  const random=mulberry32(seed);
  const n=128;
  const pixels=new Uint8Array(n*n*4);
  for(let i=0;i<pixels.length;i+=4) {
    const grain=Math.floor(242+random()*13-53*random()**5);
    pixels.set([grain,grain,grain,255],i);
  }
  const map=new T.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.anisotropy=2;
  map.needsUpdate=true;
  return map;
}

function axis(limit:number, fine:number) {
  const result=[0];
  for (let v=0; v<limit;) {
    v=Math.min(limit,v+(v<6?fine:v<46?1:v<82?2:4));
    result.push(v);
  }
  return [...result.slice(1).reverse().map(n=>-n),...result];
}

export function buildGround(scene:T.Scene, {card,site,terrain,rig,cloudHandoff}:StageMount, low:boolean, track:boolean) {
  const random=mulberry32(hashString(site.id));
  const {dark,base,light}=card.ground;
  const dusk=new T.Color(dark), noon=new T.Color(light), soil=new T.Color(base);
  const dummy=new T.Object3D();
  if(rig==='probe' && (terrain.remasterPart||graphicsEnabled('cloudFlow',card.bodyId))) {
    const mobile=low||(graphicsEnabled('cloudFlow',card.bodyId)&&(matchMedia('(pointer:coarse)').matches||Math.min(innerWidth,innerHeight)<=768));
    const clouds=makeGasClouds(scene,card.bodyId,mobile,true,cloudHandoff);
    return (depth:number,height:number,pressure=1,reduced=false,dt=0) => {
      clouds.update({depth,height,pressure,reduced,dt,sceneTime:depth*.003});
    };
  }
  if(rig==='probe') {
    // Layered cloud banks move past the capsule. There is no surface plane.
    const clouds=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
      new T.MeshLambertMaterial({color:0xffffff,transparent:true,opacity:.32,depthWrite:false}),low?68:132);
    for(let i=0;i<clouds.count;i++){
      const theta=random()*Math.PI*2, radius=15+random()*50;
      dummy.position.set(Math.cos(theta)*radius,random()*110-55,Math.sin(theta)*radius);
      dummy.scale.set(5+random()*11,1+random()*3,5+random()*11);
      dummy.rotation.set(0,theta,random()*.2);
      dummy.updateMatrix();
      clouds.setMatrixAt(i,dummy.matrix);
      clouds.setColorAt(i,dusk.clone().lerp(noon,random()));
    }
    const material=clouds.material;
    // Close particles and distant cloud banks move at distinct visual rates.
    // Both are atmospheric markers, not a ground surface or measured winds.
    const points=low?100:240, positions=new Float32Array(points*3);
    for(let i=0;i<points;i++){
      positions.set([(random()-.5)*25,(random()-.5)*34,(random()-.5)*25],i*3);
    }
    const particles=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(positions.slice(),3)),new T.PointsMaterial({color:noon,size:.12,transparent:true,opacity:0,depthWrite:false}));
    particles.frustumCulled=false;
    scene.add(clouds,particles);
    return (depth:number,y:number,pressure=1) => {
      clouds.position.y=y+depth*.05%30-15;
      const deep=T.MathUtils.clamp(Math.log(Math.max(1,pressure))/Math.log(20),0,1);
      material.opacity=.26+deep*.26;
      particles.material.opacity=.22*T.MathUtils.smoothstep(pressure,2,5)*(1-.7*deep);
      const a=particles.geometry.attributes.position;
      for(let i=0;i<points;i++) {
        const dy=((positions[i*3+1]+depth*.014)%34+34)%34;
        a.setY(i,dy-17+y);
      }
      // Preserve deterministic base coordinates while updating the attribute.
      a.needsUpdate=true;
    };
  }
  if (!track && terrain.remasterSnapshot && terrain.remasterField) {
    drawExpeditionGround(scene,terrain,card.ground,low);
    return null;
  }
  const xs=axis(120,.25), zs=axis(100,.5);
  const g=new T.BufferGeometry();
  const points:number[]=[], colors:number[]=[], indices:number[]=[], uv:number[]=[];
  const grain=new T.Color();
  for(let j=0;j<zs.length;j++) for(let i=0;i<xs.length;i++) {
    const x=xs[i], z=zs[j], y=terrain.height(x,z);
    points.push(x,y,z);
    uv.push(x/3,z/3);
    const factor=.53+.16*Math.sin(x*.42+z*.27)+.12*Math.cos(z*.83-x*.14)+.23*(random()-.5);
    grain.copy(dusk).lerp(soil,Math.min(1,factor*1.7)).lerp(noon,Math.max(0,factor-.44));
    if(track && Math.abs(x)<=3.5){
      grain.lerp(noon,.16);
      if(Math.abs(x)>3.24) grain.copy(dusk);
      if(Math.abs(z)<1.9&&j%3===1) grain.set(0xfdf6da);
    }
    colors.push(grain.r,grain.g,grain.b);
    if(i&&j) {
      const p=j*xs.length+i, q=p-xs.length;
      indices.push(q-1,p-1,q, q,p-1,p);
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,map:regolith(hashString(site.id))}));
  mesh.name='terrain';
  scene.add(mesh);

  const pebbles=low?850:1800;
  const rocks=new T.InstancedMesh(new T.IcosahedronGeometry(1,card.bodyId==='titan'?1:0),
    new T.MeshLambertMaterial({color:0xffffff}),pebbles+terrain.rocks.length);
  for(let i=0;i<rocks.count;i++){
    const boulder=terrain.rocks[i];
    const spread=i<pebbles*.4?18:94;
    let x=boulder?.x??(random()*2-1)*spread;
    const z=boulder?.z??(random()*2-1)*spread;
    if(track && Math.abs(x)<3.6) x=Math.sign(x||1)*4;
    const r=boulder?.r??(.022+random()**3*.12);
    dummy.position.set(x,terrain.height(x,z)+r*.17,z);
    dummy.scale.set(r,r*(.43+random()*.36),r*(.68+random()*.4));
    dummy.rotation.set(random()*.35,random()*Math.PI,random()*.47);
    dummy.updateMatrix(); rocks.setMatrixAt(i,dummy.matrix);
    rocks.setColorAt(i,grain.copy(dusk).lerp(noon,.16+random()*.67));
  }
  scene.add(rocks);
  // Extend the scenery from the last playable sample to the horizon. These
  // silhouettes sit outside the terrain bounds and are never used by physics.
  const ridge=new T.BufferGeometry(), ring:number[]=[], faces:number[]=[];
  const steps=180;
  for(let i=0;i<=steps;i++) {
    const a=2*Math.PI*i/steps;
    const x=Math.cos(a), z=Math.sin(a);
    const distance=Math.min(120/Math.abs(x),100/Math.abs(z));
    const y=terrain.height(x*distance,z*distance);
    const crest=4+2*Math.sin(a*7)+8*Math.sin(a*3)**4+random()*3;
    ring.push(x*distance,y-.42,z*distance,x*distance,y+.18,z*distance,x*(distance+71),y+crest,z*(distance+71));
    if(i) {
      const k=i*3;
      faces.push(k-3,k,k+1,k-3,k+1,k-2,k-2,k+1,k+2,k-2,k+2,k-1);
    }
  }
  ridge.setAttribute('position',new T.Float32BufferAttribute(ring,3));ridge.setIndex(faces);ridge.computeVertexNormals();
  scene.add(new T.Mesh(ridge,new T.MeshLambertMaterial({color:soil.clone().lerp(dusk,.24),side:T.DoubleSide})));
  return null;
}

export function groundShadow() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d')!;
  const color=ctx.createRadialGradient(48,48,0,48,48,48);
  color.addColorStop(0,'#080914dd');color.addColorStop(.52,'#08091477');color.addColorStop(1,'#08091400');
  ctx.fillStyle=color;ctx.fillRect(0,0,96,96);
  const mesh=new T.Mesh(new T.PlaneGeometry(2.94,3.22).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-5}));
  return mesh;
}
