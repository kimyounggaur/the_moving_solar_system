# 인수 기준과 검수 경로

| 경로 | 확인할 동작 | 검증 수단 |
|---|---|---|
| 인트로 → 조종 / 관측 | 처음과 재방문, 장식 실패, 실제 준비 후 진입, 빠른 중복 입력, 숨김 탭 복귀, WebGL 실패 시 재시도 | intro-controller, intro-browser-qa, boot 오류 경로 |
| 조종석 → 시점 → 시간·소리 | 1/2/3/4와 같은 화면 버튼, 줌, 자전·공전, 시간 조절, 도움말의 키보드·터치 설명, 복귀 포커스 | ship-view / 비행·오디오 단위 테스트와 실제 화면 조작 |
| 천체 선택 → 관측 | 등록명·영문명·모행성 검색, IME 입력, 방향키/Enter/Escape, 0건과 초기화. 목표 지정과 관측을 구별 | body-search 단위 테스트, 토성·혜성·유로파·엔셀라두스·해왕성·아로코스 경로 |
| 장비 선택 → 측정 → 기록 | 미지원 천체와 위치·조준 조건 구분, 실제 수치와 과학 범례, 미션·기록 복원 및 저장 실패 | exploration Vitest, exploration-browser-qa의 장비·미션·저장 사례 |
| NASA 전시 | 초기 GLB 0, 선택한 모형만 요청, 55개 렌더, 40개 이미지 열기, 원본·메모·오류·재시도, 0건 복구 | nasa-remaster-browser-qa, nasa-gallery-interactions, ux-modal-browser-qa |
| 롤북 → 검색 결과 → 설명 | 기능·별칭·단축키의 기존 검색 결과, 장·절 이동, 그림 확대, 읽기·닫기·포커스 복귀 | rulebook-browser-qa의 native/search/integrated-search/layouts/zoom/classroom |
| 작은 화면·교실 | 가로 넘침, 첫 조종석 캡션·패드·레일 충돌, 검색과 본문 스크롤, 모션 감소, 200% 대응 | 데스크톱 및 터치 에뮬레이션, 1920×1080과 960×540 유효 뷰포트 |
| 성능 | 동일한 1280×820·전진 코스 30초 p95. +10%를 넘으면 원인 확인. 탭 복귀 후 캔버스 동일성 | QA 보고서와 브라우저 측정 원자료 |

## 적용 요소

| Lucian 요소 | 적용 지점 및 동작 |
|---|---|
| [039](https://lucianlabs.dev/uxui-prompt/#039), [463](https://lucianlabs.dev/uxui-prompt/#463), [464](https://lucianlabs.dev/uxui-prompt/#464) | 기존 이오 가시광·열화상 탭, 장비 다이얼, 노출 슬라이더 유지 |
| [412](https://lucianlabs.dev/uxui-prompt/#412), [415](https://lucianlabs.dev/uxui-prompt/#415) | 헤더 메뉴 열림·닫힘 형태와 현재 모드·천체 위치 |
| [416](https://lucianlabs.dev/uxui-prompt/#416), [424](https://lucianlabs.dev/uxui-prompt/#424), [437](https://lucianlabs.dev/uxui-prompt/#437) | 조작 장치별 도움말 탭, 조작 주제별 펼침, 실제 I 단축키 툴팁 |
| [417](https://lucianlabs.dev/uxui-prompt/#417), [429](https://lucianlabs.dev/uxui-prompt/#429) | 접이식 패널·모바일 시트, 등록 천체 자동완성 및 키보드 선택 |
| [433](https://lucianlabs.dev/uxui-prompt/#433), [434](https://lucianlabs.dev/uxui-prompt/#434) | 자전·공전 스위치와 기존 태양풍 상태, 검색·메모 입력 상태 |
| [435](https://lucianlabs.dev/uxui-prompt/#435), [438](https://lucianlabs.dev/uxui-prompt/#438) | 브라우저 저장 결과 안내 및 닫기, 실제 기록 쓰기 결과에 따른 버튼 상태 |
| [439](https://lucianlabs.dev/uxui-prompt/#439), [440](https://lucianlabs.dev/uxui-prompt/#440) | 자료 요청 중에만 보이는 자리 표시, 기록 없음·검색 0건과 복구 동작 |

조건부 후보 #470은 미적용했다. 현재 저장 계약에는 실행 취소가 없으며, 관측 기록 보존이 우선이다. 카메라·과학 모델·교육용 시뮬레이션에 장식 모션 감소 설정을 일괄 적용하지 않았다.

## 읽기 기준

패널 기준색 #15191F에 대한 sRGB 상대 휘도 계산 결과, 본문 #F3EFE7은 15.38:1, 보조 #BBB6AE는 8.75:1, 약한 안내 #928D85는 5.35:1이다. 포커스 #FFF5CA는 16.10:1, 조작 테두리 #77838D는 4.55:1이다. 이 값은 지정한 불투명 색 조합에 대한 계산이다. 사진 위 텍스트와 실제 프로젝터·TV의 대비는 환경별 확인이 필요하다.

## 실기기 및 수업 인수

- 노트북 HDMI/화면 공유와 TV 내장 브라우저에 각각 접속해 모델·연식·브라우저 버전·입력 장치를 기록한다. 첫 조종석, 전체화면, 롤북 검색·스크롤, 뒷자리에서의 본문 가독성을 확인한다.
- 실제 PC/모바일 GPU에서 동일 30초 코스를 측정한다. 실기기 목표는 PC 45 FPS, 모바일 30 FPS이며 평가 결과는 검수 환경과 함께 남긴다.
- 참가 승인 후 학생·교사 각 3–5명이 탐험 시작, 토성 선택, 시점 전환, 이오 관측, NASA 검색·메모를 수행한다. 목표는 첫 선택 10초 이내, 완료율 90%다. 자동화 소요시간과 참여자 과제 시간은 구분해 기록한다.
