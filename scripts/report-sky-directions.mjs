// Offline reproduction using only the independent reference vectors retained
// in the release. The full catalogue refresh also saves this in validation.json.
import { readFile } from 'node:fs/promises';
import { stateAt, validateSky } from '../src/real-orbits/ephemeris.js';
import { planetaryDirectionSample } from '../src/real-orbits/accuracy.js';

const sky = validateSky(JSON.parse(await readFile(
  new URL('../public/real-orbits/sky.json', import.meta.url),'utf8')));
console.log(JSON.stringify({dataDate:sky.dataDate,
  ...planetaryDirectionSample(sky.planets,stateAt)},null,2));
