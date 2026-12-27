// Deterministic glTF 2.0 writer. No filesystem URLs, data URIs, or runtime textures.
import { MeshoptEncoder } from 'meshoptimizer';
import { Matrix4, Vector3 } from 'three';
import { deflateSync } from 'node:zlib';
import { surfaces } from './model-kit.mjs';
await MeshoptEncoder.ready;

function u32(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }
function align(n) { return Math.ceil(n / 4) * 4; }
function padded(data, padding = 0) {
  return Buffer.concat([data, Buffer.alloc(align(data.length) - data.length, padding)]);
}
function bounds(data) {
  const min = [Infinity, Infinity, Infinity], max = min.map(x => -x);
  for (let i = 0; i < data.length; i++) {
    min[i%3] = Math.min(min[i%3], data[i]);
    max[i%3] = Math.max(max[i%3], data[i]);
  }
  return { min, max };
}

export function exportGlb(parts) {
  const ext = 'EXT_meshopt_compression';
  const accessors = [], bufferViews = [], meshes = [], materials = [], binary = [];
  let packed = 0, unpacked = 0;
  function attribute(array, type, components, options = {}) {
    const count = array.length / components, byteStride = components * array.BYTES_PER_ELEMENT;
    const index = components === 1;
    const mode = index ? 'TRIANGLES' : 'ATTRIBUTES';
    const bytes = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(array.buffer), count, byteStride, mode);
    const view = {
      buffer: 1, byteOffset: unpacked, byteLength: array.byteLength, target: index ? 34963 : 34962,
      extensions: { [ext]: { buffer: 0, byteOffset: packed, byteLength: bytes.length, byteStride, count, mode } },
    };
    if (!index) view.byteStride = byteStride;
    bufferViews.push(view);
    binary.push(padded(bytes));
    packed += align(bytes.length);
    unpacked += align(array.byteLength);
    const componentType = array instanceof Float32Array ? 5126 : array instanceof Uint8Array ? 5121 :
      array instanceof Uint16Array ? 5123 : 5125;
    return accessors.push({ bufferView: bufferViews.length - 1, count, componentType, type, ...options }) - 1;
  }
  function material(name) {
    const prior = materials.findIndex(m => m.name === name);
    if (prior >= 0) return prior;
    const [metallicFactor, roughnessFactor, doubleSided = false] = surfaces[name];
    return materials.push({ name, pbrMetallicRoughness: { metallicFactor, roughnessFactor }, doubleSided }) - 1;
  }
  function vectors(values) {
    const data = new Float32Array(values);
    return attribute(data, 'VEC3', 3, bounds(data));
  }
  const nodes = parts.map(part => {
    const node = { name: part.name, translation: part.position, rotation: part.rotation.toArray() };
    if (part.children.length) node.children = part.children.map(c => parts.indexOf(c));
    if (!part.indices.length) return node;
    const IndexArray = part.positions.length / 3 < 65535 ? Uint16Array : Uint32Array;
    const primitive = {
      attributes: {
        POSITION: vectors(part.positions),
        NORMAL: attribute(new Float32Array(part.normals), 'VEC3', 3),
        COLOR_0: attribute(new Uint8Array(part.colors), 'VEC4', 4, { normalized: true }),
      },
      indices: attribute(new IndexArray(part.indices), 'SCALAR', 1),
      material: material(part.surface),
    };
    const mesh = { name: part.name, primitives: [primitive] };
    if (part.targets) {
      mesh.extras = { targetNames: Object.keys(part.targets) };
      mesh.weights = mesh.extras.targetNames.map(() => 0);
      primitive.targets = Object.values(part.targets).map(deltas => ({ POSITION: vectors(deltas) }));
    }
    node.mesh = meshes.push(mesh) - 1;
    return node;
  });
  const doc = {
    asset: { version: '2.0', generator: 'Landing Workshop v1', copyright: 'The Moving Solar System' },
    scene: 0, scenes: [{ nodes: [0] }], nodes, meshes, materials, accessors, bufferViews,
    extensionsUsed: [ext], extensionsRequired: [ext],
    buffers: [{ byteLength: packed }, { byteLength: unpacked, extensions: { [ext]: { fallback: true } } }],
  };
  const json = padded(Buffer.from(JSON.stringify(doc)), 32);
  const data = Buffer.concat([Buffer.from('glTF'), u32(2), u32(28 + json.length + packed),
    u32(json.length), Buffer.from('JSON'), json, u32(packed), u32(0x004e4942), ...binary]);
  return { data, materials, triangles: parts.reduce((n,p) => n + p.indices.length/3, 0) };
}

function pngChunk(name, data) {
  const size = Buffer.alloc(4), crc = Buffer.alloc(4), body = Buffer.concat([Buffer.from(name), data]);
  size.writeUInt32BE(data.length);
  let x = -1;
  for (const byte of body) {
    x ^= byte;
    for (let i=0; i<8; i++) x = (x >>> 1) ^ ((x & 1) ? 0xedb88320 : 0);
  }
  crc.writeUInt32BE(~x >>> 0);
  return Buffer.concat([size, body, crc]);
}

// Offline orthographic inspector, with neutral key/fill and a transparent clear colour.
// Uses the exact geometry and world-space node transforms sent to the encoder.
export function preview(parts) {
  const width = 1024, stride = 4*width+1;
  const pixels = Buffer.alloc(width*stride);
  const depth = new Float32Array(width*width).fill(-Infinity);
  const projection = new Matrix4().makeRotationX(.42).multiply(new Matrix4().makeRotationY(-.69));
  const v = new Vector3(), normal = v.clone(), light = new Vector3(-.4,.65,.69).normalize();
  const lower = new Vector3(Infinity, Infinity, Infinity), upper = lower.clone().negate();
  const triangles = [];
  for (const part of parts) {
    const view = projection.clone().multiply(part.world);
    const points = [];
    for (let i=0; i<part.positions.length; i+=3) {
      v.fromArray(part.positions, i).applyMatrix4(view);
      normal.fromArray(part.normals, i).transformDirection(view);
      lower.min(v); upper.max(v);
      const shade = .32 + .81*Math.max(0, normal.dot(light)) + .23*Math.pow(1-Math.abs(normal.z), 2);
      const glint = .2*Math.pow(Math.max(0, .5*(normal.dot(light)+normal.z)), 12);
      const pixel = k => Math.min(255, 255*Math.sqrt(shade*part.colors[4*i/3+k]/255 + glint));
      points.push([v.x, v.y, v.z, pixel(0), pixel(1), pixel(2)]);
    }
    for (let i=0; i<part.indices.length; i+=3)
      triangles.push([points[part.indices[i]], points[part.indices[i+1]], points[part.indices[i+2]]]);
  }
  const scale = .9*width/Math.max(upper.x-lower.x, upper.y-lower.y);
  const x0 = (lower.x+upper.x)*.5, y0 = (lower.y+upper.y)*.5;
  for (const [a,b,c] of triangles) {
    const ax = (a[0]-x0)*scale+width/2, ay = (y0-a[1])*scale+width/2;
    const bx = (b[0]-a[0])*scale, by = (a[1]-b[1])*scale;
    const cx = (c[0]-a[0])*scale, cy = (a[1]-c[1])*scale;
    const det = bx*cy - by*cx;
    if (Math.abs(det) < .00001) continue;
    const minX = Math.ceil(ax+Math.min(0,bx,cx)), maxX = ax+Math.max(0,bx,cx);
    const maxY = ay+Math.max(0,by,cy);
    for (let y=Math.ceil(ay+Math.min(0,by,cy)); y<=maxY; y++) for (let x=minX; x<=maxX; x++) {
      const u = ((x-ax)*cy-(y-ay)*cx)/det, w = (bx*(y-ay)-by*(x-ax))/det;
      if (u<0 || w<0 || u+w>1) continue;
      const t = 1-u-w, z = t*a[2]+u*b[2]+w*c[2];
      if (z < depth[y*width+x]) continue;
      depth[y*width+x] = z;
      const k = y*stride+1+x*4;
      for (let j=0; j<3; j++) pixels[k+j] = Math.round(t*a[j+3]+u*b[j+3]+w*c[j+3]);
      pixels[k+3] = 255;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width,0); header.writeUInt32BE(width,4); header.set([8,6],8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'), pngChunk('IHDR',header),
    pngChunk('IDAT',deflateSync(pixels,{level:4})), pngChunk('IEND',Buffer.alloc(0))]);
}
