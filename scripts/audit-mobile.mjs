#!/usr/bin/env node
// 모바일 실측표: 7개 폭에서 가로 넘침 · 첫 결과 · 주 버튼(일부/완전 노출 구분) · 최소 터치 영역 · 글씨 200% · 스크린샷.
// 결과: docs/mobile-audit.json (docs/mobile-audit.md 표는 이 값으로 채운다)
// 사용: PLAYWRIGHT_MODULE=<playwright 모듈 경로> node scripts/audit-mobile.mjs
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
function loadPlaywright() {
  const candidates = [process.env.PLAYWRIGHT_MODULE, "playwright"].filter(Boolean);
  for (const c of candidates) {
    try { return require(c); } catch { /* try next */ }
  }
  throw new Error("playwright module not found — set PLAYWRIGHT_MODULE");
}
const { chromium } = loadPlaywright();
const DIST = path.join(process.cwd(), "dist");
const OUT_JSON = path.join(process.cwd(), "docs", "mobile-audit.json");
const SHOT_DIR = path.join(process.cwd(), "docs", "screenshots");
const PORT = 4398;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".xml": "application/xml", ".txt": "text/plain" };

const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(DIST, p);
  if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  res.end(await readFile(file));
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
const base = `http://127.0.0.1:${PORT}`;
await mkdir(SHOT_DIR, { recursive: true });

const SIZES = [
  [320, 568], [375, 812], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900],
];
const browser = await chromium.launch({ headless: true });
const rows = [];
for (const [w, h] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: "ko-KR" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(base + "/", { waitUntil: "networkidle" });
  const m = await page.evaluate(() => {
    const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; };
    const partiallyVisible = (b) => !!b && b.w > 0 && b.h > 0 && b.top < window.innerHeight && b.bottom > 0;
    const fullyVisible = (b) => !!b && b.w > 0 && b.h > 0 && b.top >= 0 && b.left >= 0 && b.bottom <= window.innerHeight && b.right <= window.innerWidth;
    const primary = box("[data-ticket] [data-copy]");
    const visibleCopy = [...document.querySelectorAll("[data-ticket] [data-copy]")].find((el) => el.offsetParent !== null);
    const copyBox = visibleCopy ? (() => { const b = visibleCopy.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; })() : null;
    const quick = document.querySelector("[data-ticket] [data-quick-copy]");
    const quickVisible = !!quick && getComputedStyle(quick).display !== "none";
    const quickBox = quickVisible ? box("[data-ticket] [data-quick-copy]") : null;
    const firstResult = box("[data-ticket] [data-field=name]");
    const touch = [...document.querySelectorAll("button, a, input, summary")].filter((el) => el.offsetParent !== null).map((el) => { const b = el.getBoundingClientRect(); return { tag: el.tagName, text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 20), w: Math.round(b.width), h: Math.round(b.height) }; });
    const small = touch.filter((t) => (t.w < 44 && t.w > 0) || (t.h < 44 && t.h > 0));
    return {
      scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
      firstResultPartiallyVisible: partiallyVisible(firstResult),
      firstResultFullyVisible: fullyVisible(firstResult),
      primaryPartiallyVisible: partiallyVisible(copyBox),
      primaryFullyVisible: fullyVisible(copyBox),
      primary: copyBox,
      primaryKind: visibleCopy?.hasAttribute("data-quick-copy-btn") ? "quick" : "inline",
      quickCopyVisible: quickVisible,
      quickCopyTop: quickBox?.top ?? null,
      smallTouchCount: small.length, smallTouchSample: small.slice(0, 5),
    };
  });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await page.waitForTimeout(80);
  const m200 = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  const shot = `docs/screenshots/home-${w}x${h}.png`;
  await page.screenshot({ path: path.join(process.cwd(), shot) });
  rows.push({
    width: w, height: h, overflowPx: Math.max(0, m.scrollWidth - m.innerWidth),
    firstResultPartiallyVisible: m.firstResultPartiallyVisible,
    firstResultFullyVisible: m.firstResultFullyVisible,
    primaryPartiallyVisible: m.primaryPartiallyVisible,
    primaryFullyVisible: m.primaryFullyVisible,
    primaryBottom: m.primary?.bottom ?? null,
    primaryKind: m.primaryKind,
    quickCopyVisible: m.quickCopyVisible,
    quickCopyTop: m.quickCopyTop,
    smallTouchCount: m.smallTouchCount, smallTouchSample: m.smallTouchSample,
    overflowAt200Pct: Math.max(0, m200.scrollWidth - m200.innerWidth), consoleErrors: errs.length, screenshot: shot,
  });
  await ctx.close();
}
await browser.close();
server.close();
await writeFile(OUT_JSON, JSON.stringify({ checkedAt: new Date().toISOString(), rows }, null, 2));
for (const r of rows) console.log(`${r.width}x${r.height}: overflow ${r.overflowPx}px, first ${r.firstResultFullyVisible ? "완전" : r.firstResultPartiallyVisible ? "일부" : "아니오"}, primary(${r.primaryKind}) ${r.primaryFullyVisible ? "완전" : r.primaryPartiallyVisible ? "일부" : "아니오"} (bottom ${r.primaryBottom}), quickCopy ${r.quickCopyVisible}, smallTouch ${r.smallTouchCount}, 200% overflow ${r.overflowAt200Pct}px, errs ${r.consoleErrors}`);
if (rows.some((r) => r.overflowPx > 0 || r.overflowAt200Pct > 0 || r.consoleErrors > 0)) process.exit(1);
