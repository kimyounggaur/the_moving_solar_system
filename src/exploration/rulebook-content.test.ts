import { describe, expect, it } from 'vitest';

import { RULEBOOK_CHAPTERS } from '../rulebook/content';
import { MISSIONS } from './missions';
import { SOURCES, HABITABLE_ZONE_SOURCE_IDS } from './catalog';
import { SKY_SOURCE_DATE } from '../real-orbits/source-date';

describe('in-game illustrated field guide', () => {
  it('covers both flight modes, observation equipment, classrooms, journal and missions', () => {
    const ids = RULEBOOK_CHAPTERS.map(chapter => chapter.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining([
      'start','flight','sun-earth','rings-comet','real-sky','habitable-zone','icy-moons','optical-tools',
      'field-tools','mars-io','jupiter-lesson','titan-lesson','journal','missions',
      'moon-phases','moon-landing','probe-landing','mars-seasons','kuiper-navigation','phobos-exploration','deimos-exploration','asteroid-belt','jupiter-system',
    ]));
    const sections = RULEBOOK_CHAPTERS.flatMap(chapter => chapter.sections);
    expect(sections.length).toBeGreaterThanOrEqual(30);
    expect(sections.every(section => section.title.trim() && section.paragraphs.length && section.illustrations.length)).toBe(true);
  });
  it('covers the current exploration mission list and illustrates each recently added chapter', () => {
    expect(MISSIONS.map(mission => mission.id)).toEqual(expect.arrayContaining([
      'seasonal-constellations', 'eclipse-comparison', 'galilean-positions',
      'arrokoth-shape', 'moon-phases', 'mars-seasons',
      'belt-crossing','kirkwood-gap','vesta-meteorite','jupiter-trojans','dimorphos-deflection',
      'laplace-resonance','light-travel-time','jupiter-cloud-day','jupiter-oblate','jupiter-ring-glow','comet-measure-first',
      'landing-fuel','landing-atmosphere','landing-dock','landing-entry',
    ]));
    expect(MISSIONS).toHaveLength(36);
    expect(new Set(MISSIONS.map(m => m.id)).size).toBe(36);
    expect(RULEBOOK_CHAPTERS.find(chapter => chapter.id === 'missions')?.title).toBe('서른여섯 관측 미션 완성하기');
    for (const id of ['real-sky', 'moon-phases', 'moon-landing', 'probe-landing', 'surface-expeditions', 'mars-seasons', 'kuiper-navigation', 'phobos-exploration', 'deimos-exploration','asteroid-belt']) {
      const chapter = RULEBOOK_CHAPTERS.find(chapter => chapter.id === id);
      expect(chapter, id).toBeDefined();
      expect(chapter!.sections.length, id).toBeGreaterThanOrEqual(3);
      expect(new Set(chapter!.sections.flatMap(section => section.illustrations.map(figure => figure.src))).size, id)
        .toBeGreaterThanOrEqual(3);
    }
  });
  it('explains probe landing methods and fair comparisons, separating direct Moon and gas-giant descent',()=>{
    const chapter=RULEBOOK_CHAPTERS.find(chapter=>chapter.id==='probe-landing')!;
    expect(chapter.sections).toHaveLength(6);
    const copy=chapter.sections.flatMap(section=>[...section.paragraphs,...(section.steps??[]),section.tip??'']).join(' ');
    for(const term of ['역추진','대기 제동','접안','대기 강하','열 방패','초속 900 m','40 m','1 bar','단단한 땅','19개 천체','3D 없이 보기','견주기 미션','17개 천체','탐사선 착륙 계획','탐사정 착륙 계획'])expect(copy).toContain(term);
    for(const mission of MISSIONS.slice(32))expect(copy).toContain(mission.title);
    expect(chapter.sections.flatMap(section=>section.sourceIds??[])).toEqual(['mars-2020-edl','titan-huygens-descent','galileo-probe-entry']);
    for(const name of ['probe-landing-rehearsal','probe-landing-record'])expect(chapter.sections.flatMap(s=>s.illustrations).some(i=>i.src===`/rulebook/${name}.webp`)).toBe(true);
  });
  it('distinguishes measured orbital data, calculated locations and illustrated tails', () => {
    const explanation = RULEBOOK_CHAPTERS.find(row => row.id === 'real-sky')!.sections
      .flatMap(row => row.paragraphs).join(' ');
    for (const term of ['공개 관측 자료','물리식 계산','교육용 모형','MAPS','365일','관측 미션']) expect(explanation).toContain(term);
    for (const key of ['real-sky-sbdb','real-sky-horizons']) {
      expect(SOURCES[key]).toMatchObject({ kind: 'public_observation', observedAt: SKY_SOURCE_DATE });
      expect(new URL(SOURCES[key].url).hostname).toBe('ssd.jpl.nasa.gov');
    }
  });
  it('describes five asteroid belt views with their own illustration',()=>{
    const chapter=RULEBOOK_CHAPTERS.find(chapter=>chapter.id==='asteroid-belt')!;
    expect(chapter.sections).toHaveLength(5);
    expect(chapter.sections.map(section=>section.illustrations[0].src)).toEqual(['map','gaps','worlds','trojans','deflect'].map(name=>'/rulebook/asteroid-belt-'+name+'.webp'));
  });
  it('describes the five Jovian views with their own captured illustrations',()=>{
    const chapter=RULEBOOK_CHAPTERS.find(chapter=>chapter.id==='jupiter-system')!;
    expect(chapter.sections.map(section=>section.title)).toEqual(['세 위성의 박자','빛이 오는 시간','목성의 하루 재기','납작한 목성','숨은 고리 찾기']);
    expect(chapter.sections.map(section=>section.illustrations[0].src)).toEqual(['resonance','light','winds','shape','ring'].map(name=>'/rulebook/jupiter-system-'+name+'.webp'));
    const mission=RULEBOOK_CHAPTERS.find(chapter=>chapter.id==='missions')!.sections.find(section=>section.title==='미션 18~22 · 목성계')!;
    expect(mission.paragraphs).toHaveLength(5);
    expect(mission.paragraphs.map(paragraph=>paragraph[0])).toEqual(['⑱','⑲','⑳','㉑','㉒']);
  });
  it('illustrates the two boundary estimates and connects climate and observational evidence to the Goldilocks chapter', () => {
    const chapter = RULEBOOK_CHAPTERS.find(item=>item.id==='habitable-zone')!;
    expect(chapter.sections.map(section=>section.illustrations[0].src)).toEqual([
      '/rulebook/habitable-zone-overview.webp','/rulebook/habitable-zone-ruler.webp',
    ]);
    const copy = chapter.sections.flatMap(section=>section.paragraphs).join(' ');
    for (const value of ['0.95~1.67 AU','0.75~1.77 AU','330만 km','500만 km','1.38~1.67 AU','2.4%','464','공개 관측 자료','교육용 모형']) {
      expect(copy + ' ' + chapter.sections.map(section=>section.illustrations[0].caption).join(' ')).toContain(value);
    }
    expect(chapter.sections.flatMap(section=>section.sourceIds ?? [])).toEqual([...HABITABLE_ZONE_SOURCE_IDS]);
    expect(SOURCES['habitable-zone-climate'].kind).toBe('education_model');
    expect(SOURCES['habitable-zone-ocean-worlds'].kind).toBe('public_observation');
    for (const id of HABITABLE_ZONE_SOURCE_IDS) {
      expect(SOURCES[id].url).toMatch(/^https:\/\//);
      expect(SOURCES[id].description).toBeTruthy();
    }
  });
  it('documents the fictional comet escort activity and links its five sources',()=>{
    const escort=RULEBOOK_CHAPTERS.find(chapter=>chapter.id==='rings-comet')!.sections.find(section=>section.title==='혜성 곁 임무 · 혜성 길동무')!;
    expect(escort).toBeTruthy();
    expect(escort.sourceIds).toHaveLength(5);
    for(const id of escort.sourceIds!)expect(SOURCES[id].url).toMatch(/^https:\/\//);
    expect(escort.illustrations[0].src).toBe('/rulebook/comet-escort.webp');
    expect(RULEBOOK_CHAPTERS.find(chapter=>chapter.id==='missions')!.sections.some(section=>section.title==='미션 32 · 혜성 길동무')).toBe(true);
  });
  it('uses described local illustrations for deployment', () => {
    const figures = RULEBOOK_CHAPTERS.flatMap(chapter => chapter.sections.flatMap(section => section.illustrations));
    const sources = new Set(figures.map(figure => figure.src));
    expect(sources.size).toBeGreaterThanOrEqual(31);
    expect([...sources].filter(source => source.startsWith('/rulebook/')).length).toBeGreaterThanOrEqual(30);
    for (const figure of figures) {
      expect(figure.alt.trim(), figure.src).not.toBe('');
      expect(figure.caption.trim(), figure.src).not.toBe('');
      expect(figure.src).toMatch(/^\/(rulebook|exploration|remaster)\//);
      if (figure.src.startsWith('/rulebook/')) expect(Object.keys(import.meta.glob('/public/rulebook/**/*.webp')), figure.src).toContain('/public' + figure.src);
      if (figure.src.startsWith('/remaster/')) expect(Object.keys(import.meta.glob('/public/remaster/**/*.{png,webp}')), figure.src).toContain('/public' + figure.src);
    }
  });
});
