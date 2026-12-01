// Teaching landmarks traced from Cassini PIA08385 against the PIA14937 surface map.
// U runs east from 0°E; Three.js sphere V is 0 at the south pole and 1 at the north.
// The sampled traces and vent centers are approximate. See docs/enceladus-assets.ko.md.
function stripe(id, name, coordinates) {
  const points = coordinates.map(([u, v]) => Object.freeze({ u, v }));
  return Object.freeze({ id, name, points: Object.freeze(points) });
}

export const ENCELADUS_STRIPES = Object.freeze([
  stripe('alexandria', '알렉산드리아', [
    [0.546221, 0.106973],
    [0.561032, 0.101022],
    [0.577440, 0.094280],
    [0.600644, 0.089072],
    [0.624227, 0.085870],
    [0.644224, 0.085196],
    [0.669112, 0.085636],
    [0.695807, 0.090436],
  ]),
  stripe('cairo', '카이로', [
    [0.475051, 0.081729],
    [0.487610, 0.072337],
    [0.512144, 0.064590],
    [0.528648, 0.056534],
    [0.559126, 0.047994],
    [0.604505, 0.041786],
    [0.669529, 0.042128],
    [0.723234, 0.044642],
    [0.765609, 0.054100],
    [0.789282, 0.061655],
    [0.810149, 0.069429],
    [0.827436, 0.076949],
  ]),
  stripe('baghdad', '바그다드', [
    [0.376556, 0.111092],
    [0.364722, 0.094005],
    [0.363403, 0.077720],
    [0.363572, 0.059764],
    [0.366590, 0.039274],
    [0.350018, 0.017575],
    [0.241734, 0.002739],
    [0.921642, 0.019863],
    [0.908039, 0.032699],
    [0.901063, 0.046968],
    [0.899558, 0.063890],
    [0.908535, 0.083352],
    [0.904136, 0.103354],
  ]),
  stripe('damascus', '다마스쿠스', [
    [0.313035, 0.104575],
    [0.301865, 0.092572],
    [0.281224, 0.079469],
    [0.257082, 0.068041],
    [0.213734, 0.055028],
    [0.178194, 0.052602],
    [0.115508, 0.059738],
    [0.077067, 0.071165],
    [0.067653, 0.089989],
    [0.061613, 0.111537],
  ]),
]);

export const ENCELADUS_VENTS = Object.freeze([
  { id: 'baghdad-i', stripe: 'baghdad', u: 0.901063, v: 0.046968 },
  { id: 'damascus-ii', stripe: 'damascus', u: 0.115508, v: 0.059738 },
  { id: 'cairo-v', stripe: 'cairo', u: 0.789282, v: 0.061655 },
  { id: 'baghdad-vi', stripe: 'baghdad', u: 0.350018, v: 0.017575 },
].map(vent => Object.freeze(vent)));
