import * as THREE from 'three';
import { MOON, sky } from './landing-core.js';

const rad = THREE.MathUtils.degToRad;
function direction(azimuth, elevation) {
  const a = rad(azimuth), e = rad(elevation);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

export const sunlight = direction(MOON.sunAzimuth, MOON.sunElevation);
const earthDir = direction(sky.azimuth, sky.elevation);
const right = new THREE.Vector3().crossVectors(earthDir, new THREE.Vector3(0, 1, 0)).normalize();
const sphereVertex = `
  varying vec2 tex;
  varying vec3 N;
  varying vec3 eye;
  void main() {
    tex = uv;
    N = normalize(mat3(modelMatrix) * normal);
    eye = cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Equirectangular texture: the prime meridian is in the middle, north up.
// Rotate the sphere so the landing coordinates are the +Y pole in scene space.
// This keeps the site, morning terminator and surface light in the same frame.
export function createGlobe(moonMap) {
  const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 288, 144), new THREE.ShaderMaterial({
    uniforms: {
      moon: { value: moonMap }, sun: { value: sunlight }, detail: { value: 0 },
    },
    vertexShader: sphereVertex,
    fragmentShader: `
      varying vec2 tex;
      varying vec3 N;
      uniform sampler2D moon;
      uniform vec3 sun;
      uniform float detail;
      float grain(vec2 p) {
        vec3 u = fract(p.xyx * vec3(.1031, .1030, .0973));
        u += dot(u, u.yzx + 33.33);
        return fract((u.x + u.y) * u.z) - .5;
      }
      float noise(vec2 p) {
        vec2 cell = floor(p);
        vec2 f = smoothstep(0., 1., fract(p));
        return mix(mix(grain(cell), grain(cell + vec2(1.,0.)), f.x),
                   mix(grain(cell + vec2(0.,1.)), grain(cell + 1.), f.x), f.y);
      }
      void main() {
        vec3 gray = texture2D(moon, tex).rgb;
        float diffuse = max(0., dot(normalize(N), sun));
        vec2 p = tex * vec2(2., 1.);
        float contrast = .4 * noise(p * 4000.) + .25 * noise(p * 22000.)
                    + .17 * noise(p * 90000.);
        float light = .022 + pow(diffuse, .66) * mix(2.4, 8., detail);
        gl_FragColor = vec4(gray * light * (1. + detail * contrast), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  const lon = rad(MOON.longitude), lat = rad(MOON.latitude);
  const east = new THREE.Vector3(-Math.sin(lon), 0, -Math.cos(lon));
  const up = new THREE.Vector3(Math.cos(lon) * Math.cos(lat), Math.sin(lat), -Math.sin(lon) * Math.cos(lat));
  const south = new THREE.Vector3().crossVectors(east, up);
  globe.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, up, south)).invert();
  return globe;
}

function stars() {
  let seed = 19690720;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const positions = [], colors = [];
  for (let i = 0; i < 900; i++) {
    const a = random() * 2 * Math.PI, y = random() * 2 - 1, r = Math.sqrt(1 - y * y);
    positions.push(1.15 * Math.sin(a) * r, 1.15 * y, 1.15 * Math.cos(a) * r);
    const l = .12 + .8 * random() ** 4;
    colors.push(l * (.65 + .35 * random()), l * .89, l);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const dots = new THREE.Points(geometry, new THREE.PointsMaterial({
    vertexColors: true, size: 1.35, sizeAttenuation: false, toneMapped: false, depthWrite: false,
  }));
  dots.renderOrder = -1;
  return dots;
}

// Centre the backdrop on the eye, so translating the camera never introduces
// fictitious parallax. All angular sizes are independent of scene units.
export function createSky(earthMap, cloudMap) {
  const dome = new THREE.Group();
  const earth = new THREE.Mesh(new THREE.SphereGeometry(Math.sin(rad(sky.diameter / 2)), 64, 40),
    new THREE.ShaderMaterial({
      uniforms: { day: { value: earthMap }, clouds: { value: cloudMap }, sun: { value: sunlight } },
      vertexShader: sphereVertex,
      fragmentShader: `
        varying vec2 tex;
        varying vec3 N;
        varying vec3 eye;
        uniform sampler2D day, clouds;
        uniform vec3 sun;
        void main() {
          vec3 n = normalize(N);
          float incidence = dot(n, sun);
          float lit = max(0., incidence);
          float haze = pow(1. - max(0., dot(n, normalize(eye))), 3.);
          vec3 ground = texture2D(day, tex).rgb;
          float cloud = smoothstep(.05, .93, texture2D(clouds, tex).r);
          vec3 surface = mix(ground, vec3(1.), cloud);
          vec3 rim = vec3(.13, .48, 1.) * haze * smoothstep(-.1, .3, incidence);
          gl_FragColor = vec4(surface * (.018 + 1.8 * pow(lit, .74)) + rim, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }));
  earth.position.copy(earthDir);
  // Illustrative orientation: the western Pacific faces the viewer.
  // Sunlight and Earth phase remain fixed in the observer's reference frame.
  const front = earthDir.clone().negate();
  const up = new THREE.Vector3().crossVectors(front, right);
  earth.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, front));
  earth.rotateZ(-.33).rotateX(rad(12)).rotateY(rad(-90 - 132));
  const radius = Math.tan(rad(sky.moonDiameter / 2));
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * .94, radius * 1.06, 72),
    new THREE.MeshBasicMaterial({ color: 0xffdf9a, toneMapped: false }));
  ring.position.copy(earthDir).addScaledVector(right, Math.tan(rad(1.62))).normalize();
  ring.lookAt(0, 0, 0);

  const sun = new THREE.Mesh(new THREE.PlaneGeometry(.32, .32), new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms:{terrainVisibility:{value:1}},
    vertexShader: sphereVertex,
    fragmentShader: `
      varying vec2 tex;
      uniform float terrainVisibility;
      void main() {
        vec2 p = (tex - .5) * .32;
        float r = length(p);
        float disk = 1. - smoothstep(.00445, .00485, r); // 0.533° across
        float corona = .84 * exp(-r * 93.) + .22 * exp(-r * 22.);
        float rays = pow(abs(cos(5. * atan(p.y, p.x))), 48.) * exp(-r * 30.) * .35;
        gl_FragColor = vec4(mix(vec3(1., .82, .53), vec3(1.), disk),
                            (disk + (corona + rays)*terrainVisibility) * (1. - smoothstep(.095, .16, r)));
      }
    `,
  }));
  sun.position.copy(sunlight);
  sun.lookAt(0, 0, 0);
  dome.add(stars(), earth, ring, sun);
  return { dome, earth, ring, sun };
}
