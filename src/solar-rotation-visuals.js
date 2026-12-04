import * as THREE from 'three';
import { SOLAR_ROTATION, solarRotationLag, clampSolarRotationDay } from './solar-rotation.js';

const RAD = Math.PI / 180;

export function solarRotationMarkerLocal(latitudeDeg, day, startLon, radius, target = new THREE.Vector3()) {
  const latitude = latitudeDeg * RAD;
  const longitude = startLon - solarRotationLag(latitudeDeg, day) * RAD;
  return target.set(Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude),
    Math.cos(latitude) * Math.cos(longitude)).multiplyScalar(radius * 1.01);
}

export function solarRotationMarkerOpacity(edge, facing) {
  return facing > 0 ? THREE.MathUtils.smoothstep(edge, .6, 1.6) : 0;
}

function markerTexture(marker) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas2D unavailable');
  context.lineJoin = 'round'; context.lineWidth = 12;
  context.strokeStyle = '#0b141c'; context.fillStyle = marker.color;
  context.beginPath();
  if (marker.shape === 'circle') context.arc(48, 48, 30, 0, Math.PI * 2);
  else if (marker.shape === 'triangle') {
    context.moveTo(48, 14); context.lineTo(84, 78); context.lineTo(12, 78); context.closePath();
  } else context.rect(18, 18, 60, 60);
  context.stroke(); context.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const vertexShader = `
varying vec2 vUv; varying vec3 vLocal; varying vec3 vN; varying vec3 vEye;
void main() {
  vUv = uv; vLocal = position;
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vEye = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const fragmentShader = `
uniform sampler2D map; uniform float hasMap; uniform float day; uniform vec3 coeff; uniform float startLon;
varying vec2 vUv; varying vec3 vLocal; varying vec3 vN; varying vec3 vEye;
void main() {
  vec3 p = normalize(vLocal);
  float s2 = p.y * p.y;
  float cosLat = sqrt(max(0.0, 1.0 - s2));
  float lag = -(coeff.y * s2 + coeff.z * s2 * s2) * day;
  vec2 uv = vec2(fract(vUv.x + lag / 360.0), vUv.y);
  vec3 picture = textureGrad(map, uv, dFdx(vUv), dFdy(vUv)).rgb;
  float facing = max(0.0, dot(normalize(vN), normalize(vEye)));
  vec3 color = mix(vec3(1.0, .47, .08), picture, hasMap) * (1.0 - .32 * pow(1.0 - facing, 1.35));
  float lon = atan(p.x, p.z);
  float latDeg = degrees(asin(clamp(p.y, -1.0, 1.0)));
  float band = 1.0 - smoothstep(75.0, 80.0, abs(latDeg));
  float m = lon + radians(lag) - startLon;
  float mainValue = sin(m) * cosLat;
  float mainLine = (1.0 - smoothstep(1.4, 2.4, abs(mainValue) / (fwidth(mainValue) + 1e-6))) * step(0.0, cos(m));
  float gridValue = sin(6.0 * m) / 6.0 * cosLat;
  float gridLine = 1.0 - smoothstep(.35, 1.15, abs(gridValue) / (fwidth(gridValue) + 1e-6));
  float w = lon + radians(coeff.x * day) - startLon;
  float startValue = sin(w) * cosLat;
  float dash = step(.5, fract((latDeg + 90.0) / 8.0));
  float startLine = (1.0 - smoothstep(.6, 1.5, abs(startValue) / (fwidth(startValue) + 1e-6))) * step(0.0, cos(w)) * dash;
  vec3 ink = vec3(.012, .03, .05);
  color = mix(color, ink, gridLine * .5 * band);
  color = mix(color, vec3(1.0), startLine * .9 * band);
  color = mix(color, ink, mainLine * band);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createSolarRotationVisuals({ sunMesh }) {
  const { A, B, C, markers } = SOLAR_ROTATION;
  const group = new THREE.Group();
  group.name = 'solar-rotation-scene';
  sunMesh.getWorldPosition(group.position);
  if (!sunMesh.geometry.boundingSphere) sunMesh.geometry.computeBoundingSphere();
  const radius = sunMesh.geometry.boundingSphere.radius;
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, hasMap: { value: 0 }, day: { value: 0 },
      coeff: { value: new THREE.Vector3(A, B, C) }, startLon: { value: 0 } },
    vertexShader, fragmentShader,
  });
  const sphere = new THREE.Mesh(sunMesh.geometry, material);
  sphere.name = 'solar-rotation-sphere';
  group.add(sphere);
  const sprites = [];
  let entryAngle = 0, startLon = 0;
  const positions = markers.map(({ id }) => ({ id, opacity: 0, screen: [0, 0], pinVisible: false }));
  try {
    for (const marker of markers) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: markerTexture(marker), sizeAttenuation: false,
        depthTest: false, depthWrite: false, toneMapped: false, transparent: true }));
      sprite.name = 'solar-rotation-' + marker.id;
      sprite.renderOrder = 10;
      sphere.add(sprite);
      sprites.push(sprite);
    }
  } catch (error) {
    dispose();
    throw error;
  }
  const center = new THREE.Vector3(), centerScreen = new THREE.Vector3();
  const world = new THREE.Vector3(), point = new THREE.Vector3(), face = new THREE.Vector3(), eye = new THREE.Vector3();
  function begin(angle) {
    entryAngle = angle; startLon = -angle;
    sunMesh.getWorldPosition(group.position);
  }
  function update(camera, { day, width, height }) {
    day = clampSolarRotationDay(day);
    const map = sunMesh.material.map ?? null;
    material.uniforms.map.value = map;
    material.uniforms.hasMap.value = map ? 1 : 0;
    material.uniforms.day.value = day;
    material.uniforms.startLon.value = startLon;
    sphere.rotation.y = entryAngle + A * day * RAD;
    group.updateMatrixWorld(true);
    group.getWorldPosition(center);
    centerScreen.copy(center).project(camera);
    const centerX = (centerScreen.x + 1) * width / 2, centerY = (1 - centerScreen.y) * height / 2;
    const distance = camera.position.distanceTo(center);
    const tangent = Math.tan(camera.getEffectiveFOV() * RAD / 2);
    const screenRadius = radius / Math.sqrt(Math.max(1e-10, distance ** 2 - radius ** 2)) / tangent * height / 2;
    const spriteScale = 22 * 2 * tangent / Math.max(1, height);
    sprites.forEach((sprite, i) => {
      solarRotationMarkerLocal(markers[i].latitude, day, startLon, radius, sprite.position);
      sprite.scale.set(spriteScale, spriteScale, 1);
      sprite.getWorldPosition(world);
      face.subVectors(world, center).normalize();
      eye.subVectors(camera.position, world).normalize();
      const facing = face.dot(eye);
      point.copy(world).project(camera);
      const x = (point.x + 1) * width / 2, y = (1 - point.y) * height / 2;
      const edge = (screenRadius - Math.hypot(x - centerX, y - centerY)) / 11;
      const opacity = solarRotationMarkerOpacity(edge, facing);
      sprite.material.opacity = opacity;
      sprite.visible = opacity > 0;
      Object.assign(positions[i], { opacity, screen: [x, y], pinVisible: facing > 0 && edge > 1.6 });
    });
  }
  function dispose() {
    for (const sprite of sprites) { sprite.material.map.dispose(); sprite.material.dispose(); }
    material.dispose();
    group.removeFromParent();
    // The shared solar geometry and texture belong to the ordinary scene.
  }
  return { group, sphere, sprites, begin, update, dispose,
    getState: () => ({ entryAngle, rotationY: sphere.rotation.y,
      markers: positions.map(marker => ({ ...marker, screen: [...marker.screen] })) }) };
}
