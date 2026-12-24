import * as THREE from 'three';
import { createShipModel } from '../ship-model.js';
import { createShipThrusters } from '../ship-thrusters.js';
import { MOON, sky, fov, approach, siteSky } from './landing-core.js';
import { createSky, createGlobe, sunlight } from './landing-sky.js';
import { createTerrain } from './landing-terrain.js';

const { degToRad: rad, lerp, smoothstep } = THREE.MathUtils;
const HULL_HEIGHT = 2.6;
const eye = new THREE.Vector3(21 * Math.sin(rad(105)), 2, -21 * Math.cos(rad(105)));
const dropBearing = 245;
const stationDistance = 4.55;

function createGuide(scene) {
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

function createExperiment(scene) {
  const frame = new THREE.Group();
  frame.rotation.y = -rad(dropBearing);
  frame.position.copy(eye).setY(0);
  frame.translateZ(-stationDistance);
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
      balls[i].position.y = .23 + 2 * (1 - ratio ** 2);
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

function positionInOrbit(camera, aspect, vessel, globe, view) {
  const u = THREE.MathUtils.clamp(view.phase === 'approach' ? view.time / 7 : 1 - view.time / 3.6, 0, 1);
  const point = approach(u);
  const angle = rad(MOON.latitude - point.latitude);
  const R = 1 + point.altitude;
  const pitchToSite = Math.atan2(Math.cos(angle) - R, Math.sin(angle));
  const pitch = lerp(-Math.PI / 2, pitchToSite, smoothstep(u, 0, .3)) * (1 - smoothstep(u, .66, 1));
  const length = point.altitude * .08;
  // Local -Z points ahead; the camera looks 3 ship lengths beyond the bow.
  vessel.position.set(0, R * Math.cos(angle), R * Math.sin(angle));
  vessel.rotation.x = angle + pitch;
  vessel.scale.setScalar(length / 10);
  camera.position.set(0, .85, 3.2).multiplyScalar(length)
    .applyQuaternion(vessel.quaternion).add(vessel.position);
  camera.rotation.set(vessel.rotation.x - Math.atan2(.85, 6.2), 0, 0);
  camera.near = length * .5;
  camera.far = 8;
  cameraLens(camera, aspect, fov(aspect));
  globe.material.uniforms.detail.value = smoothstep(u, .45, .95);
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
export function createLandingScene({ renderer, ship, moonMap, earthMap, cloudMap, mobile, gearFactory }) {
  const surface = createWorld(), orbit = createWorld();
  const camera = new THREE.PerspectiveCamera();
  const vessel = new THREE.Group(), orbitalVessel = new THREE.Group();
  const body = new THREE.Group();
  const hull = ship ? ship.clone() : createShipModel();
  body.scale.setScalar(10);
  body.position.y = HULL_HEIGHT;
  body.add(hull);
  vessel.add(body);
  surface.add(vessel);
  const terrain = createTerrain({scene: surface, ship: vessel, mobile, gearFactory});
  const thrusters = createShipThrusters({ship: body});
  thrusters.setPortsVisible(!ship);
  const guide = createGuide(surface);
  const experiment = createExperiment(surface);
  const { dome, earth, ring, sun } = createSky(earthMap, cloudMap);
  const globe = createGlobe(moonMap);
  orbit.add(orbitalVessel, globe);
  const site = new THREE.Vector3(0, 1, 0);
  const scratch = new THREE.Vector3();

  function render(view) {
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
      body.position.y = 0;
      positionInOrbit(camera, aspect, orbitalVessel, globe, view);
    } else {
      vessel.position.y = height;
      const compression = phase === 'touchdown' && !reduced
        ? .19 * Math.sin(Math.min(1, time / .58) * Math.PI) : 0;
      body.position.y = HULL_HEIGHT - compression;
      guide(phase, height, time);
      experiment(panel === 'drop', view.dropTime ?? -1);
      terrain.update(view);
      camera.near = .08;
      camera.far = 56000;
      surfaceCamera(camera, aspect, view);
    }
    thrusters.update(reduced ? 0 : time * 1000, flying ? {forward: .6} : {lift: power});
    dome.position.copy(camera.position);
    dome.scale.setScalar(flying ? 5 : 40000);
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
    return {
      earth: project(earth.getWorldPosition(scratch)),
      sun: project(sun.getWorldPosition(scratch)),
      earthRing: project(ring.getWorldPosition(scratch)),
      site: project(site),
    };
  }

  return {
    render, ready: terrain.ready,
    dispose() {
      terrain.dispose();
      thrusters.dispose();
      if (ship) hull.removeFromParent();
      const resources = new Set();
      for (const world of [orbit, surface]) world.traverse(object => {
        if (object.geometry) resources.add(object.geometry);
        if (object.material) resources.add(object.material);
      });
      for (const resource of resources) resource.dispose();
    },
  };
}

// Lightweight, explicitly schematic worlds for sites without a bespoke scene.
export function createPlanetLandingScene({ renderer, card, ship, earthMap, mobile = false }) {
  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, .1, 5000);
  const resources = [];
  const keep = resource => (resources.push(resource), resource);
  world.background = new THREE.Color(card.atmosphere?.sky?.top || '#080d1b');
  world.add(new THREE.HemisphereLight(0xdbe8ff, 0x51483d, 1.4));
  const sunLight = new THREE.DirectionalLight(0xffecc9, 2.2);
  const azimuth = rad(card.sunAzimuth), elevation = rad(card.sunElevation);
  sunLight.position.set(100*Math.sin(azimuth)*Math.cos(elevation),100*Math.sin(elevation),-100*Math.cos(azimuth)*Math.cos(elevation));
  world.add(sunLight);
  if(card.atmosphere?.sky) world.fog = new THREE.FogExp2(card.atmosphere.sky.horizon, Math.min(.016,card.atmosphere.sky.fogDensity || .001));
  // Low-poly terrain follows the card colors, with a level landing pad and
  // distinct deterministic relief instead of borrowing lunar geography.
  const terrain = keep(new THREE.PlaneGeometry(2000,2000,mobile?48:72,mobile?48:72));
  const pos=terrain.attributes.position;
  const seedAngle=[...card.id].reduce((n,c)=>n+c.charCodeAt(0),0)*.017;
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i), y=pos.getY(i), d=Math.hypot(x,y);
    const weight=THREE.MathUtils.smoothstep(d,15,90);
    pos.setZ(i, weight*(1.8*Math.sin(x*.027+seedAngle)*Math.cos(y*.021-seedAngle)+.9*Math.sin((x+y)*.071)));
  }
  terrain.computeVertexNormals();
  const ground = new THREE.Mesh(terrain, keep(new THREE.MeshStandardMaterial({color:card.ground?.base || '#777777', roughness:1})));
  ground.rotation.x = -Math.PI / 2; world.add(ground);
  const rockGeo = keep(new THREE.DodecahedronGeometry(1, 0));
  const rockMat = keep(new THREE.MeshStandardMaterial({color:card.ground?.dark || '#555555', roughness:1}));
  let seed = 1583; const random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296);
  for (let i=0; i<(mobile ? (card.mobileRocks || 60) : (card.rocks || 110)); i++) {
    const angle = random()*Math.PI*2, distance = 15 + random()*240, size=.5 + random()*3;
    const rock = new THREE.Mesh(rockGeo, rockMat); rock.position.set(Math.sin(angle)*distance, size*.25, Math.cos(angle)*distance); rock.scale.set(size,size*.5,size); world.add(rock);
  }
  const vessel = new THREE.Group();
  const body = ship ? ship.clone() : createShipModel();
  body.scale.setScalar(10); body.position.y=2.6;
  if(!ship) body.traverse(object=>{ if(object.isMesh){ if(object.geometry) keep(object.geometry); for(const material of Array.isArray(object.material)?object.material:[object.material]) if(material) keep(material); } });
  vessel.add(body); world.add(vessel);
  const canopy = new THREE.Group();
  const fabric=new THREE.Mesh(keep(new THREE.SphereGeometry(12,32,12,0,Math.PI*2,0,Math.PI/2)),keep(new THREE.MeshStandardMaterial({color:0xe7b76a,side:THREE.DoubleSide,roughness:.9})));
  fabric.position.y=18; canopy.add(fabric);
  const lines=[];
  for(let i=0;i<8;i++){const a=i*Math.PI/4;lines.push(Math.cos(a)*12,18,Math.sin(a)*12,0,5,0);}
  const lineGeo=keep(new THREE.BufferGeometry()); lineGeo.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));
  canopy.add(new THREE.LineSegments(lineGeo,keep(new THREE.LineBasicMaterial({color:0xf2eee0}))));
  vessel.add(canopy);
  const info = card.skyBody;
  let planet = null;
  if (info) {
    const distance=600, diameter=Math.min(70, Math.max(.05, info.diameter || 2));
    planet = new THREE.Mesh(keep(new THREE.SphereGeometry(distance*Math.tan(THREE.MathUtils.degToRad(diameter/2)), 32, 20)), keep(new THREE.MeshBasicMaterial({color: info.id==='sun' ? 0xffe8a8 : earthMap ? 0xffffff : 0x9eb4d2,map:info.id==='sun'?null:earthMap??null,fog:false})));
    const skyData = siteSky(card);
    const az=THREE.MathUtils.degToRad(skyData.azimuth || 0), el=THREE.MathUtils.degToRad(skyData.elevation || 0);
    planet.position.set(distance*Math.sin(az)*Math.cos(el), distance*Math.sin(el), -distance*Math.cos(az)*Math.cos(el)); world.add(planet);
    if(info.id==='saturn') {
      const r=distance*Math.tan(THREE.MathUtils.degToRad(diameter/2));
      const ring=new THREE.Mesh(keep(new THREE.RingGeometry(r*1.22,r*2.25,64)),keep(new THREE.MeshBasicMaterial({color:0xd5c298,side:THREE.DoubleSide,transparent:true,opacity:.87,fog:false})));
      ring.rotation.set(1.14,.15,.1); planet.add(ring);
    }
  }
  function render(view) {
    const canvas=renderer.domElement, width=canvas.clientWidth||canvas.width, height=canvas.clientHeight||canvas.height;
    camera.aspect=width/height; camera.updateProjectionMatrix();
    vessel.position.y=Math.max(0,view.height || 0);
    canopy.visible=view.phase==='descent' && !!view.parachute;
    if (view.phase === 'surface') {
      camera.position.set(16, 3, 13);
      const yaw=THREE.MathUtils.degToRad(view.yaw || 0), pitch=THREE.MathUtils.degToRad(view.pitch || 0);
      camera.lookAt(camera.position.x+Math.sin(yaw)*Math.cos(pitch)*100, camera.position.y+Math.sin(pitch)*100, camera.position.z-Math.cos(yaw)*Math.cos(pitch)*100);
    } else {
      camera.position.set(28,Math.max(12,vessel.position.y+14),40); camera.lookAt(0,vessel.position.y+3,0);
    }
    renderer.render(world,camera);
    const point={x:width*.5,y:height*.5,visible:true};
    function screenPoint(object) {
      if(!object)return point;
      const projected=object.getWorldPosition(new THREE.Vector3()).project(camera);
      return {x:(projected.x+1)*width/2,y:(1-projected.y)*height/2,visible:Math.abs(projected.x)<=1&&Math.abs(projected.y)<=1&&projected.z<1&&projected.z>=-1};
    }
    return {earth:screenPoint(planet),sun:point,earthRing:point,site:point};
  }
  return {render, ready:Promise.resolve(), dispose(){new Set(resources).forEach(resource=>resource.dispose());}};
}
