import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import placesJson from "../data/release/places.json";
import questionsJson from "../data/release/questions.json";
import { CONFLICT_CASES, PRIMARY_CONFLICT_ID, conflictsForPlace, spotlightConflicts } from "../src/lib/conflicts";
import {
  DEFAULT_PLAN,
  FAMILY_COMBOS,
  computeFamilyPlan,
  familyCardHtml,
  parseCombo,
  toggleCompanion,
  withCompanionToggled,
  type FamilyPlace,
} from "../src/lib/family";
import type { Companion, Place, QuestionRecord } from "../src/lib/types";

const places = placesJson as unknown as Place[];
const questions = questionsJson as unknown as QuestionRecord[];
const P = (slug: string) => places.find((p) => p.slug === slug)!;
const src = (p: string) => readFileSync(p, "utf8");

const ALL_COMBOS: Companion[][] = [
  ["wheelchair"], ["stroller"], ["dog"],
  ["wheelchair", "stroller"], ["wheelchair", "dog"], ["stroller", "dog"],
  ["wheelchair", "stroller", "dog"],
];

describe("v1.5 P0-2. 복수 동행 7조합 · 이전 단일 ?with= 호환", () => {
  it("비어 있지 않은 세 동행의 조합 7가지를 만든다", () => {
    expect(FAMILY_COMBOS).toHaveLength(7);
    expect(FAMILY_COMBOS.map((c) => c.key).sort()).toEqual(
      ALL_COMBOS.map((cs) => cs.join("+")).sort(),
    );
    expect(FAMILY_COMBOS.find((c) => c.key === "wheelchair+stroller+dog")?.label).toBe("휠체어 + 유모차 + 반려견");
  });

  it("parseCombo: 단일(이전 URL) · 쉼표 · 더하기 표기를 모두 받고, 순서와 잘못된 값을 정리한다", () => {
    expect(parseCombo("wheelchair")).toEqual(["wheelchair"]);
    expect(parseCombo("wheelchair,stroller")).toEqual(["wheelchair", "stroller"]);
    expect(parseCombo("dog+stroller")).toEqual(["stroller", "dog"]);
    expect(parseCombo("stroller,wheelchair,dog")).toEqual(["wheelchair", "stroller", "dog"]);
    expect(parseCombo("wheelchair,wheelchair")).toEqual(["wheelchair"]);
    expect(parseCombo("unknown,stroller")).toEqual(["stroller"]);
    expect(parseCombo("")).toEqual([]);
    expect(parseCombo(null)).toEqual([]);
  });

  it("toggleCompanion: 하나씩 켜고 끄며, 마지막 하나는 끄지 않는다", () => {
    expect(toggleCompanion(["wheelchair"], "stroller")).toEqual(["wheelchair", "stroller"]);
    expect(toggleCompanion(["wheelchair", "stroller"], "wheelchair")).toEqual(["stroller"]);
    expect(toggleCompanion(["dog"], "dog")).toEqual(["dog"]);
  });

  it("withCompanionToggled: 반려견을 빼면 미동행 계획으로 기록하고, 다시 넣으면 되돌린다", () => {
    const off = withCompanionToggled(["wheelchair", "dog"], DEFAULT_PLAN, "dog");
    expect(off.companions).toEqual(["wheelchair"]);
    expect(off.plan.dogOff).toBe(true);
    const on = withCompanionToggled(off.companions, off.plan, "dog");
    expect(on.companions).toEqual(["wheelchair", "dog"]);
    expect(on.plan.dogOff).toBe(false);
    // 다른 동행을 빼는 것은 반려견 미동행과 무관하다
    const st = withCompanionToggled(["wheelchair", "stroller"], DEFAULT_PLAN, "stroller");
    expect(st.plan.dogOff).toBe(false);
  });
});

describe("v1.5 P0-1. 자료 충돌 사례 — 사람 검수(2026-12-30) 원문과 대조", () => {
  it("사례 9건: 고유 id · 공개 30곳 안의 장소 · 양쪽 출처 URL · 확인일 · 판정 규칙 · 다음 행동", () => {
    expect(CONFLICT_CASES).toHaveLength(9);
    expect(new Set(CONFLICT_CASES.map((c) => c.id)).size).toBe(9);
    for (const c of CONFLICT_CASES) {
      const p = P(c.placeSlug);
      expect(p, c.id).toBeTruthy();
      expect(p.onlineAudit, c.id).toBeTruthy();
      expect(p.onlineAudit!.date, c.id).toBe("2026-12-30");
      for (const side of [c.left, c.right]) {
        expect(side.label.length, c.id).toBeGreaterThan(3);
        expect(side.value.length, c.id).toBeGreaterThan(5);
        expect(side.date.length, c.id).toBeGreaterThan(3);
        expect(side.sources.length, c.id).toBeGreaterThanOrEqual(1);
        for (const s of side.sources) expect(s.url, c.id).toMatch(/^https?:\/\/[\x21-\x7e]+$/);
      }
      expect(c.rule.length, c.id).toBeGreaterThan(10);
      expect(c.action.length, c.id).toBeGreaterThan(10);
      expect(c.companions.length, c.id).toBeGreaterThanOrEqual(1);
      for (const comp of c.companions) {
        expect(c.notes[comp], `${c.id}/${comp}`).toBeTruthy();
        expect(c.notes[comp]!.text.length, `${c.id}/${comp}`).toBeGreaterThan(5);
      }
    }
    expect(spotlightConflicts().primary.id).toBe(PRIMARY_CONFLICT_ID);
    expect(spotlightConflicts().others).toHaveLength(8);
  });

  it("대표 사례(경기도어린이박물관): 공공자료 25대·2대 vs 공식 FAQ 대여하지 않음 · 확인 전화가 원문에 있다", () => {
    const c = CONFLICT_CASES.find((x) => x.id === PRIMARY_CONFLICT_ID)!;
    const p = P("gyeonggi-childrens-museum");
    const diff = p.onlineAudit!.items.filter((i) => i.diff).map((i) => i.text).join(" ");
    expect(p.evidence.strollerRental.text).toContain("25대");
    expect(p.evidence.wheelchairRental.text).toContain("2대");
    expect(diff).toContain("유모차와 휠체어는 대여하지 않습니다");
    expect(diff).toContain("2024-11-06");
    expect(p.onlineAudit!.summary).toContain("031-270-8600");
    expect(c.headline).toBe("유모차 25대가 있다는데, 가져가야 할까요?");
    expect(c.lead).toContain("공공자료에는 25대가 있습니다");
    expect(c.lead).toContain("대여하지 않습니다");
    expect(c.lead).toContain("직접 가져갈 준비물에 추가하세요");
    expect(c.action).toContain("현장 대여를 계획했다면 출발 전에 준비물을 다시 확인하세요");
    expect(c.action).toContain("031-270-8600");
  });

  it("나머지 사례의 숫자·문구가 audit 원문과 일치한다", () => {
    const auditText = (slug: string) => {
      const a = P(slug).onlineAudit!;
      return [a.summary, ...a.items.map((i) => `${i.label} ${i.text}`)].join(" ");
    };
    expect(auditText("korean-folk-village")).toContain("반려동물은 입장할 수 없습니다(안내견 제외)");
    expect(auditText("lotte-resort-sokcho")).toContain("반려동물 동반 입실 불가");
    expect(auditText("lotte-resort-sokcho")).toContain("유모차·휠체어 무료 대여(현장 대여만, 사전 예약 불가, 선착순)");
    expect(auditText("mmca-seoul")).toContain("수동 2대·전동 1대");
    expect(auditText("mmca-seoul")).toContain("14면");
    expect(P("mmca-seoul").evidence.wheelchairRental.text).toContain("수동 5대, 전동스쿠터 2대");
    expect(auditText("daecheon-beach")).toContain("7월 24일~8월 9일");
    expect(auditText("daecheon-beach")).toContain("갈매기광장(3망루) 앞 80m");
    expect(auditText("songdo-beach-busan")).toContain("애완동물 동반 없음");
    expect(auditText("songdo-beach-busan")).toContain("051-240-4000");
    expect(auditText("legoland-korea-resort")).toContain("6,000원·10,000원");
    expect(auditText("legoland-korea-resort")).toContain("베이비 케어");
    // 서울식물원은 공공자료·공식 안내가 일치(aligned)하고, AI 추천 목적과 이용 제한이 부딪히는 사례다
    expect(P("seoul-botanic-park").onlineAudit!.status).toBe("aligned");
    expect(P("seoul-botanic-park").evidence.petConditions.text).toContain("실내 및 온실주제원은 동반 불가");
    expect(questions.some((q) => q.text === "비 오는 날 가기 좋은 실내 명소 추천해 줘")).toBe(true);
    expect(conflictsForPlace("lotte-resort-sokcho")).toHaveLength(2);
    expect(conflictsForPlace("gyeongbokgung")).toHaveLength(0);
  });

  it("과장·허위 표현(70% 틀림 등)을 쓰지 않는다", () => {
    const all = JSON.stringify(CONFLICT_CASES);
    expect(all).not.toMatch(/70%|틀렸|오류율|무조건 입장|100% 가능|완전 자유/);
  });
});

describe("v1.5 P0-2. 가족 전체 확인 — 누가 어디서 막히는지 + 조건 바꿔 보기", () => {
  it("경기도어린이박물관 · 유모차: 현장 대여 → 공식 FAQ 충돌, 직접 준비로 바꾸면 해결되고 통행 조건만 남는다", () => {
    const p = P("gyeonggi-childrens-museum");
    const site = computeFamilyPlan(p, ["stroller"], DEFAULT_PLAN);
    expect(site.verdicts).toHaveLength(1);
    expect(site.verdicts[0]).toMatchObject({ companion: "stroller", kind: "conflict", statusLabel: "자료 차이" });
    expect(site.verdicts[0].where).toContain("현장 대여 불가");
    expect(site.resolved).toHaveLength(0);
    expect(site.remaining.map((x) => x.text).join(" ")).toContain("유모차 현장 대여 — 공공자료엔 25대가 있지만");
    expect(site.remaining.map((x) => x.text).join(" ")).toContain("유모차를 접지 않고 이동할 수 있는 구역");
    expect(site.toggles.some((t) => t.id === "rental")).toBe(true);
    expect(site.toggles.find((t) => t.id === "rental")!.options.find((o) => o.value === "site")!.pressed).toBe(true);
    expect(site.actions.length).toBeLessThanOrEqual(3);
    expect(site.actions[0]).toContain("현장 대여를 계획했다면 출발 전에 준비물을 다시 확인하세요");

    const own = computeFamilyPlan(p, ["stroller"], { ...DEFAULT_PLAN, rental: "own" });
    expect(own.verdicts[0].kind).toBe("check");
    expect(own.resolved).toHaveLength(1);
    expect(own.resolved[0].text).toContain("유모차 현장 대여");
    expect(own.resolved[0].note).toContain("직접 준비하면 현장 대여 문제는 해결돼요");
    expect(own.remaining).toHaveLength(1);
    expect(own.remaining[0].text).toContain("유모차를 접지 않고 이동할 수 있는 구역");
    expect(own.headline).toContain("출발 전에 확인할 조건");
  });

  it("세 동행을 모두 고르면 가족별로 분리 표시하고, 다음 행동은 3개를 넘지 않는다", () => {
    const v = computeFamilyPlan(P("gyeonggi-childrens-museum"), ["wheelchair", "stroller", "dog"], DEFAULT_PLAN);
    expect(v.verdicts.map((x) => x.companion)).toEqual(["wheelchair", "stroller", "dog"]);
    expect(v.verdicts.filter((x) => x.kind === "conflict")).toHaveLength(2);
    expect(v.verdicts[2]).toMatchObject({ companion: "dog", kind: "check", statusLabel: "추가 확인 필요" });
    expect(v.headline).toBe("공공자료와 공식 안내가 다른 조건이 2개 있어요.");
    expect(v.comboLabel).toBe("휠체어 + 유모차 + 반려견");
    expect(v.actions.length).toBeLessThanOrEqual(3);
    expect(v.actions.length).toBeGreaterThanOrEqual(1);
  });

  it("한국민속촌: 반려견은 공식 안내상 입장 불가 → 미동행으로 바꾸면 해결된 문제로 옮겨진다", () => {
    const p = P("korean-folk-village");
    const withDog = computeFamilyPlan(p, ["wheelchair", "stroller", "dog"], DEFAULT_PLAN);
    expect(withDog.verdicts[2]).toMatchObject({ companion: "dog", kind: "conflict" });
    expect(withDog.verdicts[2].where).toContain("입장 불가");
    expect(withDog.remaining.map((x) => x.text).join(" ")).toContain("반려동물은 입장할 수 없습니다(안내견 제외)");

    const t = withCompanionToggled(["wheelchair", "stroller", "dog"], DEFAULT_PLAN, "dog");
    const without = computeFamilyPlan(p, t.companions, t.plan);
    expect(without.verdicts.map((x) => x.companion)).toEqual(["wheelchair", "stroller"]);
    expect(without.resolved).toHaveLength(1);
    expect(without.resolved[0].text).toContain("반려견 입장");
    expect(without.resolved[0].note).toContain("반려견 없이");
    expect(without.remaining.map((x) => x.text).join(" ")).not.toContain("반려견 입장");
    const dogToggle = without.toggles.find((x) => x.id === "dog")!;
    expect(dogToggle.options.find((o) => o.value === "without")!.pressed).toBe(true);
    expect(dogToggle.options.find((o) => o.value === "with")!.pressed).toBe(false);
  });

  it("롯데리조트 속초(홈 기본) · 국립현대미술관 서울: 대여 충돌이 '직접 준비'로 해결된다", () => {
    const lotteSite = computeFamilyPlan(P("lotte-resort-sokcho"), ["wheelchair"], DEFAULT_PLAN);
    expect(lotteSite.verdicts[0].kind).toBe("conflict");
    expect(lotteSite.toggles.map((t) => t.id)).toContain("rental");
    const lotteOwn = computeFamilyPlan(P("lotte-resort-sokcho"), ["wheelchair"], { ...DEFAULT_PLAN, rental: "own" });
    expect(lotteOwn.resolved).toHaveLength(1);
    expect(lotteOwn.resolved[0].text).toContain("휠체어 대여");
    expect(lotteOwn.verdicts[0].kind).toBe("check");

    const mmca = computeFamilyPlan(P("mmca-seoul"), ["wheelchair"], DEFAULT_PLAN);
    expect(mmca.verdicts[0].where).toContain("5+2대 vs 2+1대");
    expect(mmca.actions[0]).toContain("02-3701-9500");
    const mmcaOwn = computeFamilyPlan(P("mmca-seoul"), ["wheelchair"], { ...DEFAULT_PLAN, rental: "own" });
    expect(mmcaOwn.resolved[0].note).toContain("직접 준비하면 대여 수량 차이");
    expect(mmcaOwn.remaining.map((x) => x.text).join(" ")).toContain("전시실까지의 이동 경로");
  });

  it("서울식물원: 비 오는 날 실내 추천 ↔ 반려견 실내 제한 → '맑은 날'로 바꾸면 해결/남은 문제가 갈린다", () => {
    const p = P("seoul-botanic-park");
    const rain = computeFamilyPlan(p, ["wheelchair", "stroller", "dog"], DEFAULT_PLAN);
    expect(rain.verdicts[2]).toMatchObject({ companion: "dog", kind: "conflict", statusLabel: "추천·제한 충돌" });
    expect(rain.headline).toBe("AI 추천 목적과 이용 제한이 부딪히는 조건이 1개 있어요.");
    expect(rain.toggles.find((t) => t.id === "weather")).toBeTruthy();
    expect(rain.toggles.find((t) => t.id === "rental")).toBeUndefined();

    const sunny = computeFamilyPlan(p, ["wheelchair", "stroller", "dog"], { ...DEFAULT_PLAN, weather: "sunny" });
    expect(sunny.verdicts[2]).toMatchObject({ companion: "dog", kind: "limit", statusLabel: "이용 제한" });
    expect(sunny.resolved).toHaveLength(1);
    expect(sunny.resolved[0].note).toContain("맑은 날 야외 중심");
    expect(sunny.remaining.map((x) => x.text).join(" ")).toContain("온실·실내 전시는 맑은 날에도 반려견 동반이 제한돼요");
    expect(sunny.headline).toContain("출발 전에 확인할 조건");
  });

  it("대천해수욕장 · 부산 송도 · 레고랜드: 기간 한정·자료 상충·요금 차이를 그대로 보여 준다", () => {
    const dae = computeFamilyPlan(P("daecheon-beach"), ["dog"], DEFAULT_PLAN);
    expect(dae.verdicts[0]).toMatchObject({ kind: "conflict" });
    expect(dae.verdicts[0].where).toContain("7/24~8/9");
    expect(dae.actions[0]).toContain("7월 24일~8월 9일 밖");
    const t = withCompanionToggled(["dog"], DEFAULT_PLAN, "dog");
    expect(t.companions).toEqual(["dog"]); // 마지막 하나(반려견만)는 뺄 수 없다
    const dogToggle = dae.toggles.find((x) => x.id === "dog")!;
    expect(dogToggle.options.find((o) => o.value === "without")!.disabled).toBe(true);

    const songdo = computeFamilyPlan(P("songdo-beach-busan"), ["wheelchair", "dog"], DEFAULT_PLAN);
    expect(songdo.verdicts[1].where).toContain("상충");
    expect(songdo.actions[0]).toContain("051-240-4000");

    const lego = computeFamilyPlan(P("legoland-korea-resort"), ["stroller"], DEFAULT_PLAN);
    expect(lego.verdicts[0].kind).toBe("conflict");
    expect(lego.verdicts[0].where).toContain("6,000 vs 10,000원");
  });

  it("자료가 없는 동행은 억지 판정 대신 '추가 확인 필요'로 정직하게 표시한다", () => {
    const v = computeFamilyPlan(P("naksan-park"), ["stroller"], DEFAULT_PLAN);
    expect(v.verdicts[0]).toMatchObject({ kind: "check", statusLabel: "추가 확인 필요" });
    expect(v.verdicts[0].where).toBe("유모차 자료 없음");
    expect(v.remaining).toEqual([{ text: "이번 공공자료에서는 유모차 대여와 수유실 안내를 확인하지 못했어요." }]);
    expect(v.toggles.map((t) => t.id)).toEqual(["dog"]);
  });

  it("공개 30곳 × 7조합 × 3계획 모두 예외 없이 계산되고, 다음 행동은 1~3개다", () => {
    const plans = [
      DEFAULT_PLAN,
      { ...DEFAULT_PLAN, rental: "own" as const },
      { ...DEFAULT_PLAN, weather: "sunny" as const, dogOff: true },
    ];
    for (const p of places) {
      for (const combo of ALL_COMBOS) {
        for (const plan of plans) {
          const v = computeFamilyPlan(p, combo, plan);
          expect(v.verdicts.length, `${p.slug}/${combo.join("+")}`).toBe(combo.length);
          expect(v.actions.length, `${p.slug}/${combo.join("+")}`).toBeGreaterThanOrEqual(1);
          expect(v.actions.length, `${p.slug}/${combo.join("+")}`).toBeLessThanOrEqual(3);
          expect(v.headline.length, p.slug).toBeGreaterThan(5);
          const html = familyCardHtml(v);
          expect(html, `${p.slug}/${combo.join("+")}`).not.toMatch(/undefined|NaN/);
          for (const c of combo) expect(html).toContain(`data-family-row="${c}"`);
          expect(html).toContain("data-family-resolved");
          expect(html).toContain("data-family-remaining");
          expect(html).toContain("data-family-actions");
          expect(html).toContain("해결된 문제");
          expect(html).toContain("아직 남은 문제");
        }
      }
    }
  });

  it("카드 HTML은 입력값을 이스케이프한다", () => {
    const fake: FamilyPlace = {
      slug: "x", name: "x",
      assessments: {
        wheelchair: { badge: "partial", badgeLabel: "조건 확인", headline: "h", restrictions: ["<img src=x onerror=alert(1)>"], conditions: [], missing: [], confirmed: [] },
        stroller: { badge: "unknown", badgeLabel: "추가 확인 필요", headline: "h", restrictions: [], conditions: [], missing: [], confirmed: [] },
        dog: { badge: "unknown", badgeLabel: "추가 확인 필요", headline: "h", restrictions: [], conditions: [], missing: [], confirmed: [] },
      },
      evidence: {
        entrance: { state: "yes" }, approachRoute: { state: "yes" }, wheelchairRental: { state: "yes" }, strollerRental: { state: "unknown" },
        strollerRoute: { state: "unknown" }, nursingRoom: { state: "unknown" }, petAllowed: { state: "unknown" }, petConditions: { state: "unknown" },
      },
    };
    const html = familyCardHtml(computeFamilyPlan(fake, ["wheelchair"], DEFAULT_PLAN));
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});

describe("v1.5. 홈·장소 상세 템플릿 연결", () => {
  it("홈: 새 슬로건 · 자료 충돌 스포트라이트 · 복수 동행 선택 · 가족 카드", () => {
    const idx = src("src/pages/index.astro");
    expect(idx).toContain("내일 가족 여행,<br />뭘 챙겨야 할까요?");
    expect(idx).toContain("AI가 추천한 여행지, <strong>예약하기 전에 우리 가족의 준비물을 바꿔 보세요.</strong>");
    expect(idx).toContain('import ConflictSpotlight from "../components/ConflictSpotlight.astro";');
    expect(idx).toContain('import FamilyCard from "../components/FamilyCard.astro";');
    expect(idx).toContain("<ConflictSpotlight />");
    expect(idx).toContain("<FamilyCard view={initialFamily} />");
    expect(idx).toContain("data-combo-line");
    expect(idx).toContain("누구와 함께 가세요? <span class=\"picker__hint\">여러 명이면 모두 선택하세요</span>");
    expect(idx).toContain("const initialFamily = computeFamilyPlan(defaultPlace, [\"wheelchair\"], DEFAULT_PLAN);");
    expect(idx).toContain("function renderFamily()");
    expect(idx).toContain("body.innerHTML = familyCardHtml(view);");
    expect(idx).toContain("const r = withCompanionToggled(state.companions, state.plan, c);");
    expect(idx).toContain("const parsedWith = parseCombo(pWith) as C[];");
    expect(idx).toContain("url.searchParams.set(\"with\", state.companions.join(\",\"));");
    expect(idx).toContain("data-plan-toggle");
    // 이전 단일 동행 전환 코드가 남아 있지 않다
    expect(idx).not.toContain("b.dataset.companionBtn === state.companion");
  });

  it("자료 충돌 스포트라이트: 대표 사례 + '두 자료 직접 비교하기' + 다른 사례 + 양쪽 출처·확인일·규칙", () => {
    const c = src("src/components/ConflictSpotlight.astro");
    for (const needle of [
      "data-conflict-root", "data-conflict-open", "두 자료 비교하기", "data-conflict-panel",
      "data-conflict-left-value", "data-conflict-right-value", "data-conflict-left-date", "data-conflict-right-date",
      "data-conflict-left-sources", "data-conflict-right-sources", "data-conflict-rule", "data-conflict-now",
      "data-conflict-case", "data-conflict-heading", "그래서 이렇게 하세요",
      "id=\"conflict-data\"", "jsonForScript(clientCases)",
      "직접 대조한 {audited.length}곳에서 {diffCount}곳의 안내에 차이 또는 추가 확인 사항이 있었습니다",
    ]) expect(c, needle).toContain(needle);
    expect(c).not.toMatch(/70%|틀렸/);
    expect(src("src/components/FamilyCard.astro")).toContain('set:html={familyCardHtml(view)}');
  });

  it("장소 상세: 자료 충돌이 있는 8곳에 결정 안내 블록이 렌더된다", () => {
    const page = src("src/pages/places/[slug].astro");
    expect(page).toContain("conflictsForPlace(p.slug)");
    expect(page).toContain("data-conflict-place");
    expect(page).toContain("그래서 이렇게 하세요.");
    expect(page).toContain("#online-audit");
  });

  it("global.css: 새 요소 스타일이 있고 그라데이션·애니메이션을 쓰지 않는다", () => {
    const css = src("src/styles/global.css");
    for (const cls of [".conflict {", ".conflict__panel[hidden]", ".family {", ".fam-row--conflict", ".plan-opt[aria-pressed=\"true\"]", ".fam-col--resolved", ".fam-col--remaining"]) {
      expect(css, cls).toContain(cls);
    }
    expect(css).not.toContain("gradient(");
    expect(css).not.toContain("@keyframes");
  });
});
