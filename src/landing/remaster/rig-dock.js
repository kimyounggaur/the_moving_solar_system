import * as THREE from 'three';
import { createPhobosGeometry, createStickneyLandmarks, PHOBOS_MAX_RADIUS_KM, PHOBOS_MODEL_VERSION } from '../../phobos-model.js';
import { createDeimosGeometry, DEIMOS_MAX_RADIUS_KM, DEIMOS_MODEL_VERSION } from '../../deimos-model.js';

const rad = THREE.MathUtils.degToRad;

export function globeOrientation(card) {
  const lon = rad(card.longitude ?? 0), lat = rad(card.latitude ?? 0);
  const east = new THREE.Vector3(-Math.sin(lon), 0, -Math.cos(lon));
  const up = new THREE.Vector3(Math.cos(lon)*Math.cos(lat), Math.sin(lat), -Math.sin(lon)*Math.cos(lat));
  const south = new THREE.Vector3().crossVectors(east, up);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, up, south)).invert();
}

// Project only triangles that can intersect the local patch. A vertical ray
// then needs just a few barycentric tests, even for a dense terrain tile.
function tangentSampler(geometry, orientation, point, basis) {
  const p = geometry.attributes.position, indices = geometry.index.array;
  const inv = basis.clone().invert(), vertices = new Float64Array(3*p.count);
  const v = new THREE.Vector3();
  for (let i=0; i<p.count; i++) {
    v.fromBufferAttribute(p,i).applyQuaternion(orientation).sub(point).applyQuaternion(inv).toArray(vertices,i*3);
  }
  const size = 16, bins = Array.from({length:size*size},()=>[]);
  const bin = x => Math.max(0, Math.min(size-1, Math.floor((x+2000)/250)));
  for (let i=0; i<indices.length; i+=3) {
    const a=3*indices[i], b=3*indices[i+1], c=3*indices[i+2];
    const x=vertices[a], y=vertices[a+1], z=vertices[a+2];
    const dx=vertices[b]-x, dz=vertices[b+2]-z, ex=vertices[c]-x, ez=vertices[c+2]-z;
    const det=dx*ez-ex*dz;
    if (det>=-1e-9) continue; // back-facing
    const left=Math.min(x,x+dx,x+ex), right=Math.max(x,x+dx,x+ex);
    const front=Math.min(z,z+dz,z+ez), back=Math.max(z,z+dz,z+ez);
    if (left>2000 || right< -2000 || front>2000 || back< -2000) continue;
    const triangle = {x,y,z,dx,dz,ex,ez,det,dy:vertices[b+1]-y,ey:vertices[c+1]-y};
    for (let r=bin(front); r<=bin(back); r++) {
      for (let k=bin(left); k<=bin(right); k++) bins[r*size+k].push(triangle);
    }
  }
  return (x,z) => {
    let top = -Infinity;
    for (const t of bins[bin(z)*size+bin(x)]) {
      const u=((x-t.x)*t.ez-(z-t.z)*t.ex)/t.det;
      const v=((z-t.z)*t.dx-(x-t.x)*t.dz)/t.det;
      if (u>=-1e-7 && v>=-1e-7 && u+v<=1.0000001) top=Math.max(top,t.y+t.dy*u+t.ey*v);
    }
    return Number.isFinite(top) ? top : 0;
  };
}

// The centre ray is that of the old assumed classroom site, inverse-rotated
// once into PDS axes. Shape metres and gravity's mean radius stay separate.
export function makeDockFrame(card) {
  const phobos = card.id === 'phobos';
  const maxM = (phobos ? PHOBOS_MAX_RADIUS_KM : DEIMOS_MAX_RADIUS_KM)*1000;
  const geometryFor = phobos ? createPhobosGeometry : createDeimosGeometry;
  const orientation = globeOrientation(card), geometry = geometryFor(maxM);
  const probe = new THREE.Mesh(geometry);
  probe.quaternion.copy(orientation);
  probe.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(0,2*maxM,0),new THREE.Vector3(0,-1,0));
  let hit = ray.intersectObject(probe,false)[0];
  // UV seams duplicate vertices at the poles. A ray exactly on a seam can
  // fall through the floating-point gap. Resolve the neighbouring triangle
  // a micrometre away, then intersect its plane with the exact centre ray.
  if (!hit) {
    ray.ray.origin.set(1e-6,2*maxM,2e-6);
    hit=ray.intersectObject(probe,false)[0];
  }
  probe.material.dispose();
  if (!hit) { geometry.dispose(); throw new Error('접안 기준점을 찾지 못했어요.'); }
  const normal = hit.face.normal.clone().applyQuaternion(orientation).normalize();
  const point = new THREE.Vector3(0,hit.point.dot(normal)/normal.y,0);
  if (!(point.dot(normal)>0)) { geometry.dispose(); throw new Error('접안 면의 방향을 확인할 수 없어요.'); }
  const east = new THREE.Vector3(1,0,0).projectOnPlane(normal);
  if (east.lengthSq()<1e-10) east.set(0,0,1).projectOnPlane(normal);
  east.normalize();
  const south = new THREE.Vector3().crossVectors(east,normal);
  const basis = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(east,normal,south));
  const height=tangentSampler(geometry,orientation,point,basis);
  geometry.dispose();
  return {
    shapeVersion: phobos ? PHOBOS_MODEL_VERSION : DEIMOS_MODEL_VERSION,
    assumed: true, siteId:card.siteId ?? card.id+'-field', localSeed:phobos ? 3141 : 2718,
    unitDirection: point.clone().normalize().applyQuaternion(orientation.clone().invert()).toArray(),
    point, normal, basis, orientation,
    makeGeometry: () => geometryFor(maxM/card.radius),
    stickney: phobos ? mesh=>createStickneyLandmarks(maxM/card.radius,mesh) : null,
    height,
  };
}
