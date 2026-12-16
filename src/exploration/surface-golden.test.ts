import { expect, it } from 'vitest';
import { drivePath, evidenceChecks, radarSection } from '../../tests/surface-golden/replay';
import drive from '../../tests/surface-golden/drive.json';
import radar from '../../tests/surface-golden/radar.json';
import evidence from '../../tests/surface-golden/evidence.json';

it('reproduces every fixed step on the 40 second Jezero drive', async () => {
  const actual = await drivePath();
  expect(actual.steps).toBe(2400);
  expect(actual).toEqual(drive);
});

it('preserves the complete 80 × 64 RIMFAX section through a reversing traverse', () => {
  expect(radarSection()).toEqual(radar);
});

it('keeps saved evidence and mission acceptance rules distinct', () => {
  expect(evidenceChecks()).toEqual(evidence);
});
