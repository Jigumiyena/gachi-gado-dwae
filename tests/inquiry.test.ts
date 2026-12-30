import { describe, expect, it } from "vitest";
import { makeInquiry } from "../src/lib/inquiry";
import { badgeFor, needsElevatorFor } from "../src/lib/badge";
import { calculateFindings } from "../src/lib/findings";
import places from "../data/release/places.json";
import findingsJson from "../data/release/findings.json";
import snapshot from "../data/release/snapshot.json";
import type { Companion, Evidence, Place } from "../src/lib/types";

const all = places as unknown as Place[];
const unk = (field: string) => ({ state: "unknown" as const, field });
const yes = (text: string) => ({ state: "yes" as const, text });
const cond = (text: string) => ({ state: "conditional" as const, text });

function evidence(partial: Partial<Evidence> = {}): Evidence {
  return {
    entrance: unk("exit"), approachRoute: unk("route"), internalRoute: unk("internalRoute"), verticalAccess: unk("elevator"),
    wheelchairRental: unk("wheelchair"), accessibleRestroom: unk("restroom"), accessibleParking: unk("parking"),
    strollerRental: unk("stroller"), nursingRoom: unk("lactationroom"), strollerRoute: unk("route"),
    petAllowed: unk("acmpyTypeCd"), petArea: unk("acmpyTypeCd"), petConditions: unk("acmpyTypeCd"),
    assistanceDog: unk("helpdog"), ...partial,
  };
}
const stay = { stay: true, areas: "객실과 식당" };
const garden = { stay: false, areas: "정원" };
const beach = { stay: false, areas: "해변" };

describe("makeInquiry — 출발 전 한마디 (P0-2: 원문에 없는 사실 추론 금지)", () => {
  it("휠체어: 출입구·접근로가 확인되면 내부 이동과 대여를 묻는다 (롯데리조트 속초)", () => {
    const e = evidence({ entrance: yes("주출입구는 턱이 없어 휠체어 접근 가능함"), approachRoute: yes("출입구까지 턱이 없어 휠체어 접근 가능함"), verticalAccess: yes("엘리베이터 있음") });
    const q = makeInquiry("wheelchair", e, stay);
    expect(q).toContain("안녕하세요. 휠체어를 이용하는 가족과 숙박하려고 합니다.");
    expect(q).toContain("주출입구에서 객실과 식당까지 계단 없이 이동할 수 있을까요?");
    expect(q).toContain("휠체어 대여도 가능한지 궁금합니다.");
    expect(q).not.toContain("경사로");
  });

  it("휠체어: 조건부(동반자 도움)를 그대로 인용하고 계단·턱을 추론하지 않는다 (세미원)", () => {
    const e = evidence({ entrance: yes("주출입구 턱 없음"), approachRoute: cond("출입구까지 턱이 없어 휠체어 접근 가능함 (정원 내 일부 동반자 도움 필요)"), verticalAccess: yes("엘리베이터 있음") });
    const q = makeInquiry("wheelchair", e, garden);
    expect(q).toBe("안녕하세요. 휠체어를 이용하는 가족과 방문하려고 합니다. 정원에서 동반자의 도움이 필요한 구간은 어디인가요? 혼자 이동할 수 있는 다른 경로도 있을까요?");
    expect(q).not.toContain("계단");
  });

  it("휠체어: 조건부(일부 구간 제외)에서 경사로·계단을 만들어 내지 않는다 (모나용평)", () => {
    const e = evidence({ entrance: cond("원활한 이동 가능함(일부구간 제외)"), verticalAccess: yes("엘리베이터 있음"), wheelchairRental: yes("대여가능"), accessibleRestroom: yes("장애인 화장실 있음"), accessibleParking: yes("장애인 주차장 있음") });
    const q = makeInquiry("wheelchair", e, stay);
    expect(q).toBe("안녕하세요. 휠체어를 이용하는 가족과 숙박하려고 합니다. 휠체어로 이동하기 어려운 구간이 있을까요? 있다면 이용할 수 있는 다른 경로도 알려주세요.");
    expect(q).not.toMatch(/경사로|계단|턱/);
  });

  it("휠체어: 접근로 폭 조건이 있으면 폭을 묻는다 (부산 송도해수욕장)", () => {
    const e = evidence({ entrance: yes("유영구역 및 무단차로 연결 됨"), approachRoute: cond("해변가까지 접근 가능한 통행로(유영구역) 있음(1대만 가능한 폭)") });
    const q = makeInquiry("wheelchair", e, beach);
    expect(q).toContain("폭");
    expect(q).not.toContain("계단");
  });

  it("휠체어: 모두 확인돼도 내부 이동 경로 질문은 남는다", () => {
    const e = evidence({ entrance: yes("경사로"), approachRoute: yes("경사로"), verticalAccess: yes("엘리베이터"), wheelchairRental: yes("대여"), accessibleRestroom: yes("화장실"), accessibleParking: yes("주차") });
    expect(makeInquiry("wheelchair", e, stay)).toBe("안녕하세요. 휠체어를 이용하는 가족과 숙박하려고 합니다. 주출입구에서 객실과 식당까지 계단 없이 이동할 수 있을까요?");
  });

  it("유모차: 통행 질문이 먼저이고, 대여 안내가 있으면 방문 예정일 대여 여부를 묻는다 (v1.2)", () => {
    const e = evidence({ entrance: yes("경사로"), strollerRental: yes("대여가능"), strollerRoute: unk("route") });
    const q = makeInquiry("stroller", e, { stay: false, areas: "전시실" });
    expect(q).toContain("입구부터 전시실까지 유모차를 접지 않고 이동할 수 있을까요?");
    expect(q).toContain("방문 예정일에도 유모차를 대여할 수 있을까요?");
    expect(q).not.toContain("접지 않고 주요 시설");
  });

  it("유모차: 원문이 '유모차 대여'처럼 항목명만 적힌 경우 '대여 가능하다고 안내'로 확대하지 않는다 (국립현대미술관 서울, v1.2)", () => {
    const e = evidence({ strollerRental: yes("유모차 대여."), nursingRoom: yes("수유실 있음(1층).") });
    const q = makeInquiry("stroller", e, { stay: false, areas: "전시실" });
    expect(q).toBe("안녕하세요. 유모차를 가지고 방문하려고 합니다. 입구부터 전시실까지 유모차를 접지 않고 이동할 수 있을까요? 유모차 대여 안내를 봤는데, 방문 예정일에도 대여할 수 있을까요?");
    expect(q).not.toContain("대여가 가능하다고 안내");
  });

  it("반려견: 자료가 없으면 구역·제한과 준비물을 묻고 빈칸 괄호를 쓰지 않는다", () => {
    const q = makeInquiry("dog", evidence(), { stay: false, areas: "주요 이용 구역" });
    expect(q).toContain("안녕하세요. 반려견과 방문하려고 합니다.");
    expect(q).toContain("동반 가능한 구역과 체중·견종 제한이 있을까요?");
    expect(q).not.toContain("(체중");
  });

  it("반려견: 숙소처럼 자료가 없으면 객실 존재 여부를 먼저 묻는다 (v1.2)", () => {
    const q = makeInquiry("dog", evidence(), stay);
    expect(q).toBe("안녕하세요. 반려견과 숙박하려고 합니다. 반려견 동반이 가능한 객실이 있을까요? 가능하다면 체중·견종 기준과 추가 요금도 알려주세요.");
    expect(q).not.toContain("(체중");
  });

  it("반려견: 실내 제한이 있으면 야외 구역과 입구를 묻는다 (서울식물원)", () => {
    const e = evidence({
      petAllowed: cond("일부구역 동반가능"), petArea: cond("일부구역 동반가능"),
      petConditions: cond("전 견종 동반 가능 / 목줄 착용 / - 실내 및 온실주제원은 동반 불가- 맹견의 경우, 입마개 착용 필수- 배변봉투 지참 및 배변처리 필수"),
    });
    const q = makeInquiry("dog", e, { stay: false, areas: "온실과 전시원" });
    expect(q).toBe("안녕하세요. 반려견과 방문하려고 합니다. 실내와 온실주제원은 반려견 동반이 제한된다고 안내되어 있는데, 현재 함께 이용할 수 있는 야외 구역과 주의사항을 알려주실 수 있을까요?");
  });

  it("반려견: 체중 제한 수치를 문장에 그대로 반영하고 빈칸을 남기지 않는다 (카멜리아힐)", () => {
    const e = evidence({ petAllowed: yes("전구역 동반가능"), petArea: yes("전구역 동반가능"), petConditions: cond("8kg 이하 동반 가능 / 목줄 착용 / 배변봉투 지참 및 배변처리 필수") });
    const q = makeInquiry("dog", e, { stay: false, areas: "주요 산책로" });
    expect(q).toContain("체중 8kg 이하");
    expect(q).not.toContain("(체중");
  });

  it("반려견: 펫비치 물놀이 예외가 원문에 있을 때만 펫비치 운영을 묻는다 (대천해수욕장, v1.2 한 묶음 문장)", () => {
    const e = evidence({ petAllowed: cond("일부구역 동반가능"), petArea: cond("일부구역"), petConditions: cond("맹견 제외 전 견종 동반 가능 / 목줄 착용 / -- 해변산책 상시가능, 입수는 불가- 펫비치는 안내소에서 등록해야 동반 가능- 펫비치 구역 내에서만 해수욕 가능  (견주 구명조끼 착용 필수)- 배변봉투 지참 및 배변처리 필수") });
    const q = makeInquiry("dog", e, beach);
    expect(q).toBe("안녕하세요. 반려견과 방문하려고 합니다. 일반 해변 구역에서는 반려견이 물에 들어갈 수 없고, 지정된 펫비치 구역에서만 해수욕할 수 있다고 안내되어 있습니다. 방문 예정일의 펫비치 운영 여부와 안내소 등록 절차, 필요한 안전장비를 알려주실 수 있을까요?");
    expect(q).toContain("펫비치 운영 여부");
    expect(q).toContain("안내소 등록 절차");
    expect(q).toContain("필요한 안전장비");
    expect(q).not.toContain("물놀이할 수 있는 구역");
  });

  it("반려견: 입수 제한만 있고 예외가 없으면 물놀이 구역을 전제하지 않는다 (이호테우해변)", () => {
    const e = evidence({ petAllowed: cond("일부구역 동반가능"), petArea: cond("일부구역 동반가능"), petConditions: cond("전 견종 동반 가능 / 목줄 착용 / - 해수욕장 입수는 불가- 맹견의 경우, 입마개 착용 필수- 배변봉투 지참 및 배변처리 필수") });
    const q = makeInquiry("dog", e, beach);
    expect(q).toBe("안녕하세요. 반려견과 방문하려고 합니다. 반려견은 물에 들어갈 수 없다고 안내되어 있는데, 함께 산책할 수 있는 구역과 지켜야 할 수칙을 알려주실 수 있을까요?");
    expect(q).not.toContain("물놀이");
  });

  it("반려견: 펫비치가 산책만 가능한 곳이면 예외 운영을 묻지 않는다 (안목해변)", () => {
    const e = evidence({ petAllowed: cond("일부구역 동반가능"), petArea: cond("일부구역 동반가능"), petConditions: cond("전 견종 동반 가능 / 입마개 착용,목줄 착용,기타 / - 해수욕장 개장시 제한될수있음- 바다 입수 불가능(펫비치내 해변가 산책만 가능)- 앉은키 1m 이상의 대형견 입장 제한 - 맹견의 경우, 입마개 착용 필수- 배변봉투 지참 및 배변처리 필수") });
    const q = makeInquiry("dog", e, beach);
    expect(q).toContain("반려견은 물에 들어갈 수 없다고 안내되어 있는데, 함께 산책할 수 있는 구역과 지켜야 할 수칙을 알려주실 수 있을까요?");
    expect(q).not.toContain("펫비치");
    expect(q).not.toContain("물놀이");
  });

  it("반려견: 체중 제한은 초과 반려견의 예외를 전제하지 않는다 (카멜리아힐)", () => {
    const e = evidence({ petAllowed: yes("전구역 동반가능"), petArea: yes("전구역 동반가능"), petConditions: cond("8kg 이하 동반 가능 / 목줄 착용 / 배변봉투 지참 및 배변처리 필수") });
    const q = makeInquiry("dog", e, { stay: false, areas: "주요 산책로" });
    expect(q).toBe("안녕하세요. 반려견은 체중 8kg 이하만 동반할 수 있다고 안내되어 있습니다. 방문 예정일에도 같은 기준이 적용되나요? 함께 들어갈 수 없는 구역이 있다면 알려주세요.");
    expect(q).not.toContain("체중 조건을 넘는");
  });

  it("휠체어: 흙길 구간 안내면 그 구간 통행 가능 여부를 묻는다 (낙산공원)", () => {
    const e = evidence({ entrance: yes("주출입구는 경사로가 있어 휠체어 접근 가능함"), approachRoute: cond("출입구까지 턱이 없어 휠체어 접근 가능함(흙길구간 있음)") });
    const q = makeInquiry("wheelchair", e, { stay: false, areas: "주요 산책로" });
    expect(q).toBe("안녕하세요. 휠체어를 이용하는 가족과 방문하려고 합니다. 흙길로 안내된 구간을 휠체어로 이동할 수 있을까요? 이동이 어려운 경우 이용할 수 있는 다른 경로가 있는지도 궁금합니다.");
  });
});

describe("릴리스 데이터와 TS 로직 일치", () => {
  it("공개 장소 30곳 모두 등급 A이고 판정·문의 문장이 TS 규칙과 같다", () => {
    expect(all).toHaveLength(snapshot.counts.publishedPlaces);
    const mismatches: string[] = [];
    for (const p of all) {
      if (p.match.grade !== "A") mismatches.push(`${p.slug}: grade ${p.match.grade}`);
      const needsVertical = needsElevatorFor(p);
      if (needsVertical !== p.needsVerticalAccess) mismatches.push(`${p.slug}: needsVerticalAccess differs`);
      for (const c of ["wheelchair", "stroller", "dog"] as Companion[]) {
        if (badgeFor(c, p.evidence, true, needsVertical) !== p.assessments[c].badge) mismatches.push(`${p.slug}/${c}: badge differs`);
        if (makeInquiry(c, p.evidence, p.venue) !== p.assessments[c].inquiry) mismatches.push(`${p.slug}/${c}: inquiry differs`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("발견 지표를 다시 계산해도 release/findings.json과 같다", () => {
    const calc = calculateFindings(all, snapshot.counts.domesticCandidates as number);
    const byId = Object.fromEntries(findingsJson.findings.map((f) => [f.id, f]));
    expect(calc.entrance).toEqual({ numerator: byId["entrance-coverage"].numerator, denominator: byId["entrance-coverage"].denominator });
    expect(calc.rentalGap).toEqual({ numerator: byId["rental-route-gap"].numerator, denominator: byId["rental-route-gap"].denominator });
    expect(calc.strollerRentalGap).toEqual({ numerator: byId["stroller-rental-gap"].numerator, denominator: byId["stroller-rental-gap"].denominator });
    expect(calc.petConditions).toEqual({ numerator: byId["pet-conditions"].numerator, denominator: byId["pet-conditions"].denominator });
    expect(calc.aiContextGap).toEqual({ numerator: byId["ai-context-gap"].numerator, denominator: byId["ai-context-gap"].denominator });
  });

  it("공개 문구·문의 문장에 보장성 표현과 빈칸 템플릿이 없다", () => {
    const bad = ["100% 휠체어", "무조건 입장", "반려견 완전 자유", "모든 가족에게 적합", "공공데이터에 없으니 갈 수 없음", "(체중·견종)", "…"];
    const blob = JSON.stringify(all);
    for (const b of bad) expect(blob.includes(b)).toBe(false);
  });
});
