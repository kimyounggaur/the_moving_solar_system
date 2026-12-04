# 움직이는 태양계 · 달의 모양이 바뀌는 까닭 구현 인수 기록 (2단계 부분 인수)

- 날짜: 2026-12-05 (KST).
- 대상: `kimyounggaur/the_moving_solar_system`의 달 추천 활동, 탐사 수업과 관측일지 미션, 일반 비행 장면의 달 회전.
- 상세 설계: [v1.0](moon-phases-design.ko.md), [바이브코딩 프롬프트 v1.0](moon-phases-prompts.ko.md), [화면 시안](moon-phases-mockup.ko.html).
- 기준: `8c50527d81a5cb1f3317c91704cfdf692df3a948` (`main`).
- 1단계 구현: `50ef4fd48a622f757a047f29031a2e2250993bc1`; 1단계 검수 head `1934842d5e42e3989b3d3e873c811d75155d6beb`, [PR #32 main 병합](https://github.com/kimyounggaur/the_moving_solar_system/pull/32) `ca583d7988627b7b0ca3a785c0ac6cd3c65bc9d1`.
- 최종 구현 커밋: `aea80a255d2b0eb6b01741c768a813949a20d1c3` (W20 기능 코드; 후속 인수·검수 전용 커밋 별도).
- 범위: **1단계 수업과 미션 구현 및 인수 완료. 2단계 일반 비행 달 회전 구현 및 검수, 기존 A08 오류 때문에 최종 인수와 main 병합 보류.**

## 구현

| 작업 | 구현 범위와 결과 | 새 파일 및 기록 |
| --- | --- | --- |
| W00 | 기준 검사와 같은 환경의 고정 캡처 네 장면을 두 번 검사. 기준 탐사 controls의 기존 준비 문구 불일치도 별도 기록 | `scripts/moon-phases-baseline-qa.mjs`, [기준 report.json](qa/moon-phases/baseline/report.json) |
| W01 | 공통 천문 모형과 타입 선언, 9개 Node 시험을 문서 코드 블록 그대로 추출하고 실행 | `src/earth-moon.js`, `src/earth-moon.d.ts`, `tests/earth-moon.test.js` |
| W10 | 날짜, 재생, SVG 경로·좌표, 한국어 문구, 엄격한 원시 측정값 검증, 기록 계약 | `src/exploration/moonPhases.ts`, `moon-phases-texts.ts`, `moonPhases.test.ts` |
| W11 | 달 추천 활동을 수업으로 변경, 기존 광학 충돌구 경로 보존, 독립 수업 진입·중단·복귀 포커스·기록·세 자료 카드 연결 | `src/exploration/MoonPhasesPanel.tsx`, `moonPhases.css` |
| W12 | 궤도 그림, 모양·뜨는 때·같은 면 보기, 그림자, 날짜, 장면 버튼, 재생·동작 줄이기, 화면별 배치 | `src/exploration/earthMoonSvg.tsx` 및 패널·CSS 보강 |
| W13 | 40%포인트 차이와 다른 날짜의 두 기록, 가장 큰 차이 쌍 자동 선택, 오답별 차이 설명, 결론 영속 저장, 일지 카드 | `src/exploration/earthMoonComparison.ts`, `earthMoonComparison.test.ts`, `EarthMoonJournalCards.tsx` |
| W14 | EM-A-01~16 16/16, 고정 캡처 네 해시 동일, 기존 패널·탐사·롤북 브라우저 검수 통과 | `scripts/moon-phases-browser-qa.mjs`, [1단계 report.json](qa/moon-phases/stage1/report.json), [회귀 report.json](qa/moon-phases/stage1-regression/report.json), [기존 검수](qa/moon-phases/existing-regression.json) |
| W20 | 달 몸체에 `MOON_NEAR_SIDE_YAW` 고정, `SPIN_T.moon`만 제거, `ORBIT_T.moon` 보존. 실제 달 방향 각도 및 독립 시계 검수 | `tests/earth-moon-flight.test.js`, `scripts/moon-phases-native-qa.mjs`, [W20 기준](qa/moon-phases/stage2/report.json), [각도 검수](qa/moon-phases/stage2/native-report.json) |
| W30 | 통합 검수 결과 기록(부분 인수), 설계서 판 기록. 기존 A08 실패가 남아 완전 인수 아님 | 이 문서, `docs/qa/moon-phases/` |

## 완료 기준

| 기준 | 결과 | 근거 |
| --- | --- | --- |
| 수업 한 차시 | 통과. 서로 다른 밝기 두 기록으로 미션 완료 및 재접속 뒤 기록·결론 확인 | EM-A-12~15 |
| 1단계 | 통과. 추천·직접 진입·복귀, 장면 6개, 모양·뜨는 때·같은 면, 화면 회귀 4개 모두 통과 | EM-A-01~16, stage1-regression |
| 2단계 | 달 방향·회귀·새 수업·기존 탐사 통과. 기존 인트로 A08만 기준 미달(기준 커밋 동일 재현)로 최종 인수 보류 | EM-F-01~06 |

## 재현 및 검수 환경

| 시점 | Node | Vitest | 실패 | 타입 검사 / Vite 빌드 |
| --- | ---: | ---: | ---: | --- |
| W00 기준 | 195 | 126 | 0 | 통과 / 통과 |
| W14 1단계 | 204 | 148 | 0 | 통과 / 통과 |
| 최종 W30 | 207 | 148 | 0 | 통과 / 통과 |

- 브라우저: Chromium 153.0.8010.0, SwiftShader 소프트웨어 WebGL, Playwright.
- 화면 크기: 390×844, 320×568, 844×390, 1440×900 CSS px. 고정 캡처는 1440×900, DPR 1 및 `?capture&t=3&solar=off`.
- 브라우저 검수는 실제 UI 조작과 페이지의 실제 시간으로 진행했다. IndexedDB는 각 검수의 사적 브라우저 컨텍스트에서 읽기만 했고 쓰기는 UI를 통해 수행했다. A05·A07은 별도 실제시간 검수에서 재생과 자동 정지를 다시 측정했다.
- 수행한 검사 명령: `npm run check`, `node --test tests/earth-moon.test.js`, `npm run build`, `npm run preview -- --port 4196 --strictPort`에 해당하는 로컬 preview(실행별 포트·주소는 보고서 참조), 아래 각 QA 스크립트. 새 프로젝트 의존성을 추가하지 않았다.

```sh
npm run check
npm run preview -- --port 4196 --strictPort
# 다른 터미널에서, 기존 외부 Playwright와 Chromium 사용
QA_URL=http://127.0.0.1:4196 QA_OUTPUT_DIR=/tmp/moon-phases-qa \
  node scripts/moon-phases-browser-qa.mjs
QA_URL=http://127.0.0.1:4196 QA_OUTPUT_DIR=/tmp/moon-phases-baseline \
  node scripts/moon-phases-baseline-qa.mjs --compare docs/qa/moon-phases/baseline/report.json
node scripts/panel-ux-browser-qa.mjs
node scripts/exploration-browser-qa.mjs
node scripts/rulebook-browser-qa.mjs
node scripts/moon-phases-baseline-qa.mjs --compare docs/qa/moon-phases/stage2/report.json
node scripts/moon-phases-native-qa.mjs
node scripts/intro-browser-qa.mjs
```

원본 검수 증거: [W00 기준](qa/moon-phases/baseline/report.json), [W14 브라우저](qa/moon-phases/stage1/report.json), [W14 고정 장면](qa/moon-phases/stage1-regression/report.json), [기존 브라우저 검수](qa/moon-phases/existing-regression.json). 화면 갈무리: [390×844](qa/moon-phases/stage1/390x844-shape.png), [320×568](qa/moon-phases/stage1/320x568-shape.png), [844×390](qa/moon-phases/stage1/844x390-shape.png), [1440×900](qa/moon-phases/stage1/1440x900-shape.png).

## 1단계 · 탐사 수업 인수

| 번호 | 하는 일 | 결과 | 실제로 읽은 값 |
| --- | --- | --- | --- |
| EM-A-01 | 일반 비행에서 달 추천 활동으로 진입 | 통과 | 추천명 「달의 모양이 바뀌는 까닭 보기」, panel 표시, view=shape, day=7.4, phase=first-quarter, lit=0.5018, E=90.21139899108418°, shadow=false, playing=false |
| EM-A-02 | Esc로 수업 종료 | 통과 | focus=recommend-observation, 복귀 후 렌더링 draw 수 458 → 475 |
| EM-A-03 | 광학 장비에서 수업 직접 진입 및 복귀 | 통과 | focus=moon-phases-enter |
| EM-A-04 | 여섯 장면 날짜와 밝은 부분·모양 | 통과 | 네 화면 모두 날짜 [0.0, 3.7, 7.4, 14.8, 22.1, 25.8], 밝은 부분 [0.0000, 0.1471, 0.5018, 1.0000, 0.5051, 0.1494], ID new, waxing-crescent, first-quarter, full, last-quarter, waning-crescent |
| EM-A-05 | 삭 이후 자동 정지와 재생 중 낭독 억제 | 통과 | 0→3.7일 3701.5ms, 3.7→7.4일 3715.6ms, aria-live=off |
| EM-A-06 | 재생 중 수동 일시정지 | 통과 | 멈춘 날짜 0.5일(0.1일 눈금) |
| EM-A-07 | 마지막 장면 뒤 29.5일 및 처음부터 재생 | 통과 | 끝 날짜 29.5, 단추 「처음부터」, 25.8→29.5일 3711.6ms, 다시 시작해 3.7일 3714.9ms |
| EM-A-08 | 날짜 손잡이 키보드 조작 | 통과 | 오른쪽 화살표 7.5일, Page Up 8.5일, aria-valuetext=「8.5일째 · 차오르는 볼록한 달 · 밝게 보이는 부분 62%」 |
| EM-A-09 | 그림자 켜기와 보기에 따른 조건부 표시 | 통과 | 상현 90°, 보름 「월식」, 다른 보기의 그림자 단추 숨김 확인 |
| EM-A-10 | 시간 띠 및 여섯 장면의 뜨는 시각 | 통과 | 뜨는 시각 [6시,9시,12시,18시,0시,3시], 밤 시간 [0.0,3.0,6.0,12.0,6.0,3.0]시간 |
| EM-A-11 | 달 앞면 표식의 지구 방향 및 지구의 위상 | 통과 | 여섯 장면 최대 표식 각 오차 0.0000012075° 미만, 지구 밝은 부분 [100%,85%,50%,0%,49%,85%] |
| EM-A-12 | 7.4일 기록 및 중복 거절 | 통과 | 기록 1건, 제목 「달의 모양 · 7.4일째 상현달」, duplicateRejected=true |
| EM-A-13 | 근거 부족 안내 및 가장 큰 차이 자동 선택 | 통과 | 3.7·7.4일 차이 부족 거절, 기록 3건에서 3.7·14.8일 선택 |
| EM-A-14 | 오답 둘, 정답과 새로 고침 | 통과 | 오답 [0,2], 정답 1, completedAfterReload=true |
| EM-A-15 | 수업 안과 밖의 일지에서 다시 관측 | 통과 | 밖에서 수업 열림, 안에서는 day=14.8 → 14.8, view=face → face |
| EM-A-16 | 화면·조작 크기·동작 줄이기·WebGL 불가 | 통과 | 페이지 너비 390/320/844/1440px=뷰포트, 모든 조작 44px 이상. 세로 390: 궤도 300px, y=163~463, 손잡이 y=689~733. 세로 320: 궤도 240px, y=149.375~389.375, 손잡이 y=465~509. 가로 250px, 데스크톱 420px. 동작 줄이기 다음 장면 14.8일. WebGL 불가에서 lit=0.5018 및 동일 SVG path |

총 16개: **통과 16 · 실패 0 · 미실행 0**. W20 이후 전 항목을 다시 검사한 [최종 보고](qa/moon-phases/final/report.json)도 16/16 통과. A05 실제 재생 3707.5/4316.8ms(3.2~4.4초 기준 통과), A07 끝까지 3704.1ms·재시작 5159ms (29.5/3.7일 및 처음부터 단추 확인; 재시작 시간이 별도 A07 판정 조건은 아니며 소프트웨어 GPU 환경의 시간 변동을 기록한다). A04/A10/A11/A16 값·배치도 1단계와 동일.

## 2단계 · 일반 비행 장면의 달 회전

[W20 변경 전 보고](qa/moon-phases/stage2/before-report.json) · [변경 후 기준](qa/moon-phases/stage2/report.json) · [각도 검수](qa/moon-phases/stage2/native-report.json) · [변경 후 반복 비교](qa/moon-phases/stage2-regression/report.json).

| 번호 | 하는 일 | 결과 | 실제로 읽은 값 |
| --- | --- | --- | --- |
| EM-F-01 | 전체 자동 검사와 달 회전 시험 | 통과 | Node 207, Vitest 148, 달 회전 3개 시험, 타입 검사 및 빌드 통과 |
| EM-F-02 | 0, 3, 10, 20초의 moonFacingDeg | 통과 | 4회 모두 0° (허용 0.01° 미만) |
| EM-F-03 | 공전 및 자전 독립 멈춤 | 통과 | 공전 정지/자전 진행, 자전 정지/공전 진행 각각 5회 각도 모두 0°. 각각 정지한 시계는 고정되고 다른 시계 진행 확인 |
| EM-F-04 | 고정 캡처 변화와 그대로인 장면 | 통과 | 달 주야 경계만 해시 변경; 전체·토성·태양 동일. 달의 화면 중심 720,450 그대로 |
| EM-F-05 | 인트로 검수 | 실패(기존 A08) | 17/18 통과. A05 달 인계 640×360·320×568 DPR2 중심 0px, 지름 오차 최대 1.14e-13px, FOV 0°, ROI 평균 절대 색 채널 차 0. A08 모듈 강제 다운로드 실패 후 재시도 35초 시간 초과. 원본 기준 커밋도 같은 시나리오·같은 제한에서 실패 |
| EM-F-06 | 탐사 검수 및 EM-A-04 재검사 | 통과 | 기존 탐사 7/7 재검사, 실제 유로파 관측 6468ms(5000~8000ms), 오류 0. EM-A-04 네 화면에서 같은 날짜·밝기, 최종 A 16/16 |

### 2단계 · 기준 캡처 갱신

| 장면 | W00/변경 전 SHA-256 | W20 변경 후 SHA-256 | 결과·까닭 |
| --- | --- | --- | --- |
| 전체 | `c9e257fa1a01fc92075b5b4edd15bd6d1ac8c3047085b4471c21acac6c26bbaa` | 동일 | 달은 원거리의 매우 작은 화면상 픽셀이어서 이번 캡처에서는 변동 없음 |
| 달 주야 경계 | `e73f734746b3fec57fe7d2a18657f99cd5b1e74d1f0479f858dbae655aae5a4c` | `9f81d6299fd650399276fd158152dd08bc30770993694c6365572db259b6142e` | 의도적 변경: 달 무늬의 방향만 바뀜, 중심과 주야 경계 유지 |
| 토성 | `6cda21d18ba12ed660b2ce181ca1f591a8720bb9d8b558369e222fcc963be48f` | 동일 | 달의 회전 외 다른 천체 무변경 |
| 태양 | `d19537687a907cb6d3e6b2ff5df5ecd6dab0008548522987792e5ce1c3c861f7` | 동일 | 달의 회전 외 다른 천체 무변경 |

[변경 전 달](qa/moon-phases/stage2/moon-before.png) · [변경 후 달](qa/moon-phases/stage2/moon-after.png). 새 기준과 반복 비교에서 네 장면 모두 일치.

**인트로 A08 보충 진단:** 수정 전 기준 커밋과 W20에서 동일하게 첫 인위적 import 거절 뒤 재시도 화면 준비 35초 타임아웃. 독립 진단에서 재시도 클릭에도 해당 모듈 요청은 1회에 머무르고 동일 동적 import URL 오류가 반복되었다. 나머지 mount 실패 복구·정적 WebGL 대체 경로는 통과했다. 원 검사 및 앱의 실패 조건은 변경하지 않았다. W20의 제한 변경 범위를 벗어나는 인트로 재시도 결함은 이번 수정에 섞지 않았다. [원본 기준 재현](qa/moon-phases/baseline/intro-a08-report.json) · [최종 인트로 결과와 보충 진단](qa/moon-phases/stage2/intro-report.json) · [달 인계](qa/moon-phases/stage2/intro-handoff-report.json).

## 회귀

### 고정 캡처

1단계 후보의 고정 캡처 해시는 W00 같은 환경 기준과 네 장면 모두 완전히 동일했다. 기준과 후보 각각 두 번 찍은 결과가 자기 자신과도 일치했다. 이 단계의 수업은 3D 장면 회전을 변경하지 않았다.

| 장면 | W00 기준 SHA-256 | W14 후보 SHA-256 | 1단계 결과 |
| --- | --- | --- | --- |
| 전체(home) | `c9e257fa1a01fc92075b5b4edd15bd6d1ac8c3047085b4471c21acac6c26bbaa` | `c9e257fa1a01fc92075b5b4edd15bd6d1ac8c3047085b4471c21acac6c26bbaa` | 동일 |
| 달 주야 경계(moon) | `e73f734746b3fec57fe7d2a18657f99cd5b1e74d1f0479f858dbae655aae5a4c` | `e73f734746b3fec57fe7d2a18657f99cd5b1e74d1f0479f858dbae655aae5a4c` | 동일 |
| 토성(saturn) | `6cda21d18ba12ed660b2ce181ca1f591a8720bb9d8b558369e222fcc963be48f` | `6cda21d18ba12ed660b2ce181ca1f591a8720bb9d8b558369e222fcc963be48f` | 동일 |
| 태양 세부(sun) | `d19537687a907cb6d3e6b2ff5df5ecd6dab0008548522987792e5ce1c3c861f7` | `d19537687a907cb6d3e6b2ff5df5ecd6dab0008548522987792e5ce1c3c861f7` | 동일 |

### 기존 검수

| 검사 | 1단계 실제 결과 | 2단계 최종 결과 |
| --- | --- | --- |
| panel-ux | 7/7 통과: layouts, routes, one-record, race, equipment, native, native-bridge | W20에서 탐사 수업 소스 불변, 별도 재실행은 W20 지정 범위 밖 |
| exploration | 7/7 통과: assets, mission, controls, hypothesis, mobile, storage 및 실제 WebGL. 유로파 가설 관측 시간 6329ms, 사진 563638 bytes | 7/7 통과, 실제 관측 6468ms, 오류 0 |
| rulebook | 8/8 통과: native, chapters, search, layouts, zoom, exploration, classroom, lesson-entries | W20에서 롤북·탐사 수업 소스 불변, 별도 재실행은 W20 지정 범위 밖 |
| intro | W20 전 필수 실행 범위 아님; 기준 A08 별도 재현 실패 | 17/18 통과, A08 기존 실패. A15 비활성 빌드 선택 검사는 미실행(기본 2개 캡처 검사 통과) |

기준 커밋의 exploration-controls 검수는 현재 광학 장비 문구와 맞지 않는 기존 「측정 대기」 문자열을 기대하여 실패했다. 실제 장비 준비 문구(「촬영 준비」 또는 「광학 장비 활성 · 관측 조건 확인」)로 검사만 바로잡고, 원래 중단·미저장 조건을 유지했다. 이후 controls 통과. panel-ux 검수는 바뀐 달 추천 활동, rulebook 검수는 기존 달 충돌구를 명시적으로 선택하는 경로에 맞췄다. 제품의 기존 관측을 삭제하거나 검수의 수치 허용치를 낮추지 않았다. [기존 검수의 실제 보고](qa/moon-phases/existing-regression.json) · [W20 이후 탐사 재검사](qa/moon-phases/existing-regression-stage2.json).

## 사람이 확인할 것

아래는 학생·사용자 또는 실제 폰 및 실제 화면에서 확인하는 항목이다. 자동 시험으로 대체하지 않고 결과 칸을 비워 둔다.

| 번호 | 확인 항목 | 실제 확인 결과 |
| --- | --- | --- |
| 1 | 상현달에서 "지구에서 본 달" 창의 밝은 쪽이 오른쪽이고, 궤도 그림에서 굵은 테와 밝은 절반이 겹치는 만큼으로 읽힌다. | |
| 2 | 한 장면에 3.7초인 재생 빠르기가 답답하거나 급하지 않다. | |
| 3 | "뜨는 때" 보기에서 날짜를 옮길 때 달 띠가 오른쪽으로 밀리는 것이 "늦게 뜬다"로 읽힌다. | |
| 4 | "같은 면" 보기의 흐린 표식들이 어수선하지 않다. | |
| 5 | 320×568에서 그림 안의 글자가 읽힌다. | |
| 6 | 안내 문구와 미션의 보기가 초등 고학년이 읽기에 어렵지 않다. 보기 셋의 길이가 비슷해서 길이로 정답이 드러나지 않는다. | |
| 7 | 2단계: 지구 근처에서 한 달 동안 달을 보면 같은 무늬다. 지구 쪽에서 본 달에 어두운 바다가 보인다. | |
| 8 | 2단계: "달의 바다" 하이라이트를 여러 시각에 눌러, 뒷면이 보일 때 어색하지 않은지 본다. | |
| 9 | 2단계: 조종석 시점과 달 소개 장면에서 달이 튀거나 깜빡이지 않는다. | |

## 남은 문제 및 결정 기록

- 검수는 소프트웨어 GPU를 사용한 Chromium 및 화면/터치 에뮬레이션이다. 실제 폰, Safari, 하드웨어 GPU, 화면 낭독기의 실제 청취와 학생의 수업 효과는 측정하지 않았다.
- 수업 SVG·DOM은 일반 비행 시계와 독립이다. 실제 기울어진 궤도/일식·월식, 지구 자전축·계절, 밀물·썰물, 방사선대와 뒷면 전용 카메라, 롤북 새 그림은 설계 범위 밖이다.
- 1단계 신규 검수의 미실행 항목은 없다. 2단계는 6개 중 5개 통과, EM-F-05는 기존 인트로 A08 재시도 실패 때문에 실패로 분류한다. 합계 **22개 중 21개 통과, 1개 실패, 0개 미실행**(실제 사람 확인 9개 별도 미실행). P09가 요구한 무실패 통합 인수 조건은 충족하지 못했다. 1단계 PR #32는 main 병합 및 자동 운영 배포 완료, 2단계 PR #33은 기능 구현·검수 후 프리뷰 공개 상태로 보류한다.
- 기준 커밋의 기존 탐사 상태 문자열 불일치는 위의 기존 검수 절에서 별도 설명했다. [보충 기준 패널 7/7](qa/moon-phases/baseline/panel-ux-report.json), [보충 기준 탐사 6/7](qa/moon-phases/baseline/exploration-report.json)도 보존했다.

| 설계서에서 정한 항목 | 적용 값 |
| --- | --- |
| 첫 장면 | 7.4일째 상현달, 모양 보기, 그림자 꺼짐, 멈춤 |
| 장면 단추 수 | 여섯 |
| 미션 판정 문턱 | 밝게 보이는 부분 차 0.4 이상 |
| 2단계 뒤 "달의 바다" 하이라이트 | 기존 하이라이트 유지(실제 폰에서 편안함은 사람이 확인) |
| `SPIN_T`의 moon 값 | `SPIN_T.moon` 삭제, `ORBIT_T.moon=9` 유지 |
| 과학 설명에 남반구 좌우 반전 | 넣지 않음 |
| 1단계와 2단계의 내보내기 | 분리된 가지 `moon-phases-stage1` / `moon-phases-stage2`, 각각 PR #32(병합) / #33(미병합), 별도 회귀 기준 |

## 설계서와 달라진 것

- 1단계 고정 물리 수치, 계산 모델, 측정값 계약, 미션 정답과 지정 문구는 유지했다. 공통 모형 JS·타입·Node 테스트가 제공 문서의 원본 코드 블록과 일치한다.
- 회귀 스크립트의 기존 상태 텍스트와 달의 새 추천 활동에 따른 진입 경로를 위와 같이 현실 UI에 맞춰 수정했다. 실행은 전용 테스트 컨텍스트·외부 브라우저에서 수행했다.
- 2단계는 지정한 달 회전 1줄, import, 읽기 전용 `moonFacingDeg`, SPIN_T.moon 제거만 기능 코드로 고쳤다. 변경 전후 캡처와 실제 방향 확인을 위해 검수 스크립트 확장. 원본 설계 본문은 보존하였다. P09의 전원 통과 조건이 충족되지 않았으므로 완전 인수 대신 부분 인수 기록을 남긴다.
