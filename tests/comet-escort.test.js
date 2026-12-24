import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RULER, COMET, SEGMENTS, ROUNDS, CARD_SPOTS, bandAt, derive, actionChoices,
  makeSetup, makeRecord, replay, rewindChoices, cardGate, cardPreview,
  segmentShiftMin, dustRadius, activityAt, weighingOrbit, escapeSpeedCms, massKg,
  legOutlook, lastOpenLeg, ensemble, numberedCase, recordKind, evidenceProblem, MODEL_VERSION,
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
test('two-ship blind band uses geometric overlap without claiming a measured arrival', () => {
  const s=setup(1,0,false,2);
  const state=derive(s,['front']);
  assert.equal(state.band.estimated,true);
  assert.ok(state.band.geometricProbability < .25);
  near(state.band.probability,state.band.geometricProbability,1e-12);
  near(state.band.probability,.01082,.0001);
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
test('all 17 deterministic case outcomes match supplied preparation table', () => {
  const expected=[
    ['YYYY','----','YYYY','----'],
    ['NYYY','YYYY','----','NYYY','----'],
    ['NNNY','YYYY','----','NYYY','----'],
    ['NNNN','NNNY','----'],
  ];
  assert.equal(ROUNDS.flatMap(r=>r.cases).length,17);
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
  // The design's single-intervention round also excludes an earlier push:
  // a card never combines its fictional effect with earlier laser actions.
  assert.equal(cardGate(setup(4,0,true),['front','watch']).allowed,false);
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

test('all paths agree with the closed-form outlook and warnings for the 17 teaching comets', () => {
  const cases = ROUNDS.flatMap(round => round.cases.map((_, caseIndex) => ({round: round.round, caseIndex, number:null})));
  assert.deepEqual(checkAllPaths(cases), {
    starts:68, paths:1422, known:1089, fatal:338, earlierFatal:22, weighedFatal:191,
    outcomes:{deflected:374, survey:42, insufficient:1006},
  });
});

test('all paths also agree for every 0.5-minute cell and preparation', () => {
  // Cover all cells independently of which number maps to each cell.
  const cases = ROUNDS.flatMap(round => {
    const cells = new Map();
    for (let number=1; number<=9999 && cells.size<56; number++) {
      cells.set(numberedCase(round.round,number).offsetMin, number);
    }
    assert.equal(cells.size,56);
    return [...cells.values()].map(number=>({round:round.round,caseIndex:0,number}));
  });
  const {starts,paths,known,fatal,earlierFatal}=checkAllPaths(cases);
  assert.deepEqual({starts,paths,known,fatal,earlierFatal},{
    starts:896,paths:12446,known:12004,fatal:3204,earlierFatal:223,
  });
});

// Enumerate the legal action tree down to actual terminal results, then
// compare the ability to finish successfully (computed from the leaves) with
// the arithmetic rule and each pre-departure fatal-choice indication.
function checkAllPaths(cases) {
  const stats={starts:0,paths:0,known:0,fatal:0,earlierFatal:0,weighedFatal:0,
    outcomes:{deflected:0,survey:0,insufficient:0}};
  function visit(s,actions) {
    const state=derive(s,actions);
    if (state.complete) {
      stats.paths++;
      stats.outcomes[state.outcome]++;
      return state.band.clear;
    }
    const options=actionChoices(s,actions).filter(option=>option.enabled);
    const successors=options.map(option=>({id:option.id,solvable:visit(s,[...actions,option.id])}));
    const solvable=successors.some(child=>child.solvable);
    const outlook=legOutlook(s,actions);
    if (state.known) {
      stats.known++;
      assert.equal(state.remaining.canClear,solvable,JSON.stringify({s,actions}));
      if(!state.band.clear) {
        assert.ok(outlook);
        assert.equal(outlook.canClear,solvable);
        for(const child of successors) {
          const fatal=solvable&&!child.solvable;
          assert.equal(outlook.choices.find(c=>c.id===child.id)?.fatal,fatal,
            JSON.stringify({s,actions,choice:child.id}));
          if(fatal) {
            stats.fatal++;
            if(actions.length<3)stats.earlierFatal++;
            if(state.weighed)stats.weighedFatal++;
          }
        }
      } else assert.equal(outlook,null);
    } else assert.equal(outlook,null);
    return solvable;
  }
  for(const {round,caseIndex,number} of cases) {
    for(const early of [false,true]) for(const ships of [1,2]) {
      stats.starts++;
      visit(makeSetup(round,caseIndex,early,ships,number),[]);
    }
  }
  return stats;
}

test('outlook explains each side and skip in an informed choice without blocking actions', () => {
  const s=setup(2,0,true);
  const o=legOutlook(s,[]);
  assert.equal(o.weighed,true);
  near(o.late.needMin,4); near(o.early.needMin,5);
  near(o.late.allMin,7.21,.02); near(o.early.allMin,7.23,.02);
  near(o.late.skipMin,3.30,.02); near(o.early.skipMin,3.32,.02);
  assert.deepEqual(o.late.legs.map(l=>l.index),[0,2,3]);
  assert.deepEqual(o.early.legs.map(l=>l.index),[0,1,3]);
  assert.equal(o.late.allCanClear,true); assert.equal(o.late.skipCanClear,false);
  assert.equal(o.early.allCanClear,true); assert.equal(o.early.skipCanClear,false);
  assert.equal(o.choices.find(c=>c.id==='watch').fatal,true);
  assert.equal(opt(s,[],'watch').enabled,true);
  const unweighed=legOutlook(setup(),['watch','watch']);
  assert.equal(unweighed.weighed,false);
  assert.equal(legOutlook(setup(),['weigh']),null);
});

test('new Ma comets demonstrate harm from an uninformed choice and cannot be rescued with one ship', () => {
  for(const [r,action,offset] of [[2,'back',-1.09],[3,'front',2.6]]) {
    const s=setup(r,4);
    assert.equal(derive(s,peri).startClear,true);
    const d=derive(s,[action,'watch']);
    assert.equal(d.startClear,true); assert.equal(d.band.clear,false);
    assert.equal(d.remaining.canClear,false);
    near(d.finalOffsetMin,offset,.012);
  }
});

test('numbered comets preserve published examples, are reproducible and cover every cell uniformly', () => {
  const examples=[
    [-6.75,.75,8.75,-12.25,-7.75,13.25,.25,9.25],
    [6.25,-4.25,-3.25,-12.75,-8.25,-5.25,-6.75,.25],
    [12.75,7.25,1.75,-4.25,-11.75,-8.75,6.25,-3.25],
    [4.75,-.75,5.75,9.25,-7.25,12.25,2.75,4.25],
  ];
  for(const r of ROUNDS) {
    assert.deepEqual(Array.from({length:8},(_,i)=>numberedCase(r.round,i+1).offsetMin),examples[r.round-1]);
    const cells=Array(56).fill(0);
    for(let n=5600;n>=1;n--) {
      const a=numberedCase(r.round,n), b=derive(makeSetup(r.round,0,false,1,n)).case;
      assert.deepEqual(a,b);
      const index=(a.offsetMin+13.75)*2;
      assert.ok(Number.isInteger(index)&&index>=0&&index<56);
      cells[index]++;
    }
    const hitRate=cells.slice(21,35).reduce((sum,n)=>sum+n,0)/5600;
    const chiSquared=cells.reduce((sum,n)=>sum+(n-100)**2/100,0);
    assert.ok(hitRate>=.249&&hitRate<=.264);
    assert.ok(chiSquared>=37.9&&chiSquared<=58);
  }
  const numbered=makeSetup(2,0,false,1,7777);
  assert.equal(rewindChoices(numbered).every(r=>r.setup.number===7777),true);
  assert.equal(makeRecord(numbered,watches).number,7777);
  assert.deepEqual(replay(makeRecord(numbered,watches)),makeRecord(numbered,watches));
  assert.throws(()=>makeSetup(1,1,false,1,5));
  assert.throws(()=>makeSetup(1,0,false,1,10000));
  assert.throws(()=>makeSetup(1,0,false,1,1.2));
});

test('28 hypothetical dots reveal equivalent entries and escapes until the strip only partially overlaps', () => {
  const initial=ensemble();
  assert.equal(initial.count,7); assert.equal(initial.points.length,28);
  const count=[7,4,2,1];
  for (const r of ROUNDS) for (const sign of [-1,1]) {
    const e=ensemble(sign * segmentShiftMin(r.diameterM,0));
    assert.equal(e.count,7);
    assert.equal(e.escaped,count[r.round-1]); assert.equal(e.entered,count[r.round-1]);
  }
  for(const shift of [-10.5,0,10.5]) near(ensemble(shift).probability,.25,1e-12);
  for(const shift of [-17.5,17.5]) {
    const e=ensemble(shift); assert.equal(e.probability,0); assert.equal(e.count,0);
    assert.equal(e.escaped,7); assert.equal(e.entered,0);
  }
  const e=ensemble(17.2); near(e.probability,.3/28,1e-10);
  near(e.overlapMin,.3,1e-9);
});

test('last open leg points to the latest viable informed branch only', () => {
  assert.equal(lastOpenLeg(setup(1),['weigh','watch','watch','watch']),3);
  assert.equal(lastOpenLeg(setup(2,0,true),watches),0);
  assert.equal(lastOpenLeg(setup(2),watches),null);
  assert.equal(lastOpenLeg(setup(1),['weigh','watch','back','back']),null);
});

test('journal and session share record classification and evidence rules', () => {
  const informed=makeRecord(setup(1),['weigh','watch','back','back']);
  const blind=makeRecord(setup(1,1),['back','watch','watch','front']);
  const survey=makeRecord(setup(1,1),watches);
  const another=makeRecord(setup(2),['back','watch','watch','watch']);
  const last=makeRecord(setup(4),[...peri,'watch','watch'],card);
  const numbered=makeRecord(makeSetup(1,0,false,1,2),watches);
  assert.deepEqual([informed,blind,survey,last].map(recordKind),['informed','blind','survey','card']);
  assert.equal(evidenceProblem(informed,blind),null);
  assert.equal(evidenceProblem(informed,survey),'needBlind');
  assert.equal(evidenceProblem(blind,survey),'needInformed');
  assert.equal(evidenceProblem(informed,another),'needRound');
  assert.equal(evidenceProblem(informed,{...blind,modelVersion:'comet-escort-v1'}),'invalid');
  assert.equal(evidenceProblem(informed,{...blind,finalOffsetMin:999}),'invalid');
  assert.equal(numbered.modelVersion,MODEL_VERSION);
  assert.equal(numbered.caseId,'r1-n2'); assert.equal(numbered.number,2);
  assert.equal(informed.number,null);
  assert.equal(replay({...numbered,number:1}),null);
});
