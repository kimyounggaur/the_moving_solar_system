import { describe, expect, it } from 'vitest';

import { RULEBOOK_CHAPTERS } from '../rulebook/content';
import { MISSIONS } from './missions';

describe('in-game illustrated field guide', () => {
  it('covers both flight modes, observation equipment, classrooms, journal and missions', () => {
    const ids = RULEBOOK_CHAPTERS.map(chapter => chapter.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining([
      'start','flight','sun-earth','rings-comet','icy-moons','optical-tools',
      'field-tools','mars-io','jupiter-lesson','titan-lesson','journal','missions',
      'moon-phases','mars-seasons','kuiper-navigation','phobos-exploration','deimos-exploration','asteroid-belt',
    ]));
    const sections = RULEBOOK_CHAPTERS.flatMap(chapter => chapter.sections);
    expect(sections.length).toBeGreaterThanOrEqual(30);
    expect(sections.every(section => section.title.trim() && section.paragraphs.length && section.illustrations.length)).toBe(true);
  });
  it('covers the current exploration mission list and illustrates each recently added chapter', () => {
    expect(MISSIONS.map(mission => mission.id)).toEqual(expect.arrayContaining([
      'arrokoth-shape', 'moon-phases', 'mars-seasons',
      'belt-crossing','kirkwood-gap','vesta-meteorite','jupiter-trojans','dimorphos-deflection',
    ]));
    expect(MISSIONS).toHaveLength(17);
    expect(RULEBOOK_CHAPTERS.find(chapter => chapter.id === 'missions')?.title).toBe('열일곱 관측 미션 완성하기');
    for (const id of ['moon-phases', 'mars-seasons', 'kuiper-navigation', 'phobos-exploration', 'deimos-exploration','asteroid-belt']) {
      const chapter = RULEBOOK_CHAPTERS.find(chapter => chapter.id === id);
      expect(chapter, id).toBeDefined();
      expect(chapter!.sections.length, id).toBeGreaterThanOrEqual(3);
      expect(new Set(chapter!.sections.flatMap(section => section.illustrations.map(figure => figure.src))).size, id)
        .toBeGreaterThanOrEqual(3);
    }
  });
  it('describes five asteroid belt views with their own illustration',()=>{
    const chapter=RULEBOOK_CHAPTERS.find(chapter=>chapter.id==='asteroid-belt')!;
    expect(chapter.sections).toHaveLength(5);
    expect(chapter.sections.map(section=>section.illustrations[0].src)).toEqual(['map','gaps','worlds','trojans','deflect'].map(name=>'/rulebook/asteroid-belt-'+name+'.webp'));
  });
  it('uses described local illustrations for deployment', () => {
    const figures = RULEBOOK_CHAPTERS.flatMap(chapter => chapter.sections.flatMap(section => section.illustrations));
    const sources = new Set(figures.map(figure => figure.src));
    expect(sources.size).toBeGreaterThanOrEqual(31);
    expect([...sources].filter(source => source.startsWith('/rulebook/')).length).toBeGreaterThanOrEqual(30);
    for (const figure of figures) {
      expect(figure.alt.trim(), figure.src).not.toBe('');
      expect(figure.caption.trim(), figure.src).not.toBe('');
      expect(figure.src).toMatch(/^\/(rulebook|exploration|remaster|assets\/intro)\//);
      if (figure.src.startsWith('/assets/intro/')) expect(Object.keys(import.meta.glob('/public/assets/intro/*.{jpg,webp,png}')), figure.src).toContain('/public' + figure.src);
      if (figure.src.startsWith('/rulebook/')) expect(Object.keys(import.meta.glob('/public/rulebook/**/*.webp')), figure.src).toContain('/public' + figure.src);
      if (figure.src.startsWith('/remaster/')) expect(Object.keys(import.meta.glob('/public/remaster/**/*.{png,webp}')), figure.src).toContain('/public' + figure.src);
    }
  });
});
