/**
 * Comet Escort B educational model, v1.1.
 *
 * All forces, uncertainty intervals, and safety bounds here belong to the
 * fictional lesson specified by the supplied design. They do not predict
 * whether any real comet can be redirected. No browser or WebGL dependency.
 */
export const MODEL_VERSION = 'comet-escort-v1.1';
export const RULER = Object.freeze({
  earthMin: 7, beforeMin: 28, afterMin: 2, extentMin: 21,
  measuredNeedMin: 4.5, unmeasuredNeedMin: 17.5,
});
export const LASER = Object.freeze({ thrustN: 2.3, powerKw: 100 });
export const MASS_GUESS = Object.freeze({ min: .5, max: 2 });
export const IMPULSE = Object.freeze({ cap: .1, minFactor: .8, maxFactor: 1.2, actualFactor: .9 });
export const DUST_ZONE = Object.freeze({ minRadius: 3, maxRadius: 12 });

const AU = 149597870700;
const YEAR = 365.25 * 86400;
const MU = 1.32712440018e20;
const G = 6.67430e-11;
const A = 4.5 * AU, E = .8;
const N = Math.sqrt(MU / A ** 3), P = Math.PI * 2 / N;
const M = eccentric => eccentric - E * Math.sin(eccentric);
const timeAt = eccentric => M(eccentric) / N;
const distanceAt = eccentric => A * (1 - E * Math.cos(eccentric));
const speedAt = eccentric => Math.sqrt(MU * (2 / distanceAt(eccentric) - 1 / A));
export const COMET = Object.freeze({
  eccentricity: E, perihelionAU: .9, aphelionAU: 8.1, semiMajorAU: 4.5,
  densityKgM3: 533, periodYears: P / YEAR, periodSec: P, modelPeriodSec: 180,
  perihelionSpeedKms: speedAt(0) / 1000, aphelionSpeedKms: speedAt(Math.PI) / 1000,
  quadratureSpeedKms: speedAt(Math.acos(E)) / 1000,
});
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const validDiameter = value => Number.isFinite(value) && value > 0;
export function massKg(diameterM) {
  if (!validDiameter(diameterM)) throw new RangeError('Invalid diameter');
  return 4 / 3 * Math.PI * (diameterM / 2) ** 3 * COMET.densityKgM3;
}
export function escapeSpeedCms(diameterM) {
  return 100 * Math.sqrt(2 * G * massKg(diameterM) / (diameterM / 2));
}
export function dustRadius(activity) {
  if (!Number.isFinite(activity)) throw new RangeError('Invalid activity');
  return 3 * (1 + 3 * clamp(activity, 0, 1));
}
export function activityAt(distanceAU) {
  if (!Number.isFinite(distanceAU) || distanceAU < 0) throw new RangeError('Invalid distance');
  const x = clamp((distanceAU - 1.1 * COMET.perihelionAU) / (2.1 * COMET.perihelionAU), 0, 1);
  return 1 - x * x * (3 - 2 * x);
}
export function weighingOrbit(diameterM) {
  const radiusM = 1.5 * diameterM, grav = G * massKg(diameterM);
  return { radiusM, speedCms: 100 * Math.sqrt(grav / radiusM), periodHours: 2 * Math.PI * Math.sqrt(radiusM ** 3 / grav) / 3600 };
}

const angles = [-Math.PI, -Math.acos(E), 0, Math.acos(E), Math.PI];
const segmentLabels = ['① 먼 곳 → 접근', '② 접근 → 근일점', '③ 근일점 → 멀어짐', '④ 멀어짐 → 먼 곳'];
const sides = [['front', 'back'], ['front'], ['back'], ['front', 'back']];
const durations = [9, 7.5, 7.5, 9];
function simpson(fn, a, b) {
  const steps = 2000, h = (b - a) / steps;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < steps; i++) sum += fn(a + i * h) * (i % 2 ? 4 : 2);
  return sum * h / 3;
}
// The fictional lesson's linear timing-sensitivity model. Each segment is
// integrated once in eccentric anomaly with d(t)/d(E); no physics in the UI.
export const SEGMENTS = Object.freeze(angles.slice(0, 4).map((start, i) => {
  const end = angles[i + 1];
  const integral = simpson(x => speedAt(x) * (P - timeAt(x)) * (1 - E * Math.cos(x)) / N, start, end);
  return Object.freeze({
    id: i + 1, label: segmentLabels[i], days: (timeAt(end) - timeAt(start)) / 86400,
    years: (timeAt(end) - timeAt(start)) / YEAR,
    remainingYears: (P - timeAt(start)) / YEAR,
    endRemainingYears: (P - timeAt(end)) / YEAR,
    startTime: (M(start) + Math.PI) / (2 * Math.PI) * COMET.modelPeriodSec,
    endTime: (M(end) + Math.PI) / (2 * Math.PI) * COMET.modelPeriodSec,
    startDistanceAU: distanceAt(start) / AU, endDistanceAU: distanceAt(end) / AU,
    durationSec: durations[i], sides: Object.freeze(sides[i]),
    sensitivityMinPerMS2: 3 * A / MU * integral / 60,
  });
}));

const labels = ['가', '나', '다', '라', '마'];
const offsets = [[1, -9, -2, 9], [.5, 2, -8, -1, -5], [0, 3, 10, -2.5, 4.7], [0, 2.5, -11]];
export const ROUNDS = Object.freeze([500, 650, 800, 1000].map((diameterM, i) =>
  Object.freeze({ round: i + 1, diameterM, cases: Object.freeze(offsets[i].map((offsetMin, j) =>
    Object.freeze({ id: `r${i + 1}-${'abcde'[j]}`, label: labels[j], offsetMin }))) })));
export const ACTIONS = Object.freeze(['weigh', 'front', 'back', 'watch']);
const validShips = n => n === 1 || n === 2;
export const NUMBERED = Object.freeze({ min: 1, max: 9999, seed: 9999, cells: 56 });
const validNumber = n => Number.isInteger(n) && n >= NUMBERED.min && n <= NUMBERED.max;
// Preserve the eight published teaching examples in each round. All other
// numbers use a stable 32-bit hash of round, number and the specified seed.
// No stateful RNG: order of play, refresh and device never change the comet.
const numberedExamples = [
  [-6.75, .75, 8.75, -12.25, -7.75, 13.25, .25, 9.25],
  [6.25, -4.25, -3.25, -12.75, -8.25, -5.25, -6.75, .25],
  [12.75, 7.25, 1.75, -4.25, -11.75, -8.75, 6.25, -3.25],
  [4.75, -.75, 5.75, 9.25, -7.25, 12.25, 2.75, 4.25],
];
export function numberedCase(round, number) {
  if (!Number.isInteger(round) || !ROUNDS[round - 1] || !validNumber(number)) {
    throw new RangeError('Invalid numbered comet');
  }
  let h = (Math.imul(round, 0x9e3779cb) + Math.imul(number, 0x85ebca6b) + NUMBERED.seed) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h = (h ^ (h >>> 16)) >>> 0;
  const offsetMin = numberedExamples[round - 1][number - 1] ?? (-13.75 + .5 * Math.floor(h / 0x100000000 * NUMBERED.cells));
  return Object.freeze({ id: `r${round}-n${number}`, label: `${number}번`, offsetMin });
}
export function makeSetup(round = 1, caseIndex = 0, early = false, ships = 1, number = null) {
  const data = ROUNDS[round - 1];
  if (!Number.isInteger(round) || !data || !Number.isInteger(caseIndex) ||
      (number === null ? !data.cases[caseIndex] : caseIndex !== 0 || !validNumber(number)) ||
      typeof early !== 'boolean' || !validShips(ships)) {
    throw new RangeError('Invalid escort setup');
  }
  return { round, caseIndex, early, ships, number };
}
function checkedSetup(setup) {
  if (!setup || typeof setup !== 'object') throw new RangeError('Invalid escort setup');
  const { round, caseIndex, early, ships, number = null } = setup;
  if ([round, caseIndex, early, ships].some(v => v === undefined)) throw new RangeError('Incomplete escort setup');
  return makeSetup(round, caseIndex, early, ships, number);
}
export function segmentShiftMin(diameterM, segmentIndex, ships = 1) {
  const segment = SEGMENTS[segmentIndex];
  if (!validShips(ships) || !Number.isInteger(segmentIndex) || !segment) throw new RangeError('Invalid segment or ships');
  return ships * LASER.thrustN / massKg(diameterM) * segment.sensitivityMinPerMS2;
}

export function bandAt(center, width = RULER.afterMin) {
  if (!Number.isFinite(center) || !Number.isFinite(width) || width <= 0) throw new RangeError('Invalid time band');
  const low = center - width / 2, high = center + width / 2, half = RULER.earthMin / 2;
  const overlapMin = Math.max(0, Math.min(high, half) - Math.max(low, -half));
  const probability = overlapMin / width;
  const clear = overlapMin <= 1e-10;
  const status = clear ? 'clear' : overlapMin >= width - 1e-10 ? 'impact' : 'possible';
  const geometricProbability = clear ? 0 : probability;
  return { center, low, high, overlapMin, probability: geometricProbability, clear, status,
    geometricProbability, geometricClear: clear, estimated: false };
}
// Display points are a counting aid; the continuous overlap remains the
// authoritative probability when the band only partly covers Earth's slot.
export function ensemble(shift = 0) {
  if (!Number.isFinite(shift)) throw new RangeError('Invalid ensemble shift');
  const half = RULER.earthMin / 2;
  const hits = x => x >= -half && x < half;
  const points = Array.from({ length: RULER.beforeMin }, (_, i) => {
    const originalMin = -13.75 + i, currentMin = originalMin + shift;
    return { originalMin, currentMin, originalHit: hits(originalMin), hit: hits(currentMin) };
  });
  const band = bandAt(shift, RULER.beforeMin);
  return { points,
    count: points.filter(p => p.hit).length,
    escaped: points.filter(p => p.originalHit && !p.hit).length,
    entered: points.filter(p => !p.originalHit && p.hit).length,
    overlapMin: band.overlapMin, probability: band.probability,
  };
}
function dataFor(setup) {
  const roundData = ROUNDS[setup.round - 1];
  return { roundData, cometCase: setup.number === null ? roundData.cases[setup.caseIndex] : numberedCase(setup.round, setup.number), diameterM: roundData.diameterM };
}
function capacity(diameterM, index, ships) {
  let lateMin = 0, earlyMin = 0;
  for (let i = index; i < SEGMENTS.length; i++) {
    const amount = segmentShiftMin(diameterM, i, ships);
    if (SEGMENTS[i].sides.includes('back')) lateMin += amount;
    if (SEGMENTS[i].sides.includes('front')) earlyMin += amount;
  }
  return { lateMin, earlyMin };
}
function remainingFor(diameterM, index, ships, center, clear, card = null) {
  const { lateMin, earlyMin } = clear || card ? { lateMin: 0, earlyMin: 0 } : capacity(diameterM, index, ships);
  const lateNeedMin = Math.max(0, RULER.measuredNeedMin - center);
  const earlyNeedMin = Math.max(0, RULER.measuredNeedMin + center);
  return { lateMin, earlyMin, lateNeedMin, earlyNeedMin,
    canClear: clear || lateMin >= lateNeedMin - 1e-10 || earlyMin >= earlyNeedMin - 1e-10 };
}
function stateBand(setup, index, offset, shift) {
  const known = setup.early || index >= 2;
  const bandMin = known ? RULER.afterMin : RULER.beforeMin;
  const geometric = bandAt((known ? offset : 0) + shift, bandMin);
  // The modeled overlap can decrease even before observation. It is still
  // an estimate, not a measured arrival time; do not auto-pass until known.
  const band = known ? geometric : {
    ...geometric, clear: false, status: 'possible', estimated: true,
  };
  return { known, bandMin, band };
}
function optionsFor(setup, index, data, state, card) {
  const segment = SEGMENTS[index];
  const alreadySafe = state.known && state.band.clear;
  return ACTIONS.map(id => {
    let reason = '';
    if (!segment) reason = '이미 임무가 끝났어요.';
    else if (id === 'weigh' && (index !== 0 || state.weighed)) reason = '①구간에서 한 번 무게를 재요.';
    else if ((id === 'front' || id === 'back') && card) reason = '마지막 수단을 선택했어요. 함께 지켜봐요.';
    else if ((id === 'front' || id === 'back') && alreadySafe) reason = '비켜 가는 혜성은 밀지 않아요.';
    else if ((id === 'front' || id === 'back') && !segment.sides.includes(id)) reason = '먼지 길이라 설 수 없어요.';
    const shiftMin = segment && (id === 'front' || id === 'back')
      ? segmentShiftMin(data.diameterM, index, setup.ships) * (id === 'front' ? -1 : 1) : 0;
    const range = state.weighed ? [shiftMin, shiftMin] : [shiftMin * .5, shiftMin * 2];
    return { id, enabled: !reason, reason, shiftMin, rangeMin: [Math.min(...range), Math.max(...range)] };
  });
}
function runWithoutCard(setup, actions) {
  if (!Array.isArray(actions) || actions.length > 4) throw new RangeError('Invalid escort actions');
  const data = dataFor(setup);
  let blindMin = 0, informedMin = 0, weighed = setup.early;
  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    const state = { ...stateBand(setup, i, data.cometCase.offsetMin, blindMin + informedMin), weighed };
    const option = optionsFor(setup, i, data, state, null).find(v => v.id === action);
    if (!option?.enabled) throw new RangeError(option?.reason || 'Invalid escort action');
    if (action === 'weigh') weighed = true;
    else if (state.known) informedMin += option.shiftMin;
    else blindMin += option.shiftMin;
  }
  return { blindMin, informedMin, weighed };
}

const cardSpotsAt = [['peri', 0], ['outbound', Math.acos(E)], ['far', Math.PI]];
export const CARD_SPOTS = Object.freeze(cardSpotsAt.map(([id, angle]) => Object.freeze({
  id, label: { peri: '근일점 직후', outbound: '멀어짐', far: '먼 곳' }[id],
  minPerCms: 3 * A / MU * speedAt(angle) * (P - timeAt(angle)) * .01 / 60,
  sides: Object.freeze(id === 'far' ? ['front', 'back'] : ['back']),
})));

function no(reason) { return { allowed: false, reason }; }
export function cardGate(setup, actions, card = null) {
  setup = checkedSetup(setup);
  if (setup.round !== 4) return no('다른 방법이 있을 때는 쓰지 않아요. 넷째 판에서만 열려요.');
  if (!Array.isArray(actions) || actions.length !== 2) return no('근일점을 함께 지난 자리에서 정해요.');
  const data = dataFor(setup), state = runWithoutCard(setup, actions);
  if (card) return no('한 판에 한 번만 선택할 수 있어요.');
  const offset = data.cometCase.offsetMin;
  if (bandAt(offset).clear || bandAt(offset + state.blindMin + state.informedMin).clear)
    return no('비켜 가는 혜성이에요. 쓰지 않아요.');
  if (remainingFor(data.diameterM, 0, 2, offset, false).canClear)
    return no('한 바퀴 일찍 가고 두 대를 보내면 레이저로 돼요. 마지막 수단은 쓰지 않아요.');
  if (!state.weighed) return no('무게를 재야 넘지 않을 한도를 알 수 있어요. ①구간으로 되돌아가 무게를 재고 오세요.');
  if (actions.some(a => a === 'front' || a === 'back')) return no('마지막 수단을 쓰려면 레이저 없이 다시 함께 와야 해요.');
  return { allowed: true, reason: '' };
}
export function cardPreview(setup, actions, card) {
  setup = checkedSetup(setup);
  const { diameterM, cometCase } = dataFor(setup);
  const capCms = escapeSpeedCms(diameterM) * IMPULSE.cap;
  const gate = cardGate(setup, actions);
  const spot = CARD_SPOTS.find(v => v.id === card?.spot);
  const sign = card?.side === 'front' ? -1 : 1;
  const valid = !!spot && (card?.accord === 'early' || card?.accord === 'late') &&
    (card?.side === 'front' || card?.side === 'back') && Number.isFinite(card?.strengthCms) &&
    card.strengthCms >= 0;
  const factor = spot?.minPerCms ?? 0;
  const expectedMin = valid ? card.strengthCms * factor * sign : 0;
  const shiftLow = expectedMin * IMPULSE.minFactor, shiftHigh = expectedMin * IMPULSE.maxFactor;
  const need = Math.max(0, RULER.measuredNeedMin - sign * cometCase.offsetMin);
  const requiredCms = factor > 0 ? need / factor / IMPULSE.minFactor : 0;
  const preview = {
    allowed: false, reason: gate.reason, capCms, requiredCms, expectedMin,
    minShiftMin: Math.min(shiftLow, shiftHigh), maxShiftMin: Math.max(shiftLow, shiftHigh),
    actualMin: expectedMin * IMPULSE.actualFactor,
    percent: valid ? card.strengthCms / capCms * 100 : 0,
    minPerCms: factor,
  };
  if (!gate.allowed) return preview;
  if (!valid) preview.reason = '먼저 가설의 조건을 골라 주세요.';
  else if (card.accord === 'late' && spot.id !== 'far') preview.reason = '그때 가서 정하면 먼 곳에서만 쓸 수 있어요.';
  else if (!spot.sides.includes(card.side)) preview.reason = '먼지 길이라 그 자리에 설 수 없어요.';
  else if (card.strengthCms <= 0) preview.reason = '가상의 변화량을 먼저 정해 주세요.';
  else if (card.strengthCms > capCms + 1e-10) preview.reason = '이 세기는 혜성을 쪼갤 수 있어요. 터뜨리지 않아요.';
  else { preview.allowed = true; preview.reason = ''; }
  return preview;
}

export function derive(setup, actions = [], card = null) {
  setup = checkedSetup(setup);
  const data = dataFor(setup), offset = data.cometCase.offsetMin;
  let calculated, cardMin = 0;
  if (card) {
    if (!Array.isArray(actions) || actions.length < 2 || actions.length > 4 ||
        actions.slice(2).some(action => action !== 'watch')) throw new RangeError('Invalid card action history');
    const first = actions.slice(0, 2);
    calculated = runWithoutCard(setup, first);
    const preview = cardPreview(setup, first, card);
    if (!preview.allowed) throw new RangeError(preview.reason);
    cardMin = preview.actualMin;
    card = { accord: card.accord, spot: card.spot, side: card.side, strengthCms: card.strengthCms };
  } else {
    calculated = runWithoutCard(setup, actions);
    card = null;
  }
  const { blindMin, informedMin, weighed } = calculated;
  const segmentIndex = actions.length, shift = blindMin + informedMin + cardMin;
  const complete = segmentIndex === SEGMENTS.length;
  const { known, band, bandMin } = stateBand(setup, segmentIndex, offset, shift);
  const startClear = bandAt(offset).clear;
  const moved = actions.some(v => v === 'front' || v === 'back') || !!card;
  const outcome = complete ? (band.clear ? (moved ? 'deflected' : 'survey') : 'insufficient') : null;
  const remaining = remainingFor(data.diameterM, segmentIndex, setup.ships,
    offset + shift, known && band.clear, card);
  return {
    setup, round: setup.round, roundData: data.roundData, case: data.cometCase,
    diameterM: data.diameterM, massKg: massKg(data.diameterM),
    actions: [...actions], card, segmentIndex, complete, known, weighed, bandMin, band,
    blindMin, informedMin, cardMin, finalOffsetMin: offset + shift, startClear, outcome,
    canAutoPass: !complete && ((known && band.clear) || !!card),
    remaining,
  };
}
export function actionChoices(setup, actions = [], card = null) {
  const state = derive(setup, actions, card);
  return optionsFor(state.setup, state.segmentIndex, dataFor(state.setup), state, state.card);
}
/**
 * Look ahead only when the arrival interval is actually known. An unweighed
 * state still carries the model values for testing, but the UI must not
 * present those values as observed information (weighed=false).
 */
export function legOutlook(setup, actions = [], card = null) {
  const state = derive(setup, actions, card);
  if (!state.known || state.band.clear || state.complete || card) return null;
  const { segmentIndex, diameterM, remaining } = state;
  const side = (name, needMin) => {
    const legs = SEGMENTS.flatMap((segment, index) =>
      index >= segmentIndex && segment.sides.includes(name)
        ? [{ index, amount: segmentShiftMin(diameterM, index, state.setup.ships) }] : []);
    const allMin = legs.reduce((sum, leg) => sum + leg.amount, 0);
    const skipMin = legs.filter(leg => leg.index > segmentIndex).reduce((sum, leg) => sum + leg.amount, 0);
    return { needMin, allMin, skipMin, legs,
      allCanClear: allMin >= needMin - 1e-10, skipCanClear: skipMin >= needMin - 1e-10 };
  };
  const choices = actionChoices(state.setup, actions).filter(choice => choice.enabled).map(choice => {
    const after = derive(state.setup, [...actions, choice.id]).remaining;
    return { id: choice.id, after, fatal: remaining.canClear && !after.canClear };
  });
  return { weighed: state.weighed, canClear: remaining.canClear,
    late: side('back', remaining.lateNeedMin), early: side('front', remaining.earlyNeedMin), choices };
}
/** Last informed choice where another branch would have been solvable. */
export function lastOpenLeg(setup, actions, card = null) {
  const result = derive(setup, actions, card);
  if (result.outcome !== 'insufficient' || card) return null;
  for (let index = actions.length - 1; index >= 0; index--) {
    const outlook = legOutlook(result.setup, actions.slice(0, index));
    if (outlook?.choices.some(choice => choice.id !== actions[index] && choice.after.canClear)) return index;
  }
  return null;
}
export function rewindChoices(setup) {
  setup = checkedSetup(setup);
  return [
    { id: 'early', early: true, ships: setup.ships },
    { id: 'ships', early: setup.early, ships: 2 },
    { id: 'both', early: true, ships: 2 },
  ].map(({ id, early, ships }) => {
    const next = makeSetup(setup.round, setup.caseIndex, early, ships, setup.number);
    const { cometCase, diameterM } = dataFor(next);
    const { lateMin, earlyMin, canClear } = remainingFor(diameterM, early ? 0 : 2, ships, cometCase.offsetMin, bandAt(cometCase.offsetMin).clear);
    return { id, setup: next, earlyMin, lateMin, canClear, enabled: next.early !== setup.early || next.ships !== setup.ships };
  });
}
export function periGate(setup, actions) {
  const s = derive(setup, actions);
  return { atPeri: s.segmentIndex === 2, narrowed: s.known && !s.setup.early,
    canClear: s.remaining.canClear, canAutoPass: s.canAutoPass, rewinds: rewindChoices(setup) };
}

export function makeRecord(setup, actions, card = null) {
  const s = derive(setup, actions, card);
  if (!s.complete) throw new RangeError('Escort record requires all four segments');
  return {
    version: 1, modelVersion: MODEL_VERSION, round: s.setup.round, caseId: s.case.id,
    caseIndex: s.setup.caseIndex, early: s.setup.early, ships: s.setup.ships, number: s.setup.number,
    actions: s.actions, card: s.card, diameterM: s.diameterM, weighed: s.weighed,
    bandBeforeMin: s.setup.early ? RULER.afterMin : RULER.beforeMin, bandAfterMin: s.bandMin,
    blindMin: s.blindMin, informedMin: s.informedMin, cardMin: s.cardMin,
    finalOffsetMin: s.finalOffsetMin, startClear: s.startClear, outcome: s.outcome,
  };
}
function matches(value, expected) {
  if (typeof expected === 'number') return Number.isFinite(value) && Math.abs(value - expected) <= 1e-9;
  if (Array.isArray(expected)) return Array.isArray(value) && value.length === expected.length && expected.every((v, i) => matches(value[i], v));
  if (expected && typeof expected === 'object') return !!value && typeof value === 'object' &&
    !Array.isArray(value) && Object.keys(expected).every(key => matches(value[key], expected[key])) &&
    Object.keys(value).length === Object.keys(expected).length;
  return value === expected;
}
export function replay(record) {
  if (!record || typeof record !== 'object' || record.version !== 1 ||
      record.modelVersion !== MODEL_VERSION) return null;
  try {
    const setup = checkedSetup(record);
    if (record.card !== null && (!record.card || typeof record.card !== 'object')) return null;
    const expected = makeRecord(setup, record.actions, record.card);
    return matches(record, expected) ? expected : null;
  } catch {
    return null;
  }
}

/** Classify by knowledge of arrival time, not just by mass measurement. */
export function recordKind(record) {
  if (record.card) return 'card';
  const pushed = action => action === 'front' || action === 'back';
  if (!record.early && record.actions.slice(0, 2).some(pushed)) return 'blind';
  if (record.actions.some(pushed)) return 'informed';
  return 'survey';
}
/** Null means two current, replayable records satisfy the lesson's comparison. */
export function evidenceProblem(first, second) {
  const a = replay(first), b = replay(second);
  if (!a || !b) return 'invalid';
  if (a.round !== b.round) return 'needRound';
  const kinds = [recordKind(a), recordKind(b)];
  if (!kinds.includes('blind')) return 'needBlind';
  if (!kinds.includes('informed')) return 'needInformed';
  return null;
}
