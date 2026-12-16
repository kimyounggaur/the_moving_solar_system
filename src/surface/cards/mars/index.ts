import type { SurfaceBodyCard } from '../types';

export const MARS_CARD: SurfaceBodyCard = {
  bodyId: 'mars', name: '화성', shortName: '화성', gmM3s2: 4.28283736e13, radiusM: 3389500,
  atmosphere: {
    pressureBar: .006, densityKgM3: .016, grainTerminalMs: 44, label: '희박한 이산화탄소 대기',
    sky: {top: '#936d64', horizon: '#c2a18b', fogDensity: .0085},
  },
  sunDistanceAu: 1.524, solarDayHours: 24 + 40/60, power: 'rtg', delaySeconds: 544,
  families: ['wheeled','rotor','hopper'],
  sites: [
    {
      id: 'jezero-classroom', mapId: 'jezero-classroom', mapVersion: 1,
      name: '예제로 분화구 · 교실 지도', label: '예제로를 참고한 교육용 지형',
      latDeg: null, lonDeg: null, assumed: true, visited: true, sun: {azimuthDeg: 130, altitudeDeg: 40},
      terrain: {kind:'recipe', recipe:'jezero-classroom-v1', seed: 1, sizeM: [120,100]},
      spawn: {x: 12,z: 74,headingDeg: Math.atan2(17,10)*180/Math.PI},
      tasks: ['photo','spectra','radar'], taskLabels: ['층진 노두 촬영','두 암석 분광 비교','레이더 측선 주행'],
    },
    {
      id: 'jezero-real', mapId: 'jezero-real', mapVersion: 1,
      name: '화성 실험장 · 예제로', label: '예제로 착륙지 주변의 HiRISE 고도 자료와 교육용 탐사선',
      latDeg: 18.4447, lonDeg: 77.4508, assumed: false, visited: true, sun: {azimuthDeg: 115, altitudeDeg: 23},
      terrain: {
        kind:'dem+detail', patch:'mars/jezero-real-v1', cellM: 1, datum:'Mars 2000 3396190 m', detail:'jezero-rocks',
        sha256:'689d7a076c84c4d9aea2ef6356f7838e22f3a236aa6a1884835f4e16f960e26f',
      },
      spawn: {x: 0,z: 0,headingDeg: 0},
      tasks: ['bump','hop','flight'], taskLabels: ['둔덕에서 접지 확인','도약 시간 재기','큰 날개로 이륙'],
    },
  ],
  realMissions: [
    {year: 2021, text:'퍼서비어런스가 예제로에 착륙했어요.', sourceId:'mars-surface-instruments'},
    {year: 2021, text:'인저뉴어티가 화성에서 동력 비행에 성공했어요.', sourceId:'mars-facts'},
  ],
  notes: ['교실 지도는 자체 제작한 모형이에요. 실험장의 작은 돌과 시험 둔덕도 학습을 위해 더했어요.'],
  sourceIds: ['jpl-gm','jpl-parameters','mars-surface-instruments','mars-surface-terrain','surface-jezero-hirise','mars-facts'],
  ground: {base:'#ad694a', dark:'#693825', light:'#edb987'}, exposure:1,
  text: {
    briefTitle:'퍼서비어런스를 직접 운전해요',
    description:'120 × 100m 표면을 탐사하며 암석의 층, 표면 신호, 지나온 길 아래 단면을 관측하세요.',
    duration:'교육용 재구성 · 약 8~10분', start:'예제로 탐사 시작',
  },
};
