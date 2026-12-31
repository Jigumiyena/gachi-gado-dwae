#!/usr/bin/env node
// v1.6 검증 스크린샷 — Playwright로 dist/ 를 띄워
//  ① 390×844 홈 첫 화면(조합 경고 요약 한 줄 포함)
//  ② 390×844 복수 동행(휠체어 + 유모차) + '충돌 있는 곳만' 필터가 적용된 목록
//  ③ 1440×900 발견 페이지(행동 변화 집계 · 토글 실효 분포 · 구역별 O/X 표)
// 를 캡처하고, 조합별 경고 수·필터·목록 선택이 실제로 동작하는지 확인한다.
// 사용: PLAYWRIGHT_MODULE=<playwright 모듈 경로> node scripts/screenshot-v16.mjs
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
function loadPlaywright() {
  const candidates = [process.env.PLAYWRIGHT_MODULE, "playwright"].filter(Boolean);
  for (const c of candidates) {
    try { return require(c); } catch { /* next */ }
  }
  throw new Error("playwright module not found — set PLAYWRIGHT_MODULE");
}
const { chromium } = loadPlaywright();

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const BASE = process.env.BASE_PATH || "/gachi-gado-dwae";
const OUT = process.env.SHOT_OUT || path.resolve(ROOT, "..", "..", "downloads");
const PORT = 4388;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain" };

const server = createServer(async (req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (BASE && urlPath.startsWith(BASE)) urlPath = urlPath.slice(BASE.length) || "/";
    let file = path.join(DIST, urlPath);
    if (urlPath.endsWith("/")) file = path.join(file, "index.html");
    if (!existsSync(file) && existsSync(file + ".html")) file += ".html";
    if (!existsSync(file)) { res.writeHead(404); res.end("not found"); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(await readFile(file));
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
const origin = `http://127.0.0.1:${PORT}`;
const url = (p = "/") => `${origin}${BASE}${p}`;
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const errors = [];
const checks = [];
const ok = (name, cond, detail = "") => { checks.push({ name, pass: !!cond, detail }); if (!cond) errors.push(`CHECK FAILED: ${name} ${detail}`); };

function attach(page, tag) {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag}: console.error: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${tag}: pageerror: ${e.message}`));
  page.on("requestfailed", (r) => errors.push(`${tag}: requestfailed: ${r.url()} ${r.failure()?.errorText}`));
}

const readList = (page) => page.evaluate(() => ({
  summary: document.querySelector("[data-combo-summary]")?.textContent?.trim(),
  warnLine: document.querySelector("[data-combo-warn-line]")?.textContent?.trim(),
  counts: {
    all: document.querySelector("[data-filter-count='all']")?.textContent?.trim(),
    conflict: document.querySelector("[data-filter-count='conflict']")?.textContent?.trim(),
    limit: document.querySelector("[data-filter-count='limit']")?.textContent?.trim(),
  },
  pressed: [...document.querySelectorAll("[data-list-filter]")].map((b) => `${b.dataset.listFilter}:${b.getAttribute("aria-pressed")}`),
  items: [...document.querySelectorAll("[data-combo-places] [data-select-place]")].map((b) => ({
    slug: b.dataset.selectPlace, kind: b.dataset.warnKind,
    badge: b.querySelector(".combo-place__badge")?.textContent?.trim(),
    cur: b.getAttribute("aria-current"),
  })),
}));

// ── 1) 모바일 390×844: 홈 첫 화면 ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page, "mobile-home");
  await page.goto(url("/"), { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(OUT, "genrank_v16_home_390.png") });

  const home = await page.evaluate(() => ({
    h1: document.querySelector("h1")?.textContent?.trim(),
    conflict: document.querySelector("[data-conflict-heading]")?.textContent?.trim(),
    warnLine: document.querySelector("[data-combo-warn-line]")?.textContent?.trim(),
    doc: document.documentElement.scrollWidth, win: window.innerWidth,
    listHidden: document.querySelector("[data-combo-places]")?.hidden,
  }));
  ok("home h1 slogan", home.h1 === "엄마는 휠체어, 아이는 유모차,강아지도 함께.", home.h1);
  ok("home conflict spotlight kept", home.conflict === "유모차 25대를 빌릴 수 있다고요?", home.conflict);
  ok("home warn line (wheelchair)", home.warnLine === "공개 30곳 중 자료 충돌 3곳 · 이용 제한 7곳 · 추가 확인만 20곳", home.warnLine);
  ok("no horizontal overflow 390 (home)", home.doc <= home.win, `${home.doc}/${home.win}`);

  const list = await readList(page);
  ok("wheelchair summary", list.summary === "휠체어 · 공개 30곳 중 자료 충돌 3곳 · 이용 제한 7곳 · 추가 확인만 20곳", list.summary);
  ok("wheelchair list has 30 places", list.items.length === 30, String(list.items.length));
  ok("wheelchair counts on buttons", list.counts.all === "30" && list.counts.conflict === "3" && list.counts.limit === "7", JSON.stringify(list.counts));
  ok("filter starts at 전체", list.pressed.join(" ") === "all:true conflict:false limit:false", list.pressed.join(" "));
  ok("list sorted conflict first", list.items.slice(0, 3).every((x) => x.kind === "conflict") && list.items[3].kind === "limit", list.items.slice(0, 4).map((x) => `${x.slug}:${x.kind}`).join(" "));
  ok("current place marked", list.items.find((x) => x.cur === "true")?.slug === "lotte-resort-sokcho", JSON.stringify(list.items.filter((x) => x.cur === "true")));

  // 필터: 충돌 있는 곳만 → 3곳
  await page.locator("[data-list-filter='conflict']").click();
  await page.waitForTimeout(150);
  const cf = await readList(page);
  ok("wheelchair conflict filter = 3", cf.items.length === 3 && cf.items.every((x) => x.kind === "conflict" && x.badge === "자료 충돌"), JSON.stringify(cf.items));
  ok("conflict filter pressed", cf.pressed.join(" ") === "all:false conflict:true limit:false", cf.pressed.join(" "));
  // 필터 유지한 채 목록에서 장소 선택 → 승차권 바뀜
  await page.locator("[data-combo-places] [data-select-place='mmca-seoul']").click();
  await page.waitForTimeout(250);
  const picked = await page.evaluate(() => ({
    place: document.querySelector("[data-ticket] [data-field='name']")?.textContent?.trim(),
    search: location.search,
    cur: document.querySelector("[data-combo-places] [aria-current='true']")?.dataset.selectPlace,
  }));
  ok("click list item selects place", picked.place === "국립현대미술관 서울" && picked.search.includes("place=mmca-seoul"), JSON.stringify(picked));
  ok("selected item stays highlighted in list", picked.cur === "mmca-seoul", String(picked.cur));
  await ctx.close();
}

// ── 2) 모바일 390×844: 복수 동행(휠체어 + 유모차) + '충돌 있는 곳만' 필터 ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page, "mobile-family-filter");
  await page.goto(url("/?with=wheelchair,stroller&place=gyeonggi-childrens-museum"), { waitUntil: "networkidle" });

  const before = await readList(page);
  ok("family warn line (wheelchair+stroller)", before.warnLine === "공개 30곳 중 자료 충돌 4곳 · 이용 제한 7곳 · 추가 확인만 19곳", before.warnLine);
  ok("family summary", before.summary === "휠체어 + 유모차 · 공개 30곳 중 자료 충돌 4곳 · 이용 제한 7곳 · 추가 확인만 19곳", before.summary);
  ok("family counts on buttons", before.counts.all === "30" && before.counts.conflict === "4" && before.counts.limit === "7", JSON.stringify(before.counts));
  ok("family current place marked", before.items.find((x) => x.cur === "true")?.slug === "gyeonggi-childrens-museum");

  await page.locator("[data-list-filter='conflict']").click();
  await page.waitForTimeout(200);
  const after = await readList(page);
  ok("family conflict filter = 4", after.items.length === 4 && after.items.every((x) => x.kind === "conflict"), JSON.stringify(after.items));
  ok("family conflict filter pressed", after.pressed.join(" ") === "all:false conflict:true limit:false", after.pressed.join(" "));

  // 목록 섹션을 화면 위로 올려 캡처
  await page.evaluate(() => {
    const el = document.querySelector("#combo-list");
    const y = el.getBoundingClientRect().top + window.scrollY - 8;
    window.scrollTo(0, y);
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, "genrank_v16_family_filter_390.png") });
  const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  ok("no horizontal overflow 390 (family filter)", overflow.doc <= overflow.win, `${overflow.doc}/${overflow.win}`);

  // 제한 있는 곳만 → 7곳, 전체 → 30곳
  await page.locator("[data-list-filter='limit']").click();
  await page.waitForTimeout(150);
  const lim = await readList(page);
  ok("family limit filter = 7", lim.items.length === 7 && lim.items.every((x) => x.kind === "limit" || x.kind === "conflict"), JSON.stringify(lim.items.map((x) => `${x.slug}:${x.kind}`)));
  ok("limit filter includes limit badge", lim.items.some((x) => x.badge === "이용 제한"), JSON.stringify(lim.items.map((x) => x.badge)));
  await page.locator("[data-list-filter='all']").click();
  await page.waitForTimeout(150);
  const all = await readList(page);
  ok("family all filter = 30", all.items.length === 30, String(all.items.length));

  // 반려견 추가 → 3인 조합 수 갱신
  await page.locator("[data-companion-btn='dog']").click();
  await page.waitForTimeout(250);
  const three = await readList(page);
  ok("3-companion summary (8 / 9 / 15)", three.summary === "휠체어 + 유모차 + 반려견 · 공개 30곳 중 자료 충돌 8곳 · 이용 제한 9곳 · 추가 확인만 15곳", three.summary);
  ok("3-companion warn line", three.warnLine === "공개 30곳 중 자료 충돌 8곳 · 이용 제한 9곳 · 추가 확인만 15곳", three.warnLine);
  ok("3-companion list has 30 & purpose badge present", three.items.length === 30 && three.items.some((x) => x.badge === "추천·제한 충돌"), JSON.stringify(three.items.filter((x) => x.badge === "추천·제한 충돌")));
  await ctx.close();
}

// ── 3) 데스크톱 1440×900: 발견 페이지 v1.6 섹션 ──
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  attach(page, "desktop-findings");
  await page.goto(url("/findings/"), { waitUntil: "networkidle" });
  const f = await page.evaluate(() => ({
    actionNums: [...document.querySelectorAll("#action-change .action-change__num")].map((el) => el.textContent.trim()),
    actionHeads: [...document.querySelectorAll("#action-change h3")].map((el) => el.textContent.trim()),
    toggleItems: [...document.querySelectorAll("#toggle-effect .toggle-fx li")].map((el) => el.textContent.replace(/\s+/g, " ").trim()),
    zoneTables: document.querySelectorAll("#pet-zones [data-zone-table]").length,
    zoneRows: [...document.querySelectorAll("#pet-zones [data-zone-table] tbody tr")].length,
    zoneH2: document.querySelector("#pet-zones h2")?.textContent?.trim(),
    doc: document.documentElement.scrollWidth, win: window.innerWidth,
  }));
  ok("findings action-change numbers 4/10, 3/10, 3/10", f.actionNums.join(" | ") === "4 / 10 | 3 / 10 | 3 / 10", f.actionNums.join(" | "));
  ok("findings action-change headings", f.actionHeads.join(" | ") === "준비물·대여 판단이 바뀌는 곳 | 방문·숙소 선택이 바뀌는 곳 | 원문에 확인 전화번호가 있는 곳", f.actionHeads.join(" | "));
  ok("findings toggle effect 56 / 90 / 4", f.toggleItems.length === 3 && f.toggleItems[0].includes("56개 / 210") && f.toggleItems[1].includes("90개") && f.toggleItems[2].includes("4개 / 210"), JSON.stringify(f.toggleItems));
  ok("findings zone tables 4 (rows 10+)", f.zoneTables === 4 && f.zoneRows >= 10, `${f.zoneTables}/${f.zoneRows}`);
  ok("findings zone heading", f.zoneH2 === "반려견 동반 자료가 있는 7곳 중 4곳은 ‘일부 구역’ 조건", f.zoneH2);
  ok("findings no horizontal overflow 1440", f.doc <= f.win, `${f.doc}/${f.win}`);

  await page.evaluate(() => {
    const el = document.querySelector("#action-change");
    const y = el.getBoundingClientRect().top + window.scrollY - 12;
    window.scrollTo(0, y);
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, "genrank_v16_findings_1440.png") });
  await ctx.close();
}

// ── 4) 데스크톱 1440×900: 홈(README 대표 화면) ──
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  attach(page, "desktop-home");
  await page.goto(url("/"), { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(OUT, "genrank_v16_home_1440.png") });
  const d = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth, list: document.querySelectorAll("[data-combo-places] [data-select-place]").length }));
  ok("desktop home no horizontal overflow", d.doc <= d.win, `${d.doc}/${d.win}`);
  ok("desktop home combo list rendered 30", d.list === 30, String(d.list));
  await ctx.close();
}

await browser.close();
server.close();
console.log(JSON.stringify({ checks: checks.length, failed: checks.filter((c) => !c.pass).length, errors }, null, 1));
if (errors.length) { for (const e of errors) console.error(e); process.exit(1); }
console.log("screenshot-v16: OK");
