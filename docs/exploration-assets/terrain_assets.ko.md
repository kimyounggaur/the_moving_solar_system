# 천체 근접 관측 지형 에셋

이 묶음의 5개 근접 장면은 조작과 비교 실험에 사용할 수 있게 직접 만든 교육용 3D 모형이다. 지형의 색과 고도, 열점 위치, 지층 두께, 입자 밀도는 실제 관측 지도가 아니다. 모든 파일은 glTF 2.0 Binary이며 지형 색을 `COLOR_0`에 저장한다. 조명·카메라는 PNG를 렌더하는 데만 쓰며 GLB에 포함하지 않는다.

## 게임 연결 좌표

Blender에서 바닥 중앙의 가상 표면을 (0,0,0)으로 삼아 XY 평면에 제작했다. GLB에서는 Y가 위쪽이며 Blender 좌표 (x,y,z)가 (x,z,-y)로 변환된다. 실제 거리 단위와 무관한 모형 좌표다. 각 Target 또는 RadarSample 노드는 메쉬와 함께 내보낸 빈 오브젝트이므로 월드 변환 후 피킹·조준 보조·스캔의 표본 위치로 쓸 수 있다. 위치를 천체 실측 위·경도로 표시하려면 별도의 등록 지도와 좌표 대응 자료가 필요하다.

| ID | 장면 및 크기(가로 x 세로) | 장비 및 연결 노드 |
|---|---|---|
| `lunar_crater` | 가로 5.4, 세로 4.6. 중앙보다 서쪽에 깊은 충돌구, 주변에 작은 충돌구와 돌이 있다. | 광학·레이더. `LunarRegolith_Surface`를 표면 피킹. `Target_CraterFloor`, `Target_RimA`, `Target_RimB`로 가장자리와 바닥을 비교. `ImpactEjecta`는 근접 암석 표현. |
| `venus_radar_terrain` | 가로 5.4, 세로 4.6. 길게 이어진 산맥과 화산암질의 기복을 표현. | 레이더. `RadarSample_01`부터 `RadarSample_32`까지 순서대로 예시 경로 좌표. `RadarTrack_Illustrative`, `RadarPoint_*`는 펄스 단면용 보조 표시. 사용자가 역방향으로 스캔하면 점 순서를 거꾸로 읽는다. 실제 레이더 검산은 별도 자료 사용. |
| `io_hotspot_terrain` | 가로 5.3, 세로 4.6. 황화물 색조와 검은 화산성 분지, 그 안쪽의 발광 균열. | 열화상·광학. `Target_VolcanicHotspot`, `Target_ControlSample` 두 곳을 같은 교육용 범례에서 비교. `HotspotFissure_*`는 발광 지형 모형으로 영상상의 발광 자체는 온도를 뜻하지 않는다. |
| `europa_ice_cutaway` | 가로 5.2, 세로 4.4. 얼음 표면의 교차 균열과 개념적 단면을 보여 준다. | 레이더·광학. `Europa_FracturedIce`, `Target_IceSurface`, `Target_HypothesisFissure`. `Conceptual_*`는 가정한 지층. 액체 인터페이스의 색상·두께·깊이는 임의 설정. 실제 분출 효과는 포함하지 않았다. 가설 보기의 1회 재생 효과는 별도 장면에서 연결한다. |
| `enceladus_south_pole` | 가로 5.3, 세로 4.7. 네 줄의 얼음 균열과 균열에서 올라오는 입자 표현. | 광학·열화상. `Target_TigerStripe_1`~`4`와 `Target_ColdControl`. `ConfirmedPlume_IllustrativeParticles`는 개별 표시할 수 있는 입자 모형. 정적 GLB 입자는 기기에 맞는 절제된 실시간 입자 셰이더로 대체해 움직이게 한다. |

## 과학 출처와 표현 원칙

- 달 크레이터와 금성 레이더 모형은 단면 비교를 위한 절차용 지형이다. 실제 고도 자료가 준비되면 그 자료의 기준면과 단위, 관측일을 등록한 뒤 표본값을 연결한다. [금성 마젤란 관측](https://science.nasa.gov/resource/hemispheric-view-of-venus/)
- 이오의 열점 표현은 실제 관측에서 열점이 있다는 내용을 재현하는 예시이며 화소의 RGB와 실제 온도를 연결하지 않는다. [이오 JIRAM 관측](https://science.nasa.gov/photojournal/junos-jiram-captures-hots-spots-on-io/)
- 유로파 단면은 특정 위치의 얼음 두께와 액체 인터페이스를 측정한 결과가 아니다. [Europa Clipper 레이더 REASON](https://science.nasa.gov/mission/europa-clipper/spacecraft-instruments-reason/)
- 엔셀라두스에는 남극 균열에서 분출한다는 관측 근거가 있으며, 이 모형의 모든 위치·시각·분출량은 수업용 설정이다. [카시니의 엔셀라두스 관측](https://science.nasa.gov/mission/cassini/science/enceladus/)
