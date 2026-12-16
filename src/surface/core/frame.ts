const DEG = Math.PI / 180;
const wrap = (degrees: number) => ((degrees + 180) % 360 + 360) % 360 - 180;

export function curvature(x: number, z: number, radiusM: number) {
  return -(x * x + z * z) / (2 * radiusM);
}

/** Tangent plane, east = +X, north = −Z. Avoid the longitude seam. */
export function siteFrame(lat0Deg: number, lon0Deg: number, radiusM: number) {
  const latitudeScale = DEG * radiusM;
  const longitudeScale = latitudeScale * Math.cos(lat0Deg * DEG);
  if (!(radiusM > 0) || !(Math.abs(lat0Deg) < 90)) throw RangeError('착륙지 좌표를 확인하세요.');
  return {
    toLocal(latDeg: number, lonDeg: number) {
      const x = wrap(lonDeg - lon0Deg) * longitudeScale;
      const z = -(latDeg - lat0Deg) * latitudeScale;
      return {x, z, y: curvature(x, z, radiusM)};
    },
    toGeographic(x: number, z: number) {
      return {latDeg: lat0Deg - z / latitudeScale, lonDeg: wrap(lon0Deg + x / longitudeScale)};
    },
  };
}
