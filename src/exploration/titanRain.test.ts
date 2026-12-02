import {describe, expect, it} from 'vitest';
import {
  TITAN_POINTS, TITAN_RIVERS, TITAN_LAKE_OUTLINE, TITAN_WATER_HEIGHT, TITAN_COMPARE_TIME,
  TITAN_MODEL_VERSION, TITAN_TERRAIN_ID, TITAN_CAMERA_PRESET,
  titanLakeAt, titanSurfaceHeight, titanTerrainHeight, titanTerrainSurface,
  titanPointAt, titanRadarSignal, titanRadarSamples, titanRiverFlow,
  titanDescentState, clampTitanDescentTime, clampTitanRainTime,
  titanRainState, makeTitanDrops, titanDropAt, titanDropRipple,
  isTitanPath, isTitanRainMeasurement, titanRecordId, type TitanRainMeasurement,
} from './titanRain';

describe('Titan basin teaching model', () => {
  it('shares an exact junction and a downstream profile with a fixed lake mask', () => {
    const [west,east,main] = TITAN_RIVERS;
    const {junction,mouth,lake,headWest,headEast,upland} = TITAN_POINTS;
    expect(west.points[0]).toMatchObject({u:headWest.u,v:headWest.v,height:headWest.height});
    expect(east.points[0]).toMatchObject({u:headEast.u,v:headEast.v,height:headEast.height});
    for (const p of [west.points[64],east.points[64],main.points[0]]) {
      expect(p).toMatchObject({u:junction.u,v:junction.v,height:4.2});
    }
    expect(main.points[54]).toMatchObject({u:mouth.u,v:mouth.v,height:TITAN_WATER_HEIGHT});
    expect(main.points[54].s).toBe(main.arrivalS);
    expect(main.points[64].s).toBe(1);
    expect(titanLakeAt(main.points[64].u,main.points[64].v)).toBe(true);
    for (const river of TITAN_RIVERS) {
      let previous = Infinity;
      let progress = -1;
      expect(river.points).toHaveLength(65);
      for (const p of river.points) {
        const h = titanSurfaceHeight(p.u,p.v);
        expect(h).toBeCloseTo(p.height,5);
        expect(h).toBeLessThanOrEqual(previous+.001);
        expect(p.s).toBeGreaterThan(progress);
        previous=h;
        progress=p.s;
      }
      // On the interior of each liquid reach, bank heights exceed the bed.
      for (const i of [8,16,24,32,40,48]) {
        const p=river.points[i],a=river.points[i-1],b=river.points[i+1];
        const length=Math.hypot(b.v-a.v,b.u-a.u);
        const nu=(b.v-a.v)/length*.022;
        const nv=(a.u-b.u)/length*.022;
        expect(titanTerrainHeight(p.u+nu,p.v+nv)).toBeGreaterThanOrEqual(p.height);
        expect(titanTerrainHeight(p.u-nu,p.v-nv)).toBeGreaterThanOrEqual(p.height);
      }
    }
    expect(titanLakeAt(lake.u,lake.v)).toBe(true);
    expect(titanTerrainHeight(lake.u,lake.v)).toBeLessThan(TITAN_WATER_HEIGHT);
    expect(titanLakeAt(upland.u,upland.v)).toBe(false);
    for (const p of TITAN_LAKE_OUTLINE) expect(titanLakeAt(p.u,p.v)).toBe(true);
  });

  it('keeps representative target footprints separated and fixed', () => {
    for (const [id,p] of Object.entries(TITAN_POINTS)) expect(titanPointAt(p.u,p.v)).toBe(id);
    expect(titanPointAt(0,0)).toBe(null);
    expect(titanPointAt(NaN,.2)).toBe(null);
    const {lake,upland} = TITAN_POINTS;
    for (let i=-2;i<=2;i++) {
      for (let j=-2;j<=2;j++) {
        expect(titanLakeAt(lake.u+i*.005,lake.v+j*.005)).toBe(true);
        expect(titanTerrainSurface(upland.u+i*.005,upland.v+j*.005).roughness).toBeGreaterThan(.65);
        expect(titanLakeAt(upland.u+i*.005,upland.v+j*.005)).toBe(false);
      }
    }
  });

  it('uses the same finite absolute relative-return scale for both channels and rasterizations', () => {
    const samples = titanRadarSamples();
    expect(samples.lake).toBeGreaterThan(0);
    expect(samples.upland-samples.lake).toBeGreaterThanOrEqual(.3);
    expect(samples.upland).toBeLessThanOrEqual(1);
    for (let i=0;i<=16;i++) for(let j=0;j<=16;j++) {
      const x=titanRadarSignal(i/16,j/16);
      expect(Number.isFinite(x)).toBe(true);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
    }
    const mutable=titanRadarSamples();
    mutable.lake=1;
    expect(titanRadarSamples()).toEqual(samples);
  });

  it('clamps clocks, preserves four distinct camera keyframes and avoids terrain intersection', () => {
    expect([-1,0,5,16,17,NaN].map(clampTitanRainTime)).toEqual([0,0,5,16,16,0]);
    expect([-1,0,8,24,25,NaN].map(clampTitanDescentTime)).toEqual([0,0,8,24,24,0]);
    expect([0,8,16,24].map(t=>titanDescentState(t).stage)).toEqual(['orbit','haze','junction','shore']);
    expect(titanDescentState(0).orbitalBlend).toBe(1);
    expect(titanDescentState(8).orbitalBlend).toBeCloseTo(.5);
    expect(titanDescentState(16).orbitalBlend).toBe(0);
    const atEight=titanDescentState(8);
    titanDescentState(24);
    expect(titanDescentState(8)).toEqual(atEight);
    for(let i=0;i<=240;i++) {
      const {eye} = titanDescentState(i/10);
      const floor=titanSurfaceHeight(eye[0]/100+.5,eye[2]/100+.5);
      expect(eye[1]-floor).toBeGreaterThanOrEqual(1.2-1e-9);
    }
    const {eye}=titanDescentState(24);
    expect(eye[1]-titanTerrainHeight(TITAN_POINTS.shoreCamp.u,TITAN_POINTS.shoreCamp.v)).toBeCloseTo(1.8);
  });

  it('rains just once and routes runoff downstream on independent delay clocks', () => {
    expect([0,2,3,5,6,7,8,12,16,76].map(t=>titanRainState(t).intensity)).toEqual([0,0,.5,1,1,.5,0,0,0,0]);
    const [west,east,main] = TITAN_RIVERS;
    expect(titanRiverFlow(west,0,3).flow).toBe(0);
    expect(titanRiverFlow(west,0,4).flow).toBe(1);
    expect(titanRiverFlow(east,0,4).flow).toBe(0);
    expect(titanRiverFlow(west,1,6).flow).toBe(0);
    expect(titanRiverFlow(west,1,8).flow).toBe(1);
    expect(titanRiverFlow(east,1,8)).toEqual(titanRiverFlow(west,1,8));
    expect(titanRiverFlow(main,0,8)).toEqual(titanRiverFlow(west,1,8));
    expect(titanRiverFlow(main,main.arrivalS,10.99).flow).toBe(0);
    expect(titanRiverFlow(main,main.arrivalS,11).flow).toBe(0);
    expect(titanRiverFlow(main,main.arrivalS,12).flow).toBe(1);
    expect(titanRiverFlow(main,1,12).flow).toBe(1);
    expect(titanRiverFlow(main,1,16).flow).toBe(0);
    expect(titanRiverFlow(main,1,16).wetness).toBeGreaterThan(0);
  });

  it('derives deterministic rain positions, intensity, and liquid impact from illustrative time', () => {
    const drops = makeTitanDrops(240);
    expect(makeTitanDrops(80)).toEqual(drops.slice(0,80));
    const peak = drops.map(d=>titanDropAt(d,5));
    expect(peak.every(Boolean)).toBe(true);
    for (let t=0;t<=16;t+=.1) {
      for (const drop of drops.slice(0,8)) {
        const sample=titanDropAt(drop,t);
        if(!sample) continue;
        expect(sample.height).toBeGreaterThanOrEqual(titanSurfaceHeight(sample.u,sample.v));
        expect(sample.tailHeight).toBeGreaterThan(sample.height);
        expect(sample.opacity).toBeGreaterThan(0);
        expect(t).toBeGreaterThan(2);
        expect(t).toBeLessThan(8);
      }
    }
    for (const t of [0,8,12,16,60]) expect(drops.every(d=>titanDropAt(d,t)===null)).toBe(true);
    expect(drops.some(d=>titanDropRipple(d,5))).toBe(true);
    expect(drops.every(d=>titanDropRipple(d,12)===null)).toBe(true);
    expect(drops.map(d=>titanDropAt(d,5))).toEqual(peak);
  });

  it('defends the observation contract against missing or incompatible metadata', () => {
    const common = {modelVersion:TITAN_MODEL_VERSION,terrainId:TITAN_TERRAIN_ID,
      cameraPreset:TITAN_CAMERA_PRESET,comparisonId:'pair-1',eventTimeSec:TITAN_COMPARE_TIME,renderMode:'webgl'} as const;
    const optical = {...common,channel:'optical',tracedPath:['headWest','junction','mouth','lake']} satisfies TitanRainMeasurement;
    const radar = {...common,channel:'radar',scale:'relative-return-0-1',samples:titanRadarSamples()} satisfies TitanRainMeasurement;
    expect(isTitanRainMeasurement(optical)).toBe(true);
    expect(isTitanRainMeasurement({...radar,renderMode:'2d'})).toBe(true);
    expect(isTitanRainMeasurement({...radar,renderMode:'text'})).toBe(true);
    expect(titanRecordId(common.comparisonId,'optical')).toBe('titan:pair-1:optical');
    expect(titanRecordId(common.comparisonId,'radar')).toBe('titan:pair-1:radar');
    expect(isTitanPath(['headEast','junction','mouth','lake'])).toBe(true);
    expect(isTitanPath(['headEast','junction','lake','mouth'])).toBe(false);
    for (const invalid of [undefined,42,{},null,{...radar,comparisonId:' '},{...radar,eventTimeSec:5},
      {...radar,cameraPreset:'different'},{...radar,modelVersion:'old'},{...optical,tracedPath:['mouth']},
      {...radar,samples:{lake:NaN,upland:.5}},{...radar,samples:{lake:0,upland:1}},
      {...radar,samples:{lake:1,upland:0}},{...radar,renderMode:'other'},
    ]) expect(isTitanRainMeasurement(invalid)).toBe(false);
  });
});
