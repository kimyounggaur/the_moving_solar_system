# 관측 오버레이와 물리 실험 에셋

자산의 좌표·색·형상은 교육용 표현에 맞춘 로컬 좌표입니다. 관측값으로 사용하기 위해서는 설계서의 별도 계산 모델과 자료 레지스트리를 연결합니다.

## 연결할 GLB

| 모델 ID | 런타임 적용 |
|---|---|
| gravity_drop_rig | 낙하 실험 디오라마. 설치 바닥 Z≈0(Blender), glTF Y≈0. TestMass.animate_position 노드의 위치를 물리 고도에 대응합니다. 동봉 ExampleDrop_visual_only 클립은 시연 동작입니다. 실제 실험의 시간은 별도 물리식으로 계산하고 클립의 2.4초 길이를 중력가속도로 해석하지 않습니다. |
| gravity_test_mass | 같은 물체 조건을 강조하는 금속구. 애니메이션이 없는 단독 오브젝트. 지름 약 0.83 모형 단위입니다. |
| observation_reticle | 중앙과 4방향 눈금이 있는 입체 조준표. 화면 오버레이에서는 아래 HUD PNG가 효율적입니다. glTF XZ 평면에 놓인 모델이므로 법선을 카메라 방향으로 맞춥니다. |
| radar_echo_visual | 송신/수신 펄스 링, 표면 표식, 송수신기를 개별 이름으로 구분한 설명용 모형. 색을 구분해 순차적으로 가시성을 조절합니다. 실제 레이더 지연은 왕복 거리 계산과 별도로 표시합니다. |
| solar_channel_comparison | 가시광과 극자외선의 개념적 외관을 나란히 배치한 합성 모형입니다. glTF X<0의 가시광 구체와 X>0의 EUV 구체, EUV_schematic_arc 노드들을 개별 제어할 수 있습니다. 실제 SDO 영상과 관측 파장별 보정 계측값은 별도의 출처가 확인된 자료로 로드합니다. |
| jupiter_optical_globe | 적도 띠와 대적점 관찰을 위한 표면 지도 포함 구체. 반지름 1 로컬, 극 반지름 0.935. 움직이는 태양계 기준본의 기존 지도에서 축소한 색 표현. 표면 위치·텍스처 자세의 정합을 확인한 뒤 광학 표적을 연결합니다. |

## PNG 텍스처와 마스크

| 이름 | 크기 | 적용 방법 |
|---|---:|---|
| optical_reticle_hud.png | 2048×2048 | 투명 화면 조준경. CSS/Canvas/Sprite에서 축소. 숫자와 대상명은 DOM. |
| thermal_relative_lut.png | 1024×64 | 상대 열 신호 0~1→sRGB 색. 가로로 0=차가운 표현, 1=밝은 표현. 절대온도 보정 미포함. |
| invalid_data_hatch.png | 128×128 | 미지원·결측에 반복 표시. 차가운 색과 분리. |
| beam_soft_disc.png | 1024×1024 | 흰색 RGB + 방사형 알파. 셰이더의 색을 입히고 빛 번짐 한 겹에 사용. |
| particle_streak.png | 1024×256 | 진행 방향 +X, 앞부분 밝고 뒷부분으로 가늘어지는 잔상. 장면 셰이더에서 각 스트릭마다 회전·길이 변형. |
| icy_plume_alpha.png | 1024×1024 | 아래쪽이 분출 뿌리, 위로 갈수록 확산·감쇠. 싱글 프레임의 교육용 알파 마스크. 유로파에서는 명시적 재현 중에만 활성화. |
| radar_ring_mask.png | 512×512 | 반사 펄스용 링 스프라이트. 시간에 따른 반경과 알파는 런타임에서 조절. |
| sample_point_mask.png | 256×256 | 지표 관측 지점 또는 그래프 표본 포인터. |
| jupiter_albedo.png | 2048×1024 | Solar System Scope 목성 지도 기존 앱 파생본을 2K로 축소한 RGB 텍스처. |
| sun_visible_model_albedo.png, sun_euv_model_albedo.png | 각 2048×1024 | 창작 절차적 가시광·EUV 시각화. 태양 표면 무늬와 구조의 개념 예시로 사용. |

마스크는 색과 알파를 분리해 음영·노출·품질 단계에 상관없이 같은 표본 의미를 유지합니다. 셰이더에서 알파를 스칼라로 읽을 때 색 공간 변환 영향을 받지 않도록 별도 alpha 채널을 사용합니다.

## 근거와 크레디트

- 목성 지도는 Solar System Scope의 Creative Commons Attribution 4.0 표기를 따릅니다. 기존 앱의 4K 지도에서 리샘플링 후 PNG 변환. [텍스처 및 이용 조건](https://extension.solarsystemscope.com/textures/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [기준본 데이터 출처](https://github.com/kimyounggaur/the_moving_solar_system/blob/5c7788e7d58ebf2732fcb6288e3cd38f21d86ad4/src/data.js)
- 가시광/EUV 합성 모델의 교육 설명과 실제 자료는 [NASA SDO 관측 채널](https://sdo.gsfc.nasa.gov/data/)에서 확인합니다. 모형에는 특정 관측일·파장·정량 신호의 검출 사실을 부여하지 않습니다.
- [NASA Glenn 자유낙하 설명](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/motion-of-free-falling-object/) · [JPL 물리 상수](https://ssd.jpl.nasa.gov/sats/phys_par/)

