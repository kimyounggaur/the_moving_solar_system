# 노을에서 우주까지 — S-0~S-16 개발·인수 기록

- 설계 원본: [상세설계서](./sky-to-space-remaster-s0-s16.ko.md)
- 개발 기준 `d2f252a0b3478d0ead48dcb0aef7438b9b0ed31c` (PR #78 병합본)
- 대상 저장소: `kimyounggaur/the_moving_solar_system`
- 작성일: 2026-12-30

## 실행

```sh
npm ci
VITE_SOLAR_SKY_S=1 VITE_SOLAR_SKY_MAIN_EARTH=1 npm run dev
```

자유 관측(4)에서 지구를 선택하고 **노을에서 우주까지**를 누른다. 자동 감상(90초), 좌우 조종, 정지 고도 탐색, 그래픽 효과 비교로 이용할 수 있다. 이 수업의 도착은 본편의 실제 비행·착륙 성공으로 기록되지 않는다.

| 단계 | 구현 |
|---|---|
| S-0 | 본편에서 분리한 상승 타임라인·모달·완료 및 복귀 |
| S-1 | 광학 깊이 LUT, 교육용 대기 산란 셰이더 |
| S-2 | 바다 마스크와 거리·시선·태양을 고려한 반짝임 |
| S-3 | 3–9 km 구름층, 경량 경로와 선택적 저해상도 3D 볼륨 광선 적분 |
| S-4 | 비등방성 HG 위상 함수 |
| S-5 | 1.8 km에서 한 번 표시되는 일시적 응결 효과 |
| S-6 | 거리에 따라 변하는 공기 원근과 안개 |
| S-7 | 근거리 구면곡률 격자와 먼 지구의 공통 표면 표현 |
| S-8 | 추력·고도에 따라 변하는 엔진 배기 플룸 |
| S-9 | 기존 XHIP 별 데이터, 지구 및 낮 하늘 가림 |
| S-10 | 육지·야간 마스크와 가상 도시 불빛 |
| S-11 | 고도 기반 노출 목표·시간 적응 (실측 휘도 측광은 제외) |
| S-12 | 태양 가림과 구름 투과율, 차체 깊이로 제한되는 가로 플레어 |
| S-13 | 현행 Earth landing의 E01/E06/E09 시각 어댑터, 공통 경로 프레임. 물리·판정·기록 및 다른 18개 천체는 기존 로직 유지 |
| S-14 | 12개 효과의 대표 장면, OFF/ON·고도 비교 및 84초 비교 투어, 롤북/검색 |
| S-15 | 기기 품질·DPR 상한·선택적 버퍼·프레임 기반 하향, 단위·WebGL·기존 착륙 검증 도구 |
| S-16 | 빌드 플래그에 의한 공개·롤백; 공개 승인 전 기본 OFF |

## 스위치

| 변수 | 기본값 | 범위 |
|---|---|---|
| `VITE_SOLAR_SKY_S` | 0 | 수업과 본편 어댑터의 최상위 스위치 |
| `VITE_SOLAR_SKY_MAIN_EARTH` | 0 | S 활성화 시 기존 지구 착륙의 세 가지 효과 |
| `VITE_SOLAR_SKY_VOLUME` | 0 | S 활성화 시 기기 검사를 통과한 입체 구름 |
| `VITE_SOLAR_SKY_DISABLE` | 빈 목록 | E01~E12 개별 차단, E03 차단 시 E04도 차단 |
| `VITE_SOLAR_GRAPHICS_G` | 기존 값 | S와 독립 |

운영 환경은 수정하지 않았다. 로컬 후보에서 사용자가 수업을 평가할 때만 S=1로 구동한다. 실제 기기 및 접근성 승인 완료 전에는 고급 경로를 켜지 않는다. S=0으로 다시 빌드하거나 이전 운영 배포를 복원하는 것이 전체 롤백 방법이다.

## 검증 실행

```sh
npm run check
npm run landing:verify
node --test tests/sky-to-space-*.test.js
node scripts/sky-to-space-qa/verify-profile.mjs
BUILD_CASE=S1 node scripts/sky-to-space-qa/lesson.mjs
BUILD_CASE=S2 node scripts/sky-to-space-qa/compare.mjs
BUILD_CASE=S3 node scripts/sky-to-space-qa/compare.mjs
BUILD_CASE=S2 node scripts/sky-to-space-qa/landing-matrix.mjs
BUILD_CASE=S3 node scripts/sky-to-space-qa/landing-matrix.mjs
node scripts/sky-to-space-qa/failures.mjs
node scripts/sky-to-space-qa/summarize.mjs
```

브라우저 작업은 Playwright 및 Chromium 설치가 필요하다. `PLAYWRIGHT_MODULE`, `CHROMIUM_EXECUTABLE`로 기존 설치를 지정할 수 있다. 기본 결과는 /tmp/sky-*에 저장되며 장비 성능 측정용이 아니다. 착륙 행렬은 기존 76개 경로 fixture를 재사용한다. `QA_BODIES`를 사용한 부분 실행은 전체 통과로 집계하지 않는다.

## 시각·과학 해석

가상 해안과 도시 분포는 학습용 절차적 데이터다. 별은 기존 XHIP 데이터에서 제공되는 경우만 성표 기반이며, 실패 시 가상 분포가 표시된다. 대기는 LUT와 근사 단일 산란, 구름은 제한된 표본의 입체 적분 또는 간편 층 표현이다. 지평선과 태양 원반 가림은 기하적 구면 모델이며 실제 관측의 기상·굴절·지형을 재현하지 않는다. 본편의 기존 실측 지형 에셋을 새 수업의 가상 해안과 혼용하지 않는다.

## 승인 상태

검증 결과는 실제 실행 결과만 아래에 기록한다. 화면 크기 에뮬레이션 및 SwiftShader 테스트는 Android Chrome, iPhone Safari, 데스크톱 실제 GPU에서의 성능·발열·10분 반복 테스트를 대신하지 않는다. TalkBack, VoiceOver, 실제 기기의 노출·화면 연속성 및 전체 고급 경로에 대한 공개 승인은 후속 검증 대상으로 남는다.
