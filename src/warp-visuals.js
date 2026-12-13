import * as THREE from 'three';

// Numbers in local space are hull lengths. The owner positions this group on
// the unaccelerated pose; light travels back along +Z towards the main jets.
const FX_LAYER = 1;
const FAR = 1700, NEAR = 260;
const clamp = x => Math.max(0, Math.min(1, x));

function light(uniforms, vertexShader, fragmentShader) {
  return new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, toneMapped: false,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    // Each primitive is an open sheet, never an overlapping closed volume.
    side: THREE.DoubleSide, forceSinglePass: true,
  });
}

// Batch ribbons into one indexed draw per field. Some software/mobile
// drivers emulate an instanced draw as thousands of separate quad draws.
// Compute both endpoints analytically so dropped frames and replays agree.
function rays(count, radiusMin, radiusMax, depth, width, viewport) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 12);
  const indices = new Uint16Array(count * 6);
  const data = new Float32Array(count * 16);
  const corners = [-.5,.5,0, .5,.5,0, -.5,-.5,0, .5,-.5,0];
  let seed = count;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  for (let i = 0; i < count; ++i) {
    const theta = random() * Math.PI * 2;
    const r = radiusMin + (radiusMax - radiusMin) * random();
    const x = r * Math.cos(theta), y = r * Math.sin(theta), z = random() * depth;
    const strength = count === 1 ? 1 : (.35 + .65 * random()) * (i % 4 ? 1 : -1);
    const base = 4 * i;
    positions.set(corners, i * 12);
    indices.set([base, base+2, base+1, base+2, base+3, base+1], i * 6);
    for (let vertex = base; vertex < base + 4; ++vertex) {
      data[4 * vertex] = x;
      data[4 * vertex + 1] = y;
      data[4 * vertex + 2] = z;
      data[4 * vertex + 3] = strength;
    }
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(data, 4));
  geometry.setDrawRange(0, count * 6);
  const material = light({
    viewport, width: { value: width }, depth: { value: depth }, travel: { value: 0 },
    tail: { value: 0 }, opacity: { value: 0 },
  }, `
    attribute vec4 seed;
    uniform vec2 viewport;
    uniform float width, depth, travel, tail;
    varying vec4 tint;
    varying vec2 profile;
    void main() {
      // Depth zero denotes the single departing trail in the free camera.
      float z = depth > 0. ? mod(seed.z - travel, depth) : 0.;
      vec3 a = (modelViewMatrix * vec4(seed.xy, -z, 1.)).xyz;
      vec3 b = (modelViewMatrix * vec4(seed.xy, -z-tail, 1.)).xyz;
      // Clip before dividing by w. Otherwise rays crossing the eye flip
      // over the entire display for one frame.
      float nearZ = -projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.);
      if (a.z >= nearZ && b.z >= nearZ) {
        gl_Position = vec4(2., 2., 2., 1.);
        return;
      }
      if (a.z >= nearZ) a = mix(a, b, (nearZ-a.z)/(b.z-a.z));
      if (b.z >= nearZ) b = mix(b, a, (nearZ-b.z)/(a.z-b.z));
      vec4 p = projectionMatrix * vec4(a, 1.);
      vec4 q = projectionMatrix * vec4(b, 1.);
      vec2 dir = (q.xy/q.w - p.xy/p.w) * viewport;
      vec2 normal = vec2(-dir.y, dir.x) / max(length(dir), .0001);
      float along = position.y + .5;
      gl_Position = mix(p, q, along);
      gl_Position.xy += normal * (2. * position.x * width / viewport) * gl_Position.w;
      vec3 c = seed.w < 0. ? vec3(1., .77, .42) : vec3(.59, .81, 1.);
      float fade = depth > 0. ? smoothstep(0., depth * .025, z) *
                               smoothstep(0., depth * .13, depth-z) : 1.;
      tint = vec4(c, abs(seed.w) * fade);
      profile = vec2(2. * position.x, along);
    }`, `
    varying vec4 tint;
    varying vec2 profile;
    uniform float opacity;
    void main() {
      float edge = 1. - .65 * profile.x * profile.x;
      gl_FragColor = vec4(tint.rgb, tint.a * opacity * edge * mix(1., .06, profile.y));
    }`);
  return new THREE.Mesh(geometry, material);
}

function halo(geometry, engine) {
  return new THREE.Mesh(geometry, light({
    opacity: { value: 0 }, engine: { value: engine },
  }, `
    varying vec2 point;
    void main() {
      point = position.xy * 2.;
      vec4 center = modelViewMatrix[3];
      center.xy += position.xy * length(modelViewMatrix[0].xyz);
      gl_Position = projectionMatrix * center;
    }`, `
    varying vec2 point;
    uniform bool engine;
    uniform float opacity;
    void main() {
      float d = length(point);
      float glow = pow(max(0., 1.-d), 3.);
      vec3 c = engine ? vec3(.44, .77, 1.) : vec3(.32, .58, 1.);
      c = mix(c, vec3(.94, .97, 1.), exp(-d*15.));
      gl_FragColor = vec4(c, glow * opacity);
    }`));
}

// Use a thin annular mesh so a gate leaving the viewport does not shade a
// full-screen quad. Distance derivatives keep far-away ticks antialiased.
function ring(geometry, gate = false) {
  return new THREE.Mesh(geometry, light({
    opacity: { value: 0 }, gate: { value: gate },
  }, `
    varying vec2 point;
    void main() {
      point = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`, `
    varying vec2 point;
    uniform float opacity;
    uniform bool gate;
    void main() {
      float r = length(point);
      float pixel = max(.0001, fwidth(r));
      float halfWidth = gate ? .004 : .013;
      float line = 1. - smoothstep(halfWidth, halfWidth + pixel, abs(r - 1.));
      vec3 c = vec3(.57, .83, 1.);
      if (gate) {
        float angle = atan(point.y, point.x) * (48. / 6.2831853);
        float tick = abs(fract(angle + .5) - .5);
        float extent = mod(floor(angle + .5), 4.) < .5 ? .094 : .052;
        float ink = 1. - smoothstep(.018, .018 + min(.18, fwidth(angle)), tick);
        line = max(line, ink * (1. - smoothstep(extent, extent+pixel, abs(r-1.))));
        c = vec3(1., .79, .43);
      }
      gl_FragColor = vec4(c, line * opacity);
    }`));
}

export function createWarpVisuals() {
  const root = new THREE.Group();
  root.name = 'Kuiper warp';
  root.layers.set(FX_LAYER);
  const viewport = { value: new THREE.Vector2(1, 1) };
  function add(mesh, name) {
    mesh.name = name;
    mesh.layers.set(FX_LAYER);
    mesh.frustumCulled = false; // shader offsets put rays far outside their base quad
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  }
  const far = add(rays(FAR, 1.4, 70, 520, 1.5, viewport), 'Far rays');
  const near = add(rays(NEAR, .5, 9, 120, 1, viewport), 'Near rays');
  const trail = add(rays(1, 0, 0, 0, 2.6, viewport), 'Departure trail');
  const quad = new THREE.PlaneGeometry();
  const glow = add(halo(quad, false), 'Bow light');
  glow.position.z = -470;
  glow.scale.setScalar(490);
  const engines = [-1, 1].map(side => {
    const jet = add(halo(quad, true), 'Main engine light');
    jet.position.set(side * .274, -.011, .502);
    return jet;
  });

  const annulus = new THREE.RingGeometry(.88, 1.12, 192);
  const launch = add(ring(annulus), 'Launch ring');
  const ripple = add(ring(annulus), 'Arrival ripple');
  const gates = Array.from({ length: 5 }, () => {
    const gate = add(ring(annulus, true), 'Orbit gate');
    gate.scale.setScalar(22.4);
    return gate;
  });

  const veilScene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-.5, .5, .5, -.5, 0, 2);
  camera.position.z = 1;
  const veil = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({
    color: 0x050505, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  veilScene.add(veil);
  function drawVeil(renderer, opacity) {
    veil.material.opacity = clamp(opacity);
    if (!veil.material.opacity) return;
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    try { renderer.render(veilScene, camera); }
    finally { renderer.autoClear = autoClear; }
  }

  function clear() {
    for (const mesh of root.children) mesh.visible = false;
    root.visible = false;
    veil.material.opacity = 0;
  }
  clear();

  function show(mesh, opacity) {
    mesh.visible = opacity > .0001;
    mesh.material.uniforms.opacity.value = opacity;
    if (mesh.visible) root.visible = true;
  }
  function update(t, s, options) {
    clear();
    if (options.replay) return;
    const { view, simple, lowStreaks, gates: crossings = [], viewportWidth, viewportHeight, opacity = 1 } = options;
    const free = view === 4, cockpit = view === 1;
    viewport.value.set(Math.max(1, viewportWidth), Math.max(1, viewportHeight));
    far.geometry.setDrawRange(0, 6 * (simple || lowStreaks ? 560 : FAR));
    near.geometry.setDrawRange(0, 6 * (simple || lowStreaks ? 90 : NEAR));
    if (!free) {
      far.material.uniforms.travel.value = s.travel;
      near.material.uniforms.travel.value = s.travel * .5;
      far.material.uniforms.tail.value = s.tail;
      near.material.uniforms.tail.value = s.tail * .5;
      show(far, s.streaks * opacity * .78);
      show(near, s.streaks * opacity * .68);
      show(glow, Math.min(.62, s.glow) * opacity);
      if (!simple) {
        for (let i = 0; i < crossings.length; ++i) {
          const ahead = (crossings[i].time - t) * 300;
          if (ahead <= 0 || ahead >= 330) continue;
          gates[i].position.z = -ahead;
          show(gates[i], .61 * opacity * clamp((330 - ahead) / 60) * clamp(ahead / 10));
        }
      }
    } else {
      trail.material.uniforms.tail.value = s.jump;
      show(trail, s.trail * opacity);
    }
    if (!cockpit) {
      if (!s.hideShip) {
        for (const jet of engines) {
          jet.position.z = .502 * s.stretch - s.jump;
          jet.scale.setScalar(.3 + s.main * .40);
          show(jet, Math.min(.8, s.main * .72) * opacity);
        }
      }
      ripple.scale.setScalar(.38 + 5 * s.rippleProgress);
      show(ripple, s.ripple * opacity);
    }
    launch.position.z = free ? 0 : -4;
    launch.scale.setScalar(.24 + (free ? 5 : 12) * s.launchProgress);
    show(launch, s.launchRing * opacity);
  }

  function debug() {
    return {
      visible: root.children.filter(mesh => mesh.visible).length,
      streaks: ((far.visible ? far.geometry.drawRange.count : 0) + (near.visible ? near.geometry.drawRange.count : 0)) / 6,
      gates: gates.filter(mesh => mesh.visible).length,
      veil: veil.material.opacity,
    };
  }
  function dispose() {
    clear();
    root.removeFromParent();
    for (const mesh of root.children) mesh.material.dispose();
    for (const geometry of [far.geometry, near.geometry, trail.geometry, quad, annulus]) geometry.dispose();
    veil.material.dispose();
  }
  return { root, update, drawVeil, clear, dispose, debug };
}
