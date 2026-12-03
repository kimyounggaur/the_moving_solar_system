// Shared, ship-local port output for the plume renderer and cockpit readout.
// Each value is the normalized firing amount for one physical nozzle.
export const THRUSTER_IDS = Object.freeze([
  'main-left', 'main-right', 'reverse-left', 'reverse-right',
  'lift-left', 'lift-right', 'descent-left', 'descent-right',
]);

export function createThrusterOutput() {
  return Object.fromEntries(THRUSTER_IDS.map(id => [id, 0]));
}

const axis = value => Number.isFinite(value) ? Math.min(1, Math.max(-1, value)) : 0;
const power = value => Math.min(1, Math.max(0, value));

// Reuse the same record throughout the lifetime of the rig. Neither the HUD
// nor the plume renderer needs to observe keyboard/touch events independently.
export function mixThrusterOutput(input, output) {
  const forward = axis(input.forward), turn = axis(input.turn), lift = axis(input.lift);
  output['main-left'] = power(forward + .72 * turn);
  output['main-right'] = power(forward - .72 * turn);
  output['reverse-left'] = output['reverse-right'] = power(-forward);
  output['lift-left'] = output['lift-right'] = power(lift);
  output['descent-left'] = output['descent-right'] = power(-lift);
  return output;
}
