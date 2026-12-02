# 탐사 천체 · 고리 · 입자 에셋 사용 안내

제작일 2026-12-02. 이 묶음은 천체를 직접 촬영하고 고리 입자를 구별하는 탐사 장면을 위한 모델이다. 모든 모델에는 GLB 2.0 지오메트리와 PBR 재질을 포함한다. 동명의 PNG는 해당 모델을 렌더링한 투명 배경 미리보기다.

## 파일 목록

| 모델 ID | 장면 및 노드 | 원점·스케일 | 표시·자료 유형 |
|---|---|---|---|
| `io_globe` | `io_surface` | 중심, 반지름 1 | 황색 유황·갈색 퇴적물과 화구 형태를 설명하는 창작 표면. 특정 분출구·실측 위치를 확정하지 않는다. |
| `europa_globe` | `europa_surface` | 중심, 반지름 1 | 기존 앱의 공개 지도 파생본. 촬영 장면은 교육용 모형. |
| `enceladus_globe` | `enceladus_surface` | 중심, 반지름 1 | 카시니 지도에서 만든 기존 앱 파생본. 촬영 장면은 교육용 모형. |
| `saturn_ring_scene` | `saturn_surface`, D/C/B/A/F 고리 메시(여섯 띠) | 중심, 적도 반지름 1, 극 반지름 0.902 | 교육용 모형, 가독성을 높인 띠 폭·투명도·상대 반지름. 대표 카시니 간극은 실제 빈 공간으로 표현. |
| `neptune_ring_scene` | `neptune_surface`, Galle/Le Verrier/Lassell/Arago/Adams 고리 메시 | 중심, 적도 반지름 1, 극 반지름 0.983 | 교육용 모형, Adams 밝은 호 4곳을 시각화한 배치. 관측 당시 정확한 방위나 현재 위치는 제공하지 않는다. |
| `water_ice_chunk` | `water_ice_chunk_mesh` | 중심, 약 1 단위 외곽 반경 | 거칠고 부서진 불규칙한 물얼음 조각의 교육용 모형 |
| `rocky_fragment` | `rocky_fragment_mesh` | 중심, 약 1 단위 외곽 반경 | 어두운 혼합 물질 조각의 교육용 모형 |
| `fine_dust_cluster` | `fine_dust_cluster_grains` | 중심, 약 1 단위 반경의 얇은 분포 | 고리 먼지 규모를 보기 쉽게 확대한 교육용 모형. 입자의 실측 크기·개수를 뜻하지 않는다. |

## UV 및 고리 연결

- 천체 GLB는 glTF의 Y-up 규약으로 내보냈다. 천체별 적도 좌표가 같으며 북극 +Y, 경도 0의 위치는 −X, 동경 방향은 +Z로 돌아간다. 평면 이미지의 윗줄은 북극이다. 메시 구면 위상은 Three.js의 표준 SphereGeometry 위치 함수와 대응한다. 
- Three.js GLTFLoader로 불러오면 내부 UV 규약과 텍스처의 flipY=false가 이미 처리된다. 개별 PNG를 새 표준 SphereGeometry에 사용하는 경우에는 일반 TextureLoader의 기본 flipY를 사용한다. 이미 처리된 GLB 텍스처의 V를 다시 뒤집으면 지도 위치가 달라진다.
- 고리 장면은 적도 기준 평면 XZ에 띠별 독립 메시를 둔다. 부모 스케일과 기울기를 행성 장면에 한 번 적용하고, 고리 자체를 대기 자전에 붙여 회전시키지 않는다. 토성 바깥 모형 반지름은 2.31, 해왕성 바깥 모형 반지름은 2.565다. 고리 지도 이미지의 가로축은 안쪽에서 바깥쪽을 나타내고 세로축은 방위각이다.
- 옅은 띠의 RGBA 알파를 유지한다. 링 머티리얼은 양면, 불투명 구면과 깊이 검사를 유지하고 Three.js에서는 `depthWrite=false`를 지정하는 것을 권장한다. 고리 전체를 선택 가능한 충돌 표면으로 간주하지 않는다.
- 가까운 입자 장면에서는 의도된 위치·크기로 스케일 후 InstancedMesh를 활용한다. 원점에 그대로 여러 입자를 겹치지 않는다. 실제 런타임 먼지는 Points 한 배치와 별도 스프라이트로 표현하는 방법이 더 저렴하며 GLB 군집은 소개·정지 화면용이다. 광학 카메라의 배율은 지형 자료의 해상도를 향상시키지 않는다.

## 텍스처 및 출처

| 이미지 | 크기·출처 | 사용 범위 |
|---|---|---|
| `io_albedo.png` | 2,048×1,024. 구면의 절차적 다중 주파수 잡음, 화구 모양과 화산 퇴적 패턴을 창작 제작. | 교육용 모형, 실제 지리 자료와 매칭하지 않는다. |
| `saturn_albedo.png`, `neptune_albedo.png` | 각 2,048×1,024. 띠·대기 소용돌이·구름을 절차적으로 창작 제작. | 교육용 모형. 대기의 위치나 관측 날짜를 제시하지 않는다. |
| `saturn_rings_rgba.png`, `neptune_rings_rgba.png` | 각 3,072×256. 지도 밝기·폭·방위별 호를 절차적으로 창작 제작. | 교육용 모형. 토성의 고리 입자 구조와 해왕성 희미한 먼지 고리 설명. |
| `europa_albedo.png`, `europa_albedo_4k.png` | 각 2,048×1,024와 4,096×2,048. 기존 저장소의 4K WebP 파생본을 PNG로 무손실 저장 및 Lanczos 축소. 기본 GLB는 2K를 포함. | NASA/JPL Galileo SSI·Voyager, USGS, I, Voyager의 공개 지도 파생본. 색 재구성·결측 영역은 기존 자료와 동일. |
| `enceladus_albedo.png` | 2,048×1,024. 기존 저장소의 WebP 파생본을 PNG로 변환. | NASA/JPL-Caltech/Space Science Institute, PIA14937 무주석 카시니 전역 지도. 색·명도는 기존 앱의 시각화용 보정값. |

유로파 원본 색상 재구성 저작권 © Charlie Whitfield / I, Voyager, Apache License 2.0. 이 묶음의 `EUROPA_LICENSE-I-VOYAGER.txt`, `EUROPA_NOTICE.txt` 및 기존 가공 이력을 보존한다. 구면 지도에는 새 균열이나 분출구를 칠하지 않았다. 엔셀라두스 지도는 기존 앱의 등록 지도에서 파일 형식만 변경했다. 기관 또는 관측 임무의 승인을 의미하지 않는다.

### 참고 자료

- 유로파 지도 가공·권리·좌표 등록 [움직이는 태양계 기준 소스](https://github.com/kimyounggaur/the_moving_solar_system/blob/5c7788e7d58ebf2732fcb6288e3cd38f21d86ad4/docs/europa-assets.ko.md)
- 엔셀라두스 지도 가공·권리·좌표 등록 [움직이는 태양계 기준 소스](https://github.com/kimyounggaur/the_moving_solar_system/blob/5c7788e7d58ebf2732fcb6288e3cd38f21d86ad4/docs/enceladus-assets.ko.md)
- [NASA 카시니 PIA14937 무주석 엔셀라두스 지도](https://science.nasa.gov/resource/map-of-enceladus-december-2011-unannotated/)
- [NASA 미디어 이용 지침](https://www.nasa.gov/nasa-brand-center/images-and-media/) · [JPL 이미지 이용 정책](https://www.jpl.nasa.gov/jpl-image-use-policy/)
- [NASA 카시니 고리 연구](https://science.nasa.gov/mission/cassini/science/rings/) · [NASA PDS 토성 고리 구조표](https://pds-rings.seti.org/saturn/saturn_tables.html)
- [NASA PDS 해왕성 고리 구조표](https://pds-rings.seti.org/neptune/neptune_rings_table.html) · [NASA Webb 해왕성 관측](https://science.nasa.gov/missions/webb/new-webb-image-captures-clearest-view-of-neptunes-rings-in-decades/)

시각화 색·밝기·보이는 입자 수에서 온도·조성·입자의 관측 밀도를 직접 역산하지 않는다. 관측일지에는 모델 ID, 해당 지형의 공개 자료 여부, 모형 영상의 생성 방식이 남아야 한다.
