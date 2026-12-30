# 제출 전 체크리스트 — v1.2.2 기준 (2026-12-30)

> 2026-12-30 P0-7: 대표 10곳 온라인 자료 대조 · 인라인 JSON 이스케이프 · GitHub 공개 저장소 + GitHub Pages 배포를 마쳤습니다. **GenRank 최종 제출과 영상 제작은 하지 않았습니다.**

## P0-7 (2026-12-30) 반영 상태
| 항목 | 상태 | 근거 |
| --- | --- | --- |
| 대표 10곳 온라인 자료 대조 | ✅ 완료 — 3곳 일치 · 7곳 차이·보완 | `downloads/genrank_p07_10places_audit_2026-12-30.md` · `data/release/places.json` 의 `onlineAudit` · 장소 페이지 `#online-audit` |
| 인라인 JSON `<` 이스케이프 (P2) | ✅ 3곳 적용 | `src/lib/safeJson.ts` (`jsonForScript`) — 홈 `places-data` · 장소 `place-data` · `application/ld+json` |
| 공개 저장소 | ✅ `Jigumiyena/gachi-gado-dwae` (public) | `data/raw/`·`data/review/`·`review/`·`preview/`·`__pycache__` 제외, 시크릿 0건 grep 후 push |
| GitHub Pages 배포 | ✅ `https://jigumiyena.github.io/gachi-gado-dwae/` | `.github/workflows/deploy.yml` (test → build `BASE_PATH=/gachi-gado-dwae` → validate → deploy) |
| 단위 테스트 | ✅ 173 passed (11 files) | `tests/p07.test.ts` 6개 추가 |

## A. 개발 트랙 예선 필수
| 항목 | 상태 | 근거 |
| --- | --- | --- |
| 공개 서비스 주소 정상 작동 | ✅ `https://jigumiyena.github.io/gachi-gado-dwae/` | GitHub Pages (`.github/workflows/deploy.yml`) |
| 제출할 GitHub 커밋 주소 | ✅ `https://github.com/Jigumiyena/gachi-gado-dwae` | `main` 브랜치 |
| 개발 시연 영상 공개 재생 | ⏳ 미제작 | |
| 실제 GenRank.com API 사용 | ✅ | `docs/api-usage.md` · `data/release/snapshot.json` (run 28667522…, 2026-12-20, v7.2) |
| 화면 내 출처: GenRank.com | ✅ | 결과 옆 SourceBlock (측정 주 · 질문/브랜드/카테고리 링크) |
| 작품명과 설명 | ✅ 초안 | `README.md` · `/about/` |

## B. 개발 트랙 고득점
| 항목 | 상태 | 근거 |
| --- | --- | --- |
| 첫 화면에서 동행 선택 | ✅ | 휠체어·유모차·반려견 버튼 (`/`) |
| 첫 화면에 실제 결과 1개 | ✅ | 롯데리조트 속초 (A등급, 실데이터) |
| 동행을 바꾸면 결과·문의 문장 변화 | ✅ | 스크린샷·Playwright 검사 (`docs/screenshot-report.json`) |
| 미확인 사항을 문의 문장으로 변환 | ✅ | 원문 근거 기반 템플릿 `src/lib/inquiry.ts` (원문에 없는 장애물 추론 0건, 빈칸 괄호 없음) |
| 지도·복사·공유 작동 | ✅ | Playwright에서 복사·ICS 다운로드 확인, 지도·공유 링크 |
| 실제 자동 계산 발견 문장 3종 이상 | ✅ 5종 (③ 유모차 ‘접근로’ 항목 공백 18/18 · ⑤ 서울식물원 AI 문맥 사례) | `/findings/` · `data/release/findings.json` |
| 본문에 직접 연결되는 GenRank 원문 | ✅ | SourceBlock, 질문·브랜드·카테고리 원문 URL |
| 데이터 옆 측정 주 | ✅ | 2026-12-20 · v7.2 |
| 장소별·질문별·카테고리별 고유 주소 | ✅ | 30 + 13 + 6 (+ 동행 3) 페이지 |
| 페이지별 OG 이미지 | ✅ 60장 | `public/og/*.png` → `dist/og/` |
| 모바일 7개 폭 실측 | ✅ | `docs/mobile-audit.md` (넘침 0px, 주 버튼 모바일 고정 바·데스크톱 인라인 모두 첫 화면 완전 노출) |
| 390×844 첫 화면 가독성 | ✅ | 제한·칩·원문 토글·복사 버튼 실측 (`docs/screenshot-report.json` → `readability390x844`) |
| 원하는 여행지 직접 선택 | ✅ | 홈 `어디로 가세요?` 검색(오프라인, 서버 호출 0) — Playwright 키보드·클릭 선택 확인 |
| 키보드·큰 글씨·대비 검증 | ✅ (폴드5 실기기·axe 미확인) | `docs/mobile-audit.md` · `/accessibility/` |
| 오류 상태·이전 스냅샷 보존 | 🟡 부분 | 404 페이지·빈 질문 상태 있음, 자동 갱신·stale 처리 규칙은 `status.astro`에 문서화만 |
| GitHub Pages 하위 경로 | ✅ | `BASE_PATH=/<repo>` 빌드·검증 통과 (`validate` 오류 0) |
| 재현성 | ✅ | `package-lock.json` 포함 · 절대 경로 제거 · `npm ci → build → validate` 재현 |
| README 실행법·API 경로 | ✅ | `README.md` · `docs/api-usage.md` |
| 실제 테스트 결과 기재 | ✅ | 143 tests passed (9 files) — `v12.test.ts` 24개(가독성 칩·상세 토글·P1-2~P1-8 회귀) 포함 |
| 제출 커밋과 배포 일치 | ✅ `main` push = Pages 배포 트리거 | `.github/workflows/deploy.yml` |

## C. 영상 트랙
| 항목 | 상태 |
| --- | --- |
| 직접 촬영·편집·원본 공유 | ⏳ 미착수 (설계서 5장 기준) |

## D. 규정·보안
| 항목 | 상태 | 근거 |
| --- | --- | --- |
| 추가 비용 0원 | ✅ | 무료 의존성·무료 API만 사용 |
| 인증정보 공개 0건 | ✅ | `.gitignore`의 `data/raw/`·`data/review/`·`review/`·`preview/`·`.env` 제외, dist grep 확인 |
| 지수 전체 재배포 0건 | ✅ | 최소 가공 결과만 공개 |
| 출처 불명 이미지·음악 0건 | ✅ | OG는 글자·벡터만 |
| 허위 체험담 0건 | ✅ | |
| 스타·조회 반응 조작 0건 | ✅ | |
| 마술·멘탈리즘·예언 콘셉트 없음 | ✅ | |

## v1.2.1 반영 상태 (GPT 89회차 P1-9~P1-17)
- **P1-9·P1-10·P1-11 칩**: `src/lib/chips.ts` 을 문장 단위 대응표 `EXACT_CHIPS` 로 교체 — `맹견 입마개 필수`(서울식물원·낙산공원·부산 송도·이호테우), 안목해변 `입마개 필수`·`맹견 입마개 필수` 분리, 대천 `지정 펫비치에서만 입수`·`안내소 등록 필수`·`견주 구명조끼 필수` 3칩. 부정·예외 문장은 원문 그대로(긍정 뒤집힘 0). `classify_stepfree` 구간별 판정 보강(설치 안 됨·안 함·폐쇄·공사 중·양쪽 경로 불가·순서 반대 혼합) → 공개 30곳 판정 변화 0.
- **P1-12·P1-13·P1-16 검색**: 30곳 전체 렌더(서울 9곳 전부) · 취소(Esc·바깥 클릭·Tab) 시 현재 장소명 복원 + 검색 중 고정 바 숨김 · 첫 ↑ 마지막 항목 · IME `isComposing` 방어 · 결과 수 `aria-live` · 선택 후 장소 제목 포커스.
- **P1-14 고정 바·명칭**: `출발 전 한마디 보기` → 스크롤 → `출발 전 한마디 복사` 2단계 · `이용 조건 N개 자세히 보기` · 복사 `role="status"` 1개(장소·동행 변경 시 초기화) · 홈페이지 설명 두 줄 · `scroll-padding-bottom`/safe-area/`ResizeObserver` · 홈 첫 화면 사례 링크.
- **P1-2 잔여**: 휠체어 공통 문의 4곳(모나용평·대천·중문색달·캘멜리아힐) 제한 전제 제거.
- **P1-17 권리·공개 범위**: `docs/rights.md` 실제 저장 범위(`overview[:400]` 30곳 10,208자·400자 미만 16곳)와 공개 저장소 포함·제외 목록(`data/raw/`·`data/review/`·`review/`·`preview/`)을 `.gitignore`·`docs/rights.md`·README에 명시(로컬 검수 파일 유지).
- 상세: `review/genrank_together_v121_changes_2026-12-26.md`
- 범위 밖(이번 패치 미포함): P1-15 발견 ⑤ 하드코딩 제거, P1-1·P1-7 사람 검수·빈 결과 행동, 폴드5·axe 실검증, GitHub Actions.

## v1.2 반영 상태 (민우 가독성 피드백 + GPT 88회차 P1 핵심 묶음)
- 가독성 개편: 모바일 첫 화면 정리(조건 칩 + 원문 전문 토글, 하단 고정 `출발 전 한마디 복사` 바, 티켓 순서 재배치), 발견 ⑤ 사례형 카드(배지 + 불릿 3줄, `1/1` 은 근거 표).
- P1-2 문의 정밀도(국립현대미술관 유모차·숙소 8곳·대천 묶음 문장) · P1-3 missing 전체·confirmed 더 보기·목록 29곳 기준 칩·유모차 문구·공통 빈 상태·홈 첫 문구 · P1-4 여행지 검색/선택·질문/카테고리 `?with=` · P1-5 `#evidence-pet`·복사 실패 대체 동선 · P1-6 ICS UID 90개 고유·복합 전환 · P1-8 분류 경계 정규식·‘사람 검수(온라인 자료 대조)’ 분리.
- 상세: `review/genrank_together_v12_changes_2026-12-26.md`

## v1.1.1 반영 상태 (GPT 87회차)
- P0-A(홈페이지 링크 전환 90조합 불일치 0) · P0-B(conditions 생략 제거) · P0-C(숨은 허위 전제 제거) · P0-D(26/29 분모·국립공원 대조 0·발견 ③ 정의) · 발견 ⑤(서울식물원) 로컬 수정 완료 → 상세 `review/genrank_together_v111_changes_2026-12-26.md`
- 문서 수치 정정: 공공자료 등록 홈페이지 있음 22 / 없음 8.
- P0-7(공개 배포·GitHub 커밋·시연 영상)은 여전히 범위 밖 — 민우 공개 승인 후 진행.

## v1.1 반영 상태 (GPT 86회차)
- P0-1 ~ P0-6 로컬 수정 완료 → 상세 내역 `review/genrank_together_v11_changes_2026-12-26.md`

## 남은 TODO (다음 단계)
1. **ChatGPT 90회차 공개 환경 종합 검수 1통** — 실제 HTTPS 주소·공개 GitHub 커밋·시연 영상·대표 10곳 검수 증거가 모였을 때.
2. 공개 30곳 사람 검수(온라인 자료 대조) 나머지 20곳 → 30곳, B/C등급 5곳 검토, 애견 숙소 9개 별칭 재검색 (P1-1·P1-7).
3. v7.3(12-27) 새 측정 주 대응: 일요일 최소 호출로 상태 확인 → 완료 시 별도 스냅샷.
4. 빈 결과 페이지 행동 수단 보강(P1-7), GitHub 검사 워크플로.
5. 배포 후 실기기(갤럭시 Z 폴드5 외부·내부) 확인, axe 접근성 실측.
6. 개발 시연 영상·영상 트랙 제작, GenRank 최종 제출(민우 확인 후).
