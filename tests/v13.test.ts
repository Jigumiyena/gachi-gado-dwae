import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import {
  addRecentPlace,
  clearList,
  loadRecentPlaces,
  loadSavedPlaces,
  MAX_RECENT_PLACES,
  MAX_SAVED_PLACES,
  RECENT_PLACES_KEY,
  SAVED_PLACES_KEY,
  toggleSavedPlace,
  writeList,
  type SavedPlaceEntry,
  type StorageLike,
} from "../src/lib/localStore";
import { buildWeekNotice, daysBetweenYmd, kstTodayYmd } from "../src/lib/weekNotice";

const src = (p: string) => readFileSync(p, "utf8");

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe("v1.3 (2026-12-31). 저장한 장소(찜) · 최근 본 곳 — localStorage 순수 함수", () => {
  it("저장 목록: 추가 → 같은 곳을 다시 누르면 해제, 최신순, 최대 30곳", () => {
    const a = { slug: "gyeongbokgung", name: "경복궁" };
    const b = { slug: "seoul-botanic-park", name: "서울식물원" };
    const one = toggleSavedPlace([], a, 1000);
    expect(one).toEqual([{ ...a, savedAt: 1000 }]);
    const two = toggleSavedPlace(one, b, 2000);
    expect(two.map((x) => x.slug)).toEqual([b.slug, a.slug]);
    const off = toggleSavedPlace(two, a, 3000);
    expect(off.map((x) => x.slug)).toEqual([b.slug]);
    let many: SavedPlaceEntry[] = [];
    for (let i = 0; i < MAX_SAVED_PLACES + 5; i++) many = toggleSavedPlace(many, { slug: `s-${i}`, name: `곳 ${i}` }, i);
    expect(many).toHaveLength(MAX_SAVED_PLACES);
    expect(many[0].slug).toBe(`s-${MAX_SAVED_PLACES + 4}`);
    // 원본 배열은 바뀌지 않는다
    expect(two).toHaveLength(2);
  });

  it("최근 본 곳: 중복 없이 맨 앞으로, 최대 6곳", () => {
    let list = addRecentPlace([], { slug: "a", name: "A" }, 1);
    list = addRecentPlace(list, { slug: "b", name: "B" }, 2);
    list = addRecentPlace(list, { slug: "a", name: "A" }, 3);
    expect(list.map((x) => x.slug)).toEqual(["a", "b"]);
    expect(list[0].viewedAt).toBe(3);
    for (let i = 0; i < 9; i++) list = addRecentPlace(list, { slug: `r-${i}`, name: `R ${i}` }, 10 + i);
    expect(list).toHaveLength(MAX_RECENT_PLACES);
    expect(list[0].slug).toBe("r-8");
  });

  it("저장·읽기: 없음 · 정상 · 깨진 JSON · 잘못된 항목 · 저장 실패를 구분한다", () => {
    const empty = memoryStorage();
    expect(loadSavedPlaces(empty)).toEqual({ ok: true, items: [] });
    expect(loadSavedPlaces(null)).toEqual({ ok: false, items: [] });

    const store = memoryStorage();
    expect(writeList(store, SAVED_PLACES_KEY, [{ slug: "x", name: "X", savedAt: 5 }])).toBe(true);
    expect(loadSavedPlaces(store).items).toEqual([{ slug: "x", name: "X", savedAt: 5 }]);

    const corrupt = memoryStorage({ [SAVED_PLACES_KEY]: "{not json" });
    expect(loadSavedPlaces(corrupt)).toEqual({ ok: false, items: [] });

    const mixed = memoryStorage({
      [RECENT_PLACES_KEY]: JSON.stringify([{ slug: "ok", name: "좋은 곳", viewedAt: 1 }, { slug: "", name: "x" }, null, { slug: "dup", name: "D", viewedAt: 2 }, { slug: "dup", name: "D2", viewedAt: 3 }]),
    });
    const rec = loadRecentPlaces(mixed);
    expect(rec.ok).toBe(true);
    expect(rec.items.map((x) => x.slug)).toEqual(["ok", "dup"]);

    const full: StorageLike = {
      getItem: () => null,
      setItem: () => { throw new Error("QuotaExceededError"); },
      removeItem: () => { throw new Error("SecurityError"); },
    };
    expect(writeList(full, SAVED_PLACES_KEY, [])).toBe(false);
    expect(clearList(full, SAVED_PLACES_KEY)).toBe(false);
    expect(clearList(store, SAVED_PLACES_KEY)).toBe(true);
    expect(loadSavedPlaces(store).items).toEqual([]);
  });
});

describe("v1.3. 측정 주 갱신 안내 — 7일이 지나면 재확인 안내로 바뀐다", () => {
  it("날짜 차이와 KST 오늘 날짜", () => {
    expect(daysBetweenYmd("2026-12-20", "2026-12-31")).toBe(11);
    expect(daysBetweenYmd("2026-12-20", "2026-12-27")).toBe(7);
    expect(daysBetweenYmd("bad", "2026-12-31")).toBeNaN();
    // 2026-12-31 00:30 UTC = 09:30 KST (같은 날) / 15:30 UTC = 다음 날 00:30 KST
    expect(kstTodayYmd(new Date("2026-12-31T00:30:00Z"))).toBe("2026-12-31");
    expect(kstTodayYmd(new Date("2026-12-31T15:30:00Z"))).toBe("2027-01-01");
  });

  it("7일 이내는 이번 주 안내, 8일 이상은 재확인 안내(stale)", () => {
    const fresh = buildWeekNotice("2026-12-20", "2026-12-26", "2026-12-27");
    expect(fresh.stale).toBe(false);
    expect(fresh.message).toContain("2026-12-20");
    expect(fresh.message).toContain("2026-12-26");
    const stale = buildWeekNotice("2026-12-20", "2026-12-26", "2026-12-31");
    expect(stale.stale).toBe(true);
    expect(stale.daysSinceWeekStart).toBe(11);
    expect(stale.message).toContain("11일");
    expect(stale.message).toContain("GenRank.com");
    const bad = buildWeekNotice("", "", "");
    expect(bad.stale).toBe(false);
    expect(bad.message).toContain("확인할 수 없어요");
  });
});

describe("v1.3. GenRank.com API v2 호출 스크립트 (scripts/fetch-genrank.mjs)", () => {
  it("스크립트가 저장소 루트 가까이에 있고, 호출 베이스 URL 이 https://www.genrank.com/api/v2/ 다", () => {
    const code = src("scripts/fetch-genrank.mjs");
    expect(code).toContain("https://www.genrank.com/api/v2/");
    expect(code).toContain("GENRANK_API_KEY");
    expect(code).toContain("Authorization");
    expect(code).toContain("fetchImpl");
    // 실제 키로 보이는 64자리 hex 문자열이 코드에 없다
    expect(code).not.toMatch(/[a-f0-9]{64}/i);
  });

  it("CLI --list / --dry-run 이 실제 엔드포인트 URL 을 보여 주고, 키 없이 실패한다", () => {
    const list = execFileSync(process.execPath, ["scripts/fetch-genrank.mjs", "--list"], { encoding: "utf8" });
    expect(list).toContain("https://www.genrank.com/api/v2/");
    for (const p of ["runs", "categories", "questions/results", "entities/"]) expect(list).toContain(p);
    const dry = execFileSync(process.execPath, ["scripts/fetch-genrank.mjs", "--dry-run", "runs", "runs?language=ko"], { encoding: "utf8" });
    expect(dry).toContain("https://www.genrank.com/api/v2/runs?language=ko");
    const env = { ...process.env };
    delete env.GENRANK_API_KEY;
    let failed = false;
    try {
      execFileSync(process.execPath, ["scripts/fetch-genrank.mjs", "runs", "runs?language=ko"], { encoding: "utf8", env });
    } catch (e) {
      failed = true;
      expect(String((e as { stderr?: string }).stderr)).toContain("GENRANK_API_KEY_MISSING");
      expect(String((e as { stderr?: string }).stderr)).not.toContain("Bearer");
    }
    expect(failed).toBe(true);
  });

  it("요청 함수: URL 범위 제한 · 키 누락 · 200 응답 · 429/500 오류 처리 (키를 메시지에 남기지 않음)", async () => {
    const mod = (await import(pathToFileURL(path.resolve("scripts/fetch-genrank.mjs")).href)) as {
      GENRANK_API_BASE: string;
      GENRANK_ENDPOINTS: ReadonlyArray<{ id: string; method: string; path: string }>;
      buildGenRankUrl(apiPath: string): URL;
      requestGenRank(apiPath: string, opts?: { apiKey?: string; fetchImpl?: unknown; timeoutMs?: number }): Promise<{ status: number; bodyText: string; safeHeaders: Record<string, string> }>;
    };
    expect(mod.GENRANK_API_BASE).toBe("https://www.genrank.com/api/v2/");
    expect(mod.buildGenRankUrl("runs?language=ko").href).toBe("https://www.genrank.com/api/v2/runs?language=ko");
    expect(mod.buildGenRankUrl("/entities/gyeongbokgung?language=ko").href).toBe("https://www.genrank.com/api/v2/entities/gyeongbokgung?language=ko");
    expect(() => mod.buildGenRankUrl("https://evil.example/api/v2/runs")).toThrow(/GENRANK_PATH_INVALID/);
    expect(() => mod.buildGenRankUrl("../other")).toThrow(/GENRANK_PATH_INVALID/);
    expect(() => mod.buildGenRankUrl("")).toThrow(/GENRANK_PATH_REQUIRED/);

    await expect(mod.requestGenRank("runs?language=ko", { apiKey: "" })).rejects.toThrow(/GENRANK_API_KEY_MISSING/);
    await expect(mod.requestGenRank("runs?language=ko", { apiKey: "" })).rejects.not.toThrow(/Bearer/);

    const calls: Array<{ url: string; init: { headers: Record<string, string> } }> = [];
    const okFetch = async (url: URL, init: { headers: Record<string, string> }) => {
      calls.push({ url: url.href, init });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json", "x-quota-remaining": "990", "set-cookie": "secret=1" },
      });
    };
    const ok = await mod.requestGenRank("runs?language=ko", { apiKey: "test-key", fetchImpl: okFetch });
    expect(ok.status).toBe(200);
    expect(JSON.parse(ok.bodyText)).toEqual({ ok: true });
    expect(calls[0].url).toBe("https://www.genrank.com/api/v2/runs?language=ko");
    expect(calls[0].init.headers.Authorization).toBe("Bearer test-key");
    expect(ok.safeHeaders["x-quota-remaining"]).toBe("990");
    expect(ok.safeHeaders["set-cookie"]).toBeUndefined();
    expect(ok.safeHeaders.http_status).toBe("200");

    const rateLimited = async () => new Response("slow down", { status: 429, headers: { "retry-after": "30" } });
    await expect(mod.requestGenRank("runs?language=ko", { apiKey: "test-key", fetchImpl: rateLimited })).rejects.toThrow(/GENRANK_RATE_LIMITED.*429.*30/);
    const serverError = async () => new Response("oops", { status: 500 });
    await expect(mod.requestGenRank("runs?language=ko", { apiKey: "test-key", fetchImpl: serverError })).rejects.toThrow(/GENRANK_HTTP_ERROR: HTTP 500/);
    const networkError = async () => { throw new TypeError("fetch failed"); };
    await expect(mod.requestGenRank("runs?language=ko", { apiKey: "test-key", fetchImpl: networkError })).rejects.toThrow(/GENRANK_NETWORK_ERROR/);
  });
});

describe("v1.3. README 최상단 노출 · 화면 기능 연결", () => {
  const readme = src("README.md");
  const top = readme.slice(0, readme.indexOf("## 데이터 처리 원칙"));

  it("README 첫 화면에 라이브·저장소·대표 영상·화면 스크린샷이 있다", () => {
    expect(top).toContain("https://jigumiyena.github.io/gachi-gado-dwae/");
    expect(top).toContain("https://github.com/Jigumiyena/gachi-gado-dwae");
    expect(top).toContain("https://youtu.be/NqBtv0tThbM");
    expect(top).toContain("docs/screenshots/home-1440x900.png");
    expect(top).toContain("docs/screenshots/home-390x844.png");
    for (const f of ["docs/screenshots/home-1440x900.png", "docs/screenshots/home-390x844.png"]) {
      expect(existsSync(f), f).toBe(true);
    }
  });

  it("README 첫 화면에 GenRank.com API v2 호출 코드 경로·엔드포인트·실행 명령이 있다", () => {
    expect(top).toContain("scripts/fetch-genrank.mjs");
    expect(top).toContain("scripts/python/grk_fetch.py");
    expect(top).toContain("https://www.genrank.com/api/v2/");
    for (const ep of ["/api/v2/runs?language=ko", "/api/v2/categories", "/api/v2/questions/results", "/api/v2/entities/"]) {
      expect(top).toContain(ep);
    }
    expect(top).toContain("node scripts/fetch-genrank.mjs");
    expect(top).toContain("GENRANK_API_KEY");
  });

  it("홈·장소 화면에 저장(찜)·최근 본 곳·빈 결과/오류/초기화 안내·측정 주 배너가 연결돼 있다", () => {
    const idx = src("src/pages/index.astro");
    const ticket = src("src/components/PlaceTicket.astro");
    const place = src("src/pages/places/[slug].astro");
    const banner = src("src/components/WeekBanner.astro");
    expect(ticket).toContain("data-save-place");
    expect(ticket).toContain("data-save-status");
    for (const needle of [
      "data-keep", "data-saved-list", "data-recent-list", "data-clear-saved", "data-clear-recent",
      "data-reset-filters", "data-reset-search", "data-app-status", "loadSavedPlaces", "loadRecentPlaces",
      "toggleSavedPlace", "addRecentPlace", "localStorage",
    ]) expect(idx, needle).toContain(needle);
    expect(idx).toContain("<WeekBanner />");
    expect(place).toContain("<WeekBanner />");
    expect(place).toContain("toggleSaveForPage");
    expect(place).toContain("data-app-status");
    expect(banner).toContain("data-week-banner");
    expect(banner).toContain("buildWeekNotice");
    // 새 위젯은 서버 호출·외부 API 키를 쓰지 않는다
    expect(idx).not.toContain("GENRANK_API_KEY");
    expect(place).not.toContain("GENRANK_API_KEY");
  });
});
