# 수성·금성 보강 · 금성 지도 자료 출처

W30 출처 확인 기록 (2026-12-04). 원본 파일의 도입 이력과 공개 배포본의 동일 지도 여부를 확인했다. 기존 그림을 재사용하며 바이너리 파일은 변경하지 않았다.

| 저장소 파일 (public/assets/system/tex/) | 크기 | 처음 들어온 커밋 | 출처 및 이용 조건 |
|---|---|---|---|
| venus.webp | 1024×512 · 107,176 바이트 | c4fb599134de5f6da797eab9e60b67830227784d | Solar System Scope, Venus Surface · CC BY 4.0 |
| venus_atmo.webp | 1024×512 · 15,968 바이트 | c4fb599134de5f6da797eab9e60b67830227784d | Solar System Scope, Venus Atmosphere · CC BY 4.0 |

- 기존 파일은 두 파일에 대해 `git log --follow`로 최초 커밋을 확인했다. 커밋은 앱 전체를 처음 등록한 커밋이며 개별 지도 원본 파일 이름은 적혀 있지 않았다.
- 기존 `src/data.js`에 금성 그림 출처를 Solar System Scope로 표기했다. 저장소 그림은 WebP 1024×512이므로 공개 원본 2K JPEG와 파일 자체가 같지는 않다.
- 배포처에서 공개한 [금성 표면 원본 2k_venus_surface.jpg](https://www.solarsystemscope.com/textures/download/2k_venus_surface.jpg), [금성 대기 원본 2k_venus_atmosphere.jpg](https://www.solarsystemscope.com/textures/download/2k_venus_atmosphere.jpg)를 내려받았다. 둘 다 2048×1024였다.
- 공개 2K JPEG를 Pillow로 1024×512 RGB에 축소하고 저장소 그림과 원소별로 비교했다. 재표본화 방식에 따른 차이를 확인했다. 표면(BICUBIC)은 상관계수 0.998475, RGB 평균 절대 차이 2.790/255, 대기(BILINEAR)는 0.999507, 1.027/255였다. 해상도와 재압축을 감안해 같은 지도의 파생본임을 확인했다. 정확한 재인코딩 도구와 매개변수는 확인하지 못했다.

| 파일 | SHA-256 |
|---|---|
| 기존 venus.webp | 1566b4a522caefa84be1f5d05038d80371f295cbd7f9bf9f43f56993bb27abb9 |
| 기존 venus_atmo.webp | d5777d586bc69eb7fcf8e3d9fa98be7397baacbf3c70ca0c5117f3f881aa1fc8 |
| 공식 2K 표면 JPEG | dbe5db1c794a8ab4cbf7dd6bf193540c400fc833ce1e6cc399318aa68026278b |
| 공식 2K 대기 JPEG | 225012ad4911730605c4e189ca2a3bf674fce50cc48aab4102b936b47d6991ac |

배포처 [Solar System Scope · Solar Textures](https://www.solarsystemscope.com/textures/)는 텍스처 배포 조건을 [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)로 표시한다. 관측 패널 범례에 저작자와 이용 조건, 크기 조정·WebP 변환 사실을 적었다. 실제 금성은 두꺼운 구름으로 덮여 있다. 반투명 구름과 구름 아래 보이는 표면은 학습용 모형이다. 표면 지도가 로드되지 않으면 구름을 불투명하게 고정하고, 구름 지도 로드도 실패하면 해당 관측을 닫는다.
