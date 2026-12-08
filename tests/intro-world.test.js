import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createCore } from '../src/intro-world.js';
import { projectIntroMoon } from '../src/intro-motion.js';
const core = createCore(THREE), world = core.buildWorld();
const viewports = [
  [1280,720],[1920,1080],[2560,1080],[1024,768],[844,390],[768,1024],
  [390,664,256],[390,700,292],[390,844,436],[360,640,234],[430,932,524],[412,915,507],
];
const approx = (actual, expected, error=.001) => assert.ok(Math.abs(actual-expected) < error, `${actual} ≠ ${expected}`);

test('B path matches original and continuous finished camera in 12 layouts, with ordered sunrise and earthrise', () => {
  for (const [w,h,top] of viewports) {
    const path = core.buildPath(world,w,h,top);
    const first = path.sample(0), last = path.sample(8);
    approx(first.position.distanceTo(path.start.position),0); approx(first.quaternion.angleTo(path.start.quaternion),0);
    approx(last.position.distanceTo(path.vista.position),0); approx(last.quaternion.angleTo(path.vista.quaternion),0);
    approx(last.fov,path.vista.fov);
    let sunrise, earthrise;
    for (let i=0;i<=160;i++) {
      const t=i/20, seen=core.observe(world,path.sample(t),w/h);
      for (const body of ['sun','moon','earth']) assert.ok(Number.isFinite(seen[body].screen[0]) && Number.isFinite(seen[body].screen[1]));
      if (t < path.sunriseAt-.001 && t > path.dawnAt) assert.ok(!seen.sunOnScreen || seen.sunHidden>=.49, `${w}x${h} half of Sun exposed early (${t}): ${seen.sunHidden}`);
      if (sunrise===undefined&&seen.sunOnScreen&&seen.sunHidden<.5) sunrise=t;
      if (earthrise===undefined&&seen.earthOnScreen&&seen.earthHidden<.5) earthrise=t;
    }
    assert.ok(sunrise>=3.2&&sunrise<=3.65,`${w}x${h}: sunrise ${sunrise}`);
    assert.ok(earthrise>=4.4&&earthrise<=4.9&&earthrise>sunrise,`${w}x${h}: earthrise ${earthrise}`);
    if(path.params.stack) {
      const camera=new THREE.PerspectiveCamera(last.fov,w/h,.004,9000);
      camera.position.copy(last.position);camera.quaternion.copy(last.quaternion);camera.updateMatrixWorld();
      const seen=core.observe(world,last,w/h), horizon=(1-seen.limbTop.clone().project(camera).y)*h/2;
      assert.ok(horizon<top);assert.ok(seen.sun.screen[1]*h<horizon);
    }
  }
});

test('pilot handoff inverts the native off-axis disc projection on both phone and desktop', () => {
  for (const [w,h,top] of [[1280,720],[390,664,256],[390,844,436]]) {
    const path=core.buildPath(world,w,h,top);
    const landing={ center:{ x:w*.29,y:h*.50 }, diameter:h*.368, fov:50 };
    for (const at of [0.5,3.3,7.8,8]) {
      const from=path.sample(at), result=core.branchPose(world,from,'pilot',700,landing,w,h);
      const {pose}=result;
      const camera=new THREE.PerspectiveCamera(pose.fov,w/h,.004,9000);
      camera.position.copy(pose.position);camera.quaternion.copy(pose.quaternion);camera.updateMatrixWorld();
      const disc=projectIntroMoon(camera,world.M,core.R_MOON,w,h);
      approx(disc.center.x,landing.center.x);approx(disc.center.y,landing.center.y);approx(disc.diameter,landing.diameter);approx(disc.fov,landing.fov);
      assert.equal(core.branchPose(world,from,'pilot',0,landing,w,h).pose,from);
    }
  }
});

test('idle sway starts exactly at vista, finite planet phases and expected frame-relative rates', () => {
  const path=core.buildPath(world,390,844,436);
  const first=core.idlePose(world,path,0), next=core.idlePose(world,path,37.5,0.2,-0.1);
  approx(first.position.distanceTo(path.vista.position),0);
  approx(first.quaternion.angleTo(path.vista.quaternion),0);
  assert.ok(next.position.distanceTo(path.vista.position)>0);
  for(const phase of Object.values(path.phases)) assert.ok(Number.isFinite(phase));
  const drift=id=>(1/world.design.periods[id]-1/world.design.periods.jupiter)*360*.3;
  approx(drift('mercury'),3.6);approx(drift('venus'),2.16);approx(drift('jupiter'),0);
  approx(drift('saturn'),-.18);approx(drift('uranus'),-.27);approx(drift('neptune'),-.3272727);
});
