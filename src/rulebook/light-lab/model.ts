// UI-independent, ephemeral classroom conditions. No persistent game state.
export const LAB_IDS = ['L01', 'L02', 'L03', 'L04', 'L05', 'L06'] as const;
export type LabId = typeof LAB_IDS[number];
export type SkyBody = 'moon' | 'mars' | 'titan';
export type CloudBody = 'venus' | 'jupiter';
export type TerrainMode = 'height' | 'base' | 'detail';
export type FlightLayer = 'thrust' | 'path';

export type LabState =
  | { id: 'L01'; body: SkyBody; effect: boolean }
  | { id: 'L02'; angle: number }
  | { id: 'L03'; body: CloudBody; level: number; effect: boolean }
  | { id: 'L04'; step: number; layer: FlightLayer; effect: boolean }
  | { id: 'L05'; mode: TerrainMode }
  | { id: 'L06'; separation: number; effect: boolean };

export const BODY_NAMES: Record<SkyBody | CloudBody, string> = {
  moon: '달', mars: '화성', titan: '타이탄', venus: '금성', jupiter: '목성',
};
export const LEVELS: Record<CloudBody, readonly number[]> = {
  venus: [70, 58, 46, 30], jupiter: [1, 2, 5, 10, 20],
};
export const FLIGHT_FRAMES = [
  { x: 0, y: 0, power: 1 }, { x: 1.5, y: -0.65, power: 0.6 },
  { x: 2.6, y: -1.05, power: 0 }, { x: 3.15, y: -1.25, power: 0 },
] as const;

export interface LabDefinition {
  id: LabId;
  title: string;
  question: string;
  paragraphs: readonly string[];
  aliases: readonly string[];
  explanation: string;
  caption: string;
}
export const LABS: readonly LabDefinition[] = [
  {
    id: 'L01', title: '같은 태양, 다른 하늘', question: '먼 능선이 가장 흐린 곳은 어디일까요?',
    paragraphs: ['태양 고도 20°와 카메라 높이, 화각을 고정해요. 천체를 하나 정한 뒤 대기 효과를 바꾸고 가까운 표식과 먼 표식을 비교해 보세요.'],
    aliases: ['대기 산란', '같은 태양', '대기 효과', '원경 대비', '하늘 실험'],
    explanation: '달은 변화가 거의 없어요. 먼지와 연무가 있는 화성, 타이탄에서는 대기 효과를 켰을 때 먼 표식의 대비가 낮아져요. 천체마다 실제 지형이 다르므로 같은 천체의 전후를 먼저 비교하세요.',
    caption: '원리 모형 · 같은 조건의 하늘과 두 표식 비교',
  },
  {
    id: 'L02', title: '해의 높이와 그림자', question: '해가 낮아지면 그림자는 어떻게 될까요?',
    paragraphs: ['평지에 높이 1 m 막대를 세우고 햇빛의 방향을 고정해요. 해의 높이만 바꾸어 그림자 길이를 읽어요.'],
    aliases: ['그림자 길이', '태양 고도', '발판', '그림자 실험', '일출 일몰'],
    explanation: '평지에서는 그림자 길이 = 1 m ÷ tan(해의 고도)예요. 해가 낮을수록 그림자는 길어져요. 게임의 발판 주변 그림자도 태양 방향과 접촉 상태를 구분하여 표현해요.',
    caption: '원리 모형 · 1 m 막대와 평지에 생긴 그림자',
  },
  {
    id: 'L03', title: '구름층 통과', question: '구름 속에서도 내려간 깊이를 어떻게 알까요?',
    paragraphs: ['금성에서 km 단위의 고도를, 목성에서 bar 단위의 기압을 선택해요. 현재 조건을 고정한 채 구름 효과만 켜고 꺼 보세요.'],
    aliases: ['구름층', '구름 통과', '대기 강하', '입체 구름', '기압 실험'],
    explanation: '구름이 시야를 덮어도 고도나 기압은 별도로 확인할 수 있어요. 금성은 고체 지표로 내려가고 목성은 20 bar까지만 알아보는 교육용 대기 모형이에요. km와 bar는 서로 다른 물리량이에요.',
    caption: '원리 모형 · 금성의 고도에 따른 구름 비교',
  },
  {
    id: 'L04', title: '분사와 이동', question: '분사광이 꺼진 순간, 지나온 길도 사라질까요?',
    paragraphs: ['정해진 비행의 0·1·2·3초를 선택해요. 분사 표시 또는 최근 이동을 한 가지씩 선택하여 비교해요.'],
    aliases: ['궤적', '분사광', '관성', '최근 이동', '비행 경로 실험'],
    explanation: '분사광은 현재 엔진 출력을, 최근 이동 표시는 실제로 지나간 경로를 나타내요. 이 그림의 값은 원리를 위한 예시이며 실제 게임의 위치를 측정하지 않았어요. 게임의 자동 감속은 조종을 돕는 규칙이고 이상적인 무추력 관성 운동과는 달라요.',
    caption: '원리 모형 · 분사 표시와 이동한 경로의 구분',
  },
  {
    id: 'L05', title: '지형과 표면 무늬', question: '줄무늬가 달라지면 착륙 높이도 달라질까요?',
    paragraphs: ['화성 지형의 같은 표식을 보고 높이선, 기본 지표, 암석 결을 차례로 선택해요. 표면의 결이 바뀌어도 높이와 착륙 위치는 그대로인지 확인해요.'],
    aliases: ['지형 질감', '암석 결', '지형 높이', '하이트맵', '트라이플래너', '표면 무늬'],
    explanation: '지형 높이와 표면에 입힌 무늬는 서로 다른 자료예요. 실제 게임의 예제로 지형은 관측 기반 높이 자료를 사용하며 돌의 결은 수업용 표현이에요. 비교 그림은 사용하는 자료의 성격을 따로 표시해요.',
    caption: '원리 모형 · 표면 무늬만 바꾼 같은 지형의 단면',
  },
  {
    id: 'L06', title: '태양이 가려질 때', question: '태양의 일부만 가려지면 빛은 얼마나 남을까요?',
    paragraphs: ['태양과 가림체의 크기를 고정하고 중심 간격만 바꾸어요. 원반의 보이는 면적과 화면의 빛 번짐을 따로 확인해요.'],
    aliases: ['일식', '태양 가림', '렌즈 플레어', '가시율', '가림 실험'],
    explanation: '겹친 원반 면적을 전체 태양 원반 면적에서 빼면 보이는 비율을 알 수 있어요. 렌즈 번짐은 가시율을 돕는 화면 표현이고 관측 시각을 예측하는 실제 식 계산과는 다른 배치 모형이에요.',
    caption: '원리 모형 · 태양 원반 일부가 가려진 장면',
  },
];

export function initialLab(id: LabId): LabState {
  switch (id) {
    case 'L01': return { id, body: 'moon', effect: true };
    case 'L02': return { id, angle: 20 };
    case 'L03': return { id, body: 'venus', level: 1, effect: true };
    case 'L04': return { id, step: 2, layer: 'path', effect: true };
    case 'L05': return { id, mode: 'detail' };
    case 'L06': return { id, separation: 1, effect: true };
  }
}
export function comparisonBase(state: LabState): LabState {
  if ('effect' in state) return { ...state, effect: false };
  if (state.id === 'L05') return { ...state, mode: 'base' };
  return state;
}
export function shadowLength(angle: number): number {
  return 1 / Math.tan(Math.max(10, Math.min(80, angle)) * Math.PI / 180);
}
// Exact normalized two-disc intersection. The bodies' radii never change.
export const OCCLUDER_RADIUS = 1.08;
export function visibleSunFraction(separation: number): number {
  const r = OCCLUDER_RADIUS, d = Math.max(0, separation);
  if (d >= 1 + r) return 1;
  if (d <= r - 1) return 0;
  const acos = (n: number) => Math.acos(Math.max(-1, Math.min(1, n)));
  const lens = acos((d * d + 1 - r * r) / (2 * d)) + r * r * acos((d * d + r * r - 1) / (2 * d * r))
    - .5 * Math.sqrt(Math.max(0, (-d + 1 + r) * (d + 1 - r) * (d - 1 + r) * (d + 1 + r)));
  return Math.max(0, Math.min(1, 1 - lens / Math.PI));
}
// Illustration-only example values; neither reads nor writes game physics.
export const ATMOSPHERE_EXAMPLES = {
  moon: { fog: 0, sky: '#050c16', horizon: '#050c16', terrain: '#6b7076', far: '#454c5a' },
  mars: { fog: .006, sky: '#663f30', horizon: '#b48566', terrain: '#8f553e', far: '#694235' },
  titan: { fog: .018, sky: '#a76231', horizon: '#db9450', terrain: '#81542f', far: '#5a4029' },
} as const;
export function contrastAt(distanceM: number, body: SkyBody, effect: boolean): number {
  return effect ? Math.exp(-Math.pow(ATMOSPHERE_EXAMPLES[body].fog * distanceM, 2)) : 1;
}
export function cloudDensity(body: CloudBody, level: number): number {
  return (body === 'venus' ? [.12, .87, .48, .16] : [.28, .42, .58, .79, .91])[level] ?? 0;
}
export function labSummary(state: LabState): string {
  switch (state.id) {
    case 'L01': return BODY_NAMES[state.body] + ' · 태양 고도 20° · ' + (state.effect ? '효과 적용' : '기본 보기') +
      ' · 먼 표식 대비 ' + Math.round(contrastAt(150, state.body, state.effect) * 100) + '% (원리 모형)';
    case 'L02': return '해의 고도 ' + state.angle + '° · 그림자 길이 ' + shadowLength(state.angle).toFixed(2) + ' m';
    case 'L03': return BODY_NAMES[state.body] + ' · ' + (state.body === 'venus' ? '고도 ' : '기압 ') + LEVELS[state.body][state.level] +
      (state.body === 'venus' ? ' km' : ' bar') + ' · ' + (state.effect ? '구름 표시' : '구름 숨김');
    case 'L04': return state.step + '초 · 분사 출력 예시 ' + Math.round(FLIGHT_FRAMES[state.step].power * 100) + '% · ' +
      (state.layer === 'thrust' ? '분사 표시 ' : '최근 이동 ') + (state.effect ? '켜짐' : '꺼짐');
    case 'L05': return ({height:'높이선',base:'기본 지표',detail:'암석 결'} as const)[state.mode] + ' · 같은 표식과 높이 유지';
    case 'L06': return '태양 중심 사이 간격 ' + state.separation.toFixed(2) + ' R · 보이는 면적 ' +
      Math.round(visibleSunFraction(state.separation) * 100) + '% · ' + (state.effect ? '빛 번짐 표시' : '원반만 표시');
  }
}
