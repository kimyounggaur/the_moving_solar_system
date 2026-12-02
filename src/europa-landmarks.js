import { Vector3 } from 'three';

const PIXELS = [
  [3560,475], [3500,478], [3440,469], [3380,471], [3320,471],
  [3260,476], [3200,477], [3140,479], [3080,479], [3020,490],
];
export const EUROPA_LANDMARKS = Object.freeze({
  mapRevision: 'europa-usgs-ivo-v021-20261202',
  route: Object.freeze({
    id: 'mapped-northern-band',
    kind: 'illustrative-camera-route',
    source: 'USGS Galileo/Voyager · I, Voyager v0.2.1',
    uvs: Object.freeze(PIXELS.map(([x, y]) => Object.freeze([((x + .5)/4096 + .5) % 1, 1 - (y + .5)/2048]))),
    hypothesisPointIndex: 4,
  }),
});
export function europaUVNormal(u, v, out = new Vector3()) {
  const phi = 2 * Math.PI * (((u % 1) + 1) % 1);
  const theta = Math.PI * (1 - Math.max(0, Math.min(1, v)));
  const sin = Math.sin(theta);
  return out.set(-Math.cos(phi) * sin, Math.cos(theta), Math.sin(phi) * sin);
}
export function europaExampleNormal(out = new Vector3()) {
  const route = EUROPA_LANDMARKS.route;
  return europaUVNormal(...route.uvs[route.hypothesisPointIndex], out);
}
