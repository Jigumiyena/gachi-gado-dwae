/**
 * 공공자료에 등록된 홈페이지 문자열 검증 (GPT 87회차 P0-A).
 *
 * `homepageVerified` 는 "한국관광공사 자료의 homepage 문자열에서 열 수 있는 http(s) URL 을 추출했다"는
 * 뜻일 뿐, 그 주소가 지금도 살아 있는 공식 페이지인지 사람이 확인했다는 뜻이 아니다.
 * 그래서 화면에는 "공공자료에 등록된 홈페이지"라고만 쓰고, 없을 때는 시설에 홈페이지가 없다고
 * 단정하지 않는다("바로 열 수 있는 홈페이지 주소를 찾지 못했어요").
 */
export function validHomepage(homepage: string | null | undefined, verified: boolean): string | null {
  if (!verified) return null;
  const h = (homepage ?? "").trim();
  if (!h || !/^https?:\/\//i.test(h)) return null;
  try {
    new URL(h);
  } catch {
    return null;
  }
  return h;
}

export const HOMEPAGE_LINK_LABEL = "공공자료에 등록된 홈페이지 열기";
export const HOMEPAGE_NONE_TEXT =
  "바로 열 수 있는 홈페이지 주소를 찾지 못했어요. 지도에서 해당 시설과 연락처를 확인해 주세요.";
