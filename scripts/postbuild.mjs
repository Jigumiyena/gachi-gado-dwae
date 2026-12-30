#!/usr/bin/env node
// dist/sitemap.xml 과 dist/robots.txt 를 빌드 결과에서 생성한다.
import { readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const DIST = path.resolve("dist");
const SITE = (process.env.SITE_ORIGIN || "https://jigumiyena.github.io").replace(/\/$/, "");
const RAW_BASE = process.env.BASE_PATH || "/";
const BASE = RAW_BASE === "/" ? "" : `/${RAW_BASE.replace(/^\/+|\/+$/g, "")}`;

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

const files = await walk(DIST);
const pages = files
  .filter((f) => f.endsWith(".html"))
  .map((f) => "/" + path.relative(DIST, f).replace(/\\/g, "/"))
  .filter((p) => !p.endsWith("/404.html"))
  .sort();

const urls = pages.map((p) => {
  const rel = p === "/index.html" ? "/" : p.replace(/index\.html$/, "");
  return `  <url><loc>${SITE}${BASE}${rel}</loc><changefreq>weekly</changefreq></url>`;
});
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
await writeFile(path.join(DIST, "sitemap.xml"), sitemap, "utf8");
const robots = `User-agent: *\nAllow: /\n\nSitemap: ${SITE}${BASE}/sitemap.xml\n`;
await writeFile(path.join(DIST, "robots.txt"), robots, "utf8");

const publicRobots = path.resolve("public", "robots.txt");
await writeFile(publicRobots, robots, "utf8");

console.log(`postbuild: ${pages.length} pages in sitemap.xml · robots.txt → ${SITE}${BASE}/sitemap.xml`);
if (!existsSync(path.join(DIST, "404.html"))) {
  console.warn("postbuild: 404.html missing");
}
