// R0 fixtures exercise the original public interface. Do not use the new
// implementation as a second oracle when replaying the old lesson.
import { createDrive, DRIVE_STEP } from '../../src/exploration/mars-surface/drive';
import {
  addRadarSegment, addRockTarget, createPhoto, createRadar, validSurfaceResult,
  type SurfaceContext,
} from '../../src/exploration/mars-surface/instruments';

const context: SurfaceContext = {
  runId: 'jezero-01', origin: 'simulation', mapId: 'jezero-classroom', mapVersion: 1,
  poseM: [71, 0, 42], headingDeg: 90,
};

export async function drivePath() {
  const drive = createDrive();
  const path: number[][] = [];
  // Segments specify duration (s), throttle, steering and brake.
  const plan = [
    [5, 1, 0, false], [2, 1, -0.45, false], [2, 1, 0.45, false],
    [2, 0, 0, true], [4, -1, 0.3, false], [4, -1, -0.3, false],
    [2, 0, 0, true], [6, 1, 0, false], [3, 0.8, 0.35, false],
    [3, 0.8, -0.35, false], [2, 0, 0, true], [4, -1, 0.1, false], [1, 0, 0, true],
  ] as const;
  for (const [seconds, throttle, steer, brake] of plan) {
    for (let step = 0; step < seconds * 60; step++) {
      const { pose, speed, distance } = drive.step({ throttle, steer, brake });
      path.push([pose.x, pose.y, pose.z, pose.headingDeg, speed, distance]);
    }
  }
  // Compare every 1/60 s sample at full precision. Store time-indexed positions
  // as well, so a failure can be located without a large binary recording.
  const bytes = new TextEncoder().encode(JSON.stringify(path));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return {
    stepSeconds: DRIVE_STEP, steps: path.length,
    sha256: Array.from(digest, x => x.toString(16).padStart(2, '0')).join(''),
    fields: ['eastM', 'upM', 'southM', 'headingDeg', 'speedMs', 'distanceM'],
    eachSecond: path.filter((_, i) => (i + 1) % 60 === 0),
  };
}

const point = (metres: number) => ({ x: 71 + metres, z: 42 });
function traverse() {
  let line = createRadar(context);
  // Reverse over already measured ground before collecting the far half.
  for (const [a, b] of [[0, 10], [10, 4], [4, 20]]) {
    line = addRadarSegment(line, point(a), point(b));
  }
  return line;
}

export function radarSection() {
  const line = traverse();
  return {
    distanceM: line.distanceM, complete: line.complete, track: line.track,
    // The original radar signal is normalized from 8-bit intensities.
    columns: line.columns.map(col => col?.map(n => Math.round(n * 255)) ?? null),
  };
}

export function evidenceChecks() {
  const image = new Blob(['frame'], { type: 'image/png' });
  const raw = createPhoto(context, [960, 540], [0, 0, -1], 56, 'A');
  const annotated = { ...raw, annotation: { start: [.15, .2], end: [.65, .7] } as const };
  const single = addRockTarget(context, null, 'B-light', [52, 1, 45]);
  const pair = addRockTarget(context, single, 'B-dark', [53, 1, 45]);
  const part = addRadarSegment(createRadar(context), point(0), point(8));
  const gap = addRadarSegment(part, point(9), point(20));
  const full = traverse();
  return {
    unmarked: validSurfaceResult(raw, image, true),
    missingImage: validSurfaceResult(annotated, undefined, true),
    marked: validSurfaceResult(annotated, image, true),
    singleRock: validSurfaceResult(single),
    twoRocks: validSurfaceResult(pair, undefined, true),
    duplicateRock: validSurfaceResult({ ...pair, targets: [pair.targets[0], pair.targets[0]] }),
    partialSaved: validSurfaceResult(gap),
    partialAccepted: validSurfaceResult(gap, undefined, true),
    completed: validSurfaceResult(full, undefined, true),
    incorrectDistance: validSurfaceResult({ ...full, distanceM: 19 }),
    corruptColumn: validSurfaceResult({ ...full, columns: [null, ...full.columns.slice(1)] }),
  };
}
