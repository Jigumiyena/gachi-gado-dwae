import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import placesJson from "../data/release/places.json";
import findingsJson from "../data/release/findings.json";
import snapshotJson from "../data/release/snapshot.json";
import { EXACT_CHIPS, conditionChip, conditionChips } from "../src/lib/chips";
import { buildIcs } from "../src/lib/ics";
import { companionListMeta, companionListSummary, homeSummary, placesForCompanion } from "../src/lib/data";
import type { Companion, Finding, Place, Snapshot } from "../src/lib/types";

const places = placesJson as unknown as Place[];
const snapshot = snapshotJson as unknown as Snapshot;
const findings = (findingsJson as unknown as { findings: Finding[] }).findings;
const COMPANIONS: Companion[] = ["wheelchair", "stroller", "dog"];
const bySlug = new Map(places.map((p) => [p.slug, p]));
const P = (slug: string) => bySlug.get(slug)!;
const src = (path: string) => readFileSync(path, "utf8");

/** GPT 88회차 P1-2·3·4·5·6·8 + 민우 가독성 피드백 회귀 테스트 (v1.2) */

describe("v1.2 A. 가독성 개편 — 칩 요약 + 원문 전문 토글 + 첫 화면 복사", () => {
  it("모든 조건부 이용 안내(conditions) 문장은 문장 단위 대응표(EXACT_CHIPS)에 있다 (추론 없이 원문에서 파생 · v1.2.1)", () => {
    let total = 0;
    const unmapped: string[] = [];
    for (const p of places) {
      for (const c of COMPANIONS) {
        for (const cond of p.assessments[c].conditions) {
          total++;
          if (!Object.hasOwn(EXACT_CHIPS, cond.trim())) unmapped.push(`${p.slug}/${c}: ${cond}`);
        }
      }
    }
    expect(total).toBe(40);
    expect(unmapped).toEqual([]);
  });

  it("대표 칩: 서울식물원 반려견 · 대천해수욕장 반려견 · 휠체어 조건부 · 중복 칩 제거 (v1.2.1 문장 단위 대응표)", () => {
    expect(conditionChips(P("seoul-botanic-park").assessments.dog.conditions)).toEqual(["일부 구역 동반", "전 견종 대상", "목줄 필수", "맹견 입마개 필수", "배변봉투 지참·처리"]);
    expect(conditionChips(P("daecheon-beach").assessments.dog.conditions)).toEqual([
      "일부 구역 동반", "목줄 필수", "해변 산책 상시 가능",
      "지정 펫비치에서만 입수", "안내소 등록 필수", "견주 구명조끼 필수",
      "배변봉투 지참·처리",
    ]);
    // 안목해변: 일반 '입마개를 착용해야 해요' 와 '맹견은 입마개를…' 을 서로 다른 칩으로 분리한다 (적용 대상 보존)
    const anmok = conditionChips(P("anmok-beach").assessments.dog.conditions);
    expect(anmok.filter((c) => c === "입마개 필수")).toHaveLength(1);
    expect(anmok.filter((c) => c === "맹견 입마개 필수")).toHaveLength(1);
    expect(anmok).toContain("목줄 필수");
    expect(anmok).toContain("전 견종 대상");
    // 휠체어 조건부
    expect(conditionChips(P("naksan-park").assessments.wheelchair.conditions)).toEqual(["출입구까지 턱 없음"]);
    expect(conditionChips(P("semiwon").assessments.wheelchair.conditions)).toEqual(["출입구까지 턱 없음"]);
    expect(conditionChips(P("daecheon-beach").assessments.wheelchair.conditions)).toEqual(["시민의 탑·머드광장 경사로"]);
    expect(conditionChips(P("songdo-beach-busan").assessments.wheelchair.conditions)).toEqual(["유영구역 접근 통행로"]);
    expect(conditionChips(P("mona-yongpyong").assessments.wheelchair.conditions)).toEqual(["출입구 이동 원활"]);
    // 유모차 조건은 없다
    for (const p of places) expect(conditionChips(p.assessments.stroller.conditions), p.slug).toEqual([]);
  });

  it("칩에는 생략(…)이 없고, 추론 문구를 만들지 않는다 — 규칙에 없는 문장은 원문 그대로 옮긴다", () => {
    for (const p of places) {
      for (const c of COMPANIONS) {
        for (const chip of conditionChips(p.assessments[c].conditions)) {
          expect(chip.includes("…"), `${p.slug}/${c}: ${chip}`).toBe(false);
          expect(chip.length, `${p.slug}/${c}: ${chip}`).toBeLessThanOrEqual(24);
        }
      }
    }
    // 표에 없는 새 문구는 문장을 한 글자도 줄이지 않고 원문 그대로 옮긴다 (적용 범위 삭제 금지)
    expect(conditionChip("접근로: 새로운 안내 문구예요.")).toBe("접근로: 새로운 안내 문구예요.");
  });

  it("PlaceTicket: 칩 + <details> 원문 전문, 제한 무생략, missing 무생략, confirmed 2개 + 더 보기", () => {
    const ticket = src("src/components/PlaceTicket.astro");
    expect(ticket).toContain('data-field="condition-chips"');
    expect(ticket).toContain('class="chip-row"');
    expect(ticket).toContain('data-field="conditions-details"');
    expect(ticket).toContain("<details class=\"cond-details\"");
    expect(ticket).toContain("이용 조건 {conditionsShown.length}개 자세히 보기");
    expect(ticket).not.toContain("자세히 보기 · 원문 전문");
    expect(ticket).toContain("const conditionsShown = a.conditions;");
    expect(ticket).toContain("const restrictionsShown = a.restrictions;");
    expect(ticket).toContain("const missingShown = a.missing;");
    expect(ticket).toContain('const confirmedShown = variant === "home" ? a.confirmed.slice(0, 2) : a.confirmed;');
    expect(ticket).toContain("const confirmedMore = variant === \"home\" ? a.confirmed.slice(2) : [];");
    expect(ticket).toContain('data-field="confirmed-more-wrap"');
    expect(ticket).toContain('data-field="confirmed-more-summary"');
    expect(ticket).toContain("확인된 내용 {confirmedMore.length}개 더 보기");
    expect(ticket).not.toMatch(/conditions\.slice\(/);
    expect(ticket).not.toMatch(/restrictions\.slice\(/);
    expect(ticket).not.toMatch(/missing\.slice\(/);
    // 제한 → 조건 칩 → 출발 전 한마디(복사) → 확인 근거 → 방문 전에 확인할 점 순서
    expect(ticket.indexOf('data-field="restrictions-wrap"')).toBeLessThan(ticket.indexOf('data-field="conditions-wrap"'));
    expect(ticket.indexOf('data-field="conditions-wrap"')).toBeLessThan(ticket.indexOf('data-field="inquiry"'));
    expect(ticket.indexOf('data-field="inquiry"')).toBeLessThan(ticket.indexOf('data-field="confirmed-wrap"'));
    expect(ticket.indexOf('data-field="confirmed-wrap"')).toBeLessThan(ticket.indexOf('data-field="missing-wrap"'));
  });

  it("홈 클라이언트 렌더도 칩·원문·더 보기·missing 전체를 같은 규칙으로 갱신한다", () => {
    const idx = src("src/pages/index.astro");
    expect(idx).toContain("import { conditionChips } from \"../lib/chips\";");
    expect(idx).toContain("const chips = conditionChips(cond);");
    expect(idx).toContain('f("condition-chips")!.innerHTML = chips.map((c) => `<li class="chip">${escapeHtml(c)}</li>`).join("");');
    expect(idx).toContain("if (condSummary) condSummary.textContent = `이용 조건 ${cond.length}개 자세히 보기`;");
    expect(idx).toContain("const confMore = a.confirmed.slice(2);");
    expect(idx).toContain("if (moreSummary) moreSummary.textContent = `확인된 내용 ${confMore.length}개 더 보기`;");
    expect(idx).toContain("const miss = a.missing;");
    expect(idx).not.toMatch(/conditions\.slice\(/);
    expect(idx).not.toMatch(/missing\.slice\(/);
    expect(idx).not.toMatch(/restrictions\.slice\(/);
  });

  it("모바일 홈: '출발 전 한마디 복사' 하단 고정 바 + 인라인 복사 버튼은 모바일에서 숨김", () => {
    const ticket = src("src/components/PlaceTicket.astro");
    const css = src("src/styles/global.css");
    expect(ticket).toContain('data-quick-copy');
    expect(ticket).toContain("data-quick-copy-btn");
    expect(ticket).toContain("data-copy-inline");
    expect(css).toContain("html.js .quick-copy");
    expect(css).toContain("position: fixed;");
    expect(css).toContain('html.js .ticket[data-variant="home"] [data-copy-inline] { display: none; }');
    // 홈(홈 변형)에만 고정 바가 렌더된다 — 장소 상세의 3개 승차권에는 붙지 않는다
    expect(ticket).toContain("const quickCopy = variant === \"home\";");
    // 복사 상태는 화면에 있는 모든 상태 영역에 표시한다
    expect(src("src/pages/index.astro")).toContain("function setAllCopyStatus");
  });
});

describe("v1.2 P1-2. 문의 정밀도", () => {
  it("국립현대미술관 서울 유모차: 원문 '유모차 대여' 수준으로 축소한다", () => {
    const q = P("mmca-seoul").assessments.stroller.inquiry;
    expect(q).toBe("안녕하세요. 유모차를 가지고 방문하려고 합니다. 입구부터 전시실까지 유모차를 접지 않고 이동할 수 있을까요? 유모차 대여 안내를 봤는데, 방문 예정일에도 대여할 수 있을까요?");
    expect(q).not.toContain("대여가 가능하다고 안내");
    for (const p of places) {
      if (p.evidence.strollerRental.state === "yes") {
        expect(p.assessments.stroller.inquiry, p.slug).not.toContain("대여가 가능하다고 안내");
      }
    }
  });

  it("유모차 대여 안내 18곳: '대여 가능'이 명시된 17곳과 항목명만 있는 1곳의 문장을 구분한다", () => {
    const rental = places.filter((p) => p.evidence.strollerRental.state === "yes");
    expect(rental).toHaveLength(18);
    const explicit = rental.filter((p) => /대여\s*가능/.test(p.evidence.strollerRental.text ?? "") && !/불가능|대여\s*불가|대여\s*중단/.test(p.evidence.strollerRental.text ?? ""));
    expect(explicit).toHaveLength(17);
    for (const p of explicit) expect(p.assessments.stroller.inquiry, p.slug).toContain("방문 예정일에도 유모차를 대여할 수 있을까요?");
    const wordingOnly = rental.filter((p) => !explicit.includes(p));
    expect(wordingOnly.map((p) => p.slug)).toEqual(["mmca-seoul"]);
  });

  it("반려견 자료가 없는 숙소 8곳: '가능한 객실이 있을까요?'로 존재 여부를 먼저 묻는다", () => {
    const stayDogUnknown = places.filter((p) => p.venue.stay && p.evidence.petAllowed.state === "unknown");
    expect(stayDogUnknown).toHaveLength(8);
    const expected = "안녕하세요. 반려견과 숙박하려고 합니다. 반려견 동반이 가능한 객실이 있을까요? 가능하다면 체중·견종 기준과 추가 요금도 알려주세요.";
    for (const p of stayDogUnknown) expect(p.assessments.dog.inquiry, p.slug).toBe(expected);
  });

  it("대천해수욕장: 일반 입수 제한과 펫비치 예외를 한 묶음 문장으로 정돈한다", () => {
    const a = P("daecheon-beach").assessments.dog;
    expect(a.restrictions).toEqual(["맹견을 제외한 전 견종과 동반할 수 있어요.", "일반 해변 구역에서는 반려견이 물에 들어갈 수 없어요."]);
    expect(a.conditions).toContain("반려견과의 해수욕은 지정된 펫비치 구역에서만 가능해요. 안내소 등록과 견주의 구명조끼 착용이 필요해요.");
    expect(a.conditions).not.toContain("펫비치는 안내소에서 등록해야 동반할 수 있어요.");
    expect(a.conditions).toHaveLength(5);
    expect(a.inquiry).toBe("안녕하세요. 반려견과 방문하려고 합니다. 일반 해변 구역에서는 반려견이 물에 들어갈 수 없고, 지정된 펫비치 구역에서만 해수욕할 수 있다고 안내되어 있습니다. 방문 예정일의 펫비치 운영 여부와 안내소 등록 절차, 필요한 안전장비를 알려주실 수 있을까요?");
    // 펫비치가 '산책만 가능'인 안목해변에는 펫비치 해수욕 문구가 생기지 않는다
    const anmok = P("anmok-beach").assessments.dog;
    expect(anmok.restrictions.join(" ")).toContain("바다 입수는 불가능해요");
    expect(anmok.conditions.join(" ")).not.toContain("일반 해변 구역");
    expect(anmok.inquiry).not.toContain("펫비치");
  });
});

describe("v1.2 P1-3. 누락·분모·문구", () => {
  it("홈 첫 문구: '132곳을 공공자료와 대조했어요. 출입구 안내를 확인한 곳은 26곳이에요.'", () => {
    expect(homeSummary("wheelchair")).toBe("AI가 추천한 국내 여행지 후보 132곳을 공공자료와 대조했어요. 출입구 안내를 확인한 곳은 26곳이에요.");
    expect(homeSummary("dog")).toBe("AI 답변에 나온 국내 여행지 후보 132곳 중 7곳에서 반려견 동반 자료를 찾았어요. 자료가 확인된 7곳 모두 이용 구역이나 동반 조건이 따로 있어요.");
    expect(homeSummary("stroller")).toContain("공개 여행지 30곳 중 18곳에 유모차 대여 안내가 있어요.");
  });

  it("동행별 목록 칩은 '아래 N곳 기준'임을 명시한다 (wheelchair 29 · stroller 19 · dog 7)", () => {
    const w = companionListMeta("wheelchair");
    expect(w).toEqual({ listCount: 29, excludedCount: 1, excludedReason: "출입구·접근로 안내가 모두 확인되지 않아", counts: { confirmed: 19, partial: 10, unknown: 0, restricted: 0 } });
    const s = companionListMeta("stroller");
    expect(s.listCount).toBe(19);
    expect(s.excludedCount).toBe(11);
    expect(s.excludedReason).toBe("유모차 대여와 수유실 안내가 확인되지 않아");
    expect(s.counts).toEqual({ confirmed: 0, partial: 0, unknown: 19, restricted: 0 });
    const d = companionListMeta("dog");
    expect(d.listCount).toBe(7);
    expect(d.excludedCount).toBe(23);
    expect(d.counts.partial).toBe(7);
    for (const c of COMPANIONS) expect(companionListMeta(c).listCount).toBe(placesForCompanion(c).length);
    const withPage = src("src/pages/with/[companion].astro");
    expect(withPage).toContain("companionListMeta(c)");
    expect(withPage).toContain("아래 {meta.listCount}곳의 판정 결과예요.");
    expect(withPage).toContain("{meta.excludedCount}곳은 {meta.excludedReason} 이 목록에서 제외했어요.");
    expect(withPage).toContain('data-zero-states');
    expect(withPage).toContain("chipStates");
    expect(withPage).not.toContain("count(\"restricted\")");
  });

  it("유모차 목록 요약은 대여 18곳 + 수유실 1곳 = 19곳, 자료 없음 문구는 '대여와 수유실'로 맞춘다", () => {
    const s = companionListSummary("stroller");
    expect(s).toBe("공개 여행지 30곳 중 유모차 대여 안내가 있는 18곳과 수유실 안내가 있는 1곳을 모았어요. 아래 19곳 모두 입구부터 주요 구역까지의 유모차 통행 조건은 추가 확인이 필요해요.");
    expect(s).not.toContain("전혀");
    const idx = src("src/pages/index.astro");
    expect(idx).toContain("이번 자료에서는 이 장소의 유모차 대여와 수유실 안내를 확인하지 못했어요.");
    expect(idx).not.toContain("유모차 대여·편의시설 안내");
    expect(src("src/pages/with/[companion].astro")).not.toContain("수유실 등 편의시설");
  });

  it("대조 대상 0곳 문구는 국립공원 하드코딩 없이 공통 문구를 쓴다", () => {
    const qPage = src("src/pages/questions/[slug].astro");
    expect(qPage).toContain("이번 분류 결과만으로 실제 이용 가능 여부를 판단할 수는 없어요.");
    expect(qPage).not.toContain("국립공원의 실제 이용 가능 여부");
    expect(qPage).toContain("이번 분류 결과만으로 실제 이용 가능 여부를 판단할 수는 없습니다.");
  });
});

describe("v1.2 P1-4. 원하는 여행지 직접 선택 + ?with= 완전 유지", () => {
  it("홈에 공개 30곳 검색/선택 컨트롤이 있다 (서버 호출·CORS 없이 오프라인 동작)", () => {
    const idx = src("src/pages/index.astro");
    expect(idx).toContain('data-place-search');
    expect(idx).toContain('data-place-results');
    expect(idx).toContain('role="combobox"');
    expect(idx).toContain('aria-controls="place-results"');
    expect(idx).toContain("const PLACE_INDEX: PlaceIndex[] = Object.values(DATA.places)");
    expect(idx).toContain("function selectPlace(slug: string)");
    expect(idx).toContain("ArrowDown");
    expect(idx).toContain("Escape");
    expect(idx).not.toContain("fetch(");
    expect(idx).not.toContain("XMLHttpRequest");
    expect(idx).toContain("places: Object.fromEntries(places.map((p) => [p.slug, clientEntry(p)]))");
    expect(places).toHaveLength(30);
  });

  it("질문·카테고리 상세 페이지의 장소 링크에도 ?with= 를 유지한다", () => {
    const qPage = src("src/pages/questions/[slug].astro");
    expect(qPage).toContain("data-place-link");
    expect(qPage).toContain("a[data-place-link], a[data-with-link]");
    expect(qPage).toContain('u.searchParams.set("with", w)');
    const catPage = src("src/pages/categories/[key].astro");
    expect(catPage).toContain("data-place-link");
    expect(catPage).toContain('u.searchParams.set("with", w)');
  });
});

describe("v1.2 P1-5. 발견 ⑤ 사례형 카드 · #evidence-pet · 복사 실패 대체 동선", () => {
  const f = findings.find((x) => x.id === "ai-context-gap")!;

  it("발견 ⑤ case 데이터: 사례 배지 + 핵심 요약 1줄 + 3줄 불릿 + 주의 메모", () => {
    expect(f.case).toBeTruthy();
    expect(f.case!.badgeLabel).toBe("서울식물원 사례");
    expect(f.case!.lead).toBe("비를 피하려고 추천받은 서울식물원 — 반려견의 실내 및 온실주제원 동반은 제한돼요.");
    expect(f.case!.points.map((p) => p.label)).toEqual(["AI 추천", "공공자료", "방문 전 행동"]);
    expect(f.case!.points[0].text).toBe("서울식물원은 비 오는 날 가기 좋은 실내 명소를 묻는 AI 답변에 등장했어요.");
    expect(f.case!.points[1].text).toContain("실내 및 온실주제원은 동반이 제한돼요.");
    expect(f.case!.points[2].text).toContain("먼저 확인해 보세요.");
    expect(f.case!.note).toContain("오류라고 단정하지 않습니다");
    expect(f.case!.note).toContain("공개한 장소 5곳 중 반려견 자료를 확인한 곳은 서울식물원 1곳이에요.");
    expect(f.case!.note).toContain("다른 4곳의 동반 가능 여부는 판단하지 않았어요.");
    expect(JSON.stringify(f.case)).not.toMatch(/AI가 틀렸|틀렸다|100% 반려견 출입 불가|갈 수 없는 곳|오류율/);
    // 1/1 은 데이터에 그대로 남는다 (근거 표에 표시)
    expect([f.numerator, f.denominator]).toEqual([1, 1]);
  });

  it("findings.astro: 사례 배지 · 통문단 대신 불릿 · 1/1 은 근거 표 · #evidence-pet · 원문 details", () => {
    const page = src("src/pages/findings.astro");
    expect(page).toContain('class="case-badge"');
    expect(page).toContain("f.case.badgeLabel");
    expect(page).toContain('class="case-lead"');
    expect(page).toContain('class="case-points"');
    expect(page).toContain("확인 비율");
    expect(page).toContain("{f.numerator} / {f.denominator}");
    expect(page).toContain("?with=${aiCompanion}#evidence-pet");
    expect(page).toContain("data-case-inquiry");
    expect(page).toContain("if (caseDetails) caseDetails.open = true;");
    expect(page).toContain("자동 복사가 되지 않았어요. 아래 문장을 길게 눌러 복사해 주세요.");
    // 사례형 분기에서는 큰 stat 숫자를 렌더하지 않는다
    const caseBranch = page.slice(page.indexOf("f.case ? ("), page.indexOf(") : ("));
    expect(caseBranch).not.toContain("stat__num");
  });

  it("장소 상세 근거 표에 #evidence-pet 앵커가 있고, 반려견 근거 링크는 그리로 간다", () => {
    const placePage = src("src/pages/places/[slug].astro");
    expect(placePage).toContain('id={k === "petAllowed" ? "evidence-pet" : undefined}');
    const idx = src("src/pages/index.astro");
    expect(idx).toContain('(state.companion === "dog" ? "#evidence-pet" : "#evidence")');
    const sb = src("src/components/SourceBlock.astro");
    expect(sb).toContain('companion === "dog" ? "evidence-pet" : "evidence"');
  });
});

describe("v1.2 P1-6. ICS UID 동행 포함 — 90조합 고유 UID", () => {
  const mk = (p: Place, c: Companion, date = "2027-01-05") => buildIcs({
    placeName: p.name,
    companionLabel: { wheelchair: "휠체어", stroller: "유모차", dog: "반려견" }[c],
    visitDate: date,
    inquiry: p.assessments[c].inquiry,
    url: `https://example.test/places/${p.slug}/?with=${c}`,
    weekStart: snapshot.weekStart,
    methodologyVersion: snapshot.methodologyVersion,
    now: new Date("2026-12-26T07:00:00Z"),
  });

  it("30곳 × 3동행 × 같은 방문일 = 90개 일정의 UID 가 모두 다르다", () => {
    const uids = new Set<string>();
    for (const p of places) for (const c of COMPANIONS) {
      const uid = /^UID:(.+)$/m.exec(mk(p, c))?.[1];
      expect(uid, `${p.slug}/${c}`).toBeTruthy();
      uids.add(uid!);
    }
    expect(uids.size).toBe(90);
  });

  it("같은 장소+같은 날+같은 동행 → 같은 UID / 다른 동행 → 다른 UID / 다른 장소 → 다른 UID", () => {
    const bot = P("seoul-botanic-park");
    const uid = (ics: string) => /^UID:(.+)$/m.exec(ics)?.[1];
    expect(uid(mk(bot, "dog"))).toBe(uid(mk(bot, "dog")));
    expect(uid(mk(bot, "dog"))).not.toBe(uid(mk(bot, "wheelchair")));
    expect(uid(mk(bot, "wheelchair"))).not.toBe(uid(mk(bot, "stroller")));
    expect(uid(mk(bot, "dog"))).not.toBe(uid(mk(P("daecheon-beach"), "dog")));
  });
});

describe("v1.2 P1-8. 분류 경계 정규식 · '현장 검수' 표현 분리", () => {
  it("경사로 미설치 · 설치되어 있지 않음 · 계단 불가+경사로 가능을 모두 조건부로 분류한다 (Python)", () => {
    const py = [
      "import sys",
      "sys.path.insert(0, 'scripts/python')",
      "import build_data as bd",
      "cases = {",
      "  '경사로 없음': 'conditional',",
      "  '경사로 미설치': 'conditional',",
      "  '경사로가 설치되어 있지 않음': 'conditional',",
      "  '계단 이용 불가, 경사로로 접근 가능': 'conditional',",
      "  '계단으로 휠체어 접근 불가': 'no',",
      "  '계단 없이 휠체어 접근 가능': 'yes',",
      "  '일부 구간 휠체어 접근 불가': 'conditional',",
      "  '경사로가 없는 출입구': 'conditional',",
      "  '경사로가 설치되어 있어요': 'yes',",
      "  '경사로를 이용하여 휠체어로 출입가능해요': 'yes',",
      "  '턱이 없음': 'unknown',",
      "}",
      "out = {t: bd.classify_stepfree(t, 'route')['state'] for t in cases}",
      "bad = {k: (cases[k], out[k]) for k in cases if out[k] != cases[k]}",
      "assert not bad, bad",
      "print('OK')",
    ].join("\n");
    const out = execFileSync("python3", ["-c", py], { cwd: process.cwd(), encoding: "utf8" });
    expect(out.trim()).toBe("OK");
  });

  it("기존 공개 30곳의 판정 분포는 v1.1.1과 같다 (분류 수정 회귀 없음)", () => {
    const count = (c: Companion, b: string) => places.filter((p) => p.assessments[c].badge === b).length;
    expect(count("wheelchair", "confirmed")).toBe(19);
    expect(count("wheelchair", "partial")).toBe(10);
    expect(count("wheelchair", "unknown")).toBe(1);
    expect(count("stroller", "unknown")).toBe(30);
    expect(count("dog", "partial")).toBe(7);
    expect(count("dog", "unknown")).toBe(23);
  });

  it("'현장 검수' 표현을 '사람 검수(온라인 자료 대조)'로 분리한다", () => {
    for (const f of ["src/pages/method.astro", "src/pages/places/[slug].astro"]) {
      expect(src(f)).not.toContain("현장 검수");
    }
    expect(src("src/pages/method.astro")).toContain("사람 검수(온라인 자료 대조)");
    expect(src("src/pages/method.astro")).toContain("현장 방문 확인은 하지 않았습니다");
    expect(src("src/pages/places/[slug].astro")).toContain("현장 방문 확인은 하지 않았습니다");
    expect(src("src/pages/method.astro")).toContain("검수의 단계");
  });
});
