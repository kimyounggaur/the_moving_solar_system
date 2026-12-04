# 움직이는 태양계 · 수성·금성 보강 바이브코딩 프롬프트 가이드

**프롬프트 가이드 v1.0 | 2026-12-04 | 바탕 문서: 수성·금성 보강 상세 설계서 v1.1 | 기준 커밋 `8c50527`**

「움직이는 태양계 · 수성·금성 보강 상세 설계서」의 작업 22개(W00~W60)를 AI 코딩 도구에 차례로 붙여 넣을 프롬프트 22개로 옮겼다. P00에서 규칙을 확인받고, P01부터는 하나씩 넣어 확인 항목을 모두 통과한 뒤 다음으로 간다.

프롬프트는 설계서를 저장소에서 직접 읽게 한다. 그래서 설계서 파일이 먼저 저장소에 있어야 한다. 프롬프트에는 그 작업의 범위, 만들 파일, 꼭 맞아야 하는 값, 끝나는 조건을 적었다.

---

## 0. 쓰는 법

### 0.1 준비

1. **도구.** 저장소의 파일을 읽고 고치며 터미널 명령을 실행할 수 있는 AI 코딩 도구를 쓴다(Claude Code, Cursor, Codex 등). 대화만 되는 도구로는 이 가이드를 쓸 수 없다. 작업마다 파일을 여러 개 고치고 검사를 돌리기 때문이다.
2. **저장소.** `kimyounggaur/the_moving_solar_system`을 도구로 열고, 처음이면 `npm install`을 실행한다.
3. **설계서.** `mercury-venus-design.ko.md`(v1.1)를 저장소의 `docs/mercury-venus-design.ko.md`로 저장하고 커밋한다. 커밋 이름은 `docs: add Mercury and Venus lesson design`으로 한다. v1.0을 이미 넣었으면 v1.1로 바꾼다. 달라진 것은 10장의 작업 순서, 4.7절·5.7절의 표 몇 줄, 뜻이 분명하지 않던 다섯 군데다(0.5절).
4. **화면 보기.** `npm run dev`를 실행하고 터미널에 나온 주소(보통 `http://localhost:5173`)를 브라우저로 연다. 폰 크기는 개발자 도구의 기기 모드에서 390×844로 본다.
5. **검수 도구.** 점검 프롬프트(P01, P07, P12, P17, P20, P22)는 Playwright와 Chromium으로 브라우저를 자동으로 움직인다. 저장소 밖에 설치해서 쓰고 `package.json`에는 더하지 않는다. AI가 설치할 곳을 물으면 저장소 바깥 폴더(예: `~/qa-tools`)를 알려 준다.

### 0.2 프롬프트 지도

| 프롬프트 | 종류 | 설계서 작업 | 하는 일 | 끝나면 직접 볼 수 있는 것 |
|---|---|---|---|---|
| P00 | 읽기 | (없음) | 규칙과 고정 수치를 읽고 질문 10개에 답한다 | 답이 정답표와 같다 |
| P01 | 점검 | W00 | 고치기 전 상태의 검사, 장면 해시, 성능을 기록한다 | 기준 기록 파일 |
| P02 | 그대로 | W01 | 공통 모형과 시험을 설계서에서 옮긴다 | 터미널의 계산 결과 한 줄 |
| P03 | 만들기 | W10 | 금성 수업의 계산, 문구, 기록 계약 | 시험 통과 |
| P04 | 만들기 | W11 | 금성 수업의 뼈대를 등록하고 들어가는 길을 낸다 | 추천 단추로 수업에 들어가 기록한다 |
| P05 | 만들기 | W12 | 궤도 그림, 망원경 창, 지평선 그림, 재생 | 금성이 커지면서 가늘어진다 |
| P06 | 만들기 | W13 | 미션과 일지 카드 | 두 기록을 나란히 놓고 결론을 저장한다 |
| P07 | 점검 | W14 | 1단계 브라우저 검수와 회귀 | 검수 보고서 |
| P08 | 만들기 | W20 | 하루 수업의 계산, 문구, 기록 계약 | 시험 통과 |
| P09 | 만들기 | W21 | 수성의 하루 화면과 들어가는 길 | 88일째에 깃발이 한밤이다 |
| P10 | 만들기 | W22 | 근일점 통과 느리게 보기 | 해가 뒤로 갔다가 다시 간다 |
| P11 | 만들기 | W23 | 수성 미션과 일지 카드 | 0일과 88일을 비교해 결론을 저장한다 |
| P12 | 점검 | W24 | 2단계 브라우저 검수와 회귀 | 검수 보고서 |
| P13 | 만들기 | W30 | 표면 지도의 출처 확인, 3D 관측의 계산과 장면 물체 | 시험 통과, 출처 기록 |
| P14 | 만들기 | W31 | 3D 관측을 `app.js`에 잇는다 | 콘솔 명령으로 금성 관측에 들어가고 나온다 |
| P15 | 만들기 | W32 | 3D 관측의 패널, 재생, 구름 단추, 진입 단추 | 해가 서쪽에서 뜨고 구름이 빠르게 돈다 |
| P16 | 만들기 | W33 | 탐사 수업의 금성 보기와 미션 | 해돋이 두 번을 기록해 결론을 저장한다 |
| P17 | 점검 | W34 | 3단계 브라우저 검수, 회귀, 성능 | 검수 보고서 |
| P18 | 만들기 | W40 | 금성에 열화상 센서를 붙인다 | 금성의 낮과 밤이 모두 0.95다 |
| P19 | 만들기 | W41 | 열 미션과 온도 비교 카드 | 막대가 세 단계로 바뀐다 |
| P20 | 점검 | W42 | 4단계 브라우저 검수와 회귀 | 검수 보고서 |
| P21 | 만들기 | W50 | (선택) 일반 비행의 자전 값을 고친다 | 금성이 거꾸로 돈다 |
| P22 | 점검 | W60 | 통합 인수 기록 | 인수 문서 |
| P99 | 이어 하기 | (없음) | 새 대화에서 하던 일을 잇는다 | 저장소 상태 보고 |

프롬프트의 종류는 셋이다.

- **그대로.** 설계서의 코드를 글자 그대로 옮긴다. P02 하나다.
- **만들기.** 범위와 끝나는 조건을 주고 AI가 코드를 쓴다.
- **점검.** 기능 코드를 고치지 않는다. 검사 스크립트와 기록만 만든다. 버그가 나오면 고치지 않고 보고한다.

단계는 0단계(P01~P02), 1단계(P03~P07), 2단계(P08~P12), 3단계(P13~P17), 4단계(P18~P20), 5단계와 마무리(P21~P22)다. 4단계는 0단계만 끝나 있으면 먼저 해도 된다. 5단계는 빼도 된다.

### 0.3 한 프롬프트를 끝내는 법

1. 프롬프트의 코드 블록을 통째로 붙여 넣는다. 대괄호 `[ ]` 칸이 있으면 채워서 넣는다.
2. AI가 P00의 보고 양식으로 보고한다. 3번 항목(다르게 한 곳)이 "없음"이 아니면 이유를 읽는다. 납득되지 않으면 "설계서대로 되돌려"라고 한다.
3. 그 프롬프트의 확인 항목을 위에서부터 직접 본다. 하나라도 실패하면 다음으로 가지 않고 9장의 문제 해결 프롬프트에서 증상이 맞는 것을 쓴다.
4. 모두 통과하면 커밋을 맡긴다. "확인 끝. 'Add inner planets shared model'로 커밋해 줘"처럼 부록 A의 커밋 이름을 쓴다.
5. 단계의 마지막 프롬프트(P02, P07, P12, P17, P20)가 끝나면 그 단계의 가지를 `main`에 합친다. 합치기 전에 다음 단계를 시작해도 된다. 다음 단계의 첫 프롬프트는 지금 가지에서 새 가지를 만든다.
6. 대화가 길어지면 새 대화를 연다. P00, 정답 확인, P99, 다음 프롬프트 순서로 넣는다.

### 0.4 확인한 것과 못 한 것

확인한 것:

- 프롬프트에 적은 수치, 화면 문구, 절 번호가 설계서 v1.1과 같은지 스크립트로 대조했다.
- 프롬프트가 이름을 부른 기존 파일이 기준 커밋 `8c50527`에 있는지 확인했다.
- 공통 모형(설계서 부록 B)은 저장소 밖에서 실행해 시험 아홉 묶음이 통과했다. P00의 정답표와 프롬프트의 기댓값은 이 모형으로 계산했다.
- 재생 시계의 규칙(P03)은 30·60·120 Hz에서 모두 221일에 정확히 멈추는 것을 계산으로 확인했다.

못 한 것:

- 프롬프트를 실제 AI 코딩 도구에 넣어 돌려 보지 않았다. 도구와 모델에 따라 결과가 다를 수 있다. 확인 항목과 문제 해결 프롬프트가 그 틈을 메운다.
- 저장소의 코드는 읽기만 했다. 빌드하거나 실행하지 않았다.
- 행 번호는 기준 커밋의 것이다. 앞 프롬프트에서 줄이 늘어나면 어긋난다. 프롬프트는 함수와 상수의 이름을 함께 적었다.

### 0.5 설계서 v1.0에서 달라진 것

프롬프트를 쓰면서 설계서를 v1.1로 고쳤다. 값, 식, 화면 설계는 그대로다.

- **1단계의 순서.** 수업 등록과 진입(W11)을 화면(W12)보다 먼저 한다. 작업이 끝날 때마다 수업에 들어가 직접 볼 수 있다.
- **2단계의 묶음.** 등록을 화면 작업(W21)에 합쳤다. W23은 미션과 일지 카드만 다룬다.
- **타입을 더하는 때.** 측정값의 타입 칸은 계산 작업(W10, W20)에서, 미션 이름은 미션 작업(W13, W23, W33, W41)에서 더한다. 이렇게 해야 작업마다 타입 검사가 통과한다.
- **기존 검수 스크립트.** 추천 활동이 바뀌므로 `scripts/panel-ux-browser-qa.mjs`의 목록에서 금성과 수성 줄을 고친다(P04, P09).
- **기준 해시.** 뒤 단계의 회귀 검사는 P01이 같은 기기에서 구한 값과 견준다.
- **분명하지 않던 다섯 군데.** 해돋이와 해넘이 때 하늘 띠에 해를 그리는 법, 안내 문구를 고르는 기준, 근일점 통과 문구에 날 수를 적는 법, 3D 관측의 `seek(day)`와 `VIEW_NAMES`, 동작 줄이기 단추의 `data-testid`를 적어 넣었다. 판마다 달라진 것은 설계서 0.6절의 판 기록에 있다.

---

## 1. P00 · 헌법과 이해 확인

AI가 코드를 고치기 전에 규칙과 고정 수치를 읽고 답하게 하는 단계다. 새 대화를 열 때마다 가장 먼저 넣는다. 답이 아래 정답표와 다르면 "고정 수치와 절대 규칙을 다시 읽고 Q○에 다시 답해"라고만 하고, 모두 맞을 때까지 다음으로 가지 않는다.

```text
[P00 · 수성·금성 보강 헌법]
너는 저장소 kimyounggaur/the_moving_solar_system에서 "수성·금성 보강"을 만든다. 일은 P01부터 한 번에 하나씩 받는다.
이번 메시지에서는 파일을 고치지 않는다. 아래를 읽고 맨 끝의 확인 질문에만 답하라.

[먼저 읽을 파일]
- docs/mercury-venus-design.ko.md: 설계서 v1.1. 지금은 0~3장, 9장, 10장의 표, 12장, 부록 A를 읽는다. 4~8장은 그 단계의 프롬프트를 받을 때 읽는다.
- package.json의 scripts, tsconfig.json
- src/kuiper-data.js, src/kuiper-data.d.ts, tests/kuiper-data.test.js: 일반 JS 모듈을 탐사 수업(TypeScript)과 Node 시험이 함께 쓰는 방식
- src/exploration/MarsSunsetPanel.tsx, marsSunset.ts, IoVolcanoPanel.tsx, ioVolcano.ts: 수업 패널과 측정값 계약의 본보기
- src/exploration/ExplorationScreen.tsx에서 marsSunset, ioVolcano가 나오는 모든 줄: 수업을 열고, 닫고, 저장하는 방식
- src/exploration/activity-routing.ts, catalog.ts, types.ts, missions.ts, journal-texts.ts, JournalPanel.tsx, InstrumentPanel.tsx, instruments.ts

[무엇이 기준인가]
- 값, 식, 화면 문구, 화면 구성은 설계서가 기준이다.
- 일의 범위와 순서, 끝나는 조건은 프롬프트가 기준이다.
- 둘이 서로 다르거나 설계서 안에서 앞뒤가 맞지 않으면 고르지 말고 멈춰서 어디가 다른지 보고한다.

[만드는 것]
- 0단계: 모든 수업이 쓰는 공통 모형 src/inner-planets.js
- 1단계 "지구에서 본 금성"(탐사 수업 venusPhases): 날짜를 움직여 금성이 지구에 다가오게 한다. 커지면서 가늘어지는 모습을 두 번 기록해 일지에서 비교한다.
- 2단계 "수성의 하루"(탐사 수업 planetDay): 깃발 하나를 따라가며 0일 한낮, 88일 한밤, 176일 한낮을 본다. 근일점에서 해가 잠깐 뒤로 가는 모습을 느리게 본다.
- 3단계 "금성의 하루와 구름": 일반 비행의 3D 관측(금성, 깃발, 구름)과 탐사 수업의 금성 보기. 해가 서쪽에서 뜨고 117일 뒤에 다시 뜬다.
- 4단계 "수성보다 뜨거운 금성": 금성에 열화상 센서를 쓸 수 있게 하고, 일지에 온도 비교 카드를 더한다.
- 5단계(선택): 일반 비행 장면의 수성·금성 자전 값(SPIN_T)을 바로잡는다.

[고정 수치] 설계서에서 옮긴 값이다. 이 값과 다른 결과가 나오면 코드가 틀린 것이다.
- 모형 판 이름 inner-planets-v1. 회합 주기 금성 583.924일, 수성 115.877일. 하루(해 기준) 수성 175.938일, 금성 116.752일.
- 1단계 장면 날짜: 금성 [0, 221, 256, 292, 328, 363, 584], 수성 [0, 36, 58, 80, 116]. 재생 1초 = 10일(수성 보기는 2일).
- 금성 221일째: 보이는 크기 24.1″, 밝은 부분 50%, 해와 벌어진 각 동쪽 46.3°, 지구까지 1억 340만 km. 271일째: 49.6″, 13%.
- 금성이 보이는 날은 39~285일(저녁)과 299~545일(새벽)이다. 그 밖의 날은 기록할 수 없다.
- 미션 venus-phases의 조건: 서로 다른 날의 기록 둘, 보이는 크기의 비 1.5 이상.
- 2단계 장면 날짜: 수성 [0, 44, 88, 132, 176], 재생 1초 = 4일. 깃발 경도 A 0°, B 90°, C −90°.
- 수성 깃발 A: 0일 한낮, 44일 해넘이, 88일 한밤, 132일 해돋이, 176일 한낮. 88일째에 자전 1.50바퀴, 공전 1.00바퀴.
- 근일점 통과: τ −8~+8일, 재생 1초 = 1일. 해가 뒤로 가는 구간은 τ −4.05~+4.05일이고 한쪽으로 0.56° 간다.
- 3단계 장면 날짜: 금성 [0, 29, 58, 88, 117], 깃발 경도 90°. 0일 해돋이(해는 서쪽), 29일 한낮, 58일 해넘이(동쪽), 88일 한밤, 117일 해돋이.
- 3D 관측: 묶음 위치 (4, 0, 0), 금성 반지름 0.11875, 구름 껍질 1.02배, 화각 24°, 재생 1초 = 4일(구름 보기는 1일), 구름 한 바퀴 4일, 끝 날짜 117.
- 4단계 상대 열 신호: 수성 낮 0.92, 수성 밤 0.10, 금성 낮과 밤 0.95.
- 온도 비교 카드(수성, 금성, 지구 순서): ① 447, 327, 278 K. ② 440, 227, 254 K. ③ 440, 737, 288 K.
- 5단계 SPIN_T: 수성 50 / 3, 금성 −6.5.

[절대 규칙]
R1. src/inner-planets.js는 설계서 부록 B.1 그대로다. 식과 상수를 바꾸지 않는다. 화면 부품과 다른 모듈은 이 모듈의 함수를 불러 쓰고, 같은 식을 다시 쓰지 않는다.
R2. 수업과 관측 세션은 자기 날짜 하나로 화면 전체를 정한다. 화면과 계산에 난수를 쓰지 않는다(기록의 id는 예외다). 전역 시계(simOrbit, simSpin), 배속, 선택한 천체를 바꾸지 않는다.
R3. 지금 있는 수업, 관측, 미션, 일지 기록은 그대로 동작해야 한다. 기존 시험과 검수 스크립트, docs/qa의 기존 기록은 프롬프트가 이름을 부른 것만 고친다.
R4. 1~4단계에서는 ?capture&t=3&solar=off의 네 장면(전체, 달 주야 경계, 토성, 태양 세부) 해시가 P01의 기준과 같아야 한다. 5단계만 기준을 바꾼다.
R5. 새 의존성을 더하지 않는다. package.json과 package-lock.json은 그대로다. 검수에 쓰는 Playwright와 Chromium은 저장소 밖에 둔다.
R6. 탐사 수업의 두 화면은 SVG와 DOM으로만 그린다. three.js 렌더러와 그림 파일을 쓰지 않는다.
R7. 화면 글자는 설계서 12장의 문구만 쓴다. 새 문구를 지어내지 않는다. 탐사 수업은 해요체로 inner-lesson-texts.ts에, 3D 관측은 합니다체로 VENUS_DAY_TEXT에 둔다.
R8. 수업의 기록은 kind 'education_model', version 1, modelVersion 'inner-planets-v1'이다. 기록에는 모형의 값을 그대로 담고, 반올림은 화면에서만 한다. 검사 함수는 저장된 날짜로 다시 계산해 값이 같은지 본다.
R9. 누를 수 있는 것은 44×44 CSS px 이상이고 가로 넘침이 없다. 모든 조작을 키보드로 할 수 있다. 수업 패널은 대화상자로 포커스를 가두고, Esc로 닫으면 들어올 때 누른 단추로 포커스가 돌아간다. prefers-reduced-motion에서는 저절로 재생하지 않는다.
R10. 3D 관측 세션은 혜성 관측(src/comet-observation.js)과 같은 틀이다. 관측은 한 번에 하나만 켠다. 어느 길로 나가든 숨긴 천체, 화각, body 클래스, 패널을 되돌린다.
R11. 받은 프롬프트의 일만 한다. 다음 프롬프트의 일을 미리 하지 않는다. 커밋과 가지 합치기는 내가 요청할 때만 한다.
R12. 설계서의 행 번호는 커밋 8c50527의 것이다. 줄이 밀렸으면 함수와 상수의 이름으로 찾는다.
R13. 설계서와 프롬프트에 없는 결정이 필요하면 멈추고 묻는다.
R14. 일이 끝났다는 것은 npm run check(시험, 타입 검사, 빌드)가 통과했다는 뜻이다.

[보고 양식] 프롬프트를 끝낼 때마다 이 순서로 보고한다.
1. 만든 파일과 고친 파일(고친 자리는 함수나 상수 이름으로)
2. npm run check 결과(Node 시험 수, Vitest 시험 수, 실패 수, 타입 검사, 빌드)
3. 설계서나 프롬프트와 다르게 한 곳과 그 이유(없으면 "없음")
4. 내가 화면에서 확인할 것
5. git status

[확인 질문] 각각 한두 문장으로 답하라.
Q1. 지구에서 본 금성 수업에서 221일째의 보이는 크기와 밝은 부분은 얼마인가?
Q2. 금성 292일째에 기록 단추는 어떻게 되고, 단추 아래에 어떤 문구가 보이는가?
Q3. 수성의 깃발 A는 88일째에 무슨 때인가? 다시 한낮이 되는 날은 며칠째인가?
Q4. 수성의 해가 근일점에서 뒤로 가는 동안 깃발 B의 이름(localTime)은 바뀌는가? 그 순간의 방향은 어느 값으로 아는가?
Q5. 금성의 깃발에서 해는 어느 쪽에서 뜨는가? 다음 해돋이는 며칠째인가?
Q6. 탐사 수업의 두 화면은 무엇으로 그리는가? 쓰면 안 되는 것은 무엇인가?
Q7. 2단계 작업을 끝낸 뒤 ?capture&t=3&solar=off의 전체 장면 해시가 P01의 값과 달라졌다. 무엇을 뜻하고 무엇을 해야 하는가?
Q8. 금성의 상대 열 신호 0.95는 무엇의 값이라고 화면에 적는가? 궤도에서 실제로 재는 열은 어디서 나오는가?
Q9. 3D 관측 "금성의 하루"에서 다른 천체를 골라 나갔다. 반드시 되돌아와야 하는 것 네 가지는 무엇인가?
Q10. 기록에 보이는 크기를 24.1로 반올림해서 담아도 되는가? 까닭은 무엇인가?
```

### 정답표

| 질문 | 정답 | 근거 |
|---|---|---|
| Q1 | 24.1″, 50% | 설계서 4.3절 |
| Q2 | 꺼진다. "금성이 보이지 않는 날은 기록할 수 없어요."가 보인다. | 4.4절, 12.1절 |
| Q3 | 한밤이다. 176일째에 다시 한낮이 된다. | 5.3절 |
| Q4 | 바뀌지 않는다. 이름은 하루 전체의 평균 방향으로 정한다. 그 순간의 방향은 `retrograde`로 안다. | 3.3절 |
| Q5 | 서쪽에서 뜬다. 다음 해돋이는 117일째다(정확히는 116.752일). | 6.3절 |
| Q6 | SVG와 DOM으로 그린다. three.js 렌더러와 그림 파일을 쓰면 안 된다. | R6 |
| Q7 | R4를 어긴 것이다. 수업이 일반 비행 장면이나 전역 상태를 건드렸다는 뜻이므로, 멈추고 원인을 찾아 되돌린다. 기준을 바꿀 수 있는 것은 5단계뿐이다. | R4 |
| Q8 | 구름 아래 표면의 모형값이다. 궤도에서 실제로 재는 열은 구름 꼭대기에서 나오고 약 −47 °C에 해당한다. | 7.2절 |
| Q9 | 숨긴 천체의 보임 상태, 화각(50), `body`의 `venus-day-view` 클래스, 관측 패널(숨김). 시점은 새 천체로 가므로 되돌리지 않는다. | 6.2.5절 |
| Q10 | 안 된다. 기록에는 모형의 값을 그대로 담는다. 검사 함수가 같은 날짜로 다시 계산해 1e-9 안에서 견주기 때문이다. | R8, 4.5절 |

---

## 2. 0단계 · 기준과 공통 모형

### P01 · W00 기준 확보

기능을 고치기 전에 지금 상태를 기록해 두는 단계다. 여기서 구한 네 장면의 해시가 뒤의 모든 회귀 검사의 기준이 된다.

```text
[P01 · W00 기준 확보] [점검]
P00 규칙을 지킨다. 이번에는 기능 코드를 고치지 않는다. 검사 스크립트 하나와 기록 하나만 만든다.

1) 상태 확인
- git status가 깨끗한지 본다. 깨끗하지 않으면 멈추고 보고한다.
- git log -1 --format=%H가 8c50527d81a5cb1f3317c91704cfdf692df3a948인지 본다. 그 뒤에 설계서를 넣은 커밋만 있으면 괜찮다. 다른 커밋이 더 있으면 보고에 "기준 커밋과 다르다"고 적고 계속한다. 이때는 설계서의 행 번호 대신 함수와 상수의 이름으로 찾는다.
- docs/mercury-venus-design.ko.md가 있고 첫머리에 v1.1이 적혀 있는지 본다. 아니면 멈춘다.
- 지금 가지에서 가지 mercury-venus-stage0을 만든다.

2) 기존 검사
- npm run check를 돌리고 Node 시험 수, Vitest 시험 수, 실패 수, 타입 검사와 빌드 결과를 적는다. 실패가 있으면 멈추고 보고한다.

3) scripts/mercury-venus-baseline-qa.mjs
- scripts/solar-wind-regression-qa.mjs의 앞부분을 본으로 삼는다. Playwright를 불러오는 방식, window.__renderer를 가로채 프레임을 직접 돌리는 방식이 거기 있다.
- 환경 변수: QA_URL(기본 http://127.0.0.1:4196), QA_OUTPUT_DIR(기본 /tmp/mercury-venus-baseline), PLAYWRIGHT_MODULE, CHROMIUM_EXECUTABLE. 실행 예를 파일 맨 위 주석에 적는다.
- Playwright와 Chromium은 저장소 밖에 설치한다(R5). package.json과 package-lock.json이 바뀌면 안 된다.
- npm run build 뒤 npm run preview -- --port 4196 --strictPort로 띄운 빌드에서 잰다.
- 화면 1440×900, 배율 1. ?capture&t=3&solar=off로 열고 __views.home(), __views.moon(), __views.saturn(), __views.sun()을 차례로 부른다. 장면마다 __seek(3)을 한 뒤 렌더러의 gl.readPixels로 읽은 RGBA의 SHA-256을 구한다. docs/solar-activity-acceptance.ko.md의 QA-08과 같은 방식이다.
- 같은 창에서 네 장면을 한 번 더 구해 두 번의 값이 같은지 본다.
- window.__select('venus')로 금성을 고른 뒤 30초 동안 프레임 간격의 p95(ms)를 잰다. 재는 방법은 scripts/solar-wind-performance-qa.mjs를 따른다.
- 인자 없이 실행하면 결과를 QA_OUTPUT_DIR/report.json에 쓴다. 모양은 { commit, date, browser, viewport, check: { node, vitest, failed }, hashes: { home, moon, saturn, sun }, repeatable, venusFrameP95Ms, limitations }다. check의 값은 2)에서 적은 것을 넣는다.
- --compare <report.json 경로>를 주면 지금 빌드의 네 해시를 그 파일의 hashes와 견준다. 장면마다 같음/다름을 찍고, 하나라도 다르면 0이 아닌 코드로 끝난다. 뒤 단계의 회귀 검사가 이 기능을 쓴다.

4) 기록
- 이번 실행의 report.json을 docs/qa/mercury-venus/baseline/report.json으로 둔다.
- 저장소 인수 문서(docs/free-flight-acceptance.ko.md, docs/solar-activity-acceptance.ko.md)에 적힌 해시와 같은지는 limitations에 참고로만 적는다. 브라우저와 그래픽 환경이 다르면 다를 수 있고, 달라도 실패가 아니다.

끝나는 조건
- report.json에 네 해시와 p95가 있고 repeatable이 true다.
- git status에 새 파일 둘(scripts/mercury-venus-baseline-qa.mjs, docs/qa/mercury-venus/baseline/report.json)만 있다.
보고: P00 보고 양식에 더해, 실행한 명령과 네 해시의 앞 12자리를 적는다.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 실패가 0이다. Node 시험 수와 Vitest 시험 수를 부록 C에 적어 둔다.
- [ ] T2. `docs/qa/mercury-venus/baseline/report.json`을 열면 `hashes`에 값 네 개, `venusFrameP95Ms`에 숫자, `repeatable`에 `true`가 있다.
- [ ] T3. `git status`에 새 파일 둘만 있다. `package.json`과 `package-lock.json`은 바뀌지 않았다.
- [ ] T4. 보고에 "기준 커밋과 다르다"가 있으면 부록 C에 적어 둔다. 뒤 프롬프트에서 행 번호가 어긋날 수 있다.

### P02 · W01 공통 모형

화면이 바뀌지 않는 단계다. 네 수업이 함께 쓰는 계산을 설계서에서 그대로 옮기고 시험으로 고정한다.

```text
[P02 · W01 공통 모형] [그대로]
P00 규칙을 지킨다. 이번에는 아래 세 파일만 만든다. 다른 파일은 고치지 않는다.

1) 설계서 부록 B의 코드 블록 셋을 한 글자도 바꾸지 않고 옮긴다.
- B.1 → src/inner-planets.js
- B.2 → src/inner-planets.d.ts
- B.3 → tests/inner-planets.test.js
옮긴 뒤 설계서의 코드 블록과 만든 파일을 견주어 차이가 없는지 확인한다. 파일 끝의 줄바꿈 하나는 괜찮다.

2) npm test를 돌린다. 새 시험 아홉 묶음("1. 주기"부터 "9. 잘못된 입력"까지)이 통과해야 한다. 실패하면 코드를 고치지 말고 실패한 묶음과 메시지를 보고한다(R1).

3) 타입 선언을 확인한다. 임시 파일 src/exploration/__inner-planets-typecheck.ts를 만들어 '../inner-planets.js'에서 earthViewSample, planetDaySample, heatSteps, INNER_PLANETS_MODEL을 불러와 한 번씩 쓴다. npm run typecheck가 통과하면 임시 파일을 지운다.

4) npm run check를 통과시킨다. 아직 어디서도 이 모듈을 쓰지 않으므로 화면은 그대로다.

끝나는 조건
- git status에 새 파일 셋만 있다.
- Node 시험 수가 P01 때보다 9 많다.
보고: P00 보고 양식.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고, Node 시험 수가 P01 때보다 9 많다.
- [ ] T2. `git status`에 새 파일 셋(`src/inner-planets.js`, `src/inner-planets.d.ts`, `tests/inner-planets.test.js`)만 있다. 임시 파일이 남아 있지 않다.
- [ ] T3. 터미널에서 아래 줄을 실행하면 `24.1 50% midnight sunrise`가 나온다.

```text
node -e "import('./src/inner-planets.js').then(m=>{const s=m.earthViewSample('venus',221);console.log(s.diameterArcsec.toFixed(1),Math.round(s.litFraction*100)+'%',m.planetDaySample('mercury',88,0).localTime,m.planetDaySample('venus',0,90).localTime)})"
```

- [ ] T4. 0단계가 끝났다. 커밋하고 가지 `mercury-venus-stage0`을 `main`에 합친다.

---

## 3. 1단계 · 지구에서 본 금성

### P03 · W10 금성 수업의 계산과 기록 계약

화면 없이 시험만으로 끝나는 단계다. 날짜 하나를 넣으면 화면에 나올 값, 글자, 좌표가 모두 정해지게 만든다.

```text
[P03 · W10 금성 수업의 계산과 기록 계약] [만들기]
P00 규칙을 지킨다. 설계서 4.2~4.5절과 12.1절을 먼저 읽는다. src/inner-planets.js가 있는지 확인하고, 지금 가지에서 가지 mercury-venus-stage1을 만든다.
이번에 만드는 파일은 셋(inner-lesson-texts.ts, venusPhases.ts, venusPhases.test.ts)이고, 고치는 파일은 types.ts 하나다. 화면 부품은 만들지 않는다.

1) src/exploration/inner-lesson-texts.ts
- INNER_COMMON_TEXT와 VENUS_PHASES_TEXT를 내보낸다. 키와 문구는 설계서 12.1절의 표 그대로다.
- { } 자리에 값이 들어가는 문구는 값을 받아 문자열을 돌려주는 함수로 둬도 된다. 결과 문자열은 12.1절의 예와 글자까지 같아야 한다.

2) src/exploration/types.ts
- Measurement에 venusPhases?: VenusPhasesMeasurement를 더한다. 타입은 import type으로 가져온다. MissionId는 이번에 고치지 않는다.

3) src/exploration/venusPhases.ts
React와 DOM을 쓰지 않는 순수 모듈이다. 계산은 '../inner-planets.js'의 earthViewSample과 earthViewKeyDays를 불러 쓴다(R1).
- PHASE_STEPS = { venus: [0, 221, 256, 292, 328, 363, 584], mercury: [0, 36, 58, 80, 116] }
- PHASE_DAYS_PER_SECOND = { venus: 10, mercury: 2 }
- advancePhaseDay(planet, day, dtSeconds) → { day, stopped }
  · dtSeconds는 0~0.1로 자른다. next = day + dt × 배속.
  · day가 끝 날짜 이상이면 { day: 끝 날짜, stopped: true }.
  · day보다 큰 첫 장면 날짜를 target이라 할 때, next가 target 이상이면 { day: target, stopped: true }. 아니면 { day: next, stopped: false }.
- nextPhaseStep(planet, day): day보다 큰 첫 장면 날짜. 없으면 0.
- litPath(R, phaseAngleDeg): 설계서 4.2절의 함수 그대로.
- 그림의 좌표 함수(부품은 이 함수만 쓴다)
  · orbitPoint(planet, day) → { cx: 150 + 132·x, cy: 150 − 132·y }. x와 y는 earthViewSample의 값이다.
  · telescopeDisc(planet, sample) → { r, d, flip }. r = diameterArcsec × 배율 ÷ 2(배율은 금성 2, 수성 8). d = litPath(r, phaseAngleDeg). flip = elongationDeg < 0(새벽 쪽이면 좌우를 뒤집는다).
  · horizonPoint(sample) → { cx: 75, cy: 128 − 2.4 × |elongationDeg|, dim: |elongationDeg| < 10 }
- VENUS_PHASES_SCENARIO = 'venus-phases-v1', VENUS_PHASES_SOURCE_IDS = ['venus-facts', 'nssdc-venus']
- VenusPhasesMeasurement 타입, buildVenusPhasesMeasurement(day), isVenusPhasesMeasurement(value), measureVenusPhases(data): 설계서 4.5절의 타입, 규칙, 표 그대로.
  · build는 날짜가 0~584의 정수가 아니거나 그날 금성이 보이지 않으면 null이다.
  · is는 모양을 확인하고, 같은 날짜로 다시 계산해 distanceAU, elongationDeg, litFraction, diameterArcsec가 1e-9 안에서 같은지 본다.
  · measure의 values는 [소수 첫째 자리로 반올림한 보이는 크기]이고, venusPhases 칸에는 측정값의 복사본을 담는다.
- 글자 함수
  · formatKm(km): 10만 km 단위로 반올림한다. '1억 340만 km', '6,410만 km'처럼 쓴다. 만 단위의 나머지가 0이면 '1억 km'다.
  · phaseShapeName(litFraction): 4.2절의 표(97% 이상 둥근 모양, 55% 이상 볼록한 모양, 45% 이상 반달 모양, 3% 이상 초승달 모양, 그 아래 아주 가는 모양).
  · skyText(apparition), phaseSceneName(planet, day): 장면 날짜가 아니면 null.
  · phaseStatus(sample): '{날짜}일째 · {장면 이름 또는 모양} · {보이는 때}'
  · phaseSpoken(sample): 12.1절 "상태 한 줄과 화면 낭독"의 세 가지 틀. 수성 보기에서는 문장의 "금성"을 "수성"으로 바꾼다.
  · phaseGuideKey({ planet, day, recorded }) → 12.1절 "안내 문구" 표의 키 하나. recorded는 유효한 금성 측정값의 배열이다. "미션 조건을 채웠다"는 recorded 안에 날짜가 다르고 크기 비가 1.5 이상인 쌍이 있다는 뜻이다. 표의 39.2″는 숫자로 적지 말고 "금성이 보이는 정수 날 가운데 가장 큰 보이는 크기 ÷ 1.5"로 구한다.
  · phasePairReady(recorded) → boolean. 위의 "미션 조건을 채웠다"와 같다.

4) src/exploration/venusPhases.test.ts (vitest). 반드시 넣을 시험:
- PHASE_STEPS가 earthViewKeyDays의 값을 반올림한 것과 같다. 금성은 [0, greatestEast, brightestEast, inferior, brightestWest, greatestWest, periodDays], 수성은 [0, greatestEast, inferior, greatestWest, periodDays].
- advancePhaseDay: 금성 0일에서 1/30초, 1/60초, 1/120초 걸음으로 멈출 때까지 돌리면 세 경우 모두 day가 정확히 221이다. (0, 5초) → 1일(dt를 0.1로 자른다). (220.95, 1/60) → { 221, true }. (221, 0.05) → { 221.5, false }. (584, 1/60) → { 584, true }. 수성은 1초에 2일이다.
- litPath(10, 0) === 'M 0 -10 A 10 10 0 0 1 0 10 A 10 10 0 0 1 0 -10 Z'. litPath(10, 180) === 'M 0 -10 A 10 10 0 0 1 0 10 A 10 10 0 0 0 0 -10 Z'.
- litPath의 넓이: 경로 문자열에서 R, 둘째 호의 가로 반지름 rx, 둘째 호의 sweep을 읽는다. 넓이 = πR²/2 + (sweep이 1이면 +, 0이면 −) π·rx·R/2. 위상각 0, 36.3, 89.9, 118.2, 138.3, 180에서 이 넓이 ÷ πR²이 (1 + cos φ) ÷ 2와 1e-9 안에서 같다.
- 좌표: orbitPoint('venus', 0) ≈ (150.0, 54.5), ('venus', 221) ≈ (84.0, 219.0), ('venus', 363) ≈ (216.1, 218.9), ('mercury', 36) ≈ (102.6, 169.0). 허용 오차 0.1.
- telescopeDisc: 금성 221일 r ≈ 24.13, flip false. 363일 flip true. 292일 r ≈ 60.32. 0일 r ≈ 9.68. 수성 36일 r ≈ 28.99. 허용 오차 0.01.
- horizonPoint: 금성 221일 cy ≈ 16.8, dim false. 292일 dim true.
- build와 is: 221일은 만들어지고 is를 통과한다. apparition은 221일 'evening', 363일 'morning'. diameterArcsec에 0.001을 더하면 is가 false다. 0, 20, 292, 584, 221.5, −1, 600일은 null이다.
- measure(build(221)): title '지구에서 본 금성', kind 'education_model', scenario 'venus-phases-v1', quality 'valid', unit '″', labels ['보이는 크기'], values [24.1], sourceIds가 VENUS_PHASES_SOURCE_IDS와 같다. details에 '해 뒤쪽을 지난 뒤 221일', '1억 340만 km', '24.1″', '50%', '동쪽 46.3°', '해 진 뒤 서쪽 하늘', '교육용 원 궤도 모형'이 있다.
- formatKm: 금성 0일의 거리 → '2억 5,780만 km', 221일 → '1억 340만 km', 256일 → '6,410만 km', 292일 → '4,140만 km'. formatKm(100000000) → '1억 km'.
- phaseShapeName: 0.97 둥근 모양, 0.903 볼록한 모양, 0.55 볼록한 모양, 0.5007 반달 모양, 0.45 반달 모양, 0.2634 초승달 모양, 0.03 초승달 모양, 0.02 아주 가는 모양.
- phaseStatus: 221일 '221일째 · 해에서 가장 멀리 벌어짐 · 해 진 뒤 서쪽 하늘', 100일 '100일째 · 볼록한 모양 · 해 진 뒤 서쪽 하늘', 292일 '292일째 · 해 앞쪽 · 해에 가까워 보이지 않아요'.
- phaseSpoken: 221일 '221일째. 금성이 해에서 가장 멀리 벌어졌어요. 반달 모양이고 보이는 크기는 24.1각초, 밝은 부분은 50퍼센트예요.', 100일 '100일째. 볼록한 모양이고 보이는 크기는 11.2각초, 밝은 부분은 90퍼센트예요.', 292일 '292일째. 금성이 해 앞쪽을 지나고 있어요. 해에 가까워 보이지 않아요.'
- phaseGuideKey: (금성, 0일, 기록 없음) guideStart. (금성, 221일, 없음) guideFirst. (금성, 292일, 없음) guideHidden. (금성, 100일, 없음) guideStart. (금성, 256일, [221일]) guideSecond. (금성, 100일, [256일]) guideSecond. (금성, 100일, [257일]) guideSecondFar. (금성, 100일, [221일, 230일]) guideSecond. (금성, 아무 날, [221일, 271일]) guideCompare. (수성, 아무 날, 아무 기록) guideMercury.
- phasePairReady: [221, 271] true. [221, 230] false. [221] false.

5) npm run check를 통과시킨다.
보고: P00 보고 양식.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 실패가 0이다. Vitest 시험 수가 늘었다.
- [ ] T2. 보고 3번(다르게 한 곳)이 "없음"이다.
- [ ] T3. `git status`에 새 파일 셋과 고친 파일 하나(`types.ts`)만 있다.
- [ ] T4. `src/exploration/inner-lesson-texts.ts`를 열어 `guideFirst`가 "금성이 해에서 가장 멀리 벌어졌어요. 이 모습을 기록해 보세요."인지, `safety`가 "해 근처를 망원경이나 쌍안경으로 보지 마세요. 금성은 해가 진 뒤나 뜨기 전에 찾아요."인지 본다.

### P04 · W11 수업 등록과 진입

수업의 뼈대를 먼저 등록하는 단계다. 끝나면 금성의 추천 단추로 수업에 들어가 날짜를 옮기고, 기록하고, 돌아올 수 있다. 그림은 아직 없다.

```text
[P04 · W11 수업 등록과 진입] [만들기]
P00 규칙을 지킨다. 설계서 4.4절, 4.5절, 4.7절과 10장의 W11을 먼저 읽는다. 본보기는 이오 화산 수업이다. ExplorationScreen.tsx의 beginIoVolcano, endIoVolcano, saveIoVolcano와 IoVolcanoPanel.tsx, MarsSunsetPanel.tsx를 읽는다.
이번에는 수업의 뼈대와 들어가는 길까지만 만든다. 그림 셋, 재생, 장면 단추, 수성 보기, 미션 단추는 P05의 일이다. 미션은 P06의 일이다.

1) src/exploration/VenusPhasesPanel.tsx (뼈대)
- 뿌리: <section role="dialog" aria-modal="true" aria-label="지구에서 본 금성" data-testid="venus-phases-panel">
- 뿌리에 data-planet="venus", data-day, data-diameter, data-lit, data-elongation, data-apparition, data-playing="false"를 붙인다. 값은 earthViewSample의 것이고 반올림하지 않는다.
- 속성(4.7절의 표): onExit, onSave(data, id), records, onJournal, onOpenJournal, journalOpen, returnLabel, reducedMotion
- 화면에 두는 것
  · 머리줄: 제목(VENUS_PHASES_TEXT.title), 표지(INNER_COMMON_TEXT.badge), 돌아가기 단추(data-testid="venus-phases-exit", 글자는 returnLabel)
  · 안내 문구: phaseGuideKey로 고른 문구
  · 값 네 줄: 지구까지, 보이는 크기, 밝은 부분, 해와 벌어진 각
  · 상태 한 줄: phaseStatus
  · 날짜 손잡이: data-testid="venus-phases-day", type="range", 0~584, 한 칸 1. aria-valuetext는 상태 한 줄
  · 기록 단추: data-testid="venus-phases-record", 글자 VENUS_PHASES_TEXT.record
  · 일지 열기: data-testid="venus-phases-open-journal", 누르면 onOpenJournal()
- 기록 단추의 규칙
  · 금성이 보이는 날에만 켜진다. 저장 중이거나 records에 같은 날짜의 유효한 금성 기록이 이미 있으면 꺼진다.
  · 꺼진 까닭(recordHidden 또는 recordDuplicate)을 단추 아래에 보이고 aria-describedby로 잇는다.
  · 누르면 buildVenusPhasesMeasurement(day)와 새 id로 onSave를 부른다. id는 crypto.randomUUID()로 만들고, 없으면 'venus-phases-' + 시각 + 난수 문자열로 만든다.
  · 저장 상태는 ready, saving, saved, session, failed다. onSave가 { persistent: false }를 돌려주면 session이다. 문구는 INNER_COMMON_TEXT의 recordSaving, recordSaved, recordSession, recordFailed다.
- 대화상자의 동작은 MarsSunsetPanel과 같다. 열리면 첫 조작에 포커스를 둔다. Tab은 패널 안에서 돈다. Esc는 저장 중이 아니면 onExit를 부른다. journalOpen이 참이면 포커스 가두기와 Esc를 멈춘다.
- 이번에는 시계가 없다. 날짜는 손잡이로만 바뀐다.

2) src/exploration/innerLessons.css
- 패널의 틀만 만든다. 화면을 덮는 고정 위치, 안전 영역(env(safe-area-inset-*)) 여백, 세로 스크롤, 단추와 손잡이의 최소 크기 44×44. marsSunset.css의 패널 규칙을 본으로 삼고 색과 글꼴은 기존 수업과 맞춘다.

3) src/exploration/catalog.ts
- SOURCES에 설계서 12.6절 코드 블록의 venus-facts, nssdc-venus 두 줄을 그대로 더한다.
- 금성의 features 끝에 f('day','태양을 향한 면',[1,0,0],['day'],['venus-facts','nssdc-venus'])를 더한다. 기존 두 지점의 순서는 그대로 둔다.

4) src/exploration/journal.ts
- sourceCatalogVersion의 날짜를 오늘로 바꾸고 끝 번호를 v4로 올린다.

5) src/exploration/activity-routing.ts
- ClassroomId에 'venusPhases'를 더한다.
- 금성 줄을 {bodyId:'venus',label:'지구에서 본 금성의 모양 보기',instrument:'optical',featureId:'day',lesson:'venusPhases'}로 바꾼다.

6) src/exploration/activity-routing.test.ts
- 수업으로 들어가는 천체 목록의 기댓값을 ['venus','earth','mars','jupiter','io','titan']로 고친다. 시험 이름의 개수도 맞게 고친다.

7) src/exploration/InstrumentPanel.tsx
- onVenusPhases(trigger) 속성을 더한다. body.id === 'venus'이고 장비가 광학 카메라일 때 data-testid="venus-phases-enter" 단추를 보인다. 글자는 VENUS_PHASES_TEXT.enter다. 다른 수업 단추(503~507행 근처, 클래스 inst-earth-enter)와 같은 모양으로 둔다.

8) src/exploration/ExplorationScreen.tsx
- VenusPhasesPanel을 lazy()로 불러온다.
- classroom 상태에 'venusPhases'를 더하고 const venusPhases = classroom === 'venusPhases'를 둔다.
- phasesEntry(들어올 때의 world와 settings)와 phasesTrigger(돌아갈 때 포커스를 줄 단추)를 useRef로 둔다.
- beginVenusPhases(trigger), endVenusPhases(), saveVenusPhases(data, id)를 이오 화산의 세 함수와 같은 틀로 만든다.
  · 들어갈 조건: body.id === 'venus', 장비가 광학 카메라, 다른 수업이 열려 있지 않음, 저장·스캔 중이 아님.
  · saveVenusPhases는 설계서 4.5절의 코드대로 쓴다. bodyId 'venus', featureId 'day', instrument 'optical', world는 phasesEntry의 것에 viewKind 'fixed'.
- runPendingActivity: triggers에 venusPhases: 'venus-phases-enter'를 더하고, 수업으로 들어가는 분기에 beginVenusPhases(trigger)를 더한다.
- observeFromJournal: 열려 있는 수업을 닫는 줄에 venusPhases면 endVenusPhases()를 더한다. mission === 'venus-phases' 분기는 P06에서 넣는다.
- InstrumentPanel에 onVenusPhases={beginVenusPhases}를 넘긴다.
- 수업 영역에 설계서 4.7절의 Suspense 블록을 넣는다. 다만 이번에는 onJournal={() => openJournal()}로 둔다.

9) scripts/panel-ux-browser-qa.mjs
- lessons 목록에 ['venus','venus-phases-panel','venus-phases-exit']를 더하고, ordinary 목록에서 ['venus','radar','radar']를 뺀다. 이번에 이 스크립트를 돌릴 필요는 없다.

10) 시험
- venusPhases.test.ts에 더한다: catalog의 금성에 id가 'day'인 지점이 있고, 그 sourceIds가 VENUS_PHASES_SOURCE_IDS와 같다. SOURCES에 'venus-facts'와 'nssdc-venus'가 있다. recommendedActivity('venus')의 lesson이 'venusPhases'다.

11) npm run check를 통과시킨다.
끝나는 조건: 금성의 추천 단추 → 수업 뼈대 → 221일에서 기록 → 일지에 한 건 → Esc로 돌아오면 추천 단추에 포커스가 있다.
보고: P00 보고 양식.
```

#### 확인 항목

`npm run dev`로 연 화면에서 본다.

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 금성을 고르면 정보 패널의 큰 단추가 "지구에서 본 금성의 모양 보기"다. 누르면 "지구에서 본 금성" 화면이 열린다.
- [ ] T3. 날짜 손잡이를 221로 옮기면 보이는 크기 24.1″, 밝은 부분 50%, 상태 "221일째 · 해에서 가장 멀리 벌어짐 · 해 진 뒤 서쪽 하늘"이 보인다.
- [ ] T4. 손잡이를 292로 옮기면 기록 단추가 꺼지고 "금성이 보이지 않는 날은 기록할 수 없어요."가 보인다.
- [ ] T5. 221일에서 "이 모습 기록"을 누르면 "기록했어요"가 보인다. 같은 날의 기록 단추는 꺼지고 "이 날은 이미 기록했어요."가 보인다.
- [ ] T6. "관측일지 열기"를 누르면 금성 기록 한 건이 있다. 기록의 이름은 P06에서 바뀌므로 지금은 지점 이름이어도 된다.
- [ ] T7. Esc나 돌아가기 단추를 누르면 들어오기 전 화면으로 돌아오고, 추천 단추에 포커스(테두리)가 있다.
- [ ] T8. 금성의 "다른 관측 보기"에서 레이더 단면 관측이 전처럼 된다. 화성의 "푸른 노을 보기"도 전처럼 열린다.

### P05 · W12 금성 수업 화면

학생이 보는 화면을 채우는 단계다. 끝나면 설계서 4.1절의 아홉 걸음 가운데 미션 비교를 뺀 나머지가 폰 크기에서 된다.

```text
[P05 · W12 금성 수업 화면] [만들기]
P00 규칙을 지킨다. 설계서 4.1~4.4절, 4.8절, 12.1절을 먼저 읽는다. P04의 뼈대에 그림 셋과 조작을 채운다. 그림의 좌표와 글자는 모두 venusPhases.ts의 함수로 구한다. 부품 안에 식을 다시 쓰지 않는다(R1).

1) src/exploration/innerOrbitSvg.tsx
- <InnerOrbitSvg kind="earthView" planet={...} day={...} label={...} /> 한 가지를 만든다. 2단계에서 kind="planetDay"를 더하므로 kind로 갈라 둔다.
- 설계서 4.2절 "궤도 그림"의 수치 그대로 그린다.
  · viewBox 0 0 300 300. 태양 (150, 150) 반지름 7. 지구 (150, 282) 반지름 5.
  · 궤도 원의 반지름은 금성 95.5, 수성 51.1, 지구 132. 보고 있는 행성의 궤도만 실선이다.
  · 행성 표식은 orbitPoint 자리에 반지름 6. 태양을 향한 반쪽만 밝게 칠한다.
  · 지구에서 행성으로 실선, 지구에서 태양으로 점선. 두 선 사이에 반지름 34의 호와 정수로 적은 벌어진 각. 3°보다 작으면 호와 숫자를 숨긴다.
  · 지구에서 궤도에 닿는 접선 두 줄을 옅은 점선으로 그린다.
  · 글자 다섯 개: 해 뒤쪽, 해 앞쪽, 저녁 하늘, 새벽 하늘, 지구(고정).
  · role="img"와 aria-label(상태 한 줄).

2) src/exploration/VenusPhasesPanel.tsx
- 망원경 창: viewBox 0 0 150 150, 원반 중심 (75, 75). telescopeDisc의 r, d, flip을 쓴다. 어두운 원반(#1a2230, 윤곽 #3a4658 굵기 0.75)을 먼저 그리고 밝은 부분(금성 #f4ecd2, 수성 #cfc8c0)을 d로 그린다. flip이면 transform="scale(-1,1)"로 뒤집는다. 밝은 부분의 path에 data-testid="venus-phases-lit"을 붙인다. 창 아래에 windowScale(수성은 windowScaleMercury)과 windowNote를 적는다.
- 지평선 그림: viewBox 0 0 150 150, 지평선 y = 128, 해 (75, 134). 금성은 horizonPoint 자리의 점이다. 저녁에는 "서", 새벽에는 "동"을 적는다. dim이면 점을 흐리게 하고 skyHidden 문구를 적는다. 그림 아래에 safety 문구를 늘 보인다.
- 재생 단추: data-testid="venus-phases-play". requestAnimationFrame마다 advancePhaseDay를 부른다. 장면 날짜에 닿으면 멈추고 phaseSpoken을 aria-live="polite" 영역에 한 번 낸다. 끝 날짜에서 누르면 0일부터 재생한다(글자는 replay). 탭이 숨겨지거나 journalOpen이 참이면 멈춘다. 손잡이, 장면 단추, 행성 바꾸기, 기록을 누르면 멈춘다. 뿌리의 data-playing을 맞춘다.
- 장면 단추: data-testid는 'venus-phases-step-' + 날짜. 큰 글자, 작은 글자, aria-label은 12.1절 "장면 단추" 표 그대로다. 지금 날짜와 같으면 aria-pressed="true". 한 줄로 두고 가로로 밀어 본다. 누르면 그 날짜로 옮기고 phaseSpoken을 낸다.
- 손잡이의 키보드: ←→ 1일, PageUp·PageDown 10일, Home·End 양 끝.
- 행성 바꾸기: data-testid="venus-phases-planet". 금성과 수성을 오간다. 바꾸면 0일로 가고 멈춘다. 수성 보기에서는 범위 0~116, 장면 [0, 36, 58, 80, 116], 재생 1초 = 2일, data-planet="mercury", 제목 titleMercury, 안내 guideMercury, 모형 안내 modelNoteMercury를 쓴다. 기록 단추는 꺼지고 recordMercury가 보인다. "가장 밝음" 단추는 없다.
- 미션 단추: data-testid="venus-phases-mission", 글자 INNER_COMMON_TEXT.mission. 누르면 onJournal(). phasePairReady가 참이면 강조 클래스를 붙인다.
- 동작 줄이기(reducedMotion): 재생 단추 대신 data-testid="venus-phases-next" 단추(글자 next)를 보인다. 누르면 nextPhaseStep의 날짜로 옮긴다.
- 그 밖에: 배속 글자(speed), 모형 안내(modelNote), "과학 설명 보기"(details와 summary, 12.1절의 일곱 줄).

3) src/exploration/innerLessons.css
- 설계서 4.8절의 네 화면 배치(390×844, 320×568, 844×390, 1440×900)를 만든다.
- 320×568에서도 궤도 그림과 망원경 창이 스크롤 없이 함께 보여야 한다.
- 누를 수 있는 것은 모두 44×44 이상이다.

4) npm run check를 통과시킨다.
끝나는 조건: 장면 단추 일곱 개를 눌렀을 때 세 그림과 값이 설계서 4.3절의 표와 같다. 수성 보기로 바꾸면 수성 표와 같다.
보고: P00 보고 양식. 4번에는 화면 크기 네 가지에서 확인할 것을 적는다.
```

#### 확인 항목

개발자 도구의 기기 모드 390×844에서 본다.

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 수업에 들어가 재생을 누르면 약 22초 뒤 221일째에 저절로 멈춘다. 망원경 창의 금성이 반달 모양이고, 보이는 크기 24.1″, 밝은 부분 50%다. 지평선 그림에는 "서"가 보인다.
- [ ] T3. 다시 재생하면 약 3.5초 뒤 256일째에 멈춘다. 금성이 더 크고 초승달 모양이며 39.0″다.
- [ ] T4. "해 앞쪽" 단추를 누르면 292일째가 된다. "해에 가까워 보이지 않아요"가 보이고 기록 단추가 꺼진다.
- [ ] T5. 363일 단추를 누르면 밝은 쪽이 왼쪽으로 바뀌고 "동"과 "해 뜨기 전 동쪽 하늘"이 보인다.
- [ ] T6. "수성으로 바꾸기"를 누르고 36일 단추를 누르면 해와 벌어진 각이 22.8°다. 기록 단추가 꺼져 있고 "수성 보기에서는 기록하지 않아요."가 보인다.
- [ ] T7. 금성으로 돌아와 손잡이에 포커스를 두고 End를 누르면 584일, ←는 583일, PageDown은 573일이 된다.
- [ ] T8. 화면을 320×568로 바꾸면 궤도 그림과 망원경 창이 스크롤 없이 함께 보인다. 844×390에서는 궤도 그림이 왼쪽에 있다.
- [ ] T9. 개발자 도구의 Rendering 탭에서 prefers-reduced-motion을 reduce로 바꾸고 수업에 다시 들어가면 재생 단추 대신 "다음 장면"이 있다. 누르면 221일로 간다.
- [ ] T10. "과학 설명 보기"를 펴면 일곱 줄이 있다.

### P06 · W13 미션과 일지 카드

두 기록을 일지에서 나란히 놓고 결론을 저장하는 단계다. 끝나면 1단계의 수업이 처음부터 끝까지 된다.

```text
[P06 · W13 미션과 일지 카드] [만들기]
P00 규칙을 지킨다. 설계서 4.6절과 12.5절을 먼저 읽는다. 본보기로 missions.ts의 thermalEvidence와 validateMission, jupiterMagneticComparison.ts, JournalPanel.tsx에서 TitanCard와 JupiterCard가 쓰이는 자리, missions.test.ts의 observation() 틀을 읽는다.

1) src/exploration/types.ts
- MissionId에 'venus-phases'를 더한다.

2) src/exploration/journal-texts.ts
- MISSION_COPY에 설계서 4.6절의 venus-phases 항목을 그대로 더한다.
- JOURNAL_LABELS에 12.5절 코드 블록에서 venusPhasesConditions, venusPhasesPair, venusPhasesRatio, venusPhasesInsight, venusPhasesReviewRound, venusPhasesReviewSize를 그대로 더한다.

3) src/exploration/innerComparison.ts (새 파일)
- venusPhasesOf(record): record.measurement?.venusPhases가 isVenusPhasesMeasurement를 통과하면 그 값, 아니면 null.
- venusPhasesEvidence(a, b) → string | null: 설계서 4.6절 판정표의 1, 2, 3을 차례로 본다. 통과하지 못한 첫 조건의 문구를 돌려주고, 모두 통과하면 null이다.
- venusPhasesBestPair(records) → 유효한 금성 기록 가운데 크기 비가 가장 큰 두 기록의 id. 조건을 채우는 쌍이 없으면 null.

4) src/exploration/missions.ts
- conditions에 'venus-phases': venusPhasesEvidence를 더한다.
- validateMission에 12.5절의 INSIGHT와 REVIEW 표, 그리고 두 줄을 넣는다. 표에는 이번에 venus-phases 항목만 넣는다. 다른 미션의 문구는 바뀌지 않아야 한다.

5) src/exploration/InnerJournalCards.tsx (새 파일)
- VenusPhaseCard({ record }): 설계서 4.6절의 사양. SVG viewBox 0 0 120 120, 원반 중심 (60, 60), 배율은 1″당 1.6으로 고정. 경로는 litPath를 쓰고 새벽 기록은 좌우를 뒤집는다. 아래에 값 다섯 줄(날짜, 지구까지, 보이는 크기, 밝은 부분, 해와 벌어진 각)을 두고 맨 아래에 "교육용 원 궤도 모형"을 적는다.

6) src/exploration/JournalPanel.tsx
- featureName(): venusPhasesOf가 null이 아닌 기록은 "지구에서 본 모습 · 221일째"처럼 이름 짓는다.
- RecordDetail: 이 기록이면 VenusPhaseCard를 보이고 사진 칸은 숨긴다.
- MissionWork: venus-phases의 후보는 venusPhasesOf가 null이 아닌 기록만이다. 지구에서 먼 날(보이는 크기가 작은 쪽)을 먼저 보인다. 비교 칸에는 VenusPhaseCard를 보인다. 일지가 금성 수업에서 열렸고 아직 고른 기록이 없으면 venusPhasesBestPair의 두 기록을 미리 골라 둔다.
- nextMissionObservation(): venus-phases에서 근거가 모자라면 "지구에서 본 금성 기록하기" 단추를 보인다.

7) src/exploration/ExplorationScreen.tsx
- observeFromJournal: 목성·타이탄 분기 옆에 if (mission === 'venus-phases') { prepareActivity(recommendedActivity('venus')!, {}); return; }를 넣는다.
- VenusPhasesPanel의 onJournal을 () => openJournal('venus-phases')로 바꾼다.

8) 시험
- src/exploration/innerComparison.test.ts (새 파일). 기록은 buildVenusPhasesMeasurement와 measureVenusPhases로 만든다.
  · 221일과 271일 → null(통과). 221일과 256일 → null.
  · 221일과 230일 → venusPhasesRatio 문구.
  · 221일 기록 둘(id만 다름) → venusPhasesPair 문구.
  · 한쪽의 bodyId가 'mars'인 경우, instrument가 'radar'인 경우, venusPhases의 diameterArcsec를 바꾼 경우 → venusPhasesConditions 문구.
  · venusPhasesBestPair([221일, 256일, 271일]) → 221일과 271일의 id. ([221일, 230일]) → null.
- src/exploration/missions.test.ts에 더한다.
  · missionEvidence('venus-phases', [221일, 271일]).ok가 true다.
  · validateMission 정답(1): ok가 true이고 문구가 '근거와 결론을 저장했어요. '로 시작해 venusPhasesInsight로 끝난다.
  · 오답 0 → ok가 false이고 문구가 venusPhasesReviewRound다. 오답 2 → venusPhasesReviewSize다.
  · 기존 미션 하나(io)의 정답·오답 문구가 전과 같다.

9) npm run check를 통과시킨다.
끝나는 조건: 221일과 271일로 미션이 완료된다. 221일과 230일은 venusPhasesRatio로, 같은 날 두 번은 venusPhasesPair로 거절된다.
보고: P00 보고 양식.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 수업에서 221일을 기록하고, 손잡이로 271일로 가서 한 번 더 기록한다. "미션에서 비교하기"가 강조된다.
- [ ] T3. "미션에서 비교하기"를 누르면 일지의 미션 "금성은 왜 크기와 모양이 함께 바뀔까?"가 열린다. 두 카드가 나란히 놓이고, 271일 카드의 금성이 221일 카드보다 두 배쯤 크고 가늘다.
- [ ] T4. "두 기록을 근거로 사용할 수 있어요."가 보인다. 둘째 보기 "가까워질수록 더 크고 더 가늘어졌다."를 고르고 한 줄을 적어 저장하면 "근거와 결론을 저장했어요. 갈릴레이는 1610년에 같은 관측으로 금성이 태양 둘레를 돈다는 것을 보였어요."가 보인다.
- [ ] T5. 첫째 보기를 고르면 "두 카드의 밝은 부분을 다시 견주어 보세요. 지구에 가까운 날의 밝은 부분이 더 작아요."가 보인다.
- [ ] T6. 230일을 하나 더 기록하고 221일과 230일만 고르면 "크기 차이가 잘 보이도록, 금성이 지구에 훨씬 가깝거나 먼 날을 하나 더 기록하세요."가 보인다.
- [ ] T7. 일지의 기록 목록에서 이름이 "지구에서 본 모습 · 221일째"다. 기록을 열면 카드가 보이고 사진 칸은 없다.
- [ ] T8. 브라우저의 시크릿 창(기록이 없는 상태)에서 일지의 이 미션을 열면 "지구에서 본 금성 기록하기" 단추가 있고, 누르면 수업이 열린다.
- [ ] T9. 다른 미션 하나(예: 이오)를 열어 화면이 전과 같은지 본다.

### P07 · W14 1단계 검수

기능 코드는 그대로 두고 검사와 기록만 만드는 단계다. 네 장면의 해시가 기준과 다르면 1단계는 끝나지 않은 것이다.

```text
[P07 · W14 1단계 검수] [점검]
P00 규칙을 지킨다. 기능 코드는 고치지 않는다. 검사에서 버그가 나오면 고치지 말고 멈춰서 보고한다. 설계서 11.2절의 MV-A-01~12를 먼저 읽는다.

1) scripts/venus-phases-browser-qa.mjs
- scripts/mars-sunset-browser-qa.mjs의 구조를 따른다. 환경 변수는 QA_URL(기본 http://127.0.0.1:4196), QA_OUTPUT_DIR(기본 /tmp/venus-phases-qa), QA_SECTIONS, PLAYWRIGHT_MODULE, CHROMIUM_EXECUTABLE이다. scripts/panel-qa-controls.mjs의 도우미를 쓴다. 실행 예를 파일 맨 위 주석에 적는다.
- npm run build 뒤 npm run preview -- --port 4196 --strictPort로 띄운 빌드에서 돌린다.
- 값은 패널 뿌리의 data-* 속성(data-planet, data-day, data-diameter, data-lit, data-elongation, data-apparition, data-playing)과 화면의 글자에서 읽는다.
- MV-A-01~12를 하나씩 구현한다. 화면 크기는 1440×900, 390×844, 320×568, 844×390이다. MV-A-12는 네 크기 모두에서 본다. MV-A-02의 시간은 실제 시간으로 잰다.
- 실패해도 끝까지 돌고, 항목마다 통과/실패와 읽은 값을 QA_OUTPUT_DIR/report.json에 적는다. 갈무리는 금성 장면 일곱 개, 수성 36일, 그리고 화면 크기마다 221일 한 장이다.

2) 회귀
- node scripts/mercury-venus-baseline-qa.mjs --compare docs/qa/mercury-venus/baseline/report.json을 돌린다. 네 해시가 모두 같아야 한다(R4).
- scripts/panel-ux-browser-qa.mjs와 scripts/exploration-browser-qa.mjs를 돌려 통과를 확인한다.

3) 기록
- 이번 실행의 report.json을 docs/qa/mercury-venus/stage1/report.json으로 둔다. 갈무리는 docs/qa/mercury-venus/stage1/ 아래에 둔다.

4) npm run check를 통과시킨다.
보고: P00 보고 양식에 더해, 실행한 명령, MV-A 항목별 결과(통과/실패/미실행), 네 해시의 비교 결과, 두 기존 스크립트의 결과, 실패가 있으면 원인 추정을 적는다. 돌리지 못한 항목은 '미실행'과 이유를 적는다.
```

#### 확인 항목

- [ ] T1. `docs/qa/mercury-venus/stage1/report.json`에 MV-A-01~12가 모두 있고 통과다.
- [ ] T2. 네 장면의 해시가 기준과 같다. 다르면 9장의 "평소 장면의 해시가 바뀌었다"로 간다.
- [ ] T3. `panel-ux-browser-qa`와 `exploration-browser-qa`가 통과했다.
- [ ] T4. 갈무리에서 221일은 반달, 256일은 초승달, 363일은 왼쪽이 밝은 반달이다.
- [ ] T5. 실제 폰으로 열어 본다. 설명을 읽지 않아도 "가까워지면 커지면서 가늘어진다"가 보이는가. 손잡이와 장면 단추를 손가락으로 누르기 쉬운가.
- [ ] T6. 실패가 있었으면 문제 해결 프롬프트로 고치고 P07을 다시 돌린다. 모두 통과하면 커밋하고 `mercury-venus-stage1`을 `main`에 합친다.

---

## 4. 2단계 · 수성의 하루

### P08 · W20 하루 수업의 계산과 기록 계약

1단계의 P03과 같은 성격이다. 날짜와 깃발을 넣으면 화면에 나올 값, 글자, 좌표가 모두 정해지게 만든다.

```text
[P08 · W20 하루 수업의 계산과 기록 계약] [만들기]
P00 규칙을 지킨다. 설계서 5.2~5.5절과 12.2절을 먼저 읽는다. 1단계의 파일(venusPhases.ts, VenusPhasesPanel.tsx)이 있는지 확인하고, 지금 가지에서 가지 mercury-venus-stage2를 만든다.
이번에 만드는 파일은 둘(planetDay.ts, planetDay.test.ts)이고, 고치는 파일은 둘(inner-lesson-texts.ts, types.ts)이다. 화면 부품은 만들지 않는다.

1) src/exploration/inner-lesson-texts.ts
- PLANET_DAY_TEXT를 더한다. 키와 문구는 설계서 12.2절의 표 그대로다. 금성 칸의 문구도 지금 함께 넣는다(P16에서 쓴다).

2) src/exploration/types.ts
- Measurement에 planetDay?: PlanetDayMeasurement를 더한다. MissionId는 고치지 않는다.

3) src/exploration/planetDay.ts
React와 DOM을 쓰지 않는 순수 모듈이다. 계산은 '../inner-planets.js'의 planetDaySample과 INNER_PLANETS를 불러 쓴다(R1).
- PLANET_DAY_CONFIG: 설계서 5.4절의 mercury 항목 그대로. 금성 항목은 P16에서 더한다.
- 시계
  · advancePlanetDay(planet, day, dtSeconds) → { day, stopped }: venusPhases.ts의 advancePhaseDay와 같은 규칙이다. dt는 0~0.1로 자르고, 다음 장면 날짜에 닿으면 그 날짜에서 멈춘다.
  · advancePassage(tau, dtSeconds) → { tau, stopped }: tau += dt × 1. +8에 닿으면 { 8, true }.
  · nextPlanetDayStep(planet, day): day보다 큰 첫 장면 날짜. 없으면 0.
- 그림의 좌표 함수(부품은 이 함수만 쓴다)
  · orbitPoint(planet, day) → { cx, cy }. 태양의 x는 150 + 112 × dayModelE, 배율 k는 112 ÷ a. cx = 태양 x + k·x, cy = 150 − k·y. 수성은 태양 (173, 150), k = 289.3이다. x와 y는 planetDaySample의 값이다.
  · flagAngleDeg(planet, day, flag): 180 + 깃발 경도 + spinDeg를 0~360으로 접은 값. 반시계 방향, +x에서 잰다.
  · skyStripSun(sample) → { cx, cy, r, night }. night는 localTime이 'night'나 'midnight'일 때 참이다. 참이 아니면 cx = 150 + 120·sin H, cy = 92 − 70·cos H, r = 5.25 × sunDiameterDeg. 참이면 cx = 150 + 120·sin H, cy = 92 − 14·cos H.
  · passageSun(flag, sample) → { cx, cy, r }. 깃발 A는 (120 + 30·H, 40), 깃발 B와 C는 (60, 90 − 30 × altitudeDeg). r = 15 × sunDiameterDeg.
  · passageTrace(flag) → 점 65개의 배열. τ는 −8부터 +8까지 0.25일 간격이다. 깃발 A는 (120 + 30·H, 114 − 2.5 × (τ + 8)), 깃발 B와 C는 (110 + 7.5 × (τ + 8), 90 − 30 × altitudeDeg).
- 글자 함수(문구는 PLANET_DAY_TEXT에서 가져온다)
  · planetDayStatus(planet, sample): '{날짜}일째 · {이름} · {해의 자리}'. 해의 자리는 12.2절 "이름과 상태" 표를 따른다. 동쪽·서쪽은 sunSide, 올라가는 중인지는 rising으로 정한다.
  · planetDaySkyDetail(sample): 기록의 세부 항목 "깃발의 하늘"에 쓰는 짧은 글자. 예: '한밤 · 해는 땅 아래'.
  · planetDayStepLabel(planet, flag, day): '88일 한밤'.
  · passageStatus(tau, sample): 12.2절 "근일점 통과 보기"의 상태 문구 표. 위에서부터 먼저 맞는 것을 쓴다. 날 수는 |τ|를 반올림한 정수이고, 1일보다 작으면 소수 첫째 자리까지 적는다.
  · planetDayGuideKey({ planet, flag, day, recorded }) → { key, targetDay? }: 12.2절 "안내 문구" 표. recorded는 유효한 측정값의 배열이고, 지금 행성과 지금 깃발의 것만 본다. 짝이 될 날은 수성이 기록한 날 ± 88이다. 범위 안에 있는 쪽을 쓰고, 둘 다 범위 안이면 뒤쪽을 쓴다.
  · planetDayPairReady(planet, flag, recorded) → boolean: 수성은 같은 깃발의 한낮 기록과, 그와 날짜 차이가 87.969일에서 2일 안인 한밤 기록이 있을 때 참이다.
- 기록 계약: PLANET_DAY_SCENARIO = 'planet-day-v1', PlanetDayMeasurement 타입, buildPlanetDayMeasurement(planet, day, flag), isPlanetDayMeasurement(value), measurePlanetDay(data). 설계서 5.5절 그대로다.
  · build는 설정에 없는 행성이나 깃발, 범위 밖의 날짜, 정수가 아닌 날짜에 null이다.
  · is는 깃발 이름과 경도가 설정과 맞는지, 날짜가 범위 안의 정수인지 본다. 같은 값으로 다시 계산해 hourAngleDeg가 1e-9 안에서 같은지, localTime과 sunSide가 같은지 본다.
  · measure의 세부 항목과 summary는 12.2절 "기록에 들어가는 글자" 표를 따른다.

4) src/exploration/planetDay.test.ts (vitest). 반드시 넣을 시험:
- 장면 이름: 깃발 A [한낮, 해넘이, 한밤, 해돋이, 한낮], 깃발 B [해넘이, 한밤, 해돋이, 한낮, 해넘이], 깃발 C [해돋이, 한낮, 해넘이, 한밤, 해돋이]. 날짜는 0, 44, 88, 132, 176일이다.
- advancePlanetDay: 수성 0일에서 1/30초, 1/60초, 1/120초 걸음으로 멈출 때까지 돌리면 세 경우 모두 정확히 44다. 176일에서는 { 176, true }다.
- advancePassage: −8에서 1/60초 걸음으로 돌리면 +8에서 멈추고, 걸린 시간이 16초(±0.1초)다.
- orbitPoint('mercury', day): 0일 ≈ (262.0, 150.0), 22일 ≈ (127.5, 42.6), 44일 ≈ (38.0, 150.1), 88일 ≈ (262.0, 149.7). 허용 오차 0.1.
- flagAngleDeg('mercury', day, flag): (0, A) = 180, (0, B) = 270, (0, C) = 90, (44, A) ≈ 90.10, (88, A) ≈ 0.19. 허용 오차 0.01.
- skyStripSun(깃발 A): 0일 ≈ (150.0, 22.0), r ≈ 9.10, night false. 22일 ≈ (195.1, 27.1), r ≈ 6.94. 44일 ≈ (270.0, 92.1), r ≈ 5.99, night false. 132일 ≈ (30.0, 91.8), r ≈ 5.99. 88일은 night true이고 ≈ (150.0, 106.0). 허용 오차 0.1.
- passageSun: (A, τ 0) ≈ (120.0, 40), r ≈ 26.0. (B, τ −8) cy ≈ 78.6. (B, τ −4.049) cy ≈ 106.7. (C, τ −4.049) cy ≈ 73.3. 허용 오차 0.1.
- passageTrace('A'): 점이 65개다. 첫 점 ≈ (108.6, 114.0), 끝 점 ≈ (131.4, 74.0). x의 최솟값 ≈ 103.3, 최댓값 ≈ 136.7. τ가 −4보다 크고 +4 이하인 구간에서 x가 계속 줄어든다.
- planetDayStatus(수성, 깃발 A): 0일 '0일째 · 한낮 · 해가 머리 위에 있어요', 22일 '22일째 · 낮 · 해가 서쪽 하늘로 내려가요', 44일 '44일째 · 해넘이 · 해가 서쪽 지평선에 있어요', 88일 '88일째 · 한밤 · 해는 땅 아래에 있어요', 132일 '132일째 · 해돋이 · 해가 동쪽 지평선에 있어요', 150일 '150일째 · 낮 · 해가 동쪽 하늘에서 올라가요'.
- planetDayStepLabel('mercury', 'A', 88) === '88일 한밤'. ('mercury', 'B', 88) === '88일 해돋이'.
- passageStatus: τ 0 '근일점 · 해가 가장 크게 보여요 (지름 1.73°)', τ −2 '근일점 2일 전 · 해가 뒤로 가고 있어요', τ +2 '근일점 2일 뒤 · 해가 뒤로 가고 있어요', τ −6 '근일점 6일 전 · 해가 느려지고 있어요', τ +6 '근일점 6일 뒤 · 해가 다시 앞으로 가요', τ −0.3 '근일점 0.3일 전 · 해가 뒤로 가고 있어요'.
- planetDayGuideKey(수성): (A, 0일, 기록 없음) guideNoon. (A, 44일, 없음) guideFind. (A, 44일, [A 0일]) guideSecond, targetDay 88. (A, 100일, [A 88일]) guideSecond, targetDay 176. (B, 0일, [B 132일]) guideSecondBack, targetDay 44. (B, 0일, [A 0일]) guideFind. (A, 아무 날, [A 0일, A 88일]) guideCompare.
- planetDayPairReady('mercury', 'A', [A 0일, A 88일]) true. [A 0일, A 44일] false. [A 0일, B 44일] false.
- build와 is: (mercury, 88, A)는 만들어지고 is를 통과하며 localTime이 'midnight'이다. hourAngleDeg에 0.001을 더하면 is가 false다. flagLongitudeDeg를 10으로 바꾸면 false다. (mercury, 177, A), (mercury, 88.5, A), (mercury, 88, 'D'), ('venus', 0, 'A')는 null이다.
- measure(build('mercury', 88, 'A')): title '수성의 하루', kind 'education_model', scenario 'planet-day-v1', quality 'valid', unit '°', labels ['해의 시간각'], values[0]의 크기가 180.0이다. details에 '근일점을 지난 뒤 88일', 'A · 근일점에 한낮', '한밤 · 해는 땅 아래', '1.00바퀴', '1.50바퀴', '교육용 궤도·자전 모형'이 있다.

5) npm run check를 통과시킨다.
보고: P00 보고 양식.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 실패가 0이다.
- [ ] T2. 보고 3번이 "없음"이다.
- [ ] T3. `git status`에 새 파일 둘과 고친 파일 둘만 있다.
- [ ] T4. `inner-lesson-texts.ts`에서 `PLANET_DAY_TEXT`의 수성 `summaryLine`이 "자전 3바퀴 − 공전 2바퀴 = 하루 1번"인지 본다.

### P09 · W21 하루 보기 화면과 진입

수성의 추천 단추로 수업에 들어가 하루를 끝까지 보는 단계다. 등록하는 방법은 P04와 같다.

```text
[P09 · W21 하루 보기 화면과 진입] [만들기]
P00 규칙을 지킨다. 설계서 5.1~5.4절, 5.7절, 5.8절, 12.2절과 10장의 W21을 먼저 읽는다. 등록은 P04에서 금성 수업에 한 것과 같은 방법으로 한다. 근일점 통과 보기는 P10, 미션은 P11의 일이다.

1) src/exploration/innerOrbitSvg.tsx
- kind="planetDay"를 더한다(속성: planet, day, flag, label). 설계서 5.2절 "궤도 그림"의 수치 그대로 그린다.
  · viewBox 0 0 300 300. 타원의 중심 (150, 150), 긴반지름 112, 짧은반지름 112 × √(1 − e²)(수성 109.6). 태양은 (150 + 112e, 150)(수성 (173, 150)). e는 INNER_PLANETS의 dayModelE다.
  · 행성은 orbitPoint 자리에 반지름 18. 태양을 향한 반쪽은 #cfc8c0, 반대쪽은 #2a2f38.
  · 표면에 작은 점 셋(경도 0°, 120°, 240°). 점과 깃발은 자전각만큼 함께 돈다.
  · 깃발은 표면에서 밖으로 길이 12의 핀과 작은 삼각형. 방향은 flagAngleDeg.
  · 지나온 궤도 구간은 굵은 선으로 덧그린다. 한 바퀴를 넘으면 타원 전체가 굵다.
  · 글자 셋: 근일점 (262, 150) 근처, 원일점 (38, 150) 근처, 해.

2) src/exploration/PlanetDayPanel.tsx
- 속성은 VenusPhasesPanel과 같고 planet이 더 있다. 이번에는 'mercury'만 다룬다.
- 뿌리: role="dialog", aria-modal="true", aria-label은 제목, data-testid="planet-day-panel". data-planet, data-day, data-flag, data-hour-angle, data-local-time, data-view="day"를 붙인다.
- 설계서 5.2절의 배치대로 둔다.
  · 머리줄(제목, 표지, 돌아가기 data-testid="planet-day-exit")과 안내 문구(planetDayGuideKey)
  · 궤도 그림
  · 하늘 띠: viewBox 0 0 300 110. 지평선은 y = 92, x 30~270. 왼쪽 끝 "동", 오른쪽 끝 "서", 가운데 위 "머리 위". skyStripSun의 자리에 해를 그리고, y가 92보다 큰 곳은 땅으로 가린다. night이면 흐린 점과 "밤"을 그린다. 띠 아래에 지금의 이름을 적는다.
  · 계기 줄(gauge)과 상태 한 줄(planetDayStatus)
  · 재생(data-testid="planet-day-play")과 날짜 손잡이(data-testid="planet-day-day", 0~176, 한 칸 1)
  · 장면 단추 다섯(data-testid는 'planet-day-step-' + 날짜, 글자는 planetDayStepLabel)
  · 깃발 고르기: 라디오 단추 셋(data-testid="planet-day-flag-A", "-B", "-C"). 바꿔도 날짜는 그대로다.
  · 기록(data-testid="planet-day-record"): 저장 중이거나 같은 깃발·같은 날짜를 이미 기록했으면 꺼지고 recordDuplicate가 보인다.
  · 미션(data-testid="planet-day-mission", 누르면 onJournal(), planetDayPairReady면 강조), 일지 열기(data-testid="planet-day-open-journal")
- 176일째에는 요약 줄(summaryLine)을 보인다.
- 재생의 규칙은 금성 수업과 같다. advancePlanetDay를 쓰고, 장면 날짜에서 멈추며, 멈출 때 상태 한 줄을 aria-live로 한 번 낸다. 탭이 숨겨지거나 일지가 열리면 멈춘다. 동작 줄이기에서는 재생 단추 대신 "다음 장면"(data-testid="planet-day-next")을 보인다.
- "과학 설명 보기"에는 12.2절 "과학 설명 보기 (수성)"의 1~4번을 넣는다. 5번(베피콜롬보)은 넣지 않는다.
- 모형 안내(modelNote)와 배속 글자(speed)를 보인다.

3) src/exploration/innerLessons.css
- 설계서 5.8절의 네 화면 배치. 320×568에서는 깃발 고르기를 "깃발 바꾸기"(flagFold) 접이식 안에 두고, 궤도 그림과 하늘 띠가 스크롤 없이 함께 보여야 한다.

4) 등록(설계서 5.7절의 표에서 미션에 딸린 것을 뺀 나머지)
- catalog.ts: SOURCES에 12.6절의 mercury-rotation, mercury-hot-poles, nssdc-mercury 세 줄을 그대로 더한다. 수성의 지점은 그대로 둔다.
- journal.ts: sourceCatalogVersion의 끝 번호를 v5로 올린다.
- activity-routing.ts: ClassroomId에 'planetDay'를 더한다. 수성 줄을 {bodyId:'mercury',label:'수성의 하루 보기',instrument:'optical',featureId:'day',lesson:'planetDay'}로 바꾼다.
- activity-routing.test.ts: 수업으로 들어가는 천체 목록의 맨 앞에 'mercury'를 더한다.
- InstrumentPanel.tsx: onPlanetDay(trigger) 속성을 더한다. body.id === 'mercury'이고 장비가 광학 카메라일 때 data-testid="planet-day-enter" 단추를 보인다. 글자는 body.name + '의 하루 보기'다.
- panel-text.ts: thermalMercuryNote를 12.2절의 문구로 더한다. InstrumentPanel의 열화상 범례(356~359행 근처) 아래에, body.id === 'mercury'일 때 보인다.
- ExplorationScreen.tsx: P04에서 한 곳들과 같다. 이름은 planetDay, dayEntry(들어올 때의 world와 settings, 그리고 행성 이름), dayTrigger, beginPlanetDay, endPlanetDay, savePlanetDay다. triggers에 planetDay: 'planet-day-enter'를 더한다. 들어갈 조건은 body.id === 'mercury'이고 장비가 광학 카메라일 것이다. savePlanetDay의 기록은 bodyId가 행성 이름, featureId 'day', instrument 'optical'이다. 준비 중 문구는 PLANET_DAY_TEXT의 loading이다. onJournal은 이번에는 () => openJournal()로 둔다.
- src/data.js: 수성의 facts에 '하루(해가 같은 자리로 돌아오기까지): 약 176 지구일'을 더한다.
- scripts/panel-ux-browser-qa.mjs: lessons 목록에 ['mercury','planet-day-panel','planet-day-exit']를 더하고, ordinary 목록에서 ['mercury','thermal','day']를 뺀다.

5) 시험
- planetDay.test.ts에 더한다: recommendedActivity('mercury')의 lesson이 'planetDay'다. SOURCES에 새 카드 셋이 있다. PLANET_DAY_CONFIG.mercury.sourceIds의 카드가 모두 SOURCES에 있다.

6) npm run check를 통과시킨다.
끝나는 조건: 수성의 추천 단추로 수업에 들어간다. 장면 단추 다섯 개에서 궤도 그림의 자리, 깃발 방향, 하늘 띠, 계기가 설계서 5.3절의 표와 같다. 기록하면 일지에 한 건이 생긴다.
보고: P00 보고 양식.
```

#### 확인 항목

개발자 도구의 기기 모드 390×844에서 본다.

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 수성을 고르면 정보 패널의 큰 단추가 "수성의 하루 보기"다. 누르면 0일째 화면이 열리고 안내 문구가 "한낮이에요. 이 순간을 기록하세요."다. 깃발이 태양 쪽을 향한다.
- [ ] T3. 재생을 누르면 약 11초 뒤 44일째(해넘이)에 멈춘다. 다시 누르면 88일째(한밤)에 멈춘다. 계기가 "날짜 88일 · 자전 1.50바퀴 · 공전 1.00바퀴"이고 깃발이 태양 반대쪽을 향한다. 하늘 띠에 "밤"이 보인다.
- [ ] T4. 계속 재생하면 132일째(해돋이)를 지나 176일째에 멈춘다. "자전 3바퀴 − 공전 2바퀴 = 하루 1번"이 보인다.
- [ ] T5. 깃발 B를 고르면 장면 단추가 "0일 해넘이, 44일 한밤, 88일 해돋이, 132일 한낮, 176일 해넘이"로 바뀐다. 깃발 C는 "해돋이, 한낮, 해넘이, 한밤, 해돋이" 순서다.
- [ ] T6. 깃발 A의 0일과 88일을 기록하면 일지에 두 건이 생긴다. 같은 날을 다시 기록하려 하면 "이 깃발의 이 날은 이미 기록했어요."가 보인다.
- [ ] T7. 수성의 열화상 카메라를 고르면 범례 아래에 "수성의 밤은 약 88일 동안 이어져요. 광학 카메라의 '수성의 하루 보기'에서 확인해 보세요."가 보인다.
- [ ] T8. 320×568에서 궤도 그림과 하늘 띠가 스크롤 없이 함께 보이고, 깃발 고르기가 "깃발 바꾸기" 안에 있다.
- [ ] T9. Esc로 나오면 추천 단추에 포커스가 있다. 금성 수업도 전처럼 열린다.

### P10 · W22 근일점 통과 보기

수성의 해가 뒤로 가는 16일을 느리게 보는 단계다.

```text
[P10 · W22 근일점 통과 보기] [만들기]
P00 규칙을 지킨다. 설계서 5.2절의 "확대 창", 5.3절의 근일점 통과 표, 5.4절의 "근일점 통과 보기", 12.2절을 먼저 읽는다. PlanetDayPanel.tsx와 innerLessons.css만 고친다.

1) 통과 보기로 들어가고 나오기
- 하루 보기에 단추를 더한다: data-testid="planet-day-passage", 글자 PLANET_DAY_TEXT.passage. 수성에서만 보인다.
- 누르면 뿌리의 data-view가 "passage"가 되고 data-tau가 붙는다. τ는 −8에서 시작한다. 들어오기 전의 날짜를 기억해 둔다.
- 하루 보기로 돌아가는 단추: data-testid="planet-day-passage-close", 글자 passageClose. 누르면 기억해 둔 날짜로 돌아간다.
- 통과 보기에서는 기록 단추와 하루 보기의 재생·손잡이·장면 단추를 숨긴다. 깃발 고르기는 그대로 쓸 수 있다.

2) 확대 창(하늘 띠 자리에 놓는다. viewBox 0 0 240 120, 1°를 30으로 그린다)
- 깃발 A: x = 120에 세로 점선과 "머리 위". 해는 passageSun의 자리와 반지름. 그 아래에 passageTrace를 polyline으로 그린다(data-testid="planet-day-trace"). 지금 τ까지의 구간은 진하게, 나머지는 옅게 그린다.
- 깃발 B와 C: y = 90에 가로선과 "지평선". 해는 passageSun의 자리. y가 90보다 큰 곳은 불투명한 땅으로 덮어 해의 아랫부분을 가린다. 발자취는 passageTrace다.
- 창 위에 passageStatus를 적고, 창 아래에 깃발에 맞는 설명(passageFlagA, passageFlagB, passageFlagC)을 적는다.
- 궤도 그림은 day 자리에 τ를 넣어 그린다. 음수면 근일점에 오기 전이다.

3) 조작
- 재생: data-testid="planet-day-passage-play". advancePassage를 쓴다. +8에서 멈추고, 멈춘 뒤 누르면 −8부터 다시 간다. 배속 글자는 passageSpeed다.
- 손잡이: data-testid="planet-day-passage-tau", −8~+8, 한 칸 0.05.
- 동작 줄이기: 재생 단추 대신 단추 다섯 개(data-testid는 'planet-day-passage-step-' + 값, 값은 -8, -4, 0, 4, 8. 글자는 passageSteps).
- 상태 문구가 바뀔 때(느려짐 → 뒤로 → 근일점 → 뒤로 → 다시 앞으로)만 aria-live로 한 번씩 낸다.

4) 시험
- planetDay.test.ts에 더한다: τ −8, −4, 0, 4, 8에서 passageStatus의 문구가 차례로 '근일점 8일 전 · 해가 느려지고 있어요', '근일점 4일 전 · 해가 뒤로 가고 있어요', '근일점 · 해가 가장 크게 보여요 (지름 1.73°)', '근일점 4일 뒤 · 해가 뒤로 가고 있어요', '근일점 8일 뒤 · 해가 다시 앞으로 가요'다.

5) npm run check를 통과시킨다.
끝나는 조건: 깃발 A에서 발자취가 S자로 꺾인다. 깃발 B와 C에서 해가 지평선에 걸친 채 오르내린다. τ = 0에서 해의 반지름이 26이다.
보고: P00 보고 양식.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 수성의 하루에서 "근일점 통과 느리게 보기"를 누르고 재생한다. 16초 동안 해가 오른쪽(서쪽)으로 가다가 멈추고, 왼쪽으로 되돌아갔다가, 다시 오른쪽으로 간다.
- [ ] T3. 창 위의 문구가 "해가 느려지고 있어요" → "해가 뒤로 가고 있어요" → "근일점 · 해가 가장 크게 보여요 (지름 1.73°)" → "해가 뒤로 가고 있어요" → "해가 다시 앞으로 가요" 순서로 바뀐다.
- [ ] T4. 끝까지 가면 해 아래의 발자취가 S자 모양이다.
- [ ] T5. 깃발 B에서는 해가 지평선에 걸친 채 조금 내려갔다가 다시 올라온 뒤 진다. 깃발 C에서는 조금 떴다가 내려갔다가 다시 뜬다.
- [ ] T6. "하루 보기로 돌아가기"를 누르면 들어오기 전의 날짜로 돌아간다.
- [ ] T7. prefers-reduced-motion을 reduce로 두면 재생 단추 대신 "8일 전, 4일 전, 근일점, 4일 뒤, 8일 뒤" 단추가 있다.

### P11 · W23 미션과 일지 카드

P06과 같은 일을 수성 수업에 하는 단계다.

```text
[P11 · W23 미션과 일지 카드] [만들기]
P00 규칙을 지킨다. 설계서 5.6절과 12.5절을 먼저 읽는다. P06에서 금성 미션에 한 것과 같은 자리에 더한다.

1) src/exploration/types.ts
- MissionId에 'mercury-day'를 더한다.

2) src/exploration/journal-texts.ts
- MISSION_COPY에 설계서 5.6절의 mercury-day 항목을 그대로 더한다.
- JOURNAL_LABELS에 12.5절의 planetDayConditions, planetDayFlag, mercuryDayPair, mercuryDayInsight, mercuryDayReviewNoon, mercuryDayReviewSunset을 그대로 더한다.

3) src/exploration/innerComparison.ts
- planetDayOf(record): record.measurement?.planetDay가 isPlanetDayMeasurement를 통과하면 그 값, 아니면 null.
- mercuryDayEvidence(a, b) → string | null: 설계서 5.6절 판정표의 1, 2, 3을 차례로 본다.
- mercuryDayBestPair(records) → 조건을 채우는 두 기록의 id. 여러 쌍이면 날짜가 가장 이른 쌍. 없으면 null.

4) src/exploration/missions.ts
- conditions에 'mercury-day': mercuryDayEvidence를 더한다. INSIGHT와 REVIEW 표에 mercury-day 항목을 더한다.

5) src/exploration/InnerJournalCards.tsx
- PlanetDayCard({ record }): 설계서 5.6절의 사양. SVG viewBox 0 0 120 120. 왼쪽 가장자리에 "해 쪽"과 화살표. 가운데에 반지름 34의 행성, 왼쪽 반이 밝다. 깃발 핀의 방향은 180° + 시간각이다(한낮이면 왼쪽, 한밤이면 오른쪽). 아래에 값 다섯 줄(날짜, 깃발, 깃발의 하늘, 공전, 자전)을 두고 맨 아래에 "교육용 궤도·자전 모형"을 적는다.

6) src/exploration/JournalPanel.tsx
- featureName(): planetDayOf가 null이 아닌 수성 기록은 "깃발 A의 하늘 · 88일째"처럼 이름 짓는다.
- RecordDetail과 MissionWork에서 PlanetDayCard를 보이고 사진 칸은 숨긴다.
- MissionWork: mercury-day의 후보는 planetDayOf의 planet이 'mercury'인 기록만이다. 날짜가 이른 쪽을 먼저 보인다. 일지가 수성 수업에서 열렸고 아직 고른 기록이 없으면 mercuryDayBestPair를 미리 골라 둔다.
- nextMissionObservation(): mercury-day에서 근거가 모자라면 "수성의 하루 기록하기" 단추를 보인다.

7) src/exploration/ExplorationScreen.tsx
- observeFromJournal: if (mission === 'mercury-day') { prepareActivity(recommendedActivity('mercury')!, {}); return; }를 venus-phases 분기 옆에 넣는다.
- PlanetDayPanel의 onJournal을 () => openJournal('mercury-day')로 바꾼다.

8) 시험
- innerComparison.test.ts에 더한다.
  · 깃발 A의 0일과 88일 → null(통과). 깃발 A의 88일과 176일 → null. 깃발 B의 44일과 132일 → null.
  · 깃발 A의 0일과 44일 → mercuryDayPair 문구. 깃발 A의 0일과 176일 → mercuryDayPair 문구.
  · 깃발 A의 0일과 깃발 B의 44일 → planetDayFlag 문구.
  · 한쪽이 금성 수업(venus-phases)의 기록이거나 hourAngleDeg를 바꾼 기록 → planetDayConditions 문구.
  · mercuryDayBestPair([A 0일, A 44일, A 88일]) → 0일과 88일의 id.
- missions.test.ts에 더한다: 정답(2)은 ok가 true이고 문구가 mercuryDayInsight로 끝난다. 오답 0 → mercuryDayReviewNoon, 오답 1 → mercuryDayReviewSunset. venus-phases의 문구는 전과 같다.

9) npm run check를 통과시킨다.
끝나는 조건: 0일과 88일로 미션이 완료된다. 0일과 44일은 mercuryDayPair 문구로 거절된다.
보고: P00 보고 양식.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 수성의 하루에서 깃발 A의 0일과 88일을 기록한 뒤 "미션에서 비교하기"를 누른다. 미션 "수성이 태양을 한 바퀴 돌면 다시 한낮일까?"가 열리고 카드 둘이 나란히 놓인다. 0일 카드의 깃발은 해 쪽(왼쪽), 88일 카드의 깃발은 반대쪽(오른쪽)을 향한다.
- [ ] T3. 셋째 보기 "한밤이었다."를 고르고 한 줄을 적어 저장하면 "근거와 결론을 저장했어요. 수성은 자전 세 번과 공전 두 번이 지나야 다시 한낮이 돼요. 그래서 하루가 176일이에요."가 보인다.
- [ ] T4. 첫째 보기를 고르면 "88일 뒤의 카드에서 깃발이 해 쪽을 향하는지 다시 보세요."가 보인다.
- [ ] T5. 0일과 44일의 기록만 고르면 "한낮과, 태양을 한 바퀴 돈 88일 뒤를 각각 기록하세요."가 보인다.
- [ ] T6. 일지의 기록 이름이 "깃발 A의 하늘 · 88일째"다.
- [ ] T7. 금성 미션(venus-phases)이 전처럼 완료된다.

### P12 · W24 2단계 검수

```text
[P12 · W24 2단계 검수] [점검]
P00 규칙을 지킨다. 기능 코드는 고치지 않는다. 검사에서 버그가 나오면 고치지 말고 멈춰서 보고한다. 설계서 11.2절의 MV-B-01~12를 먼저 읽는다.

1) scripts/planet-day-browser-qa.mjs
- scripts/venus-phases-browser-qa.mjs와 같은 구조와 환경 변수를 쓴다. 출력 기본값은 /tmp/planet-day-qa다.
- 값은 패널 뿌리의 data-* 속성(data-planet, data-day, data-flag, data-hour-angle, data-local-time, data-view, data-tau)과 화면의 글자, SVG의 좌표에서 읽는다.
- MV-B-01~12를 하나씩 구현한다. 화면 크기는 1440×900, 390×844, 320×568, 844×390이다. MV-B-02와 MV-B-07의 시간은 실제 시간으로 잰다.
- 실패해도 끝까지 돌고 항목마다 결과와 읽은 값을 report.json에 적는다. 갈무리는 장면 다섯 개, 깃발 B와 C의 0일, 근일점 통과 보기의 τ −4, 0, +8이다.

2) 회귀
- node scripts/mercury-venus-baseline-qa.mjs --compare docs/qa/mercury-venus/baseline/report.json: 네 해시가 같아야 한다.
- scripts/venus-phases-browser-qa.mjs, scripts/panel-ux-browser-qa.mjs, scripts/exploration-browser-qa.mjs를 돌려 통과를 확인한다.

3) 기록
- docs/qa/mercury-venus/stage2/report.json과 갈무리.

4) npm run check를 통과시킨다.
보고: P00 보고 양식에 더해, 실행한 명령, MV-B 항목별 결과, 네 해시의 비교 결과, 기존 스크립트 셋의 결과, 실패의 원인 추정을 적는다.
```

#### 확인 항목

- [ ] T1. `docs/qa/mercury-venus/stage2/report.json`에 MV-B-01~12가 모두 있고 통과다.
- [ ] T2. 네 장면의 해시가 기준과 같다.
- [ ] T3. 1단계 검수 스크립트와 기존 스크립트 둘이 통과했다.
- [ ] T4. 실제 폰으로 열어 본다. 88일째의 한밤이 놀랍게 느껴지는가. 계기와 그림 가운데 어디를 먼저 보게 되는가.
- [ ] T5. 모두 통과하면 커밋하고 `mercury-venus-stage2`를 `main`에 합친다.

---

## 5. 3단계 · 금성의 하루와 구름

3단계는 두 부분이다. P13~P15는 일반 비행의 3D 관측을 만들고, P16은 2단계의 하루 수업에 금성 보기와 미션을 더한다.

### P13 · W30 표면 지도 출처 확인, 세션 뼈대

화면이 바뀌지 않는 단계다. 3D 관측의 계산과 장면 물체를 만들고 시험으로 고정한다. 표면 지도를 써도 되는지도 여기서 확인한다.

```text
[P13 · W30 표면 지도 출처 확인, 세션 뼈대] [만들기]
P00 규칙을 지킨다. 설계서 6.1절, 6.2.2절, 6.2.4절, 6.2.7절, 6.2.8절, 12.3절을 먼저 읽는다. 본보기는 src/comet-observation.js와 tests/comet-observation.test.js다. 2단계의 파일(planetDay.ts, PlanetDayPanel.tsx)이 있는지 확인하고, 지금 가지에서 가지 mercury-venus-stage3을 만든다.
이번에는 src/app.js를 고치지 않는다. 패널(DOM)도 만들지 않는다.

1) 표면 지도의 출처(설계서 6.2.7절)
- public/assets/system/tex/venus.webp가 어디서 왔는지 찾는다. git log --follow로 파일이 들어온 커밋과 메시지를 보고, docs의 자료 문서(*-assets.ko.md, pluto-textures.ko.md)와 src/data.js의 금성 출처 표기를 읽는다.
- 찾은 것을 docs/mercury-venus-assets.ko.md에 적는다. 파일 이름, 크기(가로×세로, 바이트), 들어온 커밋, 확인된 출처와 이용 조건을 표로 적고, 확인하지 못한 것은 "확인하지 못함"이라고 적는다. venus_atmo.webp도 같은 표에 적는다.
- 출처를 확인하지 못해도 파일을 바꾸거나 새로 내려받지 않는다. 보고하면 내가 정한다.

2) src/venus-day-observation.js
- 모듈 맨 위에서 CSS를 불러오거나 DOM과 WebGL을 만지지 않는다. Node 시험이 이 파일을 불러온다. 장면 물체와 스프라이트 그림은 enter()에서 처음 만든다.
- VENUS_DAY: 설계서 6.2.4절의 객체 그대로.
- VENUS_DAY_TEXT: 12.3절의 표, 범례 일곱 줄, 화면 낭독 문구. Object.freeze로 얼린다.
- 순수 함수
  · venusDayAngles(day) → { surface, clouds }: surface = −2π × day ÷ 하루, clouds = surface − 2π × day ÷ 4. 하루는 '../inner-planets.js'의 solarDayDays('venus')다.
  · venusDayStatus(day) → { text, spoken, localTime, sunSide, cloudLaps }: planetDaySample('venus', day, 90)으로 구한다. text는 6.2.3절의 상태 한 줄 표를 따른다.
  · advanceVenusDay(state, dt) → { day, playing, speed, ended }: 재생 중이면 day = min(117, day + dt × VENUS_DAY.speeds[speed]). 117에 닿으면 playing은 false, ended는 true다. 멈춘 상태에서는 변하지 않는다.
  · nextVenusDayClouds(mode): 'translucent' → 'clear' → 'real' → 'translucent'.
  · fitVenusDayView({ camera, center, radius, safeRect, width, height, preservePosition, previousTarget }) → { position, target, minDistance, maxDistance, safeRect }: 6.2.2절 "카메라"의 식을 쓴다. fitCometObservationView와 같은 모양이고, 카메라 위치를 직접 바꾸지 않고 값만 돌려준다.
- createVenusDayObservation({ scene, loadTexture, reduceMotion, onExit, onResize }) → { enter({ day }), seek(day), exit(), fit(camera, options), update(view, env), getState(), dispose(), get active(), get needsAnimation() }
  · 장면 물체는 6.2.2절의 표대로 만든다. 표면 구, 구름 껍질, 깃발(핀과 머리), 구름 표식, 해 쪽 화살표다. 모두 이름이 'venus-day-observation-scene'인 Group 안에 두고, Group은 (4, 0, 0)에 놓는다. 새 조명은 만들지 않는다.
  · update에서 venusDayAngles로 표면과 구름의 rotation.y를 정한다. 깃발 머리와 구름 표식이 행성 뒤쪽에 있을 때는 6.2.2절의 규칙대로 흐리게 한다.
  · 그림은 loadTexture('venus')와 loadTexture('venus_atmo')로 청한다. 그림이 오기 전에도 장면은 보인다. 실패했을 때의 처리는 6.2.4절을 따른다.
  · 그림은 textures.js의 캐시가 주인이다. dispose에서 해제하지 않는다. 세션이 만든 도형, 재질, 스프라이트 그림만 해제한다.
  · 이번에는 패널이 없으므로 날짜는 enter({ day })와 seek(day)로만 바뀐다. needsAnimation은 이번에는 늘 false다.
  · getState()는 6.2.4절의 모양이다.

3) tests/venus-day-observation.test.js
- 설계서 6.2.8절의 여섯 묶음을 tests/comet-observation.test.js와 같은 형식으로 쓴다.
- 더할 것: venusDayStatus(day).text가 0, 29, 58, 88, 117일에서 6.2.3절의 표와 글자까지 같다. advanceVenusDay는 'day' 배속에서 30, 60, 120 Hz로 3초를 돌리면 day가 12이고, 'clouds' 배속에서는 3이다(1e-9 안). nextVenusDayClouds의 순서. VENUS_DAY와 VENUS_DAY_TEXT가 얼어 있다.

4) npm run check를 통과시킨다.
끝나는 조건: 새 시험이 통과한다. git status에 새 파일 셋(src/venus-day-observation.js, tests/venus-day-observation.test.js, docs/mercury-venus-assets.ko.md)만 있다.
보고: P00 보고 양식에 더해, 표면 지도의 출처를 확인했는지와 근거를 적는다.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고, Node 시험 수가 늘었다.
- [ ] T2. `git status`에 새 파일 셋만 있다. `src/app.js`는 바뀌지 않았다.
- [ ] T3. `docs/mercury-venus-assets.ko.md`를 연다. `venus.webp`의 출처가 확인되었으면 그대로 간다. "확인하지 못함"이면 직접 정한다. 같은 사이트의 금성 표면 지도를 새로 받아 넣거나, 표면 지도 없이 가기로 한다(설계서 6.2.7절). 표면 지도 없이 가면 P15에 "표면 지도는 쓰지 않는다. 구름만 보여 주는 경로로 고정하고 구름 단추를 숨겨라"를 덧붙인다.

### P14 · W31 `app.js` 연결

끝나면 콘솔의 `__views.venusDay(day)`로 금성 관측에 들어가고 여섯 길로 나올 수 있다. 패널과 재생은 아직 없다.

```text
[P14 · W31 app.js 연결] [만들기]
P00 규칙을 지킨다. 설계서 6.2.5절을 먼저 읽는다. src/app.js에서 cometObservation이 나오는 모든 줄과 enterCometObservation, endCometObservation, failCometObservation, updateCometObservation, fitCometObservation을 읽는다. 금성 관측은 이 다섯 함수와 같은 순서와 모양으로 잇는다.
패널, 재생, 화면의 진입 단추(data.js)는 P15의 일이다.

1) src/venus-day-observation.css (최소)
- body.venus-day-view에서 .caption, #obslog, #wind-controls를 숨기고, 폭 720px 이하에서는 #time-toolbar도 숨긴다. comet-observation.css의 같은 규칙을 따른다.
- src/native-panels.css 128행의 :is(...) 목록에 .venus-day-view를 더한다.

2) src/app.js: 설계서 6.2.5절의 표를 위에서 아래로 넣는다. 행 번호는 커밋 8c50527의 것이고, 밀렸으면 이름으로 찾는다.
- 가져오기: createVenusDayObservation과 CSS. VIEW_NAMES에 'venus-day': '금성의 하루'.
- 상태 변수 셋: venusDayObservation, venusDayReturn, venusDayHiddenObjects.
- 함수 다섯을 혜성 함수 묶음 뒤에 둔다: fitVenusDayObservation(preserve = false), enterVenusDayObservation({ day = 0 } = {}), endVenusDayObservation(restore = true), failVenusDayObservation(error), updateVenusDayObservation(view, dt = 0).
- enterVenusDayObservation은 6.2.5절의 열 걸음을 따른다. 이미 켜져 있으면 seek(day)만 한다. 8번(포커스 옮기기)은 패널이 없으므로 이번에는 건너뛴다. loadTexture는 id => get(id, 'standard')로 넘긴다.
- endVenusDayObservation은 endCometObservation과 같은 순서로 되돌린다. restore와 상관없이 화각(저장한 값, 없으면 50)과 updateProjectionMatrix, 뷰 오프셋, 컨트롤 거리, 숨긴 것의 보임 상태, body 클래스를 되돌린다. restore가 참이면 카메라 위치, 선택, 패널, 포커스까지 되돌린다.
- failVenusDayObservation은 세션을 닫고 dispose한 뒤 상태 줄에 VENUS_DAY_TEXT.textureFailed를 알린다.
- 서로 끝내기(R10): 다른 관측에 들어가는 함수들의 첫머리에서 금성 관측을 끝내고, enterVenusDayObservation의 첫머리에서 다른 관측을 끝낸다.
- 나오는 길 여섯: 6.2.5절의 "나오는 길" 표대로. 다른 천체 고르기, 전체 보기, 시점 바꾸기, 다른 관측이나 태양풍 스캔 켜기는 endVenusDayObservation(false)다.
- select(): id가 'venus'이고 preset이 'venus-day'면 enterVenusDayObservation()으로 간다. runHighlight(): cfg.id가 'venus'이고 h.id가 'venus-day'면 같다.
- 조건 목록과 갱신: 표의 327, 1133, 1633, 1726~1727, 2694, 2931, 2981, 3012, 3027, 3109, 3244, 3416행 항목.
- 검사용: __views.venusDay = (day = 0) => enterVenusDayObservation({ day }). __views.top에서 세션을 끈다. __dbgState()에 venusDay: venusDayObservation?.getState() ?? { active: false }.

3) 회귀
- npm run build 뒤 node scripts/mercury-venus-baseline-qa.mjs --compare docs/qa/mercury-venus/baseline/report.json을 돌린다. 네 해시가 같아야 한다(R4). 세션을 한 번도 켜지 않은 장면이 달라지면 안 된다.

4) npm run check를 통과시킨다.
끝나는 조건: 나오는 길 여섯 가지를 하나씩 해 보았을 때 숨긴 천체, 화각, body 클래스가 모두 원래대로 돌아온다.
보고: P00 보고 양식에 더해, 고친 자리를 함수 이름으로 모두 적고 네 해시의 비교 결과를 적는다.
```

#### 확인 항목

`npm run dev`로 연 데스크톱 브라우저의 개발자 도구 콘솔에서 본다. 들어가기 전에 `__dbgState().viewFov` 값을 한 번 적어 둔다(보통 50).

- [ ] T1. 보고의 `npm run check`가 통과이고, 네 장면의 해시가 기준과 같다.
- [ ] T2. `__views.venusDay()`를 실행하면 금성 하나만 남는다. 깃발, 구름, 해 쪽 화살표가 보이고 콘솔 오류가 없다.
- [ ] T3. `__dbgState().venusDay`의 `active`가 `true`, `day`가 0이고, `__dbgState().viewFov`가 24다.
- [ ] T4. `__views.venusDay(29)`를 실행하면 깃발이 해 쪽(왼쪽 가장자리)으로 옮겨 가 있다. `__dbgState().venusDay.localTime`이 `'noon'`이다.
- [ ] T5. Esc를 누르면 들어오기 전 화면으로 돌아오고 `__dbgState().viewFov`가 적어 둔 값이다.
- [ ] T6. 다시 들어간 뒤 지구 고르기, 전체 보기, 시점 바꾸기(1~4), 태양풍 스캔을 하나씩 해 본다. 매번 관측이 닫히고 궤도선, 다른 행성, 혜성이 다시 보인다.
- [ ] T7. `__views.cometTails()`로 혜성 관측을 켠 채 `__views.venusDay()`를 실행하면 혜성 관측이 먼저 닫힌다. 반대 순서도 같다.
- [ ] T8. 관측 안에서 끌어서 돌리고 휠로 확대할 수 있다. 메뉴의 시점 초기화를 누르면 처음 구도로 돌아온다.

### P15 · W32 패널, 배치, 속도

학생이 쓰는 3D 관측을 완성하는 단계다. 끝나면 설계서 6.2.1절의 일곱 걸음이 폰 크기에서 된다.

```text
[P15 · W32 패널, 배치, 속도] [만들기]
P00 규칙을 지킨다. 설계서 6.2.1절, 6.2.3절, 6.2.6절, 12.3절을 먼저 읽는다. src/comet-observation.js에서 패널을 만들고 layout()으로 놓는 부분, src/comet-observation.css를 읽는다.

1) src/venus-day-observation.js
- 패널: 6.2.3절의 HTML 그대로 만든다(#venus-day-observation과 그 안의 id들, data-venus-day-step 다섯 개). #ui 아래에 붙인다. 글자는 모두 VENUS_DAY_TEXT에서 가져온다.
- 장면 단추: 누르면 그 날짜로 옮기고 멈춘다. 상태 한 줄을 알림 영역(.venus-day-announcement)에 낸다.
- 재생(#venus-day-play): update(view, { dt })에서 advanceVenusDay를 부른다. aria-pressed를 맞춘다. 117일에 멈추고 끝 알림을 낸다. 멈춘 뒤 누르면 0일부터 다시 간다.
- 손잡이(#venus-day-time): 0~117, 한 칸 0.25. 움직이면 멈춘다.
- 구름 보기(#venus-day-speed): speed를 'day'와 'clouds' 사이에서 바꾼다. aria-pressed와 알림. 계기 줄 끝(#venus-day-count-speed)에 지금 배속을 적는다.
- 구름 단추(#venus-day-clouds): nextVenusDayClouds의 순서로 바꾼다. 불투명도는 VENUS_DAY.cloudOpacity, 글자와 알림은 VENUS_DAY_TEXT의 것이다.
- 지평선 띠(svg.venus-day-strip): 6.2.3절의 좌표. 지평선은 y = 58. 이름이 밤이나 한밤이 아니면 해를 (150 + 120·sin H, 58 − 44·cos H)에 그리고 지평선 아래는 땅으로 가린다. 밤과 한밤에는 (150 + 120·sin H, 58 − 8·cos H)에 흐린 점을 그린다. 왼쪽 끝이 "동", 오른쪽 끝이 "서"다.
- 계기: #venus-day-count-day는 "날짜 42일", #venus-day-count-clouds는 "구름 10.5바퀴"처럼 적는다.
- 상태 한 줄(#venus-day-status): venusDayStatus(day).text.
- 범례(details): 12.3절의 일곱 줄.
- needsAnimation은 재생 중일 때 참이다.
- 동작 줄이기: reduceMotion이면 재생 단추를 숨긴다. 재생 중에 설정이 켜지면 멈춘다.
- layout(width, height): comet-observation.js의 layout과 같은 방식으로 다른 패널을 피해 놓고 안전 영역을 돌려준다. 폭 720 이하에서 패널 높이는 화면 높이의 42%를 넘지 않는다. 넘으면 범례, 모형 안내, 지평선 띠 순서로 접는다.
- enter()의 끝에서 포커스를 #venus-day-play로 옮기고 enter 알림을 낸다.
- 그림 실패(6.2.4절): 표면 지도를 불러오지 못하면 상태 줄에 textureSurfaceFailed를 띄우고 구름을 불투명하게 고정한다. 구름 그림까지 실패하면 세션을 닫고 textureFailed를 띄운다.

2) src/venus-day-observation.css
- comet-observation.css를 본으로 패널, 단추(최소 44×44), 좁은 화면 규칙을 채운다. #panel.open이나 #kbd-help.show일 때는 패널을 숨긴다.

3) src/data.js (설계서 6.2.6절)
- 금성의 highlights 끝에 { id: 'venus-day', title: '금성의 하루', desc: '거꾸로 도는 금성에서 해가 뜨고 지는 모습과 빠르게 도는 구름을 봅니다.', camDir: 'lit' }를 더한다. 첫 하이라이트는 그대로 둔다.
- 금성의 facts에 '하루(해가 같은 자리로 돌아오기까지): 약 117 지구일'을 더한다.

4) src/app.js
- enterVenusDayObservation의 8번(포커스를 #venus-day-play로)을 넣는다. 관측 종료나 Esc로 나오면 포커스가 들어올 때 누른 하이라이트 단추로 돌아가야 한다.

5) 시험(tests/venus-day-observation.test.js에 더한다)
- VENUS_DAY_TEXT의 범례가 일곱 줄이고 12.3절과 글자까지 같다. 구름 단추의 글자 셋, 알림 문구가 12.3절과 같다.
- 6.2.2절의 화면 속도 표: venusDayAngles로 구한 값이 'day' 배속(4일)에서 표면은 1초에 12.3°, 구름은 1초에 372°다. 'clouds' 배속(1일)에서는 표면 3.1°, 구름 93°다(반올림한 값).

6) 회귀: node scripts/mercury-venus-baseline-qa.mjs --compare docs/qa/mercury-venus/baseline/report.json. 네 해시가 같아야 한다.

7) npm run check를 통과시킨다.
끝나는 조건: 설계서 6.2.1절의 일곱 걸음이 390×844에서 끝까지 된다. 구름 껍질의 화면 지름이 390×844에서 180 이상, 320×568에서 130 이상이다.
보고: P00 보고 양식.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고, 네 장면의 해시가 기준과 같다.
- [ ] T2. 금성을 고르고 "여기서 해볼 관측"을 열면 "금성의 하루"가 있다. 누르면 금성만 남고 상태가 "0일째 · 해돋이 · 해가 서쪽 지평선에 있습니다"다.
- [ ] T3. "하루 재생"을 누르면 약 29초 뒤 117일째에 멈춘다. 그동안 깃발이 밤에서 낮으로 넘어가고, 지평선 띠의 해가 오른쪽(서)에서 떠서 왼쪽(동)으로 진다. 구름은 1초에 한 바퀴쯤 돈다.
- [ ] T4. "구름 보기"를 누르면 느려져서 구름이 약 4초에 한 바퀴 돈다. 계기 줄 끝이 "1초 = 1일"이다.
- [ ] T5. 장면 단추를 누르면 상태가 바뀐다. 한낮은 "29일째 · 한낮 · 해가 가장 높이 떠 있습니다", 해넘이는 "58일째 · 해넘이 · 해가 동쪽 지평선에 있습니다", 한밤은 "88일째 · 한밤 · 해는 땅 아래에 있습니다"다.
- [ ] T6. 구름 단추를 누를 때마다 "구름: 걷기"(표면 지도가 보인다), "구름: 실제처럼"(표면이 보이지 않는다), "구름: 반투명" 순서로 바뀐다. P13에서 표면 지도를 쓰지 않기로 했으면 이 단추는 없다.
- [ ] T7. 관측 종료나 Esc를 누르면 들어오기 전 화면으로 돌아오고 "금성의 하루" 단추에 포커스가 있다.
- [ ] T8. 390×844에서 패널이 화면의 절반을 넘지 않고 금성이 가려지지 않는다. 가로 스크롤이 없다.
- [ ] T9. prefers-reduced-motion을 reduce로 두면 재생 단추가 없고 장면 단추와 손잡이만 있다.
- [ ] T10. 범례를 펴면 일곱 줄이 있다.

### P16 · W33 탐사 수업의 금성 보기와 미션

2단계에서 만든 하루 수업에 금성을 더하는 단계다. 새 화면은 만들지 않는다.

```text
[P16 · W33 탐사 수업의 금성 보기와 미션] [만들기]
P00 규칙을 지킨다. 설계서 6.3절, 12.2절(금성 칸), 12.5절을 먼저 읽는다.

1) src/exploration/planetDay.ts
- PLANET_DAY_CONFIG에 설계서 6.3절의 venus 항목을 더한다. 장면 날짜 [0, 29, 58, 88, 117], 깃발 { A: 90 }, 재생 1초 = 4일.
- 좌표 함수는 P08의 식 그대로 금성에서도 맞아야 한다(dayModelE가 0이므로 태양 (150, 150), k = 154.8).
- planetDayGuideKey: 금성의 줄(guideSunrise, guideFindVenus, guideSecondVenus, guideSecondBack). 짝이 될 날은 0일과 117일이다.
- planetDayPairReady('venus', ...): 해돋이 기록 둘이 있고, 둘 다 sunSide가 'west'이며, 날짜 차이가 116.752일에서 3일 안일 때 참이다.
- measurePlanetDay: 금성이면 title '금성의 하루', 세부 항목은 12.2절 "기록에 들어가는 글자" 표의 금성 칸.

2) src/exploration/PlanetDayPanel.tsx와 innerOrbitSvg.tsx: planet이 'venus'일 때의 차이(설계서 6.3절의 표)
- 궤도 그림: 태양 (150, 150), 반지름 112의 원. 글자는 "해"만. 행성의 밝은 쪽 #e0cda3, 어두운 쪽 #2f2a22. 표면의 점과 깃발이 시계 방향으로 돈다.
- 계기 줄과 117일째의 요약 줄은 PLANET_DAY_TEXT의 금성 칸.
- 계기 아래에 venusClouds("구름은 그동안 14.5바퀴를 돌았어요")와 venusCloudsLink를 적는다. 구름은 그리지 않는다.
- 하늘 띠 아래에 venusHaze를 적는다.
- 깃발 고르기와 근일점 통과 보기는 없다.
- "과학 설명 보기"는 12.2절 "과학 설명 보기 (금성)"의 세 줄이다.

3) 등록
- catalog.ts: SOURCES에 12.6절의 venus-superrotation 줄을 그대로 더한다. journal.ts: sourceCatalogVersion의 끝 번호를 v6으로 올린다.
- activity-routing.ts: export const VENUS_DAY_ACTIVITY = { id: 'venus-day', bodyId: 'venus', label: '금성의 하루 보기', instrument: 'optical', featureId: 'day', lesson: 'planetDay' }. 금성의 추천 활동은 그대로 둔다.
- InstrumentPanel.tsx: planet-day-enter 단추를 금성의 광학 카메라에서도 보인다. 금성의 광학 카메라에는 수업 단추가 둘이 된다.
- ExplorationScreen.tsx: beginPlanetDay가 수성과 금성을 모두 받는다. 패널에 dayEntry의 행성을 planet으로 넘긴다. onJournal은 행성에 따라 'mercury-day'나 'venus-day'를 연다. observeFromJournal에 if (mission === 'venus-day') { prepareActivity(VENUS_DAY_ACTIVITY, {}); return; }를 넣는다.

4) 미션
- types.ts: MissionId에 'venus-day'.
- journal-texts.ts: MISSION_COPY에 설계서 6.3절의 venus-day 항목. JOURNAL_LABELS에 12.5절의 venusDayPair, venusDayInsight, venusDayReviewEast, venusDayReview243.
- innerComparison.ts: venusDayEvidence(a, b)(6.3절 판정표), venusDayBestPair(records).
- missions.ts: conditions에 'venus-day', INSIGHT와 REVIEW에 venus-day 항목.
- JournalPanel.tsx: 후보를 행성으로 나눈다. mercury-day는 수성 기록만, venus-day는 금성의 하루 기록만 보인다. 금성 기록의 이름은 "깃발의 하늘 · 117일째"다. venus-day에서 근거가 모자라면 "금성의 해돋이 기록하기" 단추를 보인다.

5) 시험
- planetDay.test.ts에 더한다.
  · 금성 장면 이름 [해돋이, 한낮, 해넘이, 한밤, 해돋이](0, 29, 58, 88, 117일). sunSide는 0일 'west', 58일 'east'.
  · planetDayStatus(금성): 0일 '0일째 · 해돋이 · 해가 서쪽 지평선에 있어요', 10일 '10일째 · 낮 · 해가 서쪽 하늘에서 올라가요', 29일 '29일째 · 한낮 · 해가 머리 위에 있어요', 45일 '45일째 · 낮 · 해가 동쪽 하늘로 내려가요', 58일 '58일째 · 해넘이 · 해가 동쪽 지평선에 있어요', 88일 '88일째 · 한밤 · 해는 땅 아래에 있어요'.
  · orbitPoint('venus', day): 0일 ≈ (262.0, 150.0), 58일 ≈ (144.3, 38.1), 117일 ≈ (38.9, 164.5). 허용 오차 0.1.
  · flagAngleDeg('venus', day, 'A'): 0일 = 270, 29일 ≈ 227.0, 58일 ≈ 184.1. 허용 오차 0.1. 날짜가 갈수록 줄어든다(시계 방향).
  · skyStripSun(금성 0일) ≈ (270.0, 92.0), r ≈ 3.87, night false.
  · 계기 줄: 58일 '날짜 58일 · 자전 0.24바퀴(거꾸로) · 공전 0.26바퀴'. 구름: 58일 '구름은 그동안 14.5바퀴를 돌았어요'.
  · planetDayGuideKey(금성): (0일, 기록 없음) guideSunrise. (29일, 없음) guideFindVenus. (50일, [0일]) guideSecondVenus, targetDay 117. (50일, [117일]) guideSecondBack, targetDay 0. (아무 날, [0일, 117일]) guideCompare.
  · build('venus', 117, 'A')는 is를 통과하고 localTime 'sunrise', sunSide 'west'다. ('venus', 118, 'A')와 ('venus', 0, 'B')는 null이다.
  · measure(build('venus', 117, 'A')): title '금성의 하루'. details에 '처음 해돋이 뒤 117일', '적도의 깃발', '해돋이 · 해가 서쪽 지평선', '0.52바퀴', '0.48바퀴(거꾸로)'가 있다.
- innerComparison.test.ts에 더한다: 금성 0일과 117일 → null. 0일과 58일 → venusDayPair. 0일 기록 둘 → venusDayPair. 한쪽이 수성 기록 → planetDayConditions. mercuryDayEvidence에 금성 기록을 넣으면 planetDayConditions.
- missions.test.ts에 더한다: 정답(0)은 문구가 venusDayInsight로 끝난다. 오답 1 → venusDayReviewEast, 오답 2 → venusDayReview243.

6) npm run check를 통과시킨다.
끝나는 조건: 금성의 광학 카메라에 수업 단추 둘이 보인다. 0일과 117일로 venus-day가 완료되고, 0일과 58일은 거절된다.
보고: P00 보고 양식.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 탐사 비행에서 금성의 광학 카메라를 고르면 수업 단추가 둘("지구에서 금성 보기", "금성의 하루 보기")이다.
- [ ] T3. "금성의 하루 보기"로 들어가면 0일째이고 상태가 "0일째 · 해돋이 · 해가 서쪽 지평선에 있어요"다. 깃발 고르기와 근일점 통과 단추는 없다.
- [ ] T4. 재생하면 29일(한낮), 58일(해넘이, 동쪽), 88일(한밤), 117일(해돋이)에서 멈춘다. 깃발과 표면의 점이 시계 방향으로 돈다. 117일째에 "거꾸로 자전 0.48바퀴 + 공전 0.52바퀴 = 하루 1번"이 보인다.
- [ ] T5. 58일째에 "구름은 그동안 14.5바퀴를 돌았어요"가 보인다.
- [ ] T6. 0일과 117일을 기록하고 "미션에서 비교하기"를 누른다. 미션 "금성에서 해는 어디서 뜨고, 언제 다시 뜰까?"에서 첫째 보기를 고르고 저장하면 "근거와 결론을 저장했어요. 금성은 거꾸로 자전해서 해가 서쪽에서 떠요. 공전과 자전이 더해져 하루는 약 117일이에요."가 보인다.
- [ ] T7. 0일과 58일만 고르면 "해돋이 순간과 다음 해돋이 순간을 각각 기록하세요."가 보인다.
- [ ] T8. 수성의 하루와 수성 미션이 전처럼 된다.

### P17 · W34 3단계 검수

```text
[P17 · W34 3단계 검수] [점검]
P00 규칙을 지킨다. 기능 코드는 고치지 않는다. 검사에서 버그가 나오면 고치지 말고 멈춰서 보고한다. 설계서 11.2절의 MV-C-01~16을 먼저 읽는다.

1) scripts/venus-day-observation-qa.mjs
- scripts/comet-observation-qa.mjs의 구조를 따른다. 환경 변수는 QA_URL(기본 http://127.0.0.1:4196), QA_OUTPUT_DIR(기본 /tmp/venus-day-qa), QA_SECTIONS, PLAYWRIGHT_MODULE, CHROMIUM_EXECUTABLE이다. 실행 예를 파일 맨 위 주석에 적는다.
- 상태는 window.__dbgState().venusDay와 __dbgState().viewFov로 읽는다. 들어가는 길은 학생의 길(하이라이트 단추)과 __views.venusDay(day)를 둘 다 쓴다.
- 시간은 혜성 검사처럼 기존 애니메이션 루프에 통제된 시계를 넣어 진행한다. 해시는 렌더러의 gl.readPixels로 읽은 RGBA의 SHA-256이다.
- MV-C-01~15를 하나씩 구현한다. 화면 크기는 1440×900, 390×844, 320×568, 844×390이다.
- MV-C-12는 docs/qa/mercury-venus/baseline/report.json의 네 해시와 견준다. MV-C-13은 같은 파일의 venusFrameP95Ms와 견준다(1.2배 이하).
- 더할 검사: 열고 닫기를 20번 한 뒤 renderer.info.memory의 geometries와 textures 수가 처음 한 번 열고 닫은 뒤의 값과 같다.
- 실패해도 끝까지 돌고 항목마다 결과와 읽은 값을 report.json에 적는다. 갈무리는 장면 다섯 개와 화면 크기마다 0일 한 장이다.

2) scripts/planet-day-browser-qa.mjs
- 금성 항목을 더해 MV-C-16을 본다. 수성의 MV-B 항목도 다시 돌린다.

3) 회귀
- scripts/venus-phases-browser-qa.mjs, scripts/panel-ux-browser-qa.mjs, scripts/exploration-browser-qa.mjs, scripts/comet-observation-qa.mjs를 돌려 통과를 확인한다.

4) 기록
- docs/qa/mercury-venus/stage3/report.json과 갈무리.

5) npm run check를 통과시킨다.
보고: P00 보고 양식에 더해, 실행한 명령, MV-C 항목별 결과, p95의 두 값과 비율, 메모리 수, 기존 스크립트의 결과, 실패의 원인 추정을 적는다.
```

#### 확인 항목

- [ ] T1. `docs/qa/mercury-venus/stage3/report.json`에 MV-C-01~16이 모두 있고 통과다.
- [ ] T2. MV-C-09(나오는 길 여섯)와 MV-C-12(네 장면의 해시)가 통과다.
- [ ] T3. MV-C-13의 비율이 1.2 이하다. 넘으면 9장의 "관측이 느리다"로 간다.
- [ ] T4. 실제 폰으로 열어 본다. "하루 재생" 속도에서 구름이 도는 모습이 눈에 편한가. 불편하면 9장의 "구름이 너무 빨리 돈다"를 쓴다.
- [ ] T5. 모두 통과하면 커밋하고 `mercury-venus-stage3`을 `main`에 합친다.

---

## 6. 4단계 · 수성보다 뜨거운 금성

새 화면이 없는 단계다. 금성에 열화상 센서를 붙이고, 미션 하나와 일지의 온도 비교 카드를 더한다. 0단계만 끝나 있으면 1~3단계보다 먼저 해도 된다.

### P18 · W40 금성 열 신호

```text
[P18 · W40 금성 열 신호] [만들기]
P00 규칙을 지킨다. 설계서 7.1절, 7.2절, 12.4절, 12.6절을 먼저 읽는다. src/inner-planets.js가 있는지 확인하고, 지금 가지에서 가지 mercury-venus-stage4를 만든다.

1) src/exploration/catalog.ts
- 금성의 instruments를 ['optical','radar','thermal']로 한다.
- 금성의 features 끝에 f('night','태양 반대 면',[-1,0,0],['night'],['venus-facts','venus-nightside-glow','nssdc-venus'])를 더한다.
- 금성에 id가 'day'인 지점이 아직 없으면(1단계를 하지 않았으면) 설계서 4.7절의 'day' 지점과 자료 카드 venus-facts, nssdc-venus도 함께 더한다.
- SOURCES에 12.6절의 venus-nightside-glow, nssdc-earth 두 줄을 그대로 더한다.

2) src/exploration/journal.ts
- sourceCatalogVersion의 끝 번호를 하나 올린다(1~3단계를 모두 했으면 v7).

3) src/exploration/instruments.ts
- thermalSignal(): 해를 향한 정도가 유한한지 확인하는 줄 다음에 if (bodyId === 'venus') return .95;를 넣는다. 주석으로 "구름 아래 표면의 모형값. 낮과 밤이 같다."를 적는다.
- thermal(): 금성일 때 summary를 12.4절의 "금성 열 측정의 summary" 문구로 바꾸고, details에 두 줄(대상 · 구름 아래 표면(모형), 궤도에서 본 열복사 · 구름 꼭대기 · 약 −47 °C)을 더한다. 범례(range), 단위, scenario('thermal-relative-v1')는 그대로 둔다. 미션 판정이 이 셋이 같은지 보기 때문이다.
- 수성, 달, 이오, 엔셀라두스의 값과 규칙은 바꾸지 않는다.

4) src/exploration/layers.ts
- 3D 탐사 비행의 열 껍질 값(318~320행 근처의 base와 peak): 금성은 둘 다 .95로 한다.

5) src/exploration/panel-text.ts와 InstrumentPanel.tsx
- thermalVenusNote를 12.4절의 문구로 더한다. 열화상 범례 아래에, body.id === 'venus'일 때 보인다.

6) src/exploration/instruments.test.ts에 더한다
- 금성의 thermalSignal이 낮(해 정면)과 밤(해 반대) 모두 0.95다. 수성의 해 정면 값(0.92)보다 크다.
- 해를 향한 정도가 NaN이면 금성도 null이다.
- 금성 측정의 range, unit, scenario가 수성 측정과 같다.
- 금성 측정의 summary가 12.4절의 문구이고, details에 '구름 아래 표면(모형)'과 '구름 꼭대기 · 약 −47 °C'가 있다.
- supportsSite('thermal', 'venus', 지점)이 'day'와 'night' 지점에서 참이다.
- 수성의 낮 0.92와 밤 0.10이 전과 같다.

7) npm run check를 통과시킨다.
끝나는 조건: 금성에서 열화상 카메라를 고를 수 있고, 낮과 밤 모두 0.95가 측정된다.
보고: P00 보고 양식.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 탐사 비행에서 금성을 고르면 장비에 열화상 카메라가 있다.
- [ ] T3. "태양을 향한 면"을 조준해 측정하면 0.95가 나온다. "태양 반대 면"도 0.95다.
- [ ] T4. 측정 설명에 "구름 아래 표면의 상대 열 신호 모형입니다. 궤도에서 실제로 재는 열은 구름 꼭대기에서 나옵니다."가 보이고, 범례 아래에 "약 −47 °C"가 든 안내가 보인다.
- [ ] T5. 3D 화면에서 금성 전체가 한 가지 밝은 색으로 덮인다.
- [ ] T6. 수성은 전처럼 낮 0.92, 밤 0.10이다. 금성의 레이더 단면도 전처럼 된다.

### P19 · W41 미션과 온도 비교 카드

```text
[P19 · W41 미션과 온도 비교 카드] [만들기]
P00 규칙을 지킨다. 설계서 7.3절, 7.4절, 12.4절, 12.5절을 먼저 읽는다. 본보기는 missions.ts의 thermalEvidence(이오 미션)다.

1) src/exploration/types.ts
- MissionId에 'venus-heat'를 더한다.

2) src/exploration/journal-texts.ts
- MISSION_COPY에 설계서 7.3절의 venus-heat 항목을 그대로 더한다.
- JOURNAL_LABELS에 12.5절의 heatPair, heatSignal, venusHeatInsight, venusHeatReviewDistance, venusHeatReviewAbsorb를 그대로 더한다.

3) src/exploration/innerComparison.ts(없으면 새로 만든다)
- venusHeatEvidence(a, b) → string | null: 설계서 7.3절 판정표의 1, 2, 3을 차례로 본다. 2번이 통과하지 못하면 기존 문구 ioRange를 돌려준다.
- heatCardRows(step) → 수성, 금성, 지구 세 줄. 줄마다 { planetId, name, kelvin, celsius, barLength }다. step은 1, 2, 3이다. 값은 '../inner-planets.js'의 heatSteps로 구한다. 1은 distanceOnlyK, 2는 blackBodyK, 3은 meanK다. kelvin과 celsius는 정수로 반올림한다(섭씨 = 켈빈 − 273.15). barLength는 켈빈 ÷ 800이다. step 3의 수성 줄에는 range { nightK, dayK, nightC, dayC }를 더한다.

4) src/exploration/missions.ts
- conditions에 'venus-heat': venusHeatEvidence를 더한다. INSIGHT와 REVIEW 표에 venus-heat 항목을 더한다(표가 아직 없으면 12.5절대로 만든다).

5) src/exploration/InnerJournalCards.tsx(없으면 새로 만든다)
- InnerHeatCard(): 설계서 7.4절의 사양.
  · 단계 단추는 라디오 묶음 셋이다. data-testid는 inner-heat-step-1, -2, -3. 글자는 "① 거리만", "② 햇빛 반사까지", "③ 실제 온도". 처음에는 ①이 켜져 있다. 방향키로 바꿀 수 있다.
  · 막대 셋(수성, 금성, 지구). 길이는 barLength, 글자는 섭씨를 크게 켈빈을 작게 적는다. 막대마다 role="img"와 aria-label("금성, 햇빛 반사까지 넣은 온도, 영하 47도"의 틀)을 준다.
  · ③에서는 수성 막대 아래에 밤부터 낮까지의 범위선과 "밤 −180 °C", "낮 430 °C"를 덧그린다.
  · 카드 아래 문구는 단계에 따라 caption1, caption2, caption3이다. 맨 아래에 footer와 자료 카드 nssdc-mercury, nssdc-venus, nssdc-earth의 링크를 둔다.

6) src/exploration/JournalPanel.tsx
- MissionWork: venus-heat의 후보는 수성과 금성의 열화상 기록만이다. 두 기록이 근거로 인정되면 비교 칸 아래에 InnerHeatCard를 보인다.
- nextMissionObservation(): 수성의 낮 기록이 없으면 { siteId: 'day', label: '수성의 낮 쪽 측정하기' }, 있으면 { siteId: 'night', label: '같은 범례로 금성의 밤 쪽 측정', reference: 수성 기록 }이다.

7) src/exploration/ExplorationScreen.tsx
- observeFromJournal의 일반 분기(천체와 장비를 정하는 곳): venus-heat이면 천체는 siteId가 'night'일 때 금성, 아니면 수성이고 장비는 열화상이다.

8) 시험
- innerComparison.test.ts에 더한다.
  · 수성 낮 + 금성 밤 → null(통과).
  · 수성 낮 + 금성 낮 → heatPair. 수성 밤 + 금성 밤 → heatPair. 수성 낮 + 수성 밤 → heatPair.
  · 한쪽의 range를 [0, 2]로 바꾸면 ioRange 문구.
  · 한쪽의 quality가 'missing'이거나 값이 null이면 heatSignal.
  · heatCardRows(1): 수성 447 K·174 °C, 금성 327 K·54 °C, 지구 278 K·5 °C. heatCardRows(2): 440 K·166 °C, 227 K·−47 °C, 254 K·−19 °C. heatCardRows(3): 440 K·167 °C, 737 K·464 °C, 288 K·15 °C. 수성의 range는 밤 93 K·−180 °C, 낮 703 K·430 °C.
  · 금성의 barLength는 2단계에서 셋 중 가장 작고 3단계에서 가장 크다.
- missions.test.ts에 더한다: 정답(1)은 문구가 venusHeatInsight로 끝난다. 오답 0 → venusHeatReviewDistance, 오답 2 → venusHeatReviewAbsorb. 이오 미션의 판정과 문구는 전과 같다.

9) npm run check를 통과시킨다.
끝나는 조건: 수성 낮과 금성 밤의 기록으로 미션이 완료된다. 다른 조합은 거절된다. 카드의 숫자가 설계서 7.4절의 표와 같다.
보고: P00 보고 양식.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 수성의 "태양을 향한 면"(0.92)과 금성의 "태양 반대 면"(0.95)을 열화상으로 측정해 저장한다. 일지의 미션 "금성의 밤은 왜 수성의 한낮보다 뜨거울까?"에서 두 기록을 고르면 "두 기록을 근거로 사용할 수 있어요."와 온도 비교 카드가 나타난다.
- [ ] T3. 카드의 ①에서는 수성 막대(174 °C)가 가장 길다. ②를 누르면 금성 막대(−47 °C)가 셋 중 가장 짧다. ③을 누르면 금성 막대(464 °C)가 가장 길고, 수성 아래에 "밤 −180 °C"부터 "낮 430 °C"까지의 선이 보인다.
- [ ] T4. ③의 문구가 "실제 금성 표면은 464 °C예요. ②와의 차이 510 °C가 두꺼운 이산화탄소 대기의 온실 효과예요. 지구의 온실 효과는 34 °C예요."다.
- [ ] T5. 둘째 보기를 고르고 저장하면 "근거와 결론을 저장했어요. 두꺼운 이산화탄소 대기가 열을 가두고, 빠르게 도는 대기가 그 열을 밤 쪽으로 날라요."가 보인다.
- [ ] T6. 수성 낮과 금성 낮의 기록을 고르면 "수성의 낮 쪽과 금성의 밤 쪽을 각각 열화상으로 측정하세요."가 보인다.
- [ ] T7. 기록이 없는 시크릿 창에서 이 미션을 열면 "수성의 낮 쪽 측정하기" 단추가 있고, 누르면 수성과 열화상 카메라로 간다.
- [ ] T8. 이오의 열 미션이 전처럼 된다.

### P20 · W42 4단계 검수

```text
[P20 · W42 4단계 검수] [점검]
P00 규칙을 지킨다. 기능 코드는 고치지 않는다. 검사에서 버그가 나오면 고치지 말고 멈춰서 보고한다. 설계서 11.2절의 MV-D-01~08을 먼저 읽는다.

1) scripts/venus-heat-browser-qa.mjs
- scripts/exploration-browser-qa.mjs에서 천체와 장비를 고르고 측정·저장하는 부분, scripts/venus-phases-browser-qa.mjs의 틀과 환경 변수를 따른다. 출력 기본값은 /tmp/venus-heat-qa다.
- MV-D-01~08을 하나씩 구현한다. MV-D-04는 3D 화면에서 금성의 낮 쪽과 밤 쪽 한 점씩의 색을 읽어 채널마다 2 이하로 다른지 본다.
- 실패해도 끝까지 돌고 항목마다 결과와 읽은 값을 report.json에 적는다. 갈무리는 금성 열화상 화면과 온도 비교 카드의 세 단계다.

2) 회귀
- node scripts/mercury-venus-baseline-qa.mjs --compare docs/qa/mercury-venus/baseline/report.json: 네 해시가 같아야 한다.
- scripts/exploration-browser-qa.mjs와 scripts/panel-ux-browser-qa.mjs, 그리고 이미 만든 단계의 검수 스크립트(venus-phases, planet-day, venus-day-observation)를 돌려 통과를 확인한다.

3) 기록
- docs/qa/mercury-venus/stage4/report.json과 갈무리.

4) npm run check를 통과시킨다.
보고: P00 보고 양식에 더해, 실행한 명령, MV-D 항목별 결과, 네 해시의 비교 결과, 다른 스크립트의 결과, 실패의 원인 추정을 적는다.
```

#### 확인 항목

- [ ] T1. `docs/qa/mercury-venus/stage4/report.json`에 MV-D-01~08이 모두 있고 통과다.
- [ ] T2. 네 장면의 해시가 기준과 같고, 다른 검수 스크립트가 통과했다.
- [ ] T3. 실제 폰으로 온도 비교 카드를 본다. ②에서 ③으로 넘어갈 때 금성 막대의 변화가 눈에 띄는가.
- [ ] T4. 모두 통과하면 커밋하고 `mercury-venus-stage4`를 `main`에 합친다.

---

## 7. 5단계(선택)와 마무리

### P21 · W50 (선택) 자전 값

일반 비행 장면에서 금성이 다른 행성과 같은 방향으로 도는 것을 고치는 단계다. 이 단계만 회귀 검사의 기준을 바꾼다. 하지 않기로 했으면 P22로 간다.

```text
[P21 · W50 (선택) 자전 값] [만들기]
P00 규칙을 지킨다. 설계서 8장을 먼저 읽는다. 지금 가지에서 가지 mercury-venus-stage5를 만든다. 이 프롬프트만 R4의 기준을 바꿀 수 있다.

1) 고치기 전
- npm run build 뒤 node scripts/mercury-venus-baseline-qa.mjs --compare docs/qa/mercury-venus/baseline/report.json을 돌려 네 해시가 기준과 같은지 확인한다. 다르면 멈추고 보고한다.

2) src/data.js
- SPIN_T(272행 근처)에서 mercury를 50 / 3으로, venus를 -6.5로 고친다. 다른 값은 건드리지 않는다.
- src/exploration/flightAdapter.ts는 건드리지 않는다.

3) tests/inner-spin.test.js (설계서 8.3절의 네 항목)
- 수성: (|SPIN_T| × 3) ÷ (ORBIT_T × 2.5)가 2와 1e-9 안에서 같다.
- 금성: 같은 비가 solarDayDays('venus') ÷ 224.701과 0.005 안에서 같다.
- 금성: 1 ÷ (2.5 × ORBIT_T.venus) + 1 ÷ (3 × SPIN_T.venus)가 음수다.
- 수성: 1 ÷ (2.5 × ORBIT_T.mercury) + 1 ÷ (3 × SPIN_T.mercury)에 25를 곱하면 1.5다(1e-9 안).

4) 고친 뒤(설계서 8.4절)
- 네 장면의 해시를 다시 구한다. 장면마다 이전 해시, 새 해시, 바뀌었는지를 표로 만든다.
- 해시가 바뀐 장면마다 갈무리를 찍어 수성이나 금성이 실제로 보이는지 확인한다. 보이지 않는데 바뀌었으면 멈추고 원인을 찾는다.
- 결과를 docs/qa/mercury-venus/stage5/report.json에 적는다. 새 기준은 docs/qa/mercury-venus/stage5/baseline.json으로 따로 둔다. 원래의 baseline/report.json은 고치지 않는다.

5) npm run check를 통과시킨다.
보고: P00 보고 양식에 더해, 장면별 이전·새 해시의 표와 바뀐 까닭을 적는다.
```

#### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 새 시험 네 개가 통과다.
- [ ] T2. `git diff src/data.js`에 `SPIN_T`의 두 값만 바뀌어 있다.
- [ ] T3. 보고의 표에서 해시가 바뀐 장면에는 수성이나 금성이 보인다. 달, 토성, 태양 세부처럼 두 행성이 보이지 않는 장면이 바뀌었으면 통과가 아니다.
- [ ] T4. 일반 비행에서 금성을 고르고 시간을 빠르게 돌려 본다. 구름 무늬가 지구와 반대 방향으로 돈다. 정보 패널의 "역방향 자전"과 화면이 맞는다.
- [ ] T5. 통과하면 커밋한다. 이 뒤의 회귀 검사는 `docs/qa/mercury-venus/stage5/baseline.json`과 견준다.

### P22 · W60 통합 인수

```text
[P22 · W60 통합 인수] [점검]
P00 규칙을 지킨다. 기능 코드는 고치지 않는다. 설계서 10장의 W60과 11장을 먼저 읽는다. 본보기는 docs/mars-sunset-acceptance.ko.md다.

1) 전체 검사를 다시 돌린다
- npm run check
- 단계별 검수 스크립트: venus-phases-browser-qa, planet-day-browser-qa, venus-day-observation-qa, venus-heat-browser-qa
- 기존 스크립트: panel-ux-browser-qa, exploration-browser-qa, comet-observation-qa
- 회귀: mercury-venus-baseline-qa --compare. 5단계를 했으면 docs/qa/mercury-venus/stage5/baseline.json과, 하지 않았으면 baseline/report.json과 견준다.
- 하지 않은 단계가 있으면 그 단계의 항목은 '미실행'과 이유를 적는다.

2) docs/mercury-venus-acceptance.ko.md
- docs/mars-sunset-acceptance.ko.md의 구성을 따른다. 넣을 것:
  · 머리말: 날짜, 대상, 설계서와 기준 커밋
  · 구현: W00~W60을 한 줄씩. 한 것과 하지 않은 것
  · 재현과 검수: 실행한 명령, Node와 Vitest 시험 수, 단계별 report.json의 링크
  · 최종 브라우저 인수 표: MV-A-01~12, MV-B-01~12, MV-C-01~16, MV-D-01~08, MV-E-01~03, MV-R-01~02의 결과와 실제로 읽은 값
  · 회귀: 네 장면의 해시(기준과 지금), 5단계를 했으면 바뀐 장면과 까닭
  · 성능: 금성 일반 장면과 금성 관측의 p95
  · 남은 문제: 미실행 항목, 소프트웨어 GPU와 에뮬레이션의 한계, 사람이 확인할 것(설계서 11.3절의 여섯 가지)
- 실제로 돌린 결과만 적는다. 돌리지 못한 항목을 통과라고 적지 않는다.

3) 설계서와 달라진 것
- 구현하면서 설계서의 값이나 문구와 달라진 것이 있으면 목록으로 보고한다. 설계서는 내가 확인한 뒤에 고친다.

4) npm run check를 통과시킨다.
보고: P00 보고 양식에 더해, 인수 표의 통과·실패·미실행 개수와 남은 문제를 적는다.
```

#### 확인 항목

- [ ] T1. `docs/mercury-venus-acceptance.ko.md`가 있고, 인수 표에 53개 항목(MV-A 12, MV-B 12, MV-C 16, MV-D 8, MV-E 3, MV-R 2)이 모두 있다. 줄마다 통과, 실패, 미실행 가운데 하나와 실제 값이 있다.
- [ ] T2. 실패가 없다. 미실행에는 이유가 적혀 있다.
- [ ] T3. 설계서 11.3절의 여섯 가지를 실제 폰에서 보고 부록 C에 적는다.
- [ ] T4. 보고의 "설계서와 달라진 것"이 있으면 설계서를 고칠지 정한다.
- [ ] T5. 모두 끝나면 커밋한다. `main`에 합치기와 배포는 따로 정한다.

---

## 8. 이어 하기 · P99

새 대화에서는 P00을 먼저 넣어 정답을 확인하고, 그다음 이 블록을 넣는다. 대괄호 칸은 채워서 넣는다.

```text
[P99 · 이어 하기]
저장소 kimyounggaur/the_moving_solar_system에서 "수성·금성 보강"을 이어서 한다.
- 설계서: docs/mercury-venus-design.ko.md (v1.1)
- 지금 가지: [예: mercury-venus-stage1]
- 끝낸 프롬프트: [예: P01~P05]
- 마지막 커밋: [git log -1 --oneline의 결과]
- 남은 문제: [없음 / 증상 한 줄]

먼저 git status, git log -8 --oneline, npm run check를 실행해 결과를 보여 줘라.
그다음 끝낸 프롬프트가 만든 파일이 있는지 아래 목록으로 확인해 표로 보여 줘라.
- P01: scripts/mercury-venus-baseline-qa.mjs, docs/qa/mercury-venus/baseline/report.json
- P02: src/inner-planets.js, src/inner-planets.d.ts, tests/inner-planets.test.js (src/inner-planets.js가 설계서 부록 B.1과 같은지도 본다)
- P03: src/exploration/venusPhases.ts, inner-lesson-texts.ts, venusPhases.test.ts
- P04: src/exploration/VenusPhasesPanel.tsx, innerLessons.css
- P05: src/exploration/innerOrbitSvg.tsx
- P06: src/exploration/innerComparison.ts, InnerJournalCards.tsx, innerComparison.test.ts
- P07: scripts/venus-phases-browser-qa.mjs, docs/qa/mercury-venus/stage1/report.json
- P08: src/exploration/planetDay.ts, planetDay.test.ts
- P09: src/exploration/PlanetDayPanel.tsx
- P12: scripts/planet-day-browser-qa.mjs, docs/qa/mercury-venus/stage2/report.json
- P13: src/venus-day-observation.js, tests/venus-day-observation.test.js, docs/mercury-venus-assets.ko.md
- P14: src/venus-day-observation.css
- P17: scripts/venus-day-observation-qa.mjs, docs/qa/mercury-venus/stage3/report.json
- P20: scripts/venus-heat-browser-qa.mjs, docs/qa/mercury-venus/stage4/report.json
- P21: tests/inner-spin.test.js
- P22: docs/mercury-venus-acceptance.ko.md

'끝낸 프롬프트'와 저장소 상태가 맞지 않으면 무엇이 다른지만 말하고 고치지 마라. 맞으면 R1~R14를 한 줄씩 다시 말한 뒤 다음 프롬프트를 기다려라.
```

---

## 9. 문제 해결 프롬프트

증상이 맞는 프롬프트의 대괄호 칸을 채워 넣는다. 고친 뒤에는 그 프롬프트의 확인 항목을 처음부터 다시 본다.

### 9.1 수업 화면

**망원경 창의 금성 모양이 이상하다**

```text
망원경 창의 금성이 [증상: 예) 가까워져도 가늘어지지 않는다 / 저녁인데 왼쪽이 밝다 / 초승달이어야 할 때 볼록하다]. venusPhases.ts의 litPath가 설계서 4.2절의 함수와 글자까지 같은지 확인하라. 둘째 호의 sweep은 위상각이 90°보다 작으면 1, 크면 0이다. 좌우는 telescopeDisc의 flip(벌어진 각이 음수일 때만 참)으로만 뒤집는다. venusPhases.test.ts의 litPath 넓이 시험과 telescopeDisc 시험을 돌려 결과를 보여 주고, 221일, 256일, 363일의 path d와 transform을 표로 보여 줘.
```

**재생이 장면 날짜에서 멈추지 않는다**

```text
재생이 [증상: 예) 221일을 지나친다 / 화면 주사율에 따라 멈추는 날이 다르다]. 날짜는 시계 함수(advancePhaseDay, advancePlanetDay, advancePassage, advanceVenusDay) 하나로만 바꿔라. 부품 안에서 날짜에 직접 더하지 마라. dt를 자르는지, 다음 장면 날짜를 넘으면 그 날짜에 정확히 맞추고 남은 시간을 버리는지 확인하라. 30·60·120 Hz 시험의 결과를 보여 줘.
```

**수성의 깃발 방향이 이상하다**

```text
수성의 하루에서 [증상: 예) 88일째에 깃발이 태양 쪽을 향한다 / 0일째에 깃발이 태양 반대쪽이다 / 깃발이 시계 방향으로 돈다]. 깃발의 방향은 planetDay.ts의 flagAngleDeg(180 + 깃발 경도 + spinDeg) 하나로만 정한다. SVG는 y축이 아래로 향하므로 x = cx + r·cos(각), y = cy − r·sin(각)으로 그린다. flagAngleDeg 시험(0일 180, 44일 약 90.1, 88일 약 0.2)을 돌리고, 0·44·88일에 깃발 끝의 화면 좌표를 표로 보여 줘.
```

**해가 뒤로 가지 않는다**

```text
근일점 통과 보기에서 [증상: 예) 해가 뒤로 가지 않는다 / 깃발 B의 이름이 해넘이에서 해돋이로 바뀐다 / 발자취가 한쪽으로만 간다]. 해의 자리는 planetDaySample의 hourAngleDeg를 그대로 쓰고 부품에서 다시 계산하지 마라(R1). 날짜 자리에 τ를 넣는지, 음수 τ를 0으로 자르지 않는지 확인하라. 이름은 localTime을 쓰고, 뒤로 가는 중인지는 retrograde로만 판단한다. τ −8, −4.049, 0, 4.049, 8에서 hourAngleDeg와 retrograde를 표로 보여 줘. 기댓값은 설계서 부록 A.2에 있다.
```

**금성의 해가 동쪽에서 뜬다**

```text
금성의 하루에서 [증상: 예) 0일째 상태가 '동쪽 지평선'이다 / 깃발이 반시계 방향으로 돈다 / 29일째가 한낮이 아니다]. PLANET_DAY_CONFIG.venus의 깃발 경도가 90인지, planetDaySample에 'venus'와 90을 넘기는지 확인하라. 금성의 자전 방향은 모형이 정한다(rotationDays가 음수다). 부품에서 부호를 뒤집지 마라. 0, 29, 58, 88, 117일의 localTime, sunSide, flagAngleDeg를 표로 보여 줘. 기댓값은 설계서 6.3절의 표와 부록 A.3이다.
```

**폰에서 그림이 잘리거나 가로로 넘친다**

```text
[화면 크기]에서 [수업 이름]의 [증상: 예) 궤도 그림과 망원경 창이 함께 보이지 않는다 / 가로 스크롤이 생긴다 / 단추가 44px보다 작다]. innerLessons.css에서 그 화면 크기의 규칙을 설계서 [4.8절 / 5.8절]의 표와 견주어라. 그림의 크기는 표의 값으로 두고 SVG는 viewBox를 지킨 채 줄인다. 장면 단추 줄은 가로로 밀어 보게 하고 패널 본문만 세로로 스크롤한다. 고친 뒤 320×568, 390×844, 844×390의 갈무리를 보여 줘.
```

**화면 낭독 알림이 너무 많거나 나오지 않는다**

```text
[수업 또는 관측]에서 화면 낭독 알림이 [증상: 예) 재생 중에 계속 나온다 / 멈춰도 나오지 않는다]. 알림은 재생이 멈출 때와 장면 단추를 눌렀을 때만 한 번 낸다(설계서 9.3절). aria-live 영역은 하나만 두고, 같은 문구를 다시 낼 때는 내용을 비웠다가 넣는다. 상태 한 줄 자체에는 aria-live를 붙이지 마라.
```

### 9.2 들어가기, 저장, 일지

**추천 단추를 눌러도 수업이 열리지 않는다**

```text
[금성 / 수성]의 추천 단추를 누르면 [증상: 예) 장비 패널만 열린다 / 아무 일도 없다]. 세 곳을 차례로 확인하라. activity-routing.ts의 그 천체 줄에 lesson이 있는가. ExplorationScreen.tsx의 runPendingActivity에서 triggers에 [venusPhases: 'venus-phases-enter' / planetDay: 'planet-day-enter']가 있고 수업으로 들어가는 분기가 있는가. InstrumentPanel.tsx가 그 data-testid의 단추를 천체와 장비 조건에 맞게 그리는가. 이오 화산 수업의 같은 세 곳과 나란히 견주어 다른 줄을 보여 줘.
```

**수업에서 나온 뒤 화면이나 포커스가 돌아오지 않는다**

```text
[수업 이름]에서 [Esc / 돌아가기]로 나온 뒤 [증상: 예) 포커스가 사라진다 / 장비 패널이 열려 있다 / 다른 천체가 골라져 있다]. end[VenusPhases / PlanetDay]를 endIoVolcano와 한 줄씩 견주어 빠진 되돌리기를 찾아라. 들어올 때의 world와 settings, 포커스를 줄 단추를 저장하는지, restoreAfterLesson을 같은 방식으로 부르는지 본다. scripts/panel-ux-browser-qa.mjs의 lessons 검사가 이 수업에서 통과하는지 돌려서 보여 줘.
```

**기록이 미션의 후보에 없거나 거절된다**

```text
[미션 이름] 미션에서 방금 한 기록이 [증상: 예) 후보에 없다 / '…수업의 기록이 필요해요'로 거절된다]. 저장된 기록의 measurement.[venusPhases / planetDay]와 is[VenusPhases / PlanetDay]Measurement의 결과를 보여 줘. 흔한 원인은 셋이다. 기록에 반올림한 값을 담았다(R8). 날짜가 정수가 아니다. 기록의 bodyId, instrument, scenario가 판정표와 다르다. 원인을 찾아 고치고 innerComparison.test.ts를 돌려라. 이미 저장된 잘못된 기록은 고치지 말고 그대로 둔다.
```

**일지에 사진 칸이 보이거나 카드가 보이지 않는다**

```text
일지에서 [기록 이름]을 열면 [증상: 예) '사진이 첨부되지 않은 기록입니다.'가 보인다 / 카드가 없다]. JournalPanel.tsx의 RecordDetail에서 이 기록(venusPhasesOf나 planetDayOf가 null이 아님)일 때 카드를 그리고 사진 칸을 숨기는 조건을 확인하라. MissionWork의 비교 칸도 같은 조건을 쓰는지 본다.
```

**금성의 열 신호가 결측이거나 미션이 범례로 거절된다**

```text
금성에서 열화상으로 재면 [증상: 예) '결측'이 나온다 / 미션에서 '두 열화상의 범례와 단위를 같게 맞춰 다시 측정하세요.'가 나온다]. instruments.ts의 thermalSignal에서 금성 줄이 '해를 향한 정도가 유한한지' 확인하는 줄 다음에 있는지, 금성의 'day'와 'night' 지점에 각각 'day', 'night' 꼬리표가 있는지, thermal()이 금성에서도 range [0, 1]과 단위 '상대 열 신호', scenario 'thermal-relative-v1'을 그대로 쓰는지 확인하라. instruments.test.ts의 금성 항목을 돌려 보여 줘.
```

### 9.3 3D 관측

**나온 뒤 화면이 달라졌다**

```text
금성 관측에서 [나온 길]로 나온 뒤 [증상: 예) 화면이 확대돼 보인다 / 궤도선이 없다 / 패널이 안 열린다 / 자막이 사라졌다]. endVenusDayObservation을 endCometObservation과 한 줄씩 견주어 빠진 되돌리기를 찾아라. 특히 camera.fov와 updateProjectionMatrix, clearViewOffset, 숨긴 것의 원래 visible, body의 venus-day-view, controls의 minDistance와 maxDistance, 패널과 포커스를 본다. 나오는 길 여섯 가지(관측 종료, Esc, 다른 천체, 전체 보기, 시점 바꾸기, 태양풍 스캔)를 하나씩 돌린 뒤 __dbgState()의 viewFov, cam, tgt, currentId를 표로 보여 줘.
```

**깃발이나 구름이 엉뚱한 쪽으로 돈다**

```text
금성 관측에서 [증상: 예) 깃발이 해 반대쪽으로 움직인다 / 구름이 표면과 같이 돈다 / 구름이 표면과 반대로 돈다 / 0일째에 깃발이 낮과 밤의 경계에 있지 않다]. surface.rotation.y = −2π × day ÷ 116.752, clouds.rotation.y = surface.rotation.y − 2π × day ÷ 4인지 확인하라. 깃발은 표면 구의 자식이고 구름 표식은 구름 껍질의 자식인지, 깃발의 처음 자리가 +Z 자오선의 북위 30°인지 본다. 묶음은 (4, 0, 0)에 있고 해는 −X 쪽이다. tests/venus-day-observation.test.js의 방향 시험(1일째에 깃발의 월드 x가 줄어든다)을 돌려 보여 줘.
```

**다른 관측과 함께 켜진다**

```text
금성 관측과 [다른 관측]이 함께 켜진다(R10). 다른 관측에 들어가는 함수(enterCometObservation, enterEnceladusObservation, enterEuropaObservation, enterMagnetosphere)의 첫머리에 if (venusDayObservation?.active) endVenusDayObservation();이 있는지, enterVenusDayObservation의 첫머리에서 다른 관측 넷을 끝내는지 확인하라. 두 관측을 번갈아 켠 뒤 __dbgState()에서 켜져 있는 관측을 표로 보여 줘.
```

**관측이 느리다**

```text
MV-C-13에서 금성 관측의 p95가 기준의 [비율]배다. update에서 프레임마다 새 객체(Vector3, 재질, 그림)를 만드는지, 지평선 띠와 계기의 DOM을 값이 바뀌지 않았는데도 다시 쓰는지, 구의 조각 수가 64×48보다 큰지 확인하라. 고친 뒤 같은 조건으로 다시 재서 두 값을 보여 줘.
```

**구름이 너무 빨리 돈다**

```text
금성 관측의 '하루 재생'에서 구름이 너무 빨리 돌아 보기 불편하다. VENUS_DAY.speeds.day를 4에서 2로 바꾸고 VENUS_DAY_TEXT.speedDay를 '1초 = 2일'로 바꿔라. 이 값을 쓰는 시험의 기댓값(3초에 12일 → 6일, 표면 1초에 12.3° → 6.2°, 구름 372° → 186°)과 설계서 6.2.2절의 화면 속도 표, 6.2.3절과 12.3절의 배속 문구도 함께 고쳐라. 다른 값은 건드리지 마라.
```

### 9.4 검사와 범위

**평소 장면의 해시가 바뀌었다**

```text
회귀 검사에서 [장면 이름]의 해시가 기준과 다르다(R4). 수업과 관측을 한 번도 열지 않았는데 일반 비행 장면이 달라졌다는 뜻이다. git diff로 이번 단계에서 src/app.js, src/data.js, src/textures.js, 공용 CSS에 생긴 변화를 모두 보여 줘. 모듈을 불러오는 것만으로 장면에 물체를 더하거나, 재질·조명·카메라를 바꾸거나, 그림을 미리 불러오는 곳이 있는지 찾아라. 금성 관측의 물체는 enter()에서 처음 만들어야 한다. 원인을 고친 뒤 node scripts/mercury-venus-baseline-qa.mjs --compare docs/qa/mercury-venus/baseline/report.json의 결과를 보여 줘. 기준 파일은 고치지 마라.
```

**타입 검사가 미션 이름에서 실패한다**

```text
npm run typecheck가 [오류 메시지의 첫 줄]로 실패한다. MissionId에 이름을 더하면 같은 작업에서 journal-texts.ts의 MISSION_COPY 항목과 missions.ts의 conditions 항목도 있어야 한다. 셋 가운데 빠진 것을 찾아 이번 프롬프트의 범위 안에서만 채워라. 다른 미션의 항목은 건드리지 마라.
```

**기존 검수 스크립트가 추천 활동에서 실패한다**

```text
scripts/panel-ux-browser-qa.mjs가 [천체]에서 실패한다. 추천 활동이 수업으로 바뀐 천체는 ordinary 목록이 아니라 lessons 목록에 [천체, 패널의 data-testid, 돌아가기 단추의 data-testid]로 있어야 한다. 목록만 고치고 다른 검사는 건드리지 마라. 목록이 맞는데도 실패하면 수업에서 돌아온 뒤 추천 단추에 포커스가 돌아오는지를 본다.
```

**AI가 범위를 넘었다**

```text
방금 한 일 가운데 이번 프롬프트의 범위를 넘은 것이 있다: [넘은 것]. git diff --stat을 보여 주고, 이번 프롬프트가 이름을 부르지 않은 파일의 변화를 되돌려라. 되돌린 뒤 npm run check의 결과를 보여 줘.
```

**설계서의 행 번호에 그 코드가 없다**

```text
설계서가 말한 [파일]의 [행 번호]에 그 코드가 없다. 행 번호는 커밋 8c50527의 것이다. 설계서가 함께 적은 함수나 상수의 이름([이름])으로 찾아 지금의 행 번호를 알려 주고, 그 자리에서 이번 프롬프트의 일을 이어서 하라.
```

---

## 부록 A. 커밋 이름

저장소의 지난 커밋처럼 영어 명령형으로 쓴다.

| 프롬프트 | 커밋 이름 |
|---|---|
| (준비) | `docs: add Mercury and Venus lesson design` |
| P01 | `Record baseline checks for Mercury and Venus lessons` |
| P02 | `Add inner planets shared model` |
| P03 | `Add Venus phases lesson model and copy` |
| P04 | `Register Venus phases lesson entry` |
| P05 | `Add Venus phases lesson views and playback` |
| P06 | `Add Venus phases mission and journal card` |
| P07 | `Record Venus phases acceptance checks` |
| P08 | `Add planet day lesson model and copy` |
| P09 | `Add Mercury day lesson view and entry` |
| P10 | `Add Mercury perihelion passage view` |
| P11 | `Add Mercury day mission and journal card` |
| P12 | `Record Mercury day acceptance checks` |
| P13 | `Add Venus day observation model and asset notes` |
| P14 | `Connect Venus day observation to the flight scene` |
| P15 | `Add Venus day observation panel and entry` |
| P16 | `Add Venus day lesson view and mission` |
| P17 | `Record Venus day acceptance checks` |
| P18 | `Add Venus thermal signal model` |
| P19 | `Add inner planet heat mission and comparison card` |
| P20 | `Record Venus heat acceptance checks` |
| P21 | `Correct Mercury and Venus spin ratios` |
| P22 | `docs: record Mercury and Venus acceptance` |

## 부록 B. 프롬프트와 설계서 대응표

| 프롬프트 | 작업 | 읽을 절 | 새로 만드는 파일 | 고치는 파일 |
|---|---|---|---|---|
| P01 | W00 | 10장 | `scripts/mercury-venus-baseline-qa.mjs`, `docs/qa/mercury-venus/baseline/report.json` | (없음) |
| P02 | W01 | 3장, 부록 A·B | `src/inner-planets.js`, `src/inner-planets.d.ts`, `tests/inner-planets.test.js` | (없음) |
| P03 | W10 | 4.2~4.5절, 12.1절 | `inner-lesson-texts.ts`, `venusPhases.ts`, `venusPhases.test.ts` | `types.ts` |
| P04 | W11 | 4.4절, 4.5절, 4.7절 | `VenusPhasesPanel.tsx`, `innerLessons.css` | `catalog.ts`, `journal.ts`, `activity-routing.ts`(+시험), `InstrumentPanel.tsx`, `ExplorationScreen.tsx`, `scripts/panel-ux-browser-qa.mjs` |
| P05 | W12 | 4.1~4.4절, 4.8절, 12.1절 | `innerOrbitSvg.tsx` | `VenusPhasesPanel.tsx`, `innerLessons.css` |
| P06 | W13 | 4.6절, 12.5절 | `innerComparison.ts`, `InnerJournalCards.tsx`, `innerComparison.test.ts` | `types.ts`, `journal-texts.ts`, `missions.ts`(+시험), `JournalPanel.tsx`, `ExplorationScreen.tsx` |
| P07 | W14 | 11.2절 | `scripts/venus-phases-browser-qa.mjs`, `docs/qa/mercury-venus/stage1/` | (없음) |
| P08 | W20 | 5.2~5.5절, 12.2절 | `planetDay.ts`, `planetDay.test.ts` | `inner-lesson-texts.ts`, `types.ts` |
| P09 | W21 | 5.1~5.4절, 5.7절, 5.8절, 12.2절 | `PlanetDayPanel.tsx` | `innerOrbitSvg.tsx`, `innerLessons.css`, `catalog.ts`, `journal.ts`, `activity-routing.ts`(+시험), `InstrumentPanel.tsx`, `panel-text.ts`, `ExplorationScreen.tsx`, `src/data.js`, `scripts/panel-ux-browser-qa.mjs` |
| P10 | W22 | 5.2~5.4절, 12.2절 | (없음) | `PlanetDayPanel.tsx`, `innerLessons.css`, `planetDay.test.ts` |
| P11 | W23 | 5.6절, 12.5절 | (없음) | `types.ts`, `journal-texts.ts`, `innerComparison.ts`(+시험), `missions.ts`(+시험), `InnerJournalCards.tsx`, `JournalPanel.tsx`, `ExplorationScreen.tsx` |
| P12 | W24 | 11.2절 | `scripts/planet-day-browser-qa.mjs`, `docs/qa/mercury-venus/stage2/` | (없음) |
| P13 | W30 | 6.1절, 6.2.2절, 6.2.4절, 6.2.7절, 6.2.8절, 12.3절 | `src/venus-day-observation.js`, `tests/venus-day-observation.test.js`, `docs/mercury-venus-assets.ko.md` | (없음) |
| P14 | W31 | 6.2.5절 | `src/venus-day-observation.css` | `src/app.js`, `src/native-panels.css` |
| P15 | W32 | 6.2.1절, 6.2.3절, 6.2.6절, 12.3절 | (없음) | `src/venus-day-observation.js`(+시험), `src/venus-day-observation.css`, `src/data.js`, `src/app.js` |
| P16 | W33 | 6.3절, 12.2절, 12.5절 | (없음) | `planetDay.ts`(+시험), `PlanetDayPanel.tsx`, `innerOrbitSvg.tsx`, `catalog.ts`, `journal.ts`, `activity-routing.ts`, `InstrumentPanel.tsx`, `ExplorationScreen.tsx`, `types.ts`, `journal-texts.ts`, `innerComparison.ts`(+시험), `missions.ts`(+시험), `JournalPanel.tsx` |
| P17 | W34 | 11.2절 | `scripts/venus-day-observation-qa.mjs`, `docs/qa/mercury-venus/stage3/` | `scripts/planet-day-browser-qa.mjs` |
| P18 | W40 | 7.1절, 7.2절, 12.4절, 12.6절 | (없음) | `catalog.ts`, `journal.ts`, `instruments.ts`(+시험), `layers.ts`, `panel-text.ts`, `InstrumentPanel.tsx` |
| P19 | W41 | 7.3절, 7.4절, 12.4절, 12.5절 | (없음) | `types.ts`, `journal-texts.ts`, `innerComparison.ts`(+시험), `missions.ts`(+시험), `InnerJournalCards.tsx`, `JournalPanel.tsx`, `ExplorationScreen.tsx` |
| P20 | W42 | 11.2절 | `scripts/venus-heat-browser-qa.mjs`, `docs/qa/mercury-venus/stage4/` | (없음) |
| P21 | W50 | 8장 | `tests/inner-spin.test.js`, `docs/qa/mercury-venus/stage5/` | `src/data.js` |
| P22 | W60 | 10장, 11장 | `docs/mercury-venus-acceptance.ko.md` | (없음) |

파일 이름만 적은 것은 `src/exploration/` 아래에 있다.

## 부록 C. 사람 확인 기록표

프롬프트를 끝낼 때마다 한 줄씩 적는다. 새 대화에서 P99를 채울 때 이 표를 본다.

| 프롬프트 | 날짜 | 확인 항목 | 마지막 커밋 | 메모 |
|---|---|---|---|---|
| P00 | | 정답 10개 | | |
| P01 | | T1~T4 | | Node 시험 수: , Vitest 시험 수: , 기준 커밋과 같은가: |
| P02 | | T1~T4 | | |
| P03 | | T1~T4 | | |
| P04 | | T1~T8 | | |
| P05 | | T1~T10 | | |
| P06 | | T1~T9 | | |
| P07 | | T1~T6 | | |
| P08 | | T1~T4 | | |
| P09 | | T1~T9 | | |
| P10 | | T1~T7 | | |
| P11 | | T1~T7 | | |
| P12 | | T1~T5 | | |
| P13 | | T1~T3 | | 표면 지도를 쓰는가: |
| P14 | | T1~T8 | | 들어가기 전 viewFov: |
| P15 | | T1~T10 | | |
| P16 | | T1~T8 | | |
| P17 | | T1~T5 | | |
| P18 | | T1~T6 | | |
| P19 | | T1~T8 | | |
| P20 | | T1~T4 | | |
| P21 | | T1~T5 | | 5단계를 하는가: |
| P22 | | T1~T5 | | |

실제 폰에서 볼 것(설계서 11.3절)이다. P07, P12, P17, P20의 확인 항목과 P22에서 본다.

- [ ] 망원경 창에서 "커지면서 가늘어진다"가 설명 없이도 보인다.
- [ ] 수성의 하루에서 88일째의 한밤이 놀랍게 느껴진다. 계기와 그림 가운데 먼저 보게 되는 것을 적는다.
- [ ] 3D 관측의 "하루 재생" 속도에서 구름이 도는 모습이 눈에 편하다.
- [ ] 온도 비교 카드의 ②에서 ③으로 넘어갈 때 금성 막대의 변화가 눈에 띈다.
- [ ] 쉬운 말과 괄호 안 용어가 대상 학생에게 맞다.
- [ ] 손가락으로 손잡이와 장면 단추를 누르기 쉽다.
