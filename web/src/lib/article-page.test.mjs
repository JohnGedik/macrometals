import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const src = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixtureKey = Symbol.for("macrometals.test.article-dashboard-link");
const componentStub = `data:text/javascript,${encodeURIComponent(`
  export const Avatar = () => null;
  export const CommentSection = () => null;
  export const ShareActions = () => null;
  export const VoteWidget = () => null;
  export const ArticleViewTracker = () => null;
  export const ArticleSpeech = () => null;
  export const ArticleTitle = () => null;
  export const ArticleCard = () => null;
  export const JsonLd = () => null;
  export const CommunityNotice = () => null;
  export const ReportControl = () => null;
  export const SaveArticleControl = () => null;
`)}`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/link") return nextResolve("next/link.js", context);
    if (specifier === "next/image") return nextResolve("next/image.js", context);
    if (specifier === "next/navigation") {
      return nextResolve('data:text/javascript,export const notFound = () => { throw new Error("not found") }; export const permanentRedirect = (url) => { throw Object.assign(new Error("redirect"), { url }) }', context);
    }
    if (specifier.startsWith("@/components/")) return nextResolve(componentStub, context);
    if (specifier === "@/lib/articles") {
      return nextResolve('data:text/javascript,export const getArticleBySlug = async () => globalThis[Symbol.for("macrometals.test.article-dashboard-link")].article; export const getArticles = async () => []', context);
    }
    if (specifier === "@/lib/locale") {
      return nextResolve('data:text/javascript,export const getLocale = async () => globalThis[Symbol.for("macrometals.test.article-dashboard-link")].locale', context);
    }
    if (specifier === "@/lib/supabase/server") {
      return nextResolve("data:text/javascript,export const createSupabaseServerClient = async () => null", context);
    }
    if (specifier.startsWith("@/")) return nextResolve(pathToFileURL(resolve(src, `${specifier.slice(2)}.ts`)).href, context);
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.endsWith(".tsx")) return nextLoad(url, context);
    const result = nextLoad(url, { ...context, format: "module" });
    return {
      format: "module",
      shortCircuit: true,
      source: ts.transpileModule(String(result.source), {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
      }).outputText,
    };
  },
});

const { default: ArticlePage, generateMetadata } = await import("../app/articles/[slug]/page.tsx");
const article = {
  id: "article-id",
  slug: "example",
  title: "Example",
  summary: "Article summary",
  body: "Article body",
  publishedAt: "2026-01-01",
  updatedAt: "2026-01-01",
  author: { displayName: "Author", slug: "author", bio: "" },
};

async function renderArticle(locale, tags) {
  globalThis[fixtureKey] = { locale, article: { ...article, tags } };
  const page = await ArticlePage({ params: Promise.resolve({ slug: article.slug }), searchParams: Promise.resolve({}) });
  return load(renderToStaticMarkup(page));
}

test("the article summary links to the first relevant dashboard in each locale", async () => {
  for (const [locale, tags, href, label] of [
    ["en", ["Gold", "Silver"], "/gold", "Explore the Gold dashboard"],
    ["tr", ["Altın"], "/tr/gold", "Altın dashboardunu keşfedin"],
    ["es", ["Copper"], "/es/copper", "Explora el panel de Cobre"],
  ]) {
    const $ = await renderArticle(locale, tags);
    const link = $(".article-deck + .article-hero-dashboard-link");
    assert.equal(link.length, 1);
    assert.equal(link.attr("href"), href);
    assert.match(link.text(), new RegExp(label));
    assert.equal($(".article-dashboard-link a").attr("href"), href);
  }
});

test("articles without a commodity tag do not show a dashboard link", async () => {
  const $ = await renderArticle("en", ["Inflation"]);
  assert.equal($(".article-hero-dashboard-link").length, 0);
  assert.equal($(".article-dashboard-link").length, 0);
});

test("the outdated newsletter slug permanently redirects to today's article in the recipient locale", async () => {
  globalThis[fixtureKey] = { locale: "tr", article };
  await assert.rejects(
    () => generateMetadata({ params: Promise.resolve({ slug: "us-treasury-auction-outlook" }) }),
    (error) => error.message === "redirect"
      && error.url === "/tr/articles/75-billion-us-treasury-auction-strong-demand-but-warning-signs-remain",
  );
});
