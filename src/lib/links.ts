const GENRANK_BASE = "https://www.genrank.com/ko-kr";

/**
 * GitHub Pages 프로젝트 하위 경로 대응 (GPT 86회차 P0-6).
 * astro.config.mjs 의 base(=`BASE_PATH` 환경변수, 기본 "/")가 import.meta.env.BASE_URL 로 들어온다.
 * 사이트 안의 모든 내부 링크는 이 헬퍼를 거쳐야 루트 절대 경로가 깨지지 않는다.
 */
const RAW_BASE = (import.meta.env.BASE_URL as string | undefined) || "/";
export const BASE_PATH = RAW_BASE === "/" ? "" : RAW_BASE.replace(/\/$/, "");

export function withBase(path: string): string {
  if (!path.startsWith("/")) return path;
  if (BASE_PATH && (path === BASE_PATH || path.startsWith(BASE_PATH + "/"))) return path;
  if (path === "/") return `${BASE_PATH}/`;
  return `${BASE_PATH}${path}`;
}

export const questionUrl = (slug: string) => `${GENRANK_BASE}/q/${slug}`;
export const entityUrl = (slug: string) => `${GENRANK_BASE}/e/${encodeURI(slug)}`;
export const categoryUrl = (key: string) => `${GENRANK_BASE}/c/${key}`;

export function mapUrl(name: string, address?: string): string {
  const query = [name, address].filter(Boolean).join(" ");
  return `https://map.kakao.com/link/search/${encodeURIComponent(query)}`;
}

export function searchMapUrl(name: string): string {
  return `https://map.kakao.com/link/search/${encodeURIComponent(name)}`;
}

export const placePath = (slug: string) => withBase(`/places/${slug}/`);
export const questionPath = (slug: string) => withBase(`/questions/${slug}/`);
export const categoryPath = (key: string) => withBase(`/categories/${key}/`);
export const companionPath = (c: string) => withBase(`/with/${c}/`);

export const KTO_WITH_DATA_URL = "https://www.data.go.kr/data/15101897/openapi.do";
export const KTO_PET_DATA_URL = "https://www.data.go.kr/data/15135102/openapi.do";
export const GENRANK_URL = "https://www.genrank.com/ko-kr";
export const GENRANK_API_DOCS_URL = "https://www.genrank.com/api/v2/docs.md";
