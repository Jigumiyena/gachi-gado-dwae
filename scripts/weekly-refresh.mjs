#!/usr/bin/env node
/**
 * 주간 GenRank 측정 주 확인 — `.github/workflows/refresh-genrank.yml` 에서 매주 실행 (Node 22+ 내장 기능만, 의존성 0)
 *
 * 1) GET https://www.genrank.com/api/v2/runs?language=ko 로 완료된 측정 주 목록을 받아
 * 2) data/release/snapshot.json 에 반영된 측정 주(weekStart · methodologyVersion)와 비교한다.
 * 3) 새 완료 측정 주가 있으면 data/refresh-status.json 에 기록하고 GitHub Actions 출력
 *    (new_week · latest_week · latest_methodology · methodology_changed · snapshot_week)으로 알린다.
 *
 * 원칙
 * - GENRANK_API_KEY 가 없으면 요청하지 않고 "SKIP" 을 출력한 뒤 exit 0 (안전한 건너뛰기).
 * - 키는 환경변수에서만 읽고 출력·파일 어디에도 남기지 않는다 (requestGenRank 가 오류 메시지에서도 키를 뺀다).
 * - 화면 데이터(data/release/*.json)는 이 스크립트가 바꾸지 않는다.
 *   새 측정 주 반영은 수집 → 테스트 · npm run validate 통과 → 사람 검수 뒤에만 한다.
 * - 상태가 이전 기록과 같으면 파일을 다시 쓰지 않는다 (checkedAt 만 달라지는 커밋을 만들지 않는다).
 *
 * 사용:
 *   node scripts/weekly-refresh.mjs             # 확인하고 data/refresh-status.json 갱신(상태가 바뀐 경우만)
 *   node scripts/weekly-refresh.mjs --dry-run   # 확인만 하고 파일은 쓰지 않음
 */
import { appendFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ENV_KEY_NAME, requestGenRank } from "./fetch-genrank.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SNAPSHOT_PATH = path.join(ROOT, "data", "release", "snapshot.json");
export const REFRESH_STATUS_PATH = path.join(ROOT, "data", "refresh-status.json");
export const RUNS_API_PATH = "runs?language=ko";

/** 두 상태가 같은지 (checkedAt 은 비교하지 않는다 — 커밋은 의미 있는 변화가 있을 때만). */
const STATUS_KEYS = [
  "snapshotWeek", "snapshotMethodologyVersion", "latestCompletedWeek", "latestCompletedRunId",
  "latestCompletedQuestions", "latestMethodologyVersion", "newWeekAvailable", "methodologyChanged", "status",
];

/**
 * 완료(status=completed)된 측정 주 중 가장 최근 것을 고른다.
 * 같은 주의 완료 실행이 여러 개면 questions_completed 가 많은 쪽(질문을 더 많이 잰 실행)을 고른다.
 */
export function pickLatestCompletedRun(payload, { language = "ko", scope = "national" } = {}) {
  const runs = Array.isArray(payload?.runs) ? payload.runs : [];
  const completed = runs.filter(
    (r) =>
      r &&
      r.status === "completed" &&
      typeof r.week_start === "string" &&
      r.week_start.length > 0 &&
      (!language || !r.language || r.language === language) &&
      (!scope || !r.scope || r.scope === scope),
  );
  completed.sort((a, b) => {
    if (a.week_start !== b.week_start) return a.week_start < b.week_start ? 1 : -1;
    return (Number(b.questions_completed) || 0) - (Number(a.questions_completed) || 0);
  });
  return completed[0] ?? null;
}

/** /runs 응답과 현재 스냅샷을 비교해 상태 기록을 만든다 (순수 함수). */
export function summarizeRefresh({ snapshot, runsPayload, checkedAt }) {
  const latest = pickLatestCompletedRun(runsPayload);
  const snapshotWeek = snapshot?.weekStart ?? null;
  const snapshotMethodology = snapshot?.methodologyVersion ?? null;
  const latestWeek = latest?.week_start ?? null;
  const latestMethodology = runsPayload?.meta?.methodology_version ?? null;
  const newWeekAvailable = Boolean(latestWeek && snapshotWeek && latestWeek > snapshotWeek);
  const methodologyChanged = Boolean(
    latestMethodology && snapshotMethodology && String(latestMethodology) !== String(snapshotMethodology),
  );
  return {
    schemaVersion: 1,
    source: `GenRank.com API v2 GET https://www.genrank.com/api/v2/${RUNS_API_PATH}`,
    checkedAt,
    snapshotWeek,
    snapshotMethodologyVersion: snapshotMethodology,
    latestCompletedWeek: latestWeek,
    latestCompletedRunId: latest?.id ?? null,
    latestCompletedQuestions: latest && typeof latest.questions_completed === "number" ? latest.questions_completed : null,
    latestMethodologyVersion: latestMethodology,
    newWeekAvailable,
    methodologyChanged,
    status: newWeekAvailable ? "new_week_available" : "up_to_date",
  };
}

export function sameStatus(a, b) {
  if (!a || !b) return false;
  return STATUS_KEYS.every((k) => a[k] === b[k]);
}

function writeGithubOutput(pairs) {
  const out = process.env.GITHUB_OUTPUT;
  if (!out) return Promise.resolve();
  const body = Object.entries(pairs)
    .map(([k, v]) => `${k}=${String(v).replace(/[\r\n]+/g, " ")}`)
    .join("\n");
  return appendFile(out, body + "\n");
}

function summaryLines(status, fileNote) {
  const yesNo = (v) => (v ? "yes" : "no");
  return [
    "## GenRank 주간 갱신 확인 (`GET /api/v2/" + RUNS_API_PATH + "`)",
    "",
    "| 항목 | 값 |",
    "| --- | --- |",
    `| 사이트 반영 측정 주 (snapshot.json) | ${status.snapshotWeek ?? "?"} · methodology ${status.snapshotMethodologyVersion ?? "?"} |`,
    `| 최신 완료 측정 주 (API) | ${status.latestCompletedWeek ?? "없음"} · methodology ${status.latestMethodologyVersion ?? "?"} · 완료 질문 ${status.latestCompletedQuestions ?? "?"}개 |`,
    `| 새 측정 주 있음 | ${yesNo(status.newWeekAvailable)} |`,
    `| 방법론 변경 | ${yesNo(status.methodologyChanged)} |`,
    `| 판정 | \`${status.status}\` |`,
    `| data/refresh-status.json | ${fileNote} |`,
    "",
    status.newWeekAvailable
      ? "새 측정 주가 있습니다 — 검토 이슈를 엽니다. 화면 데이터(data/release/*.json)는 검증 통과 전에는 바꾸지 않습니다."
      : "사이트가 최신 완료 측정 주를 쓰고 있습니다.",
    "",
  ];
}

export async function main(argv = process.argv.slice(2)) {
  const dryRun = argv.includes("--dry-run");
  const apiKey = process.env[ENV_KEY_NAME] || "";

  // ── 안전한 건너뛰기: 키가 없으면 요청 없이 exit 0 ──
  if (!apiKey) {
    process.stdout.write("SKIP: GENRANK_API_KEY 가 없어 이번 주 확인을 건너뜁니다 (exit 0).\n");
    await writeGithubOutput({
      new_week: "false", latest_week: "", latest_methodology: "", methodology_changed: "false", snapshot_week: "",
    });
    return 0;
  }

  let snapshot;
  try {
    snapshot = JSON.parse(await readFile(SNAPSHOT_PATH, "utf8"));
  } catch {
    process.stderr.write("SNAPSHOT_READ_FAILED: data/release/snapshot.json 을 읽지 못했습니다\n");
    return 1;
  }

  let runsPayload;
  try {
    const { status, bodyText } = await requestGenRank(RUNS_API_PATH, { apiKey });
    runsPayload = JSON.parse(bodyText);
    process.stdout.write(`GET https://www.genrank.com/api/v2/${RUNS_API_PATH} → HTTP ${status}\n`);
  } catch (err) {
    // requestGenRank 의 오류 메시지에는 키·Authorization 헤더가 없다.
    process.stderr.write(`${err?.message || "GENRANK_REFRESH_FAILED"}\n`);
    return 1;
  }

  const status = summarizeRefresh({ snapshot, runsPayload, checkedAt: new Date().toISOString() });
  await writeGithubOutput({
    new_week: status.newWeekAvailable,
    latest_week: status.latestCompletedWeek ?? "",
    latest_methodology: status.latestMethodologyVersion ?? "",
    methodology_changed: status.methodologyChanged,
    snapshot_week: status.snapshotWeek ?? "",
  });

  let previous = null;
  try {
    previous = JSON.parse(await readFile(REFRESH_STATUS_PATH, "utf8"));
  } catch {
    previous = null;
  }
  const changed = !sameStatus(previous, status);
  let fileNote;
  if (dryRun) {
    fileNote = changed ? "dry-run — 쓰지 않음 (상태 바뀜)" : "dry-run — 쓰지 않음 (상태 그대로)";
  } else if (changed) {
    await writeFile(REFRESH_STATUS_PATH, JSON.stringify(status, null, 2) + "\n", "utf8");
    fileNote = previous ? "갱신됨" : "새로 만듦";
  } else {
    fileNote = "그대로 (상태 변화 없음)";
  }

  const lines = summaryLines(status, fileNote);
  process.stdout.write(lines.join("\n") + "\n");
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
  }
  return 0;
}

const isDirectRun = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  main().then((code) => { process.exitCode = code; });
}
