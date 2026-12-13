import test from 'node:test';
import assert from 'node:assert/strict';
import { loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

test('production enables observation by default and a deployment can opt out', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const key = 'VITE_CELESTIAL_TRAVEL_ENABLED';
  const original = process.env[key];
  try {
    delete process.env[key];
    assert.equal(loadEnv('production', root, 'VITE_')[key], '1');
    process.env[key] = '0';
    assert.equal(loadEnv('production', root, 'VITE_')[key], '0');
  } finally {
    if (original === undefined) delete process.env[key];
    else process.env[key] = original;
  }
});
