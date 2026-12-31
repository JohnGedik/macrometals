import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mock, test } from "node:test";
import sharp from "sharp";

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
const invalidatedTags = [];
mock.module("@/lib/supabase/server", {
  namedExports: { createSupabaseServerClient: async () => client },
});
mock.module("@/lib/ensure-profile", {
  namedExports: { ensureProfile: async () => true },
});
mock.module("next/cache", { namedExports: { revalidatePath() {}, updateTag(tag) { invalidatedTags.push(tag); } } });
mock.module("next/navigation", { namedExports: { redirect(url) { throw new Error(`REDIRECT:${url}`); } } });

const { saveArticleAction, deleteArticleAction } = await import("./actions.ts");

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

function imageTestClient({ uploadError = null, saveError = null, translationError = null } = {}) {
  const state = {};
  client = {
    auth: { getUser: async () => ({ data: { user: { id: "author-id" } } }) },
    storage: { from: (bucket) => ({
      async upload(path, data, options) {
        state.upload = { bucket, path, data, options };
        return { error: uploadError };
      },
      getPublicUrl: (path) => ({ data: { publicUrl: `https://example.test/${path}` } }),
      async remove(paths) { state.removed = paths; return { error: null }; },
    }) },
    from(table) {
      return {
        select() { return this; },
        eq() { return this; },
        update(values) { state.article = values; this.isUpdate = true; return this; },
        insert(values) { state.article = values; return this; },
        delete() { return this; },
        async maybeSingle() {
          if (this.isUpdate && saveError) return { data: null, error: saveError };
          return { data: { id: table === "categories" ? "category-id" : "article-id", slug: "original" }, error: null };
        },
        async single() { return saveError ? { data: null, error: saveError } : { data: { id: "article-id" }, error: null }; },
        async upsert() { return { error: translationError }; },
      };
    },
  };
  return state;
}

function imageTestForm(file) {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    article_id: "article-id",
    category: "macro",
    title_en: "English title",
    summary_en: "English summary",
    content_markdown_en: "English content",
    featured_image: "https://example.test/old.jpg",
  })) data.set(key, value);
  data.set("featured_image_file", file);
  return data;
}

test("saving an article uploads a resized WebP and uses its URL", async () => {
  invalidatedTags.length = 0;
  const state = imageTestClient();
  const image = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#80aacc" } }).png().toBuffer();
  const form = imageTestForm(new File([image], "photo.png", { type: "image/png" }));

  assert.deepEqual(await saveArticleAction(form), { redirectTo: "/write/original?saved=1" });
  assert.equal(state.upload.bucket, "article-images");
  assert.match(state.upload.path, /^author-id\/[0-9a-f-]+\.webp$/);
  assert.deepEqual(state.upload.options, { contentType: "image/webp", cacheControl: "31536000" });
  const metadata = await sharp(state.upload.data).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 1600);
  assert.equal(metadata.height, 800);
  assert.equal(state.article.featured_image, `https://example.test/${state.upload.path}`);
  assert.equal(state.article.cover_image, state.article.featured_image);
  assert.deepEqual(invalidatedTags, ["articles"]);
});

test("invalid or oversized article images are rejected before upload", async () => {
  for (const file of [
    new File(["invalid"], "photo.gif", { type: "image/gif" }),
    new File([new Uint8Array(3 * 1024 * 1024 + 1)], "photo.png", { type: "image/png" }),
    new File(["not an image"], "photo.png", { type: "image/png" }),
  ]) {
    const state = imageTestClient();
    assert.deepEqual(await saveArticleAction(imageTestForm(file)), { error: "imageInvalid" });
    assert.equal(state.upload, undefined);
    assert.equal(state.article, undefined);
  }
});

test("upload failures do not save the article and failed saves clean up new images", async () => {
  const image = await sharp({ create: { width: 20, height: 10, channels: 3, background: "#ffffff" } }).png().toBuffer();
  const form = imageTestForm(new File([image], "photo.png", { type: "image/png" }));
  let state = imageTestClient({ uploadError: { message: "upload failed" } });
  assert.deepEqual(await saveArticleAction(form), { error: "imageUpload" });
  assert.equal(state.article, undefined);

  state = imageTestClient({ saveError: { code: "save-failed" } });
  assert.deepEqual(await saveArticleAction(form), { error: "save" });
  assert.deepEqual(state.removed, [state.upload.path]);

  form.delete("article_id");
  state = imageTestClient({ saveError: { code: "save-failed" } });
  assert.deepEqual(await saveArticleAction(form), { error: "save" });
  assert.deepEqual(state.removed, [state.upload.path]);
});

test("a later translation failure does not remove the image referenced by the saved article", async () => {
  invalidatedTags.length = 0;
  const image = await sharp({ create: { width: 20, height: 10, channels: 3, background: "#ffffff" } }).png().toBuffer();
  const state = imageTestClient({ translationError: { code: "translation-failed" } });
  assert.deepEqual(await saveArticleAction(imageTestForm(new File([image], "photo.png", { type: "image/png" }))), { error: "save" });
  assert.equal(state.article.featured_image, `https://example.test/${state.upload.path}`);
  assert.equal(state.removed, undefined);
  assert.deepEqual(invalidatedTags, ["articles"]);
});

test("deleting an article invalidates cached article lists and pages", async () => {
  invalidatedTags.length = 0;
  client = {
    auth: { getUser: async () => ({ data: { user: { id: "author-id" } } }) },
    from: () => ({
      delete() { return this; },
      eq() { return this; },
      then(resolve) { return Promise.resolve({ error: null }).then(resolve); },
    }),
  };
  const form = new FormData();
  form.set("article_id", "article-id");
  await assert.rejects(() => deleteArticleAction(form), /REDIRECT:\/profile\?deleted=1/);
  assert.deepEqual(invalidatedTags, ["articles"]);
});
