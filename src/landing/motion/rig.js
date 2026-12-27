import * as THREE from 'three';
import { frameHeight, gearExtension, impactCompression, smooth01 } from './path.js';

const up = new THREE.Vector3(0, 1, 0);
const middle = new THREE.Vector3(), delta = new THREE.Vector3();

function link(mesh, a, b, radius=1) {
  delta.copy(b).sub(a);
  mesh.position.copy(middle.copy(a).add(b).multiplyScalar(.5));
  mesh.quaternion.setFromUnitVectors(up,delta.clone().normalize());
  mesh.scale.set(radius, Math.max(.001,delta.length()), radius);
}

function part(parent, geometry, material, name, x=0,y=0,z=0) {
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = name; mesh.position.set(x,y,z); parent.add(mesh);
  return mesh;
}

// Synchronous articulated fallback is an actual three-foot assembly. The
// optional lunar GLB remains used for the bespoke Moon scene.
export function makeLandingRig(vessel, card) {
  const group = new THREE.Group(); group.name = 'landing hardware'; vessel.add(group);
  const metal = new THREE.MeshStandardMaterial({color:0xc7c8cb,metalness:.65,roughness:.45});
  const dark = new THREE.MeshStandardMaterial({color:0x39434b,metalness:.45,roughness:.8});
  const gold = new THREE.MeshStandardMaterial({color:0xc7a365,metalness:.65,roughness:.44});
  const rod = new THREE.CylinderGeometry(1,1,1,12);
  const base = new THREE.CylinderGeometry(.52,.65,.13,16);
  const knuckle = new THREE.SphereGeometry(.17,10,8);
  const finger = new THREE.BoxGeometry(.15,.48,.24);
  const padColor = new THREE.MeshStandardMaterial({color:0x66717b,metalness:.75,roughness:.62});
  const points = [[0,-2.35,0,-3.65],[2.74,2.55,3.65,3.25],[-2.74,2.55,-3.65,3.25]];
  const legs = points.map(([x,z,fx,fz],i) => {
    const mount = new THREE.Vector3(x,2.45,z), foot = new THREE.Vector3();
    const top = part(group,knuckle,gold,'hinge '+i,x,2.45,z);
    const shaft = part(group,rod,metal,'strut '+i);
    const piston = part(group,rod,gold,'shock piston '+i);
    const brace = part(group,rod,dark,'cross brace '+i);
    const pad = part(group,base,padColor,'foot pad '+i);
    const clampRoot = new THREE.Group(); pad.add(clampRoot);
    const claws = card.mode==='dock' ? [-1,1].map(side=>{
      const pivot = new THREE.Group(); pivot.position.set(side*.46,.03,0); clampRoot.add(pivot);
      const jaw = part(pivot,finger,gold,'clamp jaw',0,.18,0);
      const toe = part(pivot,new THREE.BoxGeometry(.30,.10,.24),dark,'clamp toe',-.07*side,.38,0);
      return {pivot,side,jaw,toe};
    }) : [];
    return {mount,foot,top,shaft,piston,brace,pad,fx,fz,claws};
  });
  const mid = new THREE.Vector3(), cross = new THREE.Vector3(), from = new THREE.Vector3();
  function update(view) {
    const extension = gearExtension(view,card.mode==='dock');
    const compression = impactCompression(view,card);
    const lock = THREE.MathUtils.clamp(view.lock01 ?? (view.locked ? smooth01((view.time ?? 0)/.5) : 0),0,1);
    group.visible = extension > .005;
    for (const leg of legs) {
      from.copy(leg.mount); from.y -= compression;
      leg.top.position.copy(from);
      leg.foot.set(THREE.MathUtils.lerp(leg.mount.x*.8,leg.fx,extension),
        THREE.MathUtils.lerp(2.0,.065,extension),THREE.MathUtils.lerp(leg.mount.z,leg.fz,extension));
      leg.pad.position.copy(leg.foot);
      mid.copy(from).lerp(leg.foot,.58);
      link(leg.shaft,from,mid,.13);
      link(leg.piston,mid,leg.foot,.085);
      cross.copy(from); cross.x*=.62; cross.z*=.75; cross.y-=.4;
      link(leg.brace,cross,mid,.065);
      for (const {pivot,side} of leg.claws) pivot.rotation.z = -side*THREE.MathUtils.lerp(.72,.06,lock);
    }
  }
  return {group, legs, update};
}

export function makeParachute(vessel) {
  const group = new THREE.Group(); group.name = 'inflating canopy'; vessel.add(group);
  const geometry = new THREE.SphereGeometry(1,48,18,0,Math.PI*2,0,Math.PI/2);
  // Alternating cream and rescue-orange panels, with a gold band at the rim.
  const pos = geometry.attributes.position;
  const rgb = [], a=new THREE.Color(0xf5e9cb), b=new THREE.Color(0xbe5d27), rim=new THREE.Color(0xf3b661);
  for(let i=0;i<pos.count;i++){
    const sector=Math.floor((Math.atan2(pos.getZ(i),pos.getX(i))+Math.PI)*8/Math.PI);
    const c = pos.getY(i)<.13 ? rim : sector%2 ? a:b;
    rgb.push(c.r,c.g,c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb,3));
  const fabric = part(group,geometry,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.9}),'parachute fabric');
  const lineGeometry = new THREE.BufferGeometry();
  const lines = new Float32Array(8*6);
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(lines,3).setUsage(THREE.DynamicDrawUsage));
  const cords = new THREE.LineSegments(lineGeometry,new THREE.LineBasicMaterial({color:0xece2cd,transparent:true,opacity:.88})); cords.frustumCulled=false;
  group.add(cords);
  function update(view) {
    const raw = THREE.MathUtils.clamp(view.canopy01 ?? (view.parachute ? 1 : 0),0,1);
    let deployed=raw, collapse=0;
    if (view.phase === 'approach' || view.phase === 'departure') deployed=0;
    if (view.phase === 'touchdown') collapse=view.reduced ? 1 : smooth01((view.time??0)/1.1);
    if (view.phase === 'surface' || view.phase === 'result') collapse=1;
    if (view.phase === 'takeoff') collapse=1;
    group.visible=deployed>.003;
    if(!group.visible)return;
    const open = smooth01((deployed-.30)/.70), extend = smooth01(deployed/.55);
    const x=9*collapse, h = THREE.MathUtils.lerp(4.6,18,extend)*(1-collapse)+1.2*collapse;
    const radius=(.22+11.78*open)*(1-.45*collapse);
    fabric.position.set(x,h,0);
    fabric.scale.set(radius, (.3+6.8*open)*(1-.88*collapse),radius);
    fabric.rotation.y = (view.reduced ? 0 : .035*Math.sin((view.time??0)*1.4));
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4, j=i*6;
      lines[j]=x+Math.cos(angle)*radius; lines[j+1]=h; lines[j+2]=Math.sin(angle)*radius;
      lines[j+3]=Math.cos(angle)*.8; lines[j+4]=3.65; lines[j+5]=Math.sin(angle)*.8;
    }
    lineGeometry.attributes.position.needsUpdate=true;
  }
  return {group,update};
}

export function makeProbe() {
  const capsule = new THREE.Group(); capsule.name = 'Atmospheric research probe';
  const silver = new THREE.MeshStandardMaterial({color:0xb5c1c9,metalness:.55,roughness:.45});
  const foil = new THREE.MeshStandardMaterial({color:0xd7a948,metalness:.75,roughness:.48});
  const graphite = new THREE.MeshStandardMaterial({color:0x29333d,roughness:.78});
  part(capsule,new THREE.CylinderGeometry(1.25,.8,1.5,24),foil,'probe capsule');
  part(capsule,new THREE.SphereGeometry(1.5,24,12,0,Math.PI*2,Math.PI/2,Math.PI/2),graphite,'entry heat shield',0,-.55,0).scale.y=.54;
  part(capsule,new THREE.CylinderGeometry(.65,1.25,.48,24),silver,'instrument deck',0,.95,0);
  part(capsule,new THREE.CylinderGeometry(.035,.035,.88,10),silver,'radio mast',0,1.42,0);
  const dish=part(capsule,new THREE.SphereGeometry(.56,18,8,0,Math.PI*2,0,Math.PI/2),silver,'radio dish',0,1.62,0);
  dish.scale.y=.34; dish.rotation.x=Math.PI;
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    part(capsule,new THREE.BoxGeometry(.18,.48,.20),silver,'sensor '+i,1.2*Math.sin(a),.22,1.2*Math.cos(a)).rotation.y=a;
  }
  return capsule;
}
