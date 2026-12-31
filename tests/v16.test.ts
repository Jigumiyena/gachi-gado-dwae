import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import placesJson from "../data/release/places.json";
import { auditActionSummary } from "../src/lib/actionChange";
import {
  comboDistribution,
  comboListHtml,
  comboSummaryText,
  comboWarnings,
  filterComboItems,
  toggleEffectSummary,
} from "../src/lib/comboWarnings";
import type { FamilyPlace } from "../src/lib/family";
import type { Companion, Place } from "../src/lib/types";
import { ZONE_GUIDES, petZoneSummary, placeSourceText } from "../src/lib/zoneGuide";

const places = placesJson as unknown as Place[];
const familyPlaces = places as unknown as FamilyPlace[];
const names: Record<string, string> = Object.fromEntries(places.map((p) => [p.slug, p.name]));
const locs: Record<string, string> = Object.fromEntries(places.map((p) => [p.slug, "지역"]));
const src = (p: string) => readFileSync(p, "utf8");

describe("v1.6 추가 계산 ①. 자료 대조로 행동이 바뀌는 곳 (대표 10곳)", () => {
  const s = auditActionSummary(places);

  it("10곳 중 차이 7곳 · 준비물·대여 4곳 · 방문·숙소 3곳 · 확인 전화 3곳을 데이터에서 계산한다", () => {
    expect(s.audited).toBe(10);
    expect(s.diff).toBe(7);
    expect(s.supplies.count).toBe(4);
    expect(s.supplies.total).toBe(10);
    expect(s.supplies.slugs.sort()).toEqual(
      ["gyeonggi-childrens-museum", "legoland-korea-resort", "lotte-resort-sokcho", "mmca-seoul"].sort(),
    );
    expect(s.visit.count).toBe(3);
    expect(s.visit.slugs.sort()).toEqual(["daecheon-beach", "korean-folk-village", "lotte-resort-sokcho"].sort());
    expect(s.call.count).toBe(3);
    expect(s.call.slugs.sort()).toEqual(["gyeonggi-childrens-museum", "mmca-seoul", "songdo-beach-busan"].sort());
    expect(s.call.phones.sort()).toEqual(["02-3701-9500", "031-270-8600", "051-240-4000"].sort());
  });

  it("세 가지 중 하나 이상에 해당하는 곳은 자료 차이가 있던 7곳과 같고, 겹치는 곳을 따로 센다", () => {
    expect(s.union).toBe(7);
    expect(s.overlaps.map((o) => o.slug).sort()).toEqual(
      ["gyeonggi-childrens-museum", "lotte-resort-sokcho", "mmca-seoul"].sort(),
    );
    for (const o of s.overlaps) expect(o.labels.length).toBe(2);
  });

  it("각 숫자의 근거가 데이터 원문에 있다 (전화번호 · 대여 충돌)", () => {
    for (const ph of s.call.phones) {
      const auditText = places
        .filter((p) => p.onlineAudit)
        .map((p) => JSON.stringify(p.onlineAudit))
        .join(" ");
      expect(auditText.replace(/\\u002d/g, "-")).toContain(ph);
    }
    // 대여 충돌로 분류한 4곳 모두 검수된 대여 관련 차이 항목이 있다
    for (const slug of s.supplies.slugs) {
      const p = places.find((x) => x.slug === slug)!;
      const diffItems = p.onlineAudit!.items.filter((i) => i.diff).map((i) => `${i.label} ${i.text}`).join(" ");
      expect(diffItems, slug).toMatch(/대여|유모차|휠체어/);
    }
  });

  it("과장 문구를 쓰지 않는다", () => {
    const all = JSON.stringify(s);
    expect(all).not.toMatch(/70%|틀렸|오류율/);
  });
});

describe("v1.6 추가 계산 ②. 210조합 우선 경고 배지·필터", () => {
  it("조합 7가지의 충돌·제한·추가 확인만 수를 계산한다 (30곳 × 7조합 = 210)", () => {
    const expected: Record<string, [number, number, number]> = {
      wheelchair: [3, 7, 20],
      stroller: [3, 2, 25],
      "wheelchair+stroller": [4, 7, 19],
      dog: [5, 3, 22],
      "wheelchair+dog": [7, 9, 16],
      "stroller+dog": [7, 4, 19],
      "wheelchair+stroller+dog": [8, 9, 15],
    };
    for (const [key, [c, l, k]] of Object.entries(expected)) {
      const combo = key.split("+") as Companion[];
      const s = comboWarnings(familyPlaces, combo, names);
      expect([s.conflict, s.limit, s.checkOnly], key).toEqual([c, l, k]);
      expect(s.total, key).toBe(30);
      expect(s.ok, key).toBe(0);
      expect(s.comboKey, key).toBe(key);
      expect(s.items, key).toHaveLength(30);
    }
  });

  it("210개 조합 전체 분포: 충돌 37 · 제한 41(둘 다 4) · 추가 확인만 136 · 확인 항목 없음 0", () => {
    const d = comboDistribution(familyPlaces, names);
    expect(d.total).toBe(210);
    expect(d.conflict).toBe(37);
    expect(d.limit).toBe(41);
    expect(d.both).toBe(4);
    expect(d.checkOnly).toBe(136);
    expect(d.ok).toBe(0);
    // 겹침을 빼면 210개 조합을 빠짐없이 나눈다
    expect(d.conflict + d.limit - d.both + d.checkOnly + d.ok).toBe(d.total);
  });

  it("목록은 충돌 → 제한 → 추가 확인만 순서로 정렬하고, 추천 목적 충돌은 배지를 구분한다", () => {
    const s = comboWarnings(familyPlaces, ["wheelchair", "stroller", "dog"], names);
    const rank = { conflict: 0, limit: 1, check: 2, ok: 3 } as const;
    for (let i = 1; i < s.items.length; i++) {
      expect(rank[s.items[i].kind]).toBeGreaterThanOrEqual(rank[s.items[i - 1].kind]);
    }
    const first = s.items.slice(0, s.conflict);
    expect(first.every((w) => w.kind === "conflict")).toBe(true);
    const botanic = s.items.find((w) => w.slug === "seoul-botanic-park")!;
    expect(botanic.kind).toBe("conflict");
    expect(botanic.badge).toBe("추천·제한 충돌");
    const museum = s.items.find((w) => w.slug === "gyeonggi-childrens-museum")!;
    expect(museum.badge).toBe("자료 충돌");
  });

  it("필터: 충돌 있는 곳만 / 제한 있는 곳만 / 전체", () => {
    const s = comboWarnings(familyPlaces, ["wheelchair", "stroller"], names);
    const conflicts = filterComboItems(s, "conflict");
    const limits = filterComboItems(s, "limit");
    expect(conflicts).toHaveLength(s.conflict);
    expect(limits).toHaveLength(s.limit);
    expect(conflicts.every((w) => w.conflicts > 0)).toBe(true);
    expect(limits.every((w) => w.limits > 0)).toBe(true);
    expect(filterComboItems(s, "all")).toHaveLength(30);
    // 충돌과 제한이 함께 있는 곳은 두 필터에 모두 나온다
    const both = s.items.filter((w) => w.conflicts > 0 && w.limits > 0);
    for (const b of both) {
      expect(conflicts.some((w) => w.slug === b.slug)).toBe(true);
      expect(limits.some((w) => w.slug === b.slug)).toBe(true);
    }
  });

  it("목록 HTML: 항목마다 배지·선택 버튼이 있고, 현재 장소를 표시하며, 값을 이스케이프한다", () => {
    const s = comboWarnings(familyPlaces, ["wheelchair", "stroller"], names);
    const html = comboListHtml(s, "conflict", "gyeonggi-childrens-museum", locs);
    expect(html).not.toMatch(/undefined|NaN/);
    expect((html.match(/data-select-place=/g) ?? []).length).toBe(s.conflict);
    expect(html).toContain('data-warn-kind="conflict"');
    expect(html).toContain("combo-place__badge--conflict");
    expect(html).toContain('aria-current="true"');
    expect(html).toContain("자료 충돌");
    expect(comboSummaryText(s)).toBe(`휠체어 + 유모차 · 공개 30곳 중 자료 충돌 ${s.conflict}곳 · 이용 제한 ${s.limit}곳 · 추가 확인만 ${s.checkOnly}곳`);
    // 없는 필터 결과는 빈 안내
    const fake = { ...s, items: [] };
    expect(comboListHtml(fake, "conflict", "x", locs)).toContain("이 필터에 해당하는 곳이 없어요");
    // 이스케이프
    const evil = { ...s, items: [{ slug: "x", name: "<img src=x onerror=alert(1)>", kind: "conflict" as const, badge: "자료 충돌", conflicts: 1, limits: 0, checks: 0 }] };
    expect(comboListHtml(evil, "all", "x", {})).not.toContain("<img");
    expect(comboListHtml(evil, "all", "x", {})).toContain("&lt;img");
  });
});

describe("v1.6 추가 계산 ③. 조건 바꿔 보기 토글의 실효 분포 (210조합)", () => {
  const t = toggleEffectSummary(familyPlaces);

  it("현장 대여↔직접 준비 56조합(모두 해결) · 반려견 미동행 90조합 · 날씨 4조합(서울식물원)", () => {
    expect(t.places).toBe(30);
    expect(t.combos).toBe(210);
    expect(t.rental).toEqual({ combos: 56, resolved: 56 });
    expect(t.dog).toEqual({ combos: 90, resolved: 90 });
    expect(t.weather.combos).toBe(4);
    expect(t.weather.resolved).toBe(4);
    expect(t.weather.placeSlugs).toEqual(["seoul-botanic-park"]);
  });
});

describe("v1.6 추가 계산 ④. 구역별 반려견 동반 O/X 표", () => {
  const z = petZoneSummary(places);

  it("반려견 자료 7곳 중 일부 구역 조건 4곳(대천·서울식물원·이호테우·안목)", () => {
    expect(z.petPlaces).toBe(7);
    expect(z.partial).toBe(4);
    expect(z.indoorRestricted).toBe(1);
    expect(z.guideSlugs.sort()).toEqual(["anmok-beach", "daecheon-beach", "iho-taeu-beach", "seoul-botanic-park"].sort());
    expect(ZONE_GUIDES.map((g) => g.slug).sort()).toEqual(z.guideSlugs.sort());
  });

  it("모든 행의 quotes 가 해당 장소 데이터 원문에 그대로 있다 (지어낸 사실 0)", () => {
    for (const g of ZONE_GUIDES) {
      const p = places.find((x) => x.slug === g.slug)!;
      const text = placeSourceText(p);
      expect(p.assessments.dog.scopeLabel).toBe(g.scopeLabel);
      expect(g.rows.length).toBeGreaterThanOrEqual(2);
      for (const r of g.rows) {
        expect(r.quotes.length, `${g.slug}/${r.zone}`).toBeGreaterThanOrEqual(1);
        for (const q of r.quotes) expect(text.includes(q), `${g.slug}: ${q}`).toBe(true);
        expect(r.note.length).toBeGreaterThan(5);
      }
      for (const q of g.limitQuotes ?? []) expect(text.includes(q), `${g.slug}: ${q}`).toBe(true);
    }
  });

  it("구역 표에 허위·보장 표현이 없다", () => {
    const all = JSON.stringify(ZONE_GUIDES);
    expect(all).not.toMatch(/무조건|100%|완전 자유|어디든/);
  });
});

describe("v1.6. 화면 연결", () => {
  it("홈: 조합 경고 요약·필터 버튼·목록·행동 변화 한 줄", () => {
    const idx = src("src/pages/index.astro");
    for (const needle of [
      "data-combo-warn-line",
      "data-combo-summary",
      "data-combo-filter",
      "data-combo-places",
      'data-list-filter="all"',
      'data-list-filter="conflict"',
      'data-list-filter="limit"',
      "충돌 있는 곳만",
      "제한 있는 곳만",
      "data-select-place",
      "data-action-change-line",
      "import { comboListHtml, comboSummaryText, comboWarnings } from \"../lib/comboWarnings\";",
      "const initialWarnings = comboWarnings(familyPlaces, [\"wheelchair\"], placeNames);",
      "function renderComboList()",
      "comboWarnings(FAMILY_PLACES, state.companions, PLACE_NAMES)",
      "listEl.innerHTML = comboListHtml(sum, listFilter, state.slug, PLACE_LOCS);",
      "auditActionSummary(places)",
      "withBase(\"/findings/#action-change\")",
    ]) expect(idx, needle).toContain(needle);
  });

  it("발견 페이지: 행동 변화 집계 · 토글 실효 분포 · 구역별 O/X 표", () => {
    const f = src("src/pages/findings.astro");
    for (const needle of [
      'id="action-change"',
      'id="toggle-effect"',
      'id="pet-zones"',
      "auditActionSummary(places)",
      "toggleEffectSummary(familyPlaces)",
      "comboDistribution(familyPlaces, placeNames)",
      "petZoneSummary(places)",
      "ZONE_GUIDES.map",
      "무작위 표본이 아닙니다",
      "action.call.phones",
      "data-zone-table",
    ]) expect(f, needle).toContain(needle);
  });

  it("global.css: 새 요소 스타일이 있고 그라데이션·애니메이션을 쓰지 않는다", () => {
    const css = src("src/styles/global.css");
    for (const cls of [".combo-list ", ".combo-filter", ".filter-btn", ".combo-place__badge", ".combo-place__btn", ".zone-table", ".action-change__num", ".toggle-fx"]) {
      expect(css, cls).toContain(cls);
    }
    expect(css).not.toContain("gradient(");
    expect(css).not.toContain("@keyframes");
  });
});
