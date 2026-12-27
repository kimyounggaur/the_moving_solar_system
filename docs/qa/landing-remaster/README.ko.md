# 19개 천체 착륙 리마스터 검증 기록

2026-12-28 KST · [설계 R-0∼R-11](../../landing-remaster-r0-r11.ko.md) · 비교 기준 `ed844bd654aa0a43bada3a6d79a117a25e8518a9`

**개발 브랜치에서 기능 검사 통과, 실기기 인수 보류.** 운영 승격이나 실기기 통과 기록으로 사용하지 않는다. 외부 DEM을 새로 수집하지 않았다. 근거리 실측 2곳, 광역 관측 6곳, PDS 형상 2곳을 구분한다. 실측 지점도 발밑 작은 암석과 교육용 장치는 제작 모형이다.

## 구현과 근거

| 구간 | 확인한 내용 | 결과물 |
|---|---|---|
| R-0 | Node 24.24.0에서 변경 전 596 + 727건과 빌드 통과. 대표 6곳 관측·비행 12경로 | [수치 기준](R0/baseline.txt), [기준 화면 크기별 기록](R0/390x844.json), 설계서 0.2·0.3 |
| R-1 | 60개 부품과 환경 모형을 각각 high·mobile GLB로 생성. Meshopt 압축, 부품별 노드·제작 근거·해시·미리보기 포함. 텍스처 없는 정점색 PBR 방식 | `scripts/landing-remaster/build-assets.mjs`, `validate-assets.mjs`. Vite 빌드마다 생성하고 검증 |
| R-2∼3 | 표면 14곳에서 삼각형과 접점 일치, 최대 발판 잔차 1.57 cm. 달은 기준점에서 서쪽 6.25 m, 남쪽 2.25 m. 데이모스만 6∼15 m 구역에 점진적 보정 적용. 원본 불변 | [위치·관절·보정량·탈출로](contact-report.json) |
| R-4∼8 | 화성 착륙은 jezero-real, 기존 교실 지도 유지. 서로 다른 지형과 장치, 착륙·접안, 금성 독립 강하를 구별 | 아래 19개 천체 표, [모바일 경로](R11/390x844.json), [PC 경로](R11/1280x720.json) |
| R-9∼10 | 거대행성은 1 bar에서 탐사정 인계 후 20 bar까지 진행. 지상 14곳은 모바일에서 즉시 전개와 둘러보기 후 전개 28건, PC에서는 이륙·복귀. 이전 기록과 새 지도 버전을 분리 | 두 경로 로그의 `passed`와 `metrics`, 인계·저장 회귀 시험 |
| R-11 | 다중 화면, 조종, 대체 경로, 반복 진입, 자동 검사와 빌드 | [조작 로그](R11/interaction.txt), [금성 자동 강하](R11/venus-auto.json), 아래 판정표 |

## 천체별 검증

관측·비행에 두 화면 크기를 조합해 천체별 4개 경로를 검사했다. GLB 개수는 공통 부품 10종을 제외한 전용 모형 수로, 고정밀판과 모바일판을 한 종으로 센다. 그리기 수치는 주 렌더러에서 표본을 채취한 누적 최댓값이다. 금성의 독립 렌더러와 탐사 전환 후의 별도 화면은 이 통계에서 제외했다.

| 천체 | 지점 | 지표 또는 대기 근거 | 전용 GLB 종 | 통과 경로 | 모바일 삼각형 / 호출 | PC 삼각형 / 호출 |
|---|---|---|---:|---:|---:|---:|
| 달 | apollo11 | 근거리 DEM + 모형 | 3 | 4/4 | 113,818 / 35 | 206,622 / 35 |
| 화성 | jezero-real | 근거리 DEM + 모형 | 5 | 4/4 | 139,284 / 35 | 265,812 / 37 |
| 포보스 | phobos-field | PDS 형상 + 교육용 접안면 | 2 | 4/4 | 77,642 / 77 | 198,418 / 78 |
| 데이모스 | deimos-field | PDS 형상 + 교육용 접안면 | 2 | 4/4 | 77,340 / 67 | 194,620 / 68 |
| 수성 | mercury-field | 광역 DEM + 모형 | 3 | 4/4 | 80,304 / 41 | 191,436 / 35 |
| 지구 | earth-test | 교육용 지표 | 3 | 4/4 | 79,330 / 37 | 170,136 / 42 |
| 금성 | maxwell 등 5곳¹ | 광역 영상 + 교육용 지표 | 4 | 4/4 | 별도 화면 | 별도 화면 |
| 타이탄 | huygens | 교육용 지표 | 3 | 4/4 | 79,086 / 43 | 176,820 / 46 |
| 유로파 | europa-field | 광역 DEM + 모형 | 3 | 4/4 | 82,710 / 50 | 171,882 / 42 |
| 이오 | io-field | 광역 DEM + 모형 | 3 | 4/4 | 81,878 / 51 | 172,698 / 44 |
| 가니메데 | ganymede-field | 교육용 지표 | 3 | 4/4 | 83,246 / 51 | 194,826 / 45 |
| 칼리스토 | callisto-field | 교육용 지표 | 3 | 4/4 | 79,008 / 41 | 177,608 / 34 |
| 엔셀라두스 | enceladus-field | 광역 DEM + 모형 | 3 | 4/4 | 84,904 / 44 | 181,396 / 37 |
| 명왕성 | pluto-field | 광역 DEM + 모형 | 3 | 4/4 | 84,366 / 51 | 192,586 / 44 |
| 카론 | charon-field | 광역 DEM + 모형 | 3 | 4/4 | 83,494 / 52 | 195,786 / 46 |
| 목성 | jupiter-clouds | 대기 모형 | 1 | 4/4 | 33,051 / 19 | 56,475 / 19 |
| 토성 | saturn-clouds | 대기 모형 | 1 | 4/4 | 40,960 / 20 | 61,583 / 20 |
| 천왕성 | uranus-clouds | 대기 모형 | 1 | 4/4 | 33,039 / 18 | 56,463 / 18 |
| 해왕성 | neptune-clouds | 대기 모형 | 1 | 4/4 | 33,039 / 18 | 56,463 / 18 |

¹ 금성 브라우저 경로에서 선택한 지점은 maxwell이다. 금성 5개 지점의 일반·생략 강하는 상태 전이 시험으로 따로 확인했다. 모든 지점의 화면을 촬영한 것은 아니다.

## R-11 판정 범위

여러 묶음에서 같은 동작을 확인하므로 서로 합산하지 않는다. 브라우저는 Chromium 158.0.8127.0과 SwiftShader다. 76경로 시험은 Vite 개발 서버에서 운영용 여행 옵션을 켜고 초기 위치를 설정해 실행했다. 시간을 가속하고 지정 시점에만 WebGL을 그렸다. 실제 속도와 프레임 누락은 별도 판정한다.

| 시험 | 이번 확인 | 인수 전 추가 확인 |
|---|---|---|
| T01 | Node 747건, Vitest 732건, 형식 검사 및 빌드 통과. Khronos 검증과 실제 디코딩, 접지 보고서 대조 통과 | 기존 500 kB 청크 경고가 남음. 앱 청크 565.78 → 566.43 kB. npm 환경의 http-proxy 경고도 존재 |
| T02 | 76/76. 실제 그리기 표시가 있고 페이지 오류와 기본 모형 대체가 없는 결과만 집계 | 배포 미리보기 주소에서 새로고침·구버전 캐시 확인 |
| T03 | 171개 배치. 공통 18곳은 조작부 크기·겹침·위치, 금성 9화면은 시작 동선. 화성 계기와 데이모스 근접 시점 수정 | 200% 확대, 색 대비, VoiceOver·TalkBack, 모든 단계의 수동 시각 검수 |
| T04 | 지상·접안 14곳 × 2품질 × 2조종 모드 물리 재생 56건. 카메라 입력 별도 검증 | 장시간 직접 조종과 기기 회전, 실물 터치 입력 |
| T05 | 금성 5지점 × 일반·생략, 브라우저 자동 강하 양쪽 출발. 대기 4곳 20 bar 기록 확인 | 기압 중간점별 강제 종료와 재개 전 조합 |
| T06 | 대표 6곳 × 2품질 × 누락·손상·지연·취소 48건 + 정상 복구 12건. 브라우저에서 달 그래픽 연결 손실 이벤트 확인 | 기기·천체별 실제 WebGL 손실과 복원 조합 |
| T07 | 달 관측 → 착륙 → 탐사 → 복귀를 시간 가속 없이 실행. 1,044개 RAF 표본과 81장 캡처, 오류 0건. 데이모스 촬영과 목성 측정 모드도 짧게 실행 | 브라우저가 스크린캐스트 프레임을 내보내지 않아 연속 스냅숏을 사용했다. 19곳의 모든 전환을 매 프레임 판독하는 검수는 미완료 |
| T08 | 주 화면 표본 중 모바일 최대 139,284삼각형·77호출, PC 265,812삼각형·78호출. 화성 모바일 로버 18,853삼각형, 크레인 동시 노출 시 20,845삼각형 | Android Chrome, iPhone Safari, 교실 PC 각 3회. 중앙 FPS·프레임 시간 p95·추가 전송량·GPU 메모리와 기존 버전의 차이 |
| T09 | 달·화성·포보스·타이탄·목성·금성 각 10회 진입·종료와 UI 정리 확인 | 예열 이후 GPU 메모리·이벤트 리스너·캐시 추세 |
| T10 | 기존 지도와 새 지도 기록 분리, 인계 값과 중복 방지 시험 | 실제 이전 릴리스 프로필의 사진·도장·탐사 기록을 업데이트 후 다시 이전 빌드에서 열기 |

## 재현 순서

저장소 루트에서 실행한다. Chromium과 playwright-core의 경로를 환경 변수로 제공한다. 기본 실행은 새 임시 경로를 사용해 이 문서의 원본 로그를 보존한다.

```bash
set -eu
npm ci
npm run check
node scripts/landing-remaster/contact-report.mjs --check
: "${CHROMIUM_EXECUTABLE:?Chromium 실행 경로}"
: "${PLAYWRIGHT_MODULE:?playwright-core 경로}"
export CHROMIUM_EXECUTABLE PLAYWRIGHT_MODULE
export QA_PRODUCTION_TRAVEL=1 VITE_LANDING_REMASTER=1 QA_REMASTER=1 QA_SCREENSHOTS=0
out="$(mktemp -d)"
QA_VIEWPORT=390x844 QA_DEPLOY=1 QA_OUTPUT_DIR="$out/mobile" node scripts/landing-motion-browser-qa.mjs
QA_VIEWPORT=1280x720 QA_DEPLOY=0 QA_OUTPUT_DIR="$out/pc" node scripts/landing-motion-browser-qa.mjs
QA_VIEWPORT=390x844 QA_BODIES=venus QA_VENUS_AUTO=1 QA_OUTPUT_DIR="$out/venus" node scripts/landing-motion-browser-qa.mjs
QA_MATRIX=1 QA_VISUAL_DIR="$out/visual" node scripts/landing-motion-interaction-browser-qa.mjs
QA_BODIES=all QA_DEPLOY=1 QA_OUTPUT_DIR="$out/continuity" node scripts/landing-remaster/continuity.mjs
```

- 녹화에서 RAF 시각과 JPEG 표본을 함께 확인한다. 강하 전후, 발판 접촉과 완충, 탐사 인계, 복귀 사이의 카메라·기체·지면 관계를 살핀다. 대기형을 20 bar까지 촬영할 때는 QA_20BAR=1을 추가한다.
- 별도 성능 실행은 QA_MEASURE=1로 녹화를 끄고, 실험용 PC에서는 QA_GPU=1 QA_HEADED=1로 소프트웨어 렌더러 강제를 해제한다. 실제 활성 GPU는 별도로 확인한다. performance.json에는 상위 창 RAF 간격·렌더러 객체 수·리소스 전송량을 담는다. 캐시·완료되지 않은 요청·별도 렌더러는 개발자 도구와 교차 확인한다. 이 도구가 iOS Safari 측정을 대신하지 않는다.
- Vite 빌드 시 VITE_LANDING_REMASTER=0을 적용해 다시 빌드하면 공통 리마스터를 끌 수 있다. 특정 천체만 제외할 때는 생성기에서 해당 항목의 enabled를 false로 내리고 재검증한다. 생성된 파일만 수정하면 다음 빌드가 덮어쓴다. 운영 전환 및 데이터 삭제는 이번 작업에 포함하지 않았다.
