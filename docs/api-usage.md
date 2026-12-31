# API 사용 기록 (2026-12-26)

## 인증 정보 처리
- GenRank API 키: 볼트의 `GENRANK_API_KEY`. 셸 명령에서 환경변수(`$GENRANK_API_KEY`)로만 사용. 코드·JSON·로그·문서에 평문 없음.
- 공공데이터포털 인증키: 볼트의 `DATA_GO_KR_API_KEY` (일반 인증키 Decoding, 2026-12-26 발급). 마이페이지에서 `vault capture-secret`으로 캡처. `.env`는 `.gitignore` 처리, `.env.example`은 빈 값만.
- 수집 스크립트는 키가 없으면 즉시 중단(`GENRANK_API_KEY_MISSING` / `DATA_GO_KR_API_KEY_MISSING`)하며, 요청 URL·Authorization 헤더를 출력하지 않는다.
- `data/raw/`(원본 응답)는 공개 저장소에 넣지 않는다.

## GenRank.com API v2 — 2026-12-26 오늘 사용 159회

> 호출 코드는 두 곳에 나란히 있습니다: **Node.js `scripts/fetch-genrank.mjs`** (Node 22+ 내장 fetch, `npm run fetch:genrank -- --list` 로 엔드포인트 확인) 와 **Python `scripts/python/grk_fetch.py`**. 둘 다 베이스 URL `https://www.genrank.com/api/v2/` 에 같은 경로로 요청하고, `GENRANK_API_KEY` 가 없으면 즉시 중단하며 키·Authorization 헤더를 출력하지 않습니다.
| 호출 | 경로 | 횟수(할당) |
| --- | --- | --- |
| 완료 측정 주 확인 | `GET /api/v2/runs?language=ko` | 1 |
| 카테고리 검색 | `GET /api/v2/categories?language=ko&q=여행` | 1 |
| 카테고리 상세 | `GET /api/v2/categories/{key}?language=ko` (places-travel, places-accommodations, places-travel-attractions) | 3 |
| 카테고리 질문 목록 | `GET /api/v2/categories/{key}/questions?language=ko&limit=200` × 7 | 7 |
| 질문 일괄 결과 | `GET /api/v2/questions/results?language=ko&slugs={13개}` | 13 |
| 엔티티 상세 | `GET /api/v2/entities/{slug}?language=ko` × 134 (테스트 2 + 후보 132) | 134 |
| **합계** | | **159 / 1,000 (일) · 10,000 (월) · 30 (분)** |

- 측정 주: `2026-12-20` (status=completed, run id `28667522-4104-43ce-851a-42b1b7158589`), methodology v7.2, `generated_at` 2026-12-26T07:07:29Z.
- 모든 질문의 `week_start`/`methodology_version` 일치 확인 후 사용.
- 일요일(12-27)은 한도가 분당 10·하루 100으로 낮아지므로 이날 전체 수집을 반복하지 않는다.
- 내부 안전 한도: 평일·토 20/분·700/일, 일요일 7/분·70/일 (설계안 기준). 오늘은 대회 키 한도(30/분·1,000/일) 안에서 159회만 사용.

## 한국관광공사 (apis.data.go.kr) — 2026-12-26 사용 약 349회
| 서비스 | 오퍼레이션 | 횟수 |
| --- | --- | --- |
| `KorWithService2` | `searchKeyword2` (후보 132곳 키워드 검색) | 132 + 테스트 1 |
| `KorPetTourService2` | `searchKeyword2` (동일 후보) | 132 + 테스트 1 |
| `KorWithService2` | `detailCommon2` | 33 (테스트 1 + 30곳 + 중복 2회 재시도 포함) |
| `KorWithService2` | `detailWithTour2` | 33 (테스트 1 + 30곳 + 2) |
| `KorPetTourService2` | `detailCommon2` | 7 |
| `KorPetTourService2` | `detailPetTour2` | 7 + 테스트 1 |

- 두 서비스 모두 개발계정 자동승인(2026-12-26 ~ 2028-12-26).
- 호출 시 `MobileOS=ETC`, `MobileApp=GachiGadoDwae`, `_type=json`, `numOfRows≤15` 사용. 요청 사이 0.25초 간격.
- 응답 내부 `resultCode`가 `0000`인지 확인했고, 실패 시 1·2회 재시도 후 중단한다.

## 사용량 수치 구분
- 일괄 질문 결과 호출 직후 `X-Quota-Remaining` 헤더 기준 **25회** → `snapshot.json` 의 `quota.genrankConsumedTodayBulkHeader`
- 후속 엔티티 상세 조회(134회)까지 합친 최종 보고 **159회** → `snapshot.json` 의 `quota.totalReported`
- 상태 페이지에는 API 사용량을 표시하지 않고(일반 사용자에게 불필요), 이 문서와 snapshot.json 에만 기록한다.

## 재현 순서 (v1.1에서 순서 정정)
```bash
npm ci                                   # package-lock.json 고정 설치

# 1) 셸에서 볼트 비밀값을 환경변수로 (값은 출력되지 않음)
export GENRANK_API_KEY="$GENRANK_API_KEY"
export DATA_GO_KR_API_KEY="$DATA_GO_KR_API_KEY"

# 2) GenRank 수집: 실행 주 확인 → 카테고리·질문 목록 → 13문항 일괄 결과 → 엔티티 상세 132곳
python3 scripts/python/grk_fetch.py runs "runs?language=ko"
#   (grk_fetch.py 로 categories / categories/{key}/questions / questions/results(13문항 일괄) / entities 132곳을 수집)
python3 scripts/python/search_tour.py 132        # 관광공사 키워드 검색 (무장애·반려동물)
python3 scripts/python/collect_entities.py 132   # GenRank 엔티티 상세 132곳
python3 scripts/python/match_places.py           # 매칭·등급 → data/matched.json (상세 조회 대상 content id 확정)
python3 scripts/python/fetch_details.py 80       # 관광공사 상세 (detailCommon2 · detailWithTour2 · detailPetTour2)

# 3) 가공 (네트워크·키 불필요 — data/raw 만 있으면 재현)
python3 scripts/python/build_data.py             # data/release/*.json · data/review/*.json
OG_FONT=<NotoSansCJKkr-Regular.ttf> python3 scripts/python/og_images.py

# 4) 빌드·검증
npm test && npm run build && npm run validate
# 하위 경로 배포용 검증
SITE_ORIGIN=https://<user>.github.io BASE_PATH=/<repo> npm run build && SITE_ORIGIN=https://<user>.github.io BASE_PATH=/<repo> npm run validate
```
- 질문 일괄 수집(`GET /api/v2/questions/results?slugs=…`)으로 13문항을 한 번에 받으며, 엔티티 상세는 매칭 전에 수집한다.
- 상세 수집(`fetch_details.py`)은 매칭(`match_places.py`) 뒤에 실행한다 — 상세 조회 대상 content id 가 매칭 결과에서 나오기 때문이다.
- `collectedAt` 은 `data/raw` 파일의 가장 늦은 수정 시각으로 계산한다(하드코딩 없음).

## 주간 자동 갱신 확인 (v1.4, 2026-12-31) — `.github/workflows/refresh-genrank.yml`
- 매주 월요일 07:17·12:17 KST(cron 2개) + 수동 `workflow_dispatch` 로 `node scripts/weekly-refresh.mjs` 가 `GET /api/v2/runs?language=ko` **1회**만 호출합니다 (주 약 2회, 월 약 8~9회 — 30/분·1,000/일 한도와 무관한 수준).
- 응답의 `runs[]` 에서 `status=completed` 인 가장 최근 `week_start` 를 골라 `data/release/snapshot.json` 의 `weekStart`·`methodologyVersion` 과 비교하고, `data/refresh-status.json` 에 기록합니다.
- `secrets.GENRANK_API_KEY` 가 없으면 호출 없이 건너뛰고 성공(exit 0)으로 끝납니다. 새 측정 주가 있으면 검토 이슈를 열고, 화면 데이터(`data/release/*.json`)는 테스트·검증 뒤에만 수동으로 반영합니다.
- 2026-12-31 첫 확인 결과: 스냅샷 `2026-12-20 · v7.2` / API 최신 완료 `2026-12-27 · v7.3 · 완료 질문 2,939` → `new_week_available` (방법론 변경 감지, 반영 보류).
