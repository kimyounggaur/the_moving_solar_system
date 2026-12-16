# 화성 표면 주행 기준 자료

기준은 [2026년 12월 16일 main의 94a900ea](https://github.com/kimyounggaur/the_moving_solar_system/tree/94a900ea3343bd53c3e88b41f0c38fabf9db4fbc)이다. 공용화하기 전의 화성 코드를 별도로 불러서 만들었다.

- `drive.json`은 출발지에서 가속·좌우 조향·제동·후진을 40초간 섞은 결과다. 매초 좌표를 기록하고 1/60초 간격으로 수집한 2,400개의 위치, 방향, 속도, 누적 거리 전체를 SHA-256으로 대조한다. 입력 순서는 `replay.ts`에 있다.
- `radar.json`은 C 측선에서 0 → 10 → 4 → 20m를 지나며 수집한 80열 × 64행의 8비트 신호와 이동 경로다. 중복 측정한 구간의 길이를 다시 더하지 않는다.
- `evidence.json`은 사진 주석, 두 암석 비교, 레이더 측선 누락과 손상 등 11가지 조건의 판정값이다.
- 네 WebP 파일은 원본 `SurfaceScreen`에 들어가 탐사 시작을 누른 뒤 정지 상태의 뒤쪽 시점을 촬영했다. Chromium 158과 SwiftShader, 모바일 GLB, 기기 화소 배율 1을 사용했다. 각 파일 이름에 화면 너비와 높이를 적었다. 실제 기기 성능이나 비행에서 표면까지의 전체 전환은 별도로 검사한다.

기본 비교는 `node scripts/surface-baseline.mjs` 또는 `npm test`로 실행한다. 화면도 비교하려면 `PLAYWRIGHT_MODULE`에 playwright-core 모듈 경로, `CHROMIUM_EXECUTABLE`에 Chromium 실행 파일 경로를 지정한 뒤 `node scripts/surface-baseline.mjs --screens`를 실행한다. 채널 값 차이가 24를 넘는 픽셀 비율이 1.5%를 초과하면 실패한다. 이 수치는 같은 렌더러와 글꼴 환경에서 전체 화면 변화가 있는지 찾는 회귀 기준이다.

원본을 다시 생성할 때만 기준 커밋을 별도 폴더에 체크아웃하고 그 폴더에서 `npm ci`를 실행한다. 현재 작업 트리에서 `SURFACE_BASELINE_ROOT`에 원본 폴더의 절대 경로를 지정해 `node scripts/surface-baseline.mjs --write`를 실행한다. 스크립트가 원본 주요 파일 여섯 개의 SHA-256을 먼저 확인하므로 수정된 코드로 기준값을 덮어쓸 수 없다.
