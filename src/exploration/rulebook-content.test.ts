import { describe, expect, it } from 'vitest';
import { RULEBOOK_CHAPTERS } from '../rulebook/content';

describe('in-game illustrated field guide', () => {
  it('covers both flight modes, observation equipment, classrooms, journal and missions', () => {
    const ids = RULEBOOK_CHAPTERS.map(chapter => chapter.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining([
      'start','flight','sun-earth','rings-comet','icy-moons','optical-tools',
      'field-tools','mars-io','sun-rotation-lesson','jupiter-lesson','titan-lesson','journal','missions',
    ]));
    const sections = RULEBOOK_CHAPTERS.flatMap(chapter => chapter.sections);
    expect(sections.length).toBeGreaterThanOrEqual(30);
    expect(sections.every(section => section.title.trim() && section.paragraphs.length && section.illustrations.length)).toBe(true);
  });
  it('uses described local illustrations for deployment', () => {
    const figures = RULEBOOK_CHAPTERS.flatMap(chapter => chapter.sections.flatMap(section => section.illustrations));
    const sources = new Set(figures.map(figure => figure.src));
    expect(sources.size).toBeGreaterThanOrEqual(31);
    expect([...sources].filter(source => source.startsWith('/rulebook/')).length).toBeGreaterThanOrEqual(30);
    for (const figure of figures) {
      expect(figure.alt.trim(), figure.src).not.toBe('');
      expect(figure.caption.trim(), figure.src).not.toBe('');
      expect(figure.src).toMatch(/^\/(rulebook|exploration)\//);
    }
  });
});
