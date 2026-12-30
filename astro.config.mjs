import { defineConfig } from "astro/config";

// GitHub Pages 프로젝트 저장소(하위 경로) 대응 — GPT 86회차 P0-6.
// 화면: https://<user>.github.io/<repo>/  →  SITE_ORIGIN=https://<user>.github.io  BASE_PATH=/<repo>
// 루트 도메인(사용자 페이지·커스텀 도메인)이면 BASE_PATH 를 비우거나 "/" 로 둔다.
const site = process.env.SITE_ORIGIN || "https://jigumiyena.github.io";
const rawBase = process.env.BASE_PATH || "/";
const base = rawBase === "/" ? "/" : `/${rawBase.replace(/^\/+|\/+$/g, "")}`;

export default defineConfig({
  output: "static",
  site,
  base,
  trailingSlash: "always",
  build: { format: "directory" },
  devToolbar: { enabled: false },
});
