import { describe, expect, it } from 'vitest';
import captureRecord from '../../public/rulebook/light-lab/game-scenes.json';
import { JEEZERO_MARKER_HEIGHT_M } from '../rulebook/light-lab/game-height';
import { graphicsEnabled } from '../graphics/config.js';
import { RULEBOOK_CHAPTERS } from '../rulebook/content';
import { searchRulebook } from '../rulebook/search';
import { comparisonBase, contrastAt, initialLab, LAB_IDS, LABS, labSummary, LEVELS, shadowLength, visibleSunFraction } from '../rulebook/light-lab/model';
import { labDiagram } from '../rulebook/light-lab/diagram';

const aliases = [ '대기 산란', '발판', '구름층', '궤적', '지형 질감', '일식' ];
const titles = [ '같은 태양, 다른 하늘', '해의 높이와 그림자', '구름층 통과', '분사와 이동', '지형과 표면 무늬', '태양이 가려질 때' ];
describe('G-10 light lab', () => {
  it('has exactly six independently initialized lessons with the planned controls', () => {
    expect(LABS.map(l=>l.id)).toEqual(LAB_IDS);
    expect(LABS.map(l=>l.title)).toEqual(titles);
    expect(LEVELS.venus).toEqual([70,58,46,30]);
    expect(LEVELS.jupiter).toEqual([1,2,5,10,20]);
    for(const id of LAB_IDS){
      expect(initialLab(id)).not.toBe(initialLab(id));
      const state=initialLab(id), same=JSON.stringify(state);
      const base=comparisonBase(state);
      expect(JSON.stringify(state)).toBe(same);
      expect(base.id).toBe(id);
      if('effect' in base)expect(base.effect).toBe(false);
      if(base.id==='L05')expect(base.mode).toBe('base');
      expect(labDiagram(state)).toContain('viewBox="0 0 640 340"');
      expect(labSummary(state).length).toBeGreaterThan(8);
    }
  });
  it('uses the correct fixed 1 m stick and two-disc overlap calculations', () => {
    expect(shadowLength(15)).toBeCloseTo(3.73,2);
    expect(shadowLength(45)).toBeCloseTo(1.00,2);
    expect(shadowLength(75)).toBeCloseTo(.27,2);
    expect(visibleSunFraction(0)).toBe(0);
    expect(visibleSunFraction(2.4)).toBe(1);
    let previous=0;
    for(let d=0;d<=2.4;d+=.05){
      const next=visibleSunFraction(d);
      expect(next).toBeGreaterThanOrEqual(previous);
      expect(next).toBeLessThanOrEqual(1);
      previous=next;
    }
  });
  it('keeps vacuum and atmosphere comparisons independent from world state', () => {
    expect(contrastAt(150,'moon',true)).toBe(1);
    expect(contrastAt(150,'mars',false)).toBe(1);
    expect(contrastAt(150,'titan',true)).toBeLessThan(contrastAt(150,'mars',true));
    expect(contrastAt(150,'titan',true)).toBeLessThan(contrastAt(10,'titan',true));
    const state = {id:'L05',mode:'detail'} as const;
    expect(comparisonBase(state)).toEqual({id:'L05',mode:'base'});
    expect(state.mode).toBe('detail');
  });
  it('keeps captured terrain versions, fixed markers and heights identical across each comparison', () => {
    const record: Record<string, (typeof captureRecord)[keyof typeof captureRecord]> = captureRecord;
    for (const body of ['moon','mars','titan']) {
      const on=record[`l01-${body}-on.webp`], off=record[`l01-${body}-off.webp`];
      expect(on.markers).toEqual(off.markers);
      expect(on.seed).toBe(off.seed);
      expect(on.terrainVersion).toBe(off.terrainVersion);
    }
    for (const mode of ['height','base','detail']) {
      const captured=record[`l05-mars-${mode}.webp`];
      expect(captured.evidence).toBe('mixed');
      expect(captured.siteId).toBe('jezero-real');
      expect(captured.heightM).toBe(JEEZERO_MARKER_HEIGHT_M);
      expect(captured.markers).toEqual(record['l05-mars-base.webp'].markers);
      expect(captured.triangles).toBe(record['l05-mars-base.webp'].triangles);
    }
  });
  it('respects the rollout switch in both the chapter and search index', () => {
    const chapter=RULEBOOK_CHAPTERS.find(c=>c.id==='light-lab');
    if(!graphicsEnabled('lightLab')){
      expect(chapter).toBeUndefined();
      for(const title of titles)expect(searchRulebook(title).some(r=>r.chapterId==='light-lab')).toBe(false);
      return;
    }
    expect(chapter).toEqual(RULEBOOK_CHAPTERS.at(-1));
    expect(chapter?.sections.map(s=>s.labId)).toEqual(LAB_IDS);
    for(let i=0;i<titles.length;i++){
      for(const query of [titles[i],aliases[i]]){
        expect(searchRulebook(query).some(r=>r.chapterId==='light-lab'&&r.sectionTitle===titles[i]),query).toBe(true);
      }
    }
  });
});
