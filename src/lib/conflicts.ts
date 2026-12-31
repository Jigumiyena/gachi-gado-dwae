/**
 * v1.5 (2026-12-31) P0-1 — 자료 충돌 사례.
 *
 * 모두 `data/release/places.json` 의 `onlineAudit`(사람 검수, 2026-12-30)과
 * 공공자료 원문(`evidence`)에서 확인된 사실만 옮겨 적었다.
 * 숫자·문구가 원문과 맞는지는 `tests/v15.test.ts` 가 다시 대조한다.
 * 불확실한 값은 만들지 않았다.
 */
import type { Companion } from "./types";
import { KTO_PET_DATA_URL, KTO_WITH_DATA_URL } from "./links";

export type ConflictSource = { label: string; url: string };

export type ConflictSide = {
  label: string;
  value: string;
  date: string;
  sources: ConflictSource[];
};

export type ConflictNote = {
  /** 판정 카드 한 줄용 짧은 문구 */
  short: string;
  /** '아직 남은 문제'에 들어가는 문장 */
  text: string;
  /** 조건을 바꾸면 해결될 때 보여 주는 문장 */
  fixNote?: string;
  /** 이 충돌이 이미 설명하는 공공자료 '방문 전에 확인할 점' 문구 */
  covers?: string[];
};

export type ConflictKind = "opposite" | "number" | "gap" | "period" | "clash" | "purpose";

export type ConflictCase = {
  id: string;
  placeSlug: string;
  kind: ConflictKind;
  kindLabel: string;
  /** 질문형 제목 */
  headline: string;
  /** 한두 문장 설명 */
  lead: string;
  left: ConflictSide;
  right: ConflictSide;
  /** 어떤 규칙으로 판정했는지 */
  rule: string;
  /** 사용자가 오늘 바꿀 수 있는 행동 */
  action: string;
  companions: Companion[];
  /** 이 충돌이 '현장 대여 ↔ 직접 준비' 토글과 연결되는지 */
  rentalAffected?: boolean;
  fixByCompanion?: Partial<Record<Companion, "rental" | "weather" | "dog">>;
  notes: Partial<Record<Companion, ConflictNote>>;
};

const KTO_WITH_SOURCE: ConflictSource = {
  label: "한국관광공사 무장애 여행 정보 (공공데이터포털)",
  url: KTO_WITH_DATA_URL,
};
const KTO_PET_SOURCE: ConflictSource = {
  label: "한국관광공사 반려동물 동반여행 서비스 (공공데이터포털)",
  url: KTO_PET_DATA_URL,
};
const PUBLIC_DATE = "2026-12-18 수정 · 2026-12-26 조회";
const CHECKED_DATE = "2026-12-30 확인";

export const CONFLICT_CASES: ConflictCase[] = [
  {
    id: "gyeonggi-childrens-museum-rental",
    placeSlug: "gyeonggi-childrens-museum",
    kind: "opposite",
    kindLabel: "반대되는 안내",
    headline: "유모차 25대를 빌릴 수 있다고요?",
    lead: "공공자료엔 유모차 25대·휠체어 2대를 대여한다고 나옵니다. 그런데 박물관 공식 FAQ엔 유모차와 휠체어를 대여하지 않는다고 적혀 있습니다.",
    left: {
      label: "공공자료 · 한국관광공사 무장애 여행 정보",
      value: "유모차 대여가능(24개월 이하, 25대 구비) · 휠체어 대여 가능(2대/안내데스크)",
      date: PUBLIC_DATE,
      sources: [KTO_WITH_SOURCE],
    },
    right: {
      label: "공식 안내 · 경기도어린이박물관 누리집 FAQ·무장애 관람 안내 (2024-11-06)",
      value: "유모차와 휠체어는 대여하지 않습니다. 개인 유모차와 휠체어를 가지고 오실 수 있습니다. 개인 휠체어·유모차는 1~3층 전 층에서 이용할 수 있고 실내외 엘리베이터가 있습니다.",
      date: CHECKED_DATE,
      sources: [
        { label: "경기도어린이박물관 누리집", url: "https://gcm.ggcf.kr/" },
        { label: "경기도어린이박물관 관람안내 FAQ", url: "https://gcm.ggcf.kr/boards/visit/articles/615" },
        { label: "경기도어린이박물관 무장애 관람 안내", url: "https://gcm.ggcf.kr/boards/visit/articles/611" },
      ],
    },
    rule: "공공자료(2026-12-18 수정)와 공식 FAQ(2024-11-06)가 서로 반대됩니다. 어느 한쪽을 오류로 단정하지 않고 ‘차이·보완’으로 표시하며, 방문 전 전화 확인을 안내합니다.",
    action: "현장 대여를 계획했다면 출발 전에 준비물을 다시 확인하세요 — 유모차·휠체어를 직접 가져가는 편이 안전합니다. 확인 전화 031-270-8600.",
    companions: ["stroller", "wheelchair"],
    rentalAffected: true,
    fixByCompanion: { stroller: "rental", wheelchair: "rental" },
    notes: {
      stroller: {
        short: "현장 대여 불가 안내 — 직접 준비 필요",
        text: "유모차 현장 대여 — 공공자료엔 25대가 있지만 공식 FAQ엔 대여하지 않는다고 적혀 있어요",
        fixNote: "유모차를 직접 준비하면 현장 대여 문제는 해결돼요",
      },
      wheelchair: {
        short: "현장 대여 불가 안내 — 직접 준비 필요",
        text: "휠체어 현장 대여 — 공공자료엔 2대가 있지만 공식 FAQ엔 대여하지 않는다고 적혀 있어요",
        fixNote: "휠체어를 직접 준비하면 현장 대여 문제는 해결돼요",
      },
    },
  },
  {
    id: "korean-folk-village-dog",
    placeSlug: "korean-folk-village",
    kind: "gap",
    kindLabel: "자료 공백 → 공식 제한",
    headline: "반려견과 함께 들어갈 수 있다고요?",
    lead: "공공 반려동물 자료엔 이 시설 항목이 없어 ‘추가 확인 필요’로 나옵니다. 그런데 한국민속촌 공식 홈페이지엔 반려동물은 입장할 수 없다고 적혀 있습니다.",
    left: {
      label: "공공자료 · 한국관광공사 반려동물 동반여행 서비스",
      value: "이 시설의 반려동물 동반 항목이 비어 있음 → 사이트에 ‘추가 확인 필요’로 표시",
      date: PUBLIC_DATE,
      sources: [KTO_PET_SOURCE],
    },
    right: {
      label: "공식 안내 · 한국민속촌 이용 안내",
      value: "반려동물은 입장할 수 없습니다(안내견 제외).",
      date: CHECKED_DATE,
      sources: [
        { label: "한국민속촌 운영 정보", url: "https://m.koreanfolk.co.kr/home/operation-info" },
        { label: "한국민속촌 반려동물 출입 제한 안내", url: "https://m.koreanfolk.co.kr/my/guide/pet-policy" },
      ],
    },
    rule: "공공자료에 항목이 없다는 것은 ‘이용 가능’이 아니라 ‘확인하지 못함’입니다. 공식 안내에서 입장 불가가 확인되면 ‘자료 공백 → 공식 제한’으로 표시합니다.",
    action: "반려견과 함께 가려던 계획이라면 장소를 바꾸거나 반려견 없이 가는 계획으로 바꾸세요. 안내견은 예외입니다.",
    companions: ["dog"],
    fixByCompanion: { dog: "dog" },
    notes: {
      dog: {
        short: "공식 안내상 입장 불가(안내견 제외)",
        text: "반려견 입장 — 공공자료엔 항목이 없지만 공식 안내엔 ‘반려동물은 입장할 수 없습니다(안내견 제외)’라고 적혀 있어요",
        fixNote: "반려견 없이 가는 계획으로 바꾸면 이 제한은 사라져요",
        covers: ["반려동물 동반 정보"],
      },
    },
  },
  {
    id: "lotte-resort-sokcho-dog",
    placeSlug: "lotte-resort-sokcho",
    kind: "gap",
    kindLabel: "자료 공백 → 공식 제한",
    headline: "반려동물과 함께 묵을 수 있다고요?",
    lead: "공공 반려동물 자료엔 이 숙소 항목이 없어 ‘추가 확인 필요’로 나옵니다. 그런데 롯데리조트 속초 공식 FAQ·예약 안내엔 반려동물 동반 입실이 불가하다고 적혀 있습니다.",
    left: {
      label: "공공자료 · 한국관광공사 반려동물 동반여행 서비스",
      value: "이 숙소의 반려동물 동반 항목이 비어 있음 → 사이트에 ‘추가 확인 필요’로 표시",
      date: PUBLIC_DATE,
      sources: [KTO_PET_SOURCE],
    },
    right: {
      label: "공식 안내 · 롯데리조트 속초 FAQ·예약 안내",
      value: "반려동물 동반 입실 불가.",
      date: CHECKED_DATE,
      sources: [
        { label: "롯데리조트 속초 누리집", url: "https://resort.lottehotel.com/resort-sokcho/ko" },
        { label: "열린관광 롯데리조트 속초 호텔", url: "https://access.visitkorea.or.kr/acm/detail.do?cotId=265fd969-7518-4cea-85e5-09c1153a767d" },
      ],
    },
    rule: "공공자료에 항목이 없다는 것은 ‘이용 가능’이 아니라 ‘확인하지 못함’입니다. 공식 안내에서 동반 불가가 확인되면 ‘자료 공백 → 공식 제한’으로 표시합니다.",
    action: "반려견과 함께 묵을 계획이라면 다른 숙소를 찾거나 반려견 없이 가는 계획으로 바꾸세요.",
    companions: ["dog"],
    fixByCompanion: { dog: "dog" },
    notes: {
      dog: {
        short: "공식 FAQ상 동반 입실 불가",
        text: "반려견 입실 — 공공자료엔 항목이 없지만 공식 FAQ·예약 안내엔 ‘반려동물 동반 입실 불가’라고 적혀 있어요",
        fixNote: "반려견 없이 가는 계획으로 바꾸면 이 제한은 사라져요",
        covers: ["반려동물 동반 정보"],
      },
    },
  },
  {
    id: "lotte-resort-sokcho-rental",
    placeSlug: "lotte-resort-sokcho",
    kind: "gap",
    kindLabel: "자료 공백 → 공식 안내",
    headline: "유모차·휠체어 대여 가능 여부를 알 수 없다고요?",
    lead: "공공자료엔 이 숙소의 휠체어·유모차 대여 가능 여부가 비어 있어 ‘확인 필요’로 나옵니다. 그런데 공식 FAQ엔 유모차·휠체어를 무료로 빌려 준다고 적혀 있습니다.",
    left: {
      label: "공공자료 · 한국관광공사 무장애 여행 정보",
      value: "휠체어·유모차 대여 가능 여부 항목이 비어 있음 → 사이트에 ‘확인 필요’로 표시",
      date: PUBLIC_DATE,
      sources: [KTO_WITH_SOURCE],
    },
    right: {
      label: "공식 안내 · 롯데리조트 속초 FAQ",
      value: "유모차·휠체어 무료 대여 — 현장 대여만 가능, 사전 예약 불가, 선착순. 대여 기준은 콘도 객실이며 호텔동은 별도 확인 필요.",
      date: CHECKED_DATE,
      sources: [
        { label: "롯데리조트 속초 누리집", url: "https://resort.lottehotel.com/resort-sokcho/ko" },
        { label: "열린관광 롯데리조트 속초 호텔", url: "https://access.visitkorea.or.kr/acm/detail.do?cotId=265fd969-7518-4cea-85e5-09c1153a767d" },
      ],
    },
    rule: "공공자료에 대여 항목이 비어 있어도 공식 안내에 대여 방법이 있으면 ‘자료 공백 → 공식 안내’로 표시합니다. 다만 현장 선착순·사전 예약 불가는 이용 가능성을 보장하지 않습니다.",
    action: "현장 대여를 계획했다면 늦게 도착하거나 콘도가 아닌 호텔동에 머문다면 유모차·휠체어를 직접 준비하는 편이 안전합니다.",
    companions: ["wheelchair", "stroller"],
    rentalAffected: true,
    fixByCompanion: { wheelchair: "rental", stroller: "rental" },
    notes: {
      wheelchair: {
        short: "무료 대여·현장 선착순 — 직접 준비 대안",
        text: "휠체어 대여 — 공공자료엔 비어 있지만 공식 FAQ엔 무료 대여(현장 선착순)라고 적혀 있어요",
        fixNote: "휠체어를 직접 준비하면 대여 가능 여부를 몰라도 돼요",
        covers: ["휠체어 대여 가능 여부"],
      },
      stroller: {
        short: "무료 대여·현장 선착순 — 직접 준비 대안",
        text: "유모차 대여 — 공공자료엔 비어 있지만 공식 FAQ엔 무료 대여(현장 선착순)라고 적혀 있어요",
        fixNote: "유모차를 직접 준비하면 대여 가능 여부를 몰라도 돼요",
        covers: ["유모차 대여 가능 여부"],
      },
    },
  },
  {
    id: "mmca-seoul-rental",
    placeSlug: "mmca-seoul",
    kind: "number",
    kindLabel: "수치 차이",
    headline: "휠체어 5+2대를 빌릴 수 있다고요?",
    lead: "공공자료엔 휠체어 수동 5대·전동스쿠터 2대, 장애인 주차 15면이라고 나옵니다. 그런데 미술관 공식 홈페이지엔 수동 2대·전동 1대, 장애인 주차 14면이라고 적혀 있습니다.",
    left: {
      label: "공공자료 · 한국관광공사 무장애 여행 정보",
      value: "휠체어 수동 5대·전동스쿠터 2대 / 안내데스크 · 장애인 주차 15대(지하2층 10대·지하3층 5대)",
      date: PUBLIC_DATE,
      sources: [KTO_WITH_SOURCE],
    },
    right: {
      label: "공식 안내 · 국립현대미술관 서울 홈페이지",
      value: "휠체어 수동 2대·전동 1대 / 1층 코트룸 데스크 · 장애인 주차 14면(지하2층 9면·지하3층 5면)",
      date: CHECKED_DATE,
      sources: [
        { label: "국립현대미술관 서울 관람정보", url: "https://www.mmca.go.kr/seoul/viewingInfo/information.do" },
        { label: "국립현대미술관 서울 휠체어 이용 안내", url: "https://www.mmca.go.kr/seoul/viewingInfo/wheelChair.do" },
        { label: "국립현대미술관 서울 주차장 안내", url: "https://www.mmca.go.kr/seoul/facilityInfo/parkingLot.do" },
      ],
    },
    rule: "공공자료와 공식 홈페이지의 수량이 다르면 적은 쪽을 기준으로 계획하고, 방문 전 전화로 확인하도록 안내합니다.",
    action: "휠체어 대여를 계획했다면 수동 2대·전동 1대 기준으로 생각하고, 02-3701-9500으로 남은 수량을 확인하세요.",
    companions: ["wheelchair"],
    rentalAffected: true,
    fixByCompanion: { wheelchair: "rental" },
    notes: {
      wheelchair: {
        short: "대여 5+2대 vs 2+1대 — 수량 차이",
        text: "휠체어 대여 수량 — 공공자료 5+2대 vs 공식 홈페이지 2+1대. 장애인 주차도 15면 vs 14면으로 달라요",
        fixNote: "휠체어를 직접 준비하면 대여 수량 차이를 걱정하지 않아도 돼요",
      },
    },
  },
  {
    id: "daecheon-beach-petbeach",
    placeSlug: "daecheon-beach",
    kind: "period",
    kindLabel: "기간 한정",
    headline: "펫비치에서 반려견과 해수욕할 수 있다고요?",
    lead: "공공자료엔 펫비치(반려견 해수욕 구역) 이용 조건만 있고 운영 기간이 없습니다. 그런데 보령시는 2026년엔 머드축제 기간인 7월 24일~8월 9일에만 운영했다고 밝혔습니다.",
    left: {
      label: "공공자료 · 한국관광공사 반려동물 동반여행 서비스",
      value: "반려견과의 해수욕은 지정된 펫비치 구역에서만 가능(안내소 등록·견주 구명조끼 필요). 운영 기간 항목은 없음",
      date: PUBLIC_DATE,
      sources: [KTO_PET_SOURCE],
    },
    right: {
      label: "공식·운영기관 안내 · 보령시 2026 해수욕장 운영계획",
      value: "2026년 펫비치 7월 24일~8월 9일(17일)에만 갈매기광장(3망루) 앞 80m, 10:00~19:00 운영. 해변 산책은 상시, 입수는 불가.",
      date: CHECKED_DATE,
      sources: [
        { label: "보령시 보도자료(2026 해수욕장 운영계획)", url: "https://eminwon.brcn.go.kr/emwp/gov/mogaha/ntis/web/ofr/action/OfrAction.do?context=NTIS&countYn=Y&data_open_yn=1&initValue=Y&jndinm=OfrBcAdvNewsEJB&method=selectOfrNews&methodnm=selectOfrNewsMgt&news_epct_no=15921&subCheck=N" },
        { label: "보령시 펫비치 운영 보도(뉴스티앤티)", url: "https://www.newstnt.com/news/articleView.html?idxno=711000" },
        { label: "대천관광협회(대천해수욕장)", url: "http://daecheonbeach.kr/" },
      ],
    },
    rule: "공공자료에 기간이 없으면 ‘기간 한정’으로 표시하고, 방문일이 운영 기간 밖이면 그 시설을 계획에서 빼도록 안내합니다.",
    action: "방문일이 7월 24일~8월 9일 밖이라면 펫비치 대신 해변 산책 중심으로 계획하세요 — 산책은 상시 가능하지만 입수는 안 됩니다.",
    companions: ["dog"],
    fixByCompanion: { dog: "dog" },
    notes: {
      dog: {
        short: "펫비치 7/24~8/9 기간 한정",
        text: "펫비치 운영 기간 — 공공자료엔 기간이 없지만 2026년엔 7월 24일~8월 9일에만 운영했어요",
        fixNote: "반려견 없이 가는 계획으로 바꾸면 이 제한은 사라져요",
        covers: ["펫비치 운영 여부와 등록·안전 조건"],
      },
    },
  },
  {
    id: "songdo-beach-busan-dog",
    placeSlug: "songdo-beach-busan",
    kind: "clash",
    kindLabel: "자료 서로 상충",
    headline: "반려견과 해변 전체를 걸을 수 있다고요?",
    lead: "한국관광공사 반려동물 동반여행 자료엔 ‘전 구역 동반 가능’이라고 나옵니다. 그런데 같은 관광공사 기본 관광정보를 옮긴 자료엔 ‘애완동물 동반 없음’으로 적혀 있습니다.",
    left: {
      label: "공공자료 · 한국관광공사 반려동물 동반여행 서비스",
      value: "전 구역 동반 가능 · 전 견종 · 목줄 착용 · 맹견 입마개 · 배변봉투 지참(2026-12-18 수정)",
      date: PUBLIC_DATE,
      sources: [KTO_PET_SOURCE],
    },
    right: {
      label: "공공자료 · 관광공사 기본 관광정보를 옮긴 자료",
      value: "일부 민간 관광 페이지에 ‘애완동물 동반 없음’으로 표시 (상충)",
      date: CHECKED_DATE,
      sources: [
        { label: "비짓부산 송도해수욕장", url: "https://visitbusan.net/index.do?lang_cd=ko&menuCd=DOM_000000201001001000&uc_seq=286" },
        { label: "열린관광 부산 송도해수욕장", url: "https://access.visitkorea.or.kr/ms/detail.do?cotId=879b6e7b-7dca-40f2-8607-15d2f8c8076e" },
      ],
    },
    rule: "같은 기관의 두 자료가 서로 다르면 어느 쪽이 맞다고 단정하지 않고 ‘상충’으로 표시하며, 운영기관에 직접 확인하도록 안내합니다.",
    action: "반려견과 방문한다면 서구청(051-240-4000)에 먼저 확인하세요.",
    companions: ["dog"],
    fixByCompanion: { dog: "dog" },
    notes: {
      dog: {
        short: "전 구역 가능 vs 동반 없음 — 상충",
        text: "반려견 동반 — 관광공사 반려동물 자료는 ‘전 구역 가능’, 기본 관광정보 계열 자료는 ‘애완동물 동반 없음’으로 상충해요",
        fixNote: "반려견 없이 가는 계획으로 바꾸면 이 상충은 무관해져요",
      },
    },
  },
  {
    id: "legoland-korea-resort-stroller",
    placeSlug: "legoland-korea-resort",
    kind: "gap",
    kindLabel: "자료 공백·요금 표기 차이",
    headline: "유모차 대여료가 6,000원일까요, 10,000원일까요?",
    lead: "공공자료엔 수유실 항목이 비어 있고 대여 요금도 없습니다. 그런데 공식 홈페이지엔 베이비 케어(수유실)가 있고, 유모차 대여료가 편의시설 안내 10,000원·FAQ 6,000원으로 서로 달라요.",
    left: {
      label: "공공자료 · 한국관광공사 무장애 여행 정보",
      value: "수유실 항목이 비어 있음 · 휠체어·유모차 대여가능(요금 없음)",
      date: PUBLIC_DATE,
      sources: [KTO_WITH_SOURCE],
    },
    right: {
      label: "공식 안내 · 레고랜드 홈페이지",
      value: "LEGO City·Bricktopia 베이비 케어(수유실) 있음. 유모차는 24개월 미만 유아만 이용 가능, 대여료는 편의시설 안내 10,000원·FAQ 6,000원으로 표기 차이. 휠체어 4,000원·보증금 10,000원.",
      date: CHECKED_DATE,
      sources: [
        { label: "레고랜드 편의시설 안내", url: "https://www.legoland.kr/%EB%B0%A9%EB%AC%B8-%EC%A0%95%EB%B3%B4/%EB%B0%A9%EB%AC%B8-%EC%A4%91-%EC%95%88%EB%82%B4/%ED%8E%B8%EC%9D%98%EC%8B%9C%EC%84%A4-%EC%95%88%EB%82%B4/" },
        { label: "레고랜드 자주 묻는 질문", url: "https://www.legoland.kr/%EB%B0%A9%EB%AC%B8-%EC%A0%95%EB%B3%B4/%EA%B3%A0%EA%B0%9D-%EC%A7%80%EC%9B%90/%EC%9E%90%EC%A3%BC-%EB%AC%BB%EB%8A%94-%EC%A7%88%EB%AC%B8/legoland-park/" },
        { label: "레고랜드 운영 캘린더", url: "https://www.legoland.kr/%EB%B0%A9%EB%AC%B8-%EC%A0%95%EB%B3%B4/%EB%B0%A9%EB%AC%B8-%EA%B3%84%ED%9A%8D/%EC%9A%B4%EC%98%81-%EC%BA%98%EB%A6%B0%EB%8D%94/" },
      ],
    },
    rule: "공식 페이지끼리도 값이 다르면(6,000원 vs 10,000원) 어느 값을 적용할지 단정하지 않고 ‘확인 필요’로 표시합니다.",
    action: "유모차 대여를 계획했다면 24개월 미만 조건과 대여료를 방문 전에 확인하세요. 수유실(베이비 케어)은 있다고 안내돼 있습니다.",
    companions: ["stroller"],
    rentalAffected: true,
    fixByCompanion: { stroller: "rental" },
    notes: {
      stroller: {
        short: "대여료 6,000 vs 10,000원 표기 차이",
        text: "유모차 대여 — 공식 페이지끼리 6,000원·10,000원으로 다르게 적혀 있고 24개월 미만만 이용할 수 있어요",
        fixNote: "유모차를 직접 준비하면 대여료 차이를 걱정하지 않아도 돼요",
        covers: ["수유실"],
      },
    },
  },
  {
    id: "seoul-botanic-park-rain-dog",
    placeSlug: "seoul-botanic-park",
    kind: "purpose",
    kindLabel: "추천 목적 ↔ 이용 제한",
    headline: "비 오는 날 실내 명소로 추천받았는데요?",
    lead: "서울식물원은 ‘비 오는 날 가기 좋은 실내 명소’ AI 답변에 등장했습니다. 그런데 공공자료와 공식 안내엔 실내·온실주제원은 반려견 동반이 제한된다고 적혀 있습니다.",
    left: {
      label: "AI 추천 · GenRank 질문",
      value: "‘비 오는 날 가기 좋은 실내 명소 추천해 줘’ 답변에 서울식물원이 등장",
      date: "2026-12-20 측정 주",
      sources: [{ label: "GenRank 질문 원문", url: "https://www.genrank.com/ko-kr/q/travel-attractions-best-general-2" }],
    },
    right: {
      label: "공공자료·공식 안내 (2026-12-30 대조, 서로 일치)",
      value: "실내·온실·주제원은 반려견 동반 불가. 야외 구역은 목줄·배변봉투 지참 시 동반 가능하고 맹견은 입마개 필수.",
      date: CHECKED_DATE,
      sources: [
        { label: "서울식물원 누리집", url: "https://botanicpark.seoul.go.kr/" },
        { label: "열린관광 서울식물원", url: "https://access.visitkorea.or.kr/ms/detail.do?cotId=80766e53-e22f-4ee3-a114-5e6b0df5b6d3" },
      ],
    },
    rule: "AI 추천 질문에 없던 조건(반려견 동반)이 붙으면, 추천 목적(비 피하기=실내)과 이용 제한(실내 동반 불가)이 부딪히는지 다시 확인합니다.",
    action: "비 오는 날 반려견과 함께라면 온실 대신 야외 동반 가능 구역만 둘러보거나, 실내 방문은 반려견 없이 계획하세요.",
    companions: ["dog"],
    fixByCompanion: { dog: "weather" },
    notes: {
      dog: {
        short: "실내·온실 반려견 동반 제한",
        text: "‘비 오는 날 가기 좋은 실내 명소’로 AI 추천을 받았지만, 실내 및 온실주제원은 반려견 동반이 제한돼요",
        fixNote: "맑은 날 야외 중심으로 다니면 실내 대피할 일이 줄어요 — 단 온실·실내 전시는 맑은 날에도 반려견 동반 제한이에요",
        covers: ["실내 및 온실주제원은 동반이 제한돼요."],
      },
    },
  },
];

/** 대표 사례 — 홈 첫 화면에 바로 보여 준다 */
export const PRIMARY_CONFLICT_ID = "gyeonggi-childrens-museum-rental";

export function conflictsForPlace(slug: string): ConflictCase[] {
  return CONFLICT_CASES.filter((c) => c.placeSlug === slug);
}

export function conflictById(id: string): ConflictCase | undefined {
  return CONFLICT_CASES.find((c) => c.id === id);
}

/** 홈 첫 화면 스포트라이트: 대표 사례 1건 + 나머지 목록 */
export function spotlightConflicts(): { primary: ConflictCase; others: ConflictCase[] } {
  const primary = conflictById(PRIMARY_CONFLICT_ID) ?? CONFLICT_CASES[0];
  return { primary, others: CONFLICT_CASES.filter((c) => c.id !== primary.id) };
}
