import * as T from 'three';
import type { StageMount, StageView } from '../types';
import { DECK_HEIGHT, RAMP_LENGTH, RAMP_START, craneDisplayHeight, landingLayout, rampPitch } from '../landing-layout';
import { DEG } from '../types';

const metal=0xa8b6c7, graphite=0x293648, white=0xf3eee0, gold=0xc5a064, orange=0xff792b;

function surfaceMaterial(color:number, metalness=.24) {
  return new T.MeshStandardMaterial({color,metalness,roughness:.57});
}

function part(group:T.Group, geometry:T.BufferGeometry, material:T.Material, x:number,y:number,z:number) {
  const obj=new T.Mesh(geometry,material);
  obj.position.set(x,y,z);
  group.add(obj);
  return obj;
}

function segment(group:T.Group, material:T.Material, a:readonly [number,number,number],b:readonly [number,number,number],width=.04) {
  const start=new T.Vector3(...a),end=new T.Vector3(...b),dir=end.clone().sub(start);
  const mesh=part(group,new T.CylinderGeometry(width,width,dir.length(),8),material,
    (a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());
}

function rocket(group:T.Group, x:number,z:number,y:number) {
  const shell=new T.Group();
  shell.position.set(x,y,z);group.add(shell);
  part(shell,new T.CylinderGeometry(.11,.24,.28,12),surfaceMaterial(graphite),0,-.14,0);
  part(shell,new T.CylinderGeometry(.24,.24,.045,12),surfaceMaterial(metal),0,-.29,0);
  return shell;
}

/** Keep all hardware resident in the scene. Only transforms, visibility,
 * rope endpoints, and particle positions change while a lesson runs. */
export function descentKit(mount:StageMount,craft:T.Group) {
  const {card,rig,terrain}=mount;
  const root=new T.Group();
  root.name='probe-landing-hardware';
  const frame=new T.Group();root.add(frame);
  const silver=surfaceMaterial(metal), dark=surfaceMaterial(graphite), bright=surfaceMaterial(white), foil=surfaceMaterial(gold), trim=surfaceMaterial(orange);
  const platform=new T.Group();platform.name='landing-platform';frame.add(platform);
  part(platform,new T.BoxGeometry(2.18,.16,2.8),silver,0,DECK_HEIGHT-.08,0);
  part(platform,new T.BoxGeometry(1.56,.07,2.26),dark,0,DECK_HEIGHT-.14,0);
  for(const s of [-1,1]) {
    part(platform,new T.BoxGeometry(.1,.07,2.62),trim,s*1.02,DECK_HEIGHT+.035,0);
    for(const z of [-1,1]) {
      segment(platform,silver,[s*.84,.72,z*1.06],[s*1.28,.08,z*1.54],.055);
      segment(platform,foil,[s*.48,.43,z*.68],[s*1.28,.08,z*1.54],.037);
      part(platform,new T.CylinderGeometry(.19,.24,.08,12),dark,s*1.28,.04,z*1.54);
      rocket(platform,s*.81,z*1.06,.66);
    }
  }
  const ramp=new T.Group();ramp.position.set(0,DECK_HEIGHT,-RAMP_START);platform.add(ramp);
  part(ramp,new T.BoxGeometry(1.95,.058,RAMP_LENGTH),silver,0,-.022,-RAMP_LENGTH/2);
  for(const s of [-1,1]) part(ramp,new T.BoxGeometry(.08,.075,RAMP_LENGTH),trim,s*.91,.025,-RAMP_LENGTH/2);
  for(let j=0;j<8;j++) part(ramp,new T.BoxGeometry(1.73,.025,.045),dark,0,.017,-(j+.5)*RAMP_LENGTH/8);

  const crane=new T.Group();crane.name='sky-crane';frame.add(crane);
  const craneModel=card.bodyId==='mars'?terrain.remasterPart?.('sky-crane'):null;
  if(craneModel)crane.add(craneModel);
  else {
    part(crane,new T.CylinderGeometry(.77,.83,.48,12),dark,0,.02,0);
    part(crane,new T.CylinderGeometry(.69,.77,.15,12),foil,0,.31,0);
    part(crane,new T.BoxGeometry(.96,.19,1.18),bright,0,.45,0);
    for(const x of [-1,1]) for(const z of [-1,1]) {
      segment(crane,silver,[x*.48,.12,z*.48],[x*.94,.04,z*.94],.08);
      part(crane,new T.BoxGeometry(.46,.36,.46),foil,x*.9,.08,z*.9);
      rocket(crane,x*.9-.12,z*.9,-.05);
      rocket(crane,x*.9+.12,z*.9,-.05);
    }
  }
  const cutter=craneModel?.getObjectByName('Cutter');
  const bridles=[1,2,3].map(n=>craneModel?.getObjectByName('Bridle'+n));
  const electrical=craneModel?.getObjectByName('Electrical');
  const ropeGeometry=new T.BufferGeometry();
  const ropePositions=new T.BufferAttribute(new Float32Array(electrical?24:18),3).setUsage(T.DynamicDrawUsage);
  ropeGeometry.setAttribute('position',ropePositions);
  const ropes=new T.LineSegments(ropeGeometry,new T.LineBasicMaterial({color:0xfaf0d9,transparent:true,opacity:.95}));
  ropes.frustumCulled=false;
  frame.add(ropes);

  const exhaust=new T.Group();exhaust.name='retro-exhaust';frame.add(exhaust);
  const plume=new T.MeshBasicMaterial({color:0xff9228,transparent:true,opacity:.86,depthWrite:false,toneMapped:false,fog:false});
  const inner=new T.MeshBasicMaterial({color:0xfff2ae,transparent:true,opacity:.9,depthWrite:false,toneMapped:false,fog:false});
  const engines:T.Group[]=[];
  for(let i=0;i<8;i++){
    const engine=new T.Group();
    const outer=part(engine,new T.ConeGeometry(.215,1.3,12).rotateZ(Math.PI),plume,0,-.65,0);
    outer.scale.x=.9;
    part(engine,new T.ConeGeometry(.12,.63,10).rotateZ(Math.PI),inner,0,-.315,0);
    exhaust.add(engine);engines.push(engine);
  }

  const parachute=new T.Group();parachute.name='landing-parachute';frame.add(parachute);
  const canopyRadius=2.1, canopyY=4.5;
  for(let i=0;i<12;i++){
    const panel=part(parachute,new T.SphereGeometry(canopyRadius,5,7,i*Math.PI/6,Math.PI/6,0,Math.PI*.51),
      new T.MeshLambertMaterial({color:i%2?white:orange,side:T.DoubleSide}),0,canopyY,0);
    panel.scale.y=.64;
  }
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    segment(parachute,silver,[Math.cos(a)*.48,1.05,Math.sin(a)*.48],
      [Math.cos(a)*canopyRadius,canopyY,Math.sin(a)*canopyRadius],.009);
  }

  // The shield sits beneath the existing probe's capsule, separates along
  // its entry axis, and disappears before 1 bar. The probe has no solid ground.
  const shield=new T.Group();shield.name='entry-heat-shield';frame.add(shield);
  part(shield,new T.CylinderGeometry(.67,.31,.26,24),dark,0,-.17,0);
  part(shield,new T.CylinderGeometry(.29,.26,.08,24),surfaceMaterial(0xa64c2e),0,-.34,0);
  part(shield,new T.CylinderGeometry(.69,.69,.06,24),foil,0,-.06,0);

  const dustSize=60, dustGeometry=new T.BufferGeometry();
  const dustPosition=new T.BufferAttribute(new Float32Array(dustSize*3),3).setUsage(T.DynamicDrawUsage);
  dustGeometry.setAttribute('position',dustPosition);
  const dustMaterial=new T.PointsMaterial({color:new T.Color(card.ground.light).lerp(new T.Color(0xffd9a4),.36),
    size:.12,transparent:true,opacity:.7,depthWrite:false});
  const dust=new T.Points(dustGeometry,dustMaterial);dust.frustumCulled=false;root.add(dust);

  const craftCanopy=craft.getObjectByName('canopy');
  const normal=new T.Vector3(), yaw=new T.Quaternion(), roll=new T.Quaternion(), up=new T.Vector3(0,1,0), side=new T.Vector3(0,0,1);
  function sync(view:StageView) {
    const l=view.landing;
    root.visible=!!l;
    if(!l){
      if(craftCanopy){craftCanopy.visible=true;craftCanopy.scale.setScalar(1);}
      return;
    }
    const {pose}=view.state;
    const heading=pose.headingDeg*DEG;
    const gas=rig==='probe';
    const ground=gas?pose.y:terrain.height(pose.x,pose.z);
    const layout=landingLayout(l,rig);
    const ante=l.kind==='legs'&&layout.onPlatform;
    frame.position.set(pose.x,ground,pose.z);
    frame.rotation.y=-heading;
    const forward=layout.forward;
    if(ante){
      const x=pose.x+Math.sin(heading)*forward,z=pose.z-Math.cos(heading)*forward;
      const floor=terrain.height(x,z);
      craft.position.set(x,Math.max(floor,ground+l.heightM+layout.deck),z);
      if(l.rollout>0){
        // Wheel rotation follows the actual distance down the deck, not frame rate.
        for(const wheel of craft.children.filter(obj=>obj.name.startsWith('wheel_')))
          wheel.rotation.x=forward/.238;
      }
      const onRamp=forward>RAMP_START&&forward<RAMP_START+RAMP_LENGTH;
      if(onRamp)craft.rotateX(-Math.atan2(DECK_HEIGHT,RAMP_LENGTH));
      platform.position.y=l.heightM;
      ramp.rotation.x=rampPitch(l.rollout);
    }
    if(l.kind==='drop'){
      // Rotate around the base once in contact; lift the low foot a little
      // when tilting so it does not disappear below the ground.
      yaw.setFromAxisAngle(up,-heading);
      roll.setFromAxisAngle(side,l.tiltRad);
      craft.quaternion.copy(yaw).multiply(roll);
      if(l.heightM<.1)craft.position.y+=.68*Math.abs(Math.sin(l.tiltRad));
    }

    platform.visible=ante;
    crane.visible=l.kind==='crane';
    const craneY=craneDisplayHeight(l);
    crane.position.set(0,craneY,-l.craneOffsetM);
    crane.rotation.z=-.12*l.flyAway;
    crane.visible=crane.visible && l.flyAway<1;
    if(cutter)cutter.rotation.x=Math.min(1,l.flyAway*15)*Math.PI/2;
    ropes.visible=l.kind==='crane'&&l.ropeM>0&&l.flyAway<=0;
    if(ropes.visible) {
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3;
        ropePositions.setXYZ(i*2,Math.cos(a)*.42,l.heightM+1.07,Math.sin(a)*.42);
        const end=bridles[i]?.position;
        ropePositions.setXYZ(i*2+1,end?.x??Math.cos(a)*.52,craneY+(end?.y??-.24),(end?.z??Math.sin(a)*.52)-l.craneOffsetM);
      }
      if(electrical){
        const a=electrical.position;
        ropePositions.setXYZ(6,0,l.heightM+1.04,.12);
        ropePositions.setXYZ(7,a.x,craneY+a.y,a.z-l.craneOffsetM);
      }
      ropePositions.needsUpdate=true;
    }

    exhaust.visible=(l.kind==='legs'||l.kind==='crane')&&l.flame>0;
    if(exhaust.visible) {
      const cranePhase=l.kind==='crane';
      exhaust.position.set(0,cranePhase?craneY-.34:l.heightM+(ante ? .33 : .27),cranePhase?-l.craneOffsetM:0);
      const visibleEngines=cranePhase&&l.phase==='crane-brake'?8:4;
      for(let i=0;i<8;i++) {
        const eng=engines[i];
        eng.visible=i<visibleEngines;
        const idx=visibleEngines===8?Math.floor(i/2):i;
        const x=idx%2===0?-1:1,z=idx<2?-1:1;
        eng.position.set(x*(cranePhase ? .9 : ante ? .81 : .36)+(visibleEngines===8?(i%2===0?-.12:.12):0),0,
          z*(cranePhase ? .9 : ante ? 1.06 : .53));
        eng.scale.set(1,(.26+l.flame*.95)*(1+.08*Math.sin(l.elapsed*39+i*2.4)),1);
      }
    }

    parachute.visible=l.kind==='chute';
    parachute.position.set(0,l.heightM,0);
    if(parachute.visible){
      parachute.rotation.z=(1-l.chute)*1.35;
      parachute.scale.set(1,Math.max(.18,l.chute),1);
    }
    if(craftCanopy){
      const open=l.kind==='probe'?Math.max(0,Math.min(1,l.chute)):1;
      craftCanopy.visible=l.kind!=='probe'||l.phase==='probe-chute'||open>0;
      craftCanopy.scale.set(.13+.87*open,.33+.67*open,.13+.87*open);
    }
    shield.visible=l.kind==='probe'&&l.shield>0;
    if(shield.visible){
      const separation=Math.max(0,l.shield-1);
      shield.position.set(separation*1.1,-separation*4.2,-separation*.6);
      shield.rotation.z=separation*1.9;
    }

    dust.visible=!gas&&l.dust>0;
    if(dust.visible){
      const strength=Math.max(0,Math.min(1,l.dust));
      dustMaterial.opacity=strength*.72;
      const spread=1+strength*.8;
      for(let i=0;i<dustSize;i++){
        const a=i*2.399963+l.elapsed*.7,r=(.3+1.85*((i*.347+l.elapsed*.41)%1))*spread;
        const x=pose.x+Math.cos(a)*r,z=pose.z+Math.sin(a)*r;
        const y=terrain.height(x,z)+.085+strength*(.15+.63*Math.abs(Math.sin(i*4.3+l.elapsed*1.3)));
        dustPosition.setXYZ(i,x,y,z);
      }
      dustPosition.needsUpdate=true;
    }
    // The lander alignment beyond the ramp follows the same real terrain
    // as the expedition, even if the descent calculation never moves in XZ.
    if(ante&&layout.deck===0){
      normal.fromArray(terrain.normal(craft.position.x,craft.position.z)).normalize();
      yaw.setFromAxisAngle(up,-heading);
      craft.quaternion.setFromUnitVectors(up,normal).multiply(yaw);
    }
  }
  return {root,sync};
}
