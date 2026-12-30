import * as THREE from 'three';
import { createShipModel } from '../../ship-model.js';

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number.isFinite(x) ? x : lo));
const smooth = (lo, hi, x) => {
  const t = clamp((x - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};
const enabled = (frame, id) => frame.effects?.has(id) ?? true;
const UP = new THREE.Vector3(0, 1, 0);
const AFT = new THREE.Vector3(0, 0, 1);
const DOWN = new THREE.Vector3(0, -1, 0);

export function plumeDimensions({ hM = 0, throttle01 = 0, width = 1, expand = true } = {}) {
  const a = clamp(throttle01);
  const p = expand ? 1 - Math.exp(-Math.max(0, hM) / 16000) : 0;
  return {
    active: a > .01, spread01: p,
    radius: width * (.12 + .28 * p) * Math.sqrt(a),
    length: width * (1.9 - .65 * p) * a
  };
}

export function coneEnvelope(ageS, allowed = true) {
  if (!allowed || !Number.isFinite(ageS) || ageS < 0 || ageS >= 1) {
    return { visible: false, radius: 0, opacity: 0 };
  }
  const grow = smooth(0, .18, ageS);
  return {
    visible: true,
    radius: .35 + .65 * grow,
    opacity: .38 * grow * (1 - smooth(.55, 1, ageS))
  };
}

// Open, UV-mapped revolved surface. Width/length uniforms deform the vertices
// without reallocating buffers as altitude and throttle change.
function axialGeometry(radial, segments) {
  const g = new THREE.BufferGeometry();
  const positions = [], uv = [], normal = [], index = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * Math.PI * 2;
      const x = Math.cos(a), z = Math.sin(a);
      positions.push(x, t, z);
      normal.push(x, 0, z);
      uv.push(j / radial, t);
      if (i < segments && j < radial) {
        const k = i * (radial + 1) + j, m = k + radial + 1;
        index.push(k, m, k + 1, k + 1, m, m + 1);
      }
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

function plumeMaterial(core = false) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true,
    side: THREE.FrontSide, toneMapped: true,
    uniforms: {
      inlet: { value: .05 }, radius: { value: .12 }, lengthM: { value: 1 },
      power: { value: 0 }, expansion: { value: 0 }, clock: { value: 0 },
      warm: { value: new THREE.Color('#FFAA58') }, cold: { value: new THREE.Color('#A3D7FF') },
      core: { value: core ? 1 : 0 }
    },
    vertexShader: `
      uniform float inlet,radius,lengthM,expansion,core;
      varying vec2 vUv; varying vec3 eyeNormal,eyeVector;
      void main(){
        vUv=uv; float t=uv.y;
        float shape=pow(t, mix(1.13,.71,expansion));
        float width=mix(inlet,radius,shape);
        // The inlet never moves. The core narrows towards the end.
        width*=mix(1.,.48,core);
        width*=mix(1.,.45,core*pow(t,3.));
        vec3 p=vec3(position.x*width,t*lengthM,position.z*width);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        eyeNormal=normalize(normalMatrix*normalize(vec3(position.x,-(radius-inlet)/max(.04,lengthM),position.z)));
        eyeVector=-eye.xyz;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      uniform float power,expansion,clock,core;
      uniform vec3 warm,cold;
      varying vec2 vUv; varying vec3 eyeNormal,eyeVector;
      void main(){
        float t=vUv.y;
        float fade=(1.-smoothstep(.24,1.,t));
        float across=pow(abs(dot(normalize(eyeNormal),normalize(eyeVector))),.5);
        float grain=.92+.08*sin(t*38.+sin(vUv.x*31.4159)*.6-clock*11.);
        vec3 hue=mix(warm,cold,expansion);
        vec3 color=mix(hue,vec3(1.,.77+.18*expansion,.44+.52*expansion),core*.48)*(1.35+core*.82);
        float alpha=power*fade*fade*grain*across*mix(.44,.86,core);
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

function coneMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true,
    side: THREE.FrontSide, toneMapped: true,
    uniforms: {
      growth: { value: 0 }, envelope: { value: 0 }, width: { value: 1 },
      tint: { value: new THREE.Color('#E9CFCA') }
    },
    vertexShader: `
      uniform float growth,width;
      varying vec2 vUv;varying vec3 eyeNormal,eyeVector;
      void main(){
        vUv=uv;
        float r=width*growth*mix(.18,.73,uv.y);
        vec3 p=vec3(position.x*r,uv.y*width*.76,position.z*r);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        eyeNormal=normalize(normalMatrix*vec3(position.x,-.72,position.z));eyeVector=-eye.xyz;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      uniform float envelope; uniform vec3 tint;
      varying vec2 vUv;varying vec3 eyeNormal,eyeVector;
      void main(){
        float rim=pow(1.-abs(dot(normalize(eyeNormal),normalize(eyeVector))),2.4);
        float edge=smoothstep(.65,.96,vUv.y);
        float fade=smoothstep(0.,.16,vUv.y)*(1.-smoothstep(.96,1.,vUv.y));
        float billow=.78+.22*sin(25.1327412*vUv.x+3.*sin(12.56637*vUv.x)+19.*vUv.y);
        float alpha=envelope*(.14+.86*max(rim,edge))*fade*billow;
        gl_FragColor=vec4(tint,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

// No geometry or texture borrowed from the live game is modified or disposed.
// We own only new materials and the explicitly generated fallback geometry.
function cloneHull(ship) {
  const hull = ship ? ship.clone(true) : createShipModel();
  const ownMaterials = new Set(), ownGeometry = new Set(), replacements = new Map();
  hull.traverse(object => {
    // The exterior GLB provides nozzle transform nodes only. Defensive against
    // receiving a full flight rig, don't inherit its old particles/exhaust.
    if (/plasma|thruster plume|warp trail|engine glow|exhaust plume/i.test(object.name) && object.isMesh) {
      object.visible = false;
    }
    if (object.isPoints || object.isLine || object.isLight) object.visible = false;
    if (!object.isMesh) return;
    if (!ship) ownGeometry.add(object.geometry);
    const copy = material => {
      if (!material) return material;
      if (!ship) { ownMaterials.add(material); material.toneMapped = true; return material; }
      if (!replacements.has(material)) {
        const cloned = material.clone();
        cloned.toneMapped = true;
        replacements.set(material, cloned);
        ownMaterials.add(cloned);
      }
      return replacements.get(material);
    };
    object.material = Array.isArray(object.material) ? object.material.map(copy) : copy(object.material);
    object.castShadow = object.receiveShadow = false;
  });
  return {
    hull, ownMaterials, ownGeometry,
    dispose() {
      ownMaterials.forEach(mat => mat.dispose());
      ownGeometry.forEach(geo => geo.dispose());
      hull.removeFromParent();
    }
  };
}

function makeNormalizedHull(ship) {
  let chosen = cloneHull(ship);
  const root = new THREE.Group(), scaleGroup = new THREE.Group();
  root.add(scaleGroup);
  const attach = () => {
    const obj = chosen.hull;
    obj.position.set(0, 0, 0);
    obj.quaternion.identity();
    obj.scale.setScalar(1);
    scaleGroup.add(obj);
    obj.updateWorldMatrix(true, true);
    return new THREE.Box3().setFromObject(obj, true);
  };
  let box = attach();
  let fallback = !ship;
  if (box.isEmpty() || !Number.isFinite(box.max.z - box.min.z) || box.max.z - box.min.z <= .00001) {
    chosen.dispose();
    chosen = cloneHull(null);
    fallback = true;
    box = attach();
  }
  const length = box.max.z - box.min.z, center = box.getCenter(new THREE.Vector3());
  const w = Math.max(.05, (box.max.x - box.min.x) / length);
  const normalizedScale = 1 / length;
  scaleGroup.scale.setScalar(normalizedScale);
  chosen.hull.position.copy(center).negate();
  root.updateWorldMatrix(true, true);
  const port = (names, fallbackPos, direction = AFT) => {
    const node = names.map(name => chosen.hull.getObjectByName(name)).find(Boolean);
    return {
      position: node ? node.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(...fallbackPos),
      axis: direction.clone()
    };
  };
  const hasMain = chosen.hull.getObjectByName('NozzleMainL');
  const hasRetro = !hasMain && chosen.hull.getObjectByName('ThrusterMain');
  const ports = hasRetro ? [
    port(['ThrusterL'],[-.274,-.082,.1],DOWN), port(['ThrusterR'],[.274,-.082,.1],DOWN),
    port(['Exhaust','ThrusterMain'],[0,-.12,.19],DOWN)
  ] : [port(['NozzleMainL'],[-.274,-.011,.502]), port(['NozzleMainR'],[.274,-.011,.502])];
  return { root, body: scaleGroup, width: w, ports, fallback, dispose: () => chosen.dispose() };
}

export function createLessonVehicle(ship, { mobile = false } = {}) {
  const model = makeNormalizedHull(ship);
  const root = model.root;
  root.name = 'Sky lesson · borrowed hull and local effects';
  const plumeGeo = axialGeometry(mobile ? 16 : 24, 16);
  const envelope = plumeMaterial(false), core = plumeMaterial(true);
  const jets = model.ports.map(port => {
    const node = new THREE.Group();
    node.position.copy(port.position);
    node.quaternion.setFromUnitVectors(UP, port.axis);
    node.name = 'Sky lesson · plume socket';
    const shell = new THREE.Mesh(plumeGeo, envelope);
    const inner = new THREE.Mesh(plumeGeo, core);
    shell.frustumCulled=inner.frustumCulled=false;
    shell.renderOrder=4; inner.renderOrder=3;
    node.add(inner,shell);
    root.add(node);
    return node;
  });
  const fogGeo = axialGeometry(mobile ? 16 : 32, 5), fogMat = coneMaterial();
  const fog = new THREE.Mesh(fogGeo, fogMat);
  fog.rotation.x = Math.PI * .5;
  fog.position.z = -.21;
  fog.frustumCulled = false;
  fog.renderOrder = 5;
  root.add(fog);
  const set = (mat, name, value) => { mat.uniforms[name].value = value; };
  let last = { plumeRadius:0, plumeLength:0, coneOpacity:0, plumeActive:false };
  let disposed=false;
  const tintWarm=new THREE.Color('#FFE3C5');

  function update(frame) {
    if (disposed) return;
    const a=clamp(frame.throttle01), age=frame.coneAgeS;
    const shape=plumeDimensions({hM:frame.hM,throttle01:a,width:model.width,expand:enabled(frame,'E08')});
    const portFactor=1/Math.sqrt(Math.max(1,jets.length));
    const inlet=model.width*.06;
    const clock=frame.reducedMotion ? 0 : frame.visualTimeS || 0;
    for (const m of [envelope, core]) {
      set(m,'inlet',inlet);
      set(m,'radius',shape.radius*portFactor);
      set(m,'lengthM',shape.length);
      set(m,'power',a);
      set(m,'expansion',shape.spread01);
      set(m,'clock',clock);
    }
    jets.forEach(jet=>jet.visible=shape.active);
    const isCondensed = frame.hM>=1500 && frame.hM<=2800 && frame.humidity!==false && frame.humidity01!==0 && !frame.dry;
    const cloud=coneEnvelope(age,enabled(frame,'E05') && !frame.reducedMotion && isCondensed);
    fog.visible=cloud.visible;
    set(fogMat,'growth',cloud.radius);
    set(fogMat,'envelope',cloud.opacity);
    set(fogMat,'width',model.width);
    const daylight=clamp(frame.geometricDisk01);
    fogMat.uniforms.tint.value.set('#D7CBDF').lerp(tintWarm,daylight*.65);
    last={plumeRadius:shape.radius,plumeLength:shape.length,coneOpacity:cloud.opacity,plumeActive:shape.active,
      coneVisible:fog.visible,variant:model.fallback?'procedural vessel':'borrowed exterior',portCount:jets.length};
  }
  return {
    object:root, body:model.body,width:model.width,
    update,
    diagnostics:()=>({...last}),
    dispose() {
      if(disposed)return;
      disposed=true;
      plumeGeo.dispose(); envelope.dispose(); core.dispose();
      fogGeo.dispose(); fogMat.dispose(); model.dispose();
      root.clear(); root.removeFromParent();
    }
  };
}
