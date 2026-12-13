import { describe, expect, it } from 'vitest';
import { addPhoto, readLandings, recordDrop, recordLanding } from '../landing/landing-journal';
import { DEFAULT_SETTINGS } from './catalog';
import { measure } from './instruments';
import { listObservations, updateObservationNote } from './journal';
import { missionEvidence } from './missions';

const touchdown = { speed: 0.804, elapsed: 26.2, result: 'soft' as const, usedAuto: true, rescues: 1 };
const photo = 'data:image/jpeg;base64,/9j/2Q==';

describe('lunar landing notebook and the shared observation journal', () => {
  it('keeps a photo, note, raw result and source snapshots on one row when IndexedDB is unavailable', async () => {
    const { id, saved } = await recordLanding(touchdown);
    expect(saved).toBe(false);
    await updateObservationNote(id, '분사 후 천천히 내렸다.');
    await addPhoto(id, photo);
    const rows = (await listObservations()).filter(r => r.id === id);
    expect(rows).toHaveLength(1);
    expect(rows[0].note).toBe('분사 후 천천히 내렸다.');
    expect(rows[0].photo?.type).toBe('image/jpeg');
    expect(rows[0].sourcesAtCapture?.map(card => card.id)).toEqual(rows[0].measurement.sourceIds);
    expect(rows[0].measurement.landing).toMatchObject(touchdown);
    expect((await readLandings()).find(r => r.id === id)).toMatchObject({
      ...touchdown, site: '고요의 바다', saved: false, photo,
    });
    expect(await addPhoto(id, 'https://example.com/remote-photo')).toBe(false);
    expect((await readLandings()).find(r => r.id === id)?.photo).toBe(photo);
  });

  it('accepts the completed lunar drop in the gravity mission but keeps touchdown records separate', async () => {
    const { id } = await recordLanding({ ...touchdown, usedAuto: false, speed: 2.67, result: 'rough' });
    await recordDrop();
    const observations = await listObservations();
    const landing = observations.find(r => r.id === id)!;
    const moon = observations.find(r => r.measurement.experiment)!;
    expect(moon.measurement.experiment).toMatchObject({ height: 2, vacuum: true, initialSpeed: 0 });
    expect(moon.measurement.experiment?.dropTime).toBeCloseTo(1.57, 2);
    const world = { ...moon.world, bodyId: 'earth' };
    const earth = { ...moon, id: 'earth-drop', bodyId: 'earth', world, measurement: measure('gravity', world, DEFAULT_SETTINGS) };
    expect(missionEvidence('gravity', [earth, moon]).ok).toBe(true);
    expect(missionEvidence('gravity', [earth, landing]).ok).toBe(false);
    await addPhoto(moon.id, photo);
    expect((await listObservations()).find(r => r.id === moon.id)?.photo).toBeUndefined();
    expect((await readLandings()).some(r => r.id === moon.id)).toBe(false);
  });
});
