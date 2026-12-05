# 움직이는 태양계 · 화성의 계절과 극관 설계서

Dec 5, 2026 · @김영걸

화성의 극관이 계절에 따라 커졌다 줄어드는 까닭과, 화성의 봄이 가을보다 51솔 긴 까닭을 알아보는 탐사 수업이다. 북쪽에서 내려다본 타원 궤도와 "옆에서 본 화성"을 솔(화성의 하루) 하나로 함께 움직인다. 수업 하나와 미션 하나, 뒤에 올 화성 수업들(위성, 먼지 폭풍, 역행)이 함께 쓸 계산 모듈 하나를 만든다. 마지막 단계에서 일반 비행 장면의 화성 자전축을 공간에 고정하고 계절 서리 층을 입힌다.

## 문서 정보

| 항목 | 내용 |
| --- | --- |
| 판과 상태 | v1.0 · 2026년 12월 5일 · 개발 전 설계 |
| 기준 소스 | `main`의 `ebf56afa2199eccd9ab6555152336d2c2db39b34`. 2026년 12월 5일에 원격 저장소와 같은지 다시 확인했다. 줄 번호는 모두 이 커밋 기준이다. |
| 앞선 문서 | [움직이는 태양계 · 화성 보강안](https://claude.ai/artifact/CsCZed5owVyQsiov4bdaHx)의 후보 A |
| 본보기 | 같은 저장소에 들어온 달의 모양 수업. 설계 `docs/moon-phases-design.ko.md`, 인수 기록 `docs/moon-phases-acceptance.ko.md`. 코드 구조, 기록 계약, 검수 방식을 그대로 따른다. |
| 만드는 것 | 탐사 수업 `marsSeasons`, 공통 모형 `src/mars.js`, 미션 `mars-seasons`, 관측 카드의 "다른 수업" 줄, 비행 장면의 축 틀 `src/axis-frame.js`와 계절 서리 층 `src/mars-frost.js` |
| 저장소에 넣을 이름 | `docs/mars-seasons-design.ko.md`. 인수 문서는 `docs/mars-seasons-acceptance.ko.md`, 검수 결과는 `docs/qa/mars-seasons/` |
| 확인한 방법 | 저장소는 읽기만 했고 게임은 실행하지 않았다. 수치는 이 문서의 식으로 만든 별도 구현에서 계산했고, 그 구현의 시험 11개가 통과했다. 극관 모형은 허블과 MGS 사진 설명 넷의 가장자리 위도와 2° 안에서 맞는다. |

결정한 것은 여덟 가지다. 앞의 넷은 보강안이 열어 둔 물음에 대한 답이다.

- **화성의 추천 활동은 "푸른 노을 보기"로 둔다.** 대신 관측 카드에 "다른 수업" 줄을 새로 두어 "화성의 계절 보기"를 넣고, 광학 장비 패널에도 진입 단추를 더한다. 화성에는 위성, 먼지 폭풍, 역행 수업이 뒤따르므로 추천 단추 하나를 바꿔 가는 대신 목록으로 둔다. 노을 수업에 기대는 기존 검수(`scripts/panel-ux-browser-qa.mjs` 140행, `scripts/rulebook-browser-qa.mjs` 441행)도 그대로 통과한다.
- **화면 용어는 풀어 쓴다.** "솔"은 그대로 쓰고 처음 나올 때 "화성의 하루"를 붙인다. Ls는 "공전 각도"로 쓰고 값 줄에만 괄호로 단다. 근일점과 원일점은 "태양에 가장 가까운 곳"과 "가장 먼 곳"으로, 승화는 "녹지 않고 바로 기체가 된다"로 적는다. 계절 이름은 북반구 기준이고 남반구를 함께 적는다.
- **오늘의 화성은 기기의 날짜로 셈한다.** 날짜를 코드에 넣지 않는다. NASA GISS의 Mars24 식으로 오늘의 공전 각도와 다음 계절이 바뀌는 때를 셈하고, 수업은 그 자리에서 시작한다. 2026년 12월 5일에 열면 북반구의 봄 63.6솔째에서 시작하고, 다음 계절은 2027년 4월 17일에 바뀐다고 알려 준다.
- **비행 장면은 화성만 고치고, 마지막 단계로 떼어 둔다.** 축 틀은 해왕성의 방식을 공통 모듈로 옮겨 만들되 해왕성의 코드는 건드리지 않는다. 지구는 지구·달 보강안의 후보 C가 같은 모듈을 쓴다. 토성과 천왕성은 범위 밖이다. 수업은 비행 장면의 시계를 쓰지 않으므로 이 단계를 빼도 수업은 그대로 동작한다.
- **노을 수업은 건드리지 않는다.** 먼지의 양을 넣는 일은 보강안 후보 C에서 정한다.
- **보기 셋이 솔 하나를 함께 쓴다.** "극관", "계절 길이", "지구와 견주기"를 오가도 화성은 같은 자리에 있다.
- **솔은 북반구 춘분에서 센 0\~668.6솔이고 눈금은 0.1솔이다.** 재생은 1초에 20솔이며 다음 장면에서 저절로 멈춘다.
- **극관은 학습용 모형으로 그린다.** 봄 동안 위도 55°에서 남는 극관까지 고르게 줄고, 여름에는 남는 극관만 있고, 가을 동안 자라 겨울 내내 55°다. 이 시간표로 허블이 찍은 북극관(1996\~1997년)과 MGS가 찍은 남극 서리(1999년 7월)의 가장자리를 2° 안에서 맞힌다.

### 보강안에서 바꾼 것

- **미션의 기록 조건을 넓혔다.** 보강안은 한겨울(Ls 270°)과 한여름(Ls 90°)을 기록하게 했다. 이 설계는 북극관의 끝 위도가 10° 이상 다른 두 기록이면 받아들인다. 한여름과 한겨울은 25°, 태양에서 가장 먼 곳과 가장 가까운 곳은 14.4° 다르다.
- **기압 곡선은 넣지 않는다.** 보강안은 착륙선 자료로 정하자고 했다. 수업 질문 둘(극관, 계절의 길이)에 집중하려고 뺐다. 계절 극관이 자랄 때 대기 이산화탄소의 약 30%가 얼어붙는다는 사실만 과학 설명에 둔다.
- **궤도 그림에 30솔마다 점을 찍는다.** 태양에 가까운 쪽에서 점 사이가 넓어져, 봄이 긴 까닭(태양에서 먼 곳을 느리게 지남)을 그림에서 직접 본다.
- **오늘의 화성 카드를 더했다.** 보강안이 말한 "수업 도입으로 지금의 화성"을 날짜를 넣지 않고 구현한다.
- **비행 장면의 자전축 기울기는 25°로 둔다.** 수업의 모형은 NSSDC의 25.19°를 쓴다. `TILTS.mars`(`src/data.js` 271행)를 바꾸면 화성이 나오는 모든 장면이 조금씩 달라지는데, 비행 장면에서 얻는 것이 없다.

## 수업 목표와 완료 기준

학생이 "겨울인 쪽에서 공기의 이산화탄소가 얼어 극관이 커지고, 화성은 태양에서 먼 쪽을 천천히 지나서 봄이 길다"를 자기가 남긴 두 기록으로 말할 수 있으면 이 수업은 목적을 이룬 것이다.

| 목표 | 학생이 하는 일 | 확인 근거 |
| --- | --- | --- |
| 극관이 커졌다 줄어드는 까닭을 안다 | "극관" 보기에서 한 해를 돌리며, 겨울인 쪽의 극관이 커지고 봄에 줄어드는 것을 본다 | 북극관의 끝이 북반구 하지(193.4솔)에 북위 80°(남는 극관), 동지(514.7솔)에 북위 55°. 남극관은 반대로 움직인다 |
| 계절이 생기는 까닭을 안다 | "옆에서 본 화성"에서 해가 수직으로 비추는 위도를 읽는다 | 북반구 하지에 북위 25.2°, 동지에 남위 25.2°, 춘분과 추분에 적도 |
| 계절의 길이가 다른 까닭을 안다 | "계절 길이" 보기의 띠와 궤도 그림의 30솔 점을 견준다 | 북반구 봄 193.3솔, 여름 178.6솔, 가을 142.7솔, 겨울 154.0솔. 태양에서 가장 먼 곳에서 초속 21.97 km, 가장 가까운 곳에서 26.50 km |
| 거리 때문이 아님을 설명한다 | 거리 계기를 보며 북반구가 겨울일 때 화성이 태양에 가장 가깝다는 것을 확인한다 | 북반구 동지에 2억 762만 km, 하지에 2억 4,787만 km. 그런데 북극관은 동지에 가장 크다 |
| 지구와 견준다 | "지구와 견주기" 보기에서 두 띠를 견준다 | 지구는 92.8일, 93.6일, 89.8일, 89.0일. 가장 긴 계절이 가장 짧은 계절의 1.05배이고, 화성은 1.35배 |
| 지금 화성의 계절을 안다 | 오늘의 화성 카드를 읽는다 | 2026년 12월 5일에는 북반구의 봄 63.6솔째, 다음 계절은 2027년 4월 17일 |
| 모형과 실제를 구분한다 | "과학 설명"에서 그림이 줄인 것을 읽는다 | 극관의 끝은 학습용 모형이다. 행성의 크기는 과장했다. 남는 극관은 북쪽이 물 얼음, 남쪽이 이산화탄소 얼음이다 |

완료 기준은 셋으로 나눈다.

- **수업 한 차시.** 북극관의 끝 위도가 10° 이상 다른 두 솔을 기록하고, 미션 `mars-seasons`에서 정답을 저장한다.
- **1단계(수업과 미션).** 관측 카드의 "다른 수업" 줄과 광학 장비 패널의 단추에서 수업으로 들어가고, 돌아가면 들어오기 전 화면과 포커스가 돌아온다. 장면 단추 여섯 개에서 "솔별 값" 표의 값이 그대로 나온다. 일반 비행의 고정 캡처 네 장면은 한 화소도 달라지지 않는다.
- **2단계(비행 장면 고침).** 일반 비행에서 화성의 자전축이 공간에 고정되어, 해가 수직으로 비추는 위도가 장면의 1년(62.5초)에 한 번 오르내린다. 극관 서리가 장면의 계절을 따른다. 고정 캡처는 화성이 보이는 장면만 달라지고, 바뀐 까닭이 표로 남는다.

검사 항목은 검수 시나리오 절에 번호를 붙여 적었다.

### 다루는 것과 다루지 않는 것

| 다룬다 | 다루지 않는다 | 다루지 않는 까닭 |
| --- | --- | --- |
| 계절이 생기는 까닭(기울기), 계절의 길이(타원 궤도) | 자전축 기울기와 근일점의 긴 세월에 걸친 변화 | 한 해 안의 변화만 다룬다 |
| 계절 극관이 자라고 줄어드는 차례(학습용 시간표) | 극관 가장자리의 실제 모양, 해마다의 차이, 극야 속 구름 | 모형이 극관의 끝을 위도 하나로 그린다 |
| 남는 극관의 성분(북쪽 물 얼음, 남쪽 이산화탄소 얼음) | 극관의 층 구조와 얼음의 양 | 정보 패널과 자료 카드의 몫이다 |
| 대기의 이산화탄소 약 30%가 얼어붙는다는 사실 | 기압이 한 해 동안 오르내리는 곡선 | 보강안에서 바꾼 것 참고 |
| 오늘 화성의 계절과 다음 계절이 바뀌는 날 | 화성의 연도(화성력)와 실제 날짜의 솔 번호 | 학생에게 필요한 숫자가 아니다 |
| 지구와 견준 계절의 길이 | 지구의 계절 수업과 지구 자전축 고침 | 지구·달 보강안의 후보 C가 맡는다 |
|  | 먼지 폭풍 철, 두 위성, 역행 | 화성 보강안의 후보 C, B, E가 이 설계의 공통 모형을 이어 쓴다 |

## 학생이 경험하는 한 차시

재생만 하면 화성의 한 해가 33.4초다. 멈춰서 읽고 보기를 바꿔 보는 시간을 더하면 8\~10분짜리 활동이다. 아래는 2026년 12월 5일에 수업을 연 경우다.

1. 화성을 고르고 "여기서 해볼 관측"의 **다른 수업** 줄에서 **화성의 계절 보기**를 누른다. 수업이 "극관" 보기로, 오늘의 화성 자리(북반구의 봄, 63.6솔째)에서 열린다. 맨 위 한 줄에 "오늘 화성은 북반구의 봄이에요. 2027년 4월 17일에 여름이 시작돼요."가 보인다.
2. 궤도 그림을 읽는다. 태양이 타원의 한가운데에서 조금 비켜나 있다. 화성 옆 주황 화살표는 북극이 기운 쪽이고, 화성이 어디에 있어도 늘 그림의 아래를 가리킨다.
3. 아래 "옆에서 본 화성" 창을 읽는다. 햇빛이 왼쪽에서 오고 오른쪽 절반은 밤이다. 북극이 해 쪽으로 조금 기울어 해가 북위 12.7°를 수직으로 비춘다. 북극관은 북위 63.7°까지, 남극관은 남위 74.6°까지 덮여 있다.
4. 장면 단추 **춘분**을 누른다(0솔). 해가 적도를 수직으로 비추고, 북극관은 늦겨울의 크기인 북위 55°까지 덮여 있다.
5. **재생**을 누른다. 화성이 시계 반대 방향으로 돌며 북극관이 줄어들다가 **가장 먼 곳**(151.1솔)에서 저절로 멈춘다. 다시 누르면 **하지**(193.4솔)에서 멈춘다. 북극관은 여름에도 남는 물 얼음 극관(북위 80°)만 남았고, 남극관은 남위 55°까지 자랐다.
6. 하지에서 **이 솔 기록하기**를 누른다. 첫 기록이 생긴다.
7. 재생을 이어 누르며 **추분**(371.9솔), **가장 가까운 곳**(485.4솔), **동지**(514.7솔)로 간다. 궤도 그림의 거리 글자가 2억 762만 km로 줄었는데 북극관은 북위 55°까지 커졌다.
8. 동지에서 **이 솔 기록하기**를 누른다. 기록이 두 건이 되고 미션 단추가 강조된다.
9. **계절 길이** 보기로 바꾼다. 궤도 그림의 네 구간이 계절 색으로 칠해지고, 아래 창이 계절 띠로 바뀐다. 봄 193.3솔, 여름 178.6솔, 가을 142.7솔, 겨울 154.0솔이다. 가을 구간에서 점 사이가 가장 넓고, 값 줄의 공전 빠르기가 초속 26 km를 넘는다.
10. **지구와 견주기** 보기로 바꾼다. 궤도 그림에 같은 축척의 지구 궤도가 점선 원으로 더해지고, 아래 창에 지구의 띠가 화성의 띠 밑에 놓인다. 지구의 네 칸은 거의 같다.
11. **미션 풀기**를 누른다. 관측일지의 미션이 열리고 두 기록 카드가 나란히 놓인다. 보기 셋 가운데 하나를 골라 결론을 저장한다.
12. 돌아가기 단추를 누르면 들어오기 전 화면과 포커스가 돌아온다.

4\~5번과 9\~10번은 순서를 바꿔도 된다. 미션에 꼭 필요한 것은 6번과 8번의 기록 두 건뿐이고, 나머지 걸음은 안내 문구가 권하기만 한다. 걸음을 건너뛰어도 수업은 막히지 않는다. 다른 날 수업을 열면 1\~3번의 시작 자리와 문구만 달라진다.

## 화면과 조작

패널의 짜임은 달의 모양 수업(`MoonPhasesPanel.tsx`)과 같다. 머리줄, 보기 단추, 스크롤되는 본문, 붙박이 조작 띠의 네 층이다. 화면 시안은 다음 단계에서 이 절대로 만든다.

### 배치

머리줄과 아래 조작 띠는 붙박이이고 가운데 본문만 스크롤된다. 솔을 움직이는 동안 궤도 그림이 늘 보인다.

```
390×844 (세로)
┌──────────────────────────────────────┐
│ 화성의 계절과 극관      [과학 설명] [×] │ 48  머리줄
│ [ 극관 ] [ 계절 길이 ] [ 지구와 견주기 ] │ 44  보기 단추
├──────────────────────────────────────┤
│ 오늘 화성은 북반구의 봄이에요.  [오늘로] │ 28  ┐ 오늘의 화성
│ 안내 문구 (두 줄까지)                   │ 40  │
│ ┌──────────────────────────────┐     │     │
│ │       궤도 그림 300×300       │     │ 300 │ 본문
│ └──────────────────────────────┘     │     │ (스크롤)
│ ┌────────┐ 계절        북반구 봄       │     │
│ │ 보조 창 │ 해가 수직인 곳  북위 12.7°  │ 150 │
│ │150×150 │ 북극관 끝      북위 63.7°   │     │
│ └────────┘ 남극관 끝      남위 74.6°   │     │
│ 63.6솔째 · 북반구 봄 · 북극관 북위 63.7°까지│ 28  ┘
├──────────────────────────────────────┤
│ 63.6솔째 ━━●━━━━━━━━━━━━━━━  [ 재생 ]  │ 44  ┐
│ [춘분][가장 먼 곳][하지][추분][가장…] ▸  │ 44  │ 조작 띠
│ [이 솔 기록하기][미션 풀기][일지][돌아가기]│ 44  ┘ (붙박이)
└──────────────────────────────────────┘
```

간격 8px 아홉 줄을 더하면 842px다. "계절 길이"와 "지구와 견주기" 보기는 보조 창이 가로로 긴 띠가 되고 값 네 줄이 그 아래로 내려가서 본문이 60\~90px쯤 스크롤된다.

### 들어가는 길

| 어디서 | 누르는 것 | 고칠 곳 |
| --- | --- | --- |
| 탐사 화면, 화성 관측 카드 | 추천 단추 아래 새 "다른 수업" 줄의 **화성의 계절 보기**(`lesson-mars-seasons`) | `activity-routing.ts`에 `otherLessons()`를 더하고, `ExplorationScreen.tsx` 1042행 다음에 줄을 그린다 |
| 탐사 화면, 장비 패널 | 화성과 광학 카메라일 때 보이는 **화성의 계절 보기**(`mars-seasons-enter`) | `InstrumentPanel.tsx` 505행(노을 단추) 다음 줄 |
| 관측일지, 미션 `mars-seasons` | 근거가 모자랄 때 보이는 **화성의 계절 기록하기** | `JournalPanel.tsx` 84행 옆, `ExplorationScreen.tsx` 778행 옆 |
| 일반 비행, 화성 정보 패널 | 바꾸지 않는다. 추천 단추는 계속 노을 수업을 연다 | 없음 |

수업은 언제나 "극관" 보기, 오늘의 화성 솔, 멈춤으로 열린다. 오늘의 솔은 수업을 연 순간의 기기 날짜로 한 번만 셈하고, 수업이 열려 있는 동안 바꾸지 않는다.

### 화면 요소

| 요소 | `data-testid` | 동작 |
| --- | --- | --- |
| 패널 | `mars-seasons-panel` | `role="dialog"`, `aria-modal="true"`, `aria-label="화성의 계절과 극관"` |
| 과학 설명 | `mars-seasons-explain` | 설명 세 문단을 본문 맨 위에 펼치고 접는다. `aria-expanded` |
| 돌아가기, × | `mars-seasons-exit`, `mars-seasons-close` | 수업을 닫는다. Esc와 같다 |
| 보기 단추 셋 | `mars-seasons-view-caps`, `-view-length`, `-view-earth` | `aria-pressed`. 솔과 재생은 그대로 둔다 |
| 오늘의 화성 | `mars-seasons-today` | 오늘의 계절과 다음 계절이 바뀌는 날 한 줄 |
| 오늘로 | `mars-seasons-today-go` | 오늘의 솔로 옮기고 재생을 멈춘다. 지금이 오늘의 솔이면 `aria-pressed="true"` |
| 궤도 그림 | `mars-seasons-orbit` | `role="img"`. `aria-label`은 낭독용 상태 문장 |
| 보조 창 | `mars-seasons-aux` | 보기에 따라 달라진다. 아래 표 |
| 솔 손잡이 | `mars-seasons-sol` | `type="range"`, 0\~668.6, 눈금 0.1. `aria-valuetext`는 상태 한 줄 |
| 재생 | `mars-seasons-play` | 다음 장면 솔까지 가서 멈춘다. `aria-pressed` |
| 다음 장면 | `mars-seasons-next` | 동작 줄이기 설정에서 재생 단추 대신 놓인다 |
| 장면 단추 여섯 | `mars-seasons-step-spring-equinox`, `-aphelion`, `-summer-solstice`, `-autumn-equinox`, `-perihelion`, `-winter-solstice` | 그 솔로 옮기고 재생을 멈춘다. 지금 장면이면 `aria-pressed="true"` |
| 상태 한 줄 | `mars-seasons-status` | `role="status"`. 재생 중에는 낭독하지 않는다 |
| 이 솔 기록하기 | `mars-seasons-record` | 지금 솔을 기록한다 |
| 저장 알림 | `mars-seasons-save-status` | 저장 결과와 다음에 할 일 |
| 미션 풀기 | `mars-seasons-mission` | 조건을 채웠으면 일지의 미션을 연다 |
| 관측일지 열기 | `mars-seasons-open-journal` | 일지를 연다 |

검수 스크립트가 읽도록 패널에 `data-view`, `data-sol`, `data-ls`, `data-season`, `data-north`, `data-south`, `data-subsolar`, `data-distance`, `data-today`, `data-playing`, `data-records`를 붙인다. 숫자는 `data-sol`이 소수 한 자리, 나머지는 소수 네 자리 문자열이다.

### 보기 셋

|  | 극관 | 계절 길이 | 지구와 견주기 |
| --- | --- | --- | --- |
| 답하는 물음 | 왜 극관이 커졌다 줄어드나 | 왜 봄이 가을보다 긴가 | 지구와 무엇이 다른가 |
| 궤도 그림에 더해지는 것 | 계절 이름 넷(춘분·하지·추분·동지 자리) | 계절 구간 색칠, 30솔 점, 가장 가까운 곳과 가장 먼 곳 표시 | 같은 축척의 지구 궤도(점선 원) |
| 보조 창 | 옆에서 본 화성 | 계절 띠 | 화성 띠와 지구 띠 |
| 값 네 줄 | 계절, 해가 수직으로 비추는 곳, 북극관 끝, 남극관 끝 | 계절, 이 계절에서 지난 솔, 태양까지 거리, 공전 빠르기 | 화성의 가장 긴 계절, 화성의 가장 짧은 계절, 지구의 가장 긴 계절, 지구의 가장 짧은 계절 |
| 상태 한 줄 | 63.6솔째 · 북반구 봄 · 북극관 북위 63.7°까지 | 63.6솔째 · 북반구 봄 63.6/193.3솔 · 초속 22.5 km | 63.6솔째 · 북반구 봄 · 화성 193.3솔, 지구 92.8일 |

세 보기 모두 궤도 그림에 화성, 북극이 기운 쪽을 가리키는 화살표, 태양에서 화성까지의 선과 거리 글자를 그린다. 그래서 "극관" 보기에서도 거리를 읽으며 극관을 견줄 수 있다.

### 조작과 재생

- 수업의 상태는 솔(`sol`), 보기(`view`), 재생 중(`playing`) 셋이다. 화면의 모든 값과 그림은 솔 하나에서 계산한다. 오늘의 솔(`todaySol`)은 수업을 열 때 정하는 상수다.
- 재생은 1초에 20솔이다. 한 프레임에 0.1초까지만 나아가고, 지금 솔보다 뒤에 있는 첫 장면 솔에서 멈춘다. 멈춘 솔은 장면 솔과 정확히 같다.
- 장면 솔은 그 일이 일어나는 솔을 0.1솔 눈금으로 올림한 값이다. 0, 151.1, 193.4, 371.9, 485.4, 514.7. 올림이므로 "하지"를 누르면 계절 이름이 이미 "북반구 여름"이다.
- 재생 중에 재생 단추를 누르면 그 자리에서 멈추고 솔을 0.1솔 눈금에 맞춘다. 손잡이, 장면 단추, 오늘로, 기록, 미션을 눌러도 멈춘다. 보기 단추는 재생을 멈추지 않는다.
- 동지(514.7솔)에서 재생하면 668.6솔에서 멈추고, 단추 글자가 "처음부터"로 바뀐다. 누르면 0솔로 가서 151.1솔까지 재생한다. 668.6솔은 다음 해의 춘분이고 0솔과 값이 같다.
- 탭이 숨겨지거나 일지가 열리면 재생을 멈춘다.
- 같은 솔을 두 번 기록하려 하면 저장하지 않고 "이미 기록한 솔이에요. 다른 솔을 골라 보세요."를 보인다.
- 미션 단추는 조건을 채우기 전에는 "미션 풀기 (기록 1/2)"처럼 적히고, 눌러도 일지를 열지 않고 모자란 것을 알림 문구로 알린다. 조건은 북극관의 끝 위도가 10° 이상 다른 두 기록이다. 채우면 단추가 강조되고 일지의 미션을 연다.
- 저장하는 동안에는 기록, 미션, 돌아가기 단추가 눌리지 않는다.

### 나오는 길

- 돌아가기, ×, Esc는 모두 `endMarsSeasons()`를 부른다. 비행이 다시 움직이고 포커스가 돌아간다. 관측 카드의 "다른 수업" 줄로 들어왔으면 그 단추로, 장비 패널에서 들어왔으면 누른 단추로 돌아간다.
- 돌아가기 단추의 글자는 `returnLabel`이다(`ExplorationScreen.tsx` 145행). 관측 카드로 들어왔으면 "화성 관측 카드로 돌아가기", 아니면 "탐사 장비로 돌아가기"다.
- 수업을 닫으면 솔과 보기는 버린다. 기록은 일지에 남는다.
- 전역 시계, 배속, 고른 천체는 수업을 드나들어도 달라지지 않는다.

### 화면 크기별 배치

| 화면 | 배치 | 궤도 그림 | 보조 창 |
| --- | --- | --- | --- |
| 390×844 (세로) | 위 그림대로 한 줄씩 | 300×300 | 150×150, 띠는 가로 전체 |
| 320×568 (세로) | 같은 순서, 간격 6. 조작 띠의 셋째 줄(기록·미션·일지·돌아가기)은 본문 끝으로 내려간다 | 240×240 | 120×120 |
| 844×390 (가로) | 왼쪽에 궤도 그림, 오른쪽 위에 보조 창과 값, 그 아래에 조작 띠 | 250×250 | 120×120 |
| 1440×900 | 가운데 정렬, 폭 960까지. 왼쪽에 궤도 그림, 오른쪽에 나머지 | 420×420 | 220×220 |

- 장면 단추 줄은 가로로 밀어 본다. 여섯 개가 한 줄에 다 들어가지 않아도 줄을 바꾸지 않는다.
- 320×568에서도 궤도 그림과 솔 손잡이는 스크롤 없이 함께 보여야 한다.
- 안전 영역(`env(safe-area-inset-*)`)만큼 안쪽 여백을 준다. 달의 모양 패널의 CSS와 같은 방식이다.

### 접근성과 동작 줄이기

- 패널은 대화상자 역할을 하고 포커스를 가둔다. 구조는 `MoonPhasesPanel.tsx`(196\~213행의 뿌리, Esc, Tab 처리)를 따른다.
- 모든 조작은 키보드로 한다. 손잡이는 좌우 화살표로 1솔, Page Up과 Page Down으로 30솔씩 움직인다. Home과 End는 0솔과 668.6솔이다.
- 낭독 문장은 재생이 멈출 때, 장면 단추·오늘로·보기 단추를 눌렀을 때만 낸다.
- 색만으로 뜻을 전하지 않는다. 계절 띠의 네 칸에는 이름과 솔 수를 글자로 적고, 극관의 계절 서리와 남는 극관은 범례에 글자로 적는다.
- 글자와 배경의 명암비는 4.5:1 이상이다.
- 동작 줄이기 설정(`reducedMotion`)에서는 재생 단추 자리에 **다음 장면**이 놓인다. 누르면 다음 장면 솔로 바로 옮긴다. 668.6솔 다음은 0솔이다.

## 화성 모형: 식, 상수, 시계

`src/mars.js`는 계산만 하는 모듈이다. 화면, 저장, 시계를 건드리지 않는다. `src/earth-moon.js`처럼 타입 선언(`src/mars.d.ts`)을 붙여서 탐사 수업의 TypeScript와 Node 시험(`tests/mars.test.js`)이 함께 쓴다. 비행 장면의 계절 서리 층도 이 파일의 `capEdgeDeg()`와 `lsFromGeometry()`를 쓴다. 보강안의 후보 B, C, E는 이 파일에 함수를 더해 쓴다.

### 가정

- 화성의 궤도는 이심률 0.0935의 타원이다. 궤도면의 기울기(1.85°)와 다른 행성이 당기는 효과는 넣지 않는다.
- 한 해는 해를 기준으로 센 668.6솔이다. 솔은 북반구 춘분에서 센다.
- 자전축은 한 해 동안 같은 방향을 가리키고, 궤도면의 수직에서 25.19° 기울어 있다.
- 햇빛은 평행하다. 태양까지의 거리는 공전 각도에서 계산한다.
- 극관의 끝은 반구마다 위도 하나다. 아래 극관 시간표를 따른다.
- 실제 날짜를 쓰는 것은 오늘의 화성뿐이다. Mars24 식으로 셈한 공전 각도를 이 모형의 솔로 바꿔 수업의 시작 자리로 쓴다.

### 상수

| 이름 | 값 | 뜻 | 근거 |
| --- | --- | --- | --- |
| `MARS_MODEL_VERSION` | `'mars-v1'` | 기록에 담는 모형 판 | 식이나 상수를 바꾸면 올린다 |
| `MARS_YEAR_SOLS` | 668.6 | 한 해의 솔 수 | [LMD 계절 표](https://www-mars.lmd.jussieu.fr/mars/time/solar_longitude.html) |
| `SOL_SECONDS` | 88,775.245 | 1솔의 초 | LMD 계절 표 |
| `MARS_SIDEREAL_YEAR_DAYS` | 686.98 | 별을 기준으로 한 공전 주기(지구의 날) | [NSSDC 화성 자료표](https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html) |
| `MARS_ECCENTRICITY` | 0.0935 | 궤도 이심률 | NSSDC 화성 자료표 |
| `MARS_SEMI_MAJOR_KM` | 227,956,000 | 궤도 긴반지름 | NSSDC 화성 자료표 |
| `MARS_OBLIQUITY_DEG` | 25.19 | 자전축 기울기 | NSSDC 화성 자료표 |
| `MARS_IRRADIANCE_W_M2` | 586.2 | 긴반지름 거리에서의 햇빛(W/m²) | NSSDC 화성 자료표 |
| `LS_PERIHELION_DEG`, `LS_APHELION_DEG` | 251, 71 | 태양에 가장 가까운 곳과 가장 먼 곳의 공전 각도 | LMD 계절 표 |
| `EARTH_ECCENTRICITY` | 0.0167 | 지구 궤도 이심률 | NSSDC 화성 자료표의 지구 비교 칸 |
| `EARTH_YEAR_DAYS` | 365.242 | 지구의 회귀년 | NSSDC 화성 자료표의 지구 비교 칸 |
| `EARTH_LS_PERIHELION_DEG` | 282.94 | 지구가 근일점에 있을 때 지구에서 본 태양의 황경 | [JPL 근사 궤도 요소](https://ssd.jpl.nasa.gov/planets/approx_pos.html)의 근일점 경도 102.94°에 180°를 더했다 |
| `CAP_WINTER_EDGE_DEG` | 55 | 늦겨울 계절 극관의 끝 위도 | [NASA 계절 극관 사진 설명](https://science.nasa.gov/resource/seasonal-processes-omega-sublimation) |
| `CAP_RESIDUAL_EDGE_DEG` | 북 80, 남 85 | 여름에 남는 극관의 끝 위도 | 저장소의 표면 그림 `mars.webp`에서 쟀다. 북쪽은 흰 부분이 둘레의 절반 넘게 덮는 곳이 북위 81°까지, 남쪽은 남위 85° 안쪽의 작은 얼룩이다 |
| `TT_MINUS_UTC_SECONDS` | 69.184 | 지구 시각의 보정 | [Mars24 알고리즘](https://www.giss.nasa.gov/tools/mars24/help/algorithm.html) A-4의 2017년 이후 값 |
| `MARS_SEASON_SOLS` | 193.312, 178.586, 142.709, 153.994 | 북반구 봄, 여름, 가을, 겨울의 길이 | 계산 |
| `SEASON_START_SOLS` | 0, 193.312, 371.898, 514.606 | 네 계절이 시작하는 솔 | 계산 |
| `EARTH_SEASON_DAYS` | 92.757, 93.648, 89.843, 88.994 | 지구의 네 계절(북반구 기준)의 날수 | 계산 |

### 좌표와 부호

- **공전 각도 Ls.** 태양에서 볼 때 화성이 북반구 춘분 자리에서 공전 방향으로 간 각이다. 0° 북반구 춘분, 90° 하지, 180° 추분, 270° 동지. 태양에 가장 가까운 곳은 251°, 가장 먼 곳은 71°다.
- **솔.** 북반구 춘분에서 센 솔이고 0 이상 668.6 이하다. 668.6솔은 다음 해 춘분이고 값은 0솔과 같다.
- **계절 번호.** ⌊(Ls mod 360) ÷ 90⌋. 0 북반구 봄(남반구 가을), 1 북반구 여름, 2 북반구 가을, 3 북반구 겨울.
- **위도.** 해가 수직으로 비추는 위도는 북위가 +, 남위가 −다. 극관의 끝은 그 반구 위도의 크기(언제나 +)로 적는다.
- **궤도 그림.** 북쪽에서 내려다본다. 태양에서 볼 때 Ls 0°가 오른쪽, 90°가 위다. 화성은 시계 반대 방향으로 돈다. SVG라서 y는 아래가 +다.
- **옆에서 본 화성.** 햇빛이 왼쪽에서 온다. 자전축은 세로에서 δ(해가 수직으로 비추는 위도)만큼 기운다. δ > 0이면 북극이 해 쪽(왼쪽)으로 기운다.

### 함수

| 함수 | 식 | 돌려주는 것 |
| --- | --- | --- |
| `eccentricAnomaly(M, e)` | E − e sin E = M을 뉴턴법으로 푼다. 30번 안에 1e−14까지 | 이심 근점 이각 E(라디안) |
| `lsAtFraction(f, e, ϖ)` | M = M₀ + 2πf. M₀는 Ls 0°의 평균 근점 이각. E에서 참 근점 이각 ν를 구해 ϖ를 더한다 | Ls(°) |
| `fractionAtLs(Ls, e, ϖ)` | 위의 거꾸로 | 0 이상 1 미만 |
| `marsLs(sol)`, `solAtLs(Ls)` | 위 둘에 668.6을 나누고 곱한다 | Ls, 솔 |
| `seasonIndex(Ls)` | ⌊(Ls mod 360) ÷ 90⌋ | 0\~3 |
| `seasonLengths(e, ϖ, 길이)` | 네 계절이 시작하는 f의 차에 한 해의 길이를 곱한다 | 네 계절의 길이 |
| `sunDistanceKm(Ls)` | a(1 − e²) ÷ (1 + e cos(Ls − 251°)) | 태양까지 km |
| `sunlightRatio(Ls)` | (a ÷ r)² | 긴반지름 거리를 1로 둔 햇빛 |
| `orbitSpeedKmS(Ls)` | √(GM(2/r − 1/a)), GM = 4π²a³ ÷ P², P = 686.98일 | 공전 빠르기 km/s |
| `subsolarLatitudeDeg(Ls)` | asin(sin 25.19° × sin Ls) | 해가 수직으로 비추는 위도 δ |
| `polarNightEdgeDeg(Ls)` | 90° − \|δ\| | 겨울 반구에서 하루 종일 해가 뜨지 않는 곳이 시작하는 위도 |
| `capEdgeDeg(Ls, 반구)` | 아래 극관 시간표 | 극관 끝의 위도 크기 |
| `marsSeasonSample(sol)` | 위를 모두 | 솔 하나의 표본 |
| `marsLsAtTime(millis)` | Mars24 B-1\~B-5 | 실제 날짜의 Ls |
| `nextSeasonChange(millis)` | 하루씩 나아가다 계절 번호가 바뀌면 그 하루를 40번 반으로 나눈다 | 다음 계절이 시작하는 시각과 계절 번호 |
| `marsToday(millis)` | `marsLsAtTime`, `solAtLs`, `nextSeasonChange` | 오늘의 Ls, 계절, 모형의 솔, 다음 바뀜 |
| `lsFromGeometry(axis, p, n)` | s₀ = axis × n, m₀ = −s₀, m₉₀ = n × m₀, Ls = atan2(p·m₉₀, p·m₀) | 북극 방향, 태양에서 본 화성의 방향, 공전 각운동량 방향으로 셈한 Ls |

### 극관 시간표

Ls′는 북쪽이면 Ls, 남쪽이면 Ls + 180°다. 그 반구의 계절로 시간표를 읽는다.

| 그 반구의 계절 | Ls′ | 끝 위도 | 근거 |
| --- | --- | --- | --- |
| 봄 | 0°\~90° | 55°에서 남는 극관까지 고르게 준다 | [허블 북극관 사진 설명](https://science.nasa.gov/photojournal/seasonal-changes-in-mars-north-polar-ice-cap/). 이른 봄에 북위 60°, 봄 한가운데에 북위 70° 아래의 서리가 사라졌고, 이른 여름에는 물 얼음 남는 극관만 남았다 |
| 여름 | 90°\~180° | 남는 극관(북 80°, 남 85°) | [NASA 에임스 이산화탄소 순환](https://www.nasa.gov/mcmc-carbon-dioxide-cycle/). 북쪽은 여름에 이산화탄소 얼음이 다 사라지고 물 얼음 극관이 드러나며, 남쪽은 이산화탄소로 덮인 작은 극관이 여름을 넘긴다 |
| 가을 | 180°\~270° | 남는 극관에서 55°까지 고르게 자란다 | 모형 가정. 극야가 넓어지며 이산화탄소 서리가 쌓인다 |
| 겨울 | 270°\~360° | 55° | NASA 계절 극관 사진 설명(늦겨울에 55°). [MGS 사진 설명](https://science.nasa.gov/photojournal/winter-frosts-of-the-retreating-south-polar-cap/)은 남반구 봄 직전에 남위 57°부터 극까지 서리가 덮였다고 적는다 |

관측 사진의 날짜를 Mars24 식으로 공전 각도로 바꿔 모형과 견주었다. 넷 모두 2° 안에서 맞는다.

| 사진 | 날짜 | Ls | 사진 설명의 극관 끝 | 모형 |
| --- | --- | --- | --- | --- |
| 허블, 북극 | 1996년 10월 8\~15일 | 22.0° | 북위 60°, 겨울 최대에 가까움 | 북위 61.1° |
| 허블, 북극 | 1996년 12월 30일\~1997년 1월 4일 | 59.0° | 북위 70° 아래는 사라짐 | 북위 71.4° |
| 허블, 북극 | 1997년 3월 30일 | 97.4° | 물 얼음 남는 극관만 | 북위 80°(남는 극관) |
| MGS, 남극 | 1999년 7월(15일로 셈) | 170.6° | 남위 57°부터 극까지 | 남위 55° |

### 솔별 값

장면 단추 여섯과 오늘(2026년 12월 5일 0시, 한국 시각)의 값이다. 검수는 이 표의 글자를 화면에서 그대로 찾는다.

| 장면 | 솔 | Ls | 계절 | 해가 수직인 곳 | 북극관 끝 | 남극관 끝 | 태양까지 | 빠르기(km/s) | 햇빛 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 춘분 | 0 | 0.0° | 북반구 봄 | 적도 | 북위 55.0° | 남위 85.0° | 2억 3,306만 km | 23.6 | 0.96 |
| 가장 먼 곳 | 151.1 | 71.0° | 북반구 봄 | 북위 23.7° | 북위 74.7° | 남위 61.3° | 2억 4,927만 km | 22.0 | 0.84 |
| 하지 | 193.4 | 90.0° | 북반구 여름 | 북위 25.2° | 북위 80.0° | 남위 55.0° | 2억 4,787만 km | 22.1 | 0.85 |
| 추분 | 371.9 | 180.0° | 북반구 가을 | 적도 | 북위 80.0° | 남위 55.0° | 2억 1,929만 km | 25.1 | 1.08 |
| 가장 가까운 곳 | 485.4 | 251.0° | 북반구 가을 | 남위 23.7° | 북위 60.3° | 남위 78.7° | 2억 664만 km | 26.5 | 1.22 |
| 동지 | 514.7 | 270.1° | 북반구 겨울 | 남위 25.2° | 북위 55.0° | 남위 85.0° | 2억 762만 km | 26.4 | 1.21 |
| 오늘 | 63.6 | 31.1° | 북반구 봄 | 북위 12.7° | 북위 63.7° | 남위 74.6° | 2억 4,344만 km | 22.5 | 0.88 |

- 해가 수직으로 비추는 위도의 크기가 0.05° 미만이면 "적도"라고 적는다. 위도는 소수 한 자리, 거리는 만 km 단위, 빠르기는 소수 한 자리, 햇빛은 소수 두 자리로 반올림한다.
- 계절의 길이는 LMD 표의 열두 구간(30°씩)과 0.09솔 안에서 같다. NASA 화성 자료의 네 계절(194, 178, 142, 154솔)과도 맞는다.
- 가장 긴 계절은 가장 짧은 계절의 1.355배다. 같은 식에 지구의 값을 넣으면 1.052배다.
- 태양에 가장 가까운 곳의 햇빛은 가장 먼 곳의 1.455배다. 지구는 1.069배다. 거리는 a(1 − e)가 2억 664만 km, a(1 + e)가 2억 4,927만 km로 NSSDC의 근일점·원일점 값과 0.01% 안에서 같다.
- 공전 빠르기는 가장 가까운 곳에서 초속 26.50 km, 가장 먼 곳에서 21.97 km로 NSSDC 값과 같다.
- 햇빛의 "1"은 긴반지름 거리에서의 값이다. 한 해 평균은 1.0044다.

### 오늘의 화성

- `marsLsAtTime(millis)`는 Mars24 알고리즘의 B-1\~B-5다. 평균 근점 이각 M = 19.3871° + 0.52402073° × Δt, 가상의 평균 태양 각 α = 270.3871° + 0.524038496° × Δt, 일곱 항의 섭동, 중심차를 더해 Ls = α + (ν − M)이다. Δt는 지구 시각(TT)으로 2000년 1월 1일 12시부터 센 날수다.
- Mars24의 계산 예(2000년 1월 6일 0시 UTC)는 Ls 277.18758°다. 이 구현은 277.18763°를 낸다. 지구 시각 보정을 그 해의 64.184초 대신 69.184초로 둔 차이(0.00005°)다.
- ALPO의 2026\~2027년 표와 견주면 0.4° 안에서 같다. 2027년 2월 19일 15시 45분(UTC) 65.38°(ALPO 65.4°), 3월 2일 69.89°(70°), 4월 17일 90.04°(90°), 6월 29일 123.18°(123.2°).
- 2026년 12월 5일 0시(한국 시각)는 Ls 31.12°, 북반구의 봄, 모형의 63.6솔이다. 다음 계절의 시작은 북반구 여름 2027년 4월 17일 7시 2분, 가을 2027년 10월 17일 21시 11분, 겨울 2028년 3월 12일 13시 3분, 봄 2028년 8월 17일 16시 9분이다(모두 한국 시각).
- 오늘의 솔은 `solAtLs(Ls)`를 0.1솔 눈금으로 반올림한다. 날짜 글자는 기기의 시간대로 `Intl.DateTimeFormat('ko-KR', {year:'numeric', month:'long', day:'numeric'})`을 쓴다. 검수는 시간대를 `Asia/Seoul`로 둔다.
- 기기 날짜가 1900년 앞이거나 2100년 뒤면 오늘의 화성 줄을 감추고 0솔에서 시작한다. 알고리즘이 적어 둔 범위 밖이기 때문이다.

### 시계

- 수업의 시계는 `sol` 하나다. 일반 비행의 `simOrbit`, `simSpin`과 이어져 있지 않다.
- 재생은 수업 파일의 순수 함수 `advanceMarsSol(sol, dtSeconds, stopSol)`이 한 걸음씩 계산한다. 30, 60, 120Hz 어느 화면에서도 같은 솔에 멈춘다.
- 오늘의 솔은 패널이 받는 `now`(밀리초, 기본값 `Date.now()`)로 수업을 열 때 한 번 셈한다. 시험과 검수는 이 값을 고정한다.
- 난수를 쓰지 않는다. 같은 솔이면 언제나 같은 화면이다.

### 모형과 실제의 차이

| 모형 | 실제 | 화면에서 알리는 곳 |
| --- | --- | --- |
| 궤도가 한 평면의 타원이고 다른 행성이 당기지 않는다 | 계절이 시작하는 시각이 해마다 조금씩 다르다 | 알리지 않는다. 오늘의 화성은 Mars24 식으로 셈한다 |
| 극관 끝이 반구마다 위도 하나다 | 가장자리가 들쭉날쭉하고 해마다 다르다. 남쪽의 남는 극관은 극에서 비켜나 있다 | 과학 설명의 "이 그림이 줄인 것" |
| 가을에 고르게 자라 겨울 내내 55°다 | 겨울 극관은 극야 속에 있어 우주선이 표면 온도로 가장자리를 잰다 | 과학 설명 |
| 궤도 그림의 행성은 크게 그렸다 | 궤도 긴반지름은 화성 지름의 3만 3천 배쯤이다 | 궤도 그림 아래 글자 |
| 한 해를 668.6솔로 센다 | NASA 화성 자료는 669.6솔로 적는다. 별을 기준으로 센 자전 횟수(686.98일 ÷ 24.6229시간)와 같다 | 알리지 않는다. 해를 기준으로 센 값이 계절에 맞다 |

### 기준 구현

아래 코드는 이 문서의 수치를 계산한 구현이다. 검수 시나리오 절의 시험 11개가 이 코드로 통과했다.

```js
/** 화성의 계절 모형. 설계: docs/mars-seasons-design.ko.md */
export const MARS_MODEL_VERSION = 'mars-v1';
export const MARS_YEAR_SOLS = 668.6;
export const SOL_SECONDS = 88775.245;
export const MARS_SIDEREAL_YEAR_DAYS = 686.98;
export const MARS_ECCENTRICITY = 0.0935;
export const MARS_SEMI_MAJOR_KM = 227.956e6;
export const MARS_OBLIQUITY_DEG = 25.19;
export const MARS_IRRADIANCE_W_M2 = 586.2;
export const LS_PERIHELION_DEG = 251;
export const LS_APHELION_DEG = 71;
export const EARTH_ECCENTRICITY = 0.0167;
export const EARTH_LS_PERIHELION_DEG = 282.94;
export const EARTH_YEAR_DAYS = 365.242;
export const CAP_WINTER_EDGE_DEG = 55;
export const CAP_RESIDUAL_EDGE_DEG = Object.freeze({ north: 80, south: 85 });
export const SEASON_IDS = Object.freeze(['north-spring', 'north-summer', 'north-autumn', 'north-winter']);
export const TT_MINUS_UTC_SECONDS = 69.184;

const RAD = Math.PI / 180;
const TAU = 2 * Math.PI;
const DAY_MS = 86400000;
const wrap = (value, size) => ((value % size) + size) % size;

export function eccentricAnomaly(meanAnomaly, e) {
  let E = meanAnomaly + e * Math.sin(meanAnomaly);
  for (let i = 0; i < 30; i++) {
    const step = (E - e * Math.sin(E) - meanAnomaly) / (1 - e * Math.cos(E));
    E -= step;
    if (Math.abs(step) < 1e-14) break;
  }
  return E;
}
const trueFromMean = (M, e) => {
  const E = eccentricAnomaly(M, e);
  return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
};
const meanFromTrue = (nu, e) => {
  const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
  return E - e * Math.sin(E);
};

/** 북반구 춘분에서 한 해의 몇 분의 몇이 지났는지(0~1)를 받아 공전 각도 Ls(°)를 돌려준다. */
export function lsAtFraction(fraction, e = MARS_ECCENTRICITY, lsPerihelion = LS_PERIHELION_DEG) {
  const m0 = meanFromTrue(-lsPerihelion * RAD, e);
  return wrap(trueFromMean(m0 + TAU * fraction, e) / RAD + lsPerihelion, 360);
}
export function fractionAtLs(ls, e = MARS_ECCENTRICITY, lsPerihelion = LS_PERIHELION_DEG) {
  const m0 = meanFromTrue(-lsPerihelion * RAD, e);
  return wrap((meanFromTrue((ls - lsPerihelion) * RAD, e) - m0) / TAU, 1);
}
export const marsLs = sol => lsAtFraction(wrap(sol, MARS_YEAR_SOLS) / MARS_YEAR_SOLS);
export const solAtLs = ls => fractionAtLs(ls) * MARS_YEAR_SOLS;
export const seasonIndex = ls => Math.floor(wrap(ls, 360) / 90) % 4;

export function seasonLengths(e, lsPerihelion, yearLength) {
  const starts = [0, 90, 180, 270].map(ls => fractionAtLs(ls, e, lsPerihelion));
  return starts.map((start, i) => wrap(starts[(i + 1) % 4] - start, 1) * yearLength);
}
export const MARS_SEASON_SOLS = Object.freeze(seasonLengths(MARS_ECCENTRICITY, LS_PERIHELION_DEG, MARS_YEAR_SOLS));
export const EARTH_SEASON_DAYS = Object.freeze(seasonLengths(EARTH_ECCENTRICITY, EARTH_LS_PERIHELION_DEG, EARTH_YEAR_DAYS));
export const SEASON_START_SOLS = Object.freeze([0, 90, 180, 270].map(solAtLs));

export const sunDistanceKm = ls =>
  MARS_SEMI_MAJOR_KM * (1 - MARS_ECCENTRICITY ** 2) / (1 + MARS_ECCENTRICITY * Math.cos((ls - LS_PERIHELION_DEG) * RAD));
export const sunlightRatio = ls => (MARS_SEMI_MAJOR_KM / sunDistanceKm(ls)) ** 2;
const GM_SUN = 4 * Math.PI ** 2 * MARS_SEMI_MAJOR_KM ** 3 / (MARS_SIDEREAL_YEAR_DAYS * 86400) ** 2;
export const orbitSpeedKmS = ls => Math.sqrt(GM_SUN * (2 / sunDistanceKm(ls) - 1 / MARS_SEMI_MAJOR_KM));
export const subsolarLatitudeDeg = ls => Math.asin(Math.sin(MARS_OBLIQUITY_DEG * RAD) * Math.sin(ls * RAD)) / RAD;
export const polarNightEdgeDeg = ls => 90 - Math.abs(subsolarLatitudeDeg(ls));

/** 학습용 극관 모형: 봄에 줄고, 여름에는 남는 극관만, 가을에 자라고, 겨울에 가장 크다. */
export function capEdgeDeg(ls, hemisphere) {
  const local = wrap(hemisphere === 'south' ? ls + 180 : ls, 360);
  const winter = CAP_WINTER_EDGE_DEG, residual = CAP_RESIDUAL_EDGE_DEG[hemisphere === 'south' ? 'south' : 'north'];
  if (local < 90) return winter + (residual - winter) * local / 90;
  if (local < 180) return residual;
  if (local < 270) return residual - (residual - winter) * (local - 180) / 90;
  return winter;
}

export function marsSeasonSample(sol) {
  const ls = marsLs(sol), season = seasonIndex(ls);
  return {
    sol, ls, season, seasonId: SEASON_IDS[season],
    seasonStartSol: SEASON_START_SOLS[season], seasonLengthSols: MARS_SEASON_SOLS[season],
    seasonElapsedSols: Math.max(0, wrap(sol, MARS_YEAR_SOLS) - SEASON_START_SOLS[season]),
    sunDistanceKm: sunDistanceKm(ls), sunlightRatio: sunlightRatio(ls), orbitSpeedKmS: orbitSpeedKmS(ls),
    subsolarLatDeg: subsolarLatitudeDeg(ls), polarNightEdgeDeg: polarNightEdgeDeg(ls),
    northCapEdgeDeg: capEdgeDeg(ls, 'north'), southCapEdgeDeg: capEdgeDeg(ls, 'south'),
  };
}

/** NASA GISS Mars24 알고리즘(B-1~B-5)으로 실제 날짜의 Ls를 셈한다. millis는 1970년부터의 UTC 밀리초. */
const PERTURBERS = [
  [0.0071, 2.2353, 49.409], [0.0057, 2.7543, 168.173], [0.0039, 1.1177, 191.837], [0.0037, 15.7866, 21.736],
  [0.0021, 2.1354, 15.704], [0.0020, 2.4694, 95.528], [0.0018, 32.8493, 49.095],
];
export function marsLsAtTime(millis) {
  const dt = 2440587.5 + millis / DAY_MS + TT_MINUS_UTC_SECONDS / 86400 - 2451545.0;
  const M = (19.3871 + 0.52402073 * dt) * RAD;
  const alpha = 270.3871 + 0.524038496 * dt;
  const pbs = PERTURBERS.reduce((sum, [a, tau, phi]) => sum + a * Math.cos((0.985626 * dt / tau + phi) * RAD), 0);
  const center = (10.691 + 3.0e-7 * dt) * Math.sin(M) + 0.623 * Math.sin(2 * M) + 0.050 * Math.sin(3 * M)
    + 0.005 * Math.sin(4 * M) + 0.0005 * Math.sin(5 * M) + pbs;
  return wrap(alpha + center, 360);
}
export function nextSeasonChange(millis) {
  const start = seasonIndex(marsLsAtTime(millis));
  let lo = millis, hi = millis + DAY_MS;
  for (let i = 0; i < 400 && seasonIndex(marsLsAtTime(hi)) === start; i++) { lo = hi; hi += DAY_MS; }
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (seasonIndex(marsLsAtTime(mid)) === start) lo = mid; else hi = mid;
  }
  return { millis: Math.round(hi), season: (start + 1) % 4 };
}
export function marsToday(millis) {
  const ls = marsLsAtTime(millis);
  return { millis, ls, season: seasonIndex(ls), sol: solAtLs(ls), next: nextSeasonChange(millis) };
}

/** 비행 장면용: 북극 방향, 태양에서 본 화성의 방향, 공전의 각운동량 방향(모두 {x,y,z})으로 Ls를 셈한다. */
export function lsFromGeometry(axis, position, normal = { x: 0, y: 1, z: 0 }) {
  const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const s0 = cross(axis, normal);
  const m0 = { x: -s0.x, y: -s0.y, z: -s0.z }, m90 = cross(normal, m0);
  return wrap(Math.atan2(dot(position, m90), dot(position, m0)) / RAD, 360);
}
```

타입 선언 `src/mars.d.ts`는 위 함수와 상수를 그대로 적고, 표본의 모양을 아래처럼 둔다. 엄격 모드(`strict`)의 `tsc`로 확인했다.

```ts
export type MarsSeasonId = 'north-spring' | 'north-summer' | 'north-autumn' | 'north-winter';
export type MarsSeasonIndex = 0 | 1 | 2 | 3;
export type Hemisphere = 'north' | 'south';
export interface Vec3Like { x: number; y: number; z: number }
export interface MarsSeasonSample {
  sol: number; ls: number; season: MarsSeasonIndex; seasonId: MarsSeasonId;
  seasonStartSol: number; seasonLengthSols: number; seasonElapsedSols: number;
  sunDistanceKm: number; sunlightRatio: number; orbitSpeedKmS: number;
  subsolarLatDeg: number; polarNightEdgeDeg: number; northCapEdgeDeg: number; southCapEdgeDeg: number;
}
export interface MarsSeasonChange { millis: number; season: MarsSeasonIndex }
export interface MarsToday { millis: number; ls: number; season: MarsSeasonIndex; sol: number; next: MarsSeasonChange }
export const MARS_MODEL_VERSION: 'mars-v1';
export const CAP_RESIDUAL_EDGE_DEG: Readonly<Record<Hemisphere, number>>;
export const SEASON_IDS: readonly MarsSeasonId[];
export const MARS_SEASON_SOLS: readonly number[];
export const EARTH_SEASON_DAYS: readonly number[];
export const SEASON_START_SOLS: readonly number[];
export function seasonIndex(ls: number): MarsSeasonIndex;
export function capEdgeDeg(ls: number, hemisphere: Hemisphere): number;
export function marsSeasonSample(sol: number): MarsSeasonSample;
export function marsToday(millis: number): MarsToday;
export function nextSeasonChange(millis: number): MarsSeasonChange;
export function lsFromGeometry(axis: Vec3Like, position: Vec3Like, normal?: Vec3Like): number;
// 나머지 숫자 상수는 number, 나머지 함수는 (number, ...) => number로 적는다.
```

## 그림을 그리는 규칙

그림은 모두 SVG이고 `src/exploration/marsSeasonsSvg.tsx`에 둔다. 좌표를 셈하는 함수는 `src/exploration/marsSeasons.ts`에 순수 함수로 두어 Vitest로 시험한다. 달 수업의 `earthMoonSvg.tsx`와 `moonPhases.ts`의 나눔과 같다.

### 궤도 그림

- `viewBox="0 0 300 300"`. 타원의 한가운데는 (150, 150), 긴반지름 `ORBIT_A = 112`, 짧은반지름 112 × √(1 − 0.0935²) = 111.51이다. 궤도의 찌그러짐은 과장하지 않는다.
- 태양은 초점에 둔다. `sunPoint() = (150 + 112 × 0.0935 × cos 251°, 150 − 112 × 0.0935 × sin 251°) = (146.59, 159.90)`. 태양은 반지름 9의 원이다.
- `orbitPoint(Ls)`: r = 112 × (1 − e²) ÷ (1 + e cos(Ls − 251°)), 점 = 태양 + r × (cos Ls, −sin Ls). 태양에서 볼 때 Ls 0°가 오른쪽, 90°가 위다. 궤도가 그리는 범위는 x 38.9\~261.1, y 38.1\~261.9다.
- 궤도 선은 Ls 0°부터 2°마다 180개 점을 이은 닫힌 경로다(`orbitPath()`). 한 번만 셈해 상수로 둔다.
- 화성은 반지름 7의 원이다. 화성에서 그림의 아래쪽(+y)으로 길이 22의 주황 화살표를 늘 같은 방향으로 그린다. 북극이 기운 쪽을 궤도면에 비춘 방향이다. Ls 90°(위쪽)에서는 태양을 향하고 Ls 270°(아래쪽)에서는 태양 반대쪽을 향한다.
- 태양에서 화성까지 가는 점선을 긋고, 그 가운데에서 선과 수직으로 10만큼 떨어진 곳에 거리를 적는다("2억 4,344만 km").
- 계절 이름 넷("춘분", "하지", "추분", "동지")은 `orbitPoint(0)`, `(90)`, `(180)`, `(270)`에서 태양 반대쪽으로 14만큼 나간 곳에 적는다. 그 방향의 x 성분이 0.3보다 크면 왼쪽 정렬, −0.3보다 작으면 오른쪽 정렬, 그 사이면 가운데 정렬이다. 네 자리에는 반지름 2.5의 흰 점을 찍는다.
- "계절 길이" 보기에서는 궤도 선 위에 네 구간을 계절 색 굵은 선(두께 5)으로 덧그리고, 30솔마다 점 23개(0, 30, …, 660솔의 `orbitPoint(marsLs(sol))`, 반지름 2.2)를 찍는다. 가장 가까운 곳(Ls 251°)과 가장 먼 곳(Ls 71°)에는 작은 마름모와 이름을 단다.
- "지구와 견주기" 보기에서는 태양을 중심으로 반지름 112 × 1.00000261 ÷ 1.52371034 = 73.5의 점선 원을 그리고 "지구 궤도(같은 축척)"라고 적는다. 지구 궤도의 찌그러짐(0.0167)은 그림에서 0.6만큼이라 원으로 그린다. 두 궤도 긴반지름은 [JPL 근사 궤도 요소](https://ssd.jpl.nasa.gov/planets/approx_pos.html)의 값이다.
- 그림 아래 HTML 글자로 "북쪽에서 내려다본 그림 · 행성의 크기는 실제 비율이 아님"을 적는다. SVG 안에 적으면 계절 이름과 겹친다.
- `aria-label`은 "북쪽에서 내려다본 화성의 궤도. " 뒤에 낭독 문장을 붙인다.

### 옆에서 본 화성

- `viewBox="0 0 150 150"`, 한가운데 C = (75, 75), 반지름 R = 50. 햇빛은 왼쪽에서 온다. 왼쪽 가장자리에 짧은 햇빛 선 셋(y 55, 75, 95)을 그린다.
- 이 그림은 태양 방향과 자전축이 모두 화면에 놓이도록 바라본 모습이다. 그래서 자전축은 세로에서 δ만큼 기울고, 낮과 밤의 경계는 언제나 한가운데의 세로선이며, 위도선은 자전축에 수직인 곧은 줄이다. 해가 수직으로 비추는 곳은 언제나 왼쪽 끝 (25, 75)이다.
- 북극 방향 u = (−sin δ, −cos δ), 그와 수직인 v = (cos δ, −sin δ). 위도 φ의 줄은 끝점이 C + R(sin φ · u ± cos φ · v)인 곧은 선이다.
- 북극관(`capPath(φ, 'north', δ)`): p₁ = C + R(sin φ · u + cos φ · v)에서 시작해 반지름 R의 작은 호(`A R R 0 0 0`)로 북극을 지나 p₂ = C + R(sin φ · u − cos φ · v)까지 가고 닫는다. 남극관은 u 대신 −u를 쓰고 호의 방향 깃발이 1이다. 시험은 δ = 0, φ = 60°일 때 북극관 경로의 호 가운데 점이 (75, 25)인지 본다.
- 그리는 순서: 화성 원 → 계절 서리(끝 위도에서 극까지) → 남는 극관(북 80°, 남 85°에서 극까지, 북은 물 얼음 색, 남은 이산화탄소 얼음 색) → 오른쪽 반원의 밤 덮개(불투명도 0.6) → 적도 점선 → 해가 수직으로 비추는 위도의 노란 점선과 왼쪽 끝의 노란 점 → 자전축(양 끝을 가장자리 밖 8만큼 늘인 주황 선)과 "북", "남" 글자.
- 극관 끝이 남는 극관과 0.05° 안이면 계절 서리 경로를 그리지 않는다. 그 반구의 여름과, 가을이 막 시작될 때가 그렇다.
- `aria-label`은 "옆에서 본 화성. " 뒤에 낭독 문장을 붙인다.

### 계절 띠

- `viewBox="0 0 320 92"`. 띠는 x 16에서 폭 288, y 30에서 높이 18이다. 위 왼쪽에 "화성의 한 해 668.6솔"을 적는다(y 18).
- 계절 i의 칸은 x = 16 + 288 × 시작 솔 ÷ 668.6, 폭 = 288 × 길이 ÷ 668.6이다. 폭은 봄 83.3, 여름 76.9, 가을 61.5, 겨울 66.3이다. 칸 아래 y 64에 "봄 193.3솔"처럼 이름과 길이를 가운데 정렬로 적는다.
- 지금 솔은 칸 위의 아래 삼각형(y 22\~28)과 띠를 가로지르는 흰 세로선으로 표시한다. x = 16 + 288 × 솔 ÷ 668.6이다.
- "지구와 견주기" 보기의 보조 창은 `viewBox="0 0 320 132"`이고 띠가 둘이다. 위는 화성(위와 같음), 아래는 y 84의 지구 띠 "지구의 한 해 365.2일"이다. 지구 칸의 폭은 같은 288을 365.242일로 나눈 비율이고, 칸 아래 y 118에 "봄 92.8일"처럼 적는다. 지구 띠에는 같은 공전 각도의 자리(`fractionAtLs(Ls, 0.0167, 282.94) × 288`)에 같은 표시를 한다.

### 색과 글자

| 이름 | 값 | 쓰는 곳 |
| --- | --- | --- |
| `--mars-space` | #05080d | 그림 바탕, 글자 테두리 |
| `--mars-line` | #3a5265 | 궤도 선, 적도 점선 |
| `--mars-muted` | #a8bac7 | 설명 글자, 거리 글자 |
| `--mars-sun` | #ffd98a | 태양, 햇빛 선, 해가 수직인 곳 |
| `--mars-surface` | #c56a3f | 화성의 낮 |
| `--mars-night` | #120c0a | 밤 덮개(불투명도 0.6) |
| `--mars-frost` | #f4f7fb | 계절 서리(이산화탄소) |
| `--mars-water-ice` | #cfe8ff | 북쪽 남는 극관(물 얼음) |
| `--mars-co2-ice` | #ffffff | 남쪽 남는 극관(이산화탄소 얼음) |
| `--mars-axis` | #ff9a76 | 자전축과 북극 화살표 |
| `--mars-earth` | #5aa7e8 | 지구 궤도와 지구 띠의 표시 |
| `--mars-spring`, `--mars-summer`, `--mars-autumn`, `--mars-winter` | #8fd694, #ffd08a, #ff9a76, #9ec9ff | 계절 칸과 계절 구간 |

- 패널 바탕과 글자색, 단추는 달 수업의 변수(`--moon-panel`, `--exploration-text` 등)와 같은 값을 쓴다. 새 이름은 `.mars-seasons-panel` 안에서만 정한다.
- SVG 글자는 11.5px, 그림 아래 설명은 10.5px다. 화면 크기가 작아지면 `--mars-svg-font`를 줄이지 않고 그림 전체를 줄인다.
- 그림 위 글자에는 바탕색 테두리(`paintOrder: stroke`, 두께 3)를 둘러 선과 겹쳐도 읽히게 한다. 달 수업의 `textOutline`과 같다.

## 기록, 미션, 일지

기록 한 건은 고른 솔의 계산값을 반올림 없이 담는다. 미션 `mars-seasons`는 북극관 끝이 10° 이상 다른 두 기록을 근거로 받고, 일지는 두 기록을 같은 크기의 옆모습 카드로 나란히 보인다.

### 기록의 데이터 계약

`src/exploration/marsSeasons.ts`에 둔다.

```ts
import type { Measurement } from './types';
import { MARS_MODEL_VERSION, marsSeasonSample } from '../mars.js';
import type { MarsSeasonId } from '../mars.js';

export const MARS_SEASONS_SCENARIO = 'mars-seasons-v1';
export const MARS_SEASONS_SOURCE_IDS = ['nssdc-mars', 'mars-seasons-lmd', 'mars-co2-cycle', 'mars-north-cap-hubble', 'mars24-algorithm'] as const;
export const MARS_SOL_MIN = 0;
export const MARS_SOL_MAX = 668.6;
export const MARS_SOL_STEP = 0.1;
export const MARS_CONTRAST_MIN = 10;   // 미션이 받는 북극관 끝의 차(°)

export type MarsSeasonsView = 'caps' | 'length' | 'earth';
export type MarsSeasonsMeasurement = {
  version: 1;
  modelVersion: 'mars-v1';
  sol: number;              // 북반구 춘분에서 센 솔. 0~668.6, 0.1솔 눈금
  ls: number;               // 공전 각도. 0 이상 360 미만
  season: MarsSeasonId;     // 북반구의 계절
  subsolarLatDeg: number;   // 해가 수직으로 비추는 위도. 북위가 +, 남위가 −
  northCapEdgeDeg: number;  // 북극관 끝의 북위. 55~80
  southCapEdgeDeg: number;  // 남극관 끝의 남위를 양수로. 55~85
  sunDistanceKm: number;    // 206,642,114~249,269,886
  orbitSpeedKmS: number;    // 21.97~26.50
};

export function snapMarsSol(sol: number): number;
export function buildMarsSeasonsMeasurement(sol: number): MarsSeasonsMeasurement | null;
export function isMarsSeasonsMeasurement(value: unknown): value is MarsSeasonsMeasurement;
export function measureMarsSeasons(data: MarsSeasonsMeasurement): Measurement | null;
export function marsEvidenceCount(recorded: readonly MarsSeasonsMeasurement[]): 0 | 1 | 2;
```

- `buildMarsSeasonsMeasurement()`는 `marsSeasonSample(sol)`의 값을 그대로 담고, `seasonId`를 `season`에 넣는다. 화면용 반올림은 하지 않는다. 솔이 0\~668.6의 0.1솔 눈금이 아니면 `null`이다. 668.6솔은 0솔과 같은 값이 된다.
- `isMarsSeasonsMeasurement()`는 모양과 두 판을 확인한 뒤 같은 솔로 다시 계산한다. 여섯 수치는 `1e-9 × max(1, |기댓값|)` 안에서, `season`은 글자 그대로 같아야 한다. 거리가 2억 km를 넘어 절대 오차 1e-9로는 부동소수 끝자리를 견디지 못하므로 상대 오차를 쓴다. 저장했다가 읽은 값도 통과해야 한다.
- `marsEvidenceCount()`는 미션 단추의 "(기록 n/2)"를 센다. 유효한 기록이 없으면 0, 솔이 다르고 북극관 끝이 `MARS_CONTRAST_MIN` 이상 다른 쌍이 있으면 2, 나머지는 1이다.
- `measureMarsSeasons()`는 일지가 읽는 `Measurement`를 만든다.

| `Measurement` 항목 | 값 |
| --- | --- |
| `title` | `'화성의 계절'` |
| `kind` | `'education_model'` |
| `scenario` | `'mars-seasons-v1'` |
| `quality` | `'valid'` |
| `summary` | `'타원 궤도와 25.19° 기울기로 계산한 화성의 계절입니다. 극관의 끝은 사진 관측에 맞춘 학습용 근사입니다.'` |
| `unit`, `labels`, `values` | `'°'`, `['북극관 끝(북위)', '남극관 끝(남위)']`, `[63.7, 74.6]`처럼 소수 첫째 자리 |
| `sourceIds` | `MARS_SEASONS_SOURCE_IDS` |
| `details` | 아홉 줄. 63.6솔이면 솔("북반구 춘분에서 63.6솔째"), 계절("북반구 봄 · 남반구 가을"), 공전 각도("31.1°"), 해가 수직으로 비추는 곳("북위 12.7°"), 북극관 끝("북위 63.7°"), 남극관 끝("남위 74.6°"), 태양까지("2억 4,344만 km"), 공전 빠르기("초속 22.5 km"), 자료 유형("교육용 타원 궤도 모형 · 극관 끝은 학습용 근사") |
| `marsSeasons` | 위 측정값의 복사본 |

기록 한 건(`Observation`)은 `ExplorationScreen`이 만든다. 달 수업의 `saveMoonPhases()`(493\~505행)와 같은 틀이다.

```ts
async function saveMarsSeasons(data: MarsSeasonsMeasurement, id: string) {
  const entry = marsSeasonsEntry.current;
  const measurement = measureMarsSeasons(data);
  if (!entry || !measurement || !id.trim() || saving.current) throw new Error('유효한 화성 계절 관측을 먼저 완료해 주세요.');
  saving.current = true;
  try {
    const record: Observation = {
      id, createdAt: new Date().toISOString(), bodyId: 'mars', featureId: 'seasons', instrument: 'optical',
      world: { ...entry.world, bodyId: 'mars', featureId: 'seasons', viewKind: 'fixed' }, settings: entry.settings,
      measurement, evidenceIds: measurement.sourceIds,
    };
    const response = await saveObservation(record);
    await reloadJournal();
    return response;
  } finally { saving.current = false; }
}
```

- `featureId`는 `'seasons'`다. 화성 노을 기록의 `'sunset'`처럼 천체 목록에 없는 이름이고, 일지는 이 이름 대신 아래의 기록 이름을 보인다. 천체 목록에 지점을 더하지 않는다.
- 기록의 `id`는 패널이 `crypto.randomUUID()`로 만든다. 없으면 `'mars-seasons-' + 시각 + 난수`를 쓴다.
- `world`는 수업에 들어올 때의 비행 상태다. 맥락으로만 남기고 판정에는 쓰지 않는다. 사진은 붙이지 않는다.
- 저장 상태는 `ready`, `saving`, `saved`, `session`, `failed` 다섯이다. 기기에 저장하지 못하면 "이 탭에서만 보관 중"으로 남는 지금의 동작을 따른다.
- 한 차시 안에서 같은 솔을 두 번 기록하면 저장하지 않고 알림 문구를 보인다.

화면용 글자를 만드는 함수도 같은 파일에 둔다.

| 함수 | 예 |
| --- | --- |
| `formatKm(km)` | `243435551` → `'2억 4,344만 km'`, `206642114` → `'2억 664만 km'`. 만 km 단위로 반올림한다 |
| `formatLat(deg)` | `12.716` → `'북위 12.7°'`, `-23.731` → `'남위 23.7°'`, `-0.001` → `'적도'`. 0.05° 안은 적도다 |
| `formatCapEdge(edge, hemisphere)` | `(63.651, 'north')` → `'북위 63.7°'`, `(79.9996, 'north')` → `'북위 80.0° · 남는 극관'`, `(74.619, 'south')` → `'남위 74.6°'`. 남는 극관과 0.05° 안이면 꼬리말을 붙인다 |
| `formatSpeed(kmS)` | `22.544` → `'초속 22.5 km'` |
| `MARS_SEASON_NAMES[season]` | `'north-spring'` → `'북반구 봄'` |
| `seasonPair(season)` | `'north-spring'` → `'북반구 봄 · 남반구 가을'` |
| `marsStatus(sample, view)` | 상태 한 줄. 보기마다의 틀은 화면과 조작 절의 보기 표를 따른다 |
| `marsSpoken(sample, view)` | 낭독 문장 |

### 미션 `mars-seasons`

`journal-texts.ts`의 `MISSION_COPY`에 달 미션(50\~53행) 다음으로 더한다. `types.ts` 63행의 `MissionId`에 `'mars-seasons'`를, 53행 아래의 `Measurement`에 `marsSeasons?: MarsSeasonsMeasurement`를 더한다.

```ts
{ id: 'mars-seasons', title: '화성의 극관은 왜 커졌다 작아질까?',
  prompt: '북극관의 크기가 뚜렷이 다른 두 때를 기록하세요. 두 기록의 계절과 태양까지의 거리를 함께 견줘 보세요. 북극관이 커진 까닭은 무엇인가요?',
  options: ['화성이 태양에서 멀어져 햇빛이 약해질 때 북극관이 커졌다.', '북반구가 태양 반대쪽으로 기울 때 이산화탄소가 얼어 북극관이 커졌다.', '여름에 녹은 극관의 물이 겨울에 다시 얼어 북극관이 커졌다.'],
  answer: 1 },
```

근거 판정은 `marsSeasonsComparison.ts`의 `marsSeasonsEvidence(a, b)`가 한다.

| 순서 | 조건 | 통과하지 못하면 보이는 문구 (`JOURNAL_LABELS`) |
| --- | --- | --- |
| 1 | 두 기록 모두 `bodyId === 'mars'`, `instrument === 'optical'`, `kind === 'education_model'`, `quality === 'valid'`, `scenario === 'mars-seasons-v1'`이고 `isMarsSeasonsMeasurement()`를 통과한다 | `marsSeasonsConditions`: "화성의 계절 수업의 기록이 필요해요. 수업에서 화성의 계절을 기록해 주세요." |
| 2 | 두 기록의 솔이 다르다 | `marsSeasonsPair`: "서로 다른 때의 기록 두 개를 고르세요." |
| 3 | 북극관 끝의 차가 10° 이상이다 | `marsSeasonsContrast`: "북극관 크기가 뚜렷이 다르도록, 북극관 끝이 10° 이상 다른 때를 하나 더 기록하세요." |

| 두 기록 | 북극관 끝 | 차 | 판정 |
| --- | --- | --- | --- |
| 하지 193.4솔, 동지 514.7솔 | 북위 80.0°, 55.0° | 25.0° | 통과 |
| 가장 먼 곳 151.1솔, 가장 가까운 곳 485.4솔 | 북위 74.7°, 60.3° | 14.4° | 통과. 태양에 더 가까울 때 북극관이 더 컸다 |
| 오늘 63.6솔, 추분 371.9솔 | 북위 63.7°, 80.0° | 16.3° | 통과 |
| 오늘 63.6솔, 춘분 0솔 | 북위 63.7°, 55.0° | 8.7° | `marsSeasonsContrast` |
| 하지 193.4솔, 추분 371.9솔 | 북위 80.0°, 80.0° | 0.0° | `marsSeasonsContrast`. 북반구 여름 내내 남는 극관만 있다 |
| 춘분 0솔, 동지 514.7솔 | 북위 55.0°, 55.0° | 0.0° | `marsSeasonsContrast`. 북반구 겨울부터 춘분까지 끝이 55°로 같다 |

- `missions.ts`의 `conditions`(72\~77행)에 `'mars-seasons': marsSeasonsEvidence`를 더한다. 두 기록의 `scenario`가 같아야 한다는 공통 검사(84행)는 그대로 통과한다.
- `validateMission()`(89\~108행)에 달 미션과 같은 갈래를 더한다. 정답이면 "근거와 결론을 저장했어요." 뒤에 `marsSeasonsExplain`을 붙인다. 0번(거리)을 고르면 `marsSeasonsReviewDistance`, 2번(녹은 물)을 고르면 `marsSeasonsReviewWater`다.
- 일지의 `MissionWork`는 달 미션처럼 틀린 답을 저장하지 않고 되짚기 문구만 보인다(417행의 조건에 더한다).
- 두 되짚기 문구는 어느 두 기록에도 참이다. 모형에서 북극관은 태양에 가장 가까운 곳(251°)을 지난 북반구 겨울(270°\~360°)에 가장 크고, 그때 남극관은 가장 작다. 북쪽의 남는 극관은 여름 내내 북위 80°에 그대로 있다.

### 일지 화면

`JournalPanel.tsx`를 고치고, 카드는 새 파일 `MarsSeasonsJournalCards.tsx`에 둔다. 유효한 기록인지는 `marsSeasonsComparison.ts`의 `marsSeasonsOf(record)`로 본다. 이 파일에 `orderedMarsSeasonRecords()`(솔 순서)와 `suggestedMarsSeasonRecords()`(북극관 끝의 차가 가장 큰 쌍, 10° 미만이면 `null`)도 둔다. 달의 `earthMoonComparison.ts`를 그대로 본뜬다.

| 곳 | 고칠 내용 |
| --- | --- |
| 가져오기 16\~18행 | 위의 세 함수와 `MARS_SEASON_NAMES`, `MarsSeasonCard`를 가져온다 |
| `nextMissionObservation()` 52\~86행 | `case 'mars-seasons'`를 더한다. 근거가 모자라면 **화성의 계절 기록하기** 단추를 보인다(`siteId: 'seasons'`) |
| `featureName()` 92\~105행 | 달 갈래(101\~103행) 다음에 "화성의 계절 · 63.6솔째 북반구 봄"을 돌려준다. 측정값이 검사를 통과하지 못하는 옛 판 기록은 "화성의 계절"이다 |
| `RecordDetail` 249행부터 | `MarsSeasonCard`를 보이고, 광학 기록에 붙는 사진 칸(289행)을 숨긴다. 검사를 통과하지 못하면 카드 대신 `marsSeasonsConditions`를 보인다. 거리·배율·가상 시각 줄(314\~316행), `details` 목록(318행), 결과 값(321행)도 그리지 않는다 |
| `MissionWork` 355행부터 | `const marsSeasons = id === 'mars-seasons'`. 후보는 유효한 기록만 솔 순서로(390행), 비교 칸은 `orderedMarsSeasonRecords()` 순서로(389행) 보인다. 수업에서 바로 열었으면 `suggestedMarsSeasonRecords()`로 쌍을 미리 골라 둔다(366, 375, 380, 384행). 비교 칸에는 `MarsSeasonCard`를 보이고 사진과 `details` 줄(472, 474행)은 숨긴다 |

`MarsSeasonCard`의 사양이다.

- SVG `viewBox="0 0 120 120"`. 수업의 "옆에서 본 화성"과 같은 `capPath()`로 그린다. `capPath()`는 네 번째 인자 `{cx, cy, r}`를 받고, 없으면 (75, 75, 50)이다. 카드는 (60, 60, 44)다. 두 카드의 크기와 햇빛 방향이 같아서 극관의 크기를 눈으로 견줄 수 있다.
- 계절 서리, 남는 극관, 밤 덮개, 자전축, 해가 수직으로 비추는 점을 수업 그림과 같은 색과 순서로 그린다. 그림 안에 글자는 넣지 않는다.
- 아래에 값 여섯 줄을 둔다. 솔, 계절, 해가 수직으로 비추는 곳, 북극관 끝, 남극관 끝, 태양까지. 값은 `details`에서 이름으로 찾는다.
- 맨 아래에 "교육용 타원 궤도 모형 · 극관 끝은 학습용 근사"(`marsSeasonsCardFooter`)를 적는다.

### 자료 카드

`catalog.ts`의 `SOURCES`에 다섯을 더하고(달 자료 38\~40행 다음), `journal.ts` 140행의 자료 묶음 판(`'2026-12-05.v4'`)을 다음 판으로 올린다. 설명 문구는 화면 문구 절에 있다.

| `id` | 제목 | 제공 | 종류 |
| --- | --- | --- | --- |
| `nssdc-mars` | [화성 자료표](https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html) | NASA / NSSDC | `physical_calculation` |
| `mars-seasons-lmd` | [화성의 공전 각도와 계절](https://www-mars.lmd.jussieu.fr/mars/time/solar_longitude.html) | LMD (Laboratoire de Météorologie Dynamique) | `physical_calculation` |
| `mars-co2-cycle` | [화성의 이산화탄소 순환](https://www.nasa.gov/mcmc-carbon-dioxide-cycle/) | NASA Ames | `public_observation` |
| `mars-north-cap-hubble` | [허블이 찍은 북극관의 봄](https://science.nasa.gov/photojournal/seasonal-changes-in-mars-north-polar-ice-cap/) | NASA / 허블 우주 망원경 | `public_observation`, 관측일 `'1996-10-08~1997-03-30'` |
| `mars24-algorithm` | [Mars24 화성 시각 계산법](https://www.giss.nasa.gov/tools/mars24/help/algorithm.html) | NASA GISS | `physical_calculation` |

## 코드 구조

수업은 달 수업이 만든 틀에 그대로 끼운다. 등록, 열고 닫기, 저장, 일지 카드 모두 달 수업의 같은 자리를 본으로 삼는다. 줄 번호는 기준 커밋 `ebf56af`의 것이다.

### 새 파일

| 파일 | 내용 |
| --- | --- |
| `src/mars.js` | 공통 모형. 화성 모형 절의 기준 구현 |
| `src/mars.d.ts` | 타입 선언. `MarsSeasonId`, `MarsSeasonSample`, 상수와 함수 |
| `tests/mars.test.js` | 모형 시험 11묶음(Node) |
| `src/exploration/marsSeasons.ts` | 장면 솔, 손잡이와 재생 규칙(`advanceMarsSol`), 그림 좌표 함수, 기록 계약, 글자 함수 |
| `src/exploration/marsSeasons.test.ts` | 위 파일의 시험(vitest) |
| `src/exploration/mars-seasons-texts.ts` | 화면 문구 `MARS_SEASONS_TEXT` |
| `src/exploration/marsSeasonsSvg.tsx` | 궤도 그림, 옆에서 본 화성, 계절 띠 |
| `src/exploration/MarsSeasonsPanel.tsx` | 수업 패널 |
| `src/exploration/marsSeasons.css` | 수업의 배치와 색(`--mars-*`) |
| `src/exploration/marsSeasonsComparison.ts` | `marsSeasonsOf()`, `marsSeasonsEvidence()`, `orderedMarsSeasonRecords()`, `suggestedMarsSeasonRecords()` |
| `src/exploration/marsSeasonsComparison.test.ts` | 판정 시험(vitest) |
| `src/exploration/MarsSeasonsJournalCards.tsx` | `MarsSeasonCard` |
| `scripts/mars-seasons-browser-qa.mjs` | 1단계 브라우저 검수(MS-A) |
| `scripts/mars-seasons-baseline-qa.mjs` | 고정 장면 캡처 비교. `moon-phases-baseline-qa.mjs`를 본뜨고 장면을 `home`, `mars`, `saturn`, `sun`으로 한다 |
| `src/axis-frame.js`, `src/axis-frame.d.ts` | 2단계. 자전축을 공간에 고정하는 틀 |
| `src/mars-frost.js`, `src/mars-frost.d.ts` | 2단계. 계절 서리 층 |
| `tests/axis-frame.test.js` | 2단계. 자전축 방향 시험(Node) |
| `scripts/mars-seasons-flight-qa.mjs` | 2단계 검수(MS-F) |
| `docs/mars-seasons-design.ko.md`, `docs/mars-seasons-acceptance.ko.md` | 이 문서와 인수 문서 |

### 고칠 파일

| 파일 | 줄 | 고칠 내용 |
| --- | --- | --- |
| `src/exploration/types.ts` | 41\~57, 63 | `Measurement`에 `marsSeasons?: MarsSeasonsMeasurement`, `MissionId`에 `'mars-seasons'`를 더한다 |
| `src/exploration/catalog.ts` | 8\~56 | 자료 카드 다섯을 더한다. 화성의 `features`(116\~119행)는 그대로 둔다 |
| `src/exploration/journal.ts` | 140 | 자료 묶음 판을 올린다 |
| `src/exploration/activity-routing.ts` | 3, 34 뒤 | `ClassroomId`에 `'marsSeasons'`를 더한다. 추천 목록(13\~29행)은 그대로 두고 `otherLessons(bodyId)`를 새로 내보낸다. 화성이면 `[{id:'mars-seasons',bodyId:'mars',label:'화성의 계절 보기',instrument:'optical',featureId:'spectral',lesson:'marsSeasons'}]`, 다른 천체는 빈 배열이다 |
| `src/exploration/activity-routing.test.ts` | 25 뒤 | 기존 시험은 그대로 통과한다. 화성의 추천은 노을이기 때문이다. `otherLessons()` 시험 둘을 더한다. 화성은 하나이고 `lesson`이 `'marsSeasons'`이며, 나머지 열세 천체는 빈 배열이다 |
| `src/exploration/InstrumentPanel.tsx` | 36\~37, 393, 505 | `onMarsSeasons(trigger)` 속성을 받는다. 화성과 광학 카메라일 때 노을 단추 아래에 `data-testid="mars-seasons-enter"` 단추 "화성의 계절 보기"를 보인다. 다른 수업 단추와 같은 모양이다 |
| `src/exploration/ExplorationScreen.tsx` | 아래 목록 | 등록, 카드의 다른 수업 단추, 열고 닫기, 저장, 일지에서 돌아오기 |
| `src/exploration/missions.ts` | 8, 72\~77, 89\~108 | `conditions`에 판정을 더하고, `validateMission()`에 되짚기와 해설을 더한다 |
| `src/exploration/missions.test.ts` | 67\~79 | `pairs`에 `'mars-seasons'`로 193.4솔과 514.7솔의 기록을 더한다. 빠지면 타입 검사와 시험이 실패한다 |
| `src/exploration/journal-texts.ts` | 53 뒤, 106 뒤 | `MISSION_COPY`와 `JOURNAL_LABELS`에 문구를 더한다 |
| `src/exploration/JournalPanel.tsx` | 16\~18, 52\~86, 92\~105, 249부터, 355부터 | 일지 화면 절의 다섯 곳 |
| `src/data.js` | 83 | 화성 `facts`에 계절 한 줄을 더한다 |
| `src/app.js` | 34, 1066, 1244\~1246, 1718, 3064\~3070, 3384부터 | 2단계. 비행 장면 고침 절 |

화성의 추천 활동과 노을 수업은 건드리지 않는다. 그래서 추천 단추가 노을 수업을 연다고 가정하는 기존 검수 `scripts/panel-ux-browser-qa.mjs`(140행)와 `scripts/rulebook-browser-qa.mjs`(441행)는 고치지 않는다.

### `ExplorationScreen.tsx`에서 고칠 곳

1. 25\~29행 옆에 `MarsSeasonsPanel`을 `lazy()`로 불러온다.
2. 94행의 `classroom` 상태에 `'marsSeasons'`를 더하고 99행 아래에 `const marsSeasons = classroom === 'marsSeasons'`를 둔다.
3. 104\~113행의 다른 수업들처럼 `marsSeasonsEntry`(들어올 때의 `world`와 `settings`)와 `marsSeasonsTrigger`(돌아갈 때 포커스를 줄 단추)를 `useRef`로 둔다. 75행 옆에는 `cardLessonFocus = useRef<string | null>(null)`을 둔다.
4. `beginMarsSeasons(trigger)`, `endMarsSeasons()`, `saveMarsSeasons(data, id)`를 505행 아래에 만든다. 달 수업의 세 함수(473, 484, 493행)와 같은 틀이다. 들어갈 조건은 고른 천체와 비행 위치가 모두 화성이고, 장비가 광학 카메라이고, 다른 수업이 열려 있지 않고, 저장이나 스캔 중이 아닌 것이다.
5. 관측 카드의 추천 단추(1042행) 아래에 `otherLessons(body.id)`의 단추를 그린다. `data-testid="lesson-mars-seasons"`, 글자는 "화성의 계절 보기"다. 누르면 `cardLessonFocus.current = 'mars-seasons'`로 두고 `prepareActivity(lesson, {fromCard: true, trigger: event.currentTarget})`를 부른다. 추천 단추를 누르면 `cardLessonFocus.current = null`로 둔다.
6. 카드 포커스 복귀 효과(263\~277행)는 `cardLessonFocus.current`가 있으면 `[data-testid="lesson-<id>"]`를, 없으면 `recommendationButton`을 찾아 포커스하고, 성공하면 값을 비운다. 카드는 수업 동안 사라졌다가 새로 그려지므로, 눌렀던 요소를 저장하지 않고 그때 찾은 요소에 포커스한다.
7. 703행의 `triggers`에 `marsSeasons: 'mars-seasons-enter'`를 더하고, 707\~712행에 `beginMarsSeasons(trigger)`로 가는 줄을 더한다.
8. 775행 옆에 `if (marsSeasons && mission === 'mars-seasons') { closeJournal(); return; }`을 더한다. 수업 안에서 일지를 열었다가 "화성의 계절 기록하기"를 누르면 수업으로 돌아가기만 한다.
9. 777행의 "열려 있는 수업 닫기"에 `endMarsSeasons()`를 더하고, 778행 옆에 `if (mission === 'mars-seasons') { prepareActivity(otherLessons('mars')[0], {}); return; }`을 더한다. 이 줄이 없으면 784행의 일반 분기가 이 미션을 달의 중력 실험으로 알고 처리한다.
10. 817\~820행의 `canPilot()`에 `&& !marsSeasonsEntry.current`를 더한다.
11. 1053행의 `InstrumentPanel`에 `onMarsSeasons={beginMarsSeasons}`를 넘긴다.
12. 1062\~1081행의 수업 영역에 패널을 더한다.

```tsx
{marsSeasons && <Suspense fallback={<div className="mars-sunset-loading" role="status"><p>화성의 궤도와 극관을 준비하고 있어요.</p><button onClick={() => endMarsSeasons()}>{returnLabel}</button></div>}>
  <MarsSeasonsPanel onExit={() => endMarsSeasons()} onSave={saveMarsSeasons} records={records}
    onJournal={() => openJournal('mars-seasons')} onOpenJournal={() => openJournal()}
    journalOpen={journal || rulebookOpen} returnLabel={returnLabel} reducedMotion={reduced} />
</Suspense>}
```

### 패널이 받는 속성

| 속성 | 뜻 |
| --- | --- |
| `onExit()` | 수업 닫기 |
| `onSave(data, id)` | 기록 저장. `{persistent: boolean}`을 돌려준다 |
| `records` | 지금까지의 기록. 같은 솔을 이미 기록했는지와 미션 조건을 채웠는지 보는 데 쓴다 |
| `onJournal()` | 미션 `mars-seasons`를 연다 |
| `onOpenJournal()` | 관측일지를 연다 |
| `journalOpen` | 일지나 롤북이 열려 있으면 참. 재생과 포커스 가두기를 멈춘다 |
| `returnLabel` | 돌아가기 단추의 글자 |
| `reducedMotion` | 동작 줄이기 설정 |
| `now` | 선택. 오늘의 화성을 셀 시각(밀리초). 기본값은 `Date.now()`이고, 시험과 검수는 고정한다 |

### 상태를 누가 갖는가

| 상태 | 가진 곳 | 비고 |
| --- | --- | --- |
| 수업이 열려 있음 | `ExplorationScreen`의 `classroom` | 비행을 멈추고 조종을 막는다 |
| 들어올 때의 비행 상태, 돌아갈 포커스 | `ExplorationScreen`의 `marsSeasonsEntry`, `marsSeasonsTrigger`, `cardLessonFocus` | 수업을 닫으면 앞의 둘을 비운다 |
| 솔, 보기, 재생, 오늘의 솔, 저장 상태 | `MarsSeasonsPanel` | 수업을 닫으면 버린다 |
| 기록 | 관측일지 저장소 | `saveObservation()` |
| 미션의 결론 | 관측일지 | 지금의 방식 그대로 |

패널, 그림 부품, CSS는 `lazy()`로 따로 묶인다. 탐사 화면의 첫 묶음에는 계산 파일 둘(`mars.js`, `marsSeasons.ts`), 문구 파일, 일지 카드만 더해진다. 2단계의 `axis-frame.js`와 `mars-frost.js`는 비행 장면 묶음에 들어간다.

## 비행 장면 고침

일반 비행의 화성은 지금 자전할 때마다 자전축이 하늘을 한 바퀴 돈다. 그래서 장면의 계절이 하루(31.5초)에 한 번, 그것도 거꾸로 돈다. 이 절은 자전축을 공간에 고정하고 계절 서리를 얹는다. 수업과 따로 내보낼 수 있는 2단계다.

### 지금 어떻게 돌고 있나

- 화성 몸체는 `holder` 바로 아래에 있다(`src/app.js` 1036\~1039, 1068, 1100행). `holder`는 궤도 묶음(`orbit`)의 +x에 놓이고, 궤도 묶음은 3063행에서 y축으로 돈다. 그래서 `holder`의 방향도 공전과 함께 돈다.
- 1066행이 몸체를 z축으로 25° 기울이고, 3064행이 같은 몸체를 y축으로 돌린다. three.js의 회전 순서(XYZ)에서는 기울인 뒤 부모의 y축으로 돌리므로, 자전축이 부모의 세로축 둘레를 하루에 한 바퀴 돈다.
- 해가 수직으로 비추는 위도는 asin(sin 25° × cos s)가 되어 자전 각 s에만 달린다. 공전과 상관없이 하루마다 계절이 한 번 돈다.
- 해왕성은 같은 문제를 `src/neptune-rings.js`(90\~195행)로 풀었다. 몸체를 `holder` 안의 틀로 옮기고, 틀의 방향을 `holder`가 돈 만큼 되돌려 공간에서 고정한다.

| `__seek(t)`의 t(초) | 0 | 7.875 | 15.75 | 23.625 | 31.5 |
| --- | --- | --- | --- | --- | --- |
| 지금 · 해가 수직으로 비추는 곳 | 북위 25.0° | 적도 | 남위 25.0° | 적도 | 북위 25.0° |
| 고친 뒤 · 해가 수직으로 비추는 곳 | 북위 25.0° | 북위 17.3° | 남위 0.3° | 남위 17.7° | 남위 25.0° |
| 고친 뒤 · 공전 각도 | 90.0° | 135.4° | 180.7° | 226.1° | 271.4° |

같은 부모-자식 구조를 따로 만들어 계산한 값이다. 장면의 한 해는 62.5초(`orbitAngularSpeed()`의 2.5 × `ORBIT_T.mars`), 하루는 31.5초(3 × `SPIN_T.mars`)다. `__seek(t)`는 두 시계를 함께 t에 둔다(3460\~3461행).

### 고칠 곳

`src/axis-frame.js`는 해왕성의 틀을 고리 없이 떼어 낸 것이다. 해왕성 파일은 건드리지 않는다.

```js
import * as THREE from 'three';

/** 몸체를 holder 안의 틀로 옮겨 자전축을 공간에 고정한다. 틀의 +y가 북극이다. */
export function createAxisFrame({ holder, body, tiltDeg, name = 'axis-frame' }) {
  if (!holder || !body || !Number.isFinite(tiltDeg)) throw new Error('holder, body, tiltDeg가 필요합니다.');
  const originalParent = body.parent, originalTiltX = body.rotation.x, originalTiltZ = body.rotation.z;
  const frame = new THREE.Group();
  frame.name = name;
  holder.add(frame);
  frame.add(body);
  body.rotation.set(0, body.rotation.y, 0);
  const worldTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(tiltDeg));
  const parentRotation = new THREE.Quaternion();
  let disposed = false;
  function updateTransform() {
    if (disposed) return;
    holder.updateWorldMatrix(true, false);
    holder.getWorldQuaternion(parentRotation);
    frame.quaternion.copy(parentRotation).invert().multiply(worldTilt);
    frame.updateWorldMatrix(false, true);
  }
  const axisWorld = (out = new THREE.Vector3()) => out.set(0, 1, 0).applyQuaternion(worldTilt);
  function dispose() {
    if (disposed) return;
    disposed = true;
    originalParent?.add(body);
    body.rotation.set(originalTiltX, body.rotation.y, originalTiltZ);
    frame.removeFromParent();
  }
  updateTransform();
  return { frame, updateTransform, axisWorld, dispose };
}
```

`src/mars-frost.js`는 계절 서리 층이다.

- `createMarsFrost({ radius, frame })`는 반지름 `radius × 1.004`, 64 × 48 분할의 구를 `frame`에 붙인다. 몸체가 아니라 틀에 붙여서 자전과 함께 돌지 않는다. 서리는 자전축 둘레로 고르니 돌 까닭이 없다.
- 재질은 `MeshStandardMaterial`(색 #f4f7fb, roughness 0.9, `transparent: true`, `depthWrite: false`)이다. 햇빛을 받는 쪽만 밝고 밤 쪽은 어둡다.
- `onBeforeCompile`로 프래그먼트 셰이더에 위도 가리개를 넣는다. 틀 기준 법선의 y에서 위도 φ를 구하고, 알파는 `smoothstep(uNorth − 1.5, uNorth + 1.5, φ) + smoothstep(uSouth − 1.5, uSouth + 1.5, −φ)`를 0\~1로 자른 값이다. 경계가 3° 폭으로 흐려진다.
- `setEdges(north, south)`는 두 끝 위도를 받는다. 끝이 남는 극관(북 80°, 남 85°)과 0.05° 안이면 90을 넣어 그 반구의 층을 감춘다. 남는 극관은 표면 그림 `mars.webp`에 이미 있다.
- `getState()`는 `{ northEdgeDeg, southEdgeDeg, visible }`을 돌려주고, `dispose()`는 기하와 재질을 버린다.

`src/app.js`에서 고칠 곳이다.

1. 34행 옆에서 `createAxisFrame`, `createMarsFrost`, 그리고 `src/mars.js`의 `capEdgeDeg`, `lsFromGeometry`를 가져온다.
2. 1244\~1246행(해왕성) 아래에서 `const marsAxis = createAxisFrame({ holder: nodes.mars.holder, body: nodes.mars.body, tiltDeg: TILTS.mars, name: 'mars-axis' })`와 `const marsFrost = createMarsFrost({ radius: nodes.mars.cfg.R * K, frame: marsAxis.frame })`를 만든다. 1066행의 기울기는 이제 틀이 맡고, 몸체의 z 회전은 0이 된다.
3. 3070행 아래에서 `marsAxis.updateTransform()`을 부른다. 이어서 장면의 공전 각도 `marsSceneLs = lsFromGeometry(marsAxis.axisWorld(v1), nodes.mars.holder.getWorldPosition(v2))`를 셈하고 `marsFrost.setEdges(capEdgeDeg(marsSceneLs, 'north'), capEdgeDeg(marsSceneLs, 'south'))`를 부른다. `v1`, `v2`는 미리 만든 벡터다. 태양이 원점에 있고 공전의 각운동량이 +y라서 이 식이 그대로 맞는다.
4. 1718행의 `camOffset(dirKey, d, p)`에 네 번째 인자 `up`(기본 +y)을 더한다. `observeBody()`의 2130행은 화성의 `'polar'`일 때만 `marsAxis.axisWorld()`를 넘긴다. 하이라이트 "극지방"이 실제 북극 위에서 내려다본다. 다른 천체와 다른 시점은 지금과 같다.
5. `__dbgState()`(3384행)에 `mars: { ls, subsolarLatDeg, northEdgeDeg, southEdgeDeg, axisWorld, frameMatrix, frost }`를 더한다. `subsolarLatDeg`는 자전축과 태양 방향의 내적의 asin이고, `frost`는 `marsFrost.getState()`다.
6. 장면의 기울기는 `TILTS.mars`의 25°를 그대로 쓴다. 수업의 25.19°와 0.19° 다르지만 장면에서는 구별되지 않는다. 극관의 끝은 기울기가 아니라 공전 각도로 정하므로 수업과 같은 식이다.

### 시험

`tests/axis-frame.test.js`에 다섯을 둔다. `app.js`는 DOM이 있어야 불러올 수 있으므로, 같은 부모-자식 순서(궤도 묶음, `holder`, 틀, 몸체)를 three.js로 다시 만들어 확인한다.

1. 궤도 각 0, 1, 2.5, 4 rad와 자전 각 0\~6 rad의 여러 조합에서, `updateTransform()` 뒤 몸체의 세계 +y가 `axisWorld()`와 1e-9 안에서 같다.
2. 그 방향과 세계 +y가 이루는 각이 기울기 25°와 1e-9° 안에서 같다.
3. `lsFromGeometry(axisWorld, holder의 세계 위치)`가 `90° + 궤도 각`(360° 나머지)과 1e-9° 안에서 같다.
4. 고치기 전의 방식(몸체에 z 기울기와 y 자전)을 넣으면 해가 수직으로 비추는 위도가 asin(sin 25° × cos s)이고, 위 표의 북위 25°, 적도, 남위 25°가 나온다. 고침이 왜 필요했는지를 남기는 시험이다.
5. `dispose()` 뒤 몸체가 `holder`로 돌아가고 z 회전이 25°로 돌아온다.

서리 층은 `tests/mars-frost.test.js`가 셰이더 밖의 규칙만 본다. `setEdges(80, 70)`이면 북쪽 값이 90(감춤), 남쪽이 70이고, `setEdges(55, 85)`이면 55와 90이다. 구의 반지름은 `radius × 1.004`이고 재질은 투명하며 깊이를 쓰지 않는다.

실제 장면은 브라우저 검수(MS-F)가 본다. `__seek(0)`에서 `__dbgState().mars.ls`가 90 ± 0.01, `northEdgeDeg`가 80, `southEdgeDeg`가 55이고, `__seek(31.5)`에서 `ls`가 271.4 ± 0.1, `northEdgeDeg`가 55다. 두 시각의 `axisWorld`는 1e-9 안에서 같다. 시계를 멈추고 "극지방" 하이라이트를 연 뒤, 화성에서 카메라로 가는 방향과 자전축이 이루는 각은 `__seek(0)`에서 17.5° ± 0.3°, `__seek(31.5)`에서 19.0° ± 0.3°다. `camOffset`의 `'polar'` 식(위 0.95, 옆 0.3, 태양 쪽 0.1)과 그때 해의 높이로 정해지는 각이다.

### 기준 캡처 갱신

화성의 자전축 방향과 서리 층이 달라지므로 고정 캡처(`?capture&t=3&solar=off`) 가운데 화성이 보이는 장면의 해시가 바뀐다. t = 3초의 공전 각도는 107.3°(북반구 여름)이고, 남반구에 남위 55°까지 서리가 덮인다.

1. W00에서 `scripts/mars-seasons-baseline-qa.mjs`로 네 장면(`home`, `mars`, `saturn`, `sun`)의 해시를 남긴다. 화성 장면은 `__views`에 없으므로 기준 커밋에도 있는 `__select('mars')`(3375행)로 연다. 두 번 찍어 같은지 본다.
2. 고친 뒤 네 장면을 다시 찍는다. `mars`는 반드시 바뀐다. `home`과 `sun`은 화성이 몇 화소라도 보이면 바뀔 수 있고, `saturn`은 바뀌면 안 된다.
3. 해시가 바뀐 장면에 화성이 실제로 보이는지 확인한다. 보이지 않는데 바뀌었으면 원인을 찾는다.
4. 바뀐 장면의 기준을 갱신하고, 인수 문서에 "장면, 이전 해시, 새 해시, 바뀐 까닭" 표를 남긴다.

### 함께 확인할 것

| 곳 | 무엇이 달라질 수 있나 | 할 일 |
| --- | --- | --- |
| 하이라이트 "극지방" | 카메라가 세계의 위가 아니라 실제 북극 위에서 본다. 북반구 가을과 겨울에는 북극 둘레가 밤이라 어둡다 | 여러 시각에서 사람이 눈으로 본다. 어떻게 할지는 남은 결정에 적었다 |
| 포보스와 데이모스 | 두 위성의 궤도 묶음은 `holder`에 붙어 있어(1162행) 이 고침과 상관없다 | 화성 장면에서 두 위성이 지금처럼 도는지 본다 |
| 탐사 화면의 3D 비행 | `flightAdapter.ts`는 천체를 기울이지 않는다. 이 고침과 상관없다 | 할 일 없음 |
| 달 수업의 기준 캡처 | `docs/qa/moon-phases/baseline/report.json`의 `home` 해시가 바뀔 수 있다 | 달 기준은 그대로 두고, 바뀌었으면 인수 문서에 까닭을 적는다 |

화성의 밝은 쪽은 고치기 전과 같다. 빛은 해의 자리에서 오고, 고치는 것은 자전축의 방향과 서리 층뿐이다.

## 개발 순서

작업 하나가 검토 한 번 분량이다. 앞 작업의 완료 조건을 채운 뒤 다음으로 넘어간다. 작업마다 `npm run check`(Node 시험, vitest, 타입 검사, 빌드)가 통과해야 한다.

| 작업 | 단계 | 하는 일 | 완료 조건 |
| --- | --- | --- | --- |
| W00 | 준비 | 기준 확보 | 기존 검사, 기존 브라우저 검수, 고정 캡처 해시가 고치기 전 상태에서 통과한다 |
| W01 | 준비 | 공통 모형 | `tests/mars.test.js`의 11묶음이 통과한다 |
| W10 | 1 | 수업의 계산과 기록 계약 | `marsSeasons.test.ts`가 통과한다 |
| W11 | 1 | 수업 등록과 진입 | 카드의 다른 수업 단추와 장비 단추에서 수업 뼈대까지 들어가고 돌아온다. 기록 한 건이 일지에 생긴다 |
| W12 | 1 | 수업 화면 | 장면 단추 여섯과 오늘로에서 그림과 값이 "솔별 값" 표와 같다 |
| W13 | 1 | 미션과 일지 카드 | 193.4솔과 514.7솔 기록으로 미션이 완료된다 |
| W14 | 1 | 1단계 검수 | MS-A-01\~17이 통과한다 |
| W20 | 2 | 비행 장면의 자전축과 서리 | MS-F-01\~06이 통과하고 기준 캡처 갱신 표가 있다 |
| W30 | 마무리 | 통합 인수 | 인수 문서와 검수 보고가 저장소에 있다 |

### W00 · 기준 확보

- 작업 가지는 단계마다 따로 둔다. `mars-seasons-stage1`, `mars-seasons-stage2`다.
- 고치기 전 상태에서 `npm run check`가 통과하는지 보고 Node와 vitest의 시험 수를 적는다. 달 수업 인수 문서(`docs/moon-phases-acceptance.ko.md`)의 마지막 값은 Node 207, vitest 148이다.
- `scripts/mars-seasons-baseline-qa.mjs`를 만들고 네 장면(`home`, `mars`, `saturn`, `sun`)의 해시를 구해 둔다. 뒤 작업의 회귀 검사는 같은 기기와 브라우저에서 구한 이 값과 견준다.
- `scripts/panel-ux-browser-qa.mjs`, `scripts/exploration-browser-qa.mjs`, `scripts/mars-sunset-browser-qa.mjs`가 고치기 전 상태에서 통과하는지 본다.
- **완료 조건.** 결과를 `docs/qa/mars-seasons/baseline/report.json`에 남긴다.

### W01 · 공통 모형

- `src/mars.js`를 화성 모형 절의 기준 구현대로 만들고 `src/mars.d.ts`를 붙인다. 코드 블록을 그대로 옮긴다.
- `tests/mars.test.js`를 검수 시나리오 절의 11묶음으로 쓴다.
- **완료 조건.** `npm test`가 통과한다. 아직 어디서도 이 모듈을 쓰지 않으므로 화면은 그대로다.

### W10 · 수업의 계산과 기록 계약

- `marsSeasons.ts`: 장면 솔 `MARS_SEASON_STEPS`, `snapMarsSol()`, `nextMarsStepSol()`, `advanceMarsSol()`, 궤도 그림의 `sunPoint()`·`orbitPoint()`·`orbitPath()`, 옆모습의 `capPath()`, 계절 띠의 x 함수, 기록 계약의 함수, 글자 함수.
- `types.ts`: `Measurement`에 `marsSeasons?: MarsSeasonsMeasurement` 칸을 더한다. 측정값 함수가 이 칸을 채우므로 이 작업에서 함께 한다.
- `mars-seasons-texts.ts`: 화면 문구 절의 문구.
- `marsSeasons.test.ts`: 검수 시나리오 절의 일곱 묶음.
- **완료 조건.** 새 시험이 통과한다.

### W11 · 수업 등록과 진입

- `MarsSeasonsPanel.tsx`의 뼈대를 먼저 만든다. 대화상자 틀, 제목, 오늘의 화성 한 줄, 솔 손잡이, 상태 한 줄, 기록 단추, 돌아가기까지다. 그림과 재생은 W12에서 넣는다. 화면보다 등록을 먼저 해서, 작업이 끝날 때마다 수업에 들어가 직접 볼 수 있게 한다.
- `catalog.ts`의 자료 카드, `journal.ts`의 묶음 판, `activity-routing.ts`와 그 시험, `InstrumentPanel.tsx`를 고친다.
- `ExplorationScreen.tsx`는 코드 구조 절 목록의 1\~7번, 9번의 앞 절반(닫기 사슬), 10\~12번을 한다. 미션에 딸린 것(8번, 9번의 뒤 절반)은 W13에서 한다. 그때까지 패널의 `onJournal`은 일지만 연다.
- **완료 조건.** 화성 관측 카드의 "화성의 계절 보기"에서 수업까지 한 번에 들어간다. Esc로 나오면 그 단추에 포커스가 돌아온다. 추천 단추는 여전히 노을 수업을 연다. 기록 단추를 누르면 일지에 한 건이 생긴다.

### W12 · 수업 화면

- `marsSeasonsSvg.tsx`: 궤도 그림, 옆에서 본 화성, 계절 띠 둘.
- `MarsSeasonsPanel.tsx`: 보기 셋, 오늘로, 재생과 다음 장면, 장면 단추, 동작 줄이기, 미션 단추의 조건 표시, 과학 설명.
- `marsSeasons.css`: 화면 크기별 배치.
- `src/data.js` 83행: 화성 `facts`에 계절 한 줄.
- **완료 조건.** 장면 단추 여섯과 오늘로를 눌렀을 때 그림과 값이 "솔별 값" 표와 같다. 네 화면 크기에서 배치 표대로 놓인다.

### W13 · 미션과 일지 카드

- `types.ts`의 `MissionId`에 `'mars-seasons'`를 더한다. 미션 문구(`MISSION_COPY`), 판정(`conditions`), `missions.test.ts`의 `pairs`가 같은 작업에 있어야 타입 검사가 통과한다.
- `marsSeasonsComparison.ts`와 그 시험, `missions.ts`, `journal-texts.ts`, `MarsSeasonsJournalCards.tsx`, `JournalPanel.tsx`.
- `ExplorationScreen.tsx`: 목록의 8번과 9번의 뒤 절반을 넣고, 패널의 `onJournal`이 `mars-seasons` 미션을 열게 한다.
- **완료 조건.** 193.4솔과 514.7솔, 151.1솔과 485.4솔로 완료된다. 63.6솔과 0솔은 `marsSeasonsContrast`다. 틀린 보기 둘에서 각각의 되짚기 문구가 나온다.

### W14 · 1단계 검수

- `scripts/mars-seasons-browser-qa.mjs`로 MS-A-01\~17을 돌린다. 결과는 `docs/qa/mars-seasons/stage1/report.json`과 화면 갈무리로 남긴다.
- 기존 검수(`panel-ux`, `exploration`, `rulebook`, `mars-sunset`)를 다시 돌린다.
- 고정 캡처 네 장면의 해시가 W00과 같은지 본다. 1단계는 비행 장면을 건드리지 않으므로 모두 같아야 한다.
- **완료 조건.** 네 화면 크기에서 모두 통과한다. 여기까지가 따로 내보낼 수 있는 1단계다.

### W20 · 비행 장면의 자전축과 서리

- 가지 `mars-seasons-stage2`에서 한다.
- `src/axis-frame.js`, `src/mars-frost.js`와 선언 파일, `src/app.js`의 다섯 곳, `tests/axis-frame.test.js`, `tests/mars-frost.test.js`, `scripts/mars-seasons-flight-qa.mjs`.
- 비행 장면 고침 절의 기준 캡처 갱신 절차를 따른다.
- **완료 조건.** MS-F-01\~06이 통과하고, "장면, 이전 해시, 새 해시, 바뀐 까닭" 표가 인수 문서에 있다.

### W30 · 통합 인수

- 이 문서를 `docs/mars-seasons-design.ko.md`로 저장소에 넣는다. 개발하며 바뀐 결정은 판 기록에 남긴다.
- `docs/mars-seasons-acceptance.ko.md`에 단계별 검수 결과, 시험 수의 변화, 기준 캡처 표, 사람이 확인한 항목, 남은 결정을 적는다.
- **완료 조건.** 두 문서와 `docs/qa/mars-seasons/`의 보고가 저장소에 있다.

## 검수 시나리오

검수는 네 층이다. 모형 시험 11묶음(Node), 수업 시험 일곱 묶음(vitest), 브라우저 검수 MS-A-01\~17(1단계)과 MS-F-01\~06(2단계), 그리고 사람이 눈으로 보는 항목이다.

### 단위 시험

`tests/mars.test.js`는 아래 코드 그대로다. 이 문서의 기준 구현과 함께 옮겨 `node --test tests/*.test.js`로 돌리면 11개가 모두 통과한다.

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/mars.js';

const near = (actual, expected, tolerance, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≠ ${expected} (±${tolerance})`);
const at = iso => Date.parse(iso);

test('1. 계절의 길이: 화성은 봄이 가장 길고 가을이 가장 짧다', () => {
  assert.equal(M.MARS_MODEL_VERSION, 'mars-v1');
  [193.312, 178.586, 142.709, 153.994].forEach((v, i) => near(M.MARS_SEASON_SOLS[i], v, 0.0005, '화성 계절 ' + i));
  near(M.MARS_SEASON_SOLS.reduce((a, b) => a + b), M.MARS_YEAR_SOLS, 1e-9, '합');
  [0, 193.312, 371.898, 514.606].forEach((v, i) => near(M.SEASON_START_SOLS[i], v, 0.0005, '시작 ' + i));
  [92.757, 93.648, 89.843, 88.994].forEach((v, i) => near(M.EARTH_SEASON_DAYS[i], v, 0.0005, '지구 계절 ' + i));
});

test('2. LMD 표의 열두 구간과 0.1솔 안에서 같다', () => {
  const lmd = [61.2, 65.4, 66.7, 64.5, 59.7, 54.4, 49.7, 46.9, 46.1, 47.4, 50.9, 55.7];
  let start = 0;
  lmd.forEach((v, i) => {
    const end = i === 11 ? M.MARS_YEAR_SOLS : M.solAtLs(30 * (i + 1));
    near(end - start, v, 0.1, `${30 * i}~${30 * (i + 1)}°`);
    start = end;
  });
});

test('3. 솔과 공전 각도는 서로 되돌아간다', () => {
  near(M.marsLs(0), 0, 1e-9);
  near(M.marsLs(M.MARS_YEAR_SOLS), 0, 1e-9);
  near(M.marsLs(-10), M.marsLs(M.MARS_YEAR_SOLS - 10), 1e-9, '음수 솔');
  for (let s = 0; s < M.MARS_YEAR_SOLS; s += 7.3) near(M.solAtLs(M.marsLs(s)), s, 1e-8, 'sol ' + s);
  near(M.solAtLs(M.LS_PERIHELION_DEG), 485.39, 0.005, '근일점');
  near(M.solAtLs(M.LS_APHELION_DEG), 151.09, 0.005, '원일점');
  assert.deepEqual([0, 89.999, 90, 179.999, 180, 270, 359.999, 360, -1].map(M.seasonIndex), [0, 0, 1, 1, 2, 3, 3, 0, 3]);
});

test('4. 거리, 햇빛, 빠르기: NSSDC 값과 맞는다', () => {
  near(M.sunDistanceKm(251) / 1e6, 206.642, 0.001, '근일점 거리');
  near(M.sunDistanceKm(71) / 1e6, 249.270, 0.001, '원일점 거리');
  near(M.sunlightRatio(251) / M.sunlightRatio(71), 1.4551, 0.0001, '햇빛 비');
  near(M.sunlightRatio(251) * M.MARS_IRRADIANCE_W_M2, 713, 0.5, '근일점 W/m²');
  near(M.sunlightRatio(71) * M.MARS_IRRADIANCE_W_M2, 490, 0.5, '원일점 W/m²');
  near(M.orbitSpeedKmS(251), 26.50, 0.005, '근일점 빠르기');
  near(M.orbitSpeedKmS(71), 21.97, 0.005, '원일점 빠르기');
});

test('5. 해가 수직으로 비추는 위도와 극야', () => {
  near(M.subsolarLatitudeDeg(0), 0, 1e-12);
  near(M.subsolarLatitudeDeg(90), 25.19, 1e-9);
  near(M.subsolarLatitudeDeg(270), -25.19, 1e-9);
  near(M.subsolarLatitudeDeg(71), 23.73, 0.005);
  near(M.polarNightEdgeDeg(90), 64.81, 1e-9);
  near(M.polarNightEdgeDeg(180), 90, 1e-9);
});

test('6. 극관 모형: 늦겨울 55°, 여름에는 남는 극관', () => {
  const north = [55, 63.333, 71.667, 80, 80, 80, 80, 71.667, 63.333, 55, 55, 55];
  const south = [85, 75, 65, 55, 55, 55, 55, 65, 75, 85, 85, 85];
  for (let i = 0; i < 12; i++) {
    near(M.capEdgeDeg(30 * i, 'north'), north[i], 0.001, 'N ' + 30 * i);
    near(M.capEdgeDeg(30 * i, 'south'), south[i], 0.001, 'S ' + 30 * i);
  }
  near(M.capEdgeDeg(360, 'north'), 55, 1e-12);
  near(M.capEdgeDeg(-90, 'south'), 85, 1e-12);
});

test('7. 극관 모형은 관측 사진의 가장자리와 2° 안에서 맞는다', () => {
  near(M.capEdgeDeg(M.marsLsAtTime(at('1996-10-11T12:00:00Z')), 'north'), 60, 2, 'HST 1996년 10월');
  near(M.capEdgeDeg(M.marsLsAtTime(at('1997-01-01T12:00:00Z')), 'north'), 70, 2, 'HST 1997년 1월');
  near(M.capEdgeDeg(M.marsLsAtTime(at('1997-03-30T00:00:00Z')), 'north'), 80, 0, 'HST 1997년 3월');
  near(M.capEdgeDeg(M.marsLsAtTime(at('1999-07-15T00:00:00Z')), 'south'), 57, 2, 'MGS 1999년 7월');
});

test('8. Mars24 알고리즘: 계산 예와 ALPO 표', () => {
  near(M.marsLsAtTime(947116800000), 277.18758, 0.0002, '2000-01-06 예');
  near(M.marsLsAtTime(at('2027-02-19T15:45:00Z')), 65.4, 0.05, '2027년 충');
  near(M.marsLsAtTime(at('2027-03-02T00:00:00Z')), 70, 0.2, '원일점');
  near(M.marsLsAtTime(at('2027-04-17T00:00:00Z')), 90, 0.1, '북반구 하지');
  near(M.marsLsAtTime(at('2027-06-29T00:00:00Z')), 123.2, 0.1);
  near(M.marsLsAtTime(at('1999-08-02T00:00:00Z')), 180, 1, '남반구 춘분(1999)');
});

test('9. 오늘의 화성: 2026년 12월 5일 0시(한국 시각)', () => {
  const today = M.marsToday(at('2026-12-04T15:00:00Z'));
  near(today.ls, 31.12, 0.01);
  assert.equal(today.season, 0);
  near(today.sol, 63.56, 0.01);
  assert.equal(today.next.season, 1);
  assert.equal(new Date(today.next.millis + 9 * 3600e3).toISOString().slice(0, 10), '2027-04-17');
  const changes = [];
  let t = today.next.millis + 60000;
  for (let i = 0; i < 3; i++) { const n = M.nextSeasonChange(t); changes.push(new Date(n.millis + 9 * 3600e3).toISOString().slice(0, 10)); t = n.millis + 60000; }
  assert.deepEqual(changes, ['2027-10-17', '2028-03-12', '2028-08-17']);
});

test('10. 비행 장면의 기하: 북극이 −X로 기울면 +X에서 북반구 하지', () => {
  const e = 25 * Math.PI / 180, axis = { x: -Math.sin(e), y: Math.cos(e), z: 0 };
  near(M.lsFromGeometry(axis, { x: 0, y: 0, z: 1 }), 0, 1e-9);
  near(M.lsFromGeometry(axis, { x: 2, y: 0, z: 0 }), 90, 1e-9);
  near(M.lsFromGeometry(axis, { x: 0, y: 0, z: -3 }), 180, 1e-9);
  near(M.lsFromGeometry(axis, { x: -1, y: 0, z: 0 }), 270, 1e-9);
});

test('11. 표본은 솔 하나로 정해지고 JSON을 거쳐도 같다', () => {
  assert.equal(M.marsSeasonSample(514.6).seasonId, 'north-autumn');
  const s = M.marsSeasonSample(520);
  assert.equal(s.seasonId, 'north-winter');
  near(s.northCapEdgeDeg, 55, 1e-12);
  near(s.southCapEdgeDeg, 85, 1e-12);
  near(s.seasonElapsedSols, 520 - 514.606, 0.001);
  near(M.marsSeasonSample(M.MARS_YEAR_SOLS).seasonElapsedSols, 0, 1e-9);
  assert.deepEqual(JSON.parse(JSON.stringify(M.marsSeasonSample(123.4))), M.marsSeasonSample(123.4));
});
```

`marsSeasons.test.ts`의 일곱 묶음이다.

| 묶음 | 확인하는 것 |
| --- | --- |
| 장면 솔 | `MARS_SEASON_STEPS`가 `[0, 151.1, 193.4, 371.9, 485.4, 514.7]`이고, 그 일의 솔(0, 151.09, 193.31, 371.90, 485.39, 514.61)을 `Math.ceil(솔 × 10 − 1e-9) ÷ 10`으로 올림한 값과 같다(0은 0). 하지 장면의 계절은 `'north-summer'`, 동지 장면은 `'north-winter'`다 |
| 손잡이와 재생 | `snapMarsSol(63.64)`는 63.6, 음수는 0, 668.6을 넘으면 668.6, 숫자가 아니면 0이다. 30, 60, 120Hz로 0솔에서 재생하면 모두 151.1솔에서 멈추고 걸린 시간이 7.555초다. 5초짜리 프레임도 2솔만 나아간다. `nextMarsStepSol(514.7)`과 `nextMarsStepSol(600)`은 668.6이다 |
| 궤도 그림 | `sunPoint()`가 (146.59, 159.90)이다. 1° 간격의 모든 Ls에서 `orbitPoint(Ls)`와 태양 사이 거리가 112 × (1 − e²) ÷ (1 + e cos(Ls − 251°))와 1e-9 안에서 같고, Ls 251°가 가장 가깝고 71°가 가장 멀다. Ls 90°의 점은 태양 바로 위다. 30솔 점은 23개다 |
| 옆모습 | `capPath(60, 'north', 0)`의 호 가운데 점이 (75, 25)다. δ = 25.19°일 때 북극점은 (53.72, 29.75)다. 카드 크기 `{cx: 60, cy: 60, r: 44}`를 넣으면 같은 모양이 0.88배로 줄어 옮겨진다. 남는 극관과 0.05° 안이면 서리 경로가 없다 |
| 계절 띠 | 화성의 네 칸(x/폭)이 16.00/83.27, 99.27/76.93, 176.20/61.47, 237.67/66.33이고 폭의 합이 288이다. 지구는 16.00/73.14, 89.14/73.84, 162.98/70.84, 233.83/70.17이다. 63.6솔의 표시는 화성 띠에서 x 43.40, 지구 띠에서 x 40.94다 |
| 글자 | `formatKm(206642114)`은 "2억 664만 km", `formatLat(-0.001)`은 "적도", `formatCapEdge(79.9996, 'north')`는 "북위 80.0° · 남는 극관", `formatSpeed(22.544)`는 "초속 22.5 km"다. 63.6솔의 상태 한 줄이 보기 셋에서 화면과 조작 절의 예와 글자 하나까지 같다 |
| 기록 계약 | 63.6솔의 측정값이 Ls 31.1423, 북극관 63.6506, 남극관 74.6192, 해가 수직인 위도 12.7159, 거리 243,435,551 km, 빠르기 22.544이다. JSON으로 저장했다 읽어도 통과한다. 63.65, 668.7, −0.1은 `null`이다. 북극관 끝을 1e-6 바꾸거나 거리를 1 km 바꾸거나 `season`이나 모형 판을 바꾸면 거절한다. `marsEvidenceCount()`는 기록 없음 0, \[63.6\] 1, \[63.6, 0\] 1, \[151.1, 485.4\] 2, \[193.4, 371.9\] 1이다 |

그 밖의 시험이다.

- `marsSeasonsComparison.test.ts`: 판정표의 세 조건마다 통과와 거절 한 쌍씩, 그리고 기록 절의 여섯 쌍. `suggestedMarsSeasonRecords()`가 차가 가장 큰 쌍을 고르고, 차가 10° 미만뿐이면 `null`이다. 화성 노을 기록은 `marsSeasonsOf()`가 `null`이다. `validateMission('mars-seasons', …)`이 보기 0, 1, 2에 각각의 문구를 돌려준다.
- `activity-routing.test.ts`: `otherLessons('mars')`는 하나, 나머지 천체는 빈 배열이다. 추천 목록의 수업 천체는 그대로 여섯이다.
- `missions.test.ts`: `pairs`의 `'mars-seasons'` 쌍이 양쪽 순서로 통과하고, 같은 id 두 개와 틀린 해석을 거절한다.
- `tests/axis-frame.test.js`, `tests/mars-frost.test.js`: 2단계의 시험.

### 1단계 브라우저 검수

`scripts/mars-seasons-browser-qa.mjs`가 390×844, 320×568, 844×390, 1440×900에서 돌린다. 시간대는 `Asia/Seoul`, 시계는 `page.clock.setFixedTime('2026-12-05T00:00:00+09:00')`로 고정한다. 값은 패널의 `data-*` 속성에서 읽는다. 그림 부품은 다음 이름으로 찾고, 그림과 일지 카드는 이 이름을 단다. 서리 경로 `data-testid="mars-seasons-north-frost"`와 `"mars-seasons-south-frost"`, 30솔 점 `class="mars-seasons-dot"`, 일지 카드 `data-testid="journal-mars-season"`.

| 번호 | 하는 일 | 합격 기준 |
| --- | --- | --- |
| MS-A-01 | 일반 비행에서 화성을 고르고 관측 카드의 `lesson-mars-seasons`를 누른다 | 탐사 화면을 거쳐 `mars-seasons-panel`이 열린다. `data-view="caps"`, `data-sol="63.6"`, `data-season="north-spring"`, `data-playing="false"`. `mars-seasons-today`에 "2027년 4월 17일"이 있다 |
| MS-A-02 | Esc를 누른 뒤 추천 단추를 누른다 | 패널이 닫히고 `lesson-mars-seasons`에 포커스가 간다. 비행이 다시 움직인다. 추천 단추는 `mars-sunset-panel`을 연다 |
| MS-A-03 | 장비 패널에서 화성과 광학 카메라를 고르고 `mars-seasons-enter`를 누른 뒤 돌아간다 | 누른 단추에 포커스가 돌아온다. `mars-sunset-enter`도 그대로 있다 |
| MS-A-04 | 장면 단추 여섯 개를 차례로 누른다 | `data-sol`이 0.0, 151.1, 193.4, 371.9, 485.4, 514.7. `data-north`가 55.0000, 74.7234, 80.0000, 79.9996, 60.2761, 55.0000, `data-south`가 85.0000, 61.3319, 55.0000, 55.0004, 78.6687, 85.0000(±0.0001). `data-season`이 봄, 봄, 여름, 가을, 가을, 겨울이다 |
| MS-A-05 | 0솔에서 재생을 누른다 | 7.0\~8.8초 뒤 151.1솔에서 멈춘다. 다시 누르면 193.4솔에서 멈춘다. 재생 중에는 상태 한 줄을 낭독하지 않는다 |
| MS-A-06 | 재생 중에 재생 단추를 다시 누른다 | 멈추고 `data-sol`이 0.1솔 눈금이다 |
| MS-A-07 | 동지(514.7솔)에서 재생을 누른다 | 668.6솔에서 멈추고 단추가 "처음부터"가 된다. 누르면 0솔에서 151.1솔까지 간다 |
| MS-A-08 | 63.6솔에서 손잡이에 오른쪽 화살표, Page Up, End, Home을 차례로 누른다 | `data-sol`이 64.6, 94.6, 668.6, 0.0이다. `aria-valuetext`가 상태 한 줄과 같다 |
| MS-A-09 | 솔을 옮긴 뒤 오늘로를 누른다. 시계를 2027-04-17 08:00(한국 시각)으로 바꿔 다시 연다 | 첫째는 `data-sol="63.6"`이고 `mars-seasons-today-go`가 `aria-pressed="true"`다. 둘째는 열자마자 `data-sol="193.4"`, 오늘 문구가 북반구의 여름이고 다음 바뀜이 "2027년 10월 17일"이다 |
| MS-A-10 | "극관" 보기에서 장면 여섯을 누른다 | 북쪽 서리 경로는 193.4솔과 371.9솔에서 없고 나머지 넷에서 있다. 남쪽 서리 경로는 0솔과 514.7솔에서 없다. 자전축 선이 세로와 이루는 각이 `data-subsolar`와 0.1° 안이다 |
| MS-A-11 | "계절 길이" 보기로 바꾼다 | 띠의 네 칸에 "봄 193.3솔", "여름 178.6솔", "가을 142.7솔", "겨울 154.0솔"이 있다. 30솔 점이 23개다. 솔과 재생은 바뀌지 않는다 |
| MS-A-12 | "지구와 견주기" 보기로 바꾼다 | 지구 띠에 "봄 92.8일", "여름 93.6일", "가을 89.8일", "겨울 89.0일"이 있다. 점선 지구 궤도의 반지름이 73.5 ± 0.1이다 |
| MS-A-13 | 하지(193.4솔)에서 기록하고, 같은 솔에서 한 번 더 누른다 | 일지에 "화성의 계절 · 193.4솔째 북반구 여름" 한 건이 생긴다. 두 번째에는 "이미 기록한 솔이에요. 다른 솔을 골라 보세요."가 나오고 건수가 그대로다 |
| MS-A-14 | 추분(371.9솔)을 기록하고 미션 단추를 누른 뒤, 동지(514.7솔)를 기록하고 다시 누른다 | 첫 번째에는 단추가 "미션 풀기 (기록 1/2)"이고 일지가 열리지 않는다. 두 번째에는 일지의 미션이 열리고 하지와 동지의 기록이 미리 골라져 있다. 비교 칸에 `journal-mars-season` 카드 둘이 솔 순서로 놓인다 |
| MS-A-15 | 미션에서 보기 0, 2, 1을 차례로 고른다 | 거리 되짚기, 물 되짚기, 완료와 해설이 차례로 나온다. 새로 고침 뒤에도 완료다 |
| MS-A-16 | 일지의 "화성의 계절 기록하기"를 수업 밖과 수업 안에서 각각 누른다 | 밖에서는 수업이 열린다. 안에서는 일지만 닫히고 수업의 솔과 보기가 그대로다 |
| MS-A-17 | 네 화면 크기와 동작 줄이기에서 연다 | 가로 넘침이 없다. 누를 것은 44px 이상이다. 세로 화면 둘에서 궤도 그림과 손잡이가 함께 보인다. 동작 줄이기에서는 `mars-seasons-next`가 놓이고, 514.7솔에서 두 번 누르면 668.6솔과 0솔이다 |

### 2단계 검수

`scripts/mars-seasons-flight-qa.mjs`가 1440×900에서 돌린다. 장면의 시계는 멈추고 `__seek()`으로 옮긴다.

| 번호 | 하는 일 | 합격 기준 |
| --- | --- | --- |
| MS-F-01 | `npm run check` | `axis-frame.test.js`의 다섯과 `mars-frost.test.js`가 통과한다 |
| MS-F-02 | `__seek(0)`, `__seek(15.75)`, `__seek(31.5)` 뒤 `__dbgState().mars`를 읽는다 | `ls`가 90.0, 180.7, 271.4(±0.1). `northEdgeDeg`가 80.0, 79.8, 55.0, `southEdgeDeg`가 55.0, 55.2, 85.0(±0.1). 세 `axisWorld`가 1e-9 안에서 같다 |
| MS-F-03 | 공전만 멈춘 채 시간을 보내고, 자전만 멈춘 채 시간을 보낸다 | 앞에서는 `ls`와 서리 끝이 바뀌지 않는다. 뒤에서는 `ls`가 늘고 `axisWorld`는 그대로다 |
| MS-F-04 | "극지방" 하이라이트를 연다 | 화성에서 카메라로 가는 방향과 자전축의 각이 `__seek(0)`에서 17.5° ± 0.3°, `__seek(31.5)`에서 19.0° ± 0.3°다 |
| MS-F-05 | 고정 캡처 네 장면의 해시를 구한다 | 토성은 W00과 같다. 화성과 바뀐 다른 장면은 바뀐 까닭이 표에 있다 |
| MS-F-06 | `scripts/exploration-browser-qa.mjs`, `scripts/panel-ux-browser-qa.mjs`, MS-A-04를 다시 돌린다 | 탐사 화면과 수업은 고치기 전과 같다 |

### 사람이 눈으로 볼 것

- [ ] 궤도가 원처럼 보여도, 태양이 한가운데에서 비켜난 것과 30솔 점 간격의 차이가 눈에 띈다.
- [ ] 옆에서 본 화성에서 극관이 "커졌다 작아진다"로 읽히고, 계절 서리와 남는 극관의 두 색이 구별된다.
- [ ] 궤도 그림의 북극 화살표가 늘 아래를 가리키는 것이 "자전축의 방향은 바뀌지 않는다"로 읽힌다.
- [ ] 1초에 20솔인 재생이 답답하거나 급하지 않다. 한 장면은 2\~9초다.
- [ ] 오늘의 화성 한 줄이 실제 날짜와 맞는다. ALPO 표나 Mars24 프로그램의 Ls와 한 번 견준다.
- [ ] 320×568에서 그림 안의 글자가 읽힌다.
- [ ] 안내 문구와 미션의 보기가 초등 고학년이 읽기에 어렵지 않다. 보기 셋의 길이가 비슷해서 길이로 정답이 드러나지 않는다.
- [ ] 2단계: 일반 비행에서 화성을 오래 보면 자전축이 흔들리지 않고, 북쪽과 남쪽의 서리가 공전에 따라 번갈아 넓어진다.
- [ ] 2단계: "극지방" 하이라이트에서 극관이 가운데에 보인다. 북반구 가을과 겨울에 북극이 어두운 것이 어색하지 않은지 본다.

## 화면 문구

탐사 수업의 말투는 해요체다. 수업 패널의 문구는 `mars-seasons-texts.ts`의 `MARS_SEASONS_TEXT`에, 미션과 일지의 문구는 `journal-texts.ts`에 모은다. `{ }` 안은 값이 들어가는 자리다.

### 패널에 늘 보이는 글자

| 자리 | 글자 |
| --- | --- |
| 제목과 부제 | 화성의 계절과 극관 · 교육용 모형 · 타원 궤도, 자전축 25.19° |
| 머리줄 단추 | 과학 설명 |
| 보기 단추 | 극관, 계절 길이, 지구와 견주기 |
| 오늘의 화성 | 오늘 화성은 {북반구의 봄}이에요. {2027년 4월 17일}에 {여름}이 시작돼요. / 단추 "오늘로" |
| 궤도 그림 안 | 태양, 화성, 춘분, 하지, 추분, 동지, 가장 가까운 곳, 가장 먼 곳, 지구 궤도(같은 축척), {2억 4,344만 km} |
| 궤도 그림 아래 | 북쪽에서 내려다본 그림 · 행성의 크기는 실제 비율이 아님 |
| 옆에서 본 화성 안 | 북, 남 |
| 범례 | 계절 서리(이산화탄소), 남는 극관(북쪽은 물 얼음, 남쪽은 이산화탄소 얼음), 해가 수직으로 비추는 곳, 자전축 |
| 보조 창 아래 | 옆에서 본 화성 · 햇빛은 왼쪽에서 / 칸의 폭은 계절의 길이 / 띠의 전체 폭은 각 행성의 한 해 |
| 계절 띠 안 | 화성의 한 해 668.6솔 · 봄 {193.3}솔, 여름 {178.6}솔, 가을 {142.7}솔, 겨울 {154.0}솔 / 지구의 한 해 365.2일 · 봄 {92.8}일, 여름 {93.6}일, 가을 {89.8}일, 겨울 {89.0}일 |
| 재생 단추 | 재생 / 일시정지 / 처음부터 / 다음 장면 |
| 장면 단추 | 춘분, 가장 먼 곳, 하지, 추분, 가장 가까운 곳, 동지 |
| 솔 | {63.6}솔째 |
| 조작 단추 | 이 솔 기록하기(저장하는 동안 "저장 중…"), 미션 풀기, 미션 풀기 (기록 {1}/2), 관측일지 열기 |

오늘 문구의 계절은 "북반구의 봄·여름·가을·겨울"이고, 뒤의 계절은 그다음 계절(여름·가을·겨울·봄)이다. "가장 가까운 곳"과 "가장 먼 곳"은 태양에서의 거리다. 근일점, 원일점, Ls라는 말은 화면에 쓰지 않는다.

값 네 줄의 이름과 값이다. 값은 63.6솔의 예다.

| 보기 | 이름 | 값 |
| --- | --- | --- |
| 극관 | 계절 | {북반구 봄} · {남반구 가을} |
| 극관 | 해가 수직으로 비추는 곳 | {북위 12.7°}. 0.05° 안이면 "적도" |
| 극관 | 북극관 끝 | {북위 63.7°}. 남는 극관이면 "북위 80.0° · 남는 극관" |
| 극관 | 남극관 끝 | {남위 74.6°} |
| 계절 길이 | 계절 | {북반구 봄} |
| 계절 길이 | 이 계절에서 지난 솔 | {63.6} / {193.3}솔 |
| 계절 길이 | 태양까지 | {2억 4,344만} km |
| 계절 길이 | 공전 빠르기 | 초속 {22.5} km |
| 지구와 견주기 | 화성의 가장 긴 계절 | 북반구 봄 193.3솔 |
| 지구와 견주기 | 화성의 가장 짧은 계절 | 북반구 가을 142.7솔 |
| 지구와 견주기 | 지구의 가장 긴 계절 | 북반구 여름 93.6일 |
| 지구와 견주기 | 지구의 가장 짧은 계절 | 북반구 겨울 89.0일 |

### 안내 문구

아래는 보기와 계절에 따라 하나만 보인다.

| 보기 | 조건 | 문구 |
| --- | --- | --- |
| 극관 | 북반구 봄 | 북극에 다시 햇빛이 들어요. 계절 서리가 기체로 돌아가며 북극관이 줄어들어요. |
| 극관 | 북반구 여름 | 북쪽의 계절 서리는 모두 사라지고 물 얼음 극관만 남았어요. 지금 남반구는 겨울이라 남극관이 가장 넓어요. |
| 극관 | 북반구 가을 | 북극 둘레에 밤이 길어지며 서리가 다시 쌓여요. 태양에 가장 가까운 곳을 지나는데도 북극관은 커져요. |
| 극관 | 북반구 겨울 | 북반구가 태양 반대쪽으로 기울어 북극 둘레에 햇빛이 들지 않아요. 공기 속 이산화탄소가 얼어 북극관이 가장 넓어요. |
| 계절 길이 | 모든 솔 | 궤도의 점은 30솔마다 찍었어요. 태양에 가까운 쪽에서는 화성이 빨라 점 사이가 넓고, 먼 쪽에서는 점이 촘촘해요. |
| 지구와 견주기 | 모든 솔 | 지구 궤도는 원에 가까워 네 계절이 89\~94일로 비슷해요. 화성은 궤도가 더 찌그러져 가장 긴 봄이 가장 짧은 가을보다 51솔 길어요. |

값 네 줄 아래의 도움말이다.

| 보기 | 문구 |
| --- | --- |
| 극관 | 극관 끝은 서리가 덮은 가장 낮은 위도예요. 끝 위도의 수가 작을수록 극관이 넓어요. |
| 계절 길이 | 태양에 가장 가까울 때 초속 26.5 km, 가장 멀 때 초속 22.0 km로 움직여요. |
| 지구와 견주기 | 가장 긴 계절은 가장 짧은 계절의 화성 1.35배, 지구 1.05배예요. |

### 상태 한 줄과 낭독 문장

| 보기 | 상태 한 줄 | 낭독 문장 |
| --- | --- | --- |
| 극관 | {63.6}솔째 · {북반구 봄} · 북극관 북위 {63.7}°까지 | {63.6}솔째, {북반구 봄}. 해가 {북위 12.7도}를 수직으로 비춥니다. 북극관은 북위 {63.7}도까지, 남극관은 남위 {74.6}도까지 덮여 있습니다. |
| 계절 길이 | {63.6}솔째 · {북반구 봄} {63.6}/{193.3}솔 · 초속 {22.5} km | {63.6}솔째, {북반구 봄}이 시작된 지 {63.6}솔 지났습니다. 이 계절은 {193.3}솔 동안 이어집니다. 화성은 태양에서 {2억 4,344만} 킬로미터 떨어져 초속 {22.5}킬로미터로 움직입니다. |
| 지구와 견주기 | {63.6}솔째 · {북반구 봄} · 화성 {193.3}솔, 지구 {92.8}일 | {63.6}솔째, {북반구 봄}. 화성의 이 계절은 {193.3}솔, 지구의 같은 계절은 {92.8}일입니다. |

해가 적도를 비출 때는 낭독 문장을 "해가 적도를 수직으로 비춥니다."로 쓴다. 극관 끝이 남는 극관이면 "북극관은 남는 극관만 북위 80도까지 있습니다."처럼 쓴다.

### 알림 문구

| 때 | 문구 |
| --- | --- |
| 첫 기록을 저장했을 때 | 기록했어요. 북극관 크기가 뚜렷이 다른 때를 하나 더 기록하세요. |
| 기록이 둘 이상인데 미션 조건에 모자랄 때 | 기록했어요. 북극관 끝이 10° 이상 다른 때를 기록하면 미션을 풀 수 있어요. |
| 미션 조건을 채웠을 때 | 기록했어요. 이제 미션을 풀 수 있어요. |
| 기기에 저장하지 못했을 때 | 이 탭에서만 보관 중이에요. |
| 저장에 실패했을 때 | 저장하지 못했어요. 다시 시도해 주세요. |
| 같은 솔을 다시 기록하려 할 때 | 이미 기록한 솔이에요. 다른 솔을 골라 보세요. |
| 기록이 하나 이하인데 미션을 눌렀을 때 | 서로 다른 때의 기록 두 개가 필요해요. |
| 차가 모자란데 미션을 눌렀을 때 | 북극관 크기가 뚜렷이 다르도록, 북극관 끝이 10° 이상 다른 때를 하나 더 기록하세요. |
| 수업을 준비하는 동안 | 화성의 궤도와 극관을 준비하고 있어요. |

### 과학 설명

- **계절은 자전축의 기울기에서 와요.** 화성의 자전축은 25.19° 기울어 있고, 그 방향은 공전하는 동안 바뀌지 않아요. 북반구가 태양 쪽으로 기울면 북반구의 여름, 반대쪽으로 기울면 겨울이에요. 화성의 하루는 솔이라고 부르고, 24시간 39분 35초예요.
- **극관은 공기가 얼어서 커져요.** 가을과 겨울에 극 둘레는 햇빛이 들지 않는 밤이 이어지고, 공기의 30%쯤인 이산화탄소가 얼어 땅에 서리로 쌓여요. 봄에 햇빛이 돌아오면 서리가 다시 기체가 돼요. 여름에도 북쪽에는 물 얼음 극관이, 남쪽에는 작은 이산화탄소 얼음 극관이 남아요. 해가 들지 않는 극관은 땅의 온도를 재는 적외선 장비로 관측해요.
- **궤도가 찌그러져 계절 길이가 달라요.** 화성은 태양에 2억 664만 km까지 다가가고 2억 4,927만 km까지 멀어져요. 가까운 쪽을 지나는 북반구의 가을과 겨울은 빨리 지나가고, 먼 쪽의 봄과 여름은 길어요. 이 그림은 서리의 경계를 매끄러운 원으로 단순하게 그렸어요.

설명의 근거는 이렇다. 30%는 [JPL 동영상 "Mars: Dry Ice and Dunes"](https://www.jpl.nasa.gov/videos/mars-dry-ice-and-dunes/)(2013년 1월 24일)의 대본, 여름에 남는 두 극관은 [NASA 에임스 이산화탄소 순환](https://www.nasa.gov/mcmc-carbon-dioxide-cycle/), 적외선 관측은 [PIA22546](https://www.jpl.nasa.gov/images/pia22546-growth-and-retreat-of-the-co2-ice-at-the-martian-poles/)이다. PIA22546은 MGS의 TES(1999\~2006년)와 MRO의 MCS(2006\~2013년)가 잰 땅의 온도로 극관을 그렸고, 이산화탄소 얼음이 약 −125 °C라고 적는다.

### 미션과 일지

미션의 보기 셋은 길이를 비슷하게 맞춘다.

| 자리 | 문구 |
| --- | --- |
| 미션 제목 | 화성의 극관은 왜 커졌다 작아질까? |
| 미션 물음 | 북극관의 크기가 뚜렷이 다른 두 때를 기록하세요. 두 기록의 계절과 태양까지의 거리를 함께 견줘 보세요. 북극관이 커진 까닭은 무엇인가요? |
| 보기 0 | 화성이 태양에서 멀어져 햇빛이 약해질 때 북극관이 커졌다. |
| 보기 1 (정답) | 북반구가 태양 반대쪽으로 기울 때 이산화탄소가 얼어 북극관이 커졌다. |
| 보기 2 | 여름에 녹은 극관의 물이 겨울에 다시 얼어 북극관이 커졌다. |
| `marsSeasonsConditions` | 화성의 계절 수업의 기록이 필요해요. 수업에서 화성의 계절을 기록해 주세요. |
| `marsSeasonsPair` | 서로 다른 때의 기록 두 개를 고르세요. |
| `marsSeasonsContrast` | 북극관 크기가 뚜렷이 다르도록, 북극관 끝이 10° 이상 다른 때를 하나 더 기록하세요. |
| `marsSeasonsReviewDistance` | 두 기록의 태양까지 거리와 북극관 끝을 함께 보세요. 북극관은 태양에 가장 가까운 곳을 지난 북반구 겨울에 가장 컸고, 그때 남극관은 가장 작았어요. |
| `marsSeasonsReviewWater` | 북쪽의 물 얼음 극관은 여름에도 북위 80°까지 그대로 남아 있었어요. 가을과 겨울에 넓어진 부분은 공기 속 이산화탄소가 얼어 쌓인 서리예요. |
| `marsSeasonsExplain` | 자전축이 기울어 북반구가 태양 반대쪽을 향하면 북극 둘레에 햇빛이 들지 않아요. 그동안 공기의 이산화탄소가 얼어 쌓이면서 북극관이 넓어져요. |
| 일지에서 수업으로 가는 단추 (`marsSeasonsObserve`) | 화성의 계절 기록하기 |
| 기록의 이름 (`marsSeasonsRecord`) | 화성의 계절 · {63.6}솔째 {북반구 봄} |
| 카드 맨 아래 (`marsSeasonsCardFooter`) | 교육용 타원 궤도 모형 · 극관 끝은 학습용 근사 |

### 자료 카드와 그 밖의 문구

| 자리 | 문구 |
| --- | --- |
| `nssdc-mars`의 설명 | 화성의 궤도 긴반지름, 이심률, 자전축 기울기, 공전 주기를 담은 자료표. 모형의 상수로 쓴다. |
| `mars-seasons-lmd`의 설명 | 화성의 한 해 668.6솔을 공전 각도 30°씩 나눈 표. 계절의 길이와 태양에 가장 가깝고 먼 곳의 공전 각도를 맞춰 본다. |
| `mars-co2-cycle`의 설명 | 겨울 극에서 공기의 이산화탄소가 얼어 계절 극관이 되고, 봄에 다시 기체로 돌아가는 과정을 설명하는 자료. |
| `mars-north-cap-hubble`의 설명 | 허블 우주 망원경이 1996\~1997년 북반구의 봄 동안 북극관이 줄어드는 모습을 찍은 사진. 극관 모형의 봄 시간표를 맞춘 근거다. |
| `mars24-algorithm`의 설명 | 지구의 날짜와 시각에서 화성의 공전 각도를 계산하는 방법. "오늘의 화성"에 쓴다. |
| 관측 카드의 다른 수업 단추 위 작은 이름 | 다른 수업 |
| 관측 카드와 장비 패널의 단추 | 화성의 계절 보기 |
| 측정값의 요약 | 타원 궤도와 25.19° 기울기로 계산한 화성의 계절입니다. 극관의 끝은 사진 관측에 맞춘 학습용 근사입니다. |
| `src/data.js` 화성 `facts`에 더할 줄 | 계절: 자전축이 약 25° 기울어 생기고, 길이는 북반구 봄 약 193솔 · 가을 약 143솔 |

## 범위 밖과 남은 결정

### 이 설계가 하지 않는 것

| 항목 | 어디서 하나 |
| --- | --- |
| 포보스와 데이모스 | 보강안의 후보 B |
| 먼지 폭풍과 옅은 대기, 기압의 계절 변화 | 후보 C. 먼지 철(공전 각도 180°\~360°)은 `marsLs()`를 그대로 쓴다 |
| 올림포스 산과 마리너 계곡 | 후보 D |
| 화성이 뒤로 가는 까닭 | 후보 E. `marsLsAtTime()`과 지구 궤도 식을 이어 쓴다 |
| 극관의 실제 모양 | 모형은 위도 하나로 그린다. 남극관은 줄어들 때 비대칭이고 그 까닭은 아직 모른다([PIA22546 설명](https://science.nasa.gov/photojournal/growth-and-retreat-of-the-co2-ice-at-the-martian-poles/)) |
| 자전축 기울기의 긴 변화 | 다루지 않는다 |
| 화성 노을 수업 | 고치지 않는다 |
| 롤북의 새 쪽 | 롤북 항목에는 그림 파일이 따로 필요하다. 패널의 과학 설명으로 대신한다 |
| 탐사 화면의 3D 비행에 서리 넣기 | `flightAdapter.ts`는 천체를 기울이지 않는다. 기울기부터 넣어야 한다 |

### 위험과 대비

| 위험 | 대비 |
| --- | --- |
| 남극관만 보면 "멀어서 추우면 극관이 커진다"는 오해가 오히려 맞아 보인다. 남반구 겨울은 태양에서 먼 때다 | 미션은 북극관을 묻는다. 거리 되짚기 문구는 두 극관을 함께 보게 하고, 북반구 여름의 안내 문구는 남극관이 가장 넓다고 알린다 |
| 극관 모형은 위도 하나와 곧은 시간표로 단순화했다. 실제 경계는 들쭉날쭉하고 해마다 다르다 | 과학 설명에 한 문장, 카드와 측정값에 "학습용 근사". 모형을 바꾸면 `MARS_MODEL_VERSION`을 올리고, 옛 기록은 검사에서 걸러진다 |
| 오늘의 화성은 기기 시계에 기댄다. 시계가 틀리면 계절이 틀린다 | 수업의 나머지는 시계와 상관없이 돈다. 검수는 시계를 고정한다 |
| 화성의 추천 활동이 노을이라 계절 수업을 찾지 못할 수 있다 | 카드의 다른 수업 단추, 장비 패널 단추, 일지의 미션 단추 세 길을 둔다. 추천을 바꿀지는 아래 결정에 남긴다 |
| 관측 카드가 단추 하나만큼 길어져 작은 화면에서 비행 화면을 더 가린다 | 단추 하나만 더한다. MS-A-17에서 320×568을 본다 |
| 다른 수업 작업과 같은 줄을 고쳐 충돌한다(`ClassroomId`, `triggers`, 일지 분기, 자료 묶음 판) | 줄을 더하기만 한다. 나중에 들어오는 쪽이 합친다. 묶음 판은 그때의 다음 판을 쓴다 |
| 고정 캡처의 해시가 기기마다 달라 회귀 판정이 흔들린다 | W00에서 같은 기기의 기준을 구해 그 값과만 견준다 |
| 2단계 뒤 "극지방" 하이라이트가 북반구 가을과 겨울에 어두운 북극을 비춘다 | 사람이 확인하고 아래 결정에서 고른다 |
| 0.1솔 눈금의 손잡이는 손가락으로 맞추기 어렵다 | 장면 단추, 오늘로, 키보드가 있다. 기록은 어느 솔이든 되므로 정확히 맞출 필요가 없다 |

### 정해야 할 것

괄호 안이 이 설계가 고른 값이다. 바꾸려면 개발 전에 정한다.

- [ ] 화성의 추천 활동. (노을 그대로. 바꾸면 기존 검수 두 곳을 함께 고쳐야 한다)
- [ ] 수업을 열었을 때의 첫 솔. (오늘의 솔. 춘분으로 열면 날마다 같은 화면이 된다)
- [ ] 미션 근거의 문턱. (북극관 끝의 차 10°. 15°로 올리면 가장 먼 곳과 가장 가까운 곳의 쌍(14.4°)이 떨어진다)
- [ ] 재생 빠르기. (1초에 20솔. 멈춤 없이 한 해가 33초다)
- [ ] 2단계의 "극지방" 하이라이트. (실제 북극 위에서 본다. 해가 드는 극을 고르는 시점을 더할 수 있다)
- [ ] 장면의 기울기 25°를 25.19°로 바꿀지. (바꾸지 않는다. 화면에서 구별되지 않고 캡처 해시만 바뀐다)
- [ ] 2단계를 1단계와 함께 낼지. (따로 낸다. 기준 캡처가 바뀌는 작업을 수업과 섞지 않는다)
- [ ] 과학 설명에 먼지 폭풍 철을 넣을지. (넣지 않는다. 후보 C의 몫이다)

## 출처

### 확인한 범위

- 게임은 실행하지 않았다. 저장소의 코드를 읽기만 했다. 그래서 "지금 어떻게 보이는가"는 코드에서 읽은 것이고, 화면으로 확인한 것이 아니다.
- 수치는 이 문서의 식으로 만든 별도 구현에서 계산했다. 모형 시험 11개가 통과했고, 기록 계약, 판정 쌍, 비행 장면의 기하(지금과 고친 뒤)도 같은 구현으로 셈해 표와 맞췄다.
- 극관 모형은 허블과 MGS 사진 설명 넷의 가장자리와 2° 안에서, Mars24 구현은 GISS의 계산 예와 ALPO 표에 0.4° 안에서 맞는다.
- 줄 번호는 기준 커밋의 것이다. 저장소가 바뀌면 달라진다.
- 화면 시안은 아직 만들지 않았다.

### 저장소

[kimyounggaur/the\_moving\_solar\_system](https://github.com/kimyounggaur/the_moving_solar_system)의 `main`, 커밋 `ebf56afa2199eccd9ab6555152336d2c2db39b34`(2026년 12월 5일). 읽은 파일은 다음과 같다.

- 일반 비행: `src/app.js`, `src/data.js`, `src/flight-bodies.js`, `src/neptune-rings.js`
- 탐사 수업: `ExplorationScreen.tsx`, `InstrumentPanel.tsx`, `MoonPhasesPanel.tsx`, `moonPhases.ts`, `earthMoonComparison.ts`, `EarthMoonJournalCards.tsx`, `JournalPanel.tsx`, `activity-routing.ts`와 그 시험, `catalog.ts`, `types.ts`, `missions.ts`와 그 시험, `journal.ts`, `journal-texts.ts`, `flightAdapter.ts`
- 검수와 문서: `scripts/panel-ux-browser-qa.mjs`, `scripts/rulebook-browser-qa.mjs`, `scripts/moon-phases-baseline-qa.mjs`, `docs/moon-phases-design.ko.md`, `docs/moon-phases-acceptance.ko.md`
- 표면 그림: `mars.webp`(남는 극관의 끝 위도를 쟀다)

### 과학 자료

| 자료 | 이 문서에서 쓴 것 |
| --- | --- |
| [NSSDC 화성 자료표](https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html) | 긴반지름 227.956백만 km, 이심률 0.0935, 자전축 기울기 25.19°, 항성 공전 주기 686.98일, 가장 가까울 때와 멀 때 206.650·249.261백만 km, 빠르기 26.50·21.97 km/s, 햇빛 586.2 W/m², 지구의 이심률 0.0167과 회귀년 365.242일 |
| [LMD 화성의 공전 각도와 계절](https://www-mars.lmd.jussieu.fr/mars/time/solar_longitude.html) | 한 해 668.6솔, 1솔 88,775.245초, 30°씩 열두 구간의 솔 수, 가장 가까운 곳 Ls 251°와 가장 먼 곳 Ls 71° |
| [NASA 화성 자료](https://science.nasa.gov/mars/facts/) | 북반구 네 계절 194·178·142·154솔(가을만 "일"로 적혀 있다), 기울기 25° |
| [JPL 근사 궤도 요소](https://ssd.jpl.nasa.gov/planets/approx_pos.html) | 지구의 근일점 경도 102.94°, 지구와 화성 궤도의 긴반지름 |
| [NASA 에임스 이산화탄소 순환](https://www.nasa.gov/mcmc-carbon-dioxide-cycle/) | 여름에 북극관의 이산화탄소가 사라져 물 얼음 극관이 드러나고, 남쪽에는 작은 이산화탄소 극관이 여름을 넘긴다 |
| [NASA 계절 극관 사진 설명](https://science.nasa.gov/resource/seasonal-processes-omega-sublimation) | 늦겨울 계절 극관의 끝 위도 55° |
| [허블 북극관 사진 설명](https://science.nasa.gov/photojournal/seasonal-changes-in-mars-north-polar-ice-cap/) | 1996년 10월 8\~15일 북위 60°, 1996년 12월 30일\~1997년 1월 4일 북위 70° 아래 서리가 사라짐, 1997년 3월 30일 물 얼음 남는 극관만 |
| [MGS 남극 서리 사진 설명](https://science.nasa.gov/photojournal/winter-frosts-of-the-retreating-south-polar-cap/) | 1999년 7월 남위 57°부터 극까지의 서리 |
| [JPL 동영상 Mars: Dry Ice and Dunes](https://www.jpl.nasa.gov/videos/mars-dry-ice-and-dunes/) | 가을과 겨울에 이산화탄소 대기의 30%가 얼어 계절 극관이 된다 |
| [PIA22546 (JPL)](https://www.jpl.nasa.gov/images/pia22546-growth-and-retreat-of-the-co2-ice-at-the-martian-poles/), [PIA22546 (NASA)](https://science.nasa.gov/photojournal/growth-and-retreat-of-the-co2-ice-at-the-martian-poles/) | 어둠 속의 극관을 적외선 장비(TES, MCS)로 관측한다. 이산화탄소 얼음은 약 −125 °C다. 남극관이 줄어들 때의 비대칭은 까닭을 모른다 |
| [Mars24 알고리즘](https://www.giss.nasa.gov/tools/mars24/help/algorithm.html) | B-1\~B-5 식, 섭동 항 일곱, TT − UTC 69.184초, 2000년 1월 6일 0시(UTC)의 계산 예 Ls 277.18758° |
| [ALPO 2026\~2027년 화성](https://alpo-astronomy.org/jbeish/2027_MARS.htm) | 충 2027년 2월 19일 15:45(UTC) Ls 65.4°, 3월 2일 Ls 70°(가장 먼 곳), 4월 17일 Ls 90°, 6월 29일 Ls 123.2° |

자료는 2026년 12월 5일에 열어 보았다.

### 관련 문서

- [움직이는 태양계 · 화성 보강안](https://claude.ai/artifact/CsCZed5owVyQsiov4bdaHx): 이 설계의 출발점인 후보 A와 뒤에 올 후보 B\~E
- 저장소의 `docs/moon-phases-design.ko.md`와 `docs/moon-phases-acceptance.ko.md`: 등록 절차, 기록 계약, 검수 번호의 규약을 본뜬 문서
