// SI units. Use the same short, vacuum fall in the instrument and on the ground.
export function gravitationalAcceleration(gm, radius, height) {
  if (!Number.isFinite(gm) || !Number.isFinite(radius) || !Number.isFinite(height)
    || gm <= 0 || radius <= 0 || height < 0) return null;
  return gm / (radius + height) ** 2;
}

export function dropTime(gm, radius, height) {
  const g = gravitationalAcceleration(gm, radius, height);
  return g === null ? null : Math.sqrt(2 * height / g);
}
