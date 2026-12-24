import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMET, RULER, ROUNDS, SEGMENTS, derive, initialize, dustRadiusFactor, massFor, weighOrbit,
  laserShiftMin, laserCapacity, cardGate, cardPreview, makeRecord, replay, impulseCoefficientMin,
  limitCmsFor, MODEL_VERSION,
} from '../src/comet-escort/escort-core.js';

const close = (actual, expected, tolerance = 0.015) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≉ ${expected}`);
const ACTION_KEYS = ['weigh', 'watch', 'back', 'back'];
const action = (state, id) => state.allowedActions.find(a => a.id === id);

test('time ruler uses documented overlap widths and bounds', () => {
  assert.equal(RULER.earthMin, 7);
  assert.equal(RULER.blindWidthMin, 28);
  assert.equal(RULER.informedWidthMin, 2);
  assert.equal(RULER.knownRequiredMin, 4.5);
  assert.equal(RULER.blindRequiredMin, 17.5);
  const init = derive(initialize());
  assert.equal(init.probability, 0.25);
  assert.equal(init.lowerMin, -14);
  assert.equal(init.upperMin, 14);
  assert.equal(derive(initialize(3, 1), ['weigh', 'watch']).classification, 'possible');
  assert.equal(derive(initialize(4, 1), ['weigh', 'watch']).classification, 'hit');
});

test('fictional orbit and scenario catalogue preserve the design parameters', () => {
  close(COMET.periodYears, 9.546);
  close(COMET.aphelionAU, 8.1);
  assert.equal(COMET.perihelionAU, 0.9);
  assert.deepEqual(ROUNDS.map(r => r.diameterM), [500, 650, 800, 1000]);
  assert.equal(ROUNDS.flatMap(r => r.cases).length, 15);
  assert.equal(ROUNDS.flatMap(r => r.cases).filter(c => Math.abs(c.offsetMin) < RULER.knownRequiredMin).length, 10);
});

test('four segments use the correct orbital times and animation seconds', () => {
  assert.deepEqual(SEGMENTS.map(s => s.startTime), [0, 85.32, 90, 94.68]);
  assert.deepEqual(SEGMENTS.map(s => s.endTime), [85.32, 90, 94.68, 180]);
  assert.equal(SEGMENTS.reduce((sum, s) => sum + s.durationSeconds, 0), 33);
  close(SEGMENTS[0].lengthYears, 4.52);
  close(SEGMENTS[1].lengthYears * 365.25, 90.73, 0.3);
  close(SEGMENTS.reduce((sum,s)=>sum+s.lengthYears,0),COMET.periodYears);
});

test('force integral and diameter scaling match the appendix', () => {
  for (const [i, expected] of [8.60, 1.46, 1.43, 5.82].entries()) close(laserShiftMin(500,i),expected);
  for (const [i, expected] of [3.91, .67, .65, 2.65].entries()) close(laserShiftMin(650,i),expected);
  for (const [i, expected] of [2.10, .36, .35, 1.42].entries()) close(laserShiftMin(800,i),expected);
  for (const [i, expected] of [1.07, .18, .18, .73].entries()) close(laserShiftMin(1000,i),expected);
  close(massFor(500) / 1e9, 34.9, .05);
  close(weighOrbit(500).speedCms, 5.6, .05);
  close(weighOrbit(500).periodHours, 23.5);
  assert.equal(weighOrbit(500).distanceM, 750);
});

test('dust region and restricted approach positions agree with the model', () => {
  close(dustRadiusFactor(0),3); close(dustRadiusFactor(.74),9.66); close(dustRadiusFactor(1),12);
  const prep = initialize();
  const s1 = derive(prep,['watch']);
  assert.equal(action(s1,'front').enabled,true);
  assert.equal(action(s1,'back').enabled,false);
  const s2 = derive(prep,['weigh','watch']);
  assert.equal(action(s2,'front').enabled,false);
  assert.equal(action(s2,'back').enabled,true);
  assert.throws(()=>derive(prep,['watch','back']));
});

test('blind heating does not reduce the model probability before perihelion', () => {
  for (let round = 1; round <= 4; round++) {
    const prep = initialize(round, 0);
    assert.equal(derive(prep,['front']).probability,.25);
    assert.equal(derive(prep,['back']).probability,.25);
    assert.equal(derive(prep,['front']).widthMin,28);
  }
});

test('weighing alone leaves the band unchanged until the perihelion pass', () => {
  const prep = initialize();
  const a = derive(prep,['weigh']); assert.equal(a.weighed,true); assert.equal(a.informed,false);
  assert.equal(a.widthMin,28);
  const b = derive(prep,['weigh','watch']); assert.equal(b.phase,'peri'); assert.equal(b.widthMin,2);
  assert.equal(b.centerMin,1);
  assert.equal(derive(initialize(1,0,true)).widthMin,2);
});

test('first round follows both known-side solutions, with exact record values', () => {
  const p = initialize(1,0);
  const result = derive(p,ACTION_KEYS);
  assert.equal(result.outcome,'clear'); close(result.informedMin,7.25); close(result.finalOffsetMin,8.25);
  const r = derive(initialize(1,2),['weigh','watch','watch','front']);
  assert.equal(r.outcome,'clear'); close(r.finalOffsetMin,-7.82455);
});

test('initially safe comets are automatically watched but blind heating can change their risk', () => {
  const p = initialize(1,1);
  const observed = derive(p,['weigh','watch']); assert.equal(observed.startClear,true); assert.equal(observed.autoWatch,true);
  assert.equal(action(observed,'back').enabled,false);
  assert.equal(derive(p,['weigh','watch','watch','watch']).outcome,'observed');
  const blind = derive(p,['back','watch']); assert.equal(blind.startClear,true); assert.equal(blind.clear,false);
  const repaired = derive(p,['back','watch','watch','front']); close(repaired.finalOffsetMin,-6.23); assert.equal(repaired.outcome,'clear');
});

test('remaining laser capacity detects a shortfall before the final segment', () => {
  const state = derive(initialize(2),['weigh','watch']);
  assert.equal(state.needsMore,true); close(state.options.current.backMin, 3.30); close(state.options.current.needBackMin,4);
  assert.equal(state.options.rewinds[0].possible,true);
  assert.equal(state.options.rewinds[1].possible,true);
});

test('the third central scenario requires both rewind choices', () => {
  const state = derive(initialize(3),['weigh','watch']);
  assert.deepEqual(state.options.rewinds.map(r=>r.possible),[false,false,true]);
  close(state.options.rewinds[2].backMin,7.74);
  const narrow = derive(initialize(3,0,true,2),['back','watch']);
  assert.equal(narrow.widthMin,2);
  assert.equal(narrow.clear,false);
  assert.equal(derive(initialize(3,0,true,2),['back','watch','back','watch']).outcome,'clear');
});

test('last educational card requires perihelion, round four, mass, and no laser alternative', () => {
  assert.equal(cardGate(initialize(3),['weigh','watch']).allowed,false);
  assert.equal(cardGate(initialize(4),['weigh']).allowed,false);
  assert.equal(cardGate(initialize(4),['watch','watch']).allowed,false);
  assert.equal(cardGate(initialize(4,1),['weigh','watch']).allowed,false);
  assert.equal(cardGate(initialize(4,2),['weigh','watch']).allowed,false);
  assert.equal(cardGate(initialize(4),['weigh','watch']).allowed,true);
});

test('fictional final card validates timing and the educational upper bound', () => {
  const p=initialize(4), a=['weigh','watch'];
  const base = {accord:'early',spot:'peri',side:'back',strengthCms:.175};
  assert.equal(cardPreview(p,a,base).allowed,true);
  assert.equal(cardPreview(p,a,{...base,accord:'late'}).allowed,false);
  assert.equal(cardPreview(p,a,{...base,side:'front'}).allowed,false);
  assert.equal(cardPreview(p,a,{...base,spot:'far',strengthCms:3.15}).allowed,false);
  assert.equal(cardPreview(p,a,{...base,strengthCms:NaN}).allowed,false);
  close(impulseCoefficientMin('peri'),32.18);
  close(impulseCoefficientMin('departure'),22.3);
  close(impulseCoefficientMin('far'),1.788);
  close(limitCmsFor(1000),2.730);
});

test('fictional final card uses a fixed result factor and locks subsequent laser choices', () => {
  const p=initialize(4), a=['weigh','watch'], card={accord:'early',spot:'peri',side:'back',strengthCms:.175};
  const preview=cardPreview(p,a,card); close(preview.actualMin,preview.expectedMin*.9);
  const s=derive(p,a,card); assert.equal(s.autoWatch,true); assert.equal(action(s,'back').enabled,false);
  assert.throws(()=>derive(p,['weigh','watch','back'],card));
  const result = derive(p,['weigh','watch','watch','watch'],card);
  assert.equal(result.outcome,'clear'); close(result.finalOffsetMin,5.07);
});

test('finished observations replay deterministically and reject tampered records', () => {
  const record=makeRecord(initialize(),ACTION_KEYS); assert.equal(record.modelVersion,MODEL_VERSION);
  assert.deepEqual(replay(JSON.parse(JSON.stringify(record))),record);
  assert.equal(replay({...record,finalOffsetMin: 0}),null);
  assert.equal(replay({...record,modelVersion:'old'}),null);
  assert.equal(replay({...record,actions:['weigh','back','front','back']}),null);
  assert.equal(replay({...record,caseId:'나'}),null);
});

test('invalid preparation, action histories, or incomplete records fail without mutation', () => {
  assert.throws(()=>initialize(5)); assert.throws(()=>initialize(4,3)); assert.throws(()=>initialize(1,0,true,3));
  assert.throws(()=>derive(initialize(),['watch','weigh']));
  assert.throws(()=>derive(initialize(),['watch','watch','watch','watch','watch']));
  assert.throws(()=>makeRecord(initialize(),['watch']));
  const prep=initialize(), actions=['weigh','watch'];
  const copy=[...actions]; derive(prep,actions); assert.deepEqual(actions,copy);
  const cap=laserCapacity(1000,2,0,0,true); assert.equal(cap.possible,false); close(cap.backMin,4,.05);
});
