// This module and its dependencies intentionally do not import Three.js.
// A device that cannot load WebGL or its JS chunk can still observe each date.
import { createMapModel, mapOverlay, viewport, planetStyle, origin } from './real-sky-map.js';
import { flatTails } from './real-sky-tails.js';

function path(ctx, points, project, stroke, opacity, width) {
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const {x, y} = project(points[i]);
    if (!i) ctx.moveTo(x,y);
    else ctx.lineTo(x,y);
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.globalAlpha = opacity;
  ctx.stroke();
}

function ball(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI * 2);
  ctx.fill();
}

function sun(ctx, point, radius) {
  const {x,y} = point;
  const glow = ctx.createRadialGradient(x,y,0,x,y,radius * 2);
  glow.addColorStop(0,'#fffece');
  glow.addColorStop(.35,'#ffe48f');
  glow.addColorStop(.49,'#fca649');
  glow.addColorStop(.51,'#ec973b73');
  glow.addColorStop(.72,'#e8811a1a');
  glow.addColorStop(1,'#e8811a00');
  ball(ctx,x,y,radius * 2,glow);
}

function planet(ctx, item, point, scale) {
  const {x,y} = point, r = Math.max(2.5, planetStyle[item.id][1] * scale);
  const light = ctx.createRadialGradient(x-r*.32,y-r*.3,.05*r,x,y,r);
  light.addColorStop(0,'#f9ffff');
  light.addColorStop(.32,item.tint);
  light.addColorStop(.75,item.tint);
  light.addColorStop(1,'#314661');
  ball(ctx, x, y, r, light);
  if (item.id === 'saturn') {
    ctx.strokeStyle='#f8ddaba3';
    ctx.lineWidth=r*.29;
    ctx.beginPath();
    ctx.ellipse(x,y,r*2,r*1.64,-.45,0,Math.PI*2);
    ctx.stroke();
  }
}

export function createSkyView({root, onSelect}) {
  const map = root.querySelector('.rs-map');
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  canvas.setAttribute('aria-hidden','true');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D unavailable');
  map.prepend(canvas);
  const model = createMapModel();
  const overlay = mapOverlay(map,model,onSelect);
  const target = {x:0, z:0};
  let rect, zoom = 1, mode = 'home', focus = null, frame, dirty = true;
  let seed = 0xC0DE;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stars = Array.from({length:280}, () => [random(), random(), .12 + random() * .48]);
  function transform(point, out = {}) {
    out.x = rect.x + (point.x - target.x) * zoom;
    out.y = rect.y + (point.z - target.z) * zoom;
    out.visible = true;
    return out;
  }
  function draw() {
    if (!rect || !frame || !dirty) return;
    dirty = false;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#040b14';
    ctx.fillRect(0,0,rect.width,rect.height);
    ctx.fillStyle = '#b7dbff';
    for (const [x,y,a] of stars) {
      ctx.globalAlpha = a;
      ctx.fillRect(x * rect.width,y * rect.height,1.1,1.1);
    }
    for (const rec of model.paths) {
      const active = rec === model.active;
      path(ctx, rec.path, transform, active ? '#ffe0a0' : rec.planet ? '#7890a6' : rec.tint,
        active ? .92 : rec.planet ? .46 : model.active ? .095 : rec.body.head ? .28 : .12, active ? 1.6 : 1);
    }
    ctx.globalAlpha = 1;
    sun(ctx, transform(origin), zoom * 1.5);
    for (const rec of model.planets) planet(ctx, rec, transform(rec.position), zoom);
    flatTails(ctx, model, frame.jd, transform);
    ctx.globalAlpha = model.opacity * .8;
    for (const rec of model.recent) {
      const {x,y} = transform(rec.position);
      ball(ctx,x,y,2.5,rec.tint);
    }
    ctx.globalAlpha = 1;
    for (const rec of model.featured) {
      const {x,y} = transform(rec.position), r = rec.size / 2;
      const glow = ctx.createRadialGradient(x,y,0,x,y,r);
      glow.addColorStop(0,'#f5ffff');
      glow.addColorStop(.25,rec.tint);
      glow.addColorStop(.48,rec.tint+'85');
      glow.addColorStop(1,rec.tint+'00');
      ball(ctx,x,y,r,glow);
      ball(ctx,x,y,Math.max(1.65, r * .16),'#f9ffff');
    }
    overlay.layout(rect,transform);
  }

  function center(id, next) {
    focus = id;
    mode = next;
    if (!rect) return;
    const rec = model.visible.get(id);
    if (next === 'full' && rec) {
      const route = model.route(id);
      const xs = route.map(p => p.x), zs = route.map(p => p.z);
      const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...zs), bottom = Math.max(...zs);
      target.x = (left + right) / 2;
      target.z = (top + bottom) / 2;
      zoom = .9 * Math.min(rect.w / Math.max(1,right - left), rect.h / Math.max(1,bottom - top));
    } else if ((next === 'follow' || next === 'close') && rec) {
      target.x = rec.position.x;
      target.z = rec.position.z;
      if (next === 'close') zoom = Math.min(rect.w, rect.h) / 6;
    } else if (next !== 'manual') {
      target.x = target.z = 0;
      zoom = Math.min(rect.w,rect.h) / (next === 'wide' ? 72 : 48);
    }
    dirty = true;
    draw();
  }
  function fit(padding = {}) {
    rect = viewport(map, padding);
    const dpr = Math.min(2,devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    center(focus,mode);
  }
  function update(next) {
    frame = next;
    if (model.refresh(frame)) dirty = true;
    if (!rect) fit();
    const point = model.visible.get(frame.follow)?.position;
    if (point && (point.x !== target.x || point.z !== target.z)) {
      target.x = point.x;
      target.z = point.z;
      dirty = true;
    }
    draw();
  }

  const events = new AbortController();
  const pointers = new Map();
  function listen(type, fn) { map.addEventListener(type, fn, { signal:events.signal, passive:false }); }
  function magnify(x, y, factor) {
    const next = Math.min(1700, Math.max(.2, zoom * factor));
    if (!frame.follow) {
      target.x += (x - rect.x) * (1/zoom - 1/next);
      target.z += (y - rect.y) * (1/zoom - 1/next);
    }
    zoom = next;
    mode = 'manual';
    dirty = true;
  }
  function gesture() {
    const [a,b] = pointers.values();
    if (!b) return { x:a.x, y:a.y, span:0 };
    return { x:(a.x+b.x)/2, y:(a.y+b.y)/2, span:Math.hypot(a.x-b.x,a.y-b.y) };
  }
  function local(e) {
    const box = map.getBoundingClientRect();
    return { x:e.clientX - box.left, y:e.clientY - box.top };
  }
  listen('wheel', e => {
    e.preventDefault();
    if (!frame) return;
    const p = local(e);
    magnify(p.x,p.y, Math.exp(-Math.sign(e.deltaY) * .17));
    draw();
  });
  listen('pointerdown', e => {
    if (!frame) return;
    pointers.set(e.pointerId, local(e));
    map.setPointerCapture(e.pointerId);
  });
  listen('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    const before = gesture();
    pointers.set(e.pointerId, local(e));
    const after = gesture();
    if (!frame.follow) {
      target.x += (before.x-after.x)/zoom;
      target.z += (before.y-after.y)/zoom;
    }
    if (before.span > 0 && after.span > 0) magnify(after.x, after.y, after.span / before.span);
    mode = 'manual';
    dirty = true;
    draw();
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) listen(type,e => pointers.delete(e.pointerId));

  return {
    update, fit, center, position:point => transform(point,{}), project:overlay.project,
    orbitBounds:id => model.orbitBounds(id,transform),
    stats:() => ({mode:'평면',calls:0,triangles:0}),
    dispose() { events.abort(); pointers.clear(); overlay.dispose(); canvas.remove(); },
  };
}
