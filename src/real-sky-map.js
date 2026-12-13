// Both renderers work in the same (X, Z, −Y) scene coordinates. Camera changes
// only reproject a cached date. Pixel sizes, colours and distance are illustrative.
import { toScene } from './real-orbits/distance-ruler.js';
import { nearestSet } from './real-orbits/ephemeris.js';
import { orbitPoints, activity } from './real-orbits/comet-look.js';

export const origin = { x: 0, y: 0, z: 0 };
export const planetStyle = {
  mercury: ['#c3ada2', .063], venus: ['#f9d587', .119], earth: ['#6dccff', .125],
  mars: ['#e78965', .075], jupiter: ['#e0bb94', .75], saturn: ['#f1da9b', .625],
  uranus: ['#9ee5ed', .313], neptune: ['#678bfe', .3],
};
export const colour = inbound => inbound ? '#79d5ff' : '#ffb067';
export const code = body => body.id || body.n;

// Padding is measured from each edge, not the page origin.
export function viewport(map, padding) {
  const width = map.clientWidth || innerWidth, height = map.clientHeight || innerHeight;
  const left = padding.left || 0, top = padding.top || 0;
  const right = width - (padding.right || 0), bottom = height - (padding.bottom || 0);
  const w = Math.max(40, right - left), h = Math.max(40, bottom - top);
  return { width, height, w, h, left, top, right, bottom, x: left + w / 2, y: top + h / 2 };
}

function track(record, jd) {
  // Point samples are tied to one osculating orbit. Keep the curve until its
  // element set changes rather than solving hundreds of anomalies on each tick.
  const epoch = nearestSet(record.body, jd)[0];
  if (record.epoch === epoch && record.path) return record.path;
  record.epoch = epoch;
  record.path = orbitPoints(record.body, jd, record.planet ? 128 : 256,
    Math.max(60, Math.min(200, record.body.state.r * 1.03))).map(p => toScene(p));
  return record.path;
}

export function createMapModel() {
  const cache = new Map();
  let date, selected, labels, active;
  const model = { planets: [], featured: [], recent: [], paths: [], visible: new Map() };

  function refresh(frame) {
    const changed = frame.jd !== date;
    if (!changed && selected === frame.selected && labels === frame.labels) return false;
    date = frame.jd;
    selected = frame.selected;
    labels = frame.labels;
    if (changed) {
      model.visible.clear();
      const item = (body, planet = false, recent = false) => {
        const id = code(body);
        let rec = cache.get(id);
        if (!rec) {
          rec = { id, planet, recent, position: {}, screen: {}, path: null, epoch: null };
          cache.set(id, rec);
        }
        rec.body = body;
        toScene(body.state, rec.position);
        rec.tint = planet ? planetStyle[id][0] : colour(body.state.inbound);
        rec.strength = planet ? 0 : activity(body.state.r);
        rec.size = recent ? 6 : 13 * (1 + 1.3 * rec.strength);
        model.visible.set(id, rec);
        return rec;
      };
      model.planets = frame.planets.map(body => item(body, true));
      model.featured = frame.featured.map(body => item(body));
      model.recent = frame.recent.map(body => item(body, false, true));
      model.opacity = frame.opacity;
    }
    active = model.visible.get(selected);
    model.active = active;
    model.labels = labels;
    model.paths = [...model.planets];
    for (const rec of model.featured) {
      if (rec === active || rec.body.head || labels === 'all') model.paths.push(rec);
    }
    if (active?.recent) model.paths.push(active);
    for (const rec of model.paths) track(rec, date);
    return true;
  }
  function route(id) {
    const record = model.visible.get(id);
    return record ? [...track(record, date), record.position] : [];
  }
  function orbitBounds(id, project) {
    const path = route(id);
    if (!path.length) return null;
    const bounds = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    const p = {};
    for (const point of path) {
      project(point, p);
      bounds.left = Math.min(bounds.left, p.x);
      bounds.right = Math.max(bounds.right, p.x);
      bounds.top = Math.min(bounds.top, p.y);
      bounds.bottom = Math.max(bounds.bottom, p.y);
    }
    return bounds;
  }
  return Object.assign(model, { refresh, route, orbitBounds });
}

// The selection priority and radii are identical on the sphere and on the map.
export function mapOverlay(map, model, onSelect) {
  const pins = new Map();
  const layer = document.createElement('div');
  layer.className = 'rs-labels';
  layer.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;';
  const halo = document.createElement('span');
  halo.style.cssText = 'position:absolute;left:0;top:0;width:32px;height:32px;border:1.5px solid #ffe3a1;border-radius:50%;box-shadow:0 0 6px #ffbe555c;';
  halo.hidden = true;
  layer.append(halo);
  map.append(layer);
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = '600 13px system-ui,sans-serif';
  const events = new AbortController();
  const pointers = new Set();
  let down;
  const watch = (name, callback) => map.addEventListener(name, callback, { signal: events.signal });
  watch('pointerdown', e => {
    pointers.add(e.pointerId);
    down = e.button === 0 && pointers.size === 1 ? { x: e.clientX, y: e.clientY } : null;
  });
  watch('pointermove', e => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down = null;
  });
  watch('pointercancel', e => { down = null; pointers.delete(e.pointerId); });
  watch('pointerup', e => {
    if (!pointers.delete(e.pointerId) || !down) return;
    down = null;
    const rect = map.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    function closest(list, radius) {
      let target = null, best = radius * radius;
      for (const rec of list) {
        const p = rec.screen;
        if (!p.visible) continue;
        const d = (x - p.x) ** 2 + (y - p.y) ** 2;
        if (d < best) { target = rec.id; best = d; }
      }
      return target;
    }
    const hit = closest(model.planets, 11) ?? closest(model.featured, 30) ?? (model.opacity > 0 ? closest(model.recent, 18) : null);
    onSelect(hit);
  });

  function pin(rec) {
    if (pins.has(rec.id)) return pins.get(rec.id);
    const label = document.createElement('button');
    label.type = 'button';
    label.dataset.skyId = rec.id;
    const title = rec.body.ko || rec.body.n || rec.body.name;
    label.textContent = rec.id === '3I' ? '3I/아틀라스' : title.split(' (')[0];
    label.title = title;
    label.style.cssText = 'position:absolute;top:0;left:0;width:max-content;max-width:165px;height:26px;min-height:0;min-width:0;padding:0 7px;display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font:600 13px/24px system-ui,sans-serif;letter-spacing:0;border:1px solid #59738c80;border-radius:6px;background:#09131eed;pointer-events:auto;cursor:pointer;';
    label.onpointerdown = e => e.stopPropagation();
    label.onclick = () => onSelect(rec.id);
    layer.append(label);
    const result = { label, width: Math.min(165, Math.ceil(measure.measureText(label.textContent).width) + 21) };
    pins.set(rec.id, result);
    return result;
  }

  function layout(rect, transform) {
    for (const rec of model.visible.values()) {
      const p = transform(rec.position, rec.screen);
      p.visible = p.visible && p.x >= rect.left && p.x <= rect.right && p.y >= rect.top && p.y <= rect.bottom;
    }
    const selected = model.active;
    const show = selected?.screen.visible;
    halo.hidden = !show;
    if (show) halo.style.transform = 'translate(' + (selected.screen.x - 16) + 'px,' + (selected.screen.y - 16) + 'px)';
    const occupied = [], shown = new Set();
    // Keep names out of the Sun's disc in either projection. Estimate its
    // screen radius from two orthogonal ecliptic directions.
    const sun = transform(origin, {});
    const x = transform({x:1.5, y:0, z:0}, {});
    const z = transform({x:0, y:0, z:1.5}, {});
    const radius = Math.min(60, 3 + Math.max(Math.hypot(x.x-sun.x,x.y-sun.y), Math.hypot(z.x-sun.x,z.y-sun.y)));
    function add(rec) {
      const {x, y, visible} = rec.screen;
      if (!visible || shown.has(rec.id) || model.labels === 'none') return;
      const { label, width } = pin(rec);
      const gap = rec === selected ? 20 : 9;
      const candidates = [[x + gap, y - 13], [x - width - gap, y - 13], [x - width / 2, y - gap - 26],
        [x - width / 2, y + gap], [x + gap, y + 5], [x - width - gap, y - 30]];
      let choice;
      for (const [l, t] of candidates) {
        const r = l + width, b = t + 26;
        if (l < rect.left || r > rect.right || t < rect.top || b > rect.bottom) continue;
        if (occupied.some(o => l < o.r && r > o.l && t < o.b && b > o.t)) continue;
        const covers = (point, margin) => point.visible && point.x >= l-margin && point.x <= r+margin &&
          point.y >= t-margin && point.y <= b+margin;
        const score = (covers(sun, radius) ? 10 : 0) +
          (model.planets.some(p => covers(p.screen,5)) ? 2 : 0) +
          (model.featured.some(p => p !== rec && covers(p.screen,5)) ? 1 : 0);
        if (!choice || choice.score > score) choice = {l,t,r,b,score};
        if (score === 0) break;
      }
      if (choice) {
        const {l,t,r,b} = choice;
        occupied.push({l:l - 3, r:r + 3, t:t - 3, b:b + 3});
        label.style.transform = 'translate(' + Math.round(l) + 'px,' + Math.round(t) + 'px)';
        label.style.color = rec === selected ? '#ffe6ac' : rec.tint;
        label.style.display = 'block';
        shown.add(rec.id);
      }
    }
    if (selected) add(selected);
    for (const rec of model.featured) if (rec.body.head) add(rec);
    if (model.labels === 'all') for (const rec of model.featured) add(rec);
    for (const [id, {label}] of pins) if (!shown.has(id)) label.style.display = 'none';
  }
  return {
    layout,
    project(id) { const rec = model.visible.get(id); return rec ? { ...rec.screen } : null; },
    dispose() { events.abort(); layer.remove(); pins.clear(); },
  };
}
