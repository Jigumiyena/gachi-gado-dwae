import { describe, expect, it } from "vitest";
import {
  bigramSimilarity, chooseMatch, districtOf, normalizeName, provinceOf, regionFromDescription, scoreCandidate,
} from "../src/lib/match";
import places from "../data/release/places.json";
import matched from "../data/matched.json";
import type { Place } from "../src/lib/types";

describe("normalizeName", () => {
  it("대소문자·공백·기호·괄호 설명을 정리하되 지점·지역은 남긴다", () => {
    expect(normalizeName("N 서울 타워")).toBe("n서울타워");
    expect(normalizeName("N서울타워")).toBe("n서울타워");
    expect(normalizeName("서울숲(공원)")).toBe("서울숲");
    expect(normalizeName("○○호텔(제주점)")).toBe("○○호텔".replace(/[^0-9a-z가-힣]/g, ""));
    expect(normalizeName("경주 불국사 [유네스코 세계유산]")).toBe("경주불국사");
  });
});

describe("bigramSimilarity", () => {
  it("같으면 1, 다르면 1 미만", () => {
    expect(bigramSimilarity("경복궁", "경복궁")).toBe(1);
    expect(bigramSimilarity("파크로쉬리조트", "파크로쉬리조트앤웰니스")).toBeLessThan(0.9);
    expect(bigramSimilarity("", "x")).toBe(0);
  });
});

describe("지역 추출", () => {
  it("GenRank 설명에서 시도·시군구 힌트를 뽑는다", () => {
    expect(regionFromDescription("강원도 평창군에 위치한 종합 리조트")).toMatchObject({ province: "강원", district: "평창군" });
    expect(regionFromDescription("서울 강남구 삼성동에 있는 복합문화공간")).toMatchObject({ province: "서울", district: "강남구" });
    expect(regionFromDescription("대한민국 역사와 문화를 대표하는 국립박물관")).toMatchObject({ province: null });
  });
  it("관광공사 주소에서 시도·시군구를 뽑는다", () => {
    expect(provinceOf("강원특별자치도 평창군 진부면 진고개로 231")).toBe("강원");
    expect(districtOf("강원특별자치도 평창군 진부면 진고개로 231")).toBe("평창");
    expect(provinceOf("제주특별자치도 서귀포시 안덕면 병악로 166")).toBe("제주");
    expect(districtOf("서울특별시 종로구 사직로 161")).toBe("종로");
  });
});

describe("scoreCandidate / chooseMatch", () => {
  it("이름 일치 + 시도 일치 후보가 유일하면 A", () => {
    const d = chooseMatch(
      { name: "경복궁", region: { province: "서울", district: null } },
      [
        { id: "126508", name: "경복궁", address: "서울특별시 종로구 사직로 161" },
        { id: "4183492", name: "경복궁 구월점", address: "인천광역시 남동구 인주대로 593" },
      ],
    );
    expect(d.grade).toBe("A");
    expect(d.best?.candidate.id).toBe("126508");
  });

  it("지점 후보(○○점)는 차단되고, 같은 이름 후보가 여러 개면 C", () => {
    const sc = scoreCandidate({ name: "경복궁", region: { province: "서울", district: null } }, { id: "4183492", name: "경복궁 구월점", address: "인천광역시 남동구" });
    expect(sc.blocked).toBe(true);
    expect(sc.reasons).toContain("BRANCH_MISMATCH");

    const d = chooseMatch(
      { name: "송도해수욕장", region: { province: "부산", district: null } },
      [
        { id: "1", name: "부산 송도해수욕장", address: "부산광역시 서구 송도해변로 100" },
        { id: "2", name: "부산 송도해수욕장", address: "부산광역시 사하구" },
      ],
    );
    expect(d.grade).toBe("C");
  });

  it("지역 근거가 없으면 B (판정하지 않음)", () => {
    const d = chooseMatch(
      { name: "국립중앙박물관", region: { province: null, district: null } },
      [{ id: "129703", name: "국립중앙박물관", address: "서울특별시 용산구 서빙고로 137" }],
    );
    expect(d.grade).toBe("B");
  });

  it("시도가 다르면 차단되고 D", () => {
    const sc = scoreCandidate(
      { name: "롯데리조트 속초", region: { province: "부산", district: null } },
      { id: "2662936", name: "롯데리조트 속초", address: "강원특별자치도 속초시 대포항길 186" },
    );
    expect(sc.blocked).toBe(true);
    expect(sc.reasons).toContain("PROVINCE_CONFLICT");
  });

  it("이름이 너무 다르면 D", () => {
    const d = chooseMatch(
      { name: "수와래", region: { province: null, district: null } },
      [{ id: "1", name: "국립중앙박물관", address: "서울특별시 용산구" }],
    );
    expect(d.grade).toBe("D");
  });

  it("복합 시설명 후보는 차단된다", () => {
    const sc = scoreCandidate({ name: "소노벨 비발디파크", region: { province: "강원", district: null } }, { id: "136636", name: "소노벨·소노캄 비발디파크", address: "강원특별자치도 홍천군" });
    expect(sc.reasons).toContain("COMPOUND_CANDIDATE");
    expect(sc.blocked).toBe(true);
  });
});

describe("공개 장소 30곳의 매칭 기록", () => {
  it("모든 공개 장소가 등급 A이고 이름 일치·지역 일치 중 하나 이상을 갖는다", () => {
    const all = places as unknown as Place[];
    for (const p of all) {
      expect(p.match.grade).toBe("A");
      expect(p.match.nameSim).toBeGreaterThanOrEqual(0.95);
      expect(p.match.provMatch || p.match.distMatch).toBe(true);
    }
    const counts = (matched as { summary: Record<string, number> }).summary;
    expect(counts.A).toBe(all.length);
    expect(counts.B + counts.C + counts.D).toBeGreaterThan(80);
  });
});
