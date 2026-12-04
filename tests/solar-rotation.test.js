import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SOLAR_ROTATION, SOLAR_ROTATION_COPY, solarRotationRate, solarRotationPeriod,
  solarRotationProgress, solarRotationLag, clampSolarRotationDay, sampleSolarRotation,
  formatSolarRotation, formatSolarRotationSpoken, formatSolarRotationDay,
  formatSolarRotationLaps, formatSolarRotationSummary,
  advanceSolarRotationClock, seekSolarRotationClock,
} from '../src/solar-rotation.js';

const near = (value, expected, tolerance = 1e-6) => assert.ok(Math.abs(value - expected) <= tolerance, `${value} differs from ${expected}`);
const track = day => sampleSolarRotation(day).map(formatSolarRotation);
test('fixed latitude rates and periods: computed unrounded precision, then displayed precision', () => {
  const rates = [14.437, 13.880125, 11.645125];
  const periods = [24.936, 25.936, 30.914];
  SOLAR_ROTATION.markers.forEach(({ latitude }, i) => {
    near(solarRotationRate(latitude), rates[i]);
    near(solarRotationPeriod(latitude), periods[i], .001);
    assert.equal(solarRotationRate(latitude).toFixed(3), ['14.437', '13.880', '11.645'][i]);
  });
  near(solarRotationRate(90), 9.967);
  assert.equal(solarRotationRate(-30), solarRotationRate(30));
});
test('24.936일 / 30.914일 / 36일 exact display', () => {
  assert.deepEqual(track(24.936), ['1바퀴 +0°','346° · 14° 뒤','290° · 70° 뒤']);
  assert.deepEqual(track(30.914), ['1바퀴 +86°','1바퀴 +69° · 17° 뒤','1바퀴 +0° · 86° 뒤']);
  assert.deepEqual(track(36), ['1바퀴 +160°','1바퀴 +140° · 20° 뒤','1바퀴 +59° · 101° 뒤']);
  assert.deepEqual(track(6), ['87°','83° · 3° 뒤','70° · 17° 뒤']);
  assert.deepEqual(track(12.5), ['180°','174° · 7° 뒤','146° · 35° 뒤']);
  near(solarRotationLag(0, 36), 0);
});
test('반올림 경계 and invalid dates', () => {
  const rate = solarRotationRate(0);
  assert.equal(track(359.4 / rate)[0], '359°');
  assert.equal(track(359.6 / rate)[0], '1바퀴 +0°');
  assert.deepEqual(solarRotationProgress(0, 359.6 / rate), {degrees:359.6,laps:1,within:0});
  for (const [input, expected] of [[-5,0],[40,36],[NaN,0],[Infinity,0],['3',0]]) assert.equal(clampSolarRotationDay(input), expected);
  assert.equal(formatSolarRotationDay(24.936),'24.9일째');
});
test('상태 한 줄 and lap history is derived, not stored', () => {
  assert.equal(formatSolarRotationSummary(0),'세 표식이 기준선에 나란히 있습니다. 자전 재생을 누르세요.');
  assert.equal(formatSolarRotationSummary(6),'적도 표식이 앞서 갑니다. 30° 표식은 3°, 60° 표식은 17° 뒤에 있습니다.');
  assert.equal(formatSolarRotationSummary(24.936),'적도 표식이 한 바퀴를 마쳤습니다. 30° 표식은 14°, 60° 표식은 70° 뒤에 있습니다.');
  assert.equal(formatSolarRotationSummary(25.94),'적도와 30° 표식이 한 바퀴를 마쳤습니다. 60° 표식은 72° 뒤에 있습니다.');
  assert.equal(formatSolarRotationSummary(31),'세 표식이 모두 한 바퀴를 마쳤습니다. 위도가 높을수록 오래 걸렸습니다.');
  assert.equal(formatSolarRotationLaps(0),'한 바퀴: 적도 — · 30° — · 60° —');
  assert.equal(formatSolarRotationLaps(24.936),'한 바퀴: 적도 24.9일 · 30° — · 60° —');
  assert.equal(formatSolarRotationLaps(31),'한 바퀴: 적도 24.9일 · 30° 25.9일 · 60° 30.9일');
  assert.equal(formatSolarRotationLaps(0),'한 바퀴: 적도 — · 30° — · 60° —');
});
test('spoken display, exact announce strings, frozen constants and deterministic sample', () => {
  const samples = sampleSolarRotation(24.936);
  assert.equal(formatSolarRotationSpoken(samples[0]), '적도 표식, 1바퀴 더하기 0도');
  assert.equal(formatSolarRotationSpoken(samples[1]), '30도 표식, 346도, 적도보다 14도 뒤');
  assert.deepEqual(SOLAR_ROTATION_COPY.announce,{
    enter:'자전 비교. 세 표식이 기준선에 나란히 있습니다. 자전 재생을 누르세요.',
    equatorLap:'적도 표식이 한 바퀴를 마쳤습니다. 30도 표식은 14도, 60도 표식은 70도 뒤에 있습니다.',
    midLap:'30도 표식이 25.9일 만에 한 바퀴를 마쳤습니다.',
    highLap:'60도 표식이 30.9일 만에 한 바퀴를 마쳤습니다.',
    end:'36일째입니다. 위도가 높을수록 한 바퀴가 오래 걸렸습니다.',
    restart:'처음부터 다시 재생합니다.',
    presetStart:'처음, 0일째. 세 표식이 기준선에 나란히 있습니다.',
    presetEquator:'적도 한 바퀴, 24.9일째. 30도 표식은 14도, 60도 표식은 70도 뒤에 있습니다.',
    presetHigh:'60도 한 바퀴, 30.9일째. 30도 표식은 17도, 60도 표식은 86도 뒤에 있습니다.',
    failed:'자전 비교를 준비하지 못했습니다. 다시 열어 주세요.',
  });
  assert.deepEqual(SOLAR_ROTATION_COPY.legend,[
    '흰 점선은 우주에 고정한 기준선입니다. 태양과 함께 돌지 않습니다.',
    '굵은 선은 처음에 기준선 위에 있던 표면입니다. 옅은 선은 30° 간격으로 놓은 같은 선입니다.',
    '세 표식과 선은 설명을 위한 가상 표시입니다.',
    '태양은 기체(플라스마)로 된 공이라 단단한 행성처럼 한 덩어리로 돌지 않습니다.',
    '적도가 가장 빠르고 극으로 갈수록 느립니다. 과학자들은 흑점의 움직임을 따라가다 이 차이를 처음 알아냈습니다.',
    '빠르기는 관측 평균값입니다. 크기와 시간은 보기 좋게 조정했습니다.'
  ]);
  assert.deepEqual(SOLAR_ROTATION_COPY.labels,{
    title:'자전 비교',presetStart:'처음',presetEquator:'적도 한 바퀴',presetHigh:'60° 한 바퀴',play:'자전 재생',pause:'자전 일시정지',
    minus:'−1일',minusAria:'하루 전으로',plus:'+1일',plusAria:'하루 뒤로',slider:'지난 날수',legend:'범례',reset:'시점 복원',
    exit:'관측 종료',exitAria:'자전 비교 종료',highlightTitle:'자전 비교',highlightDesc:'위도가 다른 세 표식이 한 바퀴 도는 시간을 견주어 봅니다.',
  });
  for (const object of [SOLAR_ROTATION, SOLAR_ROTATION.markers, ...SOLAR_ROTATION.markers, SOLAR_ROTATION_COPY,...Object.values(SOLAR_ROTATION_COPY)]) assert.ok(Object.isFrozen(object));
  assert.deepEqual(sampleSolarRotation(24.936),samples);
  const sample = {...samples[0]}; formatSolarRotation(sample); assert.deepEqual(samples[0],sample);
});
test('independent playback is frame-rate invariant, stops at exact equator once, then finishes', () => {
  for (const hz of [30,60,120]) {
    let state = {...seekSolarRotationClock(0), paused:false};
    for (let i=0;i<hz*3;i++) state=advanceSolarRotationClock(state,1/hz);
    near(state.day,9,1e-9);
  }
  let state = {...seekSolarRotationClock(0), paused:false};
  const original = {...state};
  let firstStep = advanceSolarRotationClock(state,.05);
  assert.deepEqual(state,original);
  near(firstStep.day,.15);
  for(let i=0;i<300&& !state.paused;i++) state=advanceSolarRotationClock(state,.05);
  assert.equal(state.day,solarRotationPeriod(0)); assert.equal(state.paused,true);
  assert.equal(state.autoPauseArmed,false); assert.deepEqual(state.events,['equatorLap']);
  const events=[]; state={...state,paused:false};
  for(let i=0;i<300&& !state.paused;i++){ state=advanceSolarRotationClock(state,.05); events.push(...state.events); }
  assert.equal(state.day,36); assert.equal(state.paused,true); assert.deepEqual(events,['midLap','highLap','end']);
  assert.equal(seekSolarRotationClock(0).autoPauseArmed,true);
  assert.equal(seekSolarRotationClock(solarRotationPeriod(0)).autoPauseArmed,false);
  assert.equal(seekSolarRotationClock(-5).day,0); assert.equal(seekSolarRotationClock(40).day,36);
});
