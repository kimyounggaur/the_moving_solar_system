import * as THREE from 'three';
import { fov, siteSky } from '../landing-core.js';
import { frameHeight, gearExtension, smooth01 } from './path.js';

const rad = THREE.MathUtils.degToRad;
const up = new THREE.Vector3(0, 1, 0);

export const HULL_HEIGHT = 2.6;

// Calculate a stable camera pose in local metres. The camera lerps between
// actual poses on changes and does not own flight or physics state.
export function surfacePose(view, card, aspect = 1.7, probe = card.mode === 'probe') {
  const h = frameHeight(view), time = view.time ?? 0;
  const shot = view.shot ?? 6;
  const center = new THREE.Vector3(0, h + (probe ? 1.7 : HULL_HEIGHT), 0);
  let position = new THREE.Vector3(), target = new THREE.Vector3();
  let degrees = fov(aspect);
  const high = smooth01(h / 120);
  const rear = shot === 2 ? 20 : 38;
  if (view.phase === 'surface') {
    const walking = view.reduced ? 1 : smooth01(time / 2.6);
    const yaw = rad(view.yaw ?? 285), pitch = rad(view.pitch ?? 2.7);
    const info = siteSky(card);
    const look = new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    if (view.panel === 'sky' && info.visible) {
      const a = rad(info.azimuth), e = rad(info.elevation);
      look.lerp(new THREE.Vector3(Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e)), view.reduced ? 1 : smooth01((view.panelTime ?? 0)/1.4)).normalize();
    }
    position.set(16, 2, 13).lerp(new THREE.Vector3(28, 11, 26), 1-walking);
    target.copy(position).addScaledVector(look, 40);
  } else if (shot === 1) {
    position.copy(center).add(new THREE.Vector3(0, probe ? .1 : 1.4, probe ? -.8 : -4.8));
    target.copy(position).add(new THREE.Vector3(0, -Math.max(.5, Math.min(30, h*.18)), -22));
  } else if (shot === 4) {
    const a = rad(view.yaw ?? 135), e = rad(THREE.MathUtils.clamp(view.pitch ?? 12, -10, 80));
    const dist = THREE.MathUtils.clamp(35*(view.zoom ?? 1), 12, 75);
    position.copy(center).add(new THREE.Vector3(Math.sin(a)*Math.cos(e)*dist, Math.sin(e)*dist+3, -Math.cos(a)*Math.cos(e)*dist));
    target.copy(center);
  } else if (shot === 5) {
    if(probe){
      position.set(2.6,h+1.9,2.6);target.set(0,h+.04,0);
    }else{
      const ex=gearExtension(view,card.mode==='dock');
      const fx=THREE.MathUtils.lerp(2.74*.8,3.65,ex),fz=THREE.MathUtils.lerp(2.55,3.25,ex);
      const fy=THREE.MathUtils.lerp(2,.065,ex);
      position.set(fx+(aspect<1?2.65:2.05),h+fy+1.05,fz+1.05);
      target.set(fx-.23,h+fy-.32,fz-.17);
    }
    degrees = Math.max(55, degrees);
  } else if (shot === 2 || shot === 3) {
    const distance = rear + ((view.parachute || probe) ? 11 : 0);
    position.copy(center).add(new THREE.Vector3(view.parachute ? 8 : 0, shot === 2 ? 6.5 : 13, distance));
    target.copy(center).add(new THREE.Vector3(0, -Math.min(h*.08, 13), -5));
  } else {
    const side = view.reduced ? 1 : view.phase === 'descent' ? smooth01(time / 3.2) : 1;
    const azimuth = rad(180 - 45*side);
    const near=probe?0:(view.reduced?0:1-smooth01(h/(card.mode==='dock'?6:8)));
    const distance = 32 + 6*side + 4*high + (view.parachute || probe ? 10 : 0) + (aspect < 1 ? 4 : 0)-near*(card.mode==='dock'?18:10);
    position.set(distance*Math.sin(azimuth), center.y + 8.5 - 4*side + 6*high-2*near, -distance*Math.cos(azimuth));
    target.copy(center).add(new THREE.Vector3(0, view.parachute&&view.phase==='descent'?6:-Math.min(23,h*.12)-near, -3));
    if (view.phase === 'takeoff' && view.motion === 'recovery') {
      position.multiplyScalar(1+.7*smooth01(time/3)); target.copy(center);
    }
  }
  if (!probe) position.y = Math.max(.25, position.y);
  if (view.phase !== 'surface' && !view.reduced && shot === 6 && (view.power ?? 0) > 0) {
    position.x += .025*view.power*Math.sin(time*31);
    position.y += .025*view.power*Math.sin(time*37);
  }
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(position, target, up));
  return { position, quaternion:q, fov:degrees };
}

// A bounded transition is blended from the last camera pose while its target
// keeps tracking the descending craft. A still capture is dt=0 and cannot
// accidentally advance the interpolation.
export function makePoseApplier() {
  let key, elapsed = .45, fromPosition, fromQ, fromFov, last;
  return (camera, pose, view, aspect) => {
    const nextKey = (view.shot ?? 6) + ':' + (view.phase === 'surface' ? 'surface' : 'flight');
    if (nextKey !== key) {
      fromPosition = last?.position.clone();
      fromQ = last?.quaternion.clone(); fromFov = last?.fov;
      elapsed = fromPosition && !view.reduced ? 0 : .45;
      key = nextKey;
    }
    elapsed = Math.min(.45, elapsed+Math.max(0, Math.min(.05,view.dt ?? 0)));
    const t = smooth01(elapsed/.45);
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    camera.fov = pose.fov;
    if (fromPosition && t < 1) {
      camera.position.lerpVectors(fromPosition,pose.position,t);
      if(view.phase!=='surface'){
        const center=new THREE.Vector3(0,frameHeight(view)+HULL_HEIGHT,0);
        const a=fromPosition.clone().sub(center),b=pose.position.clone().sub(center);
        const d=THREE.MathUtils.lerp(a.length(),b.length(),t);
        if(a.lengthSq()>.01&&b.lengthSq()>.01&&camera.position.distanceTo(center)<Math.min(5,d)){
          a.normalize();b.normalize();
          const q=new THREE.Quaternion().setFromUnitVectors(a,b);
          a.applyQuaternion(new THREE.Quaternion().slerp(q,t)).multiplyScalar(d);
          camera.position.copy(center).add(a);
          camera.position.y=Math.max(.25,camera.position.y);
        }
      }
      camera.quaternion.slerpQuaternions(fromQ,pose.quaternion,t);
      camera.fov = THREE.MathUtils.lerp(fromFov,pose.fov,t);
    }
    camera.near = .055;
    camera.far = 56000;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    last = {position:camera.position.clone(), quaternion:camera.quaternion.clone(), fov:camera.fov};
  };
}

// Compute a direction in the lesson's east/up/south coordinate convention.
export function sunDirection(card) {
  const a = rad(card.sunAzimuth), e = rad(card.sunElevation);
  return new THREE.Vector3(Math.sin(a)*Math.cos(e), Math.sin(e), -Math.cos(a)*Math.cos(e));
}

export function shadowOffset(height, sun, limit=160) {
  if (!(sun.y > 0)) return null;
  const projected = new THREE.Vector3(-height*sun.x/Math.max(.015,sun.y),0,-height*sun.z/Math.max(.015,sun.y));
  if (projected.length()>limit) projected.setLength(limit);
  return projected;
}

// In orbit the vessel and camera are in radius units and their scale changes
// rapidly. Blend in the vessel's local frame, then transform with the current
// vessel pose. Interpolate the offset direction on an arc (not a chord that
// crosses the hull), keeping the near/far planes of the current orbital pose.
export function makeOrbitPoseApplier() {
  let phase, shot, elapsed=.45, from, last;
  return (camera,vessel,view) => {
    const inv=vessel.quaternion.clone().invert();
    const scale=Math.max(Number.EPSILON,vessel.scale.x);
    const local=camera.position.clone().sub(vessel.position).applyQuaternion(inv).divideScalar(scale);
    const q=inv.clone().multiply(camera.quaternion);
    const fov=camera.fov;
    const target={position:local, quaternion:q, fov};
    if(phase!==view.phase) {
      phase=view.phase; shot=view.shot??6; elapsed=.45;from=null;last=null;
    } else if(shot!==(view.shot??6)) {
      shot=view.shot??6;from=last;elapsed=from&&!view.reduced?0:.45;
    }
    elapsed=Math.min(.45,elapsed+Math.max(0,Math.min(.05,view.dt??0)));
    const t=smooth01(elapsed/.45);
    const a=from?.position.length(),b=local.length();
    if(from&&t<1&&a>1e-6&&b>1e-6){
      const dir=from.position.clone().normalize();
      const turn=new THREE.Quaternion().setFromUnitVectors(dir,local.clone().normalize());
      local.copy(dir.applyQuaternion(new THREE.Quaternion().slerp(turn,t)).multiplyScalar(THREE.MathUtils.lerp(a,b,t)));
      const desiredQ=q.clone();q.copy(from.quaternion).slerp(desiredQ,t);
      target.fov=THREE.MathUtils.lerp(from.fov,fov,t);
      camera.position.copy(local).multiplyScalar(scale).applyQuaternion(vessel.quaternion).add(vessel.position);
      camera.quaternion.copy(q).premultiply(vessel.quaternion);
      camera.fov=target.fov;camera.updateProjectionMatrix();
    }
    last={position:local.clone(),quaternion:q.clone(),fov:target.fov};
  };
}
