/**
 * v1.6.1 (2026-12-31) P0-1 — 복수 동행·조건 변경을 반영한 「출발 전 한마디」 문의 문장.
 *
 * v1.6까지는 승차권·문의 문장이 마지막에 누른 동행 하나의 템플릿(`assessments[c].inquiry`)을
 * 그대로 썼다. 그래서 휠체어+유모차를 함께 고르고 '직접 준비'로 바꿔도
 *   · 문의 문장에 유모차만 남고
 *   · 이미 해결된 '유모차 대여' 질문이 다시 들어가고
 *   · 상세 링크가 ?with=stroller 로 되돌아갔다.
 *
 * 이 모듈은 화면의 '가족 전체 확인 결과'(family.ts `familyPlanDetail`)와 똑같은 계산으로
 * 지금 남은 문제(`issues`)에 해당하는 질문만 골라 하나의 문장으로 묶는다.
 *  - 해결된 문제(직접 준비·반려견 미동행·맑은 날 전환)의 질문은 넣지 않는다.
 *  - 선택한 모든 동행의 미해결 조건을 모두 넣는다.
 *  - 문장 조각은 inquiry.ts 의 기존 템플릿 문장을 그대로 재사용하고, 대표 사례의 사실 문장만
 *    conflicts.ts 의 검수 원문에 근거해 따로 둔다 (지어낸 내용 0).
 */
import type { Companion, Evidence } from "./types";
import {
  FAMILY_LABEL,
  familyPlanDetail,
  type FamilyIssue,
  type FamilyPlace,
  type FamilyPlanDetail,
  type PlanState,
} from "./family";
import {
  askHead,
  dogQuestion,
  strollerMoveQuestion,
  strollerRentalQuestion,
  wheelchairMoveQuestions,
} from "./inquiry";

const SUBJECT: Record<Companion, string> = {
  wheelchair: "휠체어를 이용하는 가족",
  stroller: "유모차를 사용하는 아이",
  dog: "반려견",
};

/** 앞말에 받침이 있는지 (은/는 · 이/가 · 과/와 고르기) */
function hasBatchim(word: string): boolean {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}

/** ["A","B"] → "A와 B" / ["A","B","C"] → "A, B와 C" */
function combineWithAnd(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  const prev = items[items.length - 2];
  const connector = hasBatchim(prev) ? "과 " : "와 ";
  return `${items.slice(0, -1).join(", ")}${connector}${items[items.length - 1]}`;
}

function comboHead(selection: Companion[], stay: boolean): string {
  const verb: "방문" | "숙박" = stay ? "숙박" : "방문";
  if (selection.length === 1) return askHead(selection[0], verb);
  const items = selection.map((c) => SUBJECT[c]);
  const last = items[items.length - 1];
  return `안녕하세요. ${combineWithAnd(items)}${hasBatchim(last) ? "이" : "가"} 함께 ${verb}하려고 합니다.`;
}

function isRentalIssue(i: FamilyIssue): boolean {
  return i.fix === "rental" || i.id === `rental:${i.companion}`;
}

function isNursingIssue(i: FamilyIssue): boolean {
  return i.companion === "stroller" && (i.text.includes("수유실") || i.short.includes("수유실"));
}

/** 전문가 검수(conflicts.ts)에서 공식 안내로 확인된 반려견 조건 — 템플릿 질문 대신 그 사례를 직접 묻는다. */
export const DOG_CONFLICT_QUESTIONS: Record<string, string> = {
  "korean-folk-village-dog":
    "반려동물은 입장할 수 없다고 안내되어 있는데, 안내견 외에 함께 들어갈 수 있는 예외가 있는지 궁금합니다.",
  "lotte-resort-sokcho-dog":
    "반려견 동반 입실이 불가하다고 안내되어 있는데, 반려견과 함께 묵을 수 있는 객실이나 예외 조건이 있는지 궁금합니다.",
  "daecheon-beach-petbeach":
    "일반 해변 구역에서는 반려견이 물에 들어갈 수 없고, 지정된 펫비치 구역에서만 해수욕할 수 있다고 안내되어 있습니다. 2026년 펫비치 운영 기간(7월 24일~8월 9일)은 끝났는데, 방문 예정일에 펫비치를 운영하는지와 안내소 등록 절차, 필요한 안전장비를 알려주실 수 있을까요?",
  "songdo-beach-busan-dog":
    "반려견 동반이 가능한지(전 구역 가능인지, 동반 불가인지) 운영기관에 확인해 주실 수 있을까요?",
};

/** '직접 준비'로 바꿔 해결된 동행이 있으면 가져간다는 사실을 한 문장으로 밝힌다. */
function rentalStatement(detail: FamilyPlanDetail): string | null {
  if (!(detail.avail.rental && detail.plan.rental === "own")) return null;
  const comps = detail.selection.filter(
    (c) => c !== "dog" && detail.baselineIssues.some((i) => i.companion === c && isRentalIssue(i)),
  );
  if (comps.length === 0) return null;
  const labels = comps.map((c) => FAMILY_LABEL[c]);
  const last = labels[labels.length - 1];
  return `${combineWithAnd(labels)}${hasBatchim(last) ? "은" : "는"} 직접 가져갑니다.`;
}

type RawQuestion = { text: string; companion?: Companion };

function unansweredQuestions(detail: FamilyPlanDetail, fp: FamilyPlace, areas: string): RawQuestion[] {
  const qs: RawQuestion[] = [];
  // familyInquiry 가 읽는 필드는 FamilyEvidence 에 모두 들어 있다 (entrance·approachRoute·strollerRental·petAllowed·petConditions)
  const ev = fp.evidence as Evidence;

  for (const c of detail.selection) {
    const mine = detail.issues.filter((i) => i.companion === c);
    if (mine.length === 0) continue;

    if (c === "wheelchair") {
      // 대여 질문은 아래에서 한 번만 합쳐 묻는다
      if (mine.some((i) => !isRentalIssue(i))) qs.push(...wheelchairMoveQuestions(ev, areas).map((text) => ({ text, companion: c })));
    } else if (c === "stroller") {
      const nodata = mine.some((i) => i.id.startsWith("nodata:"));
      if (nodata) {
        // 유모차 자료 자체가 없는 곳 — 이동 통행과 수유실을 함께 묻는다 (기존 템플릿과 같은 범위)
        qs.push({ text: strollerMoveQuestion(areas), companion: c });
        qs.push({ text: "수유실이 있는지 궁금합니다.", companion: c });
      } else {
        if (mine.some((i) => !isRentalIssue(i) && !isNursingIssue(i))) qs.push({ text: strollerMoveQuestion(areas), companion: c });
        if (mine.some(isNursingIssue)) qs.push({ text: "수유실이 있는지 궁금합니다.", companion: c });
      }
    } else {
      const conflict = mine.find((i) => i.id.startsWith("conflict:"));
      const caseId = conflict ? /^conflict:(.+):(?:wheelchair|stroller|dog)$/.exec(conflict.id)?.[1] : undefined;
      if (caseId && DOG_CONFLICT_QUESTIONS[caseId]) qs.push({ text: DOG_CONFLICT_QUESTIONS[caseId], companion: c });
      else qs.push({ text: dogQuestion(ev, fp.venue).text, companion: c });
    }
  }

  // 대여 질문 — 지금 계획에서 대여 문제가 아직 남은 동행만 묻는다. '직접 준비'면 여기까지 오지 않는다.
  const rentalComps = detail.selection.filter(
    (c) => c !== "dog" && detail.issues.some((i) => i.companion === c && isRentalIssue(i)),
  );
  if (rentalComps.length === 1) {
    const c = rentalComps[0];
    if (c === "wheelchair") qs.push({ text: "휠체어 대여도 가능한지 궁금합니다.", companion: c });
    else qs.push({ text: strollerRentalQuestion(ev) ?? "방문 예정일에도 유모차를 대여할 수 있을까요?", companion: c });
  } else if (rentalComps.length > 1) {
    qs.push({ text: "휠체어와 유모차 대여가 가능한지 궁금합니다." });
  }

  // 같은 문장이 두 번 들어가지 않게 순서를 지켜 중복만 제거한다
  return qs.filter((v, i, a) => v.text.length > 0 && a.findIndex((x) => x.text === v.text) === i);
}

/** 질문 문장 하나를 가리키는 안정적인 짧은 ID — 준비표 체크(localStorage)와 문의 문장 제외에 함께 쓴다. */
export function inquiryQuestionId(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return `q${Math.abs(h).toString(36)}`;
}

export type FamilyInquiryQuestion = { id: string; text: string; companion?: Companion };
export type FamilyInquiryParts = {
  head: string;
  statement: string | null;
  questions: FamilyInquiryQuestion[];
};

/** 「출발 전 한마디」 문의 문장을 머리말 · 직접 가져간다는 문장 · 질문 목록으로 나눠 돌려준다 (v1.7 준비표가 질문별로 체크한다). */
export function familyInquiryParts(fp: FamilyPlace, selectionInput: Companion[], planInput: PlanState): FamilyInquiryParts {
  const detail = familyPlanDetail(fp, selectionInput, planInput);
  const stay = Boolean(fp.venue?.stay);
  const areas = fp.venue?.areas ?? "주요 이용 구역";
  const head = comboHead(detail.selection, stay);
  const statement = rentalStatement(detail);
  const questions = unansweredQuestions(detail, fp, areas).map((q) => ({ id: inquiryQuestionId(q.text), text: q.text, companion: q.companion }));
  return { head, statement, questions };
}

/** 질문 목록에서 제외할 ID(사용자가 ‘직접 확인함’으로 체크한 질문)를 뺀 문의 문장을 만든다. */
export function joinFamilyInquiry(parts: FamilyInquiryParts, excludeQuestionIds: string[] = []): string {
  const questions = parts.questions.filter((q) => !excludeQuestionIds.includes(q.id)).map((q) => q.text);
  const out = [parts.head, ...(parts.statement ? [parts.statement] : []), ...questions];
  if (questions.length === 0) {
    out.push("확인된 범위 안에서 추가로 확인할 조건은 없어, 방문 전에 최신 운영 안내만 다시 확인하고 싶습니다.");
  }
  return out.join(" ");
}

/** 선택한 동행 전체·현재 계획 기준의 「출발 전 한마디」 문의 문장 */
export function buildFamilyInquiry(fp: FamilyPlace, selectionInput: Companion[], planInput: PlanState): string {
  return joinFamilyInquiry(familyInquiryParts(fp, selectionInput, planInput));
}
