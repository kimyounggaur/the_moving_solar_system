# 태양 자전 탐사 수업 검수 (W05–W08)

- 기준 설계: 위도마다 다른 태양 자전 상세 설계서 v1.0 · 2026-12-04
- 실행: `npm run check` (Node 시험, 탐사 Vitest 15개 파일 132개, 타입 검사, 빌드)
- 브라우저: Chromium 158.0.8127.0, SwiftShader, 390×844 모바일 에뮬레이션 및 1280×800 데스크톱. QA 스크립트 `scripts/sun-rotation-classroom-qa.mjs`
- 결과 원문: [classroom-report.json](classroom-report.json)

| ID | 결과 | 실제 확인한 내용 |
|---|---|---|
| SR-15 | 통과 | 6일 최초 기록 거부, 0일 A 저장, 20일 B 거부, 24.9일 B 저장; 모델 단위 테스트 24.4~25.4일 경계 포함 검증 |
| SR-16 | 통과 (단위) | 저장된 각도와 라벨, 기록 ID, 모형 버전, 날짜·단계의 불일치를 독립 검사하여 거부 |
| SR-17 | 통과 | 두 기록 카드와 비교 묶음, 오답 두 보기에 각각의 힌트, 정답 제출 성공; 다른 비교 묶음·중복 기록은 단위 시험에서 거부 |
| SR-18 | 통과 | IndexedDB 두 기록 유지, 새로 고침 뒤 기록 상세에서 동일 비교 묶음으로 복귀, 일지 내 수업 복귀 |
| 세 표시 방식 | 통과 | WebGL, 2D, 텍스트 관측까지 각각 브라우저에서 진입하고 날짜 이동 |
| 접근성 | 일부 자동 확인 | 버튼 최소 44px, 모바일 가로 넘침 없음, ARIA 값·키보드 초점 처리. 실제 화면 낭독기 및 실물 휴대전화 검수는 별도 필요 |

## 실행 방법

```sh
npm run build
npm run preview -- --port 4288
# 별도의 터미널에서
QA_URL=http://127.0.0.1:4288 PLAYWRIGHT_MODULE=playwright CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/sun-rotation-classroom-qa.mjs
```

외부 QA 도구가 없는 환경에서는 `npm run check`로 독립 모델 및 미션 검증을 재실행할 수 있습니다. 수업은 일반 비행의 태양 시계나 기존 추천 활동을 변경하지 않습니다.
