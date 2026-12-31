/**
 * 측정 주 갱신 안내 문장 (v1.3, 2026-12-31).
 *
 * GenRank.com 은 매주 새 측정 주 결과를 발표하지만, 이 사이트는 새 주 자료를
 * 검증 규칙을 통과한 뒤에만 반영한다. 그래서 화면에서
 * ① 지금 보여 주는 측정 주와 자료 조회일 ② 측정 주가 오래됐을 때의 재확인 안내
 * 를 함께 보여 준다.
 */

export type WeekNotice = {
  daysSinceWeekStart: number;
  stale: boolean;
  message: string;
};

/** "YYYY-MM-DD" 두 날짜의 날짜 수 차이 (to - from). 형식이 틀리면 NaN. */
export function daysBetweenYmd(fromYmd: string, toYmd: string): number {
  const re = /^(\d{4})-(\d{2})-(\d{2})/;
  const a = re.exec(fromYmd);
  const b = re.exec(toYmd);
  if (!a || !b) return NaN;
  const utcA = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]));
  const utcB = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
  return Math.round((utcB - utcA) / 86_400_000);
}

/** 한국 시간(KST) 기준 오늘 날짜 "YYYY-MM-DD". */
export function kstTodayYmd(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * 측정 주가 7일을 넘긴 자료면 stale=true 로 "재확인 필요" 안내를 만든다.
 * @param weekStart 스냅샷 측정 주 시작일 "2026-12-20"
 * @param collectedDate 마지막 자료 조회일 "2026-12-26"
 * @param todayYmd 오늘 날짜(KST) "2026-12-31"
 */
export function buildWeekNotice(weekStart: string, collectedDate: string, todayYmd: string): WeekNotice {
  const days = daysBetweenYmd(weekStart, todayYmd);
  if (!Number.isFinite(days)) {
    return { daysSinceWeekStart: 0, stale: false, message: "측정 주와 자료 조회일을 확인할 수 없어요. 방문 전에 운영기관 안내를 다시 확인해 주세요." };
  }
  if (days > 7) {
    return {
      daysSinceWeekStart: days,
      stale: true,
      message:
        `지금은 ${weekStart} 측정 주 자료예요. 오늘까지 ${days}일 지나 새 측정 주가 아직 반영되지 않았어요. ` +
        `방문 전에 운영기관 안내를 다시 확인하고, 최신 측정 결과는 GenRank.com에서 확인해 주세요. (마지막 자료 조회일 ${collectedDate})`,
    };
  }
  return {
    daysSinceWeekStart: Math.max(days, 0),
    stale: false,
    message:
      `이번 주 측정 주(${weekStart}) 자료예요. 공공자료 조회일은 ${collectedDate}이며, 방문 전에 운영기관 안내를 한 번 더 확인해 주세요.`,
  };
}
