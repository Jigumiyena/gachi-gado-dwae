import type { Companion, Evidence, Venue } from "./types";

/**
 * 「출발 전 한마디」 — 템플릿 조합으로 만드는 문의 문장 (GPT 86회차 P0-2 반영).
 *
 * 원칙
 * 1. 원문에 직접 적힌 사실만 평서문으로 쓰고, conditional 상태에서 장애물(경사로·턱·계단 등)을 추론하지 않는다.
 * 2. 미확인 항목은 중립적인 의문문("…없이 이동할 수 있을까요?")으로 묻는다.
 * 3. 화면에 표시한 핵심 미확인 항목(내부 이동 경로, 유모차 통행, 대여 등)을 우선 반영한다.
 * 4. 빈칸 괄호 템플릿을 쓰지 않고, 기본 문의는 질문 1~2개로 제한한다.
 *
 * 파이썬 빌드 스크립트(scripts/python/build_data.py)의 make_inquiry와 같은 규칙이며,
 * 테스트가 90건(30곳 × 3동행)의 문장이 같은지 검사한다.
 *
 * v1.6.1 — 복수 동행·조건 변경 문의 문장(familyInquiry.ts)이 같은 문장 조각을 재사용할 수 있도록
 * 동행별 문장 생성기를 밖으로 꺼냈다. makeInquiry 출력은 v1.6과 문자 그대로 같다.
 */

export function askHead(companion: Companion, verb: "방문" | "숙박"): string {
  if (companion === "wheelchair") return `안녕하세요. 휠체어를 이용하는 가족과 ${verb}하려고 합니다.`;
  if (companion === "stroller") return `안녕하세요. 유모차를 가지고 ${verb}하려고 합니다.`;
  return `안녕하세요. 반려견과 ${verb}하려고 합니다.`;
}

/** 휠체어 이동(출입구·접근로·내부 경로) 질문 — 대여 질문은 제외한다. */
export function wheelchairMoveQuestions(e: Evidence, areas: string): string[] {
  const ent = e.entrance.state;
  const app = e.approachRoute.state;
  const bothText = `${e.entrance.text ?? ""} ${e.approachRoute.text ?? ""}`;
  const q: string[] = [];
  if (ent === "no" || app === "no") {
    q.push("안내된 출입구는 휠체어로 이용하기 어렵다고 되어 있는데, 다른 출입구나 우회 경로가 있을까요?");
  } else if (app === "conditional" || ent === "conditional") {
    if (bothText.includes("동반자 도움")) {
      const placeWord = bothText.includes(areas) ? areas : "";
      q.push(placeWord ? `${placeWord}에서 동반자의 도움이 필요한 구간은 어디인가요?` : "동반자의 도움이 필요한 구간은 어디인가요?");
      q.push("혼자 이동할 수 있는 다른 경로도 있을까요?");
    } else if (bothText.includes("흙길")) {
      // 원문에 '흙길 구간'이 적힌 경우 그 구간의 통행 가능 여부 자체를 묻는다 (GPT 87회차 P0-C).
      q.push("흙길로 안내된 구간을 휠체어로 이동할 수 있을까요?");
      q.push("이동이 어려운 경우 이용할 수 있는 다른 경로가 있는지도 궁금합니다.");
    } else if (bothText.includes("1대만") || bothText.includes("폭")) {
      q.push("휠체어 한 대만 지날 수 있는 폭이라고 되어 있는데, 폭이 넓은 휠체어도 통과할 수 있을까요?");
    } else {
      // 조건부 판정이 '제한 구간이 있다'는 뜻은 아니므로 사실을 전제하지 않고 묻는다 (GPT 89회차 P1-2 잔여).
      q.push("휠체어로 이동하기 어려운 구간이 있을까요? 있다면 이용할 수 있는 다른 경로도 알려주세요.");
    }
  } else {
    q.push(`주출입구에서 ${areas}까지 계단 없이 이동할 수 있을까요?`);
    if (app === "unknown") q.push("출입구까지 턱이나 계단 없이 접근할 수 있을까요?");
  }
  return q;
}

/** 휠체어 질문이 1개뿐일 때 채우는 보조 질문 (대여·화장실·주차·엘리베이터). */
export function wheelchairExtraQuestion(e: Evidence): string | null {
  if (e.wheelchairRental.state === "unknown") return "휠체어 대여도 가능한지 궁금합니다.";
  if (e.accessibleRestroom.state === "unknown") return "이용 가능한 장애인 화장실이 있는지 궁금합니다.";
  if (e.accessibleParking.state === "unknown") return "장애인 주차 공간이 있는지 궁금합니다.";
  if (e.verticalAccess.state === "no") return "엘리베이터 없이 이동할 수 있는 경로가 있을까요?";
  return null;
}

export function strollerMoveQuestion(areas: string): string {
  return `입구부터 ${areas}까지 유모차를 접지 않고 이동할 수 있을까요?`;
}

/** 유모차 대여 안내가 '대여 가능'으로 명시된 경우에만 대여 질문을 만든다 (GPT 88회차 P1-2). */
export function strollerRentalQuestion(e: Evidence): string | null {
  if (e.strollerRental.state !== "yes") return null;
  const rentalText = e.strollerRental.text ?? "";
  const explicitlyAvailable = /대여\s*가능/.test(rentalText) && !/불가능|대여\s*불가|대여\s*중단/.test(rentalText);
  return explicitlyAvailable
    ? "방문 예정일에도 유모차를 대여할 수 있을까요?"
    : "유모차 대여 안내를 봤는데, 방문 예정일에도 대여할 수 있을까요?";
}

export type DogQuestion = { text: string; replacesHead?: boolean };

/** 반려견 질문 — 인사말을 뺀 질문 부분. 체중 기준 문장은 인사말 자리에 바로 이어진다. */
export function dogQuestion(e: Evidence, venue?: Pick<Venue, "stay" | "areas">): DogQuestion {
  const stay = Boolean(venue?.stay);
  const allowed = e.petAllowed.state;
  const condText = e.petConditions.text ?? "";
  if (allowed === "unknown") {
    // 반려견 자료가 없는 숙소는 객실 존재 여부를 먼저 묻는다 (GPT 88회차 P1-2).
    return {
      text: stay
        ? "반려견 동반이 가능한 객실이 있을까요? 가능하다면 체중·견종 기준과 추가 요금도 알려주세요."
        : "동반 가능한 구역과 체중·견종 제한이 있을까요? 이동장이나 목줄 등 준비물도 알려주실 수 있을까요?",
    };
  }
  if (allowed === "no") {
    return { text: "반려견 동반이 제한된다고 되어 있는데, 동반할 수 있는 예외 구역이나 조건이 있을까요?" };
  }
  const weight = /(\d+(?:\.\d+)?\s?kg)\s*이하/.exec(condText);
  // 원문에 '펫비치 구역 내에서만 해수욕'과 '구명조끼'까지 적힌 경우에만 펫비치 물놀이 예외가 확인된 것으로 본다 (GPT 87회차 P0-C).
  const petbeachException = condText.includes("펫비치") && (condText.includes("구명조끼") || condText.includes("펫비치 구역 내에서만"));
  if (weight) {
    // 체중 초과 반려견도 갈 수 있다고 전제하지 않는다 (GPT 87회차 P0-C, §11-10).
    const dateWord = stay ? "숙박 예정일" : "방문 예정일";
    return {
      replacesHead: true,
      text: `반려견은 체중 ${weight[1]} 이하만 동반할 수 있다고 안내되어 있습니다. ${dateWord}에도 같은 기준이 적용되나요? 함께 들어갈 수 없는 구역이 있다면 알려주세요.`,
    };
  }
  let q: string;
  if (condText.includes("실내") && (condText.includes("불가") || condText.includes("제한"))) {
    const indoorTarget = condText.includes("온실주제원") ? "실내와 온실주제원은" : "실내 공간은";
    q = `${indoorTarget} 반려견 동반이 제한된다고 안내되어 있는데, 현재 함께 이용할 수 있는 야외 구역과 주의사항을 알려주실 수 있을까요?`;
  } else if (condText.includes("입수") && (condText.includes("불가") || condText.includes("제한"))) {
    if (petbeachException) {
      // 일반 입수 제한과 펫비치 예외를 한 묶음 문장으로 정돈한다 (GPT 88회차 P1-2).
      let t = "일반 해변 구역에서는 반려견이 물에 들어갈 수 없고, 지정된 펫비치 구역에서만 해수욕할 수 있다고 안내되어 있습니다. 방문 예정일의 펫비치 운영 여부";
      if (condText.includes("등록")) t += "와 안내소 등록 절차";
      if (condText.includes("구명조끼")) t += ", 필요한 안전장비";
      q = t + "를 알려주실 수 있을까요?";
    } else {
      q = "반려견은 물에 들어갈 수 없다고 안내되어 있는데, 함께 산책할 수 있는 구역과 지켜야 할 수칙을 알려주실 수 있을까요?";
    }
  } else if (condText.includes("대형견") || condText.includes("앉은키")) {
    q = "대형견 입장 제한이 있다고 되어 있는데, 함께 갈 수 있는 구역과 기준을 알려주실 수 있을까요?";
  } else if (allowed === "conditional") {
    q = "일부 구역만 동반할 수 있다고 되어 있는데, 반려견이 함께 갈 수 있는 구역이 어디까지인지 알려주실 수 있을까요?";
  } else {
    q = "전 구역 동반이 가능하다고 되어 있는데, 목줄이나 입마개 외에 더 준비해야 할 것이 있을까요?";
  }
  const extra = (condText.includes("개장") || condText.includes("계절")) && !petbeachException && !q.includes("개장")
    ? " 방문 예정일에 입장이 제한되지는 않는지도 궁금합니다."
    : "";
  return { text: q + extra };
}

export function makeInquiry(companion: Companion, e: Evidence, venue?: Pick<Venue, "stay" | "areas">): string {
  const areas = venue?.areas ?? "주요 이용 구역";
  const stay = Boolean(venue?.stay);
  const verb = stay ? "숙박" : "방문";

  if (companion === "wheelchair") {
    const head = askHead("wheelchair", verb);
    const q = wheelchairMoveQuestions(e, areas);
    if (q.length < 2) {
      const extra = wheelchairExtraQuestion(e);
      if (extra) q.push(extra);
    }
    return [head, ...q.slice(0, 2)].join(" ");
  }

  if (companion === "stroller") {
    const head = askHead("stroller", verb);
    const q = [strollerMoveQuestion(areas)];
    const rentalQ = strollerRentalQuestion(e);
    if (rentalQ) q.push(rentalQ);
    else if (e.nursingRoom.state === "unknown") q.push("수유실이 있는지 궁금합니다.");
    return [head, ...q.slice(0, 2)].join(" ");
  }

  // dog
  const dq = dogQuestion(e, venue);
  return (dq.replacesHead ? "안녕하세요. " : askHead("dog", verb) + " ") + dq.text;
}
