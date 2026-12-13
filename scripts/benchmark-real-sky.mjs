// Repeatable date-change workload, excluding DOM, GPU and projection.
// Include even the disintegrated comet so the workload covers all 394 rows.
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { stateAt } from '../src/real-orbits/ephemeris.js';
import { ionEnd, dustTail } from '../src/real-orbits/comet-look.js';
import { toScene } from '../src/real-orbits/distance-ruler.js';

const sky = JSON.parse(readFileSync(new URL('../public/real-orbits/sky.json', import.meta.url)));
const bodies = [...sky.planets, ...sky.featured, ...sky.recent];
const state = {}, point = {};
let checksum = 0;
function calculate(jd) {
  for (const body of bodies) {
    stateAt(body, jd, state);
    checksum += toScene(state, point).x;
    if (state.r >= 3 || sky.planets.includes(body)) continue;
    checksum += toScene(ionEnd(state, body.el ? .3 : .5), point).y;
    if (!body.el) for (const trail of dustTail(body, jd)) {
      for (const grain of trail) checksum += toScene(grain, point).z;
    }
  }
}

for (let i = 0; i < 32; i++) calculate(sky.epochJD - i);
const times = [], cpu = [];
for (let i = -90; i <= 90; i++) {
  const before = process.cpuUsage();
  const start = performance.now();
  calculate(sky.epochJD + i);
  times.push(performance.now() - start);
  const used = process.cpuUsage(before);
  cpu.push((used.user + used.system) / 1000);
}
if (!Number.isFinite(checksum)) throw Error('Non-finite position');
function summary(values) {
  values.sort((a, b) => a - b);
  const quantile = f => Number(values[Math.floor(values.length * f)].toFixed(3));
  return { medianMs: quantile(.5), p95Ms: quantile(.95), above3ms: values.filter(n => n > 3).length };
}
console.log({ bodies: bodies.length, days: times.length, elapsed: summary(times), processCPU: summary(cpu) });
