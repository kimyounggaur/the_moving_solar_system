# 수성·금성 보강 인수 기록

2026-12-04 · [상세 설계서](mercury-venus-design.ko.md)와 [개발 프롬프트](mercury-venus-prompt-guide.ko.md) 기준. 원 설계 기준 main `8c50527d81a5cb1f3317c91704cfdf692df3a948`, 선행 작업 PR #30의 구현을 재사용하여 상세 설계와 프롬프트의 계약에 맞춰 보강했다.

## 개발 완료 범위

| 작업 | 구현·검수 결과 |
| --- | --- |
| W00–W01 | 기준 빌드, 동일 조건의 반복 RGBA 해시, 금성 일반 장면 성능 측정, 설계 부록 B 공통 모형과 타입·시험 |
| W10–W14 | 금성 위상 7개 장면 및 수성 비교, 10° 관측 제한, 실제 범위/교육 모형 표기, 임의 날짜 저장, 일지 두 기록 판정 |
| W20–W24 | 수성 태양일 176일·깃발 A/B/C, 근일점 확대 16일과 발자취, 같은 깃발 한낮/한밤 미션 |
| W30–W34 | 네이티브 금성 3D 하루/구름 관측, 속도·투명도, 결손 이미지 복구, 독립 시계, 동일 탐사 수업의 금성 보기 및 두 해돋이 미션 |
| W40–W42 | 열화상 수성 낮/밤 .92/.10, 금성 낮/밤 .95/.95, 3단계 온도 비교·일지 미션 |
| W50 | 선택 항목 적용. 수성 `50 / 3`, 금성 `−6.5` 자전값 보정, 전/후 기준 갱신 |
| W60 | 전체 인수 검사, 53개 인수 항목 및 재현 기록 정리. 실물 기기와 학생 평가는 별도 확인 필요. |

## 검사 결과

- 기준 커밋: `npm run check` Node 195/195, Vitest 126/126, 타입 검사와 빌드 성공.
- 후보 통합: `npm run check` Node 231/231, Vitest 173/173 (합계 **404개**), 타입 검사와 Vite 빌드 성공.
- Chromium 158.0.8127.0, SwiftShader, DPR1. 실제 조작을 사용한 검수에서 금성 위상 221·271일, 수성 0·88일, 금성 0·117일, 수성 낮·금성 밤 기록과 결론을 IndexedDB에 저장했다. 잘못된 날짜/짝을 제출할 수 없는지도 검사했다.

설계 11.2절의 **53개 인수 항목**(A 12, B 12, C 16, D 8, E 3, R 2)을 개별 기록했다. A~D 합계 48개 브라우저 사례 모두 통과했다. 제어 시계는 브라우저의 실제 재생 조작부와 프레임 경로를 검증하며 실제 기기의 성능과 별개다.

| 인수 | 판정 | 결과와 증거 |
| --- | --- | --- |
| MV-A-01 | 통과 | 금성 추천 단추 → 위상 패널, 0일 · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-02 | 통과 | 제어 시계 22.6초 이내 221일 정지(22.1초 ±0.5초) · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-03 | 통과 | 221일: 24.1334″, 밝은 비율 0.500694, 이각 46.3302°, evening · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-04 | 통과 | End → 584일, ← → 583일, PageDown → 573일 · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-05 | 통과 | 256일 39.0″, 292일 hidden 및 기록 제한·이유 표시 · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-06 | 통과 | 망원경 밝은 부분 경로와 litPath 일치, 반지름 38.95685px · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-07 | 통과 | 363일 새벽 밝은 쪽 왼쪽, SVG scale(-1,1) · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-08 | 통과 | 221일 일지 카드 저장, 같은 날짜 중복 기록 제한 · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-09 | 통과 | 221·271일 저장·미션 완료, 221·230일 거절, 같은 배율 · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-10 | 통과 | 수성 선택 후 36일의 22.8°, 기록 제한 · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-11 | 통과 | 동작 줄이기: 재생 숨김, 다음 장면 221일 · [결과](qa/mercury-venus/stage1/report.json) |
| MV-A-12 | 통과 | 네 화면 넘침 0, 작은 단추 0; 320×568 그림 두 개·Tab 순환·Esc 포커스 복귀 · [결과](qa/mercury-venus/stage1/report.json) |
| MV-B-01 | 통과 | 수성 추천 단추 → 하루 패널 0일 한낮 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-02 | 통과 | 제어 시계 각각 11.5초 이내 44일 해넘이, 88일 한밤 정지 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-03 | 통과 | 88일 자전 1.50/공전 1.00, 176일 3.00/2.00 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-04 | 통과 | 0일 중심 (262,150), 44일 (38,150), 0일 깃발 방향 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-05 | 통과 | 0일 해 (150,22), r=9.1; 44일 (270,92), r=6.0; 88일 한밤 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-06 | 통과 | B·C의 다섯 장면 명칭 모두 설계 5.3절과 일치 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-07 | 통과 | τ −8→+8 제어 시계 16.5초 이내, −2일 뒤로, 0일 r=26 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-08 | 통과 | 발자취 65점, x 103.342~136.658, 중간 감소 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-09 | 통과 | 0·88일 미션 완료, 0·44일 거절 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-10 | 통과 | 88일 한밤 일지 깃발 머리 x=104.0, 해 반대편 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-11 | 통과 | 동작 줄이기 44일 다음 장면, 근일점 5개 장면 단추 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-B-12 | 통과 | 네 화면 넘침 0, 작은 단추 0; 320×568 궤도와 하늘 띠, 키보드·복귀 · [결과](qa/mercury-venus/stage2/report.json) |
| MV-C-01 | 통과 | 네이티브 진입, active·body 클래스, FOV 24 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-02 | 통과 | 0·29·58·88·117일 각각 동일 날짜 렌더 RGBA SHA-256 반복 일치 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-03 | 통과 | 0→1일: 깃발 x 630.125→615.837, 시각 90°→86.9165° · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-04 | 통과 | 장면 5개 상태 문구: 서쪽 해돋이·한낮·동쪽 해넘이·한밤·다음 해돋이 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-05 | 통과 | 제어 프레임 시계 3초: 하루 12일, 구름 3.00일 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-06 | 통과 | 117일 종료·알림, 재생 재개 시 0일 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-07 | 통과 | 구름 상태 반투명→걷기→실제처럼, opacity 0.55→0→1 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-08 | 통과 | 4일 1.0바퀴, 117일 29.25바퀴 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-09 | 통과 | 종료 단추·Esc·대상 변경·개요·모드·다른 관측, 각각 active=false 및 FOV 50 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-10 | 통과 | 시점 복원 cam=(0,42.822,88.938), tgt=(0,0,0), 동일 t 해시 일치 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-11 | 통과 | 네 화면 안전 영역 안 구름 껍질, 390×844 지름 208.03px, 320×568 153.79px · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-12 | 통과 | 고정 4장면 모두 W50의 승인된 갱신 기준과 일치, 반복 렌더 동일 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-13 | 통과 | 30초 관측 p95 166.7ms / 일반 금성 기준 816.6ms = 0.204배 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-14 | 통과 | 표면 이미지 실패 시 구름 불투명 경로, 두 이미지 실패 시 세션 종료·안내 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-15 | 통과 | 동작 줄이기·8개 조작부 접근성, Esc 후 금성 하루 하이라이트 단추 포커스 복귀 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-C-16 | 통과 | 일지 0·117일 미션 완료, 0·58일 거절 · [결과](qa/mercury-venus/stage3/report.json) |
| MV-D-01 | 통과 | 금성 열화상 카메라 선택 가능 · [결과](qa/mercury-venus/stage4/report.json) |
| MV-D-02 | 통과 | 수성 낮/밤 .92/.10, 금성 .95/.95, 범례 0~1 및 상대 열 신호 · [결과](qa/mercury-venus/stage4/report.json) |
| MV-D-03 | 통과 | 구름 아래 표면 모형값·실제 궤도 열은 구름 꼭대기, 약 −47°C 안내 · [결과](qa/mercury-venus/stage4/report.json) |
| MV-D-04 | 통과 | 3D 금성 낮/밤 색상 RGBA(253,234,161,255), 두 영역 각 77,159픽셀 일치 · [결과](qa/mercury-venus/stage4/report.json) |
| MV-D-05 | 통과 | 수성 낮·금성 밤 미션 완료, 수성 밤·금성 밤 거절 · [결과](qa/mercury-venus/stage4/report.json) |
| MV-D-06 | 통과 | 온도 3단계 수치 일치, 막대 폭 ②(55,28.375,31.75) → ③(55,92.125,36)px · [결과](qa/mercury-venus/stage4/report.json) |
| MV-D-07 | 통과 | 기록 없을 때 수성·열화상 카메라 추천 경로 · [결과](qa/mercury-venus/stage4/report.json) |
| MV-D-08 | 통과 | 방향키 단계 전환 및 막대 aria-label, 네 화면 검사 · [결과](qa/mercury-venus/stage4/report.json) |
| MV-E-01 | 통과 | 수성 50/3, 금성 −6.5, inner-spin 단위 시험 통과 · [결과](qa/mercury-venus/stage5/report.json) |
| MV-E-02 | 통과 | 브라우저 금성 회전 방향 변위 −0.463989rad(t=0→3), 수성 3:2 비율 단위 시험 통과 · [결과](qa/mercury-venus/stage5/report.json) |
| MV-E-03 | 통과 | home 6px·sun 2,619px만 변경(모두 수성/금성 원반 범위), moon/saturn 동일 · [결과](qa/mercury-venus/stage5/report.json) |
| MV-R-01 | 통과 | 최종 npm run check: Node 231/231, Vitest 173/173, 타입 검사·빌드 통과 |
| MV-R-02 | 실패(시간 기준) | 기존 탐사 7개 구역 중 6개 통과. 유로파 실제 WebGL 관측이 9,902ms, 단독 재검사 8,347ms로 최대 8,000ms 기준 초과(사진·증거 획득, 페이지·자산 오류 0). 패널 경로 14개 및 네이티브 복귀, 금성 레이더·수성 열 신호 모두 통과. [기존 탐사](qa/mercury-venus/existing-regression.json), [패널 경로](qa/mercury-venus/panel-route.json), [복귀 재시도·기존 활동](qa/mercury-venus/extra-regression.json) |

**인수 결과: 53개 중 통과 52개, 실패 1개, 미실행 0개**(사람 검수 6개 별도 미실행). 새 수성·금성 기능 A~D 48개 모두 통과. R02는 기존 유로파 관측의 실제 시간 제한 초과 때문에 통합 인수 완료 조건 전체를 충족하지 못했으며 원래 기준을 완화하지 않았다.

추가 기존 검수: 혜성 브라우저 QA(데스크톱·모바일·생명주기·회귀) 4개 구역 재실행 통과, 페이지 오류 0. 두 기존 QA 스크립트는 선행 UI 변경으로 더 이상 유효하지 않은 광학 상태 문구·접힌 메뉴 진입 절차만 수정하고 검수 조건 및 원래 수치 제한은 유지했다. [원본/재시도 보고](qa/mercury-venus/existing-regression.json).

추가 검수: 네이티브 20회 진입·종료 후 geometry 48, textures 23으로 유지했다. [망원경](qa/mercury-venus/stage1/phase-271.jpg) · [위상 미션](qa/mercury-venus/stage1/mission.jpg) · [수성 근일점](qa/mercury-venus/stage2/mercury-passage.jpg) · [수성 미션](qa/mercury-venus/stage2/mercury-mission.jpg) · [금성 390×844](qa/mercury-venus/stage3/native-390x844.jpg) · [온도 비교](qa/mercury-venus/stage4/heat-step-3.jpg).

### 고정 장면 회귀와 기준 갱신

`?capture&t=3&solar=off`, 1440×900 DPR1에서 같은 브라우저/렌더러의 WebGL RGBA를 SHA-256으로 비교했다. 후보는 W50의 독립 변경으로 산출한 새 기준 네 장면과 일치한다. [W00](qa/mercury-venus/baseline/report.json), [W50 기준](qa/mercury-venus/stage5/baseline.json), [후보](qa/mercury-venus/stage3/regression.json).

| 장면 | W00 | W50 이후 |
| --- | --- | --- |
| home | `c9e257fa1a01` | `f597d88a5353` |
| moon | `e73f734746b3` | 동일 |
| saturn | `6cda21d18ba1` | 동일 |
| sun | `d19537687a90` | `01d6163b571e` |

### 성능과 검수 범위

- 일반 금성 장면 RAF p95 816.6ms, 독립 금성 3D 관측 p95 166.7ms(각 30초), 비율 0.204. 공유 실행 환경의 소프트웨어 GPU 측정값이므로 실제 기기의 속도를 보장하지 않는다.
- 1440×900, 390×844, 320×568, 844×390 크기에서 수업·관측을 점검했다. 버튼 44px, 가로 넘침 없음, 키보드 조작, 모형 그림, 닫기·포커스 복귀·동작 줄이기 동작을 시험했다. 실제 스마트폰 GPU, 화면 낭독기 청취, 학생 대상 교육 평가 및 물리 기기 프레임 목표는 미측정이다.
- `docs/mercury-venus-assets.ko.md`에 금성 이미지 출처 확인과 구름 전용 대체 경로를 기록했다. PNG 증거는 보고서 용량을 줄이기 위해 JPEG로 저장하며, 원시 RGBA 해시와 열화상 픽셀 검사는 변환 전 렌더 결과로 판정했다.

### 11.3 실제 사람 검수 (6개 미실행)

설계의 사람 대상 검수는 자동화 결과로 대체하지 않았다. 실제 스마트폰과 대상 학생이 있는 상황에서 확인해야 하므로 아래 6개는 모두 미실행이다.

| 확인 항목 | 상태 |
| --- | --- |
| 설명 없이 망원경의 커지면서 가늘어지는 모습 인식 | 미실행 |
| 수성의 88일째 한밤에 대한 놀라움, 그림·계기 중 시선 순서 | 미실행 |
| 3D 하루 보기 배속에서 구름 움직임의 편안함 | 미실행 |
| 온도 비교 카드 ②→③에서 금성 막대 변화의 체감 | 미실행 |
| 쉬운 말과 괄호 속 용어의 대상 학생 적합성 | 미실행 |
| 실제 폰에서 손가락의 손잡이·장면 단추 조작 용이성 | 미실행 |

## 설계서와 검수 환경의 차이

- 업로드한 상세 설계서(v1.0)와 프롬프트 가이드(본문의 v1.1 참조)는 수정하지 않고 원본 그대로 보존했다. 두 문서에서 일치하는 고정 수치와 최신 가이드의 단계 의존성을 적용했다.
- 선행 PR의 관측일지·장비·복귀 경로를 재사용하여 기존 형식의 관측은 읽기 전용으로 보존하고 새 모형 기록만 새 미션의 증거로 인정한다. W50은 사용자가 승인한 자율 개발 범위에서 선택 적용했다.
- 교육 모델 수치는 동일하다. 실제 폰과 사람 검수, 공유 호스트의 소프트웨어 GPU 및 실제 시간 측정의 한계는 위에 별도로 기록했다.

## 재현

```sh
npm ci
npm run check
npm run preview -- --port 4196 --strictPort
# 별도 터미널, 설치된 Playwright 모듈과 Chromium 경로 지정 가능
node scripts/venus-phases-browser-qa.mjs
node scripts/planet-day-browser-qa.mjs
node scripts/venus-day-observation-qa.mjs
node scripts/venus-heat-browser-qa.mjs
node scripts/panel-ux-browser-qa.mjs
node scripts/exploration-browser-qa.mjs
node scripts/comet-observation-qa.mjs
node scripts/mercury-venus-baseline-qa.mjs --compare docs/qa/mercury-venus/stage5/baseline.json
```

환경 변수 `QA_URL`, `QA_OUTPUT_DIR`, `PLAYWRIGHT_MODULE`, `CHROMIUM_EXECUTABLE`을 사용할 수 있다. 일부 시나리오를 재검사할 때 `QA_LAYOUT_ONLY=1`, `QA_TEST_IDS=MV-B-01,MV-B-09,MV-B-10`, `QA_SECTIONS=mobile`을 사용했다. 단계별 JSON의 실제 성공 경로를 인수 결과로 기록했다.
