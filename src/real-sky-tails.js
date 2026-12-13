// Only the WebGL renderer supplies THREE. The 2D fallback uses the identical
// physical endpoints and release samples without loading the 3D dependency.
import { toScene } from './real-orbits/distance-ruler.js';
import { dustTail, ionEnd } from './real-orbits/comet-look.js';

const BEND = '#ffcf83', BEAM = '#70c8ff', CORE = '#dbf4ff';

// A pointer drag changes the facing of the ion fan but never advances any
// particles. Cache the physical path separately from the projected ribbons.
function calculate(model, jd) {
  for (const list of [model.featured, model.recent]) for (const rec of list) {
    if (rec.strength <= 0 || rec.tailDate === jd) continue;
    rec.tailDate = jd;
    rec.ion = toScene(ionEnd(rec.body.state, rec.recent ? .3 : .5));
    if (rec.recent) continue;
    rec.dust = dustTail(rec.body, jd).map(lane =>
      lane.map(p => toScene(p, {alpha:p.alpha})));
  }
}

function fan(rec, eye, tri) {
  const head = rec.position, tip = rec.ion;
  const dx = tip.x - head.x, dy = tip.y - head.y, dz = tip.z - head.z;
  const vx = eye.x - head.x, vy = eye.y - head.y, vz = eye.z - head.z;
  const ax = dy * vz - dz * vy, ay = dz * vx - dx * vz, az = dx * vy - dy * vx;
  const halfWidth = .088 * Math.hypot(dx,dy,dz) / (Math.hypot(ax,ay,az) || 1);
  const point = (t, side, alpha) => ({
    x: head.x + t * (dx + side * ax * halfWidth),
    y: head.y + t * (dy + side * ay * halfWidth),
    z: head.z + t * (dz + side * az * halfWidth),
    alpha: alpha * rec.strength,
  });
  const base = {...head, alpha:rec.strength};
  for (const sign of [-1,1]) {
    // A narrow bright spine flanked by two widening, fading wings.
    for (const [w, colour, opacity] of [[1, BEAM, .68], [.24, CORE, .72]]) {
      const side = w * sign;
      const edge = point(.52, side, .04);
      const middle = point(.52,0,opacity);
      const far = point(1,side,0);
      tri(base, middle, edge, colour);
      tri(middle, far, edge, colour);
      tri(middle, point(1,0,0), far, colour);
    }
  }
}

function ribbon(rec, tri) {
  const [a, mid, b] = rec.dust;
  for (let i=1; i<mid.length; i++) {
    for (const edge of [a,b]) {
      const start = {...edge[i-1], alpha:edge[i-1].alpha * .1};
      const end = {...edge[i], alpha:edge[i].alpha * .1};
      tri(start, mid[i-1], end, BEND);
      tri(end, mid[i-1], mid[i], BEND);
    }
  }
}

// Fourteen cross-sections of dust and a twelve-triangle ion fan per active
// comet are drawn together. Buffer capacity follows the catalogue, not FPS.
export function createTails(group, THREE, data) {
  const colour = new THREE.Color();
  function batch(count, line) {
    const geometry = new THREE.BufferGeometry();
    const xyz = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const rgba = new THREE.BufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', xyz);
    geometry.setAttribute('color', rgba);
    const opts = {vertexColors:true, transparent:true, depthWrite:false, toneMapped:false};
    const object = line
      ? new THREE.LineSegments(geometry, new THREE.LineBasicMaterial(opts))
      : new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({...opts, side:THREE.DoubleSide,
          forceSinglePass:true, blending:THREE.AdditiveBlending}));
    object.renderOrder = line ? 5 : 6;
    object.frustumCulled = false;
    group.add(object);
    let used = 0;
    function emit(p, alpha = p.alpha) {
      xyz.setXYZ(used, p.x,p.y,p.z);
      rgba.setXYZW(used++, colour.r, colour.g, colour.b, alpha);
    }
    return {
      emit,
      flush() {
        geometry.setDrawRange(0,used);
        object.visible = used > 0;
        xyz.needsUpdate = rgba.needsUpdate = true;
        used = 0;
      },
      dispose() { geometry.dispose(); object.material.dispose(); },
    };
  }
  const lines = batch(data.recent.length * 2, true);
  const meshes = batch(data.featured.length * 40 * 3, false);
  let active = [];
  function tri(a,b,c,ink) {
    colour.set(ink);
    meshes.emit(a);
    meshes.emit(b);
    meshes.emit(c);
  }
  return {
    plot(model,jd) {
      calculate(model,jd);
      active = model.featured.filter(item => item.strength > 0);
      for (const item of model.recent) if (item.strength > 0) {
        colour.set(item.tint);
        lines.emit(item.position, model.opacity * item.strength * .75);
        lines.emit(item.ion, 0);
      }
      lines.flush();
    },
    view(camera) {
      for (const rec of active) {
        ribbon(rec,tri);
        fan(rec,camera.position,tri);
      }
      meshes.flush();
    },
    dispose() { lines.dispose(); meshes.dispose(); },
  };
}

export function flatTails(ctx, model, jd, project) {
  calculate(model, jd);
  const light = {x:0,y:1e5,z:0};
  function tri(a,b,c,colour) {
    const p = project(a), q = project(b), r = project(c);
    // Canvas has no per-vertex colour. Project the plane of the three
    // opacity samples onto a linear gradient to avoid visible facet seams.
    const dx = q.x - p.x, dy = q.y - p.y, ex = r.x - p.x, ey = r.y - p.y;
    const det = dx * ey - dy * ex;
    if (Math.abs(det) < .01) return;
    const da = b.alpha - a.alpha, db = c.alpha - a.alpha;
    const gx = (da * ey - db * dy) / det, gy = (db * dx - da * ex) / det;
    const norm = gx * gx + gy * gy;
    if (norm > 1e-12 && Math.abs(det) > 1) {
      const x = p.x - a.alpha * gx / norm, y = p.y - a.alpha * gy / norm;
      const gradient = ctx.createLinearGradient(x,y,x + gx / norm,y + gy / norm);
      gradient.addColorStop(0,colour + '00');
      gradient.addColorStop(1,colour);
      ctx.fillStyle = gradient;
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = colour;
      ctx.globalAlpha = (a.alpha + b.alpha + c.alpha) / 3;
    }
    ctx.beginPath();
    ctx.moveTo(p.x,p.y);
    ctx.lineTo(q.x,q.y);
    ctx.lineTo(r.x,r.y);
    ctx.fill();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const item of model.recent) if (item.strength > 0) {
    const head = project(item.position), tip = project(item.ion);
    ctx.strokeStyle = item.tint;
    ctx.globalAlpha = model.opacity * item.strength * .68;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(head.x,head.y);
    ctx.lineTo(tip.x,tip.y);
    ctx.stroke();
  }
  for (const item of model.featured) if (item.strength > 0) {
    ribbon(item,tri);
    fan(item,light,tri);
  }
  ctx.restore();
}
