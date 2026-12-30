import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import placesJson from "../data/release/places.json";
import questionsJson from "../data/release/questions.json";
import findingsJson from "../data/release/findings.json";
import snapshotJson from "../data/release/snapshot.json";
import {
  HOMEPAGE_LINK_LABEL,
  HOMEPAGE_NONE_TEXT,
  validHomepage,
} from "../src/lib/homepage";
import { INDOOR_QUESTION_SLUG, calculateFindings } from "../src/lib/findings";
import { companionListSummary, hasCompanionData, homeSummary, placeCategory, placesForCompanion } from "../src/lib/data";
import type { Companion, Finding, Place, QuestionRecord, Snapshot } from "../src/lib/types";

const places = placesJson as unknown as Place[];
const questions = questionsJson as unknown as QuestionRecord[];
const snapshot = snapshotJson as unknown as Snapshot;
const findings = (findingsJson as unknown as { findings: Finding[] }).findings;
const COMPANIONS: Companion[] = ["wheelchair", "stroller", "dog"];
const bySlug = new Map(places.map((p) => [p.slug, p]));
const P = (slug: string) => bySlug.get(slug)!;
const src = (path: string) => readFileSync(path, "utf8");

/** GPT 87회차 P0-A~D + 발견 ⑤ 회귀 테스트 (v1.1.1) */

describe("P0-A 장소 전환 시 공식 안내(홈페이지) 링크 일치", () => {
  it("90개 조합(30곳 × 3동행)에서 선택 장소 ↔ 노출 홈페이지가 항상 일치한다", () => {
    let withUrl = 0;
    let withoutUrl = 0;
    const mismatches: string[] = [];
    for (const p of places) {
      for (const c of COMPANIONS) {
        const url = validHomepage(p.homepage, p.homepageVerified);
        const expected = p.homepageVerified && p.homepage ? p.homepage : null;
        if (url !== expected) mismatches.push(`${p.slug}/${c}: ${url} != ${expected}`);
        if (url) withUrl++;
        else withoutUrl++;
      }
    }
    expect(mismatches).toEqual([]);
    expect(withUrl).toBe(22 * 3);
    expect(withoutUrl).toBe(8 * 3);
    // 공개 JSON 실제 집계: 주소 있음 22곳 / 없음 8곳 (GPT 87회차 §5-2)
    expect(places.filter((p) => p.homepageVerified).length).toBe(22);
    expect(places.filter((p) => !p.homepageVerified).map((p) => p.slug).sort()).toEqual([
      "kensington-hotel-pyeongchang",
      "lakai-sandpine",
      "lotte-hotel-world",
      "mona-yongpyong",
      "naksan-park",
      "oak-valley",
      "paradise-city",
      "solbeach-samcheok",
    ]);
  });

  it("PlaceTicket 은 링크와 '없음' 안내를 항상 함께 렌더한다 (조건부 렌더 제거)", () => {
    const ticket = src("src/components/PlaceTicket.astro");
    expect(ticket).not.toContain("place.homepageVerified ? (");
    expect(ticket).toContain('data-field="homepage-wrap"');
    expect(ticket).toContain('data-field="homepage-none"');
    expect(ticket).toContain("hidden={!hp}");
    expect(ticket).toContain("hidden={!!hp}");
    expect(ticket).toContain("HOMEPAGE_NONE_TEXT");
    expect(ticket).toContain("{HOMEPAGE_LINK_LABEL}");
  });

  it("홈 전환 함수는 hp·hpNone 동시 존재 조건을 쓰지 않고 링크·숨김을 함께 바꾼다", () => {
    const idx = src("src/pages/index.astro");
    expect(idx).not.toContain("if (hp && hpNone)");
    expect(idx).toContain("const hpUrl = validHomepage(p.homepage, p.homepageVerified)");
    expect(idx).toContain("if (hpUrl) { hp.href = hpUrl; hp.hidden = false; } else { hp.removeAttribute(\"href\"); hp.hidden = true; }");
    expect(idx).toContain("if (hpWrap) hpWrap.hidden = !hpUrl;");
    expect(idx).toContain("if (hpNone) hpNone.hidden = !!hpUrl;");
    expect(idx).toContain("[data-field='homepage-wrap']");
    expect(idx).toContain("[data-field='homepage-none']");
  });

  it("홈페이지 없음 문구는 '시설에 홈페이지가 없다'고 단정하지 않는다", () => {
    expect(HOMEPAGE_LINK_LABEL).toBe("공공자료에 등록된 홈페이지 열기");
    expect(HOMEPAGE_NONE_TEXT).toContain("바로 열 수 있는 홈페이지 주소를 찾지 못했어요");
    expect(HOMEPAGE_NONE_TEXT).not.toContain("홈페이지 주소가 없어요");
    expect(src("src/components/PlaceTicket.astro")).not.toContain("공식 홈페이지 주소가 없어요");
  });

  it("동행별 목록 → 상세 진입 시 ?with= 를 유지한다", () => {
    const withPage = src("src/pages/with/[companion].astro");
    expect(withPage).toContain("withCompanion(placePath(p.slug), c)");
    expect(withPage).not.toContain("href={placePath(p.slug)}");
  });

  it("카테고리 링크 문구를 현재 장소에 맞춰 갱신한다", () => {
    const idx = src("src/pages/index.astro");
    const sb = src("src/components/SourceBlock.astro");
    expect(idx).toContain('categoryName: cat ? cat.name : ""');
    expect(idx).toContain("catPath.textContent = p.categoryPath ? `${p.categoryName} 모아 보기` : \"\";");
    expect(sb).toContain("placeCategory(place)");
    expect(sb).toContain("{catName} 모아 보기");
    for (const p of places) expect(placeCategory(p)?.name, p.slug).toBeTruthy();
  });
});

describe("P0-B 홈에서 조건부 이용 안내(conditions) 생략 금지", () => {
  it("PlaceTicket·홈 전환 모두 conditions 를 자르지 않는다", () => {
    const ticket = src("src/components/PlaceTicket.astro");
    const idx = src("src/pages/index.astro");
    expect(ticket).toContain("const conditionsShown = a.conditions;");
    expect(ticket).not.toMatch(/conditions\.slice\(/);
    expect(idx).toContain("const cond = a.conditions;");
    expect(idx).not.toMatch(/conditions\.slice\(/);
    for (const f of ["src/components/PlaceTicket.astro", "src/pages/index.astro"]) {
      expect(src(f)).not.toMatch(/restrictions\.slice\(/);
    }
  });

  it("반려견 동반 자료가 있는 7곳은 모두 홈에서 잘리던 3개 이상의 conditions 를 가진다", () => {
    const dogPlaces = places.filter((p) => p.evidence.petAllowed.state !== "unknown");
    expect(dogPlaces).toHaveLength(7);
    for (const p of dogPlaces) expect(p.assessments.dog.conditions.length, p.slug).toBeGreaterThan(2);
    // 대표 사례: 대천해수욕장 펫비치 예외·안전 조건(제한+예외를 한 묶음으로 정리 — v1.2), 서울식물원 실내 제한과 세부 수칙, 안목해변 조건
    const dae = P("daecheon-beach").assessments.dog;
    expect(dae.restrictions.join(" ")).toContain("일반 해변 구역에서는 반려견이 물에 들어갈 수 없어요.");
    expect(dae.conditions.join(" ")).toContain("반려견과의 해수욕은 지정된 펫비치 구역에서만 가능해요.");
    expect(dae.conditions.join(" ")).toContain("견주의 구명조끼 착용");
    expect(dae.conditions.join(" ")).toContain("안내소 등록");
    expect(dae.conditions.length).toBe(5);
    const bot = P("seoul-botanic-park").assessments.dog;
    expect(bot.restrictions[0]).toContain("실내 및 온실주제원");
    expect(bot.conditions.length).toBe(5);
    const anmok = P("anmok-beach").assessments.dog;
    expect(anmok.restrictions.join(" ")).toContain("대형견");
    expect(anmok.restrictions.join(" ")).toContain("입수");
    expect(anmok.conditions.length).toBe(6);
  });
});

describe("P0-C 문의 문장의 숨은 허위 전제 제거", () => {
  it("카멜리아힐: 체중 8kg 초과 예외를 전제하지 않는다", () => {
    const q = P("camellia-hill").assessments.dog.inquiry;
    expect(q).toBe("안녕하세요. 반려견은 체중 8kg 이하만 동반할 수 있다고 안내되어 있습니다. 방문 예정일에도 같은 기준이 적용되나요? 함께 들어갈 수 없는 구역이 있다면 알려주세요.");
    expect(q).not.toContain("체중 조건을 넘는");
  });

  it("이호테우해변·안목해변: 입수 제한 해변에서 물놀이 가능 구역을 묻지 않는다", () => {
    const expected = "안녕하세요. 반려견과 방문하려고 합니다. 반려견은 물에 들어갈 수 없다고 안내되어 있는데, 함께 산책할 수 있는 구역과 지켜야 할 수칙을 알려주실 수 있을까요?";
    for (const slug of ["iho-taeu-beach", "anmok-beach"]) {
      const q = P(slug).assessments.dog.inquiry;
      expect(q).toContain(expected);
      expect(q).not.toContain("물놀이");
      expect(q).not.toContain("펫비치");
    }
    // 안목해변은 원문의 개장 시 제한 안내도 묻는다
    expect(P("anmok-beach").assessments.dog.inquiry).toContain("방문 예정일에 입장이 제한되지는 않는지도 궁금합니다.");
    expect(P("iho-taeu-beach").assessments.dog.inquiry).toBe(expected);
  });

  it("대천해수욕장: 원문에 적힌 펫비치 예외만 한 묶음 문장으로 묻는다 (v1.2)", () => {
    const q = P("daecheon-beach").assessments.dog.inquiry;
    expect(q).toBe("안녕하세요. 반려견과 방문하려고 합니다. 일반 해변 구역에서는 반려견이 물에 들어갈 수 없고, 지정된 펫비치 구역에서만 해수욕할 수 있다고 안내되어 있습니다. 방문 예정일의 펫비치 운영 여부와 안내소 등록 절차, 필요한 안전장비를 알려주실 수 있을까요?");
    expect(P("daecheon-beach").assessments.dog.missing).toEqual(["펫비치 운영 여부와 등록·안전 조건"]);
  });

  it("서울식물원: 실내와 온실주제원 제한을 원문대로 인용한다", () => {
    const q = P("seoul-botanic-park").assessments.dog.inquiry;
    expect(q).toBe("안녕하세요. 반려견과 방문하려고 합니다. 실내와 온실주제원은 반려견 동반이 제한된다고 안내되어 있는데, 현재 함께 이용할 수 있는 야외 구역과 주의사항을 알려주실 수 있을까요?");
  });

  it("낙산공원 휠체어: 흙길 구간 통행 가능 여부를 묻는다", () => {
    expect(P("naksan-park").assessments.wheelchair.inquiry).toBe("안녕하세요. 휠체어를 이용하는 가족과 방문하려고 합니다. 흙길로 안내된 구간을 휠체어로 이동할 수 있을까요? 이동이 어려운 경우 이용할 수 있는 다른 경로가 있는지도 궁금합니다.");
  });

  it("90건 전수 스캔: 원문 근거 없는 추론·전제 0건", () => {
    const obstacleAssert = /(경사로|계단|턱|단차|모래)[^.?]{0,12}(있다고|있던데|있으며|있으나|있어서)/;
    const hits: string[] = [];
    for (const p of places) {
      for (const c of COMPANIONS) {
        const q = p.assessments[c].inquiry;
        const petText = p.evidence.petConditions.text ?? "";
        if (obstacleAssert.test(q)) hits.push(`${p.slug}/${c}: 장애물 단정`);
        if (q.includes("경사로") || q.includes("…") || q.includes("(체중")) hits.push(`${p.slug}/${c}: 금지 문구`);
        if (q.includes("체중 조건을 넘는")) hits.push(`${p.slug}/${c}: 체중 초과 예외 전제`);
        if (q.includes("물놀이") && !petText.includes("펫비치")) hits.push(`${p.slug}/${c}: 물놀이 구역 전제`);
        if (q.includes("펫비치") && !(petText.includes("펫비치") && (petText.includes("구명조끼") || petText.includes("펫비치 구역 내에서만")))) hits.push(`${p.slug}/${c}: 펫비치 예외 전제`);
      }
    }
    expect(hits).toEqual([]);
  });
});

describe("P0-D 분모 논리 모순 해소 · 발견 ③ 정의 보완", () => {
  it("휠체어 목록 요약은 출입구 26곳과 접근로 포함 29곳을 분리해 설명한다", () => {
    const s = companionListSummary("wheelchair");
    expect(s).toContain("국내 여행지 후보 132곳 중 26곳에서 출입구 안내를 찾았어요.");
    expect(s).toContain("접근로 안내만 있는 3곳까지 포함하면 아래에서 29곳의 이동 정보를 살펴볼 수 있어요.");
    expect(s).not.toMatch(/이 중[^.]{0,40}29곳/);
    expect(placesForCompanion("wheelchair")).toHaveLength(29);
    expect(places.filter((p) => ["yes", "conditional"].includes(p.evidence.entrance.state))).toHaveLength(26);
    expect(places.filter((p) => hasCompanionData(p, "wheelchair"))).toHaveLength(29);
    const withPage = src("src/pages/with/[companion].astro");
    expect(withPage).toContain("companionListSummary(c)");
    expect(withPage).not.toContain("이 중 휠체어 기준으로 자세히 판정된 곳은");
  });

  it("유모차 목록 요약은 대여 18곳+수유실 1곳=19곳을 밝히고 '전혀 없다'고 하지 않는다 (v1.2 문구)", () => {
    const s = companionListSummary("stroller");
    expect(s).toContain("공개 여행지 30곳 중 유모차 대여 안내가 있는 18곳과 수유실 안내가 있는 1곳을 모았어요.");
    expect(s).toContain("아래 19곳 모두 입구부터 주요 구역까지의 유모차 통행 조건은 추가 확인이 필요해요.");
    expect(s).not.toContain("전혀");
  });

  it("국립공원 질문은 대조 대상 0곳을 '대조했으나 미확인'과 구분한다", () => {
    const nq = questions.find((q) => q.slug === "national-parks-have-stunning-scenery-ko")!;
    expect(nq.candidateEntityCount).toBe(5);
    expect(nq.excludedCount).toBe(5);
    expect(nq.comparisonTargetCount).toBe(0);
    expect(nq.publishedCount).toBe(0);
    expect(nq.candidates.every((c) => c.status === "excluded")).toBe(true);
    const qPage = src("src/pages/questions/[slug].astro");
    expect(qPage).toContain("const noComparisonTarget = q.comparisonTargetCount === 0;");
    expect(qPage).toContain("이번 질문에서는 개별 시설로 대조할 후보가 없었어요.");
    // v1.2: 국립공원 하드코딩을 지우고 공통 문구로 정리
    expect(qPage).toContain("이번 분류 결과만으로 실제 이용 가능 여부를 판단할 수는 없어요.");
    expect(qPage).not.toContain("국립공원의 실제 이용 가능 여부를 판단한 결과는 아닙니다.");
    // 애견 숙소 질문(대조 9 · 공개 0)은 대조 대상이 있으므로 별도 문구를 유지한다
    const petQ = questions.find((q) => q.slug === "accommodations-best-pet-friendly")!;
    expect(petQ.comparisonTargetCount).toBe(9);
    expect(petQ.publishedCount).toBe(0);
  });

  it("발견 ③ 분자는 strollerRoute === unknown 만 센다 (conditional·no 제외)", () => {
    const base = places.find((p) => p.evidence.strollerRental.state === "yes")!;
    const mk = (state: "unknown" | "conditional" | "no" | "yes") => ({
      ...structuredClone(base),
      evidence: {
        ...structuredClone(base.evidence),
        strollerRental: { state: "yes", text: "대여가능" },
        strollerRoute: { state },
      },
    }) as Place;
    const calc = calculateFindings([mk("conditional"), mk("no"), mk("unknown"), mk("yes")] as Place[], 1);
    expect(calc.strollerRentalGap).toEqual({ numerator: 1, denominator: 4 });
  });

  it("발견 ③ 문구·정의: '접근로' 항목 기준, unknown 명시, 엘리베이터 예외 안내, '전혀 없다' 금지", () => {
    const f = findings.find((x) => x.id === "stroller-rental-gap")!;
    expect(f.numerator).toBe(18);
    expect(f.denominator).toBe(18);
    expect(f.sentence).toBe("유모차 대여 안내가 있는 18곳 모두에서 공공자료의 '접근로' 항목에 유모차 통행 조건이 별도로 명시되지 않았습니다.");
    expect(f.definition).toContain("unknown");
    expect(f.definition).toContain("conditional");
    expect(f.extra).toContain("엘리베이터");
    expect(f.extra).toContain("아쿠아플라넷 일산");
    expect(`${f.title} ${f.short} ${f.sentence} ${f.extra} ${f.definition}`).not.toMatch(/전혀 없|어디에도 없/);
    const calc = calculateFindings(places, snapshot.counts.domesticCandidates);
    expect(calc.strollerRentalGap).toEqual({ numerator: f.numerator, denominator: f.denominator });
  });

  it("발견 ⑤: 서울식물원 AI 추천 문맥 ↔ 반려견 실내 제한 사례", () => {
    const f = findings.find((x) => x.id === "ai-context-gap")!;
    expect(f.title).toBe("비 오는 날 추천받은 여행지, 반려견과 실내에 들어갈 수 있을까요?");
    expect(f.questionSlug).toBe(INDOOR_QUESTION_SLUG);
    expect(f.companion).toBe("dog");
    expect(f.caseSlug).toBe("seoul-botanic-park");
    expect(f.numerator).toBe(1);
    expect(f.denominator).toBe(1);
    expect(f.placeSlugs).toEqual(["seoul-botanic-park"]);
    expect(f.extra).toContain("서울식물원은 비 오는 날 방문할 실내 여행지를 묻는 AI 답변에 등장했습니다.");
    expect(f.extra).toContain("실내와 온실주제원 동반 제한이 안내돼 있습니다");
    expect(f.extra).toContain("AI 답변 자체를 오류라고 단정하지 않습니다");
    expect(JSON.stringify(f)).not.toMatch(/AI가 틀렸|틀렸다/);
    const calc = calculateFindings(places, snapshot.counts.domesticCandidates);
    expect(calc.aiContextGap).toEqual({ numerator: f.numerator, denominator: f.denominator });
    const q2 = questions.find((q) => q.slug === INDOOR_QUESTION_SLUG)!;
    expect(q2.text).toBe("비 오는 날 가기 좋은 실내 명소 추천해 줘");
    expect(q2.publishedPlaceSlugs).toContain("seoul-botanic-park");
    const page = src("src/pages/findings.astro");
    expect(page).toContain("AI 추천 질문 원문 보기");
    expect(page).toContain("반려견 동반 근거 보기");
    expect(page).toContain("방문 전 문의 문장 복사");
    expect(page).toContain("data-copy-inquiry");
  });

  it("홈 요약 문구: 유모차 대여 안내 18곳·반려견 조건 7곳·휠체어 첫 문구 v1.2", () => {
    expect(homeSummary("stroller")).toContain("공개 여행지 30곳 중 18곳에 유모차 대여 안내가 있어요.");
    expect(homeSummary("stroller")).toContain("입구부터 주요 구역까지 유모차로 이동할 수 있는지는 별도 확인이 필요해요.");
    expect(homeSummary("dog")).toContain("자료가 확인된 7곳 모두 이용 구역이나 동반 조건이 따로 있어요.");
    expect(homeSummary("wheelchair")).toBe("AI가 추천한 국내 여행지 후보 132곳을 공공자료와 대조했어요. 출입구 안내를 확인한 곳은 26곳이에요.");
  });
});

describe("분류 로직 경계 사례 (build_data.py)", () => {
  it("'경사로 없음'은 자료 확인이 아니고, 명시적 제한·긍정 근거 순서가 맞다 (GPT 87회차 7-6 A·B)", () => {
    const py = [
      "import sys",
      "sys.path.insert(0, 'scripts/python')",
      "import build_data as bd",
      "cases = {'경사로 없음': 'conditional', '계단으로 휠체어 접근 불가': 'no', '계단 없이 휠체어 접근 가능': 'yes', '일부 구간 휠체어 접근 불가': 'conditional', '경사로가 없는 출입구': 'conditional'}",
      "out = {t: bd.classify_stepfree(t, 'route')['state'] for t in cases}",
      "assert out == cases, out",
      "def ev(**kw):",
      "    base = {'entrance': {'state': 'unknown'}, 'approachRoute': {'state': 'unknown'}, 'strollerRoute': {'state': 'unknown'}, 'verticalAccess': {'state': 'unknown'}}",
      "    base.update(kw); return base",
      "assert bd.badge_for('stroller', ev(entrance={'state': 'no'}), True, None) == 'unknown'",
      "assert bd.badge_for('stroller', ev(strollerRoute={'state': 'no'}), True, None) == 'restricted'",
      "assert bd.badge_for('stroller', ev(strollerRoute={'state': 'yes'}), True, False) == 'confirmed'",
      "assert bd.badge_for('wheelchair', ev(entrance={'state': 'no'}), True, False) == 'restricted'",
      "print('OK')",
    ].join("\n");
    const out = execFileSync("python3", ["-c", py], { cwd: process.cwd(), encoding: "utf8" });
    expect(out.trim()).toBe("OK");
  });
});
