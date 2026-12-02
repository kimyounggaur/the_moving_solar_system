# 유로파 표면 지도와 균열 경로 등록

## 자료와 권리

USGS의 500m 전역 TIFF에 직접 접근하려 했으나 HTTP 403/503으로 제한됐다. 따라서
[공개 배포판 I, Voyager v0.2.1](https://github.com/ivoyager/asset_downloads/releases/tag/v0.2.1)의
`ivoyager_originated_extras/equirectangular_maps/Europa.albedo.8192.png` (8192×4096)를 사용했다.
아카이브 내부 README 및 IVOYAGER_ASSETS.md에 원본 지도와 조건이 기록되어 있다.

- 지형·명도: NASA/JPL Galileo SSI·Voyager 관측, USGS Astrogeology Science Center
  [Becker et al. (2010) 전역 모자이크](https://astrogeology.usgs.gov/search/map/europa_voyager_galileo_ssi_global_mosaic_500m),
  [Bland et al. (2021) 제어 모자이크](https://doi.org/10.5066/P9VKKK7C). 공공영역 및 CC0.
- 색상 재구성: © Charlie Whitfield / I, Voyager, Apache 2.0. 원본은 관측 자료의 명도와
  설명용 색 처리를 결합한 지도다. 저해상도와 결측 영역이 포함되며 미관측 남극은 평탄한 평균색.
  앱의 색 보정도 설명용으로 표시한다. 4K 픽셀이 실제 위치마다 동일한 관측 해상도를 뜻하지 않는다.
- 원본 색에 관한 설명은 배포판 [지도 문서](https://github.com/ivoyager/planetarium/blob/master/IVOYAGER_ASSETS.md)
  중 Europa 항목 참조. CC BY-NC-ND인 별도 전역 컬러 지도는 사용하지 않았다.
- Apache 라이선스 사본과 변경 내용·크레딧은 `public/assets/europa/LICENSE-I-VOYAGER.txt`,
  `public/assets/europa/NOTICE.txt`에 포함한다.
- NASA [PIA19048 표면 색 참고](https://science.nasa.gov/resource/europas-stunning-surface/)
  및 [적갈색 띠](https://science.nasa.gov/resource/reddish-bands-on-europa/)는 설명용 색 대비의 참고다.
  사진을 지도에 붙여 넣지 않았다.

원본 아카이브 SHA-256: `4c20d53e4fabf7c1807ab62e28e22ec9de209709eea17ba6e45362715b6fae77`.
8K PNG SHA-256: `86fc97b87a454b2db37170cd9bff72973769e017e7188c408b3784a6757d702c`.
원본은 런타임이나 저장소에 포함하지 않는다.

## 가공

`python scripts/build-europa-assets.py /path/to/Europa.albedo.8192.png` 로 생성한다.
원본의 좌→우 경도는 180°W→0→180°E, 북극은 위쪽이다. 4K로 Lanczos 재표본화하고
2048px 순환 이동하여 u=0을 0°E와 로컬 -X(목성 방향)에 둔다. 밝기 압축·적갈색/얼음 색조를
전체에 일관되게 조정(스크립트 참조); 6픽셀 이음새 및 극점 5줄만 부드럽게 처리했다.
높이 자료로 오인할 수 있는 normal/displacement는 생성하지 않았다. 원본의 국지적 관측 해상도
이음새가 남을 수 있으며, 그곳에 지형을 추가하지 않았다. 색은 sRGB로 읽는다. T는 clamp, S는 repeat.

| 파일 | 크기 | WebP quality | 용량(B) | SHA-256 | 좌우끝 RGB 평균차 |
| --- | ---: | ---: | ---: | --- | ---: |
| system/tex/europa.webp | 1024×512 | 88 | 103298 | 264d0574e3dd7452cc6d2fb05cc9238e33fbb7e2416c73ec1138bb82bf72be2b | 2.992 |
| europa/2k_europa.webp | 2048×1024 | 86 | 363516 | 94df51d2de43c2a28613cef3db8809bb3da7fd442a3f211d6b59d837ad119d8e | 2.364 |
| europa/4k_europa.webp | 4096×2048 | 84 | 1098684 | 0320884cef61c7bb95604d914402deaa4be11a7fd24535872d712e438ff53285 | 2.446 |

기존 1K(68,052 B)는 기준 커밋 `728536e`에 보존된다. 새 1K와 상세 두 지도가 동일 등록 원본을
사용하므로 해상도 전환 시 지형이 움직이지 않는다.

## 장면 경로 (실제 분출구 아님)

4K 지도의 편집용 중앙 경도 0° 배치(최종 WebP를 다시 2048px 순환 이동)에서 북위 약 47°~49°,
동경 약 85°~133° 영역의 길고 비교적 연속적인 갈색 띠를 선택했다. 아래 점들을 지도상의
띠 중심으로 조정했다. 좌표 (x,y)는 왼쪽 위 기준 픽셀 중심. 런타임 UV는
u=((x+.5)/4096+.5)%1, v=1-(y+.5)/2048. 자연스러운 이동을 위해 단위 구면 경로를 사용한다.

| 경로 index | x | y | u | v |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 3560 | 475 | 0.3692627 | 0.7678223 |
| 1 | 3500 | 478 | 0.3546143 | 0.7663574 |
| 2 | 3440 | 469 | 0.3399658 | 0.7707520 |
| 3 | 3380 | 471 | 0.3253174 | 0.7697754 |
| 4 (예시점) | 3320 | 471 | 0.3106689 | 0.7697754 |
| 5 | 3260 | 476 | 0.2960205 | 0.7673340 |
| 6 | 3200 | 477 | 0.2813721 | 0.7668457 |
| 7 | 3140 | 479 | 0.2667236 | 0.7658691 |
| 8 | 3080 | 479 | 0.2520752 | 0.7658691 |
| 9 | 3020 | 490 | 0.2374268 | 0.7604980 |

예시점은 카메라를 설명하기 위한 장면 제작 위치일 뿐 실제 확인된 수증기 분출 지점이 아니다.
분출 위치·시기·빈도·규모는 미확인. QA의 등록 이미지에 경로와 예시점을 표시하고 실제
표면 텍스처에는 선이나 분출구 그림을 추가하지 않는다.

재현 환경: Python, Pillow 13.0.0 및 NumPy 2.3.5. 기존 1K SHA-256
`b955bb42392a7e56f829c079dac3d21cb4a0ac57774619645d7fcc3a8c2526f8`.
경로의 실제 구면 호 길이는 약 31.96°이고, 예시점 진행값은 약 0.44185다.
관측 모드에서 목성의 기존 메시와 표준 2K 지도를 그대로 쓰며, PC의 고화질에서는
이미 저장소에 있는 4K 목성 지도를 일시 사용한다. 모바일에 별도 4K 목성 요청을 강제하지 않고
종료 시 원래 목성 재질과 지도, 가시성을 복원한다. 이는 배경 합성 사진이나 복제 천체가 아니다.
