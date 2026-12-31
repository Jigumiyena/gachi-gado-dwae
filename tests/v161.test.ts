import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import placesJson from "../data/release/places.json";
import { auditActionSummary } from "../src/lib/actionChange";
import { comboDistribution, comboSummaryText, comboWarnLine, comboWarnings } from "../src/lib/comboWarnings";
import { CONFLICT_CASES } from "../src/lib/conflicts";
import {
  DEFAULT_PLAN,
  FAMILY_COMBOS,
  computeFamilyPlan,
  familyPlanDetail,
  withCompanionToggled,
  type FamilyPlace,
  type PlanState,
} from "../src/lib/family";
import { buildFamilyInquiry } from "../src/lib/familyInquiry";
import type { Companion, Place } from "../src/lib/types";
import { ZONE_GUIDES } from "../src/lib/zoneGuide";

const places = placesJson as unknown as Place[];
const familyPlaces = places as unknown as FamilyPlace[];
const P = (slug: string) => places.find((p) => p.slug === slug)!;
const src = (p: string) => readFileSync(p, "utf8");
const own: PlanState = { ...DEFAULT_PLAN, rental: "own" };
const sunny: PlanState = { ...DEFAULT_PLAN, weather: "sunny" };

describe("v1.6.1 P0-1. 복수 동행 ↔ 최종 행동(승차권·문의 문장·상세 링크) 일치", () => {
  it("재현 사례: 경기도어린이박물관 · 휠체어+유모차 · 직접 준비 → 두 동행 모두, 해결된 대여 질문 없음", () => {
    const p = P("gyeonggi-childrens-museum");
    const site = buildFamilyInquiry(p, ["wheelchair", "stroller"], DEFAULT_PLAN);
    expect(site).toContain("휠체어를 이용하는 가족과 유모차를 사용하는 아이가 함께 방문하려고 합니다.");
    expect(site).toContain("주출입구에서 전시실까지 계단 없이 이동할 수 있을까요?");
    expect(site).toContain("입구부터 전시실까지 유모차를 접지 않고 이동할 수 있을까요?");
    expect(site).toContain("휠체어와 유모차 대여가 가능한지 궁금합니다.");

    const before = computeFamilyPlan(p, ["wheelchair", "stroller"], DEFAULT_PLAN);
    const after = computeFamilyPlan(p, ["wheelchair", "stroller"], own);
    expect(before.resolved).toHaveLength(0);
    expect(after.resolved).toHaveLength(2);
    expect(after.remaining).toHaveLength(2);

    const text = buildFamilyInquiry(p, ["wheelchair", "stroller"], own);
    expect(text).toBe(
      "안녕하세요. 휠체어를 이용하는 가족과 유모차를 사용하는 아이가 함께 방문하려고 합니다. " +
        "휠체어와 유모차는 직접 가져갑니다. " +
        "주출입구에서 전시실까지 계단 없이 이동할 수 있을까요? " +
        "입구부터 전시실까지 유모차를 접지 않고 이동할 수 있을까요?",
    );
    // 해결된 대여 질문이 완전히 빠진다
    expect(text).not.toContain("대여");
    expect(text).not.toContain("유모차를 가지고");
  });

  it("단일 동행도 직접 준비로 해결된 대여 질문을 묻지 않는다", () => {
    const p = P("gyeonggi-childrens-museum");
    const site = buildFamilyInquiry(p, ["stroller"], DEFAULT_PLAN);
    expect(site).toContain("방문 예정일에도 유모차를 대여할 수 있을까요?");
    const ownText = buildFamilyInquiry(p, ["stroller"], own);
    expect(ownText).toBe(
      "안녕하세요. 유모차를 가지고 방문하려고 합니다. 유모차는 직접 가져갑니다. 입구부터 전시실까지 유모차를 접지 않고 이동할 수 있을까요?",
    );
    expect(ownText).not.toContain("대여");
  });

  it("롯데리조트 속초: 휠체어+유모차 직접 준비 → 두 동행 모두, 대여 질문 제거", () => {
    const p = P("lotte-resort-sokcho");
    const site = buildFamilyInquiry(p, ["wheelchair", "stroller"], DEFAULT_PLAN);
    expect(site).toContain("함께 숙박하려고 합니다.");
    expect(site).toContain("주출입구에서 객실과 식당까지 계단 없이 이동할 수 있을까요?");
    expect(site).toContain("입구부터 객실과 식당까지 유모차를 접지 않고 이동할 수 있을까요?");
    expect(site).toContain("휠체어와 유모차 대여가 가능한지 궁금합니다.");
    const text = buildFamilyInquiry(p, ["wheelchair", "stroller"], own);
    expect(text).toContain("휠체어와 유모차는 직접 가져갑니다.");
    expect(text).not.toContain("대여");
    expect(text).not.toContain("유모차를 가지고");
  });

  it("반려견 미동행: 반려견 문의가 완전히 빠지고 남은 동행 문의만 남는다", () => {
    const p = P("korean-folk-village");
    const withDog = buildFamilyInquiry(p, ["wheelchair", "dog"], DEFAULT_PLAN);
    expect(withDog).toContain("반려동물은 입장할 수 없다고 안내되어 있는데");
    expect(withDog).toContain("주출입구에서 주요 관람 구역까지 계단 없이 이동할 수 있을까요?");
    const t = withCompanionToggled(["wheelchair", "dog"], DEFAULT_PLAN, "dog");
    expect(t.companions).toEqual(["wheelchair"]);
    const without = buildFamilyInquiry(p, t.companions, t.plan);
    expect(without).not.toContain("반려견");
    expect(without).not.toContain("반려동물");
    expect(without).toContain("휠체어를 이용하는 가족과 방문하려고 합니다.");
    expect(without).toContain("주출입구에서 주요 관람 구역까지 계단 없이 이동할 수 있을까요?");
    // 미동행 계획 표시는 해결된 문제로 남는다
    expect(computeFamilyPlan(p, t.companions, t.plan).resolved.map((x) => x.text).join(" ")).toContain("반려견 입장");
  });

  it("맑은 날 전환: 서울식물원 반려견의 ‘비 오는 날’ 충돌은 사라지고 실내 제한 문의만 남는다", () => {
    const p = P("seoul-botanic-park");
    const rainPlan = computeFamilyPlan(p, ["wheelchair", "dog"], DEFAULT_PLAN);
    expect(rainPlan.verdicts[1]).toMatchObject({ companion: "dog", kind: "conflict", statusLabel: "추천·제한 충돌" });
    const sunnyPlan = computeFamilyPlan(p, ["wheelchair", "dog"], sunny);
    expect(sunnyPlan.verdicts[1]).toMatchObject({ companion: "dog", kind: "limit", statusLabel: "이용 제한" });
    expect(sunnyPlan.resolved).toHaveLength(1);
    expect(sunnyPlan.resolved[0].text).toContain("비 오는 날 가기 좋은 실내 명소");
    const text = buildFamilyInquiry(p, ["wheelchair", "dog"], sunny);
    expect(text).not.toContain("비 오는 날 가기 좋은");
    expect(text).toContain("실내와 온실주제원은 반려견 동반이 제한된다고 안내되어 있는데");
    expect(text).not.toContain("추천·제한");
  });

  it("조건 변경 순서가 달라도 최종 조건이 같으면 결과가 같다", () => {
    const p = P("gyeonggi-childrens-museum");
    const a = buildFamilyInquiry(p, ["wheelchair", "stroller"], own);
    const b = buildFamilyInquiry(p, ["stroller", "wheelchair"], own);
    expect(a).toBe(b);
    // 켰다가 껐다 다시 켜도 같은 조건이면 같은 문장
    const off = withCompanionToggled(["wheelchair", "stroller"], own, "stroller");
    const on = withCompanionToggled(off.companions, off.plan, "stroller");
    expect(buildFamilyInquiry(p, ["wheelchair", ...on.companions.filter((c) => c !== "wheelchair")], on.plan)).toBe(a);
  });

  it("직접 준비가 의미 있는 30곳 × 조합 × 계획에서 문의 문장에 대여 질문이 남지 않는다", () => {
    let checked = 0;
    for (const p of places) {
      for (const combo of FAMILY_COMBOS) {
        for (const plan of [DEFAULT_PLAN, own, sunny, { ...own, weather: "sunny" as const }]) {
          const detail = familyPlanDetail(p as unknown as FamilyPlace, combo.companions, plan);
          const text = buildFamilyInquiry(p, combo.companions, plan);
          expect(text.length, `${p.slug}/${combo.key}`).toBeGreaterThan(20);
          expect(text, `${p.slug}/${combo.key}`).not.toMatch(/undefined|NaN/);
          if (detail.plan.rental === "own" && detail.avail.rental) {
            expect(text, `${p.slug}/${combo.key}/own`).not.toContain("대여");
            checked++;
          }
          if (!detail.selection.includes("dog")) {
            expect(text, `${p.slug}/${combo.key}`).not.toContain("반려견");
          }
          // 같은 문장이 두 번 들어가지 않는다
          const parts = text.split(". ").map((s) => s.trim()).filter(Boolean);
          expect(new Set(parts).size, `${p.slug}/${combo.key}`).toBe(parts.length);
        }
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it("경기도어린이박물관 공식 무장애 관람 안내(611) 원문 근거를 사례와 검수 자료에 반영한다", () => {
    const c = CONFLICT_CASES.find((x) => x.id === "gyeonggi-childrens-museum-rental")!;
    expect(c.right.sources.some((s) => s.url === "https://gcm.ggcf.kr/boards/visit/articles/611")).toBe(true);
    expect(c.right.value).toContain("1~3층 전 층");
    expect(c.right.value).toContain("실내외 엘리베이터");
    const p = P("gyeonggi-childrens-museum");
    expect(p.onlineAudit!.sources.some((s) => s.url === "https://gcm.ggcf.kr/boards/visit/articles/611")).toBe(true);
    const item = p.onlineAudit!.items.find((i) => i.label === "개인 휠체어·유모차 이용");
    expect(item?.text).toContain("전 층에서 개인 휠체어와 유모차를 이용하실 수 있습니다");
    expect(p.onlineAudit!.items.find((i) => i.label === "유모차·휠체어 대여")!.text).toContain("무장애 관람 안내(2024-11-06)");
  });

  it("홈 승차권은 복수 동행 합산 렌더·문의 문장·복수 with 링크·조건 쿼리를 쓴다", () => {
    const idx = src("src/pages/index.astro");
    for (const needle of [
      'import { buildFamilyInquiry } from "../lib/familyInquiry";',
      "function renderComboTicket(ticket: Element, p: P, combo: C[])",
      "if (combo.length > 1) { renderComboTicket(ticket, p, combo); return; }",
      "f(\"inquiry\")!.textContent = buildFamilyInquiry(p.fp as FamilyPlace, combo, state.plan);",
      "function withParams(link: string, combo: C[], plan?: PlanState)",
      "const parts = [`with=${combo.join(\",\")}`];",
      "if (plan?.rental === \"own\") parts.push(\"rental=own\");",
      "if (plan?.weather === \"sunny\") parts.push(\"weather=sunny\");",
      "if (plan?.dogOff) parts.push(\"dog=off\");",
      "function syncUrl()",
      "url.searchParams.set(\"with\", state.companions.join(\",\"));",
      "const pRental = params.get(\"rental\");",
      "const pWeather = params.get(\"weather\");",
      "const pDogOff = params.get(\"dog\");",
      "ticket.setAttribute(\"data-companion\", combo.join(\",\"));",
      "inquiry: buildFamilyInquiry(p.fp as FamilyPlace, combo, state.plan),",
      "url: new URL(withParams(p.placePath, combo, state.plan), location.origin).toString(),",
    ]) expect(idx, needle).toContain(needle);
    // 예전 단일 동행 링크 함수가 남아 있지 않다
    expect(idx).not.toContain("function withWith(");
    expect(idx).not.toContain("withWith(p.placePath, state.companion)");
    // 승차권 배지 묶음(서버 렌더)
    expect(src("src/components/PlaceTicket.astro")).toContain('data-field="badges"');
  });

  it("장소 상세는 복수 동행 ?with= 를 받아 안내와 첫 화면 복귀 링크를 보여 준다", () => {
    const page = src("src/pages/places/[slug].astro");
    for (const needle of [
      'import { parseCombo } from "../../lib/family";',
      "const combo = parseCombo(initial) as string[];",
      "if (combo.length) show(combo[0], false, combo);",
      "renderComboNotice(combo);",
      "data-combo-notice",
      "`with=${combo.join(\",\")}`",
      "homePath: withBase(\"/\"),",
    ]) expect(page, needle).toContain(needle);
  });
});

describe("v1.6.1 P0-2. 모바일 첫 화면 압축 · 디자인 결함 제거", () => {
  it("홈: 장소명 라벨을 단 대표 사례 카드 + 동행 선택·검색이 카드보다 먼저 온다", () => {
    const idx = src("src/pages/index.astro");
    const pickerAt = idx.indexOf('id="picker-label"');
    const searchAt = idx.indexOf("data-place-search");
    const conflictAt = idx.indexOf("<ConflictSpotlight />");
    expect(pickerAt).toBeGreaterThan(0);
    expect(searchAt).toBeGreaterThan(0);
    expect(conflictAt).toBeGreaterThan(0);
    expect(pickerAt).toBeLessThan(conflictAt);
    expect(searchAt).toBeLessThan(conflictAt);
  });

  it("ConflictSpotlight: 장소명 · 실제 자료 대조 / 비교·해결 행동·다른 사례·각주는 접어 둔다", () => {
    const c = src("src/components/ConflictSpotlight.astro");
    for (const needle of [
      "conflict--compact",
      "data-conflict-place-label",
      "· 실제 자료 대조",
      "data-conflict-open",
      "data-conflict-panel",
      "<details class=\"conflict__more\">",
      "다른 사례 {others.length}개 · 대조 범위 보기",
      "data-conflict-now",
      "직접 대조한 {audited.length}곳에서 {diffCount}곳의 안내에 차이 또는 추가 확인 사항이 있었습니다",
      "전체 여행지를 대표하는 무작위 표본이 아닙니다",
    ]) expect(c, needle).toContain(needle);
  });

  it("global.css: 왼쪽 색 띠를 쓰지 않고 · 레고랜드 줄바꿈을 막고 · 갱신 카드를 축약한다", () => {
    const css = src("src/styles/global.css");
    // 반복 카드·대표 사례·갱신 안내의 왼쪽 색 띠 제거
    const block = (sel: string) => {
      const i = css.indexOf(sel + " {");
      return i < 0 ? "" : css.slice(i, css.indexOf("}", i) + 1);
    };
    expect(block(".conflict")).not.toContain("border-left");
    expect(block(".week-banner")).not.toContain("border-left");
    expect(block(".combo-place__btn")).not.toContain("border-left");
    expect(block(".fam-row")).not.toContain("border-left");
    expect(block(".action-change__item")).not.toContain("border-left");
    expect(css).not.toContain("border-left-color: var(--amber)");
    expect(css).not.toContain("border-left-color: var(--danger)");
    // 2단(이름/지역) 구조 + keep-all
    expect(css).toContain("grid-template-areas: \"name badge\" \"loc badge\"");
    expect(block(".combo-place__name")).toContain("word-break: keep-all");
    expect(css).toContain(".week-banner--compact");
    expect(css).toContain(".conflict--compact");
    expect(css).not.toContain("gradient(");
    expect(css).not.toContain("@keyframes");
  });

  it("WeekBanner: 제목·한 줄 요약만 노출하고 날짜 구분·전체 안내는 <details> 안에 둔다", () => {
    const b = src("src/components/WeekBanner.astro");
    for (const needle of [
      "week-banner--compact",
      "data-week-title",
      "data-week-summary",
      "새 측정 주(",
      "자료 사용 중",
      "<details class=\"week-banner__details\">",
      "공공자료 마지막 조회일 {collectedDate}",
      "공식 안내 온라인 대조일 {auditDate}",
      "최신 측정 주 확인일 {checkedYmd}",
      "buildWeekNotice",
    ]) expect(b, needle).toContain(needle);
  });
});

describe("v1.6.1 P0-3. 데이터 발견 해석 정리", () => {
  it("행동 변화 집계: 자료 차이 7곳 · 행동이 바뀌는 곳 6곳(4+3−1) · 확인 전화 3곳(별도)", () => {
    const s = auditActionSummary(places);
    expect(s.audited).toBe(10);
    expect(s.diff).toBe(7);
    expect(s.change.count).toBe(6);
    expect(s.change.overlap).toBe(1);
    expect(s.change.slugs).not.toContain("songdo-beach-busan");
    expect(s.supplies.count).toBe(4);
    expect(s.visit.count).toBe(3);
    expect(s.call.count).toBe(3);
    expect(s.union).toBe(7);
    expect(s.change.count + (s.union - s.change.count)).toBe(7);
  });

  it("210조합: 충돌 또는 제한 74개(35.2%) · 3인 조합은 두 가지 함께 2곳을 숫자 옆에 표시", () => {
    const names: Record<string, string> = Object.fromEntries(places.map((p) => [p.slug, p.name]));
    const d = comboDistribution(familyPlaces, names);
    expect(d.flagged).toBe(74);
    expect(d.flaggedPct).toBe(35.2);
    expect(d.conflict + d.limit - d.both).toBe(d.flagged);
    expect(d.flagged + d.checkOnly + d.ok).toBe(210);
    const three: Companion[] = ["wheelchair", "stroller", "dog"];
    const s = comboWarnings(familyPlaces, three, names);
    expect([s.conflict, s.limit, s.checkOnly, s.both]).toEqual([8, 9, 15, 2]);
    expect(comboSummaryText(s)).toBe("휠체어 + 유모차 + 반려견 · 공개 30곳 중 자료 충돌 8곳 · 이용 제한 9곳(두 가지 함께 2곳) · 추가 확인만 15곳");
    expect(comboWarnLine(s)).toBe("공개 30곳 중 자료 충돌 8곳 · 이용 제한 9곳(두 가지 함께 2곳) · 추가 확인만 15곳");
    // 겹침이 없는 조합은 문구가 그대로다
    const two = comboWarnings(familyPlaces, ["wheelchair", "stroller"], names);
    expect(two.both).toBe(0);
    expect(comboWarnLine(two)).not.toContain("함께");
  });

  it("발견·홈 문구: 7/10 vs 6/10 분리, 74/210(35.2%), 반려견 미동행은 대표 발견에서 뺌, 무작위 표본 아님 유지", () => {
    const f = src("src/pages/findings.astro");
    for (const needle of [
      "data-action-summary",
      "자료 차이·보완 또는 확인 사항이 있던 곳",
      "준비물·방문 판단이 바뀌는 곳",
      "원문에 확인 전화번호가 있는 곳 (별도)",
      "행동이 바뀌는 곳 — 준비물·방문 판단",
      "별도 — 원문에서 확인 전화번호를 찾은 곳",
      "{dist.flagged}개({dist.flaggedPct}%)",
      "210가족의 실제 방문 결과나 여행 실패 확률이 아닙니다",
      "반려견 미동행은 대표 발견에서 뺐습니다",
      "구조상의 결과이며, 여행이 가능해졌거나 남은 문제가 모두 해결됐다는 뜻이 아닙니다",
      "무작위 표본이 아닙니다",
      "행동 변화 6곳과 별도 집계",
    ]) expect(f, needle).toContain(needle);
    const idx = src("src/pages/index.astro");
    expect(idx).toContain("직접 대조한 {actionChange.audited}곳 중 {actionChange.diff}곳");
    expect(idx).toContain("그중 <strong>{actionChange.change.count}곳</strong>");
    expect(idx).toContain("{actionChange.overlaps.filter((o) => o.labels.includes(\"준비물·대여\") && o.labels.includes(\"방문·숙소\")).length}곳 중복");
    expect(idx).toContain("확인 전화번호가 있는 곳은 별도로 {actionChange.call.count}곳");
  });

  it("대천해수욕장 펫비치: 2026년 운영 기간(7/24~8/9) 종료를 명시한다", () => {
    const g = ZONE_GUIDES.find((x) => x.slug === "daecheon-beach")!;
    const row = g.rows.find((r) => r.zone.includes("펫비치"))!;
    expect(row.allowed).toBe("ended");
    expect(row.allowedLabel).toBe("2026년 운영 종료");
    expect(row.note).toContain("2026년 운영 기간(7월 24일~8월 9일, 10:00~19:00)은 종료됐어요");
    expect(row.note).toContain("2027년 운영 일정은 아직 확인되지 않았어요");
    // 과장 표현 금지
    expect(JSON.stringify(ZONE_GUIDES)).not.toMatch(/무조건|100%|매년|내년에도 같은/);
    const css = src("src/styles/global.css");
    expect(css).toContain(".zone-flag--ended");
  });
});
