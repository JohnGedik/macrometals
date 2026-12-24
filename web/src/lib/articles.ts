import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import matter from "gray-matter";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { getTagLabel, type Locale } from "@/lib/i18n";
import { unstable_cache } from "next/cache";
import { articleTitleText } from "@/lib/article-title";

export type Author = {
  id?: string;
  slug: string;
  username?: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
};

export type Article = {
  id: string;
  slug: string;
  title: string;
  titleMarkdown?: string;
  summary: string;
  body: string;
  coverImage: string;
  publishedAt: string;
  updatedAt: string;
  author: Author;
  tags: string[];
  authorId?: string;
  category?: string;
  language?: Locale;
  availableLanguages?: Locale[];
  upvotes?: number;
  downvotes?: number;
  score?: number;
  userVote?: -1 | 0 | 1;
  viewCount?: number;
};

type ArticleMetadata = Omit<Article, "body">;

function withPlainTitle(article: Article): Article {
  return { ...article, titleMarkdown: article.title, title: articleTitleText(article.title) };
}

function isoDate(value: unknown, field: string): string {
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.valueOf())) throw new Error(`Article Markdown has an invalid ${field}.`);
  return date.toISOString();
}

function parseMarkdownArticle(source: string): Article {
  const { data, content } = matter(source);
  const author = data.author as Record<string, unknown> | undefined;
  const tags = Array.isArray(data.tags) ? data.tags.map(String) : [];

  if (!author || typeof data.slug !== "string" || typeof data.title !== "string") {
    throw new Error("Article Markdown is missing required frontmatter: slug, title, or author.");
  }

  const metadata: ArticleMetadata = {
    id: String(data.id ?? data.slug),
    slug: data.slug,
    title: data.title,
    summary: String(data.summary ?? ""),
    coverImage: String(data.coverImage ?? ""),
    publishedAt: isoDate(data.publishedAt, "publishedAt"),
    updatedAt: isoDate(data.updatedAt ?? data.publishedAt, "updatedAt"),
    author: {
      slug: String(author.slug ?? ""),
      displayName: String(author.displayName ?? "Author"),
      bio: String(author.bio ?? ""),
      avatarUrl: typeof author.avatarUrl === "string" ? author.avatarUrl : null,
    },
    tags,
    language: "en",
    availableLanguages: ["en"],
  };

  return { ...metadata, body: content.trim() };
}

async function getMarkdownArticles(locale: Locale): Promise<Article[]> {
  const articlesDirectory = join(process.cwd(), "content", "articles");
  const entries = await readdir(articlesDirectory, { withFileTypes: true });
  const articles = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map(async (entry) => {
        const directory = join(articlesDirectory, entry.name);
        const source = await readFile(join(directory, "index.md"), "utf8");
        const article = parseMarkdownArticle(source);
        const files = await readdir(directory);
        const availableLanguages: Locale[] = ["en"];
        if (files.includes("index.tr.md")) availableLanguages.push("tr");
        if (files.includes("index.es.md")) availableLanguages.push("es");
        article.availableLanguages = availableLanguages;
        if (locale === "en" || !availableLanguages.includes(locale)) return article;

        let translatedSource: string;
        try {
          translatedSource = await readFile(join(directory, locale === "tr" ? "index.tr.md" : "index.es.md"), "utf8");
        } catch (error) {
          if (error instanceof Error && "code" in error && error.code === "ENOENT") return article;
          throw error;
        }

        const translated = parseMarkdownArticle(translatedSource);
        return {
          ...article,
          title: translated.title,
          summary: translated.summary,
          body: translated.body,
          author: { ...article.author, bio: translated.author.bio },
          updatedAt: translated.updatedAt,
          availableLanguages,
          language: locale,
        };
      }),
  );

  return articles.sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt));
}

async function loadArticles(locale: Locale): Promise<Article[]> {
  const [editorial, community] = await Promise.all([getMarkdownArticles(locale), getCommunityArticles(locale)]);
  const bySlug = new Map(community.map((article) => [article.slug, article]));
  for (const article of editorial) bySlug.set(article.slug, article);
  const articles = [...bySlug.values()].map(withPlainTitle);
  return articles.sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt));
}

const getCachedArticles = unstable_cache(loadArticles, ["public-articles-v4"], {
  revalidate: 300,
  tags: ["articles"],
});

export async function getArticles(locale: Locale = "en"): Promise<Article[]> {
  return getCachedArticles(locale);
}

type CommunityRow = {
  id: string;
  author_id: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  cover_image: string | null;
  featured_image: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  language: Locale;
  category_id: string | null;
  view_count: number;
};

type VoteSummary = { article_id: string; upvotes: number; downvotes: number; user_vote: number };

type ArticleTranslationRow = {
  article_id: string;
  language: Locale;
  title: string;
  summary: string;
  body: string;
  updated_at: string;
};

async function getCommunityArticles(locale: Locale = "en", slug?: string): Promise<Article[]> {
  const supabase = createSupabasePublicClient();
  if (!supabase) return [];

  let query = supabase
    .from("articles")
    .select("id, author_id, slug, title, summary, body, cover_image, featured_image, published_at, created_at, updated_at, language, category_id, view_count")
    .eq("published", true)
    .not("author_id", "is", null)
    .order("published_at", { ascending: false });
  query = slug ? query.eq("slug", slug) : query.limit(100);
  const { data: rawArticles, error } = await query;
  if (error || !rawArticles?.length) return [];

  const rows = rawArticles as CommunityRow[];
  const articleIds = rows.map((row) => row.id);
  const authorIds = [...new Set(rows.map((row) => row.author_id))];
  const categoryIds = [...new Set(rows.flatMap((row) => row.category_id ? [row.category_id] : []))];
  const [profileResult, tagResult, categoryResult, voteResult, translationResult] = await Promise.all([
    supabase.from("profiles").select("id, slug, username, display_name, bio, avatar_url").in("id", authorIds),
    supabase.from("article_tags").select("article_id, tag_id").in("article_id", articleIds),
    categoryIds.length ? supabase.from("categories").select("id, name").in("id", categoryIds) : Promise.resolve({ data: [], error: null }),
    supabase.rpc("get_article_vote_summaries", { article_ids: articleIds }),
    supabase.from("article_translations").select("article_id, language, title, summary, body, updated_at").in("article_id", articleIds),
  ]);
  if (translationResult.error) console.error("Could not load article translations", translationResult.error.code);

  const tagIds = [...new Set((tagResult.data ?? []).map((tag) => tag.tag_id))];
  const tagNamesResult = tagIds.length
    ? await supabase.from("tags").select("id, name").in("id", tagIds)
    : { data: [], error: null };
  const profiles = new Map((profileResult.data ?? []).map((profile) => [profile.id, profile]));
  const categories = new Map((categoryResult.data ?? []).map((category) => [category.id, category.name]));
  const tagNames = new Map((tagNamesResult.data ?? []).map((tag) => [tag.id, tag.name]));
  const tagsByArticle = new Map<string, string[]>();
  for (const link of tagResult.data ?? []) {
    const tagName = tagNames.get(link.tag_id);
    if (tagName) tagsByArticle.set(link.article_id, [...(tagsByArticle.get(link.article_id) ?? []), tagName]);
  }
  const voteRows = (voteResult.data ?? []) as VoteSummary[];
  const votes = new Map(voteRows.map((vote) => [vote.article_id, vote]));
  const translations = new Map<string, Map<Locale, ArticleTranslationRow>>();
  for (const translation of (translationResult.data ?? []) as ArticleTranslationRow[]) {
    const byLanguage = translations.get(translation.article_id) ?? new Map<Locale, ArticleTranslationRow>();
    byLanguage.set(translation.language, translation);
    translations.set(translation.article_id, byLanguage);
  }

  return rows.flatMap((row) => {
    const profile = profiles.get(row.author_id);
    if (!profile) return [];
    const vote = votes.get(row.id);
    const upvotes = Number(vote?.upvotes ?? 0);
    const downvotes = Number(vote?.downvotes ?? 0);
    const byLanguage = translations.get(row.id);
    const translation = byLanguage?.get(locale) ?? byLanguage?.get("en");
    const availableLanguages = [...new Set([row.language, ...(byLanguage?.keys() ?? [])])].sort();
    const displayedLanguage = translation?.language ?? row.language;
    return [{
      id: row.id,
      slug: row.slug,
      title: translation?.title ?? row.title,
      summary: translation?.summary ?? row.summary,
      body: translation?.body ?? row.body,
      coverImage: row.featured_image || row.cover_image || "",
      publishedAt: new Date(row.published_at ?? row.created_at).toISOString(),
      updatedAt: new Date(
        translation?.updated_at && translation.updated_at > row.updated_at
          ? translation.updated_at
          : row.updated_at,
      ).toISOString(),
      author: {
        id: profile.id,
        slug: profile.slug,
        username: profile.username,
        displayName: profile.display_name ?? "Author",
        bio: profile.bio ?? "",
        avatarUrl: profile.avatar_url,
      },
      authorId: row.author_id,
      category: row.category_id ? categories.get(row.category_id) : undefined,
      tags: [...new Set([...(row.category_id && categories.get(row.category_id) ? [categories.get(row.category_id)!] : []), ...(tagsByArticle.get(row.id) ?? [])])],
      language: displayedLanguage,
      availableLanguages,
      upvotes,
      downvotes,
      score: upvotes - downvotes,
      userVote: (Number(vote?.user_vote ?? 0) as -1 | 0 | 1),
      viewCount: Number(row.view_count ?? 0),
    } satisfies Article];
  });
}

export async function getArticleBySlug(slug: string, locale: Locale = "en") {
  return (await getArticles(locale)).find((article) => article.slug === slug)
    ?? ((await getCommunityArticles(locale, slug)).map(withPlainTitle)[0] ?? null);
}

export async function getAuthorBySlug(slug: string, locale: Locale = "en") {
  const articles = await getArticles(locale);
  const fallback = articles.find((article) => article.author.slug === slug)?.author ?? null;
  const supabase = await createSupabaseServerClient();

  if (supabase) {
    const { data } = await supabase
      .from("profiles")
      .select("slug, display_name, bio, avatar_url")
      .eq("slug", slug)
      .maybeSingle();

    if (data) {
      const author: Author = {
        slug: data.slug,
        displayName: data.display_name ?? "Author",
        bio: locale === "tr" && fallback ? fallback.bio : data.bio ?? "",
        avatarUrl: data.avatar_url,
      };
      return {
        author,
        articles: articles.filter((article) => article.author.slug === slug),
      };
    }
  }

  if (!fallback) return null;
  return {
    author: fallback,
    articles: articles.filter((article) => article.author.slug === slug),
  };
}

export function searchArticles(articles: Article[], query: string, locale: Locale = "en") {
  const localeCode = locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US";
  const normalized = query.trim().toLocaleLowerCase(localeCode);
  if (!normalized) return [];
  return articles.filter((article) =>
    [article.title, article.summary, article.body, article.category ?? "", article.author.displayName, ...article.tags, ...article.tags.map((tag) => getTagLabel(tag, locale))]
      .join(" ")
      .toLocaleLowerCase(localeCode)
      .includes(normalized),
  );
}