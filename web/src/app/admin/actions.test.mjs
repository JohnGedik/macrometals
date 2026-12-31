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

let saved;
let moderationClient;
const invalidatedTags = [];
mock.module("@/lib/supabase/server", {
  namedExports: {
    createSupabaseServerClient: async () => moderationClient ?? ({
      auth: { getUser: async () => ({ data: { user: { email: "admin@example.com" } } }) },
      from: () => ({
        upsert(values) { saved = values; return this; },
        select() { return this; },
        async maybeSingle() { return { data: { key: "home-intro" }, error: null }; },
      }),
    }),
  },
});
mock.module("@/lib/admin", { namedExports: { isSiteAdmin: () => true } });
mock.module("next/cache", { namedExports: { revalidatePath() {}, updateTag(tag) { invalidatedTags.push(tag); } } });
mock.module("next/navigation", {
  namedExports: { redirect: (url) => { throw new Error(url); } },
});

const { moderateReportAction, saveSiteSectionAction } = await import("./actions.ts");
const { getSiteSectionMarkdown } = await import("../../lib/site-section.ts");
const fields = ["content_markdown", "content_markdown_tr", "content_markdown_es"];

function form() {
  const data = new FormData();
  data.set("key", "home-intro");
  return data;
}

test("top section saves 5,200 characters for each language", async () => {
  const data = form();
  for (const field of fields) data.set(field, "a".repeat(5200));
  await assert.rejects(saveSiteSectionAction(data), /notice=section-saved/);
  for (const field of fields) assert.equal(saved[field].length, 5200);
});

test("top section rejects more than 5,200 characters in each language", async () => {
  for (const field of fields) {
    const data = form();
    data.set(field, "a".repeat(5201));
    saved = undefined;
    await assert.rejects(saveSiteSectionAction(data), /error=invalid-section/);
    assert.equal(saved, undefined);
  }
});

test("the saved New Year greetings expire without changing other Top Section text", () => {
  const before = Date.parse("2027-01-05T04:59:59Z");
  const after = Date.parse("2027-01-05T05:00:00Z");
  const prefix = "# Market update\r\n\r\nA separate paragraph.\r\n\r\n";
  const suffix = "\r\n\r\nAnother editorial paragraph.";
  const titles = {
    en: "Happy New Year 2027!",
    tr: "Mutlu Yıllar 2027!",
    es: "¡Feliz Año Nuevo 2027!",
  };
  const content = (title) => `${prefix}🎆 **${title}** Best wishes! 🥂✨${suffix}`;
  const section = {
    key: "home-intro",
    contentMarkdown: content(titles.en),
    contentMarkdownTr: content(titles.tr),
    contentMarkdownEs: content(titles.es),
  };
  for (const locale of Object.keys(titles)) {
    assert.equal(getSiteSectionMarkdown(section, locale, before), content(titles[locale]));
    assert.equal(getSiteSectionMarkdown(section, locale, after), prefix + suffix);
  }
  assert.equal(getSiteSectionMarkdown({ ...section, contentMarkdownEs: "" }, "es", after), prefix + suffix);
  assert.equal(getSiteSectionMarkdown({ ...section, key: "other-section" }, "en", after), content(titles.en));
  assert.equal(getSiteSectionMarkdown({ ...section, contentMarkdown: content("Happy New Year 2028!") }, "en", after), content("Happy New Year 2028!"));
});

test("moderation invalidates article caches only when an article is removed", async () => {
  moderationClient = {
    auth: { getUser: async () => ({ data: { user: { id: "admin-id" } } }) },
    from: () => ({
      delete() { return this; },
      update() { return this; },
      eq() { return this; },
      then(resolve) { return Promise.resolve({ error: null }).then(resolve); },
    }),
  };
  try {
    for (const [targetType, action, expected] of [
      ["article", "remove", ["articles"]],
      ["article", "dismiss", []],
      ["discussion", "remove", []],
    ]) {
      invalidatedTags.length = 0;
      const data = new FormData();
      data.set("report_id", "32000000-0000-4000-8000-000000000001");
      data.set("target_id", "32000000-0000-4000-8000-000000000002");
      data.set("target_type", targetType);
      data.set("moderation_action", action);
      await assert.rejects(() => moderateReportAction(data), /notice=resolved/);
      assert.deepEqual(invalidatedTags, expected);
    }
  } finally {
    moderationClient = undefined;
  }
});
