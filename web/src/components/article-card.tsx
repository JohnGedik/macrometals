import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import type { ArticleMetadata } from "@/lib/articles";
import { getTagLabel, messages, type Locale } from "@/lib/i18n";
import { topicPath } from "@/lib/topic-path";
import { ArticleTitle } from "@/components/article-title";

export function ArticleCard({ article, index, locale = "en" }: { article: ArticleMetadata; index: number; locale?: Locale }) {
  const t = messages[locale].article;
  const topicHref = (tag: string) => tag.toLowerCase() === "geopolitics"
    ? "/geopolitics"
    : topicPath(tag);

  return (
    <article className="article-card">
      <Link className="article-image" href={`/articles/${article.slug}`} aria-label={`${t.readArticle} ${article.title}`}>
        {article.coverImage && <Image src={article.coverImage} alt={article.title} fill unoptimized sizes="(max-width: 760px) 100vw, 33vw" />}
        <span className="article-number">{String(index).padStart(2, "0")}</span>
      </Link>
      <div className="article-card-body">
        <div className="tag-row">{article.category && <Link href={topicHref(article.category)}>{getTagLabel(article.category, locale)}</Link>}{article.tags.filter((tag) => tag.toLowerCase() !== article.category?.toLowerCase()).slice(0, 3).map((tag) => <Link key={tag} href={topicHref(tag)}>{getTagLabel(tag, locale)}</Link>)}</div>
        <h3><Link href={`/articles/${article.slug}`}><ArticleTitle markdown={article.titleMarkdown ?? article.title} /></Link></h3>
        <p>{article.summary}</p>
        <div className="article-card-bottom"><Link href={article.author.username ? `/profile/${article.author.username}` : `/author/${article.author.slug}`}>{article.author.displayName}</Link>{article.score !== undefined && <span className="article-card-score">▲ {article.score}</span>}<Link href={`/articles/${article.slug}`} aria-label={`${t.readArticle} ${article.title}`}><ArrowUpRight size={17} /></Link></div>
      </div>
    </article>
  );
}