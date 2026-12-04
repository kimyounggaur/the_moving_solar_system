import { describe, expect, it } from 'vitest';
import { earthLitFraction, elongationDeg, litFraction, moonPhaseSample } from '../earth-moon.js';
import {
  MOON_PHASE_STEPS, MOON_PHASES_SOURCE_IDS,
  snapMoonDay, nextMoonStepDay, advanceMoonDay, litPath, moonDisc, earthDisc,
  orbitPoint, earthward, seenArc, flagPath, sightLine, observerPoint, moonLabelPoint, ghostMoonSteps, stripX, moonBand,
  buildMoonPhasesMeasurement, isMoonPhasesMeasurement, measureMoonPhases,
  formatHour, formatPercent, nearSideWord, moonStatus, moonSpoken, moonGuideKey,
  nightSpanText, evidenceCount, moonValueRows, moonTipText,
} from './moonPhases';
import type { MoonPhasesMeasurement } from './moonPhases';
import { MOON_PHASES_TEXT } from './moon-phases-texts';
import { SOURCES, getFeature } from './catalog';
import { recommendedActivity } from './activity-routing';

const sample = moonPhaseSample(7.4);
const record = (day:number) => buildMoonPhasesMeasurement(day)!;

describe('Moon phases lesson model', () => {
  it('registers the three source cards and the existing lunar day site',()=>{
    for (const id of MOON_PHASES_SOURCE_IDS) expect(SOURCES[id]?.id).toBe(id);
    expect(SOURCES['nssdc-moon']?.kind).toBe('physical_calculation');
    expect(recommendedActivity('moon')).toMatchObject({lesson:'moonPhases',featureId:'day',instrument:'optical'});
    expect(getFeature('moon','day')).toBeTruthy();
  });
  it('rounds derived scene days to the tenth-day grid with matching phase names',()=>{
    expect(MOON_PHASE_STEPS.map(step=>step.day)).toEqual([0,3.7,7.4,14.8,22.1,25.8]);
    for (const {id,day} of MOON_PHASE_STEPS) expect(moonPhaseSample(day).phase).toBe(id);
  });
  it('snaps days and finds the next strictly later scene',()=>{
    for (const [input,answer] of [[7.44,7.4],[-3,0],[99,29.5],[NaN,0]]) expect(snapMoonDay(input)).toBe(answer);
    for (const [input,answer] of [[0,3.7],[7.4,14.8],[25.8,29.5],[29.5,29.5]]) expect(nextMoonStepDay(input)).toBe(answer);
  });
  it('stops exactly at a scene at every frame rate without catching up after a slow frame',()=>{
    for (const rate of [30,60,120]) {
      let state={day:0,done:false}, frames=0;
      for (;!state.done&&frames<rate*5;frames++) state=advanceMoonDay(state.day,1/rate,3.7);
      expect(state).toEqual({day:3.7,done:true});
      expect(Math.abs(frames/rate-3.7)).toBeLessThanOrEqual(0.05);
    }
    expect(advanceMoonDay(1,5,3.7)).toEqual({day:1.1,done:false});
    expect(advanceMoonDay(3.65,0.1,3.7)).toEqual({day:3.7,done:true});
    expect(advanceMoonDay(1,-5,3.7)).toEqual({day:1,done:false});
  });
  it('draws illuminated discs whose path areas reproduce the model fractions',()=>{
    expect(litPath(10,0)).toEqual('M 0 -10 A 10 10 0 0 1 0 10 A 10 10 0 0 1 0 -10 Z');
    expect(litPath(10,180)).toEqual('M 0 -10 A 10 10 0 0 1 0 10 A 10 10 0 0 0 0 -10 Z');
    const fraction=(path:string,R:number)=>{
      const tokens=path.split(' ');
      const arcs=tokens.reduce<number[]>((acc,t,i)=>t==='A'?[...acc,i]:acc,[]);
      const rx=Number(tokens[arcs[1]+1]), sweep=Number(tokens[arcs[1]+5]);
      return (Math.PI*R*R/2 + (sweep===1?1:-1)*Math.PI*rx*R/2)/(Math.PI*R*R);
    };
    for(let e=0;e<=357;e+=3){
      const m=moonDisc(48,e), earth=earthDisc(48,e);
      expect(Math.abs(fraction(m.d,48)-litFraction(e))).toBeLessThanOrEqual(1e-9);
      expect(Math.abs(fraction(earth.d,48)-earthLitFraction(e))).toBeLessThanOrEqual(1e-9);
      expect(m.flip).toBe(e>=180);
      expect(earth.flip).toBe(e<180);
    }
  });
  it('places orbit points and the viewing direction using the single phase angle',()=>{
    for(const [day,x,y] of [[0,58,150],[3.7,87.4,220.8],[7.4,158.4,250],[14.8,258,149.3],[22.1,159,50],[25.8,87.9,78.7]]){
      const point=orbitPoint(elongationDeg(day));
      expect(Math.abs(point.cx-x)).toBeLessThanOrEqual(0.1);
      expect(Math.abs(point.cy-y)).toBeLessThanOrEqual(0.1);
    }
    for(const [angle,x,y] of [[0,1,0],[90,0,-1],[180,-1,0],[270,0,1]]){
      const p=earthward(angle);
      expect(Math.abs(p.x-x)).toBeLessThanOrEqual(1e-9);
      expect(Math.abs(p.y-y)).toBeLessThanOrEqual(1e-9);
    }
    expect(seenArc(0)).toEqual('M 0 -14.5 A 14.5 14.5 0 0 1 0 14.5');
    expect(flagPath(0)).toEqual('M 19 0 L 10 -5 L 10 5 Z');
    expect(sightLine(0)).toEqual({x1:143,y1:150,x2:69,y2:150});
    expect(observerPoint(0)).toEqual({cx:143,cy:150});
    expect(moonLabelPoint(0)).toEqual({x:58,y:127});
    expect(ghostMoonSteps(elongationDeg(7.4)).map(p=>p.id)).not.toContain('first-quarter');
    expect(ghostMoonSteps(358).map(p=>p.id)).not.toContain('new');
  });
  it('maps 24-hour strips and joins the wrapped moon band',()=>{
    for(const [h,x] of [[12,10],[18,85],[0,160],[6,235],[9,272.5]])expect(stripX(h)).toBe(x);
    const examples: [number,[number,number][]][]=[
      [7.4,[[10.2,160.2]]],[14.8,[[85.4,235.4]]],[0,[[235,310],[10,85]]],[3.7,[[272.6,310],[10,122.6]]],
    ];
    for(const [d,expected] of examples){
      const segments=moonBand(moonPhaseSample(d).riseHour);
      expect(segments.length).toBe(expected.length);
      segments.forEach(([a,b],i)=>{
        expect(Math.abs(a-expected[i][0])).toBeLessThanOrEqual(0.1);
        expect(Math.abs(b-expected[i][1])).toBeLessThanOrEqual(0.1);
      });
    }
  });
  it('accepts only measurements that match an exact day and model version',()=>{
    const v=record(7.4);
    expect(isMoonPhasesMeasurement(v)).toBe(true);
    expect(v.elongationDeg).toBeCloseTo(90.211,3);
    expect(v.litFraction).toBeCloseTo(0.50184,5);
    expect(v.antiSolarDeg).toBeCloseTo(89.789,3);
    expect(v.phase).toBe('first-quarter');
    expect(isMoonPhasesMeasurement(JSON.parse(JSON.stringify(v)))).toBe(true);
    expect(isMoonPhasesMeasurement({...v,litFraction:v.litFraction+1e-6})).toBe(false);
    expect(isMoonPhasesMeasurement({...v,phase:'full'})).toBe(false);
    expect(isMoonPhasesMeasurement({...v,modelVersion:'earth-moon-v0'})).toBe(false);
    expect(isMoonPhasesMeasurement({...v,riseHour:NaN})).toBe(false);
    expect(isMoonPhasesMeasurement({...v,day:7.44})).toBe(false);
    expect(isMoonPhasesMeasurement({})).toBe(false);
    expect(isMoonPhasesMeasurement(null)).toBe(false);
    for(const d of [7.44,29.6,-0.1,NaN,Infinity])expect(buildMoonPhasesMeasurement(d)).toBeNull();
    expect(record(0).phase).toBe('new');
    expect(isMoonPhasesMeasurement(record(29.5))).toBe(true);
  });
  it('builds a complete journal measurement with raw evidence copied, not rounded',()=>{
    const raw=record(7.4);
    const m=measureMoonPhases(raw);
    expect(m).toMatchObject({
      title:'달의 모양',kind:'education_model',scenario:'moon-phases-v1',quality:'valid',
      unit:'%',labels:['밝게 보이는 부분'],values:[50],sourceIds:MOON_PHASES_SOURCE_IDS,
      summary:'원 궤도 모형으로 계산한 달의 모양과 뜨고 지는 때입니다. 실제 값과 조금 다릅니다.',
    });
    expect(m?.details.map(d=>d.value)).toEqual(['삭에서 7.4일째','상현달','50%','언제나 절반','90°','90°','12시에 떠서 0시에 짐','교육용 원 궤도 모형']);
    expect(m?.moonPhases).toEqual(raw);
    expect(m?.moonPhases).not.toBe(raw);
    expect(measureMoonPhases({...raw,phase:'full'})).toBeNull();
  });
  it('formats Korean time, percentage and the local lunar hour words at exact boundaries',()=>{
    const hours:[number,string][]=[[18.17,'18시 10분'],[0,'0시'],[23.99,'0시'],[12.014,'12시'],[6.83,'6시 50분']];
    for(const [h,expected] of hours)expect(formatHour(h)).toBe(expected);
    expect(formatPercent(0.5018)).toBe('50%');
    const words:[number,string][]=[[0,'한밤'],[1.5,'밤'],[4.5,'해 뜰 무렵'],[7.5,'오전'],[12,'한낮'],[13.5,'오후'],[18,'해 질 무렵'],[19.5,'밤'],[22.5,'한밤']];
    for(const [h,expected] of words)expect(nearSideWord(h)).toBe(expected);
  });
  it('reports status and screen-reader sentences exactly as designed',()=>{
    expect(moonStatus(sample,'shape')).toBe('7.4일째 · 상현달 · 밝게 보이는 부분 50%');
    expect(moonStatus(sample,'sky')).toBe('7.4일째 · 상현달 · 12시에 떠서 0시에 져요');
    expect(moonStatus(sample,'face')).toBe('7.4일째 · 상현달 · 앞면 한가운데는 해 뜰 무렵');
    expect(moonStatus(moonPhaseSample(0),'shape')).toBe('0.0일째 · 삭 · 밝게 보이는 부분 0%');
    expect(moonStatus(moonPhaseSample(11.1),'shape')).toBe('11.1일째 · 차오르는 볼록한 달 · 밝게 보이는 부분 86%');
    expect(moonSpoken(sample,'shape')).toBe('7.4일째, 상현달. 지구에서 달의 50퍼센트가 밝게 보입니다. 달은 해에서 90도 벌어져 있습니다.');
    expect(moonSpoken(sample,'sky')).toBe('7.4일째, 상현달. 달은 12시에 떠서 18시에 남쪽 하늘 가장 높이 오르고 0시에 집니다. 밤에 볼 수 있는 시간은 6.0시간입니다.');
    expect(moonSpoken(sample,'face')).toBe('7.4일째, 상현달. 달 앞면의 한가운데는 해 뜰 무렵입니다. 달에서 본 지구는 50퍼센트가 밝게 보입니다.');
  });
  it('chooses the first applicable guide, and formats the night visibility span',()=>{
    expect(moonGuideKey({view:'shape',phase:'full',shadow:true})).toBe('guideShadowFull');
    expect(moonGuideKey({view:'shape',phase:'first-quarter',shadow:true})).toBe('guideShadow');
    expect(moonGuideKey({view:'shape',phase:'new',shadow:false})).toBe('guideNew');
    expect(moonGuideKey({view:'shape',phase:'full',shadow:false})).toBe('guideFull');
    expect(moonGuideKey({view:'shape',phase:'waxing-crescent',shadow:false})).toBe('guideShape');
    expect(moonGuideKey({view:'sky',phase:'new',shadow:false})).toBe('guideSkyNew');
    expect(moonGuideKey({view:'sky',phase:'full',shadow:false})).toBe('guideSky');
    expect(moonGuideKey({view:'face',phase:'new',shadow:true})).toBe('guideFace');
    expect(MOON_PHASES_TEXT.guideShape).toBe('달은 언제나 해 쪽 절반이 밝아요. 굵은 테(지구에서 보이는 쪽)와 밝은 절반이 겹치는 만큼만 보여요.');
    expect(MOON_PHASES_TEXT.noticeDuplicate).toBe('이미 기록한 날이에요. 다른 날을 골라 보세요.');
    expect(nightSpanText(sample)).toBe('18시부터 0시까지');
    expect(nightSpanText(moonPhaseSample(22.1))).toBe('0시부터 6시까지');
    expect(nightSpanText(moonPhaseSample(25.8))).toBe('3시부터 6시까지');
  });
  it('counts evidence by unique date and at least 40 percentage-point difference',()=>{
    for(const [days,count] of [
      [[],0],[[7.4],1],[[3.7,7.4],1],[[7.4,22.1],1],
      [[7.4,14.8],2],[[3.7,7.4,14.8],2],[[7.4,7.4],1],
    ] as [number[],number][]){
      expect(evidenceCount(days.map(record))).toBe(count);
    }
    expect(evidenceCount([{} as MoonPhasesMeasurement])).toBe(0);
  });
  it('builds all four value rows for the three views using the six scene samples',()=>{
    const scenes=MOON_PHASE_STEPS.map(step=>moonPhaseSample(step.day));
    expect(scenes.map(s=>moonValueRows(s,'shape',false)[1][1])).toEqual(['0%','15%','50%','100%','51%','15%']);
    expect(scenes.map(s=>moonValueRows(s,'sky',false)[0][1])).toEqual(['6시','9시','12시','18시','0시','3시']);
    expect(scenes.map(s=>moonValueRows(s,'sky',false)[3][1])).toEqual(['0.0시간','3.0시간','6.0시간','12.0시간','6.0시간','3.0시간']);
    expect(moonValueRows(sample,'face',false)).toEqual([['표식이 향하는 곳','언제나 지구'],['앞면 한가운데','해 뜰 무렵 (6시)'],['달에서 본 지구','밝은 부분 50%'],['달의 하루','29.5일']]);
    expect(moonValueRows(moonPhaseSample(0),'shape',false)[0][1]).toBe('삭 (보이지 않음)');
  });
  it('renders the specified contextual tips for each view',()=>{
    expect(moonTipText(sample,'shape',true)).toBe('그림자 방향과 벌어진 각 90°');
    expect(moonTipText(sample,'shape',false)).toBe('');
    expect(moonTipText(sample,'sky',false)).toMatch(/^밤에는 18시부터 0시까지 볼 수 있어요\./);
    expect(moonTipText(moonPhaseSample(0),'sky',false)).toMatch(/^해와 함께 뜨고 져서 보이지 않아요\./);
    expect(moonTipText(sample,'face',false)).toBe('달에서 보면 지구는 하늘의 같은 자리에 머물고, 지름이 달보다 3.7배 크게 보여요. 표식 반대쪽이 뒷면이에요.');
  });
});
