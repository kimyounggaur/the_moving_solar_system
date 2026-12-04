# 움직이는 태양계 · 달의 모양이 바뀌는 까닭 바이브코딩 프롬프트 가이드

Dec 5, 2026 · @김영걸

[움직이는 태양계 · 달의 모양이 바뀌는 까닭 상세 설계서](https://claude.ai/artifact/9tK8vDqb55VxhWq8fKpjZn)의 작업 아홉 개(W00\~W30)를 AI 코딩 도구에 차례로 붙여 넣을 프롬프트 아홉 개로 옮겼다. P00에서 규칙을 확인받고, P01부터 하나씩 넣어 확인 항목을 모두 통과한 뒤 다음으로 간다. P07까지 끝나면 수업과 미션이 완성되고, 그 상태로 내보낼 수 있다.

## 문서 정보

| 항목 | 내용 |
| --- | --- |
| 판 | 프롬프트 가이드 v1.0 · 2026년 12월 5일 |
| 바탕 문서 | 상세 설계서 v1.0. 값, 식, 화면 문구는 그 문서가 기준이다 |
| 기준 커밋 | `main`의 `8c50527d81a5cb1f3317c91704cfdf692df3a948` |
| 프롬프트 | P00(규칙 확인), P01\~P09(작업), P99(이어 하기), 문제 해결 프롬프트 15개 |
| 화면 시안 | [달의 모양 수업 화면 시안](https://claude.ai/artifact/Hw9VJ4K7adyLqPcaKa69Lc). 확인 항목에서 화면을 견줄 때 연다 |
| 저장소에 넣을 이름 | `docs/moon-phases-prompts.ko.md`. 넣지 않아도 된다. 프롬프트는 이 문서 없이도 돌아간다 |

## 프롬프트 지도

&#91;embedded content: 프롬프트 지도 · 세 묶음, 프롬프트 열 개\]

묶음 안에서는 화살표를 따라 하나씩 넣는다. 색이 있는 P07을 통과하면 1단계가 끝난다.

| 프롬프트 | 종류와 작업 | 하는 일 | 끝나면 직접 볼 수 있는 것 |
| --- | --- | --- | --- |
| P00 | 읽기 | 규칙과 고정 수치를 읽고 질문 10개에 답한다 | 답이 정답표와 같다 |
| P01 | 점검 · W00 | 고치기 전 상태의 검사와 장면 해시를 기록한다 | 기준 기록 파일 |
| P02 | 그대로 · W01 | 공통 모형, 타입 선언, 시험을 옮긴다 | 터미널의 계산 결과 한 줄 |
| P03 | 만들기 · W10 | 수업의 계산, 문구, 기록 계약 | 시험 통과 |
| P04 | 만들기 · W11 | 수업의 뼈대를 등록하고 들어가는 길을 낸다 | 추천 단추로 수업에 들어가 기록한다 |
| P05 | 만들기 · W12 | 궤도 그림, 보조 창 셋, 보기 셋, 재생 | 달이 돌면서 모양이 바뀐다 |
| P06 | 만들기 · W13 | 미션과 일지 카드 | 두 기록을 나란히 놓고 결론을 저장한다 |
| P07 | 점검 · W14 | 1단계 브라우저 검수와 회귀 | 검수 보고서 |
| P08 | 만들기 · W20 | 일반 비행의 달이 늘 같은 면을 지구로 향하게 한다 | 지구 근처에서 본 달의 무늬가 한 달 내내 같다 |
| P09 | 점검 · W30 | 통합 인수 기록 | 인수 문서 |
| P99 | 이어 하기 | 새 대화에서 하던 일을 잇는다 | 저장소 상태 보고 |

프롬프트의 종류는 셋이다.

- **그대로.** 적힌 코드를 글자 그대로 옮긴다. P02 하나다.
- **만들기.** 범위와 끝나는 조건을 주고 AI가 코드를 쓴다.
- **점검.** 기능 코드를 고치지 않는다. 검사 스크립트와 기록만 만든다. 버그가 나오면 고치지 않고 보고한다.

P08은 빼도 된다. 수업은 일반 비행의 시계를 쓰지 않으므로 P07까지만 해도 수업과 미션은 그대로 동작한다. P08을 빼면 P09는 1단계만 기록한다.

## 쓰는 법

### 준비

1. **도구.** 저장소의 파일을 읽고 고치며 터미널 명령을 실행할 수 있는 AI 코딩 도구를 쓴다(Claude Code, Cursor, Codex 등). 대화만 되는 도구로는 이 가이드를 쓸 수 없다. 작업마다 파일을 여러 개 고치고 검사를 돌리기 때문이다.
2. **저장소.** `kimyounggaur/the_moving_solar_system`을 도구로 열고, 처음이면 `npm install`을 실행한다.
3. **설계서.** 상세 설계서를 Markdown으로 내보내 저장소의 `docs/moon-phases-design.ko.md`로 저장하고 커밋한다. 커밋 이름은 `docs: add Moon phases lesson design`으로 한다. 넣은 뒤 파일을 열어 "달 모형" 절의 기준 구현 코드 블록과 "화면 문구" 절의 표가 깨지지 않았는지 본다. 프롬프트는 이 파일을 읽는다.
4. **화면 보기.** `npm run dev`를 실행하고 터미널에 나온 주소(보통 `http://localhost:5173`)를 브라우저로 연다. 폰 크기는 개발자 도구의 기기 모드에서 390×844로 본다.
5. **검수 도구.** 점검 프롬프트(P01, P07, P09)와 P08의 회귀 검사는 Playwright와 Chromium으로 브라우저를 자동으로 움직인다. 저장소 밖에 설치해서 쓰고 `package.json`에는 더하지 않는다. AI가 설치할 곳을 물으면 저장소 바깥 폴더(예: `~/qa-tools`)를 알려 준다.
6. **수성·금성 작업과의 순서.** 어느 쪽을 먼저 해도 된다. 수성·금성 작업이 먼저 들어와 있으면 P01의 보고에 "기준 커밋과 다르다"가 나온다. 그래도 괜찮다. 프롬프트는 행 번호와 함께 함수와 상수의 이름을 적었다.

### 한 프롬프트를 끝내는 법

1. 프롬프트의 코드 블록을 통째로 붙여 넣는다. 대괄호 `[ ]` 칸이 있으면 채워서 넣는다.
2. AI가 P00의 보고 양식으로 보고한다. 3번 항목(다르게 한 곳)이 "없음"이 아니면 이유를 읽는다. 납득되지 않으면 "설계서대로 되돌려"라고 한다.
3. 그 프롬프트의 확인 항목을 위에서부터 직접 본다. 하나라도 실패하면 다음으로 가지 않고, 문제 해결 프롬프트에서 증상이 맞는 것을 쓴다.
4. 모두 통과하면 커밋을 맡긴다. "확인 끝. 'Add Earth-Moon shared model'로 커밋해 줘"처럼 커밋 이름 표의 이름을 쓴다.
5. P07이 끝나면 가지 `moon-phases-stage1`을 `main`에 합친다. P08은 새 가지 `moon-phases-stage2`에서 한다.
6. 대화가 길어지면 새 대화를 연다. P00, 정답 확인, P99, 다음 프롬프트 순서로 넣는다.

### 확인한 것과 못 한 것

확인한 것이다.

- P02와 P08에 실은 파일 셋(타입 선언, 모형 시험, 비행 장면 시험)을 이 문서에서 다시 꺼내, 설계서를 Markdown으로 내보낸 파일의 기준 구현과 함께 저장소 밖에서 실행했다. 시험 12개와 엄격한 타입 검사가 통과했다.
- P00의 정답표와 프롬프트의 기댓값(좌표, 시각, 퍼센트, 문장)은 같은 구현으로 계산해 맞춰 보았다.
- 프롬프트가 기대는 기존 파일, 함수, 선택자 109곳을 기준 커밋에서 찾아 확인했다.
- 프롬프트에 큰따옴표로 적은 우리말 문구 115개를 설계서의 글과 스크립트로 대조했다. 설계서에 없는 24개는 AI에게 하는 말, 검수 기록의 낱말, 기존 앱의 문구, 값을 넣거나 이어 붙인 꼴이다.

못 한 것이다.

- 프롬프트를 실제 AI 코딩 도구에 넣어 돌려 보지 않았다. 도구와 모델에 따라 결과가 다를 수 있다. 확인 항목과 문제 해결 프롬프트가 그 틈을 메운다.
- 저장소의 코드는 읽기만 했다. 빌드하거나 실행하지 않았다.
- 검수 스크립트(P01, P07, P08)는 사양만 적었고 AI가 쓴다. 처음 돌릴 때 선택자나 기다리는 시간을 손봐야 할 수 있다.
- 행 번호는 기준 커밋의 것이다. 앞 프롬프트에서 줄이 늘어나면 어긋난다.

## P00 · 규칙과 이해 확인

AI가 코드를 고치기 전에 규칙과 고정 수치를 읽고 답하게 하는 단계다. 새 대화를 열 때마다 가장 먼저 넣는다. 답이 아래 정답표와 다르면 "고정 수치와 절대 규칙을 다시 읽고 Q○에 다시 답해"라고만 하고, 모두 맞을 때까지 다음으로 가지 않는다.

```text
[P00 · 달의 모양 수업의 규칙]
너는 저장소 kimyounggaur/the_moving_solar_system에서 탐사 수업 "달의 모양이 바뀌는 까닭"을 만든다. 일은 P01부터 한 번에 하나씩 받는다.
이번 메시지에서는 파일을 고치지 않는다. 아래를 읽고 맨 끝의 확인 질문에만 답하라.

[먼저 읽을 파일]
- docs/moon-phases-design.ko.md: 설계서 v1.0. 지금은 "문서 정보", "수업 목표와 완료 기준", "학생이 경험하는 한 차시", "달 모형: 식, 상수, 시계", "개발 순서"의 표, "화면 문구"를 읽는다. 나머지 절은 그 일을 받을 때 읽는다.
- package.json의 scripts, tsconfig.json
- src/kuiper-data.js, src/kuiper-data.d.ts, tests/kuiper-data.test.js: 일반 JS 모듈을 탐사 수업(TypeScript)과 Node 시험이 함께 쓰는 방식
- src/exploration/MarsSunsetPanel.tsx, marsSunset.ts, IoVolcanoPanel.tsx, ioVolcano.ts: 수업 패널과 측정값 계약의 본보기
- src/exploration/ExplorationScreen.tsx에서 marsSunset, ioVolcano가 나오는 모든 줄: 수업을 열고, 닫고, 저장하는 방식
- src/exploration/activity-routing.ts, catalog.ts, types.ts, missions.ts, journal-texts.ts, JournalPanel.tsx, InstrumentPanel.tsx

[무엇이 기준인가]
- 값, 식, 화면 문구, 화면 구성은 설계서가 기준이다.
- 일의 범위와 순서, 끝나는 조건은 프롬프트가 기준이다.
- 둘이 서로 다르거나 설계서 안에서 앞뒤가 맞지 않으면 고르지 말고 멈춰서 어디가 다른지 보고한다.

[만드는 것]
- 준비: 지구·달 수업들이 함께 쓸 공통 모형 src/earth-moon.js
- 1단계: 탐사 수업 moonPhases. 날짜 하나로 궤도 그림과 보조 창을 움직인다. 보기는 셋(모양, 뜨는 때, 같은 면)이다. 두 날을 기록해 일지의 미션 moon-phases에서 비교한다.
- 2단계: 일반 비행 장면에서 달 무늬의 한가운데가 언제나 지구를 향하게 한다.

[고정 수치] 설계서에서 옮긴 값이다. 이 값과 다른 결과가 나오면 코드가 틀린 것이다.
- 모형 판 이름 earth-moon-v1. 항성월 27.3217일, 항성년 365.256일, 삭망월 29.5306일(두 값에서 계산한다), 달이 뜬 뒤 다시 뜰 때까지 24.8412시간.
- 날짜는 삭에서 센 0~29.5일이고 눈금은 0.1일이다. 재생은 1초에 1일이다. 장면 날짜는 [0, 3.7, 7.4, 14.8, 22.1, 25.8]이고 차례로 삭, 초승달, 상현달, 보름달, 하현달, 그믐달이다.
- 벌어진 각 E = 360 × (day mod 29.5306) ÷ 29.5306. 밝게 보이는 부분 = (1 − cos E) ÷ 2. 달에서 본 지구의 밝은 부분 = (1 + cos E) ÷ 2.
- 뜨는 시각 = (6 + E ÷ 15) mod 24, 남쪽 하늘 가장 높이 = (12 + E ÷ 15) mod 24, 지는 시각 = (18 + E ÷ 15) mod 24. 지구 그림자 방향과 벌어진 각 = abs(180 − E).
- 7.4일째: 벌어진 각 90.2°, 밝게 보이는 부분 0.5018(화면에는 50%), 12시에 떠서 0시에 진다, 그림자 방향과 89.8°. 14.8일째: 180.4°, 100%, 18시에 떠서 6시에 진다, 그림자 방향과 0.4°.
- 모양 이름표: 밝게 보이는 부분이 3% 미만이면 삭, 97% 이상이면 보름달, 45% 이상 55% 이하이면 상현달(차오를 때)이나 하현달(기울 때).
- 궤도 그림: viewBox 0 0 300 300, 궤도 중심 (158, 150), 반지름 100. 해는 왼쪽이고 달은 시계 반대 방향으로 돈다. 삭 왼쪽, 상현 아래, 보름 오른쪽, 하현 위. 달의 자리는 (158 − 100 cos E, 150 + 100 sin E).
- 지구에서 본 달은 차오를 때 오른쪽이 밝다. 달에서 본 지구는 달이 차오를 때 왼쪽이 밝다.
- 수업은 언제나 "모양" 보기, 7.4일째, 그림자 꺼짐, 멈춤으로 열린다.
- 미션 moon-phases: 서로 다른 날의 기록 둘, 밝게 보이는 부분의 차 0.4 이상. 정답은 보기 1(0부터 센다).
- 2단계: 달 몸체의 고정 회전 MOON_NEAR_SIDE_YAW = Math.PI.

[절대 규칙]
R1. src/earth-moon.js는 설계서 "달 모형" 절의 기준 구현 그대로다. 식과 상수를 바꾸지 않는다. 화면 부품과 다른 모듈은 이 모듈의 함수를 불러 쓰고, 같은 식을 다시 쓰지 않는다.
R2. 수업은 자기 날짜 하나로 화면 전체를 정한다. 화면과 계산에 난수를 쓰지 않는다(기록의 id는 예외다). 전역 시계(simOrbit, simSpin), 배속, 선택한 천체를 바꾸지 않는다.
R3. 지금 있는 수업, 관측, 미션, 일지 기록은 그대로 동작해야 한다. 기존 시험과 검수 스크립트, docs/qa의 기존 기록, 설계서 파일은 프롬프트가 이름을 부른 것만 고친다.
R4. 1단계(P02~P07)에서는 ?capture&t=3&solar=off의 네 장면(전체, 달 주야 경계, 토성, 태양 세부) 해시가 P01의 기준과 같아야 한다. 기준을 바꾸는 것은 P08뿐이다.
R5. 새 의존성을 더하지 않는다. package.json과 package-lock.json은 그대로다. 검수에 쓰는 Playwright와 Chromium은 저장소 밖에 둔다.
R6. 수업 화면은 SVG와 DOM으로만 그린다. three.js 렌더러와 그림 파일을 쓰지 않는다.
R7. 화면 글자는 설계서 "화면 문구" 절의 문구만 쓴다. 새 문구를 지어내지 않는다. 수업 패널의 문구는 moon-phases-texts.ts에, 미션과 일지의 문구는 journal-texts.ts에 둔다. 말투는 해요체다.
R8. 기록은 kind 'education_model', version 1, modelVersion 'earth-moon-v1'이다. 기록에는 모형의 값을 그대로 담고, 반올림은 화면에서만 한다. 검사 함수는 저장된 날짜로 다시 계산해 값이 같은지 본다.
R9. 누를 수 있는 것은 44×44 CSS px 이상이고 가로 넘침이 없다. 모든 조작을 키보드로 할 수 있다. 패널은 대화상자로 포커스를 가두고, Esc로 닫으면 들어올 때 누른 단추로 포커스가 돌아간다. 동작 줄이기 설정에서는 재생 단추 대신 "다음 장면"을 둔다.
R10. 받은 프롬프트의 일만 한다. 다음 프롬프트의 일을 미리 하지 않는다. 커밋과 가지 합치기는 내가 요청할 때만 한다.
R11. 설계서의 행 번호는 커밋 8c50527의 것이다. 줄이 밀렸으면 함수와 상수의 이름으로 찾는다. 수성·금성 수업(venusPhases, planetDay)이 이미 들어와 있으면 같은 자리에 줄을 더하기만 하고 그쪽 코드는 고치지 않는다.
R12. 설계서와 프롬프트에 없는 결정이 필요하면 멈추고 묻는다.
R13. 일이 끝났다는 것은 npm run check(시험, 타입 검사, 빌드)가 통과했다는 뜻이다.

[보고 양식] 프롬프트를 끝낼 때마다 이 순서로 보고한다.
1. 만든 파일과 고친 파일(고친 자리는 함수나 상수 이름으로)
2. npm run check 결과(Node 시험 수, Vitest 시험 수, 실패 수, 타입 검사, 빌드)
3. 설계서나 프롬프트와 다르게 한 곳과 그 이유(없으면 "없음")
4. 내가 화면에서 확인할 것
5. git status

[확인 질문] 각각 한두 문장으로 답하라.
Q1. 7.4일째의 벌어진 각과 밝게 보이는 부분은 얼마인가? 그날 달은 몇 시에 떠서 몇 시에 지는가?
Q2. 궤도 그림에서 상현달은 어느 쪽에 그려지는가? "지구에서 본 달" 창에서는 어느 쪽이 밝은가?
Q3. 0일에서 재생을 누르면 며칠째에 멈추는가? 얼마나 걸리는가?
Q4. 초승달(3.7일)과 상현달(7.4일) 기록 두 개로 미션을 풀 수 있는가? 까닭은 무엇인가?
Q5. 기록에 밝게 보이는 부분을 0.50으로 반올림해서 담아도 되는가? 까닭은 무엇인가?
Q6. 수업 화면은 무엇으로 그리는가? 쓰면 안 되는 것은 무엇인가?
Q7. P05를 끝낸 뒤 ?capture&t=3&solar=off의 달 주야 경계 장면 해시가 P01의 값과 달라졌다. 무엇을 뜻하고 무엇을 해야 하는가?
Q8. 미션에서 "지구 그림자가 가린다"를 고른 학생에게 보이는 되짚기 문구는 두 기록의 무엇을 견주게 하는가? 그 말이 어느 두 기록에도 참인 까닭은 무엇인가?
Q9. 수성·금성 수업이 이미 들어와 있어 activity-routing.test.ts의 수업 천체 목록이 기준 커밋과 다르다. 이 작업에서는 그 목록을 어떻게 고치는가?
Q10. 2단계에서 고치는 것은 무엇이고, 달의 밝은 쪽은 달라지는가?
```

### 정답표

| 질문 | 정답 | 근거 |
| --- | --- | --- |
| Q1 | 90.2°, 50%(0.5018). 12시에 떠서 0시에 진다 | 설계서 "달 모형" 절의 날짜별 값 |
| Q2 | 아래쪽에 그려진다. 창에서는 오른쪽이 밝다 | "달 모형" 절의 좌표와 부호 |
| Q3 | 3.7일째(초승달)에서 멈춘다. 약 3.7초 걸린다 | "화면과 조작" 절의 조작과 재생 |
| Q4 | 풀 수 없다. 밝게 보이는 부분의 차가 0.35라서 0.4에 못 미친다. `moonPhasesContrast` 문구가 나온다 | "기록, 미션, 일지" 절 |
| Q5 | 안 된다. 기록에는 모형의 값을 그대로 담는다. 검사 함수가 같은 날짜로 다시 계산해 1e-9 안에서 견주기 때문이다 | R8 |
| Q6 | SVG와 DOM으로 그린다. three.js 렌더러와 그림 파일을 쓰면 안 된다 | R6 |
| Q7 | R4를 어긴 것이다. 수업이 일반 비행 장면이나 전역 상태를 건드렸다는 뜻이므로, 멈추고 원인을 찾아 되돌린다. 기준을 바꿀 수 있는 것은 P08뿐이다 | R4 |
| Q8 | "지구 그림자 방향과 벌어진 각"을 견주게 한다. 모형에서 밝게 보이는 부분은 (1 + cos(그 각)) ÷ 2라서, 그림자 쪽에 가까울수록 언제나 더 많이 보인다 | "기록, 미션, 일지" 절 |
| Q9 | 지금 있는 목록을 그대로 두고 `'earth'` 바로 뒤에 `'moon'`만 더한다. 다른 천체의 줄은 고치지 않는다 | R11 |
| Q10 | 달 몸체의 회전, 곧 무늬의 방향만 고정한다. 밝은 쪽은 해의 자리에서 오므로 달라지지 않는다 | 설계서 "비행 장면 고침" 절 |

## P01 · W00 기준 확보

기능을 고치기 전에 지금 상태를 기록해 두는 단계다. 여기서 구한 네 장면의 해시가 뒤의 모든 회귀 검사의 기준이 된다.

```text
[P01 · W00 기준 확보] [점검]
P00 규칙을 지킨다. 이번에는 기능 코드를 고치지 않는다. 검사 스크립트 하나와 기록 하나만 만든다.

1) 상태 확인
- git status가 깨끗한지 본다. 깨끗하지 않으면 멈추고 보고한다.
- git log -1 --format=%H가 8c50527d81a5cb1f3317c91704cfdf692df3a948인지 본다. 그 뒤에 설계서를 넣은 커밋만 있으면 괜찮다. 다른 커밋이 더 있으면 보고에 "기준 커밋과 다르다"고 적고 계속한다. 이때는 설계서의 행 번호 대신 함수와 상수의 이름으로 찾는다.
- docs/moon-phases-design.ko.md가 있고 "문서 정보"에 v1.0이 적혀 있는지 본다. 아니면 멈춘다.
- 지금 가지에서 가지 moon-phases-stage1을 만든다.

2) 기존 검사
- npm run check를 돌리고 Node 시험 수, Vitest 시험 수, 실패 수, 타입 검사와 빌드 결과를 적는다. 실패가 있으면 멈추고 보고한다.

3) scripts/moon-phases-baseline-qa.mjs
- scripts/solar-wind-regression-qa.mjs의 앞부분을 본으로 삼는다. Playwright를 불러오는 방식과 window.__renderer를 가로채 프레임을 직접 돌리는 방식이 거기 있다. scripts/mercury-venus-baseline-qa.mjs가 이미 있으면 그것을 본으로 삼아도 된다. 그 파일은 고치지 않는다.
- 환경 변수: QA_URL(기본 http://127.0.0.1:4196), QA_OUTPUT_DIR(기본 /tmp/moon-phases-baseline), PLAYWRIGHT_MODULE, CHROMIUM_EXECUTABLE. 실행 예를 파일 맨 위 주석에 적는다.
- Playwright와 Chromium은 저장소 밖에 설치한다(R5). package.json과 package-lock.json이 바뀌면 안 된다.
- npm run build 뒤 npm run preview -- --port 4196 --strictPort로 띄운 빌드에서 잰다.
- 화면 1440×900, 배율 1. ?capture&t=3&solar=off로 열고 __views.home(), __views.moon(), __views.saturn(), __views.sun()을 차례로 부른다. 장면마다 __seek(3)을 한 뒤 렌더러의 gl.readPixels로 읽은 RGBA의 SHA-256을 구한다. docs/solar-activity-acceptance.ko.md의 QA-08과 같은 방식이다.
- 같은 창에서 네 장면을 한 번 더 구해 두 번의 값이 같은지 본다.
- 인자 없이 실행하면 결과를 QA_OUTPUT_DIR/report.json에 쓴다. 모양은 { commit, date, browser, viewport, check: { node, vitest, failed }, hashes: { home, moon, saturn, sun }, repeatable, limitations }다. check의 값은 2)에서 적은 것을 넣는다.
- --compare <report.json 경로>를 주면 지금 빌드의 네 해시를 그 파일의 hashes와 견준다. 장면마다 같음/다름을 찍고, 하나라도 다르면 0이 아닌 코드로 끝난다.
- --allow moon,home처럼 장면 이름을 주면 그 장면은 달라도 실패로 치지 않고 "달라짐(허용)"으로 찍는다. P08이 이 기능을 쓴다.

4) 기존 검수
- scripts/panel-ux-browser-qa.mjs와 scripts/exploration-browser-qa.mjs를 고치기 전 상태에서 돌려 통과하는지 본다. 실패하면 고치지 말고 실패한 항목을 limitations에 적는다.

5) 기록
- 이번 실행의 report.json을 docs/qa/moon-phases/baseline/report.json으로 둔다.
- 저장소 인수 문서(docs/free-flight-acceptance.ko.md, docs/solar-activity-acceptance.ko.md)에 적힌 해시와 같은지는 limitations에 참고로만 적는다. 브라우저와 그래픽 환경이 다르면 다를 수 있고, 달라도 실패가 아니다.

끝나는 조건
- report.json에 네 해시가 있고 repeatable이 true다.
- git status에 새 파일 둘(scripts/moon-phases-baseline-qa.mjs, docs/qa/moon-phases/baseline/report.json)만 있다.
보고: P00 보고 양식에 더해, 실행한 명령과 네 해시의 앞 12자리, 두 기존 검수의 결과를 적는다.
```

### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 실패가 0이다. Node 시험 수와 Vitest 시험 수를 진행 기록표에 적어 둔다.
- [ ] T2. `docs/qa/moon-phases/baseline/report.json`을 열면 `hashes`에 값 네 개, `repeatable`에 `true`가 있다.
- [ ] T3. `git status`에 새 파일 둘만 있다. `package.json`과 `package-lock.json`은 바뀌지 않았다.
- [ ] T4. 보고에 "기준 커밋과 다르다"가 있으면 진행 기록표에 적어 둔다. 뒤 프롬프트에서 행 번호가 어긋날 수 있다.

## P02 · W01 공통 모형

화면이 바뀌지 않는 단계다. 지구·달 수업들이 함께 쓸 계산을 그대로 옮기고 시험으로 고정한다. 프롬프트가 길지만 뒤쪽 두 덩어리는 AI가 그대로 파일로 만들 내용이다.

```text
[P02 · W01 공통 모형] [그대로]
P00 규칙을 지킨다. 이번에는 아래 세 파일만 만든다. 다른 파일은 고치지 않는다.

1) src/earth-moon.js
- 설계서 "달 모형: 식, 상수, 시계" 절의 "기준 구현" 코드 블록을 한 글자도 바꾸지 않고 옮긴다. 옮긴 뒤 설계서의 코드 블록과 견주어 차이가 없는지 확인한다. 파일 끝의 줄바꿈 하나는 괜찮다.

2) src/earth-moon.d.ts
- 아래 "=== src/earth-moon.d.ts ===" 줄과 "=== 끝 ===" 줄 사이의 내용을 그대로 파일로 만든다.

3) tests/earth-moon.test.js
- 아래 "=== tests/earth-moon.test.js ===" 줄과 "=== 끝 ===" 줄 사이의 내용을 그대로 파일로 만든다.

4) npm test를 돌린다. 새 시험 아홉 묶음("1. 주기"부터 "9. 겉보기 지름과 한 묶음 값"까지)이 통과해야 한다. 실패하면 코드를 고치지 말고 실패한 묶음과 메시지를 보고한다(R1).

5) 타입 선언을 확인한다. 임시 파일 src/exploration/__earth-moon-typecheck.ts를 만들어 '../earth-moon.js'에서 moonPhaseSample, moonPhaseId, EARTH_MOON_MODEL_VERSION, MOON_NEAR_SIDE_YAW와 타입 MoonPhaseId, MoonPhaseSample을 불러와 한 번씩 쓴다. npm run typecheck가 통과하면 임시 파일을 지운다.

6) npm run check를 통과시킨다. 아직 어디서도 이 모듈을 쓰지 않으므로 화면은 그대로다.

끝나는 조건
- git status에 새 파일 셋만 있다.
- Node 시험 수가 P01 때보다 9 많다.
보고: P00 보고 양식.

=== src/earth-moon.d.ts ===
export type MoonPhaseId =
  | 'new' | 'waxing-crescent' | 'first-quarter' | 'waxing-gibbous'
  | 'full' | 'waning-gibbous' | 'last-quarter' | 'waning-crescent';

export interface MoonPhaseSample {
  day: number;
  cycleDay: number;
  elongationDeg: number;
  litFraction: number;
  earthLitFraction: number;
  waxing: boolean;
  phase: MoonPhaseId;
  riseHour: number;
  transitHour: number;
  setHour: number;
  nightVisibleHours: number;
  nearSideLocalHour: number;
  antiSolarDeg: number;
  direction: { x: number; y: number };
}

export const EARTH_MOON_MODEL_VERSION: 'earth-moon-v1';
export const SIDEREAL_MONTH_DAYS: number;
export const SIDEREAL_YEAR_DAYS: number;
export const SYNODIC_MONTH_DAYS: number;
export const LUNAR_DAY_HOURS: number;
export const MOON_DISTANCE_KM: number;
export const MOON_RADIUS_KM: number;
export const EARTH_RADIUS_KM: number;
export const MOON_NEAR_SIDE_YAW: number;

export function cycleDay(day: number): number;
export function elongationDeg(day: number): number;
export function dayOfElongation(elongation: number): number;
export function litFraction(elongation: number): number;
export function earthLitFraction(elongation: number): number;
export function moonRiseHour(elongation: number): number;
export function moonTransitHour(elongation: number): number;
export function moonSetHour(elongation: number): number;
export function nightVisibleHours(elongation: number): number;
export function nearSideLocalHour(elongation: number): number;
export function antiSolarSeparationDeg(elongation: number): number;
export function apparentDiameterDeg(radiusKm: number, distanceKm: number): number;
export function moonDirection(elongation: number): { x: number; y: number };
export function moonPhaseId(elongation: number): MoonPhaseId;
export function moonPhaseSample(day: number): MoonPhaseSample;
=== 끝 ===

=== tests/earth-moon.test.js ===
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/earth-moon.js';

const near = (actual, expected, tolerance, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);
const S = M.SYNODIC_MONTH_DAYS;

test('1. 주기: 삭망월은 항성월과 항성년에서 나온다', () => {
  assert.equal(M.EARTH_MOON_MODEL_VERSION, 'earth-moon-v1');
  near(S, 29.5306, 5e-5, '삭망월');
  near(M.LUNAR_DAY_HOURS, 24.8412, 5e-5, '다시 뜰 때까지');
  near((M.LUNAR_DAY_HOURS - 24) * 60, 50.47, 0.005, '늦어지는 분');
  near(M.elongationDeg(M.SIDEREAL_MONTH_DAYS), 333.07, 0.005, '항성월 뒤의 벌어진 각');
  near(S - M.SIDEREAL_MONTH_DAYS, 2.209, 0.0005, '모자란 날수');
  near(360 * M.SIDEREAL_MONTH_DAYS / M.SIDEREAL_YEAR_DAYS, 26.93, 0.005, '그동안 지구가 간 각');
});

test('2. 벌어진 각: 네 위상과 접기', () => {
  near(M.elongationDeg(0), 0, 1e-12);
  near(M.elongationDeg(S / 4), 90, 1e-9);
  near(M.elongationDeg(S / 2), 180, 1e-9);
  near(M.elongationDeg(3 * S / 4), 270, 1e-9);
  near(M.elongationDeg(S + 1), M.elongationDeg(1), 1e-9);
  near(M.elongationDeg(-1), M.elongationDeg(S - 1), 1e-9);
  near(M.dayOfElongation(90), S / 4, 1e-12);
  for (let d = 0; d < S; d += 0.37) near(M.dayOfElongation(M.elongationDeg(d)), d, 1e-9);
});

test('3. 밝은 부분: 달과 지구의 값은 더해서 1', () => {
  near(M.litFraction(0), 0, 1e-12); near(M.litFraction(90), 0.5, 1e-12);
  near(M.litFraction(180), 1, 1e-12); near(M.litFraction(270), 0.5, 1e-12);
  near(M.litFraction(45), 0.146447, 1e-6); near(M.litFraction(135), 0.853553, 1e-6);
  for (let e = 0; e < 360; e += 7) near(M.litFraction(e) + M.earthLitFraction(e), 1, 1e-12);
  for (let e = 1; e < 180; e += 1) assert.ok(M.litFraction(e) > M.litFraction(e - 1), '차오를 때는 늘어난다');
  for (let e = 181; e < 360; e += 1) assert.ok(M.litFraction(e) < M.litFraction(e - 1), '기울 때는 줄어든다');
});

test('4. 뜨고 지는 시각: 표와 하루 차이', () => {
  const table = [[0, 6, 12, 18], [45, 9, 15, 21], [90, 12, 18, 0], [135, 15, 21, 3],
    [180, 18, 0, 6], [225, 21, 3, 9], [270, 0, 6, 12], [315, 3, 9, 15]];
  for (const [e, rise, transit, set] of table) {
    near(M.moonRiseHour(e), rise, 1e-9, `뜸 ${e}`);
    near(M.moonTransitHour(e), transit, 1e-9, `가장 높이 ${e}`);
    near(M.moonSetHour(e), set, 1e-9, `짐 ${e}`);
  }
  near((M.moonRiseHour(M.elongationDeg(8)) - M.moonRiseHour(M.elongationDeg(7))) * 60, 1440 / S, 1e-6, '하루 차이');
  near(1440 / S, 48.76, 0.005);
});

test('5. 밤에 볼 수 있는 시간: 식과 직접 센 값이 같다', () => {
  near(M.nightVisibleHours(0), 0, 1e-12); near(M.nightVisibleHours(90), 6, 1e-12);
  near(M.nightVisibleHours(180), 12, 1e-12); near(M.nightVisibleHours(270), 6, 1e-12);
  for (let e = 0; e < 360; e += 15) {
    let minutes = 0;
    for (let m = 0; m < 1440; m++) {
      const hour = m / 60 + 1 / 120;
      const night = hour < 6 || hour >= 18;
      const up = ((hour - M.moonRiseHour(e) + 24) % 24) < 12;
      if (night && up) minutes++;
    }
    near(minutes / 60, M.nightVisibleHours(e), 0.02, `벌어진 각 ${e}`);
  }
});

test('6. 모양 이름표: 경계와 장면 날짜', () => {
  const at = lit => Math.acos(1 - 2 * lit) * 180 / Math.PI;
  assert.equal(M.moonPhaseId(at(0.029)), 'new'); assert.equal(M.moonPhaseId(at(0.031)), 'waxing-crescent');
  assert.equal(M.moonPhaseId(at(0.449)), 'waxing-crescent'); assert.equal(M.moonPhaseId(at(0.451)), 'first-quarter');
  assert.equal(M.moonPhaseId(at(0.549)), 'first-quarter'); assert.equal(M.moonPhaseId(at(0.551)), 'waxing-gibbous');
  assert.equal(M.moonPhaseId(at(0.969)), 'waxing-gibbous'); assert.equal(M.moonPhaseId(at(0.971)), 'full');
  assert.equal(M.moonPhaseId(360 - at(0.969)), 'waning-gibbous'); assert.equal(M.moonPhaseId(360 - at(0.5)), 'last-quarter');
  assert.equal(M.moonPhaseId(360 - at(0.2)), 'waning-crescent'); assert.equal(M.moonPhaseId(359.9), 'new');
  const scenes = [[0, 'new'], [3.7, 'waxing-crescent'], [7.4, 'first-quarter'], [14.8, 'full'], [22.1, 'last-quarter'], [25.8, 'waning-crescent']];
  for (const [day, id] of scenes) assert.equal(M.moonPhaseSample(day).phase, id, `${day}일`);
  assert.equal(M.moonPhaseSample(11.1).phase, 'waxing-gibbous'); assert.equal(M.moonPhaseSample(18.5).phase, 'waning-gibbous');
});

test('7. 방향: 삭은 해 쪽, 상현은 아래, 시계 반대 방향', () => {
  const a = M.moonDirection(0), b = M.moonDirection(90), c = M.moonDirection(180), d = M.moonDirection(270);
  near(a.x, -1, 1e-12); near(a.y, 0, 1e-12); near(b.x, 0, 1e-12); near(b.y, -1, 1e-12);
  near(c.x, 1, 1e-12); near(c.y, 0, 1e-9); near(d.x, 0, 1e-9); near(d.y, 1, 1e-12);
  for (let e = 0; e < 360; e += 10) {
    const p = M.moonDirection(e), q = M.moonDirection(e + 1);
    near(Math.hypot(p.x, p.y), 1, 1e-12);
    assert.ok(p.x * q.y - p.y * q.x > 0, '시계 반대 방향');
  }
});

test('8. 그림자 방향과 앞면의 시각', () => {
  near(M.antiSolarSeparationDeg(0), 180, 1e-12); near(M.antiSolarSeparationDeg(90), 90, 1e-12);
  near(M.antiSolarSeparationDeg(180), 0, 1e-12); near(M.antiSolarSeparationDeg(270), 90, 1e-12);
  for (let e = 0; e < 360; e += 5) {
    near(M.litFraction(e), (1 + Math.cos(M.antiSolarSeparationDeg(e) * Math.PI / 180)) / 2, 1e-12);
  }
  near(M.nearSideLocalHour(0), 0, 1e-12); near(M.nearSideLocalHour(90), 6, 1e-12);
  near(M.nearSideLocalHour(180), 12, 1e-12); near(M.nearSideLocalHour(270), 18, 1e-12);
});

test('9. 겉보기 지름과 한 묶음 값', () => {
  const moon = M.apparentDiameterDeg(M.MOON_RADIUS_KM, M.MOON_DISTANCE_KM);
  const earth = M.apparentDiameterDeg(M.EARTH_RADIUS_KM, M.MOON_DISTANCE_KM);
  near(moon * 60, 31.08, 0.01, '달(분)'); near(earth, 1.899, 0.001, '지구(도)'); near(earth / moon, 3.667, 0.001, '비');
  near(M.MOON_DISTANCE_KM / (2 * M.EARTH_RADIUS_KM), 30.17, 0.005, '지구 지름 몇 개');
  assert.equal(M.MOON_NEAR_SIDE_YAW, Math.PI);
  const s = M.moonPhaseSample(7.4);
  near(s.elongationDeg, 90.211, 0.001); near(s.litFraction, 0.50184, 1e-5); near(s.earthLitFraction, 0.49816, 1e-5);
  near(s.riseHour, 12.014, 0.001); near(s.transitHour, 18.014, 0.001); near(s.setHour, 0.014, 0.001);
  near(s.nightVisibleHours, 6.014, 0.001); near(s.nearSideLocalHour, 6.014, 0.001); near(s.antiSolarDeg, 89.789, 0.001);
  assert.equal(s.waxing, true); assert.equal(s.phase, 'first-quarter');
  near(s.direction.x, 0.0037, 0.0001); near(s.direction.y, -1, 0.0001);
});
=== 끝 ===
```

### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고, Node 시험 수가 P01 때보다 9 많다.
- [ ] T2. `git status`에 새 파일 셋(`src/earth-moon.js`, `src/earth-moon.d.ts`, `tests/earth-moon.test.js`)만 있다. 임시 파일이 남아 있지 않다.
- [ ] T3. 터미널에서 아래 줄을 실행하면 `first-quarter 50% 90.2 29.5306 full`이 나온다.
- [ ] T4. 확인이 끝나면 커밋을 맡긴다. 가지는 합치지 않고 P03으로 간다.

```text
node -e "import('./src/earth-moon.js').then(m=>{const s=m.moonPhaseSample(7.4);console.log(s.phase,Math.round(s.litFraction*100)+'%',s.elongationDeg.toFixed(1),m.SYNODIC_MONTH_DAYS.toFixed(4),m.moonPhaseSample(14.8).phase)})"
```

## P03 · W10 수업의 계산과 기록 계약

화면 없이 시험만으로 끝나는 단계다. 날짜 하나를 넣으면 화면에 나올 값, 글자, 좌표가 모두 정해지게 만든다.

```text
[P03 · W10 수업의 계산과 기록 계약] [만들기]
P00 규칙을 지킨다. 설계서의 "화면과 조작" 가운데 "조작과 재생", "그림을 그리는 규칙", "기록, 미션, 일지" 가운데 "기록의 데이터 계약", "화면 문구"를 먼저 읽는다. src/earth-moon.js가 있는지 확인한다.
이번에 만드는 파일은 셋(moon-phases-texts.ts, moonPhases.ts, moonPhases.test.ts)이고, 고치는 파일은 types.ts 하나다. 화면 부품은 만들지 않는다.

1) src/exploration/moon-phases-texts.ts
- MOON_PHASES_TEXT를 내보낸다. 문구는 설계서 "화면 문구" 절의 "패널에 늘 보이는 글자", "안내 문구"와 그 아래의 도움말 표, "알림 문구", "과학 설명", "자료 카드와 그 밖의 문구" 그대로다. 미션과 일지의 문구는 이번에 넣지 않는다(P06의 일이다).
- 안내 문구의 키는 표의 위에서부터 guideShadowFull, guideShadow, guideNew, guideFull, guideShape, guideSkyNew, guideSky, guideFace다.
- 알림 문구의 키는 표의 위에서부터 noticeFirst, noticeMore, noticeReady, noticeSession, noticeFailed, noticeDuplicate, noticeNeedTwo, noticeNeedContrast다.
- 나머지 키는 뜻이 드러나게 네가 정한다. { } 자리에 값이 들어가는 문구는 값을 받아 문자열을 돌려주는 함수로 둔다. 결과 문자열은 설계서의 예와 글자까지 같아야 한다.

2) src/exploration/types.ts
- Measurement에 moonPhases?: MoonPhasesMeasurement를 더한다. 타입은 import type으로 가져온다. MissionId는 이번에 고치지 않는다.

3) src/exploration/moonPhases.ts
React와 DOM을 쓰지 않는 순수 모듈이다. 계산은 '../earth-moon.js'의 함수를 불러 쓴다(R1).
- MOON_DAY_MIN = 0, MOON_DAY_MAX = 29.5, MOON_DAY_STEP = 0.1, MOON_PLAY_DAYS_PER_SECOND = 1, MOON_START_DAY = 7.4
- MOON_PHASE_STEPS: 장면 여섯 개의 { id, day }. id는 new, waxing-crescent, first-quarter, full, last-quarter, waning-crescent다. day는 dayOfElongation(0, 45, 90, 180, 270, 315)을 0.1일로 반올림한 값이다. 숫자를 직접 적지 말고 계산해서 만든다.
- MOON_PHASE_NAMES: new 삭, waxing-crescent 초승달, first-quarter 상현달, waxing-gibbous 차오르는 볼록한 달, full 보름달, waning-gibbous 기우는 볼록한 달, last-quarter 하현달, waning-crescent 그믐달
- snapMoonDay(day): 0.1일 눈금으로 반올림하고 0~29.5로 가둔다. 숫자가 아니면 0.
- nextMoonStepDay(day): day보다 큰 첫 장면 날짜. 없으면 29.5.
- advanceMoonDay(day, dtSeconds, stopDay) → { day, done }
  · dtSeconds는 0~0.1로 자른다. next = day + dt × 1.
  · next가 stopDay 이상이면(부동소수 오차 1e-9를 봐준다) { day: stopDay, done: true }. 아니면 { day: next, done: false }.
- litPath(R, phaseAngleDeg), moonDisc(R, elongation), earthDisc(R, elongation): 설계서 "밝은 부분의 경로"의 코드 그대로. venusPhases.ts에 litPath가 이미 있으면 그것을 불러 쓰고 여기서는 다시 만들지 않는다.
- 그림의 좌표 함수(부품은 이 함수만 쓴다)
  · orbitPoint(elongation) → { cx: 158 − 100·cos E, cy: 150 + 100·sin E }
  · earthward(elongation) → { x: cos E, y: −sin E }. 화면 좌표에서 달이 지구를 보는 방향이다.
  · seenArc(elongation) → 달 중심을 원점으로 한 반지름 14.5의 반원 경로. earthward 쪽 반원이다.
  · flagPath(elongation) → 달 중심을 원점으로, earthward 쪽으로 19까지 뻗는 세모의 경로. 밑변은 중심에서 10 떨어진 곳에 폭 10.
  · stripX(hour) → 10 + ((hour − 12) mod 24) ÷ 24 × 300
  · moonBand(riseHour) → 달 띠의 [x1, x2] 구간 배열. 폭은 150이다. 오른쪽 끝 310을 넘으면 [[x, 310], [10, 10 + 넘친 만큼]] 두 구간이다.
- MOON_PHASES_SCENARIO = 'moon-phases-v1', MOON_PHASES_SOURCE_IDS = ['moon-phases-nasa', 'nssdc-moon', 'noaa-lunar-day']
- MoonPhasesMeasurement 타입, buildMoonPhasesMeasurement(day), isMoonPhasesMeasurement(value), measureMoonPhases(data): 설계서 "기록의 데이터 계약"의 타입, 규칙, 표 그대로.
  · build는 날짜가 0~29.5의 0.1일 눈금이 아니면 null이다. 삭(0일)도 만들어진다.
  · is는 모양과 version, modelVersion을 확인하고, 같은 날짜로 다시 계산해 elongationDeg, litFraction, riseHour, transitHour, setHour, antiSolarDeg가 1e-9 안에서 같고 phase가 같은지 본다.
  · measure의 values는 [정수 퍼센트]이고, moonPhases 칸에 측정값의 복사본을 담는다.
- 글자 함수
  · formatHour(hour): 10분 단위로 반올림한다. '18시 10분', '0시'처럼 쓴다. 24시가 되면 0시다.
  · formatPercent(fraction): 정수 퍼센트. 0.5018 → '50%'
  · nearSideWord(hour): 22.5 이상이거나 1.5 미만이면 한밤, 4.5 미만 밤, 7.5 미만 해 뜰 무렵, 10.5 미만 오전, 13.5 미만 한낮, 16.5 미만 오후, 19.5 미만 해 질 무렵, 22.5 미만 밤
  · moonStatus(sample, view), moonSpoken(sample, view): 설계서 "상태 한 줄과 낭독 문장" 표의 틀. view는 'shape', 'sky', 'face' 가운데 하나다. 날짜는 소수 첫째 자리까지 적는다.
  · moonGuideKey({ view, phase, shadow }) → 안내 문구의 키 하나. 설계서 "안내 문구" 표를 위에서부터 본다.
  · nightSpanText(sample): 차오를 때 '18시부터 {지는 시각}까지', 기울 때 '{뜨는 시각}부터 6시까지'
  · evidenceCount(recorded) → 0, 1, 2. recorded는 유효한 측정값의 배열이다. 날짜가 다르고 밝게 보이는 부분의 차가 0.4 이상인 쌍이 있으면 2, 기록이 하나라도 있으면 1, 없으면 0.

4) src/exploration/moonPhases.test.ts (vitest). 반드시 넣을 시험:
- MOON_PHASE_STEPS의 day가 [0, 3.7, 7.4, 14.8, 22.1, 25.8]이고, 각 날의 moonPhaseSample(day).phase가 그 id와 같다.
- snapMoonDay: 7.44 → 7.4, −3 → 0, 99 → 29.5, NaN → 0.
- nextMoonStepDay: 0 → 3.7, 7.4 → 14.8, 25.8 → 29.5, 29.5 → 29.5.
- advanceMoonDay: 0일에서 1/30초, 1/60초, 1/120초 걸음으로 stopDay 3.7까지 돌리면 세 경우 모두 day가 정확히 3.7이고 걸린 시간이 3.7초(±0.05)다. (1, 5초, 3.7) → { day: 1.1, done: false }. (3.65, 0.1, 3.7) → { day: 3.7, done: true }.
- litPath(10, 0) === 'M 0 -10 A 10 10 0 0 1 0 10 A 10 10 0 0 1 0 -10 Z'. litPath(10, 180) === 'M 0 -10 A 10 10 0 0 1 0 10 A 10 10 0 0 0 0 -10 Z'.
- 경로의 넓이: 경로 문자열에서 둘째 호의 가로 반지름 rx와 sweep을 읽는다. 넓이 = πR²/2 + (sweep이 1이면 +, 0이면 −) π·rx·R/2. E를 0에서 357까지 3 간격으로 돌려, moonDisc(48, E)의 넓이 ÷ πR²이 litFraction(E)와, earthDisc(48, E)의 넓이 ÷ πR²이 earthLitFraction(E)와 1e-9 안에서 같다. moonDisc의 flip은 E가 180 이상일 때, earthDisc의 flip은 E가 180 미만일 때 참이다.
- orbitPoint(elongationDeg(day)): 0일 (58.0, 150.0), 3.7일 (87.4, 220.8), 7.4일 (158.4, 250.0), 14.8일 (258.0, 149.3), 22.1일 (159.0, 50.0), 25.8일 (87.9, 78.7). 허용 오차 0.1.
- earthward: 0 → (1, 0), 90 → (0, −1), 180 → (−1, 0), 270 → (0, 1). 허용 오차 1e-9.
- stripX: 12 → 10, 18 → 85, 0 → 160, 6 → 235, 9 → 272.5.
- moonBand(그날의 riseHour): 7.4일 [[10.2, 160.2]], 14.8일 [[85.4, 235.4]], 0일 [[235, 310], [10, 85]], 3.7일 [[272.6, 310], [10, 122.6]]. 허용 오차 0.1.
- build와 is: 7.4일은 만들어지고 is를 통과한다. elongationDeg ≈ 90.211, litFraction ≈ 0.50184, antiSolarDeg ≈ 89.789, phase 'first-quarter'. JSON으로 바꿨다가 되돌려도 is를 통과한다. litFraction에 1e-6을 더하거나, phase를 'full'로 바꾸거나, modelVersion을 'earth-moon-v0'으로 바꾸면 false다. 7.44, 29.6, −0.1일은 null이다. 0일은 만들어지고 phase가 'new'다.
- measure(build(7.4)): title '달의 모양', kind 'education_model', scenario 'moon-phases-v1', quality 'valid', unit '%', labels ['밝게 보이는 부분'], values [50], sourceIds가 MOON_PHASES_SOURCE_IDS와 같다. details에 '삭에서 7.4일째', '상현달', '50%', '언제나 절반', '90°', '12시에 떠서 0시에 짐', '교육용 원 궤도 모형'이 있다.
- formatHour: 18.17 → '18시 10분', 0 → '0시', 23.99 → '0시', 12.014 → '12시', 6.83 → '6시 50분'.
- nearSideWord: 0 한밤, 1.5 밤, 4.5 해 뜰 무렵, 7.5 오전, 12 한낮, 13.5 오후, 18 해 질 무렵, 19.5 밤, 22.5 한밤.
- moonStatus(7.4일): shape '7.4일째 · 상현달 · 밝게 보이는 부분 50%', sky '7.4일째 · 상현달 · 12시에 떠서 0시에 져요', face '7.4일째 · 상현달 · 앞면 한가운데는 해 뜰 무렵'. 0일 shape '0.0일째 · 삭 · 밝게 보이는 부분 0%'. 11.1일 shape '11.1일째 · 차오르는 볼록한 달 · 밝게 보이는 부분 86%'.
- moonSpoken(7.4일): shape '7.4일째, 상현달. 지구에서 달의 50퍼센트가 밝게 보입니다. 달은 해에서 90도 벌어져 있습니다.', sky '7.4일째, 상현달. 달은 12시에 떠서 18시에 남쪽 하늘 가장 높이 오르고 0시에 집니다. 밤에 볼 수 있는 시간은 6.0시간입니다.', face '7.4일째, 상현달. 달 앞면의 한가운데는 해 뜰 무렵입니다. 달에서 본 지구는 50퍼센트가 밝게 보입니다.'
- moonGuideKey: (shape, full, 그림자 켬) guideShadowFull. (shape, first-quarter, 켬) guideShadow. (shape, new, 끔) guideNew. (shape, full, 끔) guideFull. (shape, waxing-crescent, 끔) guideShape. (sky, new) guideSkyNew. (sky, full) guideSky. (face, 아무 날) guideFace.
- nightSpanText: 7.4일 '18시부터 0시까지', 22.1일 '0시부터 6시까지', 25.8일 '3시부터 6시까지'.
- evidenceCount: [] → 0, [7.4일] → 1, [3.7일, 7.4일] → 1, [7.4일, 22.1일] → 1, [7.4일, 14.8일] → 2, [3.7일, 7.4일, 14.8일] → 2.

5) npm run check를 통과시킨다.
보고: P00 보고 양식.
```

### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 실패가 0이다. Vitest 시험 수가 늘었다.
- [ ] T2. 보고 3번(다르게 한 곳)이 "없음"이다.
- [ ] T3. `git status`에 새 파일 셋과 고친 파일 하나(`types.ts`)만 있다.
- [ ] T4. `src/exploration/moon-phases-texts.ts`를 열어 `guideShape`가 "달은 언제나 해 쪽 절반이 밝아요. 굵은 테(지구에서 보이는 쪽)와 밝은 절반이 겹치는 만큼만 보여요."인지, `noticeDuplicate`가 "이미 기록한 날이에요. 다른 날을 골라 보세요."인지 본다.

## P04 · W11 수업 등록과 진입

수업의 뼈대를 먼저 등록하는 단계다. 끝나면 달의 추천 단추로 수업에 들어가 날짜를 옮기고, 기록하고, 돌아올 수 있다. 그림은 아직 없다.

```text
[P04 · W11 수업 등록과 진입] [만들기]
P00 규칙을 지킨다. 설계서의 "화면과 조작", "기록, 미션, 일지" 가운데 "기록의 데이터 계약"과 "자료 카드", "코드 구조", "개발 순서"의 W11을 먼저 읽는다. 본보기는 이오 화산 수업이다. ExplorationScreen.tsx의 beginIoVolcano, endIoVolcano, saveIoVolcano와 IoVolcanoPanel.tsx, MarsSunsetPanel.tsx를 읽는다.
이번에는 수업의 뼈대와 들어가는 길까지만 만든다. 그림, 보기 셋, 그림자, 재생, 장면 단추, 과학 설명, 미션 단추는 P05의 일이다. 미션은 P06의 일이다.

1) src/exploration/MoonPhasesPanel.tsx (뼈대)
- 뿌리: <section role="dialog" aria-modal="true" aria-label="달의 모양이 바뀌는 까닭" data-testid="moon-phases-panel">
- 뿌리에 data-view="shape", data-day, data-elongation, data-lit, data-phase, data-rise, data-shadow="false", data-playing="false", data-records를 붙인다. data-day는 소수 첫째 자리, data-lit는 소수 넷째 자리까지 적는다. data-records는 유효한 달 모양 기록의 수다.
- 속성(설계서 "패널이 받는 속성"): onExit, onSave(data, id), records, onJournal, onOpenJournal, journalOpen, returnLabel, reducedMotion
- 화면에 두는 것
  · 머리줄: 제목과 부제, 닫기 단추(data-testid="moon-phases-close", aria-label은 returnLabel)
  · 안내 문구: moonGuideKey로 고른 문구
  · 값 네 줄("모양" 보기의 것): 모양, 밝게 보이는 부분, 햇빛을 받는 부분, 해와 벌어진 각
  · 상태 한 줄: data-testid="moon-phases-status", role="status", moonStatus(sample, 'shape')
  · 날짜 손잡이: data-testid="moon-phases-day", type="range", 0~29.5, 한 칸 0.1. aria-valuetext는 상태 한 줄. 옆에 "7.4일째"처럼 날짜를 적는다.
  · 기록 단추: data-testid="moon-phases-record"
  · 저장 알림: data-testid="moon-phases-save-status", role="status"
  · 일지 열기: data-testid="moon-phases-open-journal", 누르면 onOpenJournal()
  · 돌아가기: data-testid="moon-phases-exit", 글자는 returnLabel
- 처음 날짜는 MOON_START_DAY(7.4)다.
- 기록 단추의 규칙
  · 어느 날이든 기록할 수 있다. 저장 중이면 꺼진다.
  · records에 같은 날짜의 유효한 달 모양 기록이 이미 있으면 저장하지 않고 noticeDuplicate를 보인다.
  · 누르면 buildMoonPhasesMeasurement(day)와 새 id로 onSave를 부른다. id는 crypto.randomUUID()로 만들고, 없으면 'moon-phases-' + 시각 + 난수 문자열로 만든다.
  · 저장 상태는 ready, saving, saved, session, failed다. onSave가 { persistent: false }를 돌려주면 session이다.
  · 저장한 뒤의 알림은 evidenceCount로 고른다. 방금 저장한 기록까지 넣어 2면 noticeReady, 기록이 하나뿐이면 noticeFirst, 그 밖에는 noticeMore다. session이면 noticeSession을, 실패하면 noticeFailed를 보인다.
- 대화상자의 동작은 MarsSunsetPanel과 같다. 열리면 첫 조작에 포커스를 둔다. Tab은 패널 안에서 돈다. Esc는 저장 중이 아니면 onExit를 부른다. journalOpen이 참이면 포커스 가두기와 Esc를 멈춘다.
- 이번에는 시계가 없다. 날짜는 손잡이로만 바뀐다.

2) src/exploration/moonPhases.css
- 패널의 틀만 만든다. 화면을 덮는 고정 위치, 안전 영역(env(safe-area-inset-*)) 여백, 본문의 세로 스크롤, 단추와 손잡이의 최소 크기 44×44. marsSunset.css의 패널 규칙을 본으로 삼고 색과 글꼴은 기존 수업과 맞춘다.

3) src/exploration/catalog.ts
- SOURCES에 자료 카드 셋(moon-phases-nasa, nssdc-moon, noaa-lunar-day)을 더한다. 제목, 제공, 주소, 종류는 설계서 "자료 카드"의 표, 설명은 "화면 문구" 절의 "자료 카드와 그 밖의 문구" 그대로다. nssdc-moon만 종류가 'physical_calculation'이다.
- 달의 features는 고치지 않는다.

4) src/exploration/journal.ts
- saveObservation()의 sourceCatalogVersion에서 날짜를 오늘로 바꾸고 끝 번호를 하나 올린다. 기준 커밋이면 '2026-12-03.v3'의 v3이 v4가 된다.

5) src/exploration/activity-routing.ts
- ClassroomId에 'moonPhases'를 더한다.
- 달 줄을 {bodyId:'moon',label:'달의 모양이 바뀌는 까닭 보기',instrument:'optical',featureId:'day',lesson:'moonPhases'}로 바꾼다.

6) src/exploration/activity-routing.test.ts
- 수업으로 들어가는 천체 목록의 기댓값에서 'earth' 바로 뒤에 'moon'을 더한다. 기준 커밋이면 ['earth','moon','mars','jupiter','io','titan']이 된다.

7) src/exploration/InstrumentPanel.tsx
- onMoonPhases(trigger) 속성을 더한다. body.id === 'moon'이고 장비가 광학 카메라일 때 data-testid="moon-phases-enter" 단추를 보인다. 글자는 "달의 모양 보기"다. 이오 화산 단추(io-volcano-enter, 클래스 inst-earth-enter)와 같은 모양으로 두고, 꺼지는 조건도 같게 한다.

8) src/exploration/ExplorationScreen.tsx (설계서 "ExplorationScreen.tsx에서 고칠 곳" 목록의 1~5번, 7번의 앞 절반, 8~10번)
- MoonPhasesPanel을 lazy()로 불러온다.
- classroom 상태에 'moonPhases'를 더하고 const moonPhases = classroom === 'moonPhases'를 둔다.
- moonEntry(들어올 때의 world와 settings)와 moonTrigger(돌아갈 때 포커스를 줄 단추)를 useRef로 둔다.
- beginMoonPhases(trigger), endMoonPhases(), saveMoonPhases(data, id)를 이오 화산의 세 함수와 같은 틀로 만든다.
  · 들어갈 조건: body.id === 'moon', 비행 위치(flight.sample().bodyId)가 'moon', 장비가 광학 카메라, 다른 수업이 열려 있지 않음, 저장·스캔 중이 아님.
  · saveMoonPhases는 설계서 "기록의 데이터 계약"의 코드대로 쓴다. bodyId 'moon', featureId 'day', instrument 'optical', world는 moonEntry의 것에 viewKind 'fixed'.
- runPendingActivity: triggers에 moonPhases: 'moon-phases-enter'를 더하고, 수업으로 들어가는 분기에 beginMoonPhases(trigger)를 더한다.
- observeFromJournal: 열려 있는 수업을 닫는 줄에 moonPhases면 endMoonPhases()를 더한다. mission === 'moon-phases' 분기 둘은 P06에서 넣는다.
- canPilot(): 조건에 !moonEntry.current를 더한다.
- InstrumentPanel에 onMoonPhases={beginMoonPhases}를 넘긴다.
- 수업 영역에 설계서의 Suspense 블록을 넣는다. 다만 이번에는 onJournal={() => openJournal()}로 둔다.

9) scripts/panel-ux-browser-qa.mjs
- lessons 목록에 ['moon','moon-phases-panel','moon-phases-exit']를 더하고, ordinary 목록에서 ['moon','optical','crater']를 뺀다. 이번에 이 스크립트를 돌릴 필요는 없다.

10) 시험
- moonPhases.test.ts에 더한다: SOURCES에 'moon-phases-nasa', 'nssdc-moon', 'noaa-lunar-day'가 있다. nssdc-moon의 kind가 'physical_calculation'이다. recommendedActivity('moon')의 lesson이 'moonPhases'이고 featureId가 'day'다. getFeature('moon', 'day')가 있다.

11) npm run check를 통과시킨다.
끝나는 조건: 달의 추천 단추 → 수업 뼈대 → 7.4일에서 기록 → 일지에 한 건 → Esc로 돌아오면 추천 단추에 포커스가 있다.
보고: P00 보고 양식.
```

### 확인 항목

`npm run dev`로 연 화면에서 본다.

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 달을 고르면 정보 패널의 큰 단추가 "달의 모양이 바뀌는 까닭 보기"다. 누르면 "달의 모양이 바뀌는 까닭" 화면이 열린다.
- [ ] T3. 처음 화면이 7.4일째다. 모양 상현달, 밝게 보이는 부분 50%, 해와 벌어진 각 90°, 상태 "7.4일째 · 상현달 · 밝게 보이는 부분 50%"가 보인다.
- [ ] T4. 손잡이를 14.8로 옮기면 보름달, 100%, 180°가 보인다. 0으로 옮기면 밝게 보이는 부분이 0%다.
- [ ] T5. 7.4일에서 "이 날 기록하기"를 누르면 "기록했어요. 모양이 뚜렷이 다른 날을 하나 더 기록하세요."가 보인다. 같은 날 다시 누르면 "이미 기록한 날이에요. 다른 날을 골라 보세요."가 보이고 기록은 늘지 않는다.
- [ ] T6. "관측일지 열기"를 누르면 달 기록 한 건이 있다. 기록의 이름은 P06에서 바뀌므로 지금은 지점 이름(낮 쪽 표면)이어도 된다.
- [ ] T7. Esc나 돌아가기 단추를 누르면 들어오기 전 화면으로 돌아오고, 추천 단추에 포커스(테두리)가 있다.
- [ ] T8. 달의 "다른 관측 보기"에서 광학 카메라를 고르면 충돌구 촬영이 전처럼 된다. 그 화면에 "달의 모양 보기" 단추가 있고 누르면 수업이 열린다. 화성의 "푸른 노을 보기"도 전처럼 열린다.

## P05 · W12 수업 화면

뼈대에 그림과 조작을 채우는 단계다. 끝나면 달이 돌면서 모양이 바뀌고, 보기 셋을 오갈 수 있다. 확인할 때 화면 시안을 옆에 열어 둔다.

```text
[P05 · W12 수업 화면] [만들기]
P00 규칙을 지킨다. 설계서의 "화면과 조작", "그림을 그리는 규칙", "화면 문구"를 처음부터 끝까지 읽는다.
이번에는 P04의 뼈대에 그림과 조작을 채운다. 등록과 저장의 코드는 건드리지 않는다. 미션과 일지는 P06의 일이다.

1) src/exploration/earthMoonSvg.tsx
그림 부품 넷을 내보낸다. 좌표와 경로는 moonPhases.ts의 함수만 쓰고, 부품 안에서 식을 다시 쓰지 않는다(R1).
- MoonOrbitDiagram({ sample, view, shadow }): viewBox 0 0 300 300, data-testid="moon-phases-orbit", role="img". aria-label은 "북쪽에서 내려다본 지구와 달. " 뒤에 moonSpoken(sample, view)를 붙인 것이다.
  · 설계서 "궤도 그림" 표의 열네 줄을 표의 좌표대로 그린다. 그리는 순서도 설계서대로다.
  · 달 묶음(g)에 data-testid="moon-phases-moon"과 transform="translate(cx cy)"를 준다.
  · 굵은 테는 data-testid="moon-phases-seen", 주황 표식은 "moon-phases-flag", 그림자 띠는 "moon-phases-shadow-band", 시각 글자 묶음은 "moon-phases-clock", 노란 점은 "moon-phases-observer"다.
  · view가 'shape'이면 굵은 테와 위상 이름 넷을 그리고, shadow가 참이면 그림자 띠와 글자를 그린다.
  · view가 'sky'이면 굵은 테, 시각 글자 넷, 노란 점을 그리고 위상 이름과 "지구" 이름표는 그리지 않는다.
  · view가 'face'이면 주황 표식, 다른 장면 자리의 흐린 달과 표식, 위상 이름 넷을 그리고 굵은 테는 그리지 않는다. 지금 달과 벌어진 각의 차가 14° 안쪽인 장면 자리는 건너뛴다.
  · 조건에 따라 보이지 않는 것은 그리지 않는다(조건부 렌더링). CSS로 숨기지 않는다.
- MoonFromEarth({ sample }): viewBox 0 0 150 150. 어두운 원(중심 (75, 75), 반지름 48) 위에 moonDisc(48, E)를 그린다. 밝은 경로에 data-testid="moon-phases-disc"를 준다.
- EarthFromMoon({ sample }): 같은 자리에 earthDisc(48, E). (132, 132)에 반지름 13.1의 점선 원.
- MoonSkyStrip({ sample }): viewBox 0 0 320 92. 설계서 "보조 창"의 24시간 띠 항목대로 그린다. 달 띠의 구간은 moonBand(), 세로선은 stripX(transitHour)다. 삭이면 띠를 채우지 않고 점선 테두리만 그리며 세로선을 그리지 않는다.
- 색은 설계서 "색과 글자"의 표를 moonPhases.css의 변수로 두고 쓴다. SVG 안 글자는 화면에서 10px 이상이어야 한다. 보조 창 셋도 role="img"이고, aria-label은 그 창 아래의 글자 뒤에 moonSpoken(sample, view)를 붙인 것이다.

2) src/exploration/moonPhases.ts
- moonValueRows(sample, view, shadow) → [이름, 값] 네 쌍. 설계서 "화면 문구" 절의 "값 네 줄" 표대로다. 모양 값은 삭일 때 "삭 (보이지 않음)"이다.
- moonTipText(sample, view, shadow) → 값 네 줄 아래의 도움말. 설계서의 도움말 표대로다. 'shape'은 그림자를 켰을 때만 "그림자 방향과 벌어진 각 {n}°"이고 끄면 빈 문자열이다. 'sky'는 삭이면 삭의 줄, 아니면 nightSpanText를 넣은 줄이다. 'face'는 "같은 면" 줄이다.

3) src/exploration/MoonPhasesPanel.tsx
- 상태는 day, view('shape' | 'sky' | 'face'), shadow, playing, saveState다. 화면의 모든 값과 그림은 moonPhaseSample(day) 하나에서 나온다.
- 뿌리의 data-view, data-shadow, data-playing을 상태대로 바꾼다.
- 머리줄에 과학 설명 단추(data-testid="moon-phases-explain", aria-expanded)를 더한다. 누르면 본문 맨 위에 설계서 "과학 설명"의 세 문단을 펼치고 접는다.
- 보기 단추 셋: data-testid="moon-phases-view-shape", "moon-phases-view-sky", "moon-phases-view-face". aria-pressed. 보기를 바꿔도 날짜, 그림자, 재생은 그대로다.
- 본문의 순서: 안내 문구(moonGuideKey) → 궤도 그림 → 범례 한 줄 → 보조 창과 값 네 줄 → 도움말 → 상태 한 줄. 보조 창 묶음에 data-testid="moon-phases-aux"를 준다.
  · 'shape': MoonFromEarth와 그림자 단추(data-testid="moon-phases-shadow", aria-pressed, 글자는 "지구 그림자 보기"와 "지구 그림자 숨기기"). 다른 보기에서는 이 단추를 그리지 않는다.
  · 'sky': MoonSkyStrip을 가로 전체로 두고 값 네 줄을 그 아래에 둔다. 도움말은 설계서 표의 "뜨는 때" 두 줄 가운데 맞는 것이고, 밤에 볼 수 있는 때는 nightSpanText로 채운다.
  · 'face': EarthFromMoon. 도움말은 설계서 표의 "같은 면" 줄이다.
- 조작 띠(붙박이): 날짜 손잡이와 재생 단추, 장면 단추 여섯, 조작 단추 넷(기록, 미션, 일지, 돌아가기).
  · 장면 단추: data-testid="moon-phases-step-" + id. 누르면 그 날짜로 옮기고 재생을 멈춘다. 지금 날짜가 그 장면 날짜면 aria-pressed="true"다.
  · 재생 단추: data-testid="moon-phases-play", aria-pressed. 누르면 nextMoonStepDay(day)까지 advanceMoonDay로 간다. requestAnimationFrame의 시간 차를 dtSeconds로 넘긴다. 날짜에 직접 더하지 않는다.
  · 재생 중에 다시 누르면 멈추고 snapMoonDay로 날짜를 눈금에 맞춘다. 손잡이, 장면 단추, 기록, 미션을 눌러도 멈춘다. 보기 단추와 그림자 단추는 재생을 멈추지 않는다.
  · 날짜가 29.5면 글자가 "처음부터"다. 누르면 0일로 가서 3.7일까지 재생한다.
  · 탭이 숨겨지거나 journalOpen이 참이 되면 재생을 멈춘다.
  · reducedMotion이면 재생 단추 대신 data-testid="moon-phases-next" 단추("다음 장면")를 둔다. 누르면 nextMoonStepDay(day)로 바로 옮긴다. 29.5일에서는 0일로 간다.
  · 미션 단추: data-testid="moon-phases-mission". evidenceCount(유효한 기록)가 2 미만이면 글자가 "미션 풀기 (기록 {n}/2)"이고, 눌러도 onJournal을 부르지 않는다. 기록이 하나 이하면 noticeNeedTwo를, 둘 이상인데 차가 모자라면 noticeNeedContrast를 보인다. 2면 글자가 "미션 풀기"이고 강조되며 onJournal()을 부른다.
- 상태 한 줄과 손잡이의 aria-valuetext는 moonStatus(sample, view)다. 상태 한 줄은 재생 중에는 aria-live="off", 멈추면 "polite"다. 손잡이는 좌우 화살표로 0.1일, Page Up과 Page Down으로 1일씩 움직인다.
- 재생 중에는 프레임마다 달의 자리, 굵은 테나 표식, 시선, 보조 창, 값 네 줄, 상태 한 줄만 다시 그린다.

4) src/exploration/moonPhases.css
- 설계서 "배치"의 세 구역(머리줄, 스크롤되는 본문, 붙박이 조작 띠)과 "화면 크기별 배치"의 표대로 만든다. 390×844에서 궤도 그림 300×300, 보조 창 150×150. 320×568에서 240×240과 120×120이고 조작 단추 넷은 본문 끝으로 내려간다. 844×390에서는 왼쪽에 궤도 그림(250×250), 오른쪽에 나머지. 1440×900에서는 폭 960까지, 궤도 그림 420×420.
- 장면 단추 줄은 가로로 밀어 보고 줄을 바꾸지 않는다.
- 그림이 300보다 작게 그려지는 화면에서는 SVG 글자 크기를 설계서의 식(10 × 300 ÷ 그림 폭)으로 키운다.

5) src/exploration/moonPhases.test.ts에 더할 시험
- moonValueRows의 값, 장면 여섯 날 차례로. 'shape'의 밝게 보이는 부분: '0%', '15%', '50%', '100%', '51%', '15%'. 'sky'의 뜨는 시각: '6시', '9시', '12시', '18시', '0시', '3시'. 'sky'의 밤에 볼 수 있는 시간: '0.0시간', '3.0시간', '6.0시간', '12.0시간', '6.0시간', '3.0시간'.
- moonValueRows(7.4일, 'face'): ['표식이 향하는 곳', '언제나 지구'], ['앞면 한가운데', '해 뜰 무렵 (6시)'], ['달에서 본 지구', '밝은 부분 50%'], ['달의 하루', '29.5일'].
- moonValueRows(0일, 'shape')의 모양 값이 '삭 (보이지 않음)'이다.
- moonTipText(7.4일, 'shape', true) === '그림자 방향과 벌어진 각 90°'. 그림자를 끄면 ''. moonTipText(7.4일, 'sky', false)는 '밤에는 18시부터 0시까지 볼 수 있어요.'로, moonTipText(0일, 'sky', false)는 '해와 함께 뜨고 져서 보이지 않아요.'로 시작한다.

6) npm run check를 통과시킨다.
보고: P00 보고 양식.
```

### 확인 항목

브라우저의 기기 모드 390×844에서 보고, 화면 시안과 견준다.

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 수업을 열면 달이 궤도의 아래쪽(상현)에 있다. 달의 왼쪽 절반이 밝고, 굵은 테는 지구 쪽인 위쪽 절반이다. "지구에서 본 달" 창은 오른쪽 절반이 밝다.
- [ ] T3. 장면 단추를 차례로 누르면 달이 왼쪽(삭), 왼쪽 아래(초승달), 아래(상현달), 오른쪽(보름달), 위(하현달), 왼쪽 위(그믐달)로 간다. 밝게 보이는 부분이 0%, 15%, 50%, 100%, 51%, 15%다. 하현달의 창은 왼쪽 절반이 밝다.
- [ ] T4. 0일에서 재생을 누르면 달이 시계 반대 방향으로 돌다가 3.7일에서 멈춘다. 약 4초 걸린다. 다시 누르면 7.4일에서 멈춘다.
- [ ] T5. 보름달에서 "지구 그림자 보기"를 켜면 지구 오른쪽으로 검은 띠가 생기고 안내 문구에 "월식"이 나온다. 상현달로 가면 "지금 달은 그림자에서 90° 떨어져 있어요."가 나온다.
- [ ] T6. "뜨는 때" 보기에서 지구 둘레에 정오(왼쪽), 18시(아래), 자정(오른쪽), 6시(위)가 보인다. 상현달에서 달 띠가 정오부터 자정까지이고 값이 12시, 18시, 0시, 6.0시간이다. 날짜를 하루 옮기면 띠가 오른쪽으로 조금 밀린다.
- [ ] T7. "같은 면" 보기에서 주황 표식이 지구 쪽을 가리킨다. 다른 자리의 흐린 표식도 모두 지구를 가리킨다. 보름달에서 "달에서 본 지구"는 거의 어둡고, 삭에서 둥글다.
- [ ] T8. 기록이 하나일 때 미션 단추가 "미션 풀기 (기록 1/2)"이고 눌러도 일지가 열리지 않는다. 7.4일과 14.8일을 기록하면 "미션 풀기"로 바뀐다.
- [ ] T9. 손잡이를 움직이는 동안 궤도 그림이 화면에 남아 있다. 가로 스크롤이 없다. 320×568에서도 그림 안의 글자가 읽힌다.
- [ ] T10. 화면 시안과 나란히 놓고 견준다. 배치, 문구, 달의 자리가 같다.
- [ ] T11. 운영체제의 동작 줄이기를 켜면 재생 단추 자리에 "다음 장면"이 있다.

## P06 · W13 미션과 일지 카드

수업에서 남긴 두 기록을 일지에서 나란히 놓고 결론을 저장하게 하는 단계다. 끝나면 수업 한 차시가 처음부터 끝까지 이어진다.

```text
[P06 · W13 미션과 일지 카드] [만들기]
P00 규칙을 지킨다. 설계서의 "기록, 미션, 일지" 가운데 "미션 moon-phases"와 "일지 화면", "코드 구조"의 "ExplorationScreen.tsx에서 고칠 곳", "화면 문구"의 "미션과 일지"를 먼저 읽는다. 본보기는 타이탄과 목성 미션이다. missions.ts, titanRainComparison.ts, 그리고 JournalPanel.tsx에서 titan과 jupiter가 나오는 모든 줄을 읽는다.
이번에는 미션, 판정, 일지 카드를 만든다. 수업 패널의 그림과 조작은 고치지 않는다(맨 끝의 onJournal 한 줄만 바꾼다).

1) src/exploration/types.ts
- MissionId에 'moon-phases'를 더한다.

2) src/exploration/journal-texts.ts
- MISSION_COPY의 끝에 설계서 "미션 moon-phases"의 코드 블록을 그대로 더한다. 보기 셋의 글자와 순서를 바꾸지 않는다. 정답은 1이다.
- JOURNAL_LABELS에 설계서 "화면 문구" 절 "미션과 일지" 표의 문구를 더한다.
  · 표에 이름이 적힌 여섯: moonPhasesConditions, moonPhasesPair, moonPhasesContrast, moonPhasesReviewShadow, moonPhasesReviewGlow, moonPhasesExplain
  · 나머지 넷의 키: moonPhasesObserve("달의 모양 기록하기"), moonPhasesRecord("달의 모양"), moonPhasesCardFooter("교육용 원 궤도 모형 · 햇빛을 받는 부분은 언제나 절반"), moonPhasesHidden("보이지 않음")

3) src/exploration/moonPhases.ts
- MOON_CONTRAST_MIN = 0.4를 내보내고 evidenceCount가 이 상수를 쓰게 한다. 값과 동작은 그대로다.

4) src/exploration/earthMoonComparison.ts (새 파일)
React를 쓰지 않는 순수 모듈이다.
- moonPhasesOf(record) → MoonPhasesMeasurement | null. bodyId가 'moon', instrument가 'optical', measurement의 kind가 'education_model', quality가 'valid', scenario가 MOON_PHASES_SCENARIO이고 isMoonPhasesMeasurement(measurement.moonPhases)를 통과하면 그 측정값을, 아니면 null을 돌려준다.
- moonPhasesEvidence(a, b) → string | null. 설계서 판정표의 순서대로 본다.
  · 둘 가운데 하나라도 moonPhasesOf가 null이면 T.moonPhasesConditions
  · 두 기록의 날짜가 같으면 T.moonPhasesPair
  · litFraction의 차가 MOON_CONTRAST_MIN보다 작으면 T.moonPhasesContrast
  · 모두 통과하면 null
- suggestedMoonRecords(records) → string[] | null. 유효한 기록 가운데 날짜가 다르고 litFraction의 차가 가장 큰 쌍의 id 둘을 날짜가 이른 것부터 돌려준다. 그 차가 MOON_CONTRAST_MIN보다 작거나 유효한 기록이 둘보다 적으면 null이다.

5) src/exploration/missions.ts
- conditions에 'moon-phases': moonPhasesEvidence를 더한다.
- validateMission()의 목성 되짚기 뒤에 더한다. id가 'moon-phases'일 때 정답이면 reason은 T.submitted + ' ' + T.moonPhasesExplain, 0번을 골랐으면 T.moonPhasesReviewShadow, 2번을 골랐으면 T.moonPhasesReviewGlow다.

6) src/exploration/missions.test.ts
- 이 파일의 pairs 표는 MissionId마다 통과하는 기록 한 쌍을 요구한다. 'moon-phases'에 7.4일과 14.8일의 기록을 더한다. 이 파일의 observation('moon', 'day', 'optical')로 만든 뒤 photo를 없애고, measurement를 measureMoonPhases(buildMoonPhasesMeasurement(날짜)!)!로, evidenceIds를 그 sourceIds로, id를 날짜가 드러나는 값으로 바꾼다. 다른 미션의 쌍과 시험은 고치지 않는다.

7) src/exploration/EarthMoonJournalCards.tsx (새 파일)
- MoonPhaseCard({ record, detail }): moonPhasesOf(record)가 null이면 아무것도 그리지 않는다.
  · 뿌리: <section className="journal-moon-phase" data-testid="journal-moon-phase">
  · SVG viewBox 0 0 120 120, aria-hidden="true". 어두운 원(중심 (60, 60), 반지름 44, 윤곽선 있음) 위에 moonDisc(44, elongationDeg)를 그린다. flip이 참이면 경로를 감싼 g에 scale(-1, 1)을 준다. 색은 설계서 "색과 글자"의 달 색 둘이다.
  · 삭 기록(phase가 'new')은 어두운 원만 그리고 그 아래에 T.moonPhasesHidden을 적는다.
  · 값 여섯 줄: 날짜, 모양, 밝게 보이는 부분, 해와 벌어진 각, 지구 그림자 방향과 벌어진 각, 뜨고 지는 때. record.measurement.details에서 이 이름의 줄을 골라 쓴다.
  · 맨 아래에 T.moonPhasesCardFooter.
- 두 카드가 나란히 놓였을 때 원반의 크기가 같아야 한다. 배치 규칙이 필요하면 journal.css 끝에 .journal-moon-phase로 시작하는 규칙만 더한다. moonPhases.css는 수업 패널과 함께 늦게 불러오므로 일지에서 쓰지 않는다.

8) src/exploration/JournalPanel.tsx (설계서 "일지 화면"의 네 곳)
- nextMissionObservation(): case 'moon-phases'를 더해 { siteId: 'day', label: T.moonPhasesObserve }를 돌려준다.
- featureName(): moonPhasesOf(record)가 있으면 "달의 모양 · 7.4일째 상현달"의 모양으로 돌려준다. 앞머리는 T.moonPhasesRecord, 날짜는 소수 첫째 자리까지, 이름은 MOON_PHASE_NAMES다. 지점 이름을 돌려주는 마지막 줄보다 앞에 둔다.
- RecordDetail
  · const moon = moonPhasesOf(record)와 const moonClassroomRecord = record.bodyId === 'moon' && m?.moonPhases !== undefined를 둔다.
  · 사진 칸의 조건에 !moonClassroomRecord를 더한다.
  · 타이탄, 목성 줄 옆에 더한다: moonClassroomRecord면 moon이 있을 때 <MoonPhaseCard record={record} detail/>, 없을 때 <p>{T.moonPhasesConditions}</p>.
  · moonClassroomRecord면 거리, 배율, 가상 시각 줄을 그리지 않고, moon이 있으면 details 목록도 그리지 않는다. 타이탄, 목성 수업 기록과 같은 조건에 더하면 된다.
- MissionWork
  · const moon = id === 'moon-phases'를 둔다.
  · candidates: moon이면 moonPhasesOf(r)가 있는 기록만, 날짜가 이른 순서로.
  · displayed: moon이면 고른 기록을 날짜가 이른 순서로.
  · 미리 고르기: suggested를 정하는 줄에 moon && direct일 때 suggestedMoonRecords(records)를 더한다.
  · 비교 칸: moon이면 기록마다 <MoonPhaseCard record={r}/>를 보이고 details의 작은 글자 줄은 그리지 않는다. 요약 글은 그대로 둔다.

9) src/exploration/ExplorationScreen.tsx (설계서 목록의 6번과 7번의 뒤 절반)
- observeFromJournal(): 목성, 타이탄의 "수업 안에 머무는" 분기 옆에 if (moonPhases && mission === 'moon-phases') { closeJournal(); return; }을 더한다.
- 같은 함수에서 열려 있는 수업을 닫는 줄 다음, 목성·타이탄 분기 옆에 if (mission === 'moon-phases') { prepareActivity(recommendedActivity('moon')!, {}); return; }을 더한다. 이 줄이 없으면 그 아래의 일반 분기가 이 미션을 중력 실험으로 처리한다.
- MoonPhasesPanel의 onJournal을 () => openJournal('moon-phases')로 바꾼다.

10) src/exploration/earthMoonComparison.test.ts (새 파일, vitest)
- 날짜를 받아 유효한 기록을 만드는 도우미를 둔다(bodyId 'moon', featureId 'day', instrument 'optical', measurement는 measureMoonPhases(buildMoonPhasesMeasurement(날짜)!)!, id는 날짜마다 다르게).
- moonPhasesOf: 유효한 기록은 측정값을 돌려준다. bodyId를 'earth'로, instrument를 'thermal'로, scenario를 'other'로, quality를 'missing'으로 바꾸거나 moonPhases의 litFraction에 1e-6을 더하면 null이다.
- moonPhasesEvidence를 직접 부른다. (7.4, 14.8), (0, 7.4), (3.7, 14.8), (14.8, 22.1)은 null. (3.7, 7.4)와 (7.4, 22.1)은 T.moonPhasesContrast. 두 기록의 순서를 바꿔도 같다. 날짜가 같고 id만 다른 두 기록은 T.moonPhasesPair. 한쪽의 moonPhases를 지우면 T.moonPhasesConditions.
- suggestedMoonRecords: 7.4, 3.7, 14.8일의 기록 → [3.7일의 id, 14.8일의 id]. 3.7, 7.4일의 기록 → null. 7.4일 하나 → null.
- validateMission('moon-phases', [7.4일, 14.8일], 1): ok가 true이고 reason이 T.submitted + ' ' + T.moonPhasesExplain. 0이면 ok가 false이고 reason이 T.moonPhasesReviewShadow. 2면 ok가 false이고 reason이 T.moonPhasesReviewGlow.
- missionEvidence('moon-phases', [3.7일, 7.4일]).reason === T.moonPhasesContrast.
- measureMoonPhases(buildMoonPhasesMeasurement(7.4)!)!.details의 label이 차례로 '날짜', '모양', '밝게 보이는 부분', '햇빛을 받는 부분', '해와 벌어진 각', '지구 그림자 방향과 벌어진 각', '뜨고 지는 때', '자료 유형'이다. 14.8일의 '뜨고 지는 때' 값은 '18시에 떠서 6시에 짐'이다.

11) npm run check를 통과시킨다.
끝나는 조건: 수업에서 7.4일과 14.8일을 기록하고 "미션 풀기"를 누르면 두 카드가 나란히 놓이고, 보기 1을 골라 저장하면 완료된다.
보고: P00 보고 양식.
```

### 확인 항목

`npm run dev`로 연 화면에서 본다. 앞 단계에서 남긴 기록이 있으면 그대로 써도 된다.

- [ ] T1. 보고의 `npm run check`가 통과이고 보고 3번이 "없음"이다.
- [ ] T2. 수업에서 7.4일을 기록하고 "관측일지 열기"를 누른다. 기록의 이름이 "달 · 달의 모양 · 7.4일째 상현달"이다. 열어 보면 오른쪽 절반이 밝은 원반과 값 여섯 줄이 있고, 맨 아래에 "교육용 원 궤도 모형 · 햇빛을 받는 부분은 언제나 절반"이 있다. 사진 칸은 없다.
- [ ] T3. 3.7일을 더 기록한다. 미션 단추가 "미션 풀기 (기록 1/2)"이고, 누르면 일지가 열리지 않고 "모양 차이가 잘 보이도록, 밝게 보이는 부분이 많이 다른 날을 하나 더 기록하세요."가 보인다.
- [ ] T4. 14.8일을 기록하고 "미션 풀기"를 누른다. 미션 "달의 모양은 왜 날마다 달라질까?"가 열리고 3.7일과 14.8일의 기록이 미리 골라져 있다. 두 카드의 원반 크기가 같다.
- [ ] T5. 설명을 한 줄 적는다. 보기 0을 골라 저장하면 "두 기록의 "지구 그림자 방향과 벌어진 각"을 견줘 보세요."로 시작하는 문구가, 보기 2를 골라 저장하면 "궤도 그림에서 달은 언제나 해 쪽 절반만 밝았어요."로 시작하는 문구가 보인다.
- [ ] T6. 보기 1을 골라 저장하면 "근거와 결론을 저장했어요. 달의 밝은 절반은 그대로이고, 달이 지구 둘레를 돌아서 우리가 보는 방향이 달라졌어요."가 보인다. 새로 고침 뒤에도 미션 목록에서 "완료"다.
- [ ] T7. 미션에서 선택을 지우고 3.7일과 7.4일을 고르면 "달의 모양 기록하기" 단추가 보인다. 수업 안에서 연 일지에서 누르면 일지만 닫히고 수업의 날짜와 보기가 그대로다. 수업을 닫고 탐사 화면에서 연 일지에서 누르면 수업이 열린다.
- [ ] T8. 삭(0일)을 기록하고 일지에서 열면 카드가 어두운 원과 "보이지 않음"이다.
- [ ] T9. 다른 미션 하나(예: "같은 물체는 어디서 먼저 닿을까?")를 열어 전처럼 동작하는지 본다.

## P07 · W14 1단계 검수

수업과 미션을 브라우저에서 자동으로 한 바퀴 돌려 보는 단계다. 통과하면 1단계가 끝나고, 이 상태로 내보낼 수 있다.

```text
[P07 · W14 1단계 검수] [점검]
P00 규칙을 지킨다. 이번에는 기능 코드를 고치지 않는다. 검수 스크립트 하나와 기록만 만든다. 검수에서 버그가 나오면 고치지 말고, 어느 번호가 어떻게 실패했는지 보고한다.
설계서 "검수 시나리오"의 "1단계 브라우저 검수" 표(EM-A-01~16)를 먼저 읽는다. 표의 "하는 일"과 "합격 기준"이 이 스크립트의 사양이다.

1) scripts/moon-phases-browser-qa.mjs
- 본보기: scripts/panel-ux-browser-qa.mjs(start, chooseTarget, waitValue, previousRows)와 scripts/mars-sunset-browser-qa.mjs(newContext의 화면 크기, 동작 줄이기, WebGL 끄기). scripts/panel-qa-controls.mjs의 chooseNativeBody와 selectExplorationTool을 불러 쓴다. 기존 스크립트는 고치지 않는다.
- 환경 변수: QA_URL(기본 http://127.0.0.1:4196), QA_OUTPUT_DIR(기본 /tmp/moon-phases-qa), QA_SECTIONS(쉼표로 나눈 번호, 기본은 전부), PLAYWRIGHT_MODULE, CHROMIUM_EXECUTABLE. 실행 예를 파일 맨 위 주석에 적는다.
- npm run build 뒤 npm run preview -- --port 4196 --strictPort로 띄운 빌드에서 돌린다. Playwright와 Chromium은 저장소 밖의 것을 쓴다(R5).
- 번호마다 새 브라우저 컨텍스트(빈 저장소)에서 시작한다. 화면 크기는 390×844, 320×568, 844×390(셋은 터치 화면), 1440×900이다. 동작 줄이기는 EM-A-16의 한 경우에만 켠다(reducedMotion: 'reduce'). 나머지는 'no-preference'다.
- 값은 패널 뿌리(moon-phases-panel)의 data-* 속성과 data-testid가 붙은 요소에서 읽는다. 값 네 줄은 이름 글자("뜨는 시각" 등) 옆의 값에서 읽는다. 글자는 설계서의 문구와 견준다.
- 번호별로 정해 둘 것
  · EM-A-01: 일반 비행(#introGo)에서 chooseNativeBody(page, 'moon') 뒤 #native-primary-activity를 누른다. 누르기 전에 그 단추의 글자가 "달의 모양이 바뀌는 까닭 보기"인지 본다.
  · EM-A-02: Esc 뒤 recommend-observation이 document.activeElement인지 본다. 비행이 다시 움직이는지 읽을 표시가 없으면 limitations에 적는다.
  · EM-A-03: 탐사 화면(#intro-exploration)에서 달을 고르고 selectExplorationTool(page, 'optical') 뒤 moon-phases-enter를 누른다. moon-phases-exit로 돌아오면 moon-phases-enter에 포커스가 있다.
  · EM-A-04: 네 화면 크기 모두에서 돌린다.
  · EM-A-05~07: 시간은 페이지 안의 performance.now()로 잰다. 재생 중 moon-phases-status의 aria-live가 "off"인지 본다.
  · EM-A-08: moon-phases-day에 포커스를 두고 ArrowRight와 PageUp을 누른다.
  · EM-A-09: moon-phases-shadow-band가 있는지, 안내 문구에 "90°"와 "월식"이 있는지, 다른 두 보기에 moon-phases-shadow가 없는지 본다.
  · EM-A-10: 삭에서는 달 띠가 점선(stroke-dasharray)이고 채워져 있지 않다.
  · EM-A-11: moon-phases-moon의 transform에서 달 중심을, moon-phases-flag의 경로에서 중심에서 가장 먼 꼭짓점(표식의 끝)을 읽는다. 지구 중심은 (158, 150)이다. 달 중심에서 본 두 방향의 각 차이가 0.5° 미만이어야 한다. 달에서 본 지구의 밝은 부분은 값 줄에서 읽어 100 − (data-lit × 100)과 1%포인트 안에서 같은지 본다.
  · EM-A-12: 기록 수는 previousRows 방식으로 IndexedDB에서 읽는다. 기록의 이름은 일지 화면의 글자에서 읽는다.
  · EM-A-13: 7.4일, 3.7일, 14.8일 순서로 기록한다. 미리 골라진 기록은 체크된 mission-pick-* 입력이 둘이고 그 줄의 글자에 "3.7일째"와 "14.8일째"가 있는 것으로 본다.
  · EM-A-14: 설명 칸에 한 줄을 적고 mission-answer-0, mission-answer-2, mission-answer-1을 차례로 골라 그때마다 mission-submit을 누른다. 새로 고침 뒤 일지의 미션 목록(mission-moon-phases)에 "완료"가 있다.
  · EM-A-15: journal-mission-observe 단추로 한다. 수업 안에서는 누르기 전후의 data-day와 data-view가 같다.
  · EM-A-16: 가로 넘침은 document.documentElement.scrollWidth <= innerWidth로 본다. 크기는 패널 안의 button과 input의 getBoundingClientRect로 본다. 세로 화면 둘에서는 moon-phases-orbit과 moon-phases-day가 스크롤 없이 화면 안에 있다. WebGL 끄기는 mars-sunset-browser-qa.mjs의 fallback 방식(exploration-canvas의 getContext가 null을 돌려줌)으로 하고, 7.4일의 data-lit와 moon-phases-disc의 경로가 WebGL을 켠 때와 같은지 본다.
- 페이지 오류(pageerror)나 같은 출처의 400 이상 응답이 있으면 그 번호는 실패다.
- 한 번호가 실패해도 나머지를 끝까지 돌린다. 하나라도 실패하면 0이 아닌 코드로 끝난다.
- 결과는 QA_OUTPUT_DIR/report.json에 쓴다. 모양은 { commit, date, browser, url, results: { 'EM-A-01': { pass, viewport, detail } }, failures, limitations }다. 화면 크기마다 보기 셋의 갈무리도 QA_OUTPUT_DIR에 남긴다.

2) 회귀
- node scripts/moon-phases-baseline-qa.mjs --compare docs/qa/moon-phases/baseline/report.json을 돌린다. 네 장면이 모두 "같음"이어야 한다(R4).
- scripts/panel-ux-browser-qa.mjs, scripts/exploration-browser-qa.mjs, scripts/rulebook-browser-qa.mjs를 돌린다.
- npm run check를 돌린다.

3) 기록
- report.json을 docs/qa/moon-phases/stage1/report.json으로 둔다. 갈무리는 화면 크기마다 "모양" 보기 한 장씩, 네 장만 같은 폴더에 넣는다.
- limitations에 소프트웨어 WebGL로 돌렸다는 것, 실제 폰과 화면 낭독기는 재지 않았다는 것, 회귀 셋의 결과를 적는다.

끝나는 조건
- EM-A-01~16이 모두 통과하고 네 장면의 해시가 기준과 같다.
- git status에 새 파일(scripts/moon-phases-browser-qa.mjs와 docs/qa/moon-phases/stage1/ 아래)만 있다.
보고: P00 보고 양식에 더해 번호별 통과와 실패, 실패한 번호의 실제 값과 기댓값, 회귀 셋의 결과를 적는다. 실패가 있으면 원인으로 짐작되는 파일과 함수를 적되 고치지 않는다.
```

### 확인 항목

- [ ] T1. 보고에서 EM-A-01\~16이 모두 통과다.
- [ ] T2. 네 장면의 해시가 모두 "같음"이다.
- [ ] T3. 기존 검수 셋(panel-ux, exploration, rulebook)이 통과다. 실패가 있으면 P01의 기록에 이미 있던 실패인지 본다. 같으면 이번 작업 때문이 아니다.
- [ ] T4. `docs/qa/moon-phases/stage1/`에 `report.json`과 갈무리 네 장이 있다. 갈무리를 열어 그림이 화면 시안과 같은지 본다.
- [ ] T5. `git status`에 `src/` 아래 파일이 없다. 있으면 AI가 기능 코드를 고친 것이므로 무엇을 왜 고쳤는지 묻는다.
- [ ] T6. 실패한 번호가 있으면 문제 해결 프롬프트로 고친 뒤 이 프롬프트를 다시 넣는다.
- [ ] T7. 모두 통과하면 커밋을 맡기고 가지 `moon-phases-stage1`을 `main`에 합친다. 그다음 "사람이 확인할 것"의 1단계 항목을 실제 폰에서 본다.

## P08 · W20 비행 장면의 달 회전

일반 비행의 달이 늘 같은 면을 지구로 향하게 고치는 2단계다. 고치는 코드는 몇 줄이지만 기준 캡처가 바뀌므로, 고치기 전과 뒤를 기록으로 남기는 일이 대부분이다. 빼도 수업은 그대로 동작한다.

```text
[P08 · W20 비행 장면의 달 회전] [만들기]
P00 규칙을 지킨다. 설계서 "비행 장면 고침" 절을 처음부터 끝까지, "검수 시나리오"의 "2단계 검수"(EM-F-01~06)를 먼저 읽는다.
이번에는 일반 비행 장면의 달 몸체 회전 하나만 고친다. 탐사 수업(src/exploration)은 고치지 않는다. 기준 캡처를 바꿀 수 있는 것은 이 프롬프트뿐이다(R4).

1) 고치기 전에
- main에 1단계가 합쳐져 있는지 보고 가지 moon-phases-stage2를 만든다.
- npm run build 뒤 npm run preview -- --port 4196 --strictPort를 띄우고 node scripts/moon-phases-baseline-qa.mjs --compare docs/qa/moon-phases/baseline/report.json을 돌린다. 네 장면이 모두 "같음"이어야 한다. 다르면 멈추고 보고한다.
- scripts/moon-phases-baseline-qa.mjs에 --shots <폴더> 인자를 더한다. 주면 장면마다 PNG를 그 폴더에 남긴다. 해시를 구하는 방식은 바꾸지 않는다. 이 인자로 달 장면의 고치기 전 그림을 남겨 둔다.

2) src/app.js
- './earth-moon.js'에서 MOON_NEAR_SIDE_YAW를 불러온다.
- 천체를 돌리는 반복문에서 몸체의 회전을 정하는 줄(기준 커밋 2847행, n.body.rotation.y = …)을 설계서 "고칠 곳"의 코드로 바꾼다. 달만 고정 회전이고 다른 천체의 식은 그대로다. 바로 윗줄(n.orbit.rotation.y)과 moonDrive를 돌리는 줄은 건드리지 않는다.
- window.__dbgState()가 돌려주는 값에 moonFacingDeg를 더한다. 달 몸체의 matrixWorld로 (1, 0, 0)을 돌린 방향과, 달 몸체에서 지구 몸체로 가는 방향 사이의 각(도)이다. 위치는 getWorldPosition으로 읽는다. 장면을 바꾸지 않고 읽기만 한다. 달이나 지구가 아직 없으면 null이다.

3) src/data.js
- SPIN_T에서 moon: 9를 지운다. 바로 아랫줄 ORBIT_T의 moon: 9는 달의 공전에 쓰이므로 그대로 둔다.
- 지운 뒤 저장소에서 SPIN_T의 moon 값을 읽는 곳이 없는지 찾아 확인한다.

4) tests/earth-moon-flight.test.js
- 아래 "=== tests/earth-moon-flight.test.js ===" 줄과 "=== 끝 ===" 줄 사이의 내용을 그대로 파일로 만든다. src/app.js는 DOM이 있어야 불러올 수 있어서, 같은 부모-자식 순서를 three.js로 다시 만들어 확인하는 시험이다. 시험 셋이 통과해야 한다. 실패하면 시험을 고치지 말고 보고한다.

5) 검수
- scripts/moon-phases-browser-qa.mjs에 EM-F-02와 EM-F-03을 더한다. 일반 화면(?capture 없이)에서 #introGo로 들어가 window.__ready를 기다린 뒤 돌린다.
  · EM-F-02: __seek(0), __seek(3), __seek(10), __seek(20) 뒤마다 __dbgState().moonFacingDeg가 0.01 미만이다.
  · EM-F-03: __play() 뒤 공전 단추(#orb)를 눌러 공전만 멈추고 2초, 다시 켠 뒤 자전 단추(#spn)를 눌러 자전만 멈추고 2초를 보낸다. 그동안 0.5초마다 읽은 moonFacingDeg가 모두 0.01 미만이다. 단추가 접힌 패널 안에 있어 보이지 않으면 page.evaluate로 click()을 부른다.
- npm run build 뒤 미리보기에서 node scripts/moon-phases-baseline-qa.mjs --compare docs/qa/moon-phases/baseline/report.json --allow moon,home --shots <폴더>를 돌린다.
  · saturn과 sun은 "같음"이어야 한다. 다르면 멈추고 보고한다.
  · moon은 달라져야 한다. 같으면 고침이 장면에 닿지 않은 것이므로 멈추고 보고한다.
  · home이 달라졌으면 그 장면에서 __screenPosOf('moon')이 화면 안인지 본다. 달이 화면 밖인데 달라졌으면 멈추고 보고한다.
- scripts/intro-browser-qa.mjs와 scripts/exploration-browser-qa.mjs를 돌린다. QA_SECTIONS=EM-A-04,EM-F-02,EM-F-03으로 scripts/moon-phases-browser-qa.mjs도 돌린다.

6) 기록
- 인자 없이 기준 스크립트를 한 번 더 돌려 나온 report.json을 docs/qa/moon-phases/stage2/report.json으로 둔다. 달 장면의 고치기 전과 뒤 그림을 같은 폴더에 moon-before.png, moon-after.png로 둔다. docs/qa/moon-phases/baseline/은 고치지 않는다.
- docs/moon-phases-acceptance.ko.md가 없으면 만들고 "2단계 · 기준 캡처 갱신" 절에 표를 적는다. 열은 장면, 이전 해시, 새 해시, 바뀐 까닭이다. 네 장면을 모두 적고 바뀌지 않은 장면의 까닭에는 "같음"이라고 적는다. 나머지 절은 P09에서 채운다.

7) npm run check를 통과시킨다.
끝나는 조건: EM-F-01~06이 통과하고 인수 문서에 표가 있다.
보고: P00 보고 양식에 더해 EM-F 번호별 결과, 네 장면의 이전 해시와 새 해시(앞 12자리), intro와 exploration 검수의 결과를 적는다.

=== tests/earth-moon-flight.test.js ===
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MOON_NEAR_SIDE_YAW } from '../src/earth-moon.js';

// src/app.js와 같은 부모-자식 순서: 지구 공전 틀 → moonDrive(지구 자리) → 달 자리 → 달 몸체
function build(earthDistance, moonDistance) {
  const orbit = new THREE.Group(), drive = new THREE.Group(), holder = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6));
  drive.position.x = earthDistance; holder.position.x = moonDistance;
  orbit.add(drive); drive.add(holder); holder.add(body);
  return { orbit, drive, holder, body };
}

// 달 무늬의 한가운데(몸체의 +x)가 향하는 방향과 달에서 지구를 보는 방향 사이의 각(도)
function facingDeg(rig) {
  rig.orbit.updateMatrixWorld(true);
  const moon = rig.body.getWorldPosition(new THREE.Vector3());
  const earth = rig.drive.getWorldPosition(new THREE.Vector3());
  const front = new THREE.Vector3(1, 0, 0).transformDirection(rig.body.matrixWorld);
  return THREE.MathUtils.radToDeg(front.angleTo(earth.sub(moon).normalize()));
}

test('1. 구 무늬의 한가운데(u = 0.5, v = 0.5)는 몸체의 +x를 향한다', () => {
  const geometry = new THREE.SphereGeometry(1, 64, 32);
  const p = geometry.attributes.position, uv = geometry.attributes.uv;
  let best = -1, bestError = Infinity;
  for (let i = 0; i < p.count; i++) {
    const error = Math.abs(uv.getX(i) - 0.5) + Math.abs(uv.getY(i) - 0.5);
    if (error < bestError) { bestError = error; best = i; }
  }
  assert.ok(Math.abs(p.getX(best) - 1) < 1e-6 && Math.abs(p.getY(best)) < 1e-6 && Math.abs(p.getZ(best)) < 1e-6);
});

test('2. 고정 회전을 주면 앞면 한가운데가 언제나 지구를 향한다', () => {
  const rig = build(5.25, 0.3);
  rig.body.rotation.y = MOON_NEAR_SIDE_YAW;
  for (let t = 0; t <= 200; t += 1.7) {
    rig.orbit.rotation.y = t * 2 * Math.PI / 50;   // 지구 공전: 50초에 한 바퀴
    rig.drive.rotation.y = t * 2 * Math.PI / 27;   // 달 공전: 27초에 한 바퀴
    assert.ok(facingDeg(rig) < 1e-4, 't=' + t + ': ' + facingDeg(rig));
  }
});

test('3. 고치기 전의 식은 한 달 동안 모든 면을 지구로 돌린다', () => {
  const rig = build(5.25, 0.3), seen = [];
  for (const t of [0, 6.75, 13.5, 20.25, 27]) {
    rig.orbit.rotation.y = t * 2 * Math.PI / 50;
    rig.drive.rotation.y = t * 2 * Math.PI / 27;
    rig.body.rotation.y = t * 2 * Math.PI / 27;    // 고치기 전: SPIN_T.moon × 3 = 27초에 한 바퀴
    seen.push(Math.round(facingDeg(rig)));
  }
  assert.deepEqual(seen, [180, 90, 0, 90, 180]);
});
=== 끝 ===
```

### 확인 항목

- [ ] T1. 보고의 `npm run check`가 통과이고 Node 시험 수가 P07 때보다 3 많다.
- [ ] T2. 보고에서 EM-F-01\~06이 모두 통과다.
- [ ] T3. `docs/moon-phases-acceptance.ko.md`의 표에서 saturn과 sun은 "같음"이고 moon에는 새 해시가 있다. home이 바뀌었으면 까닭이 적혀 있다.
- [ ] T4. `moon-before.png`와 `moon-after.png`를 나란히 놓고 본다. 밝은 쪽은 같고 무늬만 돌아가 있다.
- [ ] T5. 바뀐 코드를 본다. `src/app.js`는 불러오는 줄 하나, 회전 줄 하나, `moonFacingDeg`뿐이다. `src/data.js`는 `SPIN_T`에서 `moon: 9`만 빠졌다. `src/exploration/` 아래는 바뀌지 않았다.
- [ ] T6. 일반 비행에서 달을 고르고 30초쯤 본다. 지구 쪽에서 본 달의 무늬가 내내 같고 어두운 바다가 보인다.
- [ ] T7. "달의 바다" 하이라이트를 여러 시각에 눌러 본다. 뒷면이 보여 어색하면 설계서 "정해야 할 것"의 넷째 항목을 정한다.
- [ ] T8. 조종석 시점과 달 소개 장면에서 달이 튀거나 깜빡이지 않는다.
- [ ] T9. 확인이 끝나면 커밋을 맡기고 가지 `moon-phases-stage2`를 `main`에 합친다.

## P09 · W30 통합 인수

만든 것과 검수한 것을 저장소에 문서로 남기는 마지막 단계다. P08을 뺐으면 1단계만 기록한다.

```text
[P09 · W30 통합 인수] [점검]
P00 규칙을 지킨다. 이번에는 기능 코드와 검수 스크립트를 고치지 않는다. 인수 문서를 쓰고 설계서 끝에 판 기록을 더한다. 설계서 "개발 순서"의 W30과 "검수 시나리오"를 먼저 읽는다. 본보기는 docs/mars-sunset-acceptance.ko.md다.

1) 전체 검사를 다시 돌린다
- npm run check
- npm run build 뒤 npm run preview -- --port 4196 --strictPort로 띄운 빌드에서 scripts/moon-phases-browser-qa.mjs 전체
- 회귀: node scripts/moon-phases-baseline-qa.mjs --compare <지금의 기준>. P08을 했으면 docs/qa/moon-phases/stage2/report.json과, 하지 않았으면 docs/qa/moon-phases/baseline/report.json과 견준다.
- 실패가 있으면 문서를 쓰지 말고 보고한다.

2) docs/moon-phases-acceptance.ko.md
P08에서 만든 파일이 있으면 "2단계 · 기준 캡처 갱신" 절을 그대로 두고 나머지를 채운다. 없으면 새로 만든다. 넣을 것은 이 순서다.
- 머리말: 날짜, 대상, 설계서의 판과 기준 커밋, 지금 커밋, 한 범위(1단계만 / 1단계와 2단계)
- 구현: W00~W30을 한 줄씩. 한 것과 하지 않은 것, 새로 만든 파일
- 완료 기준: 설계서 "수업 목표와 완료 기준"의 완료 기준 셋(수업 한 차시, 1단계, 2단계)마다 결과와 근거가 되는 검수 번호
- 재현과 검수: 실행한 명령, Node와 Vitest 시험 수(P01 때의 수와 나란히), 단계별 report.json의 경로, 브라우저와 화면 크기
- 1단계 인수 표: EM-A-01~16. 열은 번호, 하는 일, 결과, 실제로 읽은 값이다.
- 2단계 인수 표: EM-F-01~06과 기준 캡처 표. P08을 하지 않았으면 "미실행"과 이유를 적는다.
- 회귀: 고정 캡처 네 장면의 해시(기준과 지금), 기존 검수(panel-ux, exploration, rulebook, intro)의 결과
- 사람이 확인할 것: 설계서 "사람이 눈으로 볼 것"의 아홉 항목을 표로 옮기고 결과 칸은 비워 둔다. 내가 채운다.
- 남은 문제: 미실행 항목, 소프트웨어 GPU와 에뮬레이션의 한계, 설계서 "정해야 할 것"의 일곱 항목과 이번에 쓴 값
- 실제로 돌린 결과만 적는다. 돌리지 못한 항목을 통과라고 적지 않는다. 값은 report.json과 방금 돌린 결과에서만 옮긴다.

3) 설계서와 달라진 것
- 구현하면서 설계서의 값이나 문구와 달라진 것이 있으면 목록으로 보고한다. P02~P08의 보고 3번에 "없음"이 아니었던 것을 모두 넣는다.
- docs/moon-phases-design.ko.md의 본문은 고치지 않는다. 문서 끝에 "판 기록" 절을 더해 v1.0(설계)과 오늘 날짜의 구현 기록(끝낸 단계, 인수 문서의 경로, 달라진 것의 목록)을 적는다.

4) npm run check를 통과시킨다.
끝나는 조건: 인수 문서와 설계서, docs/qa/moon-phases/의 보고가 저장소에 있다.
보고: P00 보고 양식에 더해, 인수 표의 통과·실패·미실행 개수와 남은 문제를 적는다.
```

### 확인 항목

- [ ] T1. `docs/moon-phases-acceptance.ko.md`가 있고 1단계 인수 표에 EM-A-01\~16이 모두 있다. 줄마다 통과, 실패, 미실행 가운데 하나와 실제 값이 있다.
- [ ] T2. 실패가 없다. 미실행에는 이유가 적혀 있다. P08을 했으면 EM-F-01\~06과 기준 캡처 표도 있다.
- [ ] T3. "사람이 확인할 것"의 아홉 항목을 실제 폰에서 보고 결과 칸을 채운다. 아래 "사람이 확인할 것"과 같은 항목이다.
- [ ] T4. 보고의 "설계서와 달라진 것"을 읽고 받아들일지 정한다. 받아들이지 않을 것은 문제 해결 프롬프트로 되돌린다.
- [ ] T5. `git status`에 바뀐 파일이 문서와 검수 기록뿐이다.
- [ ] T6. 모두 끝나면 커밋을 맡긴다. 배포는 따로 정한다.

## 막혔을 때 쓰는 프롬프트

### P99 · 이어 하기

새 대화에서는 P00을 먼저 넣어 정답을 확인하고, 그다음 이 블록을 넣는다. 대괄호 칸은 진행 기록표를 보고 채운다.

```text
[P99 · 이어 하기]
저장소 kimyounggaur/the_moving_solar_system에서 탐사 수업 "달의 모양이 바뀌는 까닭"을 이어서 만든다.
- 설계서: docs/moon-phases-design.ko.md (v1.0)
- 지금 가지: [예: moon-phases-stage1]
- 끝낸 프롬프트: [예: P01~P04]
- 마지막 커밋: [git log -1 --oneline의 결과]
- 남은 문제: [없음 / 증상 한 줄]

먼저 git status, git log -8 --oneline, npm run check를 실행해 결과를 보여 줘라.
그다음 끝낸 프롬프트가 만든 파일이 있는지 아래 목록으로 확인해 표로 보여 줘라.
- P01: scripts/moon-phases-baseline-qa.mjs, docs/qa/moon-phases/baseline/report.json
- P02: src/earth-moon.js, src/earth-moon.d.ts, tests/earth-moon.test.js (src/earth-moon.js가 설계서의 "기준 구현"과 같은지도 본다)
- P03: src/exploration/moonPhases.ts, moon-phases-texts.ts, moonPhases.test.ts
- P04: src/exploration/MoonPhasesPanel.tsx, moonPhases.css
- P05: src/exploration/earthMoonSvg.tsx
- P06: src/exploration/earthMoonComparison.ts, earthMoonComparison.test.ts, EarthMoonJournalCards.tsx
- P07: scripts/moon-phases-browser-qa.mjs, docs/qa/moon-phases/stage1/report.json
- P08: tests/earth-moon-flight.test.js, docs/qa/moon-phases/stage2/report.json
- P09: docs/moon-phases-acceptance.ko.md

"끝낸 프롬프트"와 저장소 상태가 맞지 않으면 무엇이 다른지만 말하고 고치지 마라. 맞으면 R1~R13을 한 줄씩 다시 말한 뒤 다음 프롬프트를 기다려라.
```

### 문제 해결 프롬프트

증상이 맞는 프롬프트의 대괄호 칸을 채워 넣는다. 고친 뒤에는 그 단계의 확인 항목을 처음부터 다시 본다. 1\~5는 수업 화면, 6\~9는 들어가기와 저장과 일지, 10은 2단계, 11\~15는 검사와 범위다. 맞는 증상이 없으면 "\[확인 항목 번호\]가 실패했다. 보인 것은 \[ \], 기대한 것은 \[ \]. 고치기 전에 원인을 먼저 설명해."라고 쓴다.

**1. "지구에서 본 달"의 모양이나 밝은 쪽이 이상하다**

```text
"지구에서 본 달" 창이 [증상: 예) 상현달인데 왼쪽이 밝다 / 초승달이어야 할 때 볼록하다 / 보름달이 반달로 보인다]. moonPhases.ts의 litPath, moonDisc, earthDisc가 설계서 "밝은 부분의 경로"의 코드와 글자까지 같은지 확인하라. 둘째 호의 sweep은 위상각이 90°보다 작으면 1, 아니면 0이다. 좌우는 flip으로만 뒤집는다. moonDisc의 flip은 벌어진 각이 180° 이상일 때, earthDisc의 flip은 180° 미만일 때 참이다. 부품은 flip이 참일 때 경로를 감싼 g에 scale(-1, 1)을 준다. moonPhases.test.ts의 경로 넓이 시험을 돌려 결과를 보여 주고, 3.7일, 7.4일, 22.1일의 path d와 flip을 표로 보여 줘.
```

**2. 궤도 그림에서 달의 자리나 굵은 테, 표식의 방향이 이상하다**

```text
궤도 그림에서 [증상: 예) 상현달이 위쪽에 있다 / 달이 시계 방향으로 돈다 / 달의 밝은 쪽이 날짜에 따라 돈다 / 굵은 테나 주황 표식이 지구 반대쪽을 향한다]. 달의 자리는 moonPhases.ts의 orbitPoint, 지구 쪽 방향은 earthward 하나로만 정한다. 부품 안에서 좌표를 다시 계산하지 마라(R1). 화면은 y가 아래로 +라서 sin의 부호가 모형과 반대다. 해는 왼쪽이므로 달과 지구는 언제나 왼쪽 반원이 밝다. seenArc와 flagPath는 달 중심을 원점으로 한 경로이므로 달 묶음(g)의 translate 안에 그린다. orbitPoint와 earthward 시험을 돌리고, 장면 여섯 날의 달 중심과 표식 끝점을 표로 보여 줘. 달 중심의 기댓값은 (58.0, 150.0), (87.4, 220.8), (158.4, 250.0), (258.0, 149.3), (159.0, 50.0), (87.9, 78.7)이고, 표식 끝점은 달 중심과 지구 중심 (158, 150)을 잇는 선 위에 있어야 한다.
```

**3. 재생이 장면 날짜에서 멈추지 않는다**

```text
재생이 [증상: 예) 3.7일을 지나친다 / 3.6999일에서 멈춘다 / 화면 주사율에 따라 멈추는 날이 다르다 / 탭을 숨겼다 돌아오면 날짜가 크게 뛴다]. 날짜는 advanceMoonDay 하나로만 바꿔라. 부품 안에서 날짜에 직접 더하지 마라. dtSeconds를 0~0.1로 자르는지, 멈출 날짜에 닿으면 그 날짜에 정확히 맞추는지, 멈출 날짜를 재생을 시작할 때 nextMoonStepDay로 한 번만 정하는지 확인하라. 30, 60, 120Hz 시험의 결과를 보여 줘.
```

**4. "뜨는 때" 보기의 달 띠나 시각이 이상하다**

```text
"뜨는 때" 보기에서 [증상: 예) 보름달의 띠가 오른쪽 끝에서 잘린다 / 삭인데 띠가 채워져 있다 / 하현달이 24시에 뜬다고 나온다 / 날짜를 옮기면 띠가 왼쪽으로 간다]. 띠의 구간은 moonBand(riseHour), x는 stripX(hour), 글자는 formatHour로만 만든다. 띠가 오른쪽 끝 310을 넘으면 두 조각으로 나눠 넘친 만큼을 왼쪽 끝 10에서 잇는다. 삭에는 채우지 않고 점선 테두리만 그리며 세로선도 그리지 않는다. formatHour는 10분 단위로 반올림하고 24시가 되면 0시로 적는다. moonBand와 formatHour 시험을 돌리고, 장면 여섯 날의 뜨는 시각, 띠의 구간, 밤에 볼 수 있는 시간을 표로 보여 줘.
```

**5. 폰에서 그림이 잘리거나 손잡이가 화면 밖으로 나간다**

```text
[화면 크기]에서 [증상: 예) 궤도 그림과 날짜 손잡이가 함께 보이지 않는다 / 가로 스크롤이 생긴다 / 단추가 44px보다 작다 / 그림 안의 글자가 너무 작다]. moonPhases.css에서 그 화면 크기의 규칙을 설계서 "화면 크기별 배치"의 표와 견주어라. 머리줄과 조작 띠는 붙박이이고 본문만 세로로 스크롤한다. 320×568에서는 조작 단추 넷이 본문 끝으로 내려간다. 장면 단추 줄은 가로로 밀어 보고 줄을 바꾸지 않는다. SVG는 viewBox를 지킨 채 줄이고, 글자는 화면에서 10px 이상이 되게 키운다. 고친 뒤 320×568, 390×844, 844×390의 갈무리를 보여 줘.
```

**6. 추천 단추를 눌러도 수업이 열리지 않는다**

```text
달의 추천 단추를 누르면 [증상: 예) 장비 패널만 열린다 / 아무 일도 없다 / 충돌구 촬영이 열린다]. 세 곳을 차례로 확인하라. activity-routing.ts의 달 줄에 lesson: 'moonPhases'가 있는가. ExplorationScreen.tsx의 runPendingActivity에서 triggers에 moonPhases: 'moon-phases-enter'가 있고 beginMoonPhases(trigger)로 가는 분기가 있는가. InstrumentPanel.tsx가 달과 광학 카메라일 때 data-testid="moon-phases-enter" 단추를 그리는가. beginMoonPhases의 들어갈 조건(고른 천체와 비행 위치가 달, 장비가 광학 카메라, 다른 수업이 닫혀 있음, 저장이나 스캔 중이 아님) 가운데 무엇이 거짓인지도 본다. 이오 화산 수업의 같은 세 곳과 나란히 견주어 다른 줄을 보여 줘.
```

**7. 수업에서 나온 뒤 화면이나 포커스가 돌아오지 않는다**

```text
수업에서 [Esc / 돌아가기 / ×]로 나온 뒤 [증상: 예) 포커스가 사라진다 / 장비 패널이 열려 있다 / 비행이 멈춰 있다 / 조종이 안 된다]. endMoonPhases를 endIoVolcano와 한 줄씩 견주어 빠진 되돌리기를 찾아라. 들어올 때의 world와 settings(moonEntry), 포커스를 줄 단추(moonTrigger)를 저장하고 비우는지, restoreAfterLesson을 같은 방식으로 부르는지, canPilot()이 moonEntry를 보는지 확인하라. scripts/panel-ux-browser-qa.mjs의 lessons 검사가 달에서 통과하는지 돌려서 보여 줘.
```

**8. 기록이 미션의 후보에 없거나 미션 단추가 열리지 않는다**

```text
미션 "달의 모양은 왜 날마다 달라질까?"에서 방금 한 기록이 [증상: 예) 후보에 없다 / "달의 모양 수업의 기록이 필요해요."로 거절된다 / 조건을 채웠는데 단추가 "미션 풀기 (기록 1/2)"로 남는다]. 저장된 기록의 measurement.moonPhases와 isMoonPhasesMeasurement, moonPhasesOf의 결과를 보여 줘. 흔한 원인은 넷이다. 기록에 반올림한 값을 담았다(R8). 날짜가 0.1일 눈금이 아니다(재생 중에 기록했는데 눈금에 맞추지 않았다). 기록의 bodyId, instrument, kind, quality, scenario가 판정표와 다르다. 패널의 evidenceCount와 일지의 moonPhasesEvidence가 다른 문턱을 쓴다(둘 다 MOON_CONTRAST_MIN이어야 한다). 원인을 찾아 고치고 moonPhases.test.ts와 earthMoonComparison.test.ts를 돌려라. 이미 저장된 잘못된 기록은 고치지 말고 그대로 둔다.
```

**9. 일지에 사진 칸이 보이거나 단추가 엉뚱한 곳으로 간다**

```text
일지에서 [증상: 예) 달 모양 기록에 "사진이 첨부되지 않은 기록입니다."가 보인다 / 카드가 없다 / 미션에서 두 카드의 크기가 다르다 / "달의 모양 기록하기"를 누르면 중력 실험이 열린다]. JournalPanel.tsx의 RecordDetail에서 이 기록(measurement.moonPhases가 있음)일 때 카드를 그리고 사진 칸을 숨기는 조건을 확인하라. MissionWork의 비교 칸도 moonPhasesOf로 같은 카드를 그리는지 본다. 단추가 엉뚱한 곳으로 가면 ExplorationScreen.tsx의 observeFromJournal에서 mission === 'moon-phases' 분기 둘이 일반 분기보다 앞에 있는지 확인하라. 수업 안에서는 일지만 닫고, 수업 밖에서는 prepareActivity(recommendedActivity('moon')!, {})를 부른다.
```

**10. 2단계 뒤에도 달이 다른 면을 보인다**

```text
P08 뒤에 [증상: 예) __dbgState().moonFacingDeg가 180에 가깝다 / 값이 시간에 따라 변한다 / 달의 밝은 쪽이 달라졌다]. src/app.js에서 달 몸체의 회전을 정하는 곳이 한 줄뿐인지 찾아라(n.body.rotation.y와 nodes.moon을 검색한다). 180에 가까우면 MOON_NEAR_SIDE_YAW가 들어가지 않은 것이다. 시간에 따라 변하면 다른 곳에서 달 몸체나 달 자리를 더 돌리고 있다. 밝은 쪽은 해의 자리에서 오므로 달라지면 안 된다. 조명이나 재질을 건드렸으면 되돌려라. tests/earth-moon-flight.test.js와 EM-F-02의 결과를 보여 줘.
```

**11. 평소 장면의 해시가 바뀌었다**

```text
회귀 검사에서 [장면 이름]의 해시가 기준과 다르다(R4). 수업을 한 번도 열지 않았는데 일반 비행 장면이 달라졌다는 뜻이다. git diff --stat으로 이번 가지에서 src/app.js, src/data.js, src/textures.js, src/materials.js, src/style.css에 생긴 변화를 모두 보여 줘. 1단계에서는 이 파일들이 바뀌면 안 된다. 수업 모듈을 불러오는 것만으로 전역 상태나 시계를 건드리는 곳이 있는지도 찾아라. 원인을 고친 뒤 node scripts/moon-phases-baseline-qa.mjs --compare docs/qa/moon-phases/baseline/report.json의 결과를 보여 줘. 기준 파일은 고치지 마라. P08을 하는 중이면 moon과 home만 달라질 수 있다. saturn이나 sun이 달라졌으면 같은 방법으로 원인을 찾는다.
```

**12. 타입 검사나 기존 시험이 미션 이름에서 실패한다**

```text
npm run check가 [오류 메시지의 첫 줄]로 실패한다. MissionId에 'moon-phases'를 더하면 같은 작업에서 세 곳이 함께 있어야 한다. journal-texts.ts의 MISSION_COPY 항목, missions.ts의 conditions 항목, missions.test.ts의 pairs 항목이다. ClassroomId에 'moonPhases'를 더했다면 ExplorationScreen.tsx의 triggers에도 항목이 있어야 한다. 빠진 것을 찾아 이번 프롬프트의 범위 안에서만 채워라. 다른 미션과 수업의 항목은 건드리지 마라.
```

**13. 기존 검수 스크립트가 달에서 실패한다**

```text
scripts/panel-ux-browser-qa.mjs가 달에서 실패한다. 달의 추천 활동이 수업으로 바뀌었으므로 달은 ordinary 목록이 아니라 lessons 목록에 ['moon', 'moon-phases-panel', 'moon-phases-exit']로 있어야 한다. 목록만 고치고 다른 검사는 건드리지 마라. 목록이 맞는데도 실패하면 수업에서 돌아온 뒤 추천 단추(recommend-observation)에 포커스가 돌아오는지, 수업을 열기만 했는데 기록이 저장되지는 않는지를 본다.
```

**14. AI가 범위를 넘었다**

```text
방금 한 일 가운데 이번 프롬프트의 범위를 넘은 것이 있다: [넘은 것]. git diff --stat을 보여 주고, 이번 프롬프트가 이름을 부르지 않은 파일의 변화를 되돌려라. 되돌린 뒤 npm run check의 결과를 보여 줘.
```

**15. 설계서의 행 번호에 그 코드가 없다**

```text
설계서가 말한 [파일]의 [행 번호]에 그 코드가 없다. 행 번호는 커밋 8c50527의 것이다. 설계서가 함께 적은 함수나 상수의 이름([이름])으로 찾아 지금의 행 번호를 알려 주고, 그 자리에서 이번 프롬프트의 일을 이어서 하라. 수성·금성 수업의 줄이 같은 자리에 있으면 그 줄은 고치지 말고 옆에 더하기만 한다(R11).
```

## 기록과 확인

### 커밋 이름 표

저장소의 지난 커밋처럼 영어 명령형으로 쓴다. 확인 항목을 모두 통과한 뒤 이 이름으로 커밋을 맡긴다.

| 프롬프트 | 커밋 이름 |
| --- | --- |
| (준비) | `docs: add Moon phases lesson design` |
| P01 | `Record baseline checks for the Moon phases lesson` |
| P02 | `Add Earth-Moon shared model` |
| P03 | `Add Moon phases lesson model and copy` |
| P04 | `Register Moon phases lesson entry` |
| P05 | `Add Moon phases lesson views and playback` |
| P06 | `Add Moon phases mission and journal card` |
| P07 | `Record Moon phases acceptance checks` |
| P08 | `Keep the Moon's near side facing Earth` |
| P09 | `docs: record Moon phases acceptance` |

### 진행 기록표

프롬프트를 끝낼 때마다 한 줄씩 적는다. 새 대화에서 P99의 칸을 채울 때 이 표를 본다.

| 프롬프트 | 날짜 | 확인 항목 | 마지막 커밋 | 메모 |
| --- | --- | --- | --- | --- |
| P00 |  | 정답 10개 |  |  |
| P01 |  | T1\~T4 |  | Node 시험 수: , Vitest 시험 수: , 기준 커밋과 같은가: |
| P02 |  | T1\~T4 |  |  |
| P03 |  | T1\~T4 |  |  |
| P04 |  | T1\~T8 |  |  |
| P05 |  | T1\~T11 |  |  |
| P06 |  | T1\~T9 |  |  |
| P07 |  | T1\~T7 |  | `main`에 합친 날: |
| P08 |  | T1\~T9 |  | 바뀐 장면: |
| P09 |  | T1\~T6 |  |  |

### 사람이 확인할 것

자동 검수는 값과 배치를 보고, 읽히는지와 편한지는 보지 못한다. 설계서 "사람이 눈으로 볼 것"의 아홉 항목이다. 실제 폰에서 본다.

1단계(P07 뒤)

- [ ] 상현달에서 "지구에서 본 달" 창의 밝은 쪽이 오른쪽이고, 궤도 그림에서 굵은 테와 밝은 절반이 겹치는 만큼으로 읽힌다.
- [ ] 한 장면에 3.7초인 재생 빠르기가 답답하거나 급하지 않다.
- [ ] "뜨는 때" 보기에서 날짜를 옮길 때 달 띠가 오른쪽으로 밀리는 것이 "늦게 뜬다"로 읽힌다.
- [ ] "같은 면" 보기의 흐린 표식들이 어수선하지 않다.
- [ ] 작은 화면(320×568)에서 그림 안의 글자가 읽힌다.
- [ ] 안내 문구와 미션의 보기가 초등 고학년이 읽기에 어렵지 않다. 보기 셋의 길이가 비슷해서 길이로 정답이 드러나지 않는다.

2단계(P08 뒤)

- [ ] 지구 근처에서 한 달 동안 달을 보면 같은 무늬다. 지구 쪽에서 본 달에 어두운 바다가 보인다.
- [ ] "달의 바다" 하이라이트를 여러 시각에 눌러, 뒷면이 보일 때 어색하지 않은지 본다.
- [ ] 조종석 시점과 달 소개 장면에서 달이 튀거나 깜빡이지 않는다.

자동 검수가 재지 못하는 것이 둘 더 있다. 볼 수 있으면 본다.

- [ ] 실제 폰에서 손가락으로 날짜 손잡이를 끌 때 그림이 끊기지 않고 따라온다.
- [ ] 화면 낭독기(VoiceOver, TalkBack)를 켜고 재생하면 재생 중에는 읽지 않고, 멈출 때 상태 문장을 한 번 읽는다.

## 대응표와 출처

### 프롬프트와 설계서 대응표

프롬프트가 설계서의 어느 절을 읽고 어떤 파일을 만드는지 적은 표다. 파일 이름만 적은 것은 `src/exploration/` 아래에 있다.

| 프롬프트 | 작업 | 읽을 절 | 새로 만드는 파일 | 고치는 파일 |
| --- | --- | --- | --- | --- |
| P01 | W00 | 개발 순서 | `scripts/moon-phases-baseline-qa.mjs`, `docs/qa/moon-phases/baseline/report.json` | (없음) |
| P02 | W01 | 달 모형: 식, 상수, 시계 | `src/earth-moon.js`, `src/earth-moon.d.ts`, `tests/earth-moon.test.js` | (없음) |
| P03 | W10 | 화면과 조작(조작과 재생), 그림을 그리는 규칙, 기록의 데이터 계약, 화면 문구 | `moon-phases-texts.ts`, `moonPhases.ts`, `moonPhases.test.ts` | `types.ts` |
| P04 | W11 | 화면과 조작, 기록의 데이터 계약, 자료 카드, 코드 구조 | `MoonPhasesPanel.tsx`, `moonPhases.css` | `catalog.ts`, `journal.ts`, `activity-routing.ts`(+시험), `InstrumentPanel.tsx`, `ExplorationScreen.tsx`, `moonPhases.test.ts`, `scripts/panel-ux-browser-qa.mjs` |
| P05 | W12 | 화면과 조작, 그림을 그리는 규칙, 화면 문구 | `earthMoonSvg.tsx` | `MoonPhasesPanel.tsx`, `moonPhases.css`, `moonPhases.ts`(+시험) |
| P06 | W13 | 미션 moon-phases, 일지 화면, 코드 구조, 화면 문구(미션과 일지) | `earthMoonComparison.ts`(+시험), `EarthMoonJournalCards.tsx` | `types.ts`, `journal-texts.ts`, `moonPhases.ts`, `missions.ts`(+시험), `JournalPanel.tsx`, `ExplorationScreen.tsx` |
| P07 | W14 | 검수 시나리오(1단계 브라우저 검수) | `scripts/moon-phases-browser-qa.mjs`, `docs/qa/moon-phases/stage1/` | (없음) |
| P08 | W20 | 비행 장면 고침, 검수 시나리오(2단계 검수) | `tests/earth-moon-flight.test.js`, `docs/qa/moon-phases/stage2/`, `docs/moon-phases-acceptance.ko.md` | `src/app.js`, `src/data.js`, 검수 스크립트 둘 |
| P09 | W30 | 수업 목표와 완료 기준, 개발 순서, 검수 시나리오 | `docs/moon-phases-acceptance.ko.md`(P08을 뺐을 때) | `docs/moon-phases-design.ko.md`(판 기록) |

### 이 가이드를 쓰며 설계서에 더한 것

프롬프트를 쓰다가 설계서에 빠진 것 셋을 찾아 설계서에 더했다. 판은 v1.0 그대로다. 설계서를 Markdown으로 내보낸 뒤 이 셋이 들어 있는지 본다.

- "화면 문구"의 "값 네 줄" 표. 보기마다 네 줄의 이름과 값을 적었다. 삭일 때의 "삭 (보이지 않음)"도 여기에 있다.
- "고칠 파일" 표 아래의 `missions.test.ts`. 이 파일의 `pairs` 표가 미션마다 기록 한 쌍을 요구한다.
- "일지 화면" 표 아래의 한 문단. 카드가 있는 곳에서는 `details` 목록을 다시 그리지 않는다.

### 출처

- [움직이는 태양계 · 달의 모양이 바뀌는 까닭 상세 설계서](https://claude.ai/artifact/9tK8vDqb55VxhWq8fKpjZn): 값, 식, 화면 문구, 검수 번호의 기준
- [달의 모양 수업 화면 시안](https://claude.ai/artifact/Hw9VJ4K7adyLqPcaKa69Lc): 확인 항목에서 화면을 견주는 쪽
- [움직이는 태양계 · 지구·달 보강안](https://claude.ai/artifact/1Lqy9iCoqBbYpoexrUuzs4): 이 수업의 출발점인 후보 A
- [kimyounggaur/the\_moving\_solar\_system](https://github.com/kimyounggaur/the_moving_solar_system)의 `main`, 커밋 `8c50527d81a5cb1f3317c91704cfdf692df3a948`. 읽기만 했다. 설계서가 읽은 파일에 더해 `missions.test.ts`, `scripts/mars-sunset-browser-qa.mjs`, `scripts/panel-qa-controls.mjs`, `tests/comet-system.test.js`, `docs/mars-sunset-acceptance.ko.md`를 읽었다.
- 수성·금성 보강 바이브코딩 프롬프트 가이드 v1.0(마크다운 파일): 규칙 확인, 확인 항목, 이어 하기, 문제 해결의 틀을 같게 맞춘 문서
- 과학 자료의 출처는 설계서의 "출처" 절에 있다. 이 가이드는 그 값을 옮겼고 새 자료를 더하지 않았다.
