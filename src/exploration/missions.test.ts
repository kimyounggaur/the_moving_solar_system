import { getSurfaceCard } from '../surface/cards';
import { createFinal } from '../surface/core/landing/final';
import { recommendedTools,rehearse } from '../surface/core/landing/plan';
import { makeProbeLandingObservation } from '../surface/ui/landing-journal';
import { makeRecord, makeSetup } from '../comet-escort/escort-core.js';
import { makeCometEscortObservation } from './cometEscort';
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
import { JOURNAL_LABELS as T } from './journal-texts';
import { buildMoonPhasesMeasurement, measureMoonPhases } from './moonPhases';
import { buildMarsSeasonsMeasurement, measureMarsSeasons } from './marsSeasons';
import { beltObservation, buildBeltCrossing, buildBeltGaps, buildBeltSpectra, buildBeltTrojans, buildBeltDeflect, type AsteroidBeltMeasurement } from './asteroidBelt';
import { buildJovianResonance, buildJovianLight, buildJovianWinds, buildJovianShape, buildJovianRing, jovianObservation, type JupiterSystemMeasurement } from './jupiterSystem';
import { JOVIAN_JOURNAL } from './jupiter-system-texts';
import { BELT_JOURNAL } from './asteroid-belt-texts';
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

function moonObservation(day:number):Observation {
  const record=observation('moon','day','optical');
  const measurement=measureMoonPhases(buildMoonPhasesMeasurement(day)!)!;
  return {...record,id:`moon-phases-${day}`,photo:undefined,measurement,evidenceIds:measurement.sourceIds};
}

function marsSeasonsObservation(sol: number): Observation {
  const record = observation('mars','spectral','optical');
  const measurement = measureMarsSeasons(buildMarsSeasonsMeasurement(sol)!)!;
  return {...record, id: 'mars-seasons-'+sol, featureId:'seasons', photo:undefined,
    world:{...record.world,featureId:'seasons',viewKind:'fixed'}, measurement, evidenceIds:measurement.sourceIds};
}

function arrokothObservation(view:'end'|'side'):Observation {
  const r=observation('saturn','ring_overview','optical');
  return {...r,id:'arrokoth-'+view,bodyId:'arrokoth',featureId:'arrokoth_'+view,
    photo:new Blob(['photo']),measurement:{...r.measurement,kind:'education_model',scenario:'arrokoth-shape-v1',arrokoth:{view,modelVersion:'arrokoth-v1',captureMode:'webgl',axisAlignment:view==='end'?1:0,centerSeparationOverWidth:view==='end'?0:.5,frameValid:true,frameRatio:.5,margins:[.2,.2,.2,.2],cameraPosition:[3,0,0]}}};
}
function beltRecord(data:AsteroidBeltMeasurement|null,id:string):Observation {
  const record=data&&beltObservation(data,id,'2026-12-08T00:00:00Z');
  if(!record)throw new Error('Invalid belt fixture: '+id);
  return record;
}
function jovianRecord(data:JupiterSystemMeasurement|null,id:string):Observation {
  const record=data&&jovianObservation(data,id,'2026-12-09T00:00:00Z');
  if(!record)throw new Error('Invalid Jovian fixture: '+id);
  return record;
}
import { solarObservation, GALILEAN } from './solarTimeEvidence';
const stInitial={utcMs:Date.UTC(2027,0,8),mode:'actual' as const,version:'test'};
const stEclipse={...stInitial,newMoonUtc:stInitial.utcMs,localVisibility:'none',eventId:'jan'};
const stJupiter=(day:number)=>solarObservation('galilean-positions',{...stInitial,utcMs:stInitial.utcMs+day*86400000,viewpoint:'top',
  positions:GALILEAN.map((id,i)=>({id,xKm:1000*i+day*50,yKm:500,zKm:250}))});
import {initial,step,act} from './venus-probe/flow';
import {probeId,probeMeasurement} from './venus-probe/measurement';
function venusPair():[Observation,Observation]{
 let s=act(initial('test'),'auto');
 for(let i=0;i<2000&&!s.verdict;i++)s=step(s,.1);
 return [s.records.A!,s.records.B!].map(r=>({...observation('venus','radar','radar'),id:probeId(r),measurement:probeMeasurement(r)})) as [Observation,Observation];
}
function experimentPair(kind:string, values:[number,number], condition?:number):[Observation,Observation] {
  function sample(bodyId:string,value:number):Observation {
    const initial=observation(bodyId,'gravity','gravity');
    return {...initial,id:bodyId+'-'+kind,measurement:{...initial.measurement,scenario:'surface-v2',
      surface:{schema:2,format:'experiment',bodyId,siteId:'lab',mapId:'lab',mapVersion:1,runId:bodyId,vehicle:'wheeled',
        elapsed:1,poseM:[0,0,0],headingDeg:0,result:{kind,title:kind,summary:kind,value,condition}}}};
  }
  return [sample('earth',values[0]),sample('moon',values[1])];
}
function landingRecord(bodyId:string) {
  const card=getSurfaceCard(bodyId)!;
  const plan=rehearse(card,recommendedTools(card));
  const engine=createFinal(card,plan.final,{pushMs:plan.pushMs,chute:plan.tools.includes('chute')});
  engine.finish();
  return makeProbeLandingObservation(card,card.sites[bodyId==='mars'?1:0],plan,engine.summary,{auto:true,watched:false});
}
const pairs:Record<MissionId,[Observation,Observation]>={
  'landing-fuel':[landingRecord('mercury'),landingRecord('enceladus')],
  'landing-atmosphere':[landingRecord('mars'),landingRecord('titan')],
  'landing-dock':[landingRecord('phobos'),landingRecord('deimos')],
  'landing-entry':[landingRecord('jupiter'),landingRecord('saturn')],
  'comet-measure-first':[makeCometEscortObservation(makeRecord(makeSetup(1,0),['weigh','watch','back','back']),'comet-informed')!,
    makeCometEscortObservation(makeRecord(makeSetup(1,1),['back','watch','watch','watch']),'comet-blind')!],
  'surface-bump-compare':experimentPair('bump',[5.43,2.21],3),
  'surface-dust-compare':experimentPair('dust',[.36,2.45],2),
  'surface-hop-compare':experimentPair('hop',[.102,.616],.5),
  'surface-flight-compare':experimentPair('flight',[1,0],1),
  'surface-delay-compare':experimentPair('delay',[0,1.3]),
  'venus-three-layers':venusPair(),
  'seasonal-constellations':[solarObservation('seasonal-constellations',{...stInitial,sun:'Sgr',night:'Gem',longitudeDeg:287}),
    solarObservation('seasonal-constellations',{...stInitial,utcMs:Date.UTC(2027,3,8),sun:'Psc',night:'Vir',longitudeDeg:18})],
  'eclipse-comparison':[solarObservation('eclipse-comparison',{...stEclipse,axisMissKm:20416,globalKind:'none'}),
    solarObservation('eclipse-comparison',{...stEclipse,utcMs:Date.UTC(2027,1,7),newMoonUtc:Date.UTC(2027,1,7),axisMissKm:1887,globalKind:'annular',eventId:'feb'})],
  'galilean-positions':[stJupiter(0),stJupiter(1)],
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
  'moon-phases':[moonObservation(7.4),moonObservation(14.8)],
  'mars-seasons':[marsSeasonsObservation(193.4),marsSeasonsObservation(514.7)],
  'belt-crossing':[beltRecord(buildBeltCrossing('exaggerated',0,1440),'belt1'),beltRecord(buildBeltCrossing('true',0,1440),'belt2')],
  'kirkwood-gap':[beltRecord(buildBeltGaps(2.50),'gap1'),beltRecord(buildBeltGaps(2.74),'gap2')],
  'vesta-meteorite':[beltRecord(buildBeltSpectra('hed'),'spec1'),beltRecord(buildBeltSpectra('vesta'),'spec2')],
  'jupiter-trojans':[beltRecord(buildBeltTrojans('fixed',0),'trojan1'),beltRecord(buildBeltTrojans('fixed',5.93),'trojan2')],
  'dimorphos-deflection':[beltRecord(buildBeltDeflect(false,1),'deflect1'),beltRecord(buildBeltDeflect(true,1),'deflect2')],
  'laplace-resonance':[jovianRecord(buildJovianResonance('locked'),'jovian-a1'),jovianRecord(buildJovianResonance('disturbed'),'jovian-a2')],
  'light-travel-time':[jovianRecord(buildJovianLight(0),'jovian-b1'),jovianRecord(buildJovianLight(150),'jovian-b2')],
  'jupiter-cloud-day':[jovianRecord(buildJovianWinds('equator'),'jovian-c1'),jovianRecord(buildJovianWinds('midlat'),'jovian-c2')],
  'jupiter-oblate':[jovianRecord(buildJovianShape(9.925),'jovian-d1'),jovianRecord(buildJovianShape(50),'jovian-d2')],
  'jupiter-ring-glow':[jovianRecord(buildJovianRing(10),'jovian-e1'),jovianRecord(buildJovianRing(170),'jovian-e2')],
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
  it('compares surface experiments across distinct bodies with matched conditions',()=>{
    const [a,b]=pairs['surface-hop-compare'];
    const other=experimentPair('hop',[.21,1.23],1)[1];
    expect(missionEvidence('surface-hop-compare',[a,other]).ok).toBe(false);
    expect(missionEvidence('surface-hop-compare',[a,{...a,id:'another-earth-hop'}]).ok).toBe(false);
    expect(missionEvidence('surface-dust-compare',[a,b]).ok).toBe(false);
    expect(missionEvidence('surface-hop-compare',[{...a,bodyId:'titan'},b]).ok).toBe(false);
    expect(missionEvidence('surface-hop-compare',[a,{...b,measurement:{...b.measurement,scenario:'other'}}]).ok).toBe(false);
  });
  it('shares belt evidence and interpretation with the regional journal',()=>{
    const [a,b]=pairs['belt-crossing'];
    expect(missionEvidence('belt-crossing',[a,b]).ok).toBe(true);
    expect(validateMission('belt-crossing',[a,b],0).reason).toBe(BELT_JOURNAL.review['belt-crossing'][0]);
    expect(validateMission('belt-crossing',[a,b],1).reason).toContain(BELT_JOURNAL.explain['belt-crossing']);
    expect(missionEvidence('kirkwood-gap',[pairs['kirkwood-gap'][0],beltRecord(buildBeltGaps(2.51),'gap3')]).reason).toBe(BELT_JOURNAL.gapsNotSpread);
  });
  it('shares Jovian evidence and interpretation with the regional journal',()=>{
    const [a,b]=pairs['laplace-resonance'];
    expect(missionEvidence('laplace-resonance',[a,b]).ok).toBe(true);
    expect(validateMission('laplace-resonance',[a,b],0).reason).toBe(JOVIAN_JOURNAL.review['laplace-resonance'][0]);
    expect(validateMission('laplace-resonance',[a,b],1).reason).toContain(JOVIAN_JOURNAL.explain['laplace-resonance']);
    expect(missionEvidence('light-travel-time',[pairs['light-travel-time'][0],jovianRecord(buildJovianLight(119),'jovian-b3')]).reason).toBe(JOVIAN_JOURNAL.lightNeedFar);
  });
  it('requires actual ring pictures and a separately attached composition source',()=>{
    const [a,b]=pairs.rings;
    expect(missionEvidence('rings',[{...a,photo:undefined},b]).ok).toBe(false);
    expect(missionEvidence('rings',[{...a,evidenceIds:[]},{...b,evidenceIds:[]}]).ok).toBe(false);
    expect(missionEvidence('rings',[a,observation('neptune','ring_overview','optical')]).ok).toBe(false);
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
  it('retains Arrokoth photographic evidence and its navigation source during storage retries',async()=>{
    const record=pairs['arrokoth-shape'][0];
    const row:Observation={...record, id:'native-flight-retry', measurement:{...record.measurement,
      arrokoth:{...record.measurement.arrokoth!, navigationMode:'continuous-flight',navigationSessionId:'voyage-1'}}};
    expect((await saveObservation(row)).persistent).toBe(false);
    expect((await retryObservation(row.id,true)).persistent).toBe(false);
    expect((await retryObservation(row.id)).persistent).toBe(false);
    const saved=(await listObservations()).filter(r=>r.id===row.id);
    expect(saved).toHaveLength(1);
    expect(saved[0].photo?.size).toBeGreaterThan(0);
    expect(saved[0].measurement.arrokoth?.navigationSessionId).toBe('voyage-1');
    expect(isSessionObservation(row.id)).toBe(true);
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
