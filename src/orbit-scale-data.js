// Pure flight radii shared by data.js and the WebGL-independent date renderer.
// Keep the solar photosphere and Pluto anchors in scene units, as in the model.
export const K = 1 / 8;
export const ORBIT_D = Object.freeze({
  mercury: 24, venus: 32, earth: 42, mars: 54, jupiter: 78, saturn: 104, uranus: 130, neptune: 152,
});
export const MEAN_AU = Object.freeze({
  mercury: .39, venus: .72, earth: 1, mars: 1.52, jupiter: 5.2, saturn: 9.58, uranus: 19.2, neptune: 30.1,
});
export const PLUTO_U = 24;
