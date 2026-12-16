import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SURFACE_CARDS } from '../../src/surface/cards/index.ts';
import { validateCards } from '../../src/surface/cards/validate.ts';
import { decodeDem } from '../../src/surface/core/terrain/dem.ts';
import { SOURCES } from '../../src/exploration/catalog.ts';

// Runs under Vite's config bundler, before the client build emits any assets.
export function validateSurfaceData() {
  const directory = resolve('public/surface/terrain');
  const json = path => JSON.parse(readFileSync(resolve(directory, path), 'utf8'));
  const references = json('references.json');
  validateCards(SURFACE_CARDS, SOURCES, site => {
    const { patch, cellM, datum, sha256 } = site.terrain;
    const metadata = json(patch + '.json');
    const reference = references[patch];
    const bytes = readFileSync(resolve(directory, patch + '.bin'));
    if (createHash('sha256').update(bytes).digest('hex') !== sha256 ||
      metadata.source.sha256 !== sha256 || reference?.sha256 !== sha256 ||
      reference.url !== metadata.source.url || reference.id !== metadata.source.id ||
      !Object.hasOwn(SOURCES, reference.id) || metadata.datum !== datum ||
      metadata.site.latDeg !== site.latDeg || metadata.site.lonDeg !== site.lonDeg ||
      metadata.cellM !== cellM || metadata.cols*cellM !== 240 || metadata.rows*cellM !== 200 ||
      metadata.origin.x !== -120 || metadata.origin.z !== -100) {
      throw Error('고도 자료와 출처의 위치·해상도·SHA-256을 확인하세요. ' + patch);
    }
    const dem = decodeDem(metadata, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    if (dem.height(0,0) !== 0) throw Error('착륙지 고도 기준점이 어긋났습니다. ' + patch);
  });
}
