/**
 * v1.5 (2026-12-31) P0-2 — 복수 동행 조건(7조합) + 계획 변경 시뮬레이션.
 *
 * 모두 공개된 `data/release/places.json` 의 값(assessments · evidence)과
 * `conflicts.ts` 의 사람 검수 사실에서만 파생한다. 수치·가능 여부를 새로 만들지 않는다.
 * 서버(SSR 첫 카드)와 브라우저(조건 변경 시 다시 그리기)가 같은 함수를 쓴다.
 */
import type { Badge, Companion, Evidence, OnlineAudit, Venue } from "./types";
import { conflictById, conflictsForPlace } from "./conflicts";

export const COMPANION_ORDER: Companion[] = ["wheelchair", "stroller", "dog"];

export const FAMILY_LABEL: Record<Companion, string> = {
  wheelchair: "휠체어",
  stroller: "유모차",
  dog: "반려견",
};

export const FAMILY_WHO: Record<Companion, string> = {
  wheelchair: "휠체어 이용 가족",
  stroller: "유모차 이용 가족",
  dog: "반려견",
};

export type FamilyCombo = { key: string; companions: Companion[]; label: string };

/** 비어 있지 않은 세 동행의 모든 조합 = 7가지 */
export const FAMILY_COMBOS: FamilyCombo[] = (() => {
  const out: FamilyCombo[] = [];
  for (let mask = 1; mask < 8; mask++) {
    const cs = COMPANION_ORDER.filter((_, i) => (mask & (1 << i)) !== 0);
    out.push({ key: cs.join("+"), companions: cs, label: cs.map((c) => FAMILY_LABEL[c]).join(" + ") });
  }
  return out;
})();

export function orderCompanions(cs: Companion[]): Companion[] {
  return COMPANION_ORDER.filter((c) => cs.includes(c));
}

export function comboKey(cs: Companion[]): string {
  return orderCompanions(cs).join("+");
}

export function comboLabel(cs: Companion[]): string {
  return orderCompanions(cs).map((c) => FAMILY_LABEL[c]).join(" + ");
}

/** URL의 `with` 값 파싱 — 단일(`with=wheelchair`, v1.4 이하 호환) · `wheelchair,stroller` · `wheelchair+stroller` 모두 허용 */
export function parseCombo(raw: string | null | undefined): Companion[] {
  if (!raw) return [];
  const parts = raw.split(/[+,]/).map((s) => s.trim());
  return orderCompanions(parts.filter((p): p is Companion => (COMPANION_ORDER as string[]).includes(p)));
}

/** 체크박스처럼 하나씩 켜고 끈다. 마지막 하나는 끄지 않는다. */
export function toggleCompanion(current: Companion[], c: Companion): Companion[] {
  const has = current.includes(c);
  if (has) {
    if (current.length <= 1) return orderCompanions(current);
    return orderCompanions(current.filter((x) => x !== c));
  }
  return orderCompanions([...current, c]);
}

export type PlanState = { rental: "site" | "own"; weather: "rain" | "sunny"; dogOff: boolean };

export const DEFAULT_PLAN: PlanState = { rental: "site", weather: "rain", dogOff: false };

/** 동행 토글을 함께 처리한다 — 반려견을 빼면 '미동행'으로 바꾼 계획으로 기록한다. */
export function withCompanionToggled(
  selection: Companion[],
  plan: PlanState,
  c: Companion,
): { companions: Companion[]; plan: PlanState } {
  const had = selection.includes(c);
  const next = toggleCompanion(selection, c);
  let dogOff = plan.dogOff;
  if (c === "dog" && had !== next.includes("dog")) dogOff = !next.includes("dog");
  return { companions: next, plan: { ...plan, dogOff } };
}

export type FamilyCompanionData = {
  badge: Badge;
  badgeLabel: string;
  headline: string;
  restrictions: string[];
  conditions: string[];
  missing: string[];
  confirmed: string[];
};

export type FamilyEvidence = Pick<
  Evidence,
  | "entrance"
  | "approachRoute"
  | "wheelchairRental"
  | "strollerRental"
  | "strollerRoute"
  | "nursingRoom"
  | "petAllowed"
  | "petConditions"
>;

export type FamilyPlace = {
  slug: string;
  name: string;
  assessments: Record<Companion, FamilyCompanionData>;
  evidence: FamilyEvidence;
  onlineAudit?: OnlineAudit;
  /** 숙박/방문 표현과 이동 구역 이름 — 문의 문장(familyInquiry)에 쓴다 */
  venue?: Pick<Venue, "stay" | "areas">;
};

export type FamilyIssue = {
  id: string;
  companion: Companion;
  severity: "conflict" | "limit" | "missing";
  short: string;
  text: string;
  statusLabel?: string;
  fix?: "rental" | "weather";
  fixNote?: string;
};

const CONFLICT_STATUS: Record<string, string> = {
  opposite: "자료 차이",
  number: "자료 차이",
  gap: "자료 차이",
  period: "자료 차이",
  clash: "자료 차이",
  purpose: "추천·제한 충돌",
};

function missingShort(c: Companion, item: string): string {
  if (item.includes("유모차를 접지 않고")) return "유모차 통행 구역 확인 필요";
  if (item.includes("반려동물 동반 정보")) return "반려견 동반 자료 없음";
  if (item.includes("방문 예정일의 동반 조건")) return "방문일 동반 조건 확인 필요";
  if (item.includes("대여")) return `${FAMILY_LABEL[c]} 대여 가능 여부 확인 필요`;
  return `${item} 확인 필요`;
}

function missingText(c: Companion, item: string): string {
  if (item.includes("유모차를 접지 않고")) return "유모차를 접지 않고 이동할 수 있는 구역은 공공자료에 없어 추가 확인이 필요해요.";
  if (item.includes("반려동물 동반 정보")) return "이번 공공자료에서는 반려견 동반 정보를 확인하지 못했어요.";
  if (item.includes("방문 예정일의 동반 조건")) return "방문 예정일의 동반 조건은 공공자료에 없어 추가 확인이 필요해요.";
  if (item.includes("대여")) return `${FAMILY_LABEL[c]} 대여 가능 여부는 공공자료에 없어 추가 확인이 필요해요.`;
  return `‘${item}’ 항목은 공공자료에 없어 추가 확인이 필요해요.`;
}

function noCompanionData(fp: FamilyPlace, c: Companion): boolean {
  if (c === "wheelchair") return fp.evidence.entrance.state === "unknown" && fp.evidence.approachRoute.state === "unknown";
  if (c === "stroller") return fp.evidence.strollerRental.state === "unknown" && fp.evidence.nursingRoom.state === "unknown";
  return fp.evidence.petAllowed.state === "unknown";
}

function generateIssues(fp: FamilyPlace, companions: Companion[], plan: PlanState): FamilyIssue[] {
  const out: FamilyIssue[] = [];
  const cases = conflictsForPlace(fp.slug);

  for (const c of companions) {
    const a = fp.assessments[c];
    let rentalCovered = false;
    const covered: string[] = [];
    let purposeIndoor = false;

    // 1) 사람 검수에서 확인된 자료 충돌
    for (const cs of cases) {
      const note = cs.notes[c];
      if (!note) continue;
      const rawFix = cs.fixByCompanion?.[c];
      const fix: FamilyIssue["fix"] = rawFix === "rental" || rawFix === "weather" ? rawFix : undefined;
      if (rawFix === "weather") {
        if (plan.weather === "rain") {
          out.push({
            id: `conflict:${cs.id}:${c}`, companion: c, severity: "conflict",
            short: note.short, text: note.text, statusLabel: CONFLICT_STATUS[cs.kind],
            fix: "weather", fixNote: note.fixNote,
          });
        } else {
          out.push({
            id: `indoor-limit:${c}`, companion: c, severity: "limit",
            short: "실내·온실 반려견 동반 제한",
            text: "온실·실내 전시는 맑은 날에도 반려견 동반이 제한돼요 — 야외 구역만 함께 다닐 수 있어요.",
          });
        }
      } else if (rawFix === "rental" && plan.rental === "own") {
        // '직접 준비'로 바꾸면 해결되는 문제 — 지금은 내보내지 않는다
      } else {
        out.push({
          id: `conflict:${cs.id}:${c}`, companion: c, severity: "conflict",
          short: note.short, text: note.text, statusLabel: CONFLICT_STATUS[cs.kind],
          fix, fixNote: note.fixNote,
        });
      }
      if (cs.rentalAffected && (c === "wheelchair" || c === "stroller")) rentalCovered = true;
      if (note.covers) covered.push(...note.covers);
      if (cs.kind === "purpose") purposeIndoor = true;
    }

    // 자료 자체가 없는 동행은 한 줄로 정직하게 알린다 (충돌로 확인된 경우는 제외)
    if (noCompanionData(fp, c)) {
      if (!cases.some((cs) => cs.notes[c])) {
        const msg = c === "wheelchair"
          ? "이번 공공자료에서는 출입구와 접근로 안내를 확인하지 못했어요."
          : c === "stroller"
            ? "이번 공공자료에서는 유모차 대여와 수유실 안내를 확인하지 못했어요."
            : "이번 공공자료에서는 반려견 동반 정보를 확인하지 못했어요.";
        out.push({ id: `nodata:${c}`, companion: c, severity: "missing", short: `${FAMILY_LABEL[c]} 자료 없음`, text: msg, fixNote: c === "dog" ? "반려견 없이 가면 확인할 필요가 없어요" : undefined });
      }
      continue;
    }

    // 2) 공공자료에 명시된 이용 제한
    for (const r of a.restrictions) {
      if (covered.includes(r)) continue;
      if (purposeIndoor && r.includes("실내")) continue;
      out.push({
        id: `limit:${c}:${r.slice(0, 20)}`, companion: c, severity: "limit",
        short: r, text: r,
        fixNote: c === "dog" ? "반려견 없이 가는 계획으로 바꾸면 이 제한은 사라져요" : undefined,
      });
    }

    // 3) 공공자료에 없는 항목
    const rentalUnknown = c === "wheelchair"
      ? fp.evidence.wheelchairRental.state === "unknown"
      : c === "stroller"
        ? fp.evidence.strollerRental.state === "unknown"
        : false;
    for (let i = 0; i < a.missing.length; i++) {
      const m = a.missing[i];
      if (covered.includes(m)) continue;
      if (m.includes("대여") && (rentalCovered || rentalUnknown)) continue;
      out.push({ id: `missing:${c}:${i}`, companion: c, severity: "missing", short: missingShort(c, m), text: missingText(c, m), fixNote: c === "dog" ? "반려견 없이 가면 확인할 필요가 없어요" : undefined });
    }

    // 4) 대여 가능 여부가 비어 있는 경우 — '직접 준비'로 바꾸면 해결되는 문제
    if (rentalUnknown && !rentalCovered && plan.rental === "site") {
      out.push({
        id: `rental:${c}`, companion: c, severity: "missing",
        short: `${FAMILY_LABEL[c]} 대여 가능 여부 확인 필요`,
        text: `${FAMILY_LABEL[c]} 대여 가능 여부는 공공자료에 없어 추가 확인이 필요해요.`,
        fix: "rental", fixNote: `${FAMILY_LABEL[c]}를 직접 준비하면 대여 가능 여부를 몰라도 돼요`,
      });
    }
  }
  return out;
}

export type FamilyVerdictKind = "conflict" | "limit" | "check" | "ok";

export type FamilyVerdict = {
  companion: Companion;
  who: string;
  kind: FamilyVerdictKind;
  statusLabel: string;
  where: string;
};

export type FamilyToggleOption = { value: string; label: string; pressed: boolean; disabled: boolean };
export type FamilyToggle = { id: "rental" | "weather" | "dog"; label: string; options: FamilyToggleOption[] };

export type FamilyPlanView = {
  placeSlug: string;
  comboKey: string;
  comboLabel: string;
  headline: string;
  verdicts: FamilyVerdict[];
  toggles: FamilyToggle[];
  resolved: { text: string; note?: string }[];
  remaining: { text: string }[];
  actions: string[];
};

/** 이 장소·선택에서 의미 있는 '조건 바꿔 보기' 토글인지 — 문제에서 역산한다 */
function availability(fp: FamilyPlace, selection: Companion[]): { rental: boolean; weather: boolean } {
  const base = generateIssues(fp, selection, DEFAULT_PLAN);
  return {
    rental: base.some((i) => i.fix === "rental"),
    weather: base.some((i) => i.fix === "weather"),
  };
}

/**
 * v1.6.1 — 가족 계획의 내부 상태를 그대로 꺼낸다.
 * 문의 문장(familyInquiry.ts)이 '지금 남은 문제'와 '조건 변경으로 해결된 문제'를
 * 화면의 가족 카드와 똑같은 계산으로 쓰도록 하기 위한 진입점이다.
 */
export type FamilyPlanDetail = {
  selection: Companion[];
  avail: { rental: boolean; weather: boolean };
  /** 이 장소·선택에서 실제로 적용되는 계획 (해당 없는 토글은 기본값으로 되돌림) */
  plan: PlanState;
  baselineSelection: Companion[];
  /** 지금 계획에서 아직 남은 문제 */
  issues: FamilyIssue[];
  /** 조건을 바꾸지 않았을 때(기본 계획) 기준 문제 */
  baselineIssues: FamilyIssue[];
  /** 조건을 바꿔서 해결된 문제 */
  resolvedIssues: FamilyIssue[];
};

export function familyPlanDetail(fp: FamilyPlace, selectionInput: Companion[], planInput: PlanState): FamilyPlanDetail {
  const selection = orderCompanions(selectionInput);
  const safeSelection: Companion[] = selection.length ? selection : ["wheelchair"];
  const avail = availability(fp, safeSelection);
  const plan: PlanState = {
    rental: avail.rental ? planInput.rental : "site",
    weather: avail.weather ? planInput.weather : "rain",
    dogOff: planInput.dogOff,
  };
  const issues = generateIssues(fp, safeSelection, plan);
  const baselineSelection: Companion[] = safeSelection.includes("dog")
    ? safeSelection
    : plan.dogOff ? orderCompanions([...safeSelection, "dog"]) : safeSelection;
  const baselineIssues = generateIssues(fp, baselineSelection, DEFAULT_PLAN);
  const curIds = new Set(issues.map((i) => i.id));
  const resolvedIssues = baselineIssues.filter((i) => !curIds.has(i.id));
  return { selection: safeSelection, avail, plan, baselineSelection, issues, baselineIssues, resolvedIssues };
}

export function computeFamilyPlan(fp: FamilyPlace, selectionInput: Companion[], planInput: PlanState): FamilyPlanView {
  const detail = familyPlanDetail(fp, selectionInput, planInput);
  const { selection: safeSelection, avail, plan, issues: cur, baselineIssues: base, resolvedIssues } = detail;
  const resolved = resolvedIssues.map((i) => ({ text: i.text, note: i.fixNote }));
  const remaining = cur.map((i) => ({ text: i.text }));

  const verdicts: FamilyVerdict[] = safeSelection.map((c) => {
    const a = fp.assessments[c];
    const conflictIssue = cur.find((i) => i.companion === c && i.severity === "conflict");
    const limitIssue = cur.find((i) => i.companion === c && i.severity === "limit");
    const missingIssue = cur.find((i) => i.companion === c && i.severity === "missing");
    if (conflictIssue) {
      return { companion: c, who: FAMILY_WHO[c], kind: "conflict", statusLabel: conflictIssue.statusLabel ?? "자료 차이", where: conflictIssue.short };
    }
    if (limitIssue) {
      return { companion: c, who: FAMILY_WHO[c], kind: "limit", statusLabel: "이용 제한", where: limitIssue.short };
    }
    if (missingIssue) {
      const label = a.badge === "confirmed" ? "일부 확인 필요" : a.badge === "partial" ? "조건 확인" : "추가 확인 필요";
      return { companion: c, who: FAMILY_WHO[c], kind: "check", statusLabel: label, where: missingIssue.short };
    }
    return { companion: c, who: FAMILY_WHO[c], kind: "ok", statusLabel: "자료 확인", where: "확인된 범위 안에서는 막히는 조건이 없어요" };
  });

  const diffN = verdicts.filter((v) => v.kind === "conflict" && v.statusLabel !== "추천·제한 충돌").length;
  const purposeN = verdicts.filter((v) => v.statusLabel === "추천·제한 충돌").length;
  const affected = verdicts.filter((v) => v.kind !== "ok").length;
  const headline = diffN > 0
    ? `공공자료와 공식 안내가 다른 조건이 ${diffN}개 있어요.`
    : purposeN > 0
      ? `AI 추천 목적과 이용 제한이 부딪히는 조건이 ${purposeN}개 있어요.`
      : affected > 0
        ? `선택한 동행 ${verdicts.length}개 중 ${affected}개는 출발 전에 확인할 조건이 있어요.`
        : `선택한 동행 ${verdicts.length}개는 확인된 범위 안에서 막히는 조건이 없어요.`;

  const toggles: FamilyToggle[] = [];
  if (avail.rental) {
    toggles.push({
      id: "rental", label: "대여 방식",
      options: [
        { value: "site", label: "현장 대여", pressed: plan.rental === "site", disabled: false },
        { value: "own", label: "직접 준비", pressed: plan.rental === "own", disabled: false },
      ],
    });
  }
  if (avail.weather) {
    toggles.push({
      id: "weather", label: "날씨",
      options: [
        { value: "rain", label: "비 오는 날", pressed: plan.weather === "rain", disabled: false },
        { value: "sunny", label: "맑은 날", pressed: plan.weather === "sunny", disabled: false },
      ],
    });
  }
  toggles.push({
    id: "dog", label: "반려견",
    options: [
      { value: "with", label: "반려견 동행", pressed: safeSelection.includes("dog"), disabled: false },
      { value: "without", label: "미동행", pressed: !safeSelection.includes("dog"), disabled: safeSelection.length === 1 && safeSelection.includes("dog") },
    ],
  });

  const actions: string[] = [];
  const conflictIssue = cur.find((i) => i.severity === "conflict");
  if (conflictIssue) {
    const caseId = conflictIssue.id.split(":")[1];
    const cs = conflictById(caseId);
    if (cs) actions.push(cs.action);
  }
  const limitIssue = cur.find((i) => i.severity === "limit");
  if (limitIssue && actions.length < 3) {
    actions.push(`‘${limitIssue.short}’ 조건을 예약처에 확인하고, 안 되면 동행 조건을 바꿔 남는 문제를 확인하세요.`);
  }
  if (cur.some((i) => i.severity === "missing") && actions.length < 3) {
    actions.push("아직 확인되지 않은 조건은 ‘출발 전 한마디’ 문의 문장을 복사해 예약처·관리소에 물어보세요.");
  }
  if (actions.length === 0) {
    actions.push("확인된 범위 안에서는 막히는 조건이 없어요. 방문 전에 최신 운영 안내만 한 번 더 확인하세요.");
  }
  if (actions.length < 2) {
    actions.push("방문 예정일을 정했다면 승차권의 ‘일정 담기’로 전날 확인 알림을 받아 보세요.");
  }

  return {
    placeSlug: fp.slug,
    comboKey: comboKey(safeSelection),
    comboLabel: comboLabel(safeSelection),
    headline,
    verdicts,
    toggles,
    resolved,
    remaining,
    actions: actions.slice(0, 3),
  };
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

/** 가족 전체 확인 카드 HTML — 서버(Astro)와 브라우저가 같은 문자열을 쓴다 */
export function familyCardHtml(v: FamilyPlanView): string {
  const rows = v.verdicts.map((x) => (
    `<li class="fam-row fam-row--${x.kind}" data-family-row="${x.companion}">` +
    `<span class="fam-who">${esc(x.who)}</span>` +
    `<span class="fam-status fam-status--${x.kind}">${esc(x.statusLabel)}</span>` +
    `<span class="fam-where">${esc(x.where)}</span>` +
    `</li>`
  )).join("");

  const toggles = v.toggles.map((t) => (
    `<div class="plan-toggle" role="group" aria-label="${esc(t.label)}">` +
    `<span class="plan-toggle__label">${esc(t.label)}</span>` +
    `<div class="plan-toggle__opts">` +
    t.options.map((o) => (
      `<button type="button" class="plan-opt" data-plan-toggle="${t.id}" data-plan-value="${o.value}" aria-pressed="${o.pressed}"${o.disabled ? " disabled" : ""}>${esc(o.label)}</button>`
    )).join("") +
    `</div></div>`
  )).join("");

  const resolvedItems = v.resolved.map((i) => (
    `<li class="fam-issue fam-issue--resolved"><span class="fam-issue__tag">해결</span><span>${esc(i.text)}${i.note ? `<span class="fam-issue__note">→ ${esc(i.note)}</span>` : ""}</span></li>`
  )).join("");
  const remainingItems = v.remaining.map((i) => (
    `<li class="fam-issue"><span class="fam-issue__tag fam-issue__tag--remain">남음</span><span>${esc(i.text)}</span></li>`
  )).join("");

  return (
    `<div class="family__head">` +
    `<h2 id="family-heading">가족 전체 확인 결과</h2>` +
    `<p class="family__combo" data-family-combo>선택한 동행: ${esc(v.comboLabel)} · ${v.verdicts.length}개</p>` +
    `<p class="family__headline" data-family-headline>${esc(v.headline)}</p>` +
    `</div>` +
    `<ul class="fam-rows" data-family-rows aria-label="동행별 막히는 조건">${rows}</ul>` +
    `<div class="family__toggles" data-plan-toggles>` +
    `<p class="family__toggles-label">조건 하나 바꿔 보기</p>` +
    `<div class="plan-toggle-list">${toggles}</div>` +
    `</div>` +
    `<div class="fam-compare">` +
    `<div class="fam-col fam-col--resolved">` +
    `<h3 class="fam-col__title">해결된 문제 <span class="fam-count" data-family-resolved-count>${v.resolved.length}</span></h3>` +
    `<ul class="fam-issues" data-family-resolved>${resolvedItems}</ul>` +
    (v.resolved.length === 0 ? `<p class="small fam-empty" data-family-resolved-empty>아직 바꾼 조건이 없어요. 위에서 조건을 하나 바꾸면 해결되는 문제가 여기에 표시돼요.</p>` : "") +
    `</div>` +
    `<div class="fam-col fam-col--remaining">` +
    `<h3 class="fam-col__title">아직 남은 문제 <span class="fam-count" data-family-remaining-count>${v.remaining.length}</span></h3>` +
    `<ul class="fam-issues" data-family-remaining>${remainingItems}</ul>` +
    (v.remaining.length === 0 ? `<p class="small fam-empty" data-family-remaining-empty>남은 문제가 없어요.</p>` : "") +
    `</div>` +
    `</div>` +
    `<div class="fam-actions-wrap">` +
    `<h3 class="fam-col__title">다음 행동 <span class="fam-count">${v.actions.length}</span></h3>` +
    `<ol class="fam-actions" data-family-actions>${v.actions.map((a) => `<li>${esc(a)}</li>`).join("")}</ol>` +
    `</div>`
  );
}
