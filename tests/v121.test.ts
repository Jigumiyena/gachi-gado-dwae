import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import placesJson from "../data/release/places.json";
import { EXACT_CHIPS, conditionChip, conditionChips } from "../src/lib/chips";
import type { Companion, Place } from "../src/lib/types";

const places = placesJson as unknown as Place[];
const bySlug = new Map(places.map((p) => [p.slug, p]));
const P = (slug: string) => bySlug.get(slug)!;
const src = (path: string) => readFileSync(path, "utf8");
const COMPANIONS: Companion[] = ["wheelchair", "stroller", "dog"];

/** GPT 89회차 P1-9 ~ P1-17 정밀 수정 회귀 테스트 (v1.2.1) */

describe("v1.2.1 P1-9 · P1-10. 칩 의미 보존 — 문장 단위 대응표 EXACT_CHIPS", () => {
  it("맹견 입마개 조건 4곳은 '맹견 입마개 필수'로 대상을 보존한다 (일반 '입마개' 축약 금지)", () => {
    const four = ["seoul-botanic-park", "naksan-park", "songdo-beach-busan", "iho-taeu-beach"];
    for (const slug of four) {
      const chips = conditionChips(P(slug).assessments.dog.conditions);
      expect(chips, slug).toContain("맹견 입마개 필수");
      expect(chips, slug).not.toContain("입마개");
      expect(P(slug).assessments.dog.conditions.join(" "), slug).toContain("맹견은 입마개를 착용해야 해요.");
    }
    expect(EXACT_CHIPS["맹견은 입마개를 착용해야 해요."]).toEqual(["맹견 입마개 필수"]);
    expect(EXACT_CHIPS["입마개를 착용해야 해요."]).toEqual(["입마개 필수"]);
  });

  it("안목해변은 일반 입마개와 맹견 입마개를 서로 다른 칩으로 분리한다", () => {
    const chips = conditionChips(P("anmok-beach").assessments.dog.conditions);
    expect(chips).toEqual([
      "일부 구역 동반", "전 견종 대상", "입마개 필수", "목줄 필수", "맹견 입마개 필수", "배변봉투 지참·처리",
    ]);
    expect(chips.filter((c) => c === "입마개 필수")).toHaveLength(1);
    expect(chips.filter((c) => c === "맹견 입마개 필수")).toHaveLength(1);
  });

  it("대천해수욕장 펫비치 문장은 지정 구역·등록·견주 구명조끼를 3칩으로 나눈다", () => {
    const a = P("daecheon-beach").assessments.dog;
    const chips = conditionChips(a.conditions);
    expect(chips).toContain("지정 펫비치에서만 입수");
    expect(chips).toContain("안내소 등록 필수");
    expect(chips).toContain("견주 구명조끼 필수");
    expect(chips).not.toContain("펫비치 해수욕");
    expect(chips).not.toContain("구명조끼");
    expect(a.conditions).toHaveLength(5);
    expect(a.conditions.join(" ")).toContain("반려견과의 해수욕은 지정된 펫비치 구역에서만 가능해요. 안내소 등록과 견주의 구명조끼 착용이 필요해요.");
  });

  it("서울식물원 반려견 칩은 5개로 대상을 잃지 않는다", () => {
    expect(conditionChips(P("seoul-botanic-park").assessments.dog.conditions)).toEqual([
      "일부 구역 동반", "전 견종 대상", "목줄 필수", "맹견 입마개 필수", "배변봉투 지참·처리",
    ]);
  });

  it("EXACT_CHIPS 는 모든 공개 조건 문장 40개를 덮고, 칩은 짧고 생략(…)이 없다", () => {
    let total = 0;
    for (const p of places) for (const c of COMPANIONS) for (const cond of p.assessments[c].conditions) {
      total++;
      expect(Object.hasOwn(EXACT_CHIPS, cond.trim()), `${p.slug}/${c}: ${cond}`).toBe(true);
    }
    expect(total).toBe(40);
    for (const chips of Object.values(EXACT_CHIPS)) {
      expect(chips.length).toBeGreaterThan(0);
      for (const chip of chips) {
        expect(chip.includes("…")).toBe(false);
        expect(chip.length).toBeLessThanOrEqual(24);
      }
    }
  });
});

describe("v1.2.1 P1-11. 부정·예외 반례 — 칩 뒤집힘 0 · 분류 정규식 보강", () => {
  it("부정 조건·예외 견종·알 수 없는 범위 문장은 긍정 칩으로 바꾸지 않고 원문을 그대로 둔다", () => {
    const negatives = [
      "경사로가 설치되지 않았어요.",
      "경사로 설치 안 됨",
      "경사로 설치 안 함",
      "경사로 폐쇄",
      "경사로 공사 중",
      "계단 이용 불가, 경사로 이용 불가",
      "펫비치 구역에서는 해수욕 불가",
      "맹견을 제외한 전 견종과 동반할 수 있어요.",
      "실내: 이동장 필수.",
    ];
    for (const text of negatives) {
      expect(conditionChips([text]), text).toEqual([text]);
      expect(conditionChip(text), text).toBe(text);
    }
    expect(conditionChips(negatives)).not.toContain("경사로 있음");
    expect(conditionChips(negatives)).not.toContain("전 견종 대상");
    expect(conditionChips(negatives)).not.toContain("지정 펫비치에서만 입수");
  });

  it("chips.ts 는 부분 문자열 정규식 규칙을 쓰지 않는다 (문장 단위 대응표만)", () => {
    const code = src("src/lib/chips.ts");
    expect(code).toContain("export const EXACT_CHIPS");
    expect(code).toContain("EXACT_CHIPS[text] ?? [text]");
    expect(code).not.toContain("CONDITION_CHIP_RULES");
    expect(code).not.toContain(".pattern.test(");
  });

  it("Python classify_stepfree: 설치 안 됨/안 함/폐쇄/공사 중/양쪽 경로 불가/순서 반대 혼합을 오판하지 않는다", () => {
    const cases: Record<string, string> = {
      "경사로 미설치": "conditional",
      "경사로가 설치되어 있지 않음": "conditional",
      "경사로 설치 안 됨": "conditional",
      "경사로 설치 안 함": "conditional",
      "경사로 폐쇄": "conditional",
      "경사로 공사 중": "conditional",
      "경사로 이용 불가": "conditional",
      "경사로가 없는 출입구": "conditional",
      "경사로 미설치로 휠체어 접근 불가": "no",
      "계단 이용 불가, 경사로 이용 불가": "no",
      "계단 이용 불가, 경사로로 접근 가능": "conditional",
      "경사로로 접근 가능, 계단 이용 불가": "conditional",
      "계단으로 휠체어 접근 불가": "no",
      "일부 구간 휠체어 접근 불가": "conditional",
      "계단 없이 휠체어 접근 가능": "yes",
      "경사로가 설치되어 있어요": "yes",
      "경사로를 이용하여 휠체어로 출입가능해요": "yes",
      "턱이 없음": "unknown",
    };
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'scripts/python')",
      "import build_data as bd",
      `cases = json.loads(${JSON.stringify(JSON.stringify(cases))})`,
      "out = {t: bd.classify_stepfree(t, 'route')['state'] for t in cases}",
      "bad = {k: (cases[k], out[k]) for k in cases if out[k] != cases[k]}",
      "assert not bad, bad",
      "print('OK')",
    ].join("\n");
    const out = execFileSync("python3", ["-c", py], { cwd: process.cwd(), encoding: "utf8" });
    expect(out.trim()).toBe("OK");
  });

  it("공개 30곳 90개 판정 분포는 v1.2 와 같다 (분류 수정 회귀 없음)", () => {
    const count = (c: Companion, b: string) => places.filter((p) => p.assessments[c].badge === b).length;
    expect(count("wheelchair", "confirmed")).toBe(19);
    expect(count("wheelchair", "partial")).toBe(10);
    expect(count("wheelchair", "unknown")).toBe(1);
    expect(count("stroller", "unknown")).toBe(30);
    expect(count("dog", "partial")).toBe(7);
    expect(count("dog", "unknown")).toBe(23);
  });
});

describe("v1.2.1 P1-12 · P1-13 · P1-16. 검색 30곳 전체 · 취소 복원 · 키보드·IME·포커스", () => {
  const idx = src("src/pages/index.astro");

  it("결과 상한(MAX_RESULTS)을 제거하고 검색 결과 전부를 렌더한다", () => {
    expect(idx).not.toContain("MAX_RESULTS");
    expect(idx).not.toContain("slice(0, MAX_RESULTS)");
    expect(idx).toContain("searchResults = pool;");
    expect(idx).not.toContain("곳 더 있어요");
  });

  it("검색을 취소하면 현재 선택 장소명으로 입력값을 복원한다 (Esc · 바깥 클릭 · Tab)", () => {
    expect(idx).toContain("function cancelPlaceSearch");
    expect(idx).toContain("searchEl.value = currentName();");
    expect(idx).toContain("cancelPlaceSearch();\n        searchEl?.select();");
    expect(idx).toContain("cancelPlaceSearch(false);");
    expect(idx).toContain('else if (ev.key === "Tab")');
    expect(idx).toContain("if (resultsEl && !resultsEl.hidden) { cancelPlaceSearch(); return; }");
  });

  it("검색 목록이 열리면 고정 복사 바를 숨기고, 검색 중에는 복사하지 않는다", () => {
    const css = src("src/styles/global.css");
    expect(idx).toContain("function setQuickCopyHidden");
    expect(idx).toContain("setQuickCopyHidden(true);");
    expect(idx).toContain("setQuickCopyHidden(false);");
    expect(css).toContain("html.js .quick-copy[hidden] { display: none !important; }");
  });

  it("첫 ↑ 는 마지막 항목으로, 한글 IME 조합 중에는 Enter·화살표를 무시한다", () => {
    expect(idx).toContain('if (ev.isComposing) return;');
    expect(idx).toContain('if (activeIdx === -1) activeIdx = ev.key === "ArrowUp" ? count - 1 : 0;');
    expect(idx).toContain('(activeIdx - 1 + count) % count');
  });

  it("결과 수를 aria-live 로 안내하고, 선택 후 장소 제목으로 포커스를 옮긴다", () => {
    expect(idx).toContain('placeLiveEl.textContent = showAll ? `공개 여행지 ${pool.length}곳` : pool.length ? `검색 결과 ${pool.length}곳` : "검색 결과가 없어요";');
    expect(idx).toContain('heading?.focus({ preventScroll: true });');
    expect(src("src/components/PlaceTicket.astro")).toContain('<h2 class="ticket__place" id={titleId} data-field="name" tabindex="-1">');
  });
});

describe("v1.2.1 P1-14. 고정 복사 바 2단계 · 토글 명칭 · 복사 상태 1개 · 홈페이지 설명 분리 · 사례 링크", () => {
  const ticket = src("src/components/PlaceTicket.astro");
  const idx = src("src/pages/index.astro");
  const css = src("src/styles/global.css");

  it("조건 토글 명칭은 '이용 조건 N개 자세히 보기' — '원문 전문 N개' 표현을 쓰지 않는다", () => {
    expect(ticket).toContain("이용 조건 {conditionsShown.length}개 자세히 보기");
    expect(ticket).not.toContain("자세히 보기 · 원문 전문");
    expect(idx).toContain("if (condSummary) condSummary.textContent = `이용 조건 ${cond.length}개 자세히 보기`;");
    expect(idx).not.toContain("원문 전문 ${cond.length}개");
  });

  it("고정 바는 문의가 안 보이면 '출발 전 한마디 보기' → 스크롤 → '출발 전 한마디 복사'", () => {
    expect(ticket).toContain("data-quick-copy-label");
    expect(ticket).toContain("출발 전 한마디 보기");
    expect(idx).toContain("let inquiryRevealed = false;");
    expect(idx).toContain("function inquiryIsReadable()");
    expect(idx).toContain("function updateQuickCopyLabel()");
    expect(idx).toContain('label.textContent = copyMode ? "출발 전 한마디 복사" : "출발 전 한마디 보기";');
    expect(idx).toContain('inquiryEl.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });');
    expect(idx).toContain("inquiryRevealed = false;");
  });

  it("복사 성공 안내 role=status 는 티켓 안 1개 — 고정 바 상태는 화면 표시용", () => {
    const liveCopyStatuses = ticket.match(/<[^>]*role="status"[^>]*data-copy-status/g) || [];
    expect(liveCopyStatuses).toHaveLength(1); // 복사 상태 role=status 1개 (나머지 하나는 ICS 상태)
    const quick = ticket.slice(ticket.indexOf("data-quick-copy"));
    expect(quick).not.toContain('role="status"');
    expect(idx).toContain('document.querySelectorAll<HTMLElement>("[data-copy-status]").forEach((el) => { el.textContent = ""; });');
  });

  it("홈페이지 설명은 링크 아래 별도 줄로 분리하고, 스크롤 여백·safe-area·바 높이 변수를 둔다", () => {
    expect(ticket).toContain('class="small official-link__note"');
    expect(css).toContain(".official-link { display: flex; flex-direction: column;");
    expect(css).toContain(".official-link__note { display: block;");
    expect(css).toContain("scroll-padding-bottom: calc(var(--quick-copy-h, 104px) + env(safe-area-inset-bottom, 0px) + 8px);");
    expect(css).toContain("scroll-margin-bottom: calc(var(--quick-copy-h, 104px) + env(safe-area-inset-bottom, 0px) + 16px);");
    expect(idx).toContain('document.documentElement.style.setProperty("--quick-copy-h"');
    expect(idx).toContain("ResizeObserver");
  });

  it("홈 첫 화면에 발견 ⑤ 소형 사례 링크를 둔다", () => {
    expect(idx).toContain('class="case-link"');
    expect(idx).toContain("비 오는 날, 반려견과 {caseName}에 갈 수 있을까요? →");
    expect(idx).toContain('href={withBase("/findings/#ai-context-gap")}');
    expect(idx).toContain('const caseName = aiGap.case?.badgeLabel?.replace(/\\s*사례$/, "") ?? "";');
  });
});

describe("v1.2.1 P1-2 잔여. 휠체어 공통 문의 4곳 — 제한 구간 전제 제거", () => {
  const four = ["mona-yongpyong", "daecheon-beach", "jungmun-saekdal-beach", "camellia-hill"];
  const newSentence = "휠체어로 이동하기 어려운 구간이 있을까요? 있다면 이용할 수 있는 다른 경로도 알려주세요.";

  it("4곳 문의에 새 문장이 들어가고, 공개 90건 어디에도 옛 문장이 없다", () => {
    for (const slug of four) expect(P(slug).assessments.wheelchair.inquiry, slug).toContain(newSentence);
    for (const p of places) for (const c of COMPANIONS) {
      expect(p.assessments[c].inquiry, `${p.slug}/${c}`).not.toContain("이동이 제한되는 구간");
    }
    expect(P("mona-yongpyong").assessments.wheelchair.inquiry).toBe(
      `안녕하세요. 휠체어를 이용하는 가족과 숙박하려고 합니다. ${newSentence}`,
    );
  });

  it("TypeScript·Python 생성 로직 모두 같은 문장을 쓴다", () => {
    expect(src("src/lib/inquiry.ts")).toContain(newSentence);
    expect(src("scripts/python/build_data.py")).toContain(newSentence);
    expect(src("src/lib/inquiry.ts")).not.toContain("이동이 제한되는 구간과 이용 가능한 우회 경로");
    expect(src("scripts/python/build_data.py")).not.toContain("이동이 제한되는 구간과 이용 가능한 우회 경로");
  });
});

describe("v1.2.1 P1-17. 권리 문서 · 공개 저장소 제외 목록", () => {
  it("docs/rights.md: overview[:400] 실제 저장 범위와 공개 제외 목록을 적는다", () => {
    const rights = src("docs/rights.md");
    expect(rights).toContain("overview[:400]");
    expect(rights).toContain("최대 400자");
    expect(rights).toContain("10,208자");
    expect(rights).toContain("400자 미만인 16곳");
    expect(rights).toContain("한국관광공사 소개(발췌)");
    expect(rights).toContain("data/raw/");
    expect(rights).toContain("data/review/");
    expect(rights).toContain("review/");
    expect(rights).toContain("preview/");
    expect(rights).toContain("이용허락범위 제한 없음");
  });

  it(".gitignore: 검수·원본 자료를 공개 저장소에서 제외한다 (로컬 파일은 유지)", () => {
    const gi = src(".gitignore").split(/\r?\n/).map((l) => l.trim());
    for (const rule of ["data/raw/", "data/review/", "review/", "preview/", ".env", "node_modules/", "dist/"]) {
      expect(gi, rule).toContain(rule);
    }
    // 로컬 검수 파일은 삭제하지 않는다 — 로컬 작업 폴더에 원본이 있을 때만 확인한다.
    // (공개 저장소를 CI에서 받아 빌드할 때는 이 파일들이 의도적으로 없는 것이 정상)
    if (existsSync("data/raw") && existsSync("review")) {
      expect(existsSync("review/genrank_together_v12_changes_2026-12-26.md")).toBe(true);
      expect(existsSync("review/genrank_together_v11_changes_2026-12-26.md")).toBe(true);
      expect(existsSync("data/review/queue.json")).toBe(true);
      expect(existsSync("data/review/approved.json")).toBe(true);
      expect(existsSync("data/review/rejected.json")).toBe(true);
    }
    // git 저장소가 있으면(GitHub Actions 포함) 공개 저장소에 실제로 올라가지 않았는지 확인한다.
    try {
      const tracked = execFileSync("git", ["ls-files"], { cwd: process.cwd(), encoding: "utf8" }).split(/\r?\n/);
      for (const p of ["data/raw/", "data/review/", "review/", "preview/"]) {
        expect(tracked.some((line) => line.startsWith(p)), p).toBe(false);
      }
    } catch {
      // git 이 없는 압축본에서는 건너뛴다.
    }
  });

  it("배포 안내 문서(README · release-checklist)에도 공개 제외 목록이 있다", () => {
    for (const f of ["README.md", "docs/release-checklist.md"]) {
      const t = src(f);
      expect(t, f).toContain("data/review/");
      expect(t, f).toContain("preview/");
    }
  });
});
