import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { join } from "node:path";
import test from "node:test";
import matter from "gray-matter";

const row = {
  id: "community-id", author_id: "author-id", slug: "community-locales-test",
  title: "Türkçe başlık", summary: "Türkçe özet", body: "Türkçe içerik", language: "tr",
  cover_image: null, featured_image: null, category_id: null, view_count: 0,
  published_at: "2026-01-01", created_at: "2026-01-01", updated_at: "2026-01-01",
};
const rows = {
  articles: [row],
  profiles: [{ id: row.author_id, slug: "author", display_name: "Author" }],
  article_tags: [],
  article_translations: [{
    article_id: row.id, language: "es", title: "Título español", summary: "Resumen", body: "Contenido",
    updated_at: "2026-01-02",
  }],
};
const requests = [];
const articleMetadataCache = new Map();
let detailFailure = null;
globalThis[Symbol.for("macrometals.test.article-locales")] = {
  from(table) {
    return {
      slugFilter: false,
      select(columns) { requests.push({ table, columns }); return this; },
      eq(column, value) {
        if (column === "slug") this.slugFilter = true;
        requests.push({ table, column, value });
        return this;
      },
      not() { return this; },
      order() { return this; },
      limit() { return this; },
      in(column, values) { requests.push({ table, column, values }); return this; },
      returns() { return this; },
      then(resolve) {
        const failed = detailFailure === "article" && table === "articles" && this.slugFilter
          || detailFailure === "profile" && table === "profiles";
        return Promise.resolve(failed
          ? { data: null, error: { code: "test-error" } }
          : { data: rows[table] ?? [], error: null }).then(resolve);
      },
    };
  },
  async rpc() { return { data: [], error: null }; },
};

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/cache") {
      return nextResolve(`data:text/javascript,export const unstable_cache = (fn, keyParts = []) => {
        if (keyParts[0] !== "public-article-metadata-v1") return fn;
        const cache = globalThis[Symbol.for("macrometals.test.article-metadata-cache")];
        return (...args) => {
          const key = JSON.stringify(args);
          if (!cache.has(key)) cache.set(key, fn(...args));
          return cache.get(key);
        };
      }`, context);
    }
    if (specifier === "@/lib/supabase/public") {
      return nextResolve('data:text/javascript,export const createSupabasePublicClient = () => globalThis[Symbol.for("macrometals.test.article-locales")]', context);
    }
    if (specifier === "@/lib/supabase/server") {
      return nextResolve("data:text/javascript,export const createSupabaseServerClient = async () => null", context);
    }
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../", import.meta.url)).href, context);
    }
    return nextResolve(specifier, context);
  },
});
globalThis[Symbol.for("macrometals.test.article-metadata-cache")] = articleMetadataCache;
const { getArticleBySlug, getArticles, getLatestPublishedArticles, getSearchArticles, searchArticles } = await import("./articles.ts");
hooks.deregister();

test("editorial articles expose all real translations even when English is requested", async () => {
  const directory = join(process.cwd(), "content", "articles", "real-interest-rates-and-gold");
  const files = await readdir(directory);
  const english = matter(await readFile(join(directory, "index.md"), "utf8"));
  const turkish = matter(await readFile(join(directory, "index.tr.md"), "utf8"));
  const expectedLanguages = ["en", ...(files.includes("index.tr.md") ? ["tr"] : []), ...(files.includes("index.es.md") ? ["es"] : [])];
  const en = await getArticleBySlug(english.data.slug, "en");
  const tr = await getArticleBySlug(english.data.slug, "tr");
  assert.deepEqual(en.availableLanguages, expectedLanguages);
  assert.deepEqual(tr.availableLanguages, expectedLanguages);
  assert.equal(tr.language, "tr");
  assert.equal(tr.title, turkish.data.title);
  assert.equal(tr.updatedAt, new Date(turkish.data.updatedAt ?? turkish.data.publishedAt).toISOString());
  if (!files.includes("index.es.md")) {
    const es = await getArticleBySlug(english.data.slug, "es");
    assert.equal(es.language, "en");
    assert.equal(es.title, english.data.title);
    assert.deepEqual(es.availableLanguages, expectedLanguages);
  }
});

test("community articles include the original language alongside translations", async () => {
  const en = await getArticleBySlug(row.slug, "en");
  const es = await getArticleBySlug(row.slug, "es");
  assert.deepEqual(en.availableLanguages, ["es", "tr"]);
  assert.equal(en.language, "tr");
  assert.equal(en.title, row.title);
  assert.deepEqual(es.availableLanguages, ["es", "tr"]);
  assert.equal(es.language, "es");
  assert.equal(es.title, "Título español");
});

test("newsletter article selection uses fresh metadata without loading the full cached article list", async () => {
  const cached = await getArticles("es");
  const translation = rows.article_translations[0];
  const originalTitle = translation.title;
  const originalPublishedAt = row.published_at;
  translation.title = "Updated Spanish title";
  row.published_at = "2099-01-01";
  try {
    assert.equal((await getArticles("es")).find((article) => article.slug === row.slug).title, cached.find((article) => article.slug === row.slug).title);
    const latest = await getLatestPublishedArticles("es");
    assert.equal(latest.find((article) => article.slug === row.slug).title, "Updated Spanish title");
  } finally {
    translation.title = originalTitle;
    row.published_at = originalPublishedAt;
  }
});

test("community titles retain Markdown for display and expose plain text for metadata", async () => {
  const original = row.title;
  row.title = "**Gold**\n- [rates](https://example.com)\n- Silver";
  try {
    const article = await getArticleBySlug(row.slug, "tr");
    assert.equal(article.title, "Gold rates Silver");
    assert.equal(article.titleMarkdown, row.title);
  } finally {
    row.title = original;
  }
});

test("listings omit community bodies and detail requests load only the selected article and language", async () => {
  requests.length = 0;
  const summaries = await getArticles("es");
  assert.equal("body" in summaries.find((item) => item.id === row.id), false);
  assert.ok(requests.filter((item) => item.columns && ["articles", "article_translations"].includes(item.table))
    .every((item) => !item.columns.split(",").map((column) => column.trim()).includes("body")));

  requests.length = 0;
  const article = await getArticleBySlug(row.slug, "es");
  assert.equal(article.body, "Contenido");
  assert.ok(requests.some((item) => item.table === "articles" && item.column === "id" && item.values?.join() === row.id));
  assert.ok(requests.some((item) => item.table === "article_translations" && item.column === "language" && item.values?.join() === "es"));
});

test("search includes the selected translation's full body", async () => {
  const articles = await getSearchArticles("es");
  assert.equal(searchArticles(articles, "Contenido", "es").some((item) => item.id === row.id), true);
  assert.equal(searchArticles(articles, "Türkçe içerik", "es").some((item) => item.id === row.id), false);
});

test("fallback to an original language does not substitute its translation body", async () => {
  rows.article_translations.push({
    article_id: row.id, language: "tr", title: "Different title", summary: "Different summary",
    body: "Different body", updated_at: "2026-01-02",
  });

  try {
    const article = await getArticleBySlug(row.slug, "en");
    assert.equal(article.title, row.title);
    assert.equal(article.body, row.body);
    const results = await getSearchArticles("en");
    assert.equal(results.find((item) => item.id === row.id).body, row.body);
  } finally {
    rows.article_translations.pop();
  }
});

test("community detail read failures are not mistaken for a missing article", async () => {
  await getArticles("en");
  try {
    for (const failure of ["article", "profile"]) {
      detailFailure = failure;
      await assert.rejects(() => getArticleBySlug(row.slug, "en"), /Could not load community article/);
      detailFailure = null;
      assert.equal((await getArticleBySlug(row.slug, "en")).slug, row.slug);
    }

    const profiles = rows.profiles;
    rows.profiles = [];
    try {
      await assert.rejects(() => getArticleBySlug(row.slug, "en"), /Missing community article author/);
    } finally {
      rows.profiles = profiles;
    }
    assert.equal((await getArticleBySlug(row.slug, "en")).slug, row.slug);
  } finally {
    detailFailure = null;
  }
});
