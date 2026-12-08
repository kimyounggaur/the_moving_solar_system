# 움직이는 태양계 · 소행성대 개발 인수

2026-12-08 · 작업 브랜치 `asteroid-belt-exploration`

- 출발: main `e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de`
- 구현 검수 코드: 로컬 커밋 `ea957c19b53c15dee094e9e15a58ed26d366e9d9`, GitHub 커밋 `f7a2f1a5c460c0069f6b6684d5b9b91bed2ec0ea`. 두 커밋의 전체 소스 트리는 `5ca4d877a5a490e0c2024a57f6523584110ed924`로 일치한다.
- 설계: [미구현 기능 단계별 개발 설계](asteroid-belt-incremental-design.ko.md)

## 구현 및 검수

| 작업 | 인수 |
|---|---|
| W00 | 원본 코드 274개 Node·265개 Vitest, 타입 검사·빌드 성공. 고정 장면 여섯 개 2회 재현 |
| W01, W10 | 새 공통 계산·기록/판정·자료 카드, 기존 저장 스키마 유지 |
| W11~W14 | 화성/목성 및 탐사 진입, 띠 지도·횡단·일지. 7개/0개, 결론 저장과 재접속, 모바일 |
| W20~W21 | 70 막대·다섯 공명 표시, 2.50/2.74 AU 기록·공명 단계 |
| W30~W31 | HED·베스타·세레스 스펙트럼과 2m 낙하, 기존 NASA 베스타 지형 3종·초점 복귀 |
| W40 | 별 고정·목성 회전 보기, 상대각과 미션 |
| W50~W51 | 715→682분 주기·누적 회전, 아포피스 두 축척·미션 |
| W60~W61 | 실제 장면의 1,200/160/2 점군·시각 재현·가시성 |
| W70~W71 | 공통 미션 17개, 다섯 보기에서 기록하기, 롤북 5절·실제 이미지 5장, 검색 확장 |
| W72 | 전체 단위/타입/빌드 및 신규 브라우저 인수, 기존 회귀 상세 아래 참조 |

`npm run check` 통과: Node **298/298**, Vitest **303/303**, 총 601/601. 시작 539개에서 62개 증가. TypeScript 및 Vite 빌드 성공. Vite의 기존 청크 크기 안내는 남아 있다. Node v24.22.3, Chromium 158.0.8127.0, ANGLE SwiftShader, Vite 7.3.8의 로컬 미리보기로 검사했다.

## 고정 장면 비교 Q0

- [기준 보고서](qa/asteroid-belt/baseline/report.json) 여섯 장면 반복 해시 동일.
- [교육 기능만 연결한 보고서](qa/asteroid-belt/stage5/report.json) 비행 연결 전 여섯 장면 모두 기존과 동일.
- [비행 연결 보고서](qa/asteroid-belt/stage6/report.json) 홈·위에서 보기만 변경, 화성·목성·토성·태양 SHA-256 동일. 실제 그림에서 띠·트로이와 표식의 추가를 확인.
- [최종 통합 보고서](qa/asteroid-belt/stage7/report.json) 여섯 장면 모두 비행 연결 기준과 동일. 오류 0건.

| 장면 | 전 | 후 |
|---|---|---|
| 홈 | [기준](qa/asteroid-belt/baseline/shots/home.png) | [띠 추가](qa/asteroid-belt/stage6/shots/home.png) |
| 위에서 보기 | [기준](qa/asteroid-belt/baseline/shots/top.png) | [띠 추가](qa/asteroid-belt/stage6/shots/top.png) |

## 브라우저 Q1~Q7

[통합 결과](qa/asteroid-belt/browser/report.json): 40/40 통과, pageerror 및 같은 출처 HTTP 오류 0건. 첫 최종 실행은 39/40이었다. Q7-3은 앞선 유효한 두 기록과 완료된 결론 때문에 다음 관측 단추가 숨겨진 상태였다. 새 프로필로 다섯 미션의 진입을 재검사했고, 이미 완료한 기록 하나를 해제 후 다시 진입하는 사례도 통과했다. 재실행 스크립트에 실제 사용 흐름을 적용했다.

- 320×568, 390×844에 가로 넘침 없음. [320px](qa/asteroid-belt/browser-final/mobile-320.png) · [390px](qa/asteroid-belt/browser-final/mobile-390.png).
- 기록 저장과 리로드, IndexedDB 트랜잭션 실패 시 탭 임시 보관, 근거 영구 저장 후 결론 재시도·중복 방지 확인.
- 움직임 줄이기와 일반 재생을 각각 확인. 디모르포스 실시간 재기는 충돌 전 약 12초, 후 약 11.4초, 트로이 일반 재생은 첫 ¼바퀴에서 정지.
- 실제 롤북 화면 5장: [캡처 기록](qa/asteroid-belt/rulebook-captures.md). 통합 검색과 기존 검색 결과 공존을 확인.
- W00의 기준 캡처와 이후 교육 단계 검수는 위의 보고서처럼 모형 단위와 통합 단위로 수행했다. 각 중간 커밋마다 동일 캡처를 다시 찍은 기록은 없다.

## 기존 기능 회귀

| 검사 | 후보 결과 | 변경 전 비교 |
|---|---|---|
| panel-ux-browser-qa | 전체 통과 | 기존 화면·조종·레이아웃·기기 너비·저장 경로 |
| kuiper-browser-qa | 전체 통과 | 아로코스 자료 2장/미션·공명·배치 |
| rulebook-browser-qa | 12/13 통과 (lesson-entries 1건) | 화성 기존 수업 롤북의 scrollTop 157 기대 0. 변경 전과 후보에서 같은 조건·같은 값으로 재현 |
| intro-browser-qa | 전체 실행에서 15/18 통과 | A01, A08, A18 원본과 후보 동일 실패. 각각 true vs false, 3 vs 2, true vs false. 기존 테스트 결과를 별도로 보관 |
| solar-wind-regression-qa | 숨겨진 천체 선택 패널에서 기존 스크립트 정지 | 변경 전도 동일. 현재 천체 선택 버튼을 열고 태양을 선택하는 실제 흐름에서는 스캔 켜기/유지/끄기 성공, 오류 0 |

[회귀 자료 폴더](qa/asteroid-belt/regression/). 원래부터 있던 실패의 수정을 이번 소행성대 변경에 포함하지 않았다. 화성 룰북, 인트로, 태양풍의 기존 과정을 실행하고 재현한 사실을 기록한다. 실기기 Android/iOS의 GPU 성능, Safari, 실제 보조기술 낭독과 사용자를 대상으로 하는 과학 수업 평가는 미검증이다. 캡처의 픽셀 동일성은 동일 Chromium·백엔드·뷰포트에서만 비교했다.

## 실행

```bash
npm ci
npm run check
npm run preview -- --port 4197 --strictPort
```

다른 터미널에서 `PLAYWRIGHT_MODULE`, `CHROMIUM_EXECUTABLE`을 설치 환경에 맞추고 `QA_URL=http://127.0.0.1:4197 node scripts/asteroid-belt-browser-qa.mjs`를 실행한다. 기준 해시 비교는 `scripts/asteroid-belt-baseline-qa.mjs --compare docs/qa/asteroid-belt/stage6/report.json`를 사용한다.

GitHub 초기 소스 커밋과 동일한 Vercel 브랜치 미리보기 배포가 READY 상태임을 확인했다. main 병합과 운영 공개는 이 개발 인수에 포함하지 않았다.

## Astra62 동일 설계 재검수 및 보완 · 2026-12-09 (KST)

재첨부 문서의 SHA-256은 `5b2db6fdc2848c14c56e893da428294050c177a62f844324db3995ba8bd6d5a1`로 저장소의 설계 원문과 일치한다. PR #42는 main `7b827c051abbc69f02ebf632b9c1f1b2a49b837a` 및 운영 배포에 반영되어 있었다. 같은 기능을 중복 생성하지 않고 W61·W70~W72의 인수 조건과 오류 복구를 다시 확인했다.

- W72: 베스타/세레스 분광 스캔, 2 m 낙하의 프레임 경과 시간 최대 0.1초. 실제 지연 프레임을 주입해 수정 전 분광이 한 프레임으로 끝나는 실패를 재현하고 수정 후 계속 진행하는지 확인했다.
- W50/W72: 측정·DART 충돌·아포피스 통과 도중 동작 줄이기 선택 시 해당 정적 결과로 전환. 실제 브라우저의 미디어 설정을 전환해 715분/682분, 충돌 후 기록 횟수 초기화, 최근접점 확인. [6개 검사 결과](qa/asteroid-belt/acceptance-followup/motion.txt).
- W11/W71: 일반 비행 및 탐사의 소행성대 모듈, 공통 롤북 모듈 요청 실패를 주입했다. 기존에는 소행성대 두 진입점 모두 네트워크가 회복돼도 React.lazy의 실패 캐시로 재진입하지 못했다. 롤북은 오류 뒤 버튼 포커스와 오류 문구 해제에 문제가 있었다. 실패한 ESM 진입 URL은 다음 요청에서 재시도 번호를 붙이고, 성공한 로딩을 공통으로 공유한다. 돌아가기·원래 비행 상태·포커스 복귀, 같은 페이지에서 재시도, 롤북 성공 후 안내 정리와 정상 닫기를 확인했다. 전체 앱을 강제 새로고침하지 않는다. [오류 주입 전후 및 W70 결과](qa/asteroid-belt/acceptance-followup/module-and-journal.json).
- W70: 새 프로필에서 공통 일지의 5개 미션별 수업 진입, 실제 두 기록 작성, 공통 일지의 결론 저장, 소행성대 일지로 복귀하여 답변·설명·두 기록 ID·완료 상태 일치를 확인했다.
- 전체 자동 검사: Node 298/298, Vitest 305/305 (새 재시도 로더 2개 포함), 총 603/603. 타입 검사와 운영 빌드 성공. [Q0 재검수](qa/asteroid-belt/acceptance-followup/fixed-scene.json)에서 기존 stage7 여섯 장면 해시 및 반복 해시가 모두 동일하며 오류 0건.

### W61 일반 비행 성능 보완 기록

[원시 측정값](qa/asteroid-belt/acceptance-followup/flight-performance.json)과 [투명 레이어·가시성 검수](qa/asteroid-belt/acceptance-followup/flight-overlap.json): 소행성대 최초 구현 전 `e26bfd36`과 이번 보완 직전 운영과 동일한 소스 트리 `48d4cde`를 비교했다. 이번 보완은 일반 비행 점군 렌더 코드를 바꾸지 않으며 위 Q0의 장면 해시도 일치한다.

| 장면 | draw calls 전→후 | GPU 동기화 포함 처리 시간 중앙값 전→후 |
|---|---:|---:|
| 홈 | 38→41 | 98.4→102.2 ms |
| 위에서 보기 | 39→42 | 74.3→74.6 ms |
| 화성 단독 | 5→5 | 48.1→48.3 ms |

Chromium 158.0.8127.0 / ANGLE SwiftShader, 1440×900/DPR1, 고정 캡처 후 12회 준비·30회 측정. `__seek`와 1픽셀 readPixels의 동기화 시간을 포함한 소프트웨어 렌더 측정으로 실제 GPU FPS가 아니다. 토성 고리·태양 광구·혜성 꼬리 캔버스 해시 및 렌더 호출 수가 전후 동일했다. 홈에서 단독·혜성 화면으로 이동 시 띠 숨김, 홈 복귀 시 다시 동일 해시, 궤도선 끄기 및 태양풍 전체 보기에서 가시성 유지 확인. 기존 전후 이미지 쌍은 위 Q0 절을 참조한다.

추가 검수 재현: 앞의 preview 명령에 이어 `QA_URL`과 `PLAYWRIGHT_MODULE`, `CHROMIUM_EXECUTABLE` 환경을 설정하고 `node scripts/asteroid-belt-motion-qa.mjs`, `node scripts/asteroid-belt-extra-qa.mjs`를 실행한다. 두 버전의 preview URL과 커밋을 `QA_BASELINE_URL`, `QA_URL`, `QA_BASELINE_COMMIT`, `QA_COMMIT`으로 지정하여 `node scripts/asteroid-belt-flight-performance-qa.mjs` 및 `node scripts/asteroid-belt-flight-overlap-qa.mjs`를 실행한다. 실물 Android/iOS GPU·Safari·실제 스크린리더는 아직 미검증이다.

### 후속 통합 및 회귀 실행

- [최종 Q1~Q7](qa/asteroid-belt/acceptance-followup/browser.json) 40/40, 오류 0. [첫 재실행](qa/asteroid-belt/acceptance-followup/browser-initial.json)에서 37/40으로, Q2-4 입력값 누락·Q2-6 근거 선택 실패·Q3-3 단추 이름 대기 실패가 있었다. 실제 범위 입력의 가까운 프리셋에서 키보드 한 단계씩 확인하고 기록 트랜잭션 종료를 기다리며, 동작 줄이기 해제 뒤 바뀐 ‘다시’ 단추의 낙하 실행을 검증하도록 검사 스크립트를 수정했다. 동일 빌드의 다시 실행에서 세 사례까지 모두 합격했다.
- [패널 UI·UX](qa/asteroid-belt/acceptance-followup/panel-regression.json) 7/7. [롤북 기존 회귀](qa/asteroid-belt/acceptance-followup/rulebook-regression.json) 12/13. 유일 실패는 이전 main에서도 확인한 화성 수업의 스크롤 기대값 0/실제 157이며 새 실패가 아니다. 두 검사의 pageerror 0.

- [카이퍼 벨트 기존 회귀](qa/asteroid-belt/acceptance-followup/kuiper-regression.txt): 실제 두 아로코스 촬영·저장 및 미션, 3:2 공명, 고정 관측점, 320px 가로 넘침 없음 모두 통과.
