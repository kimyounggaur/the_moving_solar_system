import {readFile} from 'node:fs/promises';
import {afterEach, expect, it, vi} from 'vitest';
import {MARS_CARD, MOON_CARD, SURFACE_CARDS} from '../surface/cards';
import {loadTerrain} from '../surface/core/terrain/source';
import {createSimulation} from '../surface/core/vehicles/simulation';

afterEach(()=>vi.unstubAllGlobals());

it.each([MOON_CARD,MARS_CARD])('drives across the measured $name map without a grid-line launch',async card=>{
  const site=card.sites.at(-1);
  vi.stubGlobal('fetch',async url=>{
    const path=new URL(url,'http://localhost/').pathname;
    if(!path.startsWith('/surface/terrain/'))throw Error('Unexpected network request');
    return new Response(await readFile('public'+path));
  });
  const terrain=await loadTerrain(card,site);
  expect(terrain.provenance.kind).toBe('mixed');
  expect(terrain.provenance.cellM).toBe(site.terrain.cellM);
  expect(terrain.height(0,0)).toBeCloseTo(0,6);
  expect(terrain.hazard(0,0)).toBeNull();
  const rover=createSimulation(card,site,terrain,'wheeled');
  const events=[];
  for(let i=0;i<40;i++)events.push(...rover.advance(1,1,{throttle:1}).events);
  expect(events).toEqual([]);
  expect(rover.state.pose.z).toBeCloseTo(-46.8,5);
});

const regional = SURFACE_CARDS.filter(c => c.sites[0].terrain.detail==='regional');
it.each(regional)('uses native regional relief and an explicitly hypothetical site for $name',async card=>{
  const site=card.sites[0];
  vi.stubGlobal('fetch',async url=>new Response(await readFile('public'+new URL(url,'http://localhost/').pathname)));
  const terrain=await loadTerrain(card,site);
  expect(site.assumed).toBe(true);
  expect(terrain.provenance.kind).toBe('mixed');
  expect(terrain.provenance.label).toMatch(/실제 고도.*모형/);
  expect(terrain.height(0,0)).toBeCloseTo(0,5);
  expect(terrain.hazard(0,0)).toBeNull();
  expect(terrain.slope(0,0)).toBeLessThan(18);
  expect(card.sourceIds).toContain(terrain.provenance.sourceIds[0]);
  if(card.families[0]==='wheeled'){
    const rover=createSimulation(card,site,terrain,'wheeled');
    for(let i=0;i<40;i++)expect(rover.advance(1,1,{throttle:1}).events).toEqual([]);
  }
});
