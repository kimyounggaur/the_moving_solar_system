// SI units and degrees. The shared surface cards own all body and site data.
import { SURFACE_CARDS, getSurfaceCard } from '../surface/cards/index.ts';

const earth = getSurfaceCard('earth');
export const EARTH = Object.freeze({
  id: 'earth', name: earth.name, gm: earth.gmM3s2, radius: earth.radiusM, distance: 384400000,
  diameter: 2 * Math.asin(earth.radiusM / 384400000) * 180 / Math.PI,
});

const apollo = {
  history: '1969년 아폴로 11호가 내린 곳',
  siteSource: 'https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_sites.html',
  sunSource: 'https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-27_LM_Lunar_Landing.htm',
  gearSource: 'https://ntrs.nasa.gov/citations/19720018253',
};

// The classroom craft uses a common mass and effective drag areas (Cd × A).
export const MASS_KG = 2000;
export const HULL_M2 = 12;
export const CHUTE_M2 = 900;

function retro(startHeight = 150, startSpeed = 8, thrust = 6) {
  return { mode: 'retro', method: '역추진', startHeight, startSpeed, thrust };
}

const dock = { mode: 'dock', method: '접안', startHeight: 25, startSpeed: 1, thrust: .1 };
const profiles = {
  moon: retro(), mercury: retro(150, 8, 9),
  io: retro(), europa: retro(), ganymede: retro(), callisto: retro(),
  pluto: retro(120, 6, 3), charon: retro(100, 5, 2), enceladus: retro(80, 4, 1.2),
  phobos: dock, deimos: dock,
};

function atmosphereProfile(body, probe) {
  const g = body.gmM3s2 / body.radiusM ** 2;
  const density = body.atmosphere.densityKgM3;
  const terminal = area => Math.sqrt(2 * MASS_KG * g / (density * area));
  const terminalSpeed = terminal(HULL_M2), parachuteSpeed = terminal(CHUTE_M2);
  // A short deployment exercise precedes the final, stabilised segment.
  // For dv/dt = g(1 - (v/vt)²), (v-vt)/(v+vt) decays as exp(-2gt/vt).
  const entrySpeed = 1.15 * terminalSpeed;
  const q = (entrySpeed - terminalSpeed) / (entrySpeed + terminalSpeed) * Math.exp(-2 * g * 1.25 / terminalSpeed);
  const chuteSpeed = terminalSpeed * (1 + q) / (1 - q);
  const finalHeight = {earth: 150, mars: 400, titan: 40, venus: 30};
  const startHeight = probe ? 2 * parachuteSpeed : finalHeight[body.bodyId];
  return {
    mode: probe ? 'probe' : 'atmosphere', method: probe ? '대기 강하' : '대기 제동',
    startHeight, startSpeed: parachuteSpeed, thrust: ({earth: 10, mars: 12})[body.bodyId] ?? 0,
    entryHeight: startHeight + 8 * terminalSpeed, entrySpeed, chuteSpeed, terminalSpeed, parachuteSpeed,
  };
}

// Apparent diameters from the lesson. Azimuths and elevations are illustrative
// viewing directions, except for the Moon's mean Earth position (siteSky).
function skyFeature(id, diameter, azimuth, elevation) {
  const body = getSurfaceCard(id);
  const radius = body?.radiusM ?? 695700000;
  return Object.freeze({
    id, name: body?.name ?? '태양', diameter, azimuth, elevation, radius,
    distance: radius / Math.sin(diameter * Math.PI / 360),
  });
}
const skyBodies = {
  moon: EARTH,
  earth: skyFeature('moon', .52, 240, 35),
  mars: skyFeature('phobos', .2, 248, 53),
  io: skyFeature('jupiter', 19.2, 270, 58),
  europa: skyFeature('jupiter', 12, 270, .8),
  ganymede: skyFeature('jupiter', 7.5, 260, 52),
  callisto: skyFeature('jupiter', 4.3, 255, 41),
  enceladus: skyFeature('saturn', 28.4, 25, 4),
  pluto: skyFeature('charon', 3.8, 266, 27),
  charon: skyFeature('pluto', 7.2, 180, 89),
};

function makeCard(body, site=body.sites[0]) {
  const {bodyId: id, name, ground, atmosphere} = body;
  const probe = body.families[0] === 'probe';
  const profile = profiles[id] ?? atmosphereProfile(body, probe);
  const isDock = profile.mode === 'dock';
  const sunAzimuth = site.sun.azimuthDeg, sunElevation = site.sun.altitudeDeg;
  const feature = site.skyFeature;
  let skyBody = skyBodies[id] ?? null;
  if (id === 'mercury') skyBody = skyFeature('sun', 1.4, sunAzimuth, sunElevation);
  if (isDock) skyBody = skyFeature('mars', feature.diameterDeg, feature.azimuthDeg, feature.altitudeDeg);
  const rocks = probe ? 0 : isDock ? 75 : id === 'moon' ? 160 : id === 'earth' ? 45 : 105;
  return Object.freeze({
    id, name, gm: body.gmM3s2, radius: body.radiusM, atmosphere, ground,
    siteId: site.id, site: site.name.split(' · ')[0],
    latitude: site.latDeg ?? 0, longitude: site.lonDeg ?? 0, assumed: site.assumed, visited: site.visited,
    history: body.realMissions[0]?.text ?? body.notes[0], sourceIds: body.sourceIds,
    sunAzimuth, sunElevation, skyBody,
    terrain: id === 'moon' ? '회색 평원' : site.name, surfaceTerrain: site.terrain, rocks,
    mobileRocks: id === 'moon' ? 110 : Math.round(rocks * .65),
    vehicle: probe ? 'probe' : id === 'venus' ? 'venus' : 'ship',
    button: probe ? '탐사정 내려보내기' : id === 'venus' ? '샛별호 보내기' : isDock ? '접안하기' : '착륙하기',
    soft: isDock ? .3 : 2, rough: isDock ? .6 : 3,
    ...profile, ...(id === 'moon' ? apollo : {}),
  });
}

export const LANDING_CARDS = Object.freeze(Object.fromEntries(SURFACE_CARDS.map(body => [body.bodyId, makeCard(body)])));
export const MOON = LANDING_CARDS.moon;

export function cardForSite(card, siteId) {
  const body = getSurfaceCard(card.id);
  const site = body?.sites.find(item=>item.id===siteId);
  if (!site) throw Error('알 수 없는 착륙 지점');
  return makeCard(body,site);
}
