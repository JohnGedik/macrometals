import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import matter from "gray-matter";
import { getTagLabel } from "./i18n.ts";
import { indicatorExplainerSlugs } from "./indicator-explainers.ts";

const articlesDirectory = join(process.cwd(), "content", "articles");
const requiredFields = ["id", "slug", "title", "summary", "coverImage", "publishedAt", "tags", "author"];

test("editorial article frontmatter is complete and internally consistent", async () => {
  const entries = await readdir(articlesDirectory, { withFileTypes: true });
  const slugs = new Set();
  const ids = new Set();

  for (const entry of entries.filter((entry) => entry.isDirectory())) {
    const englishSource = await readFile(join(articlesDirectory, entry.name, "index.md"), "utf8");
    const english = matter(englishSource);
    assert.ok(english.content.trim(), `${entry.name}: English body is empty`);
    assertFrontmatter(entry.name, english.data);
    assert.equal(english.data.slug, entry.name, `${entry.name}: slug must match the directory`);
    assert.ok(!slugs.has(english.data.slug), `${english.data.slug}: duplicate slug`);
    assert.ok(!ids.has(english.data.id), `${english.data.id}: duplicate id`);
    slugs.add(english.data.slug);
    ids.add(english.data.id);

    let translatedSource;
    try {
      translatedSource = await readFile(join(articlesDirectory, entry.name, "index.tr.md"), "utf8");
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") continue;
      throw error;
    }

    const translated = matter(translatedSource);
    assert.ok(translated.content.trim(), `${entry.name}: Turkish body is empty`);
    assertFrontmatter(entry.name, translated.data);
    assert.equal(translated.data.id, english.data.id, `${entry.name}: translated id differs`);
    assert.equal(translated.data.slug, english.data.slug, `${entry.name}: translated slug differs`);
  }
});

test("indicator explainers point to published editorial articles", async () => {
  const articleSlugs = new Set(
    (await readdir(articlesDirectory, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => name),
  );

  assert.equal(indicatorExplainerSlugs["real-rates"], "real-interest-rates-and-gold");
  assert.equal(indicatorExplainerSlugs["live-real-rates"], "real-interest-rates-and-gold");
  assert.equal(indicatorExplainerSlugs["gold-seasonality"], "gold-seasonality-by-month");
  assert.equal(indicatorExplainerSlugs["dxy"], undefined);
  for (const slug of Object.values(indicatorExplainerSlugs)) {
    assert.ok(articleSlugs.has(slug), `Missing article for explainer slug ${slug}`);
  }
});

test("editorial tags have Turkish labels", () => {
  assert.equal(getTagLabel("Seasonality", "tr"), "Mevsimsellik");
  assert.equal(getTagLabel("Industry", "tr"), "Sanayi");
  assert.equal(getTagLabel("Central Banks", "tr"), "Merkez Bankaları");
});

function assertFrontmatter(name, data) {
  for (const field of requiredFields) {
    assert.ok(data[field] !== undefined && data[field] !== "", `${name}: missing ${field}`);
  }
  assert.match(String(data.id), /^[0-9a-f-]{36}$/i, `${name}: invalid id`);
  assert.match(String(data.slug), /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `${name}: invalid slug`);
  assert.ok(!Number.isNaN(Date.parse(String(data.publishedAt))), `${name}: invalid publishedAt`);
  assert.ok(Array.isArray(data.tags) && data.tags.length > 0, `${name}: tags must be non-empty`);
  assert.ok(data.author && typeof data.author === "object", `${name}: invalid author`);
  for (const field of ["slug", "displayName", "bio", "avatarUrl"]) {
    assert.ok(data.author[field], `${name}: missing author.${field}`);
  }
}
