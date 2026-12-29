# 그래픽 G-0∼G-11 구현 및 인수 기록

2026-12-29 (KST) · 대상: `kimyounggaur/the_moving_solar_system` · 기준 main `c6d622197e823654f8a41fa146c819f3f4b62e47` (PR #77)

원본 [G-0∼G-11 설계서](../../graphics-remaster-g0-g11.ko.md)를 그대로 보존한다. 이 기록은 구현·시험의 실제 범위를 정리하며 원본의 미확인 체크박스를 자동으로 완료 처리하지 않는다.

## 1. 변경과 공개 범위

| 단계 | 구현 | 시험 및 제한 |
|---|---|---|
| G-0 | PC·모바일×관측·비행×19 천체의 76개 고정 경로 식별자, A/B/C 재현 스크립트와 기준판 검사 | A 기준판 대표 28경로, B 전역 비활성 대표 8경로, C 76개 고유 경로. 개발 중 증분 실행이므로 최종 단일 커밋 76개 재촬영 또는 실기기 측정은 아님. |
| G-1 | 지표 트라이플래너, 경사 가중치·거리 페이드, 화성 지층, 얼음·암석별 결, 장식 인스턴스 범위 | 달·화성·유로파와 경사판 8쌍 실제 WebGL 비교, 동일 정점/인덱스 및 draw/triangle 수. 합성 질감은 교육용. |
| G-2 | 기존 투영에 발판 간격별 접촉 음영, 바퀴·근거리 암석 국소 AO, 셰이더 조립·컴파일 오류 시 기본 재질 복귀 | 고체 14곳 기존 접점 결과 유지. 로그 깊이 환경의 SSAO와 CSM은 구현/활성화하지 않음. 장식량은 입장 시 품질 기준으로 축소. |
| G-3 | 방향성 분자·전방 산란 근사, 지구/화성/타이탄 FogExp2 보정, 모바일 64×32 LUT, 무대기 기본색 | 달 진공/타이탄 원반 숨김 및 금성 고도별 변화 확인. 실측 대기 모델이 아닌 교육 시각화. |
| G-4 | 태양 가시율, 고리 감광, 화면 가장자리 광륜, 조종석 주광 독립, 현지 지형 능선 가림 | 단위 가림·고리·시야 시험. 달 기본(비리마스터) 지형 경로는 기존 깊이 가림 유지. 새로운 렌즈 플레어 체계는 추가하지 않음. |
| G-5 | 2·3번 시점 선택형 최근 이동 선, 기준계 연속 이동 보정, 모바일 25/PC 61점 버퍼, 8 분사구 국소 발광 | 실제 flag-on production preview 후방 직진/선회 선 표시, 1번 시점에서 선 제거, shader 오류 0. 실기기 10분 연속 조종/버퍼 측정 미실시. 경로 기본 꺼짐. |
| G-6 | PC 워프 주변부 5표본 흐림, 전경/계기 분리, 간소화·모션 감소·모바일 대체 | 타이밍 단위 시험, 렌더 타깃 WebGL smoke. 일반 고속 비행은 전경 분리 검증 부족으로 새 흐림 생략. |
| G-7 | 거대행성 흐름 지도, 소용돌이, 두 위상 혼합, 임시 cloud snapshot으로 1 bar 인계, 20 bar 농도 변화 | 네 행성 기본 경로 및 4×4 배속 기압 단위 시험, 위상/지도 단위 시험. 실기기 연속 관찰·0.4초 동일 무늬 비교 전수 영상 미완료. |
| G-8 | 금성 32/48/68 km 표시 경계, PC 선택형 절반 해상도 12표본 입체 구름, mobile/낙하산 구간 기존 면 | SwiftShader zero density 픽셀 동일 및 12표본 렌더 성공, 선택형 목성 20 bar 도달/저장. 금성 양쪽 진입 경로 PC/mobile 4건 성공. 5개 지점×2방식 전체 시각 검증 및 실기기 GPU 시간 미측정. |
| G-9 | 장면별 고정밀 16³ LUT 또는 경량 재질 보정, 과학/계기/UI 제외 | 고품질 재질 실제 WebGL 컴파일, 항등·채널 단위 검사. 전역 색 보정 없음. |
| G-10 | 롤북 빛과 대기 실험실 6개, 검색 별칭, lazy module, 직접 게임 모듈 고정 캡처 9장과 경량 SVG 도식, 자료 실패 대체 | 데스크톱 실제 게임 순환·검색·복귀, 360×780 및 844×390 모의 환경의 실제 dialog 모듈 44px 조작/단일열·가로열 검증, 누락 이미지 대체 및 지연 캡처 제거. 실제 휴대폰/스크린리더 미검증. |
| G-11 | 기존 저장·물리 구조를 보존한 통합 경로, 개별 플래그와 전역 복구 | 고유 진입 76/76 및 B 8/8, 자동 검사와 형식 검사. 최종 공개 승인에 필요한 실제 Android/iPhone/PC 성능·접근성·장애 반복 전체 항목은 미완료. |

## 2. 자동 및 브라우저 검사

- 기준 Node 747건, Vitest 732건, build 통과. 후보 Node 766건, Vitest 742건 통과. 마지막 TypeScript 오류(테스트 파일에서 Node 타입 없이 `node:fs` import)는 JSON 정적 import로 수정하고 typecheck/해당 5건 재실행 및 G 활성 production build 완료. G 비활성 실험실 조건 5건도 통과.
- 120 GLB, 60 미리보기, 19 천체 manifest 검증 통과. 기존 14 접지 해법 검증. G 렌더 효과는 기존 자료와 물리 판정을 변경하지 않는다.
- [results.json](results.json)에는 경로 식별자·표본 draw call/triangle·후보 오류·재검사 출처를 기록했다. C 76/76은 여러 개발 중 실행의 합집합이다. 첫 mobile Venus iframe timeout 뒤 다음 비행 arrival fixture가 이전 장면에서 차단되어 실패했다. 분리된 Venus 재시도는 두 진입 모두 성공, 나머지는 별도 비행/관측으로 실행했다.
- 후보 main landing 표본 최댓값 mobile 140,244 triangles / 77 calls, PC 266,772 / 78. 설계 160,000 / 90, 500,000 / 180 이하인 표본만 확인했다. 전후의 정확한 대응 타임라인과 독립 금성 및 pressure renderer 전체 비용은 아직 측정하지 않았다.
- 지형 fixture 8/8 정상 shader, 실제 GPU 링크 실패 유도 1회 후 기본 projection 재생성 정상. `effects-smoke` Trail/Nozzle/LUT/Blur 실제 shader drawing, GL error 0.
- 실제 플래그 활성 production preview의 워프 3개 사례 KW05(중복 입력), KW06(준비·이동 중 취소), KW08(1·2·3 시점 복귀/조작)를 통과했다. 첫 서버 실행 실패는 포트 연결 문제였고 동일 테스트를 서버와 같은 프로세스에서 재실행해 통과했다.
- 선택형 입체 구름은 headless 소프트웨어 GPU로 셰이더/저해상 타깃/복구 확인. 별도 목성 테스트는 소프트웨어 렌더러 감지값을 시험용으로 조정해서 고품질 경로를 실행했다. 물리 장치 성능 증거로 사용할 수 없다.
- 실험실 L01·L05 게임 장면 자료는 `public/rulebook/light-lab/game-scenes.json`에 사이트·시드·표식·고도·삼각형 기록. L02/03/04/06 원리 모형은 정식 과학 측정 영상 또는 실제 게임 캡처라고 표시하지 않는다.

## 3. 실행 · 복구

```bash
npm ci
npm run check
VITE_SOLAR_GRAPHICS_G=1 npm run check
npm run landing:verify
node scripts/landing-remaster/contact-report.mjs
# 별도의 기존 main checkout에서 A, 현재 후보에서 B 및 C.
QA_BUILD=A QA_REPO_DIR=/path/to/base node scripts/graphics-qa/baseline.mjs
QA_BUILD=B node scripts/graphics-qa/baseline.mjs
QA_BUILD=C node scripts/graphics-qa/baseline.mjs
QA_BUILD=C QA_EFFECT=surfaceDetail node scripts/graphics-qa/baseline.mjs
node scripts/graphics-qa/surface-compare.mjs
node scripts/graphics-qa/effects-smoke.mjs
# G 활성 빌드 preview 실행 후
node scripts/graphics-qa/flight-browser-qa.mjs
node scripts/light-lab-browser-qa.mjs
```

Chromium executable 및 Playwright 모듈 경로는 필요 시 `CHROMIUM_EXECUTABLE`, `PLAYWRIGHT_MODULE`로 설정. 실제 장치 측정에서 시간 스텝 가속/소프트웨어 WebGL/렌더 생략을 사용하지 않는다. 설치·릴리스 환경에서도 현행 R 리마스터 플래그는 그대로 유지한다.

G 전역 플래그는 설계대로 최초 기본 `0`이다. 검증 빌드에서 `VITE_SOLAR_GRAPHICS_G=1` 설정. 선택적으로 `VITE_SOLAR_GRAPHICS_DISABLE=surfaceDetail,cloudFlow` 또는 `VITE_SOLAR_GRAPHICS_BODIES=moon,mars,titan,jupiter`로 제한. `VITE_SOLAR_GRAPHICS_ADVANCED=cloudVolume`은 별도 검증용, 실기기 승인 전 기본 비활성. SSAO/CSM은 미구현. 전역 플래그 `0`으로 재빌드하면 기존 R 렌더링과 데이터가 유지된다. 새 효과가 기존 탐사 기록을 삭제하거나 이관하지 않는다.

**실기기 릴리스 게이트**: Android Chrome, iPhone Safari, PC GPU에서 반복 각 3회 중앙 FPS(30/45), p95 기준 대비 110%, 실제 DPR, draw calls, 모든 pass triangles, 전송량, GPU 자원 추정, 10회 재입장, 회전·확대·스크린리더·컨텍스트 손실을 검수한다. 통과하지 않은 효과는 개별 비활성 상태로 배정한다. 이 변경은 구현·검증용 브랜치이며 main 병합 및 운영 배포가 아니다.
