import { describe, expect, it } from 'vitest';
import { BODIES, BODY_BY_ID } from './catalog';
import { otherLessons, recommendedActivity } from './activity-routing';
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
    expect(lessons).toEqual(['venus','earth','moon','mars','jupiter','io','titan']);
  });
  it('keeps the Mars sunset recommendation and exposes each additional lesson', () => {
    expect(recommendedActivity('mars')?.lesson).toBe('marsSunset');
    expect(otherLessons('mars')).toEqual([
      {id:'mars-seasons',bodyId:'mars',label:'화성의 계절 보기',instrument:'optical',featureId:'spectral',lesson:'marsSeasons'},
      {id:'mars-moons',bodyId:'mars',label:'포보스는 왜 서쪽에서 뜰까?',instrument:'optical',featureId:'spectral',lesson:'marsMoons'},
      {id:'phobos-transit',bodyId:'mars',label:'태양 앞을 지나는 포보스',instrument:'optical',featureId:'spectral',lesson:'phobosTransit'},
      {id:'deimos-lighting',bodyId:'mars',label:'같은 지형, 다른 빛',instrument:'optical',featureId:'spectral',lesson:'deimosLighting'},
      {id:'deimos-same-sol',bodyId:'mars',label:'한 솔 뒤, 같은 현지 시각',instrument:'optical',featureId:'spectral',lesson:'deimosSameSol'},
    ]);
  });
  it('does not add additional lessons for the other twelve catalog bodies', () => {
    const others=BODIES.filter(body=>body.id!=='mars'&&body.id!=='venus');
    expect(others).toHaveLength(12);expect(otherLessons('venus')[0]).toMatchObject({id:'venus-profile',instrument:'radar'});
    for(const body of others)expect(otherLessons(body.id)).toEqual([]);
    expect(otherLessons('unknown')).toEqual([]);
  });
  it('keeps native-only bodies in their original viewing mode', () => {
    for(const id of ['pluto','charon','comet','phobos','deimos','unknown'])expect(recommendedActivity(id)).toBeNull();
  });
});
