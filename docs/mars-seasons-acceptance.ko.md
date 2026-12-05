# 화성의 계절과 극관 · 인수 기록

2026-12-05 · 원본 설계 v1.0

설계서 [mars-seasons-design.ko.md](mars-seasons-design.ko.md). 작업 경로는 원본 저장소 main의 ebf56afa2199eccd9ab6555152336d2c2db39b34에서 분기했다. 기존 카이퍼벨트 작업 트리를 보존했다. 1단계 수업과 2단계 일반 비행 장면을 독립 커밋으로 다루었다.

## 단계별 구현

| 단계 | 산출물/실행 |
|---|---|
| W00 | 7214805, 기준 고정 캡처 4종 2회 반복, 기존 검사 |
| W01 | 851accc, mars.js 및 공개 타입, 단위 시험 11개 |
| W10~W13 | efd70a5, 계산과 SVG, 탐사 카드·광학 장비 경로, 일지 및 미션 |
| W14 | 6b7a258, 수업 인수 17종, 네 장면 캡처 픽셀 동일 |
| W20 | 137a536, 축 고정·계절 서리·극지방 관측, 독립 통합 후보 ea21eab |
| W30 | 실제 검수 결과·설계 원문·근거 파일 저장 |

## 실행 환경 및 시험 수

- Node 24.22.3, npm 11.19.1, Chromium 153.0.8010.0 / ANGLE SwiftShader, DPR 1. 수업 날짜 2026-12-05T00:00:00+09:00(Asia/Seoul).
- `npm run check`: Node, Vitest, tsc, vite build. 각 로그는 [기준](qa/mars-seasons/baseline/check.log), [1단계](qa/mars-seasons/stage1/check.log), [2단계](qa/mars-seasons/stage2/check.log).

| 단계 | Node | Vitest | 타입 | 빌드 |
|---|---:|---:|---|---|
| W00 | 223/223 | 154/154 | 통과 | 통과 |
| W10~14 | 234/234 | 170/170 | 통과 | 통과 |
| W20 | 240/240 | 170/170 | 통과 | 통과 |

## W14 학생 동선

원본 [브라우저 결과](qa/mars-seasons/stage1/report.json). 첫 실행은 W01 HEAD의 작업 트리에서 수업 구현을 빌드한 결과이며, 이후 commit을 소급하지 않았다. A04는 네 크기, A17은 네 크기×2 모션 설정, 전체 27개 화면별 실행.

| ID | 판정 | 주요 검사 |
|---|---|---|
| MS-A-01 | 통과 | 일반 비행에서 탐사 카드 진입, 오늘 63.6솔 |
| MS-A-02 | 통과 | Esc 복귀·포커스·노을 추천 |
| MS-A-03 | 통과 | 광학 장비 진입·복귀 |
| MS-A-04 | 통과 | 6개 장면 수치 및 네 크기 |
| MS-A-05 | 통과 | 20솔/초, 151.1솔·193.4솔에서 멈춤 |
| MS-A-06 | 통과 | 수동 정지·0.1솔 스냅 |
| MS-A-07 | 통과 | 668.6솔 연말/처음부터 |
| MS-A-08 | 통과 | 키보드 64.6→94.6→668.6→0, 비행 입력 격리 |
| MS-A-09 | 통과 | 오늘로, 2027-04-17 08:00 시계 |
| MS-A-10 | 통과 | 극관 서리 생략 및 축 각도 |
| MS-A-11 | 통과 | 계절 길이, 30솔 점 23개, 재생 동기화 |
| MS-A-12 | 통과 | 지구 비교, 동일 축척 궤도 73.5 |
| MS-A-13 | 통과 | 중복 저장 한 건 |
| MS-A-14 | 통과 | 부족한 근거 차단·최대 대조 쌍 |
| MS-A-15 | 통과 | 오답/정답/새로고침 복원 |
| MS-A-16 | 통과 | 일지 안팎 수업 복귀 |
| MS-A-17 | 통과 | 4개 화면, 44px, 동작 줄이기, 오버플로 |

첫 번째 추가 화면 재검(글자 폭 검사 강화): [수정 후 결과](qa/mars-seasons/stage1/final-recheck/report.json). MS-A-11 통과, MS-A-12 실패, MS-A-17 실패.

최종 글자 위치 보정 후 재검: [수정 후 결과](qa/mars-seasons/stage1/final-recheck-2/report.json). MS-A-12 통과, MS-A-17 통과.

## W20 일반 비행

공통 작동 수치와 캡처는 [통합 후보 검수](qa/mars-seasons/stage2/report.json). 후보 ea21eab의 제품 코드를 W14 커밋 위로 체리픽한 것이 137a536이다.

| 시각(초) | Ls 기대/실측 | 북극관 끝 기대/실측 | 남극관 끝 기대/실측 |
|---:|---:|---:|---:|
| 0 | 90.0 / 90.00 | 80.0 / 80.00 | 55.0 / 55.00 |
| 15.75 | 180.7 / 180.72 | 79.8 / 79.80 | 55.2 / 55.24 |
| 31.5 | 271.4 / 271.44 | 55.0 / 55.00 | 85.0 / 85.00 |

극지방 카메라 실제 각도 17.52794°와 19.04676° (허용 ±0.3°). 축 방향의 각 성분은 공전/자전에서 일정했다.

| ID | 판정 | 근거 |
|---|---|---|
| MS-F-01 | 통과 | 240+170 시험 및 타입·빌드 |
| MS-F-02 | 통과 | [실측 보고](qa/mars-seasons/stage2/report.json) |
| MS-F-03 | 통과 | [실측 보고](qa/mars-seasons/stage2/report.json) |
| MS-F-04 | 통과 | [실측 보고](qa/mars-seasons/stage2/report.json) |
| MS-F-05 | 통과 | [실측 보고](qa/mars-seasons/stage2/report.json) |
| MS-F-06 | 통과 | 탐사·패널 UX·MS-A-04 회귀 보고서 |

- [최종 SVG 글자 보정 전 A04 재검 (후속 변경은 비교 제목 좌표만)](qa/mars-seasons/stage2/final-recheck/report.json): MS-A-04 통과

- [2단계 mars-seasons](qa/mars-seasons/stage2/regression/mars-seasons/report.json): 1 결과, 실패 0.

- [2단계 panel-ux](qa/mars-seasons/stage2/regression/panel-ux/report.json): 7 결과, 실패 0.

- [2단계 exploration](qa/mars-seasons/stage2/regression/exploration/report.json): 7 결과, 실패 0.

## 고정 캡처 해시 비교

[W00](qa/mars-seasons/baseline/report.json) · [W14](qa/mars-seasons/stage1/capture/report.json) · [W20](qa/mars-seasons/stage2/capture/report.json) · [픽셀 대조](qa/mars-seasons/stage2/screenshot-pixel-diff.json). 동일 캡처 설정으로 두 번 반복해 재현했다.

| 장면 | W00 SHA-256 | W14 | W20 SHA-256 | 변경 이유 |
|---|---|---|---|---|
| home | `c9e257fa1a01fc92075b5b4edd15bd6d1ac8c3047085b4471c21acac6c26bbaa` | 동일 | `954aa39f690767e2e5b825e087efcbd76ee3ee8af2d2053d7d69f886afb272f3` | 화성이 나타나는 3픽셀만 변경 |
| mars | `f1104215ff1c7950c1390d0c7b7ca00a2a07839d1554597fe0347cf72a5de279` | 동일 | `9e15ba8cd45cfe399f1c985b1de42052e5194382549ee3102f50734256ea3021` | 고정 축 및 서리 |
| saturn | `6cda21d18ba12ed660b2ce181ca1f591a8720bb9d8b558369e222fcc963be48f` | 동일 | `6cda21d18ba12ed660b2ce181ca1f591a8720bb9d8b558369e222fcc963be48f` | 동일 |
| sun | `d19537687a907cb6d3e6b2ff5df5ecd6dab0008548522987792e5ce1c3c861f7` | 동일 | `d19537687a907cb6d3e6b2ff5df5ecd6dab0008548522987792e5ce1c3c861f7` | 동일 |

## 기존 기능 검수

- [baseline/panel-ux](qa/mars-seasons/baseline/regression/panel-ux/report.json): 통과 6, 실패 1. 최초 실패는 후속 개별 재시도와 함께 판정.
- [baseline/exploration](qa/mars-seasons/baseline/regression/exploration/report.json): 통과 6, 실패 1. 최초 실패는 후속 개별 재시도와 함께 판정.
- [baseline/mars-sunset](qa/mars-seasons/baseline/regression/mars-sunset/report.json): 통과 5, 실패 4. 최초 실패는 후속 개별 재시도와 함께 판정.
- [stage1/panel-ux](qa/mars-seasons/stage1/regression/panel-ux/report.json): 통과 7, 실패 0. 최초 실패는 후속 개별 재시도와 함께 판정.
- [stage1/exploration](qa/mars-seasons/stage1/regression/exploration/report.json): 통과 5, 실패 2. 최초 실패는 후속 개별 재시도와 함께 판정.
- [stage1/rulebook](qa/mars-seasons/stage1/regression/rulebook/report.json): 통과 8, 실패 0. 최초 실패는 후속 개별 재시도와 함께 판정.
- [stage1/mars-sunset](qa/mars-seasons/stage1/regression/mars-sunset/report.json): 통과 9, 실패 0. 최초 실패는 후속 개별 재시도와 함께 판정.
- [actual-timing-retry 재검](qa/mars-seasons/baseline/regression/exploration/actual-timing-retry/report.json): 통과 0, 실패 1.
- [quiet-retry 재검](qa/mars-seasons/baseline/regression/exploration/quiet-retry/report.json): 통과 1, 실패 0.
- [retry 재검](qa/mars-seasons/baseline/regression/mars-sunset/retry/report.json): 통과 4, 실패 0.
- [hypothesis-retry 재검](qa/mars-seasons/stage1/regression/exploration/hypothesis-retry/report.json): 통과 1, 실패 0.
- [quiet-retry 재검](qa/mars-seasons/stage1/regression/exploration/quiet-retry/report.json): 통과 1, 실패 0.

## 사람 확인과 남은 검수

브라우저 화면을 자동 측정하고 에이전트가 대표 화면(320/390 세로, 지구 비교, 일반 비행 화성)을 열어 확인했다. 실제 학생 사용·실물 모바일·Safari·낭독기의 발화·장시간 수동 비행은 사람 검수 미확인 상태로 남긴다. 화성 관측 일지에는 모형의 근사 표기를 유지한다.

## 설계 적용과 결정 기록

- 작성된 설계의 기본값을 채택했다. 화성 추천은 푸른 노을, 시작은 오늘의 솔, 미션 10°, 재생 20솔/초, 일반 비행 축 25°, 수업 25.19°. 1단계와 2단계를 분리했고 다른 화성 수업은 범위에 포함하지 않았다.
- 춘분 올림 계산의 IEEE -0을 +0으로 처리해 원문의 정확한 장면 배열을 맞췄다.
- 대기 질량의 약 30%에 해당하는 이산화탄소가 계절에 따라 언다는 뜻이 분명하도록 과학 문구를 한 번 명확하게 다듬었다.
- 90°의 서리 숨김 센티널은 smoothstep의 극점 잔류를 방지하도록 알파 0 처리했다.
- 기존 노을 검수에서 이미 직접 세부 기록이 열리는 동선을 검증한 뒤 목록의 같은 기록으로 다시 들어가도록 수정했다. 기존 관측 결과·사진 조건은 보존했다.
- 유로파 재생 시간의 호스트 대기·캡처 시간이 측정에 섞여 실패하여, 브라우저 내 상태 전환 시각을 측정하도록 시험 코드를 정정했다. 종전 허용 구간은 유지했다. 소프트웨어 렌더링 경합 시 초기 실패 기록도 보관했다.
- 계절 띠의 레이블 겹침을 방지하도록 글자 좌표·폭을 조절했다. 칸의 길이·위치와 시계 계산은 그대로다.
- main 병합 및 운영 배포는 별도 작업이다. 이 인수 기록은 현재 작업 브랜치의 로컬 검수 결과를 기록한다.
