import { Vector3 } from 'three';
import { BODIES, K, MOONS_MINOR, ORBIT_T } from './data.js';

const WORLD_UP = new Vector3(0, 1, 0);

// The scene's planets and satellite carriers use different time scales.
export function orbitAngularSpeed(cfg) {
  if (['sun', 'pluto', 'charon', 'comet'].includes(cfg.id)) return 0;
  const period = cfg.of ? 3 * (cfg.T ?? ORBIT_T[cfg.id]) : 2.5 * ORBIT_T[cfg.id];
  return (2 * Math.PI) / period;
}

export function minorMoonConfig(moon) {
  const host = BODIES.find(body => body.id === moon.of);
  const radius = moon.R * K;
  const name = moon.id.charAt(0).toUpperCase() + moon.id.slice(1);
  return {
    en: name,
    texStd: moon.tex,
    tiers: [],
    dia: `모형 기준 ${Number((radius * 2).toFixed(5))} U`,
    brief: `${host.cn}의 위성입니다.`,
    intro: `${moon.cn}는 ${host.cn} 주위를 공전합니다. 가까이 다가가 함께 관측하면 ${host.cn}과의 위치 관계를 살펴볼 수 있습니다.`,
    facts: [`모행성 · ${host.cn}`, `모형 궤도 반경 · ${Number((moon.D * K).toFixed(5))} U`],
    highlights: [{ id: 'default', title: '기본 관측점', desc: `${moon.cn}의 전체 모습을 관찰합니다.`, camDir: 'default' }],
    sources: ['태양계 관측실 장면 모형'],
    more: [],
    ...moon,
    type: 'moon',
    kind: '위성',
    orbitD: moon.D,
  };
}

// Entries and their vectors stay stable so the renderer, HUD and flight model
// can share the same world sample without cloning the scene or its meshes.
export function createFlightBodies(nodes, plutoSystem = null, cometSystem = null, extraBodies = []) {
  const ids = [...BODIES, ...MOONS_MINOR].map(cfg => cfg.id).filter(id => nodes[id]);
  const sharedSystem = plutoSystem ? {
    id: 'pluto-charon', center: plutoSystem.state.center, velocity: new Vector3(),
    innerRadius: 0.50, outerRadius: 0.65,
  } : null;
  const nativeList = ids.map(id => {
    const node = nodes[id];
    const cfg = node.cfg;
    return {
      id, cfg, mesh: node.body, name: cfg.cn,
      parentId: cfg.of ?? (id === 'sun' ? null : 'sun'),
      radius: cfg.R * K,
      orbitRadius: (cfg.orbitD ?? 0) * K,
      center: new Vector3(),
      velocity: new Vector3(),
      ringNormal: cfg.ring ? new Vector3() : null,
      system: sharedSystem && ['pluto', 'charon'].includes(id) ? sharedSystem : null,
    };
  });
  const list = [...nativeList];
  const byId = new Map(nativeList.map(body => [body.id, body]));
  const external = new Set();
  const relativeRates = new Map(nativeList.map(body => [body.id, orbitAngularSpeed(body.cfg)]));
  const saturn = byId.get('saturn');
  const ringPlane = nodes.saturn?.tiltG;
  const moonOffset = new Vector3();
  const moonTangent = new Vector3();
  const marsAxisDirection = new Vector3();

  // A logical body exists independently of any asynchronously loaded mesh.
  // Only native bodies participate in the scene-derived orbital sampling.
  function register(body) {
    if (byId.has(body.id)) return byId.get(body.id);
    byId.set(body.id, body);
    list.push(body);
    external.add(body.id);
    return body;
  }
  function unregister(id) {
    if (!external.delete(id)) return false;
    byId.delete(id);
    list.splice(list.findIndex(body => body.id === id), 1);
    return true;
  }
  extraBodies.forEach(register);

  function sample(orbitRate) {
    for (const body of nativeList) body.mesh.getWorldPosition(body.center);
    if (sharedSystem) sharedSystem.velocity.copy(plutoSystem.state.baseVelocity).multiplyScalar(orbitRate);
    if (ringPlane && saturn?.ringNormal) {
      ringPlane.updateWorldMatrix(true, false);
      saturn.ringNormal.copy(WORLD_UP).transformDirection(ringPlane.matrixWorld);
    }

    // Parents precede children in BODIES; the extra moons follow all planets.
    // A satellite's local orbit turns within the already rotating parent orbit.
    for (const body of nativeList) {
      if (body.id === 'comet') {
        // The rendered center and Kepler velocity must refer to the same time.
        // Older callers without a comet sampler still receive a stationary target.
        if (cometSystem?.state?.baseVelocity) {
          body.velocity.copy(cometSystem.state.baseVelocity).multiplyScalar(orbitRate);
        } else body.velocity.set(0, 0, 0);
        continue;
      }
      if (body.system) {
        body.velocity.copy(plutoSystem.state[body.id].baseVelocity).multiplyScalar(orbitRate);
        continue;
      }
      const parent = byId.get(body.parentId);
      if (!parent || orbitRate === 0) {
        body.velocity.set(0, 0, 0);
        continue;
      }
      if (body.cfg.orbitFrame === 'mars-equator' && nodes.mars?.equator) {
        // This equatorial frame is fixed in world orientation. Only the
        // moon's own angular rate contributes relative to Mars, whose
        // heliocentric velocity is added independently.
        nodes.mars.equator.updateWorldMatrix(true, false);
        marsAxisDirection.copy(WORLD_UP).transformDirection(nodes.mars.equator.matrixWorld);
        moonOffset.subVectors(body.center, parent.center);
        body.velocity.crossVectors(marsAxisDirection, moonOffset)
          .multiplyScalar(relativeRates.get(body.id) * orbitRate).add(parent.velocity);
        continue;
      }
      if (body.cfg.orbitFrame === 'saturn-ring' && ringPlane && parent === saturn && saturn.ringNormal) {
        // Saturn's orbit carries the ring plane about world Y. The moon's own
        // orbit turns about the tilted normal, so its velocity has a Y term.
        const ownRate = relativeRates.get(body.id) * orbitRate;
        const parentRate = relativeRates.get(parent.id) * orbitRate;
        moonOffset.subVectors(body.center, parent.center);
        moonTangent.crossVectors(saturn.ringNormal, moonOffset);
        body.velocity.crossVectors(WORLD_UP, moonOffset).multiplyScalar(parentRate)
          .addScaledVector(moonTangent, ownRate).add(parent.velocity);
        continue;
      }
      const omega = orbitRate * (relativeRates.get(body.id) + relativeRates.get(parent.id));
      const dx = body.center.x - parent.center.x;
      const dz = body.center.z - parent.center.z;
      body.velocity.set(omega * dz, 0, -omega * dx).add(parent.velocity);
    }
    return list;
  }

  return { list, nativeList, byId, sample, register, unregister };
}
