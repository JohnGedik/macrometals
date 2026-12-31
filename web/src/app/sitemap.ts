import type { MetadataRoute } from "next";
import { getArticles } from "@/lib/articles";
import { getDiscussions } from "@/lib/discussions";
import { absoluteUrl, alternateLanguages, escapeXmlText, localePath } from "@/lib/seo";
import { commoditySlugs, topicPath } from "@/lib/topic-path";
import type { Locale } from "@/lib/i18n";

const staticPages = [
  { path: "/", priority: 1, changeFrequency: "daily" as const },
  { path: "/about", priority: 0.7, changeFrequency: "monthly" as const },
  { path: "/community", priority: 0.6, changeFrequency: "daily" as const },
  { path: "/community/topics", priority: 0.5, changeFrequency: "daily" as const },
  { path: "/gold", priority: 0.9, changeFrequency: "daily" as const },
  { path: "/silver", priority: 0.9, changeFrequency: "daily" as const },
  { path: "/copper", priority: 0.9, changeFrequency: "daily" as const },
  { path: "/oil", priority: 0.9, changeFrequency: "daily" as const },
  { path: "/usd", priority: 0.9, changeFrequency: "daily" as const },
  { path: "/miners", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/miners/gold", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/miners/silver", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/miners/copper", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/geopolitics", priority: 0.9, changeFrequency: "daily" as const },
];
const siteLocales = ["en", "tr", "es"] as const;

// Next's sitemap serializer interpolates URLs without XML escaping.
function sitemapUrl(path: string) {
  return escapeXmlText(absoluteUrl(path));
}

function languages(path: string, locales?: readonly Locale[]) {
  return Object.fromEntries(
    Object.entries(alternateLanguages(path, locales)).map(([locale, url]) => [locale, sitemapUrl(url)]),
  );
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [articles, discussions] = await Promise.all([
    getArticles("en"),
    getDiscussions(),
  ]);
  const authors = new Map<string, { path: string; date: string }>();
  for (const article of articles) {
    const hasEditorialProfile = articles.some(
      (candidate) => !candidate.authorId && (
        candidate.author.slug === article.author.slug
        || candidate.author.displayName.trim().toLocaleLowerCase() === article.author.displayName.trim().toLocaleLowerCase()
      ),
    );
    const editorial = hasEditorialProfile
      ? articles.find((candidate) =>
        !candidate.authorId && (
          candidate.author.slug === article.author.slug
          || candidate.author.displayName.trim().toLocaleLowerCase() === article.author.displayName.trim().toLocaleLowerCase()
        ))
      : undefined;
    const path = editorial
      ? `/author/${editorial.author.slug}`
      : article.author.username
        ? `/profile/${article.author.username}`
        : `/author/${article.author.slug}`;
    const key = editorial?.author.slug || article.author.slug || path;
    const existing = authors.get(key);
    if (!existing || article.updatedAt > existing.date) {
      authors.set(key, { path, date: article.updatedAt });
    }
  }

  const topicPaths = new Map<string, string>();
  for (const article of articles) {
    for (const tag of article.tags) {
      const path = topicPath(tag);
      const slug = path.split("/").at(-1);
      if (
        path.startsWith("/tag/")
        && slug
        && !commoditySlugs.includes(slug as typeof commoditySlugs[number])
        && slug !== "geopolitics"
      ) topicPaths.set(path, path);
    }
  }

  return [
    ...staticPages.flatMap(({ path, ...entry }) => siteLocales.map((locale) => ({
      url: sitemapUrl(localePath(path, locale)),
      alternates: { languages: languages(path) },
      ...entry,
    }))),
    ...articles.flatMap((article) => {
      const path = `/articles/${article.slug}`;
      const locales = article.availableLanguages?.length ? article.availableLanguages : [article.language ?? "en"];
      return locales.map((locale) => ({
        url: sitemapUrl(localePath(path, locale)),
        lastModified: locale === article.language ? new Date(article.updatedAt) : undefined,
        changeFrequency: "monthly" as const,
        priority: 0.8,
        images: article.coverImage ? [escapeXmlText(article.coverImage)] : undefined,
        alternates: { languages: languages(path, locales) },
      }));
    }),
    ...[...authors.values()].flatMap((author) => siteLocales.map((locale) => ({
      url: sitemapUrl(localePath(author.path, locale)),
      lastModified: new Date(author.date),
      changeFrequency: "monthly" as const,
      priority: 0.5,
      alternates: { languages: languages(author.path) },
    }))),
    ...[...topicPaths.keys()].flatMap((path) => siteLocales.map((locale) => ({
      url: sitemapUrl(localePath(path, locale)),
      changeFrequency: "weekly" as const,
      priority: 0.6,
      alternates: { languages: languages(path) },
    }))),
    ...(discussions ?? []).map((discussion) => {
      const path = `/discussions/${discussion.id}`;
      return {
        url: sitemapUrl(path),
        lastModified: new Date(discussion.created_at),
        changeFrequency: "weekly" as const,
        priority: 0.4,
      };
    }),
  ];
}
