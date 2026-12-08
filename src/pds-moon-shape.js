import { Sphere, SphereGeometry, Vector3 } from 'three';

const RAD = Math.PI / 180;

/** Shared PDS body axes: north +Y, subplanet -X, west -Z at 0 longitude. */
export function pdsDirection(latitude, west) {
  const phi = latitude * RAD, w = west * RAD;
  return new Vector3(-Math.cos(phi) * Math.cos(w), Math.sin(phi), -Math.cos(phi) * Math.sin(w));
}

export function createPdsShape(grid, samples) {
  const cols = 360 / grid.lonStepDegrees, rows = 180 / grid.latStepDegrees;
  const poleRadius = [0, rows].map(row =>
    samples.slice(row * cols, (row + 1) * cols).reduce((sum, r) => sum + r, 0) / cols);
  function rawRadius(row, col) {
    return row === 0 ? poleRadius[0] : row === rows ? poleRadius[1] :
      samples[row * cols + ((col % cols) + cols) % cols];
  }
  return (unit, radius = grid.maxRadiusKm) => {
    const lat = (Math.asin(Math.max(-1, Math.min(1, unit.y))) / RAD + 90) / grid.latStepDegrees;
    const lon = Math.atan2(-unit.z, -unit.x) / RAD / grid.lonStepDegrees;
    const row = Math.min(rows - 1, Math.floor(lat)), col = Math.floor(lon);
    const ty = lat - row, tx = lon - col;
    const lower = rawRadius(row, col) * (1 - tx) + rawRadius(row, col + 1) * tx;
    const upper = rawRadius(row + 1, col) * (1 - tx) + rawRadius(row + 1, col + 1) * tx;
    return unit.clone().multiplyScalar(((1 - ty) * lower + ty * upper) * grid.unitKm / grid.maxRadiusKm * radius);
  };
}

/** The same archived shape serves flight geometry and the classroom silhouette.
 * radius is the bounding sphere radius, not the mean radius.
 */
export function createPdsGeometry(shapeDirection, radius, longitudeSegments, latitudeSegments) {
  const geometry = new SphereGeometry(1, longitudeSegments, latitudeSegments);
  geometry.rotateY(Math.PI);
  const pos = geometry.getAttribute('position');
  const unit = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    unit.fromBufferAttribute(pos, i).normalize();
    const point = shapeDirection(unit, radius);
    pos.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  // SphereGeometry duplicates the longitude seam and pole vertices for UVs.
  // Share normals there so those duplicates do not form a visible ridge.
  const normals = geometry.getAttribute('normal');
  for (let row = 0; row <= latitudeSegments; row++) {
    const start = row * (longitudeSegments + 1);
    if (row === 0 || row === latitudeSegments) {
      unit.set(0, 0, 0);
      for (let i = 0; i <= longitudeSegments; i++) {
        unit.x += normals.getX(start + i);
        unit.y += normals.getY(start + i);
        unit.z += normals.getZ(start + i);
      }
      unit.normalize();
      for (let i = 0; i <= longitudeSegments; i++) normals.setXYZ(start + i, unit.x, unit.y, unit.z);
    } else {
      const end = start + longitudeSegments;
      unit.set(normals.getX(start) + normals.getX(end), normals.getY(start) + normals.getY(end),
        normals.getZ(start) + normals.getZ(end)).normalize();
      normals.setXYZ(start, unit.x, unit.y, unit.z);
      normals.setXYZ(end, unit.x, unit.y, unit.z);
    }
  }
  normals.needsUpdate = true;
  geometry.boundingSphere = new Sphere(new Vector3(), radius);
  geometry.computeBoundingBox();
  return geometry;
}
