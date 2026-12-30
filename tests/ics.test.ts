import { describe, expect, it } from "vitest";
import { addDaysIso, buildIcs, dayBefore } from "../src/lib/ics";
import { categoryUrl, entityUrl, mapUrl, placePath, questionPath, questionUrl, withBase } from "../src/lib/links";
import snapshot from "../data/release/snapshot.json";

describe("ics", () => {
  it("방문일의 하루 전 날짜(YYYYMMDD)를 만든다", () => {
    expect(dayBefore("2027-01-05")).toBe("20270104");
    expect(dayBefore("2027-01-01")).toBe("20261231");
    expect(dayBefore("2027-03-01")).toBe("20270228");
    expect(addDaysIso("2027-01-05", 0)).toBe("2027-01-05");
  });

  it("잘못된 날짜를 거부한다", () => {
    expect(() => dayBefore("2027/01/05")).toThrow("INVALID_DATE");
  });

  it("전날 종일 일정·문의 문장·서비스 URL·출처가 들어가고 CRLF로 끝난다", () => {
    const ics = buildIcs({
      placeName: "롯데리조트 속초",
      companionLabel: "휠체어",
      visitDate: "2027-01-05",
      inquiry: "안녕하세요. 휠체어를 사용하는 가족과 방문하려고 합니다. 엘리베이터가 있을까요?",
      url: "https://gachi-gado-dwae.github.io/places/lotte-resort-sokcho/",
      weekStart: "2026-12-20",
      methodologyVersion: "7.2",
      now: new Date("2026-12-26T07:00:00Z"),
    });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270104");
    expect(ics).toContain("DTEND;VALUE=DATE:20270105");
    expect(ics).toContain("SUMMARY:출발 전 한마디 확인 — 롯데리조트 속초 (휠체어)");
    expect(ics).toContain("여행지: 롯데리조트 속초\\n동행: 휠체어");
    expect(ics).toContain("2026-12-20 측정 주 · v7.2");
    expect(ics).toContain("URL:https://gachi-gado-dwae.github.io/places/lotte-resort-sokcho/");
    expect(ics).toContain("DTSTAMP:20261226T070000Z");
    // 예약이라고 표시하지 않는다
    expect(ics).toContain("이 일정은 여행지 예약이 아니라");
  });

  it("쉼표·세미콜론·줄바꿈을 RFC 5545 규칙으로 이스케이프한다", () => {
    const ics = buildIcs({
      placeName: "A, B; C",
      companionLabel: "유모차",
      visitDate: "2027-02-01",
      inquiry: "첫째 줄\n둘째, 줄; 셋째",
      url: "https://example.test/",
      weekStart: "2026-12-20",
      methodologyVersion: "7.2",
      now: new Date("2026-12-26T07:00:00Z"),
    });
    expect(ics).toContain("A\\, B\\; C");
    expect(ics).toContain("첫째 줄\\n둘째\\, 줄\\; 셋째");
  });
});

describe("links", () => {
  it("GenRank 원문 주소 패턴", () => {
    expect(questionUrl("accommodations-best-family-resort")).toBe("https://www.genrank.com/ko-kr/q/accommodations-best-family-resort");
    expect(entityUrl("경복궁")).toBe(`https://www.genrank.com/ko-kr/e/${encodeURI("경복궁")}`);
    expect(categoryUrl("places-accommodations")).toBe("https://www.genrank.com/ko-kr/c/places-accommodations");
  });
  it("T20 ICS 출처 문구는 현재 스냅샷 측정 주·방법론을 그대로 쓴다", () => {
    const ics = buildIcs({
      placeName: "서울식물원", companionLabel: "반려견", visitDate: "2027-01-10",
      inquiry: "안녕하세요. 반려견과 방문하려고 합니다.", url: "https://example.test/places/seoul-botanic-park/?with=dog",
      weekStart: snapshot.weekStart, methodologyVersion: snapshot.methodologyVersion,
      now: new Date("2026-12-26T07:00:00Z"),
    });
    expect(ics).toContain(`${snapshot.weekStart} 측정 주 · v${snapshot.methodologyVersion}`);
    expect(ics).toContain("URL:https://example.test/places/seoul-botanic-park/?with=dog");
  });

  it("base 경로 헬퍼: 기본 루트에서는 그대로, 하위 경로에서는 앞에 붙인다", () => {
    expect(withBase("/places/a/")).toBe("/places/a/");
    expect(withBase("/")).toBe("/");
    expect(questionPath("q")).toBe("/questions/q/");
  });

  it("지도 검색 주소는 장소명과 주소를 인코딩한다", () => {
    const u = mapUrl("경복궁", "서울특별시 종로구 사직로 161");
    expect(u.startsWith("https://map.kakao.com/link/search/")).toBe(true);
    expect(u).toContain(encodeURIComponent("경복궁"));
    expect(placePath("gyeongbokgung")).toBe("/places/gyeongbokgung/");
  });
});
