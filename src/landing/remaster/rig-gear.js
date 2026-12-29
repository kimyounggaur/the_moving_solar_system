import * as THREE from 'three';
import { createShipModel } from '../../ship-model.js';
import { createShipThrusters } from '../../ship-thrusters.js';
import { HULL_HEIGHT } from '../motion/camera.js';
import { frameHeight, gearExtension, impactCompression, smooth01 } from '../motion/path.js';

const up = new THREE.Vector3(0,1,0), down = new THREE.Vector3(0,-1,0);
const names = ['Fore','Port','Starboard'];
const mounts = [[0,-.65,-2.8],[-2.3,-.65,1.5],[2.3,-.65,1.5]];
const feet = {
  moon:'lunar-foot', europa:'europa-ice-foot', callisto:'callisto-rock-pad',
  deimos:'deimos-pad', phobos:'phobos-pad', pluto:'pluto-wide-pad',
};
const sleeves = {
  io:'io-thermal-cover', ganymede:'ganymede-strut-cover',
  enceladus:'enceladus-frost-guard', charon:'charon-brace',
};
const packs = { earth:'earth-riser', mars:'mars-riser', titan:'titan-chute-pack', mercury:'mercury-guard' };
const node = (root,name) => root?.getObjectByName(name);

function child(parent,name,y=0) {
  const group=new THREE.Group();
  group.name=name;
  group.position.y=y;
  parent.add(group);
  return group;
}

// A missing strut must not silently restore a level landing pad. The simple
// cylinders use the very same pivot chain, target normals and travel solver.
function simpleStrut() {
  const root=new THREE.Group();
  const barrel=child(child(root,'Mount'),'Barrel'),shock=child(barrel,'Shock',-1);
  const shoe=child(child(shock,'Ankle',-.88),'Shoe');
  child(shoe,'Contact',-.12);
  const steel=new THREE.MeshStandardMaterial({color:0xabb6c4,metalness:.63,roughness:.44});
  const brass=new THREE.MeshStandardMaterial({color:0xe0b461,metalness:.54,roughness:.54});
  barrel.add(new THREE.Mesh(new THREE.CylinderGeometry(.16,.14,1,10).translate(0,-.5,0),steel));
  shock.add(new THREE.Mesh(new THREE.CylinderGeometry(.092,.092,.88,10).translate(0,-.44,0),brass));
  shoe.add(new THREE.Mesh(new THREE.CylinderGeometry(.44,.52,.12,16).translate(0,-.06,0),steel));
  return root;
}

function dockingHardware(shoe,part) {
  const clamp=part('dock-clamp'),anchor=part('dock-anchor');
  let left=node(clamp,'JawL'),right=node(clamp,'JawR');
  if (left && right) shoe.add(clamp);
  else {
    const material=new THREE.MeshStandardMaterial({color:0xe9b455,metalness:.5,roughness:.55});
    const jaw=new THREE.BoxGeometry(.115,.4,.24).translate(0,.17,0);
    left=new THREE.Mesh(jaw,material); left.name='JawL'; left.position.x=-.31;
    right=new THREE.Mesh(jaw,material); right.name='JawR'; right.position.x=.31;
    shoe.add(left,right);
  }
  if (anchor) shoe.add(anchor);
  const latch=node(clamp,'Latch'),slide=node(anchor,'AnchorSlide');
  const startX=latch?.position.x, startY=slide?.position.y;
  return lock => {
    const angle=(1-lock)*THREE.MathUtils.degToRad(35);
    left.rotation.z=-angle;
    right.rotation.z=angle;
    if (slide) slide.position.y=startY-.12*lock;
    if (latch) latch.position.x=startX+.14*smooth01((lock-.7)/.3);
  };
}

function makeLeg(i,group,hull,card,ground,part) {
  const side=[0,-1,1][i], lunar=card.id==='moon';
  const x=side*(lunar?3.63475:3.65), z=side?(lunar?2.89786:3.25):(lunar?-3.31:-3.65);
  const contact=ground?.contacts[i] ?? {x,y:0,z,normal:[0,1,0]};
  const normal=new THREE.Vector3().fromArray(contact.normal).normalize();
  const mount=node(hull,names[i]+'Mount')?.position.clone() ?? new THREE.Vector3(...mounts[i]);
  let root=part('gear-strut');
  if (!['Mount','Barrel','Shock','Ankle','Shoe','Contact'].every(name=>node(root,name))) root=simpleStrut();
  group.add(root);
  root.name=names[i];
  const barrel=node(root,'Barrel'), shock=node(root,'Shock'), ankle=node(root,'Ankle'), shoe=node(root,'Shoe');
  const thickness=-node(root,'Contact').position.y;
  const nominal=new THREE.Vector3(contact.x,thickness-HULL_HEIGHT,contact.z).distanceTo(mount);
  const sleeveLength=Math.max(1,nominal+ankle.position.y+.145);
  const foot=feet[card.id] && part(feet[card.id]);
  if (foot) shoe.add(foot);
  const cover=sleeves[card.id] && part(sleeves[card.id]);
  if (cover) barrel.add(cover);
  const lockHardware=card.mode==='dock' && dockingHardware(shoe,part);
  const toFoot=new THREE.Vector3(),footNormal=new THREE.Vector3();
  const stowed=new THREE.Quaternion().setFromUnitVectors(down,new THREE.Vector3(-.3*side,-.16,side?-1:1).normalize());
  const aim=new THREE.Quaternion();
  return {
    root, contact, ankle, shock, shoe, contactNode:node(root,'Contact'),
    update(body,extend,tilt,lock,gap) {
      root.position.copy(mount).applyQuaternion(body.quaternion).add(body.position);
      footNormal.lerpVectors(up,normal,tilt).normalize();
      toFoot.set(contact.x,contact.y*tilt+gap,contact.z).addScaledVector(footNormal,thickness).sub(root.position);
      const length=THREE.MathUtils.lerp(1.64,toFoot.length(),extend);
      aim.setFromUnitVectors(down,toFoot.normalize());
      root.quaternion.slerpQuaternions(stowed,aim,extend);
      // Each sleeve has a fixed deployed length. Only the piston slides
      // during compression. Cancel sleeve scaling before the rigid ankle.
      const sleeve=THREE.MathUtils.lerp(1,sleeveLength,extend);
      barrel.scale.y=sleeve;
      shock.position.y=-(length+ankle.position.y)/sleeve;
      shock.scale.y=1/sleeve;
      ankle.quaternion.copy(root.quaternion).invert().multiply(aim.setFromUnitVectors(up,footNormal));
      if (lockHardware) lockHardware(lock);
    },
  };
}

function makeEngines(body,hull,card,part,mobile,staticOnly) {
  if (!card.thrust) return null;
  // Existing plasma is authored in 1:10 ship space. Only that adapter uses
  // the old scale, while sockets and exhaust nozzles remain in SI metres.
  const plasma=child(body,'plasma adapter');
  plasma.scale.setScalar(10);
  const jets=staticOnly?null:createShipThrusters({ship:plasma});
  jets?.setPortsVisible(false);
  function nozzle(location,plume,reverse=false) {
    const model=part('retro-nozzle');
    if (!model) return;
    body.add(model);
    model.position.copy(location);
    if (reverse) model.rotation.x=Math.PI;
    const tip=node(model,'Exhaust');
    if (tip && plume) plume.position.copy(tip.position).applyQuaternion(model.quaternion).add(location).multiplyScalar(.1);
  }
  for (const [index,side] of ['left','right'].entries()) {
    const x=index?2.74:-2.74;
    const point=node(hull,index?'ThrusterR':'ThrusterL')?.position ?? new THREE.Vector3(x,-.82,1);
    nozzle(point,node(jets?.root,'lift-'+side));
    if (card.mode==='dock') nozzle(new THREE.Vector3(x,.67,1),node(jets?.root,'descent-'+side),true);
  }
  // The centre bell shares the left lift control. Scale it as a separate
  // jet so the output mixer never receives a new flight command.
  const lift=node(jets?.root,'lift-left'), center=lift?.clone();
  if (center) {
    center.name='lift-center';
    plasma.add(center);
  }
  nozzle(node(hull,'ThrusterMain')?.position ?? new THREE.Vector3(0,-1.2,1.9),center);
  if (!jets) return null;
  const light=mobile?null:new THREE.PointLight(0xffc277,0,9);
  if (light) { light.position.set(0,-1.64,.7); body.add(light); }
  return {
    update(time,input) {
      jets.update(time,input);
      if (center) { center.visible=lift.visible; center.scale.copy(lift.scale); }
      if (light) light.intensity=18*Math.max(0,input.lift??0);
    },
    dispose() { center?.removeFromParent(); jets.dispose(); },
  };
}

// Only optical detail can be culled. The loaded tier, deployment transforms
// and all collision-relevant nodes are pinned for the entire attempt.
function makeDetailController(body) {
  const close=[],middle=[];
  body.traverse(object=>{
    if (object.name==='Throat') close.push(object);
    if (object.name==='Communication') middle.push(object);
  });
  const p=new THREE.Vector3();
  let level,proposed,dwell=0;
  return (camera,pixels,view)=>{
    const home=body.parent;
    const distance=p.copy(body.position).multiplyScalar(home.scale.x).applyQuaternion(home.quaternion)
      .add(home.position).distanceTo(camera.position);
    const size=4.75*home.scale.x*pixels*camera.projectionMatrix.elements[5]/(2*Math.max(1e-10,distance));
    const pinned=view.shot===5 || view.phase==='touchdown' || (view.phase==='descent' && frameHeight(view)<5);
    const near=level===2?204:276,mid=level>=1?68:92;
    const desired=pinned?2:level===undefined?(size>=240?2:size>=80?1:0):size>=near?2:size>=mid?1:0;
    if (desired!==proposed) { proposed=desired; dwell=0; }
    dwell+=Math.max(0,Math.min(.05,view.dt??0));
    if (level===desired || (level!==undefined && !pinned && dwell<.5)) return;
    level=desired;
    for (const mesh of close) mesh.visible=level===2;
    for (const mesh of middle) mesh.visible=level>=1;
  };
}

export function makeSurveyor(vessel,body,card,ship,remaster,staticOnly=false) {
  const {ground,mobile}=remaster;
  const part=id=>remaster.part(id);
  let hull=part('surveyor-hull');
  if (!hull) {
    hull=ship?ship.clone():createShipModel();
    hull.scale.setScalar(10);
  }
  body.add(hull);
  const pack=packs[card.id] && part(packs[card.id]);
  if (pack) {
    if (card.id!=='mercury') pack.position.y=1.35;
    body.add(pack);
  }
  const left=node(pack,'LidL'),right=node(pack,'LidR');
  const shield=card.mode==='atmosphere' && part('entry-shield');
  const socket=node(hull,'ShieldSocket')?.position ?? new THREE.Vector3(0,-1.5,0);
  if (shield) body.add(shield);
  const group=child(vessel,'landing hardware');
  const legs=names.map((_,i)=>makeLeg(i,group,hull,card,ground,part));
  if(ground&&!staticOnly) {
    // Read-only links for the projected shadow, including the animated sole.
    // No values from these display nodes are used by the landing solver.
    ground.graphicsContactNodes=legs.map(leg=>leg.contactNode);
  }
  const tiltNormal=new THREE.Vector3().fromArray(ground?.tiltNormal??[0,1,0]).normalize();
  const tiltQ=new THREE.Quaternion().setFromUnitVectors(up,tiltNormal);
  const engines=makeEngines(body,hull,card,part,mobile,staticOnly);
  const minY=Math.min(...legs.map(l=>l.contact.y));
  const range=Math.max(...legs.map(l=>l.contact.y))-minY;
  function update(view) {
    const flying=view.phase==='approach' || view.phase==='departure';
    const tilt=flying?0:smooth01((5-frameHeight(view))/4.5);
    body.quaternion.identity().slerp(tiltQ,tilt);
    body.position.set(0,HULL_HEIGHT-impactCompression(view,card),0).applyQuaternion(body.quaternion);
    body.position.y+=(ground?.offsetY??0)*tilt;
    let extend=gearExtension(view,card.mode==='dock');
    if (card.mode==='atmosphere') {
      const entry=view.phase==='approach'||view.phase==='descent';
      const t=view.motion==='chute' ? view.motionTime??(.18+.77*view.canopy01) : view.parachute?1.2:0;
      const open=entry?smooth01(t/.18):1;
      if (left) left.rotation.z=open*1.7;
      if (right) right.rotation.z=-open*1.7;
      if (shield) {
        const drop=smooth01((t-.56)/.49);
        shield.visible=entry && drop<1;
        shield.position.copy(socket);
        shield.position.y-=drop*34;
        shield.rotation.z=drop*.85;
      }
      if (entry) extend=smooth01((t-.78)/.42);
    }
    const lock=view.locked ? THREE.MathUtils.clamp(view.lock01??1,0,1) : 0;
    group.visible=extend>.001;
    for (const leg of legs) {
      // On level ground all three feet touch simultaneously. Otherwise the
      // upper support touches first; close the last <=2 cm within 80 ms.
      const fraction=range>1e-5 ? 1-(leg.contact.y-minY)/range : 0;
      const delay=.08*fraction;
      const remaining=view.phase==='touchdown' && delay>0 ? 1-smooth01((view.time??0)/delay)
        : view.phase==='descent'?1:0;
      const gap=view.reduced?0:Math.min(range,.019)*fraction*remaining*smooth01((.5-frameHeight(view))/.5);
      leg.update(body,extend,tilt,lock,gap);
    }
  }
  return {hull,group,legs,engines,update,detail:staticOnly?null:makeDetailController(body)};
}

// Guides are modelled in local metres, so project every arc vertex onto
// precisely the same elevation function used for support and camera safety.
export function drapeGuide(group,ground) {
  if (!ground) return;
  const v=new THREE.Vector3();
  for (const piece of group.children) {
    if (!piece.isMesh) continue;
    piece.updateMatrix();
    const inv=piece.matrix.clone().invert(), pos=piece.geometry.attributes.position;
    for (let i=0; i<pos.count; i++) {
      v.fromBufferAttribute(pos,i).applyMatrix4(piece.matrix);
      v.y+=ground.height(v.x,v.z);
      v.applyMatrix4(inv);
      pos.setXYZ(i,v.x,v.y,v.z);
    }
    pos.needsUpdate=true;
    piece.geometry.computeBoundingSphere();
  }
}
