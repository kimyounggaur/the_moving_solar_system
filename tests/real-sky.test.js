import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dateJD, isVisible, recentOpacity } from '../src/real-orbits/calendar.js';
import { stateAt } from '../src/real-orbits/ephemeris.js';
import { createMapModel, viewport } from '../src/real-sky-map.js';
import { diagnostics } from '../src/real-sky-ui.js';

const catalog = JSON.parse(readFileSync(new URL('../public/real-orbits/sky.json', import.meta.url)));
function frame(jd = catalog.epochJD, selected = null, labels = 'head') {
  const opacity = recentOpacity(jd, catalog.epochJD);
  const at = body => ({ ...body, state: stateAt(body, jd) });
  return {
    jd, labels, opacity, selected, planets: catalog.planets.map(at),
    featured: catalog.featured.filter(row => isVisible(row, jd)).map(at),
    recent: opacity ? catalog.recent.map(at) : [],
  };
}

test('both renderers get 8 planets, six primary tracks and one shared, cached sample per day', () => {
  const map = createMapModel(), initial = frame();
  assert.ok(map.refresh(initial));
  assert.equal(map.visible.size, 8 + 30 + 363);
  assert.equal(map.paths.length, 8 + 6);
  const track = map.visible.get('1P').path;
  assert.equal(map.refresh(initial), false);
  assert.equal(map.refresh({ ...initial, selected: '9P' }), true);
  assert.equal(map.active.id, '9P');
  assert.equal(map.paths.length, 8 + 7);
  assert.equal(map.visible.get('1P').path, track);
  map.refresh({ ...initial, labels: 'all' });
  assert.equal(map.paths.length, 8 + 30);
  assert.ok(map.paths.every(item => item.path.length > 1 && item.path.every(p =>
    [p.x, p.y, p.z].every(Number.isFinite))));
});

test('faded recent selection leaves the map and cannot be picked beyond the one-year window', () => {
  const map = createMapModel();
  const recent = catalog.recent[0], id = recent.id || recent.n;
  for (const sign of [-1, 1]) {
    map.refresh(frame(catalog.epochJD + sign * 330, id));
    assert.equal(map.active.recent, true);
    assert.ok(map.opacity > 0 && map.opacity < 1);
    assert.ok(map.paths.includes(map.active));
    map.refresh(frame(catalog.epochJD + sign * 365, id));
    assert.equal(map.active, undefined);
    assert.equal(map.opacity, 0);
    assert.equal(map.recent.length, 0);
    assert.deepEqual(map.route(id), []);
  }
});

test('G3 has a track in January 2025 and no ghost hit box at the catalogue date', () => {
  const map = createMapModel();
  const id = 'C/2024 G3';
  map.refresh(frame(dateJD('2025-01-12'), id));
  const bounds = map.orbitBounds(id, (p, out) => { out.x = p.x; out.y = p.z; });
  assert.ok(bounds.left < bounds.right && bounds.top < bounds.bottom);
  map.refresh(frame(catalog.epochJD, id));
  assert.equal(map.orbitBounds(id), null);
  assert.ok(!map.visible.has(id));
});

test('viewport center accounts for the phone date strip and desktop information card', () => {
  const box = viewport({ clientWidth: 390, clientHeight: 844 }, { top: 124, bottom: 300 });
  assert.deepEqual([box.x, box.y, box.h], [195, 334, 420]);
  const wide = viewport({ clientWidth: 1440, clientHeight: 800 }, { right: 360 });
  assert.deepEqual([wide.x, wide.y], [540, 400]);
});

test('on-screen checks compute residuals from JPL reference positions in both views', () => {
  for (const mode of ['3D', '평면']) {
    const lines = diagnostics(catalog, { mode, calls: 27, triangles: 4096 }, 1.25);
    assert.equal(lines.length, 7);
    for (const line of lines.slice(0, 3)) assert.match(line, /[1-9]\d*개 위치 · 최대 차이 [\d.e+-]+ AU/);
    assert.match(lines[4], /대표 31개 · 최근 363개/);
    assert.ok(lines[6].includes(mode === '평면' ? '평면 지도' : '4096개'));
  }
});
