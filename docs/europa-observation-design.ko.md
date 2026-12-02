# 움직이는 태양계 — 유로파 얼음 균열·가능한 분출 재현 3D 상세 설계서

| 문서 정보 | 내용 |
| --- | --- |
| 버전 | v1.0 · 2026-12-02 · 개발 착수용 |
| 적용 프로젝트 | [kimyounggaur/the_moving_solar_system](https://github.com/kimyounggaur/the_moving_solar_system) |
| 운영 사이트 | [움직이는 태양계](https://the-moving-solar-system.vercel.app/) |
| 소스 기준 | 확인한 원격 main `728536eb6b8a17be4b6a383c651c20a465736562`; 실제 착수 시 최신 main 재확인 |
| 기술 | Vite, ES modules, Three.js 0.180 계열, 기존 WebGL 렌더러·OrbitControls·비행 HUD |
| 상위 기획 | [유로파의 얼음 균열과 분출 가설 관측](https://app.notion.com/p/42a1a103f482818c99d1e1634fd39582) |
| 작업 범위 | 기존 유로파 표면 개선 → 균열 추적 관측 → 가설 재현 → 통합·검수 |
| 유의 | 이 문서는 설계서이며, 수치·파일명은 구현 목표값이다. 아직 기능 구현이나 운영 배포를 수행한 것은 아니다. |

## 1. 제품 목표와 완료 정의

### 1.1 핵심 문장

**“유로파 | 얼음 틈에서 무엇이 나올까?”**

목성을 배경으로 밝은 얼음 표면을 감싸는 적갈색 균열을 따라 이동한다. 일반 탐험에서는 균열과 능선만 관찰한다. 학습자가 가설 보기를 명시적으로 켜고 분출 재현을 누르면, 지도 위의 한 예시 틈에서 좁고 옅은 물질 기둥이 잠시 솟고 확산된 뒤 사라진다. 학습자는 실제로 검출한 증거와 아직 확인되지 않은 설명을 구별할 수 있다.

### 1.2 학습 성취 목표

- 유로파가 목성의 얼음 위성임을 관측 화면으로 이해한다.
- 표면에 길고 복잡하게 교차하는 띠·균열·능선이 있음을 발견한다.
- 수증기 검출이 모든 균열에서의 분출이나 특정 지하 바다와 연결된 분출이 확인된 것을 뜻하지 않음을 설명할 수 있다.
- 엔셀라두스의 관측된 남극 분출과 유로파에서 탐색 중인 분출 가능성을 비교한다.
- 시뮬레이션의 압축된 크기·거리·재생 시간이 실제 측정값과 다름을 이해한다.

### 1.3 범위

| 포함 | 제외 |
| --- | --- |
| 기존 유로파 지구본의 지도·질감·동주기 자전 개선 | 새 천체 중복 등록 |
| 목성을 실제 장면의 위치에서 바라보는 표면 근접 관측과 균열 추적 카메라 | 목성을 배경 2D 사진·복제 메시로 가짜 배치 |
| 한 곳의 예시 균열에서 단발성 분출 시각화 | 상시 분출, 일정 간격 자동 분출, 무작위 자연 분출 |
| 가설 표시·재현·멈춤·다시 보기, 교육 정보 | 관측된 분출 지점 지도처럼 가상 위치 홍보 |
| PC·모바일·저사양·모션 감소·실패 처리·원상 복귀 | 유로파 착륙 게임·물리적 우주선 충돌 개편·바다 단면·생명체·해양 탐험 |
| 기존 시스템과 동일한 배포/QA 체계 | 이오·가니메데·칼리스토·토성 위성·혜성 동작의 임의 변경 |

### 1.4 완료 정의 (Definition of Done)

- [ ] 유로파 선택·공전·크기·비행 접근·기존 바로가기 정상.
- [ ] 새 지도는 출처, 투영, 방향, 결측 처리, 색 처리와 해상도가 기록되며 근접 관찰에서 얼음 균열이 읽힘.
- [ ] 표면의 동일한 로컬 좌표가 지도, 경로, 예시 분출 시작점, UI 표식에 쓰임.
- [ ] 관측 경로에서 실제 목성을 지평선 방향에 볼 수 있고 카메라가 얼음 구체 내부로 통과하지 않음.
- [ ] 새로 진입한 모든 세션에서 가설 OFF, 실제 분출 입자 수 0. 명시적 조작 후에만 한 번의 모션.
- [ ] 6초 재생 종료 뒤 효과 없음, 다시 재생은 오직 사용자 입력, 중지·종료·탭 숨김 처리 정상.
- [ ] 가설 안내는 재현 중·일시정지 중·모바일에서도 누락되지 않음. 장소·시간·규모 예시임을 표시.
- [ ] 종료 시 시점·우주선 목표·조작·가시성·패널 초점을 복원. 새 선택 입력은 복원보다 우선.
- [ ] 자동 테스트·빌드·실제 브라우저 관측 QA·성능 평가 후 회귀 검사 통과.
- [ ] 아직 검증하지 못한 환경 및 데이터 제한을 인수 문서에 명확히 기록.

## 2. 과학 내용, 관찰 색과 내레이션

### 2.1 표현 수준의 구분

| 주제 | 관측 근거 / 현재 해석 | 화면 문구·시각화 원칙 |
| --- | --- | --- |
| 얼음 표면 | 갈릴레오 등의 관측에 밝은 얼음 지형, 길고 교차하는 적갈색 띠와 능선이 나타난다. | 자료에 나타나는 대규모 지형을 유지한다. 색 보정 및 미세 질감은 설명용이다. |
| 적갈색 물질 | 얼음 이외의 물질이 섞인 영역으로, 정확한 조성에 불확실성이 있다. | 특정 붉은 균열을 바다와 연결된 구멍·활화산이라고 단정하지 않는다. |
| 내부 바다 | 여러 관측이 얼음 지각 아래 전 지구적 액체 바다의 가능성을 강하게 뒷받침한다. | 지하 바다 가능성을 소개하되 이번 범위에서 실제 바다·분출 경로를 그리지 않는다. |
| 수증기 검출 | 2019년 발표된 켁 천문대 연구는 유로파 상공에서 수증기를 직접 검출했다. 허블·갈릴레오 자료에도 가능한 분출의 단서가 있다. | ‘수증기 검출’과 ‘가능한 분출’은 별개 문장으로 표시한다. |
| 분출의 위치·빈도·규모 | 개별 균열의 활동과 시간·크기·정확한 기원이 확인되지 않았다. | 고정 예시 위치 1개는 설명용이며 관측에 의해 확인된 분출구가 아니다. 6초는 영상의 길이이며 실제 주기가 아니다. |
| 물질의 가시성 | 물의 기체 자체가 지구의 흰 수증기 구름처럼 보이는 것은 아니다. | 희박한 산란을 표현한 반투명 청백색 점과 안개는 가능한 분출 물질의 교육 시각화다. 입자 성분·비율을 확정하지 않는다. |
| 엔셀라두스 비교 | 카시니가 엔셀라두스 남극 분출을 관측했다. 유로파에서 같은 상시 분출을 가정하면 안 된다. | 가설 모드의 기본 OFF, 수동 단발 재현, 고정 안내문이라는 UX 차이를 유지한다. |

### 2.2 정확한 사용자 노출 문구

**천체 상세 — 소개**

> 유로파는 목성의 얼음 위성입니다. 밝은 얼음 표면에 길게 이어진 적갈색 균열과 능선이 보입니다. 얼음 아래에 액체 바다가 존재할 가능성을 뒷받침하는 관측이 있습니다. 2019년에는 유로파 상공에서 수증기가 검출되었지만, 개별 균열의 분출 여부나 발생 빈도와 규모는 아직 확인되지 않았습니다.

**일반 표면 관측**: “관측 자료를 참고한 얼음 표면 · 색·지형의 미세한 강조 및 크기·거리·시간은 학습용”

**가설 보기 ON**:

> 가능한 분출 재현 · 가설\
> 수증기 검출은 관측 사실입니다. 이 균열은 설명을 위한 예시이며 실제 분출 위치·시기·빈도·규모는 미확인입니다. 색·크기·재생 시간은 학습용입니다.

**재현 중 접근성 상태**: “가설 재현 중”, “가설 재현 일시정지”, “재현 종료 · 다시 보기 가능”

**버튼 용어 금지 예시**: 실제 간헐천 감지, 발견된 분출구, 분출 주기 예측, 활발한 유로파 화산, 생명체가 거주하는 내부 바다.

### 2.3 참고 출처

| 자료 | 적용 |
| --- | --- |
| [NASA Europa Facts](https://science.nasa.gov/jupiter/jupiter-moons/europa/europa-facts/) | 위성 특징, 동주기 자전, 얼음·바다·수증기 및 분출 가능성 |
| [NASA Scientists Confirm Water Vapor on Europa](https://science.nasa.gov/missions/europa-clipper/nasa-scientists-confirm-water-vapor-on-europa/) | 2019년 공개된 켁 직접 검출; 17회 관측 중 한 번 검출되었다는 결과를 실제 분출 빈도 통계로 사용하지 않음 |
| [NASA Are Water Plumes Spraying from Europa?](https://www.nasa.gov/missions/are-water-plumes-spraying-from-europa-nasas-europa-clipper-is-on-the-case/) | 분출의 존재·거동 불확실성 및 엔셀라두스와 차이 |
| [NASA Europa’s Frozen Surface](https://science.nasa.gov/science-research/europas-frozen-surface/) | 표면의 긴 선형 균열·능선, 갈릴레오 색상 참고 |
| [NASA Reddish Bands on Europa](https://science.nasa.gov/resource/reddish-bands-on-europa/) | 얼음과 적갈색 띠의 상대적 색 대비 참고 |
| [NASA Europa Clipper Mission FAQ](https://science.nasa.gov/mission/europa-clipper/mission-faq/) | 과학 목표와 분출 탐색 |
| [USGS Europa Voyager–Galileo SSI Global Mosaic 500m](https://astrogeology.usgs.gov/search/map/europa_voyager_galileo_ssi_global_mosaic_500m) | 전역 지도 후보, 원본 투영·해상도·결측 기록 |
| [USGS Photogrammetrically Controlled Galileo Mosaics](https://astrogeology.usgs.gov/search/map/photogrammetrically_controlled_galileo_image_mosaics_of_europa) | 실제 국지 지형 검토와 경위도 정렬 참고 |

자료를 실제로 가져오는 개발 단계에는 파일의 출처와 크레딧·사용 조건을 다시 확인한다. NASA의 단일 반구 사진을 그대로 전역 경위도 지도에 늘려 붙이지 않는다. USGS의 전역 자료도 위치마다 원 관측 해상도가 다르고 남위 83° 이남 등 결측이 있다. 화면에 관측하지 못한 세부 지형을 높은 해상도로 발명하지 않는다.

## 3. 사용 흐름과 연출 콘티

### 3.1 일반 탐험

1. 기존 **탐험 시작** 후 조종석을 사용한다.
2. 천체 목록에서 목성 위성을 펼치고 유로파를 고른다. 기체 목표 정보와 방향 유도는 기존대로 작동한다.
3. 가까이 다가가면 밝은 얼음, 적갈색 선형 지형, 교차 띠가 선명해진다. 분출은 없다.
4. 천체 정보에는 **균열 따라 보기**와 **분출 가설 안내**를 제공한다. 둘 모두 명시적인 관측 진입 버튼이다. 안내로 직접 들어와도 분출은 OFF 상태다.
5. 일반 모드에서 유로파를 선택하거나 공전 배속을 바꾼 것만으로 입자나 가설 UI가 활성화되어서는 안 된다.

### 3.2 균열 따라 보기 (관측 씬)

| 구간 | 연출 | 길이(권장) | 조작 |
| --- | --- | --- | --- |
| A. 접근 | 일반 장면에서 표면 사선 목표로 카메라 이동 | 0.6~0.9초 | 중지·모션 감소 시 즉시 |
| B. 지평선 맞춤 | 얼음 지표 앞쪽, 갈색 균열, 지평선 너머 목성 | 1.0초 이내 정렬 | 경로 재생 시작 여부를 선택 |
| C. 균열 추적 | 긴 균열을 옆에서 낮은 각도로 따라가며 카메라 전진 | 8~12초(기본 10초) | 일시정지·다시 보기·드래그 |
| D. 교차 지형 | 적갈색 띠와 밝은 얼음의 경계, 교차하는 지형 정리 | 종료 프레임 유지 | 자유 확대/회전 또는 가설 보기 |
| E. 분출 예시 | 사용자가 가설 ON 후 재현하면 지도상 예시점으로 맞춤, 1회의 분출 | 6초 | 정지·재생·다시 보기 |
| F. 복귀 | 관측 종료 후 이전 조종/자유 관측 상태 | 0~0.7초 | 새 천체·시점 선택으로도 종료 |

위 표의 카메라 이동 구간은 방송용 컷이 아니라 동일한 태양계 장면에서 카메라만 이동시키는 연출이다. 시작·종료로 기체 위치를 관측 카메라 위치로 쓰지 않는다. 기본으로 안전한 정지 프레임에서 시작하고 경로 재생은 사용자 선택으로 진행한다.

### 3.3 화면 우선순위

- 화면 대다수는 3D 장면이다. 유로파 표면 위 적갈색 균열을 가장 먼저 읽게 한다.
- 목성은 우주 배경에 원반·띠·대적점 등 기존 텍스처에서 나타나는 정보를 사용한다. 태양광에 따른 쉐이딩은 기존 장면을 따른다.
- 맑은 얼음 표면과 우주 공간의 경계를 유지한다. 지구 대기처럼 파란 하늘이나 연무를 화면 전체에 추가하지 않는다.
- 가설 OFF일 때 균열 주변에 안개, 광원, 광택 점멸 같은 분출 암시 없음.
- 가설 ON일 때에도 예시 지점에 표시만 있고 자동 재생하지 않는다. 분출 재현이 시작되면 안내문과 함께 낮고 옅은 모션이 보인다.
- 라벨은 표면을 가릴 정도로 많지 않게 유지한다. 예시 지점 1개, 유로파·목성 이름(필요할 때) 정도만 사용한다.

## 4. 0단계 — 기존 코드 분석, 착수 기준과 비교 기록

### 4.1 기존 구현의 확인 결과

| 기존 구조 | 확인한 사실 | 확장 방향 |
| --- | --- | --- |
| `src/data.js` / `MOONS_MINOR` | 유로파는 `id:'europa', of:'jupiter', R:0.22, D:8.2, T:4, tex:'europa'` | 동일 id·목록 위치·모형 치수로 유지, 천체 정보와 프리셋 확장 |
| `src/flight-bodies.js` | `minorMoonConfig`는 기본 정보에 달 데이터 오버라이드를 합친다. | 유로파 전용 설명·출처·tier·highlight·tidallyLocked 데이터 추가 |
| `src/app.js` 위성 초기화 | 일반 위성은 32×24 구, 표준 텍스처 직접 로드. 엔셀라두스는 64×48 구·별도 지도 요청. | 유로파에 한정하여 지오메트리 및 선택형 지도 관리 |
| `src/app.js` / `applySceneTime` | minor moon carrier와 자체 Y 회전을 같은 공전 각으로 갱신한다. tidallyLocked는 자체 회전 생략. | 유로파 carrier에 의한 동주기 회전, 고정 지도 오프셋 검증 |
| `src/textures.js` | get/urlFor/loadSelected/prune 캐시, 해상도 URL, 티켓 처리 | 유로파 알베도 tiers와 선형 데이터 맵을 경로별 관리 |
| `src/app.js` / `setSolo` | 선택 위성과 모행성은 보존, 외부 천체/스캔/카메라 오프셋 제어 | 유로파 관측에서 목성 렌더를 명시적으로 보존, 기타 임시 숨김 상태 복구 |
| `src/app.js` / `select`, `runHighlight`, `observeBody` | 천체 선택·관측 진입·카메라 프리셋 진입점 | 유로파 프리셋과 관측 세션 교차 종료 추가 |
| `src/enceladus-observation.js` | 표면 기준 카메라, 로컬 시계, UI 조작, 종료 구조 | UI 패턴·좌표 변환·안전 화면 프레임의 참고 |
| `src/enceladus-plume.js` | 실제 관측된 남극 분출원과 지속적 제트 렌더 | 버퍼/셰이더·품질 조절 기술만 참고하고 위치·주기·수치 공유 금지 |
| `src/comet-observation.js` | 별도 관측 세션과 상태 복원, 카메라/시간 관리 | 스냅샷·교차 관측·오류 복구 패턴 활용 |
| `src/flight.js`, `ship-view.js`, `flight-hud.js` | 기체 이동·카메라·충돌·대상 정보 | 유로파 선택 회귀 테스트, 관측 카메라와 기체 좌표 분리 |
| `scripts/*-observation-qa.mjs` / `tests/*.test.js` | Node 단위 테스트 및 Playwright 브라우저 QA | 같은 방식으로 재현 가능한 테스트 추가 |

모형 상수는 별도 유지한다. K=1/8, 유로파 반지름 R=0.0275 U, 궤도 반지름 D=1.025 U, 목성 반지름 Rj=0.75 U. 목성과 유로파의 구체 표면 사이 단순 간격은 약 0.2475 U다. 실제 천문학적 크기/거리와 일치하는 값이 아니다. 이 압축은 목성이 매우 크게 보이므로 실제 장면과 UI에 맞춘 프레이밍이 필요하다.

### 4.2 실행 전 기준선

```bash
git status --short
git fetch origin main
git rev-parse origin/main
git log -5 --oneline
npm ci
node --test
npm run build
```

작업 디렉터리에 사용자의 선행 수정이 있으면 덮어쓰거나 초기화하지 않는다. 기준 main에서 기능 개발 브랜치(예: `feat/europa-fissure-observation`)를 만든다. 필요한 변경만 단계별 커밋한다. 위 명령은 승인 없는 외부 배포 또는 무조건 main 병합 명령이 아니다.

### 4.3 기준 화면 확보

| ID | 캡처 |
| --- | --- |
| B01 | 전체 태양계와 천체 목록, 목성 위성 목록 |
| B02 | 일반 유로파 전체/근접 화면 및 기존 텍스처 밝기·경계 |
| B03 | 조종석에서 유로파 목표 추적, 1·2·3·4 시점 |
| B04 | 엔셀라두스 분출 및 E 고리 보기 |
| B05 | 혜성 두 꼬리, 지구 자기권, 태양풍 스캔 |
| B06 | 토성 고리·해왕성 고리 근접, 명왕성/카론 |
| B07 | 모바일 390×844, 소형 320×568, 가로 844×390의 일반 탐험 |

테스트 시 Vite 개발 서버와 프로덕션 빌드 preview를 구분한다. 콘솔 경고·404, 단위 테스트 개수/실패, 프레임 통계(렌더 호출·삼각형·텍스처)와 해상도/DPR/품질/시간값을 함께 남긴다.

**0단계 승인 게이트 G0**: 기준 빌드 성공, 테스트 결과와 실패 원인 기록, 기존 유로파 지도·UV 방향 및 화면 확보, 자산/거리/관측 상태에 대한 확인. 기준선에 이미 실패가 있는 경우 새 기능과 구분하고 해당 회귀를 임의로 숨기지 않는다.

## 5. 1단계 — 얼음 표면 데이터와 3D 에셋

### 5.1 에셋 설계 목록

| 파일 후보 | 크기 | 색공간 | 연결·용도 | 목표 전송 용량 |
| --- | --- | --- | --- | --- |
| `public/assets/system/tex/europa.webp` | 1024×512 | sRGB | 기본 전체 장면, 기존 68,052 B 원본 유지 또는 검증된 파생본 | ≤220 KiB |
| `public/assets/europa/2k_europa.webp` | 2048×1024 | sRGB | high/모바일 권장 근접 알베도 | ≤650 KiB |
| `public/assets/europa/4k_europa.webp` | 4096×2048 | sRGB | ultra·지원 기기 근접 알베도 | ≤1.8 MiB |
| `public/assets/europa/2k_europa_normal.webp` | 2048×1024 | 선형/NoColorSpace | 선택적 미세 질감, 표면 측정 높이 아님 | ≤480 KiB |
| `public/assets/europa/1k_europa_roughness.webp` | 1024×512 | 선형 | 선택적 반사 미세 변화. metalness=0 | ≤150 KiB |
| `docs/europa-assets.ko.md` | 문서 | - | 원본 URL·크레딧·재투영·색 가공·결측·해시 |
| `src/europa-landmarks.js` | JS | - | 지도 위 균열 경로·예시점 및 자료 태그 |

normal/roughness는 품질이 낮거나 근거가 되는 지도와 정렬이 맞지 않으면 필수 산출물이 아님. 표면 고도화의 필수 산출물은 검증된 색 지도와 균열 가독성, 경위도 정렬, 정확한 출처다. 4K 파일이 없는 상태에서 4K 버튼·품질 성공을 가장하지 않는다. 원 자료가 저해상도인 곳에 초해상도 알고리즘으로 사실처럼 보이는 균열을 발명하지 않는다.

### 5.2 원본 자료 선택과 가공 작업 절차

1. 기존 1024×512 WebP의 크레딧과 라이선스·방향을 저장소 및 기존 자산 출처 문서에서 확인한다. 기존 파일 해시를 기록한다.
2. USGS 전역 지도 후보의 다운로드 페이지·메타데이터·원본 raster 접근을 확인한다. 500m/pixel은 투영된 지도 해상도이고 각 픽셀의 실제 관측 해상도가 같다는 의미는 아님을 메모한다.
3. 원본이 크면 전체 원본은 런타임에 넣지 않는다. 추적 가능한 정보(원본 파일명, URL, 날짜, sha256, 조건)를 남기고 필요한 파생본만 저장소에 추가한다.
4. equirectangular 또는 simple cylindrical 원본에서 전역 2:1 비율을 얻는다. 기준 경도와 경도 증가 방향, 위/아래 극 방향, 이미지 픽셀 좌표 convention을 검증한다. 투영이 다른 사진/지도는 gdal 등으로 올바르게 변환하거나 시각 참고로만 사용한다.
5. 무채색 모자이크에 색상 참고를 적용할 경우 색을 동일 위치에 매핑할 수 있는 자료인지 확인한다. 위치별 색이 확인되지 않는 색조 연출은 ‘교육용 색상 처리’라고 표기한다. 임의로 임무명/색상을 실측이라고 쓰지 않는다.
6. 붉은 갈색 띠와 솟은 능선의 상대적 대비는 유지한다. 밝은 얼음 영역이 과포화 백색 단색으로 뭉치지 않게 히스토그램과 화면 조명을 함께 확인한다.
7. USGS 지도 결측부(예: 남위 83° 이남)는 결측 마스크 또는 검증 가능한 저해상도 지도에서 보완한다. 실제 근거가 없는 보완 영역에는 과장된 지형을 만들지 않고 표면 처리와 해당 사실을 기록한다. 경로·분출 예시점은 결측 영역에 놓지 않는다.
8. UV 좌우 seam은 동일 지형이 자연스럽게 이어져야 한다. 극점의 경도 모든 픽셀 방향이 수렴할 때 과도한 색 줄무늬가 없어야 한다. 경계 평균 RGB차만으로 합격시키지 말고 경도 특정 띠의 연결성을 확대 확인한다.
9. 파생 이미지 1K·2K·4K를 동일한 등록 원본에서 생성한다. 프리셋 이동 및 세 버튼의 지도 교체가 균열 위치를 바꾸지 않아야 한다.
10. Pillow·GDAL 등 사용 도구의 버전과 변환 명령/파라미터, 용량, SHA-256 값을 에셋 문서에 기록한다. 필요하면 재생성 스크립트를 추가한다.
11. 출처 또는 네트워크 접근 불가 시: 기존 지도 기반으로 표면과 카메라를 정상 제공한다. 지도 원본 미확인이나 해상도 부족을 인수 문서에 남기고 선택할 수 없는 상위 품질은 비활성화한다. 상위 지도 검증을 마치지 않은 상태를 ‘관측 자료 기반 4K 완료’로 보고하지 않는다.

### 5.3 텍스처 및 표면 셰이딩 계약

- 기존 `MeshStandardMaterial` 사용: `metalness = 0`, 초기 roughness 0.88~0.96. 반사광은 약하게. 실제 온도나 성분에 따른 물리적 정량 반사 모델이 아니다.
- 알베도는 SRGBColorSpace, normal/roughness/height 계열은 NoColorSpace. 기존 지도 캐시가 같은 URL을 색공간 옵션과 무관하게 공유하는지 확인. 데이터 맵은 독립 URL·독립 텍스처 키 사용.
- 지구본 UV에 맞게 S=RepeatWrapping, T=ClampToEdgeWrapping. mipmap과 anisotropic filtering 사용, 기기 capability 이하(≤8).
- normal의 초기 강도는 `normalScale = (0.12,0.12)` 제안, 검토 상한 0.22. 능선의 굴곡을 미세하게 강조하며 사진 밝기를 실제 고도라고 오인하지 않음. seam, normal 방향(+Y/-Y), 얼음 지형의 경계 일치 확인.
- 실제 메시 반지름과 충돌 반지름은 동일. 임의의 깊은 역지오메트리·높은 돌출·displacement로 물리 경계를 바꾸지 않는다.
- 지오메트리 후보: 유로파만 64×48 segments(기존 32×24의 근접 silhouette 개선), 초고화질에서 필요 시 96×64. 일반 지구본·위성 그룹을 반복 생성하지 않는다.
- 필요 시 관측 세션에서 매우 약한 표면 fill로 암부를 판독할 수 있게 하되 자체 발광하는 얼음으로 보이지 않게. 기존 emissiveMap/색/intensity 또는 광원의 상태를 보관·복원하며 외부 장면 전역 조명값은 변경하지 않는 편을 우선한다.
- 근거리에서 렌더 폭·높이, 텍스처 디코딩, 색 포화, 구체 실루엣, seam 및 극점을 검토한다. 세부 지도 재질은 먼 거리 기본 장면의 GPU 부하를 과도하게 늘리지 않아야 한다.

### 5.4 품질 전환 및 메모리 관리

| 레벨 | 화면 자산 | 사용 규칙 |
| --- | --- | --- |
| standard | 1K 알베도, normal 없음 | 초기 로드, 저사양 및 네트워크 실패 fallback |
| high | 2K 알베도, 필요시 저강도 normal | 선택·근접 관측 시 비동기 활성화 |
| ultra | 4K 알베도, 2K normal(지원 시) | 선택된 관측에서만, capability/성능 통과 시 |
| mobile 제한 | 기본 1K 또는 high 2K, normal 선택적 | 4K 강제 로드 안 함; 기기 제한을 UI 상태에 반영 |

RGBA 미압축 + mipmap을 대략 계산하면 1K→2.67 MiB, 2K→10.67 MiB, 4K→42.67 MiB다. WebP 파일 용량과 GPU 상주 메모리는 다르다. 4K 알베도와 2K normal을 합하면 약 53.3 MiB 이상이 될 수 있다. 모바일 4K와 모든 파생본의 동시 상주를 피하고, 표준 맵 하나를 fallback으로 보존하며 사용하지 않는 고해상도 맵은 참조 카운트 또는 안전한 해제 정책으로 정리한다. 현 renderer의 texture cache 공유를 확인하고 사용 중인 텍스처에 dispose하지 않는다.

- `urlFor('europa', 'standard'|'high'|'ultra')` 실제 파일과 정확히 일치하도록 특별 경로 추가. 존재하지 않는 공통 hires 파일 요청 금지.
- `loadSelected` 또는 별도 유로파 지도 관리자에서 quality/selection/session generation을 캡처한다.
- 수신 시 현재 품질과 세대가 맞으면 한 번에 알베도와 normal/roughness 적용. 늦게 온 4K가 standard로 되돌린 요청을 덮지 못함.
- 실패한 상세 지도는 표준 텍스처 유지. 작은 사용자 안내와 재시도 제공. 무한 자동 재요청 금지.
- 가설 재현 자원/카메라가 지도 요청 실패를 이유로 잘못 초기화되지 않도록 지도 관리와 관측 세션을 분리한다.
- `invalidateScene()`으로 capture mode/일시정지 중 로딩 결과도 반영.

### 5.5 시각 품질 허용 기준

- [ ] 밝은 얼음·적갈색 띠가 동시에 읽히며 과도한 색 채도·플라스틱 광택 없음.
- [ ] 1K↔2K↔4K 전환 시 동일 지형의 경계 위치 불연속 없음.
- [ ] 4K 해상도 자체가 자료의 정밀도를 뜻하지 않는다는 출처 설명 있음.
- [ ] 지도 양쪽 seam 및 극점에서 모델에 구멍이나 단색 빈 면, 뚜렷한 세로 잘림 없음.
- [ ] 원본 확인 결과가 부족하면 이를 표시한 fallback 동작.
- [ ] 배포 산출물의 이미지 파일 디코딩·크기·용량·해시 확인.

**G1**: 유로파 표면 기준 캡처와 비교, 지도 provenance, 해상도·UV 검사, 단위 테스트 및 빌드 통과. 실패한 에셋을 다음 단계의 과학적 근거로 사용하지 않는다.

## 6. 2단계 — 동주기 자전, 균열 로컬 좌표, 목성 배경 카메라

### 6.1 자전·공전 계약

유로파는 평균적으로 같은 면이 목성을 향하는 동주기 자전 천체다. 기존 모형의 공전 반경·크기·T는 유지하고 표면의 자세가 공전과 일치하도록 고친다.

- `MOONS_MINOR.europa`에 유로파 전용 `tidallyLocked:true` 및 필요 시 `orbitPhase:0`와 `mapYaw`(고정 지도 방향)를 도입한다. 다른 위성의 기본값을 바꾸지 않는다.
- 기존 코드의 `initialPhase: mc.tidallyLocked ? phaseFor(mc.id) : 0`은 유로파 lock 추가 시 초기 위상이 달라질 수 있다. 유로파에만 기존 0의 위상을 명시하거나 변경의 근거와 화면 차이를 기록한다. 엔셀라두스의 초기 위상은 보존.
- hierarchy: 목성의 기존 공전 frame → 유로파 carrier → 유로파 body mesh (x=D) → 표면 고정 그룹. 유로파 carrier는 모형 공전각만 회전, body는 지도 정렬용 고정 yaw만 유지한다.
- 모형 angular speed는 기존 `orbitAngularSpeed(cfg)`와 같은 2π/(3T)로 정의한다. `T=4`일 때 1배속의 모형 주기가 12초라는 값은 실제 공전 주기가 아님.
- `applySceneTime` 및 `flightBodies.sample`에서 자세·중심·속도가 같은 시간값을 공유한다. 공전 정지/배속 조작에서도 표면의 목성 방향 고정. 일반 자전 토글을 끈 것이 별도의 비물리적 표면 미끄러짐을 만들지 않음.
- 실제 지도 경도 방향과 목성 방향을 메타데이터로 확인한 경우에만 실제 경도 해석을 기록한다. 근거 없는 정렬값을 ‘실제 특정 경도’라고 표시하지 않는다.

### 6.2 좌표계

| 기준 공간 | 원점 및 축 | 쓰임새 |
| --- | --- | --- |
| 월드 | 기존 태양계 장면의 원점, Y-up | 실제 태양/목성/유로파 중심, 조명, 카메라 위치 |
| 목성 carrier | 목성 중심 및 기존 공전 부모 | 유로파 궤도 |
| 유로파 body local | 얼음 구체 중심, +Y 북극, 길이 단위 U | 균열 경로, 카메라, 분출·라벨 시작점 |
| 지도 UV | u ∈ [0,1), v ∈ [0,1], v=1 북극 | 지도 점열과 표면 위치 공유 |
| 화면 CSS 픽셀 | canvas 사각형과 safeRect | UI, 라벨, 화면 경계 및 카메라 프레이밍 |

Three.js 기본 SphereGeometry의 방향을 이용한 UV→로컬 단위 법선:

```js
// 수학 계약 예시: 최종 구현은 기존 표면 매핑 규약과 통일한다.
function uvNormal(u, v, out) {
  const phi = Math.PI * 2 * (((u % 1) + 1) % 1);
  const theta = Math.PI * (1 - Math.max(0, Math.min(1, v)));
  return out.set(-Math.cos(phi) * Math.sin(theta),
                  Math.cos(theta),
                  Math.sin(phi) * Math.sin(theta));
}
```

픽셀 좌표에서 위쪽 y=0인 이미지에 대해서는 픽셀 중심을 기준으로 u=(x+0.5)/W, v=1−(y+0.5)/H를 사용한다. 실제 텍스처의 `flipY`와 GPU 업로드 방향이 이 규약에 맞는지 캡처·단위 테스트로 확인한다. `(u=0,v=.5)`는 -X, `(.25,.5)`는 +Z, `(.5,.5)`는 +X, `(.75,.5)`는 -Z. 규약상 **v=0은 −Y, v=1은 +Y**다. 경도 seam을 넘을 경우 u를 나이브하게 평균하지 않고 단위 벡터의 구면 보간(slerp)을 사용한다.

표면 지점의 로컬 좌표 = R × n. 가설 시작점과 마커의 미세 오프셋 = R × 1.006 × n. 실제 표면 normal이 없는 경우 구체의 반경 법선을 사용한다. shader 그룹을 body의 자식으로 넣을 때 world 변환을 중복 적용하지 않는다.

### 6.3 하나의 지도 데이터로 경로·예시점·표식 연결

제안 파일: `src/europa-landmarks.js`

```js
// 예시 데이터 구조: 실제 u, v는 최종 등록 지도를 보면서 선정한다.
// 추정 숫자를 실제 과학적 분출 위치로 배치하지 않는다.
export const EUROPA_LANDMARKS = Object.freeze({
  mapRevision: 'europa-map-v1',
  route: {
    id: 'europa-fissure-route',
    kind: 'mapped-fissure-illustrative-camera-route',
    source: '최종 자산 출처 ID',
    uvs: [
      /* 관측 지도 위의 실제 지형 중심선을 따라 8~16개 점 */
    ],
    hypothesisPointIndex: null, // 검증 후 점열의 유효 인덱스로 교체
  },
});
```

선정 절차:

1. 최종 지도에서 관측된 긴 적갈색 띠 하나와 주변 교차점이 잘 읽히는 지역을 고른다. 자료 결측 또는 화면의 압축 오류로 생긴 선을 피한다.
2. 동일한 위치가 모든 품질 지도에서 일치하는지 픽셀/UV로 확인한다.
3. 약 20~45°의 구면 호에 해당하는 8~16개 정규화 점으로 경로를 지정한다. 아래 6.4절의 카메라·목성 가시성 제약에 따라 길이를 조정할 수 있다.
4. 예시 분출점은 경로 중 하나의 균열 위 점으로 지정한다. 가설에서만 사용하는 임의 대표 위치이며 특정 탐사선이 분출을 관측한 지점이 아니라는 메타데이터를 함께 둔다.
5. 지도 위에 점열과 프레이밍 점검용 overlay를 생성하여 개발 QA 캡처에 저장한다. 지도에 가상의 새 균열을 그려 넣지 않는다.
6. 경로 데이터와 예시 지점이 같은 mapRevision을 참조하게 하고, 다른 지도 버전이 도입되면 다시 정합성을 검증한다.

단위 테스트로 모든 좌표 유한성, 0≤u<1, 0≤v≤1, 점열 길이, 예시점 인덱스, 연속 각거리, 극단·seam에서도 곡선이 지표를 벗어나지 않는지 확인한다.

### 6.4 저고도 관측 카메라의 기하 설계

목성의 모형 반지름은 0.75 U, 유로파 궤도 반경 약 1.025 U다. 유로파 중심에서 본 목성은 각지름 약 94°로 현재 기본 수직 FOV 50°보다 크게 나타날 수 있다. 따라서 전체 원반을 강제로 한 화면에 맞추는 것이 아니라 **지평선 너머 목성의 띠와 가장자리 일부**를 프레이밍에 활용한다.

- 목성 방향은 매 프레임 실제 중심 위치로 계산한다. 복제 목성이나 사진 배경 사용 금지.
- 선택된 경로의 표면 법선과 목성 방향이 지나치게 같은 방향이면 화면이 얼음에 가려지거나 목성이 정면을 채울 수 있다. 적절한 측면·지평선 방향 후보를 탐색한다.
- 실제 목성 구체의 가시성을 geometry로 확인한다. 예: 카메라에서 목성 중심/표면 실루엣을 향한 대표 여러 ray가 유로파 구체에 가려지는지 검사. 목성 전체가 프레임에 들어올 필요는 없다. 광원·목성 위치를 바꾸지 않고 경로 카메라 각도를 조정한다.
- 초기 관측 고도: 0.004~0.012 U(약 0.15~0.44R). 근접 FOV는 기존 50°에서 시작; 구도 개선이 필요할 때만 46~58° 범위 내 세션 전용 조정.
- 기존 카메라 near≈.002 U 확인. 카메라 위치의 중심 거리 `|eyeLocal| ≥ R + 2 * near`를 항상 보장한다. 현재 기본값이면 R+.004=.0315 U 이상. 실제 near 변경 시 동일 식을 적용한다.
- `controls.minDistance`는 target↔eye의 거리 보장이지 구체 중심↔eye 안전 보장이 아니다. 관측 camera fit, 보간, 드래그, 줌, 핀치 모두에서 별도의 구체 중심 거리 제약을 둔다.
- camera target은 경로 진행 방향 쪽에 있는 다음 표면 점과 지평선 위 방향을 조합. 화면 방향에 따라 최소 거리와 FOV를 계산하며, 얼음을 관통하는 chord 보간 금지.

**권장 수학 구조**

```js
// 개념적 의사코드; 실제 구현에서 임시 벡터를 재사용한다.
const n = evaluateGreatCircleRoute(route, progress);
const d = normalize(projectTangent(nextNormal - n, n));
const localEyeDir = normalize(n - d * backAngle + lateral * sideAngle);
const eye = localEyeDir * (R + altitude);
const localAim = makeForwardSurfaceAim(n, d, R, aimAhead);
const jupiterLocal = body.worldToLocal(jupiterWorld.clone());
const pose = solveVisibleSafePose(eye, localAim, jupiterLocal,
  radius, near, safeRect);
```

- evaluateGreatCircleRoute는 점열의 누적 호 길이로 0~1 progress를 정규화. 근접점에서 갑자기 방향이 180° 꺾이지 않도록 구면에서 부드럽게 연결한다.
- 목표 기준 up은 표면 법선과 접선 조합. `lookAt` 시 up↔view의 내적 절댓값이 0.98 이상이면 fallback 접선 축을 사용해 롤 뒤집힘 방지.
- 관측 카메라 이동은 최소 jerk 완화 easing. 구체 표면에 대한 고도·거리 제약을 보간 후에도 재적용한다.
- 안전 rect는 실제 화면에서 헤더·우측 버튼·하단 안내 패널 등의 실측 DOM 영역을 제외. 고정 픽셀 좌표에만 의존하지 않는다.
- target·시야 내 기준 지형·예시 분출 영역을 NDC로 프로젝션해 safeRect에 들어오게 맞춘다. 필요시 camera.setViewOffset 적용/해제, resize 횟수마다 기존 사용자 줌을 과하게 리셋하지 않는다.

### 6.5 자동 관측과 자유 관측의 전환

| 입력 | 결과 |
| --- | --- |
| 균열 따라 보기 | 새 관측 세션, 가설 OFF, 경로 progress=0, 안전 구도의 정지 프레임 |
| 경로 재생 | 10초 카메라 진행. 이미 재생 중이면 중복 RAF/세션 만들지 않음 |
| 경로 일시정지 | progress 유지, body는 공전 상태에 맞게 이동, 카메라 표면 anchor 유지 |
| 다시 보기 | 경로 시작으로 돌아가고 progress=0; 사용자의 명시적 재생에 따라 진행 |
| 마우스 드래그·핀치·휠 | 자동 경로 일시정지 후 자유 관측. 카메라 보간 중이라면 현재 pose 기반으로 정리 |
| 가설 ON | 예시 위치 안내·재현 버튼 표시. 입자 0. 경로 재생은 방해하지 않되 재현 버튼으로 효과 시작 시 경로 정지 |
| 분출 재현 | 예시점이 보이는 카메라 구도를 확보한 뒤 0초부터 재현. 구도를 확보하지 못하면 메시지 및 수동 맞춤 제공하고 안 보이는 위치에서 몰래 시작하지 않음 |
| 가설 OFF | 즉시 모든 분출·예시 표시 종료; 카메라 자유 관측은 그대로 |
| 1·2·3·4 / 다른 천체 | 관측 세션 먼저 종료 후 입력 처리, 선택 상태에 맞는 새 카메라 |
| 관측 종료 또는 Esc | 저장된 이전 상태 복원. Esc는 열린 대화창/정보 패널 처리 우선 |

진입을 위해 기존 `changeView(4,...)`를 사용할 경우 세션이 active가 되기 전에 시점 전환을 끝낸다. 이미 활성 상태에서 내부적으로 같은 changeView를 호출해 자신을 종료시키지 않는다. 기존 `focused.localTarget/localOffset` 또는 동등한 표면 기준 추적 로직을 활용하고, 자동 경로와 기존 camAnim이 동시에 같은 camera를 수정하지 않도록 소유권을 단일화한다.

### 6.6 API 설계 제안

| 파일 / 기능 | 제안 인터페이스 | 책임 |
| --- | --- | --- |
| `europa-landmarks.js` | `EUROPA_LANDMARKS`, `europaUVNormal(u,v,out)` | 검증된 지도 점열과 UV 변환 |
| `europa-camera.js` | `evaluateRoute(route,s,out)`, `fitEuropaPose(options)`, `constrainEuropaCamera(options)` | 표면 경로, 실제 목성 배경 구도, 중심 안전 거리 |
| `europa-observation.js` | `createEuropaObservation({body,jupiter,radius,reduceMotion,onExit,onResize,...})` | 진입·경로·가설 상태·UI·오류 정리 |
| 앱 adapter | `enterEuropaObservation(preset)`, `endEuropaObservation(restore)`, `fitEuropaObservation(preserve)`, `updateEuropaObservation(view,dt)` | 실제 장면, 기존 상태, 렌더 루프 통합 |

합격 테스트는 모형 공전의 여러 시간값에서 거리·표면 방향 검증, 경로 프레임마다 eye 거리 및 유한성, resize마다 target 화면 위치, 시작/중지/자유회전, 모바일에서 목성의 실제 표시다.

**G2**: 동주기 자전과 지도 UV의 일치, 지도의 관측 근거와 실제 목성 위치 사용, 경로 이동 10초 및 정지·복귀 성공. 기본 자유 탐험의 유로파 모형 치수와 우주선 움직임은 변하지 않아야 함.

## 7. 3단계 — 가능한 분출 재현: 단발성 3D 효과

### 7.1 표현 설계

**목표 시각**: 얼음 균열 위로 작은 흰 안개 기둥이 올라가며 꼭대기부터 분산되고, 뒤쪽의 입자 흔적도 자연스럽게 희미해지는 모습. 증기 자체를 거대한 솜 구름처럼 표현하지 않고, 가스와 미세 물질의 가시화라고 표시한다.

| 레이어 | 표현 | 구현 우선순위 |
| --- | --- | --- |
| L1. 근원 위치 | 실제 지도상의 균열 위 예시점. 지표 바로 위 | 필수. 분출 위치 핀과 동일 UV |
| L2. 얇은 기둥 | 낮은 명도·작은 폭의 반투명 청백색 산란 기둥 | 필수. 재사용 ribbon 또는 카메라 정렬 mesh 한 batch |
| L3. 희미한 입자 | 기둥에서 바깥으로 완만히 퍼지는 작은 점 | 필수. Points 또는 instanced quads 한 batch |
| L4. 확산 | 높은 지점/시간에 따라 넓어지고 희미해짐 | 필수. 동일 재질에 곡선 적용 |
| L5. 강조 | 분출 자체가 아니라 학생의 위치 확인용 예시 지점 표식 | 필요 시. 텍스트·작은 핀, 가설 ON에서만 |
| 제외 | 불꽃·용암·뜨거운 연기·지구 대기 난류·스포츠카 분사 같은 강렬한 빛 | 사용하지 않음 |

활성 중에도 유로파 얼음 표면, 적갈색 균열, 목성의 띠가 우선이다. 효과의 선명도는 방향·위치 판독을 위한 최소한으로만 높인다.

### 7.2 모션 시간선

명시적 재현 입력 뒤 카메라가 안전 구도를 확보하면 로컬 시간 t=0에서 시작한다. 지속 시간 6초는 교육용 재생 길이다.

| 구간 | 동작 | 알파/밀도 초기 목표 |
| --- | --- | --- |
| 0~0.8s | 예시점으로부터 아주 옅게 발생. 시작 alpha 0 | smoothstep으로 0→0.75 |
| 0.8~1.0s | 중심부 가늘고 조용하게 증가 | 0.75→1 |
| 1~3s | 가느다란 기둥 확장. 입자는 위쪽으로 전진하며 퍼짐 | envelope 1, 전체 투명도는 별도 낮게 설정 |
| 3~4s | 신규 입자 발생 정지. 이미 존재하는 입자만 확산 | 1→0.7 |
| 4~5s | 기둥 앞쪽에서 뒤쪽으로 희미해짐 | 0.7→0.15 |
| 5~6s | 남은 점과 안개가 투명해짐 | 0.15→0 |
| 6s 이후 | 종료 상태. 비가시, 갱신 없음 | 0; 새 draw 없음 |

시계는 기존 프레임 데이터 dt(초)를 기반으로 하며 `localTime` 자체를 무조건 `performance.now()%duration` 또는 전역 simOrbit에 연결하지 않는다. 일정 배속의 실제 분출 예측을 의미하지 않는다. 1프레임이 너무 길 때 dt cap(예: 0.05~0.1s)과 기존 앱의 pause 정책을 사용해서 숨김 탭 복귀 후 급격한 점프를 방지한다. 기준 시간으로 6초가 지나면 종료하도록 정상 visible 시간 누적을 테스트한다.

### 7.3 위치·외형·파티클 목표 파라미터

| 파라미터 | 제안 초기값 | 조정 조건 |
| --- | --- | --- |
| ventCount | 1 | 교육용 예시점 1개만. 실제 관측된 개수 아님 |
| origin | R×1.006×n | 구체 surface 위의 살짝 오프셋 |
| peakHeight | 0.18R(≈.00495 U) | 시각 검증 후 0.10~0.35R 사이. 실제 분출 높이 아님 |
| baseHalfWidth | 0.012R | 근원에서 가늘게, 지도 균열의 읽기 유지 |
| tipHalfWidth | 0.07R~0.12R | 위로 갈수록 점진적 확산 |
| axialDisplacement | h(s)=H×(0.65s+0.35s² 또는 완만한 곡선) | 시간은 각 particle age로 정규화 |
| spread | 반경 0→h에 비례한 편차 | 중력·입도·실제 탄도 정량 모형 아님 |
| hue | 옅은 #dcebf3, 주변 #b8d2df | 기존 renderer tone mapping/조명에 맞게 조정 |
| peakAlpha | ribbon 0.08~0.20, point 0.12~0.45 | 얼음 표면을 덮는 흰 덩어리 금지 |
| particleBirthWindow | 0~3.0초 | 루프 밖 신규 birth 금지 |
| mobile particles | 72~120개 | 스캔과 동시 가동하지 않음, 실제 성능 우선 |
| desktop particles | 160~240개 | baseline 비교 후 상한 320 |
| point screen size | 1.0~2.8 CSS px | DPR 고려, 멀리서 과장된 큰 스프라이트 금지 |
| ribbon segments | 12~20 | 적은 형상으로 부드러운 폭/알파 그라데이션 |
| repeat | 0 | 사용자 ‘다시 보기’만 reset/restart |

파라미터는 시각 예시값이며 물리 단위·시간으로 역산하여 실제 유로파 분출의 높이, 속도 또는 발생 빈도를 표시하지 않는다.

### 7.4 단발 입자 계산과 시각적 품질

- 자료형: 최대 입자 수를 한 번만 할당한다. 정해진 seed로 birthTime, life, azimuth, direction spread, brightness, size에 약간의 차이를 준다. seed = 재현 재현성 목적이며 ‘자연 분출 빈도’ 무작위 생성이 아님.
- 입자의 출생 tBirth는 [0,3]에서 지정, life는 약 1.2~2.8초 범위, 실제 endTime=min(tBirth+life,6). t가 birth보다 전 또는 endTime 이상이면 alpha=0/비가시.
- phase = clamp((t−tBirth)/life,0,1). 위치 = origin + n×axial(phase) + (tangent·cosφ + bitangent·sinφ)×spread(phase). 모든 좌표는 body local.
- n과 거의 평행한 축을 사용해 tangent를 만들지 않는다. `abs(dot(n,Y))>0.95`이면 다른 기준 축으로 tangent/bitangent를 구한다.
- 표면 안쪽으로 역주행하거나 가상 기둥을 바닥을 뚫고 보이게 하지 않는다. mesh 깊이와 행성 구체 depth test로 가림 처리.
- 개별 point alpha는 부드러운 출생·소멸 fade와 global envelope를 곱. 반짝임 과장·랜덤 flicker 없음.
- ribbon의 중심과 가장자리에 부드러운 가우시안 유사 그라데이션. 실제 탐사 이미지에서 보이는 기체 관측을 재구성했다는 표현 금지.
- additive blending을 기본으로 삼지 않는다. NormalBlending의 낮은 alpha와 명암으로 청백색 산란을 구현한다. toneMapped와 색공간 사용 여부는 실제 WebGL 빌드에서 색상 확인 후 결정.
- `transparent:true`, `depthTest:true`, `depthWrite:false`. 적절한 renderOrder는 기존 불투명 지구본 뒤, UI는 별도 DOM. 투명 순서 오류/반대편 관통 여부 확인.
- 셰이더가 카메라 right/up을 이용한 quad 방식이면 극단 투영에서 길이 0으로 나누기 방지, 모든 uniform 유한성 검사, 모바일 alpha overdraw 상한 적용.
- 입자 오브젝트 수는 고정적으로 1~2 draw batches 수준 목표. 개별 입자당 Mesh나 PNG, GLB 반복 로드 금지.

### 7.5 상태 기계

경로와 가설은 별도 상태다. `mode:'off'|'surface'`, `hypothesisEnabled:boolean`, `replay:'idle'|'running'|'paused'|'complete'`, `trajectory:'idle'|'running'|'paused'|'complete'`. mode off이면 나머지 상태는 반드시 초기화한다.

```mermaid
stateDiagram-v2
    [*] --> Off
    Off --> Ready: 관측 진입
    Ready --> Armed: 가설 ON
    Armed --> Playing: 분출 재현
    Playing --> Paused: 일시정지
    Paused --> Playing: 계속 보기
    Playing --> Done: 6초 종료
    Done --> Playing: 다시 보기
    Playing --> Ready: 가설 OFF
    Paused --> Ready: 가설 OFF
    Done --> Ready: 가설 OFF
    Armed --> Ready: 가설 OFF
    Ready --> Off: 관측 종료
    Armed --> Off: 관측 종료
    Playing --> Off: 관측 종료
    Paused --> Off: 관측 종료
    Done --> Off: 관측 종료
```

| 이벤트 | 상태 계약 |
| --- | --- |
| 새 표면 관측 진입 | enabled=false, replay=idle, localTime=0, visible=false. 경로 idle. 이전 세션의 ON 상태 저장하지 않음 |
| 가설 ON | enabled=true, replay=idle. 설명 및 예시 핀만 표시 |
| 가설 OFF | group.visible=false, draw range=0 또는 geometry hidden, replay=idle, t=0. 이후 글로벌 시계 진행과 무관 |
| 분출 재현 | enabled=true일 때만 처리, camera fit 준비 완료 뒤 replay=running,t=0 |
| 재현 일시정지 | 현재 시간·입자 모양을 유지, body의 월드 이동은 표면 자식 hierarchy로 따라감 |
| 계속 보기 | paused→running; 초기화 없음 |
| 6초 만료 | replay=complete,t=6, 입자 visible=false, 버튼 ‘다시 보기’, 안내는 ON 동안 유지 |
| 다시 보기 | 이전 입자 상태 reset, 동일 seed/시간선으로 명시적 재현 |
| 재생 중 중복 클릭 | 중복 start를 무시하거나 접근 가능한 pause로만 처리; 겹쳐진 emitter 금지 |
| 모두 종료 | mode=off, enabled=false, group hide, RAF 별도 없음, UI 숨김 |
| 숨김/모션 감소 | 로컬 시간 진행 정지. 모션 감소에서는 시작·자동 카메라 생략하고 사용자가 누를 때만 재현 |
| 오류 | 효과 숨김, 사용자 안내 후 안전한 표면 관측 또는 롤백, 가설 상태를 ON인 것처럼 거짓 유지하지 않음 |

### 7.6 분출 모듈 인터페이스 제안

```js
// 설계 시그니처. 구현 파일은 아직 존재하지 않는다.
createEuropaHypothesisPlume({ body, radius, originNormal, seed, quality, mobile })
// returns {
//   group, start(), pause(), resume(), reset(), setQuality(...),
//   update({ dt, camera, pixelRatio, visible, frozen }),
//   getState(), dispose()
// }
```

- `europa-plume-model.js`: 순수 수학·시간·결정론 로직. DOM/WebGL 실행 없이 Node 테스트 가능.
- `europa-hypothesis-plume.js`: Three.js render group, reusable typed arrays/geometry/materials. 단발 모델 공유. 프레임별 texture/geometry 신규 생성 없음.
- 초기 상태에서는 지오메트리 lazy create 또는 group.visible=false. 재현을 반복해도 리소스 개수가 단조롭게 증가하지 않음. dispose는 idempotent.
- 전역 animation loop의 dt만 이용. 숨김 탭/유실/일시정지 시 dt를 누적하지 않음.
- 에셋 없이도 셰이더로 점/기둥 생성. 효과를 만들기 위한 PNG나 GLB 종속성, 모델 다운로드 요청 없음.
- 재료·geometry 소유권이 캐시 표면 텍스처까지 dispose하지 않도록 분리.

**G3**: 가설 OFF 상태의 렌더 통계와 화면에 분출 0, 단발 재현·일시정지·시간 끝·명시적 재시작의 자동화 검증. 카메라가 표면 반대 방향일 때 분출이 구체를 관통하지 않으며, 6초 지나면 다시 나타나지 않아야 함.

## 8. 4단계 — UI·UX, 교육 패널, 접근성

### 8.1 진입점

기존 천체 정보 화면의 유로파 관측 포인트 목록에 다음 2개를 추가한다. 기존 기본 관측점 대체 금지.

| highlight id | 제목 | 설명 |
| --- | --- | --- |
| europa-fissures | 균열 따라 보기 | 목성을 배경으로 얼음 표면의 긴 균열을 살펴봅니다. |
| europa-hypothesis | 분출 가설 알아보기 | 수증기 검출과 분출 가능성을 구별하는 관측입니다. |

두 진입 모두 안전한 표면 관측 세션을 열며 초기에는 가설 OFF이다. 두 번째 진입 시 가설 설명 카드에 포커스/정보 강조를 제공하지만 효과를 자동으로 활성화하지 않는다. 기존 `data-hl` 이벤트 및 `select(id,preset)`, `runHighlight`에 연결한다.

### 8.2 우측 1열 컨트롤

사용자가 기존 앱에서 요청한 우측 끝 세로 정렬을 유지한다. 기존 조종석·가까이·멀리·자유 시점, 확대/축소 및 목표 거리 UI를 지우거나 겹쳐 덮지 않는다. 관측 모드로 전환된 상태에서 필요한 작은 컨트롤을 같은 시각 계층에 두되, 좁은 모바일에서는 공간 확보를 위해 기능과 설명을 분리한다.

| DOM 제안 | 사용자 라벨 | 상태 |
| --- | --- | --- |
| #europa-observation | 유로파 · 얼음 균열 | 일반 모드 hidden, 진입 시 section |
| #europa-route | 균열 경로 재생 / 일시정지 / 계속 보기 / 다시 보기 | 경로 상태에 따라 label/aria-pressed |
| #europa-hypothesis-toggle | 가설 보기 OFF/ON | aria-pressed, 초기 false |
| #europa-replay | 가능한 분출 재현 / 일시정지 / 계속 보기 / 다시 보기 | 가설 ON일 때 표시, 단발 상태에 맞춤 |
| #europa-facts | 관측 근거 | 정보 카드 열기/접기, aria-expanded |
| #europa-exit | 관측 종료 | 항상 보임, 되돌아가기 |
| #europa-hypothesis-caption | 가능한 분출 재현 · 가설 | ON인 동안 상시 표시, 접기 패널과 분리 |
| #europa-pin | 예시 위치 | 가설 ON이고 실제 세계 위치가 프레임 내·비가림일 때만 |

### 8.3 화면 구성 규칙

- 데스크톱: 우측 상단 기존 세로 버튼과 충돌하지 않는 160~220px 폭의 한 열, 헤더 하단 안전 여백 12~16px, 버튼 사이 gap 6~8px. 과학 안내는 하단의 짧은 반투명 카드로 UI와 3D의 안전 영역을 구분한다.
- 모바일: 기준 390×844, 소형 320×568, 가로 844×390. 버튼 최소 터치 면적 44×44 CSS px. 중요한 가설/재현/종료 버튼은 한 화면에서 접근 가능, 긴 설명은 접을 수 있어도 핵심 불확실성 문구는 접히지 않음.
- 안전 여백 `env(safe-area-inset-*)` 반영. 패널·기체 HUD·상단 메뉴(천체목록, 표시설정 등)와 화면 가로 overflow 없음. 가설 모드 안내가 손가락 조작이나 종료 버튼 아래 숨지 않음.
- 버튼 시각: 기존 다크 UI와 일치. 일반 탐험과 구별되는 가설 배지(옅은 청백색/부드러운 금색), ON은 색뿐 아니라 글자와 상태 표시로 구별. 명암 대비 본문 목표 4.5:1, 상태가 바뀔 때 focus-visible outline 유지.
- 표면 가시화를 방해하지 않는 여백, 마우스 이벤트는 컨트롤 영역에서만 가로챈다. 버튼 밖 touch/drag는 기존 OrbitControls로 전달.
- 텍스트는 HTML DOM으로 렌더하여 모바일에서 선명하게. 3D 배치 라벨은 camera projection 후 실제 canvas 크기를 기준으로 픽셀 좌표 변환, 대상이 지표에 가려지면 숨김.

### 8.4 접근성 및 입력

- `button type=button`, toggle `aria-pressed`, 보조 설명 `aria-describedby`, 상태 `role=status`/polite. 매 프레임 aria-live로 시간 출력하지 않고 상태 전환만 알린다.
- 탭 순서: 경로 → 가설 toggle → 재현(ON시) → 정보 → 종료. OFF 토글로 focused replay가 사라질 때 toggle에 초점 복원.
- 종료 시 들어올 때의 trigger 또는 현재 유효한 천체 정보 버튼에 focus 복원. 사라진 trigger는 viewport·천체 선택 UI 중 적절한 것으로 fallback.
- Enter/Space로 실제 포커스된 버튼 동작. Space가 기존 상승 키에도 쓰이므로 버튼에 focus되어 있을 때 비행 상승 이벤트를 중복 발생시키지 않음.
- Escape는 상단 열린 정보창·모달의 기존 우선순위 존중. 곧바로 종료할 때 모든 ON 상태 정리.
- `prefers-reduced-motion`일 때 진입 카메라 즉시 fit, 기본 경로 정지, 분출 강도/입자 밀도 낮춤. 명시적 재현은 가능하며 언제든 중단 가능.
- 가설 설정은 강제 localStorage 영구 ON으로 저장하지 않는다. 새 세션/새로고침 후 반드시 OFF를 기본값으로 한다.

**G4**: 정보·가설 UI의 의미가 일관되고 모든 기기에서 가설 문구/재생 조작/종료 접근 가능. 무분출 일반 화면에서 가설 모드임을 암시하는 UI가 없어야 함.

## 9. 5단계 — 기존 앱 통합 및 수명주기

### 9.1 새 파일과 수정 대상

| 종류 | 파일 | 변경 책임 |
| --- | --- | --- |
| 신규 | `src/europa-landmarks.js` | 지도에 정렬한 균열 점열, 예시점, UV 수학과 provenance |
| 신규 | `src/europa-camera.js` | 경로 보간, 실제 목성 방향·가시성, safeRect, 충돌 제약 |
| 신규 | `src/europa-plume-model.js` | 6초 단발 상태·알파·입자 수학 |
| 신규 | `src/europa-hypothesis-plume.js` | shader/Points/batch, lifecycle, quality |
| 신규 | `src/europa-observation.js` | 표면 관측 세션의 UI, 경로·가설 상태, 로컬 시간 |
| 신규 | `src/europa-observation.css` | 우측 1열 버튼, 안내, 모바일 반응형 |
| 선택 | `src/europa-surface.js` | 유로파 지도·선형 맵 로더 및 안전한 교체 manager; 단순하면 기존 패턴 활용 |
| 수정 | `src/data.js` | 유로파의 상세 정보, highlight, 품질 tier, 동주기 자전 |
| 수정 | `src/textures.js` | 유로파 지도 URL 및 wrapT, 캐시·품질 안전성 |
| 수정 | `src/app.js` | 실제 scene/flight 연동, UI 패널·선택·종료, draw update |
| 조건부 수정 | `src/flight-bodies.js` | 기존 데이터를 정상 인계받는지 확인, 공전 공유 수학이 필요한 최소 변경만 |
| 신규 | `public/assets/europa/*` | 검증한 지도 및 선택적 데이터 맵 |
| 신규 | `docs/europa-assets.ko.md` | 에셋 출처, 해시, 지도 방향, 점열 등록 근거 |
| 신규 | `docs/europa-observation-design.ko.md` | 본 상세 설계의 저장소 버전 |
| 신규 | `tests/europa-*.test.js` | 수학·자료·상태·통합 회귀 |
| 신규 | `scripts/europa-observation-qa.mjs` | 실제 브라우저 PC·모바일·라이프사이클·회귀 |
| 신규 | `docs/europa-observation-acceptance.ko.md` | 검수 결과: 기준·후보 커밋, 테스트 수, 스크린샷, 실패/제약 |

실제 구현에서 불필요한 모듈은 합쳐도 된다. 의존 방향을 ‘app → observation/material → 순수 모델’로 유지한다. 데이터 기반 정상 모드와 가설 모드가 유일한 앱 상태에서 분기하도록 한다.

### 9.2 상호 배제와 복귀 스냅샷

```mermaid
flowchart TD
    A["일반 탐험"] --> E["유로파 표면 관측"]
    E --> H["가설 ON · 단발 재현"]
    H --> E
    E --> X["관측 종료"]
    H --> X
    X --> A
    E --> T["다른 천체·관측 진입"]
    H --> T
    T --> A
```

가설 재현을 유로파 표면 관측 세션 내부 상태로 관리한다. 별도의 중첩된 시점 스냅샷이나 scene clone을 만들지 않는다.

진입 시 한 번 저장할 상태:

| 상태 그룹 | 스냅샷 데이터 |
| --- | --- |
| 기존 천체 선택 | currentId, currentHl, observationKey |
| 자유 관측 | focused 및 prev/localTarget/localOffset 등 가변 Vector3의 clone, followHold, 필요 시 구도 preset |
| 카메라 | position, target, quaternion 또는 up, fov, near/far(변경 시), viewOffset, min/maxDistance, controls 활성 등 실제 수정한 항목 |
| 비행 | shipView.mode, flight.targetId 등 관측 때문에 변경될 수 있는 상태, unanchored velocity; 기체의 world position은 관측 이동값으로 덮지 않음 |
| 가시성 | 변경하는 object별 원래 visible, orbitLines/label layer, 태양풍 overviewActive 및 일시적인 억제 상태 |
| UI | panelMode, focus trigger, 이전 scroll·접근성 상태(필요 시) |
| 재질/조명 | 관측에서 변경하는 표면 emissive/normal, 임시 조명의 원래 상태 |
| 시간 | 현재 전역 공전/자전의 play·배속을 임의로 바꾸지 않으며, 변경하는 경우 사용자 입력을 덮지 않는 계약 명시 |

진입 흐름:

1. 들어오는 명시적 요청 확인.
2. 기존 엔셀라두스/혜성/지구 자기권/토성·해왕성 특수 관측 등 현재 활성 세션을 기존 exit API로 정상 종료.
3. 이전 관측의 종료 때문에 새 관측과 스냅샷이 중첩되지 않게 한다.
4. 원래 일반 모드 또는 새 관측 진입의 출발 상태를 snapshot.
5. 기존 카메라 애니메이션/입력 정리 후 switch view 4. 우주선은 기존 자유 관측 정책으로 parked.
6. 유로파 선택, setSolo. 실제 목성 가시성 유지. 다른 천체의 시각 혼잡만 임시 억제한다.
7. 고해상도 지도 비동기 요청, UI 준비, 로컬 표면 경로 계산. 준비 실패는 표준 지도/안전 구도 fallback.
8. fit 카메라, active=true, 가설 초기화 OFF. 필요하면 source 카드 표시.
9. frame/renderStill/invalidateScene에서 같은 업데이트 계약으로 렌더.

종료 흐름:

- 정상 종료는 `restore=true`. 분출·카메라 경로 정지, UI hidden, active=false, group 숨김, 임시 가시성·조명 복원, saved state와 일치하는 선택/시점/초점 복귀.
- 외부 새 선택·시점·전체 보기의 종료는 `restore=false` 또는 동등한 ‘cleanup only’ 옵션. 임시 상태는 복구하되 새 입력을 과거 선택/시점/포커스로 덮지 않는다.
- 이전 카메라가 움직이는 천체를 추적 중이었다면 saved body-local target을 현재 world transform에서 다시 계산해 복구. 예전 world 좌표에 무조건 복귀하지 않는다.
- tab 변경·새로고침 이후 가설 지속 금지. 새 세션은 OFF.
- 종료 도중 비동기 asset load의 callback이 들어오는 경우 generation token으로 무효화. 사용자가 이미 다른 천체를 보고 있는데 유로파 관측 상태나 카메라가 돌아오는 문제 금지.

### 9.3 반드시 조사·연결할 호출 위치

| 위치 | 작업 |
| --- | --- |
| 유로파 초기화 / `applySceneTime` | 해당 위성만 동주기 lock, 표면 효과·경로가 body matrixWorld에 일치 |
| `applyQualityToBody` | 지도 로드, 표준 복귀, 비동기·오류 관리 |
| `enterEnceladusObservation`, `enterCometObservation`, `enterMagnetosphere` | 유로파 활성 여부 확인 후 기존 관측 세션 교차 종료 |
| `changeView`, `select`, `overview`/전체 보기 | 종료 및 새 입력 우선 처리 |
| `runHighlight`, `observeBody`, debug presets | 유로파 프리셋 명시적 진입 |
| `setSolo` | 유로파 선택 시 기존 목성 유지, 효과 visible 조건 단일화. 이 함수의 반복 호출도 가설 mode를 바꾸지 않음 |
| `refitObservationViews`, 화면 크기/방향 변경 | 카메라 safeRect 재계산, 경로·재생 progress 보존 |
| frame·renderStill·captureMode | 같은 모델·렌더 업데이트 함수 호출. 프레임 중복 시간 증분 방지 |
| 스캔/태양풍/자기권 | 관측 모드 가시성 정책과 충돌하지 않도록 활성 effect를 억제·복구. 사용자 스캔 설정을 영구 변경하지 않음 |
| `visibilitychange`, freeze/resume, WebGL context lost/restored | 로컬 clock 중단 및 안전한 복구 |
| Escape · 1~4 · 터치·키보드 | 종료 우선순위, 입력 충돌과 초점 복귀 |
| `window.__dbgState` / 기존 capture 도구 | 개발·QA 상태 검증, UI 없는 내부 전용 테스트가 실제 조작을 대체하지 않음 |

### 9.4 상태 디버그 계약

기존 QA 인터페이스에 `europa` 하위 객체를 추가할 수 있다. 실제 프로덕션 UI에 개발 전용 값을 노출하지 않는다.

```js
// 읽기 전용 진단용 예시(직접 상태를 쓰는 공개 API 대신).
{
  europa: {
    active: false,
    hypothesisEnabled: false,
    replay: 'idle',
    localTime: 0,
    route: { state: 'idle', progress: 0 },
    plume: { visible: false, activeCount: 0, drawBatches: 0 },
    surface: { requestedQuality: 'high', effectiveQuality: 'standard',
               pending: false, error: null, mapRevision: '...' },
    camera: { safe: true, eyeDistance: null, safeRect: null },
    geometry: { radius: .0275, orbitRadius: 1.025, locked: true }
  }
}
```

테스트를 위해 입자 점열과 투영 좌표를 내보내는 경우 capture 환경에 제한하고, 매 프레임 일반 동작에서 전체 배열을 복사하지 않는다. 일정한 시간 테스트를 위해 기존 qaFrame/capture 시계와 동일한 경로를 사용한다.

### 9.5 오류·실패·긴급 대응

| 상황 | 안전한 동작 |
| --- | --- |
| 2K/4K 파일 404 또는 디코딩 실패 | 기존 정상 1K 유지. ‘표면 세부 지도를 불러오지 못했습니다’+재시도. 빈 흰 구체 금지 |
| 표준 지도도 로드 실패 | 중립색의 구체와 명시적 오류; 관측 기반 균열 추적/예시점 연출은 안전하게 중지. 다른 천체 탐험 가능 |
| 지도 요청 중 다른 천체 선택 | 늦은 callback이 해당 천체의 UI/currentId/material을 덮지 않음. 로드 결과의 dispose 소유권 확인 |
| 질감 셰이더/분출 shader compile 실패 | 효과 OFF·가설 안내/오류만 제공; 기존 renderer 전체 정상 |
| 유로파 camera fit 실패 | 안전한 전체/근접 기본 관측으로 fallback. 깊은 내부 카메라 금지 |
| WebGL context loss | 프레임·국소 시간 중단. 복구 시 렌더 자원 재구성 가능 여부 확인하고 불가능하면 일반 탐험으로 안전 종료 |
| 관측 종료 직전 frame update | active=false 또는 세대 불일치 시 no-op |
| 저장소 접근 또는 자료 취득 불가 | 가능한 로컬 설계/구현·검증은 진행하되, 미완료 항목/근거를 표시. 자료나 배포 결과를 지어내지 않음 |

**G5**: 실제 앱 기존 기능과 통합. 특수 관측과 교차 진입, 화면 변경, 일시정지·종료, asset race, 복구 및 기본 비행 회귀를 통과해야 함.

## 10. 6단계 — 성능·모바일·품질 검증

### 10.1 목표 예산

목표는 신규 유로파 효과의 증가분을 억제하는 것이다. 전체 앱의 기존 성능을 무시하고 단일 기능만 높은 FPS로 측정하지 않는다.

| 지표 | 일반/가설 OFF | 재현 중 — 초기 목표 |
| --- | --- | --- |
| 분출 추가 draw calls | 0 | 1~2 배치 (+ UI는 DOM) |
| 분출 입자 | 0 | mobile ≤120, desktop ≤240 (최대 320 검증 후) |
| 지속 갱신 | 관측이 없으면 없음. 정지 화면은 기존 invalidate/render 정책 | visible+running일 때만 |
| 텍스처 | 기존 1K 하나 + 선택 시 필요한 상위 레벨만 | 입자용 반복 이미지 요청 없음 |
| geometry·material 수 | 20회 진입·종료 후 안정 상태 | 20회 반복 시작·종료 후 지속 증가 금지 |
| 평균 FPS | 기존 동일 기준 대비 큰 저하 없음 | 실기기 목표 PC 60, 모바일 30 이상; 실제 측정 필요 |
| frame time | 같은 해상도·DPR·품질의 기준선 사용 | 목표 median 증가 2ms 이하 또는 10% 이내, p95 증가 20% 이내를 비교 목표로 사용 |
| 네트워크 | 기본 장면에서 4K 강제 요청 금지 | near asset lazy load; 완료/실패 캐시 |

수치는 목표이지 달성 실적이 아니다. 브라우저 소프트웨어 렌더링(예: SwiftShader)에서의 frame time은 하드웨어 GPU 성능으로 보고하지 않는다. FPS/프레임 타임은 동일한 컴퓨터·브라우저·해상도·품질로 워밍업 후 최소 3회 샘플링하고 중앙값과 분산을 기록한다. 물리 모바일 테스트 불가 시 viewport/touch/DPR emulation의 한계를 명시한다.

### 10.2 부하 절감 정책

- 모바일에서 geometry/입자 수와 fill-rate(투명 면의 중첩)를 먼저 줄이고, 가설의 핵심 정보 및 원점이 모호해지지 않게 한다.
- 힙에서 반복 생성하는 Vector3/Matrix4/Color·배열·문자열을 줄인다. 단일 임시 scratch vector set과 고정 TypedArray 사용.
- 화면 밖·관측 비활성 상태에서 분출 GPU draw와 CPU particle update를 수행하지 않는다.
- 오프 상태에서 delta time을 쌓지 않아 활성화 순간 입자가 먼저 나온 상태로 표시되지 않도록 한다.
- 낮은 기기에서는 4K/normal/roughness를 끄고 2K 또는 standard를 허용한다. 앱 전체 품질 설정의 사용자 의도를 보존하고 실제 적용 품질을 진단으로 기록.
- 기존 전역 렌더링 최적화를 깨는 별도의 렌더 루프나 타이머 금지.

### 10.3 테스트 디바이스·화면 매트릭스

| 환경 | 확인 |
| --- | --- |
| PC 1440×900 DPR1 | 전체·가설 문구·목성 프레이밍, 드래그/휠, 키보드 |
| PC 1100×740 DPR1 | 기존 브라우저 QA와 비교, UI 겹침 |
| 모바일 390×844 DPR2 touch | 목록·가설·재현·핀치·회전·종료 |
| 모바일 320×568 DPR1 | 소형 화면에서 필수 버튼과 과학 안내 표시 |
| 가로 844×390 DPR2 touch | 안전 영역, 패널 최대 높이, 회전 시 fit |
| 고해상도 DPR3 또는 capability 제한 | 지도/셰이더·메모리 제한 및 파티클 크기 |
| prefers-reduced-motion | 자동 이동 없음, 수동 재현만, 버튼 정상 |
| 느린 네트워크·일시 offline | 기본 표준 map, 요청 race/fallback/재시도 |

**G6**: 모바일 최소 화면과 가로 전환에서 버튼·안내·3D 화면이 사용 가능. 일반 모드에 추가 분출 draw=0. 후보의 측정값과 재생 전후 자원 수, 제한 환경 fallback을 기록.

## 11. 수용 테스트 — 자동·시각·회귀 체크리스트

### 11.1 단위/통합 테스트 설계

| ID | 테스트 파일 후보 | 검증 계약 |
| --- | --- | --- |
| U01 | europa-surface.test.js | 표준/상위 지도 URL이 실제 자산을 가리킴, 품질 tier 정확 |
| U02 | europa-surface.test.js | 모든 표면 파일의 이미지 크기, UV 방향 및 seam, sRGB/선형 설정 |
| U03 | europa-landmarks.test.js | UV→normal 좌표 cardinal 4방향과 두 극, seam/pole 연속·finite, 예시점이 점열에 포함 |
| U04 | europa-orbit.test.js | 8개 이상 orbit phase에서 거리=1.025 U ±1e-6 U, radius=.0275 U |
| U05 | europa-orbit.test.js | 목성 향한 body-local unit direction이 일치(dot>0.99999)하고 12초 모형 공전 주기, 배속·일시정지와 일관 |
| U06 | europa-camera.test.js | 경로 progress 0~1, 누적 호 길이, 구면 보간, 점의 거리 일정, seam 구간 |
| U07 | europa-camera.test.js | 시작·중간·끝·극단 사용자 줌에서 eye length ≥R+2near, 표면 안 진입 없음 |
| U08 | europa-camera.test.js | 목성의 실제 방향을 사용하며 가려진 후보 pose를 안전 대안으로 변경 |
| U09 | europa-camera.test.js | resize와 safeRect, 카메라 up/view 퇴화·나눗셈0 방지 |
| U10 | europa-plume-model.test.js | 초기/disabled/idle 상태 active count=0; enabled만으로 start 안 됨 |
| U11 | europa-plume-model.test.js | 0~6초 경계 및 birth/life, 기둥/입자 finite alpha in [0,1], 수명 종료 뒤 0 |
| U12 | europa-plume-model.test.js | 6초+60초 업데이트에 재분출/loop 없음 |
| U13 | europa-plume-model.test.js | 정지 dt 불변, 재개 이어짐, 수동 다시 보기 값 재현성 |
| U14 | europa-plume-model.test.js | origin = UV normal × (1.006R), 모든 입자가 표면 바깥, tangent 좌표 유한 |
| U15 | europa-visuals.test.js | renderer 자원 고정, depthTest/transparent/depthWrite, OFF/complete 숨김 |
| U16 | europa-visuals.test.js | mobile/high limits, repeated start/stop/dispose idempotent, late map callback 무효 |
| U17 | europa-flight.test.js | 실제 앱 선택·회복 코드에서 유로파 목성/선택/공전·비행 registry 정상 |
| U18 | europa-observation.test.js | 시계·카메라·가설 상태 기계, Off/On/idle/complete·교차 종료·재진입 |
| U19 | 전체 기존 테스트 | 엔셀라두스, 혜성, 태양풍, 비행, ring, Pluto, audio 등 기존 성공 |

fixture에서 복제한 코드를 테스트하기보다 런타임에서 직접 import하는 순수 helper를 테스트한다. 필요 시 app 코드 통합은 브라우저 테스트를 추가하여 증명한다. ‘코드 문자열이 있는지’만 확인하는 검사는 주요 시각/상태 합격의 대체물이 아니다.

### 11.2 실제 브라우저 및 화면 수용 테스트

브라우저 검증에는 기존 `scripts/comet-observation-qa.mjs`, `scripts/enceladus-observation-qa.mjs`의 실행 환경/실제 포인터 클릭/터치와 상태 assertion 패턴 활용. 아래는 모두 사용자 조작 또는 QA 전용 로컬 시간 fixture로 확인한다.

| ID | 시나리오 | 기대 결과 |
| --- | --- | --- |
| V01 | 새로고침 → 탐험 시작 → 유로파 일반 선택 | 기본 조종석, 유로파 목적지, 분출 없음 |
| V02 | 전체 보기·자유 관측·유로파 전체 확대 | 얼음과 적갈색 균열, 구멍/빈 면 없음, 목성 위성 선택 정상 |
| V03 | 균열 따라 보기 진입 | 실제 목성 배경, 표면 안전거리, 가설 OFF |
| V04 | 경로 재생 2초→5초→10초 캡처 | 균열 따라 부드러운 이동, 역전/롤 튐 없음 |
| V05 | 재생 중 마우스 드래그·휠·touch pinch | 경로 정지 후 사용자가 자유 관측, 표면 내부 진입 없음 |
| V06 | 가설 토글 ON만 | 가설 안내와 예시점, 실제 분출 입자 0 |
| V07 | 분출 재현 0.5/1.5/3/4.5/5.9초 | 해당 단계의 발달·확산 및 자연스러운 소멸. 분출 표면에 붙음 |
| V08 | 6초 이후→30초 이상 기다림 | 단발 종료, 분출 없음, 다시 보기 버튼 |
| V09 | 일시정지 후 전역 공전·배속 변경 | localTime 보존, 표면 고정 원점·라벨 일치 |
| V10 | 계속 보기·다시 보기 | 자동 루프 없이 명시 재생, 값/위치 재현 |
| V11 | 재현 중 가설 OFF | 즉시 입자 및 예시점 숨김, 기본 표면 유지 |
| V12 | 카메라를 예시점 반대쪽으로 회전 | 구체가 분출을 가림, 숨겨진 핀이 화면에 떠 있지 않음 |
| V13 | 가설 ON 중 1·2·3·4 입력 및 다른 천체 선택 | 관측 정리 및 해당 새 입력 수행 |
| V14 | 관측 종료, Esc, 전체 보기 | 실제 원래 시점·대상·UI/포커스 복구 또는 새 명령 우선 |
| V15 | 20회 진입·재현·종료·다시 진입 | 상태 초기 OFF, 리소스/이벤트 누수 없음 |
| V16 | 엔셀라두스 ↔ 유로파 ↔ 혜성 ↔ 자기권 | 가시성/스냅샷 중첩 오류 없음, 각 효과 독립 |
| V17 | 모바일 세로→가로→세로 resize | 목성/균열/분출 위치 유지, 안내·버튼 표시 |
| V18 | 모션 감소 | 정지 프리셋, 명시 입력으로만 재생 |
| V19 | 4K 응답을 지연시킨 뒤 standard/다른 천체 | 늦은 결과가 현재 카메라/material/UI를 덮지 않음 |
| V20 | 지도 404/재시도 성공 | fallback과 오류 알림, 성공 시 실제 지도 교체 |
| V21 | 숨김→복귀, context lost/restored | 시간 jump 없음, 렌더 복원 또는 안전하게 일반 관측 |
| V22 | 기존 스캔 ON으로 진입→종료 | 일시 억제 정책 적용, 이전 설정과 재생 상태 복원 |
| V23 | 키보드 탐색·스크린 상태·터치 | focus outline, 버튼 라벨, ARIA, Escape, 44px 기준 |
| V24 | 모든 quality의 장면/메모리 측정 | seam/질감/실제 적용 품질/자원 수, OFF draw=0 |

콘솔 `pageerror`, Shader compilation/link error, 미해결 asset 404가 없도록 검증한다. V19~V21처럼 고의로 오류를 발생시킨 것은 예상한 오류 로그인지 구분한다.

### 11.3 시각 기록 목록

- 01 일반 유로파 전체/근접 표면 (표준 및 고해상 비교)
- 02 원본 지도에 경로와 예시점을 겹친 개발 QA 이미지 (사용자 화면의 실제 위치 표시 아님)
- 03 동주기 자전 및 목성 방향: 공전 위상 4개
- 04 목성 배경 저고도 관측, PC 시작·중간·끝
- 05 가설 OFF, ON/idle, 1.5초, 3초, 5초, 종료
- 06 반대쪽 가림·암부·역광 시각
- 07 모바일 390×844/320×568/844×390의 가설 안내와 재현/종료 버튼
- 08 이전 조종석 및 다른 관측 모드로 복귀
- 09 기본 모드/활성 모드와 반복 종료 후 렌더 통계
- 10 프로덕션 preview의 실제 정적 자산·정확한 build 기준 확인

파일명 예시: `docs/qa/europa-observation/04-route-mid-desktop.png`, `05-plume-t3-mobile.png`, `results.json`. 용량 큰 영상은 외부 별도 artifact로 관리하고 저장소에 불필요한 대형 원본을 올리지 않는다.

### 11.4 회귀 검사표

| 기능 | 검사 |
| --- | --- |
| 탐험 시작/조종석 | 기본 시작 시점·이동·상승/하강·기체 자세 플라즈마 |
| 1~4 카메라와 Shift+1~4 | 시점 전환·천체 바로가기 충돌 없음 |
| 확대/축소·천체 조작 | 휠·핀치, 목표 거리, 관측 상호 전환 |
| 목성 위성 | 유로파 이외 이오·가니메데·칼리스토의 기존 궤도와 선택 불변 |
| 엔셀라두스 | 확인된 남극 분출, E 고리·내부 단면과 UI 정상 |
| 혜성 | 두 꼬리·공전 모형·근일점 전후 관측 정상 |
| 태양풍/자기권 | 방향 화살표·잔상·스캔·별도 자기권 모드 정상 |
| 기타 | 토성 고리·해왕성 고리·명왕성/카론, 사운드·기존 UI 정상 |

**G7**: 모든 필수 과학·UX·수학·상태 테스트 통과, 의도한 시각 QA 및 기존 회귀 검사 결과 확보. 미해결 기능/하드웨어 검증이 있는 경우 상태를 구분하여 기록한다.

## 12. 단계별 개발 작업 명세 및 자체 승인 기준

실제 개발 요청을 받은 뒤 다음 순서로 실행한다. 수치·모듈 이름은 목표를 달성하면서 합리적으로 조정할 수 있지만 **기본 분출 OFF, 가설 표현, 실제 목성 위치, 단발 재현, 기존 기능 보존**은 고정 요구사항이다.

| 단계 | 실행 작업(작은 단위) | 산출물 | 게이트 |
| --- | --- | --- | --- |
| M00 | 최신 main·작업 트리·기준 테스트/화면 확인, 계획 복사 | baseline 기록, 기능 브랜치 | G0 |
| M01 | 출처·지도/정렬 검토, 파생본·seam·결측 처리 | 1K, 2K, 검증 시 4K, assets 문서 | G1 |
| M02 | 유로파 config·구체·동주기 자전·품질/오류 | data/app/textures 수정, surface/orbit tests | G1~G2 |
| M03 | 지도 점열·예시점 등록, 경도/극단 테스트 | landmarks 모듈과 등록 이미지 | G2 |
| M04 | 경로 평가·safeRect·목성 framing·관측 카메라 | camera module 및 unit tests, 경로 캡처 | G2 |
| M05 | 6초 타임라인, 순수 단발 수학·seed/페이드 | plume model 및 테스트 | G3 |
| M06 | Points/batch·shader·depth·품질·dispose | 실제 3D 분출과 테스트 | G3 |
| M07 | 관측 컨트롤, 안내·facts·focus·접근성 | observation UI/CSS, 상태 tests | G4 |
| M08 | app 상태 연결, 복원, 태양풍/타 관측·오류 처리 | 실제 탐험 연동, lifecycle QA | G5 |
| M09 | 모바일·low tier·성능과 가림 | 성능 JSON, 모바일/PC 캡처 | G6 |
| M10 | 전체 회귀, build preview, 수용 문서 | 통합 테스트, 수용 보고서, QA 자료 | G7 |
| M11 | 승인된 저장소/배포 흐름에 따라 PR 및 검증 | 검토용 변경, 배포·검증 기록(해당 작업 요청/승인 시) | G8 |

### 12.1 각 단계 공통 작업 규칙

1. 해당 단계의 기존 코드와 문서를 먼저 읽는다. 불필요한 전역 리팩토링/기존 기능 변경을 하지 않는다.
2. 구현 전에 검증할 테스트와 예상 결과를 명시한다.
3. 최소 범위 변경으로 실제 기능/자산 구현.
4. 해당 단위 테스트, 관련 browser scenario, 전체 영향이 큰 경우 전체 테스트와 build 실행.
5. 실패 시 원인 추적→수정→재실행. 시각적으로 먼저 좋아 보이는 것만으로 승인하지 않는다.
6. 자동 승인 기준을 만족한 항목에 체크하고 결과를 기록한다. 실행하지 못한 실기기·자료 검증, 접근 권한 제한은 성공으로 표시하지 않는다.
7. 다음 단계 진입. 구현하는 데 필수적인 데이터가 부족할 경우 문서에 정의한 fallback 방식으로 안전하게 진행하고 누락 부분을 남긴다.
8. 최종 상태는 ‘구현 완료’, ‘검증 완료’, ‘운영 반영 완료’의 사실을 구분한다.

### 12.2 개발 이슈 우선순위

- P0(배포 차단): 기본 비행에서 분출 발생, 가설 안내 누락·실제 분출처럼 오해, 관측 진입으로 앱 정지, 구체 내부 카메라, 다른 관측 상태 누수, 비행 목표/기체 손상, 빌드/테스트 실패.
- P1(공개 후보 차단): 실제 목성 배경 읽힘 부족, 지도 seam/UV 오류, 모바일 필수 버튼 또는 안내 가림, 재현 루프/종료 실패, 2K 지도 로딩 실패 시 기본 지도 소실, 명백한 frame hitch/누수.
- P2(품질 보완): 추가 색상 맞춤, 지원되지 않는 기기의 4K/normal 옵션, 미세 파티클 밀도·렌더 스타일, 별도 디바이스 표면 광택 조절. P2도 실제 미완료면 기록.

## 13. 빌드·PR·운영 반영 계획 (추후 개발 실행 시)

```bash
node --test
npm run build
npm run preview -- --host 127.0.0.1 --port 4188
# 별도 프로세스에서 실제 준비한 Playwright 환경 사용
QA_URL=http://127.0.0.1:4188 node scripts/europa-observation-qa.mjs
```

QA 스크립트는 구현 단계에서 만드는 파일이다. 실제 환경에 따라 PLAYWRIGHT_MODULE, CHROMIUM_EXECUTABLE 등 기존 QA 인자를 지정한다. 위 코드는 아직 실행 결과가 아니며, 프리뷰와 실제 운영 배포의 증거를 혼동하지 않는다.

- 커밋에는 feature 파일·작은 runtime 파생본·테스트·출처 및 수용 문서를 포함한다. 사용자 선행 변경, large raw imagery, 환경변수/비밀, 임시 output 등을 포함하지 않는다.
- PR 설명에 과학적 구분 요약, 변화된 경로/모션, 테스트 통과 개수, 실제 브라우저 화면, 모바일/하드웨어 한계, rollback 핵심을 남긴다.
- 기존 CI 및 Vercel preview 검증을 활용한다. 운영 반영 권한과 보호 브랜치 규칙·실제 프로젝트 연결을 확인하고 작업 범위 내에서 진행한다. 리뷰·배포 상태를 추측하지 않는다.
- 운영 반영이 요청된 경우 정확한 main merge commit 및 Vercel deployment status/URL를 확인한다. 배포된 빌드 JS/asset 버전이 후보와 일치하는지도 확인한다.
- 운영 URL에서 사용자 흐름: 일반 유로파 무분출 → 균열 따라 보기 → 가설 ON만 → 단발 재현/종료 → 일반 비행으로 복귀 smoke test.
- 회귀가 발견되면 변경 범위에 한정한 안전한 수정·검증 또는 승인된 rollback을 준비한다. 다른 개발 기능을 동시에 되돌리지 않는다.

**G8**: 개발 검수 G0~G7 확인, PR/CI 상태 및 운영 빌드 일치 증거와 실제 운영 smoke 결과가 명확함. 운영 반영을 요청받지 않은 단계에서는 G8을 미실행으로 기록한다.

## 14. 최종 인수 체크리스트

- [ ] 과학적 문구: 수증기 검출과 개별 분출 증거를 구별.
- [ ] 3D 표면: 얼음 균열·능선이 관측 자료 기반이며 결측/색 보정 공개.
- [ ] 모행성: 별도 복제 없는 실제 목성 배경.
- [ ] 동주기 자전: 유로파 body-local UV anchor 안정.
- [ ] 가설: 기본 OFF, 사용자만 시작, 6초 단발, 자동 반복 없음.
- [ ] 입자: 희미하고 가는 기둥, depth/occlusion, 단위 설명·때깔 과장 방지.
- [ ] 카메라: 경로와 자유 관측, 충돌·resize·포커스, 안전 복귀.
- [ ] 접근성: 버튼·상시 안내·키보드·모션 감소·작은 화면.
- [ ] 메모리: 프레임별 할당/중복 자원 방지, 품질/실패 처리.
- [ ] 회귀: 기존 비행·UI·특수 관측 모두 확인.
- [ ] 증거: 테스트/빌드·캡처·결과 JSON·지도 해시/출처·PR.
- [ ] 운영: 실제 반영 요청/권한 범위에서 검증 완료 또는 미실행 사실 기록.

## 15. 최종 관측 화면의 교육적 의도

유로파를 보고 “얼음 틈이 많으니 모두 간헐천일 것이다”라고 생각하게 하는 것이 아니라, **“얼음으로 덮인 위성의 표면에서는 무엇을 확인했고, 어떤 현상을 앞으로 더 찾아보아야 할까?”**라는 질문을 갖게 만드는 것이 완성 기준이다. 가설을 선택해서 잠깐 관찰 가능한 모형으로 보고, 언제든 고요한 얼음 표면으로 돌아가는 사용자 경험을 구현한다.
