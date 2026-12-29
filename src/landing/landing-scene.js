import * as THREE from 'three';
import { createShipModel } from '../ship-model.js';
import { createShipThrusters } from '../ship-thrusters.js';
import { MOON, sky, fov } from './landing-core.js';
import { frameHeight } from './motion/path.js';
import { keepAboveGround, makeCockpit, orientSite, portraitLens, makeOrbitPoseApplier, makePoseApplier, surfacePose } from './motion/camera.js';
import { orbitPose } from './motion/world-scene.js';
export { createWorldLandingScene as createPlanetLandingScene } from './motion/world-scene.js';
import { createSky, createGlobe, sunlight } from './landing-sky.js';
import { createTerrain } from './landing-terrain.js';
import { drapeGuide, makeSurveyor } from './remaster/rig-gear.js';
import { graphicsEnabled } from '../graphics/config.js';
import { aboveTerrainSun } from '../graphics/local-sun.js';

const { degToRad: rad, lerp, smoothstep } = THREE.MathUtils;
const HULL_HEIGHT = 2.6;
const eye = new THREE.Vector3(21 * Math.sin(rad(105)), 2, -21 * Math.cos(rad(105)));
const dropBearing = 245;
const stationDistance = 4.55;

function createGuide(scene,ground) {
  const target = new THREE.Group();
  const gold = new THREE.MeshBasicMaterial({
    color: 0xffcc68, side: THREE.DoubleSide, transparent: true, toneMapped: false, depthWrite: false,
  });
  for (let i = 0; i < 4; i++) {
    const arc = new THREE.Mesh(new THREE.RingGeometry(6.25, 6.42, 36, 1, rad(90 * i + 6), rad(78)), gold);
    arc.rotation.x = -Math.PI / 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(.16, .03, 1.8), gold);
    tick.rotation.y = rad(i * 90);
    tick.translateZ(6.4);
    target.add(arc, tick);
  }
  target.position.y = .07;
  drapeGuide(target,ground);
  const tether = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(), new THREE.Vector3(0, 1, 0),
  ]), new THREE.LineDashedMaterial({
    color: 0xffdd8b, transparent: true, dashSize: 1, gapSize: .6, toneMapped: false,
  }));
  tether.computeLineDistances();
  tether.frustumCulled = false;
  scene.add(target, tether);
  return (phase, height, time) => {
    target.visible = phase === 'descent' || phase === 'touchdown';
    tether.visible = phase === 'descent' && height > .5;
    gold.opacity = phase === 'touchdown' ? 1 - smoothstep(time, 0, .9) : .9;
    tether.scale.y = tether.material.scale = height;
  };
}

function createExperiment(scene,ground) {
  const frame = new THREE.Group();
  frame.rotation.y = -rad(dropBearing);
  frame.position.copy(eye).setY(0);
  frame.translateZ(-stationDistance);
  if (ground) frame.position.y=ground.height(frame.position.x,frame.position.z);
  const metal = new THREE.MeshStandardMaterial({ color: 0xadbfc7, metalness: .55, roughness: .45 });
  const base = new THREE.MeshStandardMaterial({ color: 0x2c3842, roughness: .8 });
  const brass = new THREE.MeshBasicMaterial({ color: 0xecc07b, toneMapped: false });
  const block = new THREE.BoxGeometry();
  function slab(width, height, depth, x, y, z, material) {
    const piece = new THREE.Mesh(block, material);
    piece.scale.set(width, height, depth);
    piece.position.set(x, y, z);
    frame.add(piece);
  }
  slab(1.85, .09, .6, 0, .045, 0, base);
  slab(1.76, .07, .14, 0, 2.42, 0, metal);
  const ticks = [];
  for (let i = 0; i <= 20; i++) {
    const y = .23 + i * .1, w = i % 5 === 0 ? .105 : .052;
    ticks.push(-w, y, .08, w, y, .08);
  }
  const scale = new THREE.BufferGeometry();
  scale.setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3));
  frame.add(new THREE.LineSegments(scale, new THREE.LineBasicMaterial({ color: 0xffe6b1 })));
  const geometry = new THREE.SphereGeometry(.14, 28, 18);
  const balls = [-1, 1].map(side => {
    slab(.056, 2.35, .11, side * .84, 1.23, 0, metal);
    slab(.065, .16, .124, side * .84, 2.2, 0, brass);
    const x = side * .42;
    const color = side < 0 ? 0xfffcf3 : 0x329aff;
    const ball = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: .3, roughness: .24,
    }));
    ball.position.x = x;
    if (ground) {
      const floor=frame.localToWorld(new THREE.Vector3(x,0,0));
      ball.userData.localHeight=ground.height(floor.x,floor.z)-frame.position.y;
    }
    slab(.31, .045, .17, x, 2.37, 0, base);
    slab(.56, .025, .055, x, .064, .3, new THREE.MeshBasicMaterial({color, toneMapped: false}));
    frame.add(ball);
    return ball;
  });
  scene.add(frame);
  return (visible, time) => {
    frame.visible = visible;
    if (!visible) return;
    for (let i = 0; i < 2; i++) {
      const ratio = Math.min(1, Math.max(0, time) / (i === 0 ? sky.moonDrop : sky.earthDrop));
      balls[i].position.y = .23 + (balls[i].userData.localHeight??0) + 2 * (1 - ratio ** 2);
    }
  };
}

function cameraLens(camera, aspect, degrees, offset = 0) {
  camera.aspect = aspect;
  camera.fov = degrees;
  camera.updateProjectionMatrix();
  // Offset the principal point only. A size or FOV change here would bias
  // comparisons of the angular sizes of Earth and the full Moon.
  if (offset) {
    if (aspect < 1) camera.projectionMatrix.elements[9] = -.34 * offset;
    else camera.projectionMatrix.elements[8] = .4 * offset;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
}

function aim(camera, yaw, pitch) {
  camera.rotation.set(rad(pitch), -rad(yaw), 0, 'YXZ');
}

function surfaceCamera(camera, aspect, view) {
  const { phase, time, height, power, reduced, panel, yaw = 285, pitch = 2.7, panelTime = 0 } = view;
  const side = phase === 'descent' && !reduced ? smoothstep(time, 0, 3.2) : 1;
  const walking = phase === 'surface';
  const ground = walking ? (reduced ? 1 : smoothstep(time, 0, 2.6))
    : phase === 'takeoff' ? 1 - smoothstep(time, 0, 1.8) : 0;
  const high = smoothstep(height, 0, 120);
  const azimuth = lerp(lerp(180, 135, side), 105, ground);
  const distance = lerp(lerp(32, 34 + 6 * high, side), 21, ground);
  const above = lerp(8.5, 3.5 + 5.5 * high, side);
  camera.position.set(distance * Math.sin(rad(azimuth)),
    lerp(height + HULL_HEIGHT + above, eye.y, ground), -distance * Math.cos(rad(azimuth)));
  if (ground && view.remaster?.ground) camera.position.y+=ground*view.remaster.ground.height(camera.position.x,camera.position.z);
  if (!reduced && power > 0) {
    camera.position.x += .03 * power * Math.sin(time * 29);
    camera.position.y += .03 * power * Math.sin(time * 41);
  }
  const offset = walking && (panel === 'sky' || panel === 'drop')
    ? (reduced ? 1 : smoothstep(panelTime, 0, panel === 'sky' ? 1.7 : .7)) : 0;
  const skyView = panel === 'sky';
  const bearing = walking ? 285 + THREE.MathUtils.euclideanModulo(yaw - 285 + 180, 360) - 180 : 285;
  const focus = skyView ? sky.azimuth + 1 : dropBearing;
  const delta = THREE.MathUtils.euclideanModulo(focus - bearing + 180, 360) - 180;
  const lookYaw = lerp(azimuth + 180 + ground * (bearing - 285), bearing + delta, offset);
  const startPitch = -Math.atan2(above + high * side * 3, distance + (1 - side) * 30) * 180 / Math.PI;
  const endPitch = lerp(startPitch, walking ? pitch : 2.7, ground);
  aim(camera, lookYaw, lerp(endPitch, skyView ? sky.elevation : -9.5, offset));
  cameraLens(camera, aspect, lerp(fov(aspect), Math.max(5.4, 4.8 / aspect), skyView ? offset ** 2 : 0), offset);
}

function positionInOrbit(camera, aspect, vessel, globe, view, endpointCamera) {
  const {u,point}=orbitPose(camera,aspect,vessel,1,MOON,view,(next,card,ratio)=>{
    if((next.shot??6)!==6)return surfacePose(next,card,ratio);
    surfaceCamera(endpointCamera,ratio,next);
    return {position:endpointCamera.position.clone(),quaternion:endpointCamera.quaternion.clone(),fov:endpointCamera.fov};
  });
  globe.material.uniforms.detail.value = smoothstep(u, .45, .95);
  return point;
}

function createWorld() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03050a);
  const key = new THREE.DirectionalLight(0xfff4e7, 4.8);
  key.position.copy(sunlight);
  scene.add(key, new THREE.HemisphereLight(0xc9defa, 0xd7c3a8, .45));
  return scene;
}

// Shared textures and the original flight vessel stay owned by the flight
// renderer. The two worlds use one clone, so even the optical pod stays intact.
export function createLandingScene({ renderer, ship, moonMap, earthMap, cloudMap, mobile, gearFactory, remaster }) {
  const surface = createWorld(), orbit = createWorld();
  const camera = new THREE.PerspectiveCamera(), endpointCamera = new THREE.PerspectiveCamera();
  const applyPose = makePoseApplier(), applyOrbitPose = makeOrbitPoseApplier();
  const vessel = new THREE.Group(), orbitalVessel = new THREE.Group();
  const body = new THREE.Group();
  vessel.add(body);
  surface.add(vessel);
  const rig=remaster ? makeSurveyor(vessel,body,MOON,ship,remaster) : null;
  const hull=rig?.hull ?? (ship ? ship.clone() : createShipModel());
  if (!rig) {
    body.scale.setScalar(10);
    body.add(hull);
  }
  body.position.y = HULL_HEIGHT;
  const terrain = createTerrain({scene: surface, ship: vessel, mobile, gearFactory:rig?undefined:gearFactory,remaster});
  const thrusters = rig ? rig.engines : createShipThrusters({ship: body});
  if (!rig) thrusters.setPortsVisible(!ship);
  const cockpit=remaster && makeCockpit(surface,camera,remaster);
  const guide = createGuide(surface,remaster?.ground);
  const experiment = createExperiment(surface,remaster?.ground);
  const { dome, earth, ring, sun } = createSky(earthMap, cloudMap);
  const globe = createGlobe(moonMap);
  orientSite(globe,MOON,remaster?.ground);
  if (remaster && mobile) {
    globe.geometry.dispose();
    globe.geometry=new THREE.SphereGeometry(1,128,64);
  }
  orbit.add(orbitalVessel, globe);
  const site = new THREE.Vector3(0, 1, 0);
  const scratch = new THREE.Vector3();

  const patch=new THREE.Group();
  if (remaster && terrain.group) {
    patch.name='near approach terrain';
    patch.position.copy(site);
    patch.scale.setScalar(1/MOON.radius);
    orbit.add(patch);
  }
  function render(input) {
    const view=remaster ? {...input,remaster} : input;
    const { phase, time, height, power, reduced, panel } = view;
    const flying = phase === 'approach' || phase === 'departure';
    const world = flying ? orbit : surface;
    if (dome.parent !== world) world.add(dome);
    const parent = flying ? orbitalVessel : vessel;
    if (body.parent !== parent) parent.add(body);
    const canvas = renderer.domElement;
    const width = canvas.clientWidth || canvas.width, pixels = canvas.clientHeight || canvas.height;
    const aspect = width / pixels;
    ring.visible = panel === 'sky';
    if (flying) {
      body.position.y = HULL_HEIGHT;
      const point=positionInOrbit(camera, aspect, orbitalVessel, globe, view, endpointCamera);
      if (remaster && terrain.group) {
        if (terrain.group.parent!==patch) patch.add(terrain.group);
        terrain.group.visible=point.distanceKm<3;
        globe.visible=point.distanceKm>1 || point.heightM>3000;
      }
      applyOrbitPose(camera,orbitalVessel,view);
    } else {
      if (remaster && terrain.group?.parent===patch) {
        surface.add(terrain.group);
        terrain.group.visible=true;
      }
      vessel.position.y = frameHeight(view);
      const compression = phase === 'touchdown' && !reduced
        ? .19 * Math.sin(Math.min(1, time / .58) * Math.PI) : 0;
      body.position.y = HULL_HEIGHT - compression;
      guide(phase, height, time);
      experiment(panel === 'drop', view.dropTime ?? -1);
      rig?.update(view);
      if (rig) view.device=rig.legs[2].shoe;
      terrain.update(view);
      camera.near = .08;
      camera.far = 56000;
      if (phase === 'surface') surfaceCamera(camera, aspect, view);
      else {
        let pose;
        if((view.shot??6)===6){
          surfaceCamera(endpointCamera, aspect, view);
          pose={position:endpointCamera.position.clone(),quaternion:endpointCamera.quaternion.clone(),fov:endpointCamera.fov};
        }else pose=surfacePose(view,MOON,aspect);
        applyPose(camera,pose,view,aspect);
      }
    }
    if (flying) rig?.update(view);
    else keepAboveGround(camera,remaster?.ground);
    portraitLens(camera,view,pixels);
    rig?.detail(camera,pixels,view);
    cockpit?.update(view,aspect);
    thrusters.update(reduced ? 0 : time * 1000, flying ? {forward: .6} : {lift: power});
    if(graphicsEnabled('sunVisibility','moon')){
      const visibility=!flying&&terrain.heightAt?aboveTerrainSun(camera.position,sun.position,terrain.heightAt):1;
      sun.visible=visibility>.001;
      sun.material.uniforms.terrainVisibility.value=visibility;
    }
    dome.position.copy(camera.position);
    dome.scale.setScalar(flying ? 5 : 40000);
    camera.updateMatrixWorld(true);
    world.updateMatrixWorld(true);
    renderer.render(world, camera);

    function project(position) {
      scratch.copy(position).applyMatrix4(camera.matrixWorldInverse);
      const behind = scratch.z >= 0;
      if (behind) {
        // A direction behind the eye must not mirror across the screen.
        scratch.z = -Math.max(.000001, Math.hypot(scratch.x, scratch.y) * .12);
      }
      scratch.applyMatrix4(camera.projectionMatrix);
      const { x, y } = scratch;
      return {
        x: width * (.5 + .5 * x), y: pixels * (.5 - .5 * y),
        visible: !behind && Math.abs(x) <= 1 && Math.abs(y) <= 1,
      };
    }
    const solarMarker=project(sun.getWorldPosition(scratch));
    solarMarker.visible=solarMarker.visible&&sun.visible;
    return {
      earth: project(earth.getWorldPosition(scratch)),
      sun: solarMarker,
      earthRing: project(ring.getWorldPosition(scratch)),
      site: project(flying ? site : new THREE.Vector3()),
    };
  }

  let disposed=false;
  return {
    render, ready: terrain.ready,
    dispose() {
      if (disposed) return;
      disposed=true;
      cockpit?.dispose();
      terrain.dispose();
      thrusters.dispose();
      if (ship && !rig) hull.removeFromParent();
      const resources = new Set();
      for (const world of [orbit, surface]) world.traverse(object => {
        if (object.geometry) resources.add(object.geometry);
        if (object.material) (Array.isArray(object.material)?object.material:[object.material]).forEach(material=>resources.add(material));
      });
      if (ship && rig) ship.traverse(node=>{
        resources.delete(node.geometry);
        for (const material of [node.material].flat()) resources.delete(material);
      });
      for (const resource of resources) if (!remaster?.borrowed?.has(resource)) resource.dispose();
    },
  };
}
