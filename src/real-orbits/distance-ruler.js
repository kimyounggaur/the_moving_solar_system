// Backwards-compatible date-view API. Flight and date scales are independent.
import { auToU } from '../scale-map.js';
export { ANCHOR_AU, ANCHOR_U } from '../scale-map.js';
export const scaledDistance = au => auToU(au, 'smooth');

export function toScene({x, y, z}, out = {}) {
  const r = Math.sqrt(x*x + y*y + z*z);
  const scale = r === 0 ? 0 : scaledDistance(r) / r;
  out.x = x * scale;
  out.y = z * scale;
  out.z = -y * scale;
  return out;
}
