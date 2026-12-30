import type { Badge, Companion, FactState } from "./types";

export const COMPANIONS: Companion[] = ["wheelchair", "stroller", "dog"];

export const COMPANION_LABEL: Record<Companion, string> = {
  wheelchair: "휠체어",
  stroller: "유모차",
  dog: "반려견",
};

export const COMPANION_TITLE: Record<Companion, string> = {
  wheelchair: "휠체어로 갈 수 있을까?",
  stroller: "유모차와 함께 가기 전 확인할 곳",
  dog: "반려견 동반 여행지와 방문 조건",
};

export const COMPANION_DESC: Record<Companion, string> = {
  wheelchair:
    "휠체어를 사용하는 가족과 방문하기 전에 확인할 출입구·이동 경로·엘리베이터·화장실 정보를 AI 추천 여행지에서 대조했습니다.",
  stroller:
    "유모차를 접지 않고 다닐 수 있는지, 수유실과 유모차 대여가 있는지 AI 추천 여행지를 한국관광공사 자료와 대조했습니다.",
  dog: "반려견과 어디까지 함께 들어갈 수 있는지, 체중·견종·준비물 조건을 AI 추천 여행지에서 대조했습니다.",
};

export const COMPANION_QUESTION: Record<Companion, string> = {
  wheelchair: "입구부터 안쪽까지 이동할 수 있을까?",
  stroller: "유모차를 접지 않고 다닐 수 있을까?",
  dog: "어디까지 함께 들어갈 수 있을까?",
};

export const STATE_LABEL: Record<FactState, string> = {
  yes: "자료 확인",
  no: "이용 제한",
  conditional: "조건부",
  unknown: "자료 없음",
  conflict: "근거 충돌",
  not_applicable: "해당 없음",
};

export const STATE_ICON: Record<FactState, string> = {
  yes: "check",
  no: "ban",
  conditional: "alert",
  unknown: "question",
  conflict: "alert",
  not_applicable: "dot",
};

export const BADGE_ICON: Record<Badge, string> = {
  confirmed: "check",
  partial: "circle-half",
  unknown: "question",
  restricted: "ban",
};

/** "2026-12-20" → "2026년 12월 20일" */
export function weekLabel(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`;
}

/** "20261218135320" → "2026-12-18" */
export function ymdLabel(v: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(v || "");
  if (!m) return v || "";
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** "2026-12-26T16:00:00+09:00" → "2026-12-26" */
export function isoDate(v: string): string {
  return (v || "").slice(0, 10);
}

export function regionLabel(place: { province: string | null; district: string | null; address: string }): string {
  if (place.address) {
    const parts = place.address.split(" ");
    return parts.slice(0, 2).join(" ");
  }
  return [place.province, place.district].filter(Boolean).join(" ");
}

export function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
