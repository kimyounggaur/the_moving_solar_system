import { AU_KM } from './orbit-core.js';

export const EARTH_RADIUS_KM = 6371;
export const MOON_RADIUS_KM = 1737.4;
// Same Earth : Moon mass ratio as Astronomy Engine 2.1.19 GeoEmbState.
const MASS_RATIO = 81.30056;
export const add = (a,b) => ({ x:a.x+b.x, y:a.y+b.y, z:a.z+b.z });
export const sub = (a,b) => ({ x:a.x-b.x, y:a.y-b.y, z:a.z-b.z });
export const mul = (a,k) => ({ x:a.x*k, y:a.y*k, z:a.z*k });
export const dot = (a,b) => a.x*b.x + a.y*b.y + a.z*b.z;
export const norm = a => Math.hypot(a.x,a.y,a.z);
export const unit = a => mul(a,1/norm(a));
export const cross = (a,b) => ({
  x:a.y*b.z-a.z*b.y, y:a.z*b.x-a.x*b.z, z:a.x*b.y-a.y*b.x,
});
export const toSceneKm = a => ({x:a.x*AU_KM, y:a.z*AU_KM, z:-a.y*AU_KM});
export const toEcliptic = (A, eqj) => {
  const {x,y,z} = A.RotateVector(A.Rotation_EQJ_ECL(),eqj);
  return {x,y,z};
};

// embAu is heliocentric J2000 ecliptic. Null means geocentric measurements only.
export function earthMoonAt(A, utcMs, embAu = null) {
  const t = A.MakeTime(new Date(utcMs));
  const geoMoon = A.GeoMoon(t);
  const sun = A.GeoVector('Sun', t, true);
  const offsetAu = toEcliptic(A, geoMoon);
  const earthAu = embAu && sub(embAu, mul(offsetAu, 1/(MASS_RATIO+1)));
  const distanceKm = norm(offsetAu) * AU_KM;
  const lightDir = unit(sub(sun,geoMoon));
  const visibleNormal = mul(unit(geoMoon),-1);
  return {
    utcMs, earthAu, moonAu:earthAu && add(earthAu,offsetAu), offsetAu,
    sunAu:toEcliptic(A,sun), geoMoon, sun, lightDir, visibleNormal,
    distanceKm, diameters: distanceKm / (2*EARTH_RADIUS_KM),
    litFraction: Math.max(0,Math.min(1,(1 + dot(lightDir,visibleNormal))/2)),
  };
}

// East at left, celestial north up, orthographic projection from Earth's centre.
export function lunarDisc({visibleNormal,lightDir}) {
  const eastRight = unit(cross({x:0,y:0,z:1},visibleNormal));
  const north = cross(visibleNormal,eastRight);
  return {x:dot(eastRight,lightDir), y:dot(north,lightDir), z:dot(visibleNormal,lightDir)};
}
