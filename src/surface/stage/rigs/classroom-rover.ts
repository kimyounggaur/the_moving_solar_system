import {bindPerseverance} from './perseverance';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StageMount, StageView } from '../types';
import { DEG } from '../types';

const white = 0xecece1, graphite = 0x263344, orange = 0xff7126, metal = 0x9daabc, gold = 0xc79952;
const vec = (x: number, y: number, z: number) => new T.Vector3(x,y,z);
const up = vec(0,1,0);

// Bake the fixed parts of each assembly together. Only the suspension, wheels,
// legs and propellers need individual transforms while the simulation runs.
function assembly(name: string) {
  const parts: T.BufferGeometry[] = [];
  function put(g: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const geometry = g.index ? g.toNonIndexed() : g;
    if (geometry !== g) g.dispose();
    const c = new T.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i=0; i<colors.length; i+=3) c.toArray(colors,i);
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    geometry.deleteAttribute('uv');
    geometry.translate(x,y,z);
    parts.push(geometry);
  }
  return {
    box(color:number,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0) {
      put(new T.BoxGeometry(w,h,d).rotateX(tilt),color,x,y,z);
    },
    rod(color:number,a:T.Vector3,b:T.Vector3,r:number,tip=r,n=10) {
      const delta = b.clone().sub(a);
      const g = new T.CylinderGeometry(tip,r,delta.length(),n);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,delta.normalize()));
      const p = a.clone().lerp(b,.5);
      put(g,color,p.x,p.y,p.z);
    },
    finish() {
      const mesh = new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({
        vertexColors:true, roughness:.63, metalness:.17,
      }));
      for(const g of parts) g.dispose();
      mesh.name = name;
      return mesh;
    },
  };
}

export function classroomRig({card, rig, terrain}:StageMount) {
  const root = new T.Group();
  root.name = 'classroom-'+rig;
  const rover=rig==='wheeled' && card.bodyId==='mars' && terrain.remasterPart?.('perseverance-deploy');
  if(rover){
    const tilt=new T.Group();
    tilt.add(rover);
    root.add(tilt);
    const drive=bindPerseverance(rover,root,tilt,new T.Object3D(),terrain.height);
    const wheelContacts=Object.entries(drive.measured).map(([name,measure])=>({
      node:rover.getObjectByName('wheel_'+name)!,radius:measure.radius,
    }));
    return {root,wheelContacts,sync(view:StageView){
      drive.updateRig(view.state,0,-7);
      if(!view.landing && view.state.air){
        const p=view.state.pose;
        root.position.y+=p.y-terrain.height(p.x,p.z);
      }
    }};
  }
  const chassis = assembly('instrument-bay');
  const wheels: {mesh:T.Mesh; side:number; z:number; name:keyof StageView['state']['wheels']}[]=[];
  const rotors:T.Mesh[]=[];
  const legs:T.Mesh[]=[];
  const capsule=rig==='probe' && terrain.remasterPart?.('probe-core');
  if (rig === 'probe') {
    if(capsule){
      const shield=capsule.getObjectByName('Shield');
      if(shield)shield.visible=false;
      const sensors=terrain.remasterPart?.('sensor-pack');
      if(sensors){
        (capsule.getObjectByName('SensorSocket')??capsule).add(sensors);
        for(const side of ['L','R']){
          const intake=sensors.getObjectByName('Intake'+side);
          if(intake)intake.position.x=(side==='L'?-1:1)*1.81;
        }
      }
      capsule.scale.setScalar(.39);
      capsule.position.y=.52;
      root.add(capsule);
    }else{
    // An atmospheric vehicle has no ground contact and never receives legs.
      chassis.rod(graphite,vec(0,.03,0),vec(0,.26,0),.18,.52,24);
      chassis.rod(white,vec(0,.26,0),vec(0,.59,0),.52,.36,24);
      chassis.rod(orange,vec(0,.35,0),vec(0,.43,0),.49,.45,24);
      chassis.rod(gold,vec(0,.59,0),vec(0,.76,0),.36,.19,24);
      chassis.rod(graphite,vec(0,.76,0),vec(0,1.29,0),.038);
      chassis.rod(white,vec(0,1.1,0),vec(0,1.23,0),.04,.27,18);
    }
    const canopy=new T.Group();canopy.name='canopy';canopy.position.y=.34;
    const lines=assembly('canopy-lines');
    for (let i=0; i<8; i++) {
      const a=i*Math.PI/4, x=Math.sin(a), z=Math.cos(a);
      lines.rod(metal,vec(x*.47,0,z*.47),vec(x*1.4,2.8-.34,z*1.4),.008);
    }
    canopy.add(lines.finish());
    // The cut of the canopy lets the shell remain visible from behind.
    for (let i=0; i<16; i++) {
      const petal = new T.Mesh(new T.SphereGeometry(1.42,4,6,i*Math.PI/8,.39,0,Math.PI*.48),
        new T.MeshLambertMaterial({color:i%2?orange:white,side:T.DoubleSide}));
      petal.position.y=2.74-.34;
      petal.scale.y=.64;
      canopy.add(petal);
    }
    root.add(canopy);
  } else {
    chassis.box(graphite,0,.52,0,.92,.25,1.38);
    chassis.box(white,0,.73,0,1,.32,1.5);
    chassis.box(orange,0,.74,0,1.018,.085,1.518);
    chassis.box(metal,0,.91,0,1.06,.065,1.57);
    // Rear telemetry bus, ribs and two amber running lamps.
    chassis.box(graphite,0,.67,.764,.5,.17,.052);
    for(let n=0;n<7;n++) chassis.box(metal,-.19+n*.063,.67,.797,.017,.122,.016);
    for(const side of [-1,1]) {
      chassis.box(graphite,side*.403,.745,.763,.118,.107,.05);
      chassis.box(0xffb145,side*.403,.745,.793,.083,.072,.03);
      chassis.rod(metal,vec(side*.41,.95,.62),vec(side*.41,1.23,.58),.017);
      chassis.rod(orange,vec(side*.41,1.23,.58),vec(side*.41,1.29,.57),.024);
    }
    // Mast and stereo camera look in the local -Z direction.
    const mastX = rig==='rotor'?.37:.16;
    chassis.rod(graphite,vec(mastX,.93,-.5),vec(mastX,1.51,-.5),.055);
    chassis.rod(white,vec(mastX,1,-.5),vec(mastX,1.42,-.5),.064);
    chassis.box(white,mastX,1.56,-.52,.43,.19,.22);
    chassis.box(orange,mastX,1.652,-.52,.46,.035,.245);
    for(const side of [-1,1]) {
      const x=mastX+side*.112;
      chassis.rod(graphite,vec(x,1.56,-.61),vec(x,1.56,-.69),.076);
      chassis.rod(0x589fca,vec(x,1.56,-.69),vec(x,1.56,-.696),.05);
    }
    if(card.power==='solar') {
      for(const s of [-1,1]) {
        chassis.box(graphite,s*.78,.955,.115,.59,.041,.85);
        for(let i=0;i<5;i++) for(let j=0;j<7;j++) {
          chassis.box((i+j)%2?0x193c78:0x234e94,s*(.56+.111*i),.98,-.218+.111*j,.104,.015,.106);
        }
      }
    } else {
      chassis.rod(gold,vec(0,1.076,.19),vec(0,1.076,.86),.129);
      for(let i=0;i<10;i++) chassis.rod(graphite,vec(0,1.076,.21+i*.065),vec(0,1.076,.231+i*.065),.18);
    }
    if(rig==='wheeled') {
      for (const side of [-1,1]) {
        for (const [index,z] of [-.715,0,.715].entries()) {
          const key = (side<0?'L':'R')+['F','M','R'][index];
          const x=side*.704;
          chassis.rod(metal,vec(side*.47,.57,z*.61),vec(x,.25,z),.04);
          chassis.rod(graphite,vec(side*.474,.67,z*.42),vec(x,.25,z),.029);
          const tire=assembly('wheel_'+key);
          tire.rod(0x1b1f28,vec(-.113,0,0),vec(.113,0,0),.238,.238,24);
          tire.rod(metal,vec(side*.111,0,0),vec(side*.124,0,0),.155,.155,18);
          tire.rod(graphite,vec(side*.124,0,0),vec(side*.14,0,0),.119);
          tire.rod(orange,vec(side*.14,0,0),vec(side*.15,0,0),.073);
          for(let n=0;n<18;n++){
            const angle=n*Math.PI/9;
            tire.box(0x39404a,0,.24*Math.cos(angle),.24*Math.sin(angle),.225,.02,.025,angle);
          }
          const mesh=tire.finish();
          mesh.position.set(x,.25,z);
          root.add(mesh);
          wheels.push({mesh,side,z,name:key as keyof StageView['state']['wheels']});
        }
      }
    } else {
      for(const x of [-1,1]) for(const z of [-1,1]) {
        const leg=assembly('outrigger');
        leg.rod(metal, vec(.38*x,0,.52*z),vec(.71*x,-.53,.8*z),.035);
        leg.rod(gold, vec(.52*x,-.225,.64*z),vec(.71*x,-.53,.8*z),.048);
        leg.rod(graphite,vec(.71*x,-.53,.8*z),vec(.71*x,-.57,.8*z),.113,.146);
        const mesh=leg.finish();mesh.position.y=.57;legs.push(mesh);root.add(mesh);
      }
    }
    if(rig==='rotor') {
      chassis.rod(graphite,vec(0,.95,0),vec(0,2.01,0),.055);
      for(const y of [1.837,1.995]) {
        const rotor=assembly('coaxial-rotor');
        rotor.rod(metal,vec(0,-.044,0),vec(0,.044,0),.107);
        rotor.box(graphite,0,0,0,2.73,.041,.102);
        for(const s of [-1,1]) rotor.box(orange,s*1.326,.002,0,.136,.044,.107);
        const mesh=rotor.finish();mesh.position.y=y;root.add(mesh);rotors.push(mesh);
      }
    }
  }
  if(!capsule)root.add(chassis.finish());
  let rotation=0;
  const upAxis = new T.Vector3(), align = new T.Quaternion(), north = new T.Quaternion();
  function sync(view:StageView, elapsed:number) {
    const {pose,air,flying}=view.state;
    const h=pose.headingDeg*DEG;
    const grounded=rig!=='probe'&&!air&&!flying&&(!view.landing||
      (view.landing.heightM<=.015&&!(view.landing.kind==='legs'&&view.landing.platform&&view.landing.rollout<1)));
    const normal = grounded ? upAxis.fromArray(terrain.normal(pose.x,pose.z)).normalize() : up;
    align.setFromUnitVectors(up,normal);
    root.position.set(pose.x,pose.y,pose.z);
    root.quaternion.copy(align).multiply(north.setFromAxisAngle(up,-h));
    for(const {mesh,name,side,z} of wheels) {
      const x=pose.x+side*.704*Math.cos(h)-z*Math.sin(h);
      const south=pose.z+side*.704*Math.sin(h)+z*Math.cos(h);
      const expected=pose.y-(normal.x*(x-pose.x)+normal.z*(south-pose.z))/Math.max(.1,normal.y);
      mesh.position.y=.25+(grounded?T.MathUtils.clamp(terrain.height(x,south)-expected,-.15,.15):0);
      mesh.rotation.set(-view.state.wheels[name].rollRad,-view.state.wheels[name].steerRad,0,'YXZ');
    }
    if(rig==='hopper') for(const leg of legs) leg.scale.y=air?1+Math.min(.32,Math.max(0,pose.y-terrain.height(pose.x,pose.z))):1;
    rotation=view.landing?.kind==='rotor' ? view.landing.elapsed*23%(2*Math.PI) : (rotation+elapsed*(flying?23:0))%(2*Math.PI);
    rotors.forEach((r,i)=>{
      r.rotation.y=i?Math.PI/2-rotation:rotation;
      r.scale.x=view.big?1.9:1;
    });
  }
  return {root,sync,wheelContacts:wheels.map(w=>({node:w.mesh,radius:.25}))};
}
