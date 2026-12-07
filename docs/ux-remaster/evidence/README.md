# 브라우저 증거

각 열은 같은 해상도와 같은 조작 경로의 변경 전·후 화면이다. 첫 장면과 달·행성 위치는 실시간으로 움직여 캡처 시점에 따라 다르다.

- [데스크톱의 여섯 화면](desktop.webp)
- [모바일의 여섯 화면](mobile.webp)
- [7개 화면 크기의 인트로와 조종석](viewports.webp)
- [측정 결과 원자료](browser-measurements.json)

## 재현

Node 24.22.3, Vite production build, Chromium 158.0.8127.0, ANGLE SwiftShader. 각 측정은 새 브라우저 컨텍스트에서 시작했다. 데스크톱 뷰포트와 터치 에뮬레이션은 한 호스트에서 실행했다.

```sh
npm run build
npm run preview -- --port 4197
# 별도 터미널, Playwright 및 해당 Chromium 설치 경로 지정
QA_URL=http://127.0.0.1:4197 QA_OUTPUT_DIR=/tmp/solar-ux node scripts/ux-viewports-browser-qa.mjs
QA_URL=http://127.0.0.1:4197 node scripts/ux-modal-browser-qa.mjs
```

Playwright가 프로젝트 밖에 설치되어 있으면 `PLAYWRIGHT_MODULE`에 모듈의 절대 경로를, 다른 Chromium을 쓰면 `CHROMIUM_EXECUTABLE`에 실행 파일 경로를 지정한다.

## 측정 정의

- `introReadyMs`는 문서 시작에서 조종 버튼이 준비 상태가 된 것을 자동화가 관측할 때까지의 시간이다. 사용자가 첫 선택을 이해하는 시간은 별도로 측정해야 한다.
- `overlap`은 일반 비행 첫 화면에서 캡션과 조종 패드·상하 조작·도구 레일, 헤더와 레일의 사각형 교차를 확인한다. `minHeaderAndCameraButtonPx`는 천체 선택·롤북·소리·시점 트리거 중 너비와 높이의 최솟값이다.
- 1280×820에서 동일 순서로 시점 2→3→4→1을 거쳐 1초간 안정화한 뒤 전진 키를 30초간 유지했다. 매 requestAnimationFrame 사이의 간격을 정렬해 중앙값과 p95를 기록했다. 소프트웨어 렌더링에 작용하는 호스트 부하와 GPU 미사용 조건 때문에 교육 현장의 실제 FPS는 이 자료로 추정할 수 없다.
- 장비 화면은 광학 카메라, NASA는 달 뒷면 이미지, 롤북은 ‘토성 고리’ 검색 결과를 캡처했다. 회귀 테스트 메모는 일회용 브라우저 프로필에 저장된다.
