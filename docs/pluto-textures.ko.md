# 명왕성·카론 표면 지도와 시각 효과

2026-12-02 갱신. 뉴허라이즌스 관측 지도를 바탕으로 앱용 지도를 제작했다. 남쪽의 큰 단색 공백은 주변 지형을 참고한 생성형 이미지 편집으로 보완했다. **현재 배포 지도는 과학 관측 원본이 아닌 교육용 재구성 이미지**다. 원본의 공간 해상도 차이, 관측 공백과 지도 이음새를 아래에 기록한다. 이 앱은 크기·궤도를 압축한 교육용 모형이다.

## 원본과 사용 조건

| 대상 | 원본·크레딧 | 이번에 내려받은 자료 |
|---|---|---|
| 명왕성 | [NASA Pluto Global Color Map, 2017-01-20](https://science.nasa.gov/resource/pluto-global-color-map/). NASA/JHUAPL/SwRI | [JPEG 원본을 4096 px 폭으로 제공하는 NASA 이미지](https://assets.science.nasa.gov/dynamicimage/assets/science/psd/solar/2023/09/p/l/pluto_color_mapmosaic.jpg?w=4096&fit=clip), 4096×2048. MVIC 색상 모자이크다. |
| 카론 | [NASA/JPL PIA19866, 2015-07-30](https://www.jpl.nasa.gov/images/pia19866-global-map-of-plutos-moon-charon/). NASA/Johns Hopkins University Applied Physics Laboratory/Southwest Research Institute | [JPL JPEG](https://d2pn8kiwq2w21t.cloudfront.net/original_images/jpegPIA19866.jpg), 9520×4760. LORRI의 흑백 원통 투영 글로벌 지도다. USGS 지도의 접근 제한에 대비해 같은 임무의 공식 JPL 자료를 채택했다. |
| 색 비교 | [NASA True Colors of Pluto](https://science.nasa.gov/resource/true-colors-of-pluto/), [True Colors of Charon](https://science.nasa.gov/resource/true-colors-of-charon/). NASA/Johns Hopkins University Applied Physics Laboratory/Southwest Research Institute/Alex Parker | 2018년 재보정 MVIC 자연색 원반 사진은 색 비교용이다. 구 전체 지도처럼 직접 감싸지 않았다. |
| 연무 비교 | [NASA Blue Rays](https://science.nasa.gov/resource/blue-rays-new-horizons-high-res-farewell-to-pluto/) | 역광에서 드러나는 낮은 채도의 청색 가장자리를 참고했다. |

배포본에 이미지 크레딧과 가공 내역을 유지한다. 재사용 조건은 제공 기관의 정책을 따른다. [NASA 이미지·미디어 이용 정책](https://www.nasa.gov/nasa-brand-center/images-and-media/) · [JPL 이미지 이용 정책](https://www.jpl.nasa.gov/jpl-image-use-policy/)

## 투영과 방향

| 속성 | 명왕성 | 카론 |
|---|---|---|
| 앱용 투영 | 위도 +90°~−90°, 경도 360°인 2:1 등거리 원통 지도 | 동일. JPL은 simple cylindrical라고 명시 |
| 북쪽 | 이미지 위쪽 | 이미지 위쪽 |
| 중앙 경도 | 180°E인 대카론 반대쪽 반구 기준. 중앙 스푸트니크 평원과 주변 하트를 확인 | 0°E. JPL이 명왕성을 향하는 방향이라고 명시 |
| 양의 경도 | 이미지 오른쪽이 동경 증가 | 이미지 오른쪽이 동경 증가, −180°~+180° |
| Three.js 기준 | SphereGeometry, 기본 UV | 동일 |
| 텍스처 설정 | `flipY=true`, U 반복, V 가장자리 고정, `offset.x=.75`, `offset.y=0` | `flipY=true`, U 반복, V 가장자리 고정, `offset.x=.25`, `offset.y=0` |
| 모형 로컬 축 | +Z가 카론을 향함, +Y가 상호 궤도면 위쪽 | +Z가 명왕성을 향함, +Y가 상호 궤도면 위쪽 |

물리 자세 quaternion에 지도 회전을 더하지 않는다. 지도 오프셋을 사용하므로 물리 계산의 +Z 대면 방향과 지형 경도를 분리할 수 있다. `src/pluto-visuals.js`는 비동기 교체된 텍스처에도 같은 설정을 적용한다. 하트 관측 앵커는 전체 톰보 영역의 시각적 중심 부근인 190.8°E, 12.6°N을 채택했다. 이는 공인 지명 좌표가 아니라 해당 모자이크의 구도용 앵커다. 로컬 방향은 `(-.182869,.218143,-.958631)`이며 `PLUTO_LANDMARKS.heartLocal`로 공유한다. 하트 전체와 서쪽 스푸트니크 평원은 같은 지명으로 취급하지 않는다.

## 최초 가공 내역과 한계 (2026-12-01)

1. 원본 방향과 2:1 비율을 유지한 채 Lanczos로 2048×1024, 표준 1024×512를 만든다. 고도 자료를 추정하거나 색 밝기를 범프 높이로 사용하지 않는다.
2. 남쪽 끝과 연결된 검정 공백만 열별로 찾는다. 하반구에서 RGB 최대값 18 미만인 맨 아래 연속 구간을 관측 공백으로 분류하고 경계만 약하게 완화했다. 관측된 어두운 적도 지형이나 카론 북극을 검정이라는 이유로 제거하지 않았다.
3. 공백은 무늬 없는 중립색으로 채웠다. 명왕성 RGB(125,119,112), 카론 RGB(122,122,120)이다. 2K 처리 단계의 공백 면적은 각각 약 30.108%, 35.222%다. **그 부분은 실제 관측된 표면을 나타내지 않는다.** [NASA는 남쪽의 검정을 관측 당시 어둠에 가린 영역이라고 설명한다](https://www.nasa.gov/missions/new-horizons-unveils-new-maps-of-pluto-charon-on-flyby-anniversary/).
4. 카론 지형의 기본 밝기는 JPL 흑백 관측을 보존했다. 북위 40° 이상에서 어두운 관측 지형에만 NASA 색 사진을 참고한 약한 적갈색 색조를 적용했다. 위도와 원본 명도에 따라 강도를 높이고 RGB를 최대 `(1.18,.973,.91)`배 했다. 이는 **정밀 MVIC 색 재투영이 아닌 설명용 색상 재구성**이며 협곡·충돌구를 새로 그리지 않는다. 정밀 과학 색 지도와 구분해야 한다.
5. WebP 표준 품질 85, 고화질 89로 저장했다. 전역 색 과장이나 임의의 극관·충돌구·노이즈를 추가하지 않았다.

## 남쪽 공백 보완 (2026-12-02)

사용자가 보고한 큰 회색 영역은 메시나 조명 오류가 아니라 위 최초 가공의 단색 공백이었다. 기존 2K 지도 각각을 참조하여 내장 이미지 생성 편집으로 명왕성의 얼음 평원·갈색 지형, 카론의 회색 얼음·암석 지형을 남쪽으로 연결했다. 실제 미관측 지형의 발견이나 복원 결과로 해석하지 않는다.

- 전체 2:1 투영, 위·아래 방향, 명왕성 하트의 구도와 카론 협곡·북극의 배치를 편집 제약으로 사용했다. 원본과 픽셀이 완전히 같은 편집은 아니며 이미 관측된 부분에도 질감·명도 차이가 생긴다. 정밀 위치·색·고도 측정에는 사용하지 않는다.
- 생성 결과는 각각 1774×887이다. 배포 규격을 유지하기 위해 Lanczos로 2048×1024와 1024×512에 맞추고, 기존과 같은 WebP 품질 89/85로 인코딩했다. 이는 파일 규격이며 관측 해상도나 추가 실제 세부 정보를 뜻하지 않는다.
- 하트 앵커와 `offset.x`, 구체 UV, 물리 자세, 공전·자전·상호 조석 고정 코드는 변경하지 않았다. 로딩과 GPU 텍스처 해상도도 기존 두 단계다.
- 이미지 하단 15% 구간의 픽셀 채널 표준편차는 명왕성 약 21.84·카론 약 7.74로, 기존 단색 영역 대신 지형 질감이 생겼다. 자연스럽게 회색인 카론은 단순히 회색 픽셀 수만으로 공백을 판정하지 않는다.
- 카론의 극점에서 경선 방향 주름이 한곳으로 몰리는 모양을 줄이기 위해 마지막 위도 구간의 세부 대비를 서서히 낮추는 추가 편집을 적용했다. 공백 경계를 다시 만들지 않고 부드러운 극지 표면으로 연결했다.
- 관측 패널과 출처 설명에 미관측 영역이 주변 지형을 참고한 시각화임을 명시했다. 전체 생성 요청문은 [프롬프트 기록](pluto-surface-completion-prompts.json), 검수 결과는 [보완 작업 기록](pluto-surface-completion.ko.md)에 보관한다.

## 현재 배포 파일

| 파일 | 해상도 | 바이트 | SHA-256 |
|---|---|---:|---|
| `public/assets/system/tex/pluto.webp` | 1024×512 | 106,372 | `ef576c77e08ae39ca49ffc23f94acabaa0c07f2cc69ffc27d87df57c9f875ab6` |
| `public/assets/system/tex/charon.webp` | 1024×512 | 52,806 | `7606b6cf588b58d5b4340ccd0d63c880a6a13b193e1a00b0bb7827aa01920e62` |
| `public/assets/pluto/2k_pluto.webp` | 2048×1024 | 387,832 | `b370e97d54f800c981cc9cf1a73def6ad8b66a6750f72ad833d85bd22f6d0f66` |
| `public/assets/pluto/2k_charon.webp` | 2048×1024 | 161,896 | `30ff2509ee194611eba5ece512077877cb7beac747bb6ddd7510cf1bef6fc2f6` |

표준 두 파일은 159,178바이트(약 155.4KiB)로 기존 400KiB 예산 이내다. 고화질 경로의 파일 해상도는 2K다. 전체 mipmap을 포함한 RGBA8 예상 용량은 표준 한 장 약 2.67MiB, 2K 한 장 약 10.67MiB로 종전과 같다. 전송 바이트는 지형 질감 증가로 늘었지만 렌더 배치나 샘플러를 추가하지 않았다.

## 시각 효과 계약

- `createPlutoVisuals({plutoMesh,charonMesh,system})`는 자체 프레임 루프를 만들지 않는다. 기존 루프에서 `update(camera,height,{haze,barycenter,orbits,visible})`를 호출한다.
- 태양 궤도선은 수학 모듈의 타원 표본 256개를 그대로 쓰며 태양에 대한 월드 좌표에 둔다. 공통 중심 표식과 두 상호 궤적은 기본 숨김이며 매 프레임 시스템의 같은 중심을 따른다.
- 명왕성 연무는 1.04R 단일 셸이다. 깊이 검사는 켜고 깊이 기록은 끄며, 표면의 올바른 월드 법선과 해당 천체에서 태양으로 향하는 방향을 사용한다. 투영 지름 24px 이하에서 숨고 24~64px에서 완화한다. 전경 불투명 천체·우주선의 깊이를 따른다.
- 두 신규 재질만 로컬 일조 보완을 받는다. 기존 광원과 다른 천체의 재질을 바꾸지 않는다. 낮쪽 지도와 밤쪽의 약한 가시성을 유지하며, 비동기 map 교체는 계속 사용할 수 있다.
- 시각 가이드와 연무는 선택·충돌 대상에 포함하지 않는다. 표시 토글은 수학 시간, 천체 위치, 기체 상태를 변경하지 않는다. `dispose()`는 자신이 만든 기하·재질과 셸만 해제하고 원래 재질 훅을 복구한다.
