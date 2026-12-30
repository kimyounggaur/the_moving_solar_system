import { skyFlags } from '../sky-to-space/config.js';
import { TERMS } from '../sky-to-space/terms.js';
import { graphicsEnabled } from '../graphics/config.js';
import { LABS } from './light-lab/model';
import { NATIVE_BODY_SEARCH_ENTRIES as nativeBodies } from '../body-search-catalog.js';
import { BODIES, ARROKOTH_BODY, INSTRUMENTS, SOURCES } from '../exploration/catalog';
import { recommendedActivity, otherLessons } from '../exploration/activity-routing';
import { MISSION_COPY } from '../exploration/journal-texts';

export interface RulebookSearchFeature {
  id: string;
  label: string;
  chapterId: string;
  sectionTitle: string;
  aliases?: readonly string[];
  shortcuts?: readonly string[];
}

type Destination = readonly [chapterId: string, sectionTitle: string];
type Item = readonly [id: string, label: string, aliases?: readonly string[], shortcuts?: readonly string[]];

const destinations = {
  start: ['start', '두 가지 탐사 방법'],
  select: ['start', '천체를 선택하고 첫 관측 시작하기'],
  steer: ['flight', '방향키와 터치로 비행하기'],
  views: ['flight', '네 가지 시점 전환'],
  manual: ['flight', '방향키로 바로 수동 조종하기'],
  settings: ['flight', '단축키와 시간·화면 설정'],
  solar: ['sun-earth', '태양의 표면·코로나·홍염'],
  wind: ['sun-earth', '태양풍 스캔'],
  field: ['sun-earth', '지구 자기권의 낮과 밤'],
  earth: ['sun-earth', '지구 자기장 관측 수업'],
  saturn: ['rings-comet', '토성 고리의 전체와 입자'],
  neptune: ['rings-comet', '해왕성의 희미한 고리와 호'],
  pluto: ['rings-comet', '명왕성과 카론의 공통 무게중심'],
  comet: ['rings-comet', '혜성의 두 꼬리'],
  cometEscort: ['rings-comet','혜성 곁 임무 · 혜성 길동무'],
  realSky: ['real-sky', '오늘의 태양계 열기와 날짜 바꾸기'],
  realPaths: ['real-sky', '핼리와 성간 혜성의 길 비교하기'],
  realLessons: ['real-sky', '관측 미션과 두 꼬리 비교하기'],
  realSources: ['real-sky', '사라진 혜성과 위치의 정확도'],
  habitableZone: ['habitable-zone','공간에서 골디락스 영역 보기'],
  habitableRuler: ['habitable-zone','실제 비율과 햇빛 계기'],
  asteroidBelt: ['asteroid-belt','소행성대 화면 열기와 띠 지도'],
  beltGaps: ['asteroid-belt','빈 줄과 목성의 박자'],
  beltWorlds: ['asteroid-belt','세레스와 베스타, 운석의 고향'],
  beltTrojans: ['asteroid-belt','목성의 트로이 소행성'],
  beltDeflect: ['asteroid-belt','소행성의 길 바꾸기'],
  jovian: ['jupiter-system','세 위성의 박자'],
  jovianLight: ['jupiter-system','빛이 오는 시간'],
  jovianWinds: ['jupiter-system','목성의 하루 재기'],
  jovianShape: ['jupiter-system','납작한 목성'],
  jovianRing: ['jupiter-system','숨은 고리 찾기'],
  navigation: ['kuiper-navigation', '해왕성 너머 카이퍼 벨트와 연속 항해'],
  warp: ['kuiper-navigation', '카이퍼 벨트 입구까지 워프'],
  arrokoth: ['kuiper-navigation', '아로코스에 가까이 접근하고 광학 촬영하기'],
  belt: ['kuiper-navigation', '카이퍼 벨트 분포 지도와 모형 탐구'],
  voyage: ['kuiper-navigation', '점 하나의 정체 미션과 항해 이력'],
  enceladus: ['icy-moons', '엔셀라두스 남극 분출과 E 고리'],
  europa: ['icy-moons', '유로파 얼음 균열과 가능한 분출'],
  optical: ['optical-tools', '광학 카메라와 조준'],
  thermal: ['optical-tools', '열화상 카메라'],
  radar: ['optical-tools', '레이더'],
  spectrum: ['optical-tools', '분광기와 흡수 골'],
  magnetometer: ['field-tools', '자기장 탐지기'],
  particle: ['field-tools', '입자 탐지기'],
  gravity: ['field-tools', '중력 관측기와 진공 낙하'],
  moon: ['moon-phases', '달의 모양이 바뀌는 까닭'],
  lunarSky: ['moon-phases', '달이 뜨는 때와 같은 면'],
  lunarRecord: ['moon-phases', '달의 모양 기록하고 미션 풀기'],
  moonLanding: ['moon-landing', '달 따라가기와 착륙하기'],
  descent: ['moon-landing', '분사로 속도 줄이기와 자동 착륙'],
  surface: ['moon-landing', '달에서 본 지구와 두 공의 낙하 실험'],
  landingLog: ['moon-landing', '사진과 착륙 수첩, 이륙'],
  probePlan: ['probe-landing', '도착부터 착륙 계획 세우기'],
  probeMethods: ['probe-landing', '네 가지 착륙·강하 방식'],
  probeRehearsal: ['probe-landing', '도구 순서 직접 고르기와 예행연습'],
  probeRecord: ['probe-landing', '감속 장면과 착륙 기록 읽기'],
  probeNotebook: ['probe-landing', '착륙 수첩과 탐사선에 다시 연결하기'],
  probeCompare: ['probe-landing', '견주기 미션 · 두 천체의 착륙 조건 비교'],
  mars: ['mars-seasons', '화성의 오늘과 양쪽 극관'],
  marsLength: ['mars-seasons', '화성의 계절 길이와 지구 비교'],
  marsRecord: ['mars-seasons', '화성의 두 계절 기록과 일반 비행 극지방'],
  deimos: ['deimos-exploration', '데이모스에 직접 접근하기'],
  deimosPhoto: ['deimos-exploration', '화성 가장자리에 걸쳐 찍기 · 저장한 사진 열기'],
  deimosLight: ['deimos-exploration', '조명 전환과 실제 관측 사진 비교'],
  deimosSol: ['deimos-exploration', '같은 시각의 하늘과 두 위성 비교'],
  phobos: ['phobos-exploration', '포보스에 직접 접근하기'],
  stickney: ['phobos-exploration', '스틱니 충돌구 촬영하기'],
  marsMoons: ['phobos-exploration', '포보스는 왜 서쪽에서 뜰까?'],
  phobosTransit: ['phobos-exploration', '태양 앞을 지나는 포보스'],
  sunset: ['mars-io', '화성의 푸른 노을'],
  io: ['mars-io', '이오의 우산 모양 분출과 열점'],
  ioHeat: ['mars-io', '왜 이오는 뜨거울까?'],
  jupiter: ['jupiter-lesson', '같은 자리에 있는 자력계'],
  footprint: ['jupiter-lesson', '이오 위치 A와 B에서 두 빛점 찾기'],
  titan: ['titan-lesson', '연무 아래로 내려가기'],
  titanCompare: ['titan-lesson', '유역의 광학 경로와 레이더 비교'],
  journal: ['journal', '관측 결과와 저장'],
  evidence: ['journal', '기록의 자료 성격과 비교 조건'],
  retrySave: ['journal', '저장 실패와 기록 이어가기'],
  missions: ['missions', '미션 수행 순서'],
  mission1: ['missions', '미션 1~3 · 고리, 자기권, 열점'],
  mission2: ['missions', '미션 4~6 · 얼음 위성, 중력, 복각'],
  mission3: ['missions', '미션 7~9 · 압력, 타이탄, 오로라'],
  mission4: ['missions', '미션 10~12 · 아로코스, 달, 화성'],
  mission5: ['missions','미션 13~17 · 소행성대'],
  mission7: ['missions', '미션 23~25 · 오늘의 태양계'],
  mission6: ['missions','미션 18~22 · 목성계'],
  classroom: ['classroom', '과학 수업에서 활용하기'],
  disabled: ['classroom', '관측 버튼이 비활성화되어 있어요'],
  trouble: ['classroom', '화면이 느리거나 자료가 열리지 않아요'],
} as const satisfies Record<string, Destination>;

const D = destinations;

function feature(destination: Destination, item: Item): RulebookSearchFeature {
  const [id, label, aliases, shortcuts] = item;
  const [chapterId, sectionTitle] = destination;
  return { id, label, chapterId, sectionTitle, aliases, shortcuts };
}

function group(destination: Destination, items: readonly Item[]): RulebookSearchFeature[] {
  return items.map(item => feature(destination, item));
}

// User-visible controls, key labels and common scientific terminology.
// A control appears in more than one panel only when its meaning differs.
const controls = [
  ...group(D.start, [
    ['intro-pilot', '우주선 조종하기', ['탐험 시작','일반 비행','시작 화면','비행 시작','pilot','flight mode']],
    ['intro-survey', '장비로 관측하기', ['탐사 비행','탐사 장비 열기','과학 장비','exploration mode','survey'], ['I','I 키','Key I']],
    ['back-to-pilot','일반 비행으로 돌아가기',['일반 비행','조종석으로 가기','탐사 나가기','비행으로 돌아가기']],
    ['open-guide','롤북',['탐사 가이드','도움말','설명서','룰북','rulebook','manual','guide']],
  ]),
  ...group(D.select, [
    ['select-body','천체 선택',['이전 천체','다음 천체','목표 선택','행성 선택','위성 선택','천체 목록','목표 지정','body selector','target']],
    ['primary-activity','추천 관측 활동',['여기서 해볼 관측','다른 수업','다른 관측 보기','접기','펼치기']],
    ['body-information','천체 자료 보기',['천체 자료','천체 정보','출처','관측 근거','천체 설명','자전 주기','공전 주기','지름','천문단위','AU','data'],['D','D 키']],
    ['body-views','관측 시점 더 보기',['낮쪽','밤쪽','주야 경계','극지','세부 관찰','표면 관찰','지표 관측']],
    ['approach-point','관측 지점으로 접근',['관측 위치로 이동','가까이 가기','접근 필요','관측 가능','거리','표면까지','가상 거리 U']],
  ]),
  ...group(D.steer, [
    ['steer-forward','전진',['앞으로','가속','방향 패드','forward','up arrow'],['↑','ArrowUp','상 방향키','위 방향키']],
    ['steer-reverse','후진',['뒤로','reverse','backward','down arrow'],['↓','ArrowDown','하 방향키','아래 방향키']],
    ['steer-left','좌회전',['왼쪽','왼쪽 회전','yaw','left arrow'],['←','ArrowLeft']],
    ['steer-right','우회전',['오른쪽','오른쪽 회전','yaw','right arrow'],['→','ArrowRight']],
    ['steer-up','상승',['높이 조종','위로 이동','lift','ascend','스페이스바'],['Space','Spacebar','스페이스']],
    ['steer-down','하강',['아래로 이동','내려가기','descend','시프트','쉬프트'],['Shift','ShiftLeft','ShiftRight']],
    ['touch-flight','터치 조종',['모바일 조작','스마트폰','방향 패드','터치 이동','조이스틱','touch controls']],
    ['thrust','우주선 추진 효과',['추력','플라즈마','분사','스러스터','thruster','엔진']],
  ]),
  ...group(D.views, [
    ['ship-view-one','조종석',['1인칭','콕핏','cockpit','first person','시점 1'],['1','숫자 1']],
    ['ship-view-two','가까운 후방',['가까이','근거리 추적','근거리 후방','3인칭','시점 2'],['2','숫자 2']],
    ['ship-view-three','먼 후방',['멀리','원거리 추적','원거리 후방','시점 3'],['3','숫자 3']],
    ['ship-view-four','자유 관측',['자유','드래그로 둘러보기','자유 카메라','free camera','orbit view','시점 4'],['4','숫자 4']],
    ['view-picker','시점 전환',['카메라 모드','시점 변경','시점 버튼','camera modes','1~4']],
    ['zoom','조종석 광학 줌',['조종석 축소','조종석 확대','조종석 줌 초기화','기본 줌으로 복귀','확대 배율','마우스 휠','핀치','두 손가락','플러스','마이너스','줌 인','줌 아웃','zoom']],
    ['reset-view','시점 복원',['카메라 초기화','기본 시점','시점 초기화','reset view']],
  ]),
  ...group(D.manual, [
    ['manual-resume','방향키로 바로 수동 조종하기',['자동 관측 해제','조종 재개','관측 모드 해제','자유 시점 해제','비행 메뉴 닫기','수동 조종 복귀','manual pilot','방향키'],['↑','↓','←','→']],
  ]),
  ...group(D.settings, [
    ['overview','태양계 전체 보기',['전체 선택','전체 보기','태양계 전경','overview'],['O','O 키']],
    ['time-controls','시간 조절',['재생·정지','시간 진행 조절','시간 메뉴','time controls']],
    ['time-pause','일시정지',['재생','전체 정지','공전 정지','공전 시작','pause','play','자유 관측 시간'],['Space','스페이스']],
    ['spin-toggle','자전 켜기·끄기',['자전 · 켜짐','자전 · 꺼짐','자전 정지','spin','rotation']],
    ['orbit-toggle','공전 켜기·끄기',['공전 · 켜짐','공전 · 꺼짐','공전 정지','orbit']],
    ['time-speed','시간 속도',['시간 진행 속도','시간 배속','시간 가속','time scale','time speed']],
    ['settings','화면·소리 설정',['환경 설정','그래픽 설정','음향 설정','설정','settings'],['S','S 키']],
    ['texture-quality','표면 그림 해상도',['화질','표준','고화질','최고 화질','텍스처 해상도','고해상도','quality']],
    ['orbit-lines','궤도선 켜기·끄기',['궤도선 · 켜짐','궤도선 · 꺼짐','궤도 표시','orbit lines']],
    ['body-labels','천체 이름 켜기·끄기',['천체 이름 · 켜짐','천체 이름 · 꺼짐','이름 표시','행성 이름','labels']],
    ['sound','효과음 음량',['소리 켜기','소리 끄기','소리 켜짐','소리 꺼짐','음소거','음량','볼륨','mute','sound','audio']],
    ['keyboard-help','조작법',['조작 안내','키보드 도움말','단축키','기본 조작','keyboard shortcuts','controls'],['H','H 키']],
    ['close-panel','패널 닫기',['닫기','돌아가기','취소','이스케이프','Escape'],['Esc','Escape']],
    ['instrument-key','탐사 장비 열기·닫기',['장비 선택','탐사 장비','장비 닫기'],['I','I 키']],
  ]),
  ...group(D.solar, [
    ['solar-emphasis','태양 활동 강조 보기',['태양 활동','solar activity','태양 관측']],
    ['solar-layers','태양 표시 레이어',['표면 · 켜짐','코로나 · 켜짐','홍염 · 켜짐','표면','광구','corona','prominence','해의 대기']],
    ['solar-motion','활동 움직임',['평온','활발','활동 강도','흑점','쌀알무늬','쌀알 조직','granulation','sunspot']],
    ['solar-prominence','홍염 관찰',['플라스마 아치','prominence','필라멘트','prominences']],
    ['solar-active-region','활동 영역 보기',['흑점 주변','표면 관찰']],
    ['solar-flare','플레어 시범 재생',['플레어','태양 플레어','태양 폭발','solar flare']],
    ['solar-cme','질량 방출 시범',['코로나 질량 방출','CME','coronal mass ejection']],
    ['solar-stop','시범 중지',['태양 활동 시범','시범 재생 종료','태양 활동 알아보기']],
  ]),
  ...group(D.wind, [
    ['wind-scan','태양풍 스캔',['태양풍 보기','태양풍 입자','solar wind','전하 입자','플라스마','화살표','화살촉','느린 재생','관측 시각화']],
    ['wind-pause','스캔 일시정지',['스캔 다시 시작','스캔 계속 보기','흐름 정지','스캔 재생']],
    ['wind-field','자기장 보기',['태양 자기장','자기력선','파커 나선','Parker spiral']],
    ['wind-legend','범례·설명',['범례 접기','스캔 설명','금빛 흐름','청백색','태양풍 방향']],
  ]),
  ...group(D.field, [
    ['earth-field-view','지구 자기권 보기',['자기권','전역 자기권 보기','지구 자기장','자기권 관측 종료','흐름 일시정지','흐름 재생','태양 방향','자기 꼬리','자기권 낮 쪽','자기권 밤 쪽','magnetosphere','magnetic field','magnetic tail']],
    ['earth-layers','지구에 겹쳐 표시',['구름','대기','밤 불빛','밤쪽 불빛','구름층','대기의 가장자리','지구 표면','clouds','atmosphere','night lights']],
  ]),
  ...group(D.earth, [
    ['earth-lesson','지구 자기장 관측',['지구 자기장 측정하기','자력계','magnetometer']],
    ['earth-equator','자기 적도로 이동',['자기 적도','복각 관측','자기장 방향','magnetic equator']],
    ['earth-north','북반구 고위도로 이동',['북반구 고위도','내 위치의 자기장선','고위도','magnetic latitude']],
    ['earth-inclination','두 지점의 복각 비교',['두 지점 비교','자기장 기울기','자기 경도','magnetic inclination','dip angle']],
    ['earth-pressure','태양풍 압력 실험',['보통','높음','압력 전후 비교','태양 쪽 고정 경계','고정 관측점','solar wind pressure','자기권 경계']],
    ['earth-lesson-end','자기장 관측 종료',['복각 관측으로 돌아가기','지구 자기장 수업 돌아가기']],
  ]),
  ...group(D.saturn, [
    ['saturn-rings','고리의 층',['토성 고리 전체','토성 고리','고리 전체','고리 틈','물얼음','얼음 입자','Saturn rings']],
    ['saturn-close','고리 입자 확대',['고리 입자 근접','고리를 가까이에서 보기','고리 구성','암석·얼음·먼지','ring particle']],
    ['saturn-tilt','기울어진 고리와 극지방',['토성 자전축','고리 기울기']],
  ]),
  ...group(D.neptune, [
    ['neptune-rings','고리 전체 보기',['해왕성 고리','희미한 고리','희미한 고리 촬영하기','Neptune rings']],
    ['neptune-arcs','애덤스 고리의 호',['고리 호','고리 아크','Adams ring','ring arcs']],
  ]),
  ...group(D.pluto, [
    ['pluto-heart','하트 지형 보기',['톰보 영역','스푸트니크 평원','명왕성 전체','Tombaugh Regio','Sputnik Planitia']],
    ['pluto-charon','둘 함께 보기',['카론 보기','명왕성·카론','명왕성과 카론 알아보기','공통 무게중심','공통 중심 표시','barycenter','상호 조석 고정']],
    ['pluto-haze','푸른 연무 표시',['명왕성 푸른 연무','blue haze']],
  ]),
  ...group(D.comet, [
    ['comet-nucleus','핵 가까이 보기',['혜성 핵','코마','comet nucleus','coma']],
    ['comet-tails','혜성의 두 꼬리',['이온 꼬리','먼지 꼬리','태양 반대 방향','ion tail','dust tail']],
    ['comet-path','혜성 궤도 위치',['먼 곳','접근','근일점','멀어짐','혜성 궤도 재생','perihelion','공전 방향']],
    ['comet-wind','태양풍 방향 보기',['진행과 이온 꼬리 사이 각도','혜성 범례와 설명','관측 종료']],
  ]),
  ...group(D.cometEscort, [
    ['comet-escort','혜성 곁 임무',['혜성 길동무','따라가기 임무','재고 나서 밀기','모르는 채 밀기','근일점 함께 지나기','도착 시각 띠','comet escort']],
  ]),
  ...group(D.realSky, [
    ['sky-season-lesson','계절 별자리',['뱀주인자리','태양 뒤쪽 별자리','밤 방향','계절별 별자리']],
    ['sky-earth-lesson','지구와 달의 실제 비율',['서울의 낮 길이','서울의 일출','서울의 일몰']],
    ['sky-shadow-lesson','왜 매달 일식이 없을까',['달 그림자','삭 13회','일식과 월식','개기월식']],
    ['sky-jovian-lesson','목성 위성의 오늘 배치',['오늘의 갈릴레이 위성','하루 뒤 위성']],
    ['solar-events','사건 달력',['다음 사건','슈퍼문','충','근일점','서울에서 보임','사계절 절기']],
    ['solar-light','햇빛 보내기',['빛 도착 시간','빛의 속도','실제 비율 자','평균 거리 기준']],
    ['solar-model-clock','모형 시간',['지금으로','시간 여행','크기 키움','거리 줄임','실제 시각','한국 시각','1배로']],
    ['real-sky','오늘의 태양계',['실제 혜성','실제 날짜 모드','오늘의 혜성','오늘의 혜성 보기','실제 태양계','평면 지도','최근 혜성','실제 궤도','자료 기준일','real sky']],
    ['real-sky-date','관측 날짜 선택',['오늘 날짜','날짜 띠','날짜 바꾸기','하루 전','하루 후','한 달 전','한 달 후','1년 전','1년 후','30일 이동','재생 빠르기'],['Shift+←','Shift+→']],
  ]),
  ...group(D.realPaths, [
    ['real-sky-list','대표 혜성',['혜성 목록','이름표','이름 모두','장면 고르기','궤도 전체','혜성 따라가기','위에서','비스듬히','태양 거리','천문단위','AU','근일점 거리']],
    ['real-sky-halley','핼리의 한 바퀴',['핼리','핼리 혜성','할리 혜성','1P/Halley','1986년','2061년','타원 궤도']],
    ['real-sky-atlas','3I/아틀라스가 지나간 길',['3I/아틀라스','3I/ATLAS','3I','성간 혜성','열린 궤도','쌍곡선','이심률','2I/보리소프','2I/Borisov']],
    ['real-sky-bopp','헤일–밥이 다녀간 해',['헤일밥','Hale-Bopp','C/1995 O1']],
    ['real-sky-names','혜성 이름',[
      '추류모프–게라시멘코','67P/Churyumov-Gerasimenko','템펠 1','9P/Tempel 1','템펠 2','10P/Tempel 2',
      '폰스–브룩스','12P/Pons-Brooks','올베르스','13P/Olbers','보렐리','19P/Borrelly','자코비니–치너','21P/Giacobini-Zinner',
      '슈바스만–바흐만 1','29P/Schwassmann-Wachmann 1','비르타넨','46P/Wirtanen','템펠–터틀','55P/Tempel-Tuttle',
      '빌트 2','81P/Wild 2','맥홀츠 1','96P/Machholz 1','하틀리 2','103P/Hartley 2','스위프트–터틀','109P/Swift-Tuttle',
      '햐쿠타케','C/1996 B2 (Hyakutake)','베르나르디넬리–번스타인','C/2014 UN271 (Bernardinelli-Bernstein)',
      '판스타스','C/2017 K2 (PANSTARRS)','네오와이즈','C/2020 F3 (NEOWISE)','C/2022 E3 (ZTF)',
      '쯔진산–아틀라스','C/2023 A3 (Tsuchinshan-ATLAS)','레몬','C/2025 A6 (Lemmon)','C/2025 R2 (SWAN)',
      '복','C/2026 A2 (Bok)','C/2026 P3 (SWAN)','쑨–가오','C/2026 W1 (Sun-Gao)',
    ]],
  ]),
  ...group(D.realLessons, [
    ['real-sky-encke','엥케의 근일점',['엥케','엔케','2P/Encke','실제 혜성의 두 꼬리','꼬리 활동','꼬리 길이']],
    ['real-sky-missions','오늘의 태양계 관측 미션',['혜성 미션','거리와 꼬리','꼬리 비교','가까운 혜성','먼 혜성']],
  ]),
  ...group(D.realSources, [
    ['real-sky-gone','사라진 혜성',['MAPS','C/2026 A1','C/2024 G3','핵 붕괴','부서진 혜성','마지막 관측일']],
    ['real-sky-data','계산을 NASA 값과 견주어 보기',['위치 오차','정확도','자체 점검','JPL Horizons','JPL 소천체 목록','SBDB','NASA Eyes']],
  ]),
  ...group(D.habitableZone, [
    ['habitable-zone','골디락스 영역',['생명 가능 지대','생명가능지대','해비터블 존','해비터블존','골디락스','골디락스 존','Goldilocks zone','habitable zone','HZ']],
    ['habitable-zone-bands','진한 띠와 옅은 띠',['조심스러운 추정','넉넉한 추정','초록 띠','흐린 가장자리','0.95~1.67 AU','0.75~1.77 AU']],
    ['habitable-zone-overview','안쪽 태양계',['태양계 전체','골디락스 전체 보기','골디락스 범례','띠 안','띠 밖','천체 표식','껍질로 보기','공 껍질','얼음 아래 바다','물의 영역']],
  ]),
  ...group(D.habitableRuler, [
    ['habitable-zone-gauge','햇빛 계기',['햇빛 세기','역제곱 법칙','태양 거리','햇빛 밝기','알맞아요','아슬아슬해요','너무 뜨거워요','너무 추워요','sunlight gauge','solar flux']],
    ['habitable-zone-crossing','경계 신호',['경계를 넘기','점선 벽','안쪽 끝','바깥 끝','행성 곁 규칙','화성 곁','경계 알림','옅은 띠에 들어왔어요']],
    ['habitable-zone-ruler','자 보기',['실제 비율','골디락스 거리','실제 거리 자','330만 km','500만 km','2.4%','AU 자','지구형 행성','Kopparapu']],
  ]),
  ...group(D.navigation, [
    ['kuiper-target','아로코스 목표 지정',['카이퍼 벨트 항법','항법','목표점','목적지','경유 방향','아로코스 방향','navigation','target Arrokoth']],
    ['kuiper-manual','연속 항해',['직접 항해','직접 비행','해왕성에서 출발','카이퍼 벨트 접근','수동 비행','continuous flight']],
    ['kuiper-profile','속도 프로필',['정밀','탐사','신속','precision','explore','rapid','speed profile']],
    ['kuiper-brake','감속',['브레이크','상대 속도','누르는 동안 감속','brake','braking']],
    ['kuiper-navigation-map','카이퍼 벨트 항법 지도',['항법 지도','지도','미니맵','미니맵·항법 이력','항해 이력','위에서 보기','옆에서 보기','비행으로 돌아가기','navigation map']],
  ]),
  ...group(D.warp, [
    ['kuiper-destination','카이퍼 벨트 입구',['카이퍼벨트 입구','카이퍼 입구','35 AU','35AU','수업용 경유점','워프 지점','Kuiper Belt entry','waypoint']],
    ['kuiper-preview','항로 미리보기',['위에서','옆에서','출발점','도착점','해왕성 궤도','워프 경로','route preview']],
    ['kuiper-warp','워프 시작',['워프','warp','초고속 이동','워프 이동','워프 취소','방향 정렬','취소','워프 후 직접 조종','warp jump']],
    ['kuiper-arrival','카이퍼 벨트 입구 도착',['도착 안내','분포 지도 보기','조종 재개','워프 후 관측','arrival']],
  ]),
  ...group(D.arrokoth, [
    ['kuiper-optics','아로코스 광학 장비',['아로코스 관측','광학 시야로','촬영 가능한 구도','광학 관측','조준','안전 접근']],
    ['kuiper-views','아로코스 끝·옆 관측',['끝에서 보기','옆에서 보기','끝에서 촬영','옆에서 촬영','두 방향 촬영','끝 방향','옆 방향','윤곽 비교']],
    ['kuiper-photo','아로코스 촬영',['촬영','다시 촬영','사진 미리보기','일지에 저장','아로코스 사진','optical capture']],
    ['kuiper-model-retry','모형 다시 불러오기',['관측 다시 시도','고정 관측점으로','모형 불러오기','fallback']],
  ]),
  ...group(D.belt, [
    ['kuiper-distribution','카이퍼 벨트 보기',['카이퍼벨트','쿠이퍼 벨트','쿠이퍼벨트','Kuiper belt','카이퍼 벨트 분포 지도','30~50 AU','분포 지도 보기','아로코스·카이퍼 벨트']],
    ['kuiper-density','분포 점 수 조절',['명왕성 궤도','간소화 400점','상세 1200점','위에서 보기','옆에서 보기']],
    ['kuiper-material','암석·먼지 에셋',['암석','먼지','얼음','소천체','Kuiper belt objects','KBO']],
    ['kuiper-resonance','3:2 공명 체험',['궤도 공명','3대2 공명','3:2 resonance','명왕성과 해왕성','한 단계','처음부터','소리 켜기','소리 끄기']],
  ]),
  ...group(D.asteroidBelt, [
    ['belt-map','소행성대 보기',['소행성대','주 소행성대','소행성 띠','asteroid belt','main belt','띠 지도','줄 세우기','우주선 지나가기','실제 비율','간격 계기','질량 저울']],
  ]),
  ...group(D.beltGaps, [
    ['belt-gaps','빈 줄과 공명 세기',['커크우드 틈','Kirkwood gap','빈 줄','궤도 공명','3:1 공명','공명 세기','만나는 자리','거리별 개수']],
  ]),
  ...group(D.beltWorlds, [
    ['belt-worlds','세레스와 베스타',['세레스','Ceres','베스타','Vesta','왜행성','HED 운석','운석의 고향','휘석','레아실비아','스펙트럼 견주기']],
  ]),
  ...group(D.beltTrojans, [
    ['belt-trojans','트로이 소행성 보기',['트로이 소행성','트로이 무리','Trojan','라그랑주점','L4','L5','목성과 함께 돌기','Lucy','루시']],
  ]),
  ...group(D.beltDeflect, [
    ['belt-deflect','소행성의 길 바꾸기',['행성 방어','DART','다트','Hera','헤라','디모르포스','디디모스','아포피스','Apophis','지구 근접 소행성','정지 궤도']],
  ]),
  ...group(D.jovian, [
    ['jovian-resonance','목성계 수업 보기',['목성계','세 위성의 박자 보기','갈릴레이 위성','세 위성의 박자','라플라스 공명','Laplace resonance','만나는 자리','바퀴 세기','박자 흐트러뜨리기','목성 쪽 표시','조석 고정']],
  ]),
  ...group(D.jovianLight, [
    ['jovian-light','빛이 오는 시간',['빛의 속도','뢰머','Roemer','이오의 식','위성의 그림자','그림자 길잡이','충','합','칼리스토의 그림자']],
  ]),
  ...group(D.jovianWinds, [
    ['jovian-winds','목성의 하루 재기',['목성의 하루','구름으로 잰 하루','구름으로 잰 하루 보기','차등 자전','차등자전','differential rotation','제트 기류','대적점 재기','적도의 띠','흐르는 띠']],
  ]),
  ...group(D.jovianShape, [
    ['jovian-shape','납작한 목성',['편평도','납작한 정도','적도 지름','극 지름','원과 견주기','하루 길이']],
  ]),
  ...group(D.jovianRing, [
    ['jovian-ring','숨은 고리 찾기',['목성의 고리','먼지 고리','주 고리','메티스','아드라스테아','아말테아','테베','보는 각','고리 강조','고리 보기']],
  ]),
  ...group(D.voyage, [
    ['kuiper-voyage-record','이번 비행',['직접 항해 기록','연속 항해 완료','워프 후 관측','아로코스 비행 이어하기','아로코스 관측 이어하기','항해 완료']],
    ['kuiper-photo-mission','두 사진 비교하기',['점 하나의 정체','두 덩이','접촉 쌍성','contact binary','결론 저장','아로코스 미션']],
  ]),
  ...group(D.enceladus, [
    ['enceladus-plume','남극 분출 관측',['엔셀라두스 분출','얼음 입자','호랑이 줄무늬','고온 균열','plume','cryovolcanism']],
    ['enceladus-pause','분출 일시정지',['경로 재생','남극 분출','관측 종료']],
    ['enceladus-ring','E 고리 보기',['E 고리','토성 E 고리','Saturn E ring']],
    ['enceladus-ocean','내부 바다 보기',['지하 바다','얼음 지각','암석 핵','내부 구조','subsurface ocean']],
  ]),
  ...group(D.europa, [
    ['europa-fissure','균열 따라 보기',['얼음 균열 관측하기','균열 경로 재생','균열 일시정지','균열 계속 보기','균열 다시 보기','적갈색 균열','얼음층 단면','지하 바다']],
    ['europa-hypothesis','분출 가설 알아보기',['유로파 분출 가설 보기','가설 보기','가능한 분출 재현','분출 일시정지','분출 계속 보기','분출 다시 보기','수증기 검출','간헐천','plume hypothesis']],
    ['europa-evidence','관측 근거',['관측 종료','지도 다시 불러오기','유로파 전체 보기']],
  ]),
  ...group(D.optical, [
    ['observe-point','관측 지점 조준',['선택 지점 조준','현재 조준','미조준','관측 지점을 선택하세요','표면을 정면으로 조준','조준경','렌즈','reticle','aim']],
    ['optical-shutter','광학 촬영',['촬영','사진 찍기','관측 사진','다시 촬영','카메라','shutter','photo'],['R','R 키']],
    ['optical-adjust','카메라 초점과 노출',['초점','가까이','자동','멀리','노출','확대 배율','조준 표식','focus','exposure']],
    ['equipment-preview','장비 외형 살펴보기',['장비의 3D 모델 미리보기','모형 회전','시험 물체','관측 모형','장비 조작','장비 선택','기본 높이로 줄이기','자세히 펼치기']],
  ]),
  ...group(D.thermal, [
    ['thermal-signal','열화상 스캔',['열화상 범례','상대 열 신호','낮은 신호','높은 신호','적외선 카메라','열점','thermal scan','infrared']],
  ]),
  ...group(D.radar, [
    ['radar-scan','레이더 단면 관측',['지형 단면','전파 반사','레이더 고도계','산악 단면','반사 신호','레이더 스캔','radar altimeter','radar echo']],
  ]),
  ...group(D.spectrum, [
    ['spectrum-interpret','흡수대 해석',['스펙트럼','흡수 골','흡수 골 후보','흡수선','메탄','메테인','산화철 관련 물질','물얼음','absorption spectrum']],
    ['spectrum-marker','특징 파장 선택',['파장 선택','첫 번째 특징 파장','두 번째 특징 파장','물질 후보','후보 확인','두 표본','wavelength']],
  ]),
  ...group(D.magnetometer, [
    ['magnetometer-sample','자기장 방향·세기 관측',['자기장 탐지','자기력선','전역 자기권','자기장 벡터','자속 밀도','자력계 측정','magnetic sample']],
  ]),
  ...group(D.particle, [
    ['particle-sample','태양풍 입자 측정하기',['입자 표본','밀도 지수','에너지 지수','포획 입자','태양풍 유입','particle sampling']],
  ]),
  ...group(D.gravity, [
    ['gravity-drop','낙하 실험',['자유낙하','진공 낙하','중력 비교','지구·달 낙하','낙하 시작 높이','초기 높이','초기 속도 0','시험 물체','free fall','gravity experiment']],
  ]),
  ...group(D.moon, [
    ['moon-shape','달의 모양 보기',['위상','달 위상','월상','달의 위상','모양','삭','초승달','상현달','보름달','하현달','그믐달','moon phases','lunar phases']],
    ['moon-light','밝게 보이는 부분',['햇빛을 받는 부분','해와 벌어진 각','밝은 절반','햇빛 방향','지구에서 보이는 쪽','illumination','elongation']],
    ['moon-shadow','지구 그림자 보기',['지구 그림자 숨기기','월식','lunar eclipse','earth shadow']],
    ['moon-play','달 위상 재생',['재생','일시정지','처음부터','다음 장면','날짜 손잡이','29.5일','삭망월','synodic month']],
    ['moon-timeline-key','달 날짜 손잡이 키보드 조절',['키보드 날짜 변경','0.1일 이동','1일 이동'],['ArrowRight','ArrowUp','ArrowLeft','ArrowDown','PageUp','PageDown']],
  ]),
  ...group(D.lunarSky, [
    ['moon-sky','뜨는 때',['뜨는 시각','지는 시각','남쪽 하늘 가장 높이','낮 하늘','밤 하늘','월출','월몰','밤에 볼 수 있는 시간','달 뜨는 시간','moonrise','moonset']],
    ['moon-face','같은 면',['동주기 자전','동기 자전','조석 고정','달의 앞면','달의 뒷면','앞면 한가운데','표식이 향하는 곳','달에서 본 지구','달의 하루','tidal locking','synchronous rotation','near side','far side']],
  ]),
  ...group(D.lunarRecord, [
    ['moon-record','달의 모양 기록',['이 날 기록하기','날짜 기록','밝기 비율','미션 풀기','관측일지 열기','달 수업 미션','달의 모양 기록하기']],
  ]),
  ...group(D.moonLanding, [
    ['moon-landing','착륙하기',['착륙','달 착륙','달 착륙하기','우주선 착륙','달 따라가기','천체 따라가기','고요의 바다','아폴로 11호','내려서 올려다보기','Moon landing','lunar landing','원격 착륙 체험','원격 접안 체험','착륙 시점','착륙 장치','자동 연출']],
    ['landing-approach','착륙지 접근',['궤도에서 내려가기','건너뛰기','동작 줄이기','착륙지의 아침']],
  ]),
  ...group(D.descent, [
    ['landing-thrust','↑ 분사',['달 강하','역추진','분사','권장 속도','하강 속도','안전 장치','감속','재상승'],['↑','ArrowUp','Space','스페이스바']],
    ['landing-auto','자동 착륙',['자동착륙','자동 강하','auto landing'],['A','A 키']],
    ['landing-result','착륙 결과',['접지','부드러운 착륙','거친 착륙','착륙 속도','한 번 더 내려 보기']],
  ]),
  ...group(D.surface, [
    ['landing-sky','하늘 보기',['둘러보기','달에서 본 지구','달 표면','지구의 겉보기 지름','보름달 크기','달 하늘']],
    ['landing-drop','달 낙하 실험',['낙하 실험','두 공','지구라면','낙하 시간','달 중력','지구 중력']],
  ]),
  ...group(D.landingLog, [
    ['landing-journal','착륙 수첩',['사진 찍기','달 표면 사진','착륙 기록','착륙 사진','달 관측일지','착륙 일지']],
    ['landing-liftoff','이륙',['달 궤도 복귀','비행 복귀','이륙하기','liftoff','관측 복귀','고정 해제·이탈','모선으로 복귀']],
  ]),
  ...group(D.probePlan, [
    ['probe-send','탐사선 내려보내기',['탐사선 착륙','탐사선 내리기','탐사선 착륙 계획','탐사정 착륙 계획','탐사정 내려보내기','샛별호 보내기','샛별호 내려보내기','probe landing','deploy probe']],
    ['probe-plan','착륙 계획',['자동으로 내려보내기','바로 탐사 시작','착륙 장면 보기','진입 속도','추천 순서']],
  ]),
  ...group(D.probeMethods, [
    ['probe-retro','역추진 착륙',['공기 없는 곳의 착륙','수성 착륙','명왕성 착륙','retro landing']],
    ['probe-aero','대기 제동',['화성 착륙','타이탄 착륙','지구 착륙','낙하산으로 접지','줄로 내려놓기','회전익 착지','atmospheric braking']],
    ['probe-dock','저중력 접안',['접안','포보스 접안','데이모스 접안','40 m 위에서 놓기','docking']],
    ['probe-descent','대기 강하',['1 bar부터 탐사','1 bar','1bar','목성 대기 강하','가스 행성 착륙','토성 대기 강하','기체 행성 탐사','atmospheric entry','20 bar','20bar','원격 대기 강하 체험']],
  ]),
  ...group(D.probeRehearsal, [
    ['probe-build','순서 직접 고르기',['착륙 순서','이 순서로 내려보내기','추천 순서 보기','착륙 예행연습','예행연습']],
    ['probe-shield','열 방패',['낙하산 찢어짐','낙하산이 찢어져요','살짝 놓기','놓는 세기','heat shield','parachute']],
  ]),
  ...group(D.probeRecord, [
    ['probe-landing-result','탐사선 착륙 기록',['누가 얼마나 줄였나','감속의 몫','연료의 몫','튄 횟수','진입 때 최대 감속','마지막 구간']],
  ]),
  ...group(D.probeNotebook, [
    ['probe-notebook','탐사선 착륙 수첩',['19개 천체 방문','탐사선에 다시 연결','새로 내려보내기','3D 없이 보기','동작 줄이기 착륙','착륙 장면 건너뛰기']],
  ]),
  ...group(D.probeCompare, [
    ['probe-compare','견주기 미션',['착륙 비교 미션','수성 엔셀라두스 비교','화성 타이탄 비교','포보스 데이모스 비교','목성 토성 비교']],
  ]),
  ...group(D.mars, [
    ['mars-today','오늘의 화성',['오늘 화성','오늘로','현재 계절','화성 날짜','Mars today','솔','sol']],
    ['mars-caps','극관',['양쪽 극관','북극관','남극관','남는 극관','계절 서리','이산화탄소 얼음','CO2','극지방','polar cap','frost']],
    ['mars-season-steps','화성의 계절 장면',['춘분','하지','추분','동지','여름','겨울','재생','일시정지','처음부터','다음 장면','화성 자전축','equinox','solstice']],
    ['mars-date-key','화성 날짜 손잡이 키보드 조절',['계절 시간 이동','1솔 이동','30솔 이동','처음·끝'],['ArrowRight','ArrowUp','ArrowLeft','ArrowDown','PageUp','PageDown','Home','End']],
    ['mars-sunlight','해가 수직으로 비추는 곳',['태양 고도','직하점','subsolar point','햇빛','계절 원리']],
  ]),
  ...group(D.marsLength, [
    ['mars-season-length','계절 길이',['화성의 계절 길이','지구와 견주기','지구 비교','타원 궤도','계절 띠','화성의 한 해','668.6솔','공전 빠르기','eccentric orbit','season lengths']],
    ['mars-orbit-points','화성의 가장 먼 곳과 가장 가까운 곳',['가장 먼 곳','가장 가까운 곳','태양까지','원일점','근일점','aphelion','perihelion']],
  ]),
  ...group(D.marsRecord, [
    ['mars-season-record','이 솔 기록하기',['화성 계절 기록','미션 풀기','관측일지 열기','북극관 끝','10도 차이','화성의 극관 비교']],
    ['mars-polar-native','화성 극지방 관측',['극지방','행성 표면 극지','계절 서리 3D','화성 극관 3D','공전 위치','Mars polar region']],
  ]),
  ...group(D.deimos, [
    ['deimos-english','Deimos'],
    ['deimos-target','데이모스 목표 지정',['화성의 바깥 위성','화성의 위성','데이모스 항법','데이모스 직접 비행','Deimos target']],
    ['deimos-brake','데이모스 기준 상대속도',['데이모스 감속','데이모스 안전 경계까지','데이모스 정밀 조종','화성 밖으로 돌아 접근','화성에서 먼 바깥쪽으로 돌아 접근','relative speed Deimos']],
  ]),
  ...group(D.deimosPhoto, [
    ['deimos-optical','데이모스 촬영',['데이모스 셔터','데이모스 광학','화성 가장자리','화성 배경 사진','두 배경 사진','데이모스 사진','촬영 가능']],
    ['deimos-journal','데이모스 일지',['데이모스 관측일지','저장한 사진 열기','데이모스 미리보기','데이모스 다시 촬영','데이모스 일지에 저장']],
  ]),
  ...group(D.deimosLight, [
    ['deimos-light-lesson','같은 지형, 다른 빛',['같은 지형 다른 빛','데이모스 그림자','데이모스 조명','볼테르 충돌구','Voltaire','빛 A','빛 B','조명 전환']],
    ['deimos-hirise','하이라이즈',['HiRISE','실제 관측과 비교','데이모스 실제 사진','ESP_012065_9000','ESP_012068_9000']],
  ]),
  ...group(D.deimosSol, [
    ['deimos-sol-lesson','한 솔 뒤, 같은 현지 시각',['한 솔 뒤','한 솔 전','같은 현지 시각','데이모스 뜨는 방향','같은 시각 비교','현지 평균 태양시','2솔 뒤']],
    ['deimos-two-moons','화성의 두 달',['데이모스와 포보스 비교','데이모스 지평선 아래','뜨는 순간부터 보기','데이모스 공전','화성의 두 위성 비교']],
  ]),
  ...group(D.phobos, [
    ['phobos-target','포보스 목표 지정',['화성의 위성','포보스 항법','포보스 직접 비행','포보스 목표','Phobos target']],
    ['phobos-brake','포보스 기준 상대속도',['포보스 감속','안전 경계까지','화성 뒤편','포보스 정밀 비행','relative speed Phobos']],
  ]),
  ...group(D.stickney, [
    ['phobos-optical','스틱니 충돌구 촬영하기',['스틱니','Stickney','충돌구 촬영','포보스 사진','포보스 광학 카메라','스틱니 광학','조종석 광학으로','테두리 전체','stickney-rim']],
    ['phobos-depth','충돌구 바닥이 보이는 다른 구도',['스틱니 바닥','포보스 두 번째 사진','포보스 선택 과제','테두리 다시 촬영','stickney-floor']],
    ['phobos-journal','포보스 관측일지',['포보스 미리보기','다시 촬영','촬영 도움말','포보스 일지에 저장','포보스 사진 비교']],
  ]),
  ...group(D.marsMoons, [
    ['mars-moons-lesson','포보스는 왜 서쪽에서 뜰까?',['서쪽에서 뜨는 달','화성의 두 달','화성 두 위성','Mars moons']],
    ['mars-moons-deimos','데이모스와 비교',['데이모스','Deimos','동쪽에서 뜨는 위성']],
    ['mars-moons-sky','화성 지표 하늘',['뜨는 순간','머리 위','지는 순간','지평선 아래','위성 출현 방향','위성 표식 확대']],
  ]),
  ...group(D.phobosTransit, [
    ['phobos-transit-lesson','태양 앞을 지나는 포보스',['포보스 태양면 통과','일면 통과','화성 일식','Phobos transit','화성 태양면 통과']],
    ['phobos-transit-stages','최대 가림',['태양면 진입','최대 가림','태양면 이탈','포보스 실루엣','태양면 통과 재생']],
  ]),
  ...group(D.sunset, [
    ['mars-sunset','푸른 노을 보기',['착륙지에서 노을 보기','화성의 푸른 노을','파란 노을','blue sunset','Mars sunset','일몰','산란','대기 먼지']],
    ['sunset-height','해의 높이',['노을 재생','노을 일시정지','노을 다시 재생','현재 시각 유지','관측하기 좋은 높이로 이동','노을 시간 키보드 조절']],
    ['sunset-view','해 쪽 보기',['옆 하늘 보기','지구와 나란히 보기','비교 닫기','화성과 지구 노을 비교']],
    ['sunset-sample','하늘색 채집',['채집 구도','태양 바로 옆','옆으로 먼 하늘','다시 고르기','채집 닫기','색 표본']],
    ['sunset-save','색 표본 4개만 저장',['관측 일지에 저장','저장한 기록 보기','영구 저장 재시도','관측일지 열기']],
  ]),
  ...group(D.io, [
    ['io-plume','화산 분출 보기',['화산 분출 관측','우산 모양 분출','가시광','이오 화산','Io volcano','volcanic plume']],
    ['io-play','분출 재생',['분출 다시 재생','일시정지','재생 시각','우산이 펼쳐진 순간','공전 위치']],
    ['io-thermal','열화상으로 보기',['열 신호 측정','화산 열점','주변 대조 지형','이 지점 기록 저장','일지에서 두 지점 비교']],
  ]),
  ...group(D.ioHeat, [
    ['io-tide','왜 이렇게 뜨거울까?',['조석 가열','조석력','이오 내부 열','tidal heating','화산 열','분출 관측으로']],
  ]),
  ...group(D.jupiter, [
    ['jupiter-rotation','목성의 자전 관측',['같은 자리에 있는 자력계','목성 자기장 수업 열기','반 바퀴 돌려 비교','목성 자전','주노','Juno']],
    ['jupiter-spin-controls','목성 자전 일시정지',['목성 자전 이어보기','시작 · 0°','반 바퀴 · 180°','자전 전후']],
    ['jupiter-axis','자전축·자기축 보기',['자전축','자기축','자기장 기울기','magnetic axis']],
    ['jupiter-uv','북극 자외선 보기',['자외선 지도','오로라','UV','aurora','북극 지도']],
  ]),
  ...group(D.footprint, [
    ['io-footprint','이오의 오로라 발자국 찾기',['이오 위치 A','이오 위치 B','발자국','작은 빛점','지도 후보 탐색','Io auroral footprint']],
    ['footprint-link','이오와 빛점의 연결 보기',['연결 경로','전달 경로','연결 경로로 돌아가기','북극 지도로 돌아가기','고정점 자력계로 돌아가기','건너뛰기','계속 보기']],
    ['hubble-photo','허블 실제 사진 보기',['실제 사진에서 찾기','위치 지시 숨기기','허블 자료 연결됨','기록에 자료 연결','Hubble','허블 STIS']],
    ['footprint-compare','두 기록 비교하기',['같은 탐구 묶음','이 위치의 기록 저장 다시 시도','위치 A 관측 이어하기','위치 B 관측 이어하기','새 비교']],
  ]),
  ...group(D.titan, [
    ['titan-entry','메테인 빗물길 따라가기',['안개 아래로 내려가기','타이탄 메탄 비','메테인 비','연무','강하 진행','Titan rain','methane rain']],
    ['titan-descent','강하 경로 다시 보기',['강하 경로','강하 일시정지','다음 강하 지점','정거장','이전 강하 장면으로','하위헌스','Huygens']],
    ['titan-rain','메테인 비 재현',['메테인 비 일시정지','메테인 비 다시 재생','강우의 다음 시점','메테인 비 이어서 재생','강우 재현','강수','탄화수소']],
    ['titan-pebbles','둥근 자갈',['하상','타이탄 지표','유역 비교']],
  ]),
  ...group(D.titanCompare, [
    ['titan-watershed','광학 경로 기록',['광학','물길','경로 다시 짚기','유역','상류','합류점','하구','호수','광학 경로 관측 이어하기']],
    ['titan-radar','레이더 비교 기록',['레이더','레이더 비교 이어하기','레이더 관측으로 이동','고지','호수 반사 신호']],
    ['titan-source','온타리오 호수 분광 자료 보기',['온타리오 호수 분광 자료 연결하기','분광 자료 접기','레이더 기록에 근거 연결됨','이 자료를 레이더 기록의 근거로 연결','카시니 VIMS','에테인','Ontario Lacus']],
    ['titan-earth','지구와 나란히 보기',['물 순환','메테인 순환','순환 비교','관측일지에서 결론 쓰기','이전 관측으로','새 비교']],
  ]),
  ...group(D.journal, [
    ['journal-open','관측일지 열기',['관측일지','일지','관측 기록','저장한 기록 보기','기록 상세','일지로','journal','logbook']],
    ['scan','스캔',['관측 실행','재측정','계측 결과','관측 결과','관측 완료','측정','scan'],['R','R 키']],
    ['save','일지에 저장',['관측 기록 저장','관측 일지에 저장','저장','기록 저장','save'],['P','P 키']],
    ['journal-source','이 기록에 근거로 연결',['근거 자료','연결할 자료','원자료 열기','연결됨','자료 카드','공개 자료','source card']],
    ['journal-note','메모 저장',['내가 관측한 내용','내 관측 메모','관측 기록 메모']],
    ['journal-chart','측정 그래프',['읽을 표본','모든 표본 값','측정 표본','단위','표본 값','확대 배율','계측 결과']],
  ]),
  ...group(D.evidence, [
    ['evidence-types','기록의 자료 성격',['교육용 모형','물리식 계산','공개 관측 자료','가설 재현','실험 조건','관측 조건','비교 조건']],
  ]),
  ...group(D.retrySave, [
    ['storage-retry','저장 다시 시도',['저장 실패','이 탭에만 보관됨','이 기기에 저장됨','이번 수업 동안만 보관','영구 저장 재시도','일지 다시 읽기','session storage','저장 오류']],
    ['metadata-only','사진 없이 측정값·메모 저장',['사진 없이 저장','사진 저장 실패','관측 근거 저장']],
    ['resume-observe','관측 이어하기',['새 비교 시작','레이더 비교 이어하기','광학 경로 관측 이어하기','이 묶음의 북극 지도 보기','이 묶음의 타이탄 유역 보기','새 고정 관측에서 두 압력 기록 시작']],
  ]),
  ...group(D.missions, [
    ['mission-tab','관측 미션',['미션','미션 풀기','22개 미션','25개 미션','첫 관측 시작','관측 미션 탭','mission','challenge']],
    ['mission-pair','비교할 기록 두 개 선택',['선택 지우기','두 근거에 알맞은 해석','관측한 근거로 설명하기','두 기록 비교하기','기록 비교']],
    ['mission-submit','결론 저장',['저장한 결론','결론 저장 다시 시도','다시 비교','결론 작성 전','완료','미션 완료','conclusion']],
  ]),
  ...group(D.classroom, [
    ['classroom-use','과학 수업에서 활용하기',['탐구 수업','학생 활동','탐구 문제','과학 실험','교육용 게임']],
  ]),
  ...group(D.disabled, [
    ['disabled-obs','관측 버튼 비활성화',['사용 불가','접근 필요','관측 대기','장비 상태','거리와 장비 상태','표면까지','관측 지점을 선택하세요','재시도']],
  ]),
  ...group(D.trouble, [
    ['intro-retry','다시 시도',['인트로 재시도','네트워크 오류','탐사 시작 실패','준비 중','조종석으로 가기','표준 화질로 계속','retry']],
    ['asset-retry','표면 지도 다시 불러오기',['지도 다시 불러오기','자료 열리지 않음','고해상도 자료','로딩 실패','모형 다시 불러오기']],
    ['static-fallback','고정 관측점 · 3D 대체 화면',['간소화 보기','텍스트 관측','고정 관측점으로','WebGL','대체 화면','저사양','3D 오류','고정 관측점']],
  ]),
];

const bodyDestinations: Record<string, Destination> = {
  sun: D.solar, mercury: D.select, venus: D.radar, earth: D.field, moon: D.moon,
  mars: D.mars, phobos: D.phobos, deimos: D.deimos, jupiter: D.jupiter, saturn: D.saturn, uranus: D.select,
  neptune: D.neptune, pluto: D.pluto, charon: D.pluto, comet: D.comet,
  io: D.io, europa: D.europa, ganymede: D.jovian, callisto: D.jovian,
  titan: D.titan, enceladus: D.enceladus, arrokoth: D.arrokoth,
};

// Native selector includes bodies not present in the instrument-based catalog.
// The representative body links to its lesson when available.
const bodyAliases = new Map(nativeBodies.map(([id, name, aliases]) => [id, [name, ...aliases]]));
const bodyFeatures = nativeBodies.map(([id, name, aliases, shortcuts]) =>
  feature(bodyDestinations[id], ['body-' + id, name, aliases, shortcuts]));
const bodyShortcuts = nativeBodies.flatMap(([id, name, aliases, shortcuts]) => shortcuts ? [
  feature(D.settings, ['shortcut-body-' + id, name + ' 선택', [name, ...aliases, '천체 선택 단축키'], shortcuts]),
] : []);

// Native per-body highlights absent from the exploration catalog; these map to
// their closest guide section, while body-specific scientific lessons stay direct.
const nativeHighlights: readonly (readonly [bodyId: string, id: string, label: string, destination?: Destination, aliases?: readonly string[]])[] = [
  ['sun','surface','표면 관찰',D.solar],
  ['sun','prominence','홍염 관찰',D.solar],
  ['sun','activity','활동 영역 보기',D.solar],
  ['mercury','craters','충돌구와 주야 경계',D.select,['크레이터','crater','terminator']],
  ['venus','clouds','구름의 겉모습',D.select,['황산 구름','온실 효과']],
  ['earth','day','낮쪽',D.select,['낮 쪽','대륙','바다']],
  ['earth','magnetosphere','지구 자기권 보기',D.field],
  ['earth','night','밤쪽 불빛',D.select,['도시 불빛','night lights']],
  ['earth','clouds','구름층',D.select],
  ['earth','atmo','대기의 가장자리',D.select],
  ['moon','maria','달의 바다',D.select,['달의 화산 평원','lunar maria']],
  ['moon','craters','충돌구 세부',D.optical,['충돌구 촬영하기']],
  ['moon','terminator','주야 경계',D.views],
  ['mars','surface','붉은 표면',D.spectrum,['붉은 사막','산화철']],
  ['mars','polar','극지방',D.marsRecord],
  ['phobos','default','포보스 전체 보기',D.phobos],
  ['deimos','default','데이모스 전체 보기',D.deimos],
  ['jupiter','bands','구름띠',D.select,['암모니아 구름','cloud bands']],
  ['jupiter','surface','밝은 면의 구름띠',D.select,['표면 관찰']],
  ['jupiter','great-red-spot','대적점 보기',D.jovianWinds,['대적점','Great Red Spot']],
  ['jupiter','ring','고리 보기',D.jovianRing,['목성의 고리','먼지 고리','Jupiter ring']],
  ['saturn','rings','고리의 층',D.saturn],
  ['saturn','ring-close','고리 입자 확대',D.saturn],
  ['saturn','tilt','기울어진 고리와 극지방',D.saturn],
  ['uranus','axis','누워 있는 자전축',D.select,['천왕성 자전축','98도']],
  ['neptune','atmo','푸른 대기',D.select],
  ['neptune','rings','고리 전체 보기',D.neptune],
  ['neptune','adams','애덤스 고리의 호',D.neptune],
  ['pluto','heart','하트 지형 보기',D.pluto],
  ['pluto','pair','둘 함께 보기',D.pluto],
  ['charon','default','카론 보기',D.pluto,['붉은 북극']],
  ['charon','pair','둘 함께 보기',D.pluto],
  ['comet','nucleus','핵 가까이 보기',D.comet],
  ['comet','tails','혜성의 두 꼬리',D.comet],
  ['comet','today','오늘의 혜성 보기',D.realSky],
  ['europa','default','유로파 전체 보기',D.europa],
  ['europa','fissures','균열 따라 보기',D.europa],
  ['europa','hypothesis','분출 가설 알아보기',D.europa],
  ['enceladus','default','엔셀라두스 보기',D.enceladus],
  ['enceladus','plume','남극 분출 관측',D.enceladus],
  ['enceladus','e-ring','E 고리 보기',D.enceladus],
  ['enceladus','interior','내부 바다 보기',D.enceladus],
];
const highlights = nativeHighlights.map(([bodyId, id, label, destination, aliases]) => {
  const names = bodyAliases.get(bodyId)!;
  return feature(destination ?? bodyDestinations[bodyId], [
    'highlight-' + bodyId + '-' + id, names[0] + ' · ' + label, [label, ...names, ...(aliases ?? [])],
  ]);
});

// The exploration body, instrument, activity and mission labels below are
// generated from their actual data exports. Adding a target to a catalog does
// not require duplicating its visible name in the guide's search index.
const observationBodies = [...BODIES, ARROKOTH_BODY];
const instrumentDestinations: Record<string, Destination> = {
  optical: D.optical, thermal: D.thermal, radar: D.radar, spectrometer: D.spectrum,
  magnetometer: D.magnetometer, particle: D.particle, gravity: D.gravity,
};
const instrumentAliases: Record<string, readonly string[]> = {
  optical: ['광학','카메라','optical camera','camera'],
  thermal: ['열화상','적외선','thermal camera','thermal imager'],
  radar: ['전파','레이더 고도계','radar','radar altimeter'],
  spectrometer: ['분광','분광 관측','spectrometer','spectroscopy'],
  magnetometer: ['자력계','자기장 센서','magnetometer'],
  particle: ['입자 센서','태양풍 입자 탐지','particle detector'],
  gravity: ['중력계','중력 측정','gravitational instrument','gravity'],
};
const instruments = INSTRUMENTS.map(instrument =>
  feature(instrumentDestinations[instrument.id], [
    'instrument-' + instrument.id, instrument.name, [...instrumentAliases[instrument.id], instrument.description],
  ]));

const pointDestinations: Record<string, Record<string, Destination>> = {
  sun: { visible: D.solar, euv: D.solar, wind: D.particle },
  mercury: { day: D.thermal, night: D.thermal },
  venus: { radar: D.radar, radar_reverse: D.radar },
  earth: { day: D.field, night: D.field, outside: D.particle, inside: D.particle, surface: D.optical, gravity: D.gravity, mag_equator: D.earth, mag_north: D.earth, mag_pressure: D.earth },
  moon: { crater: D.optical, rim_a: D.radar, rim_b: D.radar, day: D.optical, night: D.thermal, gravity: D.gravity },
  mars: { spectral: D.spectrum, gravity: D.gravity },
  jupiter: { great_red_spot: D.optical, magnetic: D.jupiter, radiation: D.particle },
  io: { hotspot: D.io, control: D.io },
  europa: { fissure: D.europa, hypothesis: D.europa, radar: D.radar, spectral: D.spectrum },
  saturn: { ring_overview: D.saturn, ring_particle: D.saturn },
  enceladus: { plume: D.enceladus, fissure: D.enceladus, control: D.thermal },
  uranus: { spectral: D.spectrum },
  neptune: { spectral: D.spectrum, ring_overview: D.neptune },
  titan: { watershed: D.titan },
  arrokoth: { arrokoth_end: D.arrokoth, arrokoth_side: D.arrokoth },
};

const points = observationBodies.flatMap(body => body.features.map(point => {
  const names = bodyAliases.get(body.id) ?? [body.name];
  const sourceTitles = point.sourceIds.map(id => SOURCES[id]?.title).filter((title): title is string => Boolean(title));
  return feature(pointDestinations[body.id]?.[point.id] ?? bodyDestinations[body.id] ?? D.select,
    ['point-' + body.id + '-' + point.id, body.name + ' · ' + point.name, [point.name, ...names, ...sourceTitles]]);
}));

const recommendedDestinations: Record<string, Destination> = {
  sun: D.particle, mercury: D.thermal, venus: D.radar, earth: D.earth, moon: D.moon,
  mars: D.sunset, jupiter: D.footprint, io: D.io, europa: D.europa, saturn: D.saturn,
  enceladus: D.enceladus, uranus: D.spectrum, arrokoth: D.arrokoth,
  neptune: D.neptune, titan: D.titan,
};
const activities = observationBodies.flatMap(body => {
  const recommended = recommendedActivity(body.id);
  return [ ...(recommended ? [recommended] : []), ...otherLessons(body.id) ].map(activity =>
    feature(activity.lesson==='venusProbe'? ['venus-probe','구름에서 땅까지'] : activity.id === 'mars-moons' ? D.marsMoons :
      activity.id === 'phobos-transit' ? D.phobosTransit :
      activity.id === 'deimos-same-sol' ? D.deimosSol :
      activity.id === 'deimos-lighting' ? D.deimosLight :
      activity.lesson === 'marsSeasons' ? D.mars : recommendedDestinations[body.id] ?? D.select,
      ['activity-' + activity.id, activity.label, [body.name, ...(bodyAliases.get(body.id) ?? []), '추천 활동', '관측 수업']]));
});

type RegisteredMission = typeof MISSION_COPY[number]['id'];
const missionDestinations: Record<RegisteredMission, Destination> = {
  'landing-fuel':D.probeCompare, 'landing-atmosphere':D.probeCompare,
  'landing-dock':D.probeCompare, 'landing-entry':D.probeCompare,
  'comet-measure-first':['missions','미션 32 · 혜성 길동무'],
  'surface-bump-compare':['missions','미션 27~31 · 천체별 표면 실험'],
  'surface-dust-compare':['missions','미션 27~31 · 천체별 표면 실험'],
  'surface-hop-compare':['missions','미션 27~31 · 천체별 표면 실험'],
  'surface-flight-compare':['missions','미션 27~31 · 천체별 표면 실험'],
  'surface-delay-compare':['missions','미션 27~31 · 천체별 표면 실험'],
  'venus-three-layers':['missions','미션 26 · 금성의 세 층'],
  'seasonal-constellations':D.mission7, 'eclipse-comparison':D.mission7, 'galilean-positions':D.mission7,
  'arrokoth-shape': D.mission4, rings: D.mission1, magnetosphere: D.mission1, io: D.mission1,
  ice: D.mission2, gravity: D.mission2, 'earth-inclination': D.mission2,
  'earth-pressure': D.mission3, 'titan-cycle': D.mission3, 'jupiter-io-footprint': D.mission3,
  'moon-phases': D.mission4, 'mars-seasons': D.mission4,
  'belt-crossing':D.mission5,'kirkwood-gap':D.mission5,'vesta-meteorite':D.mission5,
  'jupiter-trojans':D.mission5,'dimorphos-deflection':D.mission5,
  'laplace-resonance':D.mission6,'light-travel-time':D.mission6,'jupiter-cloud-day':D.mission6,
  'jupiter-oblate':D.mission6,'jupiter-ring-glow':D.mission6,
};
const missionAliases: Record<RegisteredMission, readonly string[]> = {
  'comet-measure-first':['혜성 길동무 미션','미션 32','먼저 근일점을 함께 지나기','천체의 움직임은 어떻게 관측하고 예측할까','모아 보기','규칙과 숫자'],
  'landing-fuel':['연료 비교 미션','같은 엔진 비교','미션 33'],
  'landing-atmosphere':['대기 제동 비교 미션','낙하산 비교','미션 34'],
  'landing-dock':['접안 비교 미션','낙하와 튐 비교','미션 35'],
  'landing-entry':['대기 진입 비교 미션','최대 감속 비교','미션 36'],
  'surface-bump-compare':['둔덕 비교','미션 27'],
  'surface-dust-compare':['흙 던지기 비교','미션 28'],
  'surface-hop-compare':['제자리 뛰기 비교','미션 29'],
  'surface-flight-compare':['날개 크기 비교','미션 30'],
  'surface-delay-compare':['통신 지연 비교','미션 31'],
  'venus-three-layers':['샛별호','금성 탐사선','베네라','베가 풍선','마젤란','VIRA','미션 26'],
  'seasonal-constellations':['별자리 미션','세 달 뒤 별자리','미션 23'],
  'eclipse-comparison':['일식 미션','두 삭 비교','미션 24'],
  'galilean-positions':['갈릴레이 위성 미션','위성 위치 비교','미션 25'],
  'arrokoth-shape': ['아로코스 미션','두 사진 비교','미션 10'], rings: ['토성 고리 미션','미션 1'],
  magnetosphere: ['자기권 미션','미션 2'], io: ['이오 열점 미션','미션 3'],
  ice: ['얼음 위성 미션','분출 근거 미션','미션 4'], gravity: ['낙하 미션','중력 미션','미션 5'],
  'earth-inclination': ['복각 미션','미션 6'], 'earth-pressure': ['압력 실험 미션','미션 7'],
  'titan-cycle': ['타이탄 미션','미션 8'], 'jupiter-io-footprint': ['목성 오로라 미션','이오 발자국 미션','미션 9'],
  'moon-phases': ['달 위상 미션','미션 11'], 'mars-seasons': ['화성 계절 미션','극관 미션','미션 12'],
  'belt-crossing':['소행성대 미션','우주선 지나가기 미션','미션 13'],
  'kirkwood-gap':['빈 줄 미션','커크우드 틈 미션','미션 14'],
  'vesta-meteorite':['운석 미션','베스타 미션','미션 15'],
  'jupiter-trojans':['트로이 미션','미션 16'],
  'dimorphos-deflection':['길 바꾸기 미션','DART 미션','미션 17'],
  'laplace-resonance':['세 위성 미션','박자 미션','미션 18'],
  'light-travel-time':['빛의 시간 미션','이오의 식 미션','미션 19'],
  'jupiter-cloud-day':['목성의 하루 미션','미션 20'],
  'jupiter-oblate':['납작한 목성 미션','편평도 미션','미션 21'],
  'jupiter-ring-glow':['목성 고리 미션','미션 22'],
};
const missions = MISSION_COPY.map(mission => feature(missionDestinations[mission.id], [
  'mission-' + mission.id, mission.title, [...missionAliases[mission.id], mission.prompt],
]));

export const RULEBOOK_SEARCH_FEATURES: readonly RulebookSearchFeature[] = [
  ...(skyFlags.active ? [
    feature(['earth-ascent','노을에서 우주까지 시작하기'],['earth-ascent-start','노을에서 우주까지',['일몰','해가 다시 뜨는 이유','400km','고도','지평선','로켓','지구 상승']]),
    ...TERMS.map(term=>feature(['earth-ascent',term.ko],['earth-ascent-'+term.id,term.ko,[term.en,...term.aliases]])),
  ] : []),
  ...(graphicsEnabled('lightLab') ? LABS.map(lab => feature(['light-lab', lab.title], [
    'light-lab-' + lab.id, lab.title, lab.aliases,
  ])) : []),
  ...(import.meta.env.VITE_NASA_REMASTER_ENABLED !== '0' ? [feature(['nasa-observation','실제 자료와 3D 지형 전시'], ['nasa-observation','실제 우주 관측 자료',['NASA','베스타','누미시아','레아실비아','스노맨','Block Island','아폴로 8호','바이킹','스타더스트','스피처','테라','스위프트','수자쿠','TDRS']])] : []),
  ...(import.meta.env.VITE_MARS_SURFACE_ENABLED !== '0' ? [
    feature(['mars-surface','화성에서 주행 시작하고 복귀하기'],['mars-surface-start','화성 표면 주행',['예제로','화성 주행','로버','퍼서비어런스','Perseverance','Jezero','주행 수업','예제로 탐사 시작','우주선으로 복귀']]),
    feature(['mars-surface','광학·암석·지하 탐사 장비'],['mars-surface-tools','표면 관측 장비',['지하 레이더','Mastcam-Z','SuperCam','RIMFAX','광학 관측','암석 분석','지하 탐사','20m 측선']]),
    feature(['mars-surface','화성 표면 기록과 근거 설명'],['mars-surface-journal','화성 표면 탐사 일지',['표면 주행 일지','근거 설명','자유 주행','화성 표면 기록']]),
  ] : []),
  feature(['surface-expeditions','표면 탐사 목록에서 출발하기'],['surface-list','표면 탐사 목록',['화성 실험장','고요의 바다 탐사','탐사선 내보내기','교실 탐사선','달 표면 주행','고도 지도']]),
  feature(['surface-expeditions','바퀴와 도약 다리, 회전익 바꾸기'],['surface-vehicles','탐사선 부품',['도약 다리','회전익','타이탄 비행','바퀴 탐사선','포보스 도약','평면 보기']]),
  feature(['surface-expeditions','착륙선과 대기 탐사정'],['surface-probe','대기 탐사정',['목성 강하','착륙선','시료 분석']]),
  feature(['surface-expeditions','교사용 안내 · 지구와 달 비교 실험'],['surface-teaching','지구와 달 비교 실험',['중력 끄기','흙 던지기','표면 비교 수업']]),
  ...controls, ...bodyFeatures, ...bodyShortcuts, ...highlights, ...instruments, ...points, ...activities, ...missions,
];
