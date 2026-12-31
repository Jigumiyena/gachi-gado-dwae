/**
 * v1.6 (2026-12-31) 추가 계산 ②③ — 조합별 우선 경고 배지·필터와 토글 실효 분포.
 *
 * 공개 30곳 × 동행 조합 7가지 = 210개 조합을 기본 계획(현장 대여 · 비 오는 날)으로
 * `computeFamilyPlan` 으로 계산해, 조합마다
 *   자료 충돌(자료 차이·추천·제한 충돌) > 이용 제한 > 추가 확인만 > 확인 필요 없음
 * 순서로 우선 경고를 매긴다. 숫자는 전부 계산값이며 코드에 적지 않는다.
 * 서버(SSR 첫 목록)와 브라우저(동행을 바꿀 때 다시 그리기)가 같은 함수를 쓴다.
 */
import type { Companion } from "./types";
import {
  DEFAULT_PLAN,
  FAMILY_COMBOS,
  comboKey,
  comboLabel,
  computeFamilyPlan,
  orderCompanions,
  withCompanionToggled,
  type FamilyPlace,
} from "./family";

export type WarningKind = "conflict" | "limit" | "check" | "ok";

export type ComboWarning = {
  slug: string;
  name: string;
  kind: WarningKind;
  badge: string;
  /** 이 장소에 있는 충돌 판정 수 */
  conflicts: number;
  /** 이 장소에 있는 이용 제한 판정 수 */
  limits: number;
  /** 이 장소에 있는 추가 확인 판정 수 */
  checks: number;
};

export type ComboSummary = {
  comboKey: string;
  comboLabel: string;
  total: number;
  /** 자료 충돌 판정이 1개 이상 있는 곳 */
  conflict: number;
  /** 이용 제한 판정이 1개 이상 있는 곳 (충돌이 함께 있어도 포함) */
  limit: number;
  /** 충돌·제한 없이 추가 확인만 남는 곳 */
  checkOnly: number;
  /** 자료 충돌과 이용 제한이 함께 있는 곳 (충돌 + 제한의 합에서 빠지므로 중복 표시) */
  both: number;
  /** 확인할 항목이 없는 곳 */
  ok: number;
  items: ComboWarning[];
};

export type ListFilter = "all" | "conflict" | "limit";

export const WARNING_LABEL: Record<WarningKind, string> = {
  conflict: "자료 충돌",
  limit: "이용 제한",
  check: "추가 확인만",
  ok: "확인 필요 없음",
};

const KIND_RANK: Record<WarningKind, number> = { conflict: 0, limit: 1, check: 2, ok: 3 };

export function comboWarningForPlace(fp: FamilyPlace, companions: Companion[], name: string): ComboWarning {
  const selection = orderCompanions(companions);
  const view = computeFamilyPlan(fp, selection.length ? selection : ["wheelchair"], DEFAULT_PLAN);
  let conflicts = 0;
  let purposeConflicts = 0;
  let limits = 0;
  let checks = 0;
  for (const v of view.verdicts) {
    if (v.kind === "conflict") {
      conflicts++;
      if (v.statusLabel === "추천·제한 충돌") purposeConflicts++;
    } else if (v.kind === "limit") limits++;
    else if (v.kind === "check") checks++;
  }
  const kind: WarningKind = conflicts > 0 ? "conflict" : limits > 0 ? "limit" : checks > 0 ? "check" : "ok";
  const badge = kind === "conflict" && purposeConflicts === conflicts ? "추천·제한 충돌" : WARNING_LABEL[kind];
  return { slug: fp.slug, name, kind, badge, conflicts, limits, checks };
}

export function comboWarnings(places: FamilyPlace[], selection: Companion[], names: Record<string, string>): ComboSummary {
  const order = orderCompanions(selection);
  const companions = order.length ? order : (["wheelchair"] as Companion[]);
  const items = places.map((fp) => comboWarningForPlace(fp, companions, names[fp.slug] ?? fp.slug));
  items.sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.name.localeCompare(b.name, "ko"));
  return {
    comboKey: comboKey(companions),
    comboLabel: comboLabel(companions),
    total: items.length,
    conflict: items.filter((w) => w.conflicts > 0).length,
    limit: items.filter((w) => w.limits > 0).length,
    checkOnly: items.filter((w) => w.kind === "check").length,
    both: items.filter((w) => w.conflicts > 0 && w.limits > 0).length,
    ok: items.filter((w) => w.kind === "ok").length,
    items,
  };
}

export function filterComboItems(summary: ComboSummary, filter: ListFilter): ComboWarning[] {
  if (filter === "conflict") return summary.items.filter((w) => w.conflicts > 0);
  if (filter === "limit") return summary.items.filter((w) => w.limits > 0);
  return summary.items;
}

export function comboSummaryText(s: ComboSummary): string {
  return `${s.comboLabel} · 공개 ${s.total}곳 중 자료 충돌 ${s.conflict}곳 · 이용 제한 ${s.limit}곳${s.both > 0 ? `(두 가지 함께 ${s.both}곳)` : ""} · 추가 확인만 ${s.checkOnly}곳`;
}

/** 홈 상단 경고 한 줄 — 충돌과 제한이 겹치는 곳이 있으면 숫자 옆에 함께 표시한다 (v1.6.1 P0-3). */
export function comboWarnLine(s: ComboSummary): string {
  return `공개 ${s.total}곳 중 자료 충돌 ${s.conflict}곳 · 이용 제한 ${s.limit}곳${s.both > 0 ? `(두 가지 함께 ${s.both}곳)` : ""} · 추가 확인만 ${s.checkOnly}곳`;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

/** 목록 항목 HTML — 서버(Astro)와 브라우저가 같은 문자열을 쓴다 */
export function comboListHtml(
  summary: ComboSummary,
  filter: ListFilter,
  currentSlug: string,
  locations: Record<string, string>,
): string {
  const items = filterComboItems(summary, filter);
  if (items.length === 0) {
    return `<li class="combo-place combo-place__empty">이 필터에 해당하는 곳이 없어요. ‘전체’로 돌아가면 ${summary.total}곳을 모두 볼 수 있어요.</li>`;
  }
  return items
    .map((w) => {
      const cur = w.slug === currentSlug ? ' aria-current="true"' : "";
      const loc = locations[w.slug] ?? "";
      return (
        `<li class="combo-place combo-place--${w.kind}">` +
        `<button type="button" class="combo-place__btn" data-select-place="${esc(w.slug)}" data-warn-kind="${w.kind}"${cur}>` +
        `<span class="combo-place__name">${esc(w.name)}</span>` +
        (loc ? `<span class="combo-place__loc">${esc(loc)}</span>` : "") +
        `<span class="combo-place__badge combo-place__badge--${w.kind}">${esc(w.badge)}</span>` +
        `</button></li>`
      );
    })
    .join("");
}

/** 210개 조합 전체의 우선 경고 분포 — 대조 결과 요약(/findings)에 쓴다 */
export type ComboDistribution = {
  total: number;
  conflict: number;
  limit: number;
  both: number;
  /** 충돌 또는 제한이 하나라도 있는 조합 = conflict + limit - both */
  flagged: number;
  /** flagged / total 비율(%). 소수 첫째 자리까지 */
  flaggedPct: number;
  checkOnly: number;
  ok: number;
};

export function comboDistribution(places: FamilyPlace[], names: Record<string, string>): ComboDistribution {
  let conflict = 0;
  let limit = 0;
  let both = 0;
  let checkOnly = 0;
  let ok = 0;
  for (const combo of FAMILY_COMBOS) {
    const s = comboWarnings(places, combo.companions, names);
    conflict += s.conflict;
    limit += s.limit;
    both += s.items.filter((w) => w.conflicts > 0 && w.limits > 0).length;
    checkOnly += s.checkOnly;
    ok += s.ok;
  }
  const total = places.length * FAMILY_COMBOS.length;
  const flagged = conflict + limit - both;
  return { total, conflict, limit, both, flagged, flaggedPct: Math.round((flagged / total) * 1000) / 10, checkOnly, ok };
}

/** 조건 바꿔 보기 토글의 실효 범위 — 210개 조합에서 실제로 문제를 해결하는 조합 수 */
export type ToggleEffectSummary = {
  places: number;
  combos: number;
  rental: { combos: number; resolved: number };
  dog: { combos: number; resolved: number };
  weather: { combos: number; resolved: number; placeSlugs: string[] };
};

export function toggleEffectSummary(places: FamilyPlace[]): ToggleEffectSummary {
  let rentalCombos = 0;
  let rentalResolved = 0;
  let dogCombos = 0;
  let dogResolved = 0;
  let weatherCombos = 0;
  let weatherResolved = 0;
  const weatherSlugs: string[] = [];
  for (const combo of FAMILY_COMBOS) {
    for (const fp of places) {
      const view = computeFamilyPlan(fp, combo.companions, DEFAULT_PLAN);
      if (view.toggles.some((t) => t.id === "rental")) {
        rentalCombos++;
        if (computeFamilyPlan(fp, combo.companions, { ...DEFAULT_PLAN, rental: "own" }).resolved.length > 0) rentalResolved++;
      }
      if (view.toggles.some((t) => t.id === "weather")) {
        weatherCombos++;
        if (!weatherSlugs.includes(fp.slug)) weatherSlugs.push(fp.slug);
        if (computeFamilyPlan(fp, combo.companions, { ...DEFAULT_PLAN, weather: "sunny" }).resolved.length > 0) weatherResolved++;
      }
      // 반려견 미동행: 반려견과 다른 동행을 함께 고른 조합에서만 반려견을 뺄 수 있다
      if (combo.companions.includes("dog") && combo.companions.length > 1) {
        dogCombos++;
        const t = withCompanionToggled(combo.companions, DEFAULT_PLAN, "dog");
        if (computeFamilyPlan(fp, t.companions, t.plan).resolved.length > 0) dogResolved++;
      }
    }
  }
  return {
    places: places.length,
    combos: places.length * FAMILY_COMBOS.length,
    rental: { combos: rentalCombos, resolved: rentalResolved },
    dog: { combos: dogCombos, resolved: dogResolved },
    weather: { combos: weatherCombos, resolved: weatherResolved, placeSlugs: weatherSlugs },
  };
}
