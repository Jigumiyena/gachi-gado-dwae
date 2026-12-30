import { describe, expect, it } from "vitest";
import { BADGE_LABEL, badgeFor, FORBIDDEN_PHRASES, needsElevatorFor } from "../src/lib/badge";
import type { Evidence, Fact, Venue } from "../src/lib/types";

const unk = (field: string): Fact => ({ state: "unknown", field });
const yes = (text: string): Fact => ({ state: "yes", text });
const cond = (text: string): Fact => ({ state: "conditional", text });
const no = (text: string): Fact => ({ state: "no", text });

function evidence(partial: Partial<Evidence> = {}): Evidence {
  return {
    entrance: unk("exit"),
    approachRoute: unk("route"),
    internalRoute: unk("internalRoute"),
    verticalAccess: unk("elevator"),
    wheelchairRental: unk("wheelchair"),
    accessibleRestroom: unk("restroom"),
    accessibleParking: unk("parking"),
    strollerRental: unk("stroller"),
    nursingRoom: unk("lactationroom"),
    strollerRoute: unk("route"),
    petAllowed: unk("acmpyTypeCd"),
    petArea: unk("acmpyTypeCd"),
    petConditions: unk("acmpyPsmpCpam"),
    assistanceDog: unk("helpdog"),
    ...partial,
  };
}

const indoor: Venue = { stay: true, outdoor: false, areas: "객실과 식당", kind: "hotel" };
const outdoor: Venue = { stay: false, outdoor: true, areas: "해변", kind: "beach" };

describe("needsElevatorFor — 단층·해변·공원 오작동 수정 (P0-1)", () => {
  it("엘리베이터 기록이 있으면 층간 이동을 따진다", () => {
    expect(needsElevatorFor({ evidence: evidence({ verticalAccess: yes("엘리베이터 있음") }), venue: indoor })).toBe(true);
  });
  it("야외(해변·공원)에서 엘리베이터 기록이 없으면 조건으로 삼지 않는다", () => {
    expect(needsElevatorFor({ evidence: evidence(), venue: outdoor })).toBe(false);
  });
  it("실내 시설인데 엘리베이터 기록이 없으면 확인 불가(null)", () => {
    expect(needsElevatorFor({ evidence: evidence(), venue: indoor })).toBeNull();
  });
});

describe("badgeFor — 휠체어 (출입구·접근로까지만 확인)", () => {
  it("출입구·접근로·엘리베이터가 모두 확인되면 자료 확인", () => {
    const e = evidence({ entrance: yes("주출입구 턱 없음"), approachRoute: yes("출입구까지 경사로"), verticalAccess: yes("엘리베이터 있음") });
    expect(badgeFor("wheelchair", e, true, true)).toBe("confirmed");
  });
  it("야외 단층형은 엘리베이터 기록이 없어도 출입구·접근로가 확인되면 자료 확인", () => {
    const e = evidence({ entrance: yes("주출입구 턱 없음"), approachRoute: yes("출입구까지 턱 없음") });
    expect(badgeFor("wheelchair", e, true, false)).toBe("confirmed");
  });
  it("실내인데 엘리베이터 기록이 없으면(층간 이동 미확인) 조건 확인", () => {
    const e = evidence({ entrance: yes("경사로"), approachRoute: yes("경사로") });
    expect(badgeFor("wheelchair", e, true, null)).toBe("partial");
  });
  it("접근로에 조건이 있으면 조건 확인", () => {
    const e = evidence({ entrance: yes("경사로"), approachRoute: cond("모래가 있음"), verticalAccess: yes("엘리베이터") });
    expect(badgeFor("wheelchair", e, true, true)).toBe("partial");
  });
  it("엘리베이터가 없다고 적힌 장소는 자료 확인으로 올리지 않는다", () => {
    const e = evidence({ entrance: yes("경사로"), approachRoute: yes("경사로"), verticalAccess: no("엘리베이터 없음") });
    expect(badgeFor("wheelchair", e, true, true)).toBe("partial");
  });
  it("대여 안내만 있으면 추가 확인 필요", () => {
    const e = evidence({ wheelchairRental: yes("대여가능") });
    expect(badgeFor("wheelchair", e, true, null)).toBe("unknown");
  });
  it("명시적 이용 불가(no)는 이용 제한", () => {
    const e = evidence({ entrance: no("계단만 있음") });
    expect(badgeFor("wheelchair", e, true, null)).toBe("restricted");
  });
  it("매칭 실패면 추가 확인 필요", () => {
    const e = evidence({ entrance: yes("경사로"), approachRoute: yes("경사로"), verticalAccess: yes("엘리베이터") });
    expect(badgeFor("wheelchair", e, false, true)).toBe("unknown");
  });
  it("상충하는 근거(conflict)면 자동 긍정 판정을 하지 않는다", () => {
    const e = evidence({ entrance: { state: "conflict", text: "가능/불가" }, approachRoute: yes("경사로"), verticalAccess: yes("엘리베이터") });
    expect(badgeFor("wheelchair", e, true, true)).toBe("unknown");
  });
});

describe("badgeFor — 유모차 (휠체어 기준 출입구 안내를 승격하지 않음)", () => {
  it("출입구·접근로가 확인돼도 유모차 통행 항목이 없으면 추가 확인 필요", () => {
    const e = evidence({ entrance: yes("경사로"), approachRoute: yes("경사로"), verticalAccess: yes("엘리베이터"), strollerRoute: unk("route") });
    expect(badgeFor("stroller", e, true, true)).toBe("unknown");
  });
  it("유모차 통행 항목이 명시되면 자료 확인", () => {
    const e = evidence({ entrance: yes("무단차"), strollerRoute: yes("유모차 통행 가능"), verticalAccess: yes("엘리베이터") });
    expect(badgeFor("stroller", e, true, true)).toBe("confirmed");
  });
  it("휠체어 기준 출입구가 '불가'여도 유모차 전용 통행 제한이 없으면 이용 제한으로 올리지 않는다 (GPT 87회차 7-6 B)", () => {
    const e = evidence({ entrance: no("계단만 있음"), strollerRoute: unk("route") });
    expect(badgeFor("stroller", e, true, false)).toBe("unknown");
  });
  it("유모차 전용 통행(strollerRoute)에 제한이 명시된 경우에만 이용 제한", () => {
    const e = evidence({ strollerRoute: no("유모차 통행 불가") });
    expect(badgeFor("stroller", e, true, false)).toBe("restricted");
  });
  it("유모차 전용 통행이 확인되면 휠체어 기준 출입구가 '불가'여도 자료 확인", () => {
    const e = evidence({ entrance: no("계단만 있음"), strollerRoute: yes("유모차 통행 가능") });
    expect(badgeFor("stroller", e, true, false)).toBe("confirmed");
  });
});

describe("badgeFor — 반려견", () => {
  it("불허는 이용 제한", () => {
    const e = evidence({ petAllowed: { state: "no", text: "반려견 출입 금지" } });
    expect(badgeFor("dog", e, true, null)).toBe("restricted");
  });
  it("일부 구역만 허용하면 조건 확인", () => {
    const e = evidence({ petAllowed: cond("일부구역 동반가능"), petArea: cond("일부구역"), petConditions: cond("목줄 착용") });
    expect(badgeFor("dog", e, true, null)).toBe("partial");
  });
  it("전 구역 + 전 견종 + 조건은 조건 확인, 조건이 없으면 자료 확인", () => {
    const withCond = evidence({ petAllowed: yes("전구역 동반가능"), petArea: yes("전구역"), petConditions: cond("맹견 입마개") });
    expect(badgeFor("dog", withCond, true, null)).toBe("partial");
    const clean = evidence({ petAllowed: yes("전구역 동반가능"), petArea: yes("전구역"), petConditions: yes("제한 없음") });
    expect(badgeFor("dog", clean, true, null)).toBe("confirmed");
  });
  it("보조견(helpdog) 허용만으로는 일반 반려견을 판정하지 않는다", () => {
    const e = evidence({ assistanceDog: yes("보조견 동반 가능") });
    expect(badgeFor("dog", e, true, null)).toBe("unknown");
  });
});

describe("배지 공개명·금지 문구", () => {
  it("배지 4종 공개명은 자료 확인 / 조건 확인 / 추가 확인 필요 / 이용 제한", () => {
    expect(BADGE_LABEL).toEqual({ confirmed: "자료 확인", partial: "조건 확인", unknown: "추가 확인 필요", restricted: "이용 제한" });
  });
  it("금지 문구 목록은 18종이다", () => {
    expect(FORBIDDEN_PHRASES).toHaveLength(18);
  });
});
