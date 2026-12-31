#!/usr/bin/env node
/**
 * GenRank.com API v2 수집 스크립트 — Node.js 22+ 내장 fetch (추가 의존성 0)
 *
 * 「같이 가도 돼?」의 AI 추천 데이터(질문별 AI 답변·등장 순위·엔티티)는
 * 이 스크립트가 https://www.genrank.com/api/v2/ 에 실제로 요청해서 받아옵니다.
 * 같은 역할의 Python 수집 스크립트가 scripts/python/grk_fetch.py 에 나란히 있습니다.
 *
 * 사용 예 (키는 환경변수 GENRANK_API_KEY 로만 주입 — 코드·저장소에 절대 쓰지 않음):
 *   GENRANK_API_KEY=... node scripts/fetch-genrank.mjs runs "runs?language=ko"
 *   GENRANK_API_KEY=... node scripts/fetch-genrank.mjs questions "questions/results?language=ko&slugs=accommodations-best-family-resort"
 *   GENRANK_API_KEY=... node scripts/fetch-genrank.mjs entities/gyeongbokgung "entities/gyeongbokgung?language=ko"
 *   node scripts/fetch-genrank.mjs --list               # 프로젝트가 호출하는 엔드포인트 목록
 *   node scripts/fetch-genrank.mjs --dry-run runs "runs?language=ko"   # 키 없이 호출 URL 확인
 *
 * 응답은 data/raw/genrank/<out_name>.json 에 저장합니다(data/raw 는 .gitignore — 공개 저장소 제외).
 * 헤더는 안전한 목록(할당량·캐시·ETag 등)만 <out_name>.headers.json 으로 남기고,
 * API 키·Authorization 헤더·요청 URL 의 인증값은 출력하지 않습니다.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** GenRank.com API v2 베이스 URL — 모든 요청은 이 주소 아래로만 보낸다. */
export const GENRANK_API_BASE = "https://www.genrank.com/api/v2/";
export const GENRANK_API_HOST = "www.genrank.com";
export const ENV_KEY_NAME = "GENRANK_API_KEY";

/** 「같이 가도 돼?」가 실제로 호출하는 엔드포인트 (docs/api-usage.md 와 같은 목록). */
export const GENRANK_ENDPOINTS = Object.freeze([
  { id: "runs", method: "GET", path: "runs?language=ko", purpose: "완료된 측정 주 확인 (week_start · methodology_version)" },
  { id: "categories", method: "GET", path: "categories?language=ko&q=여행", purpose: "여행 카테고리 검색" },
  { id: "category", method: "GET", path: "categories/{key}?language=ko", purpose: "카테고리 상세 (places-travel · places-accommodations · places-travel-attractions)" },
  { id: "category-questions", method: "GET", path: "categories/{key}/questions?language=ko&limit=200", purpose: "카테고리별 질문 목록" },
  { id: "question-results", method: "GET", path: "questions/results?language=ko&slugs={질문 슬러그}", purpose: "질문 일괄 결과 (AI 서비스별 답변·상위 1~3위 엔티티)" },
  { id: "entity", method: "GET", path: "entities/{slug}?language=ko", purpose: "후보 여행지 엔티티 상세 (유형·별칭·설명)" },
]);

/** 응답 헤더 중 디스크에 남겨도 안전한 것만 (키·쿠키·인증 헤더 제외). */
export const SAFE_RESPONSE_HEADERS = Object.freeze([
  "etag", "date", "content-type", "cache-control", "retry-after", "x-genrank-stale",
  "x-quota-limit", "x-quota-remaining", "x-quota-month-limit", "x-quota-month-remaining",
  "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset",
]);

/**
 * 상대 경로("runs?language=ko")를 https://www.genrank.com/api/v2/ 아래의 절대 URL 로 바꾼다.
 * 다른 호스트·프로토콜·상위 경로(..)는 거부한다.
 */
export function buildGenRankUrl(apiPath) {
  if (typeof apiPath !== "string" || apiPath.trim() === "") {
    const err = new Error("GENRANK_PATH_REQUIRED: 호출 경로를 넘겨 주세요 (예: runs?language=ko)");
    err.code = "GENRANK_PATH_REQUIRED";
    throw err;
  }
  const clean = apiPath.trim().replace(/^\/+/, "");
  if (/^[a-z][a-z0-9+.-]*:/i.test(clean) || clean.includes("..") || clean.startsWith("//")) {
    const err = new Error("GENRANK_PATH_INVALID: api/v2/ 아래의 상대 경로만 넘길 수 있습니다");
    err.code = "GENRANK_PATH_INVALID";
    throw err;
  }
  const url = new URL(clean, GENRANK_API_BASE);
  if (url.protocol !== "https:" || url.hostname !== GENRANK_API_HOST || !url.pathname.startsWith("/api/v2/")) {
    const err = new Error("GENRANK_URL_OUT_OF_SCOPE: 요청 주소가 https://www.genrank.com/api/v2/ 밖입니다");
    err.code = "GENRANK_URL_OUT_OF_SCOPE";
    throw err;
  }
  return url;
}

/**
 * GenRank.com API v2 에 GET 요청을 보낸다.
 * - Authorization: Bearer <GENRANK_API_KEY> (키는 인자/환경변수로만 받는다)
 * - 20초 타임아웃(AbortSignal.timeout)
 * - 실패 시 상태 코드·원인만 담은 오류를 던진다. 키·헤더 값은 오류 메시지에 넣지 않는다.
 * @param {string} apiPath 예: "runs?language=ko"
 * @param {{ apiKey?: string, fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 */
export async function requestGenRank(apiPath, { apiKey, fetchImpl = globalThis.fetch, timeoutMs = 20000 } = {}) {
  if (typeof apiKey !== "string" || apiKey.trim() === "") {
    const err = new Error("GENRANK_API_KEY_MISSING: 환경변수 GENRANK_API_KEY 에 GenRank API 키를 넣어 주세요.");
    err.code = "GENRANK_API_KEY_MISSING";
    throw err;
  }
  if (typeof fetchImpl !== "function") {
    const err = new Error("FETCH_UNAVAILABLE: Node.js 22 이상의 내장 fetch 가 필요합니다.");
    err.code = "FETCH_UNAVAILABLE";
    throw err;
  }
  const url = buildGenRankUrl(apiPath);

  let res;
  try {
    res = await fetchImpl(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      signal: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(timeoutMs)
        : undefined,
    });
  } catch (cause) {
    const timedOut = cause?.name === "TimeoutError" || cause?.name === "AbortError";
    const err = new Error(timedOut ? `GENRANK_TIMEOUT: ${timeoutMs}ms 안에 응답이 오지 않았습니다` : "GENRANK_NETWORK_ERROR: GenRank.com 에 연결하지 못했습니다");
    err.code = timedOut ? "GENRANK_TIMEOUT" : "GENRANK_NETWORK_ERROR";
    throw err;
  }

  const bodyText = await res.text();
  const safeHeaders = {};
  if (res.headers && typeof res.headers.forEach === "function") {
    res.headers.forEach((value, name) => {
      const key = String(name).toLowerCase();
      if (SAFE_RESPONSE_HEADERS.includes(key)) safeHeaders[key] = String(value);
    });
  }
  safeHeaders.http_status = String(res.status);

  if (!res.ok) {
    const rateLimited = res.status === 429;
    const err = new Error(
      rateLimited
        ? `GENRANK_RATE_LIMITED: HTTP 429 — 분당/일일 호출 한도를 넘었습니다 (retry-after=${safeHeaders["retry-after"] ?? "?"}). 잠시 뒤 다시 실행하세요.`
        : `GENRANK_HTTP_ERROR: HTTP ${res.status}`,
    );
    err.code = rateLimited ? "GENRANK_RATE_LIMITED" : "GENRANK_HTTP_ERROR";
    err.status = res.status;
    err.safeHeaders = safeHeaders;
    err.bodyText = bodyText.slice(0, 500);
    throw err;
  }

  return { status: res.status, bodyText, safeHeaders };
}

export function parseCliArgs(argv) {
  const flags = new Set();
  const positional = [];
  for (const a of argv) {
    if (a === "--list" || a === "--dry-run" || a === "--help" || a === "-h") flags.add(a);
    else positional.push(a);
  }
  return { flags, positional };
}

function endpointLines() {
  return GENRANK_ENDPOINTS.map((e) => `  ${e.method} ${GENRANK_API_BASE}${e.path}\n      → ${e.purpose}`);
}

function printUsage(stream = process.stdout) {
  stream.write(
    [
      "GenRank.com API v2 수집 스크립트 (Node.js fetch)",
      "",
      "사용법:",
      "  GENRANK_API_KEY=<키> node scripts/fetch-genrank.mjs <out_name> <api_path>",
      "",
      "예:",
      "  GENRANK_API_KEY=... node scripts/fetch-genrank.mjs runs \"runs?language=ko\"",
      "  GENRANK_API_KEY=... node scripts/fetch-genrank.mjs questions \"questions/results?language=ko&slugs=<질문 슬러그>\"",
      "  node scripts/fetch-genrank.mjs --list",
      "  node scripts/fetch-genrank.mjs --dry-run runs \"runs?language=ko\"",
      "",
      `베이스 URL: ${GENRANK_API_BASE}`,
      "엔드포인트:",
      ...endpointLines(),
      "",
      "환경변수: GENRANK_API_KEY (필수, 볼트에서만 주입) · GENRANK_OUT_DIR (저장 위치, 기본 data/raw/genrank)",
      "",
    ].join("\n"),
  );
}

function defaultOutDir() {
  return process.env.GENRANK_OUT_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "raw", "genrank");
}

export async function main(argv = process.argv.slice(2)) {
  const { flags, positional } = parseCliArgs(argv);
  if (flags.has("--help") || flags.has("-h")) { printUsage(); return 0; }
  if (flags.has("--list")) {
    process.stdout.write([`GenRank.com API v2 베이스: ${GENRANK_API_BASE}`, ...endpointLines(), ""].join("\n"));
    return 0;
  }
  if (positional.length < 2) { printUsage(process.stderr); return 2; }
  const [outName, apiPath] = positional;

  if (flags.has("--dry-run")) {
    try {
      const url = buildGenRankUrl(apiPath);
      process.stdout.write(`DRY_RUN ${outName} → GET ${url.origin}${url.pathname}${url.search} (Authorization 헤더는 실행 시에만 주입)\n`);
      return 0;
    } catch (err) {
      process.stderr.write(`${err.message}\n`);
      return 2;
    }
  }

  const apiKey = process.env[ENV_KEY_NAME] || "";
  if (!apiKey) { process.stderr.write("GENRANK_API_KEY_MISSING\n"); return 3; }

  try {
    const { status, bodyText, safeHeaders } = await requestGenRank(apiPath, { apiKey });
    const outDir = defaultOutDir();
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, `${outName}.json`), bodyText, "utf8");
    await writeFile(path.join(outDir, `${outName}.headers.json`), JSON.stringify(safeHeaders, null, 2), "utf8");
    process.stdout.write(
      `${outName} HTTP ${status} ${Buffer.byteLength(bodyText)}B` +
      ` quota_left=${safeHeaders["x-quota-remaining"] ?? "-"}` +
      ` month_left=${safeHeaders["x-quota-month-remaining"] ?? "-"}` +
      ` minute_left=${safeHeaders["x-ratelimit-remaining"] ?? "-"}\n`,
    );
    return 0;
  } catch (err) {
    process.stderr.write(`${err?.message || "GENRANK_FETCH_FAILED"}\n`);
    return err?.code === "GENRANK_API_KEY_MISSING" ? 3 : 1;
  }
}

const isDirectRun = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  main().then((code) => { process.exitCode = code; });
}
