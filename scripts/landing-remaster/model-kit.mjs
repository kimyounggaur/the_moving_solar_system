// Production CAD primitives. Coordinates are metres in a right-handed Y-up frame.
// Static details sharing a pivot and surface are baked into a single draw.
import * as T from 'three';

export const PI = Math.PI, tau = 2 * PI, sides = [-1, 1];
export const alloy = 0x9eafbb, steel = 0x56647a, carbon = 0x1b2939, gold = 0xe7983b,
  foil = 0xffc36e, glass = 0x154966, ivory = 0xf0ede3, orange = 0xff5b26,
  teal = 0x4edbe2, dark = 0x10121e, red = 0xbb351e;
export const around = (count, fn) => {
  for (let i = 0; i < count; ++i) fn(i * tau / count, i);
};
export const polar = (a, r, y, dx = 0, dz = 0) =>
  [dx + r * Math.cos(a), y, dz + r * Math.sin(a)];
export const two = i => String(i + 1).padStart(2, '0');
export const surfaces = {
  alloy: [.4, .42], coating: [.18, .55], insulation: [.2, .72],
  glass: [.34, .18], rubber: [.04, .83], basalt: [0, .93], ice: [.03, .74],
  fabric: [0, .9, true], membrane: [.04, .32], beacon: [.02, .5],
};
const up = new T.Vector3(0, 1, 0);
const quat = r => r.isQuaternion ? r : new T.Quaternion().setFromEuler(new T.Euler(...r));
const origin = [0, 0, 0];

class Part {
  constructor(name, mobile, position, surface, rotation) {
    Object.assign(this, { name, mobile, position, surface, rotation: quat(rotation),
      children: [], positions: [], normals: [], colors: [], indices: [] });
  }

  node(name, position = origin, surface = 'alloy', rotation = origin) {
    const next = new Part(name, this.mobile, position, surface, rotation);
    this.children.push(next);
    return next;
  }

  detail(high, mobile) { return this.mobile ? mobile : high; }

  // Remove zero-area caps, collapsed poles and unreferenced vertices before export.
  add(geo, paint, p = origin, r = origin) {
    geo.applyQuaternion(quat(r)).translate(...p);
    const { position, normal } = geo.attributes;
    const v = new T.Vector3(), n = new T.Vector3(), c = new T.Color();
    const faceNormal = new T.Vector3();
    const remap = new Int32Array(position.count).fill(-1);
    const vertex = i => {
      if (remap[i] !== -1) return remap[i];
      v.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i).normalize();
      // Opposed faces at a welded rover seam can cancel the averaged normal.
      if (n.lengthSq() < .5) n.copy(faceNormal).normalize();
      if (typeof paint === 'function') c.set(paint(v, n, i));
      else c.set(paint);
      this.positions.push(v.x, v.y, v.z);
      this.normals.push(n.x, n.y, n.z);
      this.colors.push(...c.toArray().map(x => Math.round(255 * T.MathUtils.clamp(x, 0, 1))), 255);
      return remap[i] = this.positions.length / 3 - 1;
    };
    const a = new T.Vector3(), b = a.clone(), d = a.clone();
    const ids = geo.index?.array;
    for (let k = 0; k < (ids?.length ?? position.count); k += 3) {
      const i = ids?.[k] ?? k, j = ids?.[k+1] ?? k+1, l = ids?.[k+2] ?? k+2;
      a.fromBufferAttribute(position, i);
      b.fromBufferAttribute(position, j).sub(a);
      d.fromBufferAttribute(position, l).sub(a);
      if (faceNormal.crossVectors(b,d).lengthSq() > 1e-20) this.indices.push(vertex(i), vertex(j), vertex(l));
    }
    return this;
  }

  box(p, dims, color, r = origin) { return this.add(new T.BoxGeometry(...dims), color, p, r); }
  tube(p, top, bottom, length, color, r = origin, segments = this.detail(28, 10)) {
    return this.add(new T.CylinderGeometry(top, bottom, length, segments), color, p, r);
  }
  ring(p, radius, cord, color, r = [PI/2, 0, 0], segments = this.detail(36, 14)) {
    return this.add(new T.TorusGeometry(radius, cord, this.detail(8, 4), segments), color, p, r);
  }
  globe(p, dims, color, r = origin, segments = this.detail(32, 12)) {
    return this.add(new T.SphereGeometry(1, segments, Math.ceil(segments*.625)).scale(...dims), color, p, r);
  }
  bar(a, b, radius, color, endRadius = radius) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b), delta = end.clone().sub(start);
    const length = delta.length();
    return this.tube(start.lerp(end,.5).toArray(), endRadius, radius, length, color,
      new T.Quaternion().setFromUnitVectors(up, delta.normalize()), this.detail(12, 6));
  }
  bolts(center, radius, size, count, color = steel) {
    if (this.mobile) return;
    around(count, a => this.tube(polar(a, radius, center[1], center[0], center[2]),
      size, size, size * 1.2, color, origin, 6));
  }
}

export function model(name, mobile, surface = 'alloy') {
  return new Part(name, mobile, origin, surface, origin);
}

export function flatten(root) {
  const parts = [];
  function visit(part, parentWorld) {
    const world = new T.Matrix4().makeRotationFromQuaternion(part.rotation).setPosition(...part.position);
    if (parentWorld) world.premultiply(parentWorld);
    part.world = world;
    parts.push(part);
    for (const child of part.children) visit(child, world);
  }
  visit(root);
  if (new Set(parts.map(p => p.name)).size !== parts.length) throw new Error('Duplicate pivot in ' + root.name);
  return parts;
}
