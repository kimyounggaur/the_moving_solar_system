# W71 롤북의 소행성대 삽화

2026-12-08 기준 main e26bfd36에서 개발한 소행성대 수업을 실제 Vite 빌드 미리보기(Chromium, 소프트웨어 WebGL, 1440×1000, DPR 1, 동작 줄이기)에서 조작하고 촬영했다. 캡처 화면은 RGB WebP로 인코딩했다.

| 화면 | 실제 조작 및 확인 | 파일 |
|---|---|---|
| 띠 지도 | 상세 1,200점 0년에서 횡단, 결과 7개 | asteroid-belt-map.webp |
| 빈 줄 | 거리별 개수 70칸에서 박자가 맞는 자리 겹치기 | asteroid-belt-gaps.webp |
| 세레스와 베스타 | 베스타·세레스 재기, 세 곡선 확인 | asteroid-belt-worlds.webp |
| 트로이 | 별 고정에서 삼각형 선, 반 바퀴, 앞 무리 59.7° | asteroid-belt-trojans.webp |
| 길 바꾸기 | DART 충돌, 한 바퀴 재기, 하루 뒤, 주기 682분 | asteroid-belt-deflect.webp |

실제 수업 화면만 캡처했다. 원고 또는 기록 데이터를 그림 위에 추가하지 않았다. 정적 결과는 `rulebook-captures.json`에 보관했다. 다섯 촬영에서 같은 출처의 오류 응답 및 pageerror는 0개였다.

재현: 빌드 미리보기 서버를 실행한 뒤 `QA_URL=http://127.0.0.1:4197 node scripts/asteroid-belt-rulebook-captures.mjs`. Chromium과 Playwright의 설치 위치는 환경에 맞게 지정한다. WebP 변환에 Python Pillow가 필요하다.
