import { describe, expect, it } from 'vitest';
import { BODIES, BODY_BY_ID } from './catalog';
import { recommendedActivity } from './activity-routing';
import { supportsSite } from './instruments';

describe('representative observation entry', () => {
  it('covers each supported body with unique and available catalog coordinates', () => {
    const ids=new Set<string>();
    for(const body of BODIES) {
      const activity=recommendedActivity(body.id);
      expect(activity,body.id).not.toBeNull();
      expect(activity!.bodyId).toBe(body.id);
      expect(body.instruments).toContain(activity!.instrument);
      const feature=BODY_BY_ID[body.id].features.find(site=>site.id===activity!.featureId);
      expect(feature).toBeDefined();
      expect(activity!.lesson||supportsSite(activity!.instrument,body.id,feature)).toBeTruthy();
      expect(ids.has(activity!.id)).toBe(false);
      ids.add(activity!.id);
    }
    expect(ids.size).toBe(14);
  });
  it('only recommends classroom entry for the seven supported lesson targets', () => {
    const lessons=BODIES.filter(body=>recommendedActivity(body.id)?.lesson).map(body=>body.id);
    expect(lessons).toEqual(['mercury','venus','earth','mars','jupiter','io','titan']);
  });
  it('keeps native-only bodies in their original viewing mode', () => {
    for(const id of ['pluto','charon','comet','unknown'])expect(recommendedActivity(id)).toBeNull();
  });
});
