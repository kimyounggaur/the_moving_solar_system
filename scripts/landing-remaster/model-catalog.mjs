import { readFileSync } from 'node:fs';
import * as flight from './flight-models.mjs';
import * as mission from './mission-models.mjs';
import { geology } from './geology-models.mjs';
import { rover } from './rover.mjs';

export const directory = new URL('../../public/remaster/landing/v1/',import.meta.url);
const roverEntry = JSON.parse(readFileSync(new URL('../../src/remaster/catalog.json',import.meta.url),'utf8'))
  .find(entry=>entry.id==='mars-2020-perseverance');
export const sources = {
  workshop: {
    credit:'움직이는 태양계 · 교육용 제작 모형', kind:'education',
    source:'scripts/landing-remaster/', license:'LicenseRef-Project-Original',
    licenseStatus:'프로젝트 자체 제작. 별도 외부 자료를 복제하지 않은 교육용 모형.',
  },
  perseverance: {
    credit:roverEntry.credit, kind:'derived', source:roverEntry.source,
    parent:'public'+roverEntry.mobileModel, parentSha256:roverEntry.mobileModelSha,
    license:'LicenseRef-NASA-Media-Guidelines', licenseStatus:roverEntry.licenseStatus,
    terms:'https://www.nasa.gov/nasa-brand-center/images-and-media/',
    changes:'전개 수업용 단순화, 관절 보존, 재질 통합',
  },
};
const part = (id, make, role='joint', source='workshop') => ({ id, make, role, source });
const vehicle = (id, make) => part(id,make,'vehicle');
const rocks = (id,n,bank=false) => part(id,(mobile,body)=>geology(mobile,body,n,bank),'obstacle');
const bank = id => rocks(id,0,true);
const pad = id => part(id,mission.pad);
const cover = id => part(id,mission.sleeve);
const chute = id => part(id,mission.riser);
const gas = () => [part('sensor-pack',flight.sensor)];

export const catalog = {
  common: [vehicle('surveyor-hull',flight.hull),vehicle('cockpit-landing',flight.cockpit),
    part('gear-strut',flight.gear),part('retro-nozzle',flight.nozzle),
    part('dock-clamp',flight.clamp),part('dock-anchor',flight.anchor),
    part('entry-shield',flight.shield),part('canopy',flight.canopy),
    part('probe-carrier',flight.carrier),vehicle('probe-core',flight.probe)],
  moon: [rocks('mare-basalt',5),bank('regolith-rim'),pad('lunar-foot')],
  mars: [bank('jezero-layer'),rocks('jezero-gravel',6),chute('mars-riser'),vehicle('sky-crane',flight.crane),
    part('perseverance-deploy',rover,'vehicle','perseverance')],
  phobos: [rocks('phobos-groove-edge',4,true),pad('phobos-pad')],
  deimos: [rocks('deimos-dust-shelf',3,true),pad('deimos-pad')],
  mercury: [bank('mercury-scarp'),rocks('mercury-breccia',4),part('mercury-guard',mission.guard)],
  earth: [chute('earth-riser'),part('earth-windsock',mission.windsock,'decoration'),rocks('earth-scree',4)],
  venus: [vehicle('venus-entry',mission.entry),vehicle('venus-balloon',mission.balloon),
    vehicle('venus-lander',mission.lander),rocks('venus-slab',4)],
  titan: [chute('titan-chute-pack'),rocks('titan-pebbles',6),bank('titan-channel')],
  europa: [bank('double-ridge'),rocks('ice-slab',3),pad('europa-ice-foot')],
  io: [bank('vent-rim'),rocks('cooled-lava',4),cover('io-thermal-cover')],
  ganymede: [bank('groove-bank'),rocks('dark-block',3),cover('ganymede-strut-cover')],
  callisto: [bank('crater-rim'),rocks('ejecta-block',4),pad('callisto-rock-pad')],
  enceladus: [bank('stripe-edge'),rocks('ice-spall',3),cover('enceladus-frost-guard')],
  pluto: [bank('plain-scallop'),rocks('frost-chip',3),pad('pluto-wide-pad')],
  charon: [bank('scarp-wall'),rocks('angular-ice',4),cover('charon-brace')],
  jupiter:gas(), saturn:gas(), uranus:gas(), neptune:gas(),
};

// The Venus controller supports five sites. Other experiments have one
// deployment site per body. The older Jezero classroom has its own renderer.
export const sitesFor = id => {
  if(id==='common')return [];
  if(id==='venus')return ['venera13','vega2','alpha','maxwell','maat'];
  if(['jupiter','saturn','uranus','neptune'].includes(id))return [id+'-clouds'];
  return [({earth:'earth-test',moon:'apollo11',mars:'jezero-real',titan:'huygens'})[id]??id+'-field'];
};
