import regions from '../surface/cards/regional.json' with { type: 'json' };
import { JOVIAN_SOURCE_ROWS } from './jupiter-system-texts';
import type { Body, Feature, InstrumentId, Settings, SourceCard, Vec3 } from './types';
import { earthMagneticSite } from './earthMagnetic';
import { MARS_SEASONS_TEXT } from './mars-seasons-texts';
import { SKY_SOURCE_DATE } from '../real-orbits/source-date';

const source = (id:string,title:string,provider:string,url:string,description:string,kind:SourceCard['kind']='public_observation',observedAt?:string):SourceCard => ({id,title,provider,url,description,kind,observedAt});

// These cards identify the published evidence or the reference behind the simulation.
// A proximity sample uses the model defined in instruments.ts, not downloaded live telemetry.
export const SOURCES:Record<string,SourceCard> = Object.fromEntries([
  ...Object.values(regions).map(r=>source(r.sourceId,r.name+' · 지역 고도 모형',r.credit,r.url,
    r.product+' · 가정한 탐사지 주변의 큰 굴곡에 사용합니다. 작은 돌과 잔굴곡은 교육용 모형입니다.')),
  source('surface-apollo11-lroc','고요의 바다 · 2 m 고도 모형','NASA / GSFC / Arizona State University','https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO11','LROC NAC 아폴로 11호 착륙지 주변 240 × 200 m의 고도. 작은 돌과 흙은 학습용 모형이다.'),
  source('surface-jezero-hirise','화성 실험장 · 예제로 1 m 고도 모형','USGS / NASA / JPL','https://astrogeology.usgs.gov/search/map/mars_2020_terrain_relative_navigation_hirise_dtm_mosaic','Mars 2020 TRN HiRISE C에서 추출한 착륙지 주변 240 × 200 m의 고도. 교실 지도와 시험 둔덕은 별도의 학습용 모형이다.'),
  source('st-constellations','별자리의 공식 경계','IAU','https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx','별자리의 영역은 공식 경계로 정한다. 별을 잇는 선은 수업용 모형이다.','education_model'),
  source('st-calculator','지구에서 본 하늘과 위성의 위치 계산','Astronomy Engine 2.1.19 · Don Cross','https://github.com/cosinekitty/astronomy','해와 달의 방향 및 목성 위성의 위치를 계산하는 천문 모형. 정밀 예보에는 천문 기관의 발표를 확인하세요.','physical_calculation'),
  source('habitable-zone-nasa','골디락스 영역(생명 가능 지대)의 뜻','NASA Exoplanets','https://science.nasa.gov/exoplanets/habitable-zone','별에서 적당한 거리에 있는 암석 행성의 표면에 물이 액체로 존재할 가능성을 설명한다. 이 영역에 있다고 생명이 있다는 뜻은 아니다.','education_model'),
  source('habitable-zone-climate','생명 가능 지대 경계의 기후 모형','Kopparapu 외 (2013)','https://ar5iv.labs.arxiv.org/html/1301.6674','금성·화성의 과거 물 환경에 근거한 넉넉한 경계 0.75~1.77 AU와 보수적 경계에 관한 연구. 앱은 비교 학습에 0.95~1.67 AU의 대표 경계를 쓴다.','education_model','2013년 연구 발표'),
  source('habitable-zone-mass','행성 질량에 따라 달라지는 생명 가능 지대','Kopparapu 외 (2014)','https://arxiv.org/pdf/1404.5292','같은 별이라도 행성의 질량과 대기 조건이 달라지면 액체 물을 유지할 수 있는 거리가 달라진다.','education_model','2014년 연구 발표'),
  source('habitable-zone-comparison','여러 연구의 생명 가능 지대 경계 비교','PubMed Central · 비교표 5','https://pmc.ncbi.nlm.nih.gov/articles/PMC5008114/table/T5/','연구마다 경계와 사용하는 기후 모형이 다르다. 장면의 흐린 안쪽 가장자리(0.93~0.99 AU)는 이런 차이를 보여 준다.','education_model'),
  source('habitable-zone-outer','고전적인 바깥 경계','Ramírez (2020)','https://web3.arxiv.org/pdf/2004.00229','고전적인 지구형 대기 모형의 태양계 생명 가능 지대 바깥 경계 약 1.67 AU를 설명한다. 앱의 진한 띠 바깥 대표값이다.','education_model','2020년'),
  source('habitable-zone-recent','새 기후 모형과 경계 값','arXiv:2611.09475','https://arxiv.org/pdf/2611.09475','설계서의 2026년 11월 모형 비교값 0.966·0.970·1.611 AU를 참고한다. 흐린 경계는 추정의 차이를 표현한다.','education_model','2026-11'),
  source('habitable-zone-planet-facts','행성 자료표 · 거리와 금성의 온도','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/index.html','행성의 태양에 가장 가까운 거리와 가장 먼 거리, 평균 거리, 금성의 약 464도 표면 온도를 비교한다. 햇빛 계기는 태양까지의 거리의 제곱에 반비례하는 상대값을 계산한다.','public_observation'),
  source('habitable-zone-ocean-worlds','태양계의 바다 세계','NASA','https://science.nasa.gov/resource/ocean-worlds-infographic/','유로파와 가니메데 등 얼음 아래 바다의 증거와 엔셀라두스의 얼음 아래 바다. 골디락스 영역의 바깥에서도 물이 액체로 존재할 수 있다.','public_observation'),
  source('habitable-zone-callisto','칼리스토 · 얼음 아래 바다의 증거','NASA','https://science.nasa.gov/jupiter/moons/callisto/facts','칼리스토의 내부 구조와 지하 바다의 가능성을 다룬 관측 근거. 표면에 액체 물이 있다는 뜻은 아니다.','public_observation'),
  source('habitable-zone-lunar-ice','달의 극지에서 확인한 물얼음','NASA / JPL','https://www.jpl.nasa.gov/news/ice-confirmed-at-the-moons-poles','달은 골디락스 영역 안에서 공기가 거의 없어 표면에 물이 액체로 오래 머물기 어렵지만, 극지의 영구 그림자에는 물얼음이 존재한다.','public_observation'),
  source('real-sky-sbdb','JPL 소천체 목록 · 혜성의 이름과 궤도','NASA / JPL','https://ssd.jpl.nasa.gov/tools/sbdb_query.html','소천체 목록에서 혜성의 이름과 종류, 궤도 값, 마지막 관측일을 확인한다. 표시한 날짜는 자료를 받은 날이다.','public_observation',SKY_SOURCE_DATE),
  source('real-sky-horizons','JPL Horizons · 날짜별 궤도 값','NASA / JPL','https://ssd.jpl.nasa.gov/horizons/','대표 혜성과 행성의 궤도 값을 제공한다. 표시한 날짜는 자료를 받은 날이며 지도 위 위치와 속도는 앱에서 계산한다.','public_observation',SKY_SOURCE_DATE),
  source('comet-escort-rosetta','혜성을 따라간 로제타 탐사선','ESA','https://www.esa.int/missions/about-us/directorates/science/rosetta/rosetta','로제타 탐사선은 67P 혜성과 만나 태양 주변 궤도를 함께 가며 핵과 기체, 먼지를 관측했다. 게임의 가상 혜성과 다른 실제 임무.'),
  source('comet-escort-67p','67P 혜성의 질량·밀도를 측정한 결과','ESA','https://www.esa.int/articles/about-us/directorates/science/rosetta/inside-rosetta-s-comet','로제타가 혜성 주변에서 받은 전파 신호와 영상을 이용해 핵의 질량과 밀도를 계산한 결과.'),
  source('comet-escort-encke','엥케 혜성의 약 200년 궤도 변화 연구','Zdenek Sekanina (2021)','https://arxiv.org/abs/2109.14829','오랜 기간 관측한 엥케 혜성은 중력만으로 예측한 근일점 시각과 다른 변화를 보였다. 게임의 띠 폭은 가정한 교육용 값이다.'),
  source('comet-escort-laser','레이저를 이용한 행성 방위 개념 연구','arXiv · 연구 제안','https://arxiv.org/abs/1604.03511','표면에서 물질이 나갈 때 생기는 반작용을 활용하는 개념 연구. 실제 실행된 임무가 아니며 게임의 장비와 수치는 가설이다.','hypothesis_reconstruction'),
  source('comet-escort-defense','행성 방위 · 근지구 천체 FAQ','NASA / JPL CNEOS','https://cneos.jpl.nasa.gov/faq/index.html','근지구 천체 발견과 궤도 추적, 충돌 가능성 평가의 공개 설명. 게임의 가상 사례는 실제 충돌 위험 예보가 아니다.'),
  source('deimos-nasa','데이모스의 크기·모양과 화성 궤도','NASA','https://science.nasa.gov/mars/moons/deimos/','실제 작은 불규칙 위성의 자료. 앱의 비행 사진은 교육용 3D 모형 촬영이다.'),
  source('deimos-pds','바이킹 데이모스 형상과 표면 지도','NASA / PDS','https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=EAR-A-5-DDR-SHAPE-MODELS-V2.1','형상 제품 SHAPE-M2DEIMOS-200202와 모자이크 SHAPE-M2DEIMOSM-200202. 조명 수업은 5° 형상에 설명용 지형을 추가한 고정 구도이다.'),
  source('deimos-voltaire','볼테르 충돌구 위치와 지름','IAU / USGS','https://planetarynames.wr.usgs.gov/Feature/6431','볼테르 충돌구 중심 22°N, 3.5°W, 지름 1.90 km. 공개 지도 좌표에 대응한 설명용 지형이며 정밀 지형 재구성이 아니다.'),
  source('deimos-hirise','HiRISE 데이모스 조명 비교','NASA/JPL-Caltech/University of Arizona','https://hirise.lpl.arizona.edu/releases/deimos/','ESP_012065_9000과 ESP_012068_9000, 2009-02-21의 색 강조 영상. 5시간 35분 간격이며 조명 방향이 다르다.','public_observation','2009-02-21'),
  source('phobos-nasa','포보스의 실제 형상과 스틱니 충돌구','NASA','https://science.nasa.gov/mars/moons/phobos/','포보스는 불규칙한 몸체와 대표 충돌구 스틱니를 지닌다. 앱의 직접 촬영은 교육 모형이며 실제 탐사 사진과 구분한다.'),
  source('phobos-pds','포보스 형상과 표면 지도 자료','NASA / PDS','https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=EAR-A-5-DDR-SHAPE-MODELS-V2.1','소천체 형상과 표면 모자이크 자료. 앱 내 사진의 형상 버전과 실제 자료의 차이를 확인할 수 있다.'),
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
  source('venus-vira','VIRA 저위도 표준 대기','JPL / Balint','https://core.ac.uk/download/4719247.pdf','32 km 위는 위도에 따라 달라지는 평균 대기예요.','public_observation','2008'),
  source('venus-mdir','마젤란 C3-MDIR 레이더 지도','USGS','https://planetarymaps.usgs.gov/mosaic/Venus_Magellan_C3-MDIR_Global_Mosaic_2025m.tif','극지방과 띠의 빈 부분을 보정한 전역 지도예요.'),
  source('venus-gtdr','마젤란 GTDR 고도 2판','USGS','https://planetarymaps.usgs.gov/mosaic/Venus_Magellan_Topography_Global_4641m_v02.tif','반지름 6,051 km를 기준으로 삼아요.'),
  source('venus-vega','베가 풍선','Smithsonian','https://airandspace.si.edu/collection-objects/instrument-panel-balloon-vega-engineering-model/nasm_A19960108007','약 54 km 높이에서 46시간 넘게 날았어요.'),
  source('venus-venera','베네라 13호','NASA NSSDC','https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1981-106D','127분의 신호 기록은 열 모형의 기준이에요.'),
  source('venus-pioneer','파이어니어 비너스 큰 탐사구','NASA NSSDC','https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1978-078D','약 45 km에서 낙하산을 떼었어요. 샛별호는 47 km로 가정했어요.'),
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
  source('apollo-landing-sites','아폴로 11호 착륙 지점','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_sites.html','달 정찰 궤도선 관측으로 확인한 고요의 바다 착륙선 위치. 게임 속 땅과 돌은 교육용 모형이다.'),
  source('apollo-landing-gear','아폴로 달 착륙선의 착륙 장치','NASA','https://ntrs.nasa.gov/citations/19720018253','아폴로 착륙선 다리의 설계 한계를 참고해 게임에서 초속 3 m를 착륙 판정의 상한으로 정했다.'),
  source('moon-phases-nasa','달의 모양 변화','NASA','https://science.nasa.gov/moon/moon-phases/','달의 모양이 약 29.5일마다 되풀이되는 까닭과 모양별로 뜨고 지는 때를 설명하는 자료. 수업의 그림은 원 궤도 모형이다.','public_observation'),
  source('nssdc-moon','달 자료표','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html','달의 공전 주기, 거리, 궤도 기울기를 담은 자료표. 모형의 상수로 쓴다.','physical_calculation'),
  source('noaa-lunar-day','달의 하루와 뜨는 시각','NOAA','https://oceanservice.noaa.gov/education/tutorial_tides/tides05_lunarday.html','달이 하늘의 같은 자리에 다시 오는 데 24시간 50분이 걸리는 까닭을 설명하는 자료.','public_observation'),
  source('mars-moons-spirit','스피릿이 화성에서 본 두 위성','NASA / JPL','https://science.nasa.gov/photojournal/two-moons-and-the-pleiades-from-mars-2/','화성 지표에서 촬영한 두 위성의 겉보기 운동. 모형에서는 화성 자전과 위성 순행 공전을 비교한다.','public_observation'),
  source('phobos-transit-2024','퍼서비어런스의 포보스 태양면 통과','NASA / JPL-Caltech','https://www.nasa.gov/missions/mars-2020-perseverance/perseverance-rover/nasas-perseverance-captures-googly-eye-during-solar-eclipse/','화성 지표에서 실제 포보스 부분 일식을 촬영했다. 중앙 통과 수업은 적도 원궤도 예시로 재현한다.','public_observation','2024-09-30'),
  source('nssdc-mars','화성 자료표','NASA / NSSDC','https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html',MARS_SEASONS_TEXT.sourceNssdcMars,'physical_calculation'),
  source('mars-seasons-lmd','화성의 공전 각도와 계절','LMD (Laboratoire de Météorologie Dynamique)','https://www-mars.lmd.jussieu.fr/mars/time/solar_longitude.html',MARS_SEASONS_TEXT.sourceMarsSeasonsLmd,'physical_calculation'),
  source('mars-co2-cycle','화성의 이산화탄소 순환','NASA Ames','https://www.nasa.gov/mcmc-carbon-dioxide-cycle/',MARS_SEASONS_TEXT.sourceMarsCo2Cycle,'public_observation'),
  source('mars-north-cap-hubble','허블이 찍은 북극관의 봄','NASA / 허블 우주 망원경','https://science.nasa.gov/photojournal/seasonal-changes-in-mars-north-polar-ice-cap/',MARS_SEASONS_TEXT.sourceMarsNorthCapHubble,'public_observation','1996-10-08~1997-03-30'),
  source('mars24-algorithm','Mars24 화성 시각 계산법','NASA GISS','https://www.giss.nasa.gov/tools/mars24/help/algorithm.html',MARS_SEASONS_TEXT.sourceMars24Algorithm,'physical_calculation'),
  source('mercury-facts','수성의 낮과 밤','NASA','https://science.nasa.gov/mercury/','수성은 낮과 밤의 온도 차가 크다. 교육용 열화상은 상대 신호만 표시한다.'),
  source('neptune-facts','해왕성의 고리','NASA','https://science.nasa.gov/neptune/','해왕성의 희미한 고리와 고리 아크를 설명하는 자료.'),
  source('mars-sunset-curiosity','큐리오시티가 촬영한 게일 분화구 일몰','NASA / JPL-Caltech / MSSS','https://science.nasa.gov/resource/sunset-sequence-in-mars-gale-crater/','실제 관측 사진 · 해 가까운 하늘의 푸른빛과 일몰 연속 장면.','public_observation','2015-04-15'),
  source('mars-sunset-perseverance','퍼서비어런스가 관측한 옅은 일몰','NASA / JPL-Caltech / ASU','https://science.nasa.gov/resource/mastcam-zs-first-martian-sunset/','실제 관측 사진 · 대기 먼지가 적어 평소보다 색이 옅었던 사례.','public_observation','2021-11-09'),
  source('mars-sunset-comparison','지구와 화성의 일몰 사진 비교','NASA APOD','https://science.nasa.gov/image-article/apod-2025-june-15-two-worlds-one-sun/','실제 일몰 사진을 같은 각도 범위로 비교한다.'),
  source('sunset-scattering','대기와 하늘색의 원리','NASA Space Place','https://spaceplace.nasa.gov/blue-sky/en/','지구의 대기 분자와 화성의 미세 먼지에 의한 산란의 차이를 설명한다.','education_model'),
  source('mars-2020-edl','퍼서비어런스 진입 · 강하 · 착륙','NASA / JPL-Caltech','https://www.jpl.nasa.gov/news/press_kits/mars_2020/landing/mission','실제 진입과 감속 기록, 낙하산과 동력 강하의 순서. 게임의 낙하 계산과 장면은 교육용 근사다.','public_observation','2021-02-18'),
  source('titan-huygens-descent','하위헌스의 대기 진입과 강하','ESA','https://www.esa.int/articles/about-us/directorates/operations/cassini-huygens-operations','실제 강하와 착륙 기록을 교육용 타이탄 대기 제동 모형과 비교한다.','public_observation','2005-01-14'),
  source('galileo-probe-entry','갈릴레오의 목성 대기 진입','NASA','https://science.nasa.gov/solar-system/resources/faq/what-was-the-galileo-probe-and-what-did-it-do-at-jupiter/','진입과 낙하산 전개 시간표. 단단한 표면 없이 대기로 내려가는 탐사였다.','public_observation','1995-12-07'),
  source('mars-surface-kodiak','퍼서비어런스가 촬영한 코디액 노두','NASA/JPL-Caltech/ASU/MSSS','https://science.nasa.gov/resource/perseverance-captures-image-of-kodiak/','색상 강조 실제 관측 사진. 교육용 지도 A의 사진과 실제 장소를 구분해 비교한다.','public_observation','2021-04-18'),
  source('mars-surface-instruments','퍼서비어런스의 과학 장비','NASA','https://science.nasa.gov/mission/mars-2020-perseverance/science-instruments/','Mastcam-Z·SuperCam·RIMFAX의 실제 장비 원리. 게임의 관측값과 채널은 교육용 모의 자료다.'),
  source('mars-surface-rimfax','실제 주행 경로와 RIMFAX 단면','NASA/JPL-Caltech/University of Arizona/USGS/FFI','https://science.nasa.gov/resource/perseverances-traverse-seen-from-above-and-below/','NASA 공개 관측 경로와 레이더 단면. 교육용 C 측선과 서로 다른 장소이며 학생 모의값은 실측이 아니다.','public_observation'),
  source('mars-surface-terrain','예제로 분화구 고도 지도 제품','USGS','https://www.usgs.gov/data/mars-2020-terrain-relative-navigation-hirise-dtm-mosaic','실제 지형 참고 제품. 게임 지도 및 수업용 배치가 이 원본을 직접 사용했는지는 지도 출처 표시를 참고한다.'),
  source('mars-facts','화성의 표면색','NASA','https://science.nasa.gov/mars/','산화철이 많은 먼지는 화성의 붉은색에 기여한다. RGB 색만으로 특정 광물의 종류를 분광 측정할 수 없다.'),
  source('titan-environment','타이탄의 대기와 탄화수소 순환','NASA','https://science.nasa.gov/saturn/moons/titan/facts/','표면의 대표 온도는 약 −179 °C이며 물얼음이 단단한 지형을 이룬다. 액체 메테인과 에테인이 지표를 깎고 호수를 채운다.','education_model'),
  source('titan-huygens-drainage','하위헌스 강하 영상의 배수 흔적','NASA / ESA / Huygens DISR','https://science.nasa.gov/resource/huygens-titan-mosaic-1/','2005년 하위헌스 강하 영상에서 밝은 고지의 여러 선형 지형을 배수로로 해석했다. 게임의 유역은 이 관측을 참고해 만든 합성 지형이다.','public_observation','2005-01-14'),
  source('titan-huygens-pebbles','하위헌스 착륙 지점의 둥근 자갈','ESA / Huygens DISR','https://www.esa.int/Science_Exploration/Space_Science/Cassini-Huygens/Seeing_touching_and_smelling_the_extraordinarily_Earth-like_world_of_Titan','마른 하상에서 촬영한 둥근 자갈의 색과 분광 특성은 불순물이 섞인 물얼음과 부합한다. 강하 지점은 극지방의 호수와 다른 지역이다.','public_observation','2005-01-14'),
  source('titan-river-radar','북극의 강 계곡과 리게이아 바다','NASA / Cassini RADAR','https://science.nasa.gov/resource/titans-nile-like-river-valley/','북극의 길게 이어진 강 계곡이 리게이아 바다로 연결되는 모습과 매끄러운 액체 표면으로 해석되는 어두운 레이더 신호를 관측했다.','public_observation','2012-09-26'),
  source('titan-cassini-radar','카시니의 레이더 관측 원리','NASA / Cassini RADAR','https://science.nasa.gov/mission/cassini/spacecraft/cassini-orbiter/radio-detection-and-ranging/','카시니는 전파로 짙은 연무 아래의 표면을 관측했다. 거친 표면과 매끄러운 표면의 되돌아오는 신호가 다를 수 있다. 밝기만으로 조성을 판정하지 않는다.','education_model'),
  source('titan-rain-wetting','폭풍 뒤 타이탄의 지표 젖음','NASA / JPL / Cassini','https://www.jpl.nasa.gov/images/pia12818-titanic-deluge/','적도 벨렛 지역에 폭풍이 지나간 뒤 나타난 지표 밝기의 변화를 메테인 비에 젖은 흔적으로 해석했다. 게임에서 재생되는 강수 기간과 빈도는 수업용이다.','public_observation','2010-09–2010-10'),
  source('titan-ontario-vims','온타리오 호수에서 검출한 에테인','NASA / Cassini VIMS','https://science.nasa.gov/missions/cassini/cassini-significant-events-072908-080508/','카시니의 가시광·적외선 분광기(VIMS)가 타이탄 남극 주변 온타리오 호수에서 에테인을 검출했다. 이 호수의 액체에는 메테인 등의 물질도 섞여 있다. 게임에서 관측한 합성 유역의 성분을 직접 측정한 자료는 아니다.','public_observation','2008년 검출 결과 보고'),
  source('earth-water-cycle','지구의 물 순환','NASA Earth Observatory','https://science.nasa.gov/earth/earth-observatory/the-water-cycle/','지구의 물은 증발, 응결과 구름 형성, 강수, 지표 유출 등을 거쳐 순환한다.','education_model'),
  source('solar-wind','태양풍과 하전 입자의 흐름','NASA','https://science.nasa.gov/heliophysics/focus-areas/magnetosphere-ionosphere/','태양에서 방출된 플라스마의 흐름. 앱의 상대 밀도와 상대 에너지 지수는 학습 모형이다.'),
  source("belt-nasa-facts","소행성의 수와 종류","NASA","https://science.nasa.gov/solar-system/asteroids/facts/","주 소행성대의 자리, 지름 1 km가 넘는 소행성의 수(110만~190만 개), 전체 질량이 달보다 작다는 것, 세 종류, 트로이 소행성을 설명하는 자료."),
  source("belt-swri-density","소행성대는 얼마나 비어 있나","SwRI · Lucy","https://lucy.swri.edu/MainBeltDensity.html","소행성대의 범위(2.1~3.2 AU)와 Lucy가 소행성을 피할 일이 없다는 설명. 수업의 간격은 이 범위로 셈한 모형 값이다."),
  source("belt-astronomy-spacing","탐사선은 소행성대를 어떻게 건너나","Astronomy","https://www.astronomy.com/science/how-do-spacecraft-avoid-collisions-in-the-asteroid-belt/","소행성 사이의 평균 간격을 약 96만 km로 적고, 띠를 탈 없이 건넌 탐사선을 든다.","public_observation","2024-12"),
  source("nssdc-asteroids","소행성 자료표","NASA / NSSDC","https://nssdc.gsfc.nasa.gov/planetary/factsheet/asteroidfact.html","세레스와 베스타의 크기, 질량, 자전, 궤도. 모형의 상수로 쓴다.","physical_calculation"),
  source("nssdc-jupiter","목성 자료표","NASA / NSSDC","https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupiterfact.html","목성의 긴반지름, 공전 주기, 질량. 공명 자리와 트로이의 흔들림 주기를 셈하는 데 쓴다.","physical_calculation"),
  source("nssdc-earth","지구 자료표","NASA / NSSDC","https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html","지구의 중력 상수, 반지름, 항성일, 공전 속도. 정지 궤도와 공전 속도를 셈하는 데 쓴다.","physical_calculation"),
  source("nssdc-sun","태양 자료표","NASA / NSSDC","https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html","태양의 질량. 트로이의 흔들림 주기를 셈하는 데 쓴다.","physical_calculation"),
  source("belt-jpl-distribution","주 소행성대의 거리별 분포","NASA / JPL","https://ssd.jpl.nasa.gov/diagrams/mb_hist.html","번호 붙은 소행성 15만 6,929개의 긴반지름 분포. 3:1, 5:2, 7:3, 2:1의 틈이 보인다. 수업의 그래프는 틈의 자리만 맞춘 분포 모형이다.","public_observation","2007-06"),
  source("vesta-dawn","Dawn이 본 베스타","NASA","https://science.nasa.gov/mission/dawn/science/vesta/","레아실비아와 베네네이아 분지, 가운데 봉우리, 운석의 약 6%, HED 운석, 철 핵."),
  source("vesta-nasa","베스타","NASA","https://science.nasa.gov/solar-system/asteroids/4-vesta/","베스타의 질량 비, 거의 둥근 모양, 레아실비아의 폭, Dawn이 머문 때."),
  source("ceres-dawn","Dawn이 본 세레스","NASA","https://science.nasa.gov/mission/dawn/science/ceres/","세레스의 지름, 띠 질량의 35%, 얼음, 밝은 점, 왜행성 분류."),
  source("vesta-desanctis-2012","베스타의 광물","De Sanctis 외 / NASA NTRS","https://ntrs.nasa.gov/api/citations/20120001854/downloads/20120001854.pdf","베스타와 HED 운석의 스펙트럼이 0.9 μm와 1.9 μm 근처에 휘석의 흡수 띠를 보인다. 수업의 곡선은 골의 자리만 따른 학습용 곡선이다.","public_observation","2012"),
  source("ceres-ammannito-2016","세레스 표면의 스펙트럼","Ammannito 외 / Science","https://faculty.epss.ucla.edu/~ctrussell/russell_bib.html/papers/distribution.pdf","세레스의 스펙트럼이 0.5~2.6 μm에서 어둡고 밋밋하며 1.2 μm 근처에 넓은 흡수가 있다.","public_observation","2016"),
  source("vesta-dawn-press-2012","Dawn이 밝힌 베스타","NASA","https://nssdc.gsfc.nasa.gov/planetary/text/dawn_pr_20120510.txt","운석의 휘석 신호가 베스타 표면과 맞는다는 것, 두 충돌 분지의 나이.","public_observation","2012-05-10"),
  source("psyche-jpl-2026","Psyche의 화성 근접 비행","NASA / JPL","https://www.jpl.nasa.gov/news/nasas-psyche-mission-aces-mars-flyby-targets-metal-rich-asteroid/","2026년 5월 15일의 화성 근접 비행과 2029년 8월의 프시케 도착 예정.","public_observation","2026-05-15"),
  source("trojans-lucy-2026","Lucy, 트로이 소행성 영역에 들어서다","NASA","https://science.nasa.gov/blogs/lucy/2026/10/28/nasas-lucy-reaches-trojan-asteroid-region-5-years-after-launch/","트로이 무리의 자리와 거리, Lucy의 일정.","public_observation","2026-10-28"),
  source("dart-esa-hera-2026","Hera, 두 소행성 둘레의 궤도에 들다","ESA","https://www.esa.int/articles/hera-spacecraft-in-rectangular-orbit-around-target-asteroids","디디모스와 디모르포스의 크기와 중력, DART의 충돌(2022년 9월 26일, 580 kg, 초속 6.1 km)과 약 33분의 변화.","public_observation","2026-11-11"),
  source("dart-dlr-hera-2026","Hera, 목적지에 닿다","DLR","https://www.dlr.de/en/latest/news/2026/asteroid-defence-hera-spacecraft-reaches-its-destination","충돌구 사진, 6개월 관측, 원래 주기 11시간 55분과 미리 예상한 변화 10분.","public_observation","2026-11-25"),
  source("apophis-nasa","아포피스","NASA","https://science.nasa.gov/solar-system/asteroids/apophis-facts/","2029년 4월 13일의 근접 거리와 크기, 맨눈 관측, 100년 동안 충돌 위험이 없다는 것, OSIRIS-APEX."),
  source("apophis-esa-2029","아포피스의 2029년 근접","ESA","https://www.esa.int/ESA_Multimedia/Images/2021/03/Earth_s_gravity_will_alter_Apophis_orbit_during_2029_flyby","달보다 열 배 가깝고 정지 궤도보다 안쪽을 지난다는 것, 지구의 중력에 궤도가 바뀐다는 것."),
  ...JOVIAN_SOURCE_ROWS.map(row => source(...row)),
].map(card=>[card.id,card]));

export const IO_VOLCANO_SOURCE_IDS=['io-jiram','io-tvashtar','io-chors-patera'] as const;
export const HABITABLE_ZONE_SOURCE_IDS=['habitable-zone-nasa','habitable-zone-climate','habitable-zone-mass','habitable-zone-comparison','habitable-zone-outer','habitable-zone-recent','habitable-zone-planet-facts','habitable-zone-ocean-worlds','habitable-zone-callisto','habitable-zone-lunar-ice'] as const;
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
    f('wind','태양풍 표본',[0,.2,1],['particle','wind'],['solar-wind'],'solar_wind_flow'),
  ]},
  {id:'mercury',name:'수성',radius:.063,orbit:3,period:24,color:0xada7a0,texture:'mercury.webp',instruments:['optical','thermal'],features:[
    f('day','태양을 향한 면',[1,0,0],['day'],['mercury-facts']),
    f('night','태양 반대 면',[-1,0,0],['night'],['mercury-facts']),
  ]},
  {id:'venus',name:'금성',radius:.118,orbit:4,period:41,color:0xe0cda3,texture:'venus_atmo.webp',instruments:['optical','radar'],features:[
    f('radar','구름 아래 산악 단면 A → B',[.8,.2,.6],['radar'],['venus-magellan'],'venus_radar_terrain'),
    f('radar_reverse','산악 단면 B → A',[.8,.2,.6],['radar','reverse'],['venus-magellan'],'venus_radar_terrain'),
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
