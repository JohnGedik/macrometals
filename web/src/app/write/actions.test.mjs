import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const src = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(pathToFileURL(resolve(src, `${specifier.slice(2)}.ts`)).href, context);
    }
    if (specifier === "next/cache" || specifier === "next/navigation") {
      return nextResolve(`${specifier}.js`, context);
    }
    return nextResolve(specifier, context);
  },
});

let client;
mock.module("@/lib/supabase/server", {
  namedExports: { createSupabaseServerClient: async () => client },
});
mock.module("@/lib/ensure-profile", {
  namedExports: { ensureProfile: async () => true },
});
mock.module("next/cache", { namedExports: { revalidatePath() {} } });
mock.module("next/navigation", { namedExports: { redirect() {} } });

const { saveArticleAction } = await import("./actions.ts");

test("publishing saves Turkish title and content with an empty summary", async () => {
  const saved = {};
  client = {
    auth: { getUser: async () => ({ data: { user: { id: "author-id" } } }) },
    from(table) {
      const query = {
        select() { return this; },
        eq() { return this; },
        update(values) { saved.article = values; return this; },
        delete() { return this; },
        async maybeSingle() {
          return { data: { id: table === "categories" ? "category-id" : "article-id", published_at: "2026-01-01T00:00:00Z", slug: "original-article-slug" }, error: null };
        },
        async upsert(rows) { saved.translations = rows; return { error: null }; },
      };
      return query;
    },
  };
  const form = new FormData();
  for (const [key, value] of Object.entries({
    article_id: "article-id",
    intent: "publish",
    category: "macro",
    title_en: "**English** [title](https://example.com)",
    summary_en: "English summary",
    content_markdown_en: "English content",
    title_tr: "Turkish title",
    content_markdown_tr: "Turkish content",
  })) form.set(key, value);

  assert.deepEqual(await saveArticleAction(form), { redirectTo: "/articles/original-article-slug" });
  assert.equal(saved.article.published, true);
  assert.equal(saved.article.title, "**English** [title](https://example.com)");
  assert.equal(saved.article.slug, "original-article-slug");
  assert.equal(saved.article.published_at, "2026-01-01T00:00:00Z");
  assert.deepEqual(saved.translations.find((row) => row.language === "tr"), {
    article_id: "article-id",
    language: "tr",
    title: "Turkish title",
    summary: "",
    body: "Turkish content",
    content_markdown: "Turkish content",
  });
});

test("publishing retains partial Turkish and Spanish translations", async () => {
  let savedTranslations;
  const deletedTranslations = [];
  client = {
    auth: { getUser: async () => ({ data: { user: { id: "author-id" } } }) },
    from(table) {
      return {
        select() { return this; },
        eq(column, value) {
          if (table === "article_translations" && column === "language") deletedTranslations.push(value);
          return this;
        },
        update() { return this; },
        delete() { return this; },
        async maybeSingle() {
          return { data: { id: table === "categories" ? "category-id" : "article-id" }, error: null };
        },
        async upsert(rows) { savedTranslations = rows; return { error: null }; },
      };
    },
  };
  const form = new FormData();
  for (const [key, value] of Object.entries({
    article_id: "article-id",
    intent: "publish",
    category: "macro",
    title_en: "English title",
    summary_en: "English summary",
    content_markdown_en: "English content",
    summary_tr: "Turkish summary",
    summary_es: "Spanish summary",
  })) form.set(key, value);

  assert.deepEqual(await saveArticleAction(form), { redirectTo: "/articles/english-title" });
  assert.deepEqual(deletedTranslations, []);
  assert.deepEqual(savedTranslations.find((row) => row.language === "tr"), {
    article_id: "article-id",
    language: "tr",
    title: "",
    summary: "Turkish summary",
    body: "",
    content_markdown: "",
  });
  assert.deepEqual(savedTranslations.find((row) => row.language === "es"), {
    article_id: "article-id",
    language: "es",
    title: "",
    summary: "Spanish summary",
    body: "",
    content_markdown: "",
  });
});

test("saving a full Spanish translation and clearing it on a later save", async () => {
  let savedTranslations;
  const deletedTranslations = [];
  client = {
    auth: { getUser: async () => ({ data: { user: { id: "author-id" } } }) },
    from(table) {
      return {
        select() { return this; },
        eq(column, value) {
          if (table === "article_translations" && column === "language") deletedTranslations.push(value);
          return this;
        },
        update() { return this; },
        delete() { return this; },
        async maybeSingle() {
          return { data: { id: table === "categories" ? "category-id" : "article-id" }, error: null };
        },
        async upsert(rows) { savedTranslations = rows; return { error: null }; },
      };
    },
  };
  const form = new FormData();
  for (const [key, value] of Object.entries({
    article_id: "article-id",
    category: "macro",
    title_en: "English title",
    summary_en: "English summary",
    content_markdown_en: "English content",
    title_es: "Título español",
    summary_es: "Resumen español",
    content_markdown_es: "Contenido español",
  })) form.set(key, value);

  assert.deepEqual(await saveArticleAction(form), { redirectTo: "/write/english-title?saved=1" });
  assert.deepEqual(savedTranslations.find((row) => row.language === "es"), {
    article_id: "article-id",
    language: "es",
    title: "Título español",
    summary: "Resumen español",
    body: "Contenido español",
    content_markdown: "Contenido español",
  });
  assert.deepEqual(deletedTranslations, ["tr"]);

  for (const field of ["title_es", "summary_es", "content_markdown_es"]) form.set(field, "");
  deletedTranslations.length = 0;
  assert.deepEqual(await saveArticleAction(form), { redirectTo: "/write/english-title?saved=1" });
  assert.deepEqual(deletedTranslations, ["tr", "es"]);
  assert.equal(savedTranslations.some((row) => row.language === "es"), false);
});

test("publishing rejects a title with no visible Markdown text", async () => {
  client = { auth: { getUser: async () => ({ data: { user: { id: "author-id" } } }) } };
  const form = new FormData();
  form.set("title_en", "[](https://example.com)");
  form.set("summary_en", "Summary");
  form.set("content_markdown_en", "Content");

  assert.deepEqual(await saveArticleAction(form), { error: "invalid" });
});
