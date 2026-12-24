import type { Mission } from './types';

export const COMET_ESCORT_SOURCE_IDS = [
  'comet-escort-rosetta', 'comet-escort-67p-mass', 'comet-escort-encke',
  'comet-escort-laser-study', 'comet-escort-pdco-faq',
] as const;

export const COMET_ESCORT_MISSION = {
  id:'comet-measure-first', title:'왜 밀기 전에 근일점을 함께 지나야 했을까?',
  prompt:'같은 판에서 재고 나서 밀기와 모르는 채 밀기를 각각 기록하세요. 밀기 전 띠가 몇 분이었는지 비교해요.',
  options:[
    '근일점을 지나면 혜성의 무게가 갑자기 가벼워져요.',
    '근일점을 함께 지나며 혜성이 스스로 밀리는 양을 재면, 언제 지날지 더 잘 알 수 있어요.',
    '근일점을 지나면 모든 혜성이 저절로 지구를 비켜 가요.',
  ], answer:1,
} as const satisfies Mission;

export const COMET_ESCORT_JOURNAL = {
  labels:{measure:'재기만',informed:'재고 나서 밀기',blind:'모르는 채 밀기',card:'마지막 수단'},
  outcome:{clear:'비켜 갔어요',observed:'탐사 임무 완료',insufficient:'이대로는 모자라요'},
  missingInformed:'재고 나서 민 기록이 하나 있어야 해요. 근일점을 함께 지난 뒤 ③이나 ④에서 미는 판을 기록하세요.',
  missingBlind:'모르는 채 민 기록이 하나 있어야 해요. ①이나 ②구간에서 민 판을 기록하세요.',
  sameRound:'같은 판에서 남긴 두 종류의 기록을 고르세요.',
  invalid:'규칙을 다시 계산해 확인할 수 있는 혜성 길동무 기록을 골라 주세요.',
  review:'혜성의 무게는 근일점에서도 거의 그대로예요. 두 기록에서 밀 때의 띠가 몇 분이었는지 다시 견줘 보세요.',
  saved:'근일점을 함께 지나며 도착 시각을 더 잘 알게 됐어요.',
} as const;
