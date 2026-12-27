# 움직이는 태양계 · 19개 천체 3D 착륙·접안·대기 강하 개발 기록
- 2026-12-27 (KST) · 설계서 v1.0
- 원본: `움직이는태양계_19개천체_3D착륙_접안_대기강하_모션_상세설계서_v1.0.md`
- 비교 기준: `ed75b05195c897306610e206355f5bb75119058a` (main, PR #75 병합 후)
- 이 브랜치는 개발 결과 및 시험 근거이며 운영 배포 승인이 아닙니다.

## 단계별 구현
| 단계 | 구현한 기능 | 확인 범위 |
|---|---|---|
| L-0 | 19개 카드 및 기존 물리·기록 보호, 기존 main 검사 기준 | 기준 Node 581 + Vitest 712, 타입·빌드 통과. 설계서 §15 재현 스크립트 통과 |
| L-1 | 관측/비행 출처와 회차, 취소·중복 진입 방지, 준비 지연 대응, 접근–강하 높이 일치 및 이탈 경로 | 근접 관측 및 비행 UI 실제 브라우저; 13곳 비달 직접 조종 접근 종점 투영 비교 |
| L-2 | 1–6 시점, 궤도 시점 원호 보간, 다리/접촉 완충/그림자/분사, 2D 수치 대체 | 19개 카드×시점×단계 유한값, 접점 2cm 이내 대체 기체 리그, 시점/물리 분리 |
| L-3 | 포보스·데이모스의 비구형 접근, 전후 제어, 잠금·해제 및 반동 | 0.3/0.6 경계와 재접근; 데이모스 관측 시 비행 목표 달 보존 |
| L-4 | 달 외 8개 역추진 착륙의 지형 색·대표 지형·하늘, 착지 및 이탈 | 각 몸체별 모형, 수치 기준·두 출처 자동 착륙 |
| L-5 | 지구·화성·타이탄 낙하산 전개→안정화→접촉, 타이탄 회수 표현 | 전개 중 물리 시계 보존, 세 천체 각각 두 출처, 타이탄 엔진 0 확인 |
| L-6 | 샛별호 고도 기반 카메라, 다섯 지점, 풍선·별도 착륙선·지표 접촉, 마지막 신호와 B 기록 | 다섯 곳 단위 검증, 실제 WebGL 건너뛰기/기록 B/원래 화면 복귀 두 출처 |
| L-7 | 거대행성 4개 탐사정 분리, 1 bar 모형 전환, 구름·연무와 2/5/10/20 bar 진행, 20 bar만 완료 기록 | 네 천체 두 출처, 중간 기압은 미완료, 안정적 회차 ID |
| L-8 | 표면 하늘·낙하 실험·사진·수첩·기존 탐사 기능, 이륙/이탈/전용 수업 되돌리기 | 중복 방문 제거, 1 bar 탐사계획 기록 보존 및 미완료 처리, 480px 사진 제한, 원래 화면 복귀 |
| L-9 | 모바일 계기, 동작 줄이기, 그래픽 손실·모형 대체, 롤북·검색 갱신 | Node 596 + Vitest 727 = 1,323 통과. 타입 검사 및 Vite 빌드 성공. 추가 실기기 검증은 아래 참조 |

## 검증 방식
- Node 24.24.0, Chromium 158.0.8127.0, SwiftShader 소프트웨어 WebGL, 로컬 Vite.
- `scripts/landing-motion-browser-qa.mjs`: 개발 접근 위치 fixture로 비행을 접근 직전에 놓은 후 실제 따라가기와 버튼을 사용. 관측 경로는 운영과 동일한 `VITE_CELESTIAL_TRAVEL_ENABLED=1`에서 실제 선택 UI로 목표를 보존함. 원래 시뮬레이션의 선택, 목표, 앵커, 우주선 위치/속도/방향, 시점, 궤도 및 자전 시간을 비교하고 접지/20 bar/B 기록의 한 건 증가를 확인. 감속은 실제 solver, 화면은 체크포인트 렌더링. 금성은 독립 수업 건너뛰기 기능으로 B/복귀 확인(물리 전 구간은 단위 시험). 이 자료로 GPU 프레임률이나 연속 모션 영상을 증명하지 않는다.
- `scripts/landing-browser-qa.mjs`: 접근 위치 fixture 없이 실제 달 접근·따라가기, 직접/자동 착륙, 사진(360×480), 낙하 실험, 하늘 보기, 시간과 비행 복귀, 동작 줄이기 및 컨텍스트 손실 복구, WebGL 없는 새 탭의 정지 그림/과거 기록 4건 읽기, 명암 목표 4.5:1 검사를 통과. 최초 검사에서는 기존 3건 기대값이 새로운 수치 강하 완료를 반영하지 못해 실패했고, 실제 완료 4건 및 포스터의 미기록 조건으로 수정해 전체 재검사 통과했다. [실행 결과](qa/landing-motion/lunar-full-route.json).
- `scripts/landing-motion-interaction-browser-qa.mjs`: 320×568 화면, 시점 선택·물리 시계 분리, 그래픽 손실시 수치 유지, 낙하산 압축, 탐사정 인계, 최초 부팅 정지 그림의 비완료 처리. 390×844 실제 픽셀 샘플도 별도로 확보.
- `scripts/celestial-landing-browser-qa.mjs`: 기존 경량 천체 17곳 조작 및 복귀, 17/17 통과(3D 증거로 세지 않음).
- `../design/replay.sh`의 원본 설계서 §15 스크립트와 동일한 실행: [수치 로그](qa/landing-motion/solver-replay.txt). 자동 모드 120/60/30/20 Hz 결과 일치 및 거대행성 네 곳 20 bar 종점 검증.
- 초기 시행에서 소프트웨어 그래픽의 금성 자동 재생·스크린샷 시간 초과와 토성 100배속(모형 시간 101초 이상) 90초 제한 문제가 발생했다. 금성의 명시적 건너뛰기 통합 시험과 독립 수업 5개 지점 시험, 거대행성 고정 시계 시험으로 재검증했다. 시간 초과 원인은 실패 기록으로 남기며 아래 집계에는 성공한 재시험만 포함한다.

## 실제 브라우저 76개 통합 경로 (최종 코드)

| 천체 | 1280×720 관측 | 1280×720 비행 | 390×844 관측 | 390×844 비행 | 완료 자료 |
|---|---:|---:|---:|---:|---|
| 달 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 수성 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 이오 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 유로파 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 가니메데 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 칼리스토 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 엔셀라두스 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 명왕성 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 카론 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 지구 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 화성 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 타이탄 | 통과 | 통과 | 통과 | 통과 | 유효 접지 |
| 포보스 | 통과 | 통과 | 통과 | 통과 | 접안 |
| 데이모스 | 통과 | 통과 | 통과 | 통과 | 접안 |
| 금성 | 통과 | 통과 | 통과 | 통과 | 지표 B(건너뛰기) |
| 목성 | 통과 | 통과 | 통과 | 통과 | 20 bar |
| 토성 | 통과 | 통과 | 통과 | 통과 | 20 bar |
| 천왕성 | 통과 | 통과 | 통과 | 통과 | 20 bar |
| 해왕성 | 통과 | 통과 | 통과 | 통과 | 20 bar |

**총 76회 통과 / 0회 실패 / 0 pageerror** (고정 시계, WebGL 체크포인트, 접근 위치 fixture 사용. 금성 4회는 독립 수업 건너뛰기 사용).

원본 JSON: [데스크톱 역추진](qa/landing-motion/desktop-retro.json), [데스크톱 접안·대기제동](qa/landing-motion/desktop-solid.json), [데스크톱 특수 경로](qa/landing-motion/desktop-gas.json), [모바일 역추진](qa/landing-motion/mobile-retro.json), [모바일 접안·대기제동](qa/landing-motion/mobile-solid.json), [모바일 특수 경로](qa/landing-motion/mobile-gas.json).

## 현재 남은 인수 항목
- 새 고정 장치/탐사정 전용 GLB 제작과 비달의 실측 DEM 고정밀 착륙 지역 결합은 포함하지 않았다. 기존 선체, 기존 텍스처/비구형 지도와 각 천체별 절차적 세부 지형 및 관절 메시를 이용한다. 실제 훈련/항법 목적으로 사용할 수 없는 교육용 모형이다. 1번 시점은 완전한 내부 조종석 대신 전방 카메라(자원 대체 경로)이다.
- 달 및 타 천체의 0.7/3.5/6.9초와 접촉 전후를 모두 연속 프레임으로 촬영한 영상, 9개 모든 CSS 화면의 전수 레이아웃, 200% 확대/스크린리더 실제 사용, Android/iPhone/교실 PC 실기기, 실제 GPU FPS 및 메모리 예산, 모든 Q01–Q24 세부 시험은 아직 전수 검증하지 않았다. 확인하지 않은 것을 통과로 표시하지 않는다.
- 기존 Vite 500kB 초과 번들 경고가 출력되며 빌드는 성공한다. 실제 기기 성능은 별도 검증해야 한다.

## 이미지 증거 (고정 시계, 실제 소프트웨어 WebGL)
- [모바일 데이모스 접근](qa/landing-motion/deimos-approach.png) · [장치 시점](qa/landing-motion/deimos-device.png)
- [모바일 화성 낙하산 전개 시작](qa/landing-motion/mars-chute.png) · [목성 탐사정 분리](qa/landing-motion/jupiter-separation.png)
- [데스크톱 데이모스 완료](qa/landing-motion/desktop-deimos-result.png) · [달 착륙 결과](qa/landing-motion/desktop-moon-result.png) · [화성 완료](qa/landing-motion/desktop-mars-result.png) · [목성 20 bar](qa/landing-motion/desktop-jupiter-20bar.png)

## 실행 명령
```bash
npm run check
node --test tests/landing-motion-scene.test.js tests/landing-motion-ui.test.js tests/landing-session.test.js
CHROMIUM_EXECUTABLE=/path/to/chromium PLAYWRIGHT_MODULE=/path/to/playwright-core QA_PRODUCTION_TRAVEL=1 QA_VIEWPORT=1280x720 QA_SCREENSHOTS=0 node scripts/landing-motion-browser-qa.mjs
CHROMIUM_EXECUTABLE=/path/to/chromium PLAYWRIGHT_MODULE=/path/to/playwright-core QA_PRODUCTION_TRAVEL=1 QA_VIEWPORT=390x844 QA_SCREENSHOTS=0 node scripts/landing-motion-browser-qa.mjs
```
