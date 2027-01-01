# 같이 가도 돼?

**AI가 추천한 여행지를 우리 가족의 출발 준비표로 바꿉니다.**

> 내일 경기도어린이박물관에 가는데 유모차를 가져가야 할까요?
>
> 한국관광공사 공공자료에는 유모차 25대가 기재돼 있습니다. 박물관 공식 안내에는 현장 대여를 하지 않는다고 적혀 있습니다.
>
> 「같이 가도 돼?」는 이런 자료 차이가 발견되면 가족 구성과 준비 방식에 따라 **① 직접 가져갈 준비물 ② 변경할 계획 ③ 출발 전 확인할 질문**을 구분해 **「우리 가족 출발 준비표」**로 정리합니다.

| | |
| --- | --- |
| **라이브** | https://jigumiyena.github.io/gachi-gado-dwae/ |
| **저장소** | https://github.com/Jigumiyena/gachi-gado-dwae (`main`, 커밋 이력: https://github.com/Jigumiyena/gachi-gado-dwae/commits/main) |
| **시연 영상** | v1.7 55초 로컬 MP4 검수본 `downloads/genrank_demo_v17_2027-01-02/gachi_gado_dwae_v17_demo.mp4` (YouTube 미업로드 — 기존 공개 영상 https://youtu.be/NqBtv0tThbM 은 v1.4 화면) |
| **GenRank.com API v2** | `https://www.genrank.com/api/v2/` — 호출 코드 `scripts/fetch-genrank.mjs` (Node.js) · `scripts/python/grk_fetch.py` (Python) |
| **데이터 기준** | GenRank.com 한국어 지수 **2026-12-20 측정 주 · methodology v7.2** / 한국관광공사 자료 조회일 **2026-12-26** |
| **버전** | **v1.7** (2027-01-02) — ① 「우리 가족 출발 준비표」: 직접 가져갈 준비물 · 변경할 계획 · 출발 전 확인할 질문 3영역, 사용자 직접 체크(localStorage) · 재방문 시 남은 항목 표시 · 남은 질문만 복사 · 전날 일정(.ics) ② 첫 화면·README 정체성 전환(내일 가족 여행, 뭘 챙겨야 할까요? → 동행 선택 → 장소 검색 → [우리 가족 준비표 만들기]) ③ 경기도어린이박물관 대표 사례 1곳 집중 ④ 모바일 실측 · 스크린샷 · 55초 시연 영상 재녹화 · v1.5~v1.6.1 기능 유지 |

## 30초 안에 직접 확인하기

1. 휠체어와 유모차를 함께 선택합니다.
2. 경기도어린이박물관을 선택합니다.
3. 공공자료와 공식 안내를 비교합니다.
4. 현장 대여를 직접 준비로 변경합니다.
5. 달라진 준비표를 저장하고 남은 질문만 복사합니다.

## 실제 데이터에서 확인한 것

- GenRank.com API의 국내 여행 질문 13개와 응답 78개에서 국내 후보 **132곳**을 추출했습니다.
- 자동 대조 기준을 통과한 **30곳**에 동행 조건 7가지를 적용했습니다.
- 기본 계획 기준 **210개 조합 중 74개**에서 자료 차이 또는 이용 제한이 확인됐습니다.
- 별도로 선정한 10곳을 시설 공식 안내와 대조한 결과, **7곳**에 차이 또는 보완 사항이 있었으며 **6곳**에서는 준비물이나 방문 계획을 다시 검토할 근거를 찾았습니다.

대표 10곳은 무작위 표본이 아닙니다. 자료 차이는 실제 방문 실패를 의미하지 않습니다. 전화·현장 확인은 진행하지 않았습니다.
대천해수욕장 펫비치의 ‘2026년 운영 종료’는 2026년 펫비치 운영 기간(7월 24일~8월 9일)이 끝났다는 뜻이며, **2027년 전체 운영 중단이나 폐쇄를 의미하지 않습니다.** 방문 예정일의 운영 여부는 운영기관에 확인해야 합니다.

![v1.7 첫 화면 — 모바일 390×844: 내일 가족 여행, 뭘 챙겨야 할까요? → 동행 선택 → 장소 검색 → 우리 가족 준비표 만들기](docs/screenshots/v17-home-390x844.png)

![v1.7 우리 가족 출발 준비표 — 경기도어린이박물관 · 휠체어+유모차 · 직접 준비: 직접 가져갈 준비물 · 변경할 계획 · 출발 전 확인할 질문과 체크 상태](docs/screenshots/v17-prep-390x844.png)

![v1.7 재방문 — 내일 여행 준비가 N개 남았습니다: 저장해 둔 준비표의 미완료 항목과 이어서 준비하기](docs/screenshots/v17-revisit-390x844.png)

![홈 화면 — 모바일 390×844 (v1.7)](docs/screenshots/home-390x844.png)

![홈 화면 — 데스크톱 1440×900 (v1.7)](docs/screenshots/home-1440x900.png)

### 입력 → 계산 → 결과

| 입력 | 계산하는 내용 | 사용자가 받는 결과 |
| --- | --- | --- |
| 가족 구성 | 동행별 이용 제한 | 가족별 확인 항목 |
| 공식 자료 차이 | 대여·반입 조건 | 직접 준비할 물품 |
| 조건 변경 | 해결·미해결 항목 | 갱신된 준비표 |
| 사용자 체크 | 남아 있는 작업 | 출발 전 재점검 |
| 방문 예정일 | 확인 시점 | 전날 일정 |

준비표의 상태는 서로 섞지 않습니다 — 근거는 `공식 자료 확인` · `공공자료 기준` · `미확인`, 내가 한 일은 `내가 준비함` · `계획 바꿈` · `직접 확인함`으로 따로 표시합니다. 사용자가 체크했다고 시설 이용 가능성이 공식 확인된 것으로 처리하지 않습니다.

---

## 0. GenRank.com API v2 호출 — 코드 경로와 엔드포인트 (먼저 볼 것)

「같이 가도 돼?」는 Astro 정적 사이트(SSG)입니다. 브라우저에서는 API를 부르지 않고, **빌드 전 수집 단계에서 아래 코드가 `https://www.genrank.com/api/v2/` 를 실제로 호출**해 AI 추천 데이터를 받아 `data/release/*.json` 으로 가공합니다. API 키는 환경변수 `GENRANK_API_KEY` 로만 주입하며 저장소·코드·화면에 키 값이 없습니다.

| 순서 | 실제 호출 (GET, `https://www.genrank.com/api/v2/` 아래) | 목적 | 호출 코드 |
| --- | --- | --- | --- |
| 1 | `/api/v2/runs?language=ko` | 완료된 측정 주 확인 (`week_start`, `methodology_version`) | `scripts/fetch-genrank.mjs` · `scripts/python/grk_fetch.py` |
| 2 | `/api/v2/categories?language=ko&q=여행` · `/api/v2/categories/{key}?language=ko` · `/api/v2/categories/{key}/questions?language=ko&limit=200` | 여행 카테고리와 질문 목록 | `scripts/fetch-genrank.mjs` · `scripts/python/grk_fetch.py` |
| 3 | `/api/v2/questions/results?language=ko&slugs={질문 슬러그 13개}` | 질문별 AI 서비스 6곳 답변과 상위 1~3위 엔티티 | `scripts/fetch-genrank.mjs` · `scripts/python/grk_fetch.py` |
| 4 | `/api/v2/entities/{slug}?language=ko` | 후보 132곳 엔티티 상세(유형·별칭·설명) | `scripts/fetch-genrank.mjs` · `scripts/python/collect_entities.py` |

### Node.js 호출 코드 — `scripts/fetch-genrank.mjs` (Node 22+ 내장 `fetch`, 추가 의존성 0)

```bash
node scripts/fetch-genrank.mjs --list            # 호출하는 엔드포인트 6개와 실제 URL 출력
node scripts/fetch-genrank.mjs --dry-run runs "runs?language=ko"
# DRY_RUN runs → GET https://www.genrank.com/api/v2/runs?language=ko

# 실제 호출 (키는 볼트에서 환경변수로만 주입 — 저장소·코드에 쓰지 않음)
GENRANK_API_KEY=... node scripts/fetch-genrank.mjs runs "runs?language=ko"
GENRANK_API_KEY=... node scripts/fetch-genrank.mjs questions "questions/results?language=ko&slugs=accommodations-best-family-resort"
GENRANK_API_KEY=... node scripts/fetch-genrank.mjs entities/gyeongbokgung "entities/gyeongbokgung?language=ko"
# → data/raw/genrank/<out_name>.json · <out_name>.headers.json  (data/raw 는 .gitignore — 공개 저장소 제외)
```

- 베이스 URL 상수 `GENRANK_API_BASE = "https://www.genrank.com/api/v2/"` — `buildGenRankUrl(apiPath)` 가 `https://www.genrank.com/api/v2/` 밖의 주소·다른 호스트·`..` 경로를 거부합니다.
- 요청 함수 `requestGenRank(apiPath, { apiKey })` — `fetch(url, { headers: { Authorization: "Bearer " + apiKey, Accept: "application/json" } })`, 20초 타임아웃(`AbortSignal.timeout`), 429(호출 한도)·5xx·타임아웃·네트워크 오류를 구분해 처리하고 **키와 Authorization 헤더는 출력하지 않습니다.** 응답 헤더는 할당량·캐시 등 안전한 목록만 저장합니다.
- 같은 역할의 Python 스크립트: `scripts/python/grk_fetch.py` (`urllib.request`, 같은 경로·같은 안전 헤더). 전체 수집 순서와 실제 호출 수는 `docs/api-usage.md`.
- 수집한 GenRank API 응답은 `scripts/python/match_places.py` → `scripts/python/build_data.py` 를 거쳐 `data/release/*.json` 이 되고, 화면의 AI 추천 질문·순위·출처 링크(`GenRank.com` 원문)로 표시됩니다.

### 이번 보완(v1.3, 2026-12-31)에서 더한 것

- **저장한 장소(찜) · 최근 본 곳**: 승차권의 `이 장소 저장` 버튼 → `localStorage` 에 최대 30곳 / 최근 본 곳 6곳. 새로고침·재방문에도 유지되고, 홈의 `저장한 장소 · 최근 본 곳` 에서 한 번에 이동합니다. 저장이 막힌 브라우저(시크릿 모드 등)에서는 저장 없이 그대로 동작하고 안내를 보여 줍니다.
- **빈 결과 · 오류 · 필터 초기화 안내**: 검색 결과가 없으면 `검색어 지우고 전체 30곳 보기` · `{동행} 안내가 있는 여행지 목록 보기` 를, 화면을 그리다 실패하면 상단 오류 안내(`role="alert"`)를 보여 줍니다. `동행 · 검색 처음 상태로` 버튼으로 기본 화면(휠체어 · 롯데리조트 속초)으로 되돌립니다.
- **새 주 측정 데이터 갱신일 · 재확인 안내 배너**: 홈과 장소 페이지에 `측정 주 12월 20일 · 한국어 지수 v7.2 · 자료 조회일 2026-12-26 · 다음 재확인 예정일` 을 표시하고, 측정 주가 7일을 넘기면 “오늘까지 11일 지나 새 측정 주가 아직 반영되지 않았어요” 안내로 바뀝니다(`src/lib/weekNotice.ts`). GenRank.com 새 측정 결과·`갱신 상태`·`갱신 규칙` 링크 포함.
- **README 최상단**: 라이브·저장소·시연 영상 URL, 실제 화면 스크린샷 5장, GenRank API v2 호출 코드와 엔드포인트를 첫 화면에 배치.

### 이번 보완(v1.4, 2026-12-31) — 예선 심사평 4곳을 본문 텍스트로 보완

- **디자인 시스템 & 모바일 390×844 명세 (§0-1)**: `src/styles/global.css` 의 실제 HEX 색상 토큰 12개, 글꼴 스택·크기, 여백·카드(승차권) 구조, `docs/screenshot-report.json` 실측 좌표를 표로 적었습니다. 이미지가 보이지 않는 텍스트 심사에서도 확인할 수 있게 했습니다.
- **데이터 파이프라인 흐름도 (§0-2)**: GenRank API v2 응답 → `data/raw` → `match_places.py` · `build_data.py` → `data/release/*.json` → `src/lib/data.ts` → 페이지 → GitHub Pages 까지의 ASCII 흐름과, 대표 10곳 온라인 대조에서 나온 실제 차이 3줄 요약.
- **안정성·오류 처리 (§0-3)**: 정적 HTML(런타임 API 호출 0)이라 느린 응답·API 오류가 생길 지점이 없다는 구조, 수집 단계의 429/5xx/타임아웃 처리, 화면의 빈 결과·오류·저장 차단·복사 실패 안내.
- **주간 자동 갱신 GitHub Actions (§0-4)**: `.github/workflows/refresh-genrank.yml` + `scripts/weekly-refresh.mjs` — 매주 월요일 `GET /api/v2/runs?language=ko` 로 새 측정 주를 확인하고, 새 주가 있으면 `data/refresh-status.json` 갱신 + 검토 이슈 생성. `secrets.GENRANK_API_KEY` 가 없으면 건너뛰고 성공(exit 0)으로 끝납니다.

---

## 0-1. 디자인 시스템 & 모바일(390×844) 레이아웃 명세

이미지 없이 README 본문(텍스트)만으로도 화면의 색·글꼴·여백·배치를 확인할 수 있게, `src/styles/global.css` 의 실제 값과 `docs/screenshot-report.json` 실측값을 그대로 적습니다.

### 색상 토큰 — `src/styles/global.css` `:root` (12개, 전부 저채도 종이·먹·녹색 계열)

| 토큰 | HEX (실제 값) | 화면에서 쓰는 곳 |
| --- | --- | --- |
| `--paper` | `#fffcf4` | 페이지·승차권 바탕(따뜻한 종이색 — 순백 아님) |
| `--paper-inner` | `#f2ebdd` | 「출발 전 한마디」 문의 문장 박스, 조건 칩·추가 확인 필요 배지 배경, 측정 주 배너 배경 |
| `--ink` | `#202820` | 본문 글자(먹색 — 순검정 아님) |
| `--green` | `#155742` | 링크, `자료 확인` 배지, 기본 버튼(`출발 전 한마디 복사`)·선택된 동행 버튼, 포커스 강조 |
| `--green-soft` | `#e6efe9` | `자료 확인` 배지 배경, 저장 칩 hover·저장됨 상태 |
| `--amber` | `#804515` | `조건 확인` 배지, 재확인(stale) 배너, `:focus-visible` 3px 외곽선 |
| `--amber-soft` | `#f6ead9` | `조건 확인` 배지 배경, 재확인 배너 배경 |
| `--muted` | `#535b56` | 보조 글자(위치·메타·섹션 제목·출처) |
| `--danger` | `#893c32` | `이용 제한` 배지, 화면 오류 안내(`role="alert"`) 왼쪽 4px 선 |
| `--danger-soft` | `#f3e2dd` | `이용 제한` 배지 배경, 오류 안내 배경 |
| `--line` | `#69736c` | 승차권 1.5px 실선 테두리, 점선 절취선, 입력·보조 버튼 테두리 |
| `--line-soft` | `#cfc8b8` | 구분선·보조 테두리, 측정 주 배너·안내 상자 테두리 |

**흔한 AI 템플릿을 쓰지 않은 이유(코드로 확인):** CSS 전체에 `linear-gradient`·`radial-gradient` 가 **0건**(`gradient(` 문자열 0), `transition`/`animation` 이 **0건**(`prefers-reduced-motion: reduce` 에서만 해제), `box-shadow` 는 **2건**뿐입니다 — 승차권 밑 1px 종이 그림자 `rgba(32,40,32,0.06)` 와 모바일 고정 바 `rgba(32,40,32,0.08)`. 보라·네온·글로우·유리(blur) 효과는 쓰지 않습니다. 색은 의미(자료 확인=녹색, 조건 확인=호박색, 이용 제한=벽돌색, 추가 확인 필요=회색)에만 쓰고, 배지는 **색 + 아이콘 + 글자**를 함께 표기합니다(색만으로 구분하지 않음).

### 글꼴 — `system-ui` 스택, 웹폰트 다운로드 0

| 항목 | 실제 값 |
| --- | --- |
| 글꼴 스택 | `system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif` (페이지 본문) |
| 웹폰트 파일 | 0개 — 페이지에서 글꼴 다운로드 없음. OG 이미지(`public/og/*.png` 60장)만 Noto Sans CJK KR(OFL)로 글자를 그림 |
| 기본 크기·행간 | `100%`(16px) · `line-height: 1.65` · `overflow-wrap: anywhere`, 제목은 `word-break: keep-all`(한국어 어절 줄바꿈) |
| h1 | `clamp(1.625rem, 7.7vw, 2.4rem)` · 750 · 자간 −0.035em / ≤480px `1.45rem` / ≥900px `2.15rem` |
| h2 · h3 | h2 `1.35rem` 700 · h3 `1.08rem` 700 |
| 장소명 `.ticket__place` | `1.625rem` · 700 |
| 판정 헤드라인 `.headline` | `1.25rem` · 650 (홈 승차권 `0.98rem`) |
| 「출발 전 한마디」 문의 `.inquiry-text` | `1rem` (홈 `0.95rem`, `--paper-inner` 상자에 큰따옴표 장식) |
| 섹션 제목 `.ticket__section-title` | `0.875rem` · 700 · `--muted` (홈 `0.78rem`) |
| 조건 칩 `.chip` · 배지 `.badge` | 칩 `0.85rem`/`2px 10px`/radius 999px · 배지 `1rem` 700/`4px 12px` |
| 기본 버튼 `.primary` | `1.0625rem` 700 · `min-height: 52px` (모바일 고정 바 `48px`) · radius 10px |
| 동행 버튼 `.companion-btn` | `1rem` 650 · `min-height: 60px` (≤480px 52px, ≥900px 48px 가로 배치) |
| 작은 글자 `small` | `0.875rem` · `--muted` |

### 여백·카드(승차권) 구조

| 요소 | 실제 값 (CSS) |
| --- | --- |
| 본문 폭 | `width: min(100% - 40px, 720px)` 가운데 정렬 → **390px 화면에서 콘텐츠 폭 350px**, 좌우 여백 20px |
| 본문 세로 여백 | `padding-block: 16px 48px` (≤480px `8px 104px` — 아래 고정 바 높이만큼 확보) |
| 헤더 | 같은 폭, `min-height: 48px`(≤480px 44px), `--line-soft` 1px 밑선 |
| 승차권 `.ticket` | `border: 1.5px solid var(--line)` · `border-radius: 16px` · `padding: 20px` (홈 `14px 16px`, ≤480px `12px 14px`) · `box-shadow: 0 1px 0 rgba(32,40,32,0.06)` |
| 절취선 `.perforation` | `border-top: 1.5px dashed var(--line)` · `margin-block: 18px` (홈 8px) — 승차권 은유 |
| 문의 상자 `.inquiry-text` | `--paper-inner` 배경 · radius 12px · 홈 `padding: 10px 14px` |
| 원문 토글 `.cond-details summary` | `min-height: 36px`(모바일 32px) · 「이용 조건 N개 자세히 보기」 |
| 둥근 칩·배지 | `border-radius: 999px` (알약형) |
| 터치 영역 | 버튼·동행·탭·검색 결과·소스 링크 `min-height: 44px` 이상 (문단 속 인라인 링크는 WCAG 2.5.8 인라인 예외) |
| 포커스 | `:focus-visible { outline: 3px solid var(--amber); outline-offset: 4px }` · 본문 바로가기 링크(`.skip-link`) |
| 기본 간격 | `--gap: 16px`, 동행 버튼 사이 8px, 승차권 안 목록 8px |

### 반응형 분기점과 390×844 실측 (`docs/screenshot-report.json`, checkedAt 2026-12-31T01:23:47Z)

- 분기점: `≤359px`(초소형 압축) · `≤480px`(390 첫 화면 압축: h1 1.45rem, 승차권 12×14px) · `≤640px`(헤더 보조 메뉴 숨김) · `≤899px`(하단 고정 복사 바, 인라인 복사 버튼 숨김) · `≥900px`(데스크톱: 인라인 복사 버튼, 고정 바 없음)
- 고정 바 `.quick-copy`: `position: fixed; bottom: 0; padding: 8px 16px calc(8px + env(safe-area-inset-bottom))`, 배경 `rgba(255,252,244,0.97)`, 위쪽 1px `--line-soft`, `html.js` 가 있을 때만(JavaScript 없으면 고정 바 없이 동행별 목록 링크). 문의 원문이 화면에 안 보이면 **`출발 전 한마디 보기`**(1탭 스크롤) → 보이면 **`출발 전 한마디 복사`**.

| 390×844 화면 | 승차권 top | 첫 화면에 보이는 것 (y 좌표, px) | 첫 화면 가시 한계 | 하단 고정 바 버튼 |
| --- | --- | --- | --- | --- |
| 기본 홈 — 롯데리조트 속초 · 휠체어 | 403 | 문의 원문 **bottom 748** (748 < 779 → 잘리지 않고 완전 노출) | **779** | `출발 전 한마디 복사` · 788~836 (높이 48) |
| 서울식물원 · 반려견 | 426 | 제한 문장 bottom **645**(무생략) → 칩 5개 bottom **700·729** → `이용 조건 5개 자세히 보기` bottom **765** → 문의 원문 top 803(첫 화면 아래) | 779 | `출발 전 한마디 보기` · 788~836 |

- 첫 화면 가시 한계 779px = 고정 바 위 영역. 문의 원문이 그 안에 들어오면(`inquiry bottom 748 < 779`) 버튼이 바로 「복사」, 803처럼 넘으면 「보기」로 시작합니다(1탭 → 문의가 화면 가운데로 스크롤 → 버튼이 「복사」로 전환).
- 같은 검증에서: 공개 59페이지를 390px 폭으로 순회해 **가로 넘침 0px · 콘솔 오류 0건**, 홈 90조합(30곳×3동행) 불일치 **0건**, 폭 320~1440 7개와 글씨 200%에서 가로 넘침 0px (`docs/mobile-audit.md`, `docs/screenshot-report.json`).

## 0-2. 데이터 파이프라인 — GenRank API 응답이 화면 자료가 되기까지

```text
[GenRank.com API v2]  GET https://www.genrank.com/api/v2/
   runs?language=ko · categories?language=ko&q=여행 · categories/{key}/questions · questions/results?language=ko&slugs={13} · entities/{slug}?language=ko
        │  scripts/fetch-genrank.mjs (Node 22+ fetch, 추가 의존성 0)  ·  scripts/python/grk_fetch.py (Python)
        ▼
data/raw/genrank/  runs.json · questions_results_bulk.json · cat_*.json · entities/*.json      [.gitignore — 공개 저장소 제외]
        │
[한국관광공사 공공데이터]  apis.data.go.kr  KorWithService2(15101897 무장애) · KorPetTourService2(15135102 반려동물)
        │  scripts/python/search_tour.py → collect_entities.py → match_places.py → fetch_details.py
        ▼
data/raw/tour/search/<with|pet>/<slug>.json · data/raw/tour/detail/<with|pet>/<common|detail>/<contentId>.json   [.gitignore]
        │
        ├─ scripts/python/match_places.py   → data/matched.json (132곳 등급 A/B/C/D) · data/candidates_filtered.json (keep 132 · 제외 24)
        └─ scripts/python/build_data.py     → 원문 → Fact 분류(출입구 / 출입구까지 접근로 / 내부 이동 / 층간 이동) · 배지 · 조건 칩 · 문의 문장 · 발견 지표
        ▼
data/release/*.json   snapshot · places · questions · categories · findings      ← 공개 저장소에 커밋되는 유일한 데이터(최소 가공)
        │  src/lib/data.ts (빌드 타임 import) · badge.ts · inquiry.ts · chips.ts · findings.ts · weekNotice.ts
        ▼
src/pages/*.astro   index · with/[companion] · places/[slug] · questions/[slug] · categories/[key] · findings · method · sources · status · accessibility · about · 404
        │  astro build (SSG)  → dist/*.html 60쪽 + public/og/*.png 60장(1200×630) + sitemap.xml · robots.txt  (scripts/postbuild.mjs)
        ▼
GitHub Pages  https://jigumiyena.github.io/gachi-gado-dwae/     ← 브라우저 런타임 외부 API 호출 0 (데이터는 HTML 안에 인라인 JSON)
```

**숫자로 따라가는 한 줄:** 질문 13개 → AI 서비스 6곳 응답 78개 → `role=answer` 상위 1~3위 엔티티 언급 207 → 고유 156 → 제외 24 → 국내 후보 **132곳** → 자동 매칭 A **30곳 공개** → 한국관광공사 자료 대조(무장애 29곳 · 유모차 19곳 · 반려동물 7곳) → 대표 10곳은 온라인 자료로 사람 검수.

**대표 10곳 온라인 대조(2026-12-30)에서 실제로 나온 차이 — 3줄 요약**

1. **3곳 일치 · 7곳 차이·보완** — 경복궁·서울식물원·카멜리아힐은 공공자료와 공식 홈페이지가 일치했고, 국립현대미술관 서울·한국민속촌·레고랜드 코리아 리조트·대천해수욕장·부산 송도해수욕장·롯데리조트 속초·경기도어린이박물관은 공공자료와 공식 안내가 달라 장소 페이지 상단에 차이를 표시했습니다.
2. **공공자료에 없던 반려동물 불가 안내** — 한국민속촌 공식 “반려동물 입장 불가(안내견 제외)”, 롯데리조트 속초 공식 “반려동물 동반 입실 불가”, 대천해수욕장 펫비치는 2026년 7/24~8/9(17일)·갈매기광장 앞 80m만 운영.
3. **대여·주차 수치가 공공자료와 다름** — 국립현대미술관 서울 휠체어 수동 5·전동 2대 vs 공식 2·1대, 장애인 주차 15면 vs 14면 / 경기도어린이박물관은 공공자료에 휠체어 2대·유모차 25대 대여가 있으나 공식 FAQ 는 “유모차와 휠체어는 대여하지 않습니다” / 롯데리조트 속초는 공공자료 “확인 필요”였지만 공식은 유모차·휠체어 무료 대여(현장 선착순).

## 0-3. 안정성 · 오류 처리 — 느린 응답·API 오류가 생길 지점을 없앤 구조

- **브라우저 런타임 외부 API 호출 0 (정적 HTML)**: 60쪽 모두 Astro SSG 로 빌드된 HTML 이고, 첫 화면에 필요한 데이터(공개 30곳·동행별 판정·문의 문장)는 HTML 안의 인라인 JSON(`places-data` · `place-data` · `application/ld+json`)에 들어 있습니다. 그래서 “API가 느리다 / 응답이 없다”로 화면이 비는 경우가 없고, 서버·로그인·결제도 없습니다. 화면이 서버 응답을 기다리는 단계가 없습니다(즉시 표시).
- **수집 단계 오류 처리 — `scripts/fetch-genrank.mjs` `requestGenRank()`** (`scripts/python/grk_fetch.py` 도 같은 규칙)

| 상황 | 처리 (오류 코드 · 메시지) |
| --- | --- |
| 키 없음 | `GENRANK_API_KEY_MISSING` — 요청 없이 즉시 중단(CLI exit 3), 키 값은 어디에도 출력하지 않음 |
| 20초 무응답 | `AbortSignal.timeout(20000)` → `GENRANK_TIMEOUT: 20000ms 안에 응답이 오지 않았습니다` |
| 호출 한도(HTTP 429) | `GENRANK_RATE_LIMITED: HTTP 429 — 분당/일일 호출 한도를 넘었습니다 (retry-after=…). 잠시 뒤 다시 실행하세요.` |
| 그 밖의 4xx·5xx | `GENRANK_HTTP_ERROR: HTTP <status>` |
| 네트워크 실패 | `GENRANK_NETWORK_ERROR: GenRank.com 에 연결하지 못했습니다` |
| 성공 | HTTP 상태와 `x-quota-remaining` 등 안전한 헤더만 기록 (`*headers.json`) |

- **실패해도 배포되지 않음**: `.github/workflows/deploy.yml` 은 `npm test` → `npm run build` → `npm run validate` 를 모두 통과해야 GitHub Pages 에 배포합니다. 수집이 실패해 새 데이터가 비어도 사이트는 저장소에 커밋된 `data/release/*.json` 으로 그대로 빌드되고, `npm run validate` 가 링크·필수 문구·분모·금지 문구를 검사해 통과하지 못하면 배포가 멈춥니다(이전 배포 유지).
- **화면(클라이언트) 오류 처리**:

| 상황 | 화면이 하는 일 |
| --- | --- |
| 검색 결과 0곳 | `‘검색어’ 검색 결과가 없어요. 다른 이름이나 지역으로 찾아보세요.` + `검색어 지우고 전체 30곳 보기` · `{동행} 안내가 있는 여행지 목록 보기` 버튼, `aria-live` 로 `검색 결과가 없어요` 안내 |
| 화면을 그리다 실패 | 상단 오류 안내 `role="alert"` — `정보를 표시하지 못했어요. 페이지를 새로고침하거나 다른 여행지를 골라 주세요.`(누르면 닫힘) · `동행 · 검색 처음 상태로` 버튼으로 기본 화면(휠체어 · 롯데리조트 속초) 복귀 |
| 저장(localStorage) 차단 — 시크릿 모드 등 | 저장 없이 모든 기능 그대로 동작 + `이 브라우저에서는 저장이 제한돼요(시크릿 모드 등). 저장 없이도 모든 기능을 그대로 쓸 수 있어요.` |
| 복사(clipboard) 차단 | 문의 원문 `<details>` 자동 펼침 + `자동 복사가 되지 않았어요. 아래 문장을 길게 눌러 복사해 주세요.` |
| 그 동행의 자료 없음 | `이번 자료에서는 이 장소의 반려견 동반 조건을 확인하지 못했어요. 이용이 제한된다는 뜻은 아니에요.` + 다른 여행지 N곳 보기 버튼 |
| JavaScript 없음 | 고정 바·인라인 숨김 미적용, `<noscript>` 동행별 목록 링크 제공 |
| 새 측정 주 미반영 | 측정 주가 7일을 넘기면 배너가 `새 측정 주가 아직 반영되지 않았어요`(호박색 stale)로 바뀌고 GenRank.com 새 측정 결과·갱신 상태 링크 안내 (`src/lib/weekNotice.ts`) |
| 데이터가 모르는 값 | `확인하지 못했어요`로 표시하고 추정하지 않음(오류를 숨기지 않음) |

## 0-4. 주간 자동 갱신 — GitHub Actions `.github/workflows/refresh-genrank.yml`

- **언제**: 매주 **월요일 07:17 KST**(cron `17 22 * * 0`, UTC 일요일 22:17)와 **12:17 KST**(cron `17 3 * * 1`, 재확인) + 수동 실행 `workflow_dispatch`.
- **무엇을**: `node scripts/weekly-refresh.mjs` 가 `GET https://www.genrank.com/api/v2/runs?language=ko` 를 호출해 완료(`status=completed`)된 가장 최근 측정 주를 고르고(같은 주 실행이 여럿이면 완료 질문이 많은 쪽), `data/release/snapshot.json` 의 `weekStart`·`methodologyVersion` 과 비교합니다.
- **키**: `secrets.GENRANK_API_KEY` 로만 주입합니다(워크플로·코드에 키 값 0건). **시크릿이 없으면** `Check GENRANK_API_KEY secret` 단계가 `present=false` 를 남기고 나머지 단계는 모두 건너뛰어 **성공(exit 0)으로 끝납니다** — 아무 요청도 하지 않습니다.
- **새 측정 주가 없으면**: `data/refresh-status.json` 도 바뀌지 않아 커밋하지 않습니다.
- **새 측정 주가 있으면**: ① `data/refresh-status.json` 에 `latestCompletedWeek · methodology · newWeekAvailable · methodologyChanged · status` 를 기록하고 값이 바뀐 경우에만 커밋(`chore(refresh): 주간 GenRank 확인 — …`) ② 검토 이슈를 하나 엽니다(`새 GenRank 측정 주 YYYY-MM-DD 감지 — 자료 갱신 후보 검토`; 같은 주 이슈가 이미 열려 있으면 생략).
- **화면 데이터(`data/release/*.json`)는 자동으로 덮어쓰지 않습니다** — 새 주는 `npm test` · `npm run validate` 를 통과하고 사람 검수까지 마친 뒤에만 반영합니다(방법론 버전이 바뀐 주는 해석 검토 먼저).
- **현재 기록** (`data/refresh-status.json`, 2026-12-31 확인): 사이트 반영 `2026-12-20 · v7.2` / API 최신 완료 `2026-12-27 · v7.3 · 완료 질문 2,939` → `status: new_week_available`, `methodologyChanged: true` (검토 대상으로 남김).
- 수동 실행: `npm run refresh:check` (= `node scripts/weekly-refresh.mjs`, `--dry-run` 이면 파일을 쓰지 않고 확인만) · GitHub Actions 탭에서 “Weekly GenRank refresh check” → Run workflow.

## 데이터 처리 원칙

- 개별 AI 응답의 추천 대상과 등장 순서를 사용합니다.
- GenRank.com의 공식 통합 순위와 자체 가공 결과를 구분합니다.
- 동일 장소 여부가 불확실하면 시설 정보를 연결하지 않습니다.
- 출입구까지의 접근과 시설 내부의 이동을 구분합니다.
- 보조견 허용 정보를 일반 반려견의 동반 허가로 사용하지 않습니다.
- 대여 가능 여부를 실제 통행 가능 여부로 해석하지 않습니다.
- 확인되지 않은 사실을 문의 문장의 전제로 사용하지 않습니다.
- 새로운 측정 주는 검증을 통과한 후 반영합니다.

## 1. 누구를 위해 만들었나요?
휠체어를 사용하는 부모님과 여행하는 자녀(P0), 영유아 부모(P1), 반려견 보호자(P1), 가족여행 계획 담당자(P2).
**같은 여행지라도 누구와 가느냐에 따라 확인해야 할 것이 달라집니다. AI 추천 장소를 가족별 여행 준비표로 바꿨습니다.**

## 2. 실제로 어떻게 사용하나요?
1. 첫 화면에서 **휠체어 · 유모차 · 반려견** 중 동행을 고르고, `어디로 가세요?` 검색창에서 **공개 30곳 중 원하는 여행지를 바로 고릅니다**(오프라인·서버 호출 없음). 동행을 바꿔도 **선택한 장소는 그대로** 유지되고, 그 장소에 해당 동행 자료가 없으면 “추가 확인 필요” 안내와 함께 다른 여행지를 고르는 버튼을 보여 줍니다.
2. **먼저 확인할 제한·주의(전문) → 조건부 이용 안내(짧은 칩 + `이용 조건 N개 자세히 보기` 원문) → 「출발 전 한마디」 복사 → 공공자료에 나온 내용(2개 + `더 보기`) → 방문 전에 확인할 점(전문)** 순으로 봅니다. 제한·주의와 방문 전에 확인할 점은 홈에서도 자르거나 생략하지 않습니다. 검색창 아래 소형 링크 `비 오는 날, 반려견과 서울식물원에 갈 수 있을까요? →` 로 대표 사례(발견 ⑤)로 바로 갈 수 있습니다.
3. **「출발 전 한마디」** — 아직 모르는 조건을 예약처·관리소에 그대로 물어볼 문의 문장으로 만들어 **복사**합니다. 모바일 하단 고정 바는 문의 원문이 첫 화면에 아직 안 보이면 **`출발 전 한마디 보기`** 로 먼저 문의로 데려가고, 문의가 보이면 **`출발 전 한마디 복사`** 로 바뀌어 복사합니다(검색 목록이 열려 있는 동안에는 바를 숨깁니다).
4. 지도 열기, 링크 공유(`?with=` 유지), 방문 전날 확인 일정(`.ics`, 측정 주·방법론 동적 · 동행별 고유 UID)으로 이어집니다.

## 3. v1.2 실측 결과 (2026-12-26)
| 항목 | 값 |
| --- | --- |
| 선정 질문 / 유효 응답 | 13개 / 78개 (AI 서비스 6곳) |
| 상위 3위 엔티티 언급 → 고유 → 제외 → 국내 후보 | 207 → 156 → 24 → **132곳** |
| 자동 매칭 등급 | **A 30**(공개) · B 3 · C 2 · D 97 |
| 공개 장소 / 반려동물 자료 대조 / 유모차 대여 안내 | 30곳 / 7곳 / 18곳 |
| 공공자료 등록 홈페이지 주소 | 있음 **22곳** / 없음 **8곳** (낙산공원·모나용평·라카이 샌드파인·켄싱턴 호텔 평창·파라다이스시티·오크밸리·쏠비치 삼척·롯데호텔 월드) |
| 배지(공개명) | 휠체어 자료 확인 19 · 조건 확인 10 · 추가 확인 필요 1 / 유모차 전부 추가 확인 필요 30 / 반려견 조건 확인 7 · 추가 확인 필요 23 |
| 발견 ① 출입구 안내 확인율 | **26 / 132** (분모 = 국내 후보 전체) |
| 발견 ② 휠체어 대여와 출입구·접근로 조건 | **8 / 20** (분모 = 공개 장소 중 휠체어 대여 안내가 있는 곳) |
| 발견 ③ 유모차 대여와 '접근로' 항목의 공백 (v1.1.1 정의 보완) | **18 / 18** — 18곳 모두 접근로 항목에 유모차 통행 조건 미명시(unknown) |
| 발견 ④ 반려견 자료에 별도 조건이 적힌 곳 | **7 / 7** (분모 = 공개 장소 중 반려동물 자료가 있는 곳) |
| 발견 ⑤ AI 추천 문맥 ↔ 반려견 동반 조건 (v1.1.1 신규) | **1 / 1** — ‘비 오는 날 실내 명소’ 공개 5곳 중 반려견 자료 확인 1곳(서울식물원) = 실내·온실주제원 동반 제한 |
| 정적 페이지 | **60개** (홈 1 · 동행 3 · 장소 30 · 질문 13 · 카테고리 6 · 안내 6 · 404 1) |
| OG 이미지 | 60장 (1200×630 PNG, 글자·벡터만) |
| 단위 테스트 | **204 passed** (Vitest 13 files) — `badge 23 · inquiry 19 · data 7 · v11 24 · v111 22 · v12 24 · v121 24 · p07 6 · v13 11 · v14 20 · snapshot-v72 5 · ics 8 · match 11` |
| 빌드 검증 `npm run validate` | 오류 0 · 금지 문구 0 · 근거 없는 문의 0 · 전제 오류 0 · 제한 생략 0 · 조건 생략 0 · 분모 불일치 0 · 깨진 내부 링크 0 · 깨진 외부 URL 0 (루트·하위 경로 `BASE_PATH` 양쪽) |
| 브라우저 검증 | Playwright 59페이지 390px 순회 콘솔 오류 0 · 가로 넘침 0px · **홈 90조합(30곳×3동행) 불일치 0건** · 무리로드 전환 55회 + **복합 전환 순서(호텔→식물원→해변→호텔)** · **ICS 고유 UID 90/90** · 여행지 검색 키보드·클릭 선택 · `#evidence-pet` 직행 · 복사 실패 대체 동선 · 질문·카테고리 `?with=` 유지 확인 |
| 모바일 7개 폭 | 320~1440 가로 넘침 0px · 글씨 200% 넘침 0px · 콘솔 오류 0 (`docs/mobile-audit.md`: 주 버튼(복사)이 **모든 폭에서 첫 화면 완전 노출** — 모바일은 하단 고정 바, 데스크톱은 인라인) |
| 390×844 첫 화면 가독성 실측 | 기본 홈: 승차권 top 403 · 문의 원문 bottom **748** < 첫 화면 한계 **779**(완전 노출) · 복사 버튼(고정 바) 788~836px(높이 48) / 서울식물원·반려견: 승차권 top 426 · 제한 bottom **645**(무생략) · 칩 5개 bottom **700·729** · `이용 조건 5개 자세히 보기` bottom **765** · 문의 원문 top 803(아래 → `보기` 1탭) (`docs/screenshot-report.json`, 2026-12-31 01:23Z · 자세히 §0-1) |

## 4. 실행 방법
요구 런타임: Node.js ≥ 22.12 (제작 환경 24.11.0), Python 3.12 (데이터 가공·OG 스크립트).
`npm run build` 는 **API 키를 요구하지 않습니다** — 저장소에 포함된 `data/release/*.json` 만으로 화면이 재현됩니다.

```bash
npm ci             # package-lock.json 기준 설치
npm run build      # astro build → postbuild(sitemap.xml · robots.txt)
npm run preview    # http://localhost:4321
npm test           # vitest run (204 tests)
npm run validate   # dist 메타·OG·링크·sitemap·금지 문구·문의·분모 검사
npm run check      # test + build + validate
npm run refresh:check  # 주간 갱신 확인 (GENRANK_API_KEY 가 없으면 SKIP·exit 0, --dry-run 이면 파일 안 씀)
```

하위 경로(GitHub Pages 프로젝트 저장소)로 배포할 때:
```bash
SITE_ORIGIN=https://jigumiyena.github.io BASE_PATH=/gachi-gado-dwae npm run build
SITE_ORIGIN=https://jigumiyena.github.io BASE_PATH=/gachi-gado-dwae npm run validate
```
- 라이브 주소: `https://jigumiyena.github.io/gachi-gado-dwae/` — `.github/workflows/deploy.yml` 이 `main` push 때 테스트 → `BASE_PATH=/gachi-gado-dwae` 빌드 → 검증 → GitHub Pages 배포를 실행합니다.
- `astro.config.mjs` 가 `site` 와 `base` 를 읽고, 내부 링크·OG·canonical·sitemap·robots 가 모두 `BASE_PATH` 를 거칩니다(`src/lib/links.ts` 의 `withBase`).
- 루트 도메인이면 `BASE_PATH` 를 비우거나 `/` 로 둡니다(기본값).

선택 스크립트 (Playwright 모듈 경로는 환경변수로 지정, 저장소에 절대 경로 없음):
```bash
PLAYWRIGHT_MODULE=<playwright 모듈> node scripts/screenshot.mjs   # v1.2 스크린샷·콘솔 오류·상호작용·90조합·ICS UID 90
PLAYWRIGHT_MODULE=<playwright 모듈> node scripts/audit-mobile.mjs # 7개 폭 모바일 실측표
OG_FONT=<NotoSansCJKkr-Regular.ttf 경로> python3 scripts/python/og_images.py  # OG 60장 생성
```

환경변수 (`.env.example` 참고, 실제 값 커밋 금지):
| 이름 | 용도 |
| --- | --- |
| `GENRANK_API_KEY` | GenRank API v2 (수집 시에만) — 볼트 `GENRANK_API_KEY` |
| `DATA_GO_KR_API_KEY` | 공공데이터포털 일반 인증키 Decoding — 볼트 `DATA_GO_KR_API_KEY` |
| `SITE_ORIGIN` | canonical·sitemap·OG 절대 URL용. 기본값 `https://jigumiyena.github.io` |
| `BASE_PATH` | GitHub Pages 프로젝트 하위 경로(배포: `/gachi-gado-dwae`). 기본값 `/` |
| `PLAYWRIGHT_MODULE` | 검증 스크립트가 불러올 playwright 모듈 경로 |
| `OG_FONT` | OG 이미지 글꼴 경로 (없으면 흔한 Noto CJK 위치에서 자동 탐색) |

## 5. 폴더 구조
```
work/genrank-together/
├── astro.config.mjs · tsconfig.json · package.json · package-lock.json · .env.example · .gitignore
├── data/
│   ├── release/        공개용 최소 가공 JSON (snapshot · places · questions · categories · findings)
│   ├── review/         [.gitignore] approved(A) · queue(B/C/D) · rejected(제외 24) — 검수 내부 자료
│   ├── matched.json    매칭 판정 기록 (132곳) · candidates_filtered.json (keep 132 · excluded 24)
│   ├── refresh-status.json  주간 자동 갱신 확인 기록 (latestCompletedWeek · methodology · status) — 워크플로가 갱신
│   └── raw/            [.gitignore] 실제 API 원본 응답 (커밋 금지, ZIP 제외)
├── scripts/
│   ├── fetch-genrank.mjs  GenRank.com API v2 호출 (Node 22+ fetch) — runs · categories · questions/results · entities
│   ├── weekly-refresh.mjs 주간 자동 갱신 확인 — GET /runs?language=ko → data/refresh-status.json (키 없으면 SKIP·exit 0)
│   ├── python/         grk_fetch · search_tour · collect_entities · match_places · fetch_details · build_data · og_images
│   ├── postbuild.mjs · validate.mjs · screenshot.mjs · audit-mobile.mjs
├── .github/workflows/  deploy.yml — GitHub Pages 배포 (test → build → validate → deploy) · refresh-genrank.yml — 주간 자동 갱신 확인 (월요일 cron + workflow_dispatch)
├── src/
│   ├── lib/            types · badge · inquiry · ics · links · format · match · findings · data · homepage · chips · safeJson · localStore · weekNotice
│   ├── components/     Icon · Badge · PlaceTicket · SourceBlock · WeekBanner
│   ├── layouts/Base.astro
│   ├── pages/          index · with/[companion] · places/[slug] · questions/[slug] · categories/[key] · findings · method · sources · accessibility · status · about · 404
│   └── styles/global.css
├── tests/              badge · inquiry · ics · match · data · snapshot-v72 · v11 · v111 · v12 · v121 · p07 · v13 · v14 (204 tests)
├── public/og/          60 OG PNG · favicon.svg
├── docs/               data-method · api-usage · rights · ai-usage · mobile-audit · release-checklist · screenshot-report.json
└── review/             [.gitignore] ChatGPT 검수용 요약 패키지 (v1.0 · v1.1 · v1.1.1 · v1.2 · v1.2.1 변경 명세) — 공개 저장소 제외, 로컬 유지
```

## 6. 데이터 수집·가공 (재현 순서)
0. `npm ci` — `package-lock.json` 으로 의존성 고정 설치.
1. GenRank API v2 (`https://www.genrank.com/api/v2/`) — `scripts/fetch-genrank.mjs` (Node, `node scripts/fetch-genrank.mjs --list`) 또는 `scripts/python/grk_fetch.py` (Python): `/runs`, `/categories`, `/categories/{key}`, `/categories/{key}/questions`, `/questions/results`(13문항 일괄), `/entities/{slug}`.
2. `scripts/python/search_tour.py` — 관광공사 `KorWithService2/searchKeyword2`, `KorPetTourService2/searchKeyword2` (후보 132곳 × 2).
3. `scripts/python/collect_entities.py` — GenRank 엔티티 상세 132곳(유형·별칭·설명).
4. `scripts/python/match_places.py` — 정규화·점수·차단·등급 → `data/matched.json` (이 단계에서 상세 조회 대상 content id 확정).
5. `scripts/python/fetch_details.py` — `detailCommon2`, `detailWithTour2`, `detailPetTour2` (매칭 강한 후보).
6. `scripts/python/build_data.py` — 원문→Fact 분류(출입구/접근로/내부 이동/층간 이동 분리), 배지, 문의 문장, 발견 지표, 질문별 제외 상태 → `data/release/*.json`, `data/review/*.json`. `data/raw` 만 있으면 네트워크 없이 재실행됩니다.
7. `scripts/python/og_images.py` — OG 이미지 60장.
8. `npm run check` — 테스트·빌드·검증.
9. `npm run refresh:check` — 주간 갱신 확인: `GET /runs?language=ko` → `data/refresh-status.json` (새 측정 주가 있으면 이슈로 검토, 화면 데이터는 검증 뒤에만 반영).

자세한 규칙·한계는 `docs/data-method.md`, API 호출 수는 `docs/api-usage.md`.

## 7. 핵심 설계 결정 (v1.2.1 — GPT 89회차 P1-9~P1-17)
- **칩 의미 보존(P1-9·P1-10·P1-11)**: `src/lib/chips.ts` 을 부분 문자열 정규식표에서 **문장 단위 대응표 `EXACT_CHIPS`** 로 교체. `맹견은 입마개를 착용해야 해요.` → **`맹견 입마개 필수`**(서울식물원·낙산공원·부산 송도·이호테우 4곳), `입마개를 착용해야 해요.` → `입마개 필수`(안목해변은 두 칩을 분리). 대천해수욕장 펫비치 문장은 **`지정 펫비치에서만 입수` · `안내소 등록 필수` · `견주 구명조끼 필수`** 3칩으로 나눈다. 표에 없는 문장은 원문 그대로 두므로 `경사로가 설치되지 않았어요`·`펫비치 구역에서는 해수욕 불가`·`맹견을 제외한 전 견종…` 이 긍정 칩으로 뒤집히지 않는다.
- **분류 경계(P1-11)**: `classify_stepfree` 를 구간별 판정으로 보강 — `경사로 설치 안 됨/안 함/폐쇄/공사 중/이용 불가` → conditional · `계단 이용 불가, 경사로 이용 불가` → no(양쪽 경로 불가) · `경사로 이용 가능, 계단 이용 불가`(순서 반대) → conditional · `경사로 미설치로 휠체어 접근 불가` → no. 기존 공개 30곳 판정 변화 0.
- **검색 완결(P1-12·P1-13·P1-16)**: `MAX_RESULTS=8` 제거 → 결과 전부(서울 9곳·전체 30곳) 렌더 · `Esc`/바깥 클릭/Tab 취소 시 입력값을 현재 선택 장소로 복원(`cancelPlaceSearch`)하고 검색 중에는 고정 바를 숨김 · 첫 `↑` 는 마지막 항목(`count - 1`) · 한글 IME `ev.isComposing` 방어 · 결과 수 `aria-live` 안내 · 선택 후 장소 제목(`tabindex="-1"`)으로 포커스 이동.
- **고정 복사 바·명칭(P1-14)**: 문의가 화면에 안 보이면 **`출발 전 한마디 보기`**(1탭 → 문의로 스크롤 후 `출발 전 한마디 복사`) · `원문 전문 N개` → **`이용 조건 N개 자세히 보기`** · 복사 성공 `role="status"` 는 티켓 안 1개만(장소·동행 변경 시 초기화) · 홈페이지 설명 두 줄 분리(`.official-link__note`) · `scroll-padding-bottom`/`scroll-margin-bottom`/`safe-area` + `ResizeObserver` 높이 변수 · 홈 첫 화면 소형 사례 링크.
- **P1-2 잔여**: 휠체어 공통 문의 4곳(모나용평·대천·중문색달·카멜리아힐)의 “이동이 제한되는 구간과…” 전제 제거 → “휠체어로 이동하기 어려운 구간이 있을까요? 있다면 이용할 수 있는 다른 경로도 알려주세요.”(TS·Python 동시, 90건 정합성 유지).
- **P1-17 권리·공개 범위**: `docs/rights.md` 에 실제 저장 범위(`overview[:400]`, 30곳 10,208자, 400자 미만 16곳)를 명시하고 `.gitignore` 에 `data/review/`·`review/`·`preview/`·`data/raw/` 제외를 적는다(로컬 검수 파일은 유지).
- 상세: `review/genrank_together_v121_changes_2026-12-26.md`

## 7-0. 핵심 설계 결정 (v1.2 — 민우 가독성 개편 + GPT 88회차 P1 핵심 묶음, v1.2.1에서 칩·문구를 갱신)
- **가독성 개편(민우 피드백)**: 조건부 이용 안내(conditions)는 원문에서 바로 뽑은 짧은 칩(`src/lib/chips.ts` — 목줄 필수·입마개·배변봉투·전 견종·일부 구역 등)으로 요약하고 `자세히 보기 · 원문 전문` 토글(`<details>`)에 원문을 그대로 둔다(누락 0). 제한·주의는 첫 화면 최상단 무생략, `출발 전 한마디` 문의·복사 버튼은 제한·조건 바로 아래로 올리고, 모바일 홈에는 하단 고정 `출발 전 한마디 복사` 바를 둔다(인라인 버튼은 모바일에서 숨김). 홈 확인 근거는 2개 + `확인된 내용 N개 더 보기`, `방문 전에 확인할 점`은 홈에서도 전문. 발견 ⑤는 `서울식물원 사례` 배지 + 요약 1줄 + 불릿 3줄, `1/1` 은 근거 표에 유지.
- **문의 정밀도(P1-2)**: 국립현대미술관 서울 유모차는 원문 ‘유모차 대여’ 수준으로 축소(“유모차 대여 안내를 봤는데, 방문 예정일에도 대여할 수 있을까요?”), ‘대여 가능’ 명시 17곳만 “방문 예정일에도 유모차를 대여할 수 있을까요?”. 반려견 자료 없는 숙소 8곳은 “반려견 동반이 가능한 객실이 있을까요?”로 먼저 묻는다. 대천해수욕장은 일반 입수 제한 + 펫비치 예외를 한 묶음 문장·한 묶음 표시로 정리.
- **누락·분모·문구(P1-3)**: `missing` 무생략 · `confirmed` 2개 + 더 보기 · 동행별 목록 칩은 `아래 N곳의 판정 결과예요.`(wheelchair 29 · stroller 19 · dog 7, 0건 상태는 아래 한 줄) · 유모차 자료 없음 문구를 필터 기준(`대여와 수유실`)과 일치 · 대조 대상 0곳 공통 문구(국립공원 하드코딩 제거) · 홈 첫 문구 “132곳을 공공자료와 대조했어요. 출입구 안내를 확인한 곳은 26곳이에요.” · 배지 아래 내부경로 안내 한 줄 유지.
- **여행지 직접 선택(P1-4)**: 홈 `어디로 가세요?` 검색(combobox, 키보드 ↑/↓·Enter·Esc)으로 공개 30곳 선택. 질문·카테고리 상세 페이지는 `?with=` 를 받으면 장소·질문·카테고리 링크에 같은 동행을 유지.
- **발견 ⑤ 보완(P1-5)**: 근거 버튼 → `/places/seoul-botanic-park/?with=dog#evidence-pet`(반려견 행 직행), 복사 실패 시 문의 원문 `<details>` 자동 펼침 + 안내.
- **ICS UID(P1-6)**: `hash(장소명|방문일|동행)` → 90조합 고유 UID 90개(충돌 0). Playwright에 복합 전환 순서(호텔→식물원→해변→호텔) 추가.
- **분류 경계·검수 표현(P1-8)**: `경사로 미설치`·`경사로가 설치되어 있지 않음`·`계단 이용 불가, 경사로로 접근 가능` → 모두 `conditional`. 기존 30곳 판정 변화 0. `현장 검수` 표현을 `사람 검수(온라인 자료 대조)`로 분리하고 검수 단계표(자동 대조 / 사람 검수 / 운영기관 확인 / 현장 확인)를 방법론에 추가.

## 7-2. P0-7 (v1.2.2, 2026-12-30) — 대표 10곳 온라인 자료 대조 · 공개 배포 준비
- **대표 10곳 사람 검수(온라인 자료 대조)**: 경복궁 · 서울식물원 · 국립현대미술관 서울 · 한국민속촌 · 레고랜드 코리아 리조트 · 대천해수욕장 · 부산 송도해수욕장 · 카멜리아힐 · 롯데리조트 속초 · 경기도어린이박물관. 공식 홈페이지·운영기관 안내와 공공자료를 대조해 장소별 `onlineAudit`(운영시간·휴무·입장료·대여·반려동물·주차)을 추가하고, 장소 페이지 상단 안내 + `온라인 자료 대조 — 사람 검수 (2026-12-30)` 표로 보여 줍니다.
- **결과**: 10곳 중 3곳(경복궁·서울식물원·카멜리아힐) 공공자료와 일치, 7곳에서 차이·보완 확인 — 국립현대미술관 서울(휠체어 대여 대수 5+2 vs 2+1, 장애인 주차 15면 vs 14면) · 한국민속촌(공식 “반려동물 입장 불가(안내견 제외)”) · 레고랜드(수유실 있음, 유모차 대여료 페이지 표기 차이) · 대천해수욕장(펫비치 2026년 7/24~8/9만 운영) · 부산 송도해수욕장(반려동물 동반 자료 상충) · 롯데리조트 속초(공식 “반려동물 동반 입실 불가”, 유모차·휠체어 무료 대여) · 경기도어린이박물관(공식 FAQ “유모차·휠체어 대여하지 않음”). 검수 원문·출처는 `downloads/genrank_p07_10places_audit_2026-12-30.md`.
- **P2 보안 이스케이프**: 인라인 JSON 3곳(홈 `places-data` · 장소 `place-data` · `application/ld+json`)을 `src/lib/safeJson.ts` 의 `jsonForScript()` 로 직렬화해 `<` → `\u003c` 이스케이프.
- **공개 배포**: GitHub `Jigumiyena/gachi-gado-dwae` (public) · GitHub Pages `https://jigumiyena.github.io/gachi-gado-dwae/`. `.gitignore` 에 `__pycache__/`·`*.pyc` 추가. 공개 저장소에는 `data/raw/`·`data/review/`·`review/`·`preview/`·`.env*`(예시 제외) 미포함, 시크릿 키 0건 검증 후 push. GenRank 최종 제출 버튼은 누르지 않았습니다.

## 7-1. 핵심 설계 결정 (v1.1.1)
- **공식 안내 링크 전환(P0-A)**: 승차권은 `homepage-wrap`(링크)과 `homepage-none`(안내)을 항상 함께 렌더하고, 장소를 바꿀 때 `hidden`과 `href`를 함께 갱신합니다. 홈 30곳 × 3동행 = 90조합에서 선택 장소 ↔ 노출 홈페이지 불일치 0건(Playwright 전수 검증). 없을 때는 “바로 열 수 있는 홈페이지 주소를 찾지 못했어요”로만 안내합니다. 동행별 목록의 장소 카드는 `?with=`를 유지하고, 카테고리 링크 문구도 장소에 맞춰 갱신합니다.
- **조건부 이용 안내 무생략(P0-B)**: `conditions.slice(0, 2)` 절단을 제거해 홈에서도 반려견 조건(대천해수욕장 펫비치 예외·안전 조건, 서울식물원 세부 수칙, 안목해변 조건 등)을 전부 보여 줍니다.
- **문의 문장의 숨은 전제 제거(P0-C)**: 카멜리아힐 체중 8kg 초과 예외, 입수 제한 해변의 물놀이 구역, 펫비치가 산책만 가능한 곳의 물놀이 예외를 전제하지 않습니다. 원문에 해수욕 예외(펫비치 구역 내 해수욕·구명조끼)가 있는 대천해수욕장만 펫비치 운영을 묻습니다. 90건 전수 스캔으로 전제 오류 0건.
- **분모·빈 상태 정직 분리(P0-D)**: 휠체어 목록은 “132곳 중 26곳에서 출입구 안내, 접근로 안내만 있는 3곳까지 포함해 아래 29곳”으로 분리해 씁니다. 국립공원 질문(원본 5 = 제외 5, 대조 0)은 ‘대조할 후보가 없었어요’로, 대조 9·공개 0인 애견 숙소 질문과 구분합니다. 발견 ③은 분자를 `strollerRoute === "unknown"`만 세고 ‘접근로’ 항목 기준임을 문장·정의에 명시합니다.
- **발견 ⑤**: ‘비 오는 날 가기 좋은 실내 명소’ 질문의 공개 5곳 중 반려견 동반 자료가 확인된 서울식물원(실내·온실주제원 동반 제한) 사례로, AI 답변 자체를 오류로 단정하지 않고 추가 조건이 결합됐을 때 이용 조건을 다시 확인해야 함을 보여 줍니다(질문 원문·근거·문의 문장 복사 버튼).
- **분류 경계 사례**: “경사로 없음”은 자료 확인이 아니라 조건 검토, “계단으로 휠체어 접근 불가”는 이용 제한, “계단 없이 휠체어 접근 가능”은 긍정 근거로 분류합니다. 유모차 판정은 휠체어 기준 출입구 ‘불가’를 유모차 이용 제한으로 옮기지 않습니다.
- **이동 근거 4범위 분리**: `entrance`(출입문) · `approachRoute`(출입구까지 접근로, 공공자료 `route`) · `internalRoute`(출입구 이후 내부 이동 — 공공자료 항목이 없어 **항상 unknown**) · `verticalAccess`(엘리베이터). 출입구·접근로가 확인돼도 내부 이동은 “방문 전에 확인할 점”으로 남습니다.
- **층간 이동 판정**: 엘리베이터 기록이 있는 장소만 층간 이동을 따지고, 해변·공원·섬·궁 같은 야외·단층형은 기록이 없어도 조건으로 삼지 않습니다(`needsElevatorFor` 오작동 수정). 그래서 자료 확인이 기존 14곳 → 19곳으로 바로잡혔습니다.
- **배지 공개명**: `자료 확인` / `조건 확인` / `추가 확인 필요` / `이용 제한`. 배지 옆에 확인된 범위(예: `출입구·접근로`)를 함께 표시합니다. 유모차는 유모차 전용 통행 항목이 없어 전부 “추가 확인 필요”이며, 휠체어 기준 출입구 안내는 “출입구 참고 정보(휠체어 기준)”로 분리 표기합니다.
- **문의 문장**: 원문에 직접 적힌 사실만 인용하고 conditional에서 장애물을 추론하지 않습니다. 미확인 핵심 항목(내부 이동, 대여, 야외 구역, 폭 등)을 우선 반영하며, 빈칸 괄호 템플릿을 없애고 질문 1~2개로 제한합니다.
- **제한 우선 노출**: 제한 > 조건부 > 확인 근거 순으로 정렬하고 제한 문장은 생략(`…`)하지 않습니다.
- **동행 전환**: 장소를 유지합니다. 그 장소에 동행 자료가 없으면 “추가 확인 필요” 안내 + “○○ 안내가 있는 다른 여행지 N곳 보기” 버튼을 사용자가 누를 때만 장소를 옮깁니다. 상세·카테고리·근거·공유·ICS 링크에 `?with=` 를 유지합니다.
- **질문별 후보 상태**: `excluded`(지역명·브랜드·복합시설명)를 `unmatched` 와 분리합니다. 13개 질문 중 9개 질문에 제외 대상이 들어 있고, 애견 동반 숙소 질문은 원본 10 = 제외 1 + 대조 9, 공개 0입니다.
- **A등급 기준 변경(명시)**: 설계안의 90점 기준은 GenRank에 주소·좌표가 없어 도달 불가 → “이름 일치 + 후보 유일 + 시도/시군구 일치 + 차단 없음”으로 대체(`/method/`에 공개). A등급은 자동 매칭이며 사람 검수(V) 전입니다.
- **v7.3 해석 정정**: v7.3이 나와도 이전 스냅샷을 유지하고 방법론이 다르면 주간 비교를 중단합니다.
- **테스트 분리**: `tests/data.test.ts` 는 구조·정합성 불변식만 검사하고, 고정 v7.2 수치는 `tests/snapshot-v72.test.ts` 에 분리했습니다.

## 8. 안정성·보안
- 키는 볼트에서만 셸 환경변수로 주입, 스크립트는 키 누락 시 즉시 종료, URL·헤더 로그 없음.
- `data/raw/`·`data/review/`·`review/`·`preview/`·`.env`·`node_modules/`·`dist/` 는 `.gitignore` (검수 ZIP 에서도 제외). 로컬 검수 파일(`review/`·`data/review/`)은 삭제하지 않는다. 공개 저장소 포함·제외 목록은 `docs/rights.md` 에 정리.
- 공개 JSON은 최소 가공 결과(질문 문구·엔티티명·순위·근거 원문 발췌)만 포함, 응답 원문 대량 JSON은 비공개.
- 홈페이지 필드는 `http(s)://` URL 만 남기고, 그 외 설명·SNS·기관명이 섞인 문자열은 버립니다(낙산공원 → 링크 없음, 하이커 그라운드 → `http://hikr.visitkorea.or.kr/`, 안목해변 → `https://visitgangneung.net/`). 공개 30곳 중 **22곳 주소 있음 / 8곳 없음**. `homepageVerified`는 “열 수 있는 URL 형식이 추출됐다”는 뜻일 뿐이며 화면에는 “공공자료에 등록된 홈페이지”라고만 씁니다. 없으면 시설에 홈페이지가 없다고 단정하지 않고 지도 검색으로 안내합니다.
- 빌드 산출물·소스에 64자리 hex 인증키 문자열이 없는지 스캔 완료(0건).
- 2026-12-30 P0-7: 공개 push 전 후보 파일 전체 grep으로 API 키·Authorization 값 0건 확인, `data/raw/`·`data/review/`·`review/`·`preview/`·`__pycache__` 는 `.gitignore` 로 제외.
- 2026-12-31 v1.4: 오류 처리 상세(수집 단계 오류 코드 · 화면의 빈 결과/오류/저장 차단 안내)는 §0-3. 주간 자동 갱신 워크플로는 `secrets.GENRANK_API_KEY` 가 없으면 skip(exit 0), 키 값은 워크플로·스크립트에 없음(§0-4).

## 9. 라이선스·출처
- 시설 정보: 한국관광공사 무장애 여행 정보(15101897) · 반려동물 동반여행 서비스(15135102), 공공데이터포털 이용허락범위 제한 없음 (사진 미사용).
- AI 추천 데이터: GenRank.com (출처 표시, 지수 재제공 별도 허락).
- 자세한 내용: `docs/rights.md`.

## 10. 아직 하지 않은 것
- 자동 갱신 Actions(v1.4, `.github/workflows/refresh-genrank.yml`)는 새 측정 주를 **확인 · 기록(`data/refresh-status.json`) · 검토 이슈 생성**까지 자동입니다. 화면 데이터 반영은 테스트·검증·사람 검수 뒤에 수동으로 합니다 — 2026-12-27 주(methodology 7.3)는 `new_week_available` 로 감지됐고 아직 반영 전(검토 대상)입니다.
- 사람 검수(온라인 자료 대조) 나머지 20곳 · B/C 등급 검토 · 애견 숙소 9개 별칭 재검색 · v7.3 스냅샷.
- 갤럭시 Z 폴드5 실기기 확인, axe 자동 접근성 감사.
