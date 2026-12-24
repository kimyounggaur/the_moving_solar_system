import type { Mission } from './types';

export const COMET_ESCORT_MISSION = {
  id: 'comet-measure-first',
  title: '왜 밀기 전에 근일점을 함께 지나야 했을까?',
  bigQuestion: '천체의 움직임은 어떻게 관측하고 예측할까?',
  prompt: '같은 판에서 재고 나서 밀기와 모르는 채 밀기를 한 번씩 기록하세요. 두 기록에서 밀기 전에 알던 띠의 폭과 밀린 양을 비교해 보세요.',
  options: [
    '근일점에서 혜성이 훨씬 가벼워져 같은 힘으로 더 멀리 움직이기 때문이에요.',
    '근일점을 함께 지나면 혜성의 스스로 미는 힘을 알아 지나는 때의 띠를 좁힐 수 있어요. 어느 쪽으로 얼마나 밀지 더 잘 정할 수 있어요.',
    '근일점에 이르면 태양의 중력이 사라져 어떤 방향으로든 밀면 되기 때문이에요.',
  ],
  answer: 1,
} as const satisfies Mission;

export const COMET_ESCORT_JOURNAL = {
  place: '혜성 길동무',
  instrument: '임무 기록',
  viewKind: '혜성 곁 임무 · 가설 재현',
  survey: '재기만',
  informed: '재고 나서 밀기',
  blind: '모르는 채 밀기',
  card: '마지막 수단',
  deflected: '비켜 갔어요',
  measured: '탐사 임무 완료',
  insufficient: '이대로는 모자라요',
  invalid: '이 기록의 규칙이나 계산을 확인할 수 없어요. 새 판을 마쳐 다시 기록하세요.',
  legacy: '이전 규칙으로 남긴 기록이에요. 관측일지에는 보관되지만 새 미션의 근거로는 사용할 수 없어요.',
  needBlind: '모르는 채 민 기록이 하나 있어야 해요. ①이나 ②구간에서 민 판을 기록하세요.',
  needInformed: '재고 나서 민 기록이 하나 있어야 해요. 근일점을 함께 지나 띠를 좁힌 다음 밀어 보세요.',
  needRound: '같은 판에서 남긴 두 기록을 골라 주세요.',
  explained: '근일점을 지나면서 혜성이 스스로 미는 양을 관측하여 지나는 때의 띠를 28분에서 2분으로 좁힐 수 있어요. 모르는 채 밀어도 띠만 움직일 뿐, 불확실성은 줄지 않아요.',
  reviewMass: '혜성의 무게는 근일점에서도 거의 그대로예요. 두 기록에서 밀 때의 띠가 몇 분이었는지 다시 견줘 보세요.',
  reviewGravity: '태양의 중력은 사라지지 않아요. 근일점에서 띠의 폭이 어떻게 바뀌는지 다시 살펴보세요.',
  observe: '혜성의 비행 목표를 선택해 따라간 뒤 혜성 곁 임무로 새 기록을 남길 수 있어요.',
} as const;

export const COMET_ESCORT_SOURCE_IDS = ['comet-escort-rosetta','comet-escort-67p','comet-escort-encke','comet-escort-laser','comet-escort-defense'] as const;
