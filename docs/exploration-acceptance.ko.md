# 움직이는 태양계 · 탐사 장비 통합 및 인수 기록

2026-12-02. 대상 저장소는 `kimyounggaur/the_moving_solar_system`이며 운영 주소는 [움직이는 태양계](https://the-moving-solar-system.vercel.app/)이다. 기준 main은 `5c7788e7d58ebf2732fcb6288e3cd38f21d86ad4`다.

[첨부 설계서 원문](exploration-design.ko.md)과 [첨부 에셋 검수](exploration-assets/runtime-staging.ko.md)를 기준으로 한다. 설계서가 당초 전제했던 별도 음악 선법 앱이 삭제되었으므로 W01~W14의 음악 관련 진입 및 회귀 조건은 원본 앱의 시작 화면·탐험·천체 상태·관측 프리셋 회귀 조건으로 적용했다. 음악 선법 퀴즈를 신규 기능으로 추가하지 않았다. 첨부 ZIP의 31종 GLB와 관련 미리보기, 아이콘, 텍스처, 저작권 및 출처를 적용했다.

## 실행 경로

- 시작 화면 → **탐사 비행** 또는 탐험 시작 → 상단 **탐사 장비** (PC I 키).
- 원래 탐험에서 지원 천체를 선택한 채 진입하면 해당 천체로 시작한다. 탐사 장비 대상은 설계의 13종이며 기타 천체에서 진입하면 달이 초기 대상이다.
- 탐사 장비 패널에서 장비 및 관측 지점을 선택 → 관측 위치로 이동 / 선택 지점 조준 → 촬영 또는 스캔 → 일지에 저장.
- 관측일지 · 미션에서 저장 기록과 두 관측 근거의 비교 및 결론 저장을 제공한다.
- 1~4 시점, 방향키, Space 상승, Shift 하강, I 장비, R 촬영·스캔, P 저장, Esc 닫기를 지원한다.
- **기존 탐험으로 복귀**는 기존 원본 장면의 천체, 공전 시계, 프리셋, 카메라, 비행 상태를 계속 사용한다. 기존 장면의 렌더 루프 및 소리를 탐사 중 일시 중단하고 기존 UI의 키 입력을 차단한다.

## 단계별 구현 및 검수

| 설계 단계 | 원본 앱 적용 내용 | 검수 |
|---|---|---|
| W01~W02 | Vite 기능 스위치 `VITE_EXPLORATION_ENABLED=0`, 시작/기존 탐험 진입, React 모듈 지연 로드, 원본과 동일 Three r180, 네 시점과 안전 관측점, 독립적인 교육용 탐사 장면 | OFF에서 탐사 요청 0, 원본 174개 단위 시험, 원래 카메라·천체 복원 |
| W03~W04 | 광학 확대/초점/노출, 표적 및 거리 검사, 실제 WebGL 촬영, IndexedDB 일지 | 실제 GLB 촬영 및 저장·중복 방지·재접속 |
| W05~W07 | 상대 열, 로컬 자기장 벡터 및 전역 자기권, 유선+우주선 위치 표식, 입자 3초 30회 표본 | 열점 비교, 자기권 낮/밤, 실제 탐지기 3D 미리보기, 데이터/사진 저장 |
| W08~W10 | 레이더 32개 표본의 경로, 특징 파장 두 개 선택 및 후보 판독, JPL 물리 상수의 낙하 실험 | 실제 WebGL 7장비 스캔에 포함, 모델 계산 단위 시험 |
| W11~W12 | 장비 지원 조건, 가설 분출 6초 1회, 자료 출처/증거 종류, 5개 미션과 짝 비교 | 13관측 기록, 5개 미션 완료·잘못된 근거 거부, 기록 유지 |
| W13~W14 | 고정 관측점 폴백, 모바일 3규격, 리소스 해제, 기존 시각화 회귀 | Chromium 실시간 WebGL 및 정적 경로, 20회 패널 반복, 컨텍스트 손실, 이전 천체의 관측 프리셋 |

## 테스트 재현

`npm run check`는 기존 Node.js 단위 174개, 탐사 Vitest 단위 45개, 신규 TS 모듈 타입 검사 및 Vite 빌드를 실행한다. 브라우저 스크립트는 외부 Playwright 설치 경로와 Chromium 실행 파일, 빌드의 HTTP 주소를 전달하는 기존 프로젝트 관례를 따른다.

```bash
npm run check
# dist를 HTTP로 실행한 후
QA_URL=http://127.0.0.1:4188 PLAYWRIGHT_MODULE=/path/to/playwright node scripts/exploration-browser-qa.mjs
QA_SECTIONS=webgl-mobile,webgl-instruments QA_URL=http://127.0.0.1:4188 PLAYWRIGHT_MODULE=/path/to/playwright node scripts/exploration-browser-qa.mjs
```

- 기본 브라우저 7개 그룹 및 보충 모바일 WebGL·7장비 실측 2개 그룹 통과. 원본 탐험에서 대상 선택 후 진입, 지연 초기화, 취소, 네 시점 및 단축키, 복귀, 재접속, 저장 거부 시 세션 대체, 모바일 가독성, 31 GLB/31 WebP 해시·HTTP 응답 확인. [기본](qa/exploration/browser.json) · [보충](qa/exploration/instruments-webgl.json) · [모바일](qa/exploration/mobile-webgl.json) · [보완 재검수](qa/exploration/browser-polish.json).
- 기존 혜성 두 꼬리, 엔셀라두스 분출/E 고리/내부 바다, 토성 근접 고리, 해왕성 고리, 명왕성·카론, 지구 자기권, 카메라 전환 회귀 통과. [원시 기록](qa/exploration/original-regression.json).
- 390×844 DPR1, 동작 줄이기, Chromium SwiftShader에서 예열 후 장비 패널 20회 열기·닫기 시 계측된 버퍼, 텍스처, 프로그램, VAO, FBO의 증감이 0이었다. RAF 중앙값 16.7ms, p95 33.3ms. 탐사 문맥 손실에서 현재 대상의 고정 관측점으로 전환되었다. [원시 기록](qa/exploration/resource.json). [기능 OFF](qa/exploration/feature-off.json).
- 31종 GLB 실제 Three 0.180.0 GLTFLoader 렌더 검수 성공. 원본 GLB 지오메트리 및 애니메이션 보존, 일부 불투명 맵 JPEG 압축, 미리보기 WebP 최적화. [에셋 결과](exploration-assets/runtime_browser_qa.json).

## 범위 및 추가 실측

탐사 장면의 U/거리/시간/자기권 경계/열/레이더/분광/입자 지수 등은 학습 모형이다. 기록마다 생성 방식과 출처가 붙으며, 실제 관측 수치와 실험 계산은 명시된 경우에만 사용한다. 유로파 개별 균열의 분출 위치·빈도는 확정되지 않았다. 실기기 GPU, Safari, 실제 스크린리더, 실제 보정 관측 제품의 정합과 30초×3회 기기별 성능 목표는 별도 검증 대상으로 남는다.
