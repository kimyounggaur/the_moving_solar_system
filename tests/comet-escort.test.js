import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RULER, COMET, SEGMENTS, ROUNDS, CARD_SPOTS, bandAt, derive, actionChoices,
  makeSetup, makeRecord, replay, rewindChoices, cardGate, cardPreview,
  segmentShiftMin, dustRadius, activityAt, weighingOrbit, escapeSpeedCms, massKg,
} from '../src/comet-escort/escort-core.js';

const near = (actual, expected, tolerance = .01) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected} (±${tolerance})`);
const setup = (round=1, index=0, early=false, ships=1) => makeSetup(round,index,early,ships);
const peri = ['weigh', 'watch'];
const watches = ['watch', 'watch', 'watch', 'watch'];
const card = { accord: 'early', spot: 'peri', side: 'back', strengthCms: .175 };
const opt = (s, a, id, c) => actionChoices(s,a,c).find(o=>o.id===id);
test('fictional time-ruler widths and exact thresholds', () => {
  assert.deepEqual([RULER.earthMin,RULER.beforeMin,RULER.afterMin,RULER.measuredNeedMin,RULER.unmeasuredNeedMin],[7,28,2,4.5,17.5]);
  for (const x of [-4.5,4.5]) assert.equal(bandAt(x).status, 'clear');
  for (const x of [-2.5,0,2.5]) assert.equal(bandAt(x).status, 'impact');
  for (const x of [-3.5,3.5]) assert.equal(bandAt(x).status, 'possible');
  for (const x of [-10.5,0,10.5]) near(bandAt(x,28).probability,.25);
  assert.equal(bandAt(17.5,28).probability,0);
});
test('Kepler orbit matches supplied design independently of WebGL', () => {
  near(COMET.periodYears,9.546,.001); near(COMET.semiMajorAU,4.5);
  near(COMET.perihelionSpeedKms,42.12); near(COMET.aphelionSpeedKms,4.68);
  near(COMET.quadratureSpeedKms,29.97);
  near(COMET.aphelionAU,8.1);
});
test('four segment boundary times, real days and animation durations follow specification', () => {
  assert.deepEqual(SEGMENTS.map(s=>s.durationSec),[9,7.5,7.5,9]);
  near(SEGMENTS[0].days /365.25,4.52); near(SEGMENTS[1].days,91,.3);
  near(SEGMENTS[2].days,91,.3); near(SEGMENTS[3].days/365.25,4.52);
  for (let i=0;i<3;i++) near(SEGMENTS[i].endTime,SEGMENTS[i+1].startTime,1e-9);
  [0,85.32,90,94.68].forEach((v,i)=>near(SEGMENTS[i].startTime,v));
  near(SEGMENTS[3].endTime,180);
  near(SEGMENTS[0].remainingYears,14.3,.03); near(SEGMENTS[1].remainingYears,9.8,.02);
});
test('integrated segment effect, inverse mass scaling and doubled ships', () => {
  const benchmarks=[[8.60,1.46,1.43,5.82],[3.91,.67,.65,2.65],[2.10,.36,.35,1.42],[1.07,.18,.18,.73]];
  ROUNDS.forEach((r,ri)=>SEGMENTS.forEach((_,i)=>{
    near(segmentShiftMin(r.diameterM,i),benchmarks[ri][i],.012);
    near(segmentShiftMin(r.diameterM,i,2),2*segmentShiftMin(r.diameterM,i),1e-9);
  }));
  near(massKg(500),3.48853e10,1e6);
  near(weighingOrbit(500).radiusM,750);
  near(weighingOrbit(500).speedCms,5.6,.1);
  near(weighingOrbit(500).periodHours,23.5,.1);
});
test('dust zone expands near the Sun; segment 2 and 3 prohibit opposite sides', () => {
  near(dustRadius(activityAt(8.1)),3); near(dustRadius(activityAt(.9)),12);
  near(activityAt(1.62),.74,.01); near(dustRadius(activityAt(1.62)),9.7,.1);
  assert.equal(opt(setup(),['weigh'],'back').enabled,false);
  assert.equal(opt(setup(),['weigh'],'front').enabled,true);
  assert.equal(opt(setup(),peri,'front').enabled,false);
  assert.equal(opt(setup(),peri,'back').enabled,true);
  assert.throws(()=>derive(setup(),['weigh','back']),/먼지/);
});
test('before perihelion blind shift moves the full uncertain band without changing 25% overlap', () => {
  const s=setup();
  const state=derive(s,['front']);
  near(state.blindMin,-8.60); assert.equal(state.bandMin,28); near(state.band.probability,.25);
  assert.equal(state.known,false); assert.equal(state.weighed,false);
  const range=opt(s,[],'back').rangeMin; near(range[0],4.3); near(range[1],17.2);
  for(const round of ROUNDS) {
    const front=derive(setup(round.round),['front']);
    near(front.band.probability,.25);
  }
});
test('an extrapolated two-ship blind band never promises an unmeasured escape', () => {
  const s=setup(1,0,false,2);
  const state=derive(s,['front']);
  assert.equal(state.band.estimated,true);
  assert.ok(state.band.geometricProbability < .25);
  near(state.band.probability,.25);
  assert.equal(state.band.clear,false);
  assert.equal(state.canAutoPass,false);
  assert.equal(state.band.status,'possible');
  const known=derive(s,['front','watch']);
  assert.equal(known.band.estimated,false);
  assert.equal(known.band.clear,known.band.geometricClear);
});
test('mass measurement and time band measurement are separate; perihelion narrows band after second segment', () => {
  const s=setup();
  const measured=derive(s,['weigh']); assert.equal(measured.weighed,true);
  assert.equal(measured.known,false); assert.equal(measured.bandMin,28);
  const prior=opt(s,['weigh'],'front'); near(prior.rangeMin[0],prior.rangeMin[1],1e-9);
  const known=derive(s,peri); assert.equal(known.known,true);
  assert.equal(known.bandMin,2); assert.equal(known.band.center,1);
  const notWeighed=derive(s,['watch','watch']); assert.equal(notWeighed.known,true); assert.equal(notWeighed.weighed,false);
  const early=derive(setup(1,0,true)); assert.equal(early.bandMin,2); assert.equal(early.weighed,true);
});
test('first case follows weigh then observe then cooperative timing', () => {
  const s=setup(); const state=derive(s,['weigh','watch','back','back']);
  near(state.informedMin,7.25); near(state.finalOffsetMin,8.25);
  assert.equal(state.outcome,'deflected'); assert.equal(state.band.clear,true);
});
test('clear comet is observed only and automatically passes remaining segments', () => {
  const s=setup(1,1); const state=derive(s,peri);
  assert.equal(state.startClear,true); assert.equal(state.canAutoPass,true);
  assert.equal(opt(s,peri,'back').enabled,false);
  assert.throws(()=>derive(s,['weigh','watch','back']),/비켜/);
  assert.equal(derive(s,watches).outcome,'survey');
  const early=setup(1,3,true); assert.equal(opt(early,[],'front').enabled,false);
});
test('blind push can create a risk for originally safe comet; recovery records both effects', () => {
  const s=setup(1,1); const state=derive(s,['back','watch']);
  assert.equal(state.startClear,true); assert.equal(state.band.clear,false);
  near(state.blindMin,8.6); near(state.finalOffsetMin,-.4);
  const record=makeRecord(s,['back','watch','watch','front']);
  near(record.blindMin,8.6); near(record.informedMin,-5.82);
  near(record.finalOffsetMin,-6.23,.01);
  assert.equal(record.outcome,'deflected');
});
test('insufficient plan warned by remaining capabilities; independent rewinds', () => {
  const s=setup(2); const state=derive(s,peri);
  near(state.remaining.lateMin,3.30); near(state.remaining.lateNeedMin,4);
  assert.equal(state.remaining.canClear,false);
  assert.equal(derive(s,['weigh','watch','back','back']).outcome,'insufficient');
  const rw=rewindChoices(s); assert.deepEqual(rw.map(r=>r.id),['early','ships','both']);
  assert.deepEqual(rw.map(r=>r.canClear),[true,true,true]);
  near(rw[0].lateMin,7.21,.02);
  near(rw[1].lateMin,6.60,.02);
  const third=rewindChoices(setup(3)); assert.deepEqual(third.map(r=>r.canClear),[false,false,true]);
  const fourth=rewindChoices(setup(4)); assert.deepEqual(fourth.map(r=>r.canClear),[false,false,false]);
});
test('all 15 deterministic case outcomes match supplied preparation table', () => {
  const expected=[
    ['YYYY','----','YYYY','----'],
    ['NYYY','YYYY','----','NYYY'],
    ['NNNY','YYYY','----','NYYY'],
    ['NNNN','NNNY','----'],
  ];
  assert.equal(ROUNDS.flatMap(r=>r.cases).length,15);
  assert.equal(ROUNDS.flatMap(r=>r.cases).filter(c=>!bandAt(c.offsetMin).clear).length,10);
  for (const r of ROUNDS) for (let i=0;i<r.cases.length;i++) {
    const s=setup(r.round,i), state=derive(s,peri);
    const actual=state.startClear?'----':[state.remaining.canClear,rewindChoices(s)[1].canClear,rewindChoices(s)[0].canClear,rewindChoices(s)[2].canClear].map(v=>v?'Y':'N').join('');
    assert.equal(actual,expected[r.round-1][i],`round ${r.round} case ${i}`);
  }
});
test('last-resort fictional card gate checks stage, case, existing choice, weighing, alternatives', () => {
  assert.equal(cardGate(setup(3),peri).allowed,false);
  assert.equal(cardGate(setup(4),['weigh']).allowed,false);
  assert.equal(cardGate(setup(4,2),peri).allowed,false);
  assert.equal(cardGate(setup(4,1),peri).allowed,false);
  assert.equal(cardGate(setup(4),['watch','watch']).allowed,false);
  assert.equal(cardGate(setup(4),peri).allowed,true);
  assert.equal(cardGate(setup(4),peri,card).allowed,false);
});
test('fictional timing-card sensitivity and cap: early can pass, late exceeds cap', () => {
  [32.18,22.30,1.788].forEach((n,i)=>near(CARD_SPOTS[i].minPerCms,n));
  [.1*escapeSpeedCms(500),.1*escapeSpeedCms(650),.1*escapeSpeedCms(800),.1*escapeSpeedCms(1000)].forEach((n,i)=>near(n,[1.365,1.774,2.184,2.730][i],.001));
  const s=setup(4);
  const first=cardPreview(s,peri,card); assert.equal(first.allowed,true);
  near(first.capCms,2.73); near(first.requiredCms,.1748,.0001);
  const late=cardPreview(s,peri,{...card,accord:'late',spot:'far',strengthCms:3.15}); assert.equal(late.allowed,false);
  near(late.requiredCms,3.146,.004); near(late.percent,115.4,.1);
  assert.equal(cardPreview(s,peri,{...card,accord:'late'}).allowed,false);
  assert.equal(cardPreview(s,peri,{...card,side:'front'}).allowed,false);
});
test('card applied exactly once at 0.9 fictional factor; no subsequent pushing', () => {
  const s=setup(4); const p=cardPreview(s,peri,card);
  near(p.actualMin,p.expectedMin*.9,1e-10);
  near(p.minShiftMin,p.expectedMin*.8,1e-10);
  near(p.maxShiftMin,p.expectedMin*1.2,1e-10);
  const state=derive(s,peri,card); assert.equal(state.canAutoPass,true);
  assert.equal(opt(s,peri,'back',card).enabled,false);
  assert.throws(()=>derive(s,[...peri,'back'],card));
  const result=makeRecord(s,[...peri,'watch','watch'],card);
  near(result.finalOffsetMin,5.07); assert.equal(result.outcome,'deflected');
});
test('replay recomputes records strictly and rejects edited or stale values', () => {
  const record=makeRecord(setup(),['weigh','watch','back','back']);
  assert.deepEqual(replay(JSON.parse(JSON.stringify(record))),record);
  assert.equal(replay({...record,finalOffsetMin:999}),null);
  assert.equal(replay({...record,caseId:'r1-b'}),null);
  assert.equal(replay({...record,modelVersion:'old'}),null);
  assert.equal(replay({...record,actions:['watch','watch','back']}),null);
  assert.equal(replay({...record,actions:['weigh','back','watch','front']}),null);
  const last=makeRecord(setup(4),[...peri,'watch','watch'],card);
  assert.deepEqual(replay(last),last); assert.equal(replay({...last,card:{...card,strengthCms:100}}),null);
});
test('malformed inputs and invalid or incomplete actions are refused', () => {
  assert.throws(()=>makeSetup(5)); assert.throws(()=>makeSetup(4,3));
  assert.throws(()=>makeSetup(1,0,1,1)); assert.throws(()=>makeSetup(1,0,false,3));
  assert.throws(()=>derive(setup(),['watch','weigh']),/①/);
  assert.throws(()=>derive(setup(),['unknown']));
  assert.throws(()=>derive(setup(),['watch','watch','watch','watch','watch']));
  assert.throws(()=>makeRecord(setup(),['watch']));
  assert.throws(()=>derive(setup(4),['weigh'],card));
  assert.equal(replay(null),null); assert.equal(replay({version:1,modelVersion:'comet-escort-v1'}),null);
});
