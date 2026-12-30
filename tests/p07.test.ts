import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import placesJson from "../data/release/places.json";
import { jsonForScript } from "../src/lib/safeJson";
import type { Place } from "../src/lib/types";

const places = placesJson as unknown as Place[];
const src = (path: string) => readFileSync(path, "utf8");

/** P0-7 (v1.2.2, 2026-12-30) — 대표 10곳 온라인 자료 대조 + 인라인 JSON 이스케이프 */

const AUDITED = [
  "gyeongbokgung",
  "seoul-botanic-park",
  "mmca-seoul",
  "korean-folk-village",
  "legoland-korea-resort",
  "daecheon-beach",
  "songdo-beach-busan",
  "camellia-hill",
  "lotte-resort-sokcho",
  "gyeonggi-childrens-museum",
];

describe("P0-7. 인라인 JSON 이스케이프 (P2 보안)", () => {
  it("jsonForScript 는 <, >, & 를 \\uXXXX 로 바꾸고 JSON.parse 결과는 원래 값과 같다", () => {
    const value = { name: "</script><script>alert('x')</script>", note: "a & b > c", line: "x\u2028y\u2029z" };
    const out = jsonForScript(value);
    expect(out).not.toContain("<");
    expect(out).not.toContain(">");
    expect(out).not.toContain("&");
    expect(out).toContain("\\u003c");
    expect(JSON.parse(out)).toEqual(value);
  });

  it("인라인 JSON 3곳(홈 · 장소 · JSON-LD)은 모두 jsonForScript 를 쓴다", () => {
    const base = src("src/layouts/Base.astro");
    const idx = src("src/pages/index.astro");
    const place = src("src/pages/places/[slug].astro");
    expect(base).toContain("set:html={jsonForScript(jsonLd)}");
    expect(idx).toContain("set:html={jsonForScript(clientData)}");
    expect(place).toContain("set:html={jsonForScript(client)}");
    for (const code of [base, idx, place]) {
      expect(code).not.toContain("set:html={JSON.stringify(");
    }
  });
});

describe("P0-7. 대표 10곳 온라인 자료 대조(사람 검수 2026-12-30)", () => {
  const audited = places.filter((p) => p.onlineAudit);

  it("대표 10곳에만 onlineAudit 이 있고 날짜는 2026-12-30 이다", () => {
    expect(audited.map((p) => p.slug).sort()).toEqual([...AUDITED].sort());
    expect(audited).toHaveLength(10);
    for (const p of audited) {
      const a = p.onlineAudit!;
      expect(a.date, p.slug).toBe("2026-12-30");
      expect(["aligned", "diff"], p.slug).toContain(a.status);
      expect(a.summary.length, p.slug).toBeGreaterThan(20);
      expect(a.items.length, p.slug).toBeGreaterThanOrEqual(3);
      expect(a.sources.length, p.slug).toBeGreaterThanOrEqual(2);
      for (const it of a.items) {
        expect(it.label.length, p.slug).toBeGreaterThan(0);
        expect(it.text.length, p.slug).toBeGreaterThan(10);
      }
      for (const s of a.sources) {
        expect(s.url, p.slug).toMatch(/^https?:\/\/[\x21-\x7e]+$/);
        expect(s.label.length, p.slug).toBeGreaterThan(0);
      }
    }
  });

  it("일치 3곳 · 차이·보완 7곳으로 나뉜다", () => {
    const aligned = audited.filter((p) => p.onlineAudit!.status === "aligned").map((p) => p.slug).sort();
    const diff = audited.filter((p) => p.onlineAudit!.status === "diff").map((p) => p.slug).sort();
    expect(aligned).toEqual(["camellia-hill", "gyeongbokgung", "seoul-botanic-park"]);
    expect(diff).toEqual([
      "daecheon-beach",
      "gyeonggi-childrens-museum",
      "korean-folk-village",
      "legoland-korea-resort",
      "lotte-resort-sokcho",
      "mmca-seoul",
      "songdo-beach-busan",
    ]);
  });

  it("현장에서 바로 쓸 수 있는 차이·보완 항목이 각 장소에 들어 있다", () => {
    const diffText = (slug: string) =>
      places.find((p) => p.slug === slug)!.onlineAudit!.items.filter((i) => i.diff).map((i) => `${i.label} ${i.text}`).join(" ");

    expect(diffText("korean-folk-village")).toContain("반려동물은 입장할 수 없습니다");
    expect(diffText("lotte-resort-sokcho")).toContain("반려동물 동반 입실 불가");
    expect(diffText("gyeonggi-childrens-museum")).toContain("대여하지 않습니다");
    expect(diffText("mmca-seoul")).toContain("14면");
    expect(diffText("mmca-seoul")).toContain("수동 2대·전동 1대");
    expect(diffText("daecheon-beach")).toContain("7월 24일~8월 9일");
    expect(diffText("daecheon-beach")).toContain("펫비치");
    expect(diffText("songdo-beach-busan")).toContain("애완동물 동반 없음");
    expect(diffText("legoland-korea-resort")).toContain("베이비 케어");
  });

  it("장소 페이지에 온라인 자료 대조 표와 상단 안내를 렌더하도록 템플릿이 연결돼 있다", () => {
    const place = src("src/pages/places/[slug].astro");
    expect(place).toContain('data-field="online-audit-banner"');
    expect(place).toContain('id="online-audit"');
    expect(place).toContain("사람 검수(온라인 자료 대조)를 ${p.onlineAudit.date}에 마쳤습니다");
  });
});
