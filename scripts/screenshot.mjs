#!/usr/bin/env node
// 로컬 정적 서버로 dist/ 를 띄우고 Playwright로 v1.2 스크린샷·콘솔 오류·상호작용을 검사한다.
// v1.2 검증: ① 390×844 첫 화면 가독성(제한·칩·원문 토글·복사 버튼) 실측 ② 원하는 여행지 검색/선택
// ③ 조건 칩 + 원문 전문 토글(누락 0) ④ confirmed '더 보기' / missing 무생략 ⑤ #evidence-pet 직행
// ⑥ 복사 실패 대체 동선 ⑦ ICS UID 90개 고유 ⑧ 복합 전환 순서 ⑨ 홈 90조합 불일치 0.
// 사용: PLAYWRIGHT_MODULE=<playwright 모듈 경로> node scripts/screenshot.mjs
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { conditionChips } from "../src/lib/chips.ts";
import { buildIcs } from "../src/lib/ics.ts";

const require = createRequire(import.meta.url);
function loadPlaywright() {
  const candidates = [process.env.PLAYWRIGHT_MODULE, "playwright"].filter(Boolean);
  for (const c of candidates) {
    try { return require(c); } catch { /* try next */ }
  }
  throw new Error("playwright module not found — set PLAYWRIGHT_MODULE");
}
const { chromium } = loadPlaywright();

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const OUT = process.env.SHOT_OUT || path.resolve(ROOT, "..", "..", "downloads");
const PORT = 4399;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain", ".ics": "text/calendar" };

const server = createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file = path.join(DIST, urlPath);
    if (urlPath.endsWith("/")) file = path.join(file, "index.html");
    if (!existsSync(file) && existsSync(file + ".html")) file += ".html";
    if (!existsSync(file)) { res.writeHead(404); res.end("not found"); return; }
    const body = await readFile(file);
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch (e) {
    res.writeHead(500); res.end(String(e));
  }
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
const base = `http://127.0.0.1:${PORT}`;
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const errors = [];
const notes = [];

function attach(page, tag) {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag}: console.error: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${tag}: pageerror: ${e.message}`));
  page.on("requestfailed", (r) => errors.push(`${tag}: requestfailed: ${r.url()} ${r.failure()?.errorText}`));
}
const overflow = (page) => page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));

// v1.2.1 P1-14: 고정 바가 '보기'(문의가 아직 화면 밖) 모드면 먼저 문의로 스크롤한 뒤, '복사' 모드에서 한 번 더 눌러 복사한다.
async function pressQuickCopy(page) {
  const btn = page.locator("[data-quick-copy-btn]");
  const mode = await btn.getAttribute("data-mode");
  await btn.click();
  await page.waitForTimeout(450);
  if (mode === "view") {
    await btn.click();
    await page.waitForTimeout(200);
  }
  return mode;
}

const COMPANIONS = ["wheelchair", "stroller", "dog"];
const COMPANION_LABEL = { wheelchair: "휠체어", stroller: "유모차", dog: "반려견" };

// ── ICS UID 90조합 고유성 (Node에서 buildIcs 직접 실행 — v1.2 P1-6) ──
{
  const placesJson = JSON.parse(readFileSync(path.join(ROOT, "data", "release", "places.json"), "utf8"));
  const snapshotJson = JSON.parse(readFileSync(path.join(ROOT, "data", "release", "snapshot.json"), "utf8"));
  const uids = new Map();
  let combos = 0;
  for (const p of placesJson) {
    for (const c of COMPANIONS) {
      const a = p.assessments[c];
      const ics = buildIcs({
        placeName: p.name, companionLabel: COMPANION_LABEL[c], visitDate: "2027-01-05",
        inquiry: a.inquiry, url: `${base}${p.slug}?with=${c}`,
        weekStart: snapshotJson.weekStart, methodologyVersion: snapshotJson.methodologyVersion,
        now: new Date("2026-12-26T07:00:00Z"),
      });
      const uid = /^UID:(.+)$/m.exec(ics)?.[1] ?? "";
      if (!uid) errors.push(`ics: missing UID for ${p.slug}/${c}`);
      if (uids.has(uid)) errors.push(`ics UID collision: ${uid} (${p.slug}/${c} == ${uids.get(uid)})`);
      uids.set(uid, `${p.slug}/${c}`);
      combos++;
    }
  }
  notes.push(`ics UID unique: ${uids.size} / ${combos} (30곳 × 3동행, 같은 방문일 2027-01-05)`);
  if (combos !== 90 || uids.size !== 90) errors.push(`ics UID expected 90 unique, got ${uids.size}/${combos}`);
}

function readTicket(page) {
  return page.evaluate(() => {
    const t = document.querySelector("[data-ticket]");
    const visible = (el) => !!el && !el.hidden && getComputedStyle(el).display !== "none" && el.getClientRects().length > 0;
    const txt = (sel) => t.querySelector(sel)?.textContent?.trim() ?? "";
    const list = (sel) => [...t.querySelectorAll(sel)].map((li) => li.textContent.trim());
    const catPath = t.querySelector("[data-category-path]");
    const catLink = t.querySelector("[data-category-link]");
    const detail = t.querySelector("[data-link='place']");
    const hpLink = t.querySelector("[data-field='homepage-link']");
    const moreWrap = t.querySelector("[data-field='confirmed-more-wrap']");
    const condDetails = t.querySelector("[data-field='conditions-details']");
    const evLink = t.querySelector("[data-evidence-link]");
    return {
      place: t.getAttribute("data-place"),
      companion: t.getAttribute("data-companion"),
      name: txt("[data-field='name']"),
      location: txt("[data-field='location']"),
      badge: txt("[data-field='badgeLabel']"),
      scope: txt("[data-field='scope']"),
      headline: txt("[data-field='headline']"),
      restrictions: list("[data-field='restrictions'] li span"),
      chips: list("[data-field='condition-chips'] li"),
      conditions: list("[data-field='conditions'] li span"),
      conditionsSummary: txt("[data-field='conditions-summary']"),
      conditionsDetailsOpen: condDetails ? condDetails.open : null,
      confirmed: list("[data-field='confirmed'] li span"),
      confirmedMore: list("[data-field='confirmed-more'] li span"),
      confirmedMoreSummary: txt("[data-field='confirmed-more-summary']"),
      confirmedMoreHidden: moreWrap ? moreWrap.hidden : null,
      missing: list("[data-field='missing'] li span"),
      reference: list("[data-field='reference'] li span"),
      inquiry: txt("[data-field='inquiry']"),
      hpLinkVisible: visible(hpLink),
      hpWrapVisible: visible(t.querySelector("[data-field='homepage-wrap']")),
      hpNoneVisible: visible(t.querySelector("[data-field='homepage-none']")),
      hpHref: hpLink?.getAttribute("href") ?? null,
      hpNoneText: txt("[data-field='homepage-none']"),
      badgeNoteVisible: visible(t.querySelector("[data-field='badge-note']")),
      catText: catPath ? catPath.textContent.trim() : null,
      catHref: catPath?.getAttribute("href") ?? null,
      catHidden: catPath ? catPath.hidden : null,
      catExternalHref: catLink?.getAttribute("href") ?? null,
      detailHref: detail?.getAttribute("href") ?? null,
      evidenceHref: evLink?.getAttribute("href") ?? null,
      mapHref: t.querySelector("[data-link='map']")?.getAttribute("href") ?? null,
      search: location.search,
    };
  });
}

function expectedTicket(DATA, slug, c) {
  const p = DATA.places[slug];
  const a = p.a[c];
  const hasHp = p.homepageVerified && typeof p.homepage === "string" && /^https?:\/\//i.test(p.homepage) && p.homepage.trim().length > 0;
  const sep = p.categoryPath?.includes("?") ? "&" : "?";
  return {
    name: p.name,
    location: p.location,
    badge: a.badgeLabel,
    headline: a.headline,
    restrictions: a.restrictions,
    chips: conditionChips(a.conditions),
    conditions: a.conditions,
    conditionsSummary: `이용 조건 ${a.conditions.length}개 자세히 보기`,
    confirmed: a.confirmed.slice(0, 2),
    confirmedMore: a.confirmed.slice(2),
    confirmedMoreSummary: `확인된 내용 ${Math.max(0, a.confirmed.length - 2)}개 더 보기`,
    confirmedMoreHidden: a.confirmed.length <= 2,
    missing: a.missing,
    inquiry: a.inquiry,
    hasHp,
    homepage: hasHp ? p.homepage : null,
    badgeNoteVisible: c !== "dog",
    catText: p.categoryPath ? `${p.categoryName} 모아 보기` : "",
    catHref: p.categoryPath ? `${p.categoryPath}${sep}with=${c}` : null,
    detailHref: `${p.placePath}${p.placePath.includes("?") ? "&" : "?"}with=${c}`,
    evidenceHref: `${p.placePath}?with=${c}#${c === "dog" ? "evidence-pet" : "evidence"}`,
  };
}

function compareTicket(tag, got, exp, slug, c, fails) {
  const check = (cond, msg) => { if (!cond) fails.push(`${tag} ${slug}/${c}: ${msg}`); };
  check(got.place === slug, `place ${got.place}`);
  check(got.companion === c, `companion ${got.companion}`);
  check(got.name === exp.name, `name ${got.name}`);
  check(got.badge === exp.badge, `badge ${got.badge} != ${exp.badge}`);
  check(got.headline === exp.headline, `headline`);
  check(JSON.stringify(got.restrictions) === JSON.stringify(exp.restrictions), "restrictions");
  check(JSON.stringify(got.chips) === JSON.stringify(exp.chips), `chips ${JSON.stringify(got.chips)} != ${JSON.stringify(exp.chips)}`);
  check(JSON.stringify(got.conditions) === JSON.stringify(exp.conditions), "conditions");
  check(got.conditionsSummary === exp.conditionsSummary, `conditionsSummary ${got.conditionsSummary}`);
  check(JSON.stringify(got.confirmed) === JSON.stringify(exp.confirmed), `confirmed ${JSON.stringify(got.confirmed)}`);
  check(JSON.stringify(got.confirmedMore) === JSON.stringify(exp.confirmedMore), "confirmedMore");
  check(got.confirmedMoreSummary === exp.confirmedMoreSummary, `confirmedMoreSummary ${got.confirmedMoreSummary}`);
  check(got.confirmedMoreHidden === exp.confirmedMoreHidden, `confirmedMoreHidden ${got.confirmedMoreHidden}`);
  check(JSON.stringify(got.missing) === JSON.stringify(exp.missing), "missing");
  check(got.inquiry === exp.inquiry, "inquiry");
  if (exp.hasHp) {
    check(got.hpWrapVisible && got.hpLinkVisible && !got.hpNoneVisible, `homepage visible state (wrap ${got.hpWrapVisible}, link ${got.hpLinkVisible}, none ${got.hpNoneVisible})`);
    check(got.hpHref === exp.homepage, `homepage href ${got.hpHref} != ${exp.homepage}`);
  } else {
    check(!got.hpWrapVisible && !got.hpLinkVisible && got.hpNoneVisible, `homepage-none visible state (wrap ${got.hpWrapVisible}, link ${got.hpLinkVisible}, none ${got.hpNoneVisible})`);
    check(got.hpNoneText.includes("바로 열 수 있는 홈페이지 주소를 찾지 못했어요"), `homepage-none text ${got.hpNoneText}`);
  }
  check(got.badgeNoteVisible === exp.badgeNoteVisible, `badge note visible ${got.badgeNoteVisible}`);
  if (exp.catText) {
    check(got.catText === exp.catText, `category text ${got.catText} != ${exp.catText}`);
    check(got.catHref === exp.catHref, `category href ${got.catHref} != ${exp.catHref}`);
  }
  check(got.detailHref === exp.detailHref, `detail href ${got.detailHref} != ${exp.detailHref}`);
  check(got.evidenceHref === exp.evidenceHref, `evidence href ${got.evidenceHref} != ${exp.evidenceHref}`);
}

// 390×844 첫 화면 가독성 실측 (v1.2 가독성 개편)
function ticketGeometry(page) {
  return page.evaluate(() => {
    const t = document.querySelector("[data-ticket]");
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) }; };
    const vis = (el) => !!el && !el.hidden && getComputedStyle(el).display !== "none" && el.getClientRects().length > 0;
    const quick = t.querySelector("[data-quick-copy]");
    const quickBtn = t.querySelector("[data-quick-copy-btn]");
    const inlineBtn = t.querySelector("[data-copy-inline]");
    const quickShown = !!quick && getComputedStyle(quick).display !== "none";
    return {
      viewport: { w: innerWidth, h: innerHeight },
      ticketTop: box(t)?.top,
      restrictionItems: [...t.querySelectorAll("[data-field='restrictions'] li span")].map((el) => ({ text: el.textContent.trim(), ...box(el) })),
      chips: [...t.querySelectorAll("[data-field='condition-chips'] .chip")].map((el) => ({ text: el.textContent.trim(), ...box(el) })),
      chipsRow: box(t.querySelector("[data-field='condition-chips']")),
      condSummary: box(t.querySelector("[data-field='conditions-summary']")),
      condSummaryText: t.querySelector("[data-field='conditions-summary']")?.textContent?.trim() ?? "",
      inquiry: box(t.querySelector("[data-field='inquiry']")),
      quickCopy: box(quick),
      quickCopyVisible: vis(quickBtn),
      quickCopyBtn: box(quickBtn),
      quickCopyLabel: t.querySelector("[data-quick-copy-label]")?.textContent?.trim() ?? "",
      quickCopyMode: quickBtn?.getAttribute("data-mode") ?? null,
      quickCopyHidden: quick ? quick.hidden : null,
      inlineCopyVisible: vis(inlineBtn),
      firstScreenLimit: quickShown ? box(quick).top : innerHeight,
    };
  });
}

// ── 1. 모바일 390×844 : 홈 첫 화면 (기본 = 롯데리조트 속초 · 휠체어)
const ctxM = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" });
await ctxM.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
const pm = await ctxM.newPage(); attach(pm, "mobile-home");
await pm.goto(base + "/", { waitUntil: "networkidle" });
await pm.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_390x844.png") });
const ovM = await overflow(pm);
if (ovM.doc > ovM.win + 1) errors.push(`mobile home horizontal overflow ${ovM.doc} > ${ovM.win}`);
notes.push(`mobile home scrollWidth ${ovM.doc}/${ovM.win}`);
const DATA = await pm.evaluate(() => JSON.parse(document.getElementById("places-data").textContent));
const homeInit = await readTicket(pm);
notes.push(`home init: ${JSON.stringify({ name: homeInit.name, badge: homeInit.badge, hp: homeInit.hpLinkVisible, hpNone: homeInit.hpNoneVisible, badgeNote: homeInit.badgeNoteVisible, catText: homeInit.catText })}`);
if (homeInit.name !== "롯데리조트 속초") errors.push(`home default should be 롯데리조트 속초, got ${homeInit.name}`);
if (homeInit.badge !== "자료 확인") errors.push(`home default badge should be 자료 확인, got ${homeInit.badge}`);
if (!homeInit.missing.join(" ").includes("객실과 식당까지의 이동 경로")) errors.push("home missing should include 내부 이동 경로");
if (!(homeInit.hpLinkVisible && homeInit.hpHref === DATA.places["lotte-resort-sokcho"].homepage && !homeInit.hpNoneVisible)) errors.push("home default homepage link mismatch");
if (!homeInit.badgeNoteVisible) errors.push("home default badge note (시설 내부의 모든 이동 경로…) not visible");
if (homeInit.catText !== `${DATA.places["lotte-resort-sokcho"].categoryName} 모아 보기`) errors.push(`home default category text unexpected: ${homeInit.catText}`);
const homeVisible = await pm.evaluate(() => document.querySelector("main")?.innerText ?? "");
if (!homeVisible.includes("시설 내부의 모든 이동 경로까지 확인된 것은 아니에요.")) errors.push("home visible text missing badge note line");
if (!homeVisible.includes("AI가 추천한 국내 여행지 후보 132곳을 공공자료와 대조했어요. 출입구 안내를 확인한 곳은 26곳이에요.")) errors.push("home visible text missing v1.2 first summary sentence");
if (!homeVisible.includes("비 오는 날, 반려견과 서울식물원에 갈 수 있을까요? →")) errors.push("v1.2.1 home: first-screen case link missing");
const statusCounts = await pm.evaluate(() => ({
  copyLive: document.querySelectorAll('[data-copy-status][role="status"]').length,
  quickStatusRole: document.querySelector("[data-quick-copy] [data-copy-status]")?.getAttribute("role"),
}));
notes.push(`role=status copy regions: ${JSON.stringify(statusCounts)}`);
if (statusCounts.copyLive !== 1) errors.push(`v1.2.1: expected exactly 1 role=status copy region, got ${statusCounts.copyLive}`);
if (statusCounts.quickStatusRole) errors.push("v1.2.1: quick-copy status should be visual-only (no role=status)");
if (statusCounts.copyLive !== 1 || statusCounts.quickStatusRole) { /* already reported */ }
// v1.2 가독성 실측 (기본 홈)
const geoHome = await ticketGeometry(pm);
notes.push(`390x844 home readability: ${JSON.stringify({ ticketTop: geoHome.ticketTop, inquiry: geoHome.inquiry, quickCopyBtn: geoHome.quickCopyBtn, inlineCopyVisible: geoHome.inlineCopyVisible, quickCopyVisible: geoHome.quickCopyVisible, quickCopyMode: geoHome.quickCopyMode, quickCopyLabel: geoHome.quickCopyLabel })}`);
if (!geoHome.quickCopyVisible) errors.push("v1.2 mobile home: sticky quick-copy button not visible in first screen");
if (geoHome.quickCopyBtn.bottom > 844) errors.push(`v1.2 mobile home: quick-copy button bottom ${geoHome.quickCopyBtn.bottom} > 844`);
if (geoHome.inlineCopyVisible) errors.push("v1.2 mobile home: inline copy button should be hidden on mobile (sticky bar is the single copy CTA)");
if (geoHome.inquiry.bottom > geoHome.firstScreenLimit) errors.push(`v1.2 mobile home: inquiry text bottom ${geoHome.inquiry.bottom} not fully visible above sticky bar (${geoHome.firstScreenLimit})`);
if (geoHome.quickCopyMode !== "copy" || geoHome.quickCopyLabel !== "출발 전 한마디 복사") errors.push(`v1.2.1 mobile home: default inquiry is readable, so quick button should be '출발 전 한마디 복사' (got ${geoHome.quickCopyMode} / ${geoHome.quickCopyLabel})`);

// ── 2. 동행을 반려견으로 바꿔도 장소 유지 + 다른 장소 보기 옵션
await pm.locator('[data-companion-btn="dog"]').click();
const dogStay = await readTicket(pm);
const otherInfo = await pm.evaluate(() => ({
  hidden: document.querySelector("[data-other-option]")?.hidden,
  text: document.querySelector("[data-other-text]")?.textContent,
  btn: document.querySelector("[data-goto-other]")?.textContent,
}));
notes.push(`dog switch keeps place: ${JSON.stringify({ name: dogStay.name, other: otherInfo })}`);
if (dogStay.name !== "롯데리조트 속초") errors.push(`companion switch changed place: ${dogStay.name}`);
if (otherInfo.hidden !== false) errors.push("other option should be visible when companion data is missing");
if (!otherInfo.btn.includes("7곳")) errors.push(`other option button text unexpected: ${otherInfo.btn}`);
if (!otherInfo.text.includes("이번 자료에서는 이 장소의 반려견 동반 조건을 확인하지 못했어요.")) errors.push(`other option text unexpected: ${otherInfo.text}`);
if (dogStay.hpLinkVisible !== true || dogStay.hpNoneVisible !== false) errors.push("homepage state broke when switching to dog on same place");
if (dogStay.badgeNoteVisible !== false) errors.push("badge note should hide for dog companion");
if (!dogStay.evidenceHref?.endsWith("#evidence-pet")) errors.push(`home dog evidence link should end with #evidence-pet, got ${dogStay.evidenceHref}`);
await pm.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_dog_keep_place.png") });

// 다른 장소 보기 옵션 클릭 → 반려견 자료가 있는 서울식물원
await pm.locator("[data-goto-other]").click();
const dogOther = await readTicket(pm);
notes.push(`dog goto other: ${JSON.stringify({ name: dogOther.name, chips: dogOther.chips, hp: dogOther.hpLinkVisible, hpNone: dogOther.hpNoneVisible })}`);
if (dogOther.name !== "서울식물원") errors.push(`goto other should open 서울식물원, got ${dogOther.name}`);
if (!dogOther.restrictions.join(" ").includes("실내 및 온실주제원은 동반이 제한돼요.")) errors.push("서울식물원 dog restriction not shown in full");
if (dogOther.conditions.length !== 5) errors.push(`서울식물원 dog conditions should all be present (5), got ${dogOther.conditions.length}`);
if (JSON.stringify(dogOther.chips) !== JSON.stringify(["일부 구역 동반", "전 견종 대상", "목줄 필수", "맹견 입마개 필수", "배변봉투 지참·처리"])) errors.push(`서울식물원 dog chips unexpected: ${JSON.stringify(dogOther.chips)}`);
if (dogOther.conditionsSummary !== "이용 조건 5개 자세히 보기") errors.push(`서울식물원 conditions summary unexpected: ${dogOther.conditionsSummary}`);

// ── 3. 서울식물원 반려견: 제한·칩·원문 토글·첫 화면 복사 증빙 스크린샷
const pDog = await ctxM.newPage(); attach(pDog, "mobile-dog-botanic");
await pDog.goto(base + "/?with=dog&place=seoul-botanic-park", { waitUntil: "networkidle" });
await pDog.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_dog_botanic.png") });
const botanic = await pDog.evaluate(() => {
  const li = [...document.querySelectorAll("[data-ticket] [data-field=restrictions] li span")].find((x) => x.textContent.includes("실내 및 온실주제원"));
  const r = li?.getBoundingClientRect();
  const ticket = document.querySelector("[data-ticket]");
  return {
    text: li?.textContent,
    box: r ? { top: Math.round(r.top), bottom: Math.round(r.bottom) } : null,
    name: ticket.querySelector("[data-field=name]")?.textContent,
    badge: ticket.querySelector("[data-field=badgeLabel]")?.textContent,
    conditions: [...ticket.querySelectorAll("[data-field=conditions] li span")].map((x) => x.textContent),
    inquiry: ticket.querySelector("[data-field=inquiry]")?.textContent,
    hp: ticket.querySelector("[data-field='homepage-link']")?.getAttribute("href"),
    chips: [...ticket.querySelectorAll("[data-field='condition-chips'] .chip")].map((x) => x.textContent.trim()),
    summary: ticket.querySelector("[data-field='conditions-summary']")?.textContent?.trim(),
    noteTop: Math.round(ticket.querySelector(".official-link__note")?.getBoundingClientRect().top ?? -1),
    linkBottom: Math.round(ticket.querySelector("[data-field='homepage-link']")?.getBoundingClientRect().bottom ?? -1),
  };
});
notes.push(`dog botanic: ${JSON.stringify({ ...botanic, conditions: botanic.conditions.length })}`);
if (!botanic.text || botanic.text.includes("…")) errors.push("서울식물원 restriction truncated");
if (botanic.conditions.length !== 5) errors.push("서울식물원 dog conditions not complete in ticket");
if (JSON.stringify(botanic.conditions) !== JSON.stringify(DATA.places["seoul-botanic-park"].a.dog.conditions)) errors.push("서울식물원 dog condition text differs from release data");
if (botanic.inquiry !== "안녕하세요. 반려견과 방문하려고 합니다. 실내와 온실주제원은 반려견 동반이 제한된다고 안내되어 있는데, 현재 함께 이용할 수 있는 야외 구역과 주의사항을 알려주실 수 있을까요?") errors.push(`dog botanic inquiry unexpected: ${botanic.inquiry}`);
if (botanic.hp !== "http://botanicpark.seoul.go.kr/") errors.push(`dog botanic homepage href unexpected: ${botanic.hp}`);
if (botanic.badge !== "조건 확인") errors.push(`dog botanic badge should be 조건 확인, got ${botanic.badge}`);
if (JSON.stringify(botanic.chips) !== JSON.stringify(["일부 구역 동반", "전 견종 대상", "목줄 필수", "맹견 입마개 필수", "배변봉투 지참·처리"])) errors.push(`v1.2.1 dog botanic chips unexpected: ${JSON.stringify(botanic.chips)}`);
if (botanic.summary !== "이용 조건 5개 자세히 보기") errors.push(`v1.2.1 dog botanic summary unexpected: ${botanic.summary}`);
if (!(botanic.noteTop >= botanic.linkBottom - 2 && botanic.noteTop > 0)) errors.push(`v1.2.1: homepage note should sit on its own line below the link (note ${botanic.noteTop} / link bottom ${botanic.linkBottom})`);
const ovDog = await overflow(pDog);
if (ovDog.doc > ovDog.win + 1) errors.push("dog botanic horizontal overflow");
// 390×844 첫 화면 가독성 실측 (서울식물원 · 반려견 = 칩 요약 + 무생략 제한 + 첫 화면 복사)
const geoDog = await ticketGeometry(pDog);
notes.push(`390x844 dog botanic readability: ${JSON.stringify({ limit: geoDog.firstScreenLimit, restrictions: geoDog.restrictionItems, chips: geoDog.chips.map((c) => ({ text: c.text, bottom: c.bottom })), condSummary: geoDog.condSummary, condSummaryText: geoDog.condSummaryText, inquiry: geoDog.inquiry, quickCopyBtn: geoDog.quickCopyBtn, quickCopyMode: geoDog.quickCopyMode, quickCopyLabel: geoDog.quickCopyLabel })}`);
if (!geoDog.restrictionItems.length || geoDog.restrictionItems.some((r) => r.text.includes("…") || !r.text.includes("실내 및 온실주제원"))) errors.push("v1.2 dog botanic: restriction text missing/truncated");
if (geoDog.restrictionItems.some((r) => r.bottom > geoDog.firstScreenLimit)) errors.push(`v1.2 dog botanic: restriction not fully inside first screen (${geoDog.restrictionItems.map((r) => r.bottom)} vs ${geoDog.firstScreenLimit})`);
if (geoDog.chips.length !== 5) errors.push(`v1.2 dog botanic: expected 5 chips, got ${geoDog.chips.length}`);
if (geoDog.chips.some((c) => c.bottom > geoDog.firstScreenLimit)) errors.push(`v1.2 dog botanic: chips cut by sticky bar (${JSON.stringify(geoDog.chips.map((c) => c.bottom))} vs ${geoDog.firstScreenLimit})`);
if (geoDog.condSummary.bottom > geoDog.firstScreenLimit) errors.push(`v1.2 dog botanic: '자세히 보기' summary below first screen (${geoDog.condSummary.bottom} vs ${geoDog.firstScreenLimit})`);
if (!geoDog.quickCopyVisible || geoDog.quickCopyBtn.bottom > 844) errors.push("v1.2 dog botanic: quick copy button not visible in first screen");
// v1.2.1 P1-14: 서울식물원 반려견은 문의가 고정 바 아래에 있다 → 첫 상태는 '보기', 1탭에 문의로 스크롤 후 '복사'로 전환
if (geoDog.quickCopyMode !== "view" || geoDog.quickCopyLabel !== "출발 전 한마디 보기") errors.push(`v1.2.1 dog botanic: inquiry is below the fold, so quick button should start in 'view' mode (got ${geoDog.quickCopyMode} / ${geoDog.quickCopyLabel})`);
await pDog.evaluate(() => navigator.clipboard.writeText(""));
await pDog.locator("[data-quick-copy-btn]").click();
await pDog.waitForTimeout(600);
const afterView = await pDog.evaluate(async () => {
  const inquiry = document.querySelector("[data-ticket] [data-field='inquiry']");
  const r = inquiry?.getBoundingClientRect();
  const bar = document.querySelector("[data-quick-copy]")?.getBoundingClientRect();
  return {
    label: document.querySelector("[data-quick-copy-label]")?.textContent?.trim(),
    mode: document.querySelector("[data-quick-copy-btn]")?.getAttribute("data-mode"),
    inquiryTop: r ? Math.round(r.top) : null,
    inquiryBottom: r ? Math.round(r.bottom) : null,
    barTop: bar ? Math.round(bar.top) : null,
    clipboard: await navigator.clipboard.readText(),
    status: document.querySelector("[data-quick-copy] [data-copy-status]")?.textContent ?? "",
  };
});
notes.push(`v1.2.1 dog botanic view step: ${JSON.stringify(afterView)}`);
if (afterView.label !== "출발 전 한마디 복사" || afterView.mode !== "copy") errors.push(`v1.2.1 dog botanic: after 1 tap the button should switch to 복사 (got ${afterView.mode} / ${afterView.label})`);
if (afterView.clipboard !== "") errors.push("v1.2.1 dog botanic: first tap (보기) must not copy");
if (afterView.status !== "") errors.push("v1.2.1 dog botanic: status should stay empty after the view tap");
if (!(afterView.inquiryTop >= 0 && afterView.inquiryBottom <= afterView.barTop + 1)) errors.push(`v1.2.1 dog botanic: '보기' tap did not scroll the inquiry above the bar (inquiry ${afterView.inquiryTop}~${afterView.inquiryBottom}, bar ${afterView.barTop})`);
// 문의 원문 토글 열기 → 원문 5개가 그대로 보인다
await pDog.locator("[data-field='conditions-summary']").click();
await pDog.waitForTimeout(100);
const opened = await pDog.evaluate(() => ({
  open: document.querySelector("[data-field='conditions-details']")?.open,
  items: [...document.querySelectorAll("[data-field='conditions'] li span")].map((x) => x.textContent),
}));
if (opened.open !== true) errors.push("v1.2 dog botanic: conditions details did not open");
if (JSON.stringify(opened.items) !== JSON.stringify(DATA.places["seoul-botanic-park"].a.dog.conditions)) errors.push("v1.2 dog botanic: opened details text != release conditions");
notes.push(`dog botanic details opened: ${opened.items.length} 원문 items`);
// 두 번째 탭 → 복사 (클립보드 = 문의 문장, 보이는 상태 안내는 role=status 1곳 + 고정 바 표시)
await pDog.locator("[data-quick-copy-btn]").click();
await pDog.waitForTimeout(200);
const quickClip = await pDog.evaluate(() => navigator.clipboard.readText());
const quickStatus = await pDog.locator("[data-quick-copy] [data-copy-status]").textContent();
if (quickClip !== DATA.places["seoul-botanic-park"].a.dog.inquiry) errors.push("v1.2.1 dog botanic: quick copy clipboard mismatch after view step");
if (!quickStatus || !quickStatus.includes("복사")) errors.push("v1.2.1 dog botanic: quick copy status not shown");
// 장소·동행을 바꾸면 이전 복사 안내가 초기화된다
await pDog.locator('[data-companion-btn="wheelchair"]').click();
await pDog.waitForTimeout(100);
const statusAfterSwitch = await pDog.evaluate(() => [...document.querySelectorAll("[data-copy-status]")].map((el) => el.textContent));
if (statusAfterSwitch.some((t) => t && t.includes("복사"))) errors.push(`v1.2.1: copy status should reset when place/companion changes (got ${JSON.stringify(statusAfterSwitch)})`);

// ── 3b. 대천해수욕장 반려견: 펫비치 3칩(지정 구역·안내소 등록·견주 구명조끼) 증빙 스크린샷 (v1.2.1 P1-10)
const pDae = await ctxM.newPage(); attach(pDae, "mobile-dog-daecheon");
await pDae.goto(base + "/?with=dog&place=daecheon-beach", { waitUntil: "networkidle" });
await pDae.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_dog_daecheon_firstscreen.png") });
const dae = await readTicket(pDae);
const daeExpectedChips = ["일부 구역 동반", "목줄 필수", "해변 산책 상시 가능", "지정 펫비치에서만 입수", "안내소 등록 필수", "견주 구명조끼 필수", "배변봉투 지참·처리"];
notes.push(`dog daecheon: ${JSON.stringify({ name: dae.name, chips: dae.chips, summary: dae.conditionsSummary, restrictions: dae.restrictions })}`);
if (dae.name !== "대천해수욕장") errors.push(`dog daecheon name unexpected: ${dae.name}`);
if (JSON.stringify(dae.chips) !== JSON.stringify(daeExpectedChips)) errors.push(`v1.2.1 dog daecheon chips unexpected: ${JSON.stringify(dae.chips)}`);
if (dae.conditionsSummary !== "이용 조건 5개 자세히 보기") errors.push(`v1.2.1 dog daecheon summary unexpected: ${dae.conditionsSummary}`);
if (!dae.restrictions.join(" ").includes("일반 해변 구역에서는 반려견이 물에 들어갈 수 없어요.")) errors.push("dog daecheon: general beach restriction missing");
const geoDae = await ticketGeometry(pDae);
notes.push(`390x844 dog daecheon readability: ${JSON.stringify({ limit: geoDae.firstScreenLimit, chips: geoDae.chips.map((c) => ({ text: c.text, bottom: c.bottom })), condSummary: geoDae.condSummary, quickCopyMode: geoDae.quickCopyMode })}`);
// 대천은 조건이 7칩이라 첫 화면을 넘을 수 있다 — 넘친 경우 고정 바는 '보기' 모드로 문의를 먼저 보여 줘야 한다 (v1.2.1 P1-14)
const daeChipsAbove = geoDae.chips.filter((c) => c.bottom <= geoDae.firstScreenLimit).length;
if (daeChipsAbove < 2) errors.push(`v1.2.1 dog daecheon: expected at least 2 chips visible in first screen, got ${daeChipsAbove}`);
if (daeChipsAbove < geoDae.chips.length && geoDae.quickCopyMode !== "view") errors.push(`v1.2.1 dog daecheon: when chips run past the fold, quick button should start in 'view' mode (got ${geoDae.quickCopyMode})`);
const ovDae = await overflow(pDae);
if (ovDae.doc > ovDae.win + 1) errors.push("dog daecheon horizontal overflow");
// 증빙 스크린샷: 칩 영역으로 스크롤해 펫비치 3칩(지정 펫비치에서만 입수·안내소 등록 필수·견주 구명조끼 필수)이 모두 보이게 찍는다
await pDae.evaluate(() => document.querySelector("[data-field='condition-chips']")?.scrollIntoView({ block: "center" }));
await pDae.waitForTimeout(150);
await pDae.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_dog_daecheon.png") });
const daeChipsVisible = await pDae.evaluate(() => {
  const bar = document.querySelector("[data-quick-copy]")?.getBoundingClientRect().top ?? innerHeight;
  return [...document.querySelectorAll("[data-field='condition-chips'] .chip")].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= bar;
  }).map((el) => el.textContent.trim());
});
notes.push(`dog daecheon chips visible after scroll: ${JSON.stringify(daeChipsVisible)}`);
for (const chip of ["지정 펫비치에서만 입수", "안내소 등록 필수", "견주 구명조끼 필수"]) {
  if (!daeChipsVisible.includes(chip)) errors.push(`v1.2.1 dog daecheon: chip not visible after scroll: ${chip}`);
}
await pDae.close();

// ── 4. 유모차: 서울식물원 (출입구 참고 정보 분리 표기 + 추가 확인 필요)
const pSt = await ctxM.newPage(); attach(pSt, "mobile-stroller");
await pSt.goto(base + "/?with=stroller&place=seoul-botanic-park", { waitUntil: "networkidle" });
await pSt.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_stroller.png") });
const strollerView = await readTicket(pSt);
notes.push(`stroller botanic: ${JSON.stringify({ badge: strollerView.badge, hp: strollerView.hpHref, cat: strollerView.catText, catHref: strollerView.catHref })}`);
if (strollerView.badge !== "추가 확인 필요") errors.push(`stroller badge should be 추가 확인 필요, got ${strollerView.badge}`);
if (!strollerView.reference.join(" ").includes("휠체어")) errors.push("stroller reference info missing");
if (!strollerView.catHref?.includes("with=stroller")) errors.push(`category link should keep ?with=, got ${strollerView.catHref}`);
if (strollerView.catText !== `${DATA.places["seoul-botanic-park"].categoryName} 모아 보기`) errors.push(`stroller category text unexpected: ${strollerView.catText}`);
if (!strollerView.detailHref?.includes("with=stroller")) errors.push(`detail link should keep ?with=, got ${strollerView.detailHref}`);
if (strollerView.conditions.length !== 0) errors.push("stroller botanic should have no conditions");
const ovSt = await overflow(pSt);
if (ovSt.doc > ovSt.win + 1) errors.push("stroller view horizontal overflow");

// ── 5. 홈 상호작용: 원하는 여행지 검색·선택(v1.2.1) · 취소 복원 · 키보드/IME · 복사 · ICS 다운로드(동행별 UID)
const pInt = await ctxM.newPage(); attach(pInt, "mobile-interaction");
await pInt.goto(base + "/?with=stroller&place=seoul-botanic-park", { waitUntil: "networkidle" });
// 검색 결과: '서울' → 결과 목록 열림
const searchState = await pInt.locator("[data-place-search]").inputValue();
if (searchState !== "서울식물원") errors.push(`place search should show current place name, got ${searchState}`);
await pInt.locator("[data-place-search]").click();
await pInt.locator("[data-place-search]").fill("서울");
await pInt.waitForTimeout(120);
const resultsInfo = await pInt.evaluate(() => ({
  hidden: document.querySelector("[data-place-results]")?.hidden,
  items: [...document.querySelectorAll("[data-place-option]")].map((li) => li.dataset.placeOption),
  expanded: document.querySelector("[data-place-search]")?.getAttribute("aria-expanded"),
  head: document.querySelector("[data-place-results] .place-results__note")?.textContent ?? "",
  live: document.querySelector("[data-place-live]")?.textContent ?? "",
  barHidden: document.querySelector("[data-quick-copy]")?.hidden,
}));
notes.push(`place search '서울': ${JSON.stringify(resultsInfo)}`);
if (resultsInfo.hidden !== false || resultsInfo.expanded !== "true") errors.push("v1.2 place search: results list should open on input");
// v1.2.1 P1-12: 서울 9곳 전부 렌더 (하이커 그라운드 포함) · 상한/더 보기 없음
const seoulSlugs = ["gyeongbokgung", "mmca-seoul", "naksan-park", "lotte-hotel-world", "banpo-hangang-park", "seoul-botanic-park", "coex", "coex-aquarium", "hiker-ground"];
if (resultsInfo.items.length !== 9) errors.push(`v1.2.1 place search: '서울' should render all 9 results, got ${resultsInfo.items.length}`);
for (const s of seoulSlugs) if (!resultsInfo.items.includes(s)) errors.push(`v1.2.1 place search: '서울' result missing ${s}`);
if (!resultsInfo.head.includes("검색 결과 9곳")) errors.push(`v1.2.1 place search: head should say 검색 결과 9곳, got ${resultsInfo.head}`);
if (!resultsInfo.live.includes("검색 결과 9곳")) errors.push(`v1.2.1 place search: live region should announce result count, got ${resultsInfo.live}`);
if (resultsInfo.barHidden !== true) errors.push("v1.2.1 place search: quick-copy bar should hide while the result list is open");
// 공개 30곳 전체 렌더 (빈 입력 → 전체 목록)
await pInt.locator("[data-place-search]").fill("");
await pInt.waitForTimeout(100);
const allCount = await pInt.locator("[data-place-option]").count();
notes.push(`place search all (empty query): ${allCount} options`);
if (allCount !== 30) errors.push(`v1.2.1 place search: empty query should render all 30 places, got ${allCount}`);
// 키보드: ArrowDown → Enter 로 선택
await pInt.locator("[data-place-search]").fill("서울");
await pInt.waitForTimeout(100);
await pInt.keyboard.press("ArrowDown");
await pInt.keyboard.press("Enter");
await pInt.waitForTimeout(250);
const afterKeyPick = await readTicket(pInt);
const liveText = await pInt.locator("[data-place-live]").textContent();
notes.push(`place search keyboard pick: ${JSON.stringify({ place: afterKeyPick.place, name: afterKeyPick.name, companion: afterKeyPick.companion, live: liveText })}`);
if (afterKeyPick.companion !== "stroller") errors.push("v1.2 place search: companion changed after search pick");
if (!DATA.places[afterKeyPick.place] || afterKeyPick.place === "seoul-botanic-park") errors.push("v1.2 place search: Enter did not select the active result");
if (!liveText || !liveText.includes("선택됨")) errors.push("v1.2 place search: live region did not announce selection");
if (!pInt.url().includes(`place=${afterKeyPick.place}`) || !pInt.url().includes("with=stroller")) errors.push(`v1.2 place search: URL not synced (${pInt.url()})`);
const focusAfterPick = await pInt.evaluate(() => ({ active: document.activeElement?.getAttribute("data-field"), tag: document.activeElement?.tagName }));
notes.push(`focus after place pick: ${JSON.stringify(focusAfterPick)}`);
if (focusAfterPick.active !== "name") errors.push(`v1.2.1 place search: focus should move to selected place heading, got ${JSON.stringify(focusAfterPick)}`);
// v1.2.1 P1-16: 첫 ↑ 는 마지막 항목(하이커 그라운드)으로 들어간다
await pInt.locator("[data-place-search]").click();
await pInt.locator("[data-place-search]").fill("서울");
await pInt.waitForTimeout(100);
await pInt.keyboard.press("ArrowUp");
const firstUp = await pInt.evaluate(() => ({
  active: document.querySelector(".place-results__item.is-active")?.getAttribute("data-place-option") ?? null,
  desc: document.querySelector("[data-place-search]")?.getAttribute("aria-activedescendant"),
}));
notes.push(`first ArrowUp active: ${JSON.stringify(firstUp)}`);
if (firstUp.active !== "hiker-ground") errors.push(`v1.2.1 place search: first ArrowUp should activate last result (hiker-ground), got ${firstUp.active}`);
if (firstUp.desc !== "place-opt-8") errors.push(`v1.2.1 place search: aria-activedescendant should be place-opt-8, got ${firstUp.desc}`);
await pInt.keyboard.press("Enter");
await pInt.waitForTimeout(250);
const afterUpPick = await readTicket(pInt);
if (afterUpPick.place !== "hiker-ground") errors.push(`v1.2.1 place search: Enter after first ArrowUp should select hiker-ground, got ${afterUpPick.place}`);
// v1.2.1 P1-16: 한글 IME 조합 중 Enter(isComposing)는 선택하지 않는다
await pInt.locator("[data-place-search]").click();
await pInt.locator("[data-place-search]").fill("서울");
await pInt.waitForTimeout(100);
await pInt.evaluate(() => {
  const el = document.querySelector("[data-place-search]");
  el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true }));
});
await pInt.waitForTimeout(120);
const afterComposing = await readTicket(pInt);
const listOpenAfterComposing = await pInt.evaluate(() => !document.querySelector("[data-place-results]")?.hidden);
if (afterComposing.place !== "hiker-ground") errors.push(`v1.2.1 place search: IME composing Enter must not select (got ${afterComposing.place})`);
if (listOpenAfterComposing !== true) errors.push("v1.2.1 place search: IME composing Enter should leave the list open");
// v1.2.1 P1-13: Escape 로 취소하면 입력값이 현재 선택 장소명으로 복원된다
await pInt.keyboard.press("Escape");
await pInt.waitForTimeout(120);
const afterEsc = await pInt.evaluate(() => ({
  value: document.querySelector("[data-place-search]")?.value,
  hidden: document.querySelector("[data-place-results]")?.hidden,
  expanded: document.querySelector("[data-place-search]")?.getAttribute("aria-expanded"),
  live: document.querySelector("[data-place-live]")?.textContent ?? "",
  barHidden: document.querySelector("[data-quick-copy]")?.hidden,
}));
notes.push(`after Escape cancel: ${JSON.stringify(afterEsc)}`);
if (afterEsc.value !== "하이커 그라운드") errors.push(`v1.2.1 place search: Escape should restore current place name, got ${afterEsc.value}`);
if (afterEsc.hidden !== true || afterEsc.expanded !== "false") errors.push("v1.2.1 place search: Escape should close the list");
if (!afterEsc.live.includes("선택 유지")) errors.push(`v1.2.1 place search: Escape should announce 선택 유지, got ${afterEsc.live}`);
if (afterEsc.barHidden !== false) errors.push("v1.2.1 place search: quick-copy bar should come back after cancel");
// 바깥 클릭 취소도 입력값을 복원한다
await pInt.locator("[data-place-search]").click();
await pInt.locator("[data-place-search]").fill("부산");
await pInt.waitForTimeout(100);
await pInt.locator("h1").click();
await pInt.waitForTimeout(120);
const afterOutside = await pInt.evaluate(() => ({
  value: document.querySelector("[data-place-search]")?.value,
  hidden: document.querySelector("[data-place-results]")?.hidden,
}));
notes.push(`after outside-click cancel: ${JSON.stringify(afterOutside)}`);
if (afterOutside.value !== "하이커 그라운드" || afterOutside.hidden !== true) errors.push(`v1.2.1 place search: outside click should restore current place name (got ${JSON.stringify(afterOutside)})`);
// Tab 으로 빠져나가도 복원된다
await pInt.locator("[data-place-search]").click();
await pInt.locator("[data-place-search]").fill("제주");
await pInt.waitForTimeout(100);
await pInt.keyboard.press("Tab");
await pInt.waitForTimeout(80);
const afterTab = await pInt.evaluate(() => ({ value: document.querySelector("[data-place-search]")?.value, hidden: document.querySelector("[data-place-results]")?.hidden }));
if (afterTab.value !== "하이커 그라운드" || afterTab.hidden !== true) errors.push(`v1.2.1 place search: Tab should restore current place name (got ${JSON.stringify(afterTab)})`);
// 취소 직후 복사하면 검색어가 아니라 현재 선택 장소의 문의가 복사된다
await pInt.evaluate(() => navigator.clipboard.writeText(""));
await pInt.evaluate(() => window.scrollTo(0, 0));
await pInt.waitForTimeout(200);
await pressQuickCopy(pInt);
const clipAfterCancel = await pInt.evaluate(() => navigator.clipboard.readText());
if (clipAfterCancel !== DATA.places["hiker-ground"].a.stroller.inquiry) errors.push(`v1.2.1 place search: copy after cancel should copy current place inquiry (got ${clipAfterCancel.slice(0, 40)})`);
// 마우스/터치 클릭 선택: '서울' 결과 9곳 스크린샷 → '대천' → 대천해수욕장
await pInt.locator("[data-place-search]").click();
await pInt.locator("[data-place-search]").fill("서울");
await pInt.waitForTimeout(150);
await pInt.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_search_seoul9.png") });
await pInt.locator("[data-place-search]").fill("대천");
await pInt.waitForTimeout(120);
await pInt.locator('[data-place-option="daecheon-beach"]').click();
await pInt.waitForTimeout(250);
const afterClickPick = await readTicket(pInt);
notes.push(`place search click pick: ${JSON.stringify({ place: afterClickPick.place, name: afterClickPick.name, companion: afterClickPick.companion })}`);
if (afterClickPick.place !== "daecheon-beach") errors.push(`v1.2 place search: click did not select 대천해수욕장 (got ${afterClickPick.place})`);
if (afterClickPick.companion !== "stroller") errors.push("v1.2 place search: companion changed after click pick");
// 검색 없음 안내
await pInt.locator("[data-place-search]").click();
await pInt.locator("[data-place-search]").fill("존재하지않는곳");
await pInt.waitForTimeout(120);
const noResult = await pInt.locator("[data-place-results]").textContent();
if (!noResult.includes("검색 결과가 없어요")) errors.push(`v1.2 place search: empty-state message missing: ${noResult}`);
await pInt.keyboard.press("Escape");
await pInt.waitForTimeout(120);
// 복사 (모바일 고정 바 — 보기 모드면 한 번 더)
await pInt.evaluate(() => navigator.clipboard.writeText(""));
await pressQuickCopy(pInt);
const status = await pInt.locator("[data-quick-copy] [data-copy-status]").textContent();
if (!status || !status.includes("복사")) errors.push("copy status not shown");
const clip = await pInt.evaluate(() => navigator.clipboard.readText());
if (!clip || clip.length < 20 || clip.includes("…")) errors.push("clipboard inquiry empty or truncated");
if (clip !== DATA.places["daecheon-beach"].a.stroller.inquiry) errors.push("clipboard inquiry != release inquiry");
// ICS 다운로드: 같은 장소·같은 날짜, 유모차 → 파일 저장
await pInt.locator("[data-visit-plan] summary").click();
await pInt.locator("[data-visit-date]").fill("2027-01-05");
const dlPromise = pInt.waitForEvent("download", { timeout: 5000 }).catch(() => null);
await pInt.locator("[data-ics]").click();
const dl = await dlPromise;
let uidStroller = "";
if (!dl) errors.push("ics download did not start");
else {
  const icsPath = await dl.path();
  const icsText = await readFile(icsPath, "utf8");
  uidStroller = /^UID:(.+)$/m.exec(icsText)?.[1] ?? "";
  notes.push(`ics: ${dl.suggestedFilename()} · UID ${uidStroller} · ${icsText.split("\r\n").filter((l) => l.startsWith("DESCRIPTION") || l.startsWith("URL")).join(" | ").slice(0, 300)}`);
  if (!icsText.includes("2026-12-20 측정 주 · v7.2")) errors.push("ics missing snapshot week/methodology");
  if (!icsText.includes("?with=stroller")) errors.push("ics url missing ?with=stroller");
}
// 같은 장소·같은 날짜, 동행을 바꿔(반려견) 다시 받으면 UID 가 달라야 한다 (v1.2 P1-6)
await pInt.locator('[data-companion-btn="dog"]').click();
await pInt.locator("[data-visit-date]").fill("2027-01-05");
const dl2Promise = pInt.waitForEvent("download", { timeout: 5000 }).catch(() => null);
await pInt.locator("[data-ics]").click();
const dl2 = await dl2Promise;
if (!dl2) errors.push("ics (dog) download did not start");
else {
  const ics2 = await readFile(await dl2.path(), "utf8");
  const uidDog = /^UID:(.+)$/m.exec(ics2)?.[1] ?? "";
  notes.push(`ics dog same place/date: UID ${uidDog}`);
  if (!uidStroller || !uidDog || uidStroller === uidDog) errors.push(`ics UID collision between companions on same place/date: ${uidStroller} vs ${uidDog}`);
  if (!ics2.includes("?with=dog")) errors.push("ics dog url missing ?with=dog");
}

// ── 6. 장소 상세 페이지 (경복궁) — ?with=dog 로 열면 반려견 탭이 열린다 + 키보드 탭 이동 + #evidence-pet 직행
const pp = await ctxM.newPage(); attach(pp, "mobile-place");
await pp.goto(base + "/places/gyeongbokgung/?with=dog", { waitUntil: "networkidle" });
if (!(await pp.locator("#panel-dog").isVisible())) errors.push("place ?with=dog did not open dog panel");
await pp.locator("#tab-dog").focus();
await pp.keyboard.press("ArrowLeft");
const tabAfterArrow = await pp.evaluate(() => document.activeElement?.getAttribute("data-tab"));
if (tabAfterArrow !== "stroller") errors.push(`arrow key tab navigation failed: ${tabAfterArrow}`);
await pp.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_place_gyeongbokgung.png") });
const ovP = await overflow(pp);
if (ovP.doc > ovP.win + 1) errors.push("place mobile horizontal overflow");
const placeHtml = await (await pp.request.get(base + "/places/gyeongbokgung/")).text();
for (const c of COMPANIONS) if (!placeHtml.includes(`panel-${c}`)) errors.push(`place html missing panel-${c}`);
for (const field of ["homepage-wrap", "homepage-none"]) {
  const n = (placeHtml.match(new RegExp(`data-field="${field}"`, "g")) || []).length;
  if (n !== 3) errors.push(`place html: data-field="${field}" should appear once per companion ticket (3), got ${n}`);
}
await pp.locator("#tab-stroller").click();
const withLinks = await pp.evaluate(() => [...document.querySelectorAll("a[data-with-link]")].slice(0, 4).map((a) => a.getAttribute("href")));
notes.push(`place with links after stroller tab: ${JSON.stringify(withLinks)}`);
if (!withLinks.every((h) => h && h.includes("with=stroller"))) errors.push("place internal links did not follow companion tab");
// 장소 상세 근거 표에는 #evidence-pet 앵커 행이 있다 (v1.2 P1-5)
const evDog = await pp.evaluate(() => ({ hasAnchor: !!document.getElementById("evidence-pet"), rowText: document.getElementById("evidence-pet")?.textContent?.replace(/\s+/g, " ").trim().slice(0, 40) }));
notes.push(`place #evidence-pet anchor: ${JSON.stringify(evDog)}`);
if (!evDog.hasAnchor) errors.push("place page missing #evidence-pet anchor");
if (!evDog.rowText?.includes("반려견 동반 가능 여부")) errors.push(`#evidence-pet row unexpected: ${evDog.rowText}`);
await pp.goto(base + "/places/seoul-botanic-park/?with=dog#evidence-pet", { waitUntil: "networkidle" });
await pp.waitForTimeout(150);
const anchorView = await pp.evaluate(() => {
  const el = document.getElementById("evidence-pet");
  const r = el?.getBoundingClientRect();
  return { exists: !!el, inView: !!r && r.top >= -2 && r.top < innerHeight, text: el?.textContent?.replace(/\s+/g, " ").trim().slice(0, 60), dogPanel: !document.getElementById("panel-dog")?.hidden };
});
notes.push(`#evidence-pet direct open: ${JSON.stringify(anchorView)}`);
if (!anchorView.exists || !anchorView.dogPanel) errors.push("#evidence-pet: place page did not open dog panel/anchor");
if (!anchorView.inView) errors.push("#evidence-pet: anchor row not in view after navigation");
if (!anchorView.text?.includes("반려견 동반 가능 여부")) errors.push(`#evidence-pet: anchor row unexpected: ${anchorView.text}`);

// ── 7. 질문 페이지 (애견 동반 숙소: 10 / 1 / 9 / 0 · 국립공원: 공통 문구) + ?with= 유지 (v1.2 P1-4)
const qp = await ctxM.newPage(); attach(qp, "mobile-question");
await qp.goto(base + "/questions/accommodations-best-pet-friendly/", { waitUntil: "networkidle" });
await qp.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_question_pet_friendly.png"), fullPage: true });
const qText = await qp.locator("main").innerText();
if (!(qText.includes("10") && qText.includes("9") && qText.includes("제외 대상"))) errors.push("pet-friendly question page missing corrected denominators");
if (qText.includes("0/15") || qText.includes("15곳")) errors.push("pet-friendly question page still mentions 15곳");
const ovQ = await overflow(qp);
if (ovQ.doc > ovQ.win + 1) errors.push("question page horizontal overflow");
// 질문 페이지에 ?with=dog 로 들어오면 장소 링크(없으면 질문/카테고리 링크)에 with=dog 가 붙는다
await qp.goto(base + "/questions/travel-attractions-best-general-2/?with=dog", { waitUntil: "networkidle" });
const qWith = await qp.evaluate(() => ({
  place: [...document.querySelectorAll("a[data-place-link]")].map((a) => a.getAttribute("href")),
  other: [...document.querySelectorAll("a[data-with-link]")].map((a) => a.getAttribute("href")),
}));
notes.push(`question ?with=dog links: ${JSON.stringify({ place: qWith.place.length, placeSample: qWith.place.slice(0, 3), other: qWith.other.length })}`);
if (!qWith.place.length) errors.push("question page: no data-place-link found");
if (!qWith.place.every((h) => h && h.includes("with=dog"))) errors.push(`question page: place link missing with=dog: ${qWith.place.slice(0, 3)}`);
if (!qWith.other.every((h) => h && h.includes("with=dog"))) errors.push("question page: category/question link missing with=dog");

const pNp = await ctxM.newPage(); attach(pNp, "mobile-question-national-park");
await pNp.goto(base + "/questions/national-parks-have-stunning-scenery-ko/", { waitUntil: "networkidle" });
const npText = await pNp.locator("main").innerText();
notes.push(`national park question: ${npText.slice(0, 260).replace(/\n/g, " / ")}`);
if (!npText.includes("이번 질문에서는 개별 시설로 대조할 후보가 없었어요")) errors.push("national park question: missing zero-comparison-target message");
if (npText.includes("이번에는 같은 시설의 조건을 확인하지 못했습니다")) errors.push("national park question: shown as compared-but-unverified");
if (!npText.includes("이번 분류 결과만으로 실제 이용 가능 여부를 판단할 수는 없어요.")) errors.push("national park question: missing common zero-target wording");
if (npText.includes("국립공원의 실제 이용 가능 여부를 판단한 결과는 아닙니다.")) errors.push("national park question: old hardcoded wording present");
if (!(npText.includes("5개 후보") && npText.includes("제외 대상"))) errors.push("national park question: missing 5=5 excluded breakdown");
await pNp.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_national_park_question.png"), fullPage: true });
const ovNp = await overflow(pNp);
if (ovNp.doc > ovNp.win + 1) errors.push("national park question horizontal overflow");

// 카테고리 페이지에 ?with=dog 로 들어오면 장소 링크에 with=dog 유지
const pCat = await ctxM.newPage(); attach(pCat, "mobile-category");
await pCat.goto(base + "/categories/places-travel-attractions/?with=dog", { waitUntil: "networkidle" });
const catLinks = await pCat.evaluate(() => [...document.querySelectorAll("a[data-place-link]")].map((a) => a.getAttribute("href")));
notes.push(`category ?with=dog place links: ${catLinks.length} · ${catLinks.slice(0, 2)}`);
if (!catLinks.length || !catLinks.every((h) => h && h.includes("with=dog"))) errors.push("category page: place links missing with=dog");
const ovCat = await overflow(pCat);
if (ovCat.doc > ovCat.win + 1) errors.push("category page horizontal overflow");
await pCat.close();

// ── 8. 발견 페이지 (발견 ⑤ 사례형 카드 · #evidence-pet 링크 · 복사 + 실패 대체 동선)
const pf = await ctxM.newPage(); attach(pf, "mobile-findings");
await pf.goto(base + "/findings/", { waitUntil: "networkidle" });
const findingsText = await pf.locator("main").innerText();
if (!findingsText.includes("18 / 18") && !findingsText.includes("18/18")) errors.push("findings page missing stroller 18/18");
if (!findingsText.includes("분모 범위")) errors.push("findings page missing denominator scope");
if (!findingsText.includes("'접근로' 항목에 유모차 통행 조건이 별도로 명시되지 않았습니다")) errors.push("findings page missing corrected finding 3 sentence");
if (!findingsText.includes("서울식물원 사례")) errors.push("findings page missing case badge '서울식물원 사례'");
if (!findingsText.includes("비를 피하려고 추천받은 서울식물원 — 반려견의 실내 및 온실주제원 동반은 제한돼요.")) errors.push("findings page missing case lead line");
if (!findingsText.includes("1 / 1")) errors.push("findings page: 1 / 1 ratio missing from evidence table");
if (!findingsText.includes("AI 추천")) errors.push("findings page missing AI 추천 bullet label");
if (findingsText.includes("AI가 틀렸다")) errors.push("findings page uses forbidden 'AI가 틀렸다' framing");
const caseInfo = await pf.evaluate(() => {
  const sec = document.getElementById("ai-context-gap");
  return {
    badge: sec?.querySelector(".case-badge")?.textContent,
    lead: sec?.querySelector(".case-lead")?.textContent,
    points: [...(sec?.querySelectorAll(".case-points li") || [])].map((li) => li.textContent.replace(/\s+/g, " ").trim()),
    tableRows: [...(sec?.querySelectorAll("table tr") || [])].map((tr) => tr.textContent.replace(/\s+/g, " ").trim()),
    statNum: sec?.querySelector(".stat__num")?.textContent ?? null,
    evidenceHref: sec?.querySelector('a[href*="#evidence-pet"]')?.getAttribute("href"),
    detailsText: sec?.querySelector("[data-case-inquiry] [data-inquiry-text]")?.textContent,
    detailsOpen: sec?.querySelector("[data-case-inquiry]")?.open,
  };
});
notes.push(`findings case: ${JSON.stringify({ ...caseInfo, detailsText: (caseInfo.detailsText ?? "").slice(0, 50) })}`);
if (caseInfo.badge !== "서울식물원 사례") errors.push(`findings case badge unexpected: ${caseInfo.badge}`);
if (caseInfo.statNum) errors.push(`findings case should not show big 1/1 stat number (got ${caseInfo.statNum})`);
if (caseInfo.points.length !== 3) errors.push(`findings case expected 3 bullets, got ${caseInfo.points.length}`);
if (!caseInfo.tableRows.some((r) => r.includes("1 / 1"))) errors.push("findings case: evidence table missing 1 / 1 row");
if (caseInfo.evidenceHref !== "/places/seoul-botanic-park/?with=dog#evidence-pet") errors.push(`findings evidence link unexpected: ${caseInfo.evidenceHref}`);
if (caseInfo.detailsOpen !== false) errors.push("findings case: inquiry details should start closed");
await pf.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_findings.png") });
const copyBtn = pf.locator("[data-copy-inquiry]");
if (!(await copyBtn.count())) errors.push("findings page missing copy inquiry button");
else {
  await copyBtn.click();
  await pf.waitForTimeout(200);
  const st = await pf.locator("[data-copy-status]").textContent();
  const ctext = await pf.evaluate(() => navigator.clipboard.readText());
  const expectCopy = DATA.places["seoul-botanic-park"].a.dog.inquiry;
  if (!st || !st.includes("복사")) errors.push(`findings copy status not shown: ${st}`);
  if (ctext !== expectCopy) errors.push("findings clipboard inquiry mismatch");
  notes.push(`findings copy: ${ctext.slice(0, 60)}…`);
  // v1.2: 복사 실패 → 원문 details 자동 펼침 + 안내 (P1-5)
  await pf.evaluate(() => {
    try { Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("fail")) }, configurable: true }); } catch { /* noop */ }
    document.execCommand = () => false;
  });
  await copyBtn.click();
  await pf.waitForTimeout(200);
  const failState = await pf.evaluate(() => ({
    open: document.querySelector("[data-case-inquiry]")?.open,
    status: document.querySelector("[data-copy-status]")?.textContent,
    visible: !!document.querySelector("[data-case-inquiry] [data-inquiry-text]")?.getClientRects().length,
  }));
  notes.push(`findings copy-failure fallback: ${JSON.stringify(failState)}`);
  if (failState.open !== true || failState.visible !== true) errors.push("findings copy failure did not open inquiry details fallback");
  if (!failState.status || !failState.status.includes("자동 복사가 되지 않았어요")) errors.push(`findings copy failure status unexpected: ${failState.status}`);
}

// ── 9. 동행별 목록 (칩이 목록 N곳 기준임을 명시 + ?with= 유지)
const pw = await ctxM.newPage(); attach(pw, "mobile-wheelchair-list");
await pw.goto(base + "/with/wheelchair/", { waitUntil: "networkidle" });
await pw.screenshot({ path: path.join(OUT, "genrank_together_v121_mobile_wheelchair_list.png") });
const wheelText = await pw.locator("main").innerText();
notes.push(`wheelchair list: ${wheelText.slice(0, 300).replace(/\n/g, " / ")}`);
if (!wheelText.includes("국내 여행지 후보 132곳 중 26곳에서 출입구 안내를 찾았어요")) errors.push("with/wheelchair missing 132→26 sentence");
if (!wheelText.includes("접근로 안내만 있는 3곳까지 포함하면 아래에서 29곳의 이동 정보를 살펴볼 수 있어요")) errors.push("with/wheelchair missing 3→29 sentence");
if (wheelText.includes("이 중 휠체어 기준으로 자세히 판정된 곳은")) errors.push("with/wheelchair old 26/29 wording still present");
if (!wheelText.includes("아래 29곳의 판정 결과예요.")) errors.push("with/wheelchair missing list-scope sentence");
if (!wheelText.includes("공개 여행지 30곳 중 1곳은 출입구·접근로 안내가 모두 확인되지 않아 이 목록에서 제외했어요.")) errors.push("with/wheelchair missing excluded-1 sentence");
const wheelChips = await pw.evaluate(() => [...document.querySelectorAll(".stat-row .stat")].map((s) => s.textContent.replace(/\s+/g, " ").trim()));
notes.push(`wheelchair list chips: ${JSON.stringify(wheelChips)}`);
if (wheelChips.length !== 2 || !wheelChips[0].startsWith("19") || !wheelChips[1].startsWith("10")) errors.push(`with/wheelchair chips should be only non-zero 19/10, got ${JSON.stringify(wheelChips)}`);
const ovW = await overflow(pw);
if (ovW.doc > ovW.win + 1) errors.push("wheelchair list horizontal overflow");
for (const c of COMPANIONS) {
  const page = await ctxM.newPage(); attach(page, `with-${c}`);
  await page.goto(`${base}/with/${c}/`, { waitUntil: "domcontentloaded" });
  const links = await page.evaluate(() => [...document.querySelectorAll("a[href*='/places/']")].map((a) => a.getAttribute("href")));
  if (links.length === 0) errors.push(`with/${c}: no place links`);
  for (const l of links) if (!l.includes(`with=${c}`)) errors.push(`with/${c}: place link missing ?with=${c}: ${l}`);
  notes.push(`with/${c}: ${links.length} place links all carry ?with=${c}`);
  if (c === "wheelchair") {
    await page.locator("a[href*='/places/']").first().click();
    await page.waitForLoadState("domcontentloaded");
    const after = page.url();
    if (!after.includes("with=wheelchair")) errors.push(`with/wheelchair card link did not keep ?with= on detail: ${after}`);
    const selected = await page.evaluate(() => document.querySelector("[data-tab][aria-selected='true']")?.getAttribute("data-tab"));
    if (selected !== "wheelchair") errors.push(`with/wheelchair detail did not open wheelchair tab: ${selected}`);
  }
  await page.close();
}

// ── 10. 90조합 전수 검증: 홈에서 30곳 × 3동행 (직접 진입)
const SLUGS = Object.keys(DATA.places);
const comboFails = [];
let combosChecked = 0;
const pAll = await ctxM.newPage(); attach(pAll, "home-combos");
for (const c of COMPANIONS) {
  for (const slug of SLUGS) {
    await pAll.goto(`${base}/?with=${c}&place=${slug}`, { waitUntil: "domcontentloaded" });
    const got = await readTicket(pAll);
    compareTicket("load", got, expectedTicket(DATA, slug, c), slug, c, comboFails);
    combosChecked++;
  }
}
notes.push(`90-combo direct loads checked: ${combosChecked}`);

// 실제 무리로드 전환: 다음 여행지 버튼으로 각 동행 순서를 한 바퀴 돌며 홈페이지 유무 전환(있음→없음→있음) 포함 검증
let transitionCount = 0;
const pairKinds = new Set();
for (const c of COMPANIONS) {
  const order = DATA.order[c];
  await pAll.goto(`${base}/?with=${c}`, { waitUntil: "domcontentloaded" });
  let prev = await readTicket(pAll);
  for (let step = 0; step < order.length; step++) {
    const idx = order.indexOf(prev.place);
    const expectedNext = order[(idx + 1) % order.length];
    const prevHas = prev.hpLinkVisible;
    await pAll.locator("[data-next]").click();
    const got = await readTicket(pAll);
    compareTicket("next", got, expectedTicket(DATA, expectedNext, c), expectedNext, c, comboFails);
    transitionCount++;
    if (prevHas !== got.hpLinkVisible) pairKinds.add(prevHas ? "has->none" : "none->has");
    prev = got;
  }
}
notes.push(`homepage transitions checked (next button, no reload): ${transitionCount}; homepage state flips seen: ${[...pairKinds].join(", ")}`);
if (!pairKinds.has("has->none") || !pairKinds.has("none->has")) errors.push(`homepage state flip sequences not fully observed: ${[...pairKinds].join(",")}`);

// v1.2 P1-6: 복합 전환 순서 — 호텔(롯데리조트 속초) → 식물원(서울식물원) → 해변(대천해수욕장) → 호텔(롯데리조트 속초)
// 검색 컨트롤과 동행 버튼을 섞어 쓰면서 장소·동행·홈페이지·제한·칩이 매 단계 일치하는지 검증한다.
async function pickBySearch(page, query, slug) {
  await page.locator("[data-place-search]").click();
  await page.locator("[data-place-search]").fill(query);
  await page.waitForTimeout(100);
  await page.locator(`[data-place-option="${slug}"]`).click();
  await page.waitForTimeout(120);
}
await pAll.goto(`${base}/`, { waitUntil: "domcontentloaded" });
const complexSteps = [];
{
  let s = await readTicket(pAll);
  compareTicket("complex-0", s, expectedTicket(DATA, "lotte-resort-sokcho", "wheelchair"), "lotte-resort-sokcho", "wheelchair", comboFails);
  complexSteps.push(`start ${s.name}/${s.companion}`);
  await pickBySearch(pAll, "서울식물원", "seoul-botanic-park");
  s = await readTicket(pAll);
  compareTicket("complex-1", s, expectedTicket(DATA, "seoul-botanic-park", "wheelchair"), "seoul-botanic-park", "wheelchair", comboFails);
  complexSteps.push(`→ ${s.name}/${s.companion}`);
  await pAll.locator('[data-companion-btn="dog"]').click();
  s = await readTicket(pAll);
  compareTicket("complex-2", s, expectedTicket(DATA, "seoul-botanic-park", "dog"), "seoul-botanic-park", "dog", comboFails);
  if (!s.restrictions.join(" ").includes("실내 및 온실주제원은 동반이 제한돼요.")) errors.push("complex step 2: 서울식물원 dog restriction missing");
  complexSteps.push(`→ ${s.name}/${s.companion}`);
  await pickBySearch(pAll, "대천", "daecheon-beach");
  s = await readTicket(pAll);
  compareTicket("complex-3", s, expectedTicket(DATA, "daecheon-beach", "dog"), "daecheon-beach", "dog", comboFails);
  complexSteps.push(`→ ${s.name}/${s.companion}`);
  await pAll.locator('[data-companion-btn="stroller"]').click();
  s = await readTicket(pAll);
  compareTicket("complex-4", s, expectedTicket(DATA, "daecheon-beach", "stroller"), "daecheon-beach", "stroller", comboFails);
  complexSteps.push(`→ ${s.name}/${s.companion}`);
  await pickBySearch(pAll, "롯데리조트", "lotte-resort-sokcho");
  s = await readTicket(pAll);
  compareTicket("complex-5", s, expectedTicket(DATA, "lotte-resort-sokcho", "stroller"), "lotte-resort-sokcho", "stroller", comboFails);
  complexSteps.push(`→ ${s.name}/${s.companion}`);
  await pAll.locator('[data-companion-btn="wheelchair"]').click();
  s = await readTicket(pAll);
  compareTicket("complex-6", s, expectedTicket(DATA, "lotte-resort-sokcho", "wheelchair"), "lotte-resort-sokcho", "wheelchair", comboFails);
  if (!(s.hpLinkVisible && s.hpLinkVisible === true)) errors.push("complex step 6: hotel homepage link should be visible again");
  complexSteps.push(`→ ${s.name}/${s.companion}`);
  notes.push(`complex transition sequence (hotel→botanic→beach→hotel): ${complexSteps.join(" ")}`);
}
await pAll.close();
notes.push(`homepage mismatch count: ${comboFails.length} / ${combosChecked} combinations`);
if (comboFails.length) for (const f of comboFails.slice(0, 40)) errors.push(`combo mismatch: ${f}`);
if (combosChecked !== 90) errors.push(`expected 90 homepage combos, got ${combosChecked}`);

// ── 11. 데스크톱 1280×800: 홈 · 발견 ⑤ 사례형 카드
const ctxD = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "ko-KR" });
const pd = await ctxD.newPage(); attach(pd, "desktop-home");
await pd.goto(base + "/", { waitUntil: "networkidle" });
await pd.screenshot({ path: path.join(OUT, "genrank_together_v121_desktop_1280x800.png") });
const ovD = await overflow(pd);
if (ovD.doc > ovD.win + 1) errors.push(`desktop horizontal overflow ${ovD.doc} > ${ovD.win}`);
const pdf = await ctxD.newPage(); attach(pdf, "desktop-findings");
await pdf.goto(base + "/findings/#ai-context-gap", { waitUntil: "networkidle" });
await pdf.evaluate(() => document.getElementById("ai-context-gap")?.scrollIntoView({ block: "start" }));
await pdf.waitForTimeout(150);
await pdf.screenshot({ path: path.join(OUT, "genrank_together_v121_desktop_findings.png") });
const ovF = await overflow(pdf);
if (ovF.doc > ovF.win + 1) errors.push("desktop findings horizontal overflow");
const f5 = await pdf.evaluate(() => {
  const sec = document.getElementById("ai-context-gap");
  const r = sec?.getBoundingClientRect();
  return {
    exists: !!sec,
    badge: sec?.querySelector(".case-badge")?.textContent,
    lead: sec?.querySelector(".case-lead")?.textContent,
    buttons: [...sec.querySelectorAll(".case-actions .btn-secondary")].map((b) => b.textContent.trim()),
    inView: !!r && r.top < window.innerHeight && r.bottom > 0,
    scrollY: Math.round(window.scrollY),
  };
});
notes.push(`desktop findings 5: ${JSON.stringify(f5)}`);
if (!f5.exists || !f5.inView) errors.push("desktop findings: finding 5 not at anchor/in view");
if (f5.badge !== "서울식물원 사례") errors.push(`desktop findings: case badge unexpected ${f5.badge}`);
if (!(f5.buttons.length === 3)) errors.push(`desktop findings: expected 3 finding 5 buttons, got ${f5.buttons.join(" | ")}`);

// ── 12. 사이트맵 전체를 390px로 순회: 콘솔 오류 0 · 가로 넘침 0
const sm = await (await pd.request.get(base + "/sitemap.xml")).text();
const paths = [...sm.matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)?<\/loc>/g)].map((m) => m[1] || "/");
for (const p of paths) {
  const page = await ctxM.newPage(); attach(page, `crawl:${p}`);
  await page.goto(base + p, { waitUntil: "networkidle" });
  const ov = await overflow(page);
  if (ov.doc > ov.win + 1) errors.push(`${p} horizontal overflow ${ov.doc} > ${ov.win}`);
  await page.close();
}
notes.push(`crawled ${paths.length} sitemap pages at 390px`);

await browser.close();
server.close();

const report = {
  errors, notes, checkedAt: new Date().toISOString(), pagesCrawled: paths.length,
  homepageCombosChecked: combosChecked, homepageTransitionsChecked: transitionCount, homepageMismatches: comboFails.length,
  readability390x844: {
    homeDefault: { ticketTop: geoHome.ticketTop, inquiryBottom: geoHome.inquiry.bottom, quickCopyBtn: geoHome.quickCopyBtn, firstScreenLimit: geoHome.firstScreenLimit },
    dogBotanic: {
      ticketTop: geoDog.ticketTop, firstScreenLimit: geoDog.firstScreenLimit,
      restrictionBottoms: geoDog.restrictionItems.map((r) => r.bottom),
      chips: geoDog.chips.map((c) => ({ text: c.text, bottom: c.bottom })),
      condSummaryBottom: geoDog.condSummary.bottom, inquiryTop: geoDog.inquiry.top, quickCopyBtn: geoDog.quickCopyBtn,
    },
  },
};
await writeFile(path.join(ROOT, "docs", "screenshot-report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 1));
if (errors.length) process.exit(1);
