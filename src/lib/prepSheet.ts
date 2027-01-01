/**
 * v1.7 (2027-01-02) P0-1 — 「우리 가족 출발 준비표」.
 *
 * 기존 가족 계산(family.ts `familyPlanDetail`)과 「출발 전 한마디」(familyInquiry.ts) 결과를
 * 세 영역으로 나눠 체크리스트로 만든다.
 *   ① 직접 가져갈 준비물  — 자료 차이·대여 문제로 직접 챙겨야 하는 것
 *   ② 변경할 계획        — 조건을 바꾸면 사라지는 문제(현장 대여→직접 준비, 비 오는 날, 반려견 미동행 등)
 *   ③ 출발 전 확인할 질문 — 지금 남은 ‘출발 전 한마디’ 질문
 *
 * 상태 구분을 섞지 않는다.
 *   · 근거 상태(basis): 공식 자료 확인 / 공공자료 기준 / 미확인
 *   · 내가 체크한 상태: 내가 준비함(준비물) / 계획 바꿈(변경) / 직접 확인함(질문)
 * 사용자가 체크했다고 시설 이용 가능성이 공식 확인된 것으로 처리하지 않는다.
 * 새로 지어낸 사실은 없다 — 모두 기존 데이터·검수 원문·문의 문장에서만 파생한다.
 */
import type { Companion } from "./types";
import {
  DEFAULT_PLAN,
  FAMILY_LABEL,
  comboKey,
  comboLabel,
  familyPlanDetail,
  type FamilyIssue,
  type FamilyPlace,
  type PlanState,
} from "./family";
import { conflictById } from "./conflicts";
import { familyInquiryParts, joinFamilyInquiry } from "./familyInquiry";

export type PrepCategory = "bring" | "change" | "ask";
export const PREP_CATEGORY_ORDER: PrepCategory[] = ["bring", "change", "ask"];
export const PREP_CATEGORY_LABEL: Record<PrepCategory, string> = {
  bring: "직접 가져갈 준비물",
  change: "변경할 계획",
  ask: "출발 전 확인할 질문",
};
export const PREP_CATEGORY_EMPTY: Record<PrepCategory, string> = {
  bring: "지금 동행·계획에서 따로 직접 가져갈 준비물은 없어요.",
  change: "지금 동행·계획에서 바꿀 항목은 없어요.",
  ask: "지금 남은 확인 질문은 없어요.",
};

/** 근거 상태 — 자료가 무엇을 말하는지 */
export type PrepBasis = "official" | "public" | "unconfirmed";
export const PREP_BASIS_LABEL: Record<PrepBasis, string> = {
  official: "공식 자료 확인",
  public: "공공자료 기준",
  unconfirmed: "미확인",
};

/** 사용자가 체크했을 때의 내 상태 — 시설 이용 가능 여부가 아니다 */
export const PREP_DONE_LABEL: Record<PrepCategory, string> = {
  bring: "내가 준비함",
  change: "계획 바꿈",
  ask: "직접 확인함",
};
export const PREP_TODO_LABEL: Record<PrepCategory, string> = {
  bring: "준비 전",
  change: "바꾸기 전",
  ask: "확인 전",
};
export const PREP_STATUS_NOTE =
  "체크 표시는 내가 한 일을 적어 두는 것이고, 시설 이용이 공식 확인되는 것은 아니에요.";

export type PrepItem = {
  id: string;
  category: PrepCategory;
  title: string;
  detail: string;
  basis: PrepBasis;
  basisLabel: string;
  companion?: Companion;
  done: boolean;
  /** 체크했을 때 보여 줄 내 상태 라벨 (체크 전이면 null) */
  doneLabel: string | null;
  /** 체크 전에 보여 줄 상태 라벨 */
  todoLabel: string;
};

export type PrepCategoryView = { key: PrepCategory; label: string; empty: string; items: PrepItem[] };

export type PrepSheet = {
  slug: string;
  placeName: string;
  comboKey: string;
  comboLabel: string;
  version: string;
  visitDate: string;
  categories: PrepCategoryView[];
  counts: { total: number; done: number; remaining: number };
  /** 지금 남은 질문 전체로 만든 문의 문장(체크한 질문 제외) */
  inquiry: string;
  /** 체크한 질문을 뺀, 복사할 문의 문장 */
  remainingInquiry: string;
  excludedQuestionIds: string[];
};

type BaseItem = Omit<PrepItem, "done" | "doneLabel" | "todoLabel" | "basisLabel">;

function shortHash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}

function isRentalConflict(i: FamilyIssue): boolean {
  return i.severity === "conflict" && i.fix === "rental";
}

function ownThingLabel(c: Companion): string {
  return c === "wheelchair" ? "개인 휠체어" : "개인 유모차";
}

/** 체크 여부와 무관한 준비 항목 목록 (현재 동행·계획 기준) */
export function basePrepItems(fp: FamilyPlace, selectionInput: Companion[], planInput: PlanState): BaseItem[] {
  const detail = familyPlanDetail(fp, selectionInput, planInput);
  const selection = detail.selection;
  const plan = detail.plan;
  const items: BaseItem[] = [];
  const seen = new Set<string>();
  const push = (it: BaseItem) => {
    if (seen.has(it.id)) return;
    seen.add(it.id);
    items.push(it);
  };

  // ── ① 직접 가져갈 준비물 + ② 대여 관련 변경할 계획 ──
  for (const c of selection) {
    if (c === "dog") continue;
    const baseline = detail.baselineIssues.filter((i) => i.companion === c);
    const current = detail.issues.filter((i) => i.companion === c);

    // 공식 안내·공공자료 차이로 ‘직접 준비’가 필요한 동행 (자료가 공식 안내로 확인됨)
    const rentalConflict = baseline.find(isRentalConflict);
    if (rentalConflict) {
      const caseId = rentalConflict.id.split(":")[1];
      push({
        id: `bring:${c}:${caseId}`,
        category: "bring",
        title: `${ownThingLabel(c)} 준비`,
        detail: `${rentalConflict.text}. ${rentalConflict.fixNote ?? "직접 준비하면 현장 대여 문제가 사라져요."}`,
        basis: "official",
        companion: c,
      });
      // 아직 현장 대여를 계획 중이면 ‘계획 바꾸기’ 항목으로 남는다. 직접 준비로 바꾸면 이 항목은 사라진다.
      if (plan.rental === "site" && current.some((i) => i.id === rentalConflict.id)) {
        push({
          id: `change:${c}:${caseId}:rental`,
          category: "change",
          title: "현장 대여 대신 직접 준비로 계획 바꾸기",
          detail: `${FAMILY_LABEL[c]}: ${rentalConflict.fixNote ?? "직접 준비하면 현장 대여 문제가 사라져요."}`,
          basis: "official",
          companion: c,
        });
      }
    }

    // 대여 가능 여부 자체가 공공자료에 없는 동행 — ‘직접 준비’를 골랐을 때만 준비물로 올린다.
    const rentalUnknown = baseline.find((i) => i.id === `rental:${c}`);
    if (rentalUnknown && plan.rental === "own") {
      push({
        id: `bring:${c}:own`,
        category: "bring",
        title: `${ownThingLabel(c)} 준비`,
        detail: `${rentalUnknown.text} ${rentalUnknown.fixNote ?? ""}`.trim(),
        basis: "unconfirmed",
        companion: c,
      });
    }
  }

  // ── ② 변경할 계획 — 지금 남아 있는 문제 중 조건 변경으로 풀리는 것 ──
  for (const i of detail.issues) {
    const c = i.companion;
    if (isRentalConflict(i)) continue; // 위에서 따로 처리
    if (i.severity === "conflict") {
      const caseId = i.id.split(":")[1];
      const cs = conflictById(caseId);
      const fix = cs?.fixByCompanion?.[c];
      if (fix === "weather") {
        push({
          id: `change:${c}:${caseId}:weather`,
          category: "change",
          title: "맑은 날 야외 중심으로 계획 바꾸기",
          detail: `${i.text}. ${i.fixNote ?? ""}`.trim(),
          basis: "official",
          companion: c,
        });
      } else if (fix === "dog") {
        push({
          id: `change:${c}:${caseId}:dog`,
          category: "change",
          title: "반려견 없이 가는 계획으로 바꾸기 (또는 다른 장소)",
          detail: `${i.text}. ${i.fixNote ?? ""}`.trim(),
          basis: "official",
          companion: c,
        });
      } else {
        push({
          id: `change:${c}:${caseId}:plan`,
          category: "change",
          title: "방문 계획 다시 검토하기",
          detail: `${i.text}. ${cs?.action ?? ""}`.trim(),
          basis: "official",
          companion: c,
        });
      }
    } else if (i.severity === "limit") {
      const dogWithout = c === "dog" && (i.fixNote ?? "").includes("없이 가는 계획");
      push({
        id: `change:limit:${c}:${shortHash(i.short)}`,
        category: "change",
        title: dogWithout ? "반려견 없이 가는 계획으로 바꾸기 (또는 다른 장소)" : `‘${i.short}’에 맞게 계획 바꾸기`,
        detail: `${i.text}${i.fixNote ? ` ${i.fixNote}` : ""}`.trim(),
        basis: "public",
        companion: c,
      });
    }
  }

  // ── ③ 출발 전 확인할 질문 — 지금 남은 「출발 전 한마디」 질문 ──
  const parts = familyInquiryParts(fp, selection, plan);
  for (const q of parts.questions) {
    push({
      id: `ask:${q.id}`,
      category: "ask",
      title: q.text,
      detail: "전화·예약처에 이 문장을 그대로 물어보세요. 확인하기 전까지는 ‘미확인’이에요.",
      basis: "unconfirmed",
      companion: q.companion,
    });
  }

  return items;
}

export function computePrepSheet(
  fp: FamilyPlace,
  selectionInput: Companion[],
  planInput: PlanState,
  opts: { checks?: Record<string, true>; visitDate?: string; version: string },
): PrepSheet {
  const detail = familyPlanDetail(fp, selectionInput, planInput);
  const base = basePrepItems(fp, selectionInput, planInput);
  const checks = opts.checks ?? {};
  const items: PrepItem[] = base.map((b) => {
    const done = checks[b.id] === true;
    return {
      ...b,
      basisLabel: PREP_BASIS_LABEL[b.basis],
      done,
      doneLabel: done ? PREP_DONE_LABEL[b.category] : null,
      todoLabel: PREP_TODO_LABEL[b.category],
    };
  });

  const categories: PrepCategoryView[] = PREP_CATEGORY_ORDER.map((key) => ({
    key,
    label: PREP_CATEGORY_LABEL[key],
    empty: PREP_CATEGORY_EMPTY[key],
    items: items.filter((i) => i.category === key),
  }));

  const doneIds = items.filter((i) => i.done).map((i) => i.id);
  const excludedQuestionIds = items
    .filter((i) => i.category === "ask" && i.done)
    .map((i) => i.id.replace(/^ask:/, ""));
  const parts = familyInquiryParts(fp, detail.selection, detail.plan);
  const remainingInquiry = joinFamilyInquiry(parts, excludedQuestionIds);
  const done = items.filter((i) => i.done).length;

  return {
    slug: fp.slug,
    placeName: fp.name,
    comboKey: comboKey(detail.selection),
    comboLabel: comboLabel(detail.selection),
    version: opts.version,
    visitDate: opts.visitDate ?? "",
    categories,
    counts: { total: items.length, done, remaining: items.length - done },
    inquiry: joinFamilyInquiry(parts),
    remainingInquiry,
    excludedQuestionIds,
  };
}

export function escPrep(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

const PREP_CHECK_SVG =
  '<svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7"/></svg>';

/** 준비표 본문 HTML — 서버(Astro)와 브라우저가 같은 문자열을 쓴다 */
export function prepSheetHtml(sheet: PrepSheet): string {
  const cats = sheet.categories.map((cat) => {
    const list = cat.items.map((it) => (
      `<li class="prep-item${it.done ? " prep-item--done" : ""}" data-prep-item="${escPrep(it.id)}" data-category="${it.category}">` +
      `<button type="button" class="prep-check" role="checkbox" aria-checked="${it.done ? "true" : "false"}" data-prep-check="${escPrep(it.id)}">` +
      `<span class="prep-check__box" aria-hidden="true">${it.done ? PREP_CHECK_SVG : ""}</span>` +
      `<span class="prep-item__body">` +
      `<span class="prep-item__title">${escPrep(it.title)}</span>` +
      `<span class="prep-item__detail small">${escPrep(it.detail)}</span>` +
      `<span class="prep-item__states">` +
      `<span class="prep-state prep-state--${it.basis}" data-prep-basis>${escPrep(it.basisLabel)}</span>` +
      (it.done
        ? `<span class="prep-state prep-state--done" data-prep-done>${escPrep(it.doneLabel ?? PREP_DONE_LABEL[it.category])}</span>`
        : `<span class="prep-state prep-state--todo" data-prep-todo>${escPrep(it.todoLabel)}</span>`) +
      `</span></span></button></li>`
    )).join("");
    return (
      `<section class="prep-cat prep-cat--${cat.key}" aria-labelledby="prep-cat-${cat.key}">` +
      `<h3 class="prep-cat__title" id="prep-cat-${cat.key}">${escPrep(cat.label)} <span class="prep-cat__count" data-prep-cat-count="${cat.key}">${cat.items.length}</span></h3>` +
      (cat.items.length
        ? `<ul class="prep-list" data-prep-list="${cat.key}">${list}</ul>`
        : `<p class="small prep-cat__empty" data-prep-empty="${cat.key}">${escPrep(cat.empty)}</p>`) +
      `</section>`
    );
  }).join("");

  return (
    `<div class="prep__head">` +
    `<h2 id="prep-heading" tabindex="-1">우리 가족 출발 준비표</h2>` +
    `<p class="prep__place" data-prep-place><strong>${escPrep(sheet.placeName)}</strong> · ${escPrep(sheet.comboLabel)}</p>` +
    `<p class="prep__summary" data-prep-summary aria-live="polite">${sheet.counts.done}개 완료 · ${sheet.counts.remaining}개 남음</p>` +
    `<p class="prep__note small">${escPrep(PREP_STATUS_NOTE)}</p>` +
    `</div>` +
    `<div class="prep__cats">${cats}</div>` +
    `<div class="prep__actions">` +
    `<button type="button" class="primary" data-prep-copy>남은 질문만 복사하기</button>` +
    `<div class="prep__visit">` +
    `<label for="prep-visit-date">방문 예정일 (선택)</label>` +
    `<input type="date" id="prep-visit-date" data-prep-date value="${escPrep(sheet.visitDate)}" />` +
    `<button type="button" class="btn-secondary" data-prep-ics>전날 일정에 담기 (.ics)</button>` +
    `</div>` +
    `<p class="copy-status" role="status" aria-live="polite" data-prep-status></p>` +
    `</div>`
  );
}

/** 저장된 체크 중 지금 준비표에 실제로 있는 항목만 남긴다 — 장소·동행이 바뀌면 관계없는 체크는 버린다. */
export function filterChecksForSheet(checksInput: Record<string, true> | undefined, fp: FamilyPlace, selection: Companion[], plan: PlanState): Record<string, true> {
  const valid = new Set(basePrepItems(fp, selection, plan).map((i) => i.id));
  const out: Record<string, true> = {};
  for (const [k, v] of Object.entries(checksInput ?? {})) if (v === true && valid.has(k)) out[k] = true;
  return out;
}

export { DEFAULT_PLAN };
