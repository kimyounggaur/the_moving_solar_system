import * as THREE from 'three';
import { createShipModel } from '../../ship-model.js';
import { makeParachute, makeProbe } from '../motion/rig.js';
import { smooth01 } from '../motion/path.js';

const two = i => String(i+1).padStart(2,'0');
const node = (root,name) => root?.getObjectByName(name);

export function makeEntryChute(vessel,body,remaster) {
  const fabric=remaster.part('canopy'),panel=node(fabric,'Panel');
  if (!panel) return makeParachute(vessel);
  const group=new THREE.Group();
  group.name='inflating canopy';
  vessel.add(group);
  group.add(fabric);
  const lines=new THREE.BufferAttribute(new Float32Array(8*12),3).setUsage(THREE.DynamicDrawUsage);
  const geometry=new THREE.BufferGeometry().setAttribute('position',lines);
  const cords=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0xffe3b9,transparent:true,opacity:.92}));
  cords.frustumCulled=false;
  group.add(cords);
  const folds=[];
  panel.traverse(mesh=>{if (mesh.morphTargetInfluences) folds.push(mesh);});
  const rim=Array.from({length:8},(_,i)=>node(fabric,'Rim'+two(i)));
  const base=rim.map((pin,i)=>pin?.position.clone()??new THREE.Vector3(Math.cos(i*Math.PI/4),0,Math.sin(i*Math.PI/4)));
  const pins=rim.map((_,i)=>node(body,'Line'+two(i))??node(body,'Tie'+two(i)));
  const end=new THREE.Vector3(),start=new THREE.Vector3(),mid=new THREE.Vector3(),inverse=new THREE.Matrix4();
  const height=remaster.ground?.height;
  // Precompute ground clearance for the downwind, collapsed fabric only.
  let floor=.46;
  if (height) {
    for (let x=7; x<=23; x++) for (let z=-7; z<=7; z++) floor=Math.max(floor,.46+height(x,z));
  }
  function update(view) {
    const landed=['touchdown','surface','result','takeoff'].includes(view.phase);
    const deployed=landed?Number(!!view.parachute):view.canopy01??Number(!!view.parachute);
    group.visible=deployed>0 && !['approach','departure','takeoff'].includes(view.phase);
    if (!group.visible) return;
    const collapse=landed?(view.phase==='touchdown'&&!view.reduced?smooth01((view.time??0)/1.1):1):0;
    const open=smooth01(deployed),extend=smooth01(deployed/.55);
    const relaxed=view.motion==='chute' ? 1-smooth01(((view.motionTime??0)-.95)/.25) : 0;
    const size=(2+10*extend)*(1-.4*collapse);
    fabric.position.set(15*collapse,THREE.MathUtils.lerp(4.8+13.2*extend,floor,collapse),0);
    fabric.scale.set(size,(1.4+5.8*extend)*(1-.35*collapse),size);
    fabric.rotation.y=view.reduced ? 0 : .052*relaxed*Math.sin((view.motionTime??0)*10);
    for (const mesh of folds) {
      mesh.morphTargetInfluences[mesh.morphTargetDictionary.folded??0]=1-open;
      mesh.morphTargetInfluences[mesh.morphTargetDictionary.collapsed??1]=collapse;
    }
    group.updateWorldMatrix(true,false);
    inverse.copy(group.matrixWorld).invert();
    for (let i=0;i<8;i++) {
      const angle=i*Math.PI/4;
      // The edge sockets follow the same sparse morph as the rim vertices.
      const fold=(1-open)*(.92-.04*Math.cos(12*angle));
      end.set(base[i].x*(1-fold-.16*collapse),.055*collapse*Math.sin(7*angle),base[i].z*(1-fold-.32*collapse));
      if (rim[i]) {
        rim[i].position.copy(end);
        rim[i].getWorldPosition(end).applyMatrix4(inverse);
      } else end.applyMatrix4(fabric.matrix);
      if (pins[i]) pins[i].getWorldPosition(start).applyMatrix4(inverse);
      else start.set(.8*base[i].x,1.53,.8*base[i].z).applyQuaternion(body.quaternion).add(body.position);
      mid.lerpVectors(start,end,.5);
      mid.y-=collapse*1.6;
      if (collapse && height) mid.y=Math.max(mid.y,height(mid.x,mid.z)+.11);
      lines.setXYZ(4*i,start.x,start.y,start.z);
      lines.setXYZ(4*i+1,mid.x,mid.y,mid.z);
      lines.setXYZ(4*i+2,mid.x,mid.y,mid.z);
      lines.setXYZ(4*i+3,end.x,end.y,end.z);
    }
    lines.needsUpdate=true;
  }
  return {group,update};
}

export function makeProbeAssembly(vessel,body,ship,remaster) {
  const capsule=remaster.part('probe-core')??makeProbe();
  body.add(capsule);
  const sensor=remaster.part('sensor-pack');
  if (sensor) (node(capsule,'SensorSocket')??capsule).add(sensor);
  const receiver=node(sensor,'Receiver'), intakeL=node(sensor,'IntakeL'), intakeR=node(sensor,'IntakeR');
  const antenna=node(capsule,'Antenna'),shield=node(capsule,'Shield')??node(capsule,'entry heat shield');
  const shieldY=shield?.position.y;
  const carrier=remaster.part('probe-carrier')??new THREE.Group();
  const shipMount=new THREE.Group();
  shipMount.name='mothership releasing probe';
  vessel.add(shipMount);
  const mother=ship?ship.clone():createShipModel();
  mother.scale.setScalar(10);
  mother.position.y=1.82;
  shipMount.add(mother,carrier);
  const left=node(carrier,'LatchL'),right=node(carrier,'LatchR'),pusher=node(carrier,'Pusher');
  const home=pusher?.position.y;
  const socket=node(carrier,'Socket')?.position ?? new THREE.Vector3();
  const attach=node(capsule,'Attach')?.position ?? new THREE.Vector3(0,1.9,0);
  const offset=attach.clone().sub(socket);
  function update(view) {
    const t=view.phase==='approach'&&!view.reduced?view.time??0:7;
    const release=smooth01((t-2)/.35), push=.12*smooth01((t-2.35)/.25), retreat=smooth01((t-2.6)/1.4);
    shipMount.visible=t<4;
    if (left) left.rotation.z=-release*Math.PI/4;
    if (right) right.rotation.z=release*Math.PI/4;
    if (pusher) pusher.position.y=home-push;
    // Both parents share vessel coordinates. Before release the carriage
    // follows its socket as the pusher extends. The detached capsule stays
    // on the same orbitPose path with no transform discontinuity.
    shipMount.position.copy(offset).addScaledVector(THREE.Object3D.DEFAULT_UP,1.7+push+24*retreat);
    shipMount.position.z+=18*retreat;
    if (t<2.6) {
      if (body.parent!==shipMount) shipMount.add(body);
      body.position.copy(offset).negate();
      body.position.y-=push;
    } else {
      if (body.parent!==vessel) vessel.add(body);
      body.position.set(0,1.7,0);
    }
    const open=view.phase==='approach'?0:view.canopy01??Number(!!view.parachute);
    const drop=smooth01((open-.55)/.45),deploy=smooth01((open-.78)/.22);
    if (shield) {
      shield.visible=drop<1;
      shield.position.y=shieldY-18*drop;
      shield.rotation.z=drop*1.3;
    }
    if (antenna) antenna.rotation.x=(1-deploy)*Math.PI/2;
    if (sensor) sensor.visible=drop>.01;
    if (receiver) receiver.rotation.z=(1-deploy)*1.15;
    if (intakeL) intakeL.position.x=-1.49-.32*deploy;
    if (intakeR) intakeR.position.x=1.49+.32*deploy;
  }
  return {update,capsule,shipMount,downCamera:node(capsule,'CamDown')};
}
