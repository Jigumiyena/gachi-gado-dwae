/** 방문 전날 「출발 전 확인」 일정을 담는 .ics (RFC 5545) 생성. */

export type IcsInput = {
  placeName: string;
  companionLabel: string;
  /** YYYY-MM-DD (방문 예정일) */
  visitDate: string;
  inquiry: string;
  url: string;
  weekStart: string;
  methodologyVersion: string;
  now?: Date;
};

function escapeText(v: string): string {
  return v
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** YYYY-MM-DD → 하루 전 YYYYMMDD */
export function dayBefore(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) throw new Error("INVALID_DATE");
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) throw new Error("INVALID_DATE");
  d.setUTCDate(d.getUTCDate() - 1);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) throw new Error("INVALID_DATE");
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function buildIcs(input: IcsInput): string {
  const start = dayBefore(input.visitDate);
  const end = addDaysIso(input.visitDate, 0).replace(/-/g, "");
  const stamp = (input.now ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  // UID 에 장소·방문일과 함께 동행을 넣어 같은 날 같은 장소라도 동행별 일정이 서로 다른 식별자를 쓴다 (GPT 88회차 P1-6).
  const uidSeed = [input.placeName, input.visitDate, input.companionLabel].join("|");
  const uid = `visit-check-${start}-${Math.abs(hash(uidSeed)).toString(36)}@gachi-gado-dwae`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//gachi-gado-dwae//visit-check//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeText(`출발 전 한마디 확인 — ${input.placeName} (${input.companionLabel})`)}`,
    `DESCRIPTION:${escapeText(
      [
        `여행지: ${input.placeName}`,
        `동행: ${input.companionLabel}`,
        "",
        "방문 전에 물어볼 문장:",
        input.inquiry,
        "",
        `출처: GenRank.com ${input.weekStart} 측정 주 · v${input.methodologyVersion} / 한국관광공사`,
        `서비스: ${input.url}`,
        "",
        "이 일정은 여행지 예약이 아니라 방문 전날 확인할 일을 적어 둔 것입니다. 방문 조건은 바뀔 수 있으니 현장에 다시 확인해 주세요.",
      ].join("\n"),
    )}`,
    "URL:" + input.url,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:출발 전 한마디 확인",
    "TRIGGER:PT0S",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}
