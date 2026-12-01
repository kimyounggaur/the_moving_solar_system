# 태양풍 v2 검수 증거

2026년 12월 2일 · Chromium 158 / Linux SwiftShader. [인수 기록](../../solar-wind-motion-v2-acceptance.md)에 판정과 실제 검수 범위를 기록한다.

## 기준과 후보 화면

기준/후보 PNG와 상태 JSON은 별도 시각 검수 묶음에 보관한다. 아래 경로는 [시각 검수 ZIP](https://chatgpt.com/library?file_id=libfile_fde3_f-da93c3c6062c8191b0b06e4248e07d15_92460b995f488191a76771d45bb40546&account_id=personal) 내부 경로다.

기준은 운영 `197f374`와 같은 트리의 v1이다. 두 버전의 세계 시각·스캔 시각·카메라를 고정한 장면이며, 각 PNG 옆 JSON에 상태를 보관한다.

| 장면 | 기준 | 후보 |
|---|---|---|
| 조종석 · 태양 방향 | `baseline/01-cockpit-earth-facing-sun.png` · `baseline/01-cockpit-earth-facing-sun.json` | `candidate/01-cockpit-earth-facing-sun.png` · `candidate/01-cockpit-earth-facing-sun.json` |
| 조종석 · 태양 시야 밖 | `baseline/02-cockpit-earth-sun-outside.png` · `baseline/02-cockpit-earth-sun-outside.json` | `candidate/02-cockpit-earth-sun-outside.png` · `candidate/02-cockpit-earth-sun-outside.json` |
| 가까운 추적 | `baseline/03-chase-hull-depth-near.png` · `baseline/03-chase-hull-depth-near.json` | `candidate/03-chase-hull-depth-near.png` · `candidate/03-chase-hull-depth-near.json` |
| 먼 추적 | `baseline/03-chase-hull-depth-far.png` · `baseline/03-chase-hull-depth-far.json` | `candidate/03-chase-hull-depth-far.png` · `candidate/03-chase-hull-depth-far.json` |
| 전체 보기 · 자기장 켬 | `baseline/04-overview-field-on.png` · `baseline/04-overview-field-on.json` | `candidate/04-overview-field-on.png` · `candidate/04-overview-field-on.json` |
| 전체 보기 · 자기장 끔 | `baseline/04-overview-field-off.png` · `baseline/04-overview-field-off.json` | `candidate/04-overview-field-off.png` · `candidate/04-overview-field-off.json` |

## 실행 기록

- [기능·모바일·고정 캡처](functional.json): 최종 셰이더에서 실행.
- [코어·꼬리·화살표의 깊이와 근평면](depth.json): 최종 셰이더의 절차형 마스크에서 실행.
- [시계·숨은 탭·WebGL 복원](lifecycle.json): 인스턴스 배치 통합 후, 마지막 픽셀 커버리지 보완 전 실행. 마지막 셰이더의 복원은 성능 및 보완 기록에서 별도 확인한다.
- [태양 활동·효과음·관측 프리셋](regression.json): 최종 런타임에서 실행.

이 파일은 진단 증거다. 실제 휴대폰·Safari·물리 GPU 검수를 대체하지 않는다.

- [성능 32블록](performance.json): PC 완료 시간과 모바일 CPU, 초기 p95 목표 초과 회차를 포함한다.
- [실제 빌드 산출물](built-preview.json): 인트로부터 원래 애니메이션 루프와 버튼으로 확인했다.
- [보완 여덟 항목](supplement.json): 실제 선체/달 코어, 로드된 마스크, 실패 반복 캡처, 자원 통계, 라이브DPR와 최종 셰이더 복원. 실행별 출처와 픽스처 수정 이유를 포함한다.
