/**
 * 장소 매칭 규칙 (TypeScript 판).
 * 파이썬 수집 파이프라인(scripts/python/match_places.py)과 같은 규칙이며,
 * 공개된 매칭 결과를 검증·문서화하기 위한 단일 기준이다.
 */

export type Region = { province: string | null; district: string | null };

export type MatchSource = { name: string; region: Region };

export type MatchCandidate = {
  id: string;
  name: string;
  address?: string;
  province?: string | null;
  district?: string | null;
};

export type MatchGrade = "A" | "B" | "C" | "D" | "V";

export type ScoredCandidate = {
  candidate: MatchCandidate;
  nameSim: number;
  nameRel: "exact" | "region_prefix" | "similar";
  provMatch: boolean;
  distMatch: boolean;
  score: number;
  blocked: boolean;
  reasons: string[];
};

const PROV: Record<string, string> = {
  서울: "서울", 서울특별시: "서울", 부산: "부산", 부산광역시: "부산", 대구: "대구", 대구광역시: "대구",
  인천: "인천", 인천광역시: "인천", 광주: "광주", 광주광역시: "광주", 대전: "대전", 대전광역시: "대전",
  울산: "울산", 울산광역시: "울산", 세종: "세종", 세종특별자치시: "세종", 경기: "경기", 경기도: "경기",
  강원: "강원", 강원도: "강원", 강원특별자치도: "강원", 충북: "충북", 충청북도: "충북", 충남: "충남",
  충청남도: "충남", 전북: "전북", 전라북도: "전북", 전북특별자치도: "전북", 전남: "전남", 전라남도: "전남",
  경북: "경북", 경상북도: "경북", 경남: "경남", 경상남도: "경남", 제주: "제주", 제주도: "제주", 제주특별자치도: "제주",
};

const PROV_KEYS = Object.keys(PROV).sort((a, b) => b.length - a.length);

function stripBrackets(s: string): string {
  return s.replace(/\[[^\]]*\]/g, " ").replace(/\([^)]*\)/g, " ");
}

export function normalizeName(value: string): string {
  return stripBrackets((value ?? "").normalize("NFKC")).toLowerCase().replace(/[^0-9a-z가-힣]/g, "").trim();
}

export function bigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const pairs = (v: string) => {
    const set = new Set<string>();
    if (v.length < 2) set.add(v);
    for (let i = 0; i < v.length - 1; i++) set.add(v.slice(i, i + 2));
    return set;
  };
  const x = pairs(a);
  const y = pairs(b);
  const overlap = [...x].filter((p) => y.has(p)).length;
  return (2 * overlap) / (x.size + y.size);
}

export function provinceOf(address?: string): string | null {
  if (!address) return null;
  const first = address.split(/\s+/)[0];
  return PROV[first] ?? PROV[first.slice(0, 2)] ?? null;
}

export function districtOf(address?: string): string | null {
  if (!address) return null;
  const parts = address.split(/\s+/);
  for (const p of parts.slice(1, 3)) {
    const m = /^([가-힣]+?)(시|군|구)$/.exec(p);
    if (m) return m[1] + (m[2] === "시" && m[1].length > 1 && m[1].length <= 2 ? "시" : "");
  }
  return null;
}

export function districtStem(d: string | null): string | null {
  return d ? d.replace(/(시|군|구)$/, "") : null;
}

export function regionFromDescription(desc: string): { province: string | null; district: string | null; text: string | null } {
  if (!desc) return { province: null, district: null, text: null };
  const re = new RegExp(`(${PROV_KEYS.join("|")})\\s*(특별자치도|특별시|광역시|도)?\\s*([가-힣]{2,6}?(?:시|군|구))?`);
  const m = re.exec(desc);
  if (!m) return { province: null, district: null, text: null };
  return { province: PROV[m[1]] ?? null, district: m[3] ?? null, text: m[0] };
}

export function scoreCandidate(source: MatchSource, cand: MatchCandidate): ScoredCandidate {
  const sname = normalizeName(source.name);
  const cnameRaw = (cand.name ?? "").normalize("NFKC");
  const cname = normalizeName(cnameRaw);
  const reasons: string[] = [];

  let nameSim: number;
  let nameRel: ScoredCandidate["nameRel"];
  if (sname && cname === sname) {
    nameSim = 1.0;
    nameRel = "exact";
  } else if (sname && cname.endsWith(sname) && cname.length - sname.length > 0 && cname.length - sname.length <= 4 && PROV[cname.slice(0, cname.length - sname.length).slice(0, 2)]) {
    nameSim = 0.95;
    nameRel = "region_prefix";
  } else {
    nameSim = bigramSimilarity(sname, cname);
    nameRel = "similar";
  }

  const cprov = cand.province ?? provinceOf(cand.address);
  const cdist = cand.district ?? districtOf(cand.address);

  if (/(점|지점)$/.test(cnameRaw.trim()) && !/(점|지점)$/.test(stripBrackets(source.name).trim())) reasons.push("BRANCH_MISMATCH");
  if (/[·]| 및 /.test(cnameRaw)) reasons.push("COMPOUND_CANDIDATE");
  if (source.region.province && cprov && source.region.province !== cprov) reasons.push("PROVINCE_CONFLICT");

  const provMatch = Boolean(source.region.province && cprov && source.region.province === cprov);
  const distMatch = Boolean(source.region.district && cdist && districtStem(source.region.district) === districtStem(cdist));

  const score = nameSim * 55 + (provMatch ? 10 : 0) + (distMatch ? 10 : 0);
  return { candidate: cand, nameSim: Math.round(nameSim * 1000) / 1000, nameRel, provMatch, distMatch, score: Math.round(score * 10) / 10, blocked: reasons.length > 0, reasons };
}

export type MatchDecision = { grade: MatchGrade; best?: ScoredCandidate; margin?: number };

/**
 * 등급 규칙 (설계안의 90점 기준은 GenRank에 주소·좌표가 없어 도달 불가 → 증거 조합으로 대체):
 * A: 이름 ≥ 0.95 + 이름 일치 후보가 전체 검색 결과에서 유일 + 시도 또는 시군구 일치 + 차단 없음
 * B: 이름 ≥ 0.95 + 유일, 지역 근거 없음
 * C: 이름 ≥ 대략 0.7 또는 이름 일치 후보가 여러 개
 * D: 나머지
 */
export function chooseMatch(source: MatchSource, candidates: MatchCandidate[]): MatchDecision {
  const scored = candidates
    .map((c) => scoreCandidate(source, c))
    .sort((a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id));
  const best = scored[0];
  if (!best || best.blocked) return { grade: "D", best };
  const strongIds = new Set(scored.filter((s) => s.nameSim >= 0.95 && !s.blocked).map((s) => s.candidate.id));
  const margin = Math.round((best.score - (scored[1]?.score ?? 0)) * 10) / 10;
  if (best.nameSim >= 0.95 && best.score >= 55) {
    if (strongIds.size === 1 && (best.provMatch || best.distMatch)) return { grade: "A", best, margin };
    if (strongIds.size === 1) return { grade: "B", best, margin };
    return { grade: "C", best, margin };
  }
  if (best.nameSim >= 0.7) return { grade: "C", best, margin };
  return { grade: "D", best, margin };
}
