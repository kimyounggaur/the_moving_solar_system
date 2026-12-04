# 움직이는 태양계 · 달의 모양이 바뀌는 까닭 상세 설계서

Dec 5, 2026 · @김영걸

지구에서 보는 달의 모양이 날마다 바뀌는 까닭을, 북쪽에서 내려다본 궤도 그림과 "지구에서 본 달" 창을 날짜 하나로 함께 움직여 알아보는 탐사 수업이다. 수업 하나와 미션 하나, 뒤에 올 지구·달 수업들이 함께 쓸 계산 모듈 하나를 만들고, 마지막 단계에서 일반 비행 장면의 달이 늘 같은 면을 지구로 향하게 고친다. 화면은 [달의 모양 수업 화면 시안](https://claude.ai/artifact/Hw9VJ4K7adyLqPcaKa69Lc)에서 만져 볼 수 있다.

## 문서 정보

| 항목 | 내용 |
| --- | --- |
| 판과 상태 | v1.0 · 2026년 12월 5일 · 개발 전 설계 |
| 기준 소스 | `main`의 `8c50527d81a5cb1f3317c91704cfdf692df3a948`. 2026년 12월 5일에 원격 저장소와 같은지 다시 확인했다. 줄 번호는 모두 이 커밋 기준이다. |
| 앞선 문서 | [움직이는 태양계 · 지구·달 보강안](https://claude.ai/artifact/1Lqy9iCoqBbYpoexrUuzs4)의 후보 A |
| 만드는 것 | 탐사 수업 `moonPhases`, 공통 모형 `src/earth-moon.js`, 미션 `moon-phases`, 비행 장면의 달 회전 고침 |
| 저장소에 넣을 이름 | `docs/moon-phases-design.ko.md`. 인수 문서는 `docs/moon-phases-acceptance.ko.md`, 검수 결과는 `docs/qa/moon-phases/` |
| 확인한 방법 | 저장소는 읽기만 했고 게임은 실행하지 않았다. 수치는 이 문서의 식으로 만든 별도 구현에서 계산했고, 그 구현의 시험 15개가 통과했다. |

결정한 것은 일곱 가지다. 앞의 넷은 보강안이 열어 둔 물음에 대한 답이다.

- **달의 추천 활동을 이 수업으로 바꾼다.** 지금의 "충돌구 촬영하기"는 "다른 관측 보기"의 광학 카메라에서 그대로 할 수 있다. 지구의 추천 활동은 건드리지 않는다.
- **화면 용어는 초등 과학의 이름을 쓴다.** 삭, 초승달, 상현달, 보름달, 하현달, 그믐달. 이각은 "해와 벌어진 각", 남중은 "남쪽 하늘 가장 높이"로 적는다.
- **비행 장면은 달의 회전만 고치고, 마지막 단계로 떼어 둔다.** 수업은 비행 장면의 시계를 쓰지 않으므로 이 단계를 빼도 수업은 그대로 동작한다. 지구 자전축을 바로잡는 일은 보강안의 후보 C에서 한다.
- **실제 사례 카드는 이 수업에 두지 않는다.** 날짜가 붙은 일식·월식 사례는 후보 B의 몫이다.
- **보기 셋이 날짜 하나를 함께 쓴다.** "모양", "뜨는 때", "같은 면"을 오가도 달은 같은 자리에 있다.
- **날짜는 삭에서 센 0\~29.5일이고 눈금은 0.1일이다.** 재생은 1초에 1일이며 다음 장면에서 저절로 멈춘다.
- **다른 설계의 코드에 기대지 않는다.** 수성·금성 설계에도 원반의 밝은 부분을 그리는 함수가 있지만, 그 작업이 먼저 들어와 있다고 가정하지 않는다. 들어와 있으면 그쪽 함수를 가져다 쓴다.

### 보강안에서 바꾼 것

- **"달의 뒷면" 하이라이트를 뺐다.** 일반 비행의 카메라는 천체를 고른 순간의 자리에서 천체를 따라 나란히 움직이기만 한다(`src/app.js` 1546행의 `camOffset()`은 해 방향만 기준으로 삼고, 1926행에서 한 번 계산한다). 달이 27초에 한 바퀴 도는 장면에서 뒷면 구도는 몇 초 만에 옆면으로 틀어진다. 지구–달 선을 따라 도는 카메라가 생길 때 다시 넣는다.
- **미션의 기록 조건을 넓혔다.** 보강안은 상현과 보름을 기록하게 했다. 이 설계는 밝게 보이는 부분이 40%포인트 넘게 다른 두 날이면 받아들인다. 삭과 상현, 초승달과 보름도 된다.
- **"지구 그림자 보기"를 더했다.** 미션의 틀린 보기인 "지구 그림자가 가린다"를 학생이 그림에서 직접 따져 볼 수 있게 한다.
- **뜨는 시각의 두 값을 구분했다.** 손잡이를 하루 옮기면 모형의 뜨는 시각은 48.8분 늦어진다. 달이 뜬 뒤 다음에 다시 뜰 때까지는 24시간 50.5분이다. 화면에는 "약 50분"으로 적는다.
- **별을 기준으로 한 한 바퀴(27.3일)는 그림으로 그리지 않는다.** "과학 설명"의 글 한 문단과 모형의 시험으로만 다룬다.

## 수업 목표와 완료 기준

학생이 "달은 언제나 절반이 밝고, 우리가 보는 방향이 달라져서 모양이 바뀐다"를 자기가 남긴 두 기록으로 말할 수 있으면 이 수업은 목적을 이룬 것이다.

| 목표 | 학생이 하는 일 | 확인 근거 |
| --- | --- | --- |
| 달의 모양이 바뀌는 까닭을 안다 | 궤도 그림에서 달을 한 바퀴 돌리며, 밝은 절반과 "지구에서 보이는 쪽"이 겹치는 만큼을 본다 | 밝게 보이는 부분이 삭 0%, 상현달 50%, 보름달 100%, 하현달 50%. 햇빛을 받는 부분은 언제나 절반 |
| 한 바퀴에 걸리는 날수를 안다 | 삭에서 다음 삭까지 날짜를 읽는다 | 29.5일. 상현달 7.4일째, 보름달 14.8일째, 하현달 22.1일째 |
| 지구 그림자 때문이 아님을 설명한다 | "지구 그림자 보기"를 켜고 상현달과 보름달의 자리를 견준다 | 상현달은 그림자에서 90° 떨어져 있는데 반만 보이고, 그림자 쪽에 있는 보름달은 다 보인다 |
| 모양마다 볼 수 있는 때가 다름을 안다 | "뜨는 때" 보기에서 24시간 띠를 읽는다 | 달이 떠 있는 시간이 상현달 12시\~0시, 보름달 18시\~6시, 하현달 0시\~12시. 하루에 약 50분씩 늦어진다 |
| 달이 늘 같은 면을 보이는 까닭을 안다 | "같은 면" 보기에서 표식을 따라간다 | 표식이 언제나 지구를 향한다. 표식이 있는 곳의 시각은 한 달 동안 한 바퀴 돈다(달의 하루 29.5일) |
| 모형과 실제를 구분한다 | "과학 설명"에서 그림이 줄인 것을 읽는다 | 크기와 거리는 실제 비율이 아니다. 실제 궤도는 5°쯤 기울어 있다 |

완료 기준은 셋으로 나눈다.

- **수업 한 차시.** 밝게 보이는 부분이 40%포인트 넘게 다른 두 날을 기록하고, 미션 `moon-phases`에서 정답을 저장한다.
- **1단계(수업과 미션).** 추천 단추에서 수업까지 한 번에 들어가고, 돌아가면 들어오기 전 화면과 포커스가 돌아온다. 장면 단추 여섯 개에서 "날짜별 값" 표의 값이 그대로 나온다. 일반 비행의 고정 캡처 네 장면은 한 화소도 달라지지 않는다.
- **2단계(비행 장면 고침).** 일반 비행에서 달 무늬의 한가운데가 언제나 지구를 향한다. 고정 캡처는 달이 보이는 장면만 달라지고, 바뀐 까닭이 표로 남는다.

검사 항목은 검수 시나리오 절에 번호를 붙여 적었다.

### 다루는 것과 다루지 않는 것

| 다룬다 | 다루지 않는다 | 다루지 않는 까닭 |
| --- | --- | --- |
| 모양이 바뀌는 까닭, 29.5일 주기 | 일식과 월식, 5° 기운 궤도 | 보강안의 후보 B가 실제 비율 그림으로 다룬다 |
| 뜨고 지는 시각의 평균적인 모습 | 계절과 사는 곳에 따라 달라지는 실제 월출 시각 | 모형이 낮과 밤을 12시간씩으로 둔다. "과학 설명"에 한 줄로 알린다 |
| 늘 같은 면, 달의 하루 | 달이 조금씩 흔들려 보이는 것(칭동), 뒷면의 지형 | 원 궤도 모형으로는 나오지 않는다 |
| 달에서 본 지구의 모양과 크기 | 지구에 반사된 빛이 달의 어두운 쪽을 비추는 것 | 밝기를 계산하지 않는다 |
|  | 밀물과 썰물, 계절 | 후보 D와 C의 몫이다. 이 설계의 공통 모형을 이어 쓴다 |

## 학생이 경험하는 한 차시

재생만 하면 한 달이 29.5초다. 멈춰서 읽고 보기를 바꿔 보는 시간을 더하면 8\~10분짜리 활동이다.

1. 달을 고르고 "여기서 해볼 관측"의 **달의 모양이 바뀌는 까닭 보기**를 누른다. 수업이 "모양" 보기, 7.4일째(상현달)로 열린다.
2. 궤도 그림을 읽는다. 왼쪽에서 햇빛이 들어오고, 달은 해 쪽 절반이 밝다. 달 둘레의 굵은 테는 지구에서 보이는 쪽이다. 지금은 밝은 절반과 굵은 테가 반만 겹치고, 아래 "지구에서 본 달" 창에는 오른쪽 절반이 밝은 달이 보인다.
3. 날짜 손잡이를 0일로 끈다. 달이 해 쪽으로 가고, 굵은 테는 어두운 절반만 덮는다. 창의 달이 보이지 않게 된다(삭).
4. **재생**을 누른다. 달이 시계 반대 방향으로 돌다가 3.7일째(초승달)에서 저절로 멈춘다. 다시 누를 때마다 상현달, 보름달, 하현달, 그믐달에서 멈춘다.
5. 보름달에서 **지구 그림자 보기**를 켠다. 그림자는 해 반대쪽으로만 뻗는다. 장면 단추로 상현달에 돌아가면, 달은 그림자에서 90° 떨어져 있는데도 반만 보인다.
6. 상현달에서 **이 날 기록하기**를 누른다. 첫 기록이 생긴다.
7. **뜨는 때** 보기로 바꾼다. 지구 둘레에 정오, 18시, 자정, 6시가 적히고 아래에 24시간 띠가 나온다. 상현달은 12시에 떠서 0시에 진다. 날짜를 하루씩 옮기면 띠가 약 50분씩 밀린다. 보름달은 18시에 떠서 6시에 지므로 밤새 보인다.
8. **같은 면** 보기로 바꾼다. 달에 주황 표식이 붙고, 다른 장면의 자리마다 흐린 표식이 그려진다. 모두 지구를 향한다. 아래 창은 "달에서 본 지구"로 바뀐다. 보름달일 때 달에서 본 지구는 거의 보이지 않고, 삭일 때 둥글다.
9. 보름달에서 **이 날 기록하기**를 누른다. 기록이 두 건이 되고 미션 단추가 강조된다.
10. **미션 풀기**를 누른다. 관측일지의 미션이 열리고 두 기록 카드가 나란히 놓인다. 보기 셋 가운데 하나를 골라 결론을 저장한다.
11. 돌아가기 단추를 누르면 들어오기 전 화면과 포커스가 돌아온다.

5번과 7\~8번은 순서를 바꿔도 된다. 미션에 꼭 필요한 것은 6번과 9번의 기록 두 건뿐이고, 나머지 걸음은 안내 문구가 권하기만 한다. 걸음을 건너뛰어도 수업은 막히지 않는다.

## 화면과 조작

[달의 모양 수업 화면 시안](https://claude.ai/artifact/Hw9VJ4K7adyLqPcaKa69Lc)이 이 절의 화면이다. 이 문서의 식으로 값을 계산하는 독립 쪽이고 게임 코드와 이어져 있지 않다. 기록과 미션은 그 쪽 안에서만 흉내 낸다. 시안의 치수는 헤드리스 크롬 390×844와 320×568에서 쟀다. 가로 넘침이 없고, 누를 수 있는 것은 모두 44px 이상이다.

### 배치

패널은 세 구역이다. 머리줄과 아래 조작 띠는 붙박이이고 가운데 본문만 스크롤된다. 그래서 날짜를 움직이는 동안 궤도 그림이 늘 보인다.

```
390×844 (세로)
┌──────────────────────────────────────┐
│ 달의 모양이 바뀌는 까닭  [과학 설명] [×] │ 48  머리줄
│ [  모양  ] [ 뜨는 때 ] [ 같은 면 ]      │ 44  보기 단추
├──────────────────────────────────────┤
│ 안내 문구 (두 줄까지)                   │ 40  ┐
│ ┌──────────────────────────────┐     │     │
│ │       궤도 그림 300×300       │     │ 300 │ 본문
│ └──────────────────────────────┘     │     │ (스크롤)
│ ┌────────┐ 모양           상현달      │     │
│ │ 보조 창 │ 밝게 보이는 부분   50%     │ 150 │
│ │150×150 │ 햇빛을 받는 부분 언제나 절반 │     │
│ └────────┘ 해와 벌어진 각    90°      │     │
│ 7.4일째 · 상현달 · 밝게 보이는 부분 50%  │ 28  ┘
├──────────────────────────────────────┤
│ 7.4일째 ━━━━━●━━━━━━━━━━━━  [ 재생 ]   │ 44  ┐
│ [삭][초승달][상현달][보름달][하현달] ▸   │ 44  │ 조작 띠
│ [이 날 기록하기][미션 풀기][일지][돌아가기]│ 44  ┘ (붙박이)
└──────────────────────────────────────┘
```

간격 8px 아홉 줄을 더하면 814px다. "뜨는 때" 보기는 보조 창이 가로로 긴 띠가 되고 값 네 줄이 그 아래로 내려가서 본문이 60px쯤 스크롤된다.

### 들어가는 길

| 어디서 | 누르는 것 | 고칠 곳 |
| --- | --- | --- |
| 일반 비행, 달의 정보 패널 | 추천 단추 | 없음. `src/app.js` 2194\~2207행의 단추가 `solar:observe-activity`를 보내고, 탐사 화면이 달의 추천 활동을 연다 |
| 탐사 화면, 달 관측 카드 | 추천 단추(`recommend-observation`) **달의 모양이 바뀌는 까닭 보기** | `activity-routing.ts`의 달 줄 |
| 탐사 화면, 장비 패널 | 달과 광학 카메라일 때 보이는 **달의 모양 보기**(`moon-phases-enter`) | `InstrumentPanel.tsx` |
| 관측일지, 미션 `moon-phases` | 근거가 모자랄 때 보이는 **달의 모양 기록하기** | `JournalPanel.tsx`, `ExplorationScreen.tsx` |

수업은 언제나 "모양" 보기, 7.4일째(상현달), 그림자 꺼짐, 멈춤으로 열린다. 반달이 첫 화면이면 밝은 절반과 굵은 테가 반만 겹치는 모습이 바로 보인다.

### 화면 요소

| 요소 | `data-testid` | 동작 |
| --- | --- | --- |
| 패널 | `moon-phases-panel` | `role="dialog"`, `aria-modal="true"`, `aria-label="달의 모양이 바뀌는 까닭"` |
| 과학 설명 | `moon-phases-explain` | 설명 세 문단을 본문 맨 위에 펼치고 접는다. `aria-expanded` |
| 돌아가기, × | `moon-phases-exit`, `moon-phases-close` | 수업을 닫는다. Esc와 같다 |
| 보기 단추 셋 | `moon-phases-view-shape`, `-view-sky`, `-view-face` | `aria-pressed`. 날짜와 재생은 그대로 둔다 |
| 궤도 그림 | `moon-phases-orbit` | `role="img"`. `aria-label`은 낭독용 상태 문장 |
| 보조 창 | `moon-phases-aux` | 보기에 따라 달라진다. 아래 표 |
| 지구 그림자 보기 | `moon-phases-shadow` | "모양" 보기에서만 보인다. `aria-pressed` |
| 날짜 손잡이 | `moon-phases-day` | `type="range"`, 0\~29.5, 눈금 0.1. `aria-valuetext`는 상태 한 줄 |
| 재생 | `moon-phases-play` | 다음 장면 날짜까지 가서 멈춘다. `aria-pressed` |
| 다음 장면 | `moon-phases-next` | 동작 줄이기 설정에서 재생 단추 대신 놓인다 |
| 장면 단추 여섯 | `moon-phases-step-new`, `-waxing-crescent`, `-first-quarter`, `-full`, `-last-quarter`, `-waning-crescent` | 그 날짜로 옮기고 재생을 멈춘다. 지금 장면이면 `aria-pressed="true"` |
| 상태 한 줄 | `moon-phases-status` | `role="status"`. 재생 중에는 낭독하지 않는다 |
| 이 날 기록하기 | `moon-phases-record` | 지금 날짜를 기록한다 |
| 저장 알림 | `moon-phases-save-status` | 저장 결과와 다음에 할 일 |
| 미션 풀기 | `moon-phases-mission` | 조건을 채웠으면 일지의 미션을 연다 |
| 관측일지 열기 | `moon-phases-open-journal` | 일지를 연다 |

검수 스크립트가 읽도록 패널에 `data-view`, `data-day`, `data-elongation`, `data-lit`, `data-phase`, `data-rise`, `data-shadow`, `data-playing`, `data-records`를 붙인다.

### 보기 셋

|  | 모양 | 뜨는 때 | 같은 면 |
| --- | --- | --- | --- |
| 답하는 물음 | 왜 모양이 바뀌나 | 언제 볼 수 있나 | 왜 늘 같은 면인가 |
| 궤도 그림에 더해지는 것 | 달 둘레의 굵은 테(지구에서 보이는 쪽), 위상 이름 넷, 켜면 지구 그림자 | 굵은 테, 지구 둘레의 시각 글자 넷, 달 쪽 지구 가장자리의 노란 점 | 달의 주황 표식, 다른 장면 자리의 흐린 달과 표식, 위상 이름 넷 |
| 보조 창 | 지구에서 본 달 | 24시간 띠 | 달에서 본 지구. 점선 원은 같은 배율의 달 |
| 값 네 줄 | 모양, 밝게 보이는 부분, 햇빛을 받는 부분(언제나 절반), 해와 벌어진 각 | 뜨는 시각, 남쪽 하늘 가장 높이, 지는 시각, 밤에 볼 수 있는 시간 | 표식이 향하는 곳(언제나 지구), 앞면 한가운데의 시각, 달에서 본 지구의 밝은 부분, 달의 하루(29.5일) |
| 상태 한 줄 | 7.4일째 · 상현달 · 밝게 보이는 부분 50% | 7.4일째 · 상현달 · 12시에 떠서 0시에 져요 | 7.4일째 · 상현달 · 앞면 한가운데는 해 뜰 무렵 |

### 조작과 재생

- 수업의 상태는 날짜(`day`), 보기(`view`), 그림자 켜짐(`shadow`), 재생 중(`playing`) 넷이다. 화면의 모든 값과 그림은 날짜 하나에서 계산한다.
- 재생은 1초에 1일이다. 한 프레임에 0.1초까지만 나아가고, 지금 날짜보다 뒤에 있는 첫 장면 날짜에서 멈춘다. 멈춘 날짜는 장면 날짜와 정확히 같다.
- 재생 중에 재생 단추를 누르면 그 자리에서 멈추고 날짜를 0.1일 눈금에 맞춘다. 손잡이, 장면 단추, 기록, 미션을 눌러도 멈춘다. 보기 단추와 그림자 단추는 재생을 멈추지 않는다.
- 25.8일째(그믐달)에서 재생하면 29.5일에서 멈추고, 단추 글자가 "처음부터"로 바뀐다. 누르면 0일로 가서 3.7일까지 재생한다.
- 탭이 숨겨지거나 일지가 열리면 재생을 멈춘다.
- 같은 날을 두 번 기록하려 하면 저장하지 않고 "이미 기록한 날이에요. 다른 날을 골라 보세요."를 보인다.
- 미션 단추는 조건을 채우기 전에는 "미션 풀기 (기록 1/2)"처럼 적히고, 눌러도 일지를 열지 않고 모자란 것을 알림 문구로 알린다. 숫자는 근거로 쓸 수 있는 기록의 수다. 기록이 여럿이어도 차가 모자라면 1/2로 남는다. 조건은 밝게 보이는 부분이 40%포인트 넘게 다른 두 기록이다. 채우면 단추가 강조되고 일지의 미션을 연다.
- 저장하는 동안에는 기록, 미션, 돌아가기 단추가 눌리지 않는다.

### 나오는 길

- 돌아가기, ×, Esc는 모두 `endMoonPhases()`를 부른다. 비행이 다시 움직이고 포커스가 돌아간다. 추천 단추로 들어왔으면 달 관측 카드로, 장비 패널에서 들어왔으면 누른 단추로 돌아간다.
- 돌아가기 단추의 글자는 `returnLabel`이다. 추천 단추로 들어왔으면 "달 관측 카드로 돌아가기", 아니면 "탐사 장비로 돌아가기"다.
- 수업을 닫으면 날짜와 보기는 버린다. 기록은 일지에 남는다.
- 전역 시계, 배속, 고른 천체는 수업을 드나들어도 달라지지 않는다.

### 화면 크기별 배치

| 화면 | 배치 | 궤도 그림 | 보조 창 |
| --- | --- | --- | --- |
| 390×844 (세로) | 위 그림대로 한 줄씩 | 300×300 | 150×150, 띠는 가로 전체 |
| 320×568 (세로) | 같은 순서, 간격 6. 조작 띠의 셋째 줄(기록·미션·일지·돌아가기)은 본문 끝으로 내려간다 | 240×240 | 120×120 |
| 844×390 (가로) | 왼쪽에 궤도 그림, 오른쪽 위에 보조 창과 값, 그 아래에 조작 띠 | 250×250 | 120×120 |
| 1440×900 | 가운데 정렬, 폭 960까지. 왼쪽에 궤도 그림, 오른쪽에 나머지 | 420×420 | 220×220 |

- 장면 단추 줄은 가로로 밀어 본다. 여섯 개가 한 줄에 다 들어가지 않아도 줄을 바꾸지 않는다.
- 320×568에서도 궤도 그림과 날짜 손잡이는 스크롤 없이 함께 보여야 한다.
- 안전 영역(`env(safe-area-inset-*)`)만큼 안쪽 여백을 준다. 화성 노을 패널의 CSS와 같은 방식이다.

### 접근성과 동작 줄이기

- 패널은 대화상자 역할을 하고 포커스를 가둔다. 구조는 `MarsSunsetPanel.tsx`(292\~297행의 뿌리와 Esc 처리)를 따른다.
- 모든 조작은 키보드로 한다. 손잡이는 좌우 화살표로 0.1일, Page Up과 Page Down으로 1일씩 움직인다.
- 낭독 문장은 재생이 멈출 때, 장면 단추나 보기 단추를 눌렀을 때만 낸다.
- 색만으로 뜻을 전하지 않는다. 밝은 쪽과 어두운 쪽은 윤곽선으로도 나뉘고, 굵은 테와 표식은 범례에 글자로 적는다.
- 글자와 배경의 명암비는 4.5:1 이상이다.
- 동작 줄이기 설정(`reducedMotion`)에서는 재생 단추 자리에 **다음 장면**이 놓인다. 누르면 다음 장면 날짜로 바로 옮긴다. 29.5일 다음은 0일이다.

## 달 모형: 식, 상수, 시계

`src/earth-moon.js`는 계산만 하는 모듈이다. 화면, 저장, 시계를 건드리지 않는다. `src/kuiper-data.js`처럼 타입 선언(`src/earth-moon.d.ts`)을 붙여서 탐사 수업의 TypeScript와 Node 시험(`tests/earth-moon.test.js`)이 함께 쓴다. 보강안의 후보 B, C, D도 이 파일에 함수를 더해 쓴다.

### 가정

- 달과 지구의 궤도는 원이고 같은 평면에 있다.
- 햇빛은 평행하다. 해는 달보다 약 389배 멀다.
- 관측자는 낮과 밤이 12시간씩인 곳에 있다. 해는 6시에 뜨고 18시에 진다.
- 날짜는 삭에서 센다.

### 상수

| 이름 | 값 | 뜻 | 근거 |
| --- | --- | --- | --- |
| `EARTH_MOON_MODEL_VERSION` | `'earth-moon-v1'` | 기록에 담는 모형 판 | 식이나 상수를 바꾸면 올린다 |
| `SIDEREAL_MONTH_DAYS` | 27.3217 | 달이 별을 기준으로 한 바퀴 도는 날수 | [NSSDC 달 자료표](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html) |
| `SIDEREAL_YEAR_DAYS` | 365.256 | 지구가 별을 기준으로 한 바퀴 도는 날수 | [NSSDC 지구 자료표](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html) |
| `SYNODIC_MONTH_DAYS` | 1 ÷ (1/27.3217 − 1/365.256) = 29.5306 | 같은 모양으로 돌아오는 날수 | 위 두 값에서 계산한다. 자료표의 29.53일과 같다 |
| `LUNAR_DAY_HOURS` | 24 × 29.5306 ÷ 28.5306 = 24.8412 | 달이 뜬 뒤 다시 뜰 때까지의 시간 | 계산. [NOAA의 설명](https://oceanservice.noaa.gov/education/tutorial_tides/tides05_lunarday.html)에 나오는 24시간 50분과 같다 |
| `MOON_DISTANCE_KM` | 384,400 | 지구 중심에서 달 중심까지의 평균 거리 | NSSDC 달 자료표 |
| `MOON_RADIUS_KM`, `EARTH_RADIUS_KM` | 1,737.4와 6,371 | 평균 반지름 | `catalog.ts`의 `physicalRadius`와 같은 값 |
| `MOON_NEAR_SIDE_YAW` | π | 일반 비행 장면에서 달 몸체에 주는 고정 회전 | 비행 장면 고침 절 |

### 좌표와 부호

- **벌어진 각 E.** 지구에서 볼 때 달이 해에서 동쪽으로 벌어진 각이다. 삭 0°, 상현 90°, 보름 180°, 하현 270°. `E = 360° × (day mod 29.5306) ÷ 29.5306`.
- **궤도 그림.** 북쪽에서 내려다본다. 해는 왼쪽(−x)에 있다. 달은 시계 반대 방향으로 돈다. `moonDirection(E) = (−cos E, −sin E)`이고 y는 위쪽이 +다. 삭은 왼쪽, 상현은 아래, 보름은 오른쪽, 하현은 위다.
- **지구 둘레의 시각.** 지구도 시계 반대 방향으로 자전한다. 해를 향한 왼쪽이 정오, 아래가 18시, 오른쪽이 자정, 위가 6시다.
- **지구에서 본 달.** 북반구에서 남쪽 하늘을 볼 때의 모습이다. 차오를 때는 오른쪽이 밝다.
- **달에서 본 지구.** 달의 북쪽을 위로 둔다. 달이 차오를 때 지구는 왼쪽이 밝다.

### 함수

| 함수 | 식 | 돌려주는 것 |
| --- | --- | --- |
| `cycleDay(day)` | day mod 29.5306 | 0 이상 29.5306 미만으로 접은 날짜 |
| `elongationDeg(day)` | 360 × cycleDay ÷ 29.5306 | 벌어진 각 E |
| `dayOfElongation(E)` | (E mod 360) ÷ 360 × 29.5306 | 그 각이 되는 날. 장면 날짜를 구할 때 쓴다 |
| `litFraction(E)` | (1 − cos E) ÷ 2 | 지구에서 본 달의 밝은 부분 |
| `earthLitFraction(E)` | (1 + cos E) ÷ 2 | 달에서 본 지구의 밝은 부분. 달의 값과 더하면 1 |
| `moonRiseHour(E)` | (6 + E ÷ 15) mod 24 | 뜨는 시각 |
| `moonTransitHour(E)` | (12 + E ÷ 15) mod 24 | 남쪽 하늘 가장 높이 오는 시각 |
| `moonSetHour(E)` | (18 + E ÷ 15) mod 24 | 지는 시각 |
| `nightVisibleHours(E)` | 12 − abs(E − 180) ÷ 15 | 18시부터 6시 사이에 달이 떠 있는 시간 |
| `nearSideLocalHour(E)` | (E ÷ 15) mod 24 | 달 앞면 한가운데의 그곳 시각 |
| `antiSolarSeparationDeg(E)` | abs(180 − E) | 지구 그림자가 뻗는 방향에서 벌어진 각 |
| `moonDirection(E)` | (−cos E, −sin E) | 궤도 그림에서 달의 방향 |
| `moonPhaseId(E)` | 아래 표 | 모양 이름표 |
| `apparentDiameterDeg(R, d)` | 2 × asin(R ÷ d) | 겉보기 지름 |
| `moonPhaseSample(day)` | 위 값을 한 묶음으로 | 화면과 기록이 쓰는 하나뿐인 입구 |

모양 이름표는 밝은 부분의 넓이로 가른다.

| 이름표 | 화면 이름 | 조건 | 0.1일 눈금의 날짜 |
| --- | --- | --- | --- |
| `new` | 삭 | 3% 미만 | 0.0\~1.6, 27.9\~29.5 |
| `waxing-crescent` | 초승달 | 3% 이상 45% 미만, 차오름 | 1.7\~6.9 |
| `first-quarter` | 상현달 | 45% 이상 55% 이하, 차오름 | 7.0\~7.8 |
| `waxing-gibbous` | 차오르는 볼록한 달 | 55% 초과 97% 미만, 차오름 | 7.9\~13.1 |
| `full` | 보름달 | 97% 이상 | 13.2\~16.4 |
| `waning-gibbous` | 기우는 볼록한 달 | 55% 초과 97% 미만, 기욺 | 16.5\~21.6 |
| `last-quarter` | 하현달 | 45% 이상 55% 이하, 기욺 | 21.7\~22.6 |
| `waning-crescent` | 그믐달 | 3% 이상 45% 미만, 기욺 | 22.7\~27.8 |

### 날짜별 값

장면 날짜는 벌어진 각이 0°, 45°, 90°, 180°, 270°, 315°가 되는 날(0, 3.691, 7.383, 14.765, 22.148, 25.839일)을 0.1일로 반올림한 값이다. 그래서 상현달 장면의 밝은 부분은 50.0%가 아니라 50.2%다. 화면에는 정수 퍼센트로 적는다.

| 날짜 | 장면 | 벌어진 각 | 밝게 보이는 부분 | 달에서 본 지구 | 그림자 방향과 벌어진 각 |
| --- | --- | --- | --- | --- | --- |
| 0.0 | 삭 | 0.0° | 0% | 100% | 180.0° |
| 3.7 | 초승달 | 45.1° | 15% | 85% | 134.9° |
| 7.4 | 상현달 | 90.2° | 50% | 50% | 89.8° |
| 11.1 | 장면 아님 | 135.3° | 86% | 14% | 44.7° |
| 14.8 | 보름달 | 180.4° | 100% | 0% | 0.4° |
| 18.5 | 장면 아님 | 225.5° | 85% | 15% | 45.5° |
| 22.1 | 하현달 | 269.4° | 51% | 49% | 89.4° |
| 25.8 | 그믐달 | 314.5° | 15% | 85% | 134.5° |
| 29.5 | 끝 | 359.6° | 0% | 100% | 179.6° |

| 날짜 | 뜨는 시각 | 가장 높이 | 지는 시각 | 밤에 볼 수 있는 시간 | 앞면 한가운데의 시각 |
| --- | --- | --- | --- | --- | --- |
| 0.0 | 6시 | 12시 | 18시 | 0.0시간 | 0시 (한밤) |
| 3.7 | 9시 | 15시 | 21시 | 3.0시간 | 3시 |
| 7.4 | 12시 | 18시 | 0시 | 6.0시간 | 6시 (해 뜰 무렵) |
| 11.1 | 15시 | 21시 | 3시 | 9.0시간 | 9시 |
| 14.8 | 18시 | 0시 | 6시 | 12.0시간 | 12시 (한낮) |
| 18.5 | 21시 | 3시 | 9시 | 9.0시간 | 15시 |
| 22.1 | 0시 | 6시 | 12시 | 6.0시간 | 18시 (해 질 무렵) |
| 25.8 | 3시 | 9시 | 15시 | 3.0시간 | 21시 |

시각은 10분 단위로 반올림해 적는다. 그 밖에 화면이나 설명에 나오는 값은 다음과 같다.

- 손잡이를 하루 옮기면 뜨는 시각이 48.76분 늦어진다. 달이 뜬 뒤 다음에 다시 뜰 때까지는 24시간 50.47분이다. 늦어진 동안 달이 조금 더 가기 때문이다.
- 27.3217일 뒤의 벌어진 각은 333.07°다. 모자란 26.93°는 그동안 지구가 해 둘레를 간 각과 같고, 달이 이만큼 더 도는 데 2.21일이 걸린다.
- 겉보기 지름은 지구 중심에서 본 달이 31.1′, 달에서 본 지구가 1.90°다. 지구가 3.67배 크게 보인다. 자료표의 1,896″(31.6′)는 지표에서 달까지의 거리로 계산할 때 나오는 값이다.
- 달까지의 거리는 지구 지름의 30.2배다.

### 시계

- 수업의 시계는 `day` 하나다. 일반 비행의 `simOrbit`, `simSpin`과 이어져 있지 않다.
- 재생은 수업 파일의 순수 함수 `advanceMoonDay(day, dtSeconds, stopDay)`가 한 걸음씩 계산한다. 30, 60, 120Hz 어느 화면에서도 같은 날짜에 멈춘다.
- 난수를 쓰지 않는다. 같은 날짜면 언제나 같은 화면이다.

### 모형과 실제의 차이

| 모형 | 실제 | 화면에서 알리는 곳 |
| --- | --- | --- |
| 원 궤도라서 달의 크기와 빠르기가 한결같다 | 지구에서 363,300\~405,500km 사이를 오가서 겉보기 지름이 29.5′\~32.9′로 달라지고, 위상 사이의 날수도 달마다 조금 다르다 | 머리줄의 "교육용 모형 · 원 궤도, 같은 평면" |
| 같은 평면이라서 그림의 보름달은 지구 그림자 방향에 놓인다 | 달 궤도가 5.145° 기울어 있어 대개 그림자를 비켜 간다 | 그림자를 켠 보름달의 안내 문구, 과학 설명 |
| 달이 12시간 떠 있고 낮과 밤이 12시간씩이다 | 계절과 사는 곳, 달의 위치에 따라 달라진다 | "뜨는 때" 보기의 도움말 |
| 그림에서 달 궤도의 반지름은 지구 반지름의 6.7배다 | 60.3배 | 궤도 그림 아래의 글자, 과학 설명 |
| 햇빛이 평행해서 반달은 정확히 90°에서 온다 | 89.85° | 알리지 않는다. 차이가 0.15°다 |

### 기준 구현

아래 코드는 이 문서의 수치를 계산한 구현이다. 시험 15개가 이 코드로 통과했다.

```js
export const EARTH_MOON_MODEL_VERSION = 'earth-moon-v1';
export const SIDEREAL_MONTH_DAYS = 27.3217;
export const SIDEREAL_YEAR_DAYS = 365.256;
export const SYNODIC_MONTH_DAYS = 1 / (1 / SIDEREAL_MONTH_DAYS - 1 / SIDEREAL_YEAR_DAYS);
export const LUNAR_DAY_HOURS = 24 * SYNODIC_MONTH_DAYS / (SYNODIC_MONTH_DAYS - 1);
export const MOON_DISTANCE_KM = 384400;
export const MOON_RADIUS_KM = 1737.4;
export const EARTH_RADIUS_KM = 6371;
export const MOON_NEAR_SIDE_YAW = Math.PI;

const RAD = Math.PI / 180;
const wrap = (value, size) => ((value % size) + size) % size;

export const cycleDay = day => wrap(day, SYNODIC_MONTH_DAYS);
export const elongationDeg = day => 360 * cycleDay(day) / SYNODIC_MONTH_DAYS;
export const dayOfElongation = elongation => wrap(elongation, 360) / 360 * SYNODIC_MONTH_DAYS;
export const litFraction = elongation => (1 - Math.cos(elongation * RAD)) / 2;
export const earthLitFraction = elongation => (1 + Math.cos(elongation * RAD)) / 2;
export const moonRiseHour = elongation => wrap(6 + elongation / 15, 24);
export const moonTransitHour = elongation => wrap(12 + elongation / 15, 24);
export const moonSetHour = elongation => wrap(18 + elongation / 15, 24);
export const nightVisibleHours = elongation => 12 - Math.abs(wrap(elongation, 360) - 180) / 15;
export const nearSideLocalHour = elongation => wrap(elongation / 15, 24);
export const antiSolarSeparationDeg = elongation => Math.abs(180 - wrap(elongation, 360));
export const apparentDiameterDeg = (radiusKm, distanceKm) => 2 * Math.asin(radiusKm / distanceKm) / RAD;

export function moonDirection(elongation) {
  const angle = elongation * RAD;
  return { x: -Math.cos(angle), y: -Math.sin(angle) };
}

export function moonPhaseId(elongation) {
  const angle = wrap(elongation, 360), lit = litFraction(angle), waxing = angle < 180;
  if (lit < 0.03) return 'new';
  if (lit >= 0.97) return 'full';
  if (lit < 0.45) return waxing ? 'waxing-crescent' : 'waning-crescent';
  if (lit <= 0.55) return waxing ? 'first-quarter' : 'last-quarter';
  return waxing ? 'waxing-gibbous' : 'waning-gibbous';
}

export function moonPhaseSample(day) {
  const elongation = elongationDeg(day);
  return {
    day, cycleDay: cycleDay(day), elongationDeg: elongation,
    litFraction: litFraction(elongation), earthLitFraction: earthLitFraction(elongation),
    waxing: elongation < 180, phase: moonPhaseId(elongation),
    riseHour: moonRiseHour(elongation), transitHour: moonTransitHour(elongation), setHour: moonSetHour(elongation),
    nightVisibleHours: nightVisibleHours(elongation), nearSideLocalHour: nearSideLocalHour(elongation),
    antiSolarDeg: antiSolarSeparationDeg(elongation), direction: moonDirection(elongation),
  };
}
```

## 그림을 그리는 규칙

그림은 모두 SVG다. 3D 장면을 쓰지 않으므로 WebGL이 꺼진 기기에서도 같은 화면이 나온다. 아래 좌표는 시안에서 겹침이 없는 것을 확인한 값이다.

### 궤도 그림

`viewBox="0 0 300 300"`이고, 파일은 `earthMoonSvg.tsx`다.

| 그리는 것 | 좌표와 크기 | 비고 |
| --- | --- | --- |
| 햇빛 화살표 다섯 | x 6에서 32까지, y는 62, 106, 150, 194, 238 | 왼쪽 위 (8, 26)에 "햇빛 →" |
| 달 궤도 | 중심 (158, 150), 반지름 100, 점선 | 화살표 자리를 비우려고 중심을 오른쪽으로 8 옮겼다 |
| 도는 방향 | 궤도 위 (228, 78)의 화살촉, 글자는 (250, 60) | 어느 장면의 달과도 겹치지 않는 자리다 |
| 지구 | 중심 (158, 150), 반지름 15. 왼쪽 반원이 밝다 | 이름표 "지구"는 (158, 183) |
| 달 | 중심 `(158 − 100 cos E, 150 + 100 sin E)`, 반지름 11. 왼쪽 반원이 밝다 | 화면은 y가 아래로 +라서 sin의 부호가 모형과 반대다 |
| 굵은 테 | 달 중심에서 반지름 14.5, 지구 쪽 반원, 굵기 3 | 지구에서 보이는 쪽 |
| 시선 | 지구 가장자리에서 달 가장자리까지의 점선 |  |
| 위상 이름 넷 | 삭 (84, 154), 상현 (158, 226), 보름 (224, 154), 하현 (158, 84) | 궤도 안쪽에 둔다. 글자에 배경색 테두리를 둘러 선과 겹쳐도 읽힌다 |
| "달" 이름표 | 달 중심에서 진행 방향의 반대쪽으로 23 | 굵은 테나 표식과 겹치지 않는다 |
| 지구 그림자 | (160, 136), (300, 140), (300, 160), (160, 164)를 잇는 검은 띠. 글자는 (204, 131) | "모양" 보기에서 켰을 때만 그린다 |
| 시각 글자 넷 | 정오 (136, 154) 오른쪽 맞춤, 18시 (158, 181), 자정 (180, 154), 6시 (158, 127) | "뜨는 때" 보기에서만 그린다. 이때 위상 이름과 "지구"는 숨긴다 |
| 노란 점 | 지구 가장자리의 달 쪽, 반지름 3.2 | "뜨는 때" 보기. 달을 머리 위에서 보는 곳이다 |
| 주황 표식 | 달 중심에서 지구 쪽으로 19까지 뻗는 세모. 밑변은 중심에서 10 떨어진 곳에 폭 10 | "같은 면" 보기. 굵은 테는 숨긴다 |
| 흐린 달과 표식 | 다른 장면의 자리마다 반지름 9의 빈 원과 흐린 세모 | "같은 면" 보기. 지금 달과 14° 안쪽으로 가까운 자리는 그리지 않는다 |

그리는 순서는 햇빛, 그림자, 궤도, 위상 이름, 흐린 달, 시선, 시각 글자, 지구, 노란 점, 달, "달" 이름표다. 달은 어두운 원, 밝은 반원, 굵은 테, 표식 순서로 그린다.

그림 아래쪽 (292, 292)에 오른쪽 맞춤으로 "북쪽에서 내려다본 그림 · 크기와 거리는 실제 비율이 아님"을 적는다. 그림 밖 바로 아래에는 범례 한 줄을 둔다. 햇빛 방향은 늘 나오고, 보기에 따라 "지구에서 보이는 쪽", "달이 머리 위인 곳", "앞면 한가운데 표식", "지구 그림자"가 더해진다.

### 밝은 부분의 경로

원반의 밝은 부분은 반원과 반타원을 이은 경로 하나로 그린다. `moonPhases.ts`에 둔다.

```ts
/** 밝은 쪽이 오른쪽이다. phaseAngleDeg가 0이면 가득 찬 원, 180이면 넓이 0. */
export function litPath(R: number, phaseAngleDeg: number): string {
  const rx = R * Math.abs(Math.cos(phaseAngleDeg * Math.PI / 180));
  const sweep = phaseAngleDeg < 90 ? 1 : 0;
  return `M 0 ${-R} A ${R} ${R} 0 0 1 0 ${R} A ${rx} ${R} 0 0 ${sweep} 0 ${-R} Z`;
}

/** 지구에서 본 달. 기울 때는 좌우를 뒤집는다. */
export function moonDisc(R: number, elongation: number) {
  const waxing = elongation < 180;
  return { d: litPath(R, waxing ? 180 - elongation : elongation - 180), flip: !waxing };
}

/** 달에서 본 지구. 달이 차오를 때 좌우를 뒤집는다. */
export function earthDisc(R: number, elongation: number) {
  const waxing = elongation < 180;
  return { d: litPath(R, waxing ? elongation : 360 - elongation), flip: waxing };
}
```

- `flip`이 참이면 경로를 감싼 `<g>`에 `scale(-1, 1)`을 준다.
- 경로의 넓이는 원의 `(1 + cos φ) ÷ 2`다. 시험은 경로 문자열에서 넓이를 구해 `litFraction()`, `earthLitFraction()`과 1e-9 안에서 같은지 본다.
- 수성·금성 설계의 `litPath()`와 같은 식이다. 그쪽이 먼저 들어와 있으면 그 함수를 가져다 쓰고 여기서는 만들지 않는다.

### 보조 창

**지구에서 본 달**(`viewBox="0 0 150 150"`). 원반 중심은 (75, 75), 반지름은 48이다. 어두운 원을 먼저 그리고 그 위에 `moonDisc(48, E)`를 그린다. 삭에는 윤곽선이 있는 어두운 원만 남아 달의 자리를 알려 준다.

**달에서 본 지구**(`viewBox="0 0 150 150"`). 같은 자리에 반지름 48의 파란 원반을 `earthDisc(48, E)`로 그린다. 오른쪽 아래 (132, 132)에 반지름 13.1의 점선 원을 둔다. 같은 배율로 그린 달의 크기다(48 ÷ 3.67).

**24시간 띠**(`viewBox="0 0 320 92"`). 정오에서 다음 정오까지를 가로 300에 펼친다. 밤이 가운데에 온다.

- 시각을 x로 바꾸는 식은 `x = 10 + ((hour − 12) mod 24) ÷ 24 × 300`이다. 정오 10, 18시 85, 자정 160, 6시 235, 다음 정오 310.
- 낮밤 줄은 y 44\~64다. 18시부터 6시까지를 어둡게 칠하고 "낮", "밤", "낮"을 적는다.
- 달 띠는 y 22\~36이다. 뜨는 시각의 x에서 시작해 폭이 150이다. 오른쪽 끝 310을 넘으면 두 조각으로 나눠 넘친 만큼을 왼쪽 끝에서 잇는다. 삭에는 채우지 않고 점선 테두리만 그린다.
- 남쪽 하늘 가장 높이 오는 시각에 노란 세로선을 긋고 위에 "가장 높이"를 적는다. 삭에는 그리지 않는다.
- 눈금 글자는 정오, 18시, 자정, 6시, 정오다.

### 색과 글자

- 패널의 바탕과 글자는 `exploration.css`의 변수(`--exploration-text`, `--exploration-accent`)를 쓴다. 이 수업만의 색은 `moonPhases.css`에 변수로 둔다.

| 쓰임 | 시안의 값 |
| --- | --- |
| 햇빛, 노란 점, "가장 높이" | `#ffd98a` |
| 달의 밝은 쪽과 어두운 쪽 | `#f1ecd9`, `#262c33` |
| 지구의 밝은 쪽과 어두운 쪽 | `#5aa7e8`, `#14304c` |
| 굵은 테 | `#bde7ff` |
| 앞면 표식 | `#ff9a76` |

- SVG 안의 글자는 화면에서 10px 이상이어야 한다. 그림이 300보다 작게 그려지면 글자의 크기를 `10 × 300 ÷ 그림 폭`으로 키운다. 240으로 그리는 320×568에서는 12.5가 된다.
- 궤도 그림의 `aria-label`은 "북쪽에서 내려다본 지구와 달. 7.4일째, 상현달. 달은 해에서 90° 벌어져 있습니다."처럼 상태를 담는다. 보조 창도 같은 방식이다.
- 재생 중에는 프레임마다 달의 자리, 굵은 테, 시선, 보조 창의 경로와 값 네 줄만 다시 그린다. 나머지는 그대로 둔다.

## 기록, 미션, 일지

### 기록의 데이터 계약

`src/exploration/moonPhases.ts`에 둔다.

```ts
import type { Measurement } from './types';
import type { MoonPhaseId } from '../earth-moon.js';

export const MOON_PHASES_SCENARIO = 'moon-phases-v1';
export const MOON_PHASES_SOURCE_IDS = ['moon-phases-nasa', 'nssdc-moon', 'noaa-lunar-day'] as const;
export const MOON_DAY_MIN = 0;
export const MOON_DAY_MAX = 29.5;
export const MOON_DAY_STEP = 0.1;

export type MoonPhasesMeasurement = {
  version: 1;
  modelVersion: 'earth-moon-v1';
  day: number;             // 삭에서 센 날수. 0~29.5, 0.1일 눈금
  elongationDeg: number;   // 해와 벌어진 각. 0 이상 360 미만
  litFraction: number;     // 지구에서 밝게 보이는 부분. 0~1
  phase: MoonPhaseId;
  riseHour: number;        // 모형의 시각. 0 이상 24 미만
  transitHour: number;
  setHour: number;
  antiSolarDeg: number;    // 지구 그림자 방향과 벌어진 각. 0~180
};

export function buildMoonPhasesMeasurement(day: number): MoonPhasesMeasurement | null;
export function isMoonPhasesMeasurement(value: unknown): value is MoonPhasesMeasurement;
export function measureMoonPhases(data: MoonPhasesMeasurement): Measurement | null;
```

- `buildMoonPhasesMeasurement()`는 `moonPhaseSample(day)`의 값을 그대로 담는다. 화면용 반올림은 하지 않는다. 날짜가 0\~29.5의 0.1일 눈금이 아니면 `null`을 돌려준다. 삭도 기록할 수 있다. "보이지 않았다"도 근거가 된다.
- `isMoonPhasesMeasurement()`는 모양을 확인한 뒤 같은 날짜로 다시 계산해, 여섯 수치가 1e-9 안에서 같고 `phase`가 같은지 본다. 저장했다가 읽은 값도 통과해야 한다. 화성 노을의 `isMarsSunsetMeasurement()`와 같은 방식이다.
- `measureMoonPhases()`는 일지가 읽는 `Measurement`를 만든다.

| `Measurement` 항목 | 값 |
| --- | --- |
| `title` | `'달의 모양'` |
| `kind` | `'education_model'` |
| `scenario` | `'moon-phases-v1'` |
| `quality` | `'valid'` |
| `summary` | `'원 궤도 모형으로 계산한 달의 모양과 뜨고 지는 때입니다. 실제 값과 조금 다릅니다.'` |
| `unit`, `labels`, `values` | `'%'`, `['밝게 보이는 부분']`, `[50]`처럼 정수 퍼센트 |
| `sourceIds` | `MOON_PHASES_SOURCE_IDS` |
| `details` | 날짜("삭에서 7.4일째"), 모양("상현달"), 밝게 보이는 부분("50%"), 햇빛을 받는 부분("언제나 절반"), 해와 벌어진 각("90°"), 지구 그림자 방향과 벌어진 각("90°"), 뜨고 지는 때("12시에 떠서 0시에 짐"), 자료 유형("교육용 원 궤도 모형") |
| `moonPhases` | 위 측정값의 복사본 |

기록 한 건(`Observation`)은 `ExplorationScreen`이 만든다. 이오 화산 수업의 `saveIoVolcano()`(488행)와 같은 틀이다.

```ts
async function saveMoonPhases(data: MoonPhasesMeasurement, id: string) {
  const entry = moonEntry.current;
  const measurement = measureMoonPhases(data);
  if (!entry || !measurement || !id.trim() || saving.current) throw new Error('유효한 달 관측을 먼저 완료해 주세요.');
  saving.current = true;
  try {
    const record: Observation = {
      id, createdAt: new Date().toISOString(), bodyId: 'moon', featureId: 'day', instrument: 'optical',
      world: { ...entry.world, viewKind: 'fixed' }, settings: entry.settings,
      measurement, evidenceIds: measurement.sourceIds,
    };
    const response = await saveObservation(record);
    await reloadJournal();
    return response;
  } finally { saving.current = false; }
}
```

- 기록의 `id`는 패널이 `crypto.randomUUID()`로 만든다. 없으면 `'moon-phases-' + 시각 + 난수`를 쓴다.
- `featureId`는 달에 이미 있는 `'day'`(낮 쪽 표면)를 쓴다. 천체 목록에 지점을 더하지 않는다.
- `world`는 수업에 들어올 때의 비행 상태다. 맥락으로만 남기고 판정에는 쓰지 않는다.
- 사진은 붙이지 않는다. 일지에서는 아래의 카드가 사진 자리를 대신한다.
- 패널의 저장 상태는 `ready`, `saving`, `saved`, `session`, `failed` 다섯이다. 기기에 저장하지 못하면 "이 탭에서만 보관 중"으로 남는 지금의 동작을 그대로 따른다.

화면용 글자를 만드는 함수도 같은 파일에 둔다.

| 함수 | 예 |
| --- | --- |
| `formatHour(hour)` | `18.17` → `'18시 10분'`, `0` → `'0시'`, `23.99` → `'0시'`. 10분 단위로 반올림한다 |
| `formatPercent(fraction)` | `0.5018` → `'50%'` |
| `MOON_PHASE_NAMES[phase]` | `'first-quarter'` → `'상현달'` |
| `nearSideWord(hour)` | `6` → `'해 뜰 무렵'`. 경계는 22.5\~1.5 한밤, 1.5\~4.5 밤, 4.5\~7.5 해 뜰 무렵, 7.5\~10.5 오전, 10.5\~13.5 한낮, 13.5\~16.5 오후, 16.5\~19.5 해 질 무렵, 19.5\~22.5 밤 |
| `moonStatus(sample, view)` | 상태 한 줄 |
| `moonSpoken(sample, view)` | 낭독용 문장 |

### 미션 `moon-phases`

`journal-texts.ts`의 `MISSION_COPY`에 더한다.

```ts
{ id: 'moon-phases', title: '달의 모양은 왜 날마다 달라질까?',
  prompt: '달의 모양이 뚜렷이 다른 두 날을 기록하세요. 두 날 모두 달의 절반은 햇빛을 받고 있었어요. 지구에서 보이는 모양이 달라진 까닭은 무엇인가요?',
  options: ['지구 그림자가 달을 가리는 넓이가 날마다 달라졌다.', '달의 밝은 절반 가운데 지구에서 보이는 넓이가 날마다 달라졌다.', '달이 스스로 내는 빛의 양이 날마다 달라졌다.'],
  answer: 1 },
```

근거 판정은 `earthMoonComparison.ts`의 `moonPhasesEvidence(a, b)`가 한다.

| 순서 | 조건 | 통과하지 못하면 보이는 문구 (`JOURNAL_LABELS`) |
| --- | --- | --- |
| 1 | 두 기록 모두 `bodyId === 'moon'`, `instrument === 'optical'`, `kind === 'education_model'`, `quality === 'valid'`, `scenario === 'moon-phases-v1'`이고 `isMoonPhasesMeasurement()`를 통과한다 | `moonPhasesConditions`: "달의 모양 수업의 기록이 필요해요. 수업에서 달을 기록해 주세요." |
| 2 | 두 기록의 날짜가 다르다 | `moonPhasesPair`: "서로 다른 날의 기록 두 개를 고르세요." |
| 3 | 밝게 보이는 부분의 차가 0.4 이상이다 | `moonPhasesContrast`: "모양 차이가 잘 보이도록, 밝게 보이는 부분이 많이 다른 날을 하나 더 기록하세요." |

| 두 기록 | 밝은 부분의 차 | 판정 |
| --- | --- | --- |
| 상현달 7.4일, 보름달 14.8일 | 0.50 | 통과 |
| 삭 0일, 상현달 7.4일 | 0.50 | 통과 |
| 초승달 3.7일, 보름달 14.8일 | 0.85 | 통과 |
| 보름달 14.8일, 하현달 22.1일 | 0.49 | 통과 |
| 초승달 3.7일, 상현달 7.4일 | 0.35 | `moonPhasesContrast` |
| 상현달 7.4일, 하현달 22.1일 | 0.00 | `moonPhasesContrast`. 좌우가 반대일 뿐 보이는 넓이가 같다 |

- `missions.ts`의 `conditions`(71\~75행)에 `'moon-phases': moonPhasesEvidence`를 더한다. 두 기록의 `scenario`가 같아야 한다는 공통 검사(82행)는 그대로 통과한다.
- `validateMission()`에 틀린 보기마다 다른 되짚기 문구를 넣는다. 타이탄과 목성 미션이 하는 방식 그대로다. 0번(그림자)을 고르면 `moonPhasesReviewShadow`, 2번(스스로 내는 빛)을 고르면 `moonPhasesReviewGlow`다.
- 정답을 저장하면 "근거와 결론을 저장했어요." 뒤에 해설 `moonPhasesExplain` 한 줄을 붙인다.
- 그림자 되짚기 문구는 어느 두 기록에도 참이다. 모형에서 밝게 보이는 부분은 `(1 + cos(그림자 방향과 벌어진 각)) ÷ 2`이므로, 그림자 쪽에 가까울수록 더 많이 보인다.

### 일지 화면

`JournalPanel.tsx`를 고치고, 카드는 `EarthMoonJournalCards.tsx`에 둔다. 유효한 기록인지는 `earthMoonComparison.ts`의 `moonPhasesOf(record)`로 본다.

| 곳 | 고칠 내용 |
| --- | --- |
| `nextMissionObservation()` 49\~82행 | `case 'moon-phases'`를 더한다. 근거가 모자라면 **달의 모양 기록하기** 단추를 보인다 |
| `featureName()` 88\~98행 | 이 기록의 이름을 "달의 모양 · 7.4일째 상현달"로 한다 |
| `RecordDetail` 242행부터 | `MoonPhaseCard`를 보이고, 광학 기록에 기본으로 붙는 사진 칸을 숨긴다(280행의 조건에 이 기록을 더한다). 측정값이 검사를 통과하지 못하는 옛 판 기록이면 카드 대신 `moonPhasesConditions` 문구를 보인다 |
| `MissionWork` 343행부터 | 후보는 유효한 달 모양 기록만, 순서는 날짜순이다. 수업에서 바로 열었으면 밝은 부분의 차가 가장 큰 쌍을 미리 골라 둔다(`suggestedMoonRecords()`) |

카드가 값을 보여 주므로 카드가 있는 곳에서는 `details` 목록을 다시 그리지 않는다. `RecordDetail`에서는 이 기록의 거리, 배율, 가상 시각 줄도 그리지 않는다. `MissionWork`의 비교 칸에는 고른 기록마다 `MoonPhaseCard`를 보인다. 타이탄과 목성의 수업 기록이 쓰는 조건에 더하면 된다.

`MoonPhaseCard`의 사양이다.

- SVG `viewBox="0 0 120 120"`, 원반 중심 (60, 60), 반지름 44. `moonDisc(44, E)`로 그린다. 두 카드의 크기가 같아서 밝은 부분을 눈으로 견줄 수 있다.
- 삭 기록은 어두운 원만 그리고 아래에 "보이지 않음"을 적는다.
- 아래에 값 여섯 줄을 둔다. 날짜, 모양, 밝게 보이는 부분, 해와 벌어진 각, 지구 그림자 방향과 벌어진 각, 뜨고 지는 때.
- 맨 아래에 "교육용 원 궤도 모형 · 햇빛을 받는 부분은 언제나 절반"을 적는다.

### 자료 카드

`catalog.ts`의 `SOURCES`에 셋을 더하고, `journal.ts` 140행의 자료 묶음 판(`'2026-12-03.v3'`)을 다음 판으로 올린다. 설명 문구는 화면 문구 절에 있다.

| `id` | 제목 | 제공 | 종류 |
| --- | --- | --- | --- |
| `moon-phases-nasa` | [달의 모양 변화](https://science.nasa.gov/moon/moon-phases/) | NASA | `public_observation` |
| `nssdc-moon` | [달 자료표](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html) | NASA / NSSDC | `physical_calculation` |
| `noaa-lunar-day` | [달의 하루와 뜨는 시각](https://oceanservice.noaa.gov/education/tutorial_tides/tides05_lunarday.html) | NOAA | `public_observation` |

## 코드 구조

수업은 기존 탐사 수업의 틀에 맞춰 끼운다. 등록과 저장은 이오 화산 수업을, 패널의 틀은 화성 노을 수업을 본으로 삼는다. 줄 번호는 기준 커밋의 것이다. 수성·금성 작업이 먼저 들어와 있으면 같은 자리에 줄이 더 있을 뿐 방법은 같다.

### 새 파일

| 파일 | 내용 |
| --- | --- |
| `src/earth-moon.js` | 공통 모형. 달 모형 절의 기준 구현 |
| `src/earth-moon.d.ts` | 타입 선언. `MoonPhaseId`, `MoonPhaseSample`, 상수와 함수 |
| `tests/earth-moon.test.js` | 모형 시험 아홉 묶음(Node) |
| `src/exploration/moonPhases.ts` | 장면 날짜, 손잡이와 재생 규칙, 경로 함수, 기록 계약, 글자 함수 |
| `src/exploration/moonPhases.test.ts` | 위 파일의 시험(vitest) |
| `src/exploration/moon-phases-texts.ts` | 화면 문구 `MOON_PHASES_TEXT` |
| `src/exploration/earthMoonSvg.tsx` | 궤도 그림과 보조 창 셋 |
| `src/exploration/MoonPhasesPanel.tsx` | 수업 패널 |
| `src/exploration/moonPhases.css` | 수업의 배치와 색 |
| `src/exploration/earthMoonComparison.ts` | `moonPhasesOf()`, `moonPhasesEvidence()`, `suggestedMoonRecords()` |
| `src/exploration/earthMoonComparison.test.ts` | 판정 시험(vitest) |
| `src/exploration/EarthMoonJournalCards.tsx` | `MoonPhaseCard` |
| `scripts/moon-phases-browser-qa.mjs` | 브라우저 검수 |
| `tests/earth-moon-flight.test.js` | 2단계. 달의 고정 회전 시험 |
| `docs/moon-phases-design.ko.md`, `docs/moon-phases-acceptance.ko.md` | 이 문서와 인수 문서 |

이름에 `earthMoon`이 들어간 파일 셋(`earthMoonSvg`, `earthMoonComparison`, `EarthMoonJournalCards`)은 후보 B, C, D의 수업이 이어서 쓴다.

### 고칠 파일

| 파일 | 줄 | 고칠 내용 |
| --- | --- | --- |
| `src/exploration/types.ts` | 40\~51, 57 | `Measurement`에 `moonPhases?: MoonPhasesMeasurement`, `MissionId`에 `'moon-phases'`를 더한다 |
| `src/exploration/catalog.ts` | 8\~54 | 자료 카드 셋을 더한다. 달의 `features`(105\~112행)는 그대로 둔다 |
| `src/exploration/journal.ts` | 140 | 자료 묶음 판을 올린다 |
| `src/exploration/activity-routing.ts` | 3, 18 | `ClassroomId`에 `'moonPhases'`를 더한다. 달 줄을 `{bodyId:'moon',label:'달의 모양이 바뀌는 까닭 보기',instrument:'optical',featureId:'day',lesson:'moonPhases'}`로 바꾼다 |
| `src/exploration/activity-routing.test.ts` | 24 | 수업으로 들어가는 천체 목록을 `['earth','moon','mars','jupiter','io','titan']`으로 고친다 |
| `src/exploration/InstrumentPanel.tsx` | 35\~39, 392, 503\~507 | `onMoonPhases(trigger)` 속성을 받는다. 달과 광학 카메라일 때 `data-testid="moon-phases-enter"` 단추 "달의 모양 보기"를 보인다. 다른 수업 단추와 같은 모양이다 |
| `src/exploration/ExplorationScreen.tsx` | 아래 목록 | 등록, 열고 닫기, 저장 |
| `src/exploration/missions.ts` | 71\~75, 92\~99 | `conditions`에 판정을 더하고, `validateMission()`의 타이탄·목성 되짚기 뒤에 이 미션의 되짚기와 해설을 더한다 |
| `src/exploration/journal-texts.ts` | 3\~50, 52부터 | `MISSION_COPY`와 `JOURNAL_LABELS`에 문구를 더한다 |
| `src/exploration/JournalPanel.tsx` | 49, 88, 242, 280, 343 | 일지 화면 절의 네 곳 |
| `scripts/panel-ux-browser-qa.mjs` | 137\~157 | 일반 관측 목록(`ordinary`)에서 `['moon','optical','crater']`를 빼고, 수업 목록(`lessons`)에 `['moon','moon-phases-panel','moon-phases-exit']`를 더한다 |
| `src/app.js`, `src/data.js` | 2847, 272 | 2단계. 비행 장면 고침 절 |

표에 더해 고칠 시험 파일이 하나 있다. `src/exploration/missions.test.ts`의 `pairs`(60\~71행)는 `MissionId`마다 통과하는 기록 한 쌍을 요구한다. W13에서 `'moon-phases'`에 7.4일과 14.8일의 기록을 더한다. 빠지면 타입 검사와 시험이 실패한다.

### `ExplorationScreen.tsx`에서 고칠 곳

1. 24\~27행 옆에 `MoonPhasesPanel`을 `lazy()`로 불러온다.
2. 92행의 `classroom` 상태에 `'moonPhases'`를 더하고 `const moonPhases = classroom === 'moonPhases'`를 둔다.
3. 101\~108행의 다른 수업들처럼 `moonEntry`(들어올 때의 `world`와 `settings`)와 `moonTrigger`(돌아갈 때 포커스를 줄 단추)를 `useRef`로 둔다.
4. `beginMoonPhases(trigger)`, `endMoonPhases()`, `saveMoonPhases(data, id)`를 `beginIoVolcano()`(468행), `endIoVolcano()`(479행), `saveIoVolcano()`(488행)와 같은 틀로 만든다. 들어갈 조건은 고른 천체와 비행 위치가 모두 달이고, 장비가 광학 카메라이고, 다른 수업이 열려 있지 않고, 저장이나 스캔 중이 아닌 것이다.
5. 665행의 `triggers`에 `moonPhases: 'moon-phases-enter'`를 더하고, 668\~673행에 `beginMoonPhases(trigger)`로 가는 줄을 더한다.
6. 727\~734행 옆에 `if (moonPhases && mission === 'moon-phases') { closeJournal(); return; }`을 더한다. 수업 안에서 일지를 열었다가 "달의 모양 기록하기"를 누르면 수업으로 돌아가기만 한다.
7. 736행의 "열려 있는 수업 닫기"에 `endMoonPhases()`를 더한다. 737\~740행 옆에 `if (mission === 'moon-phases') { prepareActivity(recommendedActivity('moon')!, {}); return; }`을 더한다. 이 줄이 없으면 741행의 일반 분기가 이 미션을 중력 실험으로 알고 처리한다.
8. 776\~777행의 `canPilot()`에 `&& !moonEntry.current`를 더한다.
9. 1010\~1011행의 `InstrumentPanel`에 `onMoonPhases={beginMoonPhases}`를 넘긴다.
10. 1019\~1034행의 수업 영역에 패널을 더한다.

```tsx
{moonPhases && <Suspense fallback={<div className="mars-sunset-loading" role="status"><p>지구와 달의 자리를 준비하고 있어요.</p><button onClick={() => endMoonPhases()}>{returnLabel}</button></div>}>
  <MoonPhasesPanel onExit={() => endMoonPhases()} onSave={saveMoonPhases} records={records}
    onJournal={() => openJournal('moon-phases')} onOpenJournal={() => openJournal()}
    journalOpen={journal || rulebookOpen} returnLabel={returnLabel} reducedMotion={reduced} />
</Suspense>}
```

### 패널이 받는 속성

| 속성 | 뜻 |
| --- | --- |
| `onExit()` | 수업 닫기 |
| `onSave(data, id)` | 기록 저장. `{persistent: boolean}`을 돌려준다 |
| `records` | 지금까지의 기록. 같은 날을 이미 기록했는지와 미션 조건을 채웠는지 보는 데 쓴다 |
| `onJournal()` | 미션 `moon-phases`를 연다 |
| `onOpenJournal()` | 관측일지를 연다 |
| `journalOpen` | 일지나 롤북이 열려 있으면 참. 재생과 포커스 가두기를 멈춘다 |
| `returnLabel` | 돌아가기 단추의 글자 |
| `reducedMotion` | 동작 줄이기 설정 |

### 상태를 누가 갖는가

| 상태 | 가진 곳 | 비고 |
| --- | --- | --- |
| 수업이 열려 있음 | `ExplorationScreen`의 `classroom` | 비행을 멈추고 조종을 막는다 |
| 들어올 때의 비행 상태, 돌아갈 포커스 | `ExplorationScreen`의 `moonEntry`, `moonTrigger` | 수업을 닫으면 비운다 |
| 날짜, 보기, 그림자, 재생, 저장 상태 | `MoonPhasesPanel` | 수업을 닫으면 버린다 |
| 기록 | 관측일지 저장소 | `saveObservation()` |
| 미션의 결론 | 관측일지 | 지금의 방식 그대로 |

패널, 그림 부품, CSS는 `lazy()`로 따로 묶인다. 탐사 화면의 첫 묶음에는 계산 파일 둘(`earth-moon.js`, `moonPhases.ts`)과 일지 카드만 더해진다.

## 비행 장면 고침

일반 비행의 달은 지금 한 달 동안 모든 면을 지구에 보인다. 정보 패널의 글은 "언제나 같은 면을 지구에 보여 줍니다"라고 적는다(`src/data.js` 67\~69행). 이 절은 장면을 글에 맞춘다. 수업과 따로 내보낼 수 있는 2단계다.

### 지금 어떻게 돌고 있나

- 달의 자리(`holder`)는 `nodes.earth.moonDrive` 아래에 있다(`src/app.js` 1085\~1092행). `moonDrive`는 지구 공전 틀 안의 지구 자리에 놓인 묶음이고, 2849행에서 돈다. `orbitAngularSpeed()`(`src/flight-bodies.js` 7\~11행)가 위성에 `3 × ORBIT_T`초를 주므로 달은 27초에 지구를 한 바퀴 돈다.
- 달 몸체는 2847행에서 그 틀 안에서 한 바퀴를 더 돈다. `SPIN_T.moon`이 9라서 이것도 27초에 한 바퀴다.
- 구에 입힌 무늬의 한가운데는 몸체의 +x를 향한다. `moon.webp`의 한가운데는 달의 앞면 중심(경도 0°)이다. 틀 안의 회전이 0이면 +x는 지구 반대쪽이다.

두 시계(`simOrbit`, `simSpin`)가 같은 빠르기로 갈 때, 달이 지구를 한 바퀴 도는 동안 앞면 한가운데와 지구 방향 사이의 각은 이렇게 바뀐다. 같은 부모-자식 구조를 따로 만들어 계산한 값이다.

| 시각 | 0초 | 6.75초 | 13.5초 | 20.25초 | 27초 |
| --- | --- | --- | --- | --- | --- |
| 지금 | 180° | 90° | 0° | 90° | 180° |
| 고친 뒤 | 0° | 0° | 0° | 0° | 0° |

### 고칠 곳

```js
// src/app.js 2847행. 달만 고정 회전을 준다.
n.body.rotation.y = k === 'moon' ? MOON_NEAR_SIDE_YAW : simSpin * TWO_PI / (SPIN_T[k] * 3);
```

- `MOON_NEAR_SIDE_YAW`(π)는 `src/earth-moon.js`에서 가져온다.
- `src/data.js` 272행의 `SPIN_T`에서 `moon: 9`를 지운다. 이 표를 읽는 곳은 `app.js` 2847행과 2852행뿐이다.
- 달에는 `TILTS` 값이 없어서(`data.js` 271행) 몸체가 기울어 있지 않다. 회전 하나로 충분하다.
- `__dbgState()`(3155행)에 `moonFacingDeg`를 더한다. 달 몸체의 +x가 향하는 방향과 달에서 지구를 보는 방향 사이의 각이다. 브라우저 검수가 실제 장면에서 이 값을 읽는다.
- 탐사 화면의 3D 비행은 이미 위성을 공전과 같은 빠르기로 돌린다(`flightAdapter.ts` 166\~168행). 건드리지 않는다.
- 달의 설명 글과 하이라이트 목록은 그대로 둔다.

### 시험

`tests/earth-moon-flight.test.js`에 셋을 둔다. `app.js`는 DOM이 있어야 불러올 수 있어서, 시험은 같은 부모-자식 순서(지구 공전 틀, `moonDrive`, 달 자리, 달 몸체)를 three.js로 다시 만들어 확인한다.

1. 구 무늬의 한가운데(u = 0.5, v = 0.5)가 몸체의 +x다.
2. 몸체에 `MOON_NEAR_SIDE_YAW`를 주면, 지구 공전 50초와 달 공전 27초로 돌린 0\~200초의 여러 시각에서 앞면 한가운데와 지구 방향 사이의 각이 0.0001°보다 작다.
3. 고치기 전의 식을 넣으면 위 표의 180°, 90°, 0°, 90°, 180°가 나온다. 고침이 왜 필요했는지를 남기는 시험이다.

실제 장면은 브라우저 검수가 본다. `__seek(0)`, `__seek(3)`, `__seek(10)`, `__seek(20)`에서 `__dbgState().moonFacingDeg`가 0.01보다 작아야 한다.

### 기준 캡처 갱신

달의 무늬 방향이 달라지므로 고정 캡처(`?capture&t=3&solar=off`) 가운데 달이 보이는 장면의 해시가 바뀐다. `__views.moon()`은 반드시 바뀌고, `__views.home()`은 달이 몇 화소뿐이라 바뀔 수도 있다. 토성과 태양 장면은 바뀌면 안 된다.

1. 고치기 전 커밋에서 네 장면의 해시를 다시 구해 W00의 기준과 같은지 확인한다.
2. 고친 뒤 네 장면을 다시 구한다.
3. 해시가 바뀐 장면에 달이 실제로 보이는지 확인한다. 보이지 않는데 바뀌었으면 원인을 찾는다.
4. 바뀐 장면의 기준을 갱신하고, 인수 문서에 "장면, 이전 해시, 새 해시, 바뀐 까닭" 표를 남긴다.

### 함께 확인할 것

| 곳 | 무엇이 달라질 수 있나 | 할 일 |
| --- | --- | --- |
| 달 소개 장면의 인계 | `docs/lunar-intro-design.ko.md` 94행은 인계를 달의 윤곽과 위치로 맞추고, 실제 천체의 자전은 맞추지 않는다고 적는다. 합격 기준(중심 2px, 지름 2%)은 그대로지만 인계 뒤 첫 화면의 무늬가 달라진다 | `scripts/intro-browser-qa.mjs`를 다시 돌린다 |
| 하이라이트 "달의 바다" | 카메라가 해 쪽에서 본다(`camDir: 'lit'`). 고친 뒤에는 보름 무렵에만 바다가 많은 앞면이 해 쪽을 향하고, 삭 무렵에는 바다가 거의 없는 뒷면이 보인다 | 사람이 여러 시각에서 눈으로 본다. 어떻게 할지는 남은 결정에 적었다 |
| 조종석 자산 준비 | 3408행이 달 몸체를 넘긴다. 방향을 쓰는지는 읽어서 확인하지 못했다 | 조종석 시점에서 달을 한 번 본다 |

달의 밝은 쪽은 고치기 전과 같다. 빛은 해의 자리에서 오고, 고치는 것은 무늬의 방향뿐이다.

## 개발 순서

작업 하나가 검토 한 번 분량이다. 앞 작업의 완료 조건을 채운 뒤 다음으로 넘어간다. 작업마다 `npm run check`(Node 시험, vitest, 타입 검사, 빌드)가 통과해야 한다.

| 작업 | 단계 | 하는 일 | 완료 조건 |
| --- | --- | --- | --- |
| W00 | 준비 | 기준 확보 | 기존 검사와 고정 캡처 해시가 고치기 전 상태에서 통과한다 |
| W01 | 준비 | 공통 모형 | `tests/earth-moon.test.js`의 아홉 묶음이 통과한다 |
| W10 | 1 | 수업의 계산과 기록 계약 | `moonPhases.test.ts`가 통과한다 |
| W11 | 1 | 수업 등록과 진입 | 추천 단추에서 수업 뼈대까지 들어가고 돌아온다. 기록 한 건이 일지에 생긴다 |
| W12 | 1 | 수업 화면 | 장면 단추 여섯 개에서 그림과 값이 "날짜별 값" 표와 같다 |
| W13 | 1 | 미션과 일지 카드 | 7.4일과 14.8일 기록으로 미션이 완료된다 |
| W14 | 1 | 1단계 검수 | EM-A-01\~16이 통과한다 |
| W20 | 2 | 비행 장면의 달 회전 | EM-F-01\~06이 통과하고 기준 캡처 갱신 표가 있다 |
| W30 | 마무리 | 통합 인수 | 인수 문서와 검수 보고가 저장소에 있다 |

### W00 · 기준 확보

- 작업 가지를 만든다. 이름은 `moon-phases-stage1`처럼 단계마다 따로 둔다.
- 고치기 전 상태에서 `npm run check`가 통과하는지 본다.
- `?capture&t=3&solar=off`의 네 장면(전체, 달 주야 경계, 토성, 태양 세부) 해시를 구해 둔다. 뒤 작업의 회귀 검사는 같은 기기와 브라우저에서 구한 이 값과 견준다. 저장소 인수 문서에 적힌 값과 같은지는 참고로만 적는다.
- `scripts/panel-ux-browser-qa.mjs`와 `scripts/exploration-browser-qa.mjs`가 고치기 전 상태에서 통과하는지 본다.
- **완료 조건.** 결과를 `docs/qa/moon-phases/baseline/report.json`에 남긴다.

### W01 · 공통 모형

- `src/earth-moon.js`를 달 모형 절의 기준 구현대로 만들고 `src/earth-moon.d.ts`를 붙인다.
- `tests/earth-moon.test.js`를 검수 시나리오 절의 아홉 묶음으로 쓴다.
- **완료 조건.** `npm test`가 통과한다. 아직 어디서도 이 모듈을 쓰지 않으므로 화면은 그대로다.

### W10 · 수업의 계산과 기록 계약

- `moonPhases.ts`: 장면 날짜 `MOON_PHASE_STEPS`, `snapMoonDay()`, `nextMoonStepDay()`, `advanceMoonDay()`, `litPath()`, `moonDisc()`, `earthDisc()`, 궤도 그림의 좌표 함수, 24시간 띠의 x 함수, 기록 계약의 세 함수, 글자 함수.
- `types.ts`: `Measurement`에 `moonPhases?: MoonPhasesMeasurement` 칸을 더한다. 측정값 함수가 이 칸을 채우므로 이 작업에서 함께 한다.
- `moon-phases-texts.ts`: 화면 문구 절의 문구.
- `moonPhases.test.ts`: 검수 시나리오 절의 여섯 묶음.
- **완료 조건.** 새 시험이 통과한다.

### W11 · 수업 등록과 진입

- `MoonPhasesPanel.tsx`의 뼈대를 먼저 만든다. 대화상자 틀, 제목, 안내 문구, 날짜 손잡이, 상태 한 줄, 기록 단추, 돌아가기까지다. 그림과 재생은 W12에서 넣는다. 화면보다 등록을 먼저 해서, 작업이 끝날 때마다 수업에 들어가 직접 볼 수 있게 한다.
- `catalog.ts`의 자료 카드, `journal.ts`의 묶음 판, `activity-routing.ts`와 그 시험, `InstrumentPanel.tsx`, `scripts/panel-ux-browser-qa.mjs`를 고친다.
- `ExplorationScreen.tsx`는 코드 구조 절 목록의 1\~5번, 7번의 앞 절반(닫기 사슬), 8\~10번을 한다. 미션에 딸린 것은 W13에서 한다. 그때까지 패널의 `onJournal`은 일지만 연다.
- **완료 조건.** 일반 비행의 달 정보 패널 추천 단추에서 수업까지 한 번에 들어간다. Esc로 나오면 들어오기 전 화면과 포커스가 돌아온다. 기록 단추를 누르면 일지에 한 건이 생긴다.

### W12 · 수업 화면

- `earthMoonSvg.tsx`: 궤도 그림과 보조 창 셋.
- `MoonPhasesPanel.tsx`: 보기 셋, 그림자 단추, 재생, 장면 단추, 동작 줄이기, 미션 단추의 조건 표시, 과학 설명.
- `moonPhases.css`: 화면 크기별 배치.
- **완료 조건.** 장면 단추 여섯 개를 눌렀을 때 그림과 값이 "날짜별 값" 표와 같다. 네 화면 크기에서 배치 표대로 놓인다.

### W13 · 미션과 일지 카드

- `types.ts`의 `MissionId`에 `'moon-phases'`를 더한다. 미션 문구(`MISSION_COPY`)와 판정(`conditions`)이 같은 작업에 있어야 타입 검사가 통과한다.
- `earthMoonComparison.ts`와 그 시험, `missions.ts`, `journal-texts.ts`, `EarthMoonJournalCards.tsx`, `JournalPanel.tsx`.
- `ExplorationScreen.tsx`: 목록의 6번과 7번의 뒤 절반을 넣고, 패널의 `onJournal`이 `moon-phases` 미션을 열게 한다.
- **완료 조건.** 7.4일과 14.8일로 완료, 3.7일과 7.4일로 `moonPhasesContrast`, 틀린 보기 둘에서 각각의 되짚기 문구.

### W14 · 1단계 검수

- `scripts/moon-phases-browser-qa.mjs`로 EM-A-01\~16을 돌린다. 결과는 `docs/qa/moon-phases/stage1/report.json`과 화면 갈무리로 남긴다.
- 기존 검수(`panel-ux`, `exploration`, `rulebook`)를 다시 돌린다.
- 고정 캡처 네 장면의 해시가 W00과 같은지 본다.
- **완료 조건.** 네 화면 크기에서 모두 통과한다. 여기까지가 따로 내보낼 수 있는 1단계다.

### W20 · 비행 장면의 달 회전

- 가지 `moon-phases-stage2`에서 한다.
- `src/app.js` 2847행과 `__dbgState()`, `src/data.js` 272행, `tests/earth-moon-flight.test.js`.
- 비행 장면 고침 절의 기준 캡처 갱신 절차를 따른다. `scripts/intro-browser-qa.mjs`를 다시 돌린다.
- **완료 조건.** EM-F-01\~06이 통과하고, "장면, 이전 해시, 새 해시, 바뀐 까닭" 표가 인수 문서에 있다.

### W30 · 통합 인수

- 이 문서를 `docs/moon-phases-design.ko.md`로 저장소에 넣는다. 개발하며 바뀐 결정은 판 기록에 남긴다.
- `docs/moon-phases-acceptance.ko.md`에 단계별 검수 결과, 기준 캡처 표, 사람이 확인한 항목, 남은 결정을 적는다.
- **완료 조건.** 두 문서와 `docs/qa/moon-phases/`의 보고가 저장소에 있다.

## 검수 시나리오

### 단위 시험

`tests/earth-moon.test.js`의 아홉 묶음이다. 기댓값은 달 모형 절의 표와 같다.

| 묶음 | 확인하는 것 |
| --- | --- |
| 주기 | 삭망월 29.5306일, 다시 뜰 때까지 24.8412시간, 27.3217일 뒤의 벌어진 각 333.07°, 모자란 날수 2.209일 |
| 벌어진 각 | 한 달의 0, 1/4, 1/2, 3/4에서 0°, 90°, 180°, 270°. 음수와 한 달을 넘는 날짜를 접는다. `dayOfElongation()`과 왕복해도 같다 |
| 밝은 부분 | 0, 0.5, 1, 0.5. 45°에서 0.146447. 달과 지구의 값을 더하면 1. 차오를 때는 늘기만 하고 기울 때는 줄기만 한다 |
| 뜨고 지는 시각 | 45° 간격 여덟 각의 뜨는, 가장 높은, 지는 시각. 하루 차이 48.76분 |
| 밤에 볼 수 있는 시간 | 0, 6, 12, 6시간. 1분 간격으로 직접 센 값과 0.02시간 안에서 같다 |
| 모양 이름표 | 3%, 45%, 55%, 97% 경계의 양쪽. 장면 여섯의 이름표 |
| 방향 | 삭 (−1, 0), 상현 (0, −1), 보름 (1, 0), 하현 (0, 1). 길이 1. 시계 반대 방향 |
| 그림자 방향과 앞면의 시각 | 180°, 90°, 0°, 90°. 밝은 부분이 `(1 + cos(그림자 방향과 벌어진 각)) ÷ 2`와 같다. 앞면의 시각 0, 6, 12, 18시 |
| 겉보기 지름 | 달 31.08′, 달에서 본 지구 1.899°, 비 3.667, 거리는 지구 지름의 30.17배 |

`moonPhases.test.ts`의 여섯 묶음이다.

| 묶음 | 확인하는 것 |
| --- | --- |
| 장면 날짜 | `[0, 3.7, 7.4, 14.8, 22.1, 25.8]`이고, 모형의 날짜를 0.1일로 반올림한 값과 같다. 각 장면의 이름표가 단추 이름과 같다 |
| 손잡이 | `snapMoonDay(7.44)`는 7.4, 음수는 0, 29.5를 넘으면 29.5, 숫자가 아니면 0 |
| 재생 | 30, 60, 120Hz로 0일에서 재생하면 모두 3.7일에 멈추고 걸린 시간이 3.7초다. 5초짜리 프레임도 0.1일만 나아간다. `nextMoonStepDay(25.8)`은 29.5 |
| 경로의 넓이 | 3° 간격의 모든 각에서 `moonDisc()`와 `earthDisc()`의 넓이가 모형의 밝은 부분과 1e-9 안에서 같다. 뒤집기는 달이 180° 이상일 때, 지구가 180° 미만일 때 |
| 글자 | `formatHour(18.17)`은 "18시 10분", `formatHour(23.99)`는 "0시", `formatPercent(0.5018)`은 "50%". 상태 한 줄이 보기 셋에서 화면 문구 절의 예와 같다 |
| 기록 계약 | 7.4일의 측정값이 벌어진 각 90.211°, 밝은 부분 0.50184, 그림자 방향 89.789°. JSON으로 저장했다 읽어도 통과한다. 7.44일, 29.6일, −0.1일은 `null`. 값 하나를 1e-6 바꾸거나 이름표나 모형 판을 바꾸면 거절한다 |

그 밖의 시험이다.

- `earthMoonComparison.test.ts`: 판정표의 세 조건마다 통과와 거절 한 쌍씩, 그리고 기록 절의 여섯 쌍. `suggestedMoonRecords()`가 차가 가장 큰 쌍을 고른다. `validateMission('moon-phases', …)`이 보기 0, 1, 2에 각각의 문구를 돌려준다.
- `activity-routing.test.ts`: 수업으로 들어가는 천체 목록에 달이 들어 있다.
- `tests/earth-moon-flight.test.js`: 2단계의 세 시험.

### 1단계 브라우저 검수

`scripts/moon-phases-browser-qa.mjs`가 390×844, 320×568, 844×390, 1440×900에서 돌린다. 값은 패널의 `data-*` 속성에서 읽는다.

| 번호 | 하는 일 | 합격 기준 |
| --- | --- | --- |
| EM-A-01 | 일반 비행에서 달을 고르고 추천 단추를 누른다 | 탐사 화면을 거쳐 `moon-phases-panel`이 열린다. `data-view="shape"`, `data-day="7.4"`, `data-playing="false"` |
| EM-A-02 | Esc를 누른다 | 패널이 닫히고 달 관측 카드의 추천 단추에 포커스가 간다. 비행이 다시 움직인다 |
| EM-A-03 | 장비 패널에서 달과 광학 카메라를 고르고 `moon-phases-enter`를 누른 뒤 돌아간다 | 누른 단추에 포커스가 돌아온다 |
| EM-A-04 | 장면 단추 여섯 개를 차례로 누른다 | `data-day`가 0.0, 3.7, 7.4, 14.8, 22.1, 25.8. `data-lit`가 0.0000, 0.1471, 0.5018, 1.0000, 0.5051, 0.1494(±0.0001). `data-phase`가 단추와 같다 |
| EM-A-05 | 0일에서 재생을 누른다 | 3.2\~4.4초 뒤 3.7일에서 멈춘다. 다시 누르면 7.4일에서 멈춘다. 재생 중에는 상태 한 줄을 낭독하지 않는다 |
| EM-A-06 | 재생 중에 재생 단추를 다시 누른다 | 멈추고 `data-day`가 0.1일 눈금이다 |
| EM-A-07 | 25.8일에서 재생을 누른다 | 29.5일에서 멈추고 단추가 "처음부터"가 된다. 누르면 0일에서 3.7일까지 간다 |
| EM-A-08 | 손잡이에서 오른쪽 화살표와 Page Up을 누른다 | 0.1일, 1일씩 움직인다. `aria-valuetext`가 상태 한 줄과 같다 |
| EM-A-09 | 상현달과 보름달에서 지구 그림자 보기를 켠다 | `data-shadow="true"`이고 그림자 띠가 보인다. 상현달의 안내 문구에 "90°", 보름달의 안내 문구에 "월식"이 있다. 다른 보기에서는 단추가 없다 |
| EM-A-10 | "뜨는 때" 보기에서 장면 여섯 개를 누른다 | 뜨는 시각이 6시, 9시, 12시, 18시, 0시, 3시. 밤에 볼 수 있는 시간이 0.0, 3.0, 6.0, 12.0, 6.0, 3.0. 삭에는 달 띠가 점선이다 |
| EM-A-11 | "같은 면" 보기에서 장면 여섯 개를 누른다 | 표식의 끝, 달 중심, 지구 중심이 한 직선이다(어긋난 각 0.5° 미만). 달에서 본 지구의 밝은 부분이 100%에서 달의 값을 뺀 것과 같다 |
| EM-A-12 | 7.4일에서 기록하고, 같은 날 한 번 더 누른다 | 일지에 "달의 모양 · 7.4일째 상현달" 한 건이 생긴다. 두 번째에는 "이미 기록한 날이에요"가 나오고 건수가 그대로다 |
| EM-A-13 | 3.7일을 더 기록하고 미션 단추를 누른 뒤, 14.8일을 기록하고 다시 누른다 | 첫 번째에는 일지가 열리지 않고 알림 문구가 나온다. 두 번째에는 일지의 미션이 열리고 차가 가장 큰 쌍(3.7일, 14.8일)이 미리 골라져 있다 |
| EM-A-14 | 미션에서 보기 0, 2, 1을 차례로 고른다 | 그림자 되짚기, 빛 되짚기, 완료와 해설이 차례로 나온다. 새로 고침 뒤에도 완료다 |
| EM-A-15 | 일지의 "달의 모양 기록하기"를 수업 밖과 수업 안에서 각각 누른다 | 밖에서는 수업이 열린다. 안에서는 일지만 닫히고 수업의 날짜와 보기가 그대로다 |
| EM-A-16 | 네 화면 크기, 동작 줄이기, WebGL 꺼짐에서 연다 | 가로 넘침이 없다. 누를 것은 44px 이상이다. 세로 화면 둘에서 궤도 그림과 손잡이가 함께 보인다. 동작 줄이기에서는 `moon-phases-next`가 놓인다. WebGL이 꺼져도 같은 그림이 나온다 |

### 2단계 검수

| 번호 | 하는 일 | 합격 기준 |
| --- | --- | --- |
| EM-F-01 | `npm run check` | `earth-moon-flight.test.js`의 세 시험이 통과한다 |
| EM-F-02 | `__seek(0)`, `__seek(3)`, `__seek(10)`, `__seek(20)` 뒤 `__dbgState().moonFacingDeg`를 읽는다 | 모두 0.01 미만이다 |
| EM-F-03 | 공전만 멈추거나 자전만 멈춘 채 시간을 보낸다 | `moonFacingDeg`가 바뀌지 않는다 |
| EM-F-04 | 고정 캡처 네 장면의 해시를 구한다 | 토성과 태양은 W00과 같다. 달과 전체는 바뀐 까닭이 표에 있다 |
| EM-F-05 | `scripts/intro-browser-qa.mjs`를 돌린다 | 통과한다. 인계 때 달의 중심과 지름이 기준 안이다 |
| EM-F-06 | `scripts/exploration-browser-qa.mjs`와 EM-A-04를 다시 돌린다 | 탐사 화면과 수업은 고치기 전과 같다 |

### 사람이 눈으로 볼 것

- [ ] 상현달에서 "지구에서 본 달" 창의 밝은 쪽이 오른쪽이고, 궤도 그림에서 굵은 테와 밝은 절반이 겹치는 만큼으로 읽힌다.
- [ ] 한 장면에 3.7초인 재생 빠르기가 답답하거나 급하지 않다.
- [ ] "뜨는 때" 보기에서 날짜를 옮길 때 달 띠가 오른쪽으로 밀리는 것이 "늦게 뜬다"로 읽힌다.
- [ ] "같은 면" 보기의 흐린 표식들이 어수선하지 않다.
- [ ] 320×568에서 그림 안의 글자가 읽힌다.
- [ ] 안내 문구와 미션의 보기가 초등 고학년이 읽기에 어렵지 않다. 보기 셋의 길이가 비슷해서 길이로 정답이 드러나지 않는다.
- [ ] 2단계: 지구 근처에서 한 달 동안 달을 보면 같은 무늬다. 지구 쪽에서 본 달에 어두운 바다가 보인다.
- [ ] 2단계: "달의 바다" 하이라이트를 여러 시각에 눌러, 뒷면이 보일 때 어색하지 않은지 본다.
- [ ] 2단계: 조종석 시점과 달 소개 장면에서 달이 튀거나 깜빡이지 않는다.

## 화면 문구

탐사 수업의 말투는 해요체다. 수업 패널의 문구는 `moon-phases-texts.ts`의 `MOON_PHASES_TEXT`에, 미션과 일지의 문구는 `journal-texts.ts`에 모은다. `{ }` 안은 값이 들어가는 자리다.

### 패널에 늘 보이는 글자

| 자리 | 글자 |
| --- | --- |
| 제목과 부제 | 달의 모양이 바뀌는 까닭 · 교육용 모형 · 원 궤도, 같은 평면 |
| 머리줄 단추 | 과학 설명 |
| 보기 단추 | 모양, 뜨는 때, 같은 면 |
| 궤도 그림 안 | 햇빛 →, 달이 도는 방향, 삭, 상현, 보름, 하현, 지구, 달, 지구 그림자, 정오, 18시, 자정, 6시 |
| 궤도 그림 아래 | 북쪽에서 내려다본 그림 · 크기와 거리는 실제 비율이 아님 |
| 범례 | 햇빛 방향, 지구에서 보이는 쪽, 달이 머리 위인 곳, 앞면 한가운데 표식, 지구 그림자 |
| 보조 창 아래 | 지구에서 본 달 / 밝은 띠가 달이 떠 있는 시간 · 정오에서 다음 정오까지 / 달에서 본 지구 · 점선은 같은 배율의 달 |
| 24시간 띠 안 | 낮, 밤, 가장 높이, 정오, 18시, 자정, 6시 |
| 그림자 단추 | 지구 그림자 보기 / 지구 그림자 숨기기 |
| 재생 단추 | 재생 / 일시정지 / 처음부터 / 다음 장면 |
| 장면 단추 | 삭, 초승달, 상현달, 보름달, 하현달, 그믐달 |
| 날짜 | {7.4}일째 |
| 조작 단추 | 이 날 기록하기(저장하는 동안 "저장 중…"), 미션 풀기, 미션 풀기 (기록 {1}/2), 관측일지 열기 |

그림 밖의 이름은 상현달, 하현달처럼 "달"을 붙이고, 자리가 좁은 그림 안에서만 상현, 보름, 하현으로 줄인다. 장면이 아닌 날의 이름은 "차오르는 볼록한 달"과 "기우는 볼록한 달"이다.

값 네 줄의 이름과 값이다.

| 보기 | 이름 | 값 |
| --- | --- | --- |
| 모양 | 모양 | {상현달}. 삭일 때는 "삭 (보이지 않음)" |
| 모양 | 밝게 보이는 부분 | {50}% |
| 모양 | 햇빛을 받는 부분 | 언제나 절반 |
| 모양 | 해와 벌어진 각 | {90}° |
| 뜨는 때 | 뜨는 시각 | {12시} |
| 뜨는 때 | 남쪽 하늘 가장 높이 | {18시} |
| 뜨는 때 | 지는 시각 | {0시} |
| 뜨는 때 | 밤에 볼 수 있는 시간 | {6.0}시간 |
| 같은 면 | 표식이 향하는 곳 | 언제나 지구 |
| 같은 면 | 앞면 한가운데 | {해 뜰 무렵} ({6시}) |
| 같은 면 | 달에서 본 지구 | 밝은 부분 {50}% |
| 같은 면 | 달의 하루 | 29.5일 |

### 안내 문구

위에서부터 먼저 맞는 것을 보인다.

| 보기 | 조건 | 문구 |
| --- | --- | --- |
| 모양 | 그림자를 켰고 보름달 | 보름달 자리는 그림자와 같은 쪽이에요. 실제 달은 궤도가 기울어 대개 그림자를 비켜 가요. 들어가는 날이 월식이에요. |
| 모양 | 그림자를 켰고 그 밖의 날 | 지구 그림자는 해 반대쪽으로만 뻗어요. 지금 달은 그림자에서 {90}° 떨어져 있어요. |
| 모양 | 삭 | 달이 해와 같은 쪽에 있어요. 밝은 절반이 지구 반대쪽을 향해서 우리에게는 보이지 않아요. |
| 모양 | 보름달 | 달이 해 반대쪽에 있어요. 밝은 절반이 모두 지구를 향해요. |
| 모양 | 그 밖 | 달은 언제나 해 쪽 절반이 밝아요. 굵은 테(지구에서 보이는 쪽)와 밝은 절반이 겹치는 만큼만 보여요. |
| 뜨는 때 | 삭 | 달이 해와 함께 뜨고 져요. 낮 하늘에 있지만 보이지 않아요. |
| 뜨는 때 | 그 밖 | 지구 둘레의 글자는 그곳의 시각이에요. 달 쪽에 있는 노란 점이 달을 머리 위에서 보는 곳이에요. |
| 같은 면 | 모든 날 | 주황 표식은 달 앞면의 한가운데예요. 달이 한 바퀴 도는 동안 표식도 한 바퀴 돌아서 늘 지구를 향해요. |

값 네 줄 아래의 도움말이다.

| 보기 | 문구 |
| --- | --- |
| 모양, 그림자를 켰을 때 | 그림자 방향과 벌어진 각 {90}° |
| 뜨는 때 | 밤에는 {18시}부터 {0시}까지 볼 수 있어요. 하루가 지나면 약 50분 늦게 떠요. 낮과 밤이 12시간씩인 곳을 기준으로 한 값이에요. |
| 뜨는 때, 삭 | 해와 함께 뜨고 져서 보이지 않아요. 하루가 지나면 약 50분 늦게 떠요. 낮과 밤이 12시간씩인 곳을 기준으로 한 값이에요. |
| 같은 면 | 달에서 보면 지구는 하늘의 같은 자리에 머물고, 지름이 달보다 3.7배 크게 보여요. 표식 반대쪽이 뒷면이에요. |

밤에 볼 수 있는 때는 차오를 때 "18시부터 지는 시각까지", 기울 때 "뜨는 시각부터 6시까지"로 적는다.

### 상태 한 줄과 낭독 문장

| 보기 | 상태 한 줄 | 낭독 문장 |
| --- | --- | --- |
| 모양 | {7.4}일째 · {상현달} · 밝게 보이는 부분 {50}% | {7.4}일째, {상현달}. 지구에서 달의 {50}퍼센트가 밝게 보입니다. 달은 해에서 {90}도 벌어져 있습니다. |
| 뜨는 때 | {7.4}일째 · {상현달} · {12시}에 떠서 {0시}에 져요 | {7.4}일째, {상현달}. 달은 {12시}에 떠서 {18시}에 남쪽 하늘 가장 높이 오르고 {0시}에 집니다. 밤에 볼 수 있는 시간은 {6.0}시간입니다. |
| 같은 면 | {7.4}일째 · {상현달} · 앞면 한가운데는 {해 뜰 무렵} | {7.4}일째, {상현달}. 달 앞면의 한가운데는 {해 뜰 무렵}입니다. 달에서 본 지구는 {50}퍼센트가 밝게 보입니다. |

### 알림 문구

| 때 | 문구 |
| --- | --- |
| 첫 기록을 저장했을 때 | 기록했어요. 모양이 뚜렷이 다른 날을 하나 더 기록하세요. |
| 기록이 둘 이상인데 미션 조건에 모자랄 때 | 기록했어요. 밝게 보이는 부분이 더 많이 다른 날을 기록하면 미션을 풀 수 있어요. |
| 미션 조건을 채웠을 때 | 기록했어요. 이제 미션을 풀 수 있어요. |
| 기기에 저장하지 못했을 때 | 이 탭에서만 보관 중이에요. |
| 저장에 실패했을 때 | 저장하지 못했어요. 다시 시도해 주세요. |
| 같은 날을 다시 기록하려 할 때 | 이미 기록한 날이에요. 다른 날을 골라 보세요. |
| 기록이 하나 이하인데 미션을 눌렀을 때 | 서로 다른 날의 기록 두 개가 필요해요. |
| 차가 모자란데 미션을 눌렀을 때 | 모양 차이가 잘 보이도록, 밝게 보이는 부분이 많이 다른 날을 하나 더 기록하세요. |

### 과학 설명

- **달은 스스로 빛나지 않아요.** 언제나 해 쪽 절반만 밝고, 지구에서는 그 절반 가운데 우리 쪽으로 돌아선 만큼만 보여요.
- **같은 모양으로 돌아오는 데 29.5일.** 달이 별을 기준으로 한 바퀴 도는 데는 27.3일이지만, 그동안 지구도 해 둘레를 27°쯤 가서 2.2일을 더 돌아야 해요.
- **이 그림이 줄인 것.** 실제 달은 지구 지름 30개만큼 떨어져 있고, 궤도가 5°쯤 기울어 있어 보름마다 지구 그림자에 들어가지는 않아요. 달이 뜨는 시각도 계절과 사는 곳에 따라 달라요.

### 미션과 일지

미션의 보기 셋은 길이를 비슷하게 맞췄다.

| 자리 | 문구 |
| --- | --- |
| 미션 제목 | 달의 모양은 왜 날마다 달라질까? |
| 미션 물음 | 달의 모양이 뚜렷이 다른 두 날을 기록하세요. 두 날 모두 달의 절반은 햇빛을 받고 있었어요. 지구에서 보이는 모양이 달라진 까닭은 무엇인가요? |
| 보기 0 | 지구 그림자가 달을 가리는 넓이가 날마다 달라졌다. |
| 보기 1 (정답) | 달의 밝은 절반 가운데 지구에서 보이는 넓이가 날마다 달라졌다. |
| 보기 2 | 달이 스스로 내는 빛의 양이 날마다 달라졌다. |
| `moonPhasesConditions` | 달의 모양 수업의 기록이 필요해요. 수업에서 달을 기록해 주세요. |
| `moonPhasesPair` | 서로 다른 날의 기록 두 개를 고르세요. |
| `moonPhasesContrast` | 모양 차이가 잘 보이도록, 밝게 보이는 부분이 많이 다른 날을 하나 더 기록하세요. |
| `moonPhasesReviewShadow` | 두 기록의 "지구 그림자 방향과 벌어진 각"을 견줘 보세요. 그림자 쪽에 더 가까운 날에 달이 오히려 더 많이 보였어요. |
| `moonPhasesReviewGlow` | 궤도 그림에서 달은 언제나 해 쪽 절반만 밝았어요. 밝은 절반의 크기는 두 날이 같았어요. |
| `moonPhasesExplain` | 달의 밝은 절반은 그대로이고, 달이 지구 둘레를 돌아서 우리가 보는 방향이 달라졌어요. |
| 일지에서 수업으로 가는 단추 | 달의 모양 기록하기 |
| 기록의 이름 | 달의 모양 · {7.4}일째 {상현달} |
| 카드 맨 아래 | 교육용 원 궤도 모형 · 햇빛을 받는 부분은 언제나 절반 |
| 삭 기록의 카드 | 보이지 않음 |

### 자료 카드와 그 밖의 문구

| 자리 | 문구 |
| --- | --- |
| `moon-phases-nasa`의 설명 | 달의 모양이 약 29.5일마다 되풀이되는 까닭과 모양별로 뜨고 지는 때를 설명하는 자료. 수업의 그림은 원 궤도 모형이다. |
| `nssdc-moon`의 설명 | 달의 공전 주기, 거리, 궤도 기울기를 담은 자료표. 모형의 상수로 쓴다. |
| `noaa-lunar-day`의 설명 | 달이 하늘의 같은 자리에 다시 오는 데 24시간 50분이 걸리는 까닭을 설명하는 자료. |
| 추천 활동의 이름 | 달의 모양이 바뀌는 까닭 보기 |
| 장비 패널의 단추 | 달의 모양 보기 |
| 수업을 준비하는 동안 | 지구와 달의 자리를 준비하고 있어요. |
| 측정값의 요약 | 원 궤도 모형으로 계산한 달의 모양과 뜨고 지는 때입니다. 실제 값과 조금 다릅니다. |

## 범위 밖과 남은 결정

### 이 설계가 하지 않는 것

| 항목 | 어디서 하나 |
| --- | --- |
| 일식과 월식, 5° 기운 궤도, 실제 비율 그림 | 보강안의 후보 B. `earth-moon.js`에 함수를 더하고 `earthMoonSvg.tsx`를 이어 쓴다 |
| 지구 자전축 고침과 계절 | 후보 C |
| 밀물과 썰물 | 후보 D. `LUNAR_DAY_HOURS`를 그대로 쓴다 |
| 방사선대 | 후보 E |
| "달의 뒷면" 하이라이트 | 지구–달 선을 따라 도는 카메라가 생길 때 |
| 롤북의 새 쪽 | 롤북 항목에는 그림 파일이 따로 필요하다(`rulebook-content.test.ts`가 그림 경로를 검사한다). 패널의 과학 설명으로 대신한다 |
| 수성·금성 수업과 `litPath()` 합치기 | 두 작업이 모두 들어온 뒤 |

### 위험과 대비

| 위험 | 대비 |
| --- | --- |
| 평면 그림의 보름달이 지구 그림자 방향에 놓여, "보름달은 그림자 속에 있다"는 새 오해가 생길 수 있다 | 그림자는 처음에 꺼 둔다. 켠 보름달에는 전용 안내 문구가 나온다. 과학 설명에 한 문단을 둔다 |
| 달의 추천 활동을 바꾸면 기존 `panel-ux` 검수가 실패한다 | W11에서 검수의 목록을 함께 고친다 |
| 수성·금성 작업과 같은 줄을 고쳐 충돌한다(`ClassroomId`, `triggers`, 일지 분기, 자료 묶음 판) | 두 작업 모두 줄을 더하기만 한다. 나중에 들어오는 쪽이 합친다. 묶음 판은 그때의 다음 판을 쓴다 |
| 고정 캡처의 해시가 기기마다 달라 회귀 판정이 흔들린다 | W00에서 같은 기기의 기준을 다시 구해 그 값과만 견준다 |
| 2단계 뒤 "달의 바다" 하이라이트가 뒷면을 비출 수 있다 | 사람이 확인하고 아래 결정에서 고른다 |
| 작은 화면에서 그림 안의 글자가 작아진다 | 글자 크기 규칙, EM-A-16, 사람이 볼 것 |
| 0.1일 눈금의 손잡이는 손가락으로 한 칸씩 맞추기 어렵다 | 장면 단추와 키보드가 있다. 기록은 어느 날이든 되므로 정확히 맞출 필요가 없다 |

### 정해야 할 것

괄호 안이 이 설계가 고른 값이다. 바꾸려면 개발 전에 정한다.

- [ ] 수업을 열었을 때의 첫 장면. (7.4일째 상현달. 한 달의 시작인 삭으로 열면 첫 화면에 달이 보이지 않는다)
- [ ] 장면 단추의 수. (여섯. 볼록한 달 둘을 더해 여덟으로 할 수 있다)
- [ ] 미션 근거의 문턱. (밝게 보이는 부분의 차 0.4. 0.3으로 낮추면 초승달과 상현달도 통과한다)
- [ ] 2단계 뒤의 "달의 바다" 하이라이트. (그대로 둔다. 설명 글을 고치거나 지구 쪽에서 보는 카메라 방향을 더할 수 있다)
- [ ] `SPIN_T`의 `moon` 값. (지운다. 남겨 두면 읽는 곳이 없는 값이 된다)
- [ ] 과학 설명에 "남반구에서는 좌우가 반대로 보인다"를 넣을지. (넣지 않는다)
- [ ] 2단계를 1단계와 함께 낼지. (따로 낸다. 기준 캡처가 바뀌는 작업을 수업과 섞지 않는다)

## 출처

### 확인한 범위

- 게임은 실행하지 않았다. 저장소의 코드를 읽기만 했다. 그래서 "지금 어떻게 보이는가"는 코드에서 읽은 것이고, 화면으로 확인한 것이 아니다.
- 수치는 이 문서의 식으로 만든 별도 구현에서 계산했다. 모형과 수업 계산의 시험 12개, three.js로 다시 만든 지구–달 구조의 시험 3개가 통과했다.
- 시안은 헤드리스 크롬으로 390×844, 320×568, 844×390에서 열어 보았다. 게임의 CSS가 아니라 시안 자체의 CSS다.
- 줄 번호는 기준 커밋의 것이다. 저장소가 바뀌면 달라진다.

### 저장소

[kimyounggaur/the\_moving\_solar\_system](https://github.com/kimyounggaur/the_moving_solar_system)의 `main`, 커밋 `8c50527d81a5cb1f3317c91704cfdf692df3a948`. 읽은 파일은 다음과 같다.

- 일반 비행: `src/app.js`, `src/data.js`, `src/flight-bodies.js`
- 탐사 수업: `ExplorationScreen.tsx`, `InstrumentPanel.tsx`, `MarsSunsetPanel.tsx`, `JournalPanel.tsx`, `activity-routing.ts`와 그 시험, `catalog.ts`, `types.ts`, `missions.ts`, `journal.ts`, `journal-texts.ts`, `flightAdapter.ts`, `rulebook-content.test.ts`
- 검수와 문서: `scripts/panel-ux-browser-qa.mjs`, `docs/lunar-intro-design.ko.md`, `docs/free-flight-acceptance.ko.md`

### 과학 자료

| 자료 | 이 문서에서 쓴 것 |
| --- | --- |
| [NSSDC 달 자료표](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html) | 항성월 27.3217일, 삭망월 29.53일, 궤도 기울기 5.145°, 평균 거리 384,400km, 가장 가까울 때와 멀 때 363,300km와 405,500km, 겉보기 지름 1,896″ |
| [NSSDC 지구 자료표](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html) | 항성년 365.256일 |
| [NASA 달의 위상](https://science.nasa.gov/moon/moon-phases/) | 약 29.5일 주기, 모양별로 뜨고 지는 때, 한 번 공전하는 동안 한 번 자전한다는 설명 |
| [NOAA 달의 하루](https://oceanservice.noaa.gov/education/tutorial_tides/tides05_lunarday.html) | 달이 같은 자리에 다시 오는 데 24시간 50분 |
| [NASA 일식과 월식](https://science.nasa.gov/moon/eclipses/) | 달 궤도가 기울어 있어 매달 식이 일어나지 않는다는 설명 |

자료는 2026년 12월 4일에 열어 보았다. 달과 지구의 평균 반지름(1,737.4km, 6,371km)은 저장소의 `catalog.ts`에 있는 값을 그대로 썼다.

### 관련 문서

- [움직이는 태양계 · 지구·달 보강안](https://claude.ai/artifact/1Lqy9iCoqBbYpoexrUuzs4): 이 설계의 출발점인 후보 A와 뒤에 올 후보 B\~E
- [달의 모양 수업 화면 시안](https://claude.ai/artifact/Hw9VJ4K7adyLqPcaKa69Lc): 이 문서의 화면을 만져 볼 수 있는 독립 쪽
- 수성·금성 보강 상세 설계서 v1.1(마크다운 파일): 기록 계약, 등록 절차, 검수 번호의 규약을 같게 맞춘 문서


## 판 기록

| 판 | 날짜 | 변경·구현 기록 |
| --- | --- | --- |
| v1.0 | 2026-12-05 | 원 설계 (위 본문 그대로) |
| v1.0 구현 기록 | 2026-12-05 | W00~W14 구현·자동 검수 완료, PR #32 main 병합 및 Vercel 자동 운영 배포. 선택 W20 구현 및 브라우저 달 방향·회귀·탐사 검수 완료, 단 기존 인트로 A08 오류(수정 전 기준도 동일 실패)로 F05 미통과. W30 부분 인수, PR #33 미병합. 설계 고정 수치·측정 계약은 변경 없음. 기존 상태 문자열·진입 경로 QA만 보정한 내용과 제한 사항은 [인수 기록](moon-phases-acceptance.ko.md) 참조. |
