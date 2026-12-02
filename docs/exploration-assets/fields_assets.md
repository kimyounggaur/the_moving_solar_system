# 자기권 · 태양풍 · 얼음 위성 분출 에셋

## 파일과 장면 좌표

모델 단위는 교육용 장면의 임의 단위다. GLB는 glTF 2.0, Y-up, 오른손 좌표계이며, 원본 Blender Z-up 좌표에서 축 변환해 내보냈다. 대상의 실제 km나 밀도, 온도, 자기장 강도는 메시 길이·입자 개수·머티리얼 색에서 계산하지 않는다.

| 모델 | 원점 | 장면 방향과 주요 노드 | PNG |
|---|---|---|---|
| `earth_magnetosphere.glb` | 지구 중심, 지구 모형 반지름 1 | X 음수가 태양 쪽, X 양수가 반태양 쪽. `Earth_Surface_reference`는 교육용 지구 스킨. `Magnetopause_boundary_dashed`는 열린 경계, `Magnetic_field_inner_dipole_loops`, `Magnetic_field_night_tail_lobes`는 자기장 모형, `Solar_wind_gold_flow`, `Solar_wind_outer_gold_flow`, `Solar_wind_arrowheads_outward`는 흐름 표시. | 투명 RGBA 정사각형, 완전한 자기권 모형의 측면 경사 시점 |
| `jupiter_magnetic_environment.glb` | 목성 중심, 목성 모형 반지름 1 | `Jupiter_Surface_reference`, `Tilted_magnetic_field_inner`, `Tilted_magnetic_field_outer`, `Tilted_magnetic_axis_guide`, `Trapped_particle_belt_dashed_paths`, `Trapped_particles_inner_energy_band`, `Trapped_particles_outer_energy_band`. 경사진 축과 포획 입자대를 구별하여 표시한다. | 투명 RGBA 정사각형, 경사진 자기축의 3/4 시점 |
| `solar_wind_flow.glb` | 흐름 구역 중심 | +X 방향이 바깥쪽. `Solar_wind_gold_tapered_streaks`, `Solar_wind_cyan_tapered_streaks`, `Solar_wind_faint_history`, `Solar_wind_sparse_outward_arrowheads`, `Magnetic_field_spiral_blue_no_arrows`. 자기력선은 화살촉 없이 별도 청색 곡선이다. 금빛과 청백색은 가시화 색이다. | 투명 RGBA 정사각형, 흐름 중심 3/4 시점 |
| `europa_hypothesis_plume.glb` | 예시 균열 분출 시작점 | +Y가 표면 밖 방향. `HypothesisReplayRoot`의 6초 크기 애니메이션에 `Hypothesized_vapor_core`, `Hypothesized_diffuse_haze`, `Hypothesized_sparse_grains`를 자식으로 두었다. 핵심 이동량이나 빛의 퍼짐은 교육용 모형이다. | 투명 RGBA 정사각형, 재생 중간 장면 |
| `enceladus_plume.glb` | 네 예시 균열 사이 중심 | +Y가 바깥 방향. 각 균열군은 X 약 −1.08, −0.36, 0.40, 1.10 부근에서 시작한다. 여린 수증기층과 밝은 제트, 흩어지는 얼음 입자를 `Enceladus_haze_four_stripe_jets`, `Enceladus_core_four_stripe_jets`, `Enceladus_ice_particle_grains` 세 메시로 묶었다(Three.js 알파 양면 포함 6 draw calls). | 투명 RGBA 정사각형, 제트 장면 |

## 앱 적용

- 기존의 행성 메시가 있는 경우 자기권 모형에서 `*_Surface_reference`를 숨기고 장면 기준 중심·반지름에 맞춰서 결합할 수 있다. 지구는 카메라 자세가 아닌 태양과 지구의 월드 위치로 X 방향을 계산한다.
- 지구의 자기권 경계선, 가까운 쌍극자 근사, 길어진 꼬리, 태양풍 표현은 서로 독립된 그래픽 요소다. 외곽 경계는 점선, 자기장은 청색 곡선, 태양풍은 금빛 흐름과 방향 화살촉을 사용한다. 목성은 다른 모형의 경사진 자기축과 포획 입자 예시를 제공한다. 숫자 비교에 사용하는 물리 데이터는 앱 모델에서 별도 관리한다.
- 태양풍 모델은 정지형 방향 확인 샘플이다. 비행 중의 연속 이동은 기존 파티클 업데이트 또는 별도의 셰이더·인스턴싱을 사용하고 이 모델 전체를 반복 복제하지 않는다. GLB의 레이어를 토글해 자기장 곡선과 흐름을 분리할 수 있다.
- 유로파는 장면 시작 시 분출 그룹 자체를 `visible=false`로 구성한다. ‘가설 보기’ 상태에서 ‘가능한 분출 재현’을 눌렀을 때만 그룹 표시와 `Europa_Possible_Plume_Once_6s` 애니메이션을 실행한다. Three.js AnimationAction의 반복 모드는 LoopOnce다. 완료, 가설 끄기, 장비/대상 전환 시 group을 즉시 숨기고 상태를 초기화한다. 반복 동작은 학생의 재생 버튼으로만 시작한다. 모델 PNG는 재생 중간 시점의 미리보기다.
- 유로파의 분출 위치·발생 빈도는 이 모델로 확정할 수 없다. UI와 일지는 ‘가설 재현 · 위치와 빈도 미확인’ 배지를 사용한다. 엔셀라두스 분출은 관측 근거가 있으며 GLB의 크기, 입자 수, 색과 각 제트 위치는 시각화 예시다.
- `icy_plume_feather.png`, `icy_haze_feather.png`는 VRAM을 줄일 수 있는 재사용 마스크로, 세로 UV의 0을 시작점에 놓는다. 별도 효과 구현의 경우 알파 블렌딩과 depthWrite off, 재질 겹침의 깊이 정렬을 점검한다. GLB 내부 두 텍스처는 자체 포함돼 있다.
- 입자 발광과 자기장 강도의 과장 색상은 상대적 모형이다. 방사선 환경의 실제 안전 경보 또는 선량 수치에는 사용하지 않는다.

## 자료·권리

- 지구 자기권의 지표 구체는 `earth_schematic_albedo.png`로 직접 만든 교육용 대략 지리 그림을 사용했다. 대륙 모양·구름·해안의 원본 위성영상/지리 좌표 제품이 없는 합성 예시다.
- 목성 표면은 기존 사용자 프로젝트 `the_moving_solar_system@5c7788e`의 `public/assets/system/tex/jupiter.webp`에서 가져왔다. 기존 `src/data.js`는 표면 그림을 Solar System Scope로 출처 표기한다. 이 패키지는 JPEG 재인코딩 후 GLB에 내장했으며 색/방향은 렌더 환경상 다를 수 있다. [Solar System Scope solar textures, CC BY 4.0](https://extension.solarsystemscope.com/textures/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- 자기권 구조의 과학 설명 [NASA · Magnetospheres](https://science.nasa.gov/heliophysics/focus-areas/magnetosphere-ionosphere/) 및 [NASA · Jupiter facts](https://science.nasa.gov/jupiter/jupiter-facts/).
- 유로파 수증기 근거와 분출의 불확실성 [NASA · NASA scientists confirm water vapor on Europa](https://science.nasa.gov/missions/europa-clipper/nasa-scientists-confirm-water-vapor-on-europa/) · [NASA · Are water plumes spraying from Europa?](https://www.nasa.gov/missions/are-water-plumes-spraying-from-europa-nasas-europa-clipper-is-on-the-case/).
- 엔셀라두스 남극과 제트의 관측 근거 [NASA · Cassini at Enceladus](https://science.nasa.gov/mission/cassini/science/enceladus/).
- 모형 제작 메시·분출 알파 텍스처·지구 모형 텍스처는 이 패키지에서 직접 생성했다. 과학 출처는 개념 설명의 근거이며 신호나 물리값을 수치화한 파일은 아니다.

## 출력 검증

1280×1280 RGBA 미리보기와 GLB 메시, 내장 텍스처를 검증했다. 엔셀라두스 분출 PNG는 최적화한 GLB를 Three.js GLTFLoader로 렌더링해 생성했다. 다른 미리보기는 Blender 실제 모델 렌더다. 유로파 애니메이션의 입력 타임스탬프는 0–6.0초다.
