import type { Body, Feature, InstrumentId, Settings, SourceCard, Vec3 } from './types';
import { earthMagneticSite } from './earthMagnetic';

const source = (id:string,title:string,provider:string,url:string,description:string,kind:SourceCard['kind']='public_observation',observedAt?:string):SourceCard => ({id,title,provider,url,description,kind,observedAt});

// These cards identify the published evidence or the reference behind the simulation.
// A proximity sample uses the model defined in instruments.ts, not downloaded live telemetry.
export const SOURCES:Record<string,SourceCard> = Object.fromEntries([
  source('nssdc-earth','지구 자료표','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html','햇빛 세기(1361.0 W/m²), 반사율(0.294), 흑체 온도(254.0 K), 평균 온도(288 K). 온도 비교 카드의 지구 줄에 쓴 값이다.','physical_calculation'),
  source('venus-nightside-glow','구름 너머로 찍힌 금성의 밤 쪽 표면','NASA / Parker Solar Probe WISPR','https://svs.gsfc.nasa.gov/14095','파커 태양 탐사선이 금성 곁을 지나며, 밤 쪽 표면이 뜨거워서 내는 희미한 빛을 구름 너머로 찍었다. 수업의 열 신호는 측정값이 아니라 모형값이다.','public_observation','2020-07-11 · 2021-02-20'),
  source('venus-superrotation','금성 구름 꼭대기의 빠른 바람','ESA / Venus Express','https://sci.esa.int/web/venus-express/-/54065-4-super-rotation-is-speeding-up','구름 꼭대기의 대기는 약 4일 만에 금성을 한 바퀴 돈다. 화면의 구름 무늬는 그림이고, 도는 빠르기만 이 비율을 따른다.'),
  source('nssdc-mercury','수성 자료표','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html','궤도 반지름과 이심률, 공전 주기, 자전 주기(1407.6시간), 하루의 길이(4222.6시간), 햇빛 세기, 반사율, 흑체 온도. 수업의 계산에 쓴 상수다. 모형은 자전 주기를 공전 주기의 2/3로 둔다.','physical_calculation'),
  source('mercury-hot-poles','수성의 뜨거운 경도','NASA','https://science.nasa.gov/photojournal/cruel-summer','수성의 경도 0°와 180°는 근일점에서 번갈아 해를 정면으로 받아, 경도 90°·270°보다 햇빛을 약 2.5배 받는다. 수업의 깃발 A가 이 자리에 해당한다.'),
  source('mercury-rotation','수성의 하루와 근일점의 해','NASA','https://science.nasa.gov/mercury/facts/','수성은 59일에 한 번 자전하고 88일에 한 번 공전하며, 해가 같은 자리로 돌아오기까지 176일이 걸린다. 낮은 430 °C, 밤은 −180 °C다. 수업의 깃발과 날짜별 값은 교육용 모형으로 계산했다.'),
  source('nssdc-venus','금성 자료표','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/venusfact.html','궤도 반지름, 공전·자전 주기, 반지름, 지구에서 본 겉보기 지름(9.7~66.1″), 평균 온도(737 K), 흑체 온도(226.6 K), 표면 압력(92 bar). 수업의 계산에 쓴 상수다.','physical_calculation'),
  source('arrokoth-nh','아로코스 · 실제 탐사 자료 · 색 강조 합성','NASA/Johns Hopkins University Applied Physics Laboratory/Southwest Research Institute/Roman Tkachenko','https://science.nasa.gov/resource/enhanced-color-composite-image-of-kuiper-belt-object-arrokoth-2014-mu69/','뉴허라이즌스 관측일 2019-01-01, 게시일 2019-05-17. 원본 색 강조 합성 자료. 게임 모형 사진과 구별하세요.','public_observation','2019-01-01'),
  source('saturn-rings','토성의 고리를 구성하는 입자','NASA / Cassini','https://science.nasa.gov/resource/translucent-rings/','분광 관측으로 고리의 주성분이 물얼음임을 확인했다. 화면의 입자 크기와 간격은 모형이다.'),
  source('earth-magnetosphere','태양풍과 지구 자기권','NASA','https://science.nasa.gov/heliophysics/focus-areas/magnetosphere-ionosphere/','태양풍에 의해 태양 쪽 자기권이 압축되고 반대쪽 꼬리가 길어진다는 설명 자료. 경계 위치와 세기는 시간에 따라 변한다.'),
  source('earth-magnetic-inclination','자기 적도와 자기극에서의 복각','NOAA NCEI','https://www.ncei.noaa.gov/products/geomagnetism-frequently-asked-questions','자기 적도에서 복각은 0°이며 북쪽 자기극에서는 바늘이 아래를 향한다. 화면의 수치는 중심 쌍극자 교육 모형이다.','education_model'),
  source('earth-magnetic-pressure','태양풍 압력에 따른 자기권 경계 비교','NASA IMAGE','https://science.nasa.gov/wp-content/uploads/2023/09/Exploring_Earth_s_Magnetic_Fields.pdf#page=21','교육 자료의 그림 4·5는 태양 쪽 경계 압축을 비교한다. 게임의 7·6 R_E와 고정 관측점은 반복 학습용 모형값이다.','education_model'),
  source('io-jiram','이오의 적외선 열점','NASA / Juno JIRAM','https://science.nasa.gov/photojournal/junos-jiram-captures-hots-spots-on-io/','이오 남극 영역의 적외선 관측. 앱의 열점과 주변 상대 신호는 교육용 예시다.','public_observation','2024-12-27'),
  source('io-tvashtar','트바슈타르 분출 물질의 낙하','NASA / JHUAPL / SwRI','https://science.nasa.gov/photojournal/a-plumefall-on-io/','뉴허라이즌스가 촬영한 트바슈타르의 약 330 km 높이 분출. 게임의 우산형 분출은 이 관측을 참고한 교육용 재현이다.','public_observation','2007-02-28'),
  source('io-chors-patera','코르스 파테라 용암호의 적외선 신호','NASA / JPL-Caltech / SwRI / ASI / INAF / JIRAM / MSSS','https://science.nasa.gov/photojournal/juno-captures-lava-lake-chors-patera-on-io/','용암호의 가장자리에 노출된 용암에서 강한 적외선 신호가 관측되었다. 트바슈타르와 다른 장소의 관측이며 게임의 열신호는 상대값 예시다.','public_observation','2023-10-15'),
  source('io-tidal-facts','이오의 조석 변형과 내부 가열','NASA','https://science.nasa.gov/jupiter/jupiter-moons/io/facts/','목성의 조석력과 유로파·가니메데의 주기적인 중력 작용에 의해 이오가 반복 변형되고 내부에서 열이 생긴다.','education_model'),
  source('io-orbit-elements','이오의 평균 궤도요소','NASA / JPL SSD','https://ssd.jpl.nasa.gov/sats/elem/','이오 궤도의 긴반지름과 이심률의 평균 모형값. 화면에서는 궤도와 표면 변형을 각각 확대 표시한다.','physical_calculation'),
  source('enceladus-cassini','엔셀라두스 남극의 관측된 분출','NASA / Cassini','https://science.nasa.gov/mission/cassini/science/enceladus/','카시니가 남극 균열의 따뜻한 지형과 얼음·수증기 분출을 여러 차례 관측했다.','public_observation','2005–2017'),
  source('europa-vapor','유로파 주변 수증기 검출','NASA / Keck','https://science.nasa.gov/missions/europa-clipper/nasa-scientists-confirm-water-vapor-on-europa/','수증기가 검출되었다. 특정 균열의 분출 위치와 반복 빈도를 확정하는 관측 결과로 해석할 수 없다.','public_observation','2016–2017'),
  source('europa-plumes','유로파 분출 가능성을 조사하는 이유','NASA','https://www.nasa.gov/missions/are-water-plumes-spraying-from-europa-nasas-europa-clipper-is-on-the-case/','분출 증거와 아직 남은 불확실성. 게임 속 분출 장면은 선택적인 가설 재현이다.'),
  source('europa-reason','얼음층 레이더 REASON','NASA / Europa Clipper','https://science.nasa.gov/mission/europa-clipper/spacecraft-instruments-reason/','전파의 반사와 지연으로 얼음층 구조를 조사하기 위한 장비 소개. 모형의 층 두께는 측정값이 아니다.'),
  source('europa-mise','유로파의 적외선 분광 장비 MISE','NASA / Europa Clipper','https://science.nasa.gov/mission/europa-clipper/spacecraft-instruments-mise/','반사된 적외선으로 표면 물질을 조사하는 장비 소개. 곡선은 교육용 예시다.'),
  source('jpl-parameters','행성의 물리 상수와 반지름','NASA / JPL SSD','https://ssd.jpl.nasa.gov/planets/phys_par.html','중력 계산에 사용하는 몸체의 평균 반지름과 물리량 자료.','physical_calculation'),
  source('jpl-satellites','위성의 중력상수와 평균 반지름','NASA / JPL SSD','https://ssd.jpl.nasa.gov/sats/phys_par/','달 등 위성의 GM과 평균 반지름 자료.','physical_calculation'),
  source('jpl-gm','행성의 중력상수 GM','NASA / JPL SSD','https://ssd.jpl.nasa.gov/astro_par.html','GM을 SI 단위로 환산하여 중력가속도 계산에 사용한다.','physical_calculation'),
  source('nasa-fall','진공에서의 자유낙하','NASA / Glenn','https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/motion-of-free-falling-object/','초기속도가 0인 짧은 진공 낙하의 교육 실험 조건.','physical_calculation'),
  source('venus-day-facts','금성의 역방향 자전','NASA','https://science.nasa.gov/venus/venus-facts/','금성에서는 해가 서쪽에서 떠 동쪽으로 진다.','education_model'),
  source('venus-day-nssdc','금성 물리 자료','NASA NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/venusfact.html','별 기준 역방향 자전 약 243일, 공전 약 224.7일, 태양일 116.75일.','physical_calculation'),
  source('venus-day-clouds','금성 상층 구름 초회전','ESA Venus Express','https://sci.esa.int/web/venus-express/-/54065-4-super-rotation-is-speeding-up','상층 구름 꼭대기는 약 4일에 한 번 돈다.','public_observation'),
  source('venus-facts','금성의 자전·공전과 모양 변화','NASA','https://science.nasa.gov/venus/venus-facts/','금성은 243일에 한 번 다른 행성과 반대 방향으로 자전하고 225일에 한 번 공전한다. 해가 서쪽에서 떠서 동쪽으로 진다. 지구에서 보면 달처럼 모양이 바뀌고 한 주기는 584일이다. 수업의 날짜별 값은 교육용 모형으로 계산했다.'),
  source('mercury-temperature-facts','수성의 대표 평균 온도와 열 복사','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html','대표 평균 표면 온도 440 K와 거리·반사율 자료. 낮과 밤의 큰 온도차에 주의한다.','public_observation'),
  source('earth-temperature-facts','지구의 온도와 반사율','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html','유효 복사 온도 254 K, 대표 표면 평균 288 K. 금성·수성의 평균과 비교하기 위한 자료.','public_observation'),
  source('venus-magellan','금성 표면과 레이더 조사','NASA / Magellan','https://science.nasa.gov/resource/hemispheric-view-of-venus/','금성 표면 지도 제작에 레이더가 쓰였다. 게임 단면은 실제 지도에서 얻은 고도가 아니다.','public_observation','1990–1994'),
  source('sdo-channels','태양 관측 채널','NASA / SDO','https://sdo.gsfc.nasa.gov/data/','가시광과 극자외선은 서로 다른 파장·관측 기기를 사용한다. 화면은 비교 원리를 설명하는 모형이다.'),
  source('ice-giants','천왕성·해왕성 대기와 메탄','NASA','https://science.nasa.gov/solar-system/why-uranus-and-neptune-are-different-colors/','대기의 메탄과 에어로졸이 반사 스펙트럼과 색에 영향을 준다.'),
  source('usgs-spectra','광물과 얼음의 실험실 분광 참조','USGS','https://www.usgs.gov/labs/spectroscopy-lab/science/spectral-library','실험실 스펙트럼 라이브러리. 게임 그래프는 보정 관측 데이터와 독립적인 합성 곡선이다.'),
  source('jupiter-field','목성 자기장과 방사선 환경','NASA','https://science.nasa.gov/jupiter/jupiter-facts/','강한 자기장과 포획된 에너지 높은 하전 입자가 존재한다. 모형 지수는 실제 방사선량이 아니다.'),
  source('hubble-io-footprint-1998','목성 북극의 오로라와 이오 발자국','NASA/ESA, John Clarke (University of Michigan) · Hubble STIS','https://science.nasa.gov/asset/hubble/aurora-crowns-jupiters-north-pole/','1998년 11월 26일 자외선 촬영, 2000년 12월 14일 공개. 사진에서 이오의 발자국은 왼쪽 가장자리, 가니메데는 중앙 부근, 유로파는 그 오른쪽 아래에서 확인된다. 자외선 관측을 색으로 표현한 사진이다. 목성의 고정 지도 A/B는 이 사진과 별개의 교육용 재현이다.','public_observation','1998-11-26'),
  source('juno-mag-instrument','주노 자력계 MAG의 관측 항목','NASA / JPL-Caltech / Juno','https://www.jpl.nasa.gov/news/press_kits/juno/science/','자력계는 탐사선이 있는 지점의 자기장 세기와 방향을 측정한다. 수업의 약 10° 기울기와 상대 세기는 이상화한 근접 자기장 모형이다.','education_model'),
  source('juno-uvs-lead-angle','위성 오로라 발자국과 전달 시간 연구','Hue et al. (2023) · Juno UVS','https://doi.org/10.1029/2023JA031363','주노 자외선 분광기 관측을 활용하여 이오·유로파·가니메데의 오로라 발자국 위치와 자기장 교란 전달의 선행각을 분석했다. 수업의 연결선과 교점에는 선행각을 따로 더하지 않는다.','public_observation','2023년 연구 발표'),
  source('jupiter-storm','목성 대적점과 구름띠','NASA','https://science.nasa.gov/jupiter/jupiter-facts/','대적점은 목성 대기의 거대한 폭풍이다.'),
  source('moon-facts','달 표면과 충돌구','NASA','https://science.nasa.gov/moon/','달의 충돌 지형을 설명하는 자료. 근접 에셋은 가상의 크레이터 단면이다.'),
  source('venus-phases-facts','금성의 위상과 갈릴레이의 관측','NASA','https://science.nasa.gov/venus/venus-facts/','금성은 지구에서 초승달처럼 가늘거나 둥글게 보입니다. 관측 수치는 원 궤도 모형과 구별합니다.'),
  source('venus-orbit-facts','금성의 물리량과 실제 겉보기 지름','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/venusfact.html','금성의 평균 궤도 반지름과 공전 주기, 실제 겉보기 지름 9.7–66.1초각.','physical_calculation'),
  source('mercury-day-facts','수성의 태양일과 공전 주기','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html','공전은 약 88일, 자전 약 59일, 태양일 약 176일이며 이심률은 약 0.2056입니다.','physical_calculation'),
  source('mercury-resonance','수성의 3:2 자전과 공전 공명','Ohio State University','https://www.astronomy.ohio-state.edu/pogge.1/Ast161/Unit6/mercury.html','수성은 두 공전 동안 세 번 자전합니다. 근일점 부근에서 태양이 잠시 역행할 수 있습니다.'),
  source('mercury-facts','수성의 낮과 밤','NASA','https://science.nasa.gov/mercury/','수성은 낮과 밤의 온도 차가 크다. 교육용 열화상은 상대 신호만 표시한다.'),
  source('neptune-facts','해왕성의 고리','NASA','https://science.nasa.gov/neptune/','해왕성의 희미한 고리와 고리 아크를 설명하는 자료.'),
  source('mars-sunset-curiosity','큐리오시티가 촬영한 게일 분화구 일몰','NASA / JPL-Caltech / MSSS','https://science.nasa.gov/resource/sunset-sequence-in-mars-gale-crater/','실제 관측 사진 · 해 가까운 하늘의 푸른빛과 일몰 연속 장면.','public_observation','2015-04-15'),
  source('mars-sunset-perseverance','퍼서비어런스가 관측한 옅은 일몰','NASA / JPL-Caltech / ASU','https://science.nasa.gov/resource/mastcam-zs-first-martian-sunset/','실제 관측 사진 · 대기 먼지가 적어 평소보다 색이 옅었던 사례.','public_observation','2021-11-09'),
  source('mars-sunset-comparison','지구와 화성의 일몰 사진 비교','NASA APOD','https://science.nasa.gov/image-article/apod-2025-june-15-two-worlds-one-sun/','실제 일몰 사진을 같은 각도 범위로 비교한다.'),
  source('sunset-scattering','대기와 하늘색의 원리','NASA Space Place','https://spaceplace.nasa.gov/blue-sky/en/','지구의 대기 분자와 화성의 미세 먼지에 의한 산란의 차이를 설명한다.','education_model'),
  source('mars-facts','화성의 표면색','NASA','https://science.nasa.gov/mars/','산화철이 많은 먼지는 화성의 붉은색에 기여한다. RGB 색만으로 특정 광물의 종류를 분광 측정할 수 없다.'),
  source('titan-environment','타이탄의 대기와 탄화수소 순환','NASA','https://science.nasa.gov/saturn/moons/titan/facts/','표면의 대표 온도는 약 −179 °C이며 물얼음이 단단한 지형을 이룬다. 액체 메테인과 에테인이 지표를 깎고 호수를 채운다.','education_model'),
  source('titan-huygens-drainage','하위헌스 강하 영상의 배수 흔적','NASA / ESA / Huygens DISR','https://science.nasa.gov/resource/huygens-titan-mosaic-1/','2005년 하위헌스 강하 영상에서 밝은 고지의 여러 선형 지형을 배수로로 해석했다. 게임의 유역은 이 관측을 참고해 만든 합성 지형이다.','public_observation','2005-01-14'),
  source('titan-huygens-pebbles','하위헌스 착륙 지점의 둥근 자갈','ESA / Huygens DISR','https://www.esa.int/Science_Exploration/Space_Science/Cassini-Huygens/Seeing_touching_and_smelling_the_extraordinarily_Earth-like_world_of_Titan','마른 하상에서 촬영한 둥근 자갈의 색과 분광 특성은 불순물이 섞인 물얼음과 부합한다. 강하 지점은 극지방의 호수와 다른 지역이다.','public_observation','2005-01-14'),
  source('titan-river-radar','북극의 강 계곡과 리게이아 바다','NASA / Cassini RADAR','https://science.nasa.gov/resource/titans-nile-like-river-valley/','북극의 길게 이어진 강 계곡이 리게이아 바다로 연결되는 모습과 매끄러운 액체 표면으로 해석되는 어두운 레이더 신호를 관측했다.','public_observation','2012-09-26'),
  source('titan-cassini-radar','카시니의 레이더 관측 원리','NASA / Cassini RADAR','https://science.nasa.gov/mission/cassini/spacecraft/cassini-orbiter/radio-detection-and-ranging/','카시니는 전파로 짙은 연무 아래의 표면을 관측했다. 거친 표면과 매끄러운 표면의 되돌아오는 신호가 다를 수 있다. 밝기만으로 조성을 판정하지 않는다.','education_model'),
  source('titan-rain-wetting','폭풍 뒤 타이탄의 지표 젖음','NASA / JPL / Cassini','https://www.jpl.nasa.gov/images/pia12818-titanic-deluge/','적도 벨렛 지역에 폭풍이 지나간 뒤 나타난 지표 밝기의 변화를 메테인 비에 젖은 흔적으로 해석했다. 게임에서 재생되는 강수 기간과 빈도는 수업용이다.','public_observation','2010-09–2010-10'),
  source('titan-ontario-vims','온타리오 호수에서 검출한 에테인','NASA / Cassini VIMS','https://science.nasa.gov/missions/cassini/cassini-significant-events-072908-080508/','카시니의 가시광·적외선 분광기(VIMS)가 타이탄 남극 주변 온타리오 호수에서 에테인을 검출했다. 이 호수의 액체에는 메테인 등의 물질도 섞여 있다. 게임에서 관측한 합성 유역의 성분을 직접 측정한 자료는 아니다.','public_observation','2008년 검출 결과 보고'),
  source('earth-water-cycle','지구의 물 순환','NASA Earth Observatory','https://science.nasa.gov/earth/earth-observatory/the-water-cycle/','지구의 물은 증발, 응결과 구름 형성, 강수, 지표 유출 등을 거쳐 순환한다.','education_model'),
  source('nasa-solar-rotation','위도에 따라 다른 태양 자전','NASA','https://www.nasa.gov/image-article/solar-rotation-varies-by-latitude/','적도가 더 빠르게 돌며 흑점 움직임을 추적해 이 차이를 알아냈다. 가상 표식은 교육용이다.','education_model'),
  source('hathaway-rightmire-rotation','태양 자기 요소의 이동 1996~2010','Hathaway & Rightmire','https://arxiv.org/pdf/1010.1242','관측 평균 맞춤식 ω = 14.437 − 1.48 sin²φ − 2.99 sin⁴φ (도/일), 관측 범위 위도 약 75°까지.','public_observation','1996–2010'),
  source('solar-wind','태양풍과 하전 입자의 흐름','NASA','https://science.nasa.gov/heliophysics/focus-areas/magnetosphere-ionosphere/','태양에서 방출된 플라스마의 흐름. 앱의 상대 밀도와 상대 에너지 지수는 학습 모형이다.'),
].map(card=>[card.id,card]));

export const IO_VOLCANO_SOURCE_IDS=['io-jiram','io-tvashtar','io-chors-patera'] as const;
export const TITAN_OPTICAL_SOURCE_IDS=['titan-huygens-drainage','titan-river-radar'] as const;
export const TITAN_RADAR_SOURCE_IDS=['titan-river-radar','titan-cassini-radar','titan-ontario-vims'] as const;

export const INSTRUMENTS:readonly {id:InstrumentId;name:string;asset:string;description:string}[] = [
  {id:'optical',name:'광학 카메라',asset:'optical_camera',description:'렌즈로 표적을 조준하고 가상 관측 사진을 남겨요.'},
  {id:'thermal',name:'열화상 카메라',asset:'thermal_imager',description:'같은 상대 열 신호 범례에서 따뜻한 지점과 주변을 비교해요.'},
  {id:'radar',name:'레이더',asset:'radar_altimeter',description:'전파 반사가 이루어지는 위치와 교육용 지형 단면을 살펴봐요.'},
  {id:'spectrometer',name:'분광기',asset:'spectrometer',description:'파장별 신호의 차이로 가능한 물질 후보를 찾고 비교해요.'},
  {id:'magnetometer',name:'자기장 탐지기',asset:'magnetometer',description:'우주선 위치의 자기장 방향과 전역 자기권 구조를 비교해요.'},
  {id:'particle',name:'입자 탐지기',asset:'particle_detector',description:'태양풍 유입과 포획된 입자 성분의 교육용 지수를 비교해요.'},
  {id:'gravity',name:'중력 관측기',asset:'gravity_explorer',description:'같은 물리 고도에서 놓은 물체의 낙하 시간을 비교해요.'},
];

export const DEFAULT_SETTINGS:Settings = {zoom:1,exposure:0,focus:'auto',hypothesis:false,globalField:false,height:2};

function direction(v:Vec3):Vec3 {
  const d=Math.hypot(...v);
  return d>0?[v[0]/d,v[1]/d,v[2]/d]:[1,0,0];
}
const f=(id:string,name:string,v:Vec3,tags:readonly string[],sourceIds:readonly string[],asset?:string):Feature=>({id,name,direction:direction(v),tags,sourceIds,asset});

// Orbit and radius values are scene-scale U, not physical distances. Periods represent
// presentation seconds, chosen for readable orbital motion and parent-child spacing.
export const BODIES:readonly Body[] = [
  {id:'sun',name:'태양',radius:1.5,orbit:0,period:40,color:0xffa82f,texture:'sun.webp',instruments:['optical','thermal','particle'],features:[
    f('visible','가시광 원반',[1,.1,.8],['solar_channel','visible'],['sdo-channels'],'solar_channel_comparison'),
    f('euv','극자외선 예시',[1,.1,.8],['solar_channel','euv'],['sdo-channels'],'solar_channel_comparison'),
    f('rotation','태양 자전 비교',[0,0,1],['rotation'],['nasa-solar-rotation','hathaway-rightmire-rotation']),
    f('wind','태양풍 표본',[0,.2,1],['particle','wind'],['solar-wind'],'solar_wind_flow'),
  ]},
  {id:'mercury',name:'수성',radius:.063,orbit:3,period:24,color:0xada7a0,texture:'mercury.webp',instruments:['optical','thermal'],features:[
    f('day','태양을 향한 면',[1,0,0],['day'],['mercury-facts','mercury-temperature-facts']),
    f('night','태양 반대 면',[-1,0,0],['night'],['mercury-facts','mercury-temperature-facts']),
    f('solar-day','수성의 하루',[0,0,1],['solar_day'],['mercury-day-facts','mercury-resonance']),
  ]},
  {id:'venus',name:'금성',radius:.118,orbit:4,period:41,color:0xe0cda3,texture:'venus_atmo.webp',instruments:['optical','radar','thermal'],features:[
    f('radar','구름 아래 산악 단면 A → B',[.8,.2,.6],['radar'],['venus-magellan'],'venus_radar_terrain'),
    f('radar_reverse','산악 단면 B → A',[.8,.2,.6],['radar','reverse'],['venus-magellan'],'venus_radar_terrain'),
    f('phases','지구에서 본 금성',[0,0,1],['phases'],['venus-phases-facts','venus-orbit-facts']),
    f('venus_day','금성의 하루',[0,0,1],['optical'],['venus-day-facts','venus-day-nssdc','venus-day-clouds']),
    f('day','태양을 향한 면',[1,0,0],['day'],['venus-facts','nssdc-venus']),
    f('night','태양 반대 면',[-1,0,0],['night'],['venus-facts','venus-nightside-glow','nssdc-venus']),
  ]},
  {id:'earth',name:'지구',radius:.125,orbit:5.25,period:64,color:0x3978b7,texture:'earth_day.webp',instruments:['optical','magnetometer','particle','gravity'],gm:3.98600436e14,physicalRadius:6371000,features:[
    f('day','자기권 낮 쪽',[1,0,0],['day','magnetosphere'],['earth-magnetosphere'],'earth_magnetosphere'),
    f('night','자기권 밤 쪽',[-1,0,0],['night','magnetosphere'],['earth-magnetosphere'],'earth_magnetosphere'),
    f('outside','자기권 바깥',[1,.15,0],['particle','outside'],['earth-magnetosphere','solar-wind'],'solar_wind_flow'),
    f('inside','자기권 안',[1,.4,0],['particle','inside'],['earth-magnetosphere'],'earth_magnetosphere'),
    f('surface','지구 표면',[.7,.1,.7],['surface'],['earth-magnetosphere']),
    f('gravity','지구 낙하 실험',[0,0,1],['gravity'],['jpl-parameters','jpl-gm','nasa-fall'],'gravity_drop_rig'),
    f('mag_equator','자기 적도',earthMagneticSite('mag_equator')!,['magnetosphere','earth_magnetic','inclination'],['earth-magnetic-inclination']),
    f('mag_north','북반구 고위도',earthMagneticSite('mag_north')!,['magnetosphere','earth_magnetic','inclination'],['earth-magnetic-inclination']),
    f('mag_pressure','태양 쪽 고정 경계',[1,0,0],['magnetosphere','earth_magnetic','pressure'],['earth-magnetosphere','earth-magnetic-pressure']),
  ]},
  {id:'moon',name:'달',radius:.034,orbit:.43,period:11,parentId:'earth',color:0xaba7a1,texture:'moon.webp',instruments:['optical','thermal','radar','gravity'],gm:4.9028e12,physicalRadius:1737400,features:[
    f('crater','충돌구 중심',[.2,.3,.9],['crater','radar'],['moon-facts'],'lunar_crater'),
    f('rim_a','충돌구 가장자리 A',[-.2,.34,.93],['crater','radar'],['moon-facts'],'lunar_crater'),
    f('rim_b','충돌구 가장자리 B',[.6,.1,.8],['crater','radar'],['moon-facts'],'lunar_crater'),
    f('day','낮 쪽 표면',[1,0,0],['day'],['moon-facts']),
    f('night','밤 쪽 표면',[-1,0,0],['night'],['moon-facts']),
    f('gravity','달 낙하 실험',[0,0,1],['gravity'],['jpl-satellites','nasa-fall'],'gravity_drop_rig'),
  ]},
  {id:'mars',name:'화성',radius:.07,orbit:6.8,period:89,color:0xb86d47,texture:'mars.webp',instruments:['optical','spectrometer','gravity'],gm:4.28283736e13,physicalRadius:3389500,features:[
    f('spectral','산화철 관련 표면 예시',[.6,.1,.8],['spectral'],['mars-facts','usgs-spectra']),
    f('gravity','화성 낙하 실험',[0,0,1],['gravity'],['jpl-parameters','jpl-gm','nasa-fall'],'gravity_drop_rig'),
  ]},
  {id:'jupiter',name:'목성',radius:.72,orbit:9.5,period:152,color:0xd3ab86,texture:'jupiter.webp',model:'jupiter_optical_globe',gaseous:true,instruments:['optical','magnetometer','particle'],features:[
    f('great_red_spot','대적점',[.68,-.37,.63],['storm'],['jupiter-storm'],'jupiter_optical_globe'),
    f('magnetic','목성 자기권',[.8,.4,0],['magnetosphere'],['jupiter-field'],'jupiter_magnetic_environment'),
    f('radiation','포획 입자 영역',[.6,.1,.8],['particle','radiation'],['jupiter-field'],'jupiter_magnetic_environment'),
  ]},
  {id:'io',name:'이오',radius:.036,orbit:1.12,period:14,parentId:'jupiter',color:0xe9c252,model:'io_globe',instruments:['optical','thermal'],features:[
    f('hotspot','화산 열점',[.55,-.36,.75],['hotspot'],['io-jiram'],'io_hotspot_terrain'),
    f('control','주변 대조 지형',[-.54,-.1,.83],['control'],['io-jiram'],'io_hotspot_terrain'),
  ]},
  {id:'europa',name:'유로파',radius:.030,orbit:1.52,period:21,parentId:'jupiter',color:0xe7e4db,model:'europa_globe',instruments:['optical','radar','spectrometer'],features:[
    f('fissure','얼음 균열',[.32,.65,.62],['fissure'],['europa-vapor','europa-plumes'],'europa_ice_cutaway'),
    f('hypothesis','가능한 분출 시나리오',[.32,.65,.62],['hypothesis','fissure'],['europa-vapor','europa-plumes'],'europa_ice_cutaway'),
    f('radar','가정한 얼음층 단면',[.08,.4,.91],['radar','hypothesis'],['europa-reason'],'europa_ice_cutaway'),
    f('spectral','물얼음 스펙트럼 예시',[-.54,.3,.79],['spectral'],['europa-mise','usgs-spectra']),
  ]},
  {id:'saturn',name:'토성',radius:.625,orbit:13,period:195,color:0xd9c594,texture:'saturn.webp',gaseous:true,instruments:['optical'],features:[
    f('ring_overview','고리 전체',[.60,.5,.8],['ring_overview'],['saturn-rings'],'saturn_ring_scene'),
    f('ring_particle','고리 입자 근접',[.92,.28,.28],['ring_particle'],['saturn-rings'],'water_ice_chunk'),
  ]},
  {id:'enceladus',name:'엔셀라두스',radius:.023,orbit:1.8,period:16,parentId:'saturn',color:0xbfe1f0,model:'enceladus_globe',instruments:['optical','thermal'],features:[
    f('plume','남극 분출',[.06,-1,.03],['plume','fissure'],['enceladus-cassini'],'enceladus_south_pole'),
    f('fissure','남극의 따뜻한 균열',[.25,-.96,.12],['fissure','hotspot'],['enceladus-cassini'],'enceladus_south_pole'),
    f('control','차가운 주변 얼음',[-.55,-.45,.70],['control'],['enceladus-cassini'],'enceladus_south_pole'),
  ]},
  {id:'uranus',name:'천왕성',radius:.36,orbit:17,period:236,color:0x87cbd9,texture:'uranus.webp',gaseous:true,instruments:['optical','spectrometer'],features:[
    f('spectral','메탄 대기 스펙트럼',[.6,.18,.8],['spectral'],['ice-giants']),
  ]},
  {id:'neptune',name:'해왕성',radius:.35,orbit:21,period:270,color:0x4d77c8,texture:'neptune.webp',gaseous:true,instruments:['optical','spectrometer'],features:[
    f('spectral','메탄 대기 스펙트럼',[.6,.18,.8],['spectral'],['ice-giants']),
    f('ring_overview','희미한 고리',[.6,.35,.8],['ring_overview'],['neptune-facts'],'neptune_ring_scene'),
  ]},
  // Append to retain the index-based orbital phases of the original thirteen bodies.
  {id:'titan',name:'타이탄',radius:.050,orbit:2.45,period:32,parentId:'saturn',color:0xd38f53,texture:'titan_haze.webp',instruments:['optical'],features:[
    f('watershed','연무 아래 강과 호수',[.48,.28,.83],['watershed'],['titan-environment',...TITAN_OPTICAL_SOURCE_IDS]),
  ]},
];

// Arrokoth is a dedicated local observation scene, not an extra native orbit body.
export const ARROKOTH_BODY:Body={id:'arrokoth',name:'아로코스',radius:.5,orbit:44.6,period:0,color:0x956555,instruments:['optical'],features:[
  f('arrokoth_end','끝에서 촬영',[1,0,0],['arrokoth_end'],['arrokoth-nh']),
  f('arrokoth_side','옆에서 촬영',[0,0,1],['arrokoth_side'],['arrokoth-nh']),
]};
export const BODY_BY_ID:Record<string,Body> = Object.fromEntries(BODIES.map(body=>[body.id,body]));
// Shared journal metadata also resolves a dedicated local scene.
export const OBSERVATION_BODY_BY_ID:Record<string,Body>={...BODY_BY_ID,arrokoth:ARROKOTH_BODY};

export function getFeature(bodyId:string,featureId:string|null|undefined):Feature|undefined {
  return OBSERVATION_BODY_BY_ID[bodyId]?.features.find(feature=>feature.id===featureId);
}
