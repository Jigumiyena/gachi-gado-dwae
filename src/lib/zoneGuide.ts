/**
 * v1.6 (2026-12-31) 추가 계산 ④ — 구역별 반려견 동반 O/X 표.
 *
 * 반려견 동반 자료가 있는 7곳 중 '일부 구역' 조건이 있는 4곳
 * (대천해수욕장 · 서울식물원 · 이호테우해변 · 안목해변)의
 * 구역·이용 방법별 동반 가능 여부를 공공자료 원문과 온라인 대조(2026-12-30)에
 * 적힌 사실만으로 정리했다. 각 행의 `quotes` 는 그 장소 데이터에 실제로 있는 문구이며
 * `tests/v16.test.ts` 가 원문 substring 으로 다시 대조한다.
 * 공공자료에 구역 경계·좌표가 없으므로 지도·구역 이름을 새로 만들지 않았다.
 */
import type { Place } from "./types";

export type ZoneAllowed = "yes" | "conditional" | "no" | "ended";

export type ZoneRow = {
  /** 구역 또는 이용 방법 */
  zone: string;
  allowed: ZoneAllowed;
  allowedLabel: string;
  /** 자료 원문에 적힌 조건 (새로 지어낸 내용 금지) */
  note: string;
  /** 이 행의 근거가 되는 원문 문구 — 장소 데이터에 그대로 있어야 한다 */
  quotes: string[];
};

export type ZoneGuide = {
  slug: string;
  name: string;
  scopeLabel: string;
  /** 공공자료에 구역 이름·경계가 없는지 등 한 줄 한계 */
  limit?: string;
  limitQuotes?: string[];
  rows: ZoneRow[];
};

export const ZONE_GUIDES: ZoneGuide[] = [
  {
    slug: "daecheon-beach",
    name: "대천해수욕장",
    scopeLabel: "일부 구역 동반",
    rows: [
      {
        zone: "해변 산책 (상시)",
        allowed: "yes",
        allowedLabel: "동반 가능",
        note: "맹견을 제외한 전 견종이 목줄을 하고 배변봉투를 지참하면 해변 산책은 상시 가능해요.",
        quotes: ["맹견 제외 전 견종 동반 가능", "목줄 착용", "해변산책 상시가능, 입수는 불가", "배변봉투 지참"],
      },
      {
        zone: "일반 해변 구역 물에 들어가기 (해수욕)",
        allowed: "no",
        allowedLabel: "동반 불가",
        note: "일반 해변 구역에서는 반려견이 물에 들어갈 수 없어요. 해수욕은 지정된 펫비치 구역에서만 가능해요.",
        quotes: ["일반 해변 구역에서는 반려견이 물에 들어갈 수 없어요.", "지정된 펫비치 구역에서만 가능해요"],
      },
      {
        zone: "펫비치 (갈매기광장 앞 80m)",
        allowed: "ended",
        allowedLabel: "2026년 운영 종료",
        note: "2026년 운영 기간(7월 24일~8월 9일, 10:00~19:00)은 종료됐어요. 2027년 운영 일정은 아직 확인되지 않았어요. 운영할 때는 안내소 등록·목줄·견주 구명조끼가 필요하고 맹견 5종은 출입할 수 없어요.",
        quotes: [
          "2026년 펫비치는 보령머드축제 기간인 7월 24일~8월 9일(17일)에만 갈매기광장(3망루) 앞 80m 구간에서 10:00~19:00 운영",
          "안내소 등록·목줄·견주 구명조끼가 필요하고 맹견 5종은 출입 불가",
        ],
      },
    ],
  },
  {
    slug: "seoul-botanic-park",
    name: "서울식물원",
    scopeLabel: "일부 구역 동반",
    limit: "공공자료에는 ‘야외 구역’이라고만 적혀 있고 어느 구역인지는 나오지 않아요.",
    limitQuotes: ["야외 구역은 목줄·배변봉투 지참 시 동반 가능하고 맹견은 입마개 필수"],
    rows: [
      {
        zone: "실내 · 온실주제원",
        allowed: "no",
        allowedLabel: "동반 불가",
        note: "실내 및 온실주제원은 반려견 동반이 제한돼요.",
        quotes: ["실내 및 온실주제원은 동반 불가", "실내 및 온실주제원은 동반이 제한돼요."],
      },
      {
        zone: "야외 구역",
        allowed: "conditional",
        allowedLabel: "조건부 동반",
        note: "목줄·배변봉투를 지참하고 맹견은 입마개를 착용하면 동반할 수 있어요.",
        quotes: ["야외 구역은 목줄·배변봉투 지참 시 동반 가능하고 맹견은 입마개 필수"],
      },
    ],
  },
  {
    slug: "iho-taeu-beach",
    name: "이호테우해변",
    scopeLabel: "일부 구역 동반",
    limit: "공공자료에 구역 이름·경계가 없어, 함께 산책할 수 있는 구역은 현장에서 확인해야 해요.",
    limitQuotes: ["함께 산책할 수 있는 구역과 지켜야 할 수칙"],
    rows: [
      {
        zone: "일부 구역 산책",
        allowed: "conditional",
        allowedLabel: "조건부 동반",
        note: "전 견종이 목줄을 하고, 맹견은 입마개를 착용하며 배변봉투를 지참하면 동반할 수 있어요.",
        quotes: ["일부구역 동반가능", "전 견종 동반 가능", "맹견의 경우, 입마개 착용 필수", "배변봉투 지참 및 배변처리 필수"],
      },
      {
        zone: "바다 입수 (해수욕)",
        allowed: "no",
        allowedLabel: "동반 불가",
        note: "해수욕장 입수는 할 수 없어요.",
        quotes: ["해수욕장 입수는 불가", "해수욕장 입수는 할 수 없어요."],
      },
    ],
  },
  {
    slug: "anmok-beach",
    name: "안목해변",
    scopeLabel: "일부 구역 동반",
    limit: "공공자료에 구역 이름·경계가 없어, 함께 산책할 수 있는 구역은 현장에서 확인해야 해요.",
    limitQuotes: ["함께 산책할 수 있는 구역과 지켜야 할 수칙"],
    rows: [
      {
        zone: "펫비치 안 해변가 산책",
        allowed: "conditional",
        allowedLabel: "조건부 동반",
        note: "펫비치 안 해변가 산책만 가능해요. 해수욕장 개장 시에는 제한될 수 있어요.",
        quotes: ["바다 입수 불가능(펫비치내 해변가 산책만 가능)", "해수욕장 개장시 제한될수있음", "해수욕장 개장 시에는 제한될 수 있어요."],
      },
      {
        zone: "바다 입수",
        allowed: "no",
        allowedLabel: "동반 불가",
        note: "바다 입수는 불가능해요.",
        quotes: ["바다 입수는 불가능해요(펫비치 안 해변가 산책만 가능)."],
      },
      {
        zone: "앉은키 1m 이상 대형견",
        allowed: "no",
        allowedLabel: "입장 제한",
        note: "앉은키 1m 이상의 대형견은 입장이 제한될 수 있어요.",
        quotes: ["앉은키 1m 이상의 대형견은 입장이 제한될 수 있어요."],
      },
    ],
  },
];

export type PetZoneSummary = {
  /** 반려견 동반 자료가 확인된 곳 */
  petPlaces: number;
  /** 그중 '일부 구역' 조건이 있는 곳 */
  partial: number;
  /** 일부 구역 조건이 있는 곳 중 실내 동반 제한이 적힌 곳 */
  indoorRestricted: number;
  guideSlugs: string[];
};

export function petZoneSummary(places: Place[]): PetZoneSummary {
  const petPlaces = places.filter((p) => p.evidence.petAllowed.state !== "unknown");
  const partial = petPlaces.filter(
    (p) => p.evidence.petArea.state === "conditional" || p.assessments.dog.scopeLabel.includes("일부 구역"),
  );
  const indoorRestricted = partial.filter((p) => p.assessments.dog.restrictions.some((r) => r.includes("실내"))).length;
  return { petPlaces: petPlaces.length, partial: partial.length, indoorRestricted, guideSlugs: partial.map((p) => p.slug) };
}

/** 장소 데이터 전체를 한 문자열로 — 행의 quotes 가 실제 원문에 있는지 검사할 때 쓴다 */
export function placeSourceText(p: Place): string {
  return JSON.stringify({
    evidence: p.evidence,
    extraFacts: p.extraFacts,
    assessments: p.assessments,
    onlineAudit: p.onlineAudit ?? null,
    overview: p.overview,
  });
}
