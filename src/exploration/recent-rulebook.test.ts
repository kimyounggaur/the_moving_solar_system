import { describe, expect, it } from 'vitest';
import { RULEBOOK_CHAPTERS } from '../rulebook/content';
import { RULEBOOK_SEARCH_FEATURES } from '../rulebook/search-catalog';
import { searchRulebook } from '../rulebook/search';

const intro = '달에서 시작하는 인트로';
const rover = '퍼서비어런스 화성 탐사 로버 전시';
const instruments = '퍼서비어런스의 과학 장비와 교육용 모션';
const nasaEnabled = import.meta.env.VITE_NASA_REMASTER_ENABLED !== '0';
const destination = (query: string, chapterId: string, sectionTitle: string) =>
  searchRulebook(query).find(result => result.chapterId === chapterId && result.sectionTitle === sectionTitle);

describe('recently added guide topics', () => {
  it.each(['인트로','해돋이','지구돋이','재방문','reduced motion'])(
    'finds intro guidance for %s', query => expect(destination(query,'start',intro)).toBeDefined(),
  );
  it.each(['퍼서비어런스','Perseverance','Mars 2020','로버'])(
    'matches a real rover section for %s only when NASA exhibition is enabled', query => {
      const found = searchRulebook(query).filter(result => result.chapterId === 'nasa-observation');
      if (nasaEnabled) expect(found.some(result => [rover,instruments].includes(result.sectionTitle))).toBe(true);
      else expect(found).toEqual([]);
    },
  );
  it.each(['Mastcam-Z','SuperCam','PIXL','SHERLOC','WATSON','MEDA','RIMFAX','MOXIE',
    '바퀴 주행','마스트','로봇 팔','현가장치'])(
    'matches the correct equipment and motion section for %s', query => {
      const found = destination(query,'nasa-observation',instruments);
      if (nasaEnabled) expect(found).toBeDefined();
      else expect(found).toBeUndefined();
    },
  );
  it('keeps the NASA feature flag and its section-linked index in sync', () => {
    const chapter = RULEBOOK_CHAPTERS.find(item => item.id === 'nasa-observation');
    const indexed = RULEBOOK_SEARCH_FEATURES.filter(item => item.chapterId === 'nasa-observation');
    if (nasaEnabled) {
      expect(chapter).toBeDefined();
      for (const title of [rover,instruments]) {
        const section=chapter!.sections.find(item=>item.title===title);
        expect(section).toBeDefined();
        expect(section!.illustrations.length).toBeGreaterThan(0);
        expect(indexed.some(item=>item.sectionTitle===title)).toBe(true);
      }
    } else { expect(chapter).toBeUndefined(); expect(indexed).toEqual([]); }
  });
  it.each([['워프','kuiper-navigation'],['Phobos','phobos-exploration'],['Deimos','deimos-exploration'],
    ['소행성대','asteroid-belt'],['DART','asteroid-belt'],['분광기','optical-tools']])(
    'preserves existing indexed lookup %s', (query,chapter) => {
      expect(searchRulebook(query).some(result=>result.chapterId===chapter)).toBe(true);
    },
  );
});
