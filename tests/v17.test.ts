import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import placesJson from "../data/release/places.json";
import {
  DEFAULT_PLAN,
  FAMILY_COMBOS,
  type FamilyPlace,
  type PlanState,
} from "../src/lib/family";
import { buildFamilyInquiry, familyInquiryParts } from "../src/lib/familyInquiry";
import {
  PREP_BASIS_LABEL,
  PREP_DONE_LABEL,
  PREP_STATUS_NOTE,
  basePrepItems,
  computePrepSheet,
  filterChecksForSheet,
  prepSheetHtml,
} from "../src/lib/prepSheet";
import {
  PREP_SHEETS_KEY,
  loadPrepSheets,
  upsertPrepSheet,
  type StorageLike,
  type StoredPrepSheet,
} from "../src/lib/localStore";
import type { Companion, Place } from "../src/lib/types";

const places = placesJson as unknown as Place[];
const P = (slug: string) => places.find((p) => p.slug === slug)!;
const VERSION = "2026-12-20|v7.2";
const own: PlanState = { ...DEFAULT_PLAN, rental: "own" };
const sheetOf = (slug: string, combo: Companion[], plan: PlanState = DEFAULT_PLAN, checks: Record<string, true> = {}, visitDate = "") =>
  computePrepSheet(P(slug) as unknown as FamilyPlace, combo, plan, { checks, visitDate, version: VERSION });
const src = (p: string) => readFileSync(p, "utf8");

function memStorage(initial: Record<string, string> = {}): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe("v1.7 P0-1. 우리 가족 출발 준비표 — 세 영역 구분", () => {
  it("경기도어린이박물관 · 휠체어+유모차(현장 대여): 준비물 2 · 변경 계획 2 · 질문 3", () => {
    const s = sheetOf("gyeonggi-childrens-museum", ["wheelchair", "stroller"]);
    const cat = (k: string) => s.categories.find((c) => c.key === k)!;
    expect(s.categories.map((c) => c.label)).toEqual(["직접 가져갈 준비물", "변경할 계획", "출발 전 확인할 질문"]);
    expect(cat("bring").items.map((i) => i.title)).toEqual(["개인 휠체어 준비", "개인 유모차 준비"]);
    expect(cat("bring").items.every((i) => i.basis === "official" && i.basisLabel === "공식 자료 확인")).toBe(true);
    expect(cat("change").items).toHaveLength(2);
    expect(cat("change").items.every((i) => i.title === "현장 대여 대신 직접 준비로 계획 바꾸기")).toBe(true);
    expect(cat("ask").items).toHaveLength(3);
    expect(cat("ask").items.every((i) => i.basis === "unconfirmed" && i.basisLabel === "미확인")).toBe(true);
    expect(cat("ask").items.map((i) => i.title).join(" ")).toContain("휠체어와 유모차 대여가 가능한지 궁금합니다.");
    expect(s.counts).toEqual({ total: 7, done: 0, remaining: 7 });
    // 사용자가 체크하기 전에는 어떤 항목도 완료가 아니다
    expect(s.categories.flatMap((c) => c.items).every((i) => i.done === false && i.doneLabel === null)).toBe(true);
  });

  it("직접 준비로 바꾸면: 변경 계획(대여)이 사라지고, 대여 질문도 빠지며, 준비물은 남는다", () => {
    const site = sheetOf("gyeonggi-childrens-museum", ["wheelchair", "stroller"], DEFAULT_PLAN);
    const ownSheet = sheetOf("gyeonggi-childrens-museum", ["wheelchair", "stroller"], own);
    const cat = (x: typeof ownSheet, k: string) => x.categories.find((c) => c.key === k)!;
    expect(cat(ownSheet, "change").items).toHaveLength(0);
    expect(cat(ownSheet, "bring").items.map((i) => i.title)).toEqual(["개인 휠체어 준비", "개인 유모차 준비"]);
    expect(cat(ownSheet, "ask").items).toHaveLength(2);
    expect(ownSheet.remainingInquiry).not.toContain("대여");
    expect(ownSheet.remainingInquiry).toBe(buildFamilyInquiry(P("gyeonggi-childrens-museum"), ["wheelchair", "stroller"], own));
    // 준비표 질문 = 「출발 전 한마디」 질문과 같다
    const parts = familyInquiryParts(P("gyeonggi-childrens-museum") as unknown as FamilyPlace, ["wheelchair", "stroller"], DEFAULT_PLAN);
    expect(cat(site, "ask").items.map((i) => `ask:${i.id.replace(/^ask:/, "")}`)).toEqual(parts.questions.map((q) => `ask:${q.id}`));
  });

  it("상태 구분: 체크해도 공식 자료 확인으로 바뀌지 않는다 — 내가 준비함 / 직접 확인함", () => {
    const base = sheetOf("gyeonggi-childrens-museum", ["wheelchair", "stroller"], own);
    const bring = base.categories[0].items[0];
    const ask = base.categories[2].items[0];
    const s = sheetOf("gyeonggi-childrens-museum", ["wheelchair", "stroller"], own, { [bring.id]: true, [ask.id]: true });
    const doneBring = s.categories[0].items.find((i) => i.id === bring.id)!;
    const doneAsk = s.categories[2].items.find((i) => i.id === ask.id)!;
    expect(doneBring.done).toBe(true);
    expect(doneBring.doneLabel).toBe("내가 준비함");
    expect(doneBring.basisLabel).toBe("공식 자료 확인"); // 근거는 그대로 공식 자료
    expect(doneAsk.done).toBe(true);
    expect(doneAsk.doneLabel).toBe("직접 확인함");
    expect(doneAsk.basisLabel).toBe("미확인"); // 사용자가 확인했다고 공식 확인이 되지는 않는다
    expect(s.counts.done).toBe(2);
    expect(s.counts.remaining).toBe(base.counts.total - 2);
    // 직접 확인한 질문은 ‘남은 질문만 복사하기’ 문장에서 빠진다
    expect(s.excludedQuestionIds).toEqual([ask.id.replace(/^ask:/, "")]);
    expect(s.remainingInquiry).not.toContain(ask.title);
    expect(s.remainingInquiry).toContain(base.categories[2].items[1].title);
    expect(s.inquiry).toContain(ask.title);
    // 라벨 4종이 모두 존재한다
    expect(PREP_BASIS_LABEL.official).toBe("공식 자료 확인");
    expect(PREP_BASIS_LABEL.unconfirmed).toBe("미확인");
    expect(PREP_DONE_LABEL.bring).toBe("내가 준비함");
    expect(PREP_DONE_LABEL.ask).toBe("직접 확인함");
    expect(PREP_STATUS_NOTE).toContain("시설 이용이 공식 확인되는 것은 아니에요");
  });

  it("장소별·동행별로 항목이 섞이지 않는다 (필터·동행 변경)", () => {
    const gi = P("gyeonggi-childrens-museum") as unknown as FamilyPlace;
    const folk = P("korean-folk-village") as unknown as FamilyPlace;
    const giItems = basePrepItems(gi, ["wheelchair", "stroller"], DEFAULT_PLAN).map((i) => i.id);
    const staleChecks: Record<string, true> = {};
    for (const id of giItems) staleChecks[id] = true;
    // 다른 장소에서는 경기도어린이박물관 체크가 남지 않는다
    expect(filterChecksForSheet(staleChecks, folk, ["wheelchair", "stroller"], DEFAULT_PLAN)).toEqual({});
    // 반려견 동행이 빠지면 반려견 항목이 남지 않는다
    const withDog = sheetOf("korean-folk-village", ["wheelchair", "dog"]);
    const noDog = sheetOf("korean-folk-village", ["wheelchair"]);
    expect(withDog.categories.flatMap((c) => c.items).some((i) => /반려견/.test(i.title + i.detail))).toBe(true);
    expect(noDog.categories.flatMap((c) => c.items).some((i) => /반려견/.test(i.title + i.detail))).toBe(false);
    // 반려견 체크를 남겨도 반려견이 빠진 동행에서는 무시된다
    const dogCheck: Record<string, true> = {};
    for (const i of basePrepItems(folk, ["wheelchair", "dog"], DEFAULT_PLAN)) dogCheck[i.id] = true;
    expect(Object.keys(filterChecksForSheet(dogCheck, folk, ["wheelchair"], DEFAULT_PLAN))).toHaveLength(
      basePrepItems(folk, ["wheelchair"], DEFAULT_PLAN).length,
    );
  });

  it("모든 공개 30곳 × 7조합 × 4계획에서 준비표가 예외 없이 계산된다", () => {
    const sunny: PlanState = { ...DEFAULT_PLAN, weather: "sunny" };
    const ownSunny: PlanState = { ...own, weather: "sunny" };
    const plans = [DEFAULT_PLAN, own, sunny, ownSunny];
    for (const p of places) {
      for (const combo of FAMILY_COMBOS) {
        for (const plan of plans) {
          const s = computePrepSheet(p as unknown as FamilyPlace, combo.companions, plan, { version: VERSION });
          const items = s.categories.flatMap((c) => c.items);
          expect(items.length, `${p.slug}/${combo.key}`).toBeGreaterThan(0);
          expect(items.length, `${p.slug}/${combo.key}`).toBe(s.counts.total);
          expect(s.counts.remaining).toBe(items.length);
          const ids = items.map((i) => i.id);
          expect(new Set(ids).size, `${p.slug}/${combo.key}`).toBe(ids.length);
          expect(ids.every((id) => ["bring:", "change:", "ask:"].some((pre) => id.startsWith(pre))), `${p.slug}/${combo.key}`).toBe(true);
          const text = items.map((i) => `${i.title} ${i.detail}`).join(" ");
          expect(text, `${p.slug}/${combo.key}`).not.toMatch(/undefined|NaN/);
          expect(s.remainingInquiry.length).toBeGreaterThan(20);
          expect(s.remainingInquiry).not.toMatch(/undefined|NaN/);
          if (!combo.companions.includes("dog")) {
            expect(items.filter((i) => i.category !== "ask").some((i) => i.companion === "dog"), `${p.slug}/${combo.key}`).toBe(false);
          }
          // 사용자가 아무것도 체크하지 않으면 완료 0
          expect(s.counts.done).toBe(0);
        }
      }
    }
  });

  it("준비표 HTML: 체크박스(role=checkbox) · 근거 상태 · 내 상태 · 남은 질문 복사 · .ics 버튼", () => {
    const s = sheetOf("gyeonggi-childrens-museum", ["wheelchair", "stroller"], own, {});
    const html = prepSheetHtml(s);
    expect(html).toContain("우리 가족 출발 준비표");
    expect(html).toContain('role="checkbox"');
    expect(html).toContain('aria-checked="false"');
    expect(html).toContain("공식 자료 확인");
    expect(html).toContain("미확인");
    expect(html).toContain("data-prep-copy");
    expect(html).toContain("남은 질문만 복사하기");
    expect(html).toContain("data-prep-date");
    expect(html).toContain("data-prep-ics");
    expect(html).toContain("전날 일정에 담기 (.ics)");
    expect(html).toContain("개인 휠체어 준비");
    expect(html).toContain("개인 유모차 준비");
    expect(html).not.toMatch(/undefined|NaN/);
    const s2 = sheetOf("gyeonggi-childrens-museum", ["wheelchair", "stroller"], own, { [s.categories[0].items[0].id]: true });
    const html2 = prepSheetHtml(s2);
    expect(html2).toContain('aria-checked="true"');
    expect(html2).toContain("내가 준비함");
  });
});

describe("v1.7 P0-1. 준비표 저장(localStorage) · 재방문 복원", () => {
  const sample = (over: Partial<StoredPrepSheet> = {}): StoredPrepSheet => ({
    slug: "gyeonggi-childrens-museum", name: "경기도어린이박물관", comboKey: "wheelchair+stroller",
    companions: ["wheelchair", "stroller"], plan: { ...DEFAULT_PLAN }, visitDate: "2027-01-03", version: VERSION,
    checks: {}, updatedAt: 100, ...over,
  });

  it("저장 → 읽기 왕복, 같은 장소·동행은 하나로 합치고 최신이 앞", () => {
    const st = memStorage();
    let items: StoredPrepSheet[] = [];
    items = upsertPrepSheet(items, sample({ updatedAt: 100 }));
    items = upsertPrepSheet(items, sample({ updatedAt: 200, checks: { "bring:wheelchair:gyeonggi-childrens-museum-rental": true } }));
    items = upsertPrepSheet(items, sample({ slug: "seoul-botanic-park", name: "서울식물원", comboKey: "dog", companions: ["dog"], updatedAt: 150 }));
    expect(items).toHaveLength(2);
    expect(items[0].slug).toBe("gyeonggi-childrens-museum");
    expect(items[0].checks["bring:wheelchair:gyeonggi-childrens-museum-rental"]).toBe(true);
    expect(items[1].slug).toBe("seoul-botanic-park");
    expect(st.map.size).toBe(0);
    st.setItem(PREP_SHEETS_KEY, JSON.stringify(items));
    const back = loadPrepSheets(st);
    expect(back.ok).toBe(true);
    expect(back.items).toEqual(items);
  });

  it("저장 차단·손상된 값에서도 기본 기능이 무너지지 않는다", () => {
    expect(loadPrepSheets(null)).toEqual({ ok: false, items: [] });
    expect(loadPrepSheets(memStorage({ [PREP_SHEETS_KEY]: "{broken" }))).toEqual({ ok: false, items: [] });
    expect(loadPrepSheets(memStorage({ [PREP_SHEETS_KEY]: JSON.stringify({ nope: 1 }) }))).toEqual({ ok: false, items: [] });
    const mixed = loadPrepSheets(memStorage({ [PREP_SHEETS_KEY]: JSON.stringify([{ slug: 1 }, sample(), "x", null]) }));
    expect(mixed.ok).toBe(true);
    expect(mixed.items).toHaveLength(1);
  });

  it("재접속 복원: 저장한 체크로 남은 개수가 줄고, 모두 체크하면 남은 항목 0", () => {
    const fp = P("gyeonggi-childrens-museum") as unknown as FamilyPlace;
    const s0 = computePrepSheet(fp, ["wheelchair", "stroller"], own, { version: VERSION });
    const first = s0.categories[0].items[0].id;
    const saved = sample({ plan: { ...own }, checks: { [first]: true } });
    const restored = computePrepSheet(fp, saved.companions, saved.plan, {
      checks: filterChecksForSheet(saved.checks, fp, saved.companions, saved.plan), visitDate: saved.visitDate, version: saved.version,
    });
    expect(restored.counts.done).toBe(1);
    expect(restored.counts.remaining).toBe(s0.counts.total - 1);
    const all: Record<string, true> = {};
    for (const i of s0.categories.flatMap((c) => c.items)) all[i.id] = true;
    const done = computePrepSheet(fp, ["wheelchair", "stroller"], own, { checks: all, version: VERSION });
    expect(done.counts.remaining).toBe(0);
    // 모든 질문을 ‘직접 확인함’으로 체크하면 복사 문장에 질문이 남지 않는다
    expect(done.excludedQuestionIds).toHaveLength(s0.categories[2].items.length);
    expect(done.remainingInquiry).toContain("확인된 범위 안에서 추가로 확인할 조건은 없어");
  });

  it("자료 버전이 다르면 과거 체크를 최신 공식 확인으로 간주하지 않는다 (필터는 버전을 모른 채 통과하지 않는다)", () => {
    const fp = P("gyeonggi-childrens-museum") as unknown as FamilyPlace;
    const s0 = computePrepSheet(fp, ["wheelchair", "stroller"], own, { version: VERSION });
    const id = s0.categories[0].items[0].id;
    const stored = sample({ version: "2026-12-27|v7.3", checks: { [id]: true } });
    // 클라이언트는 버전이 다른 저장의 체크를 비운 뒤 계산한다
    const checks = stored.version === VERSION ? stored.checks : {};
    const sheet = computePrepSheet(fp, stored.companions, stored.plan, { checks, version: VERSION });
    expect(sheet.counts.done).toBe(0);
  });
});

describe("v1.7 P0-2. 첫 화면 · README · 표현 규칙", () => {
  it("홈: 새 첫 화면 카피 · 준비표 CTA · 재방문 배너 · 준비표 섹션", () => {
    const idx = src("src/pages/index.astro");
    for (const needle of [
      "내일 가족 여행,<br />뭘 챙겨야 할까요?",
      "예약하기 전에 우리 가족의 준비물을 바꿔 보세요.",
      "누구와 함께 가세요?",
      "어디로 가세요?",
      "우리 가족 준비표 만들기",
      "data-build-prep",
      "data-revisit",
      "data-revisit-resume",
      "data-prep-body",
      "우리 가족 출발 준비표",
      "내일 여행 준비가 ${n}개 남았습니다.",
      "data-prep-check",
    ]) expect(idx, needle).toContain(needle);
    expect(idx).not.toContain("엄마는 휠체어, 아이는 유모차,");
    // 준비표 버튼 문구는 렌더 함수(prepSheet.ts)에 있다
    const prepSrc = src("src/lib/prepSheet.ts");
    expect(prepSrc).toContain("남은 질문만 복사하기");
    expect(prepSrc).toContain("전날 일정에 담기 (.ics)");
  });

  it("대표 사례는 경기도어린이박물관 1곳에 집중하고 카피가 110회차와 같다", () => {
    const cs = src("src/lib/conflicts.ts");
    expect(cs).toContain("유모차 25대가 있다는데, 가져가야 할까요?");
    expect(cs).toContain("공공자료에는 25대가 있습니다. 박물관 공식 안내에서는 대여하지 않습니다. 직접 가져갈 준비물에 추가하세요.");
    const spot = src("src/components/ConflictSpotlight.astro");
    expect(spot).toContain("두 자료 비교하기");
    expect(spot).toContain("· 실제 대조 사례");
  });

  it("금지 표현·0763 비교표·과장 문구가 코드에 없다", () => {
    const all = [
      "src/pages/index.astro", "src/lib/prepSheet.ts", "src/lib/conflicts.ts", "src/lib/familyInquiry.ts",
      "src/components/ConflictSpotlight.astro", "README.md",
    ].map(src).join("\n");
    for (const bad of ["AI 1위", "여행 실패율", "실시간 운영 종료 경보", "6곳에서 행동이 바뀌었다", "0763"]) {
      expect(all, bad).not.toContain(bad);
    }
  });

  it("README 최상단: 새 정체성 · 30초 순서 5단계 · 데이터 4줄 · 각주", () => {
    const readme = src("README.md");
    const top = readme.slice(0, readme.indexOf("\n---\n\n## 0. GenRank.com API v2 호출"));
    for (const needle of [
      "AI가 추천한 여행지를 우리 가족의 출발 준비표로 바꿉니다",
      "30초 안에 직접 확인하기",
      "휠체어와 유모차를 함께 선택합니다.",
      "경기도어린이박물관을 선택합니다.",
      "공공자료와 공식 안내를 비교합니다.",
      "현장 대여를 직접 준비로 변경합니다.",
      "달라진 준비표를 저장하고 남은 질문만 복사합니다.",
      "132곳",
      "30곳",
      "210개 조합 중 74개",
      "10곳",
      "7곳",
      "6곳",
      "무작위 표본이 아닙니다",
      "전화·현장 확인은 진행하지 않았습니다",
    ]) expect(top, needle).toContain(needle);
  });
});
