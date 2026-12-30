# 출처·이용 권리 정리

| 데이터 | 출처 | 이용 조건(확인 내용) | 이 사이트의 사용 |
| --- | --- | --- | --- |
| AI 추천 순위·응답 | GenRank.com API v2 (`genrank.com/ko-kr`) | 키로 읽은 데이터는 출처 표시와 함께 자체 제품·서비스·고객 보고서에 사용 가능(약관 §3). 지수 자체를 DB·사이트·데이터 상품으로 재제공하려면 별도 서면 허락 필요. | 질문 문구·엔티티명·순위·언급 횟수·측정 주만 표시. 응답 원문 전문 재배포 안 함. 모든 결과 옆 “출처: GenRank.com”과 질문·브랜드·카테고리 원문 링크. |
| 무장애 여행 정보 | 한국관광공사 · 공공데이터포털 15101897 (`KorWithService2`) | 이용허락범위 제한 없음(출처 표시). 사진은 별도 이용 조건. | 시설 항목 원문과 판정만 표시. 사진 사용 안 함. 서비스·콘텐츠 ID 표기. 소개문(overview)은 아래 “소개문 저장 범위” 참고. |
| 반려동물 동반여행 | 한국관광공사 · 공공데이터포털 15135102 (`KorPetTourService2`) | 이용허락범위 제한 없음(출처 표시). 사진은 별도 이용 조건. | 동반 유형·조건 원문만 표시. 사진 사용 안 함. |
| 글꼴 | 운영체제 기본 한글 글꼴 (사이트), Noto Sans CJK KR Regular (OG 이미지 생성에만 사용, OFL) | OFL 1.1 | OG 이미지는 글자·벡터만으로 직접 그림. 폰트 파일은 사이트에 배포하지 않음(서버 빌드 시에만 사용). |
| 아이콘 | 직접 작성한 인라인 SVG (`src/components/Icon.astro`) | 자체 제작 | 외부 아이콘 세트 사용 안 함. |

## 소개문 저장 범위 (v1.2.1 정리)
- 코드는 한국관광공사 상세 응답의 소개문(`detailCommon2.overview`)을 공백 정리 후 **최대 400자까지만 잘라** `data/release/places.json` 의 `overview` 에 저장합니다(`scripts/python/build_data.py` → `overview[:400]`).
- 공개 30곳 **모두** 소개문이 있고, 저장된 글자 수는 총 **10,208자**(14곳은 400자에서 잘림, 16곳은 400자 미만)입니다. 400자 미만인 16곳도 원본 응답 길이를 저장하지 않으므로 “원문 전체”인지 단정하지 않습니다.
- 화면에는 장소 상세 페이지에서만 **“한국관광공사 소개(발췌): …”** 로 표시합니다. 소개문 원문 전체를 별도 파일로 재배포하지 않습니다.
- 15101897·15135102 두 서비스 모두 공공데이터포털에서 “이용허락범위 제한 없음”으로 안내되지만, 이 사이트는 위처럼 최소 발췌만 유지합니다.

## 공개 저장소 포함·제외 범위 (첫 GitHub push 전 기준)
- **공개 포함(공개 서비스 실행에 필요한 최소한)**
  - 소스·설정: `src/`, `public/`, `scripts/`, `tests/`, `astro.config.mjs`, `tsconfig.json`, `package.json`, `package-lock.json`, `.env.example`, `.gitignore`, `README.md`
  - 공개 데이터: `data/release/*.json` (측정 주 스냅샷), `data/samples/` (키·개인정보·원문 전문을 덜어낸 API 발췌 샘플)
  - 문서: `docs/data-method.md`, `docs/api-usage.md`, `docs/ai-usage.md`, `docs/rights.md`, `docs/mobile-audit.*`, `docs/release-checklist.md`, `docs/screenshot-report.json`
- **공개 제외(`.gitignore` 명시 — 로컬 파일은 삭제하지 않음)**
  - `data/raw/` — GenRank·한국관광공사 API 원본 응답 (인증키·원문 대량 자료)
  - `data/review/` — 검수 대기열·자동 승인 기록·제외 목록 (`queue.json`·`approved.json`·`rejected.json`)
  - `review/` — ChatGPT 검수용 변경 명세·검토 요청서 (내부 운영 메모)
  - `preview/` — 화면 미리보기·프리뷰 산출물
  - `.env`·`.env.*` (`.env.example` 제외), `node_modules/`, `dist/`, `.astro/`, `.cache/`
- `data/matched.json`·`data/candidates_filtered.json` 은 매칭 검증 기록입니다. 첫 push 전에 공개 필요성(재현성)과 원본에 가까운 후보 목록 노출 위험을 비교해 포함 여부를 다시 정합니다. 현재 로컬에는 그대로 둡니다.

## 하지 않은 것
- 관광공사 **사진 사용 · 소개문 원문 전체 재배포** — 하지 않음(소개문은 최대 400자 발췌만).
- GenRank 원본 응답 대량 JSON 공개 — 하지 않음. 검수 대기열·미승인 후보 전체·내부 운영 메모는 공개 저장소에서 제외.
- 제휴 링크·광고·결제 — 없음(공모전 종료 후 별도 검토).
- 다른 사이트 화면 스크래핑 — 없음(공개 API만 사용).
- 외부에서 가져온 이미지·음악 — 없음.

## 공모전 규정 관련
- 가입·운영·제작 추가 비용 0원 (무료 API·무료 의존성만 사용).
- AI 활용 범위는 `docs/ai-usage.md`에 기재.
- 공개 배포·GitHub push·제출은 아직 하지 않음(1차 개발 단계).
