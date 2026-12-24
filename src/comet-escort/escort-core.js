// Educational hypothesis model, independent of Three.js and the live simulation.
// AU, solar GM and Julian year use SI units; other assumptions are explicitly fictional.
export const MODEL_VERSION = 'comet-escort-v1';
export const RULER = Object.freeze({ earthMin: 7, blindWidthMin: 28, informedWidthMin: 2,
  knownRequiredMin: 4.5, blindRequiredMin: 17.5, extentMin: 26 });
const AU = 149597870700;
const SOLAR_GM = 1.32712440018e20;
const G = 6.67430e-11;
const YEAR = 31557600;
const E = 0.8;
const A = 4.5 * AU;
const N = Math.sqrt(SOLAR_GM / A ** 3);
const PERIOD = 2 * Math.PI / N;
const ECCENTRIC_ANOMALIES = [Math.PI, 2 * Math.PI - Math.acos(E), 2 * Math.PI,
  2 * Math.PI + Math.acos(E), 3 * Math.PI];
const MODEL_TIMES = [0, 85.32, 90, 94.68, 180];
const LABELS = ['먼 곳 → 접근', '접근 → 근일점', '근일점 → 멀어짐', '멀어짐 → 먼 곳'];
const SPEEDS = [10, 37, 37, 10];
const SIDE_RULES = [['front', 'back'], ['front'], ['back'], ['front', 'back']];
export const COMET = Object.freeze({ eccentricity: E, perihelionAU: 0.9,
  semimajorAU: 4.5, aphelionAU: 8.1, densityKgM3: 533, periodYears: PERIOD / YEAR,
  periodSeconds: PERIOD, modelPeriodSeconds: 180 });
export const LASER = Object.freeze({ thrustN: 2.3, powerKW: 100 });
export const MASS_GUESS = Object.freeze({ min: 0.5, max: 2 });
export const DUST_ZONE = Object.freeze({ minFactor: 3, maxFactor: 12 });
export const IMPULSE = Object.freeze({ escapeFraction: 0.1, lower: 0.8, upper: 1.2, actualFactor: 0.9 });

const timeAt = anomaly => (anomaly - E * Math.sin(anomaly) - Math.PI) / N;
const radiusAt = anomaly => A * (1 - E * Math.cos(anomaly));
const speedAt = anomaly => Math.sqrt(SOLAR_GM * (2 / radiusAt(anomaly) - 1 / A));
const untilEventAt = anomaly => 1.5 * PERIOD - timeAt(anomaly);
const segmentIntegrand = anomaly => speedAt(anomaly) * untilEventAt(anomaly) * (1 - E * Math.cos(anomaly)) / N;
function simpson(fn, lo, hi, steps = 2000) {
  const h = (hi - lo) / steps;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return h * sum / 3;
}
export const SEGMENTS = Object.freeze(LABELS.map((label, i) => {
  const lo = ECCENTRIC_ANOMALIES[i], hi = ECCENTRIC_ANOMALIES[i + 1];
  return Object.freeze({ id: i + 1, label, startTime: MODEL_TIMES[i], endTime: MODEL_TIMES[i + 1],
    durationSeconds: [9, 7.5, 7.5, 9][i], allowedSides: Object.freeze(SIDE_RULES[i]),
    startYears: untilEventAt(lo) / YEAR, endYears: untilEventAt(hi) / YEAR,
    lengthYears: (timeAt(hi) - timeAt(lo)) / YEAR, speedKmS: SPEEDS[i],
    accelerationCoefficient: 3 * A / SOLAR_GM * simpson(segmentIntegrand, lo, hi) });
}));
const CASE_LABELS = ['가', '나', '다', '라'];
const OFFSETS_BY_ROUND = [[1, -9, -2, 9], [.5, 2, -8, -1], [0, 3, 10, -2.5], [0, 2.5, -11]];
export const ROUNDS = Object.freeze([500, 650, 800, 1000].map((diameterM, i) => Object.freeze({
  id: i + 1, diameterM, cases: Object.freeze(OFFSETS_BY_ROUND[i].map((offsetMin, j) => Object.freeze({ id: CASE_LABELS[j], offsetMin })))
})));
const ACTIONS = Object.freeze(['weigh', 'front', 'back', 'watch']);
const SIDES = ['front', 'back'];
const SPOTS = Object.freeze({ peri: 2, departure: 3, far: 4 });
const validNumber = v => typeof v === 'number' && Number.isFinite(v);
const isClear = x => Math.abs(x) >= RULER.knownRequiredMin - 1e-12;
export const dustRadiusFactor = activity => DUST_ZONE.minFactor * (1 + 3 * Math.max(0, Math.min(1, activity)));
export const massFor = diameterM => 4 / 3 * Math.PI * (diameterM / 2) ** 3 * COMET.densityKgM3;
export function weighOrbit(diameterM) {
  const distanceM = 1.5 * diameterM;
  const speed = Math.sqrt(G * massFor(diameterM) / distanceM);
  return { distanceM, speedCms: speed * 100, periodHours: 2 * Math.PI * distanceM / speed / 3600 };
}
export const limitCmsFor = diameterM => Math.sqrt(2 * G * massFor(diameterM) / (diameterM / 2)) * 100 * IMPULSE.escapeFraction;
export function laserShiftMin(diameterM, index, ships = 1) {
  if (!validNumber(diameterM) || diameterM <= 0 || !Number.isInteger(index) || index < 0 || index >= SEGMENTS.length || ![1, 2].includes(ships)) throw new Error('Invalid laser model parameters');
  return SEGMENTS[index].accelerationCoefficient * LASER.thrustN * ships / massFor(diameterM) / 60;
}
export function impulseCoefficientMin(spot) {
  if (!Object.hasOwn(SPOTS, spot)) throw new Error('Invalid fictional impulse spot');
  const anomaly = ECCENTRIC_ANOMALIES[SPOTS[spot]];
  return 3 * A / SOLAR_GM * speedAt(anomaly) * untilEventAt(anomaly) * .01 / 60;
}
export function initialize(round = 1, caseIndex = 0, early = false, ships = 1) {
  if (!Number.isInteger(round) || round < 1 || round > ROUNDS.length || !Number.isInteger(caseIndex) ||
      caseIndex < 0 || caseIndex >= ROUNDS[round - 1].cases.length || typeof early !== 'boolean' || ![1, 2].includes(ships)) {
    throw new Error('Invalid escort preparation');
  }
  return { round, caseIndex, early, ships };
}
function readPrep(prep) {
  if (!prep || !Object.hasOwn(prep, 'round') || !Object.hasOwn(prep, 'caseIndex') || !Object.hasOwn(prep, 'early') || !Object.hasOwn(prep, 'ships')) throw new Error('Invalid escort preparation');
  return initialize(prep.round, prep.caseIndex, prep.early, prep.ships);
}
function band(centerMin, widthMin) {
  const half = widthMin / 2;
  const overlap = Math.max(0, Math.min(centerMin + half, RULER.earthMin / 2) - Math.max(centerMin - half, -RULER.earthMin / 2));
  return { centerMin, widthMin, probability: overlap / widthMin, clear: overlap <= 1e-12,
    classification: overlap <= 1e-12 ? 'clear' : overlap >= widthMin - 1e-12 ? 'hit' : 'possible',
    lowerMin: centerMin - half, upperMin: centerMin + half };
}
export function laserCapacity(diameterM, ships, fromIndex, centerMin, early = false) {
  let frontMin = 0, backMin = 0;
  for (let i = fromIndex; i < SEGMENTS.length; i++) {
    const delta = laserShiftMin(diameterM, i, ships);
    if (SEGMENTS[i].allowedSides.includes('front')) frontMin += delta;
    if (SEGMENTS[i].allowedSides.includes('back')) backMin += delta;
  }
  const needFrontMin = Math.max(0, RULER.knownRequiredMin + centerMin);
  const needBackMin = Math.max(0, RULER.knownRequiredMin - centerMin);
  return { early, ships, frontMin, backMin, needFrontMin, needBackMin,
    possible: isClear(centerMin) || frontMin + 1e-12 >= needFrontMin || backMin + 1e-12 >= needBackMin };
}
function enabledActions(prep, index, diameterM, current, weighed, informed, hasCard) {
  if (index >= 4) return [];
  const delta = laserShiftMin(diameterM, index, prep.ships);
  return ACTIONS.map(id => {
    let reason = '';
    if (id === 'weigh' && (index !== 0 || weighed)) reason = weighed ? '이미 무게를 쟀어요.' : '①구간에서만 무게를 재요.';
    if (SIDES.includes(id)) {
      if (hasCard) reason = '마지막 수단을 정한 판은 더 밀지 않아요.';
      else if (informed && current.clear) reason = '비켜 가는 혜성은 밀지 않아요.';
      else if (!SEGMENTS[index].allowedSides.includes(id)) reason = '먼지 길이라 설 수 없어요.';
    }
    const deltaMin = id === 'front' ? -delta : id === 'back' ? delta : 0;
    return { id, enabled: !reason, reason, deltaMin, known: weighed, blind: !informed && SIDES.includes(id) };
  });
}
// A single history is the source of truth. No hidden mutable simulation state.
function calculate(prepInput, actionsInput, cardInput = null) {
  const prep = readPrep(prepInput);
  if (!Array.isArray(actionsInput) || actionsInput.length > 4) throw new Error('Invalid escort action history');
  const actions = [...actionsInput];
  const round = ROUNDS[prep.round - 1];
  const selected = round.cases[prep.caseIndex];
  const offset = selected.offsetMin;
  const diameterM = round.diameterM;
  let weighed = prep.early, informed = prep.early;
  let blindMin = 0, informedMin = 0, cardMin = 0;
  let card = null;
  const getBand = () => informed ? band(offset + blindMin + informedMin + cardMin, RULER.informedWidthMin) : band(blindMin, RULER.blindWidthMin);
  if (cardInput && actions.length < 2) throw new Error('Fictional impulse may only be chosen after perihelion');
  for (let i = 0; i < actions.length; i++) {
    // Card is chosen at perihelion, before the third action.
    if (i === 2 && cardInput) {
      const preview = cardPreview(prep, actions.slice(0, 2), cardInput);
      if (!preview.allowed) throw new Error(preview.reason || 'Invalid fictional impulse');
      card = canonicalCard(cardInput);
      cardMin = preview.actualMin;
    }
    const action = actions[i];
    const allowed = enabledActions(prep, i, diameterM, getBand(), weighed, informed, !!card).find(item => item.id === action);
    if (!allowed?.enabled) throw new Error(allowed?.reason || 'Invalid escort action');
    if (action === 'weigh') weighed = true;
    if (informed) informedMin += allowed.deltaMin;
    else blindMin += allowed.deltaMin;
    if (i === 1) informed = true;
  }
  if (actions.length === 2 && cardInput) {
    const preview = cardPreview(prep, actions, cardInput);
    if (!preview.allowed) throw new Error(preview.reason || 'Invalid fictional impulse');
    card = canonicalCard(cardInput);
    cardMin = preview.actualMin;
  }
  const current = getBand();
  const nextIndex = actions.length;
  const finalOffsetMin = offset + blindMin + informedMin + cardMin;
  const options = {
    current: laserCapacity(diameterM, prep.ships, nextIndex, current.centerMin, prep.early),
    rewinds: [['early', true, prep.ships], ['two', prep.early, 2], ['both', true, 2]].map(([id, early, ships]) => ({
      id, ...laserCapacity(diameterM, ships, early ? 0 : 2, offset, early)
    }))
  };
  const moved = actions.some(id => SIDES.includes(id)) || !!card;
  const outcome = nextIndex === 4 ? current.clear ? moved ? 'clear' : 'observed' : 'insufficient' : null;
  return { prep, round: prep.round, caseIndex: prep.caseIndex, caseId: selected.id, diameterM, massKg: massFor(diameterM),
    weighed, informed, bandBeforeMin: prep.early ? RULER.informedWidthMin : RULER.blindWidthMin, bandAfterMin: current.widthMin,
    blindMin, informedMin, cardMin, finalOffsetMin, startClear: isClear(offset), outcome,
    phase: nextIndex >= 4 ? 'result' : nextIndex === 2 ? 'peri' : 'choose', nextIndex, actions, card,
    ...current, riskBefore: band(0, RULER.blindWidthMin).probability, weighOrbit: weighOrbit(diameterM), options,
    needsMore: informed && !current.clear && !options.current.possible && !card,
    autoWatch: nextIndex < 4 && (informed && current.clear || !!card),
    allowedActions: enabledActions(prep, nextIndex, diameterM, current, weighed, informed, !!card) };
}
export function derive(prep, actions = [], card = null) { return calculate(prep, actions, card); }
export function cardGate(prep, actions) {
  const current = calculate(prep, actions);
  let reason = '';
  if (current.round !== 4) reason = '다른 방법이 있을 때는 쓰지 않아요. 넷째 판에서만 열려요.';
  else if (current.nextIndex !== 2) reason = '근일점을 함께 지난 자리에서 정해요.';
  else if (current.clear || current.startClear) reason = '비켜 가는 혜성이에요. 쓰지 않아요.';
  else if (current.options.rewinds[2].possible) reason = '한 바퀴 일찍 가고 두 대를 보내면 레이저로 돼요. 마지막 수단은 쓰지 않아요.';
  else if (!current.weighed) reason = '무게를 재야 쪼개지지 않을 한도를 알 수 있어요. ①구간으로 되돌아가 무게를 재고 오세요.';
  return { allowed: !reason, reason };
}
function canonicalCard(card) {
  return { accord: card.accord, spot: card.spot, side: card.side, strengthCms: card.strengthCms };
}
// The final educational card only models a hypothetical speed change, not a device.
export function cardPreview(prep, actions, input) {
  const current = calculate(prep, actions);
  const gate = cardGate(prep, actions);
  const limitCms = limitCmsFor(current.diameterM);
  const maxCms = limitCms * 1.3;
  const validSpot = !!input && Object.hasOwn(SPOTS, input.spot);
  const validSide = !!input && SIDES.includes(input.side);
  const validAccord = !!input && ['early', 'late'].includes(input.accord);
  const coefficientMin = validSpot ? impulseCoefficientMin(input.spot) : 0;
  const sign = input?.side === 'front' ? -1 : 1;
  const needMin = sign === -1 ? Math.max(0, RULER.knownRequiredMin + current.centerMin) : Math.max(0, RULER.knownRequiredMin - current.centerMin);
  const requiredCms = coefficientMin ? needMin / (coefficientMin * IMPULSE.lower) : 0;
  const strength = validNumber(input?.strengthCms) ? input.strengthCms : 0;
  const expectedMin = sign * coefficientMin * strength;
  const low = expectedMin * IMPULSE.lower, high = expectedMin * IMPULSE.upper;
  const actualMin = expectedMin * IMPULSE.actualFactor;
  let reason = gate.reason;
  if (!reason && (!validSpot || !validSide || !validAccord || !validNumber(input?.strengthCms) || strength <= 0)) reason = '고를 값을 확인해 주세요.';
  if (!reason && input.accord === 'late' && input.spot !== 'far') reason = '그때 가서 정하면 먼 곳에서만 할 수 있어요.';
  if (!reason && input.spot !== 'far' && input.side !== 'back') reason = '먼지 길이라 설 수 없어요.';
  if (!reason && strength > limitCms + 1e-12) reason = '이 세기는 혜성을 쪼갤 수 있어요. 터뜨리지 않아요.';
  return { allowed: !reason, reason, limitCms, maxCms, requiredCms, coefficientMin, expectedMin,
    minMin: Math.min(low, high), maxMin: Math.max(low, high), actualMin,
    percent: strength / limitCms * 100,
    projectedOffsetMin: current.centerMin + actualMin,
    clear: isClear(current.centerMin + actualMin) };
}
export function makeRecord(prep, actions, card = null) {
  const state = derive(prep, actions, card);
  if (state.phase !== 'result') throw new Error('Only a finished escort can be recorded');
  return { version: 1, modelVersion: MODEL_VERSION, round: state.round, caseId: state.caseId, caseIndex: state.caseIndex,
    early: state.prep.early, ships: state.prep.ships, actions: [...state.actions], card: state.card,
    diameterM: state.diameterM, weighed: state.weighed, bandBeforeMin: state.bandBeforeMin, bandAfterMin: state.bandAfterMin,
    blindMin: state.blindMin, informedMin: state.informedMin, cardMin: state.cardMin,
    finalOffsetMin: state.finalOffsetMin, startClear: state.startClear, outcome: state.outcome };
}
function same(a, b) {
  if (Object.is(a, b) || a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && same(a[key], b[key]));
}
export function replay(record) {
  try {
    if (!record || record.version !== 1 || record.modelVersion !== MODEL_VERSION) return null;
    const canonical = makeRecord(initialize(record.round, record.caseIndex, record.early, record.ships), record.actions, record.card);
    return same(record, canonical) ? canonical : null;
  } catch { return null; }
}
