export type Companion = "wheelchair" | "stroller" | "dog";

export type FactState =
  | "yes"
  | "no"
  | "conditional"
  | "unknown"
  | "conflict"
  | "not_applicable";

export type Fact = {
  state: FactState;
  text?: string;
  field?: string;
  source?: "with" | "pet";
};

export type Badge = "confirmed" | "partial" | "unknown" | "restricted";

/**
 * 이동 관련 근거는 네 범위로 나눈다 (GPT 86회차 P0-1).
 * - entrance: 출입문·주출입구 자체 (한국관광공사 exit)
 * - approachRoute: 출입구까지 접근하는 경로 (한국관광공사 route — "출입구까지" 안내)
 * - internalRoute: 출입구 이후 주요 이용 구역까지의 경로 — 공공자료에 항목이 없어 항상 unknown
 * - verticalAccess: 층간 이동 관련 시설 (한국관광공사 elevator)
 */
export type Evidence = {
  entrance: Fact;
  approachRoute: Fact;
  internalRoute: Fact;
  verticalAccess: Fact;
  wheelchairRental: Fact;
  accessibleRestroom: Fact;
  accessibleParking: Fact;
  strollerRental: Fact;
  nursingRoom: Fact;
  strollerRoute: Fact;
  petAllowed: Fact;
  petArea: Fact;
  petConditions: Fact;
  assistanceDog: Fact;
  petFacility?: Fact;
};

export type Venue = {
  stay: boolean;
  outdoor: boolean;
  areas: string;
  kind: string;
};

export type Assessment = {
  badge: Badge;
  badgeLabel: string;
  /** 확인된 범위를 배지 옆에 명시한다 (예: 출입구·접근로, 일부 구역 동반). */
  scopeLabel: string;
  headline: string;
  /** 명시된 이용 제한 — 화면에서 생략하지 않는다. */
  restrictions: string[];
  /** 조건부 이용 사실 */
  conditions: string[];
  /** 확인된 접근·시설 정보 */
  confirmed: string[];
  /** 유모차의 '출입구 참고 정보(휠체어 기준)' — 통행 확인 근거로 쓰지 않는다. */
  reference: string[];
  /** 자료가 없는 핵심 조건 — 방문 전에 확인할 점 */
  missing: string[];
  inquiry: string;
  note: string;
};

/**
 * 사람 검수(온라인 자료 대조) 결과 — 대표 10곳 (P0-7, 2026-12-30).
 * 공공자료(한국관광공사 API) 원문은 그대로 두고, 공식 홈페이지·운영기관 안내와 대조한 내용만 따로 담는다.
 */
export type OnlineAudit = {
  /** 대조 날짜 YYYY-MM-DD */
  date: string;
  /** aligned = 공공자료와 일치 · diff = 공공자료와 다르거나 보완이 필요한 항목 있음 */
  status: "aligned" | "diff";
  /** 한 줄 요약 */
  summary: string;
  /** 온라인에서 확인한 항목. diff=true 이면 공공자료와 차이·보완 있음 */
  items: { label: string; text: string; diff?: boolean }[];
  /** 대조에 사용한 공식·공공 자료 */
  sources: { label: string; url: string }[];
};

export type QuestionMention = {
  questionSlug: string;
  questionText: string;
  bestRank: number;
  mentions: number;
};

export type Place = {
  id: string;
  slug: string;
  name: string;
  entity: { slug: string; name: string; type: string; description: string; url: string; genrankId: string | null };
  address: string;
  province: string | null;
  district: string | null;
  lat: number | null;
  lon: number | null;
  tel: string;
  homepage: string;
  homepageVerified: boolean;
  homepageRaw: string;
  contentTypeId: string | null;
  overview: string;
  modifiedAt: string;
  venue: Venue;
  needsVerticalAccess: boolean | null;
  tour: { withContentId: string; petContentId: string | null; withUrl: string; petUrl?: string; detailFetchedAt: string };
  match: {
    grade: "A" | "B" | "C" | "D" | "V";
    score: number;
    nameSim: number;
    nameRel: string;
    provMatch: boolean;
    distMatch: boolean;
    regionHint: { province: string | null; district: string | null; text: string | null };
    candidatesExamined: number;
    criteria: string;
  };
  genrank: {
    entitySlug: string;
    entityUrl: string;
    questionMentions: QuestionMention[];
    mentionCount: number;
    questionCount: number;
    bestRank: number | null;
  };
  evidence: Evidence;
  extraFacts: { field: string; text: string }[];
  assessments: Record<Companion, Assessment>;
  sources: { weekStart: string; methodologyVersion: string; questionUrls: string[] };
  /** 대표 10곳 온라인 자료 대조(사람 검수) — 해당 장소만 값이 있다 */
  onlineAudit?: OnlineAudit;
};

export type CandidateStatus = "published" | "review" | "unmatched" | "excluded";

export type QuestionCandidate = {
  slug: string;
  entitySlug: string;
  name: string;
  status: CandidateStatus;
  grade?: string;
  reason?: string;
};

export type QuestionRecord = {
  slug: string;
  text: string;
  intent: string | null;
  topic: string | null;
  categories: string[];
  genrankUrl: string;
  weekStart: string;
  methodologyVersion: string;
  modelCount: number;
  responseCount: number;
  okResponseCount: number;
  /** 원본 고유 엔티티 수 (제외 대상 포함) */
  candidateEntityCount: number;
  candidateEntitySlugs: string[];
  excludedCount: number;
  comparisonTargetCount: number;
  publishedCount: number;
  reviewCount: number;
  unmatchedCount: number;
  candidates: QuestionCandidate[];
  publishedPlaceSlugs: string[];
};

export type CategoryRecord = {
  key: string;
  name: string;
  url: string;
  questions: string[];
  placeSlugs: string[];
};

export type FindingBreakdown = { label: string; count: number };

/** 발견 ⑤(사례형) 카드 — 대표 사례의 이름·근거 원문에서 파생한 짧은 불릿과 메모 (v1.2) */
export type FindingCase = {
  badgeLabel: string;
  lead: string;
  points: { label: string; text: string }[];
  note: string;
};

export type Finding = {
  id: string;
  title: string;
  numerator: number;
  denominator: number;
  scope: string;
  short: string;
  sentence: string;
  extra: string;
  definition: string;
  breakdown: FindingBreakdown[];
  placeSlugs: string[];
  /** 발견 ⑤(사례형) 전용: 연결할 GenRank 질문 slug · 동행 · 대표 장소 slug */
  questionSlug?: string;
  companion?: Companion;
  caseSlug?: string;
  /** 발견 ⑤(사례형) 전용: 화면에 보여 줄 짧은 요약 불릿과 메모 */
  case?: FindingCase | null;
};

export type Snapshot = {
  schemaVersion: number;
  language: string;
  scope: string;
  weekStart: string;
  methodologyVersion: string;
  runId: string | null;
  runStatus: string | null;
  generatedAt: string;
  collectedAt: string;
  reviewedAt: string | null;
  reviewState: string;
  nextVerificationDate: string;
  selectedQuestionSlugs: string[];
  completedQuestionCount: number;
  validResponseCount: number;
  modelCount: number;
  models: { modelId: string; name: string; provider: string; weight: number }[];
  selection: { rankMin: number; rankMax: number; role: string; language: string; source: string };
  counts: Record<string, number>;
  tour: { withService: string; petService: string; fetchedAt: string; detailCalls: number; searchCalls: number };
  quota: { genrankConsumedTodayBulkHeader: number; totalReported: number; note: string };
  judgmentNote: string;
};
