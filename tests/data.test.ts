import { describe, expect, it } from "vitest";
import snapshot from "../data/release/snapshot.json";
import places from "../data/release/places.json";
import questions from "../data/release/questions.json";
import categories from "../data/release/categories.json";
import findings from "../data/release/findings.json";
import type { CategoryRecord, Finding, Place, QuestionRecord, Snapshot } from "../src/lib/types";

const snap = snapshot as unknown as Snapshot;
const all = places as unknown as Place[];
const qs = questions as unknown as QuestionRecord[];
const cats = categories as unknown as CategoryRecord[];
const fs = (findings as unknown as { findings: Finding[] }).findings;

/**
 * 최신 스냅샷 무결성 테스트 — 특정 주차의 수치(30곳·97곳 등)를 고정하지 않고 구조·정합성 불변식만 검사한다.
 * 고정된 v7.2 스냅샷 수치는 tests/snapshot-v72.test.ts 에 따로 둔다 (GPT 86회차 P0-6 D).
 */
describe("release 데이터 무결성 (불변식)", () => {
  it("스냅샷: 측정 주·버전이 형식에 맞고 건수가 서로 맞는다", () => {
    expect(snap.weekStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typeof snap.methodologyVersion).toBe("string");
    expect(snap.selectedQuestionSlugs.length).toBe(qs.length);
    expect(qs.map((q) => q.slug).sort()).toEqual([...snap.selectedQuestionSlugs].sort());
    expect(snap.counts.gradeA).toBe(all.length);
    expect(snap.counts.gradeA + snap.counts.gradeB + snap.counts.gradeC + snap.counts.gradeD).toBe(snap.counts.domesticCandidates);
    expect(snap.counts.publishedPlaces).toBe(all.length);
    expect(snap.validResponseCount).toBe(qs.reduce((n, q) => n + q.okResponseCount, 0));
    expect(snap.collectedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(snap.nextVerificationDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("모든 질문이 같은 측정 주·방법론 버전이고, 후보 분모가 맞는다", () => {
    for (const q of qs) {
      expect(q.weekStart).toBe(snap.weekStart);
      expect(q.methodologyVersion).toBe(snap.methodologyVersion);
      expect(q.okResponseCount).toBe(q.responseCount);
      expect(q.candidates).toHaveLength(q.candidateEntityCount);
      expect(q.candidateEntityCount).toBe(q.excludedCount + q.comparisonTargetCount);
      expect(q.comparisonTargetCount).toBe(q.publishedCount + q.reviewCount + q.unmatchedCount);
      expect(q.publishedCount).toBe(q.publishedPlaceSlugs.length);
      expect(q.excludedCount).toBe(q.candidates.filter((c) => c.status === "excluded").length);
      expect(q.reviewCount).toBe(q.candidates.filter((c) => c.status === "review").length);
      expect(q.unmatchedCount).toBe(q.candidates.filter((c) => c.status === "unmatched").length);
      for (const c of q.candidates) {
        if (c.status === "published") expect(all.some((p) => p.slug === c.slug)).toBe(true);
        if (c.status === "review") expect(["B", "C"]).toContain(c.grade);
        if (c.status === "excluded") expect(c.reason && c.reason.length > 0).toBe(true);
      }
      for (const s of q.publishedPlaceSlugs) {
        expect(all.some((p) => p.slug === s)).toBe(true);
      }
    }
    // 공개 장소의 질문 언급은 모두 questions.json에 존재한다
    for (const p of all) {
      for (const m of p.genrank.questionMentions) {
        expect(qs.some((q) => q.slug === m.questionSlug)).toBe(true);
        expect(m.bestRank).toBeGreaterThanOrEqual(1);
        expect(m.bestRank).toBeLessThanOrEqual(3);
      }
    }
  });

  it("지역명·브랜드 제외 대상은 미대조와 따로 셈한다", () => {
    const excluded = qs.flatMap((q) => q.candidates.filter((c) => c.status === "excluded"));
    expect(excluded.length).toBeGreaterThan(0);
    // 제외 대상이 하나라도 있는 질문은 excludedCount > 0 이어야 한다
    for (const q of qs) {
      const n = q.candidates.filter((c) => c.status === "excluded").length;
      expect(n).toBe(q.excludedCount);
    }
    // 제외 대상 slug는 공개 장소가 될 수 없다
    for (const c of excluded) expect(all.some((p) => p.slug === c.slug)).toBe(false);
  });

  it("카테고리 질문·장소 연결과 원문 링크가 유효하다", () => {
    expect(cats.length).toBeGreaterThan(0);
    for (const c of cats) {
      expect(c.questions.length).toBeGreaterThan(0);
      expect(c.url).toBe(`https://www.genrank.com/ko-kr/c/${c.key}`);
      for (const s of c.placeSlugs) expect(all.some((p) => p.slug === s)).toBe(true);
      for (const q of c.questions) expect(qs.some((x) => x.slug === q)).toBe(true);
    }
  });

  it("발견 5종의 분모 범위·분모·분자가 서로 맞는다", () => {
    expect(fs).toHaveLength(5);
    expect(fs.map((f) => f.id)).toEqual(["entrance-coverage", "rental-route-gap", "stroller-rental-gap", "pet-conditions", "ai-context-gap"]);
    for (const f of fs) {
      expect(f.denominator).toBeGreaterThan(0);
      expect(f.numerator).toBeGreaterThanOrEqual(0);
      expect(f.numerator).toBeLessThanOrEqual(f.denominator);
      expect(f.placeSlugs).toHaveLength(f.numerator);
      expect(f.scope.length).toBeGreaterThan(0);
      expect(f.sentence).toContain(String(f.numerator));
      expect(f.sentence).toContain(String(f.denominator));
      for (const s of f.placeSlugs) expect(all.some((p) => p.slug === s)).toBe(true);
    }
  });

  it("모든 공개 장소에 출처·근거·문의 문장·확인 범위가 있다", () => {
    for (const p of all) {
      expect(p.sources.weekStart).toBe(snap.weekStart);
      expect(p.sources.methodologyVersion).toBe(snap.methodologyVersion);
      expect(p.genrank.entityUrl).toContain("genrank.com/ko-kr/e/");
      expect(p.tour.withContentId).toMatch(/^\d+$/);
      // 내부 이동 경로는 공공자료에 없으므로 항상 unknown
      expect(p.evidence.internalRoute.state).toBe("unknown");
      for (const c of ["wheelchair", "stroller", "dog"] as const) {
        const a = p.assessments[c];
        expect(a.inquiry.length).toBeGreaterThan(20);
        expect(a.note).toContain("보증하지 않습니다");
        expect(["자료 확인", "조건 확인", "추가 확인 필요", "이용 제한"]).toContain(a.badgeLabel);
        for (const r of a.restrictions) expect(r).not.toContain("…");
      }
    }
  });

  it("홈페이지 주소는 비어 있거나 정상적인 절대 URL만 남긴다", () => {
    for (const p of all) {
      if (p.homepage) {
        expect(p.homepage).toMatch(/^https?:\/\/[\x21-\x7e]+$/);
        expect(p.homepageVerified).toBe(true);
      } else {
        expect(p.homepageVerified).toBe(false);
      }
    }
  });
});
