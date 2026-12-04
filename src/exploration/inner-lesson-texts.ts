export const INNER_COMMON_TEXT = {
  badge: '교육용 모형', play: '재생', pause: '일시정지', replay: '처음부터 재생', next: '다음 장면',
  recordSaving: '기록하는 중', recordSaved: '기록했어요 · 이 기기에 저장됨', recordSession: '기록했어요 · 이 탭에만 보관됨',
  recordFailed: '기록하지 못했어요. 다시 눌러 주세요.', mission: '미션에서 비교하기', journal: '관측일지 열기',
  science: '과학 설명 보기', guideCompare: '두 기록을 미션에서 비교해 보세요.',
} as const;

export const VENUS_PHASES_TEXT = {
  title: '지구에서 본 금성', titleMercury: '지구에서 본 수성 · 견주어 보기', loading: '금성과 지구의 궤도를 준비하고 있어요.',
  speed: (rate: number) => `1초 = ${rate}일`, enter: '지구에서 금성 보기', activity: '지구에서 본 금성의 모양 보기',
  guideMercury: '수성은 해에서 23°쯤까지만 벌어져요. 금성과 견주어 보세요.', guideCompare: INNER_COMMON_TEXT.guideCompare,
  guideSecond: '금성이 지구에 더 가까워진 날을 하나 더 기록하세요.', guideSecondFar: '금성이 지구에서 더 먼 날을 하나 더 기록하세요.',
  guideFirst: '금성이 해에서 가장 멀리 벌어졌어요. 이 모습을 기록해 보세요.', guideHidden: '지금은 금성이 해에 가까워 보이지 않아요. 날짜를 옮겨 보세요.',
  guideStart: '재생을 눌러 금성이 지구에 다가오는 모습을 보세요.',
  orbitLabels: ['해 뒤쪽', '해 앞쪽', '저녁 하늘', '새벽 하늘', '지구(고정)'],
  distance: (value: string) => `지구까지 ${value}`, size: (value: number) => `보이는 크기 ${value.toFixed(1)}″`,
  lit: (value: number) => `밝은 부분 ${Math.round(value * 100)}%`, elongation: (value: number) => `해와 벌어진 각 ${Math.abs(value).toFixed(1)}°`,
  windowScale: '창 한 변 75″', windowScaleMercury: '창 한 변 약 19″', windowNote: '어두운 쪽은 알아보기 쉽게 윤곽만 그렸어요.',
  horizonWest: '서', horizonEast: '동', skyEvening: '해 진 뒤 서쪽 하늘', skyMorning: '해 뜨기 전 동쪽 하늘', skyHidden: '해에 가까워 보이지 않아요',
  shapes: ['둥근 모양', '볼록한 모양', '반달 모양', '초승달 모양', '아주 가는 모양'],
  modelNote: '원 궤도로 계산한 교육용 모형이에요. 실제 금성의 보이는 크기는 9.7~66.1″예요.',
  modelNoteMercury: '원 궤도로 계산한 교육용 모형이에요. 실제 수성은 해에서 18~28°까지 벌어져요.',
  safety: '해 근처를 망원경이나 쌍안경으로 보지 마세요. 금성은 해가 진 뒤나 뜨기 전에 찾아요.',
  record: '이 모습 기록', recordHidden: '금성이 보이지 않는 날은 기록할 수 없어요.',
  recordDuplicate: '이 날은 이미 기록했어요.', recordMercury: '수성 보기에서는 기록하지 않아요.',
  toMercury: '수성으로 바꾸기', toVenus: '금성으로 돌아가기',
  measurementSummary: '원 궤도 모형으로 계산한 금성의 보이는 크기와 밝은 부분입니다. 실제 값과 조금 다릅니다.',
  modelKind: '교육용 원 궤도 모형',
  science: [
    '금성은 지구보다 안쪽에서 태양을 돌아요. 그래서 지구에서 보면 해에서 46°쯤보다 멀리 벌어지지 않고, 한밤중 하늘에는 오지 않아요.',
    '금성이 지구 쪽으로 다가오면 더 크게 보여요. 그런데 햇빛을 받은 면이 우리에게서 돌아서기 때문에 모양은 더 가늘어져요.',
    '갈릴레이는 1610년에 망원경으로 이 변화를 보고, 금성이 태양 둘레를 돈다는 증거로 삼았어요.',
    '같은 모습으로 돌아오기까지 584일이 걸려요.',
    '가장 밝게 보이는 때는 초승달 모양일 때예요. 밝은 넓이를 거리의 제곱으로 나눈 모형 계산이에요.',
    '지평선 그림은 금성이 해 바로 위쪽에 있다고 보고 그렸어요. 실제 높이는 계절과 사는 곳에 따라 더 낮아요.',
    '용어: 해 뒤쪽은 외합, 해 앞쪽은 내합, 가장 멀리 벌어진 때는 최대 이각, 보이는 크기는 겉보기 지름이에요. ″는 각초이고 1°의 3600분의 1이에요.',
  ],
} as const;

export { PLANET_DAY_TEXT } from './planet-day-texts';
