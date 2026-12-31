/**
 * v1.6 (2026-12-31) 추가 계산 ① — 자료 대조로 실제 행동이 바뀌는 곳.
 *
 * 사람 검수(온라인 자료 대조, 2026-12-30)한 대표 10곳에서
 * "무엇을 바꿔야 하는가"를 세 가지로 나눠 센다.
 *  - 준비물·대여: `conflicts.ts` 에서 rentalAffected 로 표시된 검수 사례가 있는 곳
 *  - 방문·숙소 선택: 공식 안내에서 확인된 이용 제한(공백→제한·기간 한정)으로
 *    장소·숙소·방문일을 바꿔야 하는 곳 (검수 사례 kind = gap | period, 반려동물)
 *  - 확인 전화: 대조 결과나 검수 사례의 다음 행동에 실제 전화번호가 적힌 곳
 * 모든 값은 데이터에서 계산하며, 숫자를 코드에 직접 적지 않는다.
 */
import type { Place } from "./types";
import { CONFLICT_CASES } from "./conflicts";

export type ActionChangeKey = "supplies" | "visit" | "call";

export type ActionChangeGroup = {
  key: ActionChangeKey;
  label: string;
  shortLabel: string;
  count: number;
  total: number;
  slugs: string[];
  names: string[];
  /** call 그룹에서만 채워진다 — 원문에 적힌 전화번호 */
  phones: string[];
};

export type ActionChangeOverlap = { slug: string; name: string; labels: string[] };

export type AuditActionSummary = {
  audited: number;
  diff: number;
  union: number;
  /** v1.6.1 — 준비물·대여 + 방문·숙소 (확인 전화번호는 빼고) 합친 '행동이 바뀌는 곳' */
  change: { count: number; slugs: string[]; names: string[]; overlap: number };
  supplies: ActionChangeGroup;
  visit: ActionChangeGroup;
  call: ActionChangeGroup;
  overlaps: ActionChangeOverlap[];
};

const PHONE_RE = /0\d{1,2}-\d{3,4}-\d{4}/g;

export const ACTION_CHANGE_LABELS: Record<ActionChangeKey, { label: string; shortLabel: string }> = {
  supplies: { label: "준비물·대여 판단이 바뀌는 곳", shortLabel: "준비물·대여" },
  visit: { label: "방문·숙소 선택이 바뀌는 곳", shortLabel: "방문·숙소" },
  call: { label: "원문에 확인 전화번호가 있는 곳", shortLabel: "확인 전화" },
};

function phonesIn(text: string): string[] {
  const found = text.match(PHONE_RE) ?? [];
  return [...new Set(found)];
}

export function auditActionSummary(places: Place[]): AuditActionSummary {
  const audited = places.filter((p) => p.onlineAudit);
  const nameOf = (slug: string) => places.find((p) => p.slug === slug)?.name ?? slug;

  const inAudited = (slugs: Set<string>) => audited.map((p) => p.slug).filter((s) => slugs.has(s));

  // ① 준비물·대여 — 대여 가능 여부 때문에 준비물 결정이 바뀌는 검수 사례
  const suppliesSet = new Set(
    CONFLICT_CASES.filter((c) => c.rentalAffected).map((c) => c.placeSlug),
  );
  const suppliesSlugs = inAudited(suppliesSet);

  // ② 방문·숙소 선택 — 공식 안내에서 확인된 이용 제한(입장·입실 불가, 기간 한정)
  const visitSet = new Set(
    CONFLICT_CASES.filter((c) => c.fixByCompanion?.dog === "dog" && (c.kind === "gap" || c.kind === "period"))
      .map((c) => c.placeSlug),
  );
  const visitSlugs = inAudited(visitSet);

  // ③ 확인 전화 — 대조 결과(요약·항목)나 검수 사례의 다음 행동에 전화번호가 적힌 곳
  const callSlugs: string[] = [];
  const phones: string[] = [];
  for (const p of audited) {
    const a = p.onlineAudit!;
    const text = [
      a.summary,
      ...a.items.map((i) => i.text),
      ...CONFLICT_CASES.filter((c) => c.placeSlug === p.slug).map((c) => c.action),
    ].join(" ");
    const found = phonesIn(text);
    if (found.length) {
      callSlugs.push(p.slug);
      for (const ph of found) if (!phones.includes(ph)) phones.push(ph);
    }
  }

  const total = audited.length;
  const diff = audited.filter((p) => p.onlineAudit!.status === "diff").length;
  const group = (key: ActionChangeKey, slugs: string[], extraPhones: string[] = []): ActionChangeGroup => ({
    key,
    label: ACTION_CHANGE_LABELS[key].label,
    shortLabel: ACTION_CHANGE_LABELS[key].shortLabel,
    count: slugs.length,
    total,
    slugs,
    names: slugs.map(nameOf),
    phones: extraPhones,
  });

  const groups: ActionChangeGroup[] = [
    group("supplies", suppliesSlugs),
    group("visit", visitSlugs),
    group("call", callSlugs, phones),
  ];

  const changeSet = new Set<string>([...suppliesSlugs, ...visitSlugs]);
  const changeSlugs = inAudited(changeSet);
  const changeOverlap = suppliesSlugs.filter((s) => visitSet.has(s)).length;

  const unionSet = new Set<string>([...suppliesSlugs, ...visitSlugs, ...callSlugs]);
  const overlaps: ActionChangeOverlap[] = [...unionSet]
    .map((slug) => ({
      slug,
      name: nameOf(slug),
      labels: groups.filter((g) => g.slugs.includes(slug)).map((g) => g.shortLabel),
    }))
    .filter((o) => o.labels.length > 1)
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));

  return {
    audited: total,
    diff,
    union: unionSet.size,
    change: { count: changeSlugs.length, slugs: changeSlugs, names: changeSlugs.map(nameOf), overlap: changeOverlap },
    supplies: groups[0],
    visit: groups[1],
    call: groups[2],
    overlaps,
  };
}
