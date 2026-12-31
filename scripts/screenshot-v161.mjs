#!/usr/bin/env node
// v1.6.1 검증 스크린샷 + 실제 동작 검증 — Playwright로 dist/ 를 띄워
//  ① 390×844 홈 첫 화면(장소명 있는 축약 대표 사례 + 동행 선택 + 검색창 노출)
//  ② 390×844 복수 동행(휠체어+유모차) '충돌 있는 곳만' 필터(왼쪽 색 띠 제거 · keep-all 줄바꿈 · 갱신 안내 축약)
//  ③ 390×844 경기도어린이박물관 · 휠체어+유모차 → '직접 준비' 토글 후
//     승차권·문의 문장·상세 링크가 복수 동행과 현재 계획을 그대로 유지하는지
// 를 캡처·검증한다.
// 사용: PLAYWRIGHT_MODULE=<playwright 경로> node scripts/screenshot-v161.mjs
//      LIVE_URL=<배포 주소> node scripts/screenshot-v161.mjs  → 로컬 서버 없이 라이브 스모크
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

const LIVE = process.env.LIVE_URL || "";
const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const BASE = process.env.BASE_PATH || "/gachi-gado-dwae";
const OUT = process.env.SHOT_OUT || path.resolve(ROOT, "..", "..", "downloads");
const PORT = 4391;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain" };

let server = null;
if (!LIVE) {
  server = createServer(async (req, res) => {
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
}
const origin = LIVE ? LIVE.replace(/\/$/, "") : `http://127.0.0.1:${PORT}${BASE}`;
const url = (p = "/") => `${origin}${p}`;
if (!LIVE) await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const errors = [];
const checks = [];
const ok = (name, cond, detail = "") => { checks.push({ name, pass: !!cond, detail }); if (!cond) errors.push(`CHECK FAILED: ${name} ${detail}`); };

function attach(page, tag) {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag}: console.error: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${tag}: pageerror: ${e.message}`));
  page.on("requestfailed", (r) => errors.push(`${tag}: requestfailed: ${r.url()} ${r.failure()?.errorText}`));
}

const readTicket = (page) => page.evaluate(() => {
  const t = document.querySelector("[data-ticket]");
  const txt = (sel) => t?.querySelector(sel)?.textContent?.trim() ?? "";
  const href = (sel) => t?.querySelector(sel)?.getAttribute("href") ?? "";
  return {
    label: txt('[data-field="ticket-label"]'),
    headline: txt('[data-field="headline"]'),
    badges: [...(t?.querySelectorAll("[data-field='badges'] .badge") ?? [])].map((b) => b.textContent.trim()),
    inquiry: txt('[data-field="inquiry"]'),
    placeHref: href('[data-link="place"]'),
    detailHref: href('[data-place-detail-link]'),
    evidenceHref: href("[data-evidence-link]"),
    combo: t?.getAttribute("data-companion") ?? "",
    search: location.search,
  };
});

const readFamily = (page) => page.evaluate(() => ({
  resolved: document.querySelector("[data-family-resolved-count]")?.textContent?.trim(),
  remaining: document.querySelector("[data-family-remaining-count]")?.textContent?.trim(),
  resolvedItems: [...document.querySelectorAll("[data-family-resolved] li")].map((x) => x.textContent.replace(/\s+/g, " ").trim()),
  remainingItems: [...document.querySelectorAll("[data-family-remaining] li")].map((x) => x.textContent.replace(/\s+/g, " ").trim()),
  combo: document.querySelector("[data-family-combo]")?.textContent?.trim(),
  pressed: [...document.querySelectorAll("[data-plan-toggle='rental']")].map((b) => `${b.dataset.planValue}:${b.getAttribute("aria-pressed")}`),
}));

// ── 1) 모바일 390×844: 홈 첫 화면 ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page, "v161-home");
  await page.goto(url("/"), { waitUntil: "networkidle" });
  if (!LIVE) await page.screenshot({ path: path.join(OUT, "genrank_v161_home_390.png") });

  const m = await page.evaluate(() => {
    const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) }; };
    const cs = (sel, prop) => { const el = document.querySelector(sel); return el ? getComputedStyle(el)[prop] : null; };
    return {
      place: document.querySelector("[data-conflict-place-label]")?.textContent?.trim(),
      conflictTitle: document.querySelector("[data-conflict-heading]")?.textContent?.trim(),
      conflict: box("[data-conflict-root]"),
      picker: box(".picker"),
      search: box(".place-search"),
      searchInput: box("[data-place-search]"),
      bar: box("[data-quick-copy]"),
      conflictBorderLeft: cs("[data-conflict-root]", "borderLeftWidth"),
      weekBorderLeft: cs(".week-banner", "borderLeftWidth"),
      weekHeight: box(".week-banner")?.height,
      comboNameWrap: cs(".combo-place__name", "wordBreak"),
      doc: document.documentElement.scrollWidth, win: window.innerWidth,
    };
  });
  ok("home: place label shows 경기도어린이박물관 · 실제 자료 대조", m.place === "경기도어린이박물관 · 실제 자료 대조", m.place);
  ok("home: conflict headline kept", m.conflictTitle === "유모차 25대를 빌릴 수 있다고요?", m.conflictTitle);
  ok("home: conflict card compact (<=215px)", m.conflict && m.conflict.height <= 215 && m.conflict.height >= 120, JSON.stringify(m.conflict));
  ok("home: companion picker fully visible in 844 first screen", m.picker && m.picker.bottom <= 844, JSON.stringify(m.picker));
  ok("home: search input fully visible in 844 first screen", m.searchInput && m.searchInput.bottom <= 844, JSON.stringify(m.searchInput));
  ok("home: filter list panel below fold is fine; no horizontal overflow", m.doc <= m.win, `${m.doc}/${m.win}`);
  ok("home: bottom fixed bar does not overlap search (bar top > search bottom)", m.bar && m.search && m.bar.top >= m.search.bottom, JSON.stringify({ bar: m.bar, search: m.search }));
  ok("home: no left color stripe on conflict card", parseFloat(m.conflictBorderLeft) <= 1.5, m.conflictBorderLeft);
  ok("home: week banner has no left stripe & compact", m.weekBorderLeft === "1px" && m.weekHeight <= 150, `${m.weekBorderLeft}/${m.weekHeight}`);
  ok("home: combo place names use keep-all", m.comboNameWrap === "keep-all", m.comboNameWrap);
  await ctx.close();
}

// ── 2) 모바일 390×844: 복수 동행 필터 화면 ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page, "v161-filter");
  await page.goto(url("/?with=wheelchair,stroller&place=gyeonggi-childrens-museum"), { waitUntil: "networkidle" });
  await page.locator("[data-list-filter='conflict']").click();
  await page.waitForTimeout(200);
  const f = await page.evaluate(() => {
    const items = [...document.querySelectorAll("[data-combo-places] [data-select-place]")].map((b) => {
      const nameEl = b.querySelector(".combo-place__name");
      const nr = nameEl.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(nameEl).lineHeight) || 20;
      return {
        slug: b.dataset.selectPlace,
        name: nameEl.textContent.trim(),
        nameLines: Math.round(nr.height / lh),
        borderLeft: getComputedStyle(b).borderLeftWidth,
        borderTop: getComputedStyle(b).borderTopWidth,
      };
    });
    return {
      items,
      pressed: [...document.querySelectorAll("[data-list-filter]")].map((b) => `${b.dataset.listFilter}:${b.getAttribute('aria-pressed')}`),
      summary: document.querySelector("[data-combo-summary]")?.textContent?.trim(),
    };
  });
  ok("filter: 4 conflict places", f.items.length === 4, JSON.stringify(f.items.map((x) => x.slug)));
  ok("filter: left stripe removed (all border-left <= 1px)", f.items.every((x) => parseFloat(x.borderLeft) <= 1), JSON.stringify(f.items.map((x) => x.borderLeft)));
  ok("filter: border-top stays 1px", f.items.every((x) => parseFloat(x.borderTop) === 1), JSON.stringify(f.items.map((x) => x.borderTop)));
  const lego = f.items.find((x) => x.slug === "legoland-korea-resort");
  ok("filter: 레고랜드 코리아 리조트 stays on one line (keep-all)", lego && lego.name === "레고랜드 코리아 리조트" && lego.nameLines === 1, JSON.stringify(lego));

  // 3인 조합: 중복 표시
  await page.locator("[data-companion-btn='dog']").click();
  await page.waitForTimeout(200);
  const three = await page.evaluate(() => ({
    summary: document.querySelector("[data-combo-summary]")?.textContent?.trim(),
    warn: document.querySelector("[data-combo-warn-line]")?.textContent?.trim(),
  }));
  ok("3-companion summary shows both(중복 2곳) next to 8+9+15", three.summary === "휠체어 + 유모차 + 반려견 · 공개 30곳 중 자료 충돌 8곳 · 이용 제한 9곳(두 가지 함께 2곳) · 추가 확인만 15곳", three.summary);
  ok("3-companion warn line shows both(2곳)", three.warn === "공개 30곳 중 자료 충돌 8곳 · 이용 제한 9곳(두 가지 함께 2곳) · 추가 확인만 15곳", three.warn);

  // 필터 화면은 2인 조합 상태로 다시 캡처
  await page.locator("[data-companion-btn='dog']").click(); // 반려견 끄기
  await page.waitForTimeout(200);
  await page.locator("[data-list-filter='conflict']").click();
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const el = document.querySelector("#combo-list");
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 8);
  });
  await page.waitForTimeout(200);
  if (!LIVE) await page.screenshot({ path: path.join(OUT, "genrank_v161_family_filter_390.png") });
  const ov = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  ok("no horizontal overflow 390 (family filter)", ov.doc <= ov.win, `${ov.doc}/${ov.win}`);
  await ctx.close();
}

// ── 3) 모바일 390×844: 경기도어린이박물관 · 휠체어+유모차 → 직접 준비 ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page, "v161-toggle");
  await page.goto(url("/?with=wheelchair,stroller&place=gyeonggi-childrens-museum"), { waitUntil: "networkidle" });
  const before = { ticket: await readTicket(page), family: await readFamily(page) };
  ok("before toggle: ticket label shows both companions", before.ticket.label === "동행 승차권 · 휠체어 + 유모차", before.ticket.label);
  ok("before toggle: both badges shown", before.ticket.badges.length === 2 && before.ticket.badges[0].includes("휠체어") && before.ticket.badges[1].includes("유모차"), JSON.stringify(before.ticket.badges));
  ok("before toggle: inquiry includes both & rental question", before.ticket.inquiry.includes("휠체어") && before.ticket.inquiry.includes("유모차") && before.ticket.inquiry.includes("대여"), before.ticket.inquiry);
  ok("before toggle: detail link has full combo", before.ticket.detailHref.includes("with=wheelchair,stroller"), before.ticket.detailHref);
  ok("before toggle: place link has full combo", before.ticket.placeHref.includes("with=wheelchair,stroller"), before.ticket.placeHref);
  ok("before toggle: evidence link has full combo", before.ticket.evidenceHref.includes("with=wheelchair,stroller"), before.ticket.evidenceHref);

  await page.locator("[data-plan-toggle='rental'][data-plan-value='own']").click();
  await page.waitForTimeout(250);
  const after = { ticket: await readTicket(page), family: await readFamily(page) };
  ok("after toggle: family resolved 2 / remaining 2", after.family.resolved === "2" && after.family.remaining === "2", JSON.stringify({ r: after.family.resolved, m: after.family.remaining }));
  ok("after toggle: rental pressed own", after.family.pressed.join(" ") === "site:false own:true", after.family.pressed.join(" "));
  ok("after toggle: ticket label still both", after.ticket.label === "동행 승차권 · 휠체어 + 유모차", after.ticket.label);
  ok("after toggle: inquiry keeps wheelchair + stroller questions", after.ticket.inquiry.includes("휠체어를 이용하는 가족과 유모차를 사용하는 아이가 함께") && after.ticket.inquiry.includes("주출입구에서 전시실까지 계단 없이") && after.ticket.inquiry.includes("입구부터 전시실까지 유모차를 접지 않고"), after.ticket.inquiry);
  ok("after toggle: resolved rental question removed", !after.ticket.inquiry.includes("대여"), after.ticket.inquiry);
  ok("after toggle: states direct-bring sentence", after.ticket.inquiry.includes("휠체어와 유모차는 직접 가져갑니다"), after.ticket.inquiry);
  ok("after toggle: detail link keeps with=wheelchair,stroller & rental=own", after.ticket.detailHref.includes("with=wheelchair,stroller") && after.ticket.detailHref.includes("rental=own"), after.ticket.detailHref);
  ok("after toggle: place link keeps combo & plan", after.ticket.placeHref.includes("with=wheelchair,stroller") && after.ticket.placeHref.includes("rental=own"), after.ticket.placeHref);
  ok("after toggle: URL keeps combo & plan", after.ticket.search.includes("with=wheelchair") && after.ticket.search.includes("stroller") && after.ticket.search.includes("rental=own"), after.ticket.search);
  ok("after toggle: copied inquiry text equals ticket text", (await page.locator("[data-ticket] [data-field='inquiry']").textContent()) === after.ticket.inquiry);

  // 새로고침·공유 링크 재진입: 주소의 with·rental 로 같은 조건이 유지되는지
  const back = await ctx.newPage();
  attach(back, "v161-reentry");
  await back.goto(url(`/places/gyeonggi-childrens-museum/${after.ticket.search}`), { waitUntil: "networkidle" });
  const notice = await back.evaluate(() => ({
    notice: document.querySelector("[data-combo-notice]")?.textContent?.trim() ?? "",
    href: document.querySelector("[data-combo-notice] a")?.getAttribute("href") ?? "",
    active: document.querySelector("[aria-selected='true']")?.textContent?.trim(),
  }));
  ok("place detail: combo preserved with notice + back link", notice.notice.includes("휠체어 + 유모차") && notice.href.includes("with=wheelchair,stroller") && notice.href.includes("rental=own"), JSON.stringify(notice));
  await back.close();

  // 토글 후 화면 캡처: 승차권(제목·문의 문장)이 보이도록 스크롤
  await page.evaluate(() => {
    const t = document.querySelector("[data-ticket]");
    window.scrollTo(0, t.getBoundingClientRect().top + window.scrollY - 8);
  });
  await page.waitForTimeout(250);
  const vis = await page.evaluate(() => {
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom) }; };
    return { label: r("[data-ticket] [data-field='ticket-label']"), inquiry: r("[data-ticket] [data-field='inquiry']"), actions: r("[data-ticket] .actions-secondary"), bar: r("[data-quick-copy]") };
  });
  ok("toggle shot: inquiry in viewport above fixed bar", vis.inquiry && vis.inquiry.top >= 0 && vis.inquiry.bottom <= vis.bar.top, JSON.stringify(vis));
  if (!LIVE) await page.screenshot({ path: path.join(OUT, "genrank_v161_toggle_script_390.png") });
  await ctx.close();
}

// ── 4) 반려견 미동행·맑은 날: 해결된 질문 제거 확인 ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page, "v161-plan");
  // 한국민속촌 · 휠체어+반려견: 반려견 미동행으로 바꾸면 반려견 문의가 빠진다
  await page.goto(url("/?with=wheelchair,dog&place=korean-folk-village"), { waitUntil: "networkidle" });
  const t1 = await readTicket(page);
  ok("korean folk village dog: inquiry includes dog question", t1.inquiry.includes("반려동물은 입장할 수 없습니다") || t1.inquiry.includes("반려동물은 입장할 수 없다고"), t1.inquiry);
  await page.locator("[data-plan-toggle='dog'][data-plan-value='without']").click();
  await page.waitForTimeout(250);
  const t2 = await readTicket(page);
  const fam2 = await readFamily(page);
  ok("dog removed from combo after 미동행", t2.label === "동행 승차권 · 휠체어" && !t2.inquiry.includes("반려견"), JSON.stringify({ label: t2.label, inq: t2.inquiry }));
  ok("dog 미동행: resolved listed", fam2.resolved === "1", JSON.stringify(fam2));
  ok("dog 미동행: detail link single with=wheelchair", t2.detailHref.includes("with=wheelchair&") && !t2.detailHref.includes("wheelchair,dog"), t2.detailHref);

  // 서울식물원 · 반려견+휠체어: 맑은 날로 바꾸면 '비 오는 날' 충돌 문의가 실내 제한 문의로 바뀐다
  await page.goto(url("/?with=wheelchair,dog&place=seoul-botanic-park"), { waitUntil: "networkidle" });
  const r1 = await readTicket(page);
  await page.locator("[data-plan-toggle='weather'][data-plan-value='sunny']").click();
  await page.waitForTimeout(250);
  const r2 = await readTicket(page);
  ok("서울식물원 rain inquiry: indoor+outdoor", r1.inquiry.includes("실내와 온실주제원은 반려견 동반이 제한"), r1.inquiry);
  ok("서울식물원 sunny: keeps indoor restriction question (not removed)", r2.inquiry.includes("실내와 온실주제원은 반려견 동반이 제한"), r2.inquiry);
  ok("서울식물원 sunny: link keeps weather=sunny", r2.detailHref.includes("weather=sunny"), r2.detailHref);
  await ctx.close();
}

// ── 5) 발견 페이지 문구 ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page, "v161-findings");
  await page.goto(url("/findings/"), { waitUntil: "networkidle" });
  const f = await page.evaluate(() => ({
    summaryNums: [...document.querySelectorAll("[data-action-summary] .action-summary__num")].map((x) => x.textContent.replace(/\s+/g, " ").trim()),
    toggleText: document.querySelector("#toggle-effect")?.textContent?.replace(/\s+/g, " ").trim() ?? "",
    zoneText: document.querySelector("#pet-zones")?.textContent?.replace(/\s+/g, " ").trim() ?? "",
    doc: document.documentElement.scrollWidth, win: window.innerWidth,
  }));
  ok("findings action summary: 7/10 · 6/10 · 3/10", f.summaryNums.join(" | ") === "7 / 10 | 6 / 10 | 3 / 10", f.summaryNums.join(" | "));
  ok("findings: 74/210 (35.2%) sentence", f.toggleText.includes("74개(35.2%)"), f.toggleText.slice(0, 160));
  ok("findings: dog 90 combos described as rule, not resolution", f.toggleText.includes("대표 발견에서 뺐습니다") && f.toggleText.includes("구조상의 결과"), "");
  ok("findings: daecheon petbeach 2026 season ended", f.zoneText.includes("2026년 운영 종료") && f.zoneText.includes("2026년 운영 기간(7월 24일~8월 9일, 10:00~19:00)은 종료됐어요"), "");
  ok("findings no horizontal overflow 390", f.doc <= f.win, `${f.doc}/${f.win}`);
  await ctx.close();
}

await browser.close();
if (server) server.close();
console.log(JSON.stringify({ live: LIVE || false, checks: checks.length, failed: checks.filter((c) => !c.pass).length, errors, failedChecks: checks.filter((c) => !c.pass) }, null, 1));
if (errors.length) process.exit(1);
console.log("screenshot-v161: OK");
