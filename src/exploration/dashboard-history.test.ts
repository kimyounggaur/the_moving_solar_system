import { describe, expect, it } from 'vitest';
// @ts-expect-error The Vitest worker has Node's fs; the browser tsconfig excludes Node types.
import { existsSync } from 'node:fs';
import { SURFACE_CARDS } from '../surface/cards';
import { DASHBOARD_BODIES, DASHBOARD_HISTORY_DATE, DASHBOARD_OTHER_PLACES, DASHBOARD_PLACES } from './dashboard-history';
import { DASHBOARD_TASKS, DASHBOARD_CROSS_BODY_ID } from './dashboard-progress';

describe('dashboard destination history and display catalog',()=>{
  it('contains each of the nineteen existing body cards once and four remote locations',()=>{
    expect(new Set(DASHBOARD_BODIES.map(b=>b.id))).toEqual(new Set(SURFACE_CARDS.map(b=>b.bodyId)));
    expect(DASHBOARD_BODIES.filter(b=>b.mode==='atmosphere').map(b=>b.id)).toEqual(['jupiter','saturn','uranus','neptune']);
    expect(DASHBOARD_OTHER_PLACES.map(p=>p.id)).toEqual(['sun','asteroid-belt','comet','arrokoth']);
    expect(new Set(DASHBOARD_PLACES.map(p=>p.id)).size).toBe(23);
    expect(DASHBOARD_OTHER_PLACES.every(p=>p.mode==='remote')).toBe(true);
    for(const task of DASHBOARD_TASKS)expect(task.bodyId===DASHBOARD_CROSS_BODY_ID||DASHBOARD_PLACES.some(p=>p.id===task.bodyId)).toBe(true);
  });
  it('shows separate real history, with a source and either an existing image or marked diagram',()=>{
    expect(DASHBOARD_HISTORY_DATE).toBe('2026-12-22');
    for(const place of DASHBOARD_PLACES){
      expect(place.history.label).toBeTruthy();
      expect(place.history.summary).toBeTruthy();
      expect(place.history.url).toMatch(/^https:\/\//);
      if(place.image)expect(existsSync('public/'+place.image)).toBe(true);
      else expect(place.diagram).toBeTruthy();
    }
    expect(DASHBOARD_BODIES.find(p=>p.id==='moon')?.history.stage).toBe('crewed-landing');
    expect(DASHBOARD_BODIES.find(p=>p.id==='mars')?.history.stage).toBe('rover');
    expect(DASHBOARD_BODIES.find(p=>p.id==='jupiter')?.history.stage).toBe('atmosphere');
  });
});
