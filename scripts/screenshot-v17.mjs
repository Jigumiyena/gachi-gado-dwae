#!/usr/bin/env node
// v1.7 검증 스크린샷 + 모바일 실측 — Playwright로 dist/ (또는 LIVE_URL) 를 띄워
//  ① 390×844 첫 방문(첫 화면 카피·CTA) ② 복수 동행(휠체어+유모차 → 직접 준비)
//  ③ 우리 가족 출발 준비표(체크·남은 질문 복사·ICS) ④ 재방문 배너·이어서 준비하기
//  ⑤ 320×568 ⑥ 글자 200% ⑦ 1440×900 ⑧ 가로 넘침·고정 바 겹침·터치 영역·긴 이름·키보드 포커스
// 사용: PLAYWRIGHT_MODULE=<playwright 경로> node scripts/screenshot-v17.mjs
//      LIVE_URL=<배포 주소> node scripts/screenshot-v17.mjs  → 라이브 스모크
import { createServer } from "node:http";
import { readFile, mkdir, writeFile, copyFile } from "node:fs/promises";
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
const DOCS = path.join(ROOT, "docs", "screenshots");
const PORT = 4393;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain", ".webp": "image/webp" };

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
await mkdir(OUT, { recursive: true });
await mkdir(DOCS, { recursive: true });

const browser = await chromium.launch({ headless: true });
const errors = [];
const checks = [];
const shots = [];
const metrics = {};
const ok = (name, cond, detail = "") => { checks.push({ name, pass: !!cond, detail }); if (!cond) errors.push(`CHECK FAILED: ${name} ${detail}`); };

function attach(page, tag) {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag}: console.error: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${tag}: pageerror: ${e.message}`));
  page.on("requestfailed", (r) => errors.push(`${tag}: requestfailed: ${r.url()} ${r.failure()?.errorText}`));
}
async function shot(page, name, opts = {}) {
  const docsPath = path.join(DOCS, `${name}.png`);
  await page.screenshot({ path: docsPath, ...opts });
  const outPath = path.join(OUT, `genrank_${name.replace(/-/g, "_")}.png`);
  await copyFile(docsPath, outPath);
  shots.push({ name, docsPath, outPath });
}
const overflow = (page) => page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
const readTicket = (page) => page.evaluate(() => {
  const t = document.querySelector("[data-ticket]");
  const txt = (sel) => t?.querySelector(sel)?.textContent?.trim() ?? "";
  const href = (sel) => t?.querySelector(sel)?.getAttribute("href") ?? "";
  return {
    label: txt('[data-field="ticket-label"]'), inquiry: txt('[data-field="inquiry"]'),
    detailHref: href("[data-place-detail-link]"), placeHref: href('[data-link="place"]'), combo: t?.getAttribute("data-companion") ?? "",
  };
});
const readPrep = (page) => page.evaluate(() => {
  const root = document.querySelector("[data-prep]");
  const items = [...(root?.querySelectorAll("[data-prep-item]") ?? [])].map((li) => ({
    id: li.getAttribute("data-prep-item"), cat: li.getAttribute("data-category"),
    title: li.querySelector(".prep-item__title")?.textContent?.trim() ?? "",
    basis: li.querySelector("[data-prep-basis]")?.textContent?.trim() ?? "",
    state: (li.querySelector("[data-prep-done]") ?? li.querySelector("[data-prep-todo]"))?.textContent?.trim() ?? "",
    checked: li.querySelector("[role=checkbox]")?.getAttribute("aria-checked"),
  }));
  return {
    place: root?.querySelector("[data-prep-place]")?.textContent?.trim() ?? "",
    summary: root?.querySelector("[data-prep-summary]")?.textContent?.trim() ?? "",
    edge: root?.querySelector(".prep__note")?.textContent?.trim() ?? "",
    cats: [...(root?.querySelectorAll(".prep-cat") ?? [])].map((c) => ({ key: c.className.replace(/.*prep-cat--/, ""), count: c.querySelectorAll("[data-prep-item]").length })),
    items,
    status: root?.querySelector("[data-prep-status]")?.textContent?.trim() ?? "",
  };
});
const tomorrowKst = () => {
  const now = new Date(Date.now() + 9 * 3600 * 1000);
  now.setUTCDate(now.getUTCDate() + 1);
  return now.toISOString().slice(0, 10);
};

// ── 1) 390×844 첫 방문 ──
let revisitReady = null;
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, timezoneId: "Asia/Seoul", locale: "ko-KR" });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  const page = await ctx.newPage();
  attach(page, "v17-390");
  await page.goto(url("/"), { waitUntil: "networkidle" });
  const first = await page.evaluate(() => {
    const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), width: Math.round(r.width) }; };
    return {
      h1: document.querySelector("h1")?.textContent?.trim(),
      heroQ: document.querySelector(".hero-q")?.textContent?.trim(),
      cta: document.querySelector("[data-build-prep]")?.textContent?.trim(),
      ctaBox: box("[data-build-prep]"), picker: box(".picker"), search: box("[data-place-search]"),
      revisitHidden: document.querySelector("[data-revisit]")?.hidden,
      prepSummary: document.querySelector("[data-prep-summary]")?.textContent?.trim(),
      quick: box("[data-quick-copy]"),
      doc: document.documentElement.scrollWidth, win: window.innerWidth,
    };
  });
  metrics.first390 = first;
  ok("390 첫 방문: h1 새 카피", first.h1.replace(/\s+/g, "") === "내일가족여행,뭘챙겨야할까요?", first.h1);
  ok("390 첫 방문: 작품 설명", first.heroQ === "AI가 추천한 여행지, 예약하기 전에 우리 가족의 준비물을 바꿔 보세요.", first.heroQ);
  ok("390 첫 방문: CTA 문구", first.cta?.includes("우리 가족 준비표 만들기"), first.cta);
  ok("390 첫 방문: 가로 넘침 0px", first.doc <= first.win, `${first.doc}/${first.win}`);
  ok("390 첫 방문: 동행 선택·검색이 첫 화면(844px) 안", first.picker && first.picker.bottom <= 844 && first.search && first.search.bottom <= 844, JSON.stringify({ p: first.picker?.bottom, s: first.search?.bottom }));
  ok("390 첫 방문: 준비표 CTA 터치 영역 44px 이상", first.ctaBox && first.ctaBox.height >= 44, JSON.stringify(first.ctaBox));
  ok("390 첫 방문: 재방문 배너는 처음엔 숨김", first.revisitHidden === true);
  ok("390 첫 방문: 서버 렌더 준비표 기본값 존재", /완료 · \d+개 남음/.test(first.prepSummary ?? ""), first.prepSummary);
  await shot(page, "v17-home-390x844");
  await copyFile(path.join(DOCS, "v17-home-390x844.png"), path.join(DOCS, "home-390x844.png"));

  // ── 2) 복수 동행: 휠체어+유모차 → 경기도어린이박물관 ──
  await page.click('[data-companion-btn="stroller"]');
  await page.fill("[data-place-search]", "경기도어린이");
  await page.waitForSelector('[data-place-option="gyeonggi-childrens-museum"]');
  await page.click('[data-place-option="gyeonggi-childrens-museum"]');
  await page.waitForFunction(() => document.querySelector("[data-ticket]")?.getAttribute("data-place") === "gyeonggi-childrens-museum");
  const fam = await page.evaluate(() => ({
    combo: document.querySelector("[data-family-combo]")?.textContent?.trim(),
    headline: document.querySelector("[data-family-headline]")?.textContent?.trim(),
    rows: [...document.querySelectorAll("[data-family-row]")].map((x) => x.textContent.replace(/\s+/g, " ").trim()),
    rental: [...document.querySelectorAll("[data-plan-toggle='rental']")].map((b) => `${b.dataset.planValue}:${b.getAttribute("aria-pressed")}`),
  }));
  metrics.family390 = fam;
  ok("복수 동행: 가족 카드 2개 동행", fam.combo === "선택한 동행: 휠체어 + 유모차 · 2개", fam.combo);
  ok("복수 동행: 대여 토글 표시", fam.rental.join(",") === "site:true,own:false", fam.rental.join(","));
  const sitePrep = await readPrep(page);
  ok("복수 동행(현장 대여): 준비표 3영역 — 준비물 2 · 변경 2 · 질문 3", sitePrep.cats.map((c) => c.count).join(",") === "2,2,3", JSON.stringify(sitePrep.cats));
  await page.screenshot({ path: path.join(OUT, "genrank_v17_family_390x844.png") });
  shots.push({ name: "v17-family-390x844", docsPath: "", outPath: path.join(OUT, "genrank_v17_family_390x844.png") });

  // 직접 준비로 토글
  await page.click('[data-plan-toggle="rental"][data-plan-value="own"]');
  await page.waitForFunction(() => document.querySelector("[data-prep-summary]")?.textContent?.includes("0개 완료 · 4개 남음"));
  const ownPrep = await readPrep(page);
  metrics.ownPrep390 = ownPrep;
  ok("직접 준비: 변경 계획 0 · 준비물 2 · 질문 2", ownPrep.cats.map((c) => `${c.key}:${c.count}`).join(",") === "bring:2,change:0,ask:2", JSON.stringify(ownPrep.cats));
  ok("직접 준비: 준비물은 공식 자료 확인", ownPrep.items.filter((i) => i.cat === "bring").every((i) => i.basis === "공식 자료 확인"), JSON.stringify(ownPrep.items.filter((i) => i.cat === "bring")));
  ok("직접 준비: 질문은 미확인", ownPrep.items.filter((i) => i.cat === "ask").every((i) => i.basis === "미확인"), JSON.stringify(ownPrep.items.filter((i) => i.cat === "ask")));
  ok("직접 준비: 체크 전에는 완료 없음", ownPrep.items.every((i) => i.checked === "false" && i.state !== "내가 준비함" && i.state !== "직접 확인함"));
  ok("준비표 상태 안내 문구", ownPrep.edge === "체크 표시는 내가 한 일을 적어 두는 것이고, 시설 이용이 공식 확인되는 것은 아니에요.", ownPrep.edge);
  const ownTicket = await readTicket(page);
  ok("직접 준비: 승차권 라벨 복수 동행", ownTicket.label === "동행 승차권 · 휠체어 + 유모차", ownTicket.label);
  ok("직접 준비: 문의 문장에 ‘직접 가져갑니다’ · 대여 질문 없음", ownTicket.inquiry.includes("휠체어와 유모차는 직접 가져갑니다.") && !ownTicket.inquiry.includes("대여"), ownTicket.inquiry);
  ok("직접 준비: 상세 링크 복수 동행+조건 유지", ownTicket.detailHref.includes("with=wheelchair,stroller") && ownTicket.detailHref.includes("rental=own"), ownTicket.detailHref);

  // CTA: 준비표 만들기 → 저장 + 이동
  await page.click("[data-build-prep]");
  await page.waitForTimeout(900);
  const afterBuild = await page.evaluate(() => {
    const h = document.querySelector("#prep-heading");
    const r = h?.getBoundingClientRect();
    return { active: document.activeElement === h, top: r ? Math.round(r.top) : null, status: document.querySelector("[data-prep-status]")?.textContent?.trim() ?? "", stored: localStorage.getItem("gachi-gado-dwae:v1:prep-sheets") };
  });
  ok("준비표 만들기: 저장됨(localStorage)", !!afterBuild.stored && afterBuild.stored.includes("gyeonggi-childrens-museum"), String(afterBuild.stored).slice(0, 80));
  ok("준비표 만들기: 준비표 제목으로 포커스", afterBuild.active === true, String(afterBuild.active));
  ok("준비표 만들기: 상태 안내", afterBuild.status.includes("우리 가족 출발 준비표를 만들었어요"), afterBuild.status);
  const prepTop = await page.evaluate(() => Math.round(document.querySelector("#prep-sheet").getBoundingClientRect().top + window.scrollY) - 8);
  await page.evaluate((y) => window.scrollTo(0, y), prepTop);
  await page.waitForTimeout(150);
  await shot(page, "v17-prep-390x844");

  // 체크: 준비물 1개 → 내가 준비함 / 공식 자료 확인 유지
  const bringId = ownPrep.items.find((i) => i.cat === "bring").id;
  const askItems = ownPrep.items.filter((i) => i.cat === "ask");
  await page.click(`[data-prep-check="${bringId}"]`);
  await page.waitForFunction((id) => document.querySelector(`[data-prep-check="${id}"]`)?.getAttribute("aria-checked") === "true", bringId);
  const afterCheck = await readPrep(page);
  metrics.afterCheck390 = afterCheck;
  const checkedBring = afterCheck.items.find((i) => i.id === bringId);
  ok("체크: 준비물 → 내가 준비함 · 근거는 공식 자료 확인 유지", checkedBring.checked === "true" && checkedBring.state === "내가 준비함" && checkedBring.basis === "공식 자료 확인", JSON.stringify(checkedBring));
  ok("체크: 완료/남음 요약 갱신", afterCheck.summary === "1개 완료 · 3개 남음", afterCheck.summary);
  ok("체크: 같은 버튼으로 포커스 복귀", await page.evaluate((id) => document.activeElement === document.querySelector(`[data-prep-check="${id}"]`), bringId));
  await shot(page, "v17-prep-checked-390x844");

  // 체크: 질문 1개 → 직접 확인함 · 남은 질문 복사에서 제외
  await page.click(`[data-prep-check="${askItems[0].id}"]`);
  await page.waitForFunction((id) => document.querySelector(`[data-prep-check="${id}"]`)?.getAttribute("aria-checked") === "true", askItems[0].id);
  const afterAsk = await readPrep(page);
  const checkedAsk = afterAsk.items.find((i) => i.id === askItems[0].id);
  ok("체크: 질문 → 직접 확인함 · 근거는 미확인 유지", checkedAsk.checked === "true" && checkedAsk.state === "직접 확인함" && checkedAsk.basis === "미확인", JSON.stringify(checkedAsk));
  await page.click("[data-prep-copy]");
  await page.waitForTimeout(250);
  const copied = await page.evaluate(async () => {
    try { return await navigator.clipboard.readText(); } catch { return ""; }
  }).catch(() => "");
  const copyStatus = await page.evaluate(() => document.querySelector("[data-prep-status]")?.textContent?.trim() ?? "");
  metrics.copy = { copied, copyStatus };
  if (copied) {
    ok("남은 질문 복사: 직접 확인한 질문 제외", !copied.includes(askItems[0].title) && copied.includes(askItems[1].title), copied);
    ok("남은 질문 복사: 직접 가져간다는 문장 포함 · 대여 없음", copied.includes("직접 가져갑니다") && !copied.includes("대여"), copied);
  } else {
    ok("남은 질문 복사: 클립보드 읽기 불가 환경 — 상태 문구로 확인", copyStatus.includes("복사했어요"), copyStatus);
  }
  ok("남은 질문 복사: 상태 안내", copyStatus.includes("복사했어요"), copyStatus);

  // 방문 예정일(내일) + 전날 일정(.ics)
  const tomorrow = tomorrowKst();
  await page.fill("[data-prep-date]", tomorrow);
  await page.dispatchEvent("[data-prep-date]", "change");
  await page.waitForTimeout(150);
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 5000 }).catch(() => null),
    page.click("[data-prep-ics]"),
  ]);
  let icsText = "";
  if (download) {
    const p = await download.path();
    icsText = p ? await readFile(p, "utf8") : "";
    metrics.ics = { filename: download.suggestedFilename(), hasSummary: icsText.includes("SUMMARY:"), hasInquiry: icsText.includes("직접 가져갑니다") };
    ok("전날 일정(.ics): 파일 생성·문의 포함", icsText.includes("BEGIN:VCALENDAR") && icsText.includes("직접 가져갑니다") && icsText.includes(tomorrow.slice(0, 4)), metrics.ics.filename);
  } else {
    ok("전날 일정(.ics): 다운로드 이벤트 발생", false, "no download event");
  }
  const icsStatus = await page.evaluate(() => document.querySelector("[data-prep-status]")?.textContent?.trim() ?? "");
  ok("전날 일정(.ics): 상태 안내", icsStatus.includes("일정 파일을 만들었어요"), icsStatus);

  // 고정 바 겹침: 준비표 하단 버튼을 가운데로 스크롤했을 때 고정 바 위인지
  const overlapCheck = await page.evaluate(() => {
    const btn = document.querySelector("[data-prep-copy]");
    btn?.scrollIntoView({ block: "center" });
    const r = btn.getBoundingClientRect();
    const bar = document.querySelector("[data-quick-copy]");
    const b = bar ? bar.getBoundingClientRect() : null;
    return { btnBottom: Math.round(r.bottom), barTop: b ? Math.round(b.top) : null, barVisible: !!b && b.height > 0 && !bar.hidden };
  });
  metrics.overlap390 = overlapCheck;
  ok("고정 바 겹침 없음: 준비표 버튼이 고정 바 위", !overlapCheck.barVisible || overlapCheck.btnBottom <= overlapCheck.barTop, JSON.stringify(overlapCheck));

  const touch = await page.evaluate(() => {
    const small = [];
    for (const el of document.querySelectorAll(".prep-check, .prep__actions button, .prep__visit input, .revisit__actions button, .prep-cta__btn, .companion-btn, .conflict__btn")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.height < 44 || r.width < 44) small.push(`${el.className || el.tagName}:${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return small;
  });
  ok("터치 영역: 주요 버튼 44px 이상", touch.length === 0, touch.join(", "));

  // ── 4) 재방문: 새 페이지(같은 저장소) → 배너 → 이어서 준비하기 ──
  revisitReady = { ctx, tomorrow };
  const page2 = await ctx.newPage();
  attach(page2, "v17-revisit");
  await page2.goto(url("/"), { waitUntil: "networkidle" });
  await page2.waitForFunction(() => document.querySelector("[data-revisit]")?.hidden === false, null, { timeout: 4000 }).catch(() => {});
  const rev = await page2.evaluate(() => ({
    hidden: document.querySelector("[data-revisit]")?.hidden,
    title: document.querySelector("[data-revisit-title]")?.textContent?.trim(),
    meta: document.querySelector("[data-revisit-meta]")?.textContent?.trim(),
    items: [...(document.querySelectorAll("[data-revisit-items] li") ?? [])].map((x) => x.textContent.trim()),
    buttons: [...document.querySelectorAll(".revisit__actions button")].map((x) => x.textContent.trim()),
  }));
  metrics.revisit390 = rev;
  ok("재방문: 배너 표시(숨김 아님)", rev.hidden === false, String(rev.hidden));
  ok("재방문: ‘내일 여행 준비가 2개 남았습니다.’", rev.title === "내일 여행 준비가 2개 남았습니다.", rev.title);
  ok("재방문: 장소·동행 표시", rev.meta === "경기도어린이박물관 · 휠체어 + 유모차", rev.meta);
  ok("재방문: 미완료 항목 표시(2개)", rev.items.length === 2, JSON.stringify(rev.items));
  ok("재방문: 버튼 2개(이어서 준비하기 / 다른 여행지 찾기)", rev.buttons.join("|") === "이어서 준비하기|다른 여행지 찾기", rev.buttons.join("|"));
  await shot(page2, "v17-revisit-390x844");
  await page2.click("[data-revisit-resume]");
  await page2.waitForTimeout(300);
  const resumed = await readPrep(page2);
  ok("이어서 준비하기: 체크 복원(2개 완료 · 2개 남음)", resumed.summary === "2개 완료 · 2개 남음", resumed.summary);
  ok("이어서 준비하기: 장소 복원", resumed.place.includes("경기도어린이박물관"), resumed.place);
  await ctx.close();
}

// ── 5) 320×568 작은 모바일 ──
{
  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, timezoneId: "Asia/Seoul", locale: "ko-KR" });
  const page = await ctx.newPage();
  attach(page, "v17-320");
  await page.goto(url("/?with=wheelchair,stroller&place=gyeonggi-childrens-museum&rental=own"), { waitUntil: "networkidle" });
  const o1 = await overflow(page);
  ok("320: 첫 화면 가로 넘침 0px", o1.doc <= o1.win, `${o1.doc}/${o1.win}`);
  await shot(page, "v17-home-320x568");
  await page.evaluate(() => document.querySelector("#prep-sheet")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(100);
  const o2 = await overflow(page);
  const prep320 = await readPrep(page);
  ok("320: 준비표 가로 넘침 0px", o2.doc <= o2.win, `${o2.doc}/${o2.win}`);
  ok("320: 준비표 4개 항목 렌더", prep320.items.length === 4, String(prep320.items.length));
  await shot(page, "v17-prep-320x568");
  metrics.w320 = { o1, o2 };
  await ctx.close();
}

// ── 6) 글자 200% 확대 (390×844) ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, timezoneId: "Asia/Seoul", locale: "ko-KR" });
  const page = await ctx.newPage();
  attach(page, "v17-zoom200");
  await page.goto(url("/?with=wheelchair,stroller&place=gyeonggi-childrens-museum&rental=own"), { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await page.waitForTimeout(150);
  const o1 = await overflow(page);
  ok("글자 200%: 홈 가로 넘침 0px", o1.doc <= o1.win, `${o1.doc}/${o1.win}`);
  await page.evaluate(() => document.querySelector("#prep-sheet")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(100);
  const o2 = await overflow(page);
  const zoomPrep = await readPrep(page);
  ok("글자 200%: 준비표 가로 넘침 0px", o2.doc <= o2.win, `${o2.doc}/${o2.win}`);
  // 200%에서도 체크 조작 가능
  await page.click(`[data-prep-check="${zoomPrep.items[0].id}"]`);
  const zc = await readPrep(page);
  ok("글자 200%: 체크 조작 가능", zc.summary.startsWith("1개 완료"), zc.summary);
  await shot(page, "v17-prep-zoom200-390x844");
  metrics.zoom200 = { o1, o2 };
  await ctx.close();
}

// ── 7) 1440×900 데스크톱 + 긴 장소명 줄바꿈 ──
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, timezoneId: "Asia/Seoul", locale: "ko-KR" });
  const page = await ctx.newPage();
  attach(page, "v17-1440");
  await page.goto(url("/?with=wheelchair,stroller&place=gyeonggi-childrens-museum&rental=own"), { waitUntil: "networkidle" });
  const o1 = await overflow(page);
  ok("1440: 홈 가로 넘침 0px", o1.doc <= o1.win, `${o1.doc}/${o1.win}`);
  const prep1440 = await page.evaluate(() => {
    const cats = [...document.querySelectorAll(".prep-cat")].map((c) => { const r = c.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width) }; });
    const bar = document.querySelector("[data-quick-copy]");
    return { cats, quickDisplay: bar ? getComputedStyle(bar).display : null, doc: document.documentElement.scrollWidth, win: window.innerWidth };
  });
  metrics.w1440 = prep1440;
  ok("1440: 준비표 3영역 가로 배치", prep1440.cats.length === 3 && new Set(prep1440.cats.map((c) => c.top)).size === 1, JSON.stringify(prep1440.cats));
  ok("1440: 하단 고정 바 숨김(데스크톱)", prep1440.quickDisplay === "none", prep1440.quickDisplay);
  await shot(page, "v17-home-1440x900");
  await copyFile(path.join(DOCS, "v17-home-1440x900.png"), path.join(DOCS, "home-1440x900.png"));
  await page.evaluate(() => document.querySelector("#prep-sheet")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(100);
  await shot(page, "v17-prep-1440x900");
  // 긴 장소명: 가장 긴 이름을 고른다
  const longest = await page.evaluate(async () => {
    const raw = JSON.parse(document.getElementById("places-data")?.textContent || "{}");
    const names = Object.values(raw.places || {}).map((p) => p.name).sort((a, b) => b.length - a.length);
    return names[0];
  });
  await page.goto(url(`/?with=wheelchair&place=gyeonggi-childrens-museum`), { waitUntil: "networkidle" });
  await page.fill("[data-place-search]", longest.slice(0, 6));
  await page.waitForTimeout(150);
  const optSlug = await page.evaluate((nm) => {
    const raw = JSON.parse(document.getElementById("places-data")?.textContent || "{}");
    const p = Object.values(raw.places || {}).find((x) => x.name === nm);
    return p ? p.slug : null;
  }, longest);
  if (optSlug) {
    await page.evaluate(() => document.querySelector("[data-place-search]")?.blur());
    await page.goto(url(`/?with=wheelchair&place=${optSlug}`), { waitUntil: "networkidle" });
  }
  const longCheck = await page.evaluate(() => {
    const el = document.querySelector("[data-ticket] [data-field='name']");
    const r = el.getBoundingClientRect();
    return { name: el.textContent.trim(), height: Math.round(r.height), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, doc: document.documentElement.scrollWidth, win: window.innerWidth };
  });
  metrics.longName = longCheck;
  ok("긴 장소명: 줄바꿈되고 넘치지 않음", longCheck.doc <= longCheck.win && longCheck.scrollWidth <= longCheck.clientWidth + 1, JSON.stringify(longCheck));
  await ctx.close();
}

// ── 7b) 키보드 탐색·포커스 표시 (새 방문 첫 화면에서 Tab) ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: "Asia/Seoul", locale: "ko-KR" });
  const page = await ctx.newPage();
  attach(page, "v17-keyboard");
  await page.goto(url("/"), { waitUntil: "networkidle" });
  let reached = false;
  let order = [];
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      return { isCta: el === document.querySelector("[data-build-prep]"), tag: el?.tagName, label: (el?.getAttribute("data-companion-btn") || el?.id || el?.textContent || "").trim().slice(0, 20) };
    });
    order.push(info.label || info.tag);
    if (info.isCta) { reached = true; break; }
  }
  const focusStyle = await page.evaluate(() => {
    const el = document.querySelector("[data-build-prep]");
    const cs = getComputedStyle(el);
    return { reached: document.activeElement === el, outlineWidth: cs.outlineWidth, outlineStyle: cs.outlineStyle, h: Math.round(el.getBoundingClientRect().height) };
  });
  focusStyle.reached = focusStyle.reached && reached;
  focusStyle.order = order;
  metrics.focus = focusStyle;
  ok("키보드 포커스: Tab 으로 CTA 도달 · 포커스 링(3px)", focusStyle.reached && parseFloat(focusStyle.outlineWidth) >= 2 && focusStyle.outlineStyle !== "none", JSON.stringify(focusStyle));
  // Tab 으로 첫 준비표 체크박스까지 도달해 Space 로 체크
  for (let i = 0; i < 60; i++) {
    const onCheck = await page.evaluate(() => document.activeElement?.matches?.("[data-prep-check]"));
    if (onCheck) break;
    await page.keyboard.press("Tab");
  }
  const onCheck = await page.evaluate(() => document.activeElement?.getAttribute?.("data-prep-check"));
  ok("키보드: Tab 으로 준비표 체크박스 도달", !!onCheck, String(onCheck));
  if (onCheck) {
    const before = await page.evaluate((id) => document.querySelector(`[data-prep-check="${id}"]`)?.getAttribute("aria-checked"), onCheck);
    await page.keyboard.press("Space");
    const after = await page.evaluate((id) => document.querySelector(`[data-prep-check="${id}"]`)?.getAttribute("aria-checked"), onCheck);
    ok("키보드: Space 로 체크 토글", before === "false" && after === "true", `${before}->${after}`);
  }
  await ctx.close();
}


// ── 8) 단일 동행 URL 호환(?with=stroller) ──
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: "Asia/Seoul", locale: "ko-KR" });
  const page = await ctx.newPage();
  attach(page, "v17-single");
  await page.goto(url("/?with=stroller&place=gyeonggi-childrens-museum"), { waitUntil: "networkidle" });
  const t = await readTicket(page);
  ok("단일 동행 URL 호환: 유모차 승차권", t.label === "동행 승차권 · 유모차" && t.combo === "stroller", `${t.label}/${t.combo}`);
  await ctx.close();
}

await browser.close();
if (server) await new Promise((r) => server.close(r));

const passed = checks.filter((c) => c.pass).length;
const summary = { checkedAt: new Date().toISOString(), viewportBase: origin, passed, failed: checks.length - passed, total: checks.length, errors, metrics, shots };
await writeFile(path.join(ROOT, "docs", "v17-mobile-audit.json"), JSON.stringify(summary, null, 1), "utf8");
console.log(JSON.stringify({ passed, failed: checks.length - passed, total: checks.length, shots: shots.map((s) => s.name) }));
if (errors.length) { console.error(errors.slice(0, 30).join("\n")); process.exit(1); }
console.log("v17 playwright: OK");
