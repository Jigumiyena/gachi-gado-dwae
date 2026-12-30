import snapshotJson from "../../data/release/snapshot.json";
import questionsJson from "../../data/release/questions.json";
import placesJson from "../../data/release/places.json";
import categoriesJson from "../../data/release/categories.json";
import findingsJson from "../../data/release/findings.json";
import { categoryPath, placePath, questionUrl } from "./links";
import type {
  Badge,
  CategoryRecord,
  Companion,
  Finding,
  Place,
  QuestionRecord,
  Snapshot,
} from "./types";

export const snapshot = snapshotJson as unknown as Snapshot;
export const questions = questionsJson as unknown as QuestionRecord[];
export const places = placesJson as unknown as Place[];
export const categories = categoriesJson as unknown as CategoryRecord[];
export const findings = (findingsJson as unknown as { findings: Finding[] }).findings;

export const placeBySlug = new Map(places.map((p) => [p.slug, p]));
export const questionBySlug = new Map(questions.map((q) => [q.slug, q]));
export const categoryByKey = new Map(categories.map((c) => [c.key, c]));

/** 홈 첫 화면 기본 장소: 부모님 모시고 가기 좋은 가족 리조트 질문에서 두 질문에 등장한 곳 */
export const DEFAULT_SLUG = "lotte-resort-sokcho";
/** 반려견 동반 자료가 실제로 있는 첫 후보 */
export const DEFAULT_DOG_SLUG = "seoul-botanic-park";

/** 동행별로 이 장소에 판정 근거가 있는지 (목록 정렬용) */
export function hasCompanionData(p: Place, c: Companion): boolean {
  if (c === "dog") return p.evidence.petAllowed.state !== "unknown";
  if (c === "stroller") {
    return p.evidence.strollerRental.state !== "unknown" || p.evidence.nursingRoom.state !== "unknown";
  }
  return p.evidence.entrance.state !== "unknown" || p.evidence.approachRoute.state !== "unknown";
}

const badgeRank: Record<string, number> = { confirmed: 0, partial: 1, unknown: 2, restricted: 3 };

export function placesForCompanion(c: Companion): Place[] {
  return [...places]
    .filter((p) => hasCompanionData(p, c))
    .sort((a, b) => {
      const r = (badgeRank[a.assessments[c].badge] ?? 9) - (badgeRank[b.assessments[c].badge] ?? 9);
      if (r !== 0) return r;
      const br = (a.genrank.bestRank ?? 9) - (b.genrank.bestRank ?? 9);
      if (br !== 0) return br;
      return b.genrank.mentionCount - a.genrank.mentionCount || a.name.localeCompare(b.name, "ko");
    });
}

/** 검색 노출용: 모든 장소의 고유 title/description (GPT 86회차 13-9) */
export function placeTitle(p: Place): string {
  return `${p.name} 휠체어 접근·유모차·반려견 동반 안내 | 같이 가도 돼?`;
}

export function placeDescription(p: Place): string {
  const base = `${p.name}의 공개된 출입구·접근로·편의시설 안내와 동행별 추가 확인 사항을 정리했습니다. 한국관광공사 자료 기준이며 방문 전 문의 문장을 제공합니다.`;
  const tail = ` ${weekLabel(snapshot.weekStart)} GenRank.com 측정 · 동행별 판정은 자체 기준.`;
  return (base + tail).slice(0, 158);
}

/** "2026-12-20" → "2026년 12월 20일" */
export function weekLabel(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`;
}

export function weekShort(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[2])}월 ${Number(m[3])}일`;
}

/** 질문·카테고리·장소로 가는 내부 링크에 현재 동행(?with=)을 유지한다. */
export function withCompanion(link: string, c: string): string {
  const sep = link.includes("?") ? "&" : "?";
  return `${link}${sep}with=${encodeURIComponent(c)}`;
}

export function primaryQuestionUrl(p: Place): string {
  const firstMention = p.genrank.questionMentions[0];
  return firstMention ? questionUrl(firstMention.questionSlug) : "https://www.genrank.com/ko-kr";
}

export function placeCategory(p: Place): CategoryRecord | undefined {
  for (const m of p.genrank.questionMentions) {
    const q = questionBySlug.get(m.questionSlug);
    if (!q) continue;
    const cat = q.categories.map((k) => categoryByKey.get(k)).find(Boolean);
    if (cat) return cat;
  }
  return undefined;
}

export function placeDetailLink(p: Place, c: string): string {
  return withCompanion(placePath(p.slug), c);
}

export function placeCategoryLink(p: Place, c: string): string {
  const cat = placeCategory(p);
  return cat ? withCompanion(categoryPath(cat.key), c) : "";
}

export const defaultPlaceForCompanion: Record<Companion, string> = {
  wheelchair: DEFAULT_SLUG,
  stroller: DEFAULT_SLUG,
  dog: DEFAULT_DOG_SLUG,
};

function findingById(id: string): Finding {
  return findings.find((f) => f.id === id)!;
}

/** 홈 요약 문장 (동행별) — GPT 87회차 §11-7·§11-8 권장 문안 · 휠체어 첫 문구는 GPT 88회차 질문 7 권장 문구로 보완 (v1.2). */
export function homeSummary(c: Companion): string {
  const entrance = findingById("entrance-coverage");
  const strollerGap = findingById("stroller-rental-gap");
  const pet = findingById("pet-conditions");
  if (c === "wheelchair") {
    // "대조했어요"로 작품의 데이터 결합 방식을 첫 화면에서 바로 보여 준다 (GPT 88회차 P1-3).
    return `AI가 추천한 국내 여행지 후보 ${entrance.denominator}곳을 공공자료와 대조했어요. 출입구 안내를 확인한 곳은 ${entrance.numerator}곳이에요.`;
  }
  if (c === "stroller") {
    return `공개 여행지 ${places.length}곳 중 ${strollerGap.denominator}곳에 유모차 대여 안내가 있어요. 입구부터 주요 구역까지 유모차로 이동할 수 있는지는 별도 확인이 필요해요.`;
  }
  return `AI 답변에 나온 국내 여행지 후보 ${entrance.denominator}곳 중 ${pet.denominator}곳에서 반려견 동반 자료를 찾았어요. 자료가 확인된 ${pet.denominator}곳 모두 이용 구역이나 동반 조건이 따로 있어요.`;
}

/**
 * 동행별 목록 페이지 요약 문장 — 출입구 안내 26곳과 접근로 포함 29곳을 "이 중"으로 이어 붙이지 않고
 * 두 수치의 포함 관계를 문장으로 분리한다 (GPT 87회차 P0-D).
 * 유모차 문장은 GPT 88회차 질문 5 권장안(대여 18곳 + 수유실 1곳 = 19곳, 통행 조건은 추가 확인)으로 정리 (v1.2).
 */
export function companionListSummary(c: Companion): string {
  const list = placesForCompanion(c);
  const entrance = findingById("entrance-coverage");
  const strollerGap = findingById("stroller-rental-gap");
  const pet = findingById("pet-conditions");
  if (c === "wheelchair") {
    const approachOnly = list.length - entrance.numerator;
    return `국내 여행지 후보 ${entrance.denominator}곳 중 ${entrance.numerator}곳에서 출입구 안내를 찾았어요. 접근로 안내만 있는 ${approachOnly}곳까지 포함하면 아래에서 ${list.length}곳의 이동 정보를 살펴볼 수 있어요.`;
  }
  if (c === "stroller") {
    const rentalCount = places.filter((p) => p.evidence.strollerRental.state === "yes").length;
    const nursingOnly = list.length - rentalCount;
    const collected = nursingOnly > 0
      ? `공개 여행지 ${places.length}곳 중 유모차 대여 안내가 있는 ${strollerGap.denominator}곳과 수유실 안내가 있는 ${nursingOnly}곳을 모았어요.`
      : `공개 여행지 ${places.length}곳 중 유모차 대여 안내가 있는 ${strollerGap.denominator}곳을 모았어요.`;
    return `${collected} 아래 ${list.length}곳 모두 입구부터 주요 구역까지의 유모차 통행 조건은 추가 확인이 필요해요.`;
  }
  return `국내 여행지 후보 ${entrance.denominator}곳 중 반려견 동반 자료가 확인된 곳은 ${pet.denominator}곳이에요. 자료가 확인된 ${pet.denominator}곳 모두 이용 구역이나 조건이 따로 적혀 있었어요.`;
}

/**
 * 동행별 목록 상단 칩의 분모 안내 — 칩 숫자가 '전체 공개 장소 30곳'이 아니라
 * '이 목록에 실린 N곳' 기준임을 명시한다 (GPT 88회차 질문 5 · P1-3).
 */
export type CompanionListMeta = {
  listCount: number;
  excludedCount: number;
  excludedReason: string;
  counts: Record<Badge, number>;
};

export function companionListMeta(c: Companion): CompanionListMeta {
  const list = placesForCompanion(c);
  const counts: Record<Badge, number> = { confirmed: 0, partial: 0, unknown: 0, restricted: 0 };
  for (const p of list) counts[p.assessments[c].badge]++;
  const excludedReason = c === "wheelchair"
    ? "출입구·접근로 안내가 모두 확인되지 않아"
    : c === "stroller"
      ? "유모차 대여와 수유실 안내가 확인되지 않아"
      : "반려견 동반 자료가 확인되지 않아";
  return { listCount: list.length, excludedCount: places.length - list.length, excludedReason, counts };
}
