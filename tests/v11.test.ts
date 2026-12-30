import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import placesJson from "../data/release/places.json";
import questionsJson from "../data/release/questions.json";
import snapshotJson from "../data/release/snapshot.json";
import { badgeFor, needsElevatorFor } from "../src/lib/badge";
import { makeInquiry } from "../src/lib/inquiry";
import { placeCategoryLink, placeDetailLink, withCompanion, hasCompanionData } from "../src/lib/data";
import { withBase } from "../src/lib/links";
import type { Place, QuestionRecord, Snapshot } from "../src/lib/types";

const places = placesJson as unknown as Place[];
const questions = questionsJson as unknown as QuestionRecord[];
const snapshot = snapshotJson as unknown as Snapshot;
const bySlug = new Map(places.map((p) => [p.slug, p]));
const P = (slug: string) => bySlug.get(slug)!;

/** GPT 86회차 P0 회귀 테스트 (T01~T15, T20~T21 등) */
describe("P0-1 휠체어 판정·근거 범위 분리", () => {
  it("T01 출입구까지 접근 가능 → 내부 이동은 미확인으로 남는다 (롯데리조트 속초)", () => {
    const p = P("lotte-resort-sokcho");
    expect(p.evidence.entrance.state).toBe("yes");
    expect(p.evidence.approachRoute.state).toBe("yes");
    expect(p.evidence.internalRoute.state).toBe("unknown");
    const a = p.assessments.wheelchair;
    expect(a.badge).toBe("confirmed");
    expect(a.badgeLabel).toBe("자료 확인");
    expect(a.scopeLabel).toBe("출입구·접근로");
    expect(a.headline).toBe("출입구와 접근로 안내가 있어요.");
    expect(a.missing).toContain("객실과 식당까지의 이동 경로");
    expect(a.missing).toContain("휠체어 대여 가능 여부");
  });

  it("T02 엘리베이터 있음 → 모든 층 이용 가능으로 확대하지 않는다", () => {
    const p = P("lotte-resort-sokcho");
    expect(needsElevatorFor(p)).toBe(true);
    expect(p.assessments.wheelchair.missing.join(" ")).not.toContain("모든 구간");
    expect(JSON.stringify(p.assessments)).not.toContain("모든 구간 이용 가능");
  });

  it("해변·공원은 엘리베이터 기록이 없어도 자료 확인이 막히지 않는다 (needsElevatorFor 오작동 수정)", () => {
    for (const slug of ["iho-taeu-beach", "jebudo", "anmok-beach", "achimgoyo-family-zoo", "korean-folk-village"]) {
      const p = P(slug);
      expect(p.evidence.verticalAccess.state).toBe("unknown");
      expect(p.needsVerticalAccess).toBe(false);
      expect(p.assessments.wheelchair.badge).toBe("confirmed");
    }
  });

  it("내부 이동을 확인됨으로 표시하는 장소는 0곳이다", () => {
    for (const p of places) expect(p.evidence.internalRoute.state).toBe("unknown");
  });

  it("배지 공개명 4종이 공개 JSON 전체에서 유지된다", () => {
    for (const p of places) {
      for (const c of ["wheelchair", "stroller", "dog"] as const) {
        expect(["자료 확인", "조건 확인", "추가 확인 필요", "이용 제한"]).toContain(p.assessments[c].badgeLabel);
      }
    }
  });
});

describe("P0-2 문의 문장 사실 엄격화", () => {
  it("T03 동반자 도움 필요에서 계단·턱·경사로를 만들어 내지 않는다 (세미원)", () => {
    const a = P("semiwon").assessments.wheelchair;
    expect(a.inquiry).toContain("정원에서 동반자의 도움이 필요한 구간은 어디인가요?");
    expect(a.inquiry).toContain("혼자 이동할 수 있는 다른 경로도 있을까요?");
    expect(a.inquiry).not.toMatch(/계단|턱|경사로/);
  });

  it("모나용평 문의에 경사로가 없다", () => {
    const a = P("mona-yongpyong").assessments.wheelchair;
    expect(a.inquiry).toBe("안녕하세요. 휠체어를 이용하는 가족과 숙박하려고 합니다. 휠체어로 이동하기 어려운 구간이 있을까요? 있다면 이용할 수 있는 다른 경로도 알려주세요.");
    expect(a.inquiry).not.toContain("경사로");
  });

  it("T04 휠체어 한 대만 가능한 폭 → 폭 관련 문의를 만든다 (부산 송도해수욕장)", () => {
    const a = P("songdo-beach-busan").assessments.wheelchair;
    expect(a.inquiry).toContain("폭");
    expect(a.restrictions.join(" ")).toContain("1대만 가능한 폭");
  });

  it("T11 미확인 핵심 조건이 문의 문장에 우선 반영된다 (휠체어 대여)", () => {
    expect(P("lotte-resort-sokcho").assessments.wheelchair.inquiry).toContain("휠체어 대여도 가능한지 궁금합니다.");
  });

  it("T12 모든 문의 문장에 빈칸 괄호 템플릿이 없다", () => {
    for (const p of places) {
      for (const c of ["wheelchair", "stroller", "dog"] as const) {
        const q = p.assessments[c].inquiry;
        expect(q).not.toContain("(체중");
        expect(q).not.toContain("견종)");
        expect(q).not.toContain("…");
        expect(q).not.toContain("경사로");
      }
    }
  });

  it("conditional 문장에서 장애물을 단정하는 문의는 0건이다", () => {
    const assertObstacle = /(경사로|계단|턱|단차|모래)[^.?]{0,12}(있다고|있던데|있으며|있으나|있어서)/;
    for (const p of places) {
      for (const c of ["wheelchair", "stroller", "dog"] as const) {
        expect(assertObstacle.test(p.assessments[c].inquiry)).toBe(false);
      }
    }
  });
});

describe("P0-3 후보 분모·excluded", () => {
  it("T13 브랜드·지역 제외는 미대조와 별도 상태로 분리된다", () => {
    const ex = questions.flatMap((q) => q.candidates.filter((c) => c.status === "excluded"));
    expect(new Set(ex.map((c) => c.entitySlug)).size).toBe(24);
    for (const c of ex) expect(c.reason).toBeTruthy();
    const petQ = questions.find((q) => q.slug === "accommodations-best-pet-friendly")!;
    expect(petQ.candidateEntityCount).toBe(10);
    expect(petQ.excludedCount).toBe(1);
    expect(petQ.comparisonTargetCount).toBe(9);
    expect(petQ.publishedCount).toBe(0);
  });

  it("모든 질문에서 원본 = 제외 + 대조, 대조 = 공개 + 검토 + 미대조", () => {
    for (const q of questions) {
      expect(q.candidateEntityCount).toBe(q.excludedCount + q.comparisonTargetCount);
      expect(q.comparisonTargetCount).toBe(q.publishedCount + q.reviewCount + q.unmatchedCount);
    }
  });

  it("발견 ③은 유모차 대여 18곳과 통행 안내 공백을 말한다", () => {
    const f = JSON.parse(readFileSync("data/release/findings.json", "utf8")).findings.find((x: { id: string }) => x.id === "stroller-rental-gap");
    expect(f.numerator).toBe(18);
    expect(f.denominator).toBe(18);
    expect(f.sentence).toBe("유모차 대여 안내가 있는 18곳 모두에서 공공자료의 '접근로' 항목에 유모차 통행 조건이 별도로 명시되지 않았습니다.");
    expect(f.definition).toContain("unknown");
  });
});

describe("P0-4 중요 제한 조건 무생략", () => {
  it("T08 서울식물원: 실내·온실주제원 제한이 가장 먼저 온다", () => {
    const a = P("seoul-botanic-park").assessments.dog;
    expect(a.restrictions[0]).toContain("실내 및 온실주제원");
    expect(a.restrictions[0]).toContain("제한");
    expect(a.badge).toBe("partial");
    expect(a.badgeLabel).toBe("조건 확인");
    expect(a.headline).toBe("동반 가능한 구역과 조건이 정해져 있어요.");
  });

  it("T09 카멜리아힐 8kg 이하 조건이 그대로 노출된다", () => {
    const a = P("camellia-hill").assessments.dog;
    expect(a.restrictions.join(" ")).toContain("8kg 이하");
  });

  it("해변 입수 제한·대형견 조건·모래 단차·흙길이 제한 목록에 있다", () => {
    expect(P("daecheon-beach").assessments.dog.restrictions.join(" ")).toContain("일반 해변 구역에서는 반려견이 물에 들어갈 수 없어요.");
    expect(P("anmok-beach").assessments.dog.restrictions.join(" ")).toContain("입수");
    expect(P("jungmun-saekdal-beach").assessments.wheelchair.restrictions.join(" ")).toMatch(/모래|단차/);
    expect(P("naksan-park").assessments.wheelchair.restrictions.join(" ")).toContain("흙길");
  });

  it("제한 문장에는 생략(…)이 없다", () => {
    for (const p of places) {
      for (const c of ["wheelchair", "stroller", "dog"] as const) {
        for (const r of p.assessments[c].restrictions) expect(r).not.toContain("…");
      }
    }
  });
});

describe("P0-5 동행 전환·링크·ICS 정합성", () => {
  it("동행을 바꿔도 장소 slug는 그대로 두고, 자료 없음은 has 플래그로 알린다", () => {
    const p = P("lotte-resort-sokcho");
    expect(hasCompanionData(p, "wheelchair")).toBe(true);
    expect(hasCompanionData(p, "dog")).toBe(false);
    expect(p.assessments.dog.badge).toBe("unknown");
    expect(p.assessments.dog.headline).toContain("확인하지 못했어요");
  });

  it("상세·카테고리 링크에 ?with= 가 유지된다", () => {
    const p = P("seoul-botanic-park");
    expect(placeDetailLink(p, "dog")).toContain("?with=dog");
    expect(placeCategoryLink(p, "dog")).toContain("?with=dog");
    expect(withCompanion("/x/", "stroller")).toBe("/x/?with=stroller");
    expect(withCompanion("/x/?a=1", "dog")).toBe("/x/?a=1&with=dog");
  });

  it("T20 ICS는 스냅샷의 측정 주·방법론을 동적으로 쓰고 하드코딩이 없다", () => {
    const src = readFileSync("src/pages/index.astro", "utf8");
    expect(src).not.toContain('weekStart: "2026-12-20"');
    expect(src).not.toMatch(/methodologyVersion: "7\.2"/);
    expect(src).toContain("weekStart: DATA.weekStart");
    expect(src).toContain("methodologyVersion: DATA.methodologyVersion");
    expect(snapshot.weekStart).toBe("2026-12-20");
  });

  it("홈 화면은 동행을 바꿔도 장소를 유지한다 (자동으로 다른 장소로 옮기지 않는다)", () => {
    const src = readFileSync("src/pages/index.astro", "utf8");
    expect(src).not.toContain("state.slug = DATA.defaultSlug[c]");
    expect(src).toContain("data-goto-other");
  });
});

describe("P0-6 홈페이지 URL·base 경로", () => {
  it("T21 비정상 홈페이지 문자열을 정리한다", () => {
    expect(P("naksan-park").homepage).toBe("");
    expect(P("naksan-park").homepageVerified).toBe(false);
    expect(P("hiker-ground").homepage).toBe("http://hikr.visitkorea.or.kr/");
    expect(P("anmok-beach").homepage).toBe("https://visitgangneung.net/");
    for (const p of places) {
      if (p.homepage) expect(p.homepage).toMatch(/^https?:\/\/[\x21-\x7e]+$/);
    }
  });

  it("withBase은 기본 루트에서 경로를 그대로 두고, base가 있으면 앞에 붙인다", () => {
    expect(withBase("/places/x/")).toBe("/places/x/");
    expect(withBase("/")).toBe("/");
  });
});
