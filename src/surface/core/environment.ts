import type { SurfaceBodyCard } from '../cards/types';

const EARTH_G = 398600.44e9 / 6371000 ** 2;
const TRACTION_COEFFICIENT = 0.65;
export type RotorInfo = { power: number; canFly: boolean; reason: string | null };
type PhysicsCard = Pick<SurfaceBodyCard, 'radiusM' | 'gmM3s2' | 'sunDistanceAu' | 'atmosphere'>;

/** Local spherical approximation. All lengths are metres and durations are seconds. */
export function envFor(card: PhysicsCard) {
  const { radiusM, gmM3s2, atmosphere } = card;
  const gAt = (h: number) => gmM3s2 / (radiusM + h) ** 2;
  const g = gAt(0);
  const liftSpeed = (rBump = 3) => Math.sqrt(g * rBump);
  const gRel = g / EARTH_G;
  function rotor(big = false): RotorInfo {
    const density = atmosphere?.densityKgM3 ?? 0;
    const power = density > 0 ? gRel ** 1.5 * Math.sqrt(1.225 / density) / (big ? 2 : 1) : Infinity;
    const reason = !density ? '공기가 없어 날개로는 뜰 수 없어요.'
      : power > 1.5 ? '날개에 필요한 힘이 탐사선의 한계를 넘어요.' : null;
    return {power, canFly: reason === null, reason};
  }
  return {
    g, gRel, gAt, liftSpeed,
    vEsc: Math.sqrt(2 * gmM3s2 / radiusM),
    safeSpeed: 0.8 * liftSpeed(),
    traction: TRACTION_COEFFICIENT * g,
    climbDeg: Math.atan(TRACTION_COEFFICIENT) * 180 / Math.PI,
    sunPct: 100 / card.sunDistanceAu ** 2,
    hop(v: number, angleDeg = 90) {
      const angle = angleDeg * Math.PI / 180;
      const vy = v * Math.sin(angle);
      return {peak: vy ** 2 / (2 * g), time: 2 * vy / g, range: angleDeg === 90 ? 0 : v ** 2 * Math.sin(2 * angle) / g};
    },
    dustRange: (v: number) => v ** 2 / g,
    rotor,
  };
}
export type Env = ReturnType<typeof envFor>;
