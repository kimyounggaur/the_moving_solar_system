# 퍼서비어런스 · NASA 전시용 제작 에셋

2026-12-09 · 원본 제공 NASA/Jet Propulsion Laboratory

## 원본과 재구성

- [NASA 3D Resources — Mars 2020 Perseverance Rover](https://science.nasa.gov/3d-resources/mars-2020-perseverance-rover/)
- [NASA 로버 구성품](https://science.nasa.gov/mission/mars-2020-perseverance/rover-components/)
- [NASA 과학 장비](https://science.nasa.gov/mission/mars-2020-perseverance/science-instruments/)
- [NASA 미디어 이용 안내](https://www.nasa.gov/nasa-brand-center/images-and-media/)

제작 GLB는 NASA 원본 Blender 형상과 참조 모델을 기준으로 미터 좌표, 재질, LOD, 가동부 클립을 연결한 교육용 파생 모델이다. 출처와 원본 제공자를 전시 카드에 표시하고, 전시의 화면 크기·조명·모션은 교육용임을 안내한다.

| 제작 원본 | SHA-256 |
| --- | --- |
| NASA GLB | `10db7c03a5e63a5a3b3e7baa6243aa4918ba045fa8ff0a731d0217491adc727f` |
| NASA Blender ZIP | `5a359ba0b28efd2846f788fee036ae7839db91a3e17b708f8132857f7ed7bf46` |
| ZIP 내부 Blender | `49bbe943f8a0c1481ce38f3f83258525656f84d41b7fdd35ffeb1ee818a57603` |

## 게임 반영 파일

| 경로 | 바이트 | SHA-256 |
| --- | ---: | --- |
| `public/remaster/mars-2020-perseverance/web.glb` | 11,291,740 | `1b60575d4bcddd182f788af2c5a18a787349d7fc2da9ca2fd40304661539fb53` |
| `public/remaster/mars-2020-perseverance/mobile.glb` | 5,013,124 | `d6ee1c73ef137186cc2c25567e274d30ba13e48e3aabb2b15d8957de3a003035` |
| `public/remaster/mars-2020-perseverance/preview.png` | 269,751 | `f6fd0da187a4a1e9b0be15435201edc71f067d71b674fdeb66e4bc323f6486f3` |

자동 품질은 폭 700px 이하 또는 높이 500px 이하 화면, 데이터 절약 설정에서 Mobile을 선택한다. 고화질/Web과 데이터 절약/Mobile을 직접 선택할 수 있다. 모델 요청 실패 시 PNG와 다시 불러오기 기능을 제공한다. 장비 7종 설명과 네 교육용 모션(바퀴 주행, 마스트 관찰, 로봇 팔 관측, 현가장치)을 전시 패널에서 확인한다.

전시 시 모델의 가장 긴 변을 기존 2.8단위로 정규화한다. 실제 표면 주행과 장비 위치를 클릭하는 3D 핫스폿에는 후속 기능 개발이 필요하다. 편집 원본, High 및 먼지 모델, 전체 4K·2K PNG는 별도 제작 에셋 패키지로 관리한다.

## 검수 재현

- `npm run check`
- `node scripts/nasa-gallery-interactions.mjs`
- `node scripts/nasa-remaster-browser-qa.mjs`
- `node scripts/perseverance-browser-qa.mjs`

브라우저 실행에서 `QA_URL`, `CHROMIUM_EXECUTABLE`, `PLAYWRIGHT_MODULE`, `QA_OUTPUT_DIR`을 환경에 맞게 지정한다. 브라우저 테스트는 데스크톱·교실 해상도 및 모바일 세로·가로 뷰포트에서 검색, 지연 로드, 실패 후 미리보기, 재시도, 품질 선택, 모션, 기록 저장을 확인한다. 소프트웨어 렌더러 결과를 실기기 GPU 성능이나 교실 현장 투사 결과로 해석하지 않는다.
