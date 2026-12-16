import { getSurfaceCard, type SurfaceSite } from '../../surface/cards';
import { hashString } from '../../surface/core/random';
import { modelHeight } from '../../surface/core/terrain/composite';
import { newVehicle } from '../../surface/core/vehicles/state';
import { spendTime } from '../../surface/core/vehicles/lander';
import { siteById, siteWeather, survivalMinutes } from './atmosphere';

/** The orbit selector can choose four sites beyond the catalogue's default.
 * Keep their VIRA datum separate from the educational ground's local y=0. */
export function venusLanding(siteId: string) {
  const base = getSurfaceCard('venus');
  if (!base?.atmosphere || base.families[0] !== 'lander') throw Error('금성 착륙선 정보를 확인하세요.');
  const target = siteById(siteId);
  const weather = siteWeather(target);
  const reference = base.sites[0];
  const site: SurfaceSite = target.id === reference.id ? reference : {
    ...reference, id: target.id, mapId: target.id, name: target.name,
    latDeg: target.lat, lonDeg: target.lon, visited: !!target.measured,
    label: target.name + ' 주변을 표현한 교육용 지형',
    terrain: {kind:'recipe',recipe:'venus',seed:hashString(target.id),sizeM:[240,200]},
  };
  const card = {...base, sites: [site], atmosphere: {
    ...base.atmosphere, pressureBar: weather.P, densityKgM3: weather.rho,
  }};
  const height = modelHeight(card,site);
  const vehicle = newVehicle({...site.spawn, y:height(site.spawn.x,site.spawn.z)});
  vehicle.pressureBar = card.atmosphere.pressureBar;
  vehicle.remainingMin = survivalMinutes(target);
  return {card,site,target,weather,height,vehicle};
}
export type VenusLanding = ReturnType<typeof venusLanding>;

/** Copy the clock before advancing. Earlier reducer snapshots must stay usable. */
export function advanceVenusLander(previous: VenusLanding, minutes: number) {
  const clock = spendTime(previous.vehicle.remainingMin,minutes);
  return {...previous, vehicle:{...previous.vehicle,remainingMin:clock.remaining}};
}
