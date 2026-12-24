import { amount, signedText as sharedSignedText, bandText as sharedBandText, chanceWhy } from '../time-ruler/time-ruler.js';
// All display language for the separate Comet Escort scenario. Numeric labels
// receive values from the rules instead of carrying a parallel physical model.
export const T = Object.freeze({
  title: '혜성 길동무', badge: '가설 재현', exit: '비행 복귀', fictional: '지어낸 혜성',
  briefing: '임무 안내', rounds: '판을 고르세요', start: '임무 시작', why: '왜?', cards: '카드',
  intro: [
    '지어낸 이야기예요.',
    '어떤 혜성이 먼 훗날 지구가 지나는 길에 올 수 있어요.',
    '먼저 혜성과 함께 가며 도착할 때를 재고, 필요할 때만 살짝 밀어 봐요.',
    '부서지는 장면도 실패도 없어요. 결과를 보고 같은 혜성을 다시 만날 수 있어요.',
  ],
  roundIntro: ['가벼운 혜성부터 함께 가요.', '더 큰 혜성에는 다른 준비가 필요할 수 있어요.',
    '일찍 도착하고 더 많은 우주선을 보내는 방법을 함께 견줘 봐요.', '다른 방법이 충분하지 않을 때의 가설을 살펴봐요.'],
  ruler: '도착 시각 자', rulerLeft: '← 일찍', rulerRight: '늦게 →', earthSlot: '지구 칸 7분',
  choice: '이 구간에서 할 일을 하나 고르세요.', depart: '출발 ▶', skip: '건너뛰기', continue: '계속 ▶',
  weigh: '무게 재기', front: '앞에서 데우기', back: '뒤에서 데우기', watch: '지켜보기',
  watchSecond: '함께 가며 지켜보기', stopPushing: '그만 밀기', blind: '모르는 채 ',
  blindWarning: '어느 쪽으로 올지 모르고 밀어요. 비켜 갈 혜성을 맞게 만들 수도 있어요. 띠가 통째로 밀릴 뿐, 맞을 가능성은 그대로예요.',
  notEnoughWarning: '이 일로는 띠가 지구 칸을 벗어나지 못해요. 기록을 남기고 되감아 다른 방법을 살펴볼 수 있어요.',
  measured: '핵을 부수지 않고 끌어당기는 힘을 재요.', stable: '밀지 않고 함께 지나가요.',
  periTitle: '근일점을 함께 지났어요', periNarrow: '혜성이 스스로 미는 양을 쟀어요. 띠가 28분에서 2분으로 좁아졌어요.',
  periKnown: '앞서 띠를 좁혔어요. 잰 값으로 이제 남은 길을 살펴봐요.', undo: '되돌리기', autoClear: '비켜 가는 혜성은 더 밀지 않아요. 남은 구간을 지켜봐요.',
  rewindTitle: '준비를 바꿔 다시 가 볼까요?', rewindEarly: '한 바퀴 일찍 도착했다면', rewindShips: '우주선이 두 대였다면',
  rewindBoth: '한 바퀴 일찍, 두 대였다면', canClear: '띠를 벗어날 수 있어요', notEnough: '이 준비로는 모자라요',
  resultDay: '그날', deflected: '비켜 갔어요', survey: '탐사 임무 완료', insufficient: '이대로는 모자라요',
  impact: '이대로면 맞아요', possible: '이대로면 맞을 수 있어요', clear: '이대로도 비켜 가요',
  mass: '무게', band: '띠', blindPush: '모르는 채 민 양', informedPush: '재고 나서 민 양', cardPush: '카드로 민 양', arrival: '지나는 때',
  weighed: '무게를 쟀어요', notWeighed: '무게를 재지 않았어요', initialClearWarning: '처음에는 비켜 갈 혜성이었어요. 모르는 채 민 결과를 비교해 봐요.', lessonResult: '재고 나면 4.5분만 밀면 돼요. 모르는 채였다면 17.5분을 밀어야 했어요.',
  comparison: '지어낸 작은 혜성이에요. 사람이 다녀온 혜성(67P)이었다면 이 모형에서 도착 시각을 약 1.5초밖에 바꾸지 못해요.',
  saving: '관측일지에 기록하는 중이에요.', saved: '관측일지에 기록했어요.', temporary: '이번 접속에서만 기록을 볼 수 있어요.',
  rerun: '같은 혜성 다시', next: '다음 혜성', other: '다른 판', backPeri: '근일점으로 되감기',
  no3D: '3D를 켤 수 없어 그림으로 보여 줘요.', orbit: '혜성의 길', sun: '태양', dust: '먼지 구역', ship: '우주선',
  dustHint: '핵 반지름의 배수', dustRetreat: '먼지가 짙어져 자동 조종이 물러나요.', dustApproach: '먼지가 줄어 자동 조종이 다가가요.', close: '닫기', lastCard: '마지막 수단 카드 보기',
  lastTitle: '마지막 수단: 멀찍이서 터뜨리기', hypothetical: '만약에', world: '세계가 함께 정했다면',
  lastIntro: '혜성을 부수지 않고 아주 조금만 속도를 바꾼다는 가설이에요. 실제로 쓸 수 있는 방법을 가르치는 카드가 아니며 국제 약속과 실제 검증이 필요한 상황이에요.',
  lastDisclaimer: '게임은 가설 속 속도 변화를 비교해요. 폭발의 크기나 장치는 다루지 않아요.',
  accord: '함께 정하는 일', accordEarly: '미리 정해 두었다', accordLate: '그때 가서 정한다',
  timing: '언제', spotPeri: '근일점 직후', spotOutbound: '멀어짐', spotFar: '먼 곳', side: '어느 쪽',
  sideBack: '늦게 지나게', sideFront: '일찍 지나게', strength: '가설 모형 속 속도 변화', fit: '필요한 만큼 맞추기',
  capDanger: '이 세기는 혜성을 쪼갤 수 있어요. 터뜨리지 않아요.', burst: '가설 적용',
  confirm: '정말 이 가설을 적용할까요? 한 판에 한 번이에요.', confirmYes: '적용하기', rewindAccord: '되감기: 미리 정해 두었다면',
  burstFrames: ['우주선은 안전한 곳으로 물러나요.', '짧은 빛으로 가설을 살펴봐요.', '혜성은 부서지지 않고 그대로 지나가요.'],
  stageLabels: ['①', '②', '③', '④'], stageDays: '일째', remaining: '문제의 날까지',
  cardLocked: '다른 방법이 있을 때는 쓰지 않아요.',
  rules: '규칙과 숫자', summary: '모아 보기', chooseComet: '혜성을 고르세요', newComet: '새 혜성', firstTip: '처음이면 이것부터',
  tried: '해 봤어요', research: '연구 중이에요', untried: '해 본 적 없어요',
  outlook: '남은 구간으로 될까', need: '필요한 양', allLegs: '구간을 다 쓰면', thisLeg: '이 구간을 밀면', skipLeg: '이 구간을 쉬면',
  notKnownMass: '무게를 재지 않아 얼마나 밀릴지, 남은 구간으로 되는지 미리 알 수 없어요.',
  allInsufficient: '남은 구간을 다 써도 모자라요. 끝까지 가면 되감기 손잡이로 준비를 바꿔 볼 수 있어요.',
  noOpenLeg: '재고 난 뒤에는 이 준비로 풀 길이 없었어요.', openLeg: '바꿀 수 있던 마지막 곳', blindLeg: '모르는 채 민 곳',
  rewindLegs: '구간으로 되감기', laserDistance: '튀어나온 먼지가 거울에 붙지 않게 10 km 떨어져서 쏴요.',
  blindIntro: '어느 쪽으로 올지 모르고 밀어요. 비켜 갈 혜성을 맞게 만들 수도 있어요.',
  slider: '혜성이 오는 시각을 옮겨 보세요', lastCardNote: '마지막 수단이에요. 여러 나라가 함께 정해야 해요. 실제로 사용한 방법이 아니며 국제 약속과 안전성 검증이 필요해요.',
  summaryMissing: '같은 판에서 재고 나서 밀기와 모르는 채 밀기를 각각 기록하세요.',

});

export const WHY = Object.freeze([
  ['시각 자는 왜 7분일까?', '이 모형의 지구 칸은 지구가 궤도 위 자기 크기만큼 지나가는 데 걸리는 시간을 어림한 7분이에요. 실제 위험을 판정하는 기준은 아니에요.'],
  ['모르는 채 밀면 왜 소용이 없을까?', '넓은 띠는 어느 쪽으로 올지 모르는 상태예요. 10.5분까지는 띠가 지구 칸을 다 덮은 채 통째로 옮겨 가므로 겹치는 비율이 그대로예요. 그보다 더 옮기면 줄어들 수 있어요. 먼저 재면 훨씬 작은 변화로도 비켜 가는 때를 찾을 수 있어요.'],
  ['먼지 길은 왜 생길까?', '태양 가까이 가면 혜성의 얼음에서 기체와 먼지가 나와요. 가는 길을 지켜보며 먼지 구역을 피하는 자동 조종을 보여 주는 모형이에요.'],
  ['앞에서 데우면 왜 일찍 올까?', '게임은 혜성이 스스로 내뿜는 기체와 오랜 궤도 시간의 관계를 단순한 규칙으로 비교해요. 실제 혜성의 반응은 자전·표면·활동도에 따라 달라요.'],
  ['레이저는 진짜 있을까?', '빛으로 표면을 데워 궤도를 바꾸는 아이디어는 연구된 가설이에요. 실제 장비가 혜성을 밀어 본 관측은 아니에요. 28분 띠에서 고르게 놓으면 넷 중 하나쯤이 지구 칸에 들어요. 진짜 혜성이 지구에 맞을 가능성은 이보다 훨씬 낮아요. 혜성 17개 중 10개는 비교 학습용으로 일부러 지구 칸에 오도록 놓았어요.'],
]);
export const CARDS = Object.freeze([
  ['갑자기 나타난 혜성', '아주 늦게 발견한 천체에는 관측할 시간도, 궤도를 바꿀 시간도 적어요. 더 일찍 찾고 여러 관측을 모으는 것이 중요해요.'],
  ['충돌선은 왜 안 될까?', '충돌을 이용한 궤도 변경 연구도 있지만, 혜성은 쉽게 부서질 수 있어요. 이 게임에서는 충돌 도구를 사용하지 않아요.'],
  ['돋보기는 왜 안 통할까?', '태양빛을 모으는 아이디어에는 태양과의 거리와 목표 방향, 장기간 관측 같은 여러 제약이 있어요. 이 판에서는 실제 도구가 아니라 카드로만 만나 봐요.'],
]);

export const num = amount;
export const arrivalText = (n, places = 1) => Math.abs(n) < .5 * 10 ** -places ? '한가운데' : `${num(Math.abs(n), places)}분 ${n < 0 ? '일찍' : '늦게'}`;
export const signedText = sharedSignedText;
export const diameterText = n => n >= 1000 ? `${num(n / 1000, 0)} km` : `${num(n, 0)} m`;
export const caseTitle = state => `판 ${state.round} · 혜성 ${state.case.label}`;
export const profileText = state => `${T.fictional} · 지름 ${diameterText(state.diameterM)} · 레이저 우주선 ${state.setup.ships === 2 ? '두 대' : '한 대'}${state.setup.early ? ' · 한 바퀴 일찍 도착' : ''}`;
export const statusText = band => T[band.status] || T.possible;
export const durationText = segment => segment.days < 120 ? `${Math.round(segment.days)}일` : `${Math.floor(segment.years)}년 ${Math.round((segment.years % 1) * 12)}개월`;
export const segmentTitle = segment => `${segment.label} · ${durationText(segment)}`;
export function actionLabel(action, state) {
  if (action === 'watch') return state.segmentIndex === 1 ? T.watchSecond : state.segmentIndex === 3 && (state.blindMin || state.informedMin) ? T.stopPushing : T.watch;
  if ((action === 'front' || action === 'back') && !state.known) return T.blind + T[action];
  return T[action];
}
export function actionDetail(choice, state) {
  if (!choice.enabled) return choice.reason;
  if (choice.id === 'weigh') return T.measured;
  if (choice.id === 'watch') return T.stable;
  if (!state.weighed) {
    const magnitudes = choice.rangeMin?.map(Math.abs).sort((a, b) => a - b);
    if (magnitudes) return `약 ${signedText(choice.shiftMin)} (무게를 몰라 ${num(magnitudes[0])}~${num(magnitudes[1])}분 사이)`;
  }
  return signedText(choice.shiftMin);
}
export function bandText(band, state) {
  if (state.bandMin >= 28) {
    const probability = band.overlapMin / state.bandMin;
    return (Math.abs(band.overlapMin-7)<1e-8 ? '혜성 28개 가운데 7개' : chanceWhy(band.overlapMin,state.bandMin)) + ` · 맞을 가능성 ${num(probability*100,0)}%`;
  }
  return `띠 2분 (${sharedBandText(band.low,band.high)}) · ${statusText(band)}`;
}
export const RECORD_LABELS = Object.freeze({survey:'재기만',informed:'재고 나서 밀기',blind:'모르는 채 밀기',card:'마지막 수단'});
export const RULES = Object.freeze([
  '이 임무의 혜성은 모두 지어낸 작은 혜성이에요.',
  '띠 28분과 2분은 지어낸 값이에요. 띠를 28분으로 두면 맞을 가능성이 넷 중 하나예요. 진짜 혜성이 지구에 맞을 가능성은 이보다 훨씬 낮아요. 고민할 거리를 만들려고 그렇게 두었어요.',
  '수업용 혜성 17개 중 10개는 비교를 위해 골랐어요. 번호 붙은 새 혜성은 56칸에서 고르게 나와요.',
  '레이저와 10 km 거리는 학습 가설의 값이에요. 실제 혜성을 대상으로 검증한 기술은 아니에요.',
  '먼지 구역은 핵 반지름의 3~12배로 나타내요.',
  '무게를 재기 전에는 실제 무게를 알 수 없으므로 모형에서는 예상값의 절반에서 두 배로 살펴봐요.',
  '마지막 수단은 이 모형에서 정한 한도를 지켜요. 실제 안전을 보장하는 값은 아니에요.',
  '마지막 수단의 효과는 비교 학습을 위한 모형의 가정이에요.',
  '여러 나라가 함께 정하는 데 걸리는 시간도 지어낸 값이에요.',
  '딱지: 해 봤어요는 실제 탐사로 해 본 일, 연구 중이에요는 연구 중인 생각, 해 본 적 없어요는 혜성을 대상으로 사용하지 않은 가설이에요.',
]);
export function remainingText(state) {
  const r = state.remaining;
  if (state.band.clear) return T.autoClear;
  if(!state.weighed)return T.notKnownMass;
  return r.canClear ? `남은 구간으로 벗어날 수 있어요. 늦게 오게 ${num(r.lateMin)}분까지, 일찍 오게 ${num(r.earlyMin)}분까지 밀 수 있어요.`
    : `이 준비로는 모자라요. 늦게 오게 하려면 ${num(r.lateNeedMin)}분이 필요한데 ${num(r.lateMin)}분, 일찍 오게 하려면 ${num(r.earlyNeedMin)}분이 필요한데 ${num(r.earlyMin)}분까지 바꿀 수 있어요.`;
}
