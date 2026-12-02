# 태양계 모드 게임 · 탐사 비행 3D 에셋 v1.0

2026-12-02 · GLB 31개, 1024/1280px 투명 PNG 31개, 텍스처 22개, 장비 아이콘 7개와 카탈로그 2개를 제공합니다.

기획 원문 [우주선 탐사 장비 및 천체 상호작용 구상안](https://docs.google.com/document/d/1cB1K22R2iyZh6rq0mijYr1n-QVZKjc29C_04SfeQxmw/edit), 상세 설계서 v1.0을 기준으로 구성했습니다. 새 탐사 화면에서 선택하거나 3D로 설명할 수 있는 장비, 실험 장치, 천체, 지형, 자기장 및 입자 표현을 제작했습니다.

## 에셋 폴더

- `models/` — 개별 GLB 2.0. 표면 재질과 필요한 텍스처가 모델 내부에 포함되어 있습니다. 모델별 노드와 애니메이션은 manifest에서 찾아볼 수 있습니다.
- `previews/` — 같은 GLB의 원본 모델을 Blender 또는 Three.js에서 실제 렌더한 1024 또는 1280px 정사각 RGBA PNG. 장비 선택 아이콘, 설명 카드, 3D를 끈 정적 관측 화면에 사용합니다.
- `icons/` — 같은 렌더에서 축소한 256px 장비 선택용 투명 PNG 7종.
- `textures/` — 천체 UV 지도 및 고리·플룸·열화상·레이더·HUD용 알파와 색상 텍스처. 유로파 확대용 4K 지도 포함.
- `catalog_instruments.png`, `catalog_observation.png` — 전체 에셋을 확인하는 시각 카탈로그.
- `manifest.json` — 한국어 이름, 안정적 ID, 파일 경로, GLB 기하 정보, 미리보기 해상도, 개별 노드명, 재생 클립, 검증 결과 및 SHA256.
- `docs/` — 출처·이용 조건, 모델 배치 및 재생 지침, 실측/교육 모형의 범위, 검수 결과.

## 설계 단계와 파일 연결

| 단계 | 필요한 에셋 |
|---|---|
| W02–W04 광학, 첫 탐사 일지 | optical_camera, observation_reticle, lunar_crater, jupiter_optical_globe, saturn_ring_scene, neptune_ring_scene, enceladus_globe, enceladus_plume, ring particle 3종, optical_reticle_hud |
| W05 열화상 | thermal_imager, io_globe, io_hotspot_terrain, enceladus_south_pole, solar_channel_comparison, thermal_relative_lut, invalid_data_hatch |
| W06–W07 자기권·입자 | magnetometer, particle_detector, earth_magnetosphere, jupiter_magnetic_environment, solar_wind_flow, particle_streak, beam_soft_disc |
| W08 레이더 | radar_altimeter, radar_echo_visual, venus_radar_terrain, lunar_crater, europa_ice_cutaway, radar_ring_mask, sample_point_mask |
| W09 분광 | spectrometer, europa_globe, 기존 행성의 표면/대기 자료 및 런타임 교육용 파장 그래프 |
| W10 중력 | gravity_explorer, gravity_drop_rig, gravity_test_mass, 기존 지구·달·화성의 실제 물리상수 데이터 |
| W11–W12 가설 재현·근거 미션 | europa_globe, europa_hypothesis_plume, enceladus_globe, enceladus_plume, 각 관측 대상과 교육용 시나리오 |

## 3D 적용

1. 에셋 ID는 파일명 앞부분으로 고정합니다. 매니페스트의 `model`과 `preview`를 사용합니다. 새 탐사 화면에 진입한 뒤 선택 장비나 관측 대상에 해당하는 모델만 지연 로드합니다.
2. 모델의 미터·실측 크기는 정해져 있지 않습니다. GLB는 Y-up, 각 장비는 바닥 기준, 위성 구면의 반지름은 1입니다. 상대 모형 좌표계의 크기와 충돌 반경을 사용하고, 실제 물리상수와 혼용하지 않습니다. 장비 전면·동작 중심은 세부 문서 참조.
3. GLTFLoader의 결과 장면을 원하는 스케일과 위치에 장착합니다. 관측 점, 장비 조절 축, 펄스, 필드, 분출 노드 이름은 manifest와 세부 설명으로 연결합니다. 모델별로 사용하지 않는 노드를 숨겨서 장면을 가볍게 유지합니다.
4. 퀴즈/선법 관측실의 기존 정적 천체와 음악 기능은 독립적으로 유지합니다. 장비 선택 메뉴는 PNG만 읽도록 하고 실제 장비를 3D로 살펴보는 순간 GLB를 로드합니다. 고리 입자나 태양풍을 대량으로 표시할 때는 개별 GLB 복제 대신 InstancedMesh/Points/셰이더 배치를 사용합니다.
5. 장비 외형의 고정 계기 그래픽은 장식입니다. 실제 스캔 결과는 앱의 자료 배열과 계산 모델로 UI를 새로 그립니다. 레이더 펄스 시간·분광 신호·중력 시각화·입자 표본은 설계서의 물리식과 데이터 계약을 따릅니다.
6. 유로파 분출 GLB는 단회 재생용입니다. 처음에는 객체 전체를 숨긴 상태로 등록하고 가설 보기 및 명시적 재현 때만 활성화한 뒤 6초 재생하고 숨깁니다. 엔셀라두스 다중 분출은 별도 장면입니다.

## 과학 표현과 자료

이 패키지의 GLB 장면은 교육용 모형입니다. 실제로 확보된 지도 기반 텍스처는 해당 지도에 한해 출처를 표기합니다. 유로파의 얼음 단면과 재현 분출은 가설 표기가 필요하고, 엔셀라두스 남극 장면은 실제 확인된 현상에 근거한 해설 모형입니다. 이오의 열점 타일, 금성·달 지형 타일, 자기권 경계, 태양 채널 비교는 절차적 표현입니다. 각 지점의 정량적인 실제 지도·관측값이 필요할 때 제품/관측일/단위가 검증된 별도 자료를 연결합니다. 모델과 PNG는 사용자 구상에 맞춰 제작한 시각 리소스입니다.

장비·지형·효과의 크레디트와 인용 출처는 `docs/`에서 함께 관리합니다. 사용 시 기존 NASA/JPL/USGS/SSI 및 CC/Apache 등 출처 크레디트와 이용 조건을 보존합니다.

