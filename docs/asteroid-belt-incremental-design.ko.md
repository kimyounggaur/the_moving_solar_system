# 움직이는 태양계 · 소행성대 미구현 기능 개발 설계서

**개정 1.0 · 2026년 12월 8일 · 기준 브랜치 `main` · 커밋 `e26bfd36`**

화성 카드에서 소행성대를 열고, 같은 길을 과장 지도와 실제 비율로 한 번씩 건넌다. 두 번의 결과를 저장하고 “소행성은 많지만 지나갈 공간은 훨씬 넓다”라는 결론을 자기 말로 쓰는 것이 첫 번째 완성 단위다. 나머지 네 수업은 이 진입·관측·기록 경로를 공유한다.

이 문서는 개발할 기능과 합격 기준을 정의한다. 2026년 12월 8일 GitHub의 `main`과 전체 파일 목록 1,536개를 확인하고, 일반 비행 진입점·탐사 화면·미션·검색 등록·자료 뷰어를 대조했다. 첨부 설계서 부록 B.1~B.6의 순수 계산 테스트 18개를 별도 실행해 모두 통과했고, 부록 A의 궤도·횡단·공명·히스토그램·스펙트럼 표시값 454개를 기준 구현과 대조했다. 저장소의 베스타 정렬 함수도 직접 실행했다. 이 결과는 수업 UI나 운영 앱의 통과 기록이 아니다. 제품 전체 테스트·브라우저·실기기 성능은 W00 및 W72에서 실측한다. [기준 커밋](https://github.com/kimyounggaur/the_moving_solar_system/commit/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de)

## 1. 현재 게임에서 가져올 것과 남은 작업

| 대상 | 기준 커밋에서 확인한 동작·자료 | 이번에 개발할 부분 |
|---|---|---|
| A · 화성–목성 사이의 띠 | 카이퍼 지도에 시드 분포·위/옆 보기·일지 흐름이 있다. 점 분포는 해왕성 바깥 영역용이다. [카이퍼 지도](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/exploration/KuiperScreen.tsx) | 주 소행성대의 고유 분포, 공전 속도 차이, 두 축척의 횡단, 간격·질량 계기, 횡단 근거 기록 |
| B · 커크우드 틈 | 카이퍼 화면에서 해왕성·명왕성 3:2를 여섯 단계로 세고, 롤북에서 ‘궤도 공명’을 찾을 수 있다. [기존 공명](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/exploration/KuiperScreen.tsx#L145) | 거리별 분포, 목성과 만난 자리 10회, 공명비 선택과 비교 근거 |
| C · 세레스와 베스타 | 누미시아·레아실비아·스노맨 지형의 GLB와 뷰어가 있다. 베스타를 넘겨 정렬하면 이 순서로 세 자료가 먼저 나온다. [자료 목록](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/remaster/catalog.json#L21) | HED·베스타·세레스 비교, 낙하·윤곽, 수업에서 기존 NASA 뷰어로 이동하고 원래 버튼으로 복귀 |
| D · 목성 트로이 무리 | 행성 비행에는 목성의 기존 궤도 및 시계가 있다. [천체 데이터](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/data.js) | L4/L5 분포·좌표계 전환·한 점 추적·150° 이상 차이의 두 기록, 목성 카드의 직접 진입 |
| E · 길 바꾸기 | NASA 목록에 베누·에로스·이토카와 등의 원본 참조가 있다. 디모르포스 주기 측정이나 아포피스 축척 조작으로 연결되는 수업은 없다. [기존 뷰어](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/remaster/panel.js#L27) | DART 충돌 전후의 주기 측정, 누적 회전 비교, 아포피스 통과의 두 축척, 사례·자료 카드 |
| 일반 비행 | 장면 전환·시계·캡처·카이퍼 근접 암석이 있다. 화성과 목성 사이에 주 소행성대 점군은 없다. [장면 시계](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/app.js#L3540) | 일반 비행 장면에 띠 1,200점, 트로이 160점, 선택할 수 없는 표식 2개를 추가 |
| 관측일지 | 관측·결론 저장, 저장 실패 시 탭 안 보관과 재시도, 기존 공통 미션 12개가 있다. [저장](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/exploration/journal.ts#L141) · [기존 미션](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/exploration/journal-texts.ts#L3) | 소행성대 측정 필드, 근거 판정 5종, 기존 일지의 표시 및 해당 보기에서 다시 관측하는 경로 |
| 롤북과 검색 | 검색기와 ‘베스타·레아실비아’ NASA 결과, ‘궤도 공명’ 카이퍼 결과가 있다. [검색 카탈로그](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/rulebook/search-catalog.ts#L571) | 소행성대 한 장·다섯 절, 실제 화면 삽화 5장, 기능 및 미션별 검색 목적지와 별칭 |

### 구상안과 상세설계의 범위 차이

두 첨부에서 방법이 달라진 곳은 상세설계 §0.2~0.4의 선택을 적용한다. 일반 비행에서 세레스·베스타는 이름표 없는 밝은 점, 수업에서는 같은 축척의 윤곽이다. 세레스·베스타 전체 3D 모델 제작, 천체 선택·충돌 판정 등록, 근거리 바위 생성, 탐사용 별도 3D 장면에 점군 복제는 이번 작업에서 제외한다. 실제 관측 모형은 기존 베스타 지형을 연다.

| 구상안에 있는 제안 | 이번 판에서의 처리 |
|---|---|
| 별도 수업 5개를 전역 등록, 카이퍼 공명 부품 교체 | 지역 화면 1개에 수업 탭 5개. 카이퍼 코드는 회귀 대상으로 두고 목성 수업에 공명비를 받는 부품을 추가한다. |
| Lucy 비행 궤적 겹치기, Hera 사진 직접 삽입, 베누·에로스·이토카와 원자료로 가는 개별 단추 | 상세설계의 확정 산출물은 확인일·기관·원문 링크가 있는 사례 카드다. 정확한 경로 데이터·재사용 가능한 이미지 확보나 개별 바로가기는 구상안에만 남은 확장 제안으로 구분한다. 기존 원본 항목은 보존한다. |
| 레아실비아 자동 선택, 지구 카드에서 길 바꾸기 열기, 천체 찾기에서 영역 이동 | 상세설계 §15.3의 후속 항목이다. 이번에는 베스타 자료 3종이 먼저 보이는 뷰어, 소행성대 화면의 길 바꾸기 탭, 롤북 검색을 인수한다. |
| 이름 있는 소행성의 오늘 위치, 타원 궤도·힐다 심화·공명이 궤도 이심률을 바꾸는 운동 | 모형은 고정 시드와 원 궤도, 만남 방향의 반복 관찰까지다. 단계 합격에 실시간 천문력이나 힘의 수치 적분을 요구하지 않는다. |

## 2. 작업 순서와 인계 기준

‘완료’는 해당 행의 학생 행동이 실제 경로로 되고 인수값이 맞을 때 기록한다. 구현 시작일에 기준 SHA가 달라지면 먼저 변경된 등록부와 실제 동작을 다시 대조한다. 이미 합격 사례를 만족하는 행은 검증 결과만 남기고 건너뛴다.

| 순서 | 원문 작업 | 이번 단계의 산출물 | 다음 단계로 갈 기준 |
|---|---|---|---|
| 준비 | W00 | 현재 상태와 고정 장면 여섯 개의 기준 캡처 | 같은 환경에서 장면별 2회 해시 동일. 기존 실패가 있으면 별도 기록 |
| 0 | W01 | 소행성대·길 바꾸기 공통 계산, 타입과 단위 테스트 | 제품 저장소에서 계산 18개 통과 |
| 1 | W10 → W11 → W12 → W13 → W14 | 기록·근거 계약, 두 진입 방식, 지도와 첫 미션 | 과장·실제 한 쌍으로 결론 저장 및 새로고침 복원 |
| 2 | W20 → W21 | 빈 줄 그래프, 열 번의 만남, 공명 세기 | 2.50+2.74 AU 합격, 2.50+2.51 AU 재관측 안내 |
| 3 | W30 → W31 | 스펙트럼·크기·낙하, 자료 뷰어 연결 | HED+베스타 합격, NASA 닫기 후 진입 버튼으로 포커스 복귀 |
| 4 | W40 | 트로이 분포와 두 좌표계, 목성 카드 | 별 고정 처음·반 바퀴 기록 합격, 회전 화면 기록은 재관측 안내 |
| 5 | W50 → W51 | 디모르포스 측정·아포피스 통과 | 715분과 682분의 두 기록 합격, 근접 거리 기준점 일치 |
| 6 | W60 → W61 | 일반 비행 점군, 시각·시점·가시성 연결 | 홈·위에서 보기의 의도한 변화와 단독 네 장면의 동일성 확인 |
| 7 | W70 → W71 → W72 | 공통 일지·롤북·검색·인수 보고서 | 공통 미션 17개 및 Q0~Q7의 인수 사례를 실제 경로에서 확인 |

W20, W30, W40, W50은 W14 뒤 서로 독립이다. W60의 모듈은 W01 뒤 별도로 개발할 수 있다. 통합 시각 기준이 달라지는 W61은 수업 단계의 동일성 검사 뒤에 반영한다. W72는 비행과 롤북을 합친 결과를 대상으로 한다.

### W00 · 개발 전 기준을 남기는 방법

1. 작업 브랜치의 시작 SHA, Node·Chromium 버전 및 그래픽 백엔드를 기록한다. 저장소 잠금 파일로 의존성을 설치하고 `npm run check` 결과에서 Node와 Vitest의 실제 통과·실패 수를 나누어 적는다. 현재 `check`는 테스트 → 타입 검사 → Vite 빌드 순이다. [저장소 스크립트](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/package.json#L7)
2. 기존 화성 캡처 스크립트의 이미지 안정화·픽셀 해시 코드를 기반으로 `scripts/asteroid-belt-baseline-qa.mjs`를 만든다. 기존 네 장면에 `top`과 `jupiter`를 더한다. 1440×900, DPR 1, 고정 시각 3초에서 같은 장면을 두 번 연다. `home`, `top`, `saturn`, `sun`은 기존 뷰 함수, `mars`, `jupiter`는 기존 선택 함수로 연다.
3. 제품 기능을 연결하기 전에 아래 명령으로 기준을 보관한다. `--shots`는 이미지 폴더이고 보고서는 `QA_OUTPUT_DIR`에 생성된다. Playwright와 Chromium 위치가 다른 환경은 기존 스크립트의 `PLAYWRIGHT_MODULE`, `CHROMIUM_EXECUTABLE`을 사용한다.

```bash
npm ci
npm run check
npm run preview -- --port 4196 --strictPort
```

미리보기 서버를 실행한 채 다른 터미널에서 비교 기준을 만든다.

```bash
QA_OUTPUT_DIR=docs/qa/asteroid-belt/baseline \
  node scripts/asteroid-belt-baseline-qa.mjs \
  --shots docs/qa/asteroid-belt/baseline/shots
```

## 3. 모형·기록·화면 진입 연결

### 공통 모형을 먼저 연결한다 · W01

**기존 코드에서 가져올 부분.** `src/kuiper-data.js`의 `distribution()`은 시드 난수 패턴을 제공한다. `src/exploration/KuiperScreen.tsx`의 공명 체험은 카이퍼 전용 여섯 단계다. 소행성대 전용 모형·지도·만나는 자리는 기준 커밋에 없으며, 첨부 상세 설계 부록 B의 코드는 저장소 밖에서 작성한 기준 구현이다. 카이퍼 화면으로 들어가는 경로와 그 결과값은 기존 회귀 테스트로 지킨다. [기존 난수 함수](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/kuiper-data.js#L9) · [기존 공명 체험](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/exploration/KuiperScreen.tsx#L145)

1. `src/asteroid-belt.js`와 `.d.ts`에 `belt-v1`의 상수·순수 함수를 둔다. 화면에서 이미 반올림한 숫자를 다음 계산의 입력으로 쓰지 않는다. 태양 거리 `a`의 공전 주기는 `Tj × (a/aj)^1.5`, 속도는 `29.78/√a` km/s, 회전각은 `360 × 경과년/T(a)`로 구한다. `aj = 778479000/149597870.7` AU, `Tj = 4332.589/365.25`년이다. 2D 화면의 AU·년과 비행 장면의 U·초를 별도 함수로 처리한다. 지도에서는 북쪽에서 보아 반시계, 비행에서는 +x에서 −z 방향이다.
2. 시드 `20261208`로 1,440개의 원본 점을 만든다. 점마다 난수 다섯 개를 거리(2.1~3.2 AU), 위상, 기울기 분기(75%/25%), 기울기(0~10°/10~20°), 승교점 순서로 소비한다. 공명 중심은 `aj × (q/p)^(2/3)`이다. 3:1·5:2·7:3 중심에서 각각 `0.04`, `0.03`, `0.02` AU 미만으로 떨어진 점에는 틈 ID를 남긴다. 원본 분포를 보존해야 모델에서 뺀 점을 그래프에 겹칠 수 있다. 축약 모드는 원본의 앞 720개다.
3. 간격·횡단 계산을 분리한다. `면적 = π(3.2²−2.1²)`, `부피 = 면적 × 0.6 AU`. 150만 개를 균일하게 나눴을 때 대표 3차원 간격은 `(부피/N)^(1/3)`을 km로 바꾼 값이다. 이는 두 물체의 실측 최근접거리와 다른 통계다. 통로 반경 `r`의 기대 개수는 `수밀도 × πr² × 길이(1.1 AU)`이며 단위를 km로 맞춘다. `k`번째 최근접 거리 어림은 기대 개수가 `k`인 통로의 반경으로 정의한다. 달의 질량 `7.346×10²² kg`과 띠에서 세레스의 몫 `0.35`로 `massShares()`를 구한다.
4. `src/asteroid-deflection.js`와 `.d.ts`에 독립된 `deflect-v1`을 둔다. 세레스·베스타의 `worldFacts`·`spectrumValues`, 트로이 분포·위치 및 비행 좌표는 같은 공통 모형에서 내보낸다. DART의 주기와 아포피스의 지구 중심 거리 계산은 `asteroid-deflection`에만 둔다. 각 수업은 모형을 호출하여 그림·계기·저장 기록을 만들고 같은 입력으로 기록을 검증한다.
5. `tests/asteroid-belt.test.js`, `tests/asteroid-deflection.test.js`에서 부록 A의 수치와 부록 B.1~B.6의 경계 입력을 검증한다. 검증할 기준은 아래와 같다. 모르는 ID, 양수가 필요한 거리에 0 이하 입력, 시간이 유한하지 않은 입력은 지정 함수에서 거부한다. 숫자는 계산값에 허용 오차를 주고 UI의 반올림은 별도로 검증한다.

| 입력 | 계산 및 표시가 맞아야 하는 값 |
|---|---|
| 시드 고정, 1,440개 / 720개 | 큰 분포의 제외 106+75+59=240개, 표시 1,200개. 작은 분포의 표시 595개. 작은 분포 전체가 큰 배열의 접두부와 일치 |
| 2.1 / 3.2 AU | 공전 주기 약 3.041 / 5.720년, 속도 20.55 / 16.65 km/s |
| 110만 / 150만 / 190만 개 | 3차원 대표 간격 약 322.2 / 290.5 / 268.5만 km. 150만 개일 때 지구–달 거리 반경을 지나는 기대 개수 약 3.114. 가까운 차례 약 21.8 / 30.8 / 37.7만 km |
| 달·띠·세레스·베스타 | 달 기준 100% / 3.65% / 1.28% / 0.35%. 모형으로 표시한 비율임을 적음 |

### 기록 계약 선행 작업 · W10

**시작점.** `src/exploration/asteroidBelt.ts`, `asteroidBeltComparison.ts`, `BeltJournalView.tsx`는 기준 커밋에 없다. `types.ts`의 `Observation`과 `Measurement`, `journal.ts`의 IndexedDB 저장·복구, `catalog.ts`의 `SOURCES`는 구현되어 있다. 새 코드는 ‘어떤 모형에서 무엇을 기록했고 어떤 두 기록이 근거가 되는가’에 한정한다. 이 단계에서는 공통 미션을 기존 12개로 유지한다.

1. `types.ts`의 `Measurement`에 선택 필드 `asteroidBelt?: AsteroidBeltMeasurement`를 추가해 예전 기록도 읽는다. `MissionId`에는 아래 다섯 ID를 추가한다. 새 자료형은 `lesson`으로 갈라지는 유니온이며 `version: 1`, `modelVersion: 'belt-v1'`을 쓴다. `deflect`만 `'deflect-v1'`이다.
2. 각 생성 함수는 반올림한 표시문 대신 원시 입력과 결정적으로 계산한 수를 저장한다. `crossing`은 축척·분포 생성 수·시각·지도 점 수·예상 조우 수·두 거리, `gaps`는 손잡이값·실제 AU·공명 종류·만남 10회의 자리 수·최대 빈 각도·두 주기, `spectra`는 천체/운석 ID·흡수대 위치, `trojans`는 좌표계·시각·목성과 앞 무리의 경도·상대각, `deflect`는 충돌 전후·공전 주기(분)·재기를 끝낸 횟수(1~99)를 담는다. `isAsteroidBeltMeasurement()`는 원본 입력으로 재생성하여 키 집합, 유한성, 배열 길이와 값, 버전을 검증한다. 바깥 관측 레코드의 시나리오는 수업별 근거 추출 함수에서 확인한다. 수 비교 허용치는 `1e-9 × max(1, |기댓값|)`이다. 해당 버전의 소행성대 측정 객체에서 누락·여분 키, 모형 판 불일치, NaN, 수치만 바꾼 기록에는 미션 근거 자격이 없다.
3. `beltObservation()`으로 `bodyId='asteroid-belt'`, `kind='education_model'`, `quality='valid'`, `scenario='belt-…-v1'`, `viewKind='fixed'`, UUID와 ISO 생성 시각을 기존 기록 형식에 채운다. `featureId`는 아래 표를 따른다. 지도는 `radar`, 스펙트럼은 `spectrometer`, 나머지는 `optical`이다. `labels/values`, `unit`, `summary`, `details`에 화면과 같은 수치·단위를 제공한다. `sourceIds`와 초기 `evidenceIds`에 해당 자료 ID를 넣는다. 사진 데이터는 만들지 않는다.
4. `catalog.ts`의 `SOURCES`에는 원문 §14.8의 20개 ID가 현재 모두 없다. 이름·기관·URL·자료 유형·해당 시점은 그 표와 §16에서 대조하고 추가한다. 횡단 기록에는 `belt-nasa-facts`, `belt-swri-density`, `belt-astronomy-spacing`, `nssdc-asteroids`, 공명에는 `belt-jpl-distribution`, `nssdc-jupiter`, 스펙트럼에는 `vesta-dawn`, `vesta-desanctis-2012`, `ceres-ammannito-2016`, 트로이에는 `trojans-lucy-2026`, `nssdc-jupiter`, `belt-nasa-facts`, 디모르포스에는 `dart-esa-hera-2026`, `dart-dlr-hera-2026`를 연결한다. 나머지는 설명·사례 카드에 쓴다. 날짜가 있는 소식은 구현 당일 공식 출처의 확인 날짜를 표시한다. `sourceCatalogVersion`은 확인한 기준의 `2026-12-05.v5`에서 실제 작업 날짜와 다음 판 번호로(기준 커밋에서 12월 8일 작업 시 `2026-12-08.v6`) 올린다. `earthMoonComparison.test.ts`의 판 기댓값도 같이 바꾼다. 과거 `sourcesAtCapture`는 원 관측 당시 값을 유지한다.
5. `saveObservation()`과 `saveConclusion()`의 반환값 `persistent`에 맞춰 영구 저장과 ‘이 탭에 임시 보관’을 구분한다. 기록 재시도는 `retryObservation(id)`를 사용한다. 결론은 근거부터 재시도한 뒤 같은 결론으로 `saveConclusion()`을 호출한다. 탭 내 임시 상태·IndexedDB `solar-exploration`·`schemaVersion: 2`를 그대로 쓰고 수업의 일시적인 손잡이 상태는 저장하지 않는다.

### W11 · 일반 비행과 탐사 화면에서 같은 수업 열기

1. `src/exploration/asteroid-belt-routing.ts`에 `BELT_LESSON_VIEWS`, `beltViewOf(activityId)`, 보기-미션 매핑을 둔다. 처음에는 `map` 하나, 최종 목록은 `map`, `gaps`, `worlds`, `trojans`, `deflect`다. `journal`은 머리줄로 연다. 등록한 `belt-*`는 해당 보기, 미개통·미지의 `belt-*`는 지도, `kuiper-map`이나 빈 인수는 `null`을 돌려 기존 라우팅으로 넘긴다.
2. `index.html`의 `#kuiper-open` 옆에 `#belt-open`을 두고 `src/app.js::syncUI`에서 화성·목성 카드에만 표시한다. 탐사가 꺼져 있거나 캡처 모드면 숨긴다. 처음엔 양쪽 모두 `belt-map`을 연다. W40부터 목성만 ‘트로이 소행성 보기’로 바꾸어 `belt-trojans`를 연다. `openExploration(intent, origin)`에 실제 버튼을 전달해 닫은 뒤 포커스를 복구한다. [기존 진입점](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/app.js#L1886)
3. `mount.tsx`에서 해당 활동만 `lazy()`와 `Suspense`로 `AsteroidBeltScreen`을 직접 표시한다. 직접 진입은 탐사 3D 월드를 추가로 띄우지 않는다. 준비 중에는 상태 글과 돌아가기 버튼, 로드 실패 시에는 되돌아갈 경로를 둔다. [기존 마운트](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/exploration/mount.tsx#L44)
4. `ExplorationScreen.tsx`의 도구 줄에는 ‘소행성대’를 둔다. 열 때 현재 조종 입력을 비우고 비행 컨트롤러를 일시 정지한 뒤 배경을 `inert`로 둔다. 키 처리와 탭 복귀·가시성 효과에서도 수업이 열린 상태를 확인한다. 탐사 안에서 수업을 닫으면 일지를 다시 읽고 직전 비행 상태와 포커스를 복원한다. 이전에 일시정지한 상태도 보존한다. [기존 탐사 화면 처리](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/exploration/ExplorationScreen.tsx#L246)
5. 화면 머리줄은 뒤로·제목·일지, W71부터 롤북을 제공한다. 탭 하나일 때는 탭 줄을 숨긴다. 보기 전환은 이전 재생을 끝내고 새 제목에 포커스를 준다. 지도에서 Esc는 종료, 다른 보기에서는 지도로 복귀, `belt-journal` 직접 진입에서는 종료다. 롤북이 떠 있으면 첫 Esc는 롤북만 닫는다. 저장 중에는 중복 이동·저장을 막는다.
6. 모바일 600 px 이하는 1열, 601~1023 px는 중앙 최대 520 px 그림, 1024 px 이상은 그림과 관측 카드를 두 열에 놓고 전체 폭을 1,024 px로 제한한다. 320×568과 390×844에서 본문 가로 넘침이 없고 모든 조작이 터치로 가능해야 한다. 탭 줄만 가로 스크롤하며 버튼은 44×44 px 이상, 본문 명암비는 4.5:1 이상이다. 좌우 방향키는 탭에 포커스가 있을 때 수업 탭을 이동한다. 수업을 닫은 뒤에는 첫 방향키로 기존 우주선 조종이 이어져야 한다.
7. 회귀 사례는 화성 직접 진입 → 닫기, 탐사 도구 줄 → 닫기, 미등록 보기 → 지도, 카이퍼 → 기존 화면, 캡처·탐사 비활성 → 진입 버튼 숨김이다. 각 경로에서 뒤에 놓인 비행 장면이 키를 동시에 받거나, 로드가 끝나기 전에 닫은 화면이 다시 나타나면 해당 단계는 미완료다.

## 4. 다섯 수업과 관측일지

### A. 띠 지도와 횡단 실험 · W12~W14

**선행 조건**은 공통 모형, `map` 진입, 기록 저장·비교 계약이다. `BeltMapView.tsx`를 소행성대 화면의 `map`에 연결하고, 이하 결과를 반드시 실제 버튼으로 생성할 수 있어야 한다. 원문 상세 §4.3~4.7, 부록 A.1~A.4, 브라우저 Q1에 대응한다.

1. 그림 좌표는 360×360, 원점 (180, 180), 축척은 46 px/AU다. 캔버스 버퍼 720×720에 띠의 점을, 같은 좌표의 SVG에 태양·화성 궤도·띠 양끝·줄 세우기·우주선 길을 그린다. 위에서 볼 때 세로 좌표는 `180−46y`, 옆에서 볼 때는 `180−46h`다. 옆보기에서는 우주선과 줄 세우기를 숨긴다. 너비 600 px 이하는 595점, 넓은 화면은 1,200점으로 시작하며 양쪽 모두 전환할 수 있다.
2. `위에서/옆에서`와 `과장한 지도/실제 비율`은 독립 선택이다. 과장한 점의 폭 2 px는 약 650만 km다. 실제 비율에서 지름 940 km인 세레스도 약 0.00029 px이므로 점을 0개 그린다. 태양·궤도 기준선과 화면 설명은 남긴다. “지도에 보이는 점”과 통로를 지나는 “추정 소행성 수”는 결과 카드의 서로 다른 행에서 읽는다.
3. `줄 세우기`를 켜면 시계를 0으로 돌리고 2.1~3.2 AU를 0.1씩 나눈 12개 점을 한 줄에 놓는다. `재생`은 실시간 1초에 0.1년으로 전진하여 1.00년, 재개 시 3.04년에 자동 정지한다. `지금`, `1년 뒤`, `안쪽 한 바퀴 뒤`도 같은 상태를 만든다. 1년에서 표시 118°·63°·차이 55°, 3.04년에서 바깥 끝 191°를 확인한다. 차이는 반올림 전 각도에서 구한다. 동작 줄이기에서는 단계 버튼만 제공한다.
4. 위보기에서 `우주선 지나가기`를 누르면 지도 시계를 정지하고 +x축 2.1~3.2 AU를 6초간 건넌다. 동작 줄이기에서는 즉시 도착한다. 과장 지도에서 틈을 뺀 점 중 `2.1 ≤ x ≤ 3.2`, `|y| ≤ 2/46`을 만족하는 점을 센다. 실제 비율에서는 지도 접촉 수가 0이다. 아래 결과와 대조한다. 시점·축척·분포를 바꾸면 이전 결과를 지우고 다음 횡단 전까지 기록 버튼을 잠근다. 결과를 두 번 눌러 중복 기록하지 않는다.

| 재현 입력 | 0년 | 1년 | 3.04년 |
|---|---:|---:|---:|
| 과장한 지도 1,200점의 길에 닿은 표시 | 7 | 6 | 9 |
| 과장한 지도 595점의 길에 닿은 표시 | 3 | 3 | 5 |
| 실제 비율에서 길에 닿은 표시 | 0 | 0 | 0 |

5. 위 두 축척 모두 지구–달 거리 안쪽 약 3개, 가장 가까운 거리 약 22만 km, 대표 간격 약 290만 km(지구–달 거리의 7.6배)를 표시한다. 길 띠 그림에는 가까운 세 점을 표시하되 가로 자리는 설명용, 세로 이격만 계산값임을 적는다. 간격 계기에는 3차원 범위 270만~320만 km, 평면에 겹친 값 46만~61만 km, 다른 자료의 약 96만 km 및 가정을 함께 둔다. 질량 저울에서 작은 막대의 최소 픽셀 폭과 실제 비율 라벨을 분리한다.
6. `belt-crossing`의 근거는 다른 ID의 `crossing` 기록 둘이며 과장한 지도·실제 비율이 하나씩 있어야 한다. 시각과 점 수가 서로 달라도 된다. 같은 축척 둘이면 부족한 축척으로 안내한다. `education_model` 기록에 `view`, `pointCount`(원본 720/1440), `years`(0.01년), 표시 접촉 수, 통로 예상 수와 거리·간격을 보관한다. 검수자는 두 기록, 해석 1, 설명을 저장하고 새로고침 뒤 완료 상태를 확인한다.

### 두 기록으로 결론 내리기 · W13 및 각 보기 개통 시점

| 공통 미션 ID · 보기 | 근거 기록 (`featureId`) | 함께 충족할 조건 | 불합격을 확인할 입력 |
|---|---|---|---|
| `belt-crossing` · `map` | `belt_crossing` 두 개 | 과장한 보기 하나 + 실제 비율 하나. 시각과 점 수는 달라도 된다 | 같은 축척 두 번 |
| `kirkwood-gap` · `gaps` | `belt_meeting` 두 개 | 하나는 공명이고 만난 자리 ≤4, 다른 하나는 비공명이고 이웃한 만남 사이 최대 빈 각도 ≤90°. 2.50/2.74 AU 통과 | 2.50/2.51 AU, 공명 둘, 비공명 둘 |
| `vesta-meteorite` · `worlds` | `belt_spectrum` 두 개 | HED 운석 하나 + 베스타 하나 | HED+세레스 또는 베스타+세레스 |
| `jupiter-trojans` · `trojans` | `belt_trojans` 두 개 | 둘 다 별에 고정한 좌표계이며 목성 경도의 원 위 최단 차이가 ≥150°. 처음/반 바퀴 통과 | 처음/¼바퀴, 회전 좌표계 포함 |
| `dimorphos-deflection` · `deflect` | `belt_deflect` 두 개 | 한 바퀴 재기를 각각 끝낸 충돌 전 715분과 충돌 후 682분 기록 | 전/전, 후/후, 재기 0회 |

1. `asteroidBeltComparison.ts`에서 `beltMissionRecords()`로 해당 수업·시나리오의 검증된 기록만 최신순으로 반환한다. `suggestedBeltRecords()`는 조건을 충족하는 최신 두 기록을 찾아 열 때 미리 고른다. 적합한 조합이 없으면 비워 둔다. 모든 미션은 **서로 다른 ID 두 개 AND 해당 표의 조건 AND 맞는 해석**을 요구한다. `beltMissionVerdict()`가 근거부터 검사하고 실패 이유를 반환한다. 입력 순서를 바꿔도 판정은 같아야 한다. 3지선다 정답 인덱스는 모두 1(두 번째 보기)이다. 해설과 오답 피드백은 원문 §14.9·부록 B.10에서 옮긴다.
2. `BeltJournalView.tsx`에는 개통한 보기의 미션만 표시한다. 기록 없음 → 해당 수업에서 기록하기, 기록 있음 → 근거 2개 고르기, 해석 고르기, 비어 있지 않은 설명 쓰기, 결론 저장 순서다. 세 번째 기록을 누르면 가장 먼저 고른 기록을 해제한다. 기존 결론은 저장된 기록·선택·설명을 복원한다. 오답은 근거별 안내 후 수정할 수 있게 한다. 맞는 결론에 `id`, `recordIds`, `answer`, `explanation`, `completed`, `updatedAt`을 붙인다.
3. 공통 `JournalPanel.tsx`의 목록·상세에서는 ‘소행성대’와 수업별 기록 이름, 자료 유형, 고정 보기, 시각, 측정값·출처·메모를 표시한다. 모형의 고정 카메라가 가진 임시 좌표·배율·가짜 빈 사진칸은 숨긴다. `asteroidBelt`가 없는 기존 관측 상세는 현재 표시 경로를 탄다.
4. **검수** 교육기록/재구성 8개와 근거/판정 13개 원문 테스트를 프로젝트에서 실행한다. 각 미션에 역순 입력, 같은 ID 두 번, 변조한 수치, 오답 및 잘못된 짝을 넣는다. 브라우저에서 정상 저장 후 새로고침하여 기록과 결론을 복원하고, 저장 실패를 만든 뒤 같은 ID의 근거와 결론을 순서대로 재시도해 중복이 없는지 본다.

### W14 · 첫 수업을 닫기 전에 확인할 것

1. 기본 저장 환경에서 화성 카드 → 과장 지도 횡단 → 기록 → 실제 비율 횡단 → 기록 → 일지 → 근거·해석·설명 저장까지 중간에 디버그 값을 넣지 않고 완료한다. 새로 연 일지에서도 같은 두 기록과 결론이 보인다.
2. 공통 일지는 현재 12개 미션을 표시하지만 첫 소행성대 관측 기록은 목록에서 읽을 수 있어야 한다. 전용 일지는 개통된 첫 미션 하나만 표시한다. 두 일지의 저장 데이터는 동일하다.
3. W00의 여섯 장면과 동일한 해시, 작은 화면 두 종류, 동작 줄이기, 저장 실패·재시도, 같은 분포 재현을 통과해야 다음 수업을 추가한다.

### B. 거리별 빈 곳과 목성 공명 · W20~W21

**선행 조건**은 A의 입구와 저장 계약이다. `BELT_LESSON_VIEWS`에 `gaps`를 추가하고 `BeltGapsView.tsx`와 새 `ResonanceCounter.tsx`를 연다. A용 비행 버튼을 복제하지 않는다. 원문 상세 §5, 부록 A.5~A.7, 브라우저 Q2에 대응한다.

1. `거리별 개수`에서 모바일도 원본 1,440개를 써서 2.00~3.40 AU를 0.02 AU 간격의 70칸으로 나눈다. 기본 막대 합 1,200, `모형에서 뺀 점 보기`를 켜면 합 1,440이다. 3:1·5:2·7:3은 비어 있는 세 내부 구간, 4:1·2:1은 모델 띠의 양끝 바깥을 나타내는 점선이다. `박자가 맞는 자리 겹치기`로 다섯 표식을 켜고 이름을 누르면 해당 거리의 만남 실험으로 이동한다. JPL 실제 자료는 출처 카드에서 연결하고 교육용 분포와 구별한다.
2. `만나는 자리`의 범위는 2.00~3.40 AU, 간격 0.01, 기본 2.74다. 공명 중심 ±0.006 AU 안이면 정밀값으로 맞춘다. 슬라이더를 옮기면 시계·표식을 비우고 초기 동경은 만남에서 제외한다. `S = 1 / |1/T(a)−1/Tj|`로 회합 주기를 구하여 `k×S`에서 k번째 표식을 남긴다. 1초에 2년으로 열 번째 만남까지 진행하며, `만남 1·2·3·10`으로 이동해도 같은 값이어야 한다. 자리 수는 2° 이내 표식을 같은 자리로 묶고, 최대 빈틈은 360° 경계를 넘어가는 간격도 포함한다. 열 번째에만 기록을 허용한다.

| 슬라이더 | 정확한 자리와 분류 | 10회 뒤 자리 수 | 가장 큰 빈틈 | 미션 역할 |
|---|---|---:|---:|---|
| 2.07 / 2.50 | 2.0651 AU 4:1 / 2.5017 AU 3:1 | 3 / 2 | 120° / 180° | 공명 기록 |
| 2.51 | 2.5100 AU 비공명 | 10 | 170.6° | 모인 쪽으로 편중되어 근거 불충분 |
| 2.74 | 2.7400 AU 비공명 | 10 | 52.2° | 고르게 퍼진 기록 |
| 2.82 또는 2.83 / 2.96 / 3.28 | 5:2 / 7:3 / 2:1 | 3 / 4 / 1 | 120° / 90° / 360° | 공명 기록 |

3. `공명 세기`에서 750 ms 한 단계로 3:1은 6단계, 5:2는 10단계, 7:3은 21단계, 2:1은 4단계다. 기본 3:1로 시작한다. 4:1 자리를 골라 들어오면 8단계다. 궤도 두 개·바퀴 수 문자·정답/역순 선택지를 연결한다. 이용자가 `소리 켜기`를 눌렀을 때만 오디오를 생성한다. 목성 440 Hz, 소행성 660 Hz. 음소거 상태에서도 한 단계씩 세고 답할 수 있어야 한다. 브라우저가 가려지거나 보기를 떠나면 재생을 멈추고, 해제 시 타이머와 오디오 자원을 정리한다. 동작 줄이기에서는 위치 전환 효과와 자동재생을 제거한다.
4. `kirkwood-gap`은 열 번 만난 두 기록을 원본 슬라이더로 다시 계산한다. 공명 기록(4곳 이하) 하나와 비공명 기록(최대 빈틈 90° 이하) 하나, 해석 1, 설명으로 완료한다. `2.50+2.74`는 완료, `2.50+2.51`은 분포 편중 안내, 공명 둘·비공명 둘·타 수업 혼합은 각 누락 조건을 안내한다. 힐다(3:2, 약 3.97 AU)와 트로이는 공명에 무리도 있다는 설명 카드에 두고, 트로이 보기가 준비되면 그 탭으로 연결한다.

### C. 세레스와 베스타 · W30–W31

**학생의 완료 행동**은 HED 운석과 베스타를 각각 기록하고, 두 스펙트럼의 같은 파장에서 나타난 골을 근거로 운석의 기원을 설명하는 것이다. 기존 분광 측정 시간과 NASA의 베스타 지형 자료를 사용한다. 상세설계 §6, §14.4, 부록 A.8–9에 대응한다.

1. `BeltWorldsView.tsx`를 지역 화면의 `worlds`에 연결한다. 시작 시 기준선은 HED만 보이고 그 기록 버튼만 활성화한다. 베스타·세레스는 각각 ‘재기’를 누르면 기존 `SCAN_MS.spectrometer`(1.2초) 동안 선이 그려지고 측정이 끝나야 해당 기록 버튼을 연다. 이미 잰 곡선은 그 보기에 머무는 동안 겹쳐 본다. 화면을 떠날 때 타이머를 해제하고 동작 줄이기에서는 즉시 결과를 제시한다.
2. 가로축은 0.40~2.40 μm에서 0.05 μm 간격의 41점, 세로축은 상대 반사량 0~0.5로 한다. HED는 실선, 베스타는 긴 점선, 세레스는 짧은 점선에 이름을 붙인다. 0.9와 1.9 μm에서 HED 값은 각각 0.235와 0.305, 베스타는 0.225와 0.295다. 세레스의 1.2 μm 값은 0.082다. 관측에서 가져온 흡수 위치와 수업용으로 정한 곡선 폭·깊이를 설명에 구분한다. 골 깊이 0.05 미만은 세지 않는다. HED와 겹치는 깊은 골은 베스타 2곳, 세레스 0곳이다.
3. 바로 아래 같은 축척 그림에 세레스 965 × 891 km, 베스타 569 × 453 km의 투영 윤곽과 500 km 축척 막대를 그린다. 베스타 남쪽에 폭 약 500 km의 레아실비아를 표시한다. 3축 크기, 밀도·중력·자전·공전 등 비교표는 원설계 §6.4를 따른다. 레아실비아의 너비·봉우리 높이는 출처의 수치로 적고, 세레스는 왜행성으로 표기한다. 네 곳에서 2 m 동시 낙하를 실행하면 지구 0.64초, 달 1.57초, 세레스 3.75초, 베스타 3.98초 순서로 착지한다. 시작·재실행·종료 상태를 제공하고 공기 저항을 생략한 조건을 붙인다. C·S·M형 비교와 출처·확인일을 가진 Psyche 사례 카드를 연결한다.
4. NASA 자료 동작은 `src/app.js`의 `launchRemaster(trigger, bodyId = currentId)`로 기존 호출을 확장하고 일반 비행에서 직접 들어온 화면에만 콜백을 건넨다. 누르면 탐사를 닫은 뒤 `openRemaster({bodyId: 'vesta', …})`로 연다. 기존 `selectAssets`가 `vesta-numisia`, `vesta-rheasilvia`, `vesta-snowman`을 먼저 나열하므로 사용자가 분지를 고를 수 있다. 지형 모형의 실제 단위 검증값은 모두 거짓이다. 고도는 자료의 수치를 인용하고 화면 모델에서 측정하지 않는다. 닫은 뒤 기존 진입 버튼에 포커스를 돌린다. 탐사 안에 겹쳐 띄운 수업, 캡처 모드, NASA 기능을 끈 빌드에서는 해당 이동 버튼을 노출하지 않는다.
5. `buildBeltSpectra(target)`가 만든 `lesson:'spectra'`, `modelVersion:'belt-v1'`, `target`, `dipsMicrometers`를 기존 관측 기록에 담는다. 장비는 `spectrometer`, 지점은 `belt_spectrum`, 시나리오는 `belt-spectra-v1`이다. 41개 파장·값은 상위 `measurement.labels/values`에, 표시 범위는 `measurement.range=[0, 0.5]`에 보존한다. 미션 `vesta-meteorite`는 순서가 다른 HED+베스타도 인정한다. HED+세레스에는 ‘베스타를 재어 기록하세요’, 베스타+세레스에는 HED가 빠졌다는 안내를 준다. 같은 대상 두 개, 다른 수업, 모형과 불일치하는 자료는 결론의 근거로 쓰지 않는다.
6. **인수**는 빈 기록에서 측정 전 버튼 잠금 → HED+세레스의 피드백 → 베스타 추가 → 정답 저장·복구를 실제 버튼으로 시험한다. 네 낙하 시간, 동작 줄이기, 기존 자료 세 개의 정렬, 두 모달의 비중첩, 닫기 포커스와 NASA 비활성 빌드를 각각 확인한다.

### D. 트로이 무리 · W40

**학생의 완료 행동**은 목성이 반 바퀴 이동한 두 시점에서 앞 무리의 상대각을 직접 비교하는 것이다. 원설계 §7, §14.5, 부록 A.10에 대응한다.

1. `BeltTrojansView.tsx`를 `trojans`에 등록한다. 목성 카드 ‘트로이 소행성 보기’는 `belt-trojans`로, 화성 카드는 계속 띠 지도로 연결한다. 빈 줄 보기의 ‘트로이 무리 보기’도 같은 탭으로 연다. 캔버스에는 고정 시드 20270811로 앞뒤 80개씩 160개 점을 만든다. SVG에는 태양·목성·띠 윤곽·L4(앞)·L5(뒤) 이름과 읽기 줄을 둔다. 1초당 프레임 수와 무관하게 같은 모형 시각이면 같은 분포여야 한다.
2. ‘별에 고정’에서는 1초=1년이다. 0, 2.97, 5.93, 8.90년 단계로 건너뛰고 ¼바퀴 지점마다 정지한다. 11.86년에 도달한 뒤 재생하면 처음부터 시작한다. ‘목성과 함께 돌기’는 그려질 모든 방향에서 목성 각도를 빼 목성을 오른쪽에 고정한다. 먼 별의 화살표는 반대로 돈다. 1초=5년으로 0, 36.96, 73.92, 110.88년에 건너뛰거나 147.84년에 정지한다. 좌표계 변경은 0년·정지로 되돌린다.
3. ‘삼각형 선’으로 태양·목성·앞 무리의 이론적 중심을 연결하고 각 변에 5.20 AU를 적는다. 분포의 평균 각은 실제 계산값을 따로 나타낸다. ‘한 점 따라가기’는 기본 분포 144번의 회전 좌표계 궤적을 표시한다. 처음·37·74·111·148년의 상대각은 약 80.5°, 67.8°, 39.5°, 52.2°, 80.5°다. 선을 끄면 흔적만 지우고 시각은 유지한다. 동작 줄이기에서는 단계 버튼을 제공한다. Lucy 일정은 출처와 확인일이 붙은 사례 카드에 둔다.
4. 정지 상태에서만 `buildBeltTrojans(frame, years)`를 기록한다. 0~150년·0.01년 눈금과 `jupiterLonDeg`, `campLonDeg`, `offsetDeg`를 보존한다. 지점 `belt_trojans`, 시나리오 `belt-trojans-v1`, 장비 `optical`을 쓴다. 미션 `jupiter-trojans`의 두 기록은 모두 별 고정이고, 0~180°로 환산한 목성의 두 방향 차가 150° 이상이어야 한다. 회전 화면은 올바른 화면으로 바꾸도록, 차가 작으면 약 6년 뒤에 다시 기록하도록 안내한다.
5. **인수**는 0년과 5.93년에서 목성 0.0°→180.0°, 앞 무리 상대각 59.8°→59.7°가 표시되고 두 기록으로 결론을 저장하는지 본다. 첫 기록 0년을 고정하면 4.94년은 불합격, 4.95년은 합격, 6.91년은 합격, 6.92년은 불합격이다. 좌표계가 섞인 한 쌍은 거부한다. 모바일 목성 카드에서 새 버튼을 눌러 이 탭에 직접 진입한다.

### E. 디모르포스와 아포피스 · W50–W51

**학생의 완료 행동**은 디모르포스의 공전 주기를 충돌 전후 각각 재고 두 기록으로 33분 차이를 설명하는 것이다. 아포피스에서는 가까운 통과와 충돌을 축척으로 구별한다. 원설계 §8, §14.6–7, 부록 A.11에 대응한다.

1. `src/asteroid-deflection.js`와 타입 선언에서 주기·누적 회전·각도·거리 변환을 분리한다. 주기는 충돌 전 715분, 뒤 682분이다. 시간은 같은 기준점에서 누적하고 각도 표시에만 360° 나머지를 쓴다. 궤도 반지름의 모형 비는 `(682/715)^(2/3) ≈ 0.969`다. 단위 테스트에 24시간과 720시간을 모두 넣는다.
2. `BeltDeflectView.tsx`의 `deflect` 탭 안에 디모르포스와 아포피스 두 보기를 둔다. 디모르포스에서 ‘한 바퀴 재기’를 누르면 1초=1시간으로 0°에서 시작해 한 바퀴가 끝나야 기록이 열린다. ‘DART 충돌’은 1.2초 연출 뒤 충돌 상태로 전환하고 그 상태의 측정 횟수를 0으로 돌린다. ‘충돌 전으로’에서도 다시 측정한다. 동작 줄이기에서는 같은 결과에 즉시 도달한다. 몸체 지름 730 m와 151 m의 상대 크기는 맞추고, 궤도 그림의 간격은 수업용임을 적는다.
3. ‘충돌 전·충돌 직후·하루 뒤·한 달 뒤’ 단계와 ‘부딪히지 않았다면’ 점선 궤도를 제공한다. 하루 뒤에는 실제 2.11바퀴·비충돌 2.01바퀴·35.1° 앞, 30일 뒤에는 63.3·60.4·2.9바퀴 앞을 표시한다. 마지막 장면에서 화면 각만으로 앞섬을 판정하면 틀리므로 누적 회전을 주 계기로 쓴다. 예측 변화 10분과 측정 변화 33분을 같은 축에서 비교한다.
4. 아포피스 SVG의 ‘달 궤도까지’와 ‘지구 가까이’에서 지구 중심을 공통 원점으로 유지한다. 지표 기준 32,000 km에 평균 반지름 6,371 km를 더한 38,371 km가 최근접 위치다. 정지 궤도 중심 반지름 42,164 km, 달 거리 384,400 km를 같은 기준에서 비교한다. ‘지나가기’는 6초, 최근접에서 0.8초 머물고 동작 줄이기에서는 그 자리에서 정지한다. 직선 궤적과 과장한 천체 점은 모형 표기로 설명한다. 두 축척에 근접일과 원설계의 충돌 위험 설명을 항상 표시한다. 원설계의 DART·Hera·아포피스/OSIRIS-APEX 카드는 구현 때 원문을 열어 사건·예정·확인일을 갱신하고 계산 상수는 별도로 관리한다.
5. `buildBeltDeflect(impacted, timedLaps)`는 정수 1~99회만 기록한다. `lesson:'deflect'`, `modelVersion:'deflect-v1'`, `impacted`, `periodMinutes`, `timedLaps`를 검증한다. 지점은 `belt_deflect`, 시나리오는 `belt-deflect-v1`, 장비는 `optical`이다. `dimorphos-deflection`은 충돌 전·뒤가 한 장씩인 경우만 인정한다. 같은 상태 둘은 다음에 재야 할 상태를 알려준다. 아포피스 통과와 시간 건너뛰기는 주기 측정 증거를 만들지 않는다.
6. **인수**는 충돌 전 11시간 55분과 뒤 11시간 22분이 각기 측정 완료 이후 저장되는지 본다. 전·전 또는 뒤·뒤 조합과 측정 횟수 0은 거부하고 전·뒤 한 쌍과 정답은 재접속 뒤에도 보존한다. 아포피스의 최근접점은 두 축척 모두 지구 원 밖, 정지 궤도 안이고 달 거리의 약 0.100배다. 가까운 축척에서 달 궤도가 화면 밖으로 나가는 것도 정상이다.

## 5. 일반 비행에 소행성대와 트로이 무리 표시하기 · W60–W61

**선행 작업** W00의 고정 장면 여섯 개와 W01의 거리·분포·시계 함수를 준비한다. 수업 화면의 2D 지도와 일반 비행의 3D 렌더러는 같은 분포 모형을 읽는다. 두 화면의 시간 단위는 서로 다르다. 수업은 년, 일반 비행은 `simOrbit`의 1배속 초다. 원 상세 설계 §9, §13 Q6, 부록 A.12/B.7에 대응한다.

**현재 코드에서 재사용할 경계** `src/app.js`의 태양계 그룹 `sysGroup`, `setSolo(id)`, `applySceneTime()`, `window.__dbgState`, `__seek`를 잇는다. 현재 `src/kuiper-flight-world.js`의 점과 근접 바위는 해왕성 밖 카이퍼 벨트용이다. 화성–목성 구간에는 전용 점군·표식·단위 테스트가 없다. 탐사 화면은 `ExplorationScreen.tsx`에서 `flightAdapter`로 별도의 3D 장면을 연다. 이번 적용 대상은 일반 비행의 `sysGroup` 하나다. [행성과 선택용 메시 생성](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/app.js#L1044) · [카이퍼 비행의 분포 영역](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/kuiper-flight-world.js#L228) · [탐사 장면 생성](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/exploration/ExplorationScreen.tsx#L265)

### W60 · 고정 시각을 받는 점군 렌더러

1. `src/asteroid-belt-flight.js`에 `createAsteroidBeltFlight({parent, invalidate})`를 만든다. W01의 결정적 분포에서 `gap`인 점을 거르고, `asteroid-belt` 그룹에 아래 표의 `THREE.Points` 세 개만 붙인다. 위치 버퍼는 생성할 때 한 번 할당한다.

   | 층 | 개수와 초기 조건 | 화면 표시 |
   |---|---|---|
   | `asteroid-belt-points` | 1,200점, 2.1~3.2 AU → 7.223~8.120 U, 1배속 한 바퀴 78.67~106.17초. 안쪽이 빠르다 | 1.6 px, `#cdbb9d`, 불투명도 0.7 |
   | `jupiter-trojans` | 160점, 양쪽 각 80점. 9.75 ± 약 0.12 U, 목성 기준 ±60° 부근에 ±22° 폭으로 흩어진다. 150초에 한 바퀴 | 띠와 같은 재질 설정 |
   | `ceres-vesta-marks` | 세레스 7.77 U·95.8초·시작 200°, 베스타 7.44 U·85.5초·시작 320°. 높이 0. 시작각은 연출값 | 4 px, `#fff1cf`, 불투명도 1. 이름표와 선택 영역 없음 |

2. 세 층 모두 `PointsMaterial`의 `sizeAttenuation=false`, `transparent=true`, `depthWrite=false`를 쓰고 `frustumCulled=false`로 둔다. `update(simSeconds)`는 절대 시각으로 좌표를 계산해 기존 `Float32Array`에 덮어쓴다. 같은 시각이면 버퍼 버전도 그대로다. 띠의 높이는 AU당 약 0.8152 U로 압축한다. 세 공명 간극은 비우고 트로이는 일반 비행에서 목성에 대한 각도 차를 고정한다. 실제 공명과 148년 흔들림을 체험하는 곳은 수업 보기다.
3. `setVisible(bool)`은 값이 바뀔 때만 `invalidate()`를 부른다. `dispose()`는 부모에서 그룹을 떼고 소유 geometry와 material을 해제한다. `debug()`에는 각 점의 수, `visible`, 마지막 계산 시각을 담는다. `BODIES`, `hitMeshes`, `flightBodies.register`, 천체 선택 목록에는 추가하지 않는다. `setVisible()`로 가린 뒤 다시 켜도 점 개수가 증가하면 실패다.
4. `tests/asteroid-belt-flight.test.js`에서 부록 B.7의 다섯 사례와 저장소 전용 기준점 사례를 실행한다. ① 1,200/160/2 및 재질 ② 띠 범위·두께와 2.47~2.53, 2.80~2.85, 2.94~2.975 AU 간극 내부 점 0개 ③ 10초 뒤 베스타의 이동각이 세레스보다 크고 동일 시각 재요청 시 버퍼 버전 동일 ④ 0/37.5/75초 목성 방위 0/90/180°에서 양쪽 트로이군의 상대각과 반지름 유지 ⑤ 가시성 전환·자원 해제 ⑥ 화성/목성의 `FLIGHT_ANCHORS`가 `cfg.orbitD*K`, `2.5*ORBIT_T[id]`, `parseFloat(cfg.au)`와 일치. 이 단계는 아직 장면에 연결하지 않으므로 기준 캡처 여섯 장 모두 동일해야 한다.

### W61 · 게임의 시계와 시점에 연결하고 변경된 장면 검수

1. `src/app.js`에서 행성 생성 반복문이 끝난 지점에 `createAsteroidBeltFlight({parent:sysGroup,invalidate:invalidateScene})`를 한 번 호출한다. `applySceneTime()` 안의 마지막 장면 동기화 위치에서 `update(simOrbit)`를 호출한다. 독립 시계나 별도 애니메이션 루프를 추가하지 않는다. [`simOrbit` 갱신 경로](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/app.js#L3538)
2. `setSolo(id)`에서 기존 전체 보기 조건 `!id || wideView`에 따라 점군을 보인다. 홈·위에서 보기·우주선 비행·태양풍 전체 보기에서 표시하고 천체 단독 근접 화면에서는 숨긴다. 혜성 꼬리 관측은 현재 부모 `sysGroup` 전체를 감춘다(`enterCometObservation` 405~409행). 이 흐름을 재사용해 진입 중 점이 사라지고 복귀 시 기존 시점에 맞게 나타나는지 확인한다. 기존 ‘궤도선’ 스위치의 on/off만으로 띠가 사라지면 실패다. 일반 비행의 방향키, 목표 선택, 속도, 충돌 판정에는 손대지 않는다. [현행 선택 처리](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/src/app.js#L2209)
3. `window.__dbgState().asteroidBelt`를 연결한다. 캡처 모드에서 `__seek(3) → __seek(40) → __seek(3)` 순으로 호출한다. 기존 `window.__scene.getObjectByName('asteroid-belt-points')`의 위치 버퍼 첫 세 성분이 첫째·둘째에서 다르고 첫째·셋째에서 같은지 기록한다. `__select('mars') → __views.home()` 뒤 `visible=false → true`, 근접·복귀 뒤 `1200/160/2`도 확인한다.
4. `scripts/mars-seasons-baseline-qa.mjs`의 기존 안정화·해시 계산을 이용해 `scripts/asteroid-belt-baseline-qa.mjs`를 만든다. `?capture&t=3&solar=off`, 같은 Chromium/그래픽 백엔드, 1440×900, DPR 1에서 `home, top, mars, jupiter, saturn, sun`을 두 번씩 캡처한다. 이미지 경로는 `--shots`, 비교용 `report.json`의 부모 폴더는 `QA_OUTPUT_DIR`로 각각 준다. W00에 저장한 `baseline/report.json`과 비교할 때 W61에서만 `home,top` 차이를 허용한다. 두 장면에서 띠·트로이·표식이 실제로 생겼는지 앞뒤 이미지를 대조한다. 허용 목록은 그림 변화 자체를 증명하지 않는다. 화성·목성·토성·태양 네 장면은 해시가 같아야 한다. 그 다음 통합 단계에서는 W61의 `stage6/report.json`과 여섯 장 모두 동일해야 한다. [기존 기준 캡처 스크립트](https://github.com/kimyounggaur/the_moving_solar_system/blob/e26bfd36dcd8a1608bfde5b1b9ac44be78fdf3de/scripts/mars-seasons-baseline-qa.mjs#L16)
5. `npm run check` 후 인트로와 태양풍 전체 보기(`scripts/intro-browser-qa.mjs`, `scripts/solar-wind-regression-qa.mjs`), 기존 카이퍼 직접 비행에서 회귀를 확인한다. 같은 기기·시점·배속에서 전후 프레임 시간과 `renderer.info.render.calls`를 비교하고 관측 조건을 남긴다. 고리·꼬리·광구 앞뒤의 투명 점이 잘못 겹치는지도 본다. `docs/qa/asteroid-belt/stage6/`에 앞뒤 이미지 두 쌍, 비교 보고서, 달라진 이유를 남기면 비행 단계가 끝난다.

## 6. 기존 일지와 롤북에 반영

### 공통 일지·롤북·통합 검색에 연결하기 · W70~W71

1. 다섯 보기에서 기록을 만들어 위 표로 미션을 끝낼 수 있을 때 `journal-texts.ts`의 `MISSION_COPY` 끝에 새 다섯 개를 추가한다. 현재 12개를 기존 순서로 유지해 총 17개다. `missions.ts`의 `validateMission()`은 소행성대 ID에서 `beltMissionVerdict()`에 위임한다. `JournalPanel.tsx`의 다음 관측·후보·자동 선택에 같은 미션 매핑을 사용한다. 공통 일지의 ‘소행성대에서 기록하기’는 `ExplorationScreen.tsx`의 `observeFromJournal()`을 통해 해당 보기로 연다. 두 일지에서 같은 근거·답·설명을 저장하면 같은 문구와 완료 상태를 보여야 한다.
2. `src/rulebook/content.ts`에서 `kuiper-navigation` 앞에 `asteroid-belt` 장 ‘소행성대와 트로이 소행성’을 추가한다. 띠 지도, 빈 줄과 목성의 박자, 세레스·베스타, 트로이, 길 바꾸기 다섯 절에 각각 설명 2문단, 학생 조작 약 4단계, 실제 앱 캡처 한 장과 대체 텍스트·캡션을 넣는다. `docs/qa/deimos/rulebook-captures.md`의 방법을 재사용해 `public/rulebook/asteroid-belt-{map,gaps,worlds,trojans,deflect}.webp` 다섯 파일을 마련한다. 공통 미션 장 제목을 ‘열일곱 관측 미션 완성하기’로 맞추고 ‘미션 13~17 · 소행성대’ 절에 증거 쌍을 설명한다.
3. `AsteroidBeltScreen.tsx`의 ‘롤북’은 기존 `openRulebook({ sectionId: 'asteroid-belt', returnFocus: trigger, onClose: resume })`로 해당 장을 연다. 대화상자 중첩 시 배경 `inert`·재생 중지, 닫을 때 포커스 복귀, 모듈 로드 실패 시 재시도 가능한 안내를 검수한다. 카이퍼 화면의 `openGuide()`가 기존 본보기다.
4. `src/rulebook/search-catalog.ts`에 기능 ID `belt-map`, `belt-gaps`, `belt-worlds`, `belt-trojans`, `belt-deflect`를 각 절에 연결한다. 한글·영문·약칭은 원문 §10.4의 목록을 모두 옮긴다. `missionDestinations`, `missionAliases`를 다섯 미션과 미션 13~17까지 확장하고 `mission-tab`의 미션 개수도 맞춘다. **기존 일치 결과를 보존한다.** ‘궤도 공명’은 카이퍼 수업과 커크우드 틈 모두에, ‘베스타’는 NASA 전시가 활성인 경우 기존 전시와 새 수업 양쪽에 연결한다. 천체 찾기 목록에는 이 영역을 넣지 않는다.
5. **검수** `src/exploration/rulebook-content.test.ts`, `rulebook-search.test.ts`, `missions.test.ts`에 17개 미션, 장·절·실재 그림 경로, 신구 검색 공존을 검사한다. ‘소행성대’, ‘커크우드 틈’, ‘트로이 소행성’, ‘라그랑주점’, ‘DART’, ‘아포피스’, ‘세레스’ 각각의 결과를 열어 올바른 절에 도착하는지 확인한다. 공통 일지 → 각 보기 → 기록 → 수업 일지에서 결론 → 공통 일지의 완료 확인을 수행하고, 반대쪽에서 저장한 결론도 새로 연 수업 일지에서 확인한다.

### 기능과 검색어의 목적지

| 기능 id | 이름 | 가는 곳 | 별칭 |
|---|---|---|---|
| `belt-map` | 소행성대 보기 | `asteroidBelt` | 소행성대, 주 소행성대, 소행성 띠, asteroid belt, main belt, 띠 지도, 줄 세우기, 우주선 지나가기, 실제 비율, 간격 계기, 질량 저울 |
| `belt-gaps` | 빈 줄과 공명 세기 | `beltGaps` | 커크우드 틈, Kirkwood gap, 빈 줄, 궤도 공명, 3:1 공명, 공명 세기, 만나는 자리, 거리별 개수 |
| `belt-worlds` | 세레스와 베스타 | `beltWorlds` | 세레스, Ceres, 베스타, Vesta, 왜행성, HED 운석, 운석의 고향, 휘석, 레아실비아, 스펙트럼 견주기 |
| `belt-trojans` | 트로이 소행성 보기 | `beltTrojans` | 트로이 소행성, 트로이 무리, Trojan, 라그랑주점, L4, L5, 목성과 함께 돌기, Lucy, 루시 |
| `belt-deflect` | 소행성의 길 바꾸기 | `beltDeflect` | 행성 방어, DART, 다트, Hera, 헤라, 디모르포스, 디디모스, 아포피스, Apophis, 지구 근접 소행성, 정지 궤도 |

| 미션 | 별칭 |
|---|---|
| `belt-crossing` | 소행성대 미션, 우주선 지나가기 미션, 미션 13 |
| `kirkwood-gap` | 빈 줄 미션, 커크우드 틈 미션, 미션 14 |
| `vesta-meteorite` | 운석 미션, 베스타 미션, 미션 15 |
| `jupiter-trojans` | 트로이 미션, 미션 16 |
| `dimorphos-deflection` | 길 바꾸기 미션, DART 미션, 미션 17 |

## 7. 통합 인수 · W72

### 사용자가 밟는 순서로 검사하기

아래 표는 원 상세설계 §13.2의 브라우저 검사 41건을 묶은 것이다. 각 묶음 안에서는 사례별로 합격·실패·미실행을 별도로 적는다. 개발 중에는 해당 수업 묶음만 실행할 수 있고, 마지막에는 실제 두 진입점으로 전체를 돌린다.

| 사례 번호 | 조작과 확인값 |
|---|---|
| Q0 | 정해진 시각에서 여섯 뷰를 두 번 그린다. W00 대비 W14·21·31·40·51은 전부 동일, W61은 홈·위에서 보기 두 장만 변경, W72는 W61 대비 전부 동일해야 한다. |
| Q1-1~Q1-10 | 화성·목성만 입구 노출, 캡처에서는 숨김. 화성 직접 진입과 탐사 도구 줄에서 각각 열고 Esc·뒤로 닫아 원래 포커스와 조종을 확인한다. 1년의 118°·63°·55°, 상세·0년의 7개·0개를 확인한다. 두 기록과 설명을 저장하고 새로고침한다. 공통 일지의 이름과 사진칸 생략, 좁은 두 화면, 동작 줄이기, 재진입 시 동일한 분포를 검사한다. |
| Q2-1~Q2-6 | 70개 막대의 합 1,200→1,440, 다섯 공명 표시, 10회 만남에서 2곳·180°와 10곳·약 52°를 확인한다. 2.82 AU 입력이 2.8251 AU/5:2에 맞고, 소리를 켜지 않아도 3:1 여섯 단계가 완료되어야 한다. 적합한 두 기록과 2.51 AU가 섞인 기록을 각기 제출한다. |
| Q3-1~Q3-6 | 처음에는 HED만 측정됨. 베스타·세레스 측정 후 골과 반사량, 2 m 낙하의 네 시간을 본다. HED+베스타와 HED+세레스를 각각 제출한다. 일반 비행에서 NASA 자료를 열어 앞 세 항목과 닫기 포커스를 확인한다. 탐사 오버레이에서는 NASA 진입 버튼이 숨겨진다. |
| Q4-1~Q4-4 | 목성 카드에서 트로이 보기가 열린다. 반 바퀴는 5.93년, 목성 방향 180.0°, 상대각 59.7°다. 회전 보기에서 단계 이동 때 목성이 기준점에 고정된다. 별 고정 처음·반 바퀴, 처음·¼바퀴, 회전 보기 혼합을 각각 제출한다. |
| Q5-1~Q5-5 | DART 충돌 전후 별도로 한 바퀴를 재고, 하루·한 달 시점을 각각 본다. 두 측정 기록만으로 미션을 마친다. 아포피스의 두 축척에서 최근접점이 지표 밖·정지 궤도 안에 있고 ‘부딪히지 않아요’ 설명이 계속 보인다. |
| Q6-1~Q6-3 | 일반 비행 디버그 수치 1,200/160/2를 확인한다. 화성 단독에서는 숨고 홈에서 복귀한다. 3초→40초→3초의 위치가 바뀌고 원래 시각에서 정확히 재현된다. |
| Q7-1~Q7-6 | 공통 일지의 13~17번째 순서, 두 일지의 완료 동기화, 다섯 관측 복귀 경로를 확인한다. 롤북 다섯 절의 삽화를 모두 실제로 열고, 수업에서 롤북을 연 뒤 닫아 포커스를 확인한다. 한글·영문·약칭·기존 검색어로 검색해 해당 절을 선택한다. |

### 실행 조건과 결과 파일

1. 개발자가 추가할 `scripts/asteroid-belt-browser-qa.mjs`는 빌드된 앱의 미리보기 서버를 대상으로 한다. 데스크톱 기능 검사는 1280×720, 모바일은 390×844 및 320×568, 고정 장면 해시 전용은 1440×900/DPR 1로 구분한다. 브라우저의 `pageerror` 및 같은 출처의 400 이상 응답은 정상 사용 시나리오에서 0건이어야 한다. 저장 실패·모듈 로드 실패를 주입하는 검사는 별도로 표시한다.
2. `npm run check` 외에 `scripts/panel-ux-browser-qa.mjs`, `scripts/rulebook-browser-qa.mjs`, `scripts/kuiper-browser-qa.cjs`를 기존 사용법으로 실행한다. 인트로의 네트워크 재시도, 기존 방향키 조종, 카이퍼·포보스·데이모스 진입, NASA 자료 뷰어를 지나 새 경로가 기존 입력이나 포커스를 가로채지 않는지 본다.
3. `role="status"`는 정지·저장·오류 상태를 알린다. 매 프레임 숫자를 낭독하지 않는다. SVG·캔버스는 현재 결과를 설명하는 대체 문장, 스펙트럼은 선 모양과 이름, 공명은 소리 없이 읽을 바퀴 수를 제공한다. 모션 감소 환경에서는 자동 재생 없이 다섯 미션의 근거를 모두 만들 수 있어야 한다. 수업 탭이 가려지면 시계를 정지하고 프레임 시간차 상한은 0.1초로 둔다.
4. 실제 화면에서 띠 지도 라벨 겹침, 실제 비율 화면의 빈 이유, 스펙트럼 선 구별, 좁은 행성 카드 버튼, 아포피스의 두 거리 단위, 비행 프레임 시간과 투명 오브젝트 겹침을 확인한다. 실기기·화면 낭독기 검사를 실행하지 못한 경우 장치·항목과 미실행 상태를 남긴다.
5. `docs/asteroid-belt-acceptance.ko.md`에 검증한 커밋, 실행 환경·명령, 전후 테스트 수, Q별 실제 결과, 홈·위에서 보기의 전후 이미지 두 쌍, 기존 기능의 회귀 결과를 남긴다. 미해결 실패는 단계와 재현 순서를 붙인다. 새 해시를 저장하기 전에 차이가 소행성대·트로이·두 표식에서만 생겼는지 확인한다.

### 수치와 문구에서 틀리기 쉬운 경계

- 지도에서 길에 닿은 점은 화면 픽셀 폭으로 센다. 근접 통로의 약 3개는 부피와 밀도로 얻은 기대 개수다. 약 22만 km는 기대 개수가 1이 되는 반경이다. 세 값에는 각각 단위와 가정을 붙인다.
- 1년 뒤의 각도 차이는 원시 계산값 약 55.449°를 한 번 반올림해 55°로 표시한다. 이미 반올림한 55.5°를 다시 반올림하지 않는다.
- 한 바퀴 앞서는 시각의 입력은 `daysToLeadOneLap()`의 정밀값이다. 화면에 쓴 ‘10.26일’을 계산에 다시 넣지 않는다. 한 달 뒤에는 각도와 누적 바퀴를 함께 표시한다.
- 기록의 `kind='education_model'`을 유지한다. 실제 기관 자료에서 확인하는 사건·일정·스펙트럼 흡수 위치, 수업에서 가정한 점 크기·궤적·반사량을 화면 캡션과 출처 카드에서 구별한다. 사례 확인일은 실제 검토일을 쓴다. 원본 설계서의 날짜를 새 검증일로 복사하지 않는다.

## 부록 · 개발 때 바로 찾아볼 자료

두 원문 가운데 수치와 판정의 기준은 상세설계 §3~11 및 부록 A·B다. 문구 전체는 §14, 개발·검수 사례의 원번호는 §12~13을 사용한다. 아래 링크로 원본의 계산식과 전체 테스트 예시를 다시 열 수 있다.

- [첨부 구상안 · 움직이는 태양계 소행성대 보강안](https://chatgpt.com/library?file_id=libfile_fde3_f-dba95cd4c0f08191a15004df29fe2f72_92460b995f488191a76771d45bb40546&account_id=personal)
- [첨부 상세설계 · asteroid-belt-design.ko.md](https://chatgpt.com/library?file_id=libfile_fde3_f-1159dcb7b2988191b06759dc01f40716_92460b995f488191a76771d45bb40546&account_id=personal)

### 새 자료 카드 20개의 원문 주소

각 행은 첨부 문서에 지정된 원문 주소다. 구현 시 최종 페이지의 제목·기관·공개일·자료 유형을 확인해 기록한다. 기존 달 자료 카드 `nssdc-moon`은 그대로 사용한다.

| 새 자료 ID | 첨부에 지정된 출처 |
|---|---|
| `belt-nasa-facts` | [NASA · Asteroid Facts](https://science.nasa.gov/solar-system/asteroids/facts/) |
| `belt-swri-density` | [SwRI · The Density of the Asteroid Belt](https://lucy.swri.edu/MainBeltDensity.html) |
| `belt-astronomy-spacing` | [Astronomy · How do spacecraft avoid collisions in the asteroid belt?](https://www.astronomy.com/science/how-do-spacecraft-avoid-collisions-in-the-asteroid-belt/) |
| `nssdc-asteroids` | [NSSDC · Asteroid Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/asteroidfact.html) |
| `nssdc-jupiter` | [NSSDC · Jupiter Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupiterfact.html) |
| `nssdc-earth` | [NSSDC · Earth Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html) |
| `nssdc-sun` | [NSSDC · Sun Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html) |
| `belt-jpl-distribution` | [JPL SSD · Asteroid Main-Belt Distribution](https://ssd.jpl.nasa.gov/diagrams/mb_hist.html) |
| `vesta-dawn` | [NASA · Dawn at Vesta](https://science.nasa.gov/mission/dawn/science/vesta/) |
| `vesta-nasa` | [NASA · Vesta](https://science.nasa.gov/solar-system/asteroids/4-vesta/) |
| `ceres-dawn` | [NASA · Dawn at Ceres](https://science.nasa.gov/mission/dawn/science/ceres/) |
| `vesta-desanctis-2012` | [De Sanctis 외 · Overview of Vesta Mineralogy Diversity (2012)](https://ntrs.nasa.gov/api/citations/20120001854/downloads/20120001854.pdf) |
| `ceres-ammannito-2016` | [Ammannito 외 · Distribution of phyllosilicates on the surface of Ceres (Science, 2016)](https://faculty.epss.ucla.edu/~ctrussell/russell_bib.html/papers/distribution.pdf) |
| `vesta-dawn-press-2012` | [NASA 보도자료 · Dawn Spacecraft Reveals Secrets of Large Asteroid (2012년 5월 10일)](https://nssdc.gsfc.nasa.gov/planetary/text/dawn_pr_20120510.txt) |
| `psyche-jpl-2026` | [JPL · NASA's Psyche Mission Aces Mars Flyby, Targets Metal-Rich Asteroid](https://www.jpl.nasa.gov/news/nasas-psyche-mission-aces-mars-flyby-targets-metal-rich-asteroid/) |
| `trojans-lucy-2026` | [NASA Lucy 블로그 · Lucy Reaches Trojan Asteroid Region (2026년 10월 28일)](https://science.nasa.gov/blogs/lucy/2026/10/28/nasas-lucy-reaches-trojan-asteroid-region-5-years-after-launch/) |
| `dart-esa-hera-2026` | [ESA · Hera spacecraft in 'rectangular orbit' around target asteroids (2026년 11월 11일)](https://www.esa.int/articles/hera-spacecraft-in-rectangular-orbit-around-target-asteroids) |
| `dart-dlr-hera-2026` | [DLR · Asteroid defence: Hera spacecraft reaches its destination (2026년 11월 25일)](https://www.dlr.de/en/latest/news/2026/asteroid-defence-hera-spacecraft-reaches-its-destination) |
| `apophis-nasa` | [NASA · Apophis Facts](https://science.nasa.gov/solar-system/asteroids/apophis-facts/) |
| `apophis-esa-2029` | [ESA · Earth's gravity will alter Apophis' orbit during 2029 flyby](https://www.esa.int/ESA_Multimedia/Images/2021/03/Earth_s_gravity_will_alter_Apophis_orbit_during_2029_flyby) |
