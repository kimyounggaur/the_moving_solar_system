// Differential rotation fit: MDI 1996–2010, in degrees per day.
// The pure model has no scene or clock dependencies.
const markers = Object.freeze([
  Object.freeze({ id: 'equator', label: '적도', spoken: '적도', latitude: 0, shape: 'circle', color: '#ffffff' }),
  Object.freeze({ id: 'mid', label: '30°', spoken: '30도', latitude: 30, shape: 'triangle', color: '#9be7ff' }),
  Object.freeze({ id: 'high', label: '60°', spoken: '60도', latitude: 60, shape: 'square', color: '#e6c2ff' }),
]);
export const SOLAR_ROTATION = Object.freeze({
  version: 'solar-rotation-mdi9610-v1', A: 14.437, B: -1.48, C: -2.99,
  maxDay: 36, daysPerSecond: 3, sliderStep: 0.1, measuredLatitude: 75, markers,
});
export function solarRotationRate(latitudeDeg) {
  const s2 = Math.sin(latitudeDeg * Math.PI / 180) ** 2;
  return SOLAR_ROTATION.A + SOLAR_ROTATION.B * s2 + SOLAR_ROTATION.C * s2 * s2;
}
export function solarRotationPeriod(latitudeDeg) { return 360 / solarRotationRate(latitudeDeg); }
export function solarRotationLag(latitudeDeg, day) { return (SOLAR_ROTATION.A - solarRotationRate(latitudeDeg)) * day; }
export function solarRotationProgress(latitudeDeg, day) {
  const degrees = solarRotationRate(latitudeDeg) * day;
  const whole = Math.round(degrees), laps = Math.floor(whole / 360);
  return { degrees, laps, within: whole - laps * 360 };
}
export function clampSolarRotationDay(value) {
  return Number.isFinite(value) ? Math.min(SOLAR_ROTATION.maxDay, Math.max(0, value)) : 0;
}
export function sampleSolarRotation(day) {
  day = clampSolarRotationDay(day);
  return markers.map(marker => {
    const { latitude } = marker, progress = solarRotationProgress(latitude, day);
    const rate = solarRotationRate(latitude), period = solarRotationPeriod(latitude);
    return { ...marker, rate, period, ...progress, lag: solarRotationLag(latitude, day), lapDay: progress.laps >= 1 ? period : null };
  });
}
export function formatSolarRotation(sample) {
  const progress = sample.laps ? `${sample.laps}바퀴 +${sample.within}°` : `${sample.within}°`;
  return sample.id === 'equator' ? progress : `${progress} · ${Math.round(sample.lag)}° 뒤`;
}
export function formatSolarRotationSpoken(sample) {
  const progress = sample.laps ? `${sample.laps}바퀴 더하기 ${sample.within}도` : `${sample.within}도`;
  return `${sample.spoken} 표식, ${progress}` + (sample.id === 'equator' ? '' : `, 적도보다 ${Math.round(sample.lag)}도 뒤`);
}
export function formatSolarRotationDay(day) { return `${clampSolarRotationDay(day).toFixed(1)}일째`; }
export function formatSolarRotationLaps(day) {
  return '한 바퀴: ' + sampleSolarRotation(day).map(s => `${s.label} ${s.lapDay === null ? '—' : s.lapDay.toFixed(1) + '일'}`).join(' · ');
}
export function formatSolarRotationSummary(day) {
  const samples = sampleSolarRotation(day);
  const a = Math.round(samples[1].lag), b = Math.round(samples[2].lag);
  if (clampSolarRotationDay(day) < .05) return '세 표식이 기준선에 나란히 있습니다. 자전 재생을 누르세요.';
  if (samples[2].laps) return '세 표식이 모두 한 바퀴를 마쳤습니다. 위도가 높을수록 오래 걸렸습니다.';
  if (samples[1].laps) return `적도와 30° 표식이 한 바퀴를 마쳤습니다. 60° 표식은 ${b}° 뒤에 있습니다.`;
  if (samples[0].laps) return `적도 표식이 한 바퀴를 마쳤습니다. 30° 표식은 ${a}°, 60° 표식은 ${b}° 뒤에 있습니다.`;
  return `적도 표식이 앞서 갑니다. 30° 표식은 ${a}°, 60° 표식은 ${b}° 뒤에 있습니다.`;
}
const first = solarRotationPeriod(0), mid = solarRotationPeriod(30), high = solarRotationPeriod(60);
const delay = (lat, day) => Math.round(solarRotationLag(lat, day));
export const SOLAR_ROTATION_COPY = Object.freeze({
  announce: Object.freeze({
    enter: '자전 비교. 세 표식이 기준선에 나란히 있습니다. 자전 재생을 누르세요.',
    equatorLap: `적도 표식이 한 바퀴를 마쳤습니다. 30도 표식은 ${delay(30, first)}도, 60도 표식은 ${delay(60, first)}도 뒤에 있습니다.`,
    midLap: `30도 표식이 ${mid.toFixed(1)}일 만에 한 바퀴를 마쳤습니다.`,
    highLap: `60도 표식이 ${high.toFixed(1)}일 만에 한 바퀴를 마쳤습니다.`,
    end: '36일째입니다. 위도가 높을수록 한 바퀴가 오래 걸렸습니다.',
    restart: '처음부터 다시 재생합니다.',
    presetStart: '처음, 0일째. 세 표식이 기준선에 나란히 있습니다.',
    presetEquator: `적도 한 바퀴, ${first.toFixed(1)}일째. 30도 표식은 ${delay(30, first)}도, 60도 표식은 ${delay(60, first)}도 뒤에 있습니다.`,
    presetHigh: `60도 한 바퀴, ${high.toFixed(1)}일째. 30도 표식은 ${delay(30, high)}도, 60도 표식은 ${delay(60, high)}도 뒤에 있습니다.`,
    failed: '자전 비교를 준비하지 못했습니다. 다시 열어 주세요.',
  }),
  legend: Object.freeze([
    '흰 점선은 우주에 고정한 기준선입니다. 태양과 함께 돌지 않습니다.',
    '굵은 선은 처음에 기준선 위에 있던 표면입니다. 옅은 선은 30° 간격으로 놓은 같은 선입니다.',
    '세 표식과 선은 설명을 위한 가상 표시입니다.',
    '태양은 기체(플라스마)로 된 공이라 단단한 행성처럼 한 덩어리로 돌지 않습니다.',
    '적도가 가장 빠르고 극으로 갈수록 느립니다. 과학자들은 흑점의 움직임을 따라가다 이 차이를 처음 알아냈습니다.',
    '빠르기는 관측 평균값입니다. 크기와 시간은 보기 좋게 조정했습니다.',
  ]),
  labels: Object.freeze({
    title: '자전 비교', presetStart: '처음', presetEquator: '적도 한 바퀴', presetHigh: '60° 한 바퀴',
    play: '자전 재생', pause: '자전 일시정지', minus: '−1일', minusAria: '하루 전으로', plus: '+1일', plusAria: '하루 뒤로',
    slider: '지난 날수', legend: '범례', reset: '시점 복원', exit: '관측 종료', exitAria: '자전 비교 종료',
    highlightTitle: '자전 비교', highlightDesc: '위도가 다른 세 표식이 한 바퀴 도는 시간을 견주어 봅니다.',
  }),
});
export function seekSolarRotationClock(day) {
  const clamped = clampSolarRotationDay(day);
  return { day: clamped, paused: true, autoPauseArmed: clamped < first - 1e-9 };
}
export function advanceSolarRotationClock(state, dt) {
  if (state.paused) return { ...state, events: [] };
  const next = Math.min(SOLAR_ROTATION.maxDay, state.day + Math.min(.05, Math.max(0, Number.isFinite(dt) ? dt : 0)) * SOLAR_ROTATION.daysPerSecond);
  if (state.autoPauseArmed && state.day < first && first <= next) {
    return { day: first, paused: true, autoPauseArmed: false, events: ['equatorLap'] };
  }
  const events = [];
  if (state.day < mid && mid <= next) events.push('midLap');
  if (state.day < high && high <= next) events.push('highLap');
  const paused = next >= SOLAR_ROTATION.maxDay;
  if (paused) events.push('end');
  return { day: next, paused, autoPauseArmed: state.autoPauseArmed, events };
}
