import type { Badge, Companion, Evidence, Fact, Venue } from "./types";

const known = (f: Fact) => f.state === "yes" || f.state === "no" || f.state === "conditional" || f.state === "conflict";

/**
 * 층간 이동(엘리베이터)을 따져야 하는 장소인지 — GPT 86회차 P0-1 needsElevatorFor 오작동 수정.
 * - verticalAccess 기록이 있으면(있음/없음) true
 * - 야외·단층형(해변·공원·섬·궁·산책형 동물원 등)이고 기록이 없으면 false
 * - 실내 시설인데 기록이 없으면 null (확인 불가)
 */
export function needsElevatorFor(p: Pick<{ evidence: Evidence; venue: Venue }, "evidence" | "venue">): boolean | null {
  const state = p.evidence.verticalAccess.state;
  if (state === "yes" || state === "no") return true;
  if (p.venue?.outdoor) return false;
  return null;
}

/**
 * 동행별 판정 배지 (공개명: 자료 확인 / 조건 확인 / 추가 확인 필요 / 이용 제한).
 * - 자료 확인은 "공공자료에 기재된 범위가 확인됐다"는 뜻이며 현장 전체 이용 가능성을 보증하지 않는다.
 * - 휠체어: entrance + approachRoute(출입구까지) + (층간 이동이 필요한 장소면 verticalAccess)가 확인됐을 때만 자료 확인.
 *   internalRoute(출입구 이후 내부 이동)는 공공자료에 항목이 없어 확인 근거로 쓰지 않는다.
 * - 유모차: 유모차 전용 통행 항목(strollerRoute)이 있을 때만 판정하고, 휠체어 기준 출입구 안내는 참고 정보로만 쓴다.
 */
export function badgeFor(
  companion: Companion,
  e: Evidence,
  matched: boolean,
  needsVertical: boolean | null,
): Badge {
  if (!matched) return "unknown";

  if (companion === "dog") {
    if (
      e.petAllowed.state === "conflict" ||
      e.petArea.state === "conflict" ||
      e.petConditions.state === "conflict"
    ) {
      return "unknown";
    }
    if (e.petAllowed.state === "no") return "restricted";
    if (e.petAllowed.state === "conditional") return "partial";
    const allowed = e.petAllowed.state === "yes";
    const area = e.petArea.state === "yes";
    if (allowed && area && e.petConditions.state !== "unknown") {
      return e.petConditions.state === "conditional" ? "partial" : "confirmed";
    }
    if (allowed) return "partial";
    return "unknown";
  }

  const route = companion === "wheelchair" ? e.approachRoute : e.strollerRoute;
  if (e.entrance.state === "conflict" || route.state === "conflict") return "unknown";
  const entranceOk = companion === "wheelchair" ? e.entrance.state === "yes" : true;
  if (companion === "wheelchair") {
    if (e.entrance.state === "no" || route.state === "no") return "restricted";
  } else if (route.state === "no") {
    // 유모차는 유모차 전용 통행(strollerRoute)에 제한이 명시된 경우에만 '이용 제한'. 휠체어 기준 출입구 제한을 옮기지 않는다 (GPT 87회차 7-6 B).
    return "restricted";
  }
  if (needsVertical === true && e.verticalAccess.state === "no") {
    if (entranceOk && route.state === "yes") return "partial";
  }
  if (
    entranceOk &&
    route.state === "yes" &&
    (needsVertical === false || (needsVertical === true && e.verticalAccess.state === "yes"))
  ) {
    return "confirmed";
  }
  if (companion === "wheelchair") {
    if (known(e.entrance) || known(route)) return "partial";
  } else if (known(route)) {
    return "partial";
  }
  return "unknown";
}

export const BADGE_LABEL: Record<Badge, string> = {
  confirmed: "자료 확인",
  partial: "조건 확인",
  unknown: "추가 확인 필요",
  restricted: "이용 제한",
};

/** 화면에 절대 쓰지 않는 문구 — 테스트로 차단한다 (GPT 86회차 권장 18종). */
export const FORBIDDEN_PHRASES = [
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
];
