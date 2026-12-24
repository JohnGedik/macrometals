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
globalThis[Symbol.for("macrometals.test.article-locales")] = {
  from(table) {
    return {
      select() { return this; },
      eq() { return this; },
      not() { return this; },
      order() { return this; },
      limit() { return this; },
      in() { return this; },
      then(resolve) { return Promise.resolve({ data: rows[table] ?? [], error: null }).then(resolve); },
    };
  },
  async rpc() { return { data: [], error: null }; },
};

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/cache") {
      return nextResolve("data:text/javascript,export const unstable_cache = (fn) => fn", context);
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
const { getArticleBySlug } = await import("./articles.ts");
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
