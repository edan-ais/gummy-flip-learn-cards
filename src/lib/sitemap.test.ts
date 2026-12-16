import { describe, expect, it } from "vitest";
import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { sitemapStaticPaths, sitemapXML } from "./sitemap";

const root = createRootRoute({ staticData: { sitemap: false } });
const home = createRoute({ getParentRoute: () => root, path: "/", staticData: { sitemap: true } });
const download = createRoute({ getParentRoute: () => root, path: "download", staticData: { sitemap: true } });
const auth = createRoute({ getParentRoute: () => root, path: "auth", staticData: { sitemap: false } });
const privateLayout = createRoute({ getParentRoute: () => root, id: "_authenticated", staticData: { sitemap: "exclude-subtree" } });
const courses = createRoute({ getParentRoute: () => privateLayout, path: "courses", staticData: { sitemap: true } });
const exam = createRoute({ getParentRoute: () => privateLayout, path: "exam/$examId", staticData: { sitemap: true } });
const router = createRouter({ routeTree: root.addChildren([home, download, auth, privateLayout.addChildren([courses, exam])]) });

describe("public sitemap", () => {
  it("includes public pages and excludes sign-in and the entire private subtree", () => {
    expect(sitemapStaticPaths(router)).toEqual(["/", "/download"]);
  });
  it("uses StudyLamb's public domain without invented modification dates", () => {
    const xml = sitemapXML("https://studylamb.com", [{ path: "/" }, { path: "/download" }]);
    expect(xml).toContain("<loc>https://studylamb.com/</loc>");
    expect(xml).toContain("<loc>https://studylamb.com/download</loc>");
    expect(xml).not.toContain("<lastmod>");
  });
  it("rejects external paths and deduplicates entries", () => {
    expect(() => sitemapXML("https://studylamb.com", [{ path: "//other.example" }])).toThrow("Invalid sitemap path");
    expect(sitemapXML("https://studylamb.com", [{ path: "/" }, { path: "/" }]).match(/<url>/g)).toHaveLength(1);
  });
});
