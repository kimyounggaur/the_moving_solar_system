# 수업 기능 적용과 검수

2026년 12월 13일. 기준 커밋 `807bb8d`. 이 문서에서 ‘확인’은 아래 시험으로 재현한 범위에만 해당한다.

| 작업 | 사용 방법과 구현 | 검수 |
|---|---|---|
| 8-a 감상 모드 | 전체 보기 또는 4번 자유 관측에서 메뉴 → 감상 모드. 기존 비행의 카메라와 시간 축을 사용한다. 탭·클릭·Esc로 복귀한다. | `tests/showcase-mode.test.js`에서 180초 회전, 고도와 반경 보존을 확인했다. 브라우저에서 진입과 조작 차단까지 확인했다. |
| 8-b 해 보기 | H 또는 메뉴의 조작법을 열고 ‘직접 해 보기’를 펼친다. 롤북은 장별 관련 동작을 제공한다. 항법 체험은 목적지 선택까지만 연다. | `tests/coach-mark.test.js`에서 8가지 대상과 좁은 화면 배치를 검사했다. Chromium 390×844에서 천체 검색·시간 조절·전체 보기 3개와 시점·장비·워프·실제 자료·일지 5개를 나눠 검사했다. 모바일 도구가 나타나기 전 시점 버튼을 열던 문제를 고치고 재검사했다. 8개 모두 말풍선이 화면 안이고 대상과 겹친 면적은 0이었다. 키보드 초점과 접근성 설명도 연결됐다. |
| 8-c 수업 링크 | [교사용 안내](../public/teacher.html)는 외부 스크립트 없이 열리고 주소를 복사할 수 있다. 게임은 필수 준비 뒤 기존 관측 화면이나 탐사 수업을 한 번만 연다. | `tests/classroom-links.test.js`에서 KST·UTC 동치, 중복·모순·잘못된 날짜 거절, 캡처 우선순위, 링크 9개를 검사했다. Chromium으로 390px 가로 스크롤 없음, 복사 또는 직접 복사, 인쇄에서 버튼 숨김을 확인했다. 9개를 실제 클릭하고 이동 직전 주소를 파서로 검증했다. |
| 8-d 영문 명칭 | 천체 카드와 검색 결과는 한국어 뒤에 `lang="en"` 영문을 붙인다. 전체 보기로 돌아오면 영문을 비우고 접는다. | `tests/classroom-names.test.js`, `tests/body-search.test.js`에서 국·영문과 초성, 위성 검색을 확인했다. [연출 검수표](cinematic-checklist.ko.md)에 타이밍과 예외가 있다. |

## 국·영문 대응

| 묶음 | 등록된 표기 |
|---|---|
| 태양과 암석 행성 | 태양 Sun, 수성 Mercury, 금성 Venus, 지구 Earth, 화성 Mars |
| 지구·화성 위성 | 달 Moon, 포보스 Phobos, 데이모스 Deimos |
| 외행성 | 목성 Jupiter, 토성 Saturn, 천왕성 Uranus, 해왕성 Neptune |
| 목성 위성 | 이오 Io, 유로파 Europa, 가니메데 Ganymede, 칼리스토 Callisto |
| 토성 위성 | 타이탄 Titan, 엔셀라두스 Enceladus |
| 외곽과 혜성 | 명왕성 Pluto, 카론 Charon, 아로코스 Arrokoth, 학습용 혜성 Comet |

`src/data.js`와 `src/kuiper-data.js`에 등록된 22개를 대조했다. Comet은 교육용 모형의 종류다. 특정 실존 혜성의 이름을 부여하지 않았다.

## 재현

```bash
node --test --test-concurrency=1 tests/{body-search,classroom-names,classroom-links,showcase-mode,coach-mark,*warp*,intro-*,landing*}.test.js
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
# 별도 터미널에서 Playwright와 Chromium 경로를 지정해 실행한다.
QA_SECTIONS=teacher,names,coach,showcase QA_REPEATS=10 QA_SHOWCASE_TEN_MIN=1 node scripts/classroom-browser-qa.mjs
```

단위·회귀 시험 82개를 통과했다. 이후 열기 버튼이 보일 때까지 대기하고 중단을 존중하는 회귀 시험을 추가해 체험 시험 3개를 다시 통과했다. 8-a·8-b 각각 제작 빌드가 성공했다. `PLAYWRIGHT_MODULE`과 `CHROMIUM_EXECUTABLE`은 설치 위치에 맞춘다. `QA_LOGIC_ONLY=1`은 GPU 그리기와 캡처를 생략하므로 화면 품질이나 성능을 입증하지 않는다. 교사용 페이지와 체험 8개는 이 방식으로 DOM을 검증했다. `QA_COACHES`는 체험 이름을 쉼표로 지정해 재검사할 때 쓴다.

개별 브랜치에서 각 최종 수업 화면의 3D·평면 진입과 복귀, 10분 연속 측정, 화면 읽기 기기, 전체 화면 권한 거절, 320px 및 실물 대형 화면의 제목 잘림을 확인하지 못했다. 이 항목들은 통합 빌드와 실제 환경에서 별도로 확인해야 한다.

## 복구

전시 종료는 `showcase.exit()`를 먼저 부른 뒤 메뉴를 끈다. 체험은 조작법과 롤북의 `onCoach` 연결을 해제하면 기존 안내가 유지된다. 주소 자동 실행을 끌 때는 `parseClassroomLink`의 결과만 무시한다. 기존 캡처와 수동 탐사는 그대로 둔다. 영어만 숨기려면 `#body-en`과 검색 결과의 영문 부제만 원복한다.
