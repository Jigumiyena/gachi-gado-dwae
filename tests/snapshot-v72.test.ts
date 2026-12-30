import { describe, expect, it } from "vitest";
import snapshot from "../data/release/snapshot.json";
import places from "../data/release/places.json";
import questions from "../data/release/questions.json";
import findings from "../data/release/findings.json";
import type { Finding, Place, QuestionRecord, Snapshot } from "../src/lib/types";

const snap = snapshot as unknown as Snapshot;
const all = places as unknown as Place[];
const qs = questions as unknown as QuestionRecord[];
const fs = (findings as unknown as { findings: Finding[] }).findings;

/**
 * 고정 스냅샷(v7.2 · 2026-12-20 측정 주) 회귀 기준.
 * 데이터를 갱신하면 이 파일만 새 스냅샷 값으로 교체하고, tests/data.test.ts 의 불변식 테스트는 그대로 둔다.
 */
describe("고정 스냅샷 v7.2 (2026-12-20 측정 주)", () => {
  it("스냅샷 수치", () => {
    expect(snap.weekStart).toBe("2026-12-20");
    expect(snap.methodologyVersion).toBe("7.2");
    expect(snap.selectedQuestionSlugs).toHaveLength(13);
    expect(snap.counts.domesticCandidates).toBe(132);
    expect(snap.counts.gradeA).toBe(30);
    expect(snap.counts.gradeB).toBe(3);
    expect(snap.counts.gradeC).toBe(2);
    expect(snap.counts.gradeD).toBe(97);
    expect(snap.counts.publishedPlaces).toBe(30);
    expect(snap.validResponseCount).toBe(78);
    expect(snap.counts.petMatchedPlaces).toBe(7);
    expect(snap.counts.strollerRentalPlaces).toBe(18);
  });

  it("애견 동반 숙소 질문 분모: 원본 10 = 제외 1 + 대조 9, 공개 0", () => {
    const petQ = qs.find((q) => q.slug === "accommodations-best-pet-friendly")!;
    expect(petQ.candidateEntityCount).toBe(10);
    expect(petQ.excludedCount).toBe(1);
    expect(petQ.comparisonTargetCount).toBe(9);
    expect(petQ.publishedPlaceSlugs).toHaveLength(0);
    expect(petQ.publishedCount).toBe(0);
    expect(petQ.candidates.filter((c) => c.status === "excluded")[0].reason).toContain("브랜드");
  });

  it("9개 질문에 제외 대상이 섞여 있고, 전부 excluded 상태로 분리된다", () => {
    const withExcluded = qs.filter((q) => q.excludedCount > 0);
    expect(withExcluded).toHaveLength(9);
    for (const q of withExcluded) {
      for (const c of q.candidates.filter((x) => x.status === "excluded")) {
        expect(c.reason?.length ?? 0).toBeGreaterThan(0);
      }
    }
  });

  it("발견 5종 수치 (v1.1에서 ③ 교체, v1.1.1에서 ⑤ 추가)", () => {
    const byId = Object.fromEntries(fs.map((f) => [f.id, f]));
    expect([byId["entrance-coverage"].numerator, byId["entrance-coverage"].denominator]).toEqual([26, 132]);
    expect([byId["rental-route-gap"].numerator, byId["rental-route-gap"].denominator]).toEqual([8, 20]);
    expect([byId["stroller-rental-gap"].numerator, byId["stroller-rental-gap"].denominator]).toEqual([18, 18]);
    expect([byId["pet-conditions"].numerator, byId["pet-conditions"].denominator]).toEqual([7, 7]);
    expect([byId["ai-context-gap"].numerator, byId["ai-context-gap"].denominator]).toEqual([1, 1]);
    expect(byId["ai-context-gap"].questionSlug).toBe("travel-attractions-best-general-2");
    expect(byId["ai-context-gap"].placeSlugs).toEqual(["seoul-botanic-park"]);
    expect(byId["companion-difference"]).toBeUndefined();
  });

  it("v1.1 배지 분포: 휠체어 자료 확인 19 · 조건 확인 10 · 추가 확인 필요 1 / 유모차 전부 추가 확인 필요 / 반려견 조건 확인 7", () => {
    const count = (c: "wheelchair" | "stroller" | "dog", b: string) => all.filter((p) => p.assessments[c].badge === b).length;
    expect(count("wheelchair", "confirmed")).toBe(19);
    expect(count("wheelchair", "partial")).toBe(10);
    expect(count("wheelchair", "unknown")).toBe(1);
    expect(count("stroller", "unknown")).toBe(30);
    expect(count("dog", "partial")).toBe(7);
    expect(count("dog", "unknown")).toBe(23);
  });
});
