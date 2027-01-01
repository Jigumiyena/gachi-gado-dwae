/**
 * 브라우저 localStorage 기반 「저장한 장소(찜) · 최근 본 곳」 (v1.3, 2026-12-31).
 *
 * - 서버·외부 API 로 아무것도 보내지 않는다. 이 브라우저에만 남는다.
 * - 시크릿 모드·저장 공간 부족·손상된 값처럼 storage 가 실패해도 페이지는 그대로 동작한다.
 * - 화면 스크립트에서 쓰는 부분과 단위 테스트가 같은 순수 함수를 쓰도록 분리했다.
 */

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export const SAVED_PLACES_KEY = "gachi-gado-dwae:v1:saved-places";
export const RECENT_PLACES_KEY = "gachi-gado-dwae:v1:recent-places";
export const MAX_SAVED_PLACES = 30;
export const MAX_RECENT_PLACES = 6;

export type SavedPlaceEntry = { slug: string; name: string; savedAt: number };
export type RecentPlaceEntry = { slug: string; name: string; viewedAt: number };

type LoadResult<T> = { ok: boolean; items: T[] };

function isEntry(value: unknown): value is { slug: string; name: string } & Record<string, unknown> {
  if (!value || typeof value !== "object") return false;
  const e = value as Record<string, unknown>;
  return typeof e.slug === "string" && e.slug.trim().length > 0 && typeof e.name === "string" && e.name.trim().length > 0;
}

function normalize<T extends { slug: string; name: string }>(raw: unknown, timeKey: string, limit: number): T[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of raw) {
    if (!isEntry(item) || seen.has(item.slug)) continue;
    seen.add(item.slug);
    const time = typeof item[timeKey] === "number" && Number.isFinite(item[timeKey] as number) ? (item[timeKey] as number) : 0;
    out.push({ slug: item.slug, name: item.name, [timeKey]: time } as T);
    if (out.length >= limit) break;
  }
  return out;
}

/** 저장한 목록을 읽는다. storage 를 못 쓰거나 값이 깨졌으면 ok=false 와 빈 목록을 돌려준다. */
export function loadSavedPlaces(storage: StorageLike | null): LoadResult<SavedPlaceEntry> {
  if (!storage) return { ok: false, items: [] };
  try {
    const raw = storage.getItem(SAVED_PLACES_KEY);
    if (!raw) return { ok: true, items: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { ok: false, items: [] };
    return { ok: true, items: normalize<SavedPlaceEntry>(parsed, "savedAt", MAX_SAVED_PLACES) };
  } catch {
    return { ok: false, items: [] };
  }
}

/** 최근 본 곳을 읽는다. */
export function loadRecentPlaces(storage: StorageLike | null): LoadResult<RecentPlaceEntry> {
  if (!storage) return { ok: false, items: [] };
  try {
    const raw = storage.getItem(RECENT_PLACES_KEY);
    if (!raw) return { ok: true, items: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { ok: false, items: [] };
    return { ok: true, items: normalize<RecentPlaceEntry>(parsed, "viewedAt", MAX_RECENT_PLACES) };
  } catch {
    return { ok: false, items: [] };
  }
}

/** 목록을 저장한다. 성공하면 true, 저장 공간 부족·보안 예외 등이면 false. */
export function writeList(storage: StorageLike | null, key: string, items: unknown[]): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function clearList(storage: StorageLike | null, key: string): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** 저장 목록에 없으면 맨 앞에 추가(최대 30곳), 있으면 제거한다. 원본 배열은 바꾸지 않는다. */
export function toggleSavedPlace(items: SavedPlaceEntry[], place: { slug: string; name: string }, now: number): SavedPlaceEntry[] {
  const exists = items.some((x) => x.slug === place.slug);
  if (exists) return items.filter((x) => x.slug !== place.slug);
  const next: SavedPlaceEntry = { slug: place.slug, name: place.name, savedAt: now };
  return [next, ...items.filter((x) => x.slug !== place.slug)].slice(0, MAX_SAVED_PLACES);
}

/** 최근 본 곳 맨 앞으로 올린다(중복 제거, 최대 6곳). 원본 배열은 바꾸지 않는다. */
export function addRecentPlace(items: RecentPlaceEntry[], place: { slug: string; name: string }, now: number): RecentPlaceEntry[] {
  const next: RecentPlaceEntry = { slug: place.slug, name: place.name, viewedAt: now };
  return [next, ...items.filter((x) => x.slug !== place.slug)].slice(0, MAX_RECENT_PLACES);
}

// ── v1.7 (2027-01-02): 「우리 가족 출발 준비표」 저장 — 이 브라우저 localStorage 에만 남긴다 ──
export const PREP_SHEETS_KEY = "gachi-gado-dwae:v1:prep-sheets";
export const MAX_PREP_SHEETS = 10;

export type PrepCompanion = "wheelchair" | "stroller" | "dog";
export type StoredPrepPlan = { rental: "site" | "own"; weather: "rain" | "sunny"; dogOff: boolean };
export type StoredPrepSheet = {
  slug: string;
  name: string;
  /** 정렬된 동행 키 (예: wheelchair+stroller) — 같은 장소라도 동행 조합별로 따로 저장한다 */
  comboKey: string;
  companions: PrepCompanion[];
  plan: StoredPrepPlan;
  visitDate: string;
  /** 자료 기준(측정 주 + 방법론 버전) — 바뀌면 이전 체크를 최신 확인으로 간주하지 않는다 */
  version: string;
  checks: Record<string, true>;
  updatedAt: number;
};

function isPrepCompanion(v: unknown): v is PrepCompanion {
  return v === "wheelchair" || v === "stroller" || v === "dog";
}

function normalizePrepSheet(raw: unknown): StoredPrepSheet | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  if (typeof e.slug !== "string" || !e.slug.trim() || typeof e.name !== "string" || !e.name.trim()) return null;
  if (typeof e.comboKey !== "string" || !e.comboKey.trim()) return null;
  if (!Array.isArray(e.companions) || e.companions.length === 0 || !e.companions.every(isPrepCompanion)) return null;
  const p = (e.plan ?? {}) as Record<string, unknown>;
  const plan: StoredPrepPlan = {
    rental: p.rental === "own" ? "own" : "site",
    weather: p.weather === "sunny" ? "sunny" : "rain",
    dogOff: p.dogOff === true,
  };
  const checks: Record<string, true> = {};
  if (e.checks && typeof e.checks === "object" && !Array.isArray(e.checks)) {
    for (const [k, v] of Object.entries(e.checks as Record<string, unknown>)) if (v === true && k.length > 0) checks[k] = true;
  }
  const updatedAt = typeof e.updatedAt === "number" && Number.isFinite(e.updatedAt) ? e.updatedAt : 0;
  return {
    slug: e.slug,
    name: e.name,
    comboKey: e.comboKey,
    companions: e.companions,
    plan,
    visitDate: typeof e.visitDate === "string" ? e.visitDate : "",
    version: typeof e.version === "string" ? e.version : "",
    checks,
    updatedAt,
  };
}

/** 준비표 목록을 읽는다. 저장소를 못 쓰거나 값이 깨졌으면 ok=false 와 빈 목록. */
export function loadPrepSheets(storage: StorageLike | null): LoadResult<StoredPrepSheet> {
  if (!storage) return { ok: false, items: [] };
  try {
    const raw = storage.getItem(PREP_SHEETS_KEY);
    if (!raw) return { ok: true, items: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { ok: false, items: [] };
    const out: StoredPrepSheet[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const s = normalizePrepSheet(item);
      if (!s) continue;
      const key = `${s.slug}::${s.comboKey}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(s);
      if (out.length >= MAX_PREP_SHEETS) break;
    }
    return { ok: true, items: out };
  } catch {
    return { ok: false, items: [] };
  }
}

/** 같은 장소·동행 조합의 준비표를 바꾸고 맨 앞에 둔다(최대 10개). 원본 배열은 바꾸지 않는다. */
export function upsertPrepSheet(items: StoredPrepSheet[], sheet: StoredPrepSheet): StoredPrepSheet[] {
  const rest = items.filter((x) => !(x.slug === sheet.slug && x.comboKey === sheet.comboKey));
  return [sheet, ...rest].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_PREP_SHEETS);
}
