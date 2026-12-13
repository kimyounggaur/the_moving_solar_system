import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const mounts = ['Fore', 'Port', 'Starboard'];
const deployed = -Math.atan2(.96, 1.8);

// Match the articulated model's three pivots even if the optional GLB is missing.
function simpleGear() {
  const group = new THREE.Group();
  const length = Math.hypot(.96, 1.8);
  const metal = new THREE.MeshStandardMaterial({ color: 0xf0cca0 });
  const shaft = new THREE.CylinderGeometry(.16, .09, length, 10).translate(0, -length / 2, 0);
  const pad = new THREE.CylinderGeometry(.2, .45, .2, 10).translate(0, -.1, 0);
  for (const [i, side] of [0, -1, 1].entries()) {
    const mount = new THREE.Group();
    mount.position.set(2.74 * side, 2, side ? 2.55 : -2.35);
    mount.rotation.y = side ? 1.2 * side : Math.PI;
    const leg = new THREE.Mesh(shaft, metal);
    const foot = new THREE.Mesh(pad, metal);
    leg.name = mounts[i] + 'Shock';
    foot.name = mounts[i] + 'Shoe';
    foot.position.y = -length;
    leg.add(foot);
    mount.add(leg);
    group.add(mount);
  }
  return group;
}

function release(gear) {
  gear.removeFromParent();
  const resources = new Set();
  gear.traverse(node => {
    if (node.isMesh) resources.add(node.geometry).add(node.material);
  });
  resources.forEach(resource => resource.dispose());
}

let gearBytes;
function gearAsset() {
  const root = (import.meta.env?.BASE_URL ?? './') + 'assets/ship/lunar-surveyor/';
  gearBytes ??= fetch(root + 'landing-gear.glb').then(response => {
    if (!response.ok) throw new Error('착륙 다리를 불러오지 못했어요.');
    return response.arrayBuffer();
  }).catch(error => {
    gearBytes = undefined;
    throw error;
  });
  return gearBytes.then(bytes => new GLTFLoader().parseAsync(bytes, root));
}

export function attachGear(ship) {
  let model, disposed = false;
  const joints = [];
  const ready = gearAsset().then(({ scene }) => scene, simpleGear).then(gear => {
    if (disposed) return release(gear);
    model = gear;
    for (const name of mounts) {
      joints.push([gear.getObjectByName(name + 'Shock'), gear.getObjectByName(name + 'Shoe')]);
    }
    ship.add(gear);
  });
  return {
    ready,
    update({ phase, time, reduced }) {
      const { smoothstep, lerp } = THREE.MathUtils;
      let extension = 1;
      if (!reduced && phase === 'descent') extension = smoothstep(time, 0, 3.2);
      if (phase === 'takeoff') extension = 1 - smoothstep(time, 1.15, 4.35);
      for (const [leg, shoe] of joints) {
        leg.rotation.x = lerp(1.51, deployed, extension);
        shoe.rotation.x = -leg.rotation.x;
      }
    },
    dispose() {
      disposed = true;
      if (model) release(model);
      joints.length = 0;
    },
  };
}
