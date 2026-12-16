// Real IndexedDB audit of the integrated Jupiter and Mars storage contracts.
// Serve the repository with Vite dev, not preview (imports source modules).
// npm run dev -- --host 127.0.0.1 --port 4210 --strictPort
// QA_URL=http://127.0.0.1:4210 PLAYWRIGHT_MODULE=/path/to/playwright-core \
// CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/jupiter-system-storage-qa.mjs
import assert from 'node:assert/strict';
import regions from '../src/surface/cards/regional.json' with { type: 'json' };
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const url = new URL(process.env.QA_URL || 'http://127.0.0.1:4210');
if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
  throw new Error('QA_URL must be a local Vite dev origin.');
}
const origin = url.origin;
const output = process.env.QA_OUTPUT_DIR || 'docs/qa/jupiter-system/storage';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const report = { date: new Date().toISOString(), browser: browser.version(), origin, passed: false };
const page = await browser.newPage();
try {
  await page.route(origin + '/jovian-storage-audit', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><title>IndexedDB QA</title>',
  }));
  await page.goto(origin + '/jovian-storage-audit');
  const result = await page.evaluate(async () => {
    const journal = await import('/src/exploration/journal.ts');
    const model = await import('/src/exploration/jupiterSystem.ts');
    const { validateMission } = await import('/src/exploration/missions.ts');
    const { SOURCES, DEFAULT_SETTINGS } = await import('/src/exploration/catalog.ts');
    const { buildMoonPhasesMeasurement, measureMoonPhases } = await import('/src/exploration/moonPhases.ts');
    const { makeSurfaceObservation } = await import('/src/exploration/mars-surface/storage.ts');
    const { createRadar } = await import('/src/exploration/mars-surface/instruments.ts');
    const first = model.jovianObservation(model.buildJovianLight(0), 'jovian-near', '2026-12-09T00:00:00Z');
    const second = model.jovianObservation(model.buildJovianLight(150), 'jovian-far', '2026-12-09T01:00:00Z');

    // The fresh browser context simulates a user's v2-era record. Mark its
    // source snapshot deliberately so a mistaken rewrite can be detected.
    const measurement = measureMoonPhases(buildMoonPhasesMeasurement(7.4));
    const old = {
      ...first, id: 'existing-v2-record', bodyId: 'moon', featureId: 'day',
      world: { ...first.world, bodyId: 'moon', featureId: 'day' },
      measurement, evidenceIds: measurement.sourceIds, schemaVersion: 2,
      sourceCatalogVersion: '2026-12-08.v6',
      sourcesAtCapture: [{ ...SOURCES[measurement.sourceIds[0]], description: 'old snapshot' }],
    };
    await new Promise((resolve, reject) => {
      const open = indexedDB.open('solar-exploration', 2);
      open.onerror = () => reject(open.error);
      open.onupgradeneeded = () => {
        for (const name of ['observations', 'conclusions']) open.result.createObjectStore(name, { keyPath: 'id' });
        open.transaction.objectStore('observations').put(old);
      };
      open.onsuccess = () => { open.result.close(); resolve(); };
    });
    const surfaceContext = {
      runId: 'mars-catalog-audit', mapId: 'jezero-classroom', mapVersion: 1,
      poseM: [32, 0, 60], headingDeg: 90, origin: 'simulation',
    };
    const surface = makeSurfaceObservation({
      id: 'mars-catalog-audit', result: createRadar(surfaceContext),
      world: { ...first.world, bodyId: 'mars', featureId: null, region: 'surface' },
      settings: DEFAULT_SETTINGS,
    });
    const newVersion = journal.observationAtCapture(first).sourceCatalogVersion;
    const marsVersion = journal.observationAtCapture(surface).sourceCatalogVersion;
    const migratedOld = (await journal.listObservations()).find(record => record.id === old.id);
    const oldPreserved = JSON.stringify(migratedOld) === JSON.stringify(old);
    const oldNoteSaved = (await journal.updateObservationNote(old.id, 'old note')).persistent;
    const updatedOld = (await journal.listObservations()).find(record => record.id === old.id);

    const row = {
      id: 'light-travel-time', answer: 1, explanation: '거리 증가에 따른 시간 지연',
      recordIds: [first.id, second.id], completed: true, updatedAt: '2026-12-09T02:00:00Z',
    };
    const missionValid = validateMission(row.id, [first, second], row.answer).ok;
    const firstSaved = (await journal.saveObservation(first)).persistent;
    const originalOpen = Object.getOwnPropertyDescriptor(IDBFactory.prototype, 'open');
    let secondSaved, pendingRecord, pendingConclusion;
    // Simulate storage loss during recording. Restore immediately, even if
    // the journal implementation throws unexpectedly.
    Object.defineProperty(IDBFactory.prototype, 'open', { configurable: true, value() {
      throw new DOMException('Storage blocked in QA', 'SecurityError');
    } });
    try {
      secondSaved = (await journal.saveObservation(second)).persistent;
      pendingRecord = journal.isSessionObservation(second.id);
      pendingConclusion = (await journal.saveConclusion(row)).persistent;
    } finally {
      Object.defineProperty(IDBFactory.prototype, 'open', originalOpen);
    }
    const blockedDespiteRestore = !(await journal.saveConclusion(row)).persistent;
    const recoveredRecord = (await journal.retryObservation(second.id)).persistent;
    const recoveredConclusion = (await journal.saveConclusion(row)).persistent;

    // Read raw durable values, independent of the in-memory journal cache.
    const durableResult = await new Promise((resolve, reject) => {
      const request = indexedDB.open('solar-exploration', 3);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        const tx = database.transaction(['observations', 'conclusions'], 'readonly');
        const saved = tx.objectStore('observations').get(second.id);
        const conclusion = tx.objectStore('conclusions').get(row.id);
        tx.oncomplete = () => {
          resolve({
            stores: Array.from(database.objectStoreNames), version: database.version,
            observation: saved.result, conclusion: conclusion.result,
          });
          database.close();
        };
        tx.onerror = () => { database.close(); reject(tx.error); };
      };
    });
    return {
      count: Object.keys(SOURCES).length,
      surfaceSources: ['mars-surface-instruments','surface-apollo11-lroc','surface-jezero-hirise'].every(id=>!!SOURCES[id]),
      oldPreserved, oldNoteSaved,
      storedOldVersion: updatedOld.sourceCatalogVersion,
      oldSnapshotPreserved: updatedOld.sourcesAtCapture[0].description === 'old snapshot',
      newVersion, marsVersion, missionValid, firstSaved, secondSaved, pendingRecord,
      pendingConclusion, blockedDespiteRestore, recoveredRecord, recoveredConclusion,
      pendingCleared: !journal.isSessionObservation(second.id) && !journal.isSessionConclusion(row.id),
      durable: {
        stores: durableResult.stores, version: durableResult.version,
        measurement: durableResult.observation.measurement.jupiterSystem,
        catalogVersion: durableResult.observation.sourceCatalogVersion,
        sourceIds: durableResult.observation.sourcesAtCapture.map(card => card.id),
        conclusion: durableResult.conclusion,
      },
    };
  });
  report.result = result;
  assert.equal(result.count, 130 + Object.keys(regions).length);
  assert.ok(result.surfaceSources);
  assert.equal(result.storedOldVersion, '2026-12-08.v6');
  assert.equal(result.newVersion, '2026-12-09.v7');
  assert.equal(result.marsVersion, '2026-12-16.surface-v2');
  for (const key of ['oldPreserved', 'oldNoteSaved', 'oldSnapshotPreserved', 'missionValid', 'firstSaved',
    'pendingRecord', 'blockedDespiteRestore', 'recoveredRecord', 'recoveredConclusion', 'pendingCleared']) {
    assert.equal(result[key], true, key);
  }
  assert.equal(result.secondSaved, false);
  assert.equal(result.pendingConclusion, false);
  assert.equal(result.durable.version, 3);
  assert.deepEqual(result.durable.stores, ['conclusions', 'observations', 'surfaceDrafts', 'surfaceRuns']);
  assert.deepEqual(result.durable.measurement, {
    version: 1, lesson: 'light', modelVersion: 'jovian-moons-v1', day: 150, distanceAU: 5.9571,
    lightSeconds: 2972.6, delaySeconds: 874.9, eclipses: 84,
  });
  assert.equal(result.durable.catalogVersion, '2026-12-09.v7');
  assert.deepEqual(result.durable.sourceIds, ['nssdc-jupiter', 'nssdc-jovian-satellites', 'imcce-jovian-phenomena', 'roemer-light-speed']);
  assert.equal(result.durable.conclusion.completed, true);
  assert.deepEqual(result.durable.conclusion.recordIds, ['jovian-near', 'jovian-far']);
  report.passed = true;
  console.log('PASS · '+result.count+' sources · legacy v2 → v3 · storage failure/retry · durable observation and conclusion');
} catch (error) {
  report.error = String(error.stack || error);
  throw error;
} finally {
  await browser.close();
  await mkdir(output, { recursive: true });
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
}
