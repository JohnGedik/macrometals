import type { MetadataRoute } from "next";
import { getArticles } from "@/lib/articles";
import { getDiscussions } from "@/lib/discussions";
import { absoluteUrl, alternateLanguages } from "@/lib/seo";
import { commoditySlugs, topicPath } from "@/lib/topic-path";

const staticPages = [
  { path: "/", priority: 1, changeFrequency: "daily" as const },
  { path: "/about", priority: 0.7, changeFrequency: "monthly" as const },
  { path: "/community", priority: 0.6, changeFrequency: "daily" as const },
  { path: "/community/topics", priority: 0.5, changeFrequency: "daily" as const },
  { path: "/gold", priority: 0.9, changeFrequency: "daily" as const },
  { path: "/silver", priority: 0.9, changeFrequency: "daily" as const },
  { path: "/copper", priority: 0.9, changeFrequency: "daily" as const },
  { path: "/oil", priority: 0.9, changeFrequency: "daily" as const },
  { path: "/miners", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/miners/gold", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/miners/silver", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/miners/copper", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/geopolitics", priority: 0.9, changeFrequency: "daily" as const },
];

function languages(path: string) {
  const values = alternateLanguages(path);
  return {
    en: absoluteUrl(values.en),
    tr: absoluteUrl(values.tr),
    "x-default": absoluteUrl(values["x-default"]),
  };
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
    ...staticPages.map(({ path, ...entry }) => ({
      url: absoluteUrl(path),
      alternates: { languages: languages(path) },
      ...entry,
    })),
    ...articles.map((article) => {
      const path = `/articles/${article.slug}`;
      return {
        url: absoluteUrl(path),
        lastModified: new Date(article.updatedAt),
        changeFrequency: "monthly" as const,
        priority: 0.8,
        images: article.coverImage ? [article.coverImage] : undefined,
        alternates: { languages: languages(path) },
      };
    }),
    ...[...authors.values()].map((author) => ({
      url: absoluteUrl(author.path),
      lastModified: new Date(author.date),
      changeFrequency: "monthly" as const,
      priority: 0.5,
      alternates: { languages: languages(author.path) },
    })),
    ...[...topicPaths.keys()].map((path) => ({
      url: absoluteUrl(path),
      changeFrequency: "weekly" as const,
      priority: 0.6,
      alternates: { languages: languages(path) },
    })),
    ...(discussions ?? []).map((discussion) => {
      const path = `/discussions/${discussion.id}`;
      return {
        url: absoluteUrl(path),
        lastModified: new Date(discussion.created_at),
        changeFrequency: "weekly" as const,
        priority: 0.4,
        alternates: { languages: languages(path) },
      };
    }),
  ];
}
