import type { Place } from "./types";

export { needsElevatorFor } from "./badge";

export type FindingCalc = {
  entrance: { numerator: number; denominator: number };
  rentalGap: { numerator: number; denominator: number };
  strollerRentalGap: { numerator: number; denominator: number };
  petConditions: { numerator: number; denominator: number };
  aiContextGap: { numerator: number; denominator: number };
};

/** 발견 ⑤ 사례의 AI 추천 질문 — '비 오는 날 가기 좋은 실내 명소 추천해 줘' */
export const INDOOR_QUESTION_SLUG = "travel-attractions-best-general-2";

/**
 * 공개 장소(등급 A) 배열과 국내 후보 전체 수로 발견 지표 5종을 다시 계산한다.
 * - entrance: 분모 = 국내 후보 전체
 * - rentalGap: 분모 = 공개 장소 중 휠체어 대여 안내가 있는 곳
 * - strollerRentalGap: 분모 = 공개 장소 중 유모차 대여 안내가 있는 곳. 분자는 strollerRoute === "unknown"만 센다
 *   (conditional·no는 '찾지 못했다'는 unknown과 구분 — GPT 87회차 4-4).
 * - petConditions: 분모 = 공개 장소 중 반려동물 동반 자료가 확인된 곳
 * - aiContextGap: 분모 = '비 오는 날 실내 명소' 질문의 공개 장소 중 반려견 동반 자료가 확인된 곳,
 *   분자 = 그중 공공자료에 실내 동반 제한이 명시된 곳 (GPT 87회차 발견 ⑤)
 */
export function calculateFindings(places: Place[], totalDomesticCandidates: number): FindingCalc {
  const entrance = places.filter((p) => ["yes", "conditional"].includes(p.evidence.entrance.state));

  const rental = places.filter((p) => p.evidence.wheelchairRental.state === "yes");
  const rentalGap = rental.filter(
    (p) => p.evidence.entrance.state !== "yes" || p.evidence.approachRoute.state !== "yes",
  );

  const strollerRental = places.filter((p) => p.evidence.strollerRental.state === "yes");
  const strollerGap = strollerRental.filter((p) => p.evidence.strollerRoute.state === "unknown");

  const petPlaces = places.filter((p) => p.evidence.petAllowed.state !== "unknown");
  const petConditioned = petPlaces.filter(
    (p) => p.assessments.dog.restrictions.length > 0 || p.assessments.dog.conditions.length > 0,
  );

  const indoorPlaces = places.filter((p) =>
    p.genrank.questionMentions.some((m) => m.questionSlug === INDOOR_QUESTION_SLUG),
  );
  const indoorPet = indoorPlaces.filter((p) => p.evidence.petAllowed.state !== "unknown");
  const indoorPetRestricted = indoorPet.filter((p) =>
    p.assessments.dog.restrictions.some((r) => r.includes("실내")),
  );

  return {
    entrance: { numerator: entrance.length, denominator: totalDomesticCandidates },
    rentalGap: { numerator: rentalGap.length, denominator: rental.length },
    strollerRentalGap: { numerator: strollerGap.length, denominator: strollerRental.length },
    petConditions: { numerator: petConditioned.length, denominator: petPlaces.length },
    aiContextGap: { numerator: indoorPetRestricted.length, denominator: indoorPet.length },
  };
}
