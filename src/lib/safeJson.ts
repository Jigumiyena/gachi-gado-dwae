/**
 * 인라인 JSON(<script type="application/json"> · application/ld+json) 직렬화 (2026-12-30 보안 점검 P2).
 * 데이터 안의 `<`(예: `</script>` 문자열)가 스크립트 종료 태그로 해석되지 않도록
 * `<` → `\u003c` 로 이스케이프한다. JSON.parse 결과는 원래 값과 같다.
 */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
