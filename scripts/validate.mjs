#!/usr/bin/env node
// 빌드 결과물 검증 (v1.1): 메타데이터·OG·canonical·내부 링크·sitemap·금지 문구·
// 근거 없는 문의·제한 생략·분모 불일치·외부 URL.
import { readdir, readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const DIST = path.resolve("dist");
const errors = [];
const warnings = [];

const SITE = (process.env.SITE_ORIGIN || "https://jigumiyena.github.io").replace(/\/$/, "");
const RAW_BASE = process.env.BASE_PATH || "/";
const BASE = RAW_BASE === "/" ? "" : `/${RAW_BASE.replace(/^\/+|\/+$/g, "")}`;

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

const files = await walk(DIST);
const htmlFiles = files.filter((f) => f.endsWith(".html"));
const titles = new Map();
const descs = new Map();
const canons = new Map();
const ogImages = new Set();
const internalLinks = new Set();
const FORBIDDEN = [
  "100% 휠체어 이용 가능",
  "장애인이 안전하게 여행할 수 있는 곳",
  "무조건 입장 가능",
  "반려견 완전 자유",
  "모든 가족에게 적합",
  "공공데이터에 없으니 갈 수 없음",
  "모든 구간 이용 가능",
  "혼자서도 문제없이",
  "완벽한 무장애",
  "안전이 보장",
  "휠체어 이용 보장",
  "유모차 이용 보장",
  "반려견 동반 보장",
  "확실히 갈 수 있어요",
  "방문해도 문제없어요",
  "GenRank 인증 여행지",
  "GenRank 공식 추천 여행지",
  "한국관광공사 인증 여행지",
  "AI 추천 여행지의 70%",
  "70% 틀렸",
  "무장애 여행 정보의 70%",
];
const BADGE_LABELS = new Set(["자료 확인", "조건 확인", "추가 확인 필요", "이용 제한"]);
let forbiddenHits = 0;
let ungroundedInquiries = 0;
let truncatedRestrictions = 0;
let denominatorMismatches = 0;
let brokenLinks = 0;
let brokenExternalUrls = 0;
let premiseHits = 0;
let conditionsMismatches = 0;

function attr(html, re) {
  const m = re.exec(html);
  return m ? m[1] : null;
}
function stripScripts(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
}
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ── release JSON ────────────────────────────────────────────────────────────
const places = JSON.parse(readFileSync("data/release/places.json", "utf8"));
const questions = JSON.parse(readFileSync("data/release/questions.json", "utf8"));
const categories = JSON.parse(readFileSync("data/release/categories.json", "utf8"));
const findingsJson = JSON.parse(readFileSync("data/release/findings.json", "utf8")).findings;
const snapshot = JSON.parse(readFileSync("data/release/snapshot.json", "utf8"));
const placeBySlug = new Map(places.map((p) => [p.slug, p]));

// 분모·분자 불일치 (0 목표)
{
  const counts = snapshot.counts;
  if (counts.gradeA + counts.gradeB + counts.gradeC + counts.gradeD !== counts.domesticCandidates) {
    denominatorMismatches++; errors.push("snapshot: gradeA+B+C+D != domesticCandidates");
  }
  if (counts.publishedPlaces !== places.length || counts.gradeA !== places.length) {
    denominatorMismatches++; errors.push("snapshot: publishedPlaces/gradeA != places.length");
  }
  if (snapshot.selectedQuestionSlugs.length !== questions.length) {
    denominatorMismatches++; errors.push("snapshot: selectedQuestionSlugs != questions.length");
  }
  for (const q of questions) {
    const c = q.candidates;
    const st = (s) => c.filter((x) => x.status === s).length;
    if (q.candidateEntityCount !== c.length) { denominatorMismatches++; errors.push(`question ${q.slug}: candidateEntityCount != candidates.length`); }
    if (q.excludedCount !== st("excluded")) { denominatorMismatches++; errors.push(`question ${q.slug}: excludedCount mismatch`); }
    if (q.comparisonTargetCount !== q.candidateEntityCount - q.excludedCount) { denominatorMismatches++; errors.push(`question ${q.slug}: comparisonTargetCount mismatch`); }
    if (q.comparisonTargetCount !== st("published") + st("review") + st("unmatched")) { denominatorMismatches++; errors.push(`question ${q.slug}: comparisonTargetCount != published+review+unmatched`); }
    if (q.publishedCount !== st("published") || q.publishedCount !== q.publishedPlaceSlugs.length) { denominatorMismatches++; errors.push(`question ${q.slug}: publishedCount mismatch`); }
    if (q.reviewCount !== st("review") || q.unmatchedCount !== st("unmatched")) { denominatorMismatches++; errors.push(`question ${q.slug}: review/unmatched count mismatch`); }
  }
  const entranceN = places.filter((p) => ["yes", "conditional"].includes(p.evidence.entrance.state)).length;
  const rental = places.filter((p) => p.evidence.wheelchairRental.state === "yes");
  const rentalGap = rental.filter((p) => p.evidence.entrance.state !== "yes" || p.evidence.approachRoute.state !== "yes").length;
  const sRent = places.filter((p) => p.evidence.strollerRental.state === "yes");
  // 발견 ③ 분자: '안내를 찾지 못했다'는 지표이므로 unknown만 센다 (GPT 87회차 4-4).
  const sGap = sRent.filter((p) => p.evidence.strollerRoute.state === "unknown").length;
  const petPlaces = places.filter((p) => p.evidence.petAllowed.state !== "unknown");
  const petCond = petPlaces.filter((p) => p.assessments.dog.restrictions.length > 0 || p.assessments.dog.conditions.length > 0).length;
  // 발견 ⑤: '비 오는 날 실내 명소' 질문 공개 장소 중 반려견 동반 자료가 확인된 곳 / 그중 실내 동반 제한 확인
  const indoorQ = questions.find((q) => q.slug === "travel-attractions-best-general-2");
  const indoorPlaces = places.filter((p) => p.genrank.questionMentions.some((m) => m.questionSlug === "travel-attractions-best-general-2"));
  const indoorPet = indoorPlaces.filter((p) => p.evidence.petAllowed.state !== "unknown");
  const indoorGap = indoorPet.filter((p) => p.assessments.dog.restrictions.some((r) => r.includes("실내"))).length;
  const expect = {
    "entrance-coverage": [entranceN, counts.domesticCandidates],
    "rental-route-gap": [rentalGap, rental.length],
    "stroller-rental-gap": [sGap, sRent.length],
    "pet-conditions": [petCond, petPlaces.length],
    "ai-context-gap": [indoorGap, indoorPet.length],
  };
  if (!indoorQ || indoorQ.publishedPlaceSlugs.length !== indoorPlaces.length) {
    denominatorMismatches++; errors.push("finding ai-context-gap: indoor question published places mismatch");
  }
  for (const f of findingsJson) {
    const e = expect[f.id];
    if (!e) { denominatorMismatches++; errors.push(`finding ${f.id}: unexpected id`); continue; }
    if (f.numerator !== e[0] || f.denominator !== e[1]) {
      denominatorMismatches++;
      errors.push(`finding ${f.id}: ${f.numerator}/${f.denominator} != recomputed ${e[0]}/${e[1]}`);
    }
    if (f.placeSlugs.length !== f.numerator) {
      denominatorMismatches++; errors.push(`finding ${f.id}: placeSlugs length ${f.placeSlugs.length} != numerator ${f.numerator}`);
    }
    // 유모차 통행 정보가 '어디에도 없다'고 단정하는 표현 금지 (아쿠아플라넷 일산 엘리베이터 근거)
    if (/전혀 없|어디에도 없/.test(`${f.sentence} ${f.extra} ${f.definition}`)) {
      forbiddenHits++; errors.push(`finding ${f.id}: absolute 'no stroller info' wording`);
    }
  }
  const strollerFinding = findingsJson.find((f) => f.id === "stroller-rental-gap");
  if (strollerFinding && !strollerFinding.sentence.includes("'접근로'")) {
    errors.push("finding stroller-rental-gap: sentence must name the '접근로' field");
  }
  if (strollerFinding && !String(strollerFinding.definition).includes("unknown")) {
    errors.push("finding stroller-rental-gap: definition must state unknown-only numerator");
  }
  const aiFinding = findingsJson.find((f) => f.id === "ai-context-gap");
  if (aiFinding && !aiFinding.extra.includes("오류라고 단정하지 않습니다")) {
    errors.push("finding ai-context-gap: must not claim the AI answer was wrong");
  }
}

// 근거 없는 문의·제한 생략 (데이터 수준)
const OBSTACLE_ASSERT = /(경사로|계단|턱|단차|모래)[^.?]{0,12}(있다고|있던데|있으며|있으나|있어서)/;
for (const p of places) {
  for (const c of ["wheelchair", "stroller", "dog"]) {
    const a = p.assessments[c];
    const q = a.inquiry;
    if (!q || q.length < 20) { ungroundedInquiries++; errors.push(`${p.slug}/${c}: inquiry too short`); continue; }
    if (q.includes("경사로") || q.includes("(체중") || q.includes("견종)") || q.includes("…")) {
      ungroundedInquiries++; errors.push(`${p.slug}/${c}: ungrounded/template inquiry: ${q}`);
    }
    if (OBSTACLE_ASSERT.test(q)) {
      ungroundedInquiries++; errors.push(`${p.slug}/${c}: obstacle assertion in inquiry: ${q}`);
    }
    // GPT 87회차 P0-C: 원문에 없는 예외를 전제하는 문의 문장 금지
    const petText = p.evidence.petConditions.text ?? "";
    if (q.includes("체중 조건을 넘는")) {
      premiseHits++; ungroundedInquiries++; errors.push(`${p.slug}/${c}: assumes overweight dog exception: ${q}`);
    }
    if (q.includes("물놀이") && !petText.includes("펫비치")) {
      premiseHits++; ungroundedInquiries++; errors.push(`${p.slug}/${c}: assumes water-play area exists: ${q}`);
    }
    if (q.includes("펫비치") && !(petText.includes("펫비치") && (petText.includes("구명조끼") || petText.includes("펫비치 구역 내에서만")))) {
      premiseHits++; ungroundedInquiries++; errors.push(`${p.slug}/${c}: assumes pet-beach swimming exception not in source: ${q}`);
    }
    if (!BADGE_LABELS.has(a.badgeLabel)) { errors.push(`${p.slug}/${c}: unexpected badgeLabel ${a.badgeLabel}`); }
    for (const r of a.restrictions) {
      if (!r || r.includes("…")) { truncatedRestrictions++; errors.push(`${p.slug}/${c}: truncated restriction`); }
    }
  }
  if (p.homepage && (!/^https?:\/\/[\x21-\x7e]+$/.test(p.homepage) || p.homepageVerified !== true)) {
    brokenExternalUrls++; errors.push(`${p.slug}: invalid homepage ${JSON.stringify(p.homepage)}`);
  }
  if (!p.homepage && p.homepageVerified) { brokenExternalUrls++; errors.push(`${p.slug}: homepageVerified without homepage`); }
}

// ── HTML 검사 ───────────────────────────────────────────────────────────────
for (const f of htmlFiles) {
  const rel = "/" + path.relative(DIST, f).replace(/\\/g, "/");
  const html = await readFile(f, "utf8");
  const visible = stripScripts(html);
  const is404 = rel.endsWith("404.html");
  const noindex = /<meta name="robots" content="noindex"/.test(html);
  if (is404 && !noindex) errors.push(`${rel}: 404 page should be noindex`);
  if (!is404 && noindex) errors.push(`${rel}: unexpected noindex`);
  if (!is404) {
    const title = attr(html, /<title>([^<]+)<\/title>/);
    const desc = attr(html, /<meta name="description" content="([^"]+)"/);
    const canon = attr(html, /<link rel="canonical" href="([^"]+)"/);
    if (!title) errors.push(`${rel}: missing title`);
    if (!desc) errors.push(`${rel}: missing description`);
    if (!canon) errors.push(`${rel}: missing canonical`);
    if (title) {
      if (titles.has(title)) errors.push(`${rel}: duplicate title also on ${titles.get(title)}`);
      titles.set(title, rel);
    }
    if (desc) {
      if (descs.has(desc)) errors.push(`${rel}: duplicate description also on ${descs.get(desc)}`);
      descs.set(desc, rel);
      if (desc.length < 40) warnings.push(`${rel}: description short (${desc.length})`);
    }
    if (canon) {
      if (canons.has(canon)) errors.push(`${rel}: duplicate canonical also on ${canons.get(canon)}`);
      canons.set(canon, rel);
      if (!canon.startsWith("http")) errors.push(`${rel}: canonical not absolute: ${canon}`);
      const relPath = rel === "/index.html" ? "/" : rel.replace(/index\.html$/, "");
      const expected = `${SITE}${BASE}${relPath}`;
      if (BASE && canon !== expected) errors.push(`${rel}: canonical does not include base: ${canon} != ${expected}`);
    }
    const og = attr(html, /<meta property="og:image" content="([^"]+)"/);
    if (!og) errors.push(`${rel}: missing og:image`);
    else {
      ogImages.add(og);
      const u = new URL(og);
      if (BASE && !u.pathname.startsWith(BASE + "/")) errors.push(`${rel}: og:image missing base: ${og}`);
      const p = u.pathname.slice(BASE.length).replace(/^\//, "");
      if (!existsSync(path.join(DIST, p))) errors.push(`${rel}: og image missing in dist: ${p}`);
    }
  }
  // internal links
  for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)(?:[?#][^"]*)?"/g)) {
    const href = m[1];
    if (BASE && !(href === BASE || href.startsWith(BASE + "/"))) {
      brokenLinks++; errors.push(`${rel}: internal link missing base "${href}"`);
      continue;
    }
    internalLinks.add(href);
  }
  // external links
  for (const m of html.matchAll(/href="(https?:\/\/[^"]*)"/g)) {
    const href = m[1];
    const decoded = href.replace(/&amp;/g, "&");
    if (/[\s\uAC00-\uD7A3]/.test(decoded)) {
      brokenExternalUrls++; errors.push(`${rel}: malformed external href ${href}`);
      continue;
    }
    try {
      const u = new URL(decoded);
      if (!u.hostname || !u.hostname.includes(".")) throw new Error("bad host");
    } catch {
      brokenExternalUrls++; errors.push(`${rel}: invalid external href ${href}`);
    }
  }
  // forbidden phrases (visible text)
  for (const phrase of FORBIDDEN) {
    if (visible.includes(phrase)) {
      forbiddenHits++;
      errors.push(`${rel}: forbidden phrase "${phrase}"`);
    }
  }
}

// 페이지별 제한 문구 생략 검사 + 문의 문구 일치
for (const p of places) {
  const file = path.join(DIST, "places", p.slug, "index.html");
  if (!existsSync(file)) { truncatedRestrictions++; errors.push(`missing place page ${p.slug}`); continue; }
  const visible = stripScripts(await readFile(file, "utf8"));
  for (const c of ["wheelchair", "stroller", "dog"]) {
    const a = p.assessments[c];
    for (const r of a.restrictions) {
      if (!visible.includes(escapeHtml(r))) {
        truncatedRestrictions++;
        errors.push(`${p.slug}/${c}: restriction missing or truncated in HTML: ${r}`);
      }
    }
    if (!visible.includes(escapeHtml(a.inquiry))) {
      ungroundedInquiries++;
      errors.push(`${p.slug}/${c}: inquiry missing in HTML`);
    }
  }
}
// 홈 첫 화면: 기본 장소(휠체어)의 제한 문구가 생략 없이 보여야 한다
{
  const home = stripScripts(await readFile(path.join(DIST, "index.html"), "utf8"));
  const def = placeBySlug.get("lotte-resort-sokcho");
  if (def) {
    for (const r of def.assessments.wheelchair.restrictions) {
      if (!home.includes(escapeHtml(r))) { truncatedRestrictions++; errors.push(`home: default restriction missing: ${r}`); }
    }
  }
}

// ── v1.1.1 회귀: 홈 데이터 조건 무생략 · 장소 전환용 클라이언트 데이터 · 홈페이지 링크 요소 ──
function placeCategoryName(p) {
  for (const m of p.genrank.questionMentions) {
    const q = questions.find((x) => x.slug === m.questionSlug);
    if (!q) continue;
    for (const k of q.categories) {
      const c = categories.find((x) => x.key === k);
      if (c) return c.name;
    }
  }
  return "";
}
{
  const raw = await readFile(path.join(DIST, "index.html"), "utf8");
  const vis = stripScripts(raw);
  for (const needle of ['data-field="homepage-wrap"', 'data-field="homepage-none"', 'data-field="badge-note"', 'data-place-search', 'data-place-results', 'data-quick-copy', 'data-field="condition-chips"', 'data-field="conditions-details"']) {
    if (!raw.includes(needle)) errors.push(`home: missing ${needle}`);
  }
  if (!vis.includes("시설 내부의 모든 이동 경로까지 확인된 것은 아니에요.")) errors.push("home: missing badge note line");
  // v1.2: 홈 첫 문구 보완 (GPT 88회차 P1-3)
  if (!vis.includes("AI가 추천한 국내 여행지 후보 132곳을 공공자료와 대조했어요. 출입구 안내를 확인한 곳은 26곳이에요.")) errors.push("home: missing v1.2 first summary sentence");
  const m = /<script type="application\/json" id="places-data"[^>]*>([\s\S]*?)<\/script>/.exec(raw);
  if (!m) errors.push("home: places-data JSON missing");
  else {
    const cd = JSON.parse(m[1]);
    if (!String(cd.summary?.stroller ?? "").includes("공개 여행지 30곳 중 18곳에 유모차 대여 안내가 있어요")) {
      errors.push(`home: stroller summary wording unexpected: ${cd.summary?.stroller}`);
    }
    let homepages = 0;
    for (const p of places) {
      const cp = cd.places[p.slug];
      if (!cp) { errors.push(`home data: missing ${p.slug}`); continue; }
      if (cp.homepageVerified !== Boolean(p.homepage)) errors.push(`home data: homepageVerified mismatch ${p.slug}`);
      if ((cp.homepage ?? "") !== (p.homepage ?? "")) errors.push(`home data: homepage mismatch ${p.slug}`);
      if (p.homepage) homepages++;
      if ((cp.categoryName ?? "") !== placeCategoryName(p)) errors.push(`home data: categoryName mismatch ${p.slug}: ${cp.categoryName} != ${placeCategoryName(p)}`);
      for (const c of ["wheelchair", "stroller", "dog"]) {
        // v1.2: missing·confirmed 도 자르지 않고 전체 배열을 그대로 넘긴다
        for (const k of ["restrictions", "conditions", "missing", "confirmed"]) {
          if (JSON.stringify(cp.a[c][k]) !== JSON.stringify(p.assessments[c][k])) {
            conditionsMismatches++;
            errors.push(`home data: ${p.slug}/${c}.${k} differs from release JSON (truncated?)`);
          }
        }
      }
    }
    if (homepages !== 22 || places.length - homepages !== 8) {
      errors.push(`home data: homepage URL count expected 22/8, got ${homepages}/${places.length - homepages}`);
    }
  }
}

// ── v1.1.1 회귀: 동행별 목록 ?with= 유지 · 홈페이지 링크 문구 · 26/29 분모 · 국립공원 대조 0 · 발견 ⑤ ──
for (const c of ["wheelchair", "stroller", "dog"]) {
  const html = await readFile(path.join(DIST, "with", c, "index.html"), "utf8");
  const links = [...html.matchAll(/href="([^"]*\/places\/[^"]*)"/g)].map((x) => x[1].replace(/&amp;/g, "&"));
  if (links.length === 0) errors.push(`with/${c}: no place links found`);
  for (const l of links) if (!l.includes(`?with=${c}`)) errors.push(`with/${c}: place link missing ?with=${c}: ${l}`);
}
{
  const vis = stripScripts(await readFile(path.join(DIST, "with", "wheelchair", "index.html"), "utf8"));
  if (!vis.includes("국내 여행지 후보 132곳 중 26곳에서 출입구 안내를 찾았어요")) errors.push("with/wheelchair: missing 132→26 sentence");
  if (!vis.includes("접근로 안내만 있는 3곳까지 포함하면 아래에서 29곳의 이동 정보를 살펴볼 수 있어요")) errors.push("with/wheelchair: missing 3→29 sentence");
  if (vis.includes("이 중 휠체어 기준으로 자세히 판정된 곳은")) errors.push("with/wheelchair: old '이 중 ... 판정' wording present");
  if (/이 중[^<]{0,40}29곳/.test(vis)) errors.push("with/wheelchair: 26 and 29 joined with '이 중'");
}
// ── v1.2: 목록 칩이 '목록 N곳 기준'임을 명시 (GPT 88회차 P1-3) ──
for (const [c, n] of [["wheelchair", 29], ["stroller", 19], ["dog", 7]]) {
  const vis = stripScripts(await readFile(path.join(DIST, "with", c, "index.html"), "utf8"));
  if (!vis.includes(`아래 ${n}곳의 판정 결과예요.`)) errors.push(`with/${c}: missing list-scope sentence (아래 ${n}곳)`);
  if (!vis.includes(`아래 ${n}곳 기준 0곳:`)) errors.push(`with/${c}: missing zero-state note`);
}
{
  const vis = stripScripts(await readFile(path.join(DIST, "with", "wheelchair", "index.html"), "utf8"));
  if (!vis.includes("공개 여행지 30곳 중 1곳은 출입구·접근로 안내가 모두 확인되지 않아 이 목록에서 제외했어요.")) errors.push("with/wheelchair: missing 1-excluded sentence");
}
{
  const vis = stripScripts(await readFile(path.join(DIST, "with", "stroller", "index.html"), "utf8"));
  if (!vis.includes("공개 여행지 30곳 중 유모차 대여 안내가 있는 18곳과 수유실 안내가 있는 1곳을 모았어요.")) errors.push("with/stroller: missing v1.2 stroller summary");
  if (!vis.includes("아래 19곳 모두 입구부터 주요 구역까지의 유모차 통행 조건은 추가 확인이 필요해요.")) errors.push("with/stroller: missing v1.2 stroller summary tail");
}
{
  const file = path.join(DIST, "questions", "national-parks-have-stunning-scenery-ko", "index.html");
  const html = await readFile(file, "utf8");
  const vis = stripScripts(html);
  if (!vis.includes("이번 질문에서는 개별 시설로 대조할 후보가 없었어요")) errors.push("national-parks: missing no-comparison-target message");
  if (vis.includes("이번에는 같은 시설의 조건을 확인하지 못했습니다")) errors.push("national-parks: shown as compared-but-unverified");
  // v1.2: 국립공원 하드코딩을 지우고 공통 문구로 정리
  if (!vis.includes("이번 분류 결과만으로 실제 이용 가능 여부를 판단할 수는 없어요.")) errors.push("national-parks: missing common zero-target wording");
  if (vis.includes("국립공원의 실제 이용 가능 여부를 판단한 결과는 아닙니다.")) errors.push("national-parks: old hardcoded national-park wording present");
  const d = attr(html, /<meta name="description" content="([^"]+)"/);
  if (!d || d.includes("확인하지 못했습니다")) errors.push("national-parks: meta description does not distinguish zero comparison targets");
  if (!d || !d.includes("이번 분류 결과만으로 실제 이용 가능 여부를 판단할 수는 없습니다")) errors.push("national-parks: meta description missing common wording");
}
{
  const vis = stripScripts(await readFile(path.join(DIST, "findings", "index.html"), "utf8"));
  for (const needle of [
    "비 오는 날 추천받은 여행지, 반려견과 실내에 들어갈 수 있을까요?",
    "서울식물원 사례",
    "서울식물원은 비 오는 날 가기 좋은 실내 명소를 묻는 AI 답변에 등장했어요.",
    "한국관광공사의 반려동물 동반 자료에는 ‘실내 및 온실주제원은 동반이 제한돼요.’라고 안내돼 있어요.",
    "AI 추천 질문 원문 보기",
    "반려견 동반 근거 보기",
    "?with=dog#evidence-pet",
    "1 / 1",
    "방문 전 문의 문장 복사",
    "유모차 대여 안내가 있는 18곳 모두에서 공공자료의 '접근로' 항목에 유모차 통행 조건이 별도로 명시되지 않았습니다",
  ]) if (!vis.includes(needle) && !vis.includes(escapeHtml(needle))) errors.push(`findings: missing "${needle}"`);
  if (vis.includes("AI가 틀렸다")) { forbiddenHits++; errors.push("findings: forbidden 'AI가 틀렸다' framing"); }
  if (vis.includes("전혀 없")) { forbiddenHits++; errors.push("findings: absolute '전혀 없' wording"); }
  // v1.2: 발견 ⑤ 는 사례형 카드 — 대형 숫자 1/1 대신 사례 배지, 복사 실패 대체 동선용 원문 details
  if (!vis.includes('data-case-inquiry')) errors.push("findings: missing case inquiry details fallback");
}
for (const f of htmlFiles) {
  const vis = stripScripts(await readFile(f, "utf8"));
  if (vis.includes("공식 홈페이지 주소가 없어요")) { forbiddenHits++; errors.push(`${path.relative(DIST, f)}: old homepage-none wording present`); }
  // v1.2: '현장 검수' 라는 표현은 실제 방문 확인으로 오해될 수 있어 쓰지 않는다 (GPT 88회차 P1-8)
  if (vis.includes("현장 검수")) { forbiddenHits++; errors.push(`${path.relative(DIST, f)}: forbidden '현장 검수' wording`); }
}
{
  const vis = stripScripts(await readFile(path.join(DIST, "method", "index.html"), "utf8"));
  if (!vis.includes("사람 검수(온라인 자료 대조)")) errors.push("method: missing '사람 검수(온라인 자료 대조)' wording");
}

// ── v1.2: 조건부 이용 안내 = 짧은 칩 요약 + <details> 원문 전문 누락 0건 (모든 장소 페이지) ──
for (const p of places) {
  const raw = await readFile(path.join(DIST, "places", p.slug, "index.html"), "utf8");
  const visible = stripScripts(raw);
  const chipBlocks = [...raw.matchAll(/<ul class="chip-row" data-field="condition-chips"[^>]*>([\s\S]*?)<\/ul>/g)].map((m) => m[1]);
  if (chipBlocks.length !== 3) {
    conditionsMismatches++;
    errors.push(`${p.slug}: condition-chips block should appear 3 times, got ${chipBlocks.length}`);
    continue;
  }
  ["wheelchair", "stroller", "dog"].forEach((c, i) => {
    const a = p.assessments[c];
    const chipCount = (chipBlocks[i].match(/<li class="chip">/g) || []).length;
    if (a.conditions.length > 0 && chipCount === 0) {
      conditionsMismatches++;
      errors.push(`${p.slug}/${c}: conditions exist but no chips rendered`);
    }
    if (chipBlocks[i].includes("…")) {
      truncatedRestrictions++;
      errors.push(`${p.slug}/${c}: chip contains ellipsis`);
    }
    for (const cond of a.conditions) {
      if (!visible.includes(escapeHtml(cond))) {
        conditionsMismatches++;
        errors.push(`${p.slug}/${c}: condition missing in HTML: ${cond}`);
      }
    }
    // 확인 근거(confirmed)는 상세 페이지에서 전부 보이고, 2개를 넘으면 '더 보기' 토글이 있어야 한다
    if (i >= 0) {
      for (const cf of a.confirmed) {
        if (!visible.includes(escapeHtml(cf))) {
          conditionsMismatches++;
          errors.push(`${p.slug}/${c}: confirmed item missing in place HTML: ${cf.slice(0, 40)}`);
        }
      }
    }
  });
  if (!raw.includes('id="evidence-pet"')) errors.push(`${p.slug}: missing #evidence-pet anchor`);
}
{
  // 홈 SSR 티켓: 더 보기 토글과 원문 전문 details 가 함께 렌더된다
  const home = await readFile(path.join(DIST, "index.html"), "utf8");
  for (const needle of ['data-field="confirmed-more-wrap"', 'data-field="confirmed-more-summary"', 'data-field="conditions-summary"']) {
    if (!home.includes(needle)) errors.push(`home: missing ${needle}`);
  }
  const vis = stripScripts(home);
  // 기본 장소(롯데리조트 속초)의 missing 은 2개 모두 보여야 한다
  const def = placeBySlug.get("lotte-resort-sokcho");
  if (def) {
    for (const m of def.assessments.wheelchair.missing) {
      if (!vis.includes(escapeHtml(m))) { truncatedRestrictions++; errors.push(`home: default missing item absent: ${m}`); }
    }
  }
}

// internal links resolve
function resolveInternal(href) {
  let p = href;
  if (BASE) p = p === BASE ? "/" : p.slice(BASE.length);
  if (p.startsWith("/og/") || p.startsWith("/_astro/") || p === "/favicon.svg") return existsSync(path.join(DIST, p.slice(1)));
  const candidates = [
    path.join(DIST, p.slice(1)),
    path.join(DIST, p.slice(1), "index.html"),
    path.join(DIST, p.slice(1) + ".html"),
  ];
  return candidates.some((c) => existsSync(c));
}
for (const l of [...internalLinks].sort()) {
  if (!l.startsWith("/")) continue;
  if (!resolveInternal(l)) {
    brokenLinks++;
    errors.push(`broken internal link: ${l}`);
  }
}

// sitemap
const sitemapPath = path.join(DIST, "sitemap.xml");
let sitemapLocs = 0;
if (!existsSync(sitemapPath)) errors.push("sitemap.xml missing");
else {
  const sm = await readFile(sitemapPath, "utf8");
  sitemapLocs = (sm.match(/<loc>/g) || []).length;
  for (const rel of titles.values()) {
    const relPath = rel === "/index.html" ? "/" : rel.replace(/index\.html$/, "");
    const expectPath = `${BASE}${relPath}`;
    if (!sm.includes(`${SITE}${expectPath}`)) errors.push(`sitemap missing ${expectPath}`);
  }
  if (sm.includes("404.html")) errors.push("sitemap includes 404.html");
}
const robotsPath = path.join(DIST, "robots.txt");
if (!existsSync(robotsPath)) errors.push("robots.txt missing");
else {
  const rb = await readFile(robotsPath, "utf8");
  if (!rb.includes(`Sitemap: ${SITE}${BASE}/sitemap.xml`)) errors.push("robots.txt missing Sitemap line");
}

// assets referenced by HTML exist
let missingAssets = 0;
for (const f of htmlFiles) {
  const html = await readFile(f, "utf8");
  for (const m of html.matchAll(/(?:src|href)="(\/_astro\/[^"]+)"/g)) {
    const p = m[1].split("?")[0];
    if (BASE && !p.startsWith(BASE + "/")) { missingAssets++; errors.push(`${path.relative(DIST, f)}: asset missing base ${p}`); continue; }
    const disk = p.slice(BASE.length);
    if (!existsSync(path.join(DIST, disk))) {
      missingAssets++;
      errors.push(`${path.relative(DIST, f)}: missing asset ${p}`);
    }
  }
}

// ── v1.5 (2026-12-31): P0-1 자료 충돌 스포트라이트 · P0-2 가족 전체 확인 카드 · 장소 상세 결정 안내 ──
{
  const raw = await readFile(path.join(DIST, "index.html"), "utf8");
  const vis = stripScripts(raw);
  for (const needle of [
    "data-conflict-root", "data-conflict-open", "data-conflict-panel", "data-conflict-case",
    "data-family", "data-family-body", "data-plan-toggles", "data-combo-line",
  ]) if (!raw.includes(needle)) errors.push(`home v1.5: missing ${needle}`);
  for (const needle of [
    "내일 가족 여행,",
    "뭘 챙겨야 할까요?",
    "AI가 추천한 여행지,",
    "유모차 25대가 있다는데, 가져가야 할까요?",
    "공공자료에는 25대가 있습니다. 박물관 공식 안내에서는 대여하지 않습니다. 직접 가져갈 준비물에 추가하세요.",
    "두 자료 비교하기",
    "그래서 이렇게 하세요.",
    "현장 대여를 계획했다면 출발 전에 준비물을 다시 확인하세요",
    "직접 대조한 10곳에서 7곳의 안내에 차이 또는 추가 확인 사항이 있었습니다",
    "전체 여행지를 대표하는 무작위 표본이 아닙니다",
    "가족 전체 확인 결과",
    "해결된 문제",
    "아직 남은 문제",
    "다음 행동",
    "공공자료와 공식 안내가 다른 조건이 1개 있어요.",
    "선택한 동행: 휠체어 · 1개",
  ]) if (!vis.includes(needle) && !vis.includes(escapeHtml(needle))) errors.push(`home v1.5 visible: missing "${needle}"`);

  const m = /<script type="application\/json" id="conflict-data"[^>]*>([\s\S]*?)<\/script>/.exec(raw);
  if (!m) errors.push("home v1.5: conflict-data JSON missing");
  else {
    const cases = JSON.parse(m[1]);
    if (cases.length !== 9) errors.push(`home v1.5: conflict-data expected 9 cases, got ${cases.length}`);
    for (const c of cases) {
      if (!c.left?.sources?.length || !c.right?.sources?.length) errors.push(`conflict ${c.id}: sources missing`);
      if (!c.left?.date || !c.right?.date) errors.push(`conflict ${c.id}: date missing`);
      if (!c.rule || !c.action || !c.headline || !c.lead) errors.push(`conflict ${c.id}: rule/action/headline missing`);
      for (const s of [...(c.left?.sources ?? []), ...(c.right?.sources ?? [])]) {
        if (!/^https?:\/\/[\x21-\x7e]+$/.test(s.url)) errors.push(`conflict ${c.id}: bad source url ${s.url}`);
      }
    }
    if (cases[0]?.id !== "gyeonggi-childrens-museum-rental") errors.push("home v1.5: primary conflict is not 경기도어린이박물관");
  }

  const pm = /<script type="application\/json" id="places-data"[^>]*>([\s\S]*?)<\/script>/.exec(raw);
  if (!pm) errors.push("home v1.5: places-data JSON missing");
  else {
    const cd = JSON.parse(pm[1]);
    let fpOk = 0;
    for (const p of places) {
      const e = cd.places[p.slug];
      if (!e?.fp?.evidence || !e?.fp?.assessments?.wheelchair || !e?.fp?.assessments?.stroller || !e?.fp?.assessments?.dog) {
        errors.push(`home v1.5: fp missing for ${p.slug}`);
      } else fpOk++;
    }
    if (fpOk !== places.length) errors.push(`home v1.5: fp count ${fpOk} != ${places.length}`);
    // 기본 카드(롯데리조트 속초 · 휠체어)에 동행 행 1개 · 조건 토글 · 다음 행동 1~3개
    if ((raw.match(/data-family-row="/g) || []).length !== 1) errors.push("home v1.5: default family card should show 1 companion row");
    if (!raw.includes('data-plan-toggle="rental"')) errors.push("home v1.5: default family card should offer rental toggle");
    const actionCount = (raw.match(/<ol class="fam-actions" data-family-actions>([\s\S]*?)<\/ol>/) || ["", ""])[1].match(/<li>/g)?.length ?? 0;
    if (actionCount < 1 || actionCount > 3) errors.push(`home v1.5: default actions count ${actionCount}`);
  }
}
for (const slug of ["gyeonggi-childrens-museum", "korean-folk-village", "lotte-resort-sokcho", "mmca-seoul", "daecheon-beach", "songdo-beach-busan", "legoland-korea-resort", "seoul-botanic-park"]) {
  const file = path.join(DIST, "places", slug, "index.html");
  if (!existsSync(file)) continue;
  const vis = stripScripts(await readFile(file, "utf8"));
  if (!vis.includes("data-conflict-place")) errors.push(`${slug}: v1.5 conflict decision block missing`);
  if (!vis.includes("그래서 이렇게 하세요.")) errors.push(`${slug}: v1.5 conflict action missing`);
}
{
  const vis = stripScripts(await readFile(path.join(DIST, "places", "gyeongbokgung", "index.html"), "utf8"));
  if (vis.includes("data-conflict-place")) errors.push("gyeongbokgung: conflict block should not appear (no conflict case)");
}

// ── v1.6 (2026-12-31): 조합 우선 경고 배지·필터 · 행동 변화 집계 · 토글 실효 분포 · 구역별 O/X 표 ──
{
  const raw = await readFile(path.join(DIST, "index.html"), "utf8");
  const vis = stripScripts(raw);
  for (const needle of [
    "data-combo-list", "data-combo-summary", "data-combo-filter", "data-combo-places", "data-combo-warn-line", "data-action-change-line",
    "data-list-filter=\"all\"", "data-list-filter=\"conflict\"", "data-list-filter=\"limit\"",
  ]) if (!raw.includes(needle)) errors.push(`home v1.6: missing ${needle}`);
  for (const needle of [
    "선택한 동행에서 확인할 곳",
    "휠체어 · 공개 30곳 중 자료 충돌 3곳 · 이용 제한 7곳 · 추가 확인만 20곳",
    "충돌 있는 곳만",
    "제한 있는 곳만",
    "직접 대조한 10곳 중 7곳",
    "그중 <strong>6곳</strong>",
    "준비물·대여 4곳 · 방문·숙소 3곳, 1곳 중복",
    "확인 전화번호가 있는 곳은 별도로 3곳",
  ]) if (!vis.includes(needle) && !vis.includes(escapeHtml(needle))) errors.push(`home v1.6 visible: missing "${needle}"`);
  if (/undefined|NaN/.test(vis)) errors.push("home v1.6: visible text contains undefined/NaN");
  // 기본 목록(휠체어 · 전체 30곳)은 충돌 → 제한 → 확인 순서로 정렬된다
  const listBlock = (raw.match(/<ul class="combo-places"[^>]*>([\s\S]*?)<\/ul>/) || ["", ""])[1];
  const selects = [...listBlock.matchAll(/data-select-place="([^"]+)"/g)].map((m) => m[1]);
  if (selects.length !== 30) errors.push(`home v1.6: combo list should render 30 places, got ${selects.length}`);
  if (selects[0] !== "gyeonggi-childrens-museum") errors.push(`home v1.6: first list item should be a conflict place (경기도어린이박물관), got ${selects[0]}`);
  const kinds = [...listBlock.matchAll(/data-warn-kind="([^"]+)"/g)].map((m) => m[1]);
  const rank = { conflict: 0, limit: 1, check: 2, ok: 3 };
  for (let i = 1; i < kinds.length; i++) {
    if (rank[kinds[i]] < rank[kinds[i - 1]]) { errors.push("home v1.6: combo list is not sorted by warning priority"); break; }
  }
  if (kinds.filter((k) => k === "conflict").length !== 3 || kinds.filter((k) => k === "limit").length !== 7) {
    errors.push(`home v1.6: wheelchair warning counts mismatch (conflict ${kinds.filter((k) => k === "conflict").length}, limit ${kinds.filter((k) => k === "limit").length})`);
  }
  // v1.6.1 P0-2: 대표 사례에 장소명 · 동행 선택/검색이 대표 사례보다 먼저 · 승차권 배지 묶음 · 갱신 안내 축약
  if (!raw.includes('data-field="badges"')) errors.push("home v1.6.1: missing ticket badges container");
  if (!vis.includes("· 실제 대조 사례")) errors.push("home v1.6.1: missing conflict place label");
  if (!vis.includes("자료 사용 중")) errors.push("home v1.6.1: missing compact week banner summary");
  const pickerAt = raw.indexOf('id="picker-label"');
  const conflictAt = raw.indexOf("data-conflict-root");
  if (pickerAt < 0 || conflictAt < 0 || pickerAt > conflictAt) errors.push("home v1.6.1: companion picker should come before conflict spotlight");
  const searchAt = raw.indexOf("data-place-search");
  if (searchAt < 0 || conflictAt < 0 || searchAt > conflictAt) errors.push("home v1.6.1: place search should come before conflict spotlight");
}
{
  const vis = stripScripts(await readFile(path.join(DIST, "findings", "index.html"), "utf8"));
  for (const needle of [
    "id=\"action-change\"", "id=\"toggle-effect\"", "id=\"pet-zones\"",
    "자료가 달라서 실제 행동이 바뀌는 곳",
    "준비물·대여 판단이 바뀌는 곳",
    "방문·숙소 선택이 바뀌는 곳",
    "원문에 확인 전화번호가 있는 곳",
    "031-270-8600", "02-3701-9500", "051-240-4000",
    "조건을 바꿨을 때 달라지는 조합",
    "56개 / 210",
    "90개",
    "4개 / 210",
    "74개(35.2%)",
    "210가족의 실제 방문 결과나 여행 실패 확률이 아닙니다",
    "반려견 미동행은 대표 발견에서 뺐습니다",
    "반려견 관련 확인 항목이 하나 이상 제외됩니다",
    "자료 차이·보완 또는 확인 사항이 있던 곳",
    "준비물·방문 판단이 바뀌는 곳",
    "원문에 확인 전화번호가 있는 곳 (별도)",
    "자료 충돌이 하나라도 있는 조합",
    "이용 제한이 하나라도 있는 조합",
    "추가 확인만 남는 조합",
    "반려견 동반 자료가 있는 7곳 중 4곳은 ‘일부 구역’ 조건",
    "data-zone-table",
    "일부 구역 동반",
    "2026년 운영 종료",
    "2026년 운영 기간(7월 24일~8월 9일, 10:00~19:00)은 종료됐어요",
  ]) if (!vis.includes(needle) && !vis.includes(escapeHtml(needle))) errors.push(`findings v1.6: missing "${needle}"`);
  if (/undefined|NaN/.test(vis)) errors.push("findings v1.6: visible text contains undefined/NaN");
  for (const needle of ["자료 충돌이 하나라도 있는 조합 <strong>37개</strong>", "이용 제한이 하나라도 있는 조합 <strong>41개</strong>", "추가 확인만 남는 조합 <strong>136개</strong>", "확인할 항목이 없는 조합 <strong>0개</strong>"]) {
    if (!vis.includes(needle)) errors.push(`findings v1.6: missing computed count "${needle}"`);
  }
  const tables = (vis.match(/data-zone-table/g) || []).length;
  if (tables !== 4) errors.push(`findings v1.6: expected 4 zone tables, got ${tables}`);
}

// ── v1.7 (2027-01-02): 우리 가족 출발 준비표 · 첫 화면 정체성 전환 · 재방문 배너 ──
{
  const raw = await readFile(path.join(DIST, "index.html"), "utf8");
  const vis = stripScripts(raw);
  for (const needle of [
    "data-build-prep", "data-prep", "data-prep-body", "data-prep-check", "data-prep-copy", "data-prep-date", "data-prep-ics",
    "data-revisit", "data-revisit-resume", "data-revisit-dismiss",
    "우리 가족 준비표 만들기",
    "우리 가족 출발 준비표",
    "직접 가져갈 준비물",
    "변경할 계획",
    "출발 전 확인할 질문",
    "남은 질문만 복사하기",
    "전날 일정에 담기 (.ics)",
    "내일 가족 여행,",
    "뭘 챙겨야 할까요?",
    "예약하기 전에 우리 가족의 준비물을 바꿔 보세요.",
    "data-prep-item=",
  ]) if (!vis.includes(needle) && !raw.includes(needle)) errors.push(`home v1.7: missing "${needle}"`);
  if (!vis.includes("우리 가족 준비표 만들기")) errors.push("home v1.7: missing prep CTA");
  if (!raw.includes("role=\"checkbox\"") || !raw.includes('aria-checked="false"')) errors.push("home v1.7: prep checklist checkbox missing");
  for (const needle of ["공식 자료 확인", "미확인", "시설 이용이 공식 확인되는 것은 아니에요"]) {
    if (!vis.includes(needle) && !vis.includes(escapeHtml(needle))) errors.push(`home v1.7 prep status: missing "${needle}"`);
  }
  if (!raw.includes('aria-labelledby="revisit-heading"') || !raw.includes("hidden")) errors.push("home v1.7: revisit banner should start hidden");
  if (/undefined|NaN/.test(vis)) errors.push("home v1.7: visible text contains undefined/NaN");
}

const report = {
  base: BASE || "/",
  htmlPages: htmlFiles.length,
  indexablePages: titles.size,
  uniqueTitles: titles.size,
  uniqueDescriptions: descs.size,
  uniqueCanonicals: canons.size,
  ogImagesReferenced: ogImages.size,
  internalLinks: internalLinks.size,
  brokenLinks,
  brokenExternalUrls,
  missingAssets,
  sitemapUrls: sitemapLocs,
  forbiddenHits,
  ungroundedInquiries,
  premiseHits,
  truncatedRestrictions,
  conditionsMismatches,
  denominatorMismatches,
  errors: errors.length,
  warnings: warnings.length,
};
console.log(JSON.stringify(report, null, 1));
if (warnings.length) console.log("warnings:", warnings.slice(0, 10));
if (errors.length) {
  console.error("ERRORS:");
  for (const e of errors.slice(0, 60)) console.error(" -", e);
  process.exit(1);
}
console.log("validate: OK");
