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

export type ArticleMetadata = Omit<Article, "body">;
type ArticleListItem = ArticleMetadata & { bodyTranslationLanguage?: Locale | null };

function withPlainTitle<T extends ArticleMetadata>(article: T): T {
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

async function loadArticles(locale: Locale): Promise<ArticleListItem[]> {
  const [editorial, community] = await Promise.all([getMarkdownArticles(locale), getCommunityArticles(locale)]);
  const bySlug = new Map(community.map((article) => [article.slug, article]));
  for (const article of editorial) bySlug.set(article.slug, article);
  const articles = [...bySlug.values()].map(withPlainTitle);
  return articles.sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt));
}

const getCachedArticles = unstable_cache(loadArticles, ["public-article-metadata-v1"], {
  revalidate: 300,
  tags: ["articles"],
});

export async function getArticles(locale: Locale = "en"): Promise<ArticleMetadata[]> {
  return getCachedArticles(locale);
}

type CommunityRow = {
  id: string;
  author_id: string;
  slug: string;
  title: string;
  summary: string;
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
  updated_at: string;
};

async function getCommunityArticles(locale: Locale = "en", slug?: string): Promise<ArticleListItem[]> {
  const supabase = createSupabasePublicClient();
  if (!supabase) {
    if (slug) throw new Error("Supabase is not configured for community articles");
    return [];
  }

  let query = supabase
    .from("articles")
    .select("id, author_id, slug, title, summary, cover_image, featured_image, published_at, created_at, updated_at, language, category_id, view_count")
    .eq("published", true)
    .not("author_id", "is", null)
    .order("published_at", { ascending: false });
  query = slug ? query.eq("slug", slug) : query.limit(100);
  const { data: rawArticles, error } = await query;
  if (error) {
    console.error("Could not load community articles", error.code);
    if (slug) throw new Error("Could not load community article");
    return [];
  }
  if (!rawArticles?.length) return [];

  const rows = rawArticles as CommunityRow[];
  const articleIds = rows.map((row) => row.id);
  const authorIds = [...new Set(rows.map((row) => row.author_id))];
  const categoryIds = [...new Set(rows.flatMap((row) => row.category_id ? [row.category_id] : []))];
  const [profileResult, tagResult, categoryResult, voteResult, translationResult] = await Promise.all([
    supabase.from("profiles").select("id, slug, username, display_name, bio, avatar_url").in("id", authorIds),
    supabase.from("article_tags").select("article_id, tag_id").in("article_id", articleIds),
    categoryIds.length ? supabase.from("categories").select("id, name").in("id", categoryIds) : Promise.resolve({ data: [], error: null }),
    supabase.rpc("get_article_vote_summaries", { article_ids: articleIds }),
    supabase.from("article_translations").select("article_id, language, title, summary, updated_at").in("article_id", articleIds),
  ]);
  if (slug && profileResult.error) {
    console.error("Could not load community article author", profileResult.error.code);
    throw new Error("Could not load community article author");
  }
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
    if (!profile) {
      if (slug) throw new Error(`Missing community article author: ${row.author_id}`);
      return [];
    }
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
      bodyTranslationLanguage: translation?.language ?? null,
      availableLanguages,
      upvotes,
      downvotes,
      score: upvotes - downvotes,
      userVote: (Number(vote?.user_vote ?? 0) as -1 | 0 | 1),
      viewCount: Number(row.view_count ?? 0),
    } satisfies ArticleListItem];
  });
}

type NewsletterCommunityRow = Pick<
  CommunityRow,
  "id" | "author_id" | "slug" | "title" | "summary" | "published_at" | "created_at"
>;
type NewsletterTranslationRow = Pick<ArticleTranslationRow, "article_id" | "language" | "title" | "summary">;
export type NewsletterArticleMetadata = Pick<ArticleMetadata, "slug" | "title" | "summary" | "publishedAt">;

export async function getLatestPublishedArticles(locale: Locale = "en", limit = 3): Promise<NewsletterArticleMetadata[]> {
  const [editorial, community] = await Promise.all([
    getMarkdownArticles(locale),
    (async () => {
      const supabase = createSupabasePublicClient();
      if (!supabase) return [];

      const { data, error } = await supabase.from("articles")
        .select("id, author_id, slug, title, summary, published_at, created_at")
        .eq("published", true)
        .not("author_id", "is", null)
        .order("published_at", { ascending: false })
        .limit(limit)
        .returns<NewsletterCommunityRow[]>();
      if (error) throw new Error(`Could not load newsletter articles: ${error.code}`);

      const rows = data ?? [];
      if (!rows.length) return [];

      const authorIds = [...new Set(rows.map((row) => row.author_id))];
      const [profileResult, translationResult] = await Promise.all([
        supabase.from("profiles").select("id").in("id", authorIds),
        supabase.from("article_translations")
          .select("article_id, language, title, summary")
          .in("article_id", rows.map((row) => row.id))
          .returns<NewsletterTranslationRow[]>(),
      ]);
      if (profileResult.error || translationResult.error) {
        throw new Error(`Could not load newsletter article metadata: ${profileResult.error?.code ?? translationResult.error?.code}`);
      }

      const authorIdsWithProfiles = new Set((profileResult.data ?? []).map((profile) => profile.id));
      const translations = new Map<string, Map<Locale, NewsletterTranslationRow>>();
      for (const translation of translationResult.data ?? []) {
        const byLanguage = translations.get(translation.article_id) ?? new Map<Locale, NewsletterTranslationRow>();
        byLanguage.set(translation.language, translation);
        translations.set(translation.article_id, byLanguage);
      }

      return rows.flatMap((row) => {
        if (!authorIdsWithProfiles.has(row.author_id)) return [];
        const byLanguage = translations.get(row.id);
        const translation = byLanguage?.get(locale) ?? byLanguage?.get("en");
        return [{
          slug: row.slug,
          title: articleTitleText(translation?.title ?? row.title),
          summary: translation?.summary ?? row.summary,
          publishedAt: new Date(row.published_at ?? row.created_at).toISOString(),
        }];
      });
    })(),
  ]);

  const editorialMetadata = editorial.map(({ slug, title, summary, publishedAt }) => ({
    slug,
    title: articleTitleText(title),
    summary,
    publishedAt,
  }));
  return [...editorialMetadata, ...community]
    .sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt))
    .slice(0, limit);
}

async function addCommunityBodies(articles: ArticleListItem[]): Promise<Article[]> {
  if (!articles.length) return [];
  const supabase = createSupabasePublicClient();
  if (!supabase) throw new Error("Supabase is not configured for community article bodies");
  const ids = articles.map((article) => article.id);
  const translated = articles.filter((article) => article.bodyTranslationLanguage);
  const languages = [...new Set(translated.flatMap((article) => article.bodyTranslationLanguage ? [article.bodyTranslationLanguage] : []))];
  const [originals, translations] = await Promise.all([
    supabase.from("articles").select("id, body").in("id", ids).eq("published", true),
    translated.length
      ? supabase.from("article_translations").select("article_id, language, body")
        .in("article_id", translated.map((article) => article.id)).in("language", languages)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (originals.error || translations.error) {
    console.error("Could not load community article bodies", originals.error?.code ?? translations.error?.code);
    throw new Error("Could not load community article bodies");
  }
  const bodyById = new Map((originals.data ?? []).map((row) => [row.id, row.body]));
  const translatedBodies = new Map((translations.data ?? []).map((row) => [`${row.article_id}:${row.language}`, row.body]));
  return articles.map((article) => {
    const body = article.bodyTranslationLanguage
      ? translatedBodies.get(`${article.id}:${article.bodyTranslationLanguage}`)
      : bodyById.get(article.id);
    if (typeof body !== "string") throw new Error(`Missing community article body: ${article.id}`);
    return { ...article, body };
  });
}

const getCachedCommunityArticle = unstable_cache(async (slug: string, locale: Locale) => {
  const article = (await getCommunityArticles(locale, slug)).map(withPlainTitle)[0];
  if (!article) return null;
  return (await addCommunityBodies([article]))[0];
}, ["public-community-article-v2"], { revalidate: 300, tags: ["articles"] });

export async function getArticleBySlug(slug: string, locale: Locale = "en"): Promise<Article | null> {
  const article = (await getArticles(locale)).find((item) => item.slug === slug);
  if (article && !article.authorId) {
    return (await getMarkdownArticles(locale)).map(withPlainTitle).find((item) => item.slug === slug) ?? null;
  }
  return getCachedCommunityArticle(slug, locale);
}

const getCachedSearchArticles = unstable_cache(async (locale: Locale): Promise<Article[]> => {
  const summaries = await loadArticles(locale);
  const editorial = await getMarkdownArticles(locale);
  const fullArticles = new Map([
    ...editorial.map(withPlainTitle),
    ...await addCommunityBodies(summaries.filter((article) => article.authorId)),
  ].map((article) => [article.slug, article]));
  return summaries.map((article) => {
    const full = fullArticles.get(article.slug);
    if (!full) throw new Error(`Missing article for search: ${article.slug}`);
    return full;
  });
}, ["public-article-search-v1"], { revalidate: 300, tags: ["articles"] });

export async function getSearchArticles(locale: Locale = "en"): Promise<Article[]> {
  return getCachedSearchArticles(locale);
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