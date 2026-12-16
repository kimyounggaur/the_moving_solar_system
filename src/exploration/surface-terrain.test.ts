import {afterEach, describe, expect, it, vi} from 'vitest';
import {SURFACE_CARDS, MOON_CARD, MARS_CARD, findSurfaceSite, getSurfaceCard, type SurfaceSite} from '../surface/cards';
import {validateCards} from '../surface/cards/validate';
import {createTerrain, createTestTrack, loadTerrain, sweepHazard} from '../surface/core/terrain/source';
import {decodeDem, type PatchMeta} from '../surface/core/terrain/dem';
import {SOURCES} from './catalog';

describe('destinations and landing sites',()=>{
  it('lists 20 distinct destinations, retaining the Mars classroom and separate measured map',()=>{
    validateCards(SURFACE_CARDS,SOURCES);
    const sites=SURFACE_CARDS.flatMap(c=>c.sites);
    expect(sites).toHaveLength(20);
    expect(new Set(sites.map(s=>s.mapId)).size).toBe(20);
    expect(findSurfaceSite('mars')?.id).toBe('jezero-classroom');
    expect(findSurfaceSite('mars','jezero-real')?.terrain.kind).toBe('dem+detail');
    expect(findSurfaceSite('mars','absent')).toBeUndefined();
    for (const id of ['phobos','deimos','ganymede','callisto','pluto','charon'])expect(getSurfaceCard(id)).toBeDefined();
    for(const c of SURFACE_CARDS)for(const s of c.sites){
      const terrain=createTerrain(c,s);
      expect(terrain.hazard(s.spawn.x,s.spawn.z),c.bodyId).toBeNull();
      expect(terrain.normal(s.spawn.x,s.spawn.z)[1]).toBeGreaterThan(.94);
      expect(terrain.rocks).toEqual(createTerrain(c,s).rocks);
    }
  });
  it('rejects a vacuum rotor, invalid source and bad GM',()=>{
    expect(()=>validateCards([{...MOON_CARD,families:['rotor']}],SOURCES)).toThrow(/공기/);
    expect(()=>validateCards([{...MOON_CARD,sourceIds:['unlisted']}],SOURCES)).toThrow(/출처/);
    expect(()=>validateCards([{...MARS_CARD,gmM3s2:NaN}],SOURCES)).toThrow(/상수/);
  });
  it('calculates the apparent Earth and Mars diameters from the view distance',()=>{
    const earth=MOON_CARD.sites[0].skyFeature!;
    expect(earth.altitudeDeg).toBeCloseTo(66.5,1);
    expect(earth.diameterDeg).toBeCloseTo(1.9,1);
    expect(findSurfaceSite('phobos')!.skyFeature!.diameterDeg).toBeCloseTo(42.4,1);
  });
  it('checks swept paths, including a clear start and end on opposite sides of a boulder',()=>{
    const moon=createTerrain(MOON_CARD);
    expect(moon.hazard(0,-6)).toBeNull();
    expect(moon.hazard(5,-6)).toBeNull();
    expect(sweepHazard(moon,{x:0,z:-6},{x:5,z:-6})).toMatch(/암석/);
    expect(moon.hazard(119.2,0)).toMatch(/경계/);
    expect(createTestTrack(MOON_CARD).height(0,0)).toBe(.6);
  });
});

describe('DEM patch',()=>{
  afterEach(()=>vi.unstubAllGlobals());
  const meta:PatchMeta={
    cols:120,rows:100,cellM:2,origin:{x:-120,z:-100},zeroM:-1927,site:{latDeg:.67416,lonDeg:23.47314},
    nodata:-32768,datum:'Moon 1737400 m',verticalExaggeration:1,
    source:{sha256:'',id:'surface-apollo11-lroc',url:'local',product:'synthetic'},
  };
  function plane(){
    const bytes=new ArrayBuffer(meta.rows*meta.cols*2);
    const view=new DataView(bytes);
    for(let z=0;z<meta.rows;z++)for(let x=0;x<meta.cols;x++)
      view.setInt16((z*meta.cols+x)*2,10*(x-60)-4*(z-50),true);
    return bytes;
  }
  it('converts signed centimetres in increasing east and south order, including grid seams',()=>{
    const grid=decodeDem(meta,plane());
    expect(grid.height(0,0)).toBe(0);
    expect(grid.height(-2,4)).toBeCloseTo(-.18,8);
    expect(grid.height(.4,1.7)).toBeCloseTo(-.014,8);
    const d=.0001;
    expect((grid.height(2+d,1)-grid.height(2,1))/d).toBeCloseTo((grid.height(2,1)-grid.height(2-d,1))/d,7);
    // The constant extension starts at the outermost cell, inside the
    // playable area on the two-metre map. It must not introduce a sharp edge.
    expect((grid.height(118,1)-grid.height(118-d,1))/d).toBeCloseTo(0,4);
  });
  it('rejects truncated, exaggerated or unfilled grids',()=>{
    expect(()=>decodeDem(meta,new ArrayBuffer(4))).toThrow();
    expect(()=>decodeDem({...meta,verticalExaggeration:4},plane())).toThrow();
    const bytes=plane();
    new DataView(bytes).setInt16(0,-32768,true);
    expect(()=>decodeDem(meta,bytes)).toThrow();
  });
  it('loads verified data, marks corrupt raster fallback and respects cancellation',async()=>{
    const bytes=plane();
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    const sha256=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
    const site:SurfaceSite={...MOON_CARD.sites[0],terrain:{kind:'dem',patch:'moon/test',cellM:2,datum:meta.datum,sha256}};
    vi.stubGlobal('fetch',async(url:string)=>url.endsWith('.json')
      ? Response.json({...meta,source:{...meta.source,sha256}}) : new Response(bytes));
    const good=await loadTerrain(MOON_CARD,site);
    expect(good.provenance.kind).toBe('public_observation');
    expect(good.height(.4,1.7)).toBeCloseTo(-.014,8);
    expect(good.fast(.4,1.7)).toBeCloseTo(-.014,6);
    new DataView(bytes).setInt16(0,-75,true);
    const fallback=await loadTerrain(MOON_CARD,site);
    expect(fallback.provenance.kind).toBe('education_model');
    expect(fallback.provenance.label).toContain('교육용');
    await expect(loadTerrain(MOON_CARD,site,AbortSignal.abort())).rejects.toMatchObject({name:'AbortError'});
  });
});
