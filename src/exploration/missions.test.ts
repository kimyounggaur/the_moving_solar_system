import { makeSunRotationMeasurement,sunRotationRecordId } from './sunRotation';
import { describe, expect, it } from 'vitest';
import { BODY_BY_ID, DEFAULT_SETTINGS } from './catalog';
import { measure, measureIoVolcano, measureTitanRain } from './instruments';
import { missionEvidence, MISSIONS, validateMission } from './missions';
import { earthMagneticSite, pressureNose } from './earthMagnetic';
import { suggestedMagneticRecords, orderedMagneticRecords } from './earthMagneticComparison';
import { isSessionObservation, listConclusions, listObservations, linkObservationSource, retryObservation, saveConclusion, saveObservation, updateObservationNote } from './journal';
import { TITAN_MODEL_VERSION, TITAN_SCENARIO, TITAN_TERRAIN_ID, TITAN_CAMERA_PRESET, TITAN_COMPARE_TIME, titanRadarSamples, titanRecordId, type TitanRainMeasurement } from './titanRain';
import { orderedTitanRecords, suggestedTitanRecords, titanRainOf } from './titanRainComparison';
import { jupiterFootprint, jupiterRecordId, makeJupiterMeasurement, type JupiterPhase } from './jupiterMagnetic';
import { buildVenusPhasesMeasurement, measureVenusPhases } from './venusPhases';
import { buildPlanetDayMeasurement, measurePlanetDay, type PlanetDayFlag } from './planetDay';
import { JOURNAL_LABELS as T } from './journal-texts';
import type { EarthLessonWorld, InstrumentId, MissionId, Observation, PressureLevel, Settings, Vec3, WorldSample } from './types';

function observation(bodyId: string, featureId: string, instrument: InstrumentId, settings: Settings = DEFAULT_SETTINGS): Observation {
  const radius = BODY_BY_ID[bodyId].radius;
  const x = featureId === 'night' ? -1.6*radius : 1.6*radius;
  const world: WorldSample = {
    bodyId, featureId, ship: [x,0,0], camera:[x,0,0], center:[0,0,0], sun:[10,0,0], surfaceDistance:.6*radius,
    radius, time:10, aimed:true, visible:true, available:true, mode:1, region:featureId,
  };
  const result=measure(instrument,world,settings);
  return {
    id: [bodyId,featureId,instrument].join('-'), createdAt:'2026-12-02T06:00:00Z', bodyId, featureId, instrument, world, settings, measurement:result,
    evidenceIds:result.sourceIds, photo:instrument==='optical' ? new Blob(['abc'],{type:'image/webp'}) : undefined,
  };
}
const globalSettings={...DEFAULT_SETTINGS,globalField:true};
function magneticObservation(site: 'mag_equator'|'mag_north'|'mag_pressure',level:PressureLevel='normal',comparisonId='same-session') {
  const record=observation('earth',site,'magnetometer',globalSettings);
  const p=earthMagneticSite(site,[1,0,0])!;
  const earthLesson:EarthLessonWorld={experiment:site==='mag_pressure'?'pressure':'inclination',trace:true,pressure:level,comparisonId,sunDirection:[1,0,0],noseRE:pressureNose(level),transitioning:false};
  record.world={...record.world,ship:p.map(n=>n*record.world.radius) as unknown as Vec3,earthLesson,surfaceDistance:(Math.hypot(...p)-1)*record.world.radius};
  record.settings={...record.settings,earthLesson};
  record.measurement=measure('magnetometer',record.world,record.settings);
  record.id += '-' + level + '-' + comparisonId;
  return record;
}
function titanObservation(channel:'optical'|'radar',comparisonId='titan-current',renderMode:TitanRainMeasurement['renderMode']='webgl'): Observation {
  const common = {modelVersion:TITAN_MODEL_VERSION,terrainId:TITAN_TERRAIN_ID,cameraPreset:TITAN_CAMERA_PRESET,eventTimeSec:TITAN_COMPARE_TIME,comparisonId,renderMode} as const;
  const data: TitanRainMeasurement = channel==='optical'
    ? {...common,channel,tracedPath:['headWest','junction','mouth','lake']}
    : {...common,channel,samples:titanRadarSamples(),scale:'relative-return-0-1'};
  const record = observation('titan','watershed','optical');
  const measurement = measureTitanRain(data);
  if (!measurement) throw new Error('Missing Titan measurement fixture');
  return {...record,id:titanRecordId(comparisonId,channel),photo:undefined,measurement,instrument:channel,evidenceIds:channel==='radar'?['titan-ontario-vims']:[]};
}
function jupiterObservation(phase:JupiterPhase):Observation {
  const record=observation('jupiter','magnetic','optical');
  const comparisonId='jupiter-current';
  const measurement=makeJupiterMeasurement(comparisonId,phase,jupiterFootprint(phase).uv,'pointer',phase==='A'?'webgl':'2d')!;
  return {...record,id:jupiterRecordId(comparisonId,phase),photo:undefined,measurement,evidenceIds:[]};
}

function solarObservation(day:number):Observation {
  const record=observation('sun','rotation','optical');
  const measurement=makeSunRotationMeasurement('same-solar',day,'keyboard','2d')!;
  return {...record,id:sunRotationRecordId('same-solar',measurement.sunRotation.phaseId),photo:undefined,measurement,evidenceIds:[]};
}
function arrokothObservation(view:'end'|'side'):Observation {
  const r=observation('saturn','ring_overview','optical');
  return {...r,id:'arrokoth-'+view,bodyId:'arrokoth',featureId:'arrokoth_'+view,
    photo:new Blob(['photo']),measurement:{...r.measurement,kind:'education_model',scenario:'arrokoth-shape-v1',arrokoth:{view,modelVersion:'arrokoth-v1',captureMode:'webgl',axisAlignment:view==='end'?1:0,centerSeparationOverWidth:view==='end'?0:.5,frameValid:true,frameRatio:.5,margins:[.2,.2,.2,.2],cameraPosition:[3,0,0]}}};
}
function phaseObservation(day:number):Observation {
  const measurement=measureVenusPhases(buildVenusPhasesMeasurement(day)!)!;
  return {...observation('venus','day','optical'),id:'phase-'+day,measurement,photo:undefined,evidenceIds:measurement.sourceIds};
}
function dayObservation(body:'mercury'|'venus',day:number,flag:PlanetDayFlag='A'):Observation {
  const measurement=measurePlanetDay(buildPlanetDayMeasurement(body,day,flag)!)!;
  return {...observation(body,'day','optical'),id:body+'-'+flag+'-'+day,measurement,photo:undefined,evidenceIds:measurement.sourceIds};
}
const pairs:Record<MissionId,[Observation,Observation]>={
  'arrokoth-shape':[arrokothObservation('end'),arrokothObservation('side')],
  rings:[observation('saturn','ring_overview','optical'),observation('saturn','ring_particle','optical')],
  magnetosphere:[observation('earth','day','magnetometer',globalSettings),observation('earth','night','magnetometer',globalSettings)],
  io:[observation('io','hotspot','thermal'),observation('io','control','thermal')],
  ice:[observation('enceladus','plume','optical'),observation('europa','fissure','optical')],
  gravity:[observation('earth','gravity','gravity'),observation('moon','gravity','gravity')],
  'earth-inclination':[magneticObservation('mag_equator'),magneticObservation('mag_north')],
  'earth-pressure':[magneticObservation('mag_pressure'),magneticObservation('mag_pressure','high')],
  'titan-cycle':[titanObservation('optical'),titanObservation('radar','titan-current','2d')],
  'jupiter-io-footprint':[jupiterObservation('A'),jupiterObservation('B')],
  'sun-rotation':[solarObservation(0),solarObservation(24.9)],
  'venus-phases':[phaseObservation(221),phaseObservation(271)],
  'mercury-day':[dayObservation('mercury',0),dayObservation('mercury',88)],
  'venus-day':[dayObservation('venus',0),dayObservation('venus',117)],
  'inner-planet-thermal':[observation('mercury','day','thermal'),observation('venus','night','thermal')],
  'venus-heat':[observation('mercury','day','thermal'),observation('venus','night','thermal')],
};

describe('evidence before interpretation',()=>{
  for (const mission of MISSIONS) {
    it(mission.id+' accepts complete pairs, either order, rejects duplicate IDs and unsupported interpretations',()=>{
      const [a,b]=pairs[mission.id];
      expect(missionEvidence(mission.id,[a,a]).ok).toBe(false);
      expect(missionEvidence(mission.id,[b,a])).toMatchObject({ok:true,recordIds:[b.id,a.id]});
      expect(validateMission(mission.id,[a,b],mission.answer).ok).toBe(true);
      expect(validateMission(mission.id,[a,b],(mission.answer+1)%mission.options.length).ok).toBe(false);
    });
  }
  it('validates successive Venus sunrises and rejects altered data',()=>{
    const [a,b]=pairs['venus-day'];
    expect(buildPlanetDayMeasurement('venus',29,'A')?.localTime).toBe('noon');
    expect(missionEvidence('venus-day',[a,dayObservation('venus',58)]).ok).toBe(false);
    expect(missionEvidence('venus-day',[a,{...b,measurement:{...b.measurement,planetDay:{...b.measurement.planetDay!,hourAngleDeg:243}}}]).ok).toBe(false);
    expect(missionEvidence('venus-day',[a,{...b,measurement:{...b.measurement,planetDay:{...b.measurement.planetDay!,day:50}}}]).ok).toBe(false);
  });
  it('requires actual ring pictures and a separately attached composition source',()=>{
    const [a,b]=pairs.rings;
    expect(missionEvidence('rings',[{...a,photo:undefined},b]).ok).toBe(false);
    expect(missionEvidence('rings',[{...a,evidenceIds:[]},{...b,evidenceIds:[]}]).ok).toBe(false);
    expect(missionEvidence('rings',[a,observation('neptune','ring_overview','optical')]).ok).toBe(false);
  });
  it('accepts alternative valid days and flags, and rejects mismatched or insufficient evidence',()=>{
    expect(missionEvidence('venus-phases',[phaseObservation(221),phaseObservation(256)]).ok).toBe(true);
    expect(missionEvidence('venus-phases',[phaseObservation(221),phaseObservation(222)]).reason).toBe(T.venusPhasesRatio);
    expect(missionEvidence('mercury-day',[dayObservation('mercury',44,'B'),dayObservation('mercury',132,'B')]).ok).toBe(true);
    expect(missionEvidence('mercury-day',[dayObservation('mercury',0),dayObservation('mercury',88,'B')]).reason).toBe(T.planetDayFlag);
    for(const [id,insight,reviews] of [
      ['venus-phases',T.venusPhasesInsight,[T.venusPhasesReviewRound,undefined,T.venusPhasesReviewSize]],
      ['mercury-day',T.mercuryDayInsight,[T.mercuryDayReviewNoon,T.mercuryDayReviewSunset,undefined]],
      ['venus-day',T.venusDayInsight,[undefined,T.venusDayReviewEast,T.venusDayReview243]],
      ['venus-heat',T.venusHeatInsight,[T.venusHeatReviewDistance,undefined,T.venusHeatReviewAbsorb]],
    ] as const){const mission=MISSIONS.find(m=>m.id===id)!;const records=pairs[id];expect(validateMission(id,records,mission.answer)).toMatchObject({ok:true,reason:T.submitted+' '+insight});reviews.forEach((review,n)=>{if(review)expect(validateMission(id,records,n)).toMatchObject({ok:false,reason:review});});}
  });
  it('compares boundary direction and identical scale in the same global field scenario',()=>{
    const [a,b]=pairs.magnetosphere;
    expect(missionEvidence('magnetosphere',[a,{...b,settings:{...b.settings,zoom:4}}]).ok).toBe(false);
    expect(missionEvidence('magnetosphere',[a,{...b,settings:{...b.settings,globalField:false}}]).ok).toBe(false);
    expect(missionEvidence('magnetosphere',[a,{...b,measurement:{...b.measurement,boundarySide:'day'}}]).ok).toBe(false);
  });
  it('requires comparable valid heat samples and common legend and units',()=>{
    const [a,b]=pairs.io;
    for(const measurement of [
      {...a.measurement,range:[0,2] as const}, {...a.measurement,unit:'K'}, {...a.measurement,quality:'saturated' as const},
      {...a.measurement,values:[null]}, {...a.measurement,values:[0.2]}, {...a.measurement,scenario:'different'},
    ]) expect(missionEvidence('io',[{...a,measurement},b]).ok).toBe(false);
  });
  it('keeps classroom and ordinary Io thermal records interchangeable for the existing mission',()=>{
    const [oldHot,oldControl]=pairs.io;
    function classroomRecord(previous:Observation,featureId:'hotspot'|'control'):Observation {
      const measurement=measureIoVolcano({
        modelVersion:'io-volcano-v1',cameraPreset:'terminator-side-v1',comparisonId:'io-comparison',featureId,plumeTimeSec:6,renderMode:'webgl',
      });
      expect(measurement?.values).toEqual(previous.measurement.values);
      expect(measurement?.unit).toEqual(previous.measurement.unit);
      expect(measurement?.range).toEqual(previous.measurement.range);
      expect(measurement?.scenario).toEqual(previous.measurement.scenario);
      expect(measurement?.sourceIds).toContain('io-jiram');
      return {...previous,world:oldHot.world,id:previous.id+'-classroom',measurement:measurement!,evidenceIds:measurement!.sourceIds};
    }
    const hot=classroomRecord(oldHot,'hotspot'),control=classroomRecord(oldControl,'control');
    for(const h of [hot,oldHot])for(const c of [control,oldControl]) {
      expect(missionEvidence('io',[h,c]).ok).toBe(true);
      expect(missionEvidence('io',[c,h]).ok).toBe(true);
    }
    expect(missionEvidence('io',[hot,oldHot]).ok).toBe(false);
    expect(missionEvidence('io',[hot,{...control,instrument:'optical'}]).ok).toBe(false);
  });
  it('rejects malformed Io observation metadata before creating a record',()=>{
    const data={
      modelVersion:'io-volcano-v1',cameraPreset:'terminator-side-v1',comparisonId:'io-comparison',
      featureId:'hotspot',plumeTimeSec:6,renderMode:'2d',
    } as const;
    expect(measureIoVolcano(data)?.ioVolcano).toEqual(data);
    expect(measureIoVolcano({...data,plumeTimeSec:Number.NaN})).toBeNull();
    expect(measureIoVolcano({...data,plumeTimeSec:12.1})).toBeNull();
    expect(measureIoVolcano({...data,comparisonId:''})).toBeNull();
  });
  it('requires the same Titan classroom session and one validated record per channel, even if the renderer changes',()=>{
    const [a,b]=pairs['titan-cycle'];
    expect(a.measurement.scenario).toBe(TITAN_SCENARIO);
    expect(b.measurement.scenario).toBe(TITAN_SCENARIO);
    expect(a.photo).toBeUndefined();
    expect(missionEvidence('titan-cycle',[b,a]).ok).toBe(true);
    expect(missionEvidence('titan-cycle',[a,titanObservation('radar','titan-current','text')]).ok).toBe(true);
    const otherRadar=titanObservation('radar','other-session');
    expect(missionEvidence('titan-cycle',[a,otherRadar]).reason).toBe(T.titanSession);
    expect(missionEvidence('titan-cycle',[a,{...a,id:'another'}]).reason).toBe(T.titanPair);
    expect(missionEvidence('titan-cycle',[observation('titan','watershed','optical'),b]).ok).toBe(false);
    expect(missionEvidence('titan-cycle',[a,{...b,bodyId:'venus'}]).ok).toBe(false);
    expect(missionEvidence('titan-cycle',[a,{...b,instrument:'optical'}]).ok).toBe(false);
    expect(missionEvidence('titan-cycle',[a,{...b,featureId:'different'}]).ok).toBe(false);
  });
  it('rejects malformed Titan classroom metadata, changed conditions and inconsistent display arrays',()=>{
    const [a,b]=pairs['titan-cycle'];
    const radar=b.measurement.titanRain!,optical=a.measurement.titanRain!;
    if(radar.channel!=='radar'||optical.channel!=='optical')throw new Error('Titan fixtures');
    for(const patch of [
      {...radar,samples:{lake:Number.NaN,upland:radar.samples.upland}}, {...radar,samples:{lake:-1,upland:2}},
      {...radar,samples:{lake:radar.samples.upland,upland:radar.samples.lake}},
      {...radar,comparisonId:''},{...radar,cameraPreset:'other'},{...radar,eventTimeSec:5},
      {...radar,modelVersion:'different'},{...radar,terrainId:'different'},{...radar,renderMode:'invalid'}
    ]) {
      expect(missionEvidence('titan-cycle',[a,{...b,measurement:{...b.measurement,titanRain:patch as TitanRainMeasurement}}]).ok).toBe(false);
    }
    for(const m of [
      {...b.measurement,quality:'saturated' as const}, {...b.measurement,range:[0,2] as const},
      {...b.measurement,unit:'dB'}, {...b.measurement,kind:'public_observation' as const},
      {...b.measurement,values:[radar.samples.upland,radar.samples.lake]},
      {...b.measurement,labels:['거친 고지','호수 안쪽']},{...b.measurement,titanRain:undefined},
    ]) expect(missionEvidence('titan-cycle',[a,{...b,measurement:m}]).ok).toBe(false);
    const wrongPath={...optical,tracedPath:['headWest','mouth','junction','lake']} as unknown as TitanRainMeasurement;
    expect(missionEvidence('titan-cycle',[{...a,measurement:{...a.measurement,titanRain:wrongPath}},b]).ok).toBe(false);
    expect(titanRainOf({...a,measurement:{...a.measurement,titanRain:wrongPath}})).toBeNull();
  });
  it('requires the actual Ontario spectral card attached to the radar record and supplies specific review prompts',()=>{
    const [a,b]=pairs['titan-cycle'];
    const missing={...b,evidenceIds:[]};
    expect(missionEvidence('titan-cycle',[a,missing]).reason).toBe(T.titanSource);
    expect(missionEvidence('titan-cycle',[{...a,evidenceIds:['titan-ontario-vims']},missing]).ok).toBe(false);
    expect(missionEvidence('titan-cycle',[a,{...b,measurement:{...b.measurement,sourceIds:[]}}]).ok).toBe(false);
    const card={id:'titan-ontario-vims',title:'invalid',provider:'model',url:'https://example.com',description:'',kind:'education_model' as const};
    expect(missionEvidence('titan-cycle',[a,{...b,sourcesAtCapture:[card]}]).ok).toBe(false);
    expect(validateMission('titan-cycle',[a,b],0).reason).toBe(T.titanReviewRain);
    expect(validateMission('titan-cycle',[a,b],2).reason).toBe(T.titanReviewRadar);
  });
  it('suggests only records of this Titan session before publication-source attachment and preserves channel order',()=>{
    const [a,b]=pairs['titan-cycle'];
    const another=titanObservation('radar','other-session');
    const unlinked={...b,evidenceIds:[]};
    expect(suggestedTitanRecords([another,unlinked,a],'titan-current')).toEqual([a.id,b.id]);
    expect(suggestedTitanRecords([a,another],'other-session')).toEqual([another.id]);
    expect(suggestedTitanRecords([a,b],'missing')).toEqual([]);
    expect(suggestedTitanRecords([a,b])).toEqual([]);
    expect(orderedTitanRecords([b,a])).toEqual([a,b]);
  });
  it('a Europa reconstruction alone cannot supply a public observation',()=>{
    const [a]=pairs.ice;
    const h=observation('europa','hypothesis','optical',{...DEFAULT_SETTINGS,hypothesis:true});
    expect(h.measurement.kind).toBe('hypothesis_reconstruction');
    expect(missionEvidence('ice',[a,{...h,evidenceIds:[]}]).ok).toBe(false);
    expect(missionEvidence('ice',[a,h]).ok).toBe(true);
    const unrelated=observation('europa','spectral','spectrometer');
    expect(missionEvidence('ice',[a,{...unrelated,evidenceIds:['europa-vapor']}]).ok).toBe(false);
  });
  it('requires matching physical height, zero initial speed, vacuum and positive ordered times',()=>{
    const [a,b]=pairs.gravity;
    expect(missionEvidence('gravity',[a,observation('moon','gravity','gravity',{...DEFAULT_SETTINGS,height:4})]).ok).toBe(false);
    for(const exp of [{initialSpeed:1},{vacuum:false},{dropTime:0}]) {
      expect(missionEvidence('gravity',[a,{...b,measurement:{...b.measurement,experiment:{...b.measurement.experiment!,...exp}}}]).ok).toBe(false);
    }
  });
  it('keeps older data readable without reclassifying missing metadata as valid science',()=>{
    const [a,b]=pairs.io;
    expect(missionEvidence('io',[{...a,measurement:{...a.measurement,quality:undefined}},b]).ok).toBe(false);
    expect(missionEvidence('io',[{...a,measurement:{...a.measurement,scenario:''}},b]).ok).toBe(false);
  });
  it('compares actual magnetic coordinates and stored vector instead of a selected preset label',()=>{
    const [a,b]=pairs['earth-inclination'];
    expect(missionEvidence('earth-inclination',[a,{...b,world:{...b.world,ship:a.world.ship}}]).ok).toBe(false);
    expect(missionEvidence('earth-inclination',[a,{...b,measurement:{...b.measurement,earthMagnetic:undefined}}]).ok).toBe(false);
    const m=b.measurement.earthMagnetic!;
    if(m.experiment!=='inclination') throw new Error('inclination fixture');
    expect(missionEvidence('earth-inclination',[a,{...b,measurement:{...b.measurement,earthMagnetic:{...m,inclinationDeg:45}}}]).ok).toBe(false);
    expect(orderedMagneticRecords([b,a]).map(r=>r.id)).toEqual([a.id,b.id]);
    expect(suggestedMagneticRecords('earth-inclination',[b,a])).toEqual([a.id,b.id]);
  });
  it('requires settled pressure states from one fixed session and one actual position',()=>{
    const [a,b]=pairs['earth-pressure'];
    const different=magneticObservation('mag_pressure','high','another-session');
    expect(missionEvidence('earth-pressure',[a,different]).ok).toBe(false);
    expect(missionEvidence('earth-pressure',[a,{...b,world:{...b.world,earthLesson:{...b.world.earthLesson!,transitioning:true}}}]).ok).toBe(false);
    const m=b.measurement.earthMagnetic!;
    if(m.experiment!=='pressure') throw new Error('pressure fixture');
    expect(missionEvidence('earth-pressure',[a,{...b,measurement:{...b.measurement,earthMagnetic:{...m,boundaryRegion:'inside'}}}]).ok).toBe(false);
    expect(suggestedMagneticRecords('earth-pressure',[different,b,a],'same-session')).toEqual([a.id,b.id]);
    expect(suggestedMagneticRecords('earth-pressure',[different,b,a],'another-session')).toEqual([different.id]);
    expect(orderedMagneticRecords([b,a]).map(r=>r.id)).toEqual([a.id,b.id]);
  });
});

describe('disabled browser storage',()=>{
  it('keeps one snapshot and photo for repeated saves, stores notes and only links real sources',async()=>{
    const record={...pairs.rings[0],id:'session-photo',evidenceIds:[]};
    expect((await saveObservation(record)).persistent).toBe(false);
    await saveObservation({...record,photo:new Blob(['replacement'])});
    await updateObservationNote(record.id,'서로 다른 크기의 입자를 보았다.');
    await linkObservationSource(record.id,'europa-vapor');
    await linkObservationSource(record.id,'saturn-rings');
    let saved=(await listObservations()).filter(r=>r.id===record.id);
    expect(saved).toHaveLength(1);
    expect(await saved[0].photo?.text()).toBe('abc');
    expect(saved[0].sourcesAtCapture?.map(card=>card.id)).toContain('saturn-rings');
    expect(saved[0].sourceCatalogVersion).toBeTruthy();
    expect(saved[0].note).toBe('서로 다른 크기의 입자를 보았다.');
    expect(saved[0].evidenceIds).toEqual(['saturn-rings']);
    expect(isSessionObservation(record.id)).toBe(true);
    // Retrying without a photo cannot discard the only in-session copy if storage still fails.
    expect((await retryObservation(record.id,true)).persistent).toBe(false);
    saved=(await listObservations()).filter(r=>r.id===record.id);
    expect(await saved[0].photo?.text()).toBe('abc');
  });
  it('retains one Titan snapshot per deterministic channel ID and links its actual card when storage is unavailable',async()=>{
    const a=titanObservation('optical','titan-volatile');
    const b={...titanObservation('radar','titan-volatile'),evidenceIds:[]};
    await saveObservation(a);
    await saveObservation(b);
    await saveObservation(b);
    let current=(await listObservations()).filter(r=>r.id===a.id||r.id===b.id);
    expect(current).toHaveLength(2);
    expect(missionEvidence('titan-cycle',current).ok).toBe(false);
    expect((await linkObservationSource(b.id,'titan-ontario-vims')).persistent).toBe(false);
    current=(await listObservations()).filter(r=>r.id===a.id||r.id===b.id);
    expect(current.find(r=>r.id===b.id)?.sourcesAtCapture?.map(c=>c.id)).toContain('titan-ontario-vims');
    expect(missionEvidence('titan-cycle',current).ok).toBe(true);
    expect((await retryObservation(b.id)).persistent).toBe(false);
    expect((await listObservations()).filter(r=>r.id===b.id)).toHaveLength(1);
  });
  it('retains the student conclusion for this lesson with explicit ephemeral status',async()=>{
    const result={id:'io' as const,recordIds:['volatile-1','volatile-2'],answer:2,explanation:'상대 열 신호가 더 높다.',completed:true,updatedAt:new Date().toISOString()};
    expect((await saveConclusion(result)).persistent).toBe(false);
    expect(await listConclusions()).toContainEqual(result);
  });
});
