import textures from '../texture-tiers.json' with { type: 'json' };

/** Snapshot for the lesson: real-world milestones, not game achievements. */
export const DASHBOARD_HISTORY_DATE = '2026-12-22';

export type DashboardHistoryStage =
  | 'home' | 'crewed-landing' | 'robotic-landing' | 'rover'
  | 'atmosphere' | 'orbit' | 'flyby' | 'region-explored';

export type DashboardHistory = {
  stage: DashboardHistoryStage;
  label: string;
  summary: string;
  source: string;
  url: string;
};

export type DashboardPlace = {
  id: string;
  name: string;
  group: '내행성' | '목성계' | '토성계' | '바깥 태양계' | '그 밖의 곳';
  mode: 'surface' | 'atmosphere' | 'remote';
  color: string;
  /** Public asset path relative to the app base URL. */
  image?: string;
  /** Lightweight diagrams, instead of implying a photographic view. */
  diagram?: 'phobos' | 'deimos' | 'arrokoth' | 'asteroid-belt' | 'comet';
  history: DashboardHistory;
};

const nasa = 'https://science.nasa.gov/';
const voyager = nasa + 'mission/voyager/voyager-2/';
const horizons = nasa + 'mission/new-horizons/';
const small = (id: string) => textures.images.find(item => item.id === id && item.width === 256)?.url;
const historical = (stage: DashboardHistoryStage, label: string, summary: string, url: string, source = 'NASA'): DashboardHistory =>
  ({ stage, label, summary, url, source });
const world = (
  id: string, name: string, group: DashboardPlace['group'], mode: DashboardPlace['mode'],
  color: string, history: DashboardHistory, image?: string, diagram?: DashboardPlace['diagram']
): DashboardPlace => ({ id, name, group, mode, color, history, image, diagram });

/**
 * Exactly the nineteen worlds in SURFACE_CARDS, in a readable solar-system order.
 * The four giant planets have probe/descent activities, not solid ground.
 */
export const DASHBOARD_BODIES: readonly DashboardPlace[] = [
  world('mercury', '수성', '내행성', 'surface', '#ada7a0',
    historical('orbit', '궤도 탐사', '2011년 메신저가 수성 궤도에 들어가 표면과 자기장을 관측했어요. 임무 종료 때 충돌했지만 연착륙 탐사는 아니에요.', nasa + 'mission/messenger/'), small('mercury')),
  world('venus', '금성', '내행성', 'surface', '#e0cda3',
    historical('robotic-landing', '무인 착륙', '1982년 베네라 13호가 금성에 내려 지표 자료와 사진을 보냈어요.', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1981-106D', 'NASA NSSDC'), small('venus_atmo')),
  world('earth', '지구', '내행성', 'surface', '#3978b7',
    historical('home', '인류의 고향', '사람이 살아가는 행성이에요. 지상·항공·위성 관측으로 지구를 탐사해요.', nasa + 'earth/explore/'), small('earth_day')),
  world('moon', '달', '내행성', 'surface', '#aba7a1',
    historical('crewed-landing', '유인 착륙', '1969년 아폴로 11호에서 두 우주비행사가 달에 내려 탐사했어요.', 'https://nssdc.gsfc.nasa.gov/planetary/lunar/apollo11info.html', 'NASA NSSDC'), small('moon')),
  world('mars', '화성', '내행성', 'surface', '#b86d47',
    historical('rover', '무인 표면 주행', '2021년 퍼서비어런스가 예제로 분화구에 내려 주행하고 암석을 조사했어요. 사람의 착륙은 아직 없어요.', nasa + 'mission/mars-2020-perseverance/'), small('mars')),
  world('phobos', '포보스', '내행성', 'surface', '#80716b',
    historical('flyby', '근접 통과 탐사', '2013년 마스 익스프레스가 포보스 아주 가까이에서 중력·밀도를 조사했어요. 아직 연착륙 탐사 사례는 없어요.', 'https://blogs.esa.int/mex/2016/01/13/skimming-phobos/', 'ESA'), undefined, 'phobos'),
  world('deimos', '데이모스', '내행성', 'surface', '#8a7767',
    historical('flyby', '근접 관측', '바이킹 2호 궤도선 등 우주 탐사선이 데이모스의 표면을 가까이서 촬영했어요. 아직 연착륙 탐사 사례는 없어요.', nasa + 'resource/mars-moon-deimos-from-870-miles/'), undefined, 'deimos'),
  world('jupiter', '목성', '목성계', 'atmosphere', '#d3ab86',
    historical('atmosphere', '대기 진입 탐사', '1995년 갈릴레오 탐사정이 목성 대기에 들어가 약 58분 동안 자료를 보냈어요. 단단한 지표에 착륙한 것은 아니에요.', nasa + 'mission/galileo-jupiter-atmospheric-probe/'), small('jupiter')),
  world('io', '이오', '목성계', 'surface', '#e9c252',
    historical('flyby', '근접 통과 탐사', '보이저 1호가 화산 활동을 발견했고 갈릴레오·주노가 가까이서 관측했어요. 아직 연착륙 탐사 사례는 없어요.', nasa + 'jupiter/jupiter-moons/io/'), small('io')),
  world('europa', '유로파', '목성계', 'surface', '#e7e4db',
    historical('flyby', '근접 통과 탐사', '갈릴레오와 주노 등이 얼음 표면을 관측했어요. 유로파 클리퍼는 2024년에 발사되었으며 아직 연착륙 탐사 사례는 없어요.', nasa + 'jupiter/jupiter-moons/europa/exploration/'), small('europa')),
  world('ganymede', '가니메데', '목성계', 'surface', '#948e80',
    historical('flyby', '근접 통과 탐사', '갈릴레오가 자기장을 연구했고 2021년 주노가 근접 통과했어요. 아직 연착륙 탐사 사례는 없어요.', nasa + 'jupiter/jupiter-moons/ganymede/exploration/'), small('ganymede')),
  world('callisto', '칼리스토', '목성계', 'surface', '#786961',
    historical('flyby', '근접 통과 탐사', '갈릴레오 등 탐사선이 칼리스토의 표면과 내부 구조를 조사했어요. 아직 연착륙 탐사 사례는 없어요.', nasa + 'jupiter/jupiter-moons/callisto/'), small('callisto')),
  world('saturn', '토성', '토성계', 'atmosphere', '#d9c594',
    historical('atmosphere', '궤도·최종 대기 진입', '카시니는 토성을 궤도에서 탐사한 뒤 2017년 마지막 대기 진입 때도 자료를 보냈어요. 착륙은 아니에요.', nasa + 'mission/cassini/about-the-mission/'), small('saturn')),
  world('titan', '타이탄', '토성계', 'surface', '#d38f53',
    historical('robotic-landing', '무인 착륙', '2005년 하위헌스 탐사선이 타이탄 표면에 착륙하여 영상과 자료를 보냈어요.', nasa + 'resource/pinpointing-huygens-landing-site/', 'NASA / ESA'), 'assets/system/tex/titan_haze.webp'),
  world('enceladus', '엔셀라두스', '토성계', 'surface', '#bfe1f0',
    historical('flyby', '근접 통과 탐사', '카시니가 여러 차례 엔셀라두스에 접근해 남극 분출을 조사했어요. 아직 연착륙 탐사 사례는 없어요.', nasa + 'mission/cassini/science/enceladus/'), small('enceladus')),
  world('uranus', '천왕성', '바깥 태양계', 'atmosphere', '#87cbd9',
    historical('flyby', '근접 통과 탐사', '1986년 보이저 2호가 천왕성과 위성 근처를 지나가며 관측했어요. 대기 진입 탐사 사례는 없어요.', voyager), small('uranus')),
  world('neptune', '해왕성', '바깥 태양계', 'atmosphere', '#4d77c8',
    historical('flyby', '근접 통과 탐사', '1989년 보이저 2호가 해왕성 가까이에서 관측했어요. 대기 진입 탐사 사례는 없어요.', voyager), small('neptune')),
  world('pluto', '명왕성', '바깥 태양계', 'surface', '#d5c5af',
    historical('flyby', '근접 통과 탐사', '2015년 뉴허라이즌스가 명왕성을 가까이에서 촬영했어요. 아직 연착륙 탐사 사례는 없어요.', horizons), 'assets/system/tex/pluto.webp'),
  world('charon', '카론', '바깥 태양계', 'surface', '#b6aea7',
    historical('flyby', '근접 통과 탐사', '2015년 뉴허라이즌스가 카론을 가까이에서 촬영했어요. 아직 연착륙 탐사 사례는 없어요.', horizons), 'assets/system/tex/charon.webp'),
];

/** No playable descent in these places; historical probes did not follow that game restriction. */
export const DASHBOARD_OTHER_PLACES: readonly DashboardPlace[] = [
  world('sun', '태양', '그 밖의 곳', 'remote', '#ffa82f',
    historical('atmosphere', '코로나 통과 탐사', '2021년 파커 태양 탐사선이 태양의 바깥 대기인 코로나를 통과해 입자와 자기장을 측정했어요.', nasa + 'svs/nasas-parker-solar-probe-touches-the-sun-for-the-first-time/'), small('sun')),
  world('asteroid-belt', '소행성대', '그 밖의 곳', 'remote', '#b8a18b',
    historical('region-explored', '소행성 궤도 탐사', '던 탐사선이 소행성대의 베스타와 세레스에서 각각 궤도 탐사를 했어요. 지역 전체에 착륙하는 것은 아니에요.', nasa + 'mission/dawn/science/overview/'), undefined, 'asteroid-belt'),
  world('comet', '학습용 혜성', '그 밖의 곳', 'remote', '#a4d9e7',
    historical('region-explored', '실제 혜성 착륙 사례', '게임의 혜성은 학습용 가상 천체예요. 실제 혜성 중 67P에는 2014년 로제타의 필레 착륙선이 내려앉았어요.', 'https://esoc.esa.int/content/rosetta', 'ESA'), undefined, 'comet'),
  world('arrokoth', '아로코스', '그 밖의 곳', 'remote', '#956555',
    historical('flyby', '근접 통과 탐사', '2019년 뉴허라이즌스가 아로코스를 근접 통과하며 납작한 두 부분이 이어진 모습을 관측했어요. 아직 착륙 사례는 없어요.', nasa + 'solar-system/kuiper-belt/arrokoth-2014-mu69/'), undefined, 'arrokoth'),
];

export const DASHBOARD_PLACES: readonly DashboardPlace[] = [...DASHBOARD_BODIES, ...DASHBOARD_OTHER_PLACES];
