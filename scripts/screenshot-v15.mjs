#!/usr/bin/env node
// v1.5 검증 스크린샷 — Playwright로 dist/ 를 띄워 390×844 모바일 2장 + 1440×900 데스크톱 1장을 캡처하고
// 자료 충돌 비교·복수 동행(7조합)·조건 바꿔 보기·이전 ?with= 호환을 실제 클릭으로 확인한다.
// 사용: PLAYWRIGHT_MODULE=<playwright 모듈 경로> node scripts/screenshot-v15.mjs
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
const PORT = 4387;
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

// ── 1) 모바일 390×844: 홈 첫 화면(자료 충돌 스포트라이트) ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page, "mobile-home");
  await page.goto(url("/"), { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(OUT, "genrank_v15_home_conflict_390.png") });

  const vis = await page.evaluate(() => ({
    heading: document.querySelector("[data-conflict-heading]")?.textContent?.trim(),
    lead: document.querySelector("[data-conflict-lead]")?.textContent?.trim(),
    now: document.querySelector("[data-conflict-now]")?.textContent?.trim(),
    panelHidden: document.querySelector("[data-conflict-panel]")?.hidden,
    doc: document.documentElement.scrollWidth, win: window.innerWidth,
  }));
  ok("hero conflict heading", vis.heading === "유모차 25대를 빌릴 수 있다고요?", vis.heading);
  ok("hero conflict lead", vis.lead?.includes("공공자료엔 유모차 25대·휠체어 2대"), vis.lead);
  ok("hero conflict action", vis.now?.includes("현장 대여를 계획했다면 출발 전에 준비물을 다시 확인하세요"), vis.now);
  ok("conflict panel starts closed", vis.panelHidden === true);
  ok("no horizontal overflow 390", vis.doc <= vis.win, `${vis.doc}/${vis.win}`);

  // 두 자료 직접 비교하기 → 양쪽 출처·확인일·판정 규칙
  await page.locator("[data-conflict-open]").click();
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return {
      hidden: q("[data-conflict-panel]").hidden,
      expanded: q("[data-conflict-open]").getAttribute("aria-expanded"),
      leftLabel: q("[data-conflict-left-label]").textContent.trim(),
      leftValue: q("[data-conflict-left-value]").textContent.trim(),
      leftDate: q("[data-conflict-left-date]").textContent.trim(),
      leftLinks: [...document.querySelectorAll("[data-conflict-left-sources] a")].map((a) => a.href),
      rightLabel: q("[data-conflict-right-label]").textContent.trim(),
      rightValue: q("[data-conflict-right-value]").textContent.trim(),
      rightDate: q("[data-conflict-right-date]").textContent.trim(),
      rightLinks: [...document.querySelectorAll("[data-conflict-right-sources] a")].map((a) => a.href),
      rule: q("[data-conflict-rule]").textContent.trim(),
      placeLink: q("[data-conflict-place-link]").getAttribute("href"),
    };
  });
  ok("panel opens", panel.hidden === false && panel.expanded === "true");
  ok("left is public data with date & source", panel.leftValue.includes("25대") && panel.leftDate.includes("2026-12-18") && panel.leftLinks.some((h) => h.includes("data.go.kr/data/15101897")), panel.leftValue);
  ok("right is official FAQ with date & source", panel.rightValue.includes("대여하지 않습니다") && panel.rightDate.includes("2026-12-30") && panel.rightLinks.some((h) => h.includes("gcm.ggcf.kr")), panel.rightValue);
  ok("rule shown", panel.rule.includes("어느 한쪽을 오류로 단정하지 않고"), panel.rule);
  ok("place link to audit table", panel.placeLink === `${BASE}/places/gyeonggi-childrens-museum/#online-audit`, panel.placeLink);

  // 다른 사례(접힌 목록) 펼쳐서 클릭 → 패널 내용 교체
  await page.locator(".conflict__more summary").click();
  await page.waitForTimeout(150);
  await page.locator("[data-conflict-case='korean-folk-village-dog']").click();
  await page.waitForTimeout(300);
  const switched = await page.evaluate(() => ({
    heading: document.querySelector("[data-conflict-heading]").textContent.trim(),
    right: document.querySelector("[data-conflict-right-value]").textContent.trim(),
    hidden: document.querySelector("[data-conflict-panel]").hidden,
    cur: document.querySelector("[data-conflict-case='korean-folk-village-dog']").getAttribute("aria-current"),
  }));
  ok("other conflict case switches", switched.heading === "반려견과 함께 들어갈 수 있다고요?" && switched.right.includes("반려동물은 입장할 수 없습니다") && switched.hidden === false && switched.cur === "true", JSON.stringify(switched));
  await ctx.close();
}

// ── 2) 모바일 390×844: 복수 동행(휠체어+유모차) + '직접 준비' 토글 ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page, "mobile-family");
  await page.goto(url("/?with=wheelchair,stroller&place=gyeonggi-childrens-museum"), { waitUntil: "networkidle" });

  const before = await page.evaluate(() => ({
    pressed: [...document.querySelectorAll("[data-companion-btn]")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.companionBtn),
    combo: document.querySelector("[data-combo-line]").textContent.trim(),
    headline: document.querySelector("[data-family-headline]").textContent.trim(),
    rows: [...document.querySelectorAll("[data-family-row]")].map((r) => r.dataset.familyRow),
    resolved: document.querySelectorAll("[data-family-resolved] li").length,
    remaining: document.querySelectorAll("[data-family-remaining] li").length,
    toggles: [...document.querySelectorAll("[data-plan-toggle]")].map((b) => `${b.dataset.planToggle}:${b.dataset.planValue}:${b.getAttribute("aria-pressed")}`),
    tickets: document.querySelector("[data-ticket] [data-field='name']").textContent.trim(),
  }));
  ok("two companions pressed from URL", before.pressed.join(",") === "wheelchair,stroller", before.pressed.join(","));
  ok("combo line shows 2", before.combo === "선택한 동행: 휠체어 + 유모차 · 2개", before.combo);
  ok("family headline conflict 2", before.headline === "공공자료와 공식 안내가 다른 조건이 2개 있어요.", before.headline);
  ok("family rows split per companion", before.rows.join(",") === "wheelchair,stroller", before.rows.join(","));
  ok("before toggle: resolved 0, remaining > 0", before.resolved === 0 && before.remaining >= 2, `${before.resolved}/${before.remaining}`);
  ok("rental toggle offered", before.toggles.some((t) => t === "rental:site:true") && before.toggles.some((t) => t === "rental:own:false"), before.toggles.join(" "));
  ok("ticket shows focused companion place", before.tickets === "경기도어린이박물관", before.tickets);

  // '직접 준비' 클릭
  await page.locator("[data-plan-toggle='rental'][data-plan-value='own']").click();
  await page.waitForTimeout(250);
  const after = await page.evaluate(() => ({
    headline: document.querySelector("[data-family-headline]").textContent.trim(),
    resolved: [...document.querySelectorAll("[data-family-resolved] li")].map((li) => li.textContent.trim()),
    remaining: [...document.querySelectorAll("[data-family-remaining] li")].map((li) => li.textContent.trim()),
    rows: [...document.querySelectorAll("[data-family-row]")].map((r) => r.querySelector(".fam-where").textContent.trim()),
    actions: [...document.querySelectorAll("[data-family-actions] li")].map((li) => li.textContent.trim()),
    pressedOwn: document.querySelector("[data-plan-toggle='rental'][data-plan-value='own']").getAttribute("aria-pressed"),
    url: location.search,
  }));
  ok("toggle own: resolved 2 rental conflicts", after.resolved.length === 2 && after.resolved.every((t) => t.includes("직접 준비하면")), JSON.stringify(after.resolved));
  ok("toggle own: remaining only route checks", after.remaining.length === 2 && after.remaining.some((t) => t.includes("유모차를 접지 않고")) && after.remaining.some((t) => t.includes("전시실까지의 이동 경로")), JSON.stringify(after.remaining));
  ok("toggle own: verdict rows change", after.rows[0].includes("전시실까지의 이동 경로") && after.rows[1].includes("유모차 통행 구역"), JSON.stringify(after.rows));
  ok("toggle own: actions 1~3", after.actions.length >= 1 && after.actions.length <= 3, String(after.actions.length));
  ok("toggle own pressed", after.pressedOwn === "true");

  // 가족 카드를 화면에 두고 캡처
  await page.evaluate(() => {
    const el = document.querySelector("[data-family]");
    const y = el.getBoundingClientRect().top + window.scrollY - 8;
    window.scrollTo(0, y);
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, "genrank_v15_family_toggle_390.png") });
  const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  ok("no horizontal overflow 390 (family)", overflow.doc <= overflow.win, `${overflow.doc}/${overflow.win}`);

  // 반려견 추가 → 3동행(7조합 중 하나) → 반려견 미동행 토글 → 해결된 문제에 반려견 자료 없음
  await page.locator("[data-companion-btn='dog']").click();
  await page.waitForTimeout(200);
  const three = await page.evaluate(() => ({
    combo: document.querySelector("[data-combo-line]").textContent.trim(),
    rows: document.querySelectorAll("[data-family-row]").length,
    dogToggle: [...document.querySelectorAll("[data-plan-toggle='dog']")].map((b) => `${b.dataset.planValue}:${b.getAttribute('aria-pressed')}:${b.disabled}`),
  }));
  ok("3 companions = wheelchair+stroller+dog", three.combo === "선택한 동행: 휠체어 + 유모차 + 반려견 · 3개" && three.rows === 3, JSON.stringify(three));
  await page.locator("[data-plan-toggle='dog'][data-plan-value='without']").click();
  await page.waitForTimeout(200);
  const dogOff = await page.evaluate(() => ({
    combo: document.querySelector("[data-combo-line]").textContent.trim(),
    resolved: [...document.querySelectorAll("[data-family-resolved] li")].map((li) => li.textContent.trim()),
  }));
  ok("dog without removes dog & adds resolved", dogOff.combo.includes("휠체어 + 유모차 · 2개") && dogOff.resolved.some((t) => t.includes("반려견 동반 정보를 확인하지 못했어요")), JSON.stringify(dogOff));
  await ctx.close();
}

// ── 3) 이전 단일 ?with=dog 호환 + 서울식물원 날씨 토글 ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  attach(page, "legacy-url");
  await page.goto(url("/?with=dog&place=seoul-botanic-park"), { waitUntil: "networkidle" });
  const legacy = await page.evaluate(() => ({
    pressed: [...document.querySelectorAll("[data-companion-btn]")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.companionBtn),
    rows: [...document.querySelectorAll("[data-family-row]")].map((r) => r.dataset.familyRow),
    weather: [...document.querySelectorAll("[data-plan-toggle='weather']")].map((b) => `${b.dataset.planValue}:${b.getAttribute('aria-pressed')}`),
  }));
  ok("legacy ?with=dog works", legacy.pressed.join(",") === "dog" && legacy.rows.join(",") === "dog", JSON.stringify(legacy));
  ok("weather toggle shown for seoul botanic park dog", legacy.weather.join(" ") === "rain:true sunny:false", legacy.weather.join(" "));
  await page.locator("[data-plan-toggle='weather'][data-plan-value='sunny']").click();
  await page.waitForTimeout(200);
  const sunny = await page.evaluate(() => ({
    resolved: [...document.querySelectorAll("[data-family-resolved] li")].map((li) => li.textContent.trim()),
    remaining: [...document.querySelectorAll("[data-family-remaining] li")].map((li) => li.textContent.trim()),
  }));
  ok("sunny toggle resolves rain-indoor conflict & keeps indoor limit", sunny.resolved.length === 1 && sunny.resolved[0].includes("맑은 날 야외 중심") && sunny.remaining.some((t) => t.includes("온실·실내 전시는 맑은 날에도")), JSON.stringify(sunny));
  await ctx.close();
}

// ── 4) 데스크톱 1440×900 첫 화면 ──
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  attach(page, "desktop");
  await page.goto(url("/"), { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(OUT, "genrank_v15_desktop_1440.png") });
  const d = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth, h1: document.querySelector("h1")?.textContent?.trim() }));
  ok("desktop no horizontal overflow", d.doc <= d.win, `${d.doc}/${d.win}`);
  ok("desktop h1 slogan", d.h1 === "엄마는 휠체어, 아이는 유모차,강아지도 함께.", d.h1);
  await ctx.close();
}

await browser.close();
server.close();
console.log(JSON.stringify({ checks: checks.length, failed: checks.filter((c) => !c.pass).length, errors }, null, 1));
if (errors.length) { for (const e of errors) console.error(e); process.exit(1); }
console.log("screenshot-v15: OK");
