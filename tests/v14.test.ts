import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const src = (p: string) => readFileSync(p, "utf8");

type RunRow = {
  id: string; week_start: string; status: string; language?: string; scope?: string; questions_completed?: number;
};
type RefreshStatus = {
  checkedAt: string; snapshotWeek: string | null; snapshotMethodologyVersion: string | null;
  latestCompletedWeek: string | null; latestCompletedRunId: string | null; latestCompletedQuestions: number | null;
  latestMethodologyVersion: string | null; newWeekAvailable: boolean; methodologyChanged: boolean; status: string;
};
type WeeklyRefreshModule = {
  pickLatestCompletedRun: (payload: unknown, opts?: { language?: string; scope?: string }) => RunRow | null;
  summarizeRefresh: (args: { snapshot: { weekStart: string; methodologyVersion: string }; runsPayload: unknown; checkedAt: string }) => RefreshStatus;
  sameStatus: (a: unknown, b: unknown) => boolean;
};

let cached: Promise<WeeklyRefreshModule> | null = null;
function loadWeeklyRefresh(): Promise<WeeklyRefreshModule> {
  if (!cached) cached = import(pathToFileURL(path.resolve("scripts/weekly-refresh.mjs")).href) as Promise<WeeklyRefreshModule>;
  return cached;
}

const runsPayload = (overrides: Partial<{ methodology: string; runs: RunRow[] }> = {}) => ({
  meta: { api_version: "v2", language: "ko", scope: "national", methodology_version: overrides.methodology ?? "7.3" },
  runs: overrides.runs ?? [
    { id: "failed-1227", week_start: "2026-12-27", status: "failed", language: "ko", scope: "national", questions_completed: 0 },
    { id: "done-1227-small", week_start: "2026-12-27", status: "completed", language: "ko", scope: "national", questions_completed: 500 },
    { id: "done-1227-full", week_start: "2026-12-27", status: "completed", language: "ko", scope: "national", questions_completed: 2939 },
    { id: "done-1220", week_start: "2026-12-20", status: "completed", language: "ko", scope: "national", questions_completed: 2938 },
  ],
});

describe("v1.4 (2026-12-31). 주간 자동 갱신 확인 — scripts/weekly-refresh.mjs 순수 함수", () => {
  it("최신 완료 측정 주: 실패 실행은 빼고, 같은 주의 완료 실행이 여럿이면 질문을 더 많이 잰 쪽을 고른다", async () => {
    const mod = await loadWeeklyRefresh();
    const latest = mod.pickLatestCompletedRun(runsPayload());
    expect(latest?.week_start).toBe("2026-12-27");
    expect(latest?.status).toBe("completed");
    expect(latest?.id).toBe("done-1227-full");
    expect(latest?.questions_completed).toBe(2939);
  });

  it("다른 언어·범위의 실행과 완료되지 않은 주는 고르지 않는다", async () => {
    const mod = await loadWeeklyRefresh();
    const payload = runsPayload({
      runs: [
        { id: "ja", week_start: "2027-01-03", status: "completed", language: "ja", scope: "national", questions_completed: 9 },
        { id: "us", week_start: "2027-01-03", status: "completed", language: "ko", scope: "region", questions_completed: 9 },
        { id: "running", week_start: "2027-01-03", status: "running", language: "ko", scope: "national", questions_completed: 0 },
        { id: "ok", week_start: "2026-12-27", status: "completed", language: "ko", scope: "national", questions_completed: 2939 },
      ],
    });
    expect(mod.pickLatestCompletedRun(payload)?.id).toBe("ok");
    expect(mod.pickLatestCompletedRun({ runs: [] })).toBeNull();
    expect(mod.pickLatestCompletedRun(null)).toBeNull();
  });

  it("사이트 스냅샷이 최신 완료 주와 같으면 up_to_date · 새 주 없음", async () => {
    const mod = await loadWeeklyRefresh();
    const status = mod.summarizeRefresh({
      snapshot: { weekStart: "2026-12-27", methodologyVersion: "7.3" },
      runsPayload: runsPayload(),
      checkedAt: "2026-12-31T00:00:00.000Z",
    });
    expect(status.status).toBe("up_to_date");
    expect(status.newWeekAvailable).toBe(false);
    expect(status.methodologyChanged).toBe(false);
    expect(status.latestCompletedWeek).toBe("2026-12-27");
  });

  it("더 새로운 완료 주가 있으면 new_week_available · 방법론이 다르면 methodologyChanged=true", async () => {
    const mod = await loadWeeklyRefresh();
    const status = mod.summarizeRefresh({
      snapshot: { weekStart: "2026-12-20", methodologyVersion: "7.2" },
      runsPayload: runsPayload(),
      checkedAt: "2026-12-31T01:39:45.999Z",
    });
    expect(status.status).toBe("new_week_available");
    expect(status.newWeekAvailable).toBe(true);
    expect(status.methodologyChanged).toBe(true);
    expect(status.snapshotWeek).toBe("2026-12-20");
    expect(status.snapshotMethodologyVersion).toBe("7.2");
    expect(status.latestMethodologyVersion).toBe("7.3");
    expect(status.latestCompletedQuestions).toBe(2939);
    // 화면 데이터(snapshot)는 이 결과로 바뀌지 않는다 — 스크립트는 기록만 만든다
    expect(src("scripts/weekly-refresh.mjs")).not.toMatch(/data[\\/]release[\\/](places|questions|categories|findings)\.json["']\s*,\s*["']w/);
  });

  it("같은 주인데 방법론만 바뀐 경우: 새 주는 아니지만 methodologyChanged=true", async () => {
    const mod = await loadWeeklyRefresh();
    const status = mod.summarizeRefresh({
      snapshot: { weekStart: "2026-12-27", methodologyVersion: "7.2" },
      runsPayload: runsPayload(),
      checkedAt: "2026-12-31T00:00:00.000Z",
    });
    expect(status.status).toBe("up_to_date");
    expect(status.newWeekAvailable).toBe(false);
    expect(status.methodologyChanged).toBe(true);
  });

  it("sameStatus: checkedAt 만 다르면 같은 상태로 보고, 측정 주·판정이 바뀌면 다르다고 본다", async () => {
    const mod = await loadWeeklyRefresh();
    const base = mod.summarizeRefresh({
      snapshot: { weekStart: "2026-12-20", methodologyVersion: "7.2" },
      runsPayload: runsPayload(),
      checkedAt: "2026-12-31T01:00:00.000Z",
    });
    const later = { ...base, checkedAt: "2027-01-04T00:17:00.000Z" };
    expect(mod.sameStatus(base, later)).toBe(true);
    expect(mod.sameStatus(base, { ...base, latestCompletedWeek: "2027-01-03" })).toBe(false);
    expect(mod.sameStatus(base, { ...base, status: "up_to_date", newWeekAvailable: false })).toBe(false);
    expect(mod.sameStatus(null, base)).toBe(false);
  });
});

describe("v1.4. 주간 자동 갱신 CLI — 키가 없으면 안전하게 건너뛴다 (exit 0)", () => {
  it("GENRANK_API_KEY 가 비어 있으면 요청 없이 SKIP 을 출력하고 exit 0, GITHUB_OUTPUT 에 new_week=false 를 남긴다", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "genrank-refresh-"));
    const outFile = path.join(dir, "github-output.txt");
    writeFileSync(outFile, "", "utf8");
    const out = execFileSync(process.execPath, ["scripts/weekly-refresh.mjs"], {
      encoding: "utf8",
      env: { ...process.env, GENRANK_API_KEY: "", GITHUB_OUTPUT: outFile },
    });
    expect(out).toMatch(/^SKIP:/);
    expect(readFileSync(outFile, "utf8")).toContain("new_week=false");
  });

  it("--dry-run 도 키가 없으면 아무 것도 쓰지 않고 exit 0", () => {
    const before = existsSync("data/refresh-status.json") ? src("data/refresh-status.json") : null;
    const out = execFileSync(process.execPath, ["scripts/weekly-refresh.mjs", "--dry-run"], {
      encoding: "utf8",
      env: { ...process.env, GENRANK_API_KEY: "" },
    });
    expect(out).toMatch(/^SKIP:/);
    const after = existsSync("data/refresh-status.json") ? src("data/refresh-status.json") : null;
    expect(after).toBe(before);
  });

  it("data/refresh-status.json 은 주간 확인 기록의 모양(schemaVersion·checkedAt·측정 주·판정)을 갖춘다", () => {
    const status = JSON.parse(src("data/refresh-status.json"));
    expect(status.schemaVersion).toBe(1);
    expect(typeof status.checkedAt).toBe("string");
    expect(status.source).toContain("https://www.genrank.com/api/v2/") ;
    expect(status.source).toContain("runs?language=ko");
    for (const k of ["snapshotWeek", "snapshotMethodologyVersion", "latestCompletedWeek", "latestMethodologyVersion"]) {
      expect(typeof status[k], k).toBe("string");
    }
    expect(["up_to_date", "new_week_available"]).toContain(status.status);
    expect(typeof status.newWeekAvailable).toBe("boolean");
    expect(typeof status.methodologyChanged).toBe("boolean");
  });
});

describe("v1.4. GitHub Actions 주간 자동 갱신 워크플로 (.github/workflows/refresh-genrank.yml)", () => {
  const yml = src(".github/workflows/refresh-genrank.yml");

  it("workflow_dispatch 와 주간 cron(월요일 KST)으로 실행된다", () => {
    expect(yml).toContain("workflow_dispatch:");
    expect(yml).toContain("schedule:");
    expect(yml).toContain('cron: "17 22 * * 0"'); // 월요일 07:17 KST
    expect(yml).toContain('cron: "17 3 * * 1"'); // 월요일 12:17 KST
    expect(yml).toContain("permissions:");
    expect(yml).toContain("contents: write");
    expect(yml).toContain("issues: write");
  });

  it("키는 secrets.GENRANK_API_KEY 로만 읽고, 값이 없으면 skip(성공·exit 0)하도록 단계를 가드한다", () => {
    expect(yml).toContain("${{ secrets.GENRANK_API_KEY }}");
    expect(yml).toMatch(/if \[ -z "\$GENRANK_API_KEY" \]; then/);
    expect(yml).toContain("present=false");
    expect(yml).toContain("건너뜁니다");
    const guards = yml.match(/if: steps\.secret\.outputs\.present == 'true'/g) ?? [];
    expect(guards.length).toBeGreaterThanOrEqual(4);
  });

  it("시크릿을 하드코딩하지 않는다 (Bearer 값·64자리 hex·긴 토큰 0건)", () => {
    expect(yml).not.toMatch(/Bearer\s+[A-Za-z0-9._-]{8,}/);
    expect(yml).not.toMatch(/[a-f0-9]{64}/i);
    expect(yml).not.toMatch(/GENRANK_API_KEY\s*[:=]\s*["']?[A-Za-z0-9]{8,}/);
  });

  it("주간 확인 스크립트를 실행하고, 상태 변화 시 기록을 커밋하며, 새 주가 있으면 검토 이슈를 연다", () => {
    expect(yml).toContain("node scripts/weekly-refresh.mjs");
    expect(yml).toContain("data/refresh-status.json");
    expect(yml).toContain("steps.week.outputs.new_week == 'true'");
    expect(yml).toContain("gh issue create");
    expect(yml).toContain("gh issue list");
    // 화면 데이터는 자동으로 덮어쓰지 않는다
    expect(yml).not.toMatch(/git add\s+data\/release/);
    expect(yml).toContain("GET /api/v2/runs?language=ko");
  });

  it("package.json 에 수동 실행 스크립트(refresh:check)가 있다", () => {
    const pkg = JSON.parse(src("package.json"));
    expect(pkg.scripts["refresh:check"]).toBe("node scripts/weekly-refresh.mjs");
  });
});

describe("v1.4. README 본문만 읽어도 디자인 시스템·파이프라인·안정성이 확인된다", () => {
  const readme = src("README.md");

  it("global.css :root 색상 토큰 12개(HEX)가 README 디자인 명세 표에 모두 적혀 있다", () => {
    const css = src("src/styles/global.css");
    const root = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));
    const hexes = [...root.matchAll(/--[a-z-]+:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1].toLowerCase());
    expect(hexes.length).toBe(12);
    for (const h of hexes) expect(readme.toLowerCase(), h).toContain(h);
    for (const [token, hex] of [
      ["--paper", "#fffcf4"], ["--paper-inner", "#f2ebdd"], ["--ink", "#202820"], ["--green", "#155742"],
      ["--amber", "#804515"], ["--muted", "#535b56"], ["--danger", "#893c32"], ["--line", "#69736c"],
    ]) {
      expect(readme, token).toContain(token);
      expect(css, hex).toContain(hex);
    }
  });

  it("모바일 390×844 실측 수치(inquiry bottom 748 < 첫 화면 한계 779, 고정 바 788~836)가 본문에 있다", () => {
    const report = JSON.parse(src("docs/screenshot-report.json"));
    const home = report.readability390x844.homeDefault;
    expect(home.inquiryBottom).toBe(748);
    expect(home.firstScreenLimit).toBe(779);
    expect(home.quickCopyBtn.top).toBe(788);
    expect(home.quickCopyBtn.bottom).toBe(836);
    expect(readme).toContain("748");
    expect(readme).toContain("779");
    expect(readme).toContain("788");
    expect(readme).toContain("836");
    expect(readme).toContain("390×844");
  });

  it("그라데이션·모션 미사용과 글꼴 스택 같은 디자인 규칙이 CSS 사실과 일치한다", () => {
    const css = src("src/styles/global.css");
    expect(css).not.toContain("gradient(");
    expect(css).toContain('"Apple SD Gothic Neo"');
    expect(readme).toContain("system-ui");
    expect(readme).toContain("Apple SD Gothic Neo");
    expect(readme).toContain("gradient");
    expect(readme).toContain("linear-gradient");
    expect(readme).toContain("#155742");
  });

  it("데이터 파이프라인 흐름도(GenRank API → data/raw → build_data.py → data/release → src/lib/data.ts → GitHub Pages)와 10곳 대조 차이 3줄이 있다", () => {
    for (const needle of [
      "questions_results_bulk", "scripts/python/build_data.py", "data/release/", "src/lib/data.ts", "GitHub Pages",
      "한국민속촌", "롯데리조트 속초", "대천해수욕장", "국립현대미술관 서울", "경기도어린이박물관",
    ]) expect(readme, needle).toContain(needle);
    expect(readme).toMatch(/```text[\s\S]*?data\/release[\s\S]*?```/);
  });

  it("안정성 절에 정적 HTML·수집 단계 429/5xx/타임아웃·화면의 빈 결과/오류/저장 차단 안내가 적혀 있다", () => {
    for (const needle of ["GENRANK_TIMEOUT", "GENRANK_RATE_LIMITED", "GENRANK_HTTP_ERROR", "GENRANK_NETWORK_ERROR", "role=\"alert\"", "검색어 지우고 전체 30곳 보기", "시크릿 모드"]) {
      expect(readme, needle).toContain(needle);
    }
  });

  it("자동 갱신 워크플로와 상태 파일이 README 에 설명돼 있다", () => {
    expect(readme).toContain(".github/workflows/refresh-genrank.yml");
    expect(readme).toContain("data/refresh-status.json");
    expect(readme).toContain("scripts/weekly-refresh.mjs");
    expect(readme).toContain("secrets.GENRANK_API_KEY");
    expect(readme).toContain("exit 0");
  });
});
