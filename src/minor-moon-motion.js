import { orbitAngularSpeed } from './flight-bodies.js';

export function applyMinorMoonMotion(moon, orbitTime) {
  const angle = orbitTime * orbitAngularSpeed(moon.cfg);
  moon.drv.rotation.y = angle + moon.initialPhase;
  if (!moon.cfg.tidallyLocked) moon.mo.rotation.y = angle;
  else moon.mo.rotation.y = moon.cfg.mapYaw ?? 0;
}
