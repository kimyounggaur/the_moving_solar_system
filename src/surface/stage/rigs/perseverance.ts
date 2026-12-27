import * as THREE from 'three';
import { WHEEL_NAMES, locateOnVehicle, type DriveState, type WheelGeometry, type WheelName } from '../../core/vehicles/wheeled';
import { terrainHeight as classroomHeight } from '../../core/terrain/recipe';

const DEG = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;

/** Bind the named glTF joints once. Use measured geometry for both contact and odometry. */
export function bindPerseverance(model: THREE.Group, root: THREE.Group, tilt: THREE.Group, shadow: THREE.Object3D, terrainHeight=classroomHeight) {
  model.updateMatrixWorld(true);
  const required = (name:string) => {const node=model.getObjectByName(name);if(!node)throw new Error(`필수 로버 관절 없음: ${name}`);return node;};
  const joints=Object.fromEntries(WHEEL_NAMES.map(name=>[name,required(`wheel_${name}`)])) as Record<WheelName,THREE.Object3D>;
  const steerNames=['LF','LR','RF','RR'] as const;
  const steering=Object.fromEntries(steerNames.map(name=>[name,required(`steer_${name}`)])) as Record<typeof steerNames[number],THREE.Object3D>;
  const rocker={L:required('rocker_L'),R:required('rocker_R')},bogie={L:required('bogie_L'),R:required('bogie_R')};
  const mast=required('mastcam-z'), mastYawNode=required('mast_yaw'),mastPitchNode=required('mast_pitch');
  const antennaNeutral=required('rimfax').getWorldPosition(new THREE.Vector3());
  const measured={} as Record<WheelName,WheelGeometry>;
  let neutralGround=Infinity;
  for(const name of WHEEL_NAMES){
    const node=joints[name],center=node.getWorldPosition(new THREE.Vector3()),box=new THREE.Box3().setFromObject(node,true);
    const radius=(box.max.y-box.min.y)*.5;
    if(!Number.isFinite(radius)||radius<.1||radius>.6||Math.abs(center.x)>2||Math.abs(center.z)>3)throw new Error(`로버 바퀴 미터 단위 검사 실패: ${name}`);
    measured[name]={right:-center.x,forward:center.z,radius};neutralGround=Math.min(neutralGround,box.min.y);
  }
  const spinHome=Object.fromEntries(WHEEL_NAMES.map(name=>[name,joints[name].rotation.x])) as Record<WheelName,number>;
  const steerHome=Object.fromEntries(steerNames.map(name=>[name,steering[name].rotation.y])) as Record<typeof steerNames[number],number>;
  const mastYawHome=mastYawNode.rotation.y,mastPitchHome=mastPitchNode.rotation.x;
  const rockerHome={L:rocker.L.rotation.x,R:rocker.R.rotation.x},bogieHome={L:bogie.L.rotation.x,R:bogie.R.rotation.x};

  function updateRig(state:Pick<DriveState,'pose'|'wheels'>, mastYaw:number, mastPitch:number) {
    const pose=state.pose;const contact={} as Record<WheelName,number>;
    for(const name of WHEEL_NAMES){const g=measured[name],p=locateOnVehicle(pose,g.right,g.forward);contact[name]=terrainHeight(p.x,p.z);}
    const left=(contact.LF+contact.LM+contact.LR)/3,right=(contact.RF+contact.RM+contact.RR)/3;
    const front=(contact.LF+contact.RF)/2,rear=(contact.LR+contact.RR)/2;
    const pitch=clamp(Math.atan2(front-rear,measured.LF.forward-measured.LR.forward),-.28,.28);
    const roll=clamp(Math.atan2(right-left,measured.RF.right-measured.LF.right),-.28,.28);
    root.position.set(pose.x,(left+right)*.5-neutralGround,pose.z);root.rotation.y=Math.PI-pose.headingDeg*DEG;
    tilt.rotation.set(-pitch,0,-roll);
    // Solve remaining contact differences locally. Rocker and bogie axes are +X in model space.
    for(const side of ['L','R'] as const){rocker[side].rotation.x=rockerHome[side];bogie[side].rotation.x=bogieHome[side];}
    root.updateMatrixWorld(true);
    for(const side of ['L','R'] as const){
      const names=[`${side}F`,`${side}M`,`${side}R`] as WheelName[];
      const rockerZ=rocker[side].position.z+model.getObjectByName('chassis')!.position.z;
      const bogieZ=rockerZ+bogie[side].position.z;
      const a=names.map(name=>-(measured[name].forward-rockerZ));
      const b=names.map(name=>name.endsWith('F')?0:-(measured[name].forward-bogieZ));
      const residual=names.map(name=>{const pos=joints[name].getWorldPosition(new THREE.Vector3());return terrainHeight(pos.x,pos.z)+measured[name].radius-pos.y;});
      const dot=(x:number[],y:number[])=>x.reduce((sum,v,i)=>sum+v*y[i],0);
      const aa=dot(a,a),ab=dot(a,b),bb=dot(b,b),ar=dot(a,residual),br=dot(b,residual),det=aa*bb-ab*ab;
      if(Math.abs(det)>1e-6){
        rocker[side].rotation.x=rockerHome[side]+clamp((ar*bb-br*ab)/det,-.17,.17);
        bogie[side].rotation.x=bogieHome[side]+clamp((br*aa-ar*ab)/det,-.17,.17);
      }
    }
    for(const name of steerNames)steering[name].rotation.y=steerHome[name]-state.wheels[name].steerRad;
    for(const name of WHEEL_NAMES)joints[name].rotation.x=spinHome[name]+state.wheels[name].rollRad%(2*Math.PI);
    mastYawNode.rotation.y=mastYawHome-mastYaw*DEG;mastPitchNode.rotation.x=mastPitchHome-mastPitch*DEG;
    root.updateMatrixWorld(true);
    shadow.position.set(pose.x,terrainHeight(pose.x,pose.z)+.022,pose.z);shadow.rotation.set(-Math.PI*.5,0,-pose.headingDeg*DEG);
  }
  return { measured, antennaNeutral, mast, updateRig };
}
