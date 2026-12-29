import * as THREE from 'three';
import { createThrusterOutput, mixThrusterOutput } from './ship-thruster-output.mjs';

const UP = new THREE.Vector3(0, 1, 0);

// A rounded, narrowing envelope gives the plasma a soft body from every angle.
function plumeGeometry() {
  const positions = [], uv = [], indices = [];
  const rings = 18, sides = 16;
  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    const radius = Math.pow(1 - t, .8) * (.84 + .16 * Math.sin(Math.PI * Math.min(1, t * 5)));
    for (let side = 0; side <= sides; side++) {
      const angle = side / sides * Math.PI * 2;
      positions.push(Math.cos(angle) * radius, t, Math.sin(angle) * radius);
      uv.push(side / sides, t);
      if (ring < rings && side < sides) {
        const a = ring * (sides + 1) + side, b = a + sides + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function plumeMaterial(time, core) {
  return new THREE.ShaderMaterial({
    uniforms: { time, core: { value: core ? 1 : 0 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float time;
      varying vec2 plumeUv;
      varying vec3 surfaceNormal;
      varying vec3 viewDirection;
      void main() {
        plumeUv = uv;
        vec3 p = position;
        float ripple = sin(uv.y * 24.0 - time * 19.0) * .025 * uv.y;
        p.xz *= 1.0 + ripple;
        vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
        surfaceNormal = normalize(normalMatrix * normal);
        viewDirection = -viewPosition.xyz;
        gl_Position = projectionMatrix * viewPosition;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float time;
      uniform float core;
      varying vec2 plumeUv;
      varying vec3 surfaceNormal;
      varying vec3 viewDirection;
      void main() {
        float axial = plumeUv.y;
        float facing = abs(dot(normalize(surfaceNormal), normalize(viewDirection)));
        float softEdge = smoothstep(.01, .55, facing);
        float fade = pow(1.0 - axial, .72);
        float diamonds = pow(.5 + .5 * cos(axial * 49.0 - time * 4.0), 6.0);
        float pulse = .94 + .06 * sin(time * 21.0 + axial * 12.0);
        vec3 amber = mix(vec3(1.0, .58, .19), vec3(1.0, .24, .04), axial);
        vec3 whiteBlue = mix(vec3(.88, .97, 1.0), vec3(.12, .65, 1.0), axial);
        vec3 color = mix(amber, whiteBlue, core);
        float alpha = fade * softEdge * pulse * mix(.62, .94, core);
        color += vec3(.15, .22, .24) * diamonds * core;
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
  });
}

export function createShipThrusters({ ship, reduceMotion = false, onPower }) {
  const output = createThrusterOutput();
  const root = new THREE.Group();
  root.name = 'Ship plasma thrusters';
  root.visible = false;
  ship.add(root);

  const ports = new THREE.Group();
  ports.name = 'Maneuvering thruster ports';
  ship.add(ports);
  const nozzleGeometry = new THREE.CylinderGeometry(.026, .033, .030, 12, 1, true);
  const nozzleMaterial = new THREE.MeshBasicMaterial({ color: '#515c5f', side: THREE.DoubleSide, toneMapped: false });
  const throatGeometry = new THREE.CircleGeometry(.023, 12);
  throatGeometry.rotateX(-Math.PI / 2);
  const throatMaterial = new THREE.MeshBasicMaterial({ color: '#18252c', side: THREE.DoubleSide, toneMapped: false });

  const geometry = plumeGeometry();
  const time = { value: 0 };
  const sheathMaterial = plumeMaterial(time, false);
  const coreMaterial = plumeMaterial(time, true);
  const glowMaterial = new THREE.ShaderMaterial({
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec2 vUv;
      void main() {
        float r = length(vUv - .5) * 2.0;
        float opacity = pow(max(0.0, 1.0 - r), 2.0);
        vec3 color = mix(vec3(1.0, .30, .05), vec3(1.0, .94, .73), opacity);
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(color, opacity * .8);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const glowGeometry = new THREE.PlaneGeometry(1, 1);
  glowGeometry.rotateX(-Math.PI / 2);

  function jet(name, location, direction, radius, length, addPort = false) {
    const plume = new THREE.Group();
    plume.name = name;
    plume.position.fromArray(location);
    plume.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...direction));
    plume.visible = false;
    const sheath = new THREE.Mesh(geometry, sheathMaterial);
    sheath.scale.set(radius, length, radius);
    const core = new THREE.Mesh(geometry, coreMaterial);
    core.scale.set(radius * .58, length * .78, radius * .58);
    const halo = new THREE.Mesh(glowGeometry, glowMaterial);
    halo.scale.setScalar(radius * 4.4);
    halo.position.y = .005;
    plume.add(sheath, core, halo);
    root.add(plume);
    if (addPort) {
      const port = new THREE.Group();
      port.name = name + ' nozzle';
      port.position.copy(plume.position);
      port.quaternion.copy(plume.quaternion);
      const rim = new THREE.Mesh(nozzleGeometry, nozzleMaterial);
      rim.position.y = -.015;
      const throat = new THREE.Mesh(throatGeometry, throatMaterial);
      throat.position.y = -.018;
      port.add(rim, throat);
      ports.add(port);
    }
    return plume;
  }

  jet('main-left', [-.274, -.011, .502], [0, 0, 1], .056, 1.05);
  jet('main-right', [.274, -.011, .502], [0, 0, 1], .056, 1.05);
  for (const side of [-1, 1]) jet(side < 0 ? 'reverse-left' : 'reverse-right', [side * .274, -.011, -.194], [0, 0, -1], .027, .48, true);
  for (const side of [-1, 1]) jet(side < 0 ? 'lift-left' : 'lift-right', [side * .274, -.082, .10], [0, -1, 0], .028, .52, true);
  for (const side of [-1, 1]) jet(side < 0 ? 'descent-left' : 'descent-right', [side * .274, .067, .10], [0, 1, 0], .028, .52, true);

  function fire(plume, amount, now, transient) {
    plume.visible = amount > 0;
    if (!plume.visible) return;
    const pulse = reduceMotion ? 1 : 1 + .035 * Math.sin(now * .031 + plume.position.x * 9);
    const width = transient ? Math.min(1, Math.sqrt(amount * 2)) : 1;
    plume.scale.set(width, (.55 + .45 * amount) * pulse, width);
  }

  function update(now, input = {}) {
    mixThrusterOutput(input, output);
    renderPower(now, output);
  }

  function renderPower(now, power) {
    const instant = Number.isFinite(now) ? now : 0;
    time.value = reduceMotion ? 0 : instant / 1000;
    let firing = false;
    for (const plume of root.children) {
      fire(plume, power[plume.name], instant, power !== output);
      firing ||= plume.visible;
    }
    root.visible = firing;
    onPower?.(power);
  }

  return {
    root, output, update,
    // This transient override never feeds back into the flight HUD or controls.
    drawWarp(now, main, reverse, draw) {
      const previousTime = time.value;
      try {
        renderPower(now, {
          'main-left': main, 'main-right': main,
          'reverse-left': reverse, 'reverse-right': reverse,
        });
        draw();
      } finally {
        renderPower(previousTime * 1000, output);
      }
    },
    setPortsVisible(visible) { ports.visible = Boolean(visible); },
    dispose() {
      root.removeFromParent();
      ports.removeFromParent();
      for (const item of [geometry, glowGeometry, nozzleGeometry, throatGeometry]) item.dispose();
      for (const item of [sheathMaterial, coreMaterial, glowMaterial, nozzleMaterial, throatMaterial]) item.dispose();
    },
  };
}
