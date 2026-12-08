# D06 롤북 캡처 출처 및 검색 검사

- 대상: 2026-12-08 데이모스 통합 개발 작업 트리, 기준 main `8e2484f18d7686f287a95959a3906ace0792820f`.
- 캡처 출처: 실제 Vite 앱의 Chromium 소프트웨어 WebGL / 실제 DOM 화면. 설명용 새 이미지를 생성하지 않았다.
- A 네 장: `scripts/deimos-browser-qa.mjs`의 `photo` 검사에서 실제 일반 비행 렌더, 실제 광학 캡처 미리보기, 실제 저장한 관측일지 상세를 캡처했다. 이 재현 검사에서 위치의 초깃값만 테스트 도구로 정했다.
- B: 화성 → 다른 수업 → 같은 지형, 다른 빛 → 중앙 충돌구 선택 → 빛 B → 동일 지형 선택 → 실제 관측과 비교. 두 모델 그림과 실제 관측 자료를 실제 앱에서 캡처했다.
- C: 화성 → 다른 수업 → 한 솔 뒤, 같은 현지 시각 → 한 솔 뒤(+1솔) → 지평선 아래 예측 → 한 솔 뒤(+2솔) 실제 사용자 동작으로 캡처했다. 두 그림과 수치, 예측 결과를 검사했다.
- 화면을 보기 좋게 주변 여백만 잘라 WEBP로 변환했다. 천체의 위치나 크기, 사용자 안내, 사진·일지 데이터는 변경하지 않았다.

| 실제 앱 상태 | 롤북 자산 | 원본 화면 / 잘라내기 |
| --- | --- | --- |
| A 화성 뒤의 목표 표시 | `deimos-target-occluded.webp` | 1280×720 전체 |
| A 위성 전체가 화성 앞으로 보임 | `deimos-mars-only.webp` | 1280×720 전체 |
| A 유효 촬영 미리보기 | `deimos-limb-photo.webp` | 1280×720에서 미리보기 대화창만 660×520 |
| A 일지 저장 상세 | `deimos-saved-journal.webp` | 1280×720에서 일지 대화창만 660×652 |
| B 빛 A와 지형 선택 | `deimos-light-a.webp` | 1440×1020에서 가로 216px 여백씩 제거 |
| B 빛 B와 지형 재선택 | `deimos-light-b.webp` | 1440×1020에서 가로 216px 여백씩 제거 |
| B HiRISE 실제 관측 비교 | `deimos-light-hirise.webp` | 실제 비교 카드만 992×742 |
| C +1솔, 서쪽 +14.4° | `deimos-sol-visible.webp` | 1280×900에서 가로 140px 여백씩 제거 |
| C +2솔, 지평선 아래 −50.4° | `deimos-sol-below.webp` | 1280×900에서 가로 140px 여백씩 제거 |
| C +2솔 예측 결과 | `deimos-sol-prediction.webp` | 1440×1020에서 가로 220px 여백씩 제거 |

## 검사 방법

```sh
# 빌드 제공 서버에서 동일한 스크립트로 검사
QA_URL=http://127.0.0.1:4197 QA_SECTIONS=integrated-search,deimos-lesson-entries,chapters node scripts/rulebook-browser-qa.mjs
npx vitest run src/exploration/rulebook-content.test.ts src/exploration/rulebook-search.test.ts
```

- `integrated-search`: 정확한 데이모스 관련 17개 표기(한글/영문 대소문자 포함)와 기존 포보스·워프 검색 결과, 결과를 눌러 절로 이동, 키보드, 좁은 검색 화면을 검증한다.
- `deimos-lesson-entries`: B/C 도중 롤북을 열어 각 절에 포커스하는지, 닫을 때 실행 상태와 버튼 포커스가 보존되는지, 읽기만 해서는 관측 기록이 생성되지 않는지 검증한다.
- `chapters`: 실제 공개 롤북의 그림, 캡션, 대체 텍스트와 이미지 자산을 확인한다.
