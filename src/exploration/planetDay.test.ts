import {describe,it,expect} from 'vitest';
import {advancePassage,advancePlanetDay,buildPlanetDayMeasurement,daySample,flagAngleDeg,isPlanetDayMeasurement,
  measurePlanetDay,nextPlanetDayStep,orbitPoint,passageStatus,passageSun,passageTrace,planetDayGauge,planetDayGuideKey,
  planetDayPairReady,planetDayStatus,planetDayStepLabel,PLANET_DAY_CONFIG,skyStripSun,type PlanetDayFlag,type PlanetDayPlanet,
} from './planetDay';
import {PLANET_DAY_TEXT} from './planet-day-texts';

const near=(actual:number,expected:number,tolerance=.1)=>expect(Math.abs(actual-expected)).toBeLessThanOrEqual(tolerance);
const data=(planet:PlanetDayPlanet,day:number,flag:PlanetDayFlag='A')=>buildPlanetDayMeasurement(planet,day,flag)!;
const mercury=(day:number,flag:PlanetDayFlag='A')=>data('mercury',day,flag);

describe('planetDay classroom',()=>{
  it('presets label each Mercury flag using its mean solar direction',()=>{
    const labels={A:['한낮','해넘이','한밤','해돋이','한낮'],B:['해넘이','한밤','해돋이','한낮','해넘이'],C:['해돋이','한낮','해넘이','한밤','해돋이']};
    for(const flag of ['A','B','C'] as const) expect(PLANET_DAY_CONFIG.mercury.steps.map(day=>planetDayStepLabel('mercury',flag,day).split(' ')[1])).toEqual(labels[flag]);
  });
  it('stops exactly at every preset with fixed rates and capped time step',()=>{
    for(const hz of [30,60,120]){
      let day=0,stopped=false,frames=0;
      do{const next=advancePlanetDay('mercury',day,1/hz);day=next.day;stopped=next.stopped;frames++;}
      while(!stopped&&frames<30*hz);
      expect(day).toBe(44);near(frames/hz,11,1/hz);
    }
    expect(advancePlanetDay('mercury',176,1/60)).toEqual({day:176,stopped:true});
    expect(advancePlanetDay('mercury',0,30)).toEqual({day:.4,stopped:false});
    expect(nextPlanetDayStep('mercury',176)).toBe(0);
    let tau=-8,done=false,frames=0;
    do{const next=advancePassage(tau,1/60);tau=next.tau;done=next.stopped;frames++;}
    while(!done&&frames<1000);
    expect(tau).toBe(8);near(frames/60,16,.1);
  });
  it('draws the focused ellipse and spin at known points',()=>{
    for(const [day,x,y] of [[0,262,150],[22,127.5,42.6],[44,38,150.1],[88,262,149.7]]){
      const p=orbitPoint('mercury',day);near(p.cx,x);near(p.cy,y);
    }
    expect(['A','B','C'].map(flag=>flagAngleDeg('mercury',0,flag as PlanetDayFlag))).toEqual([180,270,90]);
    near(flagAngleDeg('mercury',44,'A'),90.10,.01);
    near(flagAngleDeg('mercury',88,'A'),.19,.01);
  });
  it('places the Sun above or below the horizon and uses the relative diameter',()=>{
    for(const [day,x,y,r] of [[0,150,22,9.10],[22,195.1,27.1,6.94],[44,270,92.1,5.99],[132,30,91.8,5.99]]){
      const sun=skyStripSun(daySample('mercury',day));near(sun.cx,x);near(sun.cy,y);near(sun.r,r);expect(sun.night).toBe(false);
    }
    const night=skyStripSun(daySample('mercury',88));near(night.cx,150);near(night.cy,106);expect(night.night).toBe(true);
  });
  it('draws the three passage viewpoints and the bounded S-shaped trace',()=>{
    const sun=passageSun('A',daySample('mercury',0,'A'));near(sun.cx,120);near(sun.cy,40);near(sun.r,26);
    near(passageSun('B',daySample('mercury',-8,'B')).cy,78.6);
    near(passageSun('B',daySample('mercury',-4.049,'B')).cy,106.7);
    near(passageSun('C',daySample('mercury',-4.049,'C')).cy,73.3);
    const trace=passageTrace('A');expect(trace).toHaveLength(65);
    near(trace[0].cx,108.6);near(trace[0].cy,114);near(trace[64].cx,131.4);near(trace[64].cy,74);
    near(Math.min(...trace.map(p=>p.cx)),103.3);near(Math.max(...trace.map(p=>p.cx)),136.7);
    for(let i=17;i<=48;i++)expect(trace[i].cx).toBeLessThan(trace[i-1].cx);
  });
  it('labels status, passage stage and fractional day using documented copy',()=>{
    const states=[[0,'0일째 · 한낮 · 해가 머리 위에 있어요'],[22,'22일째 · 낮 · 해가 서쪽 하늘로 내려가요'],[44,'44일째 · 해넘이 · 해가 서쪽 지평선에 있어요'],[88,'88일째 · 한밤 · 해는 땅 아래에 있어요'],[132,'132일째 · 해돋이 · 해가 동쪽 지평선에 있어요'],[150,'150일째 · 낮 · 해가 동쪽 하늘에서 올라가요']] as const;
    for(const [day,text] of states)expect(planetDayStatus('mercury',daySample('mercury',day))).toBe(text);
    const stages=[[0,'근일점 · 해가 가장 크게 보여요 (지름 1.73°)'],[-2,'근일점 2일 전 · 해가 뒤로 가고 있어요'],[2,'근일점 2일 뒤 · 해가 뒤로 가고 있어요'],[-6,'근일점 6일 전 · 해가 느려지고 있어요'],[6,'근일점 6일 뒤 · 해가 다시 앞으로 가요'],[-.3,'근일점 0.3일 전 · 해가 뒤로 가고 있어요'],[-8,'근일점 8일 전 · 해가 느려지고 있어요'],[-4,'근일점 4일 전 · 해가 뒤로 가고 있어요'],[4,'근일점 4일 뒤 · 해가 뒤로 가고 있어요'],[8,'근일점 8일 뒤 · 해가 다시 앞으로 가요']] as const;
    for(const [tau,text] of stages)expect(passageStatus(tau,daySample('mercury',tau))).toBe(text);
  });
  it('guides the same flag to the proper preceding or following date',()=>{
    const key=(flag:PlanetDayFlag,day:number,recorded:ReturnType<typeof mercury>[])=>planetDayGuideKey({planet:'mercury',flag,day,recorded});
    expect(key('A',0,[])).toEqual({key:'guideNoon'});expect(key('A',44,[])).toEqual({key:'guideFind'});
    expect(key('A',44,[mercury(0)])).toEqual({key:'guideSecond',targetDay:88});
    expect(key('A',100,[mercury(88)])).toEqual({key:'guideSecond',targetDay:176});
    expect(key('B',0,[mercury(132,'B')])).toEqual({key:'guideSecondBack',targetDay:44});
    expect(key('B',0,[mercury(0)])).toEqual({key:'guideFind'});
    expect(key('A',0,[mercury(0),mercury(88)])).toEqual({key:'guideCompare'});
    expect(planetDayPairReady('mercury','A',[mercury(0),mercury(88)])).toBe(true);
    expect(planetDayPairReady('mercury','A',[mercury(0),mercury(44)])).toBe(false);
    expect(planetDayPairReady('mercury','A',[mercury(0),mercury(44,'B')])).toBe(false);
    expect(planetDayPairReady('mercury','A',[mercury(88),mercury(176)])).toBe(true);
    expect(planetDayPairReady('mercury','B',[mercury(132,'B'),mercury(44,'B')])).toBe(true);
  });
  it('validates record coordinates and exact model quantities',()=>{
    const record=mercury(88);
    expect(isPlanetDayMeasurement(record)).toBe(true);expect(record.localTime).toBe('midnight');
    for(const patch of [{hourAngleDeg:record.hourAngleDeg+.001},{flagLongitudeDeg:10},{orbits:NaN},{rotations:0},{modelVersion:'old-version'}])expect(isPlanetDayMeasurement({...record,...patch})).toBe(false);
    expect(buildPlanetDayMeasurement('mercury',177,'A')).toBeNull();
    expect(buildPlanetDayMeasurement('mercury',88.5,'A')).toBeNull();
    expect(buildPlanetDayMeasurement('mercury',88,'D' as PlanetDayFlag)).toBeNull();
    const m=measurePlanetDay(record)!;
    expect(m).toMatchObject({title:'수성의 하루',kind:'education_model',scenario:'planet-day-v1',quality:'valid',unit:'°',labels:['해의 시간각']});
    expect(Math.abs(m.values[0]!)).toBe(180);
    expect(m.details.map(x=>x.value)).toEqual(['근일점을 지난 뒤 88일','A · 근일점에 한낮','한밤 · 해는 땅 아래','1.00바퀴','1.50바퀴','교육용 궤도·자전 모형']);
  });
  it('reuses the same orbital, daylight and flag geometry for retrograde Venus',()=>{
    const steps=PLANET_DAY_CONFIG.venus.steps;
    expect(steps.map(day=>planetDayStepLabel('venus','A',day).split(' ')[1])).toEqual(['해돋이','한낮','해넘이','한밤','해돋이']);
    expect(daySample('venus',0).sunSide).toBe('west');expect(daySample('venus',58).sunSide).toBe('east');
    for(const [day,x,y] of [[0,262,150],[58,144.3,38.1],[117,38.9,164.5]]){
      const p=orbitPoint('venus',day);near(p.cx,x);near(p.cy,y);
    }
    expect(flagAngleDeg('venus',0,'A')).toBe(270);near(flagAngleDeg('venus',29,'A'),227);near(flagAngleDeg('venus',58,'A'),184.1);
    const sun=skyStripSun(daySample('venus',0));near(sun.cx,270);near(sun.cy,92);near(sun.r,3.87);expect(sun.night).toBe(false);
    expect(planetDayGauge('venus',daySample('venus',58))).toBe('날짜 58일 · 자전 0.24바퀴(거꾸로) · 공전 0.26바퀴');
    expect(PLANET_DAY_TEXT.venusClouds(daySample('venus',58).cloudLaps)).toBe('구름은 그동안 14.5바퀴를 돌았어요');
    const states=[[0,'0일째 · 해돋이 · 해가 서쪽 지평선에 있어요'],[10,'10일째 · 낮 · 해가 서쪽 하늘에서 올라가요'],[29,'29일째 · 한낮 · 해가 머리 위에 있어요'],[45,'45일째 · 낮 · 해가 동쪽 하늘로 내려가요'],[58,'58일째 · 해넘이 · 해가 동쪽 지평선에 있어요'],[88,'88일째 · 한밤 · 해는 땅 아래에 있어요']] as const;
    for(const [day,text] of states)expect(planetDayStatus('venus',daySample('venus',day))).toBe(text);
  });
  it('uses two westward Venus sunrises and exact schema without Mercury evidence',()=>{
    const v=(day:number)=>data('venus',day);
    const key=(day:number,recorded:ReturnType<typeof v>[])=>planetDayGuideKey({planet:'venus',flag:'A',day,recorded});
    expect(key(0,[])).toEqual({key:'guideSunrise'});expect(key(29,[])).toEqual({key:'guideFindVenus'});
    expect(key(50,[v(0)])).toEqual({key:'guideSecondVenus',targetDay:117});expect(key(50,[v(117)])).toEqual({key:'guideSecondBack',targetDay:0});
    expect(key(0,[v(0),v(117)])).toEqual({key:'guideCompare'});
    expect(planetDayPairReady('venus','A',[v(0),v(117)])).toBe(true);expect(planetDayPairReady('venus','A',[v(0),v(58)])).toBe(false);
    expect(isPlanetDayMeasurement(v(117))).toBe(true);expect(v(117).localTime).toBe('sunrise');expect(v(117).sunSide).toBe('west');
    expect(buildPlanetDayMeasurement('venus',118,'A')).toBeNull();expect(buildPlanetDayMeasurement('venus',0,'B')).toBeNull();
    const m=measurePlanetDay(v(117))!;expect(m.title).toBe('금성의 하루');
    expect(m.details.map(x=>x.value)).toEqual(['처음 해돋이 뒤 117일','적도의 깃발','해돋이 · 해가 서쪽 지평선','0.52바퀴','0.48바퀴(거꾸로)','교육용 궤도·자전 모형']);
  });
});
