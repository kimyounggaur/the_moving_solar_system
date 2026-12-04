import { BODY_BY_ID, DEFAULT_SETTINGS, getFeature, INSTRUMENTS, IO_VOLCANO_SOURCE_IDS, TITAN_OPTICAL_SOURCE_IDS, TITAN_RADAR_SOURCE_IDS } from './catalog';
import type { Body, Feature, InstrumentId, Measurement, Settings, Vec3, WorldSample } from './types';
import { ioFeatureSignal, isIoVolcanoMeasurement, type IoVolcanoMeasurement } from './ioVolcano';
import { isTitanRainMeasurement, TITAN_SCENARIO, TITAN_POINTS, type TitanRainMeasurement } from './titanRain';
import { dipoleField, earthBoundary, earthInclination, earthMagneticSite, earthRelativePosition, magnetopauseRadius, pressureNose, pressureRegionName } from './earthMagnetic';
export { dipoleField, magnetopauseRadius } from './earthMagnetic';

const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const norm=(v:Vec3):number=>Math.hypot(...v);
const dot=(a:Vec3,b:Vec3):number=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const scale=(v:Vec3,s:number):Vec3=>[v[0]*s,v[1]*s,v[2]*s];
const unit=(v:Vec3):Vec3=>norm(v)>1e-12?scale(v,1/norm(v)):[0,0,0];
const clamp=(n:number,low=0,high=1)=>Math.min(high,Math.max(low,n));
const round=(v:number,places=4)=>Number(v.toFixed(places));
const isFiniteVector=(v:Vec3)=>v.every(Number.isFinite);
const has=(f:Feature|undefined,tag:string)=>f?.tags.includes(tag)??false;
const siteInstruments:readonly InstrumentId[]=['optical','thermal','radar','spectrometer'];

export type Availability = {ok:boolean; reason:string; action?:'approach'|'aim'};
const available:Availability={ok:true,reason:'관측 가능'};
const blocked=(reason:string, action?:Availability['action']):Availability=>({ok:false,reason,action});

export function supportsSite(id:InstrumentId,bodyId:string,feature:Feature|undefined) {
  if (!feature) return false;
  if(has(feature,'earth_magnetic')&&id!=='magnetometer')return false;
  switch(id) {
    case 'optical': return !has(feature,'gravity')&&!has(feature,'particle')&&!has(feature,'magnetosphere');
    case 'thermal': return bodyId==='sun'?has(feature,'solar_channel'):['day','night','hotspot','control','fissure','plume'].some(tag=>has(feature,tag));
    case 'radar': return has(feature,'radar');
    case 'spectrometer': return has(feature,'spectral');
    default: return true;
  }
}

export function availability(id:InstrumentId,world:WorldSample):Availability {
  const body=BODY_BY_ID[world.bodyId];
  if (!body) return blocked('관측할 천체를 선택하세요.');
  if(id==='radar'&&body.gaseous)return blocked('이 장비가 측정할 고체 표면이 없어요.');
  if (!body.instruments.includes(id))return blocked('이 천체의 장비 자료가 준비되지 않았어요.');
  if(!Number.isFinite(world.radius)||world.radius<=0||!isFiniteVector(world.ship)||!isFiniteVector(world.center)||!isFiniteVector(world.sun))return blocked('관측 위치를 다시 확인하세요.');
  const r=norm(sub(world.ship,world.center))/world.radius;
  if(!Number.isFinite(r)||r<=1)return blocked('천체 표면 밖으로 이동하세요.');
  if(id==='magnetometer'||id==='particle') {
    const limit=body.id==='earth'?35:body.id==='jupiter'?50:6;
    if (r>limit||!world.available)return blocked('계측 영역에 가까이 접근하세요.','approach');
    if(body.id==='earth'&&world.earthLesson) {
      const lesson=world.earthLesson,p=earthRelativePosition(world);
      if(lesson.moving)return blocked('관측점으로 이동 중');
      if(lesson.transitioning)return blocked('압력 전환이 끝난 뒤 스캔하세요.');
      if(!p)return blocked('관측 위치를 다시 확인하세요.');
      if(lesson.experiment==='inclination'&&id==='magnetometer'&&!earthInclination(p))return blocked('지구 가까이에서 자기장선을 추적할 수 있어요.');
      if(lesson.experiment==='pressure') {
        const site=earthMagneticSite('mag_pressure',lesson.sunDirection);
        if(!site||norm(sub(p,site))>.01||!lesson.comparisonId||Math.abs(lesson.noseRE-pressureNose(lesson.pressure))>1e-6)return blocked('고정 관측점에서 압력 전환을 완료하세요.');
      }
    }
    return available;
  }
  if(id==='gravity') {
    if(!(body.gm&&body.physicalRadius))return blocked('물리 상수 자료가 준비되지 않았어요.');
    return world.available?available:blocked('학습 실험을 할 천체 가까이 접근하세요.','approach');
  }
  if(siteInstruments.includes(id)){
    if(!world.available||!Number.isFinite(world.surfaceDistance)||world.surfaceDistance/world.radius>3.3||r>4.3+1e-8)return blocked('천체 가까이 접근하세요.','approach');
    if(!supportsSite(id,body.id,getFeature(body.id,world.featureId)))return blocked('이 장비로 관측할 지점을 선택하세요.','aim');
    if(!world.visible)return blocked('표적이 가려졌어요. 다른 위치에서 관측하세요.','approach');
    if(!world.aimed)return blocked('표적을 조준경 중앙에 맞추세요.','aim');
    if(id==='radar'&&world.targetNormal){
      const towardSensor=sub(sub(world.ship,world.center),scale(world.targetNormal,world.radius));
      if(!radarIncidenceValid(world.targetNormal,towardSensor))return blocked('수직에 가까운 방향(10° 이내)에서 다시 조준하세요.','aim');
    }
  }
  return available;
}

function base(id:InstrumentId,feature:Feature|undefined,scenario:string,summary:string):Measurement {
  return {
    title:INSTRUMENTS.find(item=>item.id===id)?.name??id,kind:'education_model',summary,unit:'',
    labels:[],values:[],sourceIds:feature?.sourceIds??[],details:[],scenario,
  };
}
function invalidMeasurement(id:InstrumentId,world:WorldSample,result:Availability):Measurement {
  return {...base(id,getFeature(world.bodyId,world.featureId),'unavailable',result.reason),quality:'missing'};
}
const detail=(label:string,value:string|number)=>({label,value:String(value)});
const formatVector=(v:Vec3)=>v.map(x=>x.toFixed(3)).join(', ');

function optical(world:WorldSample,s:Settings,body:Body,feature:Feature|undefined):Measurement {
  const hypothesis=body.id==='europa'&&s.hypothesis;
  const m=base('optical',feature,'optical-v1',hypothesis?'가설 보기의 유로파 장면을 기록합니다. 분출 위치·빈도는 확인되지 않았어요.':'가상 렌즈로 천체의 모습을 기록합니다. 확대 자체로 원본 그림의 해상도가 늘어나지는 않아요.');
  return {...m,kind:hypothesis?'hypothesis_reconstruction':'education_model',details:[
    detail('대상',body.name),detail('지점',feature?.name??'천체 표면'),detail('가상 거리',world.surfaceDistance.toFixed(3)+' U'),
    detail('확대 배율',clamp(s.zoom,1,8).toFixed(1)+'×'),detail('노출',clamp(s.exposure,-1,1)+' EV'),
    detail('초점',s.focus==='near'?'가까이':s.focus==='far'?'멀리':'자동'),detail('자료 유형',hypothesis?'가설 재현':'교육용 3D 모형'),
  ]};
}

/** Relative scalar fixture; no conversion from color channels into Kelvin. */
export function thermalSignal(bodyId:string,featureId:string|null,solarCosine:number):number|null {
  if (bodyId==='io')return ioFeatureSignal(featureId);
  if (bodyId==='enceladus')return featureId==='control' ? .16 : ['plume','fissure'].includes(featureId??'') ? .62 : null;
  if(!Number.isFinite(solarCosine))return null;
  if (bodyId==='mercury')return round(.10+.82*clamp(solarCosine));
  // Atmosphere redistributes and retains heat in the model; Venus is hot on both sides.
  if (bodyId==='venus')return (featureId==='day'||featureId==='night') ? .95 : null;
  if (bodyId==='moon')return round(.18+.54*clamp(solarCosine));
  return null;
}
function makeRelativeThermalMeasurement(feature:Feature|undefined,value:number|null):Measurement {
  return {...base('thermal',feature,'thermal-relative-v1','상대 열 신호를 같은 0~1 범례에서 비교하세요. 실제 절대 온도나 보정된 적외선 관측값은 아닙니다.'),
    labels:[feature?.name??'조준점'],values:[value],unit:'상대 열 신호',range:[0,1],quality:value===null?'missing':'valid',
    details:[detail('표본',feature?.name??'지형'),detail('상대 신호',value===null?'결측':value.toFixed(2)),detail('고정 범례','0 = 낮음, 1 = 높음'),detail('가정','열관성·실측 온도 보정 생략')],
  };
}
/** The classroom uses its own local target visibility, independent of flight range and aim. */
export function measureIoVolcano(data:IoVolcanoMeasurement):Measurement|null {
  if(!isIoVolcanoMeasurement(data))return null;
  const feature=getFeature('io',data.featureId);
  if(!feature)return null;
  const value=ioFeatureSignal(data.featureId);
  const measurement=makeRelativeThermalMeasurement(feature,value);
  return {
    ...measurement,sourceIds:IO_VOLCANO_SOURCE_IDS,ioVolcano:{...data},
    details:[...measurement.details,detail('재현 시각',data.plumeTimeSec.toFixed(1)+'초'),detail('자료 유형','여러 관측을 참고한 교육용 재현')],
  };
}
/** Titan's paired classroom surfaces have a fixed scene, not the flight radar's range/altimetry profile. */
export function measureTitanRain(data:TitanRainMeasurement):Measurement|null {
  if(!isTitanRainMeasurement(data))return null;
  const feature=getFeature('titan','watershed');
  const details=[
    detail('재현 시각',data.eventTimeSec+'초 (하구 도달)'),
    detail('관측 방식',data.renderMode==='webgl'?'3D':data.renderMode==='2d'?'간소화 보기':'텍스트 관측'),
    detail('자료 유형','여러 지역의 관측을 한 경로로 구성한 교육용 장면입니다.'),
  ];
  if(data.channel==='optical') {
    return {...base('optical',feature,TITAN_SCENARIO,'상류에서 합류점과 하구를 거쳐 호수까지 연결되는 경로를 직접 짚은 기록입니다.'),
      title:'타이탄 광학 경로 기록',quality:'valid',sourceIds:TITAN_OPTICAL_SOURCE_IDS,
      titanRain:{...data,tracedPath:[...data.tracedPath]},
      details:[detail('추적 경로',data.tracedPath.map(id=>TITAN_POINTS[id].name).join(' → ')),...details],
    };
  }
  const {lake,upland}=data.samples;
  return {...base('radar',feature,TITAN_SCENARIO,'매끄러운 호수 표면과 거친 고지의 상대 반사 신호를 비교한 교육용 예시입니다. 레이더 밝기만으로 성분을 판정할 수 없습니다.'),
    title:'타이탄 레이더 비교 기록',quality:'valid',sourceIds:TITAN_RADAR_SOURCE_IDS,
    unit:'상대 반사 신호',labels:['호수 안쪽','거친 고지'],values:[lake,upland],range:[0,1],
    titanRain:{...data,samples:{...data.samples}},
    details:[detail('호수 안쪽',lake.toFixed(2)),detail('거친 고지',upland.toFixed(2)),detail('고정 범례','0 = 약한 신호, 1 = 강한 신호'),...details],
  };
}

function thermal(world:WorldSample,body:Body,feature:Feature|undefined):Measurement {
  if(body.id==='sun') {
    const euv=feature?.id==='euv';
    return {...base('thermal',feature,'solar-channel-example-v1','가시광과 극자외선은 서로 다른 태양 구조를 보여 주는 채널입니다. 이 화면은 관측 원리 모형입니다.'),
      details:[detail('채널',euv?'극자외선 예시':'가시광 예시'),detail('파장',euv?'17.1 nm (AIA 171 Å 채널 예)':'617.3 nm (HMI 채널 예)'),detail('기기',euv?'SDO / AIA':'SDO / HMI'),detail('관측 시각','실측 이미지가 아닌 모형'),detail('수치 단위','온도값 없음')],
    };
  }
  const sunDir=unit(sub(world.sun,world.center));
  const cos=dot(unit(world.targetNormal??sub(world.ship,world.center)),sunDir);
  const value=thermalSignal(body.id,feature?.id??null,cos);
  const result=makeRelativeThermalMeasurement(feature,value);
  if(body.id==='venus'&&value!==null)return {...result,details:[...result.details,detail('모형 조건','두꺼운 대기 · 낮과 밤 모두 높은 상대 열 신호')]};
  return result;
}

const SPEED_OF_LIGHT=299792458;
/** Vacuum or specified uniform medium, round-trip delay (microseconds) -> km. */
export function radarRangeKm(delayMicroseconds:number,refractiveIndex=1):number|null {
  if(!Number.isFinite(delayMicroseconds)||delayMicroseconds<0||!Number.isFinite(refractiveIndex)||refractiveIndex<1)return null;
  return SPEED_OF_LIGHT*delayMicroseconds*1e-6/(2*refractiveIndex*1000);
}

export function radarIncidenceValid(normal:Vec3,rayTowardSensor:Vec3,maxAngle=10):boolean {
  if(norm(normal)<1e-12||norm(rayTowardSensor)<1e-12)return false;
  const angle=Math.acos(clamp(dot(unit(normal),unit(rayTowardSensor)),-1,1))*180/Math.PI;
  return angle<=maxAngle+1e-8;
}
// The 32 sample heights are the exact Y values of the authored Venus model's
// RadarSample_01…32 anchors. They are model U, not Magellan heights.
export const VENUS_PROFILE=[.22689,.32081,.25179,.08507,.25265,.20633,.20714,.22178,.31190,.32213,.37849,.38737,.38953,.36829,.13007,.37933,.25613,.52105,.48538,.27501,.16176,.25484,.23429,.32927,.57599,.17445,.20997,.44868,.49639,.39402,.41541,.25094] as const;

const MOON_HEIGHTS={rimA:.22322,rimB:.17060,floor:-.49588};
/** A smooth illustrative sample path matching the authored crater floor/rim anchors. */
export function moonProfile(reverse=false):number[] {
  const values=Array.from({length:32},(_,i)=>{
    if(i<=15)return round(MOON_HEIGHTS.floor+(MOON_HEIGHTS.rimA-MOON_HEIGHTS.floor)*(1-i/15)**2.2,5);
    return round(MOON_HEIGHTS.floor+(MOON_HEIGHTS.rimB-MOON_HEIGHTS.floor)*((i-16)/15)**2.2,5);
  });
  return reverse?values.reverse():values;
}
export function radarProfile(values:readonly (number|null)[],reverse=false):(number|null)[] {
  const result=[...values];
  return reverse?result.reverse():result;
}
function gaussian(x:number,center:number,width:number):number {return Math.exp(-.5*((x-center)/width)**2);}
function radar(body:Body,feature:Feature|undefined):Measurement {
  const m=base('radar',feature,'radar-relative-v1','가상 기준면에 대한 상대 높이를 비교합니다. 절대 고도나 실제 레이더 영상 강도가 아닙니다.');
  if(body.id==='europa'){
    const index=1.78, surfaceDelay=6, interfaceDelay=18, additional=interfaceDelay-surfaceDelay;
    const depth=radarRangeKm(additional,index) ?? 0;
    return {...m,title:'가정한 얼음층에서의 반사',kind:'hypothesis_reconstruction',scenario:'radar-europa-echo-v1',summary:'가정한 얼음층 단면에서 표면 에코 이후의 추가 지연을 비교합니다. 실제 내부 구조·해양 깊이를 확정할 수 없습니다.',
      labels:Array.from({length:32},(_,i)=>i+' μs'),values:Array.from({length:32},(_,i)=>round(.035+.9*gaussian(i,surfaceDelay,.8)+.48*gaussian(i,interfaceDelay,1.1))),unit:'상대 반사 신호',range:[0,1],
      details:[detail('표면 에코',surfaceDelay+' μs'),detail('후속 에코',interfaceDelay+' μs'),detail('추가 왕복 지연',additional+' μs'),detail('가정한 굴절률',index),detail('모형 예시 깊이',depth.toFixed(3)+' km (가정값)'),detail('표시 기준','동일한 균일 얼음과 수직 반사 가정')],
    };
  }
  const reverse=has(feature,'reverse')||feature?.id==='rim_b';
  const values=radarProfile(body.id==='moon'?moonProfile():VENUS_PROFILE,reverse);
  const depth=(MOON_HEIGHTS.rimA+MOON_HEIGHTS.rimB)/2-MOON_HEIGHTS.floor;
  return {...m,labels:values.map((_,i)=>String(i+1)),values,unit:'상대 높이 (U)',range:body.id==='moon'?[-.6,.65]:[0,.65],
    details:[
      detail('표본 수',32),detail('경로',reverse?'B → A':'A → B'),detail('기준면','교육용 지형의 가상 기준면'),
      ...(body.id==='moon'?[detail('크레이터 깊이 모형',depth.toFixed(3)+' U'),detail('바닥 높이',MOON_HEIGHTS.floor+' U')]:[detail('자료','절차형 산악 지형')]),
      detail('진공 거리 검산','10 μs → '+radarRangeKm(10)!.toFixed(2)+' km'),detail('입사각','수직 반사 근사'),
    ],
  };
}

type SpectralBand={center:number;width:number;depth:number};
type SpectrumModel={candidate:string;bands:readonly SpectralBand[];base:number;slope:number};
const spectrumModels:Record<string,SpectrumModel>={
  uranus:{candidate:'메탄',base:.74,slope:-.06,bands:[{center:.89,width:.045,depth:.25},{center:1.70,width:.065,depth:.36},{center:2.30,width:.09,depth:.34}]},
  neptune:{candidate:'메탄',base:.68,slope:-.045,bands:[{center:.89,width:.045,depth:.29},{center:1.70,width:.065,depth:.41},{center:2.30,width:.09,depth:.37}]},
  mars:{candidate:'산화철 관련 물질',base:.37,slope:.17,bands:[{center:.53,width:.055,depth:.14},{center:.89,width:.115,depth:.23}]},
  europa:{candidate:'물얼음',base:.84,slope:-.04,bands:[{center:1.50,width:.10,depth:.32},{center:2.02,width:.13,depth:.47}]},
};
export function wavelengthMicrometers(value:number,units:'nm'|'μm'):number {return units==='nm'?value/1000:value;}
export function spectrumValues(bodyId:string):{wavelengths:number[];values:number[];model:SpectrumModel}|null {
  const model=spectrumModels[bodyId];
  if(!model)return null;
  const wavelengths=Array.from({length:41},(_,i)=>round(.40+i*.05,2));
  const values=wavelengths.map(x=>round(clamp(model.base+model.slope*(x-.40)-model.bands.reduce((sum,b)=>sum+b.depth*gaussian(x,b.center,b.width),0))));
  return {wavelengths,values,model};
}
/** Require valid samples in at least two separate reference bands before suggesting a candidate. */
export function spectralCandidate(bodyId:string,wavelengths:readonly number[],values:readonly (number|null)[]):string|null {
  const model=spectrumModels[bodyId];
  if(!model||wavelengths.length!==values.length)return null;
  const bands=model.bands.filter(b=>{
    const nearby=values.filter((v,i)=>Math.abs(wavelengths[i]-b.center)<=b.width&&v!==null&&Number.isFinite(v));
    const shoulders=values.filter((v,i)=>Math.abs(wavelengths[i]-b.center)>b.width*1.35&&Math.abs(wavelengths[i]-b.center)<=b.width*3&&v!==null&&Number.isFinite(v));
    return nearby.length>0&&shoulders.length>0&&Math.max(...shoulders as number[])-Math.min(...nearby as number[])>b.depth*.3;
  });
  return bands.length>=2?model.candidate:null;
}
function spectrum(body:Body,feature:Feature|undefined):Measurement {
  const measured=spectrumValues(body.id);
  if(!measured)return base('spectrometer',feature,'spectral-unavailable','분광 자료를 사용할 수 없어요.');
  const candidate=spectralCandidate(body.id,measured.wavelengths,measured.values);
  const reference=measured.wavelengths.map(x=>round(clamp(.73-measured.model.bands.reduce((total,band)=>total+band.depth*.82*gaussian(x,band.center,band.width*1.06),0))));
  return {...base('spectrometer',feature,'synthetic-reflectance-v1','파장별 흡수 골을 비교하여 가능한 물질 후보를 좁힐 수 있어요. 합성 곡선이며 화면색만으로 물질을 확정하지 않습니다.'),
    labels:measured.wavelengths.map(x=>x.toFixed(2)+' μm'),values:measured.values,unit:'정규화 반사율',range:[0,1],
    series:[{name:'표본 합성 곡선',unit:'정규화 반사율',values:measured.values},{name:measured.model.candidate+' 합성 참조',unit:'정규화 반사율',values:reference}],
    details:[detail('파장 범위','0.40–2.40 μm'),detail('특징 구간',measured.model.bands.map(b=>b.center.toFixed(2)+' μm').join(', ')),detail('판독',candidate?candidate+' 후보 (예시)':'판독 보류'),detail('자료 유형','교육용 합성 곡선'),detail('참조','등록한 자료 카드와 비교')],
  };
}

export function sunSide(world:WorldSample):'day'|'night' {
  return dot(sub(world.ship,world.center),sub(world.sun,world.center))>=0?'day':'night';
}

function earthLessonMeasurement(world:WorldSample):Measurement {
  const lesson=world.earthLesson!,p=earthRelativePosition(world);
  const unavailable=()=>invalidMeasurement('magnetometer',world,blocked('유효한 자기장 표본 위치가 필요해요.'));
  if(!p)return unavailable();
  const common={modelVersion:'earth-mag-lesson-v1' as const,siteId:world.featureId,shipRE:p,radiusRE:norm(p)};
  if(lesson.experiment==='pressure') {
    const sunDirection=lesson.sunDirection;
    const field=sunDirection&&earthBoundary(p,sunDirection,lesson.noseRE);
    if(!field||!sunDirection||lesson.transitioning)return unavailable();
    return {
      ...base('magnetometer',undefined,'earth-mag-pressure-v1','같은 고정 우주선에서 태양풍 압력에 따라 달라지는 경계를 비교합니다. 거리는 학습용 모형값입니다.'),
      sourceIds:['earth-magnetosphere','earth-magnetic-pressure'],quality:'valid',boundarySide:'day',
      labels:['우주선 중심 거리','현재 경계 거리'],values:[field.radiusRE,field.boundaryRE],unit:'R_E',
      earthMagnetic:{...common,experiment:'pressure',pressureLevel:lesson.pressure,boundaryRE:field.boundaryRE,boundaryRegion:field.boundaryRegion,sunDirection:unit(sunDirection),comparisonId:lesson.comparisonId},
      details:[detail('태양풍 압력',lesson.pressure==='normal'?'보통':'높음'),detail('우주선 중심 거리',field.radiusRE.toFixed(2)+' R_E'),detail('태양 쪽 경계',field.boundaryRE.toFixed(2)+' R_E'),detail('경계와의 거리 차',field.deltaRE.toFixed(2)+' R_E'),detail('경계 위치',pressureRegionName(field.boundaryRegion)),detail('자료 유형','교육용 모형')],
    };
  }
  const local=earthInclination(p);
  if(!local)return unavailable();
  // A named preset is credited only when the actual sample still occupies it.
  const site=earthMagneticSite(world.featureId);
  const siteId=site&&norm(sub(p,site))<=.01?world.featureId:null;
  return {
    ...base('magnetometer',undefined,'earth-mag-inclination-v1','같은 중심 거리에서 현지 수평면을 기준으로 복각을 비교합니다. 상대 벡터는 교육용 쌍극자 모형으로 계산합니다.'),
    sourceIds:['earth-magnetic-inclination'],quality:'valid',boundarySide:sunSide(world),
    labels:['Bₓ','Bᵧ','Bz'],values:local.fieldRelative,unit:'상대 자기장 성분',
    earthMagnetic:{...common,siteId,experiment:'inclination',magLatitudeDeg:local.magLatitudeDeg,magLongitudeDeg:local.magLongitudeDeg,inclinationDeg:local.inclinationDeg,fieldRelative:local.fieldRelative},
    details:[detail('지점',siteId?getFeature('earth',siteId)?.name??'자유 관측':'자유 관측'),detail('중심 거리',local.radiusRE.toFixed(2)+' R_E'),detail('자기위도',local.magLatitudeDeg.toFixed(1)+'°'),detail('복각',(Math.abs(local.inclinationDeg)<.05?0:local.inclinationDeg).toFixed(1)+'°'),detail('상대 세기',norm(local.fieldRelative).toFixed(4)),detail('단위 방향 (XYZ)',formatVector(local.direction)),detail('자료 유형','교육용 모형')],
  };
}
function magnetometer(world:WorldSample,body:Body,settings:Settings):Measurement {
  if(body.id==='earth'&&world.earthLesson)return earthLessonMeasurement(world);
  const relative=sub(world.ship,world.center);
  const field=dipoleField(body.id,relative,world.radius);
  if(!field)return invalidMeasurement('magnetometer',world,blocked('유효한 자기장 표본 위치가 필요해요.'));
  const side=sunSide(world);
  const edge=magnetopauseRadius(body.id,side==='day'?1:-1);
  const sources=[body.id==='earth'?'earth-magnetosphere':'jupiter-field'];
  return {...base('magnetometer',undefined,'dipole-and-boundary-v1','우주선 위치에서 계산한 상대 자기장 벡터와 전역 경계 모형입니다. 자력선과 태양풍은 다른 물리량을 나타냅니다.'),
    sourceIds:sources,boundarySide:side,labels:['Bₓ','Bᵧ','Bz'],values:field.vector.map(v=>round(v,7)),unit:'상대 자기장 성분',
    details:[detail('상대 세기',field.magnitude.toExponential(3)),detail('단위 방향 (XYZ)',formatVector(field.direction)),detail('위치 (중심 기준 U)',formatVector(relative)),detail('태양 기준',side==='day'?'낮 쪽':'밤 쪽'),detail('경계 모델',side==='day'?'태양 쪽 압축':'반대쪽 긴 꼬리'),detail('축척','몸체 반지름 R'),detail('가상 경계 거리',edge+' R'),detail('전역 보기',settings.globalField?'켜짐':'꺼짐'),detail('그림 축척','전역 선은 가독성용 압축 모형'),detail('측정 기준','우주선 위치 · 카메라 독립')],
  };
}

export function particleRegion(world:WorldSample):'wind'|'outside'|'inside'|'radiation' {
  if(world.bodyId==='sun')return 'wind';
  if(world.bodyId==='jupiter')return 'radiation';
  if(world.bodyId==='earth'&&world.earthLesson?.experiment==='pressure'&&world.earthLesson.sunDirection) {
    const p=earthRelativePosition(world);
    const boundary=p&&earthBoundary(p,world.earthLesson.sunDirection,world.earthLesson.noseRE);
    if(boundary)return boundary.boundaryRegion==='outside'?'outside':'inside';
  }
  const relative=sub(world.ship,world.center), cosine=dot(unit(relative),unit(sub(world.sun,world.center)));
  return norm(relative)/world.radius<=magnetopauseRadius(world.bodyId,cosine)?'inside':'outside';
}

function seedFor(world:WorldSample,region:string):number {
  // Fixed integer hash of scene cell + region. No graphics quality or view dependence.
  const cell=world.ship.map((v,i)=>Math.floor((v-world.center[i])/(world.radius*.5)));
  let seed=2166136261;
  for(const ch of [world.bodyId,region,...cell].join(':'))seed=Math.imul(seed^ch.charCodeAt(0),16777619);
  return seed>>>0;
}
function rng(seed:number) {
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}
const PARTICLES={
  wind:{density:.80,energy:.59,trapped:.04,trappedEnergy:.11,label:'태양 근처 태양풍'},
  outside:{density:.47,energy:.45,trapped:.08,trappedEnergy:.22,label:'지구 자기권 바깥'},
  inside:{density:.14,energy:.35,trapped:.52,trappedEnergy:.69,label:'지구 자기권 안'},
  radiation:{density:.21,energy:.48,trapped:.86,trappedEnergy:.91,label:'목성 포획 입자 영역'},
} as const;
export function particleSamples(world:WorldSample) {
  const region=particleRegion(world),profile=PARTICLES[region],random=rng(seedFor(world,region));
  const samples=(base:number)=>Array.from({length:30},()=>round(clamp(base+(random()-.5)*.075)));
  return {region,profile,density:samples(profile.density),energy:samples(profile.energy),trapped:samples(profile.trapped),trappedEnergy:samples(profile.trappedEnergy)};
}
const mean=(values:readonly number[])=>values.reduce((sum,v)=>sum+v,0)/values.length;
const sampleBounds=(values:readonly number[])=>Math.min(...values).toFixed(3)+'–'+Math.max(...values).toFixed(3);
function particles(world:WorldSample,sample=particleSamples(world),acquired=false):Measurement {
  const fromSun=unit(sub(world.ship,world.sun));
  return {...base('particle',undefined,'relative-particle-v1','태양풍 유입 지수와 포획 입자 지수는 별개의 성분입니다. 이 값은 실제 방사선량이나 실시간 관측값이 아닙니다.'),
    sourceIds:world.bodyId==='jupiter'?['jupiter-field']:['solar-wind','earth-magnetosphere'],
    labels:Array.from({length:30},(_,i)=>((i+1)/10).toFixed(1)+' s'),values:sample.density,unit:'상대 입자 지수',range:[0,1],
    series:[
      {name:'태양풍 유입 밀도',unit:'상대 입자 지수',values:sample.density},
      {name:'태양풍 상대 에너지',unit:'상대 입자 지수',values:sample.energy},
      {name:'포획 입자 지수',unit:'상대 입자 지수',values:sample.trapped},
      {name:'포획 입자 에너지',unit:'상대 입자 지수',values:sample.trappedEnergy},
    ],
    details:[detail('영역',sample.profile.label),detail('태양풍 밀도 평균',mean(sample.density).toFixed(3)),detail('태양풍 밀도 범위',sampleBounds(sample.density)),
      detail('태양풍 상대 에너지',mean(sample.energy).toFixed(3)),detail('태양풍 에너지 범위',sampleBounds(sample.energy)),detail('포획 입자 지수',mean(sample.trapped).toFixed(3)),detail('포획 입자 지수 범위',sampleBounds(sample.trapped)),detail('포획 입자 에너지',mean(sample.trappedEnergy).toFixed(3)),detail('포획 입자 에너지 범위',sampleBounds(sample.trappedEnergy)),detail('태양풍 방향 (XYZ)',formatVector(fromSun)),detail('표본 수','30개 / 3초 (10 Hz)'),detail('표본 방식',acquired?'0.1초마다 기록한 우주선 위치에 기반한 모의 신호':'시나리오와 위치 셀을 기준으로 고정된 모의 신호'),
      ...(sample.region==='radiation'?[detail('환경','목성 근처에 포획된 고에너지 입자가 많은 환경 모형')]:[])],
  };
}


/**
 * Combine 30 classroom samples, one at each nominal 0.1-second slot. Every
 * spatial snapshot chooses its own deterministic sequence, then contributes
 * the value for its slot index; the same stationary location reproduces
 * the single-point comparison fixture. Never combine different regions.
 */
export function measureParticleAcquisition(world:WorldSample,snapshots:readonly WorldSample[]):Measurement {
  if(snapshots.length!==30)throw new Error('30개 입자 표본을 확보한 뒤 다시 계측하세요.');
  if(!availability('particle',world).ok)throw new Error('입자 계측 위치를 확인하세요.');
  const region=particleRegion(world);
  if(snapshots.some(s=>s.bodyId!==world.bodyId||!availability('particle',s).ok||particleRegion(s)!==region)) {
    throw new Error('계측 중 입자 영역이 바뀌었어요. 다시 시작하세요.');
  }
  const measured=snapshots.map(particleSamples);
  const slotValues=(channel:'density'|'energy'|'trapped'|'trappedEnergy')=>measured.map((s,i)=>s[channel][i]);
  return particles(world,{region,profile:PARTICLES[region],density:slotValues('density'),energy:slotValues('energy'),trapped:slotValues('trapped'),trappedEnergy:slotValues('trappedEnergy')},true);
}

export function gravitationalAcceleration(gm:number,radius:number,height:number):number|null {
  if(![gm,radius,height].every(Number.isFinite)||gm<=0||radius<=0||height<0)return null;
  return gm/(radius+height)**2;
}
export function dropTime(gm:number,radius:number,height:number):number|null {
  const g=gravitationalAcceleration(gm,radius,height);
  return g===null?null:Math.sqrt(2*height/g);
}
function gravity(body:Body,feature:Feature|undefined,s:Settings):Measurement {
  const height=clamp(Number.isFinite(s.height)?s.height:DEFAULT_SETTINGS.height,1,5);
  const g=gravitationalAcceleration(body.gm!,body.physicalRadius!,height)??0;
  const time=dropTime(body.gm!,body.physicalRadius!,height)??0;
  const t=Array.from({length:21},(_,i)=>time*i/20);
  const states=t.map(v=>round(Math.max(0,height-.5*g*v*v)));
  return {...base('gravity',feature,'vacuum-drop-si-v1','같은 물체를 진공에서 정지 상태로 놓습니다. 실제 물리 반지름과 GM을 사용한 짧은 낙하 계산입니다.'),
    kind:'physical_calculation',quality:'valid',experiment:{initialSpeed:0,vacuum:true,dropTime:time,height},sourceIds:body.id==='moon'?['jpl-satellites','nasa-fall']:['jpl-parameters','jpl-gm','nasa-fall'],
    labels:t.map(v=>v.toFixed(3)+' s'),values:states,unit:'남은 높이 (m)',range:[0,height],
    details:[detail('천체',body.name),detail('물리 높이',height+' m'),detail('초기 속도','0 m/s'),detail('조건','진공, 동일 물체 및 초기 조건'),detail('중력 가속도',g.toFixed(3)+' m/s²'),detail('도달 시간',time.toFixed(3)+' s'),detail('물리 반지름',body.physicalRadius!+' m'),detail('GM',body.gm!.toExponential(6)+' m³/s²'),detail('자유낙하','공전 중인 기체 내부 가속도계는 자유낙하 상태에서 거의 0을 느껴요.')],
  };
}

/** Produce an immutable classroom snapshot of the supplied world, independent of rendering. */
export function measure(id:InstrumentId,world:WorldSample,settings:Settings=DEFAULT_SETTINGS):Measurement {
  const result=availability(id,world);
  if(!result.ok)return invalidMeasurement(id,world,result);
  const body=BODY_BY_ID[world.bodyId],feature=getFeature(world.bodyId,world.featureId);
  switch(id) {
    case 'optical':return optical(world,settings,body,feature);
    case 'thermal':return thermal(world,body,feature);
    case 'radar':return radar(body,feature);
    case 'spectrometer':return spectrum(body,feature);
    case 'magnetometer':return magnetometer(world,body,settings);
    case 'particle':return particles(world);
    case 'gravity':return gravity(body,feature,settings);
  }
}
