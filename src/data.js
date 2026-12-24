// 열 개 천체의 자료, 관측 지점과 출처를 정의합니다.
// 크기와 궤도 거리는 실제 비율이 아니라 화면 표시에 맞춰 조정한 값입니다.

import { PLUTO_CONFIG } from './pluto-system.js';
import deimosShape from './deimos-shape-grid.json' with { type: 'json' };
import phobosShape from './phobos-shape-grid.json' with { type: 'json' };

import { K, ORBIT_D } from './orbit-scale-data.js';
export { K };
export const SHORTCUT_ORDER = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'moon'];

export const BODIES = [
  {
    id: 'sun', cn: '태양', en: 'Sun', type: 'star', kind: '항성', R: 12, dia: '약 139만 킬로미터', au: '—',
    texStd: 'sun', tiers: ['standard', 'high'],
    brief: '태양계 전체 질량의 약 99.86퍼센트를 차지하는 항성입니다.',
    intro: '태양은 태양계의 유일한 항성이자 황색 왜성입니다. 중심핵의 핵융합이 행성계 전체에 빛과 열을 공급하며, 표면의 쌀알 조직과 약 11년 주기의 태양 활동은 행성 주변의 우주 환경에 끊임없이 영향을 줍니다.',
    facts: ['분류: 주계열성(황색 왜성)', '반지름: 약 69만 6천 킬로미터(지구의 약 109배)', '광구 표면 온도: 섭씨 약 5,500도', '자전: 적도에서 약 25일(위도에 따라 다름)'],
    highlights: [
      { id: 'surface', title: '표면 관찰', desc: '광구와 쌀알 조직의 무늬를 가까이에서 살펴봅니다.', camDir: 'detail' },
      { id: 'prominence', title: '홍염 관찰', desc: '표면에 두 발점이 닿은 플라즈마 아치를 옆에서 살펴봅니다.', camDir: 'prominence' },
      { id: 'activity', title: '활동 영역 보기', desc: '흑점 주변과 플레어가 밝아지는 영역을 관찰합니다.', camDir: 'activity' },
    ],
    sources: ['미국 항공우주국 태양 자료', '솔라시스템스코프 고해상도 표면 그림'],
    more: [{ t: '미국 항공우주국 · 태양', u: 'https://science.nasa.gov/sun/' }],
  },
  {
    id: 'mercury', cn: '수성', en: 'Mercury', type: 'rocky', kind: '행성', R: 0.5, orbitD: ORBIT_D.mercury, dia: '4,879 킬로미터', au: '0.39 천문단위',
    texStd: 'mercury', tiers: ['standard'], bump: 0.009,
    brief: '태양에서 가장 가깝고 가장 작은 행성입니다.',
    intro: '수성은 태양계에서 가장 작고 태양에 가장 가까운 행성입니다. 진정한 대기층이 없어 표면에는 충돌구가 빽빽하며, 낮과 밤의 온도 차가 섭씨 600도를 넘습니다. 햇볕을 받는 면은 납을 녹일 만큼 뜨겁고 그늘진 밤면은 심우주처럼 차갑습니다.',
    facts: ['반지름: 2,440 킬로미터(지구의 약 0.38배)', '자전 주기: 약 58.6 지구일', '공전 주기: 약 88 지구일', '특징: 대기 부재, 수많은 충돌구, 커다란 철 핵'],
    highlights: [
      { id: 'craters', title: '충돌구와 주야 경계', desc: '빛과 어둠이 만나는 곳에서 구멍과 긴 그림자를 관찰합니다.', camDir: 'terminator' },
    ],
    sources: ['미국 항공우주국 수성 자료', '솔라시스템스코프 표면 그림'],
    more: [{ t: '미국 항공우주국 · 수성', u: 'https://science.nasa.gov/mercury/' }],
  },
  {
    id: 'venus', cn: '금성', en: 'Venus', type: 'rocky', kind: '행성', R: 0.95, orbitD: ORBIT_D.venus, dia: '12,104 킬로미터', au: '0.72 천문단위',
    texStd: 'venus_atmo', tiers: ['standard'],
    brief: '짙은 구름에 덮인 뜨거운 행성입니다.',
    intro: '금성은 두꺼운 이산화탄소 대기와 황산 구름에 완전히 둘러싸여 있으며, 표면 온도가 섭씨 약 465도로 태양계 행성 중 가장 높습니다. 구름 꼭대기의 대기는 약 4 지구일 만에 행성을 한 바퀴 돌아, 243일에 걸리는 느린 자전보다 훨씬 빠릅니다.',
    facts: ['반지름: 6,052 킬로미터(지구의 약 0.95배)', '자전 주기: 약 243 지구일(역방향)', '공전 주기: 약 225 지구일', '특징: 극심한 온실 효과, 황산 구름, 빠른 상층 대기 순환'],
    highlights: [
      { id: 'clouds', title: '구름의 겉모습', desc: '햇볕을 받는 면에서 뿌연 구름 꼭대기를 살펴봅니다.', camDir: 'lit' },
    ],
    sources: ['미국 항공우주국 금성 자료', '솔라시스템스코프 표면 그림'],
    more: [{ t: '미국 항공우주국 · 금성', u: 'https://science.nasa.gov/venus/' }],
  },
  {
    id: 'earth', cn: '지구', en: 'Earth', type: 'earth', kind: '행성', R: 1.0, orbitD: ORBIT_D.earth, dia: '12,742 킬로미터', au: '1.00 천문단위',
    texStd: 'earth_day', tiers: ['standard', 'high', 'ultra'], night: 'earth_night', clouds: 'earth_clouds',
    brief: '현재까지 생명체가 존재하는 것으로 확인된 유일한 행성입니다.',
    intro: '지구는 현재까지 생명체가 존재하는 것으로 확인된 유일한 행성입니다. 액체 상태의 물이 표면의 약 71퍼센트를 덮고 있으며, 대기와 자기장이 생명권을 보호합니다. 우주에서 보면 낮에는 푸른 바다와 흰 구름이, 밤에는 도시의 불빛이 드러납니다.',
    facts: ['반지름: 6,371 킬로미터', '자전 주기: 23시간 56분(항성일)', '공전 주기: 약 365.25일', '특징: 액체 바다, 판 구조, 하나의 자연 위성인 달'],
    highlights: [
      { id: 'day', title: '낮쪽', desc: '햇볕을 받는 바다와 대륙, 흰 구름을 봅니다.', camDir: 'lit' },
      { id: 'magnetosphere', title: '지구 자기권 보기', desc: '태양풍의 우회 흐름과 자기 꼬리를 관찰합니다.', camDir: 'magnetosphere' },
      { id: 'night', title: '밤쪽 불빛', desc: '밤 반구에 나타나는 도시의 불빛을 관찰합니다.', camDir: 'nightside', layer: 'night' },
      { id: 'clouds', title: '구름층', desc: '독립된 구름 껍질을 켜고 끄며 비교합니다.', camDir: 'lit', layer: 'clouds' },
      { id: 'atmo', title: '대기의 가장자리', desc: '행성의 가장자리에서 푸른 대기의 빛을 봅니다.', camDir: 'limb', layer: 'atmo' },
    ],
    sources: ['미국 항공우주국 지구 관측 자료', '솔라시스템스코프 구름 그림'],
    more: [{ t: '미국 항공우주국 · 지구', u: 'https://science.nasa.gov/earth/' }],
  },
  {
    id: 'moon', cn: '달', en: 'Moon', type: 'moon', kind: '위성', of: 'earth', R: 0.27, orbitD: 2.4, dia: '3,474 킬로미터', au: '—',
    texStd: 'moon', tiers: ['standard', 'high', 'ultra'], bump: 0.009,
    brief: '지구의 유일한 자연 위성으로, 언제나 같은 면을 지구에 보여 줍니다.',
    intro: '달은 지구의 유일한 자연 위성입니다. 자전 주기와 공전 주기가 같아 조석 고정 상태에 있으므로 지구에서는 언제나 거의 같은 면을 보게 됩니다. 어두운 바다는 고대 화산 활동이 만든 평원이고, 밝은 지역은 충돌구가 많은 고지대입니다.',
    facts: ['반지름: 1,737 킬로미터(지구의 약 0.27배)', '지구 공전 주기: 약 27.3일(항성월)', '지구와의 관계: 조석 고정으로 언제나 거의 같은 면이 지구를 향함', '특징: 달의 바다, 충돌구, 대기 부재'],
    highlights: [
      { id: 'maria', title: '달의 바다', desc: '햇볕을 받는 면에서 어두운 화산 평원을 관찰합니다.', camDir: 'lit' },
      { id: 'craters', title: '충돌구 세부', desc: '충돌구의 표면 무늬를 가까이에서 살펴봅니다.', camDir: 'detail' },
      { id: 'terminator', title: '주야 경계', desc: '빛과 어둠의 경계에서 긴 그림자와 구멍을 봅니다.', camDir: 'terminator' },
    ],
    sources: ['미국 항공우주국 달 자료', '달 정찰 궤도선의 고해상도 달 표면 그림'],
    more: [{ t: '미국 항공우주국 · 달', u: 'https://science.nasa.gov/moon/' }],
  },
  {
    id: 'mars', cn: '화성', en: 'Mars', type: 'rocky', kind: '행성', R: 0.6, orbitD: ORBIT_D.mars, dia: '6,779 킬로미터', au: '1.52 천문단위',
    texStd: 'mars', tiers: ['standard', 'high', 'ultra'], bump: 0.009,
    brief: '붉은 사막 행성으로, 수많은 탐사선이 찾은 세계입니다.',
    intro: '화성은 표면의 산화철 때문에 붉게 보입니다. 태양계에서 가장 큰 화산인 올림포스 산과 거대한 마리너 계곡이 있으며, 양극의 얼음 덮개는 계절에 따라 변합니다. 지금까지 수많은 탐사선이 화성을 방문했습니다.',
    facts: ['반지름: 3,390 킬로미터(지구의 약 0.53배)', '자전 주기: 약 24.6시간', '공전 주기: 약 687 지구일', '계절: 자전축이 약 25° 기울어 생기고, 길이는 북반구 봄 약 193솔 · 가을 약 143솔', '특징: 극관, 거대한 화산과 계곡, 두 개의 작은 위성 포보스와 데이모스'],
    highlights: [
      { id: 'surface', title: '붉은 표면', desc: '햇볕을 받는 사막과 어두운 지역을 관찰합니다.', camDir: 'lit' },
      { id: 'polar', title: '극지방', desc: '극관과 주변 지형을 위에서 내려다봅니다.', camDir: 'polar' },
    ],
    sources: ['미국 항공우주국 화성 자료', '솔라시스템스코프 고해상도 표면 그림'],
    more: [{ t: '미국 항공우주국 · 화성', u: 'https://science.nasa.gov/mars/' }],
  },
  {
    id: 'jupiter', cn: '목성', en: 'Jupiter', type: 'gas', kind: '행성', R: 6.0, orbitD: ORBIT_D.jupiter, dia: '139,820 킬로미터', au: '5.20 천문단위',
    texStd: 'jupiter', tiers: ['standard', 'high'],
    brief: '태양계에서 가장 큰 행성으로, 띠 모양 구름이 흐르는 거인입니다.',
    intro: '목성의 질량은 나머지 행성을 모두 합친 것의 두 배가 넘습니다. 표면에 평행하게 늘어선 구름띠는 암모니아와 황화수소암모늄 등으로 이루어져 있으며, 위도에 따라 다른 속도로 흐릅니다. 대적점은 수백 년 동안 이어져 온 거대한 폭풍입니다.',
    facts: ['반지름: 평균 약 69,911 킬로미터(지구의 약 11배)', '모양: 적도 반지름 71,492 킬로미터, 극 반지름 66,854 킬로미터로 위아래가 6.5% 눌림', '자전 주기: 약 9.9시간으로 행성 중 가장 빠름', '공전 주기: 약 11.9 지구년', '특징: 소용돌이치는 구름띠, 대적점, 수많은 위성'],
    highlights: [
      { id: 'bands', title: '구름띠', desc: '빛과 어둠의 경계에서 구름띠의 층을 관찰합니다.', camDir: 'terminator' },
      { id: 'surface', title: '표면 관찰', desc: '햇볕을 받는 면에서 평행한 구름띠를 봅니다.', camDir: 'lit' },
      { id: 'great-red-spot', title: '대적점 보기', desc: '남쪽 밝은 면에서 12초마다 지나가는 대적점을 봅니다.', camDir: 'south-lit' },
      { id: 'ring', title: '고리 보기', desc: '밤 쪽에서 해 쪽을 바라보며 희미한 고리를 찾습니다.', camDir: 'nightside' },
    ],
    sources: ['미국 항공우주국 목성 자료', '솔라시스템스코프 고해상도 표면 그림'],
    more: [{ t: '미국 항공우주국 · 목성', u: 'https://science.nasa.gov/jupiter/' }],
  },
  {
    id: 'saturn', cn: '토성', en: 'Saturn', type: 'gas', kind: '행성', R: 5.0, orbitD: ORBIT_D.saturn, dia: '116,460 킬로미터', au: '9.58 천문단위',
    texStd: 'saturn', tiers: ['standard', 'high'], ring: true,
    brief: '얼음 알갱이의 고리로 유명한 가벼운 거대 행성입니다.',
    intro: '토성은 태양계에서 가장 눈에 띄는 고리를 가지고 있습니다. 수많은 얼음 알갱이와 돌조각으로 이루어진 고리는 폭이 20만 킬로미터를 넘지만 두께는 수십 미터에 불과한 경우가 많습니다. 토성의 평균 밀도는 물보다 낮으며, 약 27도 기울어진 자전축 때문에 고리가 태양을 향하는 각도가 바뀝니다.',
    facts: ['반지름: 약 58,232 킬로미터(지구의 약 9.4배)', '자전 주기: 약 10.7시간', '공전 주기: 약 29.4 지구년', '특징: 얼음 고리, 낮은 밀도, 수많은 위성'],
    highlights: [
      { id: 'rings', title: '고리의 층', desc: '고리의 층과 틈을 비스듬히 관찰합니다.', camDir: 'terminator' },
      { id: 'saturn-ring-close', title: '고리 입자 확대', desc: '가까운 얼음 조각과 얇은 먼지층을 관찰합니다.', camDir: 'saturn-ring-close' },
      { id: 'tilt', title: '기울어진 고리와 극지방', desc: '비스듬한 위에서 27도 기울어진 고리를 봅니다.', camDir: 'polar' },
    ],
    sources: ['미국 항공우주국 토성 자료', '솔라시스템스코프 표면 및 고리 그림'],
    more: [{ t: '미국 항공우주국 · 토성', u: 'https://science.nasa.gov/saturn/' },
      { t: '카시니 · 토성 고리', u: 'https://science.nasa.gov/mission/cassini/science/rings/' }],
  },
  {
    id: 'uranus', cn: '천왕성', en: 'Uranus', type: 'gas', kind: '행성', R: 2.5, orbitD: ORBIT_D.uranus, dia: '50,724 킬로미터', au: '19.2 천문단위',
    texStd: 'uranus', tiers: ['standard'],
    brief: '거의 옆으로 누운 채 태양 주위를 도는 얼음 거인입니다.',
    intro: '천왕성은 자전축이 약 98도 기울어져 공전 궤도면에 거의 누운 상태로 자전합니다. 그래서 두 극이 수십 년씩 번갈아 태양을 정면으로 향합니다. 대기 속 메탄이 붉은빛을 흡수해 균일한 청록색으로 보입니다.',
    facts: ['반지름: 25,362 킬로미터(지구의 약 4배)', '자전 주기: 약 17.2시간(역방향)', '공전 주기: 약 84 지구년', '특징: 극단적인 자전축 기울기, 메탄이 만드는 청록색, 얼음 거인'],
    highlights: [
      { id: 'axis', title: '누워 있는 자전축', desc: '옆에서 거의 누운 자전축의 기울기를 관찰합니다.', camDir: 'limb' },
    ],
    sources: ['미국 항공우주국 천왕성 자료', '솔라시스템스코프 표면 그림'],
    more: [{ t: '미국 항공우주국 · 천왕성', u: 'https://science.nasa.gov/uranus/' }],
  },
  {
    id: 'neptune', cn: '해왕성', en: 'Neptune', type: 'gas', kind: '행성', R: 2.4, orbitD: ORBIT_D.neptune, dia: '49,244 킬로미터', au: '30.1 천문단위',
    texStd: 'neptune', tiers: ['standard'],
    brief: '가장 멀리 있는 행성으로, 짙은 푸른색의 바람 세계입니다.',
    intro: '해왕성은 태양에서 가장 멀리 떨어진 행성으로, 지구가 받는 햇빛의 약 900분의 1만 받습니다. 태양계에서 가장 강한 폭풍이 부는 곳 중 하나이며, 바람 속도가 시속 2,000킬로미터를 넘기도 합니다. 메탄이 풍부한 대기가 짙은 푸른색을 만듭니다.',
    facts: ['반지름: 24,622 킬로미터(지구의 약 3.9배)', '자전 주기: 약 16.1시간', '공전 주기: 약 165 지구년', '특징: 짙은 푸른 대기, 강한 폭풍, 얼음 거인'],
    highlights: [
      { id: 'atmo', title: '푸른 대기', desc: '햇볕을 받는 면에서 짙은 푸른색과 구름 무늬를 봅니다.', camDir: 'lit' },
      { id: 'neptune-rings', title: '고리 전체 보기', desc: '희미한 먼지 띠와 가는 고리의 차이를 살펴봅니다.', camDir: 'neptune-rings' },
      { id: 'neptune-adams', title: '애덤스 고리의 호', desc: '바깥 고리 한쪽에 모여 있는 밝은 호를 관찰합니다.', camDir: 'neptune-adams' },
    ],
    sources: ['미국 항공우주국 해왕성 자료', 'NASA PDS 고리·위성 자료', '솔라시스템스코프 표면 그림'],
    more: [{ t: '미국 항공우주국 · 해왕성', u: 'https://science.nasa.gov/neptune/' },
      { t: 'NASA PDS · 해왕성 고리', u: 'https://pds-rings.seti.org/neptune/neptune_rings_table.html' }],
  },
];

export const PLUTO_BODIES = [
  {
    id: 'pluto', cn: '명왕성', en: 'Pluto', type: 'rocky', kind: '왜행성', system: 'pluto-charon',
    R: PLUTO_CONFIG.plutoRadius / K, orbitD: PLUTO_CONFIG.semiMajorAxis / K,
    dia: '2,377 킬로미터', au: '평균 약 39 천문단위', texStd: 'pluto', tiers: ['standard', 'high'],
    brief: '밝은 하트 지형을 품고 카론과 함께 공통 중심을 도는 얼음 세계입니다.',
    intro: '명왕성은 해왕성 바깥 영역의 왜행성입니다. 밝은 톰보 영역의 서쪽에는 질소 얼음으로 이루어진 스푸트니크 평원이 있습니다. 카론과 공통 무게중심을 돌며 서로 같은 면을 마주 봅니다.',
    facts: ['분류 · 왜행성', '공전 · 약 248 지구년, 기울어진 타원 궤도', '카론과의 상호 공전·자전 · 약 6.4 지구일', '밝은 하트 지형과 옅은 푸른 연무'],
    highlights: [
      { id: 'heart', title: '하트 지형 보기', desc: '밝은 톰보 영역과 스푸트니크 평원을 관찰합니다.', camDir: 'heart' },
      { id: 'pair', title: '둘 함께 보기', desc: '명왕성과 카론의 공통 중심 운동을 관찰합니다.', camDir: 'pair' },
    ],
    sources: ['NASA/JHUAPL/SwRI 뉴허라이즌스 관측', '미관측 영역은 주변 지형을 참고한 시각화', '크기·거리·시간은 관측용 모형 척도'],
    more: [{ t: 'NASA · 명왕성', u: 'https://science.nasa.gov/dwarf-planets/pluto/facts/' }],
  },
  {
    id: 'charon', cn: '카론', en: 'Charon', type: 'moon', kind: '위성', of: 'pluto', system: 'pluto-charon',
    R: PLUTO_CONFIG.charonRadius / K, orbitD: PLUTO_CONFIG.separation / K,
    dia: '1,214 킬로미터', au: '명왕성의 위성', texStd: 'charon', tiers: ['standard', 'high'],
    brief: '북극의 붉은빛을 품고 명왕성과 서로 같은 면을 바라보는 위성입니다.',
    intro: '카론은 명왕성의 가장 큰 위성으로 지름이 명왕성의 약 절반입니다. 북극의 붉은 지형과 깊은 협곡을 살펴보세요. 둘은 약 6.4일마다 공통 무게중심을 한 바퀴 돕니다.',
    facts: ['모천체 · 명왕성', '명왕성과의 중심 간격 · 약 19,600 킬로미터', '상호 조석 고정 · 서로 같은 면을 마주 봄', '미관측 영역 · 주변 지형을 참고한 시각화'],
    highlights: [{ id: 'default', title: '카론 보기', desc: '북극의 붉은빛과 밝은 표면을 관찰합니다.', camDir: 'default' },
      { id: 'pair', title: '둘 함께 보기', desc: '명왕성과 카론을 한 화면에 담습니다.', camDir: 'pair' }],
    sources: ['NASA/JHUAPL/SwRI 뉴허라이즌스 관측', 'JPL 전역 지도 · 미관측 영역은 지형 참고 시각화', '북극 색상은 관측 사진을 참고한 재구성'],
    more: [{ t: 'NASA · 카론', u: 'https://science.nasa.gov/dwarf-planets/pluto/moons/charon/' }],
  },
];
BODIES.push(...PLUTO_BODIES);

// A representative learning model, with its own procedural mesh and Kepler sampler.
BODIES.push({
  id: 'comet', cn: '학습용 혜성', en: 'Comet', type: 'comet', kind: '태양계 소천체',
  R: 0.18, tiers: [], procedural: true,
  dia: '학습용 핵 모형', au: '교육용 타원 궤도',
  brief: '태양에 다가가면 코마와 두 꼬리가 드러나요. 실제 혜성은 관측 포인트의 「오늘의 혜성 보기」에서 살펴보세요.',
  intro: '혜성 핵에는 얼음, 먼지와 암석 성분이 들어 있습니다. 태양에 가까워지면 기체와 먼지가 퍼져 코마를 만들고 두 꼬리가 나타납니다. 이온 꼬리는 태양 반대쪽으로 거의 곧게 뻗고, 먼지 꼬리는 방출 당시의 운동과 태양 복사압의 영향으로 완만하게 휩니다. 이 혜성은 크기, 거리, 시간과 꼬리를 관찰하기 좋게 조정한 학습용 모형입니다.',
  facts: [
    '핵 · 얼음과 먼지, 암석을 포함한 작은 고체 천체',
    '코마 · 햇빛으로 방출된 가스와 먼지가 핵을 둘러싼 구름',
    '이온 꼬리 · 태양풍에 의해 대체로 태양 반대 방향을 향함',
    '먼지 꼬리 · 태양 복사압과 방출 당시의 궤도 운동을 반영한 곡선',
    '학습용 모형 · 특정 실존 혜성의 현재 위치를 나타내지 않습니다.',
    '혜성 길동무 · 가까이 비행해 천체 따라가기를 켜면 혜성 곁 임무를 열고 지어낸 상황에서 관측하고 비교할 수 있어요.',
  ],
  highlights: [
    { id: 'comet-nucleus', title: '핵 가까이 보기', desc: '불규칙한 핵의 지형과 자전을 살펴봅니다.', camDir: 'comet-nucleus' },
    { id: 'comet-tails', title: '혜성의 두 꼬리', desc: '근일점 전후의 진행 방향과 두 꼬리 방향을 비교합니다.', camDir: 'comet-tails' },
    { id: 'comet-today', title: '오늘의 혜성 보기', desc: '지금 태양계에 있는 실제 혜성들을 날짜에 맞춰 봅니다.', camDir: 'comet-today' },
  ],
  sources: ['NASA와 ESA의 혜성 해설', '핵·공전·코마·꼬리는 학습용 모형'],
  more: [
    { t: 'NASA · 혜성의 특징', u: 'https://science.nasa.gov/solar-system/comets/facts/' },
    { t: 'NASA · 우주비행 기초', u: 'https://science.nasa.gov/learn/basics-of-space-flight/chapter1-3/' },
    { t: 'ESA · 혜성 해설', u: 'https://www.esa.int/ga/articles/about-us/directorates/science/rosetta/comets-an-overview' },
  ],
});

export const MOONS_MINOR = [
  {
    id: 'phobos', cn: '포보스', en: 'Phobos', of: 'mars', R: .32, D: .6 * 9378 / 3396.2, T: 12,
    orbitFrame: 'mars-equator', tidallyLocked: true, orbitPhase: 0, tex: null,
    tiers: [], dia: '약 27 × 22 × 18 킬로미터',
    brief: '화성 가까이 빠르게 도는 작은 위성입니다. 비대칭 윤곽과 스틱니 충돌구를 관찰해요.',
    intro: '포보스는 화성의 두 위성 중 큰 위성으로, 화성의 자전보다 빠르게 공전합니다. 같은 면이 평균적으로 화성을 향하고, 스틱니 충돌구는 지름 약 9 km로 큰 부분을 차지합니다. NASA PDS 형상과 관측 모자이크를 장면용으로 재구성했습니다.',
    facts: [
      '화성 중심에서 약 9,378 km · 지표 위 약 5,982 km',
      '항성 공전 주기 · 약 7시간 39분',
      '동주기 자전 · 순행 원궤도로 단순화',
      '스틱니 충돌구 · 지름 약 9 km',
      '비행 장면에서 위성 크기와 시간은 교육용 비율로 조정합니다.',
    ],
    highlights: [
      { id: 'default', title: '포보스 전체 보기', desc: '화성의 작은 위성의 비대칭 형상을 관찰합니다.', camDir: 'default' },
    ],
    sources: [
      'NASA PDS · Thomas Small Body Optical Shape Models V2.1 (SHAPE-M1PHOBOS-200202); Viking 영상 모자이크',
      '형상은 관측 자료 기반, 거리·크기·시간과 표면 색은 교육용으로 조정함',
    ],
    more: [
      { t: 'NASA · 포보스', u: 'https://science.nasa.gov/mars/moons/phobos/' },
      { t: 'NASA · 포보스 형상 및 모자이크', u: 'https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=EAR-A-5-DDR-SHAPE-MODELS-V2.1' },
      { t: 'USGS · 스틱니', u: 'https://planetarynames.wr.usgs.gov/Feature/5707' },
      { t: '형상 자료와 사용 방법', u: './assets/phobos/NOTICE.txt' },
    ],
  },
  {
    id: 'deimos', cn: '데이모스', en: 'Deimos', of: 'mars',
    R: .32 * deimosShape.maxRadiusKm / phobosShape.maxRadiusKm,
    D: .6 * 23459 / 3396.2, T: 12 * 1.26244 / .31891,
    orbitFrame: 'mars-equator', tidallyLocked: true, orbitPhase: Math.PI / 2, tex: null,
    tiers: [], dia: '약 15.6 × 12.0 × 10.2 킬로미터',
    brief: '화성에서 더 멀리 도는 작은 위성입니다. 불규칙하고 부드러운 지형과 화성의 밝은 가장자리를 함께 관찰해요.',
    intro: '데이모스는 화성의 두 위성 중 작고 바깥쪽에 있는 위성입니다. 포보스보다 공전이 느리고 화성에서 보면 동쪽에서 떠서 서쪽으로 이동합니다. NASA PDS의 M2 형상과 바이킹 모자이크로 실제 관측 자료 기반 장면을 재구성했습니다.',
    facts: [
      '화성 중심에서 23,459 km · 지표 위 약 20,063 km',
      '항성 공전 주기 · 1.26244 지구일 (약 30시간 18분)',
      '궤도 이심률 약 0.0005 · 화성 적도면 순행 원궤도로 단순화',
      '세 축의 반길이 · 약 7.8 · 6.0 · 5.1 km',
      '동주기 자전 · 평균적으로 같은 면이 화성을 향함',
      '비행 모형의 크기와 시간은 교육용 비율로 조정합니다.',
    ],
    highlights: [
      { id: 'default', title: '데이모스 전체 보기', desc: '화성 바깥쪽 위성의 비대칭 형상을 관찰합니다.', camDir: 'default' },
    ],
    sources: [
      'NASA PDS · Thomas Small Body Optical Shape Models V2.1 (SHAPE-M2DEIMOS-200202 · SHAPE-M2DEIMOSM-200202)',
      '형상은 관측 자료 기반, 크기·시간과 표면 색은 교육용으로 조정함',
    ],
    more: [
      { t: 'NASA · 데이모스', u: 'https://science.nasa.gov/mars/moons/deimos/' },
      { t: 'NASA · 화성 물리량과 궤도', u: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html' },
      { t: 'NASA PDS · 형상 및 모자이크', u: 'https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=EAR-A-5-DDR-SHAPE-MODELS-V2.1' },
      { t: 'HiRISE · 실제 데이모스 사진', u: 'https://hirise.lpl.arizona.edu/releases/deimos/' },
      { t: '형상 자료와 사용 방법', u: './assets/deimos/NOTICE.txt' },
    ],
  },
  {
    id: 'io', cn: '이오', en: 'Io', of: 'jupiter', R: 0.26, D: 7.3, T: 2, tex: 'io',
    tidallyLocked: true, orbitPhase: Math.PI, mapYaw: 0,
    dia: '약 3,643 킬로미터',
    brief: '수백 개의 화산이 있는, 태양계에서 화산 활동이 가장 활발한 위성입니다.',
    intro: '이오는 목성의 큰 위성 넷 가운데 가장 안쪽을 돕니다. 유로파와 가니메데가 박자에 맞춰 당겨 이오의 궤도가 조금 찌그러져 있고, 그 때문에 목성의 조석력이 이오를 주물러 속을 데웁니다. 단단한 표면이 100미터까지 오르내립니다.',
    facts: [
      '공전 주기 · 약 1.77일',
      '동주기 자전 · 늘 같은 면을 목성에 향함',
      '박자 · 가니메데가 한 바퀴 도는 동안 유로파는 두 바퀴, 이오는 네 바퀴',
      '화산 · 용암 분수가 수십 킬로미터 높이까지 솟음',
      '비행 도움말 · 이오를 따라가기 어렵다면 시간 속도를 잠시 0.5×로 낮추고, 관측을 시작한 뒤 1.0×로 되돌려 보세요.',
      '천체 크기·거리·운동 시간은 설명을 위해 조정했습니다.',
    ],
    sources: ['NASA 이오 자료', 'NASA/NSSDC 목성 위성 자료표', '태양계 관측실 장면 모형'],
    more: [{ t: 'NASA · 이오', u: 'https://science.nasa.gov/jupiter/jupiter-moons/io/facts/' }],
  },
  {
    id: 'europa', cn: '유로파', en: 'Europa', of: 'jupiter', R: 0.22, D: 8.2, T: 4, tex: 'europa',
    tidallyLocked: true, orbitPhase: 0, mapYaw: 0,
    tiers: ['standard', 'high', 'ultra'], dia: '약 3,122 킬로미터',
    brief: '밝은 얼음 표면에 길고 붉은 갈색 균열이 이어지는 목성의 위성입니다.',
    intro: '유로파는 목성의 얼음 위성입니다. 밝은 얼음 표면에 길게 이어진 적갈색 균열과 능선이 보입니다. 얼음 아래에 액체 바다가 있을 가능성을 뒷받침하는 관측이 있습니다. 2019년에 발표된 연구는 유로파 상공의 수증기를 직접 검출했습니다. 개별 균열의 분출 여부와 위치·발생 빈도·규모는 아직 확인되지 않았습니다.',
    facts: [
      '공전 주기 · 약 3.55일',
      '동주기 자전 · 평균적으로 같은 면을 목성에 향함',
      '얼음 지형 · 밝은 표면과 적갈색 띠·균열',
      '관측 사실 · 2019년 상공 수증기 검출 발표',
      '가설 · 개별 분출 위치·빈도·규모·기원 미확인',
      '표면 색과 천체 크기·거리·운동 시간은 설명을 위해 조정했습니다.',
    ],
    highlights: [
      { id: 'default', title: '유로파 전체 보기', desc: '얼음으로 덮인 위성의 전체 모습을 관찰합니다.', camDir: 'default' },
      { id: 'europa-fissures', title: '균열 따라 보기', desc: '목성을 배경으로 긴 얼음 균열을 따라 이동합니다.', camDir: 'europa-fissures' },
      { id: 'europa-hypothesis', title: '분출 가설 알아보기', desc: '수증기 검출과 가능한 분출의 차이를 살펴봅니다.', camDir: 'europa-hypothesis' },
    ],
    sources: [
      'NASA/JPL Galileo SSI·Voyager, USGS Astrogeology 전역 지도',
      'I, Voyager / Charlie Whitfield (Apache 2.0) 지도 색 재구성, 앱에서 색·해상도 조정',
      '남극 등 미관측 부분에는 실제 지형 자료가 부족합니다.',
      '분출 위치·색·크기·재생 시간은 학습용 예시입니다.',
    ],
    more: [
      { t: 'NASA · 유로파', u: 'https://science.nasa.gov/jupiter/jupiter-moons/europa/europa-facts/' },
      { t: 'NASA · 수증기 검출 연구', u: 'https://science.nasa.gov/missions/europa-clipper/nasa-scientists-confirm-water-vapor-on-europa/' },
      { t: 'NASA · 분출 가능성', u: 'https://www.nasa.gov/missions/are-water-plumes-spraying-from-europa-nasas-europa-clipper-is-on-the-case/' },
      { t: 'USGS · 전역 관측 모자이크', u: 'https://astrogeology.usgs.gov/search/map/europa_voyager_galileo_ssi_global_mosaic_500m' },
      { t: 'I, Voyager · 지도 원본 배포 및 출처', u: 'https://github.com/ivoyager/asset_downloads/releases/tag/v0.2.1' },
      { t: '지도 라이선스 및 변경 사항', u: './assets/europa/NOTICE.txt' },
    ],
  },
  {
    id: 'ganymede', cn: '가니메데', en: 'Ganymede', of: 'jupiter', R: 0.38, D: 9.3, T: 8, tex: 'ganymede',
    tidallyLocked: true, orbitPhase: 0, mapYaw: 0,
    dia: '약 5,262 킬로미터',
    brief: '태양계에서 가장 큰 위성으로, 수성과 명왕성보다 큽니다.',
    intro: '가니메데는 태양계에서 가장 큰 위성입니다. 스스로 자기장을 만드는 위성은 가니메데뿐이며, 1996년 갈릴레오 탐사선이 찾았습니다. 표면의 40%쯤은 어둡고 구덩이가 많은 땅이고, 60%쯤은 밝고 홈이 팬 땅입니다. 허블 우주 망원경의 관측은 얼음 아래에 짠 바다가 있을 가능성을 뒷받침합니다.',
    facts: [
      '공전 주기 · 약 7.15일',
      '동주기 자전 · 늘 같은 면을 목성에 향함',
      '박자 · 가니메데가 한 바퀴 도는 동안 유로파는 두 바퀴, 이오는 네 바퀴',
      '자기장 · 스스로 자기장을 만드는 하나뿐인 위성',
      '천체 크기·거리·운동 시간은 설명을 위해 조정했습니다.',
    ],
    sources: ['NASA 가니메데 자료', 'NASA/NSSDC 목성 위성 자료표', '태양계 관측실 장면 모형'],
    more: [{ t: 'NASA · 가니메데', u: 'https://science.nasa.gov/jupiter/jupiter-moons/ganymede/facts/' }],
  },
  {
    id: 'callisto', cn: '칼리스토', en: 'Callisto', of: 'jupiter', R: 0.34, D: 10.7, T: 18.87, tex: 'callisto',
    tidallyLocked: true, orbitPhase: Math.PI / 2, mapYaw: 0,
    dia: '약 4,821 킬로미터',
    brief: '태양계에서 구덩이가 가장 빽빽한, 목성에서 둘째로 큰 위성입니다.',
    intro: '칼리스토는 목성에서 둘째로, 태양계에서 셋째로 큰 위성이며 크기가 수성과 비슷합니다. 표면은 약 40억 년 전의 것으로, 태양계에서 구덩이가 가장 빽빽합니다. 얼음 아래에 짠 바다가 있을 수 있습니다. 안쪽 세 위성의 박자에는 들어 있지 않습니다.',
    facts: [
      '공전 주기 · 약 16.7일',
      '동주기 자전 · 늘 같은 면을 목성에 향함',
      '박자 밖 · 한 바퀴가 가니메데의 2.33배',
      '식 · 네 위성 가운데 혼자 목성의 그림자를 비껴 갈 때가 있음',
      '천체 크기·거리·운동 시간은 설명을 위해 조정했습니다.',
    ],
    sources: ['NASA 칼리스토 자료', 'NASA/NSSDC 목성 위성 자료표', '태양계 관측실 장면 모형'],
    more: [{ t: 'NASA · 칼리스토', u: 'https://science.nasa.gov/jupiter/jupiter-moons/callisto/facts/' }],
  },
  { id: 'titan', cn: '타이탄', en: 'Titan', of: 'saturn', R: 0.36, D: 13.0, T: 10, tex: null },
  {
    id: 'enceladus', cn: '엔셀라두스', en: 'Enceladus', of: 'saturn', R: 0.12, D: 12.12, T: 3.2, tex: 'enceladus',
    orbitFrame: 'saturn-ring', tidallyLocked: true,
    tiers: ['standard', 'high', 'ultra'], dia: '약 504 킬로미터',
    brief: '남극 균열에서 수증기와 얼음 알갱이를 내뿜는 토성의 위성입니다.',
    intro: '엔셀라두스는 얼음으로 덮인 토성의 작은 위성입니다. 카시니는 남극의 호랑이 줄무늬 균열에서 수증기와 얼음 입자가 분출하는 모습을 관측했습니다. 표면 아래에는 위성 전체를 둘러싼 액체 바다가 있고, 밖으로 빠져나간 얼음 입자 일부는 토성의 희미한 E 고리에 보태집니다.',
    facts: [
      '토성 중심에서의 공전 거리 · 약 238,000 킬로미터',
      '공전 주기 · 약 32.9시간',
      '조석 고정 · 평균적으로 같은 면을 토성에 향함',
      '남극의 네 주요 균열 · 호랑이 줄무늬',
      '모형에서는 천체 크기, 궤도 거리, 운동 시간을 조정했습니다.',
    ],
    highlights: [
      { id: 'default', title: '엔셀라두스 보기', desc: '얼음 표면과 토성에 대한 위치를 살펴봅니다.', camDir: 'default' },
      { id: 'enceladus-plume', title: '남극 분출 관측', desc: '남극 균열에서 얼음 입자가 솟는 모습을 봅니다.', camDir: 'enceladus-plume' },
      { id: 'enceladus-e-ring', title: 'E 고리 보기', desc: '분출 입자와 토성의 희미한 바깥 고리를 연결해 봅니다.', camDir: 'enceladus-e-ring' },
      { id: 'enceladus-interior', title: '내부 바다 보기', desc: '학습용 단면에서 얼음 지각, 지하 바다, 암석 핵을 봅니다.', camDir: 'enceladus-interior' },
    ],
    sources: ['NASA/JPL-Caltech/Space Science Institute 카시니 관측', '카시니 표면 지도', '분출·E 고리·단면은 관측용 모형'],
    more: [
      { t: 'NASA · 엔셀라두스', u: 'https://science.nasa.gov/saturn/moons/enceladus/' },
      { t: '카시니 · 엔셀라두스 관측', u: 'https://science.nasa.gov/mission/cassini/science/enceladus/' },
      { t: '카시니 · 토성 고리', u: 'https://science.nasa.gov/mission/cassini/science/rings/' },
    ],
  },
];

export const TILTS = { venus: 3, earth: 23.4, mars: 25, jupiter: 3, saturn: 27, uranus: 82, neptune: 28 };
export const SPIN_T = { mercury: 24, venus: -30, earth: 10, mars: 10.5, jupiter: 4, saturn: 4.4, uranus: -6, neptune: 5.6, sun: 60 };
export const ORBIT_T = { mercury: 10, venus: 15, earth: 20, mars: 25, jupiter: 60, saturn: 80, uranus: 96, neptune: 110, moon: 9 };
