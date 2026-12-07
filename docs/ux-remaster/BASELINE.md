# 0단계 · 운영 기준선

기준일 2026-12-07. 운영 alias, Vercel Git 메타데이터, 원격 main 및 분리한 검수용 worktree가 모두 `463aea5db5ba65dde6116098f035bed6e8569b14`를 가리켰다. 운영 배포 ID는 `dpl_35RrjUAqDyeCj7yXTkZhU9Tk4mmZ`이다. 작업 브랜치는 `ux/refine-observation-v1`.

| 검사 | 변경 전 결과 |
|---|---|
| Node 24.22.3, npm ci, Node 테스트 | 261/262. 재방문 후 장비 관측을 선택하면 첫 진입용 전환에 들어가 waiting 대신 branch가 반환됐다. |
| Vitest / TypeScript / Vite production build | 208/208, 타입 오류 0건, 빌드 성공. 기존 번들 크기 경고 있음. |
| 3D 지원 Chromium | 인트로와 일반 비행을 1440×900, 1280×820, 1024×768, 390×844, 360×800, 844×390, 1920×1080에서 캡처. 첫 조종석의 캡션과 방향·상하 조종 패드, 우측 도구의 겹침 및 페이지 가로 넘침 0건. |
| 키·네트워크 | 데스크톱·터치 에뮬레이션 모두 시점 2→3→4→1. 초기 NASA GLB 요청 0건. |
| 30초 전진 | 1280×820 Chromium SwiftShader. 첫 측정 30.28초, 135프레임 간격, 중앙값 200ms, p95 500ms. 하드웨어 GPU 프레임률과 직접 비교할 수 없다. |
| 운영 WebGL 미지원 경로 | 3D 시작 실패 문구와 재시도 포커스 확인. 누르면 로딩 후 다시 실패 안내로 복귀. |

기준선 실패는 기대 조건을 유지한 채 재방문 **선택 이후**의 전환만 수정했다. 대기 중인 달의 렌더 루프와 처음 방문한 사용자의 진입 장면은 기존 흐름을 쓴다.

[운영판](https://the-moving-solar-system.vercel.app/) · [비교 기준 소스](https://github.com/kimyounggaur/the_moving_solar_system/tree/463aea5db5ba65dde6116098f035bed6e8569b14)
