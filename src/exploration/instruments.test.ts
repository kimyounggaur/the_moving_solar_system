import {describe,expect,it} from 'vitest';
import {BODIES,BODY_BY_ID,DEFAULT_SETTINGS,getFeature,INSTRUMENTS,SOURCES} from './catalog';
import {availability,dipoleField,dropTime,gravitationalAcceleration,magnetopauseRadius,measure,measureTitanRain,measureParticleAcquisition,moonProfile,particleRegion,particleSamples,radarIncidenceValid,radarProfile,radarRangeKm,spectralCandidate,spectrumValues,supportsSite,thermalSignal,wavelengthMicrometers} from './instruments';
import type {Vec3,WorldSample} from './types';
import {staticImage} from './staticController';
import {titanRadarSamples,type TitanRainMeasurement} from './titanRain';

const center:Vec3=[0,0,0], sun:Vec3=[100,0,0];
function sample(id:string,featureId:string|null,patch:Partial<WorldSample>={}):WorldSample {
  const r=BODY_BY_ID[id].radius,feature=getFeature(id,featureId);
  const d:Vec3=feature?.direction??[1,0,0];
  const ship:Vec3=[d[0]*r*2.5,d[1]*r*2.5,d[2]*r*2.5];
  return {bodyId:id,featureId,ship,camera:ship,center,sun,radius:r,surfaceDistance:r*1.5,time:1,aimed:true,visible:true,mode:1,region:'surface',available:true,...patch};
}

describe('exploration registry',()=>{
  it('registers every specified body and all seven instruments',()=>{
    expect(BODIES.map(b=>b.id)).toEqual(['sun','mercury','venus','earth','moon','mars','jupiter','io','europa','saturn','enceladus','uranus','neptune','titan']);
    expect(INSTRUMENTS.map(i=>i.id)).toEqual(['optical','thermal','radar','spectrometer','magnetometer','particle','gravity']);
  });
  it('keeps each feature ID, source and direction valid',()=>{
    for(const body of BODIES){
      expect(new Set(body.features.map(f=>f.id)).size).toBe(body.features.length);
      if(body.parentId)expect(BODY_BY_ID[body.parentId]).toBeDefined();
      for(const feature of body.features){
        expect(Math.hypot(...feature.direction)).toBeCloseTo(1);
        expect(feature.sourceIds.every(id=>Boolean(SOURCES[id]))).toBe(true);
      }
    }
  });
});
describe('availability',()=>{
  it('blocks unavailable or occluded surface observations and unsupported points',()=>{
    expect(availability('optical',sample('moon','crater')).ok).toBe(true);
    expect(availability('optical',sample('moon','crater',{visible:false})).ok).toBe(false);
    expect(availability('optical',sample('moon','crater',{aimed:false})).ok).toBe(false);
    expect(availability('optical',sample('moon','crater',{available:false})).ok).toBe(false);
    expect(availability('optical',sample('moon','gravity')).ok).toBe(false);
    expect(availability('spectrometer',sample('moon','crater')).ok).toBe(false);
  });
  it('blocks radar surface mode on gas giants and invalid inside-body locations',()=>{
    for(const id of ['jupiter','saturn','uranus','neptune']){
      expect(availability('radar',sample(id,null)).reason).toContain('고체 표면');
    }
    expect(availability('magnetometer',sample('earth','day',{ship:[0,0,0]})).ok).toBe(false);
  });
  it('uses ship location and does not gate local field/particle measurements by view',()=>{
    const a=sample('earth','inside',{visible:false,aimed:false,camera:[500,200,-90]});
    expect(availability('magnetometer',a).ok).toBe(true);
    expect(availability('particle',a).ok).toBe(true);
  });
});
describe('optical and relative thermal channels',()=>{
  it('uses same feature and distance regardless of zoom and labels the interpretation',()=>{
    const location=sample('moon','crater');
    const a=measure('optical',location,DEFAULT_SETTINGS),b=measure('optical',location,{...DEFAULT_SETTINGS,zoom:4});
    expect(a.details.find(d=>d.label==='지점')).toEqual(b.details.find(d=>d.label==='지점'));
    expect(a.details.find(d=>d.label==='가상 거리')).toEqual(b.details.find(d=>d.label==='가상 거리'));
    expect(b.details.find(d=>d.label==='확대 배율')?.value).toBe('4.0×');
    expect(a.kind).toBe('education_model');
  });
  it('never classifies Europa reconstruction as public observation',()=>{
    const a=sample('europa','fissure');
    expect(measure('optical',a,DEFAULT_SETTINGS).kind).toBe('education_model');
    expect(measure('optical',a,{...DEFAULT_SETTINGS,hypothesis:true}).kind).toBe('hypothesis_reconstruction');
  });
  it('has a fixed and exactly matching relative thermal fixture for Io and Enceladus',()=>{
    const hot=measure('thermal',sample('io','hotspot'));
    const control=measure('thermal',sample('io','control'));
    expect(hot.values).toEqual([.78]);expect(control.values).toEqual([.22]);
    expect(hot.range).toEqual([0,1]);expect(hot.range).toEqual(control.range);
    expect(hot.quality).toBe('valid');expect(hot.scenario).toBe(control.scenario);
    expect(thermalSignal('enceladus','fissure',1)).toBe(.62);
    expect(thermalSignal('enceladus','control',1)).toBe(.16);
  });
  it('makes Moon and Mercury day/night dependent on signed solar illumination',()=>{
    for (const id of ['moon','mercury']){
      const day=measure('thermal',sample(id,'day')),night=measure('thermal',sample(id,'night'));
      expect(day.values[0]).toBeGreaterThan(night.values[0]!);
      expect(day.unit).toBe(night.unit);
    }
    expect(thermalSignal('moon','day',NaN)).toBeNull();
  });
  it('uses the same legend for both Venus surface sides as for Mercury and distinguishes cloud-top emission',()=>{
    const mercuryDay=measure('thermal',sample('mercury','day')),mercuryNight=measure('thermal',sample('mercury','night'));
    const venusDay=measure('thermal',sample('venus','day')),venusNight=measure('thermal',sample('venus','night'));
    expect(mercuryDay.values).toEqual([.92]);
    expect(mercuryNight.values).toEqual([.10]);
    for(const v of [venusDay,venusNight]){
      expect(v.values).toEqual([.95]);
      expect(v.values[0]).toBeGreaterThan(mercuryDay.values[0]!);
      expect(v.range).toEqual(mercuryDay.range);
      expect(v.unit).toBe(mercuryDay.unit);
      expect(v.scenario).toBe(mercuryDay.scenario);
      expect(v.summary).toEqual('구름 아래 표면의 상대 열 신호 모형입니다. 궤도에서 실제로 재는 열은 구름 꼭대기에서 나옵니다.');
      expect(v.details).toEqual(expect.arrayContaining([
        {label:'대상',value:'구름 아래 표면(모형)'},
        {label:'궤도에서 본 열복사',value:'구름 꼭대기 · 약 −47 °C'},
      ]));
    }
    expect(thermalSignal('venus','day',1)).toBe(.95);
    expect(thermalSignal('venus','night',-1)).toBe(.95);
    expect(thermalSignal('venus','day',NaN)).toBeNull();
    for(const id of ['day','night'])expect(supportsSite('thermal','venus',getFeature('venus',id))).toBe(true);
    expect(supportsSite('thermal','venus',getFeature('venus','radar'))).toBe(false);
  });
  it('presents solar channels without an invented absolute temperature',()=>{
    const m=measure('thermal',sample('sun','euv'));
    expect(m.values).toHaveLength(0);expect(m.details.find(d=>d.label==='파장')?.value).toContain('17.1 nm');
    expect(m.kind).toBe('education_model');
  });
});
describe('Titan watershed classroom',()=>{
  const common={modelVersion:'titan-rain-v1',terrainId:'titan-basin-v1',cameraPreset:'basin-oblique-v1',eventTimeSec:12,comparisonId:'titan-example',renderMode:'webgl'} as const;
  it('appends Titan as a Saturn moon clear of the displayed rings and Enceladus orbit',()=>{
    const titan=BODY_BY_ID.titan,saturn=BODY_BY_ID.saturn,enceladus=BODY_BY_ID.enceladus;
    expect(BODIES.at(-1)).toBe(titan);
    expect(titan.parentId).toBe(saturn.id);
    expect(titan.orbit-titan.radius).toBeGreaterThan(saturn.radius*2.31);
    expect(titan.orbit-titan.radius).toBeGreaterThan(enceladus.orbit+enceladus.radius);
    expect(titan.instruments).toEqual(['optical']);
    expect(staticImage(titan,sample('titan','watershed'),DEFAULT_SETTINGS,'optical')).toBe('/exploration/previews/titan_globe.webp');
  });
  it('keeps the flight radar unavailable instead of returning the Venus profile',()=>{
    const world=sample('titan','watershed');
    expect(availability('optical',world).ok).toBe(true);
    expect(measure('optical',world).scenario).toBe('optical-v1');
    expect(availability('radar',world).ok).toBe(false);
    expect(measure('radar',world).scenario).toBe('unavailable');
    expect(measure('radar',world).values).toEqual([]);
  });
  it('creates two immutable, matching classroom records with separate candidates for evidence',()=>{
    const opticalData:TitanRainMeasurement={...common,channel:'optical',tracedPath:['headEast','junction','mouth','lake']};
    const radarData:TitanRainMeasurement={...common,channel:'radar',samples:titanRadarSamples(),scale:'relative-return-0-1'};
    const optical=measureTitanRain(opticalData)!;
    const radar=measureTitanRain(radarData)!;
    expect(optical.kind).toBe('education_model');expect(radar.kind).toBe('education_model');
    expect(optical.quality).toBe('valid');expect(radar.quality).toBe('valid');
    expect(optical.scenario).toBe('titan-watershed-v1');expect(radar.scenario).toBe(optical.scenario);
    expect(optical.values).toEqual([]);
    expect(radar.values).toEqual([radarData.samples.lake,radarData.samples.upland]);
    expect(radar.labels).toEqual(['호수 안쪽','거친 고지']);expect(radar.range).toEqual([0,1]);
    expect(radar.unit).toBe('상대 반사 신호');
    expect(optical.titanRain).toEqual(opticalData);
    expect(radar.titanRain).toEqual(radarData);
    expect(optical.titanRain).not.toBe(opticalData);
    expect(radar.titanRain).not.toBe(radarData);
    expect(radar.sourceIds).toContain('titan-ontario-vims');
    expect(optical.sourceIds).not.toContain('titan-ontario-vims');
    expect(SOURCES['titan-ontario-vims'].kind).toBe('public_observation');
    expect(measureTitanRain({...radarData,samples:{lake:NaN,upland:1}})).toBeNull();
  });
});
describe('radar',()=>{
  it('calculates a 10 microsecond vacuum range and uniform ice depths',()=>{
    expect(radarRangeKm(10)).toBeCloseTo(1.49896229);
    expect(radarRangeKm(10,1.78)).toBeCloseTo(1.49896229/1.78);
    expect(radarRangeKm(-2)).toBeNull();
  });
  it('rejects oblique incidence greater than 10 degrees',()=>{
    const normal:Vec3=[0,1,0], at=(angle:number):Vec3=>[Math.sin(angle*Math.PI/180),Math.cos(angle*Math.PI/180),0];
    expect(radarIncidenceValid(normal,at(8))).toBe(true);
    expect(radarIncidenceValid(normal,at(11))).toBe(false);
  });
  it('produces a 32-point profile with exact reversal and separate hypothetical ice echo',()=>{
    expect(radarProfile([.2,null,.4],true)).toEqual([.4,null,.2]);
    expect(moonProfile()).toHaveLength(32);expect(moonProfile(true)).toEqual(moonProfile().reverse());
    const a=measure('radar',sample('venus','radar')), b=measure('radar',sample('venus','radar_reverse'));
    expect(a.values).toHaveLength(32);expect(b.values).toEqual([...a.values].reverse());
    const ice=measure('radar',sample('europa','radar'));
    expect(ice.kind).toBe('hypothesis_reconstruction');expect(ice.labels).toHaveLength(32);
    expect(ice.details.some(d=>d.label==='추가 왕복 지연')).toBe(true);
  });
});
describe('spectrometry',()=>{
  it('registers synthetic curves for all four bodies with normalized reflection values',()=>{
    for(const id of ['uranus','neptune','mars','europa']){
      const m=measure('spectrometer',sample(id,'spectral'));
      expect(m.values).toHaveLength(41);expect(m.series).toHaveLength(2);expect(m.series?.every(v=>v.values.length===41)).toBe(true);expect(m.values.every(v=>v!==null&&v>=0&&v<=1)).toBe(true);
      expect(m.details.find(d=>d.label==='판독')?.value).toContain('후보');
    }
    expect(wavelengthMicrometers(1000,'nm')).toEqual(wavelengthMicrometers(1,'μm'));
  });
  it('holds classification when bands are missing',()=>{
    const s=spectrumValues('europa')!;
    expect(spectralCandidate('europa',s.wavelengths,s.values)).toBe('물얼음');
    expect(spectralCandidate('europa',s.wavelengths,s.values.map((v,i)=>s.wavelengths[i]<1.75?v:null))).toBeNull();
  });
});
describe('local field and particle measurements',()=>{
  it('decays dipole magnitude with inverse cube while preserving unit vector',()=>{
    const a=dipoleField('earth',[2,0,0],1)!,b=dipoleField('earth',[4,0,0],1)!;
    expect(a.magnitude/b.magnitude).toBeCloseTo(8);expect(Math.hypot(...b.direction)).toBeCloseTo(1);
    expect(dipoleField('earth',[.9,0,0],1)).toBeNull();
    expect(dipoleField('earth',[0,2,0],1)!.direction[1]).toBeLessThan(0);
  });
  it('gives the same field snapshot regardless of viewing camera and distinct sides',()=>{
    const day=sample('earth','day');
    const a=measure('magnetometer',day,{...DEFAULT_SETTINGS,globalField:true});
    const b=measure('magnetometer',{...day,camera:[0,200,-400],visible:false,aimed:false},{...DEFAULT_SETTINGS,globalField:true});
    const night=measure('magnetometer',sample('earth','night'),{...DEFAULT_SETTINGS,globalField:true});
    expect(a.values).toEqual(b.values);expect(a.boundarySide).toBe('day');expect(night.boundarySide).toBe('night');
    expect(magnetopauseRadius('earth',-1)).toBeGreaterThan(magnetopauseRadius('earth',1));
  });
  it('uses recorded spatial samples at each nominal 10 Hz slot while preserving region identity',()=>{
    const r=BODY_BY_ID.earth.radius;
    const start=sample('earth','inside',{ship:[2.6*r,0,0],surfaceDistance:1.6*r});
    const fixed=Array.from({length:30},(_,i)=>({...start,time:(i+1)/10}));
    const moving=fixed.map((w,i)=>({...w,ship:[(2.6+i*.075)*r,0,0] as Vec3,surfaceDistance:(1.6+i*.075)*r}));
    const stationary=measureParticleAcquisition(start,fixed);
    const evolved=measureParticleAcquisition(moving.at(-1)!,moving);
    expect(stationary.series).toEqual(measure('particle',start).series);
    expect(evolved.values).not.toEqual(stationary.values);
    expect(evolved.values).toEqual(moving.map((w,i)=>particleSamples(w).density[i]));
    expect(evolved.series?.every(series=>series.values.length===30)).toBe(true);
    expect(()=>measureParticleAcquisition(start,fixed.slice(1))).toThrow();
    expect(()=>measureParticleAcquisition(start,[...fixed.slice(1),{...start,ship:[9*r,0,0],surfaceDistance:8*r}])).toThrow();
  });
  it('classifies actual position and preserves a 30-sample distinct populations record independent of graphics',()=>{
    const r=BODY_BY_ID.earth.radius;
    const inside=sample('earth','inside',{ship:[2.6*r,0,0]}),outside=sample('earth','outside',{ship:[9*r,0,0],surfaceDistance:8*r});
    expect(particleRegion(inside)).toBe('inside');expect(particleRegion(outside)).toBe('outside');
    const a=particleSamples(inside), b=particleSamples(outside);
    expect(a.density).toHaveLength(30);expect(a.trappedEnergy).toHaveLength(30);
    const m=measure('particle',inside);
    expect(m.series?.map(series=>series.values)).toEqual([a.density,a.energy,a.trapped,a.trappedEnergy]);
    expect(Math.max(...a.density)).toBeLessThan(Math.min(...b.density));
    expect(Math.min(...a.trapped)).toBeGreaterThan(Math.max(...b.trapped));
    expect(particleSamples({...inside,camera:[400,1,3],aimed:false,visible:false,mode:4})).toEqual(a);
  });
});
describe('physical free fall',()=>{
  it('uses physical constants rather than scene-scale distance and returns same-height comparisons',()=>{
    const measured=['earth','moon','mars'].map(id=>measure('gravity',sample(id,'gravity'),DEFAULT_SETTINGS));
    expect(measured.map(m=>Math.round(m.experiment!.dropTime*100)/100)).toEqual([.64,1.57,1.04]);
    measured.forEach(m=>{
      expect(m.kind).toBe('physical_calculation');expect(m.experiment).toMatchObject({height:2,vacuum:true,initialSpeed:0});
      expect(m.values[0]).toBe(2);expect(m.values.at(-1)).toBe(0);
    });
  });
  it('returns a quarter of gravity at twice the center distance',()=>{
    const gm=BODY_BY_ID.earth.gm!,r=BODY_BY_ID.earth.physicalRadius!;
    expect(gravitationalAcceleration(gm,r,r)!/gravitationalAcceleration(gm,r,0)!).toBeCloseTo(.25);
    expect(dropTime(gm,r,-1)).toBeNull();
  });
});
