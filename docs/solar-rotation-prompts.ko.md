# 움직이는 태양계 · 자전 비교 1단계 프롬프트 가이드

Dec 4, 2026 · @김영걸

Doc의 W01\~W04를 AI 코딩 도구에 차례로 붙여 넣을 프롬프트로 옮겼다. 0단계에서 규칙을 확인받고, 1\~4단계는 한 단계씩 넣어 확인 항목을 모두 통과한 뒤 다음으로 간다.

## 쓰는 법

프롬프트는 P00부터 P04까지 순서대로 하나씩 붙여 넣는다. 단계마다 AI의 보고를 받고 확인 항목을 직접 본 뒤, 모두 통과하면 커밋하고 다음 단계로 간다.

### 준비

1. 저장소 `kimyounggaur/the_moving_solar_system`를 저장소 파일을 읽고 명령을 실행할 수 있는 AI 코딩 도구(Claude Code, Cursor 등)로 연다. 처음이면 `npm install`을 먼저 실행한다.
2. `main`에서 브랜치 `solar-rotation-stage1`을 만든다.
3. 설계서를 저장소에 넣는다. 설계서의 문서 이름을 누르고 Export에서 Markdown을 고른다(폰 앱에서는 Share 아래에 Export가 있다). 받은 파일을 `docs/solar-rotation-design.ko.md`로 저장한다. AI 도구에 파일을 첨부하고 "이 파일을 docs/solar-rotation-design.ko.md로 저장해 줘"라고 해도 된다.
4. [자전 비교 모형](https://claude.ai/artifact/MZH16YmYNUWM3hkw6KoYW9)을 옆에 열어 둔다. 2·3단계 결과가 이 모형과 비슷하게 보이면 된다.

### 단계 한눈에 보기

| 단계 | 프롬프트 | 설계서 | 만드는 것 | 끝났다는 표시 |
| --- | --- | --- | --- | --- |
| 0 | P00 | 없음 | 없음. 규칙을 읽고 답한다 | 확인 질문 8개 정답 |
| 1 | P01 | W01 | 자전 모형과 고정 문구, 단위 시험 | `npm run check` 통과, 고정표 값 일치 |
| 2 | P02 | W02 | 관측용 구, 셰이더, 표식, 카메라 맞춤, 들고 나기 | 콘솔 `__views.solarRotation(24.936)`에서 휜 선과 표식 세 개, 나오는 길 여섯 가지 |
| 3 | P03 | W03 | 패널, 재생, 알림, 범례, 진입 두 곳, 폰 배치 | 한 차시 일곱 걸음이 폰 크기에서 끝까지 된다 |
| 4 | P04 | W04 | 브라우저 검사 스크립트, 인수 문서 | SR-01\~SR-14 결과 기록, 평소 장면 해시 일치 |
| 이어 하기 | P99 | 없음 | 없음 | 새 대화가 지난 상태를 맞게 말한다 |

설계서의 개발 순서 표도 이 경계에 맞게 고쳤다. `app.js`의 들고 나는 연결을 W02로 옮겨, 2단계 끝에서 장면을 직접 볼 수 있게 했다.

### 한 단계를 끝내는 법

1. 프롬프트를 붙여 넣는다. AI는 P00의 보고 양식으로 보고한다.
2. 확인 항목을 위에서부터 직접 본다. 하나라도 실패하면 다음으로 가지 않고, 문제 해결 프롬프트에서 증상에 맞는 것을 쓴다.
3. 모두 통과하면 "확인 끝. 'W01 자전 모형'으로 커밋해 줘"처럼 단계 이름으로 커밋을 맡긴다.
4. 대화가 길어지면 새 대화를 연다. P00, 정답 확인, P99, 다음 단계 프롬프트 순서로 넣는다.

### 확인한 것과 못 한 것

- 고정표의 수치는 계산 스크립트로, 셰이더와 화면 배치는 three.js 0.180으로 만든 독립 모형으로 확인했다.
- 프롬프트를 실제 AI 코딩 도구에 넣어 돌려 보지는 않았다.
- `app.js`의 줄 번호는 기준 커밋 `8c50527`의 것이다. 앞 단계에서 줄이 늘어나면 함수와 변수 이름으로 찾는다.

## 0단계 · P00 고정 규칙과 이해 확인

AI가 코드를 고치기 전에 고정 수치와 규칙을 읽고 답하게 하는 단계다. 답이 아래 정답표와 다르면 "고정 수치와 절대 규칙을 다시 읽고 Q○에 다시 답해"라고만 하고, 모두 맞을 때까지 1단계로 가지 않는다.

```text
[P00 · 자전 비교 1단계 헌법]
너는 저장소 kimyounggaur/the_moving_solar_system에서 "자전 비교" 기능의 1단계(일반 비행의 관측 장면)를 만든다.
이번 메시지에서는 파일을 고치지 않는다. 아래를 읽고 맨 끝의 확인 질문에만 답하라.

[먼저 읽을 파일]
- docs/solar-rotation-design.ko.md: 설계서. 이 프롬프트와 다른 곳이 있으면 이 프롬프트를 따른다.
- src/comet-observation.js, src/comet-observation.css: 따라 할 관측 세션의 모양
- src/app.js에서 cometObservation이 나오는 모든 줄과 enterCometObservation, endCometObservation, failCometObservation, updateCometObservation, fitCometObservation
- src/solar-activity.js(centerDir 좌표식), src/solar-visuals.js, src/solar-ui.js, src/data.js의 태양 항목, src/neptune-camera.js의 applyNeptuneViewOffset
- tests/solar-activity.test.js, tests/comet-observation.test.js, scripts/comet-observation-qa.mjs

[기능]
태양의 관측 목록에서 "자전 비교"를 누르면 태양 하나만 남은 장면이 열린다. 적도·30°·60° 표식 세 개가 우주에 고정한 흰 점선(기준선)에서 함께 출발하고, 위도가 높을수록 늦게 한 바퀴를 돈다. 학생은 재생, 시점 버튼, 날짜 슬라이더로 날짜를 움직이며 세 표식을 비교한다.

[고정 수치] 이 값 밖의 값을 쓰지 않는다.
- ω(φ) = A + B·sin²φ + C·sin⁴φ (도/일). A = 14.437, B = −1.48, C = −2.99
- 뒤처짐 lag(φ, d) = (A − ω(φ)) × d (도)
- 날짜 0~36일, 재생 1초에 3일, 슬라이더 0.1일 간격, 모형 판 이름 solar-rotation-mdi9610-v1
- 표식: equator(적도, 0°, 원, #ffffff), mid(30°, 30°, 삼각형, #9be7ff), high(60°, 60°, 사각형, #e6c2ff). 테두리 #0b141c
- 트랙 글자는 각도를 Math.round로 1° 단위로 만든 뒤 바퀴 수와 한 바퀴 안 각도를 센다(359.6° → "1바퀴 +0°"). 뒤처짐도 Math.round.

| 값 | 적도 | 30° | 60° |
|---|---|---|---|
| 하루에 도는 각 | 14.437° | 13.880° | 11.645° |
| 한 바퀴 | 24.936일 | 25.936일 | 30.914일 |
| 24.936일 트랙 | 1바퀴 +0° | 346° · 14° 뒤 | 290° · 70° 뒤 |
| 30.914일 트랙 | 1바퀴 +86° | 1바퀴 +69° · 17° 뒤 | 1바퀴 +0° · 86° 뒤 |
| 36일 트랙 | 1바퀴 +160° | 1바퀴 +140° · 20° 뒤 | 1바퀴 +59° · 101° 뒤 |

- 장면 구도: 기준선은 월드 +Z 방향이다. 카메라는 기준선에서 방위 −35°, 높이 +15°에 둔다. 시야각 24°. 원반 지름은 안전 영역 짧은 변의 88%.

[절대 규칙]
R1. 평소 태양의 회전 식 sunMesh.rotation.y = simSpin * TWO_PI / (SPIN_T.sun * 3)과 전역 시계 simOrbit, simSpin을 바꾸지 않는다. 세션은 들어올 때 sunMesh.rotation.y를 한 번 읽기만 한다.
R2. src/solar-activity.js, src/solar-visuals.js, 기존 시험, docs/qa의 기존 기록은 고치지 않는다.
R3. 관측용 태양 구는 새 메시다. 지오메트리는 sunMesh.geometry를 같이 쓰고 해제하지 않는다. 표면 그림은 매 프레임 sunMesh.material.map을 읽고 복제하지 않는다.
R4. 세션이 꺼져 있으면 아무것도 만들거나 그리거나 계산하지 않는다. ?capture&t=3&solar=off의 네 장면(전체, 달 주야경계, 토성, 태양 세부)은 기준 빌드와 픽셀까지 같아야 한다.
R5. 관측은 한 번에 하나만 켠다. 혜성·엔셀라두스·유로파·자기권 관측과 서로 끝낸다.
R6. 세션이 바꾼 것(카메라 위치·up·시야각·뷰 오프셋, 컨트롤 거리, 숨긴 객체, body 클래스, 패널, 초점)은 어느 길로 나가든 되돌린다. 기준은 endCometObservation이다.
R7. 새 의존성을 더하지 않는다. three 0.180의 기존 기능만 쓴다.
R8. 버튼과 입력은 44×44 CSS px 이상, 가로 넘침 없음. prefers-reduced-motion이면 저절로 재생하지 않는다.
R9. 화면 글자는 프롬프트에 적힌 고정 문구만 쓴다. 1단계부터는 src/solar-rotation.js의 SOLAR_ROTATION_COPY가 기준이다. 새 문구를 지어내지 않는다.
R10. 지시받은 단계의 일만 한다. 다음 단계 일을 미리 하지 않고, 커밋은 내가 요청할 때만 한다.
R11. 설계서와 이 프롬프트에 없는 결정이 필요하면 멈추고 묻는다.
R12. 단계가 끝났다는 것은 npm run check(시험, 타입 검사, 빌드)가 통과했다는 뜻이다.

[보고 양식] 단계가 끝날 때마다 이 순서로 보고한다.
1. 만든 파일과 고친 파일(app.js는 고친 자리를 함수 이름으로)
2. npm run check 결과(시험 개수, 실패 0인지)
3. 고정 수치·문구와 다르게 한 곳과 그 이유(없으면 "없음")
4. 내가 화면에서 확인할 것
5. git status

[확인 질문] 각각 한두 문장으로 답하라.
Q1. 24.936일째 60° 표식의 트랙 글자는?
Q2. 각도가 359.6°인 적도 표식은 어떻게 표시하는가?
Q3. 관측용 구의 회전 각도는 어떻게 정하는가? simSpin을 써도 되는가?
Q4. 관측용 구의 표면 그림은 어디서 가져오고, 왜 복제하지 않는가?
Q5. 세션 중 카메라 시야각은 몇 도이고, 나갈 때 무엇을 하는가?
Q6. 재생 중 자동 멈춤은 언제, 몇 번 일어나는가?
Q7. 세션을 한 번도 열지 않았는데 고정 캡처가 바뀌었다면 어떤 규칙을 어긴 것인가?
Q8. 혜성 관측이 켜진 채 자전 비교에 들어가면 무엇이 먼저 일어나야 하는가?
```

### 정답표

| 질문 | 맞는 답 |
| --- | --- |
| Q1 | 290° · 70° 뒤 |
| Q2 | 1바퀴 +0°. 360°로 반올림한 뒤 바퀴를 센다 |
| Q3 | 들어올 때 읽어 둔 sunMesh.rotation.y에 A × 날짜를 라디안으로 바꿔 더한다. simSpin은 쓰지 않는다(R1) |
| Q4 | 매 프레임 sunMesh.material.map을 읽는다. 화질 전환을 따라가고 큰 그림을 그래픽 메모리에 두 번 올리지 않기 위해서다 |
| Q5 | 24°. 들어올 때 원래 값을 저장했다가 어느 길로 나가든 되돌리고, 뷰 오프셋도 지운다 |
| Q6 | 재생 중 날짜가 24.936일을 아래에서 위로 지날 때 한 번. 날짜를 그 아래로 되돌리면 다시 준비된다 |
| Q7 | R4. 세션이 꺼져 있을 때 무언가를 만들거나 그렸다 |
| Q8 | 혜성 관측을 먼저 끝내고(되돌리기까지) 그다음 들어간다(R5) |

## 1단계 · P01 W01 자전 모형

화면 없이 시험만으로 끝나는 단계다. 수치와 화면 글자가 모두 이 단계에서 만드는 파일 하나에 모인다.

```text
[P01 · W01 자전 모형]
P00의 고정 수치와 절대 규칙을 지킨다. 이번에는 아래 두 파일만 만든다. 다른 파일은 고치지 않는다.

1) src/solar-rotation.js
three.js를 불러오지 않는 순수 모듈이다. 불러올 때 부수 효과가 없다.
내보낼 것:
- SOLAR_ROTATION: Object.freeze로 얼린 설정. version 'solar-rotation-mdi9610-v1', A 14.437, B -1.48, C -2.99, maxDay 36, daysPerSecond 3, sliderStep 0.1, measuredLatitude 75, markers
  markers는 배열과 항목을 모두 얼린다.
  { id: 'equator', label: '적도', spoken: '적도', latitude: 0, shape: 'circle', color: '#ffffff' }
  { id: 'mid', label: '30°', spoken: '30도', latitude: 30, shape: 'triangle', color: '#9be7ff' }
  { id: 'high', label: '60°', spoken: '60도', latitude: 60, shape: 'square', color: '#e6c2ff' }
- solarRotationRate(latitudeDeg): A + B·sin²φ + C·sin⁴φ (도/일)
- solarRotationPeriod(latitudeDeg): 360 / rate (일)
- solarRotationLag(latitudeDeg, day): (A − rate) × day (도)
- solarRotationProgress(latitudeDeg, day): { degrees, laps, within }. degrees = rate × day, whole = Math.round(degrees), laps = Math.floor(whole / 360), within = whole − laps × 360
- clampSolarRotationDay(value): Number.isFinite(value)가 아니면 0, 맞으면 0~36으로 자른다
- sampleSolarRotation(day): 날짜를 자른 뒤 표식 세 개의 배열. 항목은 { id, label, spoken, latitude, shape, color, rate, period, degrees, laps, within, lag, lapDay }. lapDay는 laps가 1 이상이면 period, 아니면 null
- formatSolarRotation(sample): 트랙 글자. 적도는 "87°", "1바퀴 +0°". 다른 표식은 "346° · 14° 뒤", "1바퀴 +69° · 17° 뒤". 뒤처짐은 Math.round
- formatSolarRotationSpoken(sample): 트랙 줄의 aria-label. "적도 표식, 1바퀴 더하기 0도", "30도 표식, 346도, 적도보다 14도 뒤"
- formatSolarRotationDay(day): "24.9일째" (소수 한 자리)
- formatSolarRotationLaps(day): "한 바퀴: 적도 24.9일 · 30° 25.9일 · 60° —" (lapDay를 소수 한 자리로, null이면 —)
- formatSolarRotationSummary(day): 아래 [상태 한 줄]
- SOLAR_ROTATION_COPY: 아래 [알림], [범례], [이름표]를 담은 얼린 객체. 숫자가 들어간 문구는 모듈을 불러올 때 모형으로 계산해 만든다. 결과 문자열은 아래와 글자까지 같아야 한다.

[상태 한 줄] 마친 표식 = laps가 1 이상인 표식. {a}, {b} = 30°, 60° 표식의 Math.round(lag)
- day < 0.05: 세 표식이 기준선에 나란히 있습니다. 자전 재생을 누르세요.
- 마친 표식 없음: 적도 표식이 앞서 갑니다. 30° 표식은 {a}°, 60° 표식은 {b}° 뒤에 있습니다.
- 적도만: 적도 표식이 한 바퀴를 마쳤습니다. 30° 표식은 {a}°, 60° 표식은 {b}° 뒤에 있습니다.
- 적도와 30°: 적도와 30° 표식이 한 바퀴를 마쳤습니다. 60° 표식은 {b}° 뒤에 있습니다.
- 셋 다: 세 표식이 모두 한 바퀴를 마쳤습니다. 위도가 높을수록 오래 걸렸습니다.

[알림] SOLAR_ROTATION_COPY.announce
- enter: 자전 비교. 세 표식이 기준선에 나란히 있습니다. 자전 재생을 누르세요.
- equatorLap: 적도 표식이 한 바퀴를 마쳤습니다. 30도 표식은 14도, 60도 표식은 70도 뒤에 있습니다.
- midLap: 30도 표식이 25.9일 만에 한 바퀴를 마쳤습니다.
- highLap: 60도 표식이 30.9일 만에 한 바퀴를 마쳤습니다.
- end: 36일째입니다. 위도가 높을수록 한 바퀴가 오래 걸렸습니다.
- restart: 처음부터 다시 재생합니다.
- presetStart: 처음, 0일째. 세 표식이 기준선에 나란히 있습니다.
- presetEquator: 적도 한 바퀴, 24.9일째. 30도 표식은 14도, 60도 표식은 70도 뒤에 있습니다.
- presetHigh: 60도 한 바퀴, 30.9일째. 30도 표식은 17도, 60도 표식은 86도 뒤에 있습니다.
- failed: 자전 비교를 준비하지 못했습니다. 다시 열어 주세요.

[범례] SOLAR_ROTATION_COPY.legend, 이 순서로
1. 흰 점선은 우주에 고정한 기준선입니다. 태양과 함께 돌지 않습니다.
2. 굵은 선은 처음에 기준선 위에 있던 표면입니다. 옅은 선은 30° 간격으로 놓은 같은 선입니다.
3. 세 표식과 선은 설명을 위한 가상 표시입니다.
4. 태양은 기체(플라스마)로 된 공이라 단단한 행성처럼 한 덩어리로 돌지 않습니다.
5. 적도가 가장 빠르고 극으로 갈수록 느립니다. 과학자들은 흑점의 움직임을 따라가다 이 차이를 처음 알아냈습니다.
6. 빠르기는 관측 평균값입니다. 크기와 시간은 보기 좋게 조정했습니다.

[이름표] SOLAR_ROTATION_COPY.labels
title 자전 비교 / presetStart 처음 / presetEquator 적도 한 바퀴 / presetHigh 60° 한 바퀴 / play 자전 재생 / pause 자전 일시정지 / minus −1일(aria-label 하루 전으로) / plus +1일(aria-label 하루 뒤로) / slider(aria-label 지난 날수) / legend 범례 / reset 시점 복원 / exit 관측 종료(aria-label 자전 비교 종료) / highlightTitle 자전 비교 / highlightDesc 위도가 다른 세 표식이 한 바퀴 도는 시간을 견주어 봅니다.

2) tests/solar-rotation.test.js
node:test와 node:assert/strict를 쓰고 tests/solar-activity.test.js와 같은 형식으로 쓴다. 반드시 넣을 시험:
- P00 고정표의 모든 칸. 빠르기는 1e-6, 한 바퀴 날수는 1e-3, 트랙 글자는 문자열 일치
- 6일: "87°", "83° · 3° 뒤", "70° · 17° 뒤". 12.5일: "180°", "174° · 7° 뒤", "146° · 35° 뒤"
- 반올림 경계: 적도 degrees가 359.4이면 "359°", 359.6이면 "1바퀴 +0°"
- 남북 대칭 rate(-30) === rate(30), 극 rate(90) = 9.967
- clamp: -5 → 0, 40 → 36, NaN → 0, Infinity → 0, '3' → 0
- 상태 한 줄: 6일 "적도 표식이 앞서 갑니다. 30° 표식은 3°, 60° 표식은 17° 뒤에 있습니다.", 25.94일 "적도와 30° 표식이 한 바퀴를 마쳤습니다. 60° 표식은 72° 뒤에 있습니다.", 그리고 0일, 24.936일, 31일
- 한 바퀴 줄: 0일 "한 바퀴: 적도 — · 30° — · 60° —", 24.936일 "한 바퀴: 적도 24.9일 · 30° — · 60° —", 31일 "한 바퀴: 적도 24.9일 · 30° 25.9일 · 60° 30.9일"
- aria-label: 24.936일 적도 "적도 표식, 1바퀴 더하기 0도", 30° "30도 표식, 346도, 적도보다 14도 뒤"
- 알림·범례·이름표 문자열이 위 목록과 글자까지 같다
- SOLAR_ROTATION, markers, SOLAR_ROTATION_COPY가 얼어 있다
- 같은 입력이면 같은 출력이고, 받은 객체를 바꾸지 않는다

3) npm run check를 통과시킨다.
끝나면 P00의 보고 양식으로 보고하라.
```

### 확인 항목

- [ ] T1. AI 보고에서 `npm run check`가 통과했고 실패가 0이다.
- [ ] T2. 보고 3번(고정값과 다르게 한 곳)이 "없음"이다.
- [ ] T3. `git status`에 새 파일 두 개(`src/solar-rotation.js`, `tests/solar-rotation.test.js`)만 있다.
- [ ] T4. 시험 이름에 24.936일, 30.914일, 36일, 반올림 경계, 상태 한 줄이 보인다.
- [ ] T5. 터미널에서 아래 줄을 실행하면 `[ '1바퀴 +0°', '346° · 14° 뒤', '290° · 70° 뒤' ]`가 나온다.

```text
node -e "import('./src/solar-rotation.js').then(m => console.log(m.sampleSolarRotation(24.936).map(m.formatSolarRotation)))"
```

## 2단계 · P02 W02 장면과 들고 나기

이 단계가 끝나면 콘솔의 `__views.solarRotation(day)`로 장면에 들어가 볼 수 있고, 여섯 길로 나올 수 있다. 셰이더는 자전 비교 모형에서 렌더해 본 코드를 그대로 넣었다.

```text
[P02 · W02 장면과 들고 나기]
P00 규칙을 지키고, 1단계의 src/solar-rotation.js를 쓴다. 이 단계가 끝나면 콘솔의 __views.solarRotation(day)로 장면에 들어가고, 여섯 길로 나올 수 있어야 한다. 재생, 시점 버튼, 트랙, 범례, 화면의 진입 버튼은 3단계 일이다.

1) src/solar-rotation-visuals.js
- createSolarRotationVisuals({ sunMesh }) → { group, sphere, sprites, begin(entryAngle), update(camera, { day, width, height }), getState(), dispose() }
- group을 만들어 sunMesh의 월드 위치에 둔다. 장면에 더하는 일은 세션이 한다.
- sphere = new THREE.Mesh(sunMesh.geometry, 맨 아래 [셰이더 상자]의 ShaderMaterial). 지오메트리는 dispose하지 않는다(R3).
- begin(entryAngle): startLon = −entryAngle. update에서 sphere.rotation.y = entryAngle + A × day × π / 180.
- update마다 유니폼을 채운다: map = sunMesh.material.map ?? null, hasMap = map ? 1 : 0, day, coeff = (A, B, C), startLon.
- 표식: Sprite 세 개를 sphere의 자식으로 둔다. 모양 그림은 96×96 캔버스에 그린다. lineJoin 'round', lineWidth 12, strokeStyle '#0b141c', fillStyle은 표식 색. 원은 arc(48, 48, 30), 삼각형은 (48,14) (84,78) (12,78), 사각형은 rect(18, 18, 60, 60). stroke 다음 fill. CanvasTexture의 colorSpace는 SRGBColorSpace.
- SpriteMaterial: sizeAttenuation false, depthTest false, depthWrite false, toneMapped false, transparent true.
- 표식 로컬 위치: 위도 φ, 경도 λ = startLon − lag(φ, day)(라디안), 반지름 × 1.01. 좌표는 solar-activity.js의 centerDir와 같다: x = cos φ sin λ, y = sin φ, z = cos φ cos λ.
- 표식 크기: 화면에서 지름 22 CSS px. sprite.scale = 22 × 2 × tan(fov / 2) / height.
- 표식 불투명도: 그 자리의 면이 카메라 반대쪽이면 0. 앞면이면 edge = (원반 화면 반지름 − 원반 중심에서 표식까지의 화면 거리) / 11을 smoothstep(0.6, 1.6, edge)에 넣은 값. 원반 화면 반지름 = r / √(d² − r²) / tan(fov / 2) × height / 2 (d는 카메라와 태양 중심의 거리).
- getState(): { entryAngle, rotationY, markers: [{ id, opacity, screen: [x, y], pinVisible }] }. pinVisible은 앞면이고 edge > 1.6일 때 true.
- 순수 함수로도 내보낸다: solarRotationMarkerLocal(latitudeDeg, day, startLon, radius, target), solarRotationMarkerOpacity(edge, facing).
- dispose(): 셰이더 재질, 표식 텍스처와 재질을 버리고 group을 장면에서 뗀다. sunMesh.geometry와 sunMesh.material.map은 버리지 않는다.

2) src/solar-rotation-observation.js (이번에는 뼈대)
- export const SOLAR_ROTATION_VIEW = Object.freeze({ azimuthDeg: -35, elevationDeg: 15, fovDeg: 24, fill: 0.88, minDistanceRatio: 1.6, maxDistanceRatio: 2 })
- export function fitSolarRotationView({ camera, center, radius, safeRect, width, height, preservePosition }) → { position, target, minDistance, maxDistance, safeRect }
  · applyNeptuneViewOffset(camera, safeRect, width, height)로 투영 중심을 안전 영역 가운데로 옮긴다. fitCometObservationView와 같다.
  · t = tan(fov / 2). fill = 0.88 × min(t × 안전영역높이 / height, t × camera.aspect × 안전영역너비 / width). 거리 = √(r² + (r / fill)²).
  · 방향: preservePosition이 없으면 (cos15° · sin(−35°), sin15°, cos15° · cos(−35°)). 있으면 center에서 그 위치로 가는 방향을 지키고, 거리는 max(맞춤 거리, 지금 거리).
  · minDistance = r × 1.6, maxDistance = 맞춤 거리 × 2. 카메라 위치는 바꾸지 않고 값만 돌려준다.
- export function createSolarRotationObservation({ scene, sunMesh, reduceMotion, onExit, onResize }) → { group, enter({ day }), exit(), update(camera, settings), fit(camera, { preserve }), seek(day), dispose(), focus(), get active(), get needsAnimation(), getState() }
  · 화면: #ui 안에 <section id="solar-rotation-observation" hidden>. 이번에는 제목 줄(labels.title과 formatSolarRotationDay(day))과 관측 종료 버튼(id solar-rotation-exit, aria-label 자전 비교 종료, 누르면 onExit)만 둔다.
  · 이름표 층: #ui 안의 <div class="solar-rotation-pins">에 표식 이름표 세 개. 표식 바로 아래 14px, pinVisible일 때만 보인다.
  · layout(width, height): comet-observation.js의 layout처럼 .topbar, #selector, #ship-views, #wind-toolbar-row, #time-toolbar, #panel.open을 피해 패널을 놓는다. 안전 영역은 좌우 12px, 패널 아래 10px부터 화면 아래 12px까지다.
  · enter({ day = 0 }): 처음 한 번 자원을 만들고, visuals.begin(sunMesh.rotation.y), 날짜는 clampSolarRotationDay(day), 멈춘 상태. 이미 켜져 있으면 seek(day)만 한다.
  · seek(day): 날짜를 자르고 멈춘다. 이번 단계에서 날짜는 seek로만 바뀐다. needsAnimation은 이번 단계에서 늘 false다.
  · getState(): { active, day, paused, autoPauseArmed, markers(sampleSolarRotation 값 + 트랙 글자 + opacity, pinVisible), safeRect, fovDeg }
  · 모듈 맨 위에서 CSS를 불러오거나 DOM을 만지지 않는다. 단위 시험이 Node에서 이 파일을 불러온다.

3) 스타일
- src/solar-rotation-observation.css를 만들고 app.js에서 불러온다. comet-observation.css의 같은 규칙을 따른다: 패널과 버튼 모양(44px, rgba(8, 14, 20, .94) 바탕), body.solar-rotation-view에서 .caption, #obslog, #wind-controls 숨김, 720px 이하에서 #time-toolbar 숨김, #panel.open·#kbd-help.show·시점 메뉴가 열리면 패널 숨김.
- src/native-panels.css 128줄의 :is(...) 목록에 .solar-rotation-view를 더한다.

4) src/app.js (줄 번호는 기준 커밋 8c50527)
- import { createSolarRotationObservation } from './solar-rotation-observation.js'와 import './solar-rotation-observation.css'
- 상태(266줄 근처): let solarRotationObservation = null; let solarRotationReturn = null; const solarRotationHiddenObjects = new Map();
- 혜성 함수 묶음 뒤(470줄 근처): fitSolarRotation(preserve = false), enterSolarRotation({ day = 0 } = {}), endSolarRotation(restore = true), failSolarRotation(error), updateSolarRotation(view, dt = 0). 순서와 모양은 혜성 함수와 같다.
  · enterSolarRotation: 유로파·혜성·엔셀라두스·자기권 관측을 먼저 끝낸다. 이미 켜져 있으면 seek(day)만 한다. 복귀 정보는 cometReturn의 항목에 camera.fov를 더한다. windState.overviewActive = false, changeView(4, true, false, true), closePanel(), 세션 만들기(??=)와 enter, body에 solar-rotation-view, currentId 'sun', currentHl 'solar-rotation', observationKey 'sun:solar-rotation'. sysGroup, cometRoot, sunGlow, sunMesh, nodes.pluto.body, nodes.charon.body의 원래 visible을 Map에 담고 숨긴다. focused = null, clearStatus(), syncUI(nodes.sun.cfg), syncWindUI(). camera.up은 (0, 1, 0), camera.fov는 24로 두고 updateProjectionMatrix. fitSolarRotation(), 종료 버튼에 초점, captureMode면 renderStill(simOrbit). 오류가 나면 failSolarRotation.
  · endSolarRotation: endCometObservation과 같은 순서로 되돌린다. restore와 상관없이 시야각, up, 뷰 오프셋(clearViewOffset), 컨트롤 거리, 숨긴 객체, body 클래스는 되돌린다. restore가 true면 카메라 위치, 선택, 패널, 초점까지 되돌린다.
  · failSolarRotation: endSolarRotation(), dispose, null로 비우기, showStatus(SOLAR_ROTATION_COPY.announce.failed), console.warn.
  · updateSolarRotation: 켜져 있으면 세션 update(view, { dt, width: innerWidth, height: innerHeight, pixelRatio })를 부르고 숨긴 객체를 다시 숨긴다. 오류가 나면 failSolarRotation.
- 서로 끝내기(R5): enterCometObservation(357줄), enterEnceladusObservation(518줄), enterEuropaObservation(699줄), enterMagnetosphere(878줄) 첫머리에 if (solarRotationObservation?.active) endSolarRotation();
- 나가는 길: select(1935줄 근처. id가 'sun'이고 preset이 'solar-rotation'이면 return enterSolarRotation(), 그 밖에는 켜져 있을 때 endSolarRotation(false)), changeView(1764줄, 혜성과 같은 모양), overview(2026줄, false), 태양풍 토글(3416줄, true), __views.top(3140줄, false), Esc(2633줄 혜성 다음 자리, 조작법 도움말이 닫혀 있을 때)
- 다시 맞추기: refitObservationViews(1633줄)에서는 fitSolarRotation(true), 시점 복원 #resetV(2694줄)에서는 fitSolarRotation(false). 둘 다 켜져 있을 때만, 부른 뒤 return.
- setSolo(1726줄): 혜성 줄 다음에 켜져 있으면 return
- 조건 목록에 세션 추가: 태양풍 흐림(327줄), advanceWind의 active(2931줄), 목표 해제 보호(2981줄), 다시 그리기 needsAnimation 목록(3027줄)
- 갱신: frame(3012줄 다음, updateSolarRotation(view, dt)), __render(3109줄 다음), renderStill(3244줄 다음, updateSolarRotation(camera))
- 검사용: __views.solarRotation = (day = 0) => enterSolarRotation({ day }). __dbgState()의 solar에 rotation: solarRotationObservation?.getState() ?? { active: false }
- VIEW_NAMES(69줄)에 'solar-rotation': '자전 비교'

5) 단위 시험(tests/solar-rotation.test.js에 더한다)
- solarRotationMarkerLocal: 0일에 세 표식의 경도가 모두 startLon. 24.936일에 30°는 startLon − 13.886°, 60°는 startLon − 69.618°(1e-3도). 길이는 반지름 × 1.01.
- solarRotationMarkerOpacity: facing이 0 이하면 0, edge 0.6 이하면 0, 1.6 이상이면 1.
- fitSolarRotationView: 360×640, 390×844, 844×390, 1440×900 네 배치(tests/comet-observation.test.js의 layouts처럼 안전 영역을 준다)에서 원반 투영이 안전 영역 안에 들고, 지름이 안전 영역 짧은 변의 88%(±1px)다. 카메라 위치는 바뀌지 않는다. preservePosition이면 방향이 같다.

6) npm run check를 통과시킨다. 끝나면 P00 보고 양식으로 보고하라.

[셰이더 상자] 그대로 쓴다.
// vertexShader
varying vec2 vUv; varying vec3 vLocal; varying vec3 vN; varying vec3 vEye;
void main() {
  vUv = uv; vLocal = position;
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vEye = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}

// fragmentShader
uniform sampler2D map; uniform float hasMap; uniform float day; uniform vec3 coeff; uniform float startLon;
varying vec2 vUv; varying vec3 vLocal; varying vec3 vN; varying vec3 vEye;
void main() {
  vec3 p = normalize(vLocal);
  float s2 = p.y * p.y;
  float cosLat = sqrt(max(0.0, 1.0 - s2));
  float lag = -(coeff.y * s2 + coeff.z * s2 * s2) * day;
  vec2 uv = vec2(fract(vUv.x + lag / 360.0), vUv.y);
  vec3 picture = textureGrad(map, uv, dFdx(vUv), dFdy(vUv)).rgb;
  float facing = max(0.0, dot(normalize(vN), normalize(vEye)));
  vec3 color = mix(vec3(1.0, .47, .08), picture, hasMap) * (1.0 - .32 * pow(1.0 - facing, 1.35));
  float lon = atan(p.x, p.z);
  float latDeg = degrees(asin(clamp(p.y, -1.0, 1.0)));
  float band = 1.0 - smoothstep(75.0, 80.0, abs(latDeg));
  float m = lon + radians(lag) - startLon;
  float mainValue = sin(m) * cosLat;
  float mainLine = (1.0 - smoothstep(1.4, 2.4, abs(mainValue) / (fwidth(mainValue) + 1e-6))) * step(0.0, cos(m));
  float gridValue = sin(6.0 * m) / 6.0 * cosLat;
  float gridLine = 1.0 - smoothstep(.35, 1.15, abs(gridValue) / (fwidth(gridValue) + 1e-6));
  float w = lon + radians(coeff.x * day) - startLon;
  float startValue = sin(w) * cosLat;
  float dash = step(.5, fract((latDeg + 90.0) / 8.0));
  float startLine = (1.0 - smoothstep(.6, 1.5, abs(startValue) / (fwidth(startValue) + 1e-6))) * step(0.0, cos(w)) * dash;
  vec3 ink = vec3(.012, .03, .05);
  color = mix(color, ink, gridLine * .5 * band);
  color = mix(color, vec3(1.0), startLine * .9 * band);
  color = mix(color, ink, mainLine * band);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
```

### 확인 항목

`npm run dev`로 연 데스크톱 브라우저의 개발자 도구 콘솔에서 본다. 들어가기 전에 `__dbgState().viewFov` 값을 한 번 적어 둔다.

- [ ] T1. `npm run check`가 통과하고 보고 3번이 "없음"이다.
- [ ] T2. `__views.solarRotation(24.936)`: 태양 하나, 원반 중심 오른쪽의 흰 점선, 활처럼 휜 굵은 선, 선 위의 ● ▲ ■가 보인다. 자전 비교 모형의 "적도 한 바퀴"와 같은 모습이고 콘솔 오류가 없다.
- [ ] T3. 이어서 `__views.solarRotation(0)`: 세 표식이 흰 점선 위에 한 줄로 선다.
- [ ] T4. `__dbgState().solar.rotation`이 active true, day 0, fovDeg 24이고, `__dbgState().viewFov`가 24다.
- [ ] T5. 관측 종료 버튼과 Esc가 각각 들어오기 전 화면으로 돌려놓는다. `__dbgState().viewFov`가 적어 둔 값으로 돌아온다.
- [ ] T6. 다시 들어간 뒤 천체 선택(지구), 전체 보기, 시점 전환, 태양풍 스캔을 하나씩 해 본다. 매번 장면이 닫히고 궤도선·혜성·명왕성이 다시 보인다.
- [ ] T7. 장면 안에서 메뉴의 시점 복원을 누르면 처음 구도로 돌아온다. 끌어서 돌리고 휠로 확대할 수 있다.
- [ ] T8. `__views.cometTails()`로 혜성 관측을 켠 채 `__views.solarRotation(12)`를 실행하면 혜성 관측이 먼저 닫힌다.

## 3단계 · P03 W03 패널, 재생, 진입

학생이 쓰는 화면을 완성하는 단계다. 끝나면 한 차시의 일곱 걸음이 폰 크기에서 처음부터 끝까지 된다.

```text
[P03 · W03 패널, 재생, 진입]
P00 규칙을 지킨다. 2단계의 세션 뼈대에 패널 조작과 재생을 더하고, 학생이 쓰는 진입 두 곳을 연다. 화면 글자는 SOLAR_ROTATION_COPY와 src/solar-rotation.js의 format 함수에서만 가져온다(R9).

1) 시간 진행을 순수 함수로 만든다(src/solar-rotation.js에 더한다)
advanceSolarRotationClock(state, dt) → { day, paused, autoPauseArmed, events }
- state는 { day, paused, autoPauseArmed }이고, 받은 state를 바꾸지 않는다.
- 멈춤이면 그대로 돌려준다. 재생 중이면 next = min(36, day + clamp(dt, 0, 0.05) × 3).
- autoPauseArmed이고 day < 적도 한 바퀴 날수 ≤ next이면: day = 적도 한 바퀴 날수(정확히), autoPauseArmed = false, paused = true, events = ['equatorLap']. 남은 시간은 버린다.
- 그렇지 않으면 이번에 30°·60° 한 바퀴 날수를 지났는지 보고 'midLap', 'highLap'을 events에 넣고 day = next. 36에 닿으면 paused = true, 'end'를 넣는다.
seekSolarRotationClock(day) → { day: clampSolarRotationDay(day), paused: true, autoPauseArmed: 그 날짜 < 적도 한 바퀴 날수 − 1e-9 }

2) 패널. section#solar-rotation-observation 안, 위에서 아래 순서
- 제목 줄: labels.title과 formatSolarRotationDay(day)
- 시점 줄: data-solar-rotation-preset="start|equator|high"인 처음·적도 한 바퀴·60° 한 바퀴, 그리고 id solar-rotation-play인 자전 재생(재생 중에는 자전 일시정지). 재생 버튼의 aria-pressed는 멈춤일 때 true다(혜성 재생 버튼과 같은 뜻).
- 날짜 줄: −1일(id solar-rotation-minus), 슬라이더(id solar-rotation-day, 0~36, step 0.1, aria-label 지난 날수, aria-valuetext는 formatSolarRotationDay), +1일(id solar-rotation-plus)
- 세 줄 트랙(id solar-rotation-tracks): 줄마다 이름, 가로 줄 위의 표식 모양(12px SVG, 왼쪽에서 within / 360 위치), 트랙 글자. 격자는 46px 1fr 104px. 줄의 aria-label은 formatSolarRotationSpoken. 숫자는 tabular-nums.
- 한 바퀴 줄(id solar-rotation-laps): formatSolarRotationLaps(day)
- 아래 줄: <details id="solar-rotation-legend"><summary>범례</summary>범례 여섯 문장</details>, 시점 복원(id solar-rotation-reset, 처음 구도로 fit), 관측 종료
- 상태 한 줄(id solar-rotation-summary): formatSolarRotationSummary(day). 두 줄 높이를 늘 잡아 두어 패널 높이가 바뀌지 않는다. 낭독 영역이 아니다.
- 알림 영역(id solar-rotation-live, role="status", aria-live="polite", aria-atomic="true"): comet-stage-announcement처럼 화면에는 보이지 않게 둔다. 아래 3)의 때에만 SOLAR_ROTATION_COPY.announce의 문구를 넣는다. 같은 문구를 다시 넣어야 하면 비웠다가 넣는다.

3) 조작과 알림
- 들어올 때: seekSolarRotationClock(day), 알림 enter
- 재생 버튼: 멈춤이고 day가 36이면 day 0, autoPauseArmed true, 알림 restart 후 재생. 아니면 재생과 멈춤을 바꾼다.
- update(camera, { dt }): 재생 중이면 advanceSolarRotationClock. events마다 알림(equatorLap, midLap, highLap, end)
- 시점 버튼: 정확한 날수(0, solarRotationPeriod(0), solarRotationPeriod(60))로 seek하고 알림 presetStart·presetEquator·presetHigh. 슬라이더는 그 값을 보여 주기만 하고, 0.1로 반올림한 값을 날짜로 쓰지 않는다.
- −1일·+1일·슬라이더 input: seek(멈춤). 알림 없음.
- prefers-reduced-motion이 켜지면 멈춘다. 켜진 채 들어와도 멈춘 상태로 시작한다. 재생은 학생이 누를 때만 한다.
- needsAnimation = active && !paused
- Esc: 범례가 열려 있으면 범례만 닫고 범례의 <summary>에 초점을 둔다. app.js의 cometLegend 처리와 같은 자리에 같은 방식으로 넣는다. 닫혀 있으면 2단계대로 세션을 끝낸다.

4) 배치
- 세로 화면: 패널은 위, 안전 영역은 패널 아래 10px부터
- 높이 460px 이하: 패널을 왼쪽에 너비 318px로, 안전 영역은 패널 오른쪽 12px부터
- 패널에 max-height와 세로 스크롤을 두어, 범례를 펴도 태양 원반 지름이 120px 이상 남게 한다.
- 범례를 펴거나 접을 때, 화면 크기가 바뀔 때 fit(preserve)로 다시 맞춘다(comet-observation.js의 범례 toggle 처리와 같다).
- 버튼, 범례 summary, 입력은 모두 44×44 이상. 가로 넘침 없음. 트랙은 가운데 칸만 줄어든다.

5) 진입 두 곳
- src/data.js: 태양 highlights 끝에 { id: 'solar-rotation', title: '자전 비교', desc: '위도가 다른 세 표식이 한 바퀴 도는 시간을 견주어 봅니다.', camDir: 'solar-rotation' }
- app.js runHighlight: cfg.id === 'sun'이고 h.id === 'solar-rotation'이면 enterSolarRotation()을 부르고 return(혜성 줄 근처)
- src/solar-ui.js: "태양 관측 지점" 묶음에 <button type="button" class="chip" id="solar-observe-rotation">자전 비교</button>를 더하고, solar-observe-activity의 solar-wide를 빼 2×2로 만든다. 클릭 반복문의 목록에 'rotation'을 더한다. 이 버튼은 태양 활동 강조가 꺼져 있어도 누를 수 있다.
- app.js solarUI의 onObserve: preset이 'rotation'이면 enterSolarRotation(), 아니면 지금처럼 select
- 나갈 때 초점이 들어올 때 누른 버튼으로 돌아가는지 확인한다. 2단계의 혜성식 되돌리기(focus, focusHighlight)가 처리해야 한다.

6) 시험(tests/solar-rotation.test.js에 더한다)
- advanceSolarRotationClock: 30·60·120Hz로 3초를 돌리면 세 날짜가 1e-9 안에서 같다(9일). 0일에서 재생하면 적도 한 바퀴 날수에서 정확히 멈추고 events는 ['equatorLap'] 하나다. 거기서 다시 재생하면 'midLap', 'highLap', 'end'가 차례로 나오고 36일에서 멈춘다. 적도 날수 아래로 seek하면 자동 멈춤이 다시 준비된다. 받은 state는 바뀌지 않는다.
- seekSolarRotationClock: −5 → 0, 40 → 36, 적도 날수에서는 autoPauseArmed false
- src/data.js 태양 highlights의 마지막 항목 title·desc가 labels.highlightTitle·highlightDesc와 같다.

7) npm run check를 통과시킨다. 끝나면 P00 보고 양식으로 보고하라. 보고 4번에는 390×844, 360×640, 844×390에서 내가 볼 것을 적는다.
```

### 확인 항목

- [ ] T1. `npm run check`가 통과하고 보고 3번이 "없음"이다.
- [ ] T2. 태양을 고르고 "여기서 해볼 관측"을 열면 넷째 카드가 "자전 비교"이고, 누르면 장면이 열린다. 같은 패널의 "태양 관측 지점"에는 칩 네 개가 2×2로 있고, "자전 비교" 칩으로도 들어간다.
- [ ] T3. 자전 재생을 누르면 약 8초 뒤 24.9일째에 저절로 멈춘다. 트랙은 "1바퀴 +0° / 346° · 14° 뒤 / 290° · 70° 뒤", 상태 한 줄은 "적도 표식이 한 바퀴를 마쳤습니다. …"다.
- [ ] T4. 다시 재생하면 36.0일째에 멈추고, 한 바퀴 줄이 "한 바퀴: 적도 24.9일 · 30° 25.9일 · 60° 30.9일"이다. 한 번 더 누르면 0일부터 다시 간다.
- [ ] T5. 처음·적도 한 바퀴·60° 한 바퀴의 트랙 글자가 P00 고정표와 같다. −1일·+1일·슬라이더가 0\~36일 밖으로 나가지 않는다.
- [ ] T6. 개발자 도구의 기기 모드에서 390×844, 360×640, 844×390을 차례로 본다. 가로 스크롤이 없고, 범례를 펴도 태양이 보이며, 자전 비교 모형과 배치가 비슷하다.
- [ ] T7. 개발자 도구 Rendering 탭에서 prefers-reduced-motion을 reduce로 흉내 내면 재생이 멈춘다.
- [ ] T8. 관측 종료를 누르면 관측 목록 패널로 돌아가고 "자전 비교" 카드에 초점이 있다. 범례가 열린 채 Esc를 누르면 범례만 닫힌다.
- [ ] T9. 가능하면 실제 휴대전화로 열어 자전 비교 모형과 나란히 본다.

## 4단계 · P04 W04 검수

기능 코드는 그대로 두고 검사와 기록만 만드는 단계다. SR-10(평소 장면 해시)이 기준과 다르면 1단계는 끝나지 않은 것이다.

```text
[P04 · W04 검수]
P00 규칙을 지킨다. 기능 코드는 고치지 않는다. 검사에서 버그가 나오면 멈추고 보고한다.

1) 두 빌드를 띄운다
- 기준: git worktree add ../solar-rotation-baseline $(git merge-base HEAD main) 후 그 폴더에서 npm ci, npm run build, npm run preview -- --port 4187 --strictPort
- 이 브랜치: npm run build, npm run preview -- --port 4188 --strictPort
- Playwright는 package.json에 더하지 않는다(R7). 저장소 밖에 설치하고 PLAYWRIGHT_MODULE, CHROMIUM_EXECUTABLE로 가리킨다. scripts/comet-observation-qa.mjs와 같은 방식이다.

2) scripts/solar-rotation-observation-qa.mjs
- scripts/comet-observation-qa.mjs의 구조를 따른다. 환경 변수는 QA_URL(기본 http://127.0.0.1:4188), QA_BASELINE_URL(http://127.0.0.1:4187), QA_OUTPUT_DIR(기본 /tmp/solar-rotation-qa), QA_SECTIONS(기본 desktop,mobile,lifecycle,regression,performance), PLAYWRIGHT_MODULE, CHROMIUM_EXECUTABLE. 실행 예를 파일 맨 위 주석에 적는다.
- 상태는 window.__dbgState().solar.rotation으로 읽는다. 진입은 학생 경로(화면 버튼)와 __views.solarRotation(day)를 둘 다 쓴다.
- 시간은 혜성 검사처럼 기존 애니메이션 루프에 통제된 시계를 넣어 진행한다. 해시는 addInitScript로 잡은 __renderer에서 gl.readPixels로 읽은 결과의 SHA-256이다(PNG 아님).
- 설계서 '검수 시나리오'의 SR-01~SR-14를 하나씩 구현한다.
  SR-01 진입 세 길(관측 카드, 태양 패널 칩, __views) 모두 0일, 멈춤으로 열린다
  SR-02 장면 동안 평소 태양·광채·행성계가 숨고, 나오면 이전 표시 상태 그대로다
  SR-03 시점 버튼 세 개의 트랙 글자가 P00 고정표와 같다
  SR-04 재생 → 24.936일 자동 멈춤 → 재생 → 36일 멈춤 → 누르면 0일부터 다시
  SR-05 30·60·120Hz로 같은 시간을 돌린 날짜가 0.001일 안에서 같다
  SR-06 슬라이더·−1일·+1일이 0~36일을 넘지 않고, 날짜를 되돌리면 한 바퀴 기록이 지워진다
  SR-07 나오는 길 여섯 가지 모두 세션이 꺼진다. 관측 종료와 Esc는 카메라·시야각·선택·패널·초점을 되돌린다
  SR-08 혜성·엔셀라두스·유로파·자기권 관측과 번갈아 켜도 한 번에 하나만 켜진다
  SR-09 같은 창에서 __views.solarRotation(24.936) 캡처 두 번의 해시가 같다
  SR-10 ?capture&t=3&solar=off의 전체, 달 주야경계, 토성, 태양 세부 해시가 QA_BASELINE_URL과 같고, 세션을 열었다 닫은 뒤에도 같다
  SR-11 360×640, 390×844, 844×390에서 버튼 44×44 이상, 가로 넘침 없음, 원반이 안전 영역 안
  SR-12 Tab만으로 모든 조작에 닿고, 알림 다섯 가지(enter, equatorLap, midLap, highLap, end)가 제때 한 번씩 나온다
  SR-13 prefers-reduced-motion을 켜면 재생이 멈추고, 켠 채 들어와도 멈춤으로 시작한다
  SR-14 열고 닫기 20번 뒤 renderer.info.memory의 geometries·textures 수가 같다. 화질 전환과 WEBGL_lose_context 복원 뒤에도 그려진다. 720×480에서 30초씩 잰 p95 프레임 간격 증가가 20% 이내다(비교 대상 __views.sun())
- 결과는 QA_OUTPUT_DIR의 report.json과 캡처다. 실패해도 끝까지 돌고 실패를 기록한다.

3) docs/qa/solar-rotation/report.json: 이번 실행의 report.json을 둔다(docs/qa/comet-observation과 같다).
4) docs/solar-rotation-acceptance.ko.md: docs/solar-activity-acceptance.ko.md의 형식(시험 환경과 범위, 사용자가 따라 해 볼 경로, SR 결과 표, 고정 캡처 해시, 30초 성능 비교, 구현 중 발견하여 수정한 문제). 실제로 돌린 결과만 적고, 돌리지 못한 항목은 '미실행'과 이유를 적는다.
5) npm run check를 통과시킨다. 끝나면 P00 보고 양식에 더해 실행한 명령, SR별 결과, 실패 항목과 원인 추정을 보고하라.
```

### 확인 항목

- [ ] T1. `docs/solar-rotation-acceptance.ko.md`에 SR-01\~SR-14가 모두 있고, 줄마다 통과·실패·미실행과 실제 수치가 있다.
- [ ] T2. SR-10의 네 장면 해시가 기준과 같다. 다르면 문제 해결의 "평소 장면의 고정 캡처가 바뀌었다"로 간다.
- [ ] T3. `docs/qa/solar-rotation/report.json`이 있다.
- [ ] T4. 실패가 있으면 문제 해결 프롬프트로 고치고 P04를 다시 돌린다.
- [ ] T5. 설계서의 "사람이 눈으로 볼 것" 다섯 가지를 실제 휴대전화에서 보고 체크한다.
- [ ] T6. 모두 끝나면 커밋한다. main에 합치기와 배포는 따로 정한다.

## 이어 하기 · P99

새 대화에서는 P00을 먼저 넣어 정답을 확인하고, 그다음 이 블록을 넣는다. 대괄호 칸은 채워서 넣는다.

```text
[P99 · 이어 하기]
저장소 kimyounggaur/the_moving_solar_system의 브랜치 solar-rotation-stage1에서 "자전 비교" 1단계를 이어서 한다.
- 설계서: docs/solar-rotation-design.ko.md
- 값과 문구의 기준: src/solar-rotation.js (1단계 이후)
- 끝낸 단계: [예: P01, P02]
- 마지막 커밋: [git log -1 --oneline 결과]
- 남은 문제: [없음 / 증상 한 줄]
먼저 git status, git log -5 --oneline, npm run check를 실행해 결과를 보여 줘라. '끝낸 단계'와 저장소 상태가 맞는지 확인하고, 맞지 않으면 무엇이 다른지만 말하고 고치지 마라. 맞으면 R1~R12를 한 줄씩 다시 말한 뒤 다음 단계 프롬프트를 기다려라.
```

## 문제 해결 프롬프트

증상이 맞는 프롬프트의 대괄호 칸을 채워 넣는다. 고친 뒤에는 그 단계의 확인 항목을 처음부터 다시 본다.

### 표면 그림에 세로 이음선이 보인다

```text
관측용 태양 구 표면에 세로 이음선이나 끊긴 띠가 보인다([며칠째, 어느 화면]). 조각 셰이더가 밀린 uv를 fract로 감싸고, 밉맵이 튀지 않게 원래 vUv의 미분으로 textureGrad(map, uv, dFdx(vUv), dFdy(vUv))를 쓰는지 확인하라. P02 [셰이더 상자]와 다른 줄이 있으면 상자대로 되돌려라. 고친 뒤 24.936일과 36일 화면을 캡처해 보여 줘.
```

### 표식이 굵은 선 위에 있지 않다

```text
표식이 굵은 선 위에 있지 않다(또는 고위도 표식이 앞서 간다). 부호를 점검하라: 표식 로컬 경도 = startLon − lag, 셰이더 m = lon + radians(lag) − startLon, startLon = −(들어올 때 각도), sphere.rotation.y = 들어올 때 각도 + A × day(라디안). 좌표식은 x = cos φ sin λ, y = sin φ, z = cos φ cos λ다. 24.936일에 60° 표식의 로컬 경도가 startLon − 69.618°인 시험이 통과하는지 보여 주고, 화면을 다시 캡처해 줘.
```

### 들어가는 순간 태양 무늬가 돌아간다

```text
자전 비교에 들어가는 순간 태양 표면 무늬의 방향이 바뀐다. enter가 sunMesh.rotation.y를 읽어 visuals.begin에 넘기는지, 0일의 sphere.rotation.y가 그 값과 같은지 확인하라. simSpin으로 각도를 다시 계산하지 마라(R1). 들어가기 직전과 직후의 캡처를 나란히 보여 줘.
```

### 나온 뒤 화면이 달라졌다

```text
자전 비교에서 나온 뒤 [증상: 예) 화면이 확대돼 보인다 / 궤도선이 없다 / 패널이 안 열린다]. endSolarRotation을 endCometObservation과 한 줄씩 비교해 빠진 되돌리기를 찾아라. 특히 camera.fov와 updateProjectionMatrix, camera.up, clearViewOffset, 숨긴 객체의 원래 visible, body의 solar-rotation-view, controls의 minDistance·maxDistance, 패널과 초점. 나오는 길 여섯 가지(관측 종료, Esc, 다른 천체, 전체 보기, 시점 전환, 태양풍 스캔)를 하나씩 돌린 뒤 __dbgState()의 viewFov, cam, tgt, currentId를 표로 보여 줘.
```

### 평소 장면의 고정 캡처가 바뀌었다

```text
SR-10이 실패했다. ?capture&t=3&solar=off의 [장면] 해시가 기준과 다르다. 세션이 꺼져 있을 때 실행되는 새 코드를 모두 찾아라: 모듈을 불러올 때 만드는 객체, 미리 장면에 더한 group, 새 CSS가 바꾼 배치, solar-ui.js의 2×2 변경이 캡처 화면에 보이는지. 세션은 처음 들어갈 때 만들고, 꺼져 있으면 장면에 아무것도 남지 않아야 한다(R4). 원인을 찾으면 고치기 전에 먼저 설명해 줘.
```

### 재생이 프레임 속도에 따라 다르게 끝난다

```text
재생 결과가 프레임 속도에 따라 다르다(또는 24.936일 자동 멈춤을 건너뛴다). 날짜는 advanceSolarRotationClock 하나로만 바꿔라. dt를 0~0.05로 자르고 3을 곱한다. 이번 프레임에 적도 한 바퀴 날수를 지나면 그 날수에서 정확히 멈추고 남은 시간은 버린다. 36일에서 멈춘다. 30·60·120Hz 시험이 1e-9 안에서 같은지 보여 줘.
```

### 화면 낭독 알림이 너무 많거나 나오지 않는다

```text
화면 낭독 알림이 [재생 중 계속 나온다 / 나오지 않는다]. role="status"는 solar-rotation-live 하나뿐이어야 하고, 들어옴·적도·30°·60° 한 바퀴·끝·다시 재생·시점 버튼 때만 글자를 바꾼다. 상태 한 줄과 트랙은 낭독 영역이 아니다. 같은 문구를 다시 넣어야 하면 비웠다가 넣는다. 알림이 바뀐 순서를 기록하는 브라우저 검사로 확인해 줘.
```

### 폰에서 패널이 태양을 가리거나 가로로 넘친다

```text
[화면 크기]에서 [증상]. layout()이 돌려주는 안전 영역과 패널의 getBoundingClientRect를 출력하라. 세로 화면은 패널 아래, 높이 460px 이하는 패널 오른쪽이 안전 영역이어야 한다. 패널은 max-height와 세로 스크롤로 태양 원반 지름 120px 이상을 남긴다. 트랙은 가운데 칸만 줄이고(46px 1fr 104px), 버튼은 44×44 아래로 줄이지 마라.
```

### 셰이더가 컴파일되지 않는다

```text
관측용 구 셰이더가 컴파일되지 않는다. 콘솔 오류: [붙여 넣기]. RawShaderMaterial이 아니라 ShaderMaterial인지, P02 [셰이더 상자]와 글자가 같은지, #include <tonemapping_fragment>와 #include <colorspace_fragment>가 gl_FragColor 다음에 있는지, 유니폼 이름(map, hasMap, day, coeff, startLon)이 코드와 같은지 확인하라. 고친 뒤 콘솔 오류 0건을 보여 줘.
```

### 다른 관측과 함께 켜진다

```text
자전 비교와 [다른 관측]이 동시에 켜진다. enterSolarRotation이 유로파·혜성·엔셀라두스·자기권을 먼저 끝내는지, 그 넷의 enter 함수가 자전 비교를 먼저 끝내는지 확인하라(R5). 번갈아 20번 켜고 끄는 브라우저 검사로 확인해 줘.
```

### 표식이 가장자리에서 잘리거나 뒤편에서 비친다

```text
표식이 [원반 가장자리에서 반쯤 잘린다 / 태양 뒤편에 있는데 보인다]. SpriteMaterial의 depthTest가 false인지, 불투명도가 뒤편이면 0이고 앞면이면 smoothstep(0.6, 1.6, edge)인지 확인하라(edge = 가장자리까지 남은 화면 거리 / 11). 이름표는 edge가 1.6보다 클 때만 보인다.
```
