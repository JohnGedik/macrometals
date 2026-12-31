import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { notFound, permanentRedirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { CommentSection } from "@/components/comment-section";
import { ShareActions } from "@/components/share-actions";
import { VoteWidget } from "@/components/vote-widget";
import { ArticleViewTracker } from "@/components/article-view-tracker";
import { ArticleSpeech } from "@/components/article-speech";
import { ArticleTitle } from "@/components/article-title";
import { ArticleCard } from "@/components/article-card";
import { JsonLd } from "@/components/json-ld";
import { CommunityNotice, ReportControl, SaveArticleControl } from "@/components/community-controls";
import { communityCopy } from "@/lib/community-copy";
import { getArticleBySlug, getArticles } from "@/lib/articles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTagLabel, messages, type Locale } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";
import { absoluteUrl, compactMetadataText, localePath, localizedAlternates } from "@/lib/seo";
import { canonicalTopicSlug, topicPath } from "@/lib/topic-path";

type RouteProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; notice?: string }> };

const legacyArticleSlugs: Record<string, string> = {
  "us-treasury-auction-outlook": "75-billion-us-treasury-auction-strong-demand-but-warning-signs-remain",
};

function redirectLegacyArticleSlug(slug: string, locale: Locale) {
  const currentSlug = legacyArticleSlugs[slug];
  if (currentSlug) permanentRedirect(localePath(`/articles/${currentSlug}`, locale));
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  redirectLegacyArticleSlug(slug, locale);
  const article = await getArticleBySlug(slug, locale);
  if (!article) return { title: messages[locale].generic.articleNotFound };
  const contentLocale = article.language ?? locale;
  const url = localePath(`/articles/${article.slug}`, contentLocale);

  const fallbackDescription = contentLocale === "tr"
    ? "Bağlantıları, piyasa verilerini ve bağımsız makro araştırmayı birlikte inceleyin."
    : contentLocale === "es"
      ? "Explore las relaciones, los datos de mercado y el análisis macroeconómico independiente."
      : "Explore the relationships, market data, and independent macro research behind this analysis.";
  const summary = article.summary.trim();
  const description = article.summary.trim().length < 70
    ? `${summary ? `${summary.replace(/[.!?]?$/, ".")} ` : ""}${fallbackDescription}`
    : summary;
  return {
    title: { absolute: compactMetadataText(`${article.title} | Macro Metals Monitor`, 60) },
    description: compactMetadataText(description, 155),
    alternates: localizedAlternates(`/articles/${article.slug}`, contentLocale, article.availableLanguages),
    openGraph: {
      type: "article",
      title: article.title,
      description: article.summary,
      url,
      locale: contentLocale === "tr" ? "tr_TR" : contentLocale === "es" ? "es_ES" : "en_US",
      alternateLocale: (article.availableLanguages ?? []).filter((language) => language !== contentLocale)
        .map((language) => language === "tr" ? "tr_TR" : language === "es" ? "es_ES" : "en_US"),
      publishedTime: article.publishedAt,
      images: article.coverImage ? [{ url: article.coverImage, width: 1800, height: 1200, alt: article.title }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description: article.summary,
      images: article.coverImage ? [article.coverImage] : undefined,
    },
  };
}

export default async function ArticlePage({ params, searchParams }: RouteProps) {
  const { slug } = await params;
  const locale = await getLocale();
  redirectLegacyArticleSlug(slug, locale);
  const t = messages[locale].article;
  const article = await getArticleBySlug(slug, locale);
  if (!article) notFound();

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: article.summary,
    image: article.coverImage ? [article.coverImage] : undefined,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    mainEntityOfPage: absoluteUrl(localePath(`/articles/${article.slug}`, article.language ?? locale)),
    inLanguage: article.language ?? locale,
    author: {
      "@type": "Person",
      name: article.author.displayName,
      url: absoluteUrl(article.author.username ? localePath(`/profile/${article.author.username}`, locale) : localePath(`/author/${article.author.slug}`, locale)),
    },
    publisher: { "@id": absoluteUrl("/#organization") },
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: messages[locale].header.latest, item: absoluteUrl(localePath("/", locale)) },
      { "@type": "ListItem", position: 2, name: article.title, item: absoluteUrl(localePath(`/articles/${article.slug}`, locale)) },
    ],
  };
  const commodity = article.tags.map(canonicalTopicSlug).find((tag) => ["gold", "silver", "copper", "oil", "usd"].includes(tag));
  const commodityLabel = commodity
    ? getTagLabel(commodity === "usd" ? "USD" : `${commodity[0].toUpperCase()}${commodity.slice(1)}`, locale)
    : "";

  const supabase = await createSupabaseServerClient();
  const status = await searchParams;
  let currentUserId: string | null = null;
  let currentVote: -1 | 0 | 1 = 0;
  let saved = false;
  let saveError = false;
  let comments: Array<{
    id: string;
    user_id: string;
    content: string;
    created_at: string;
    updated_at: string;
    profiles: { display_name: string | null; avatar_url: string | null } | null;
  }> = [];

  if (supabase) {
    const { data: { user } } = await supabase.auth.getUser();
    currentUserId = user?.id ?? null;
    if (user) {
      const [savedResult, voteResult] = await Promise.all([
        supabase.from("saved_articles")
          .select("article_id").eq("user_id", user.id).eq("article_id", article.id).maybeSingle(),
        supabase.rpc("get_article_vote_summaries", { article_ids: [article.id] }),
      ]);
      const { data: savedArticle, error } = savedResult;
      if (error) {
        console.error("Could not load saved article state", error.code);
        saveError = true;
      } else {
        saved = !!savedArticle;
      }
      const vote = Number(voteResult.data?.[0]?.user_vote ?? 0);
      currentVote = vote === -1 || vote === 1 ? vote : 0;
    }
    const { data } = await supabase
      .from("comments")
      .select("id, user_id, content, created_at, updated_at, profiles(display_name, avatar_url)")
      .eq("article_id", article.id)
      .order("created_at", { ascending: true });
    comments = (data ?? []) as unknown as typeof comments;
  }

  const allArticles = await getArticles(locale);
  const related = allArticles.filter((item) => item.slug !== article.slug && item.tags.some((tag) => article.tags.includes(tag))).slice(0, 2);

  return (
    <article className="article-page">
      <JsonLd value={articleJsonLd} />
      <JsonLd value={breadcrumbJsonLd} />
      <ArticleViewTracker articleId={article.id} />
      <header className="article-hero">
        {article.coverImage && <Image className="article-hero-image" src={article.coverImage} alt={article.title} fill unoptimized sizes="100vw" priority />}
        <div className="article-hero-content content-width">
          <div className="tag-row">{article.tags.map((tag) => <Link key={tag} href={topicPath(tag)}>{getTagLabel(tag, locale)}</Link>)}</div>
          <h1 lang={article.language}><ArticleTitle markdown={article.titleMarkdown ?? article.title} /></h1>
          <ArticleSpeech key={`${article.id}-${article.language ?? locale}-${locale}`} bodyId="article-body" language={article.language ?? locale} locale={locale} />
          <p className="article-deck" lang={article.language}>{article.summary}</p>
          {commodity && <Link className="article-hero-dashboard-link" href={localePath(`/${commodity}`, locale)} prefetch={false}>
            {locale === "tr" ? `${commodityLabel} dashboardunu keşfedin` : locale === "es" ? `Explora el panel de ${commodityLabel}` : `Explore the ${commodityLabel} dashboard`} <span aria-hidden="true">→</span>
          </Link>}
          <div className="article-author-line"><Avatar name={article.author.displayName} imageUrl={article.author.avatarUrl} /><div><Link href={article.author.username ? `/profile/${article.author.username}` : `/author/${article.author.slug}`}>{article.author.displayName}</Link><span>{new Date(article.publishedAt).toLocaleDateString(locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}{Date.parse(article.updatedAt) > Date.parse(article.publishedAt) && <> · {locale === "tr" ? "Güncellendi" : locale === "es" ? "Actualizado" : "Updated"} {new Date(article.updatedAt).toLocaleDateString(locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}</>} · {Math.max(1, Math.ceil(article.body.trim().split(/\s+/).length / 225))} {t.readingTime}</span></div></div>
        </div>
      </header>
      <div className="article-body-layout content-width">
        <aside className="article-share-rail"><ShareActions title={article.title} locale={locale} /></aside>
        <div className="article-reading-column">
          <nav className="article-breadcrumbs" aria-label={locale === "tr" ? "Sayfa yolu" : "Breadcrumb"}>
            <Link href="/">{messages[locale].header.latest}</Link><span aria-hidden="true">/</span>
            <span>{article.title}</span>
          </nav>
          <CommunityNotice error={status.error} notice={status.notice} locale={locale} />
          <div className="community-article-actions">
            {currentUserId && currentUserId === article.authorId && <Link className="button-secondary" href={`/write/${article.slug}`}>{communityCopy[locale].edit}</Link>}
            {saveError ? <p role="alert">{communityCopy[locale].failed}</p> : <SaveArticleControl id={article.id} path={`/articles/${article.slug}`} saved={saved} signedIn={!!currentUserId} locale={locale} />}
            <ReportControl type="article" id={article.id} path={`/articles/${article.slug}`} signedIn={!!currentUserId} locale={locale} />
          </div>
          <VoteWidget articleId={article.id} slug={article.slug} upvotes={article.upvotes ?? 0} downvotes={article.downvotes ?? 0} userVote={currentVote} signedIn={currentUserId !== null} locale={locale} />
          <div id="article-body" className="article-prose" lang={article.language}><ReactMarkdown remarkPlugins={[remarkGfm]} components={{ h1: "h2" }}>{article.body}</ReactMarkdown></div>
          {commodity && <aside className="article-dashboard-link">
            <p className="eyebrow">{locale === "tr" ? "Canlı bağlam" : locale === "es" ? "Contexto en vivo" : "Live context"}</p>
            <h2>{locale === "tr" ? `${commodityLabel} dashboardunu keşfedin` : locale === "es" ? `Explora el panel de ${commodityLabel}` : `Explore the ${commodityLabel} dashboard`}</h2>
            <p>{locale === "tr" ? "Bu analizi fiyat, makro gösterge ve kaynak sağlık verileriyle birlikte inceleyin." : locale === "es" ? "Lee este análisis junto con precios, indicadores macroeconómicos y detalles sobre la calidad de las fuentes." : "Read this analysis alongside prices, macro indicators, and source-health details."}</p>
            <Link className="text-link" href={localePath(`/${commodity}`, locale)}>{locale === "tr" ? "Dashboardu aç" : locale === "es" ? "Abrir el panel" : "Open the dashboard"} <span>→</span></Link>
          </aside>}
          <div className="article-author-card"><Avatar name={article.author.displayName} imageUrl={article.author.avatarUrl} size="large" /><div><span className="eyebrow">{t.writtenBy}</span><h2><Link href={article.author.username ? `/profile/${article.author.username}` : `/author/${article.author.slug}`}>{article.author.displayName}</Link></h2><p>{article.author.bio}</p></div></div>
          <CommentSection articleId={article.id} articleSlug={article.slug} comments={comments} currentUserId={currentUserId} locale={locale} />
        </div>
      </div>
      {related.length > 0 && <section className="related-section content-width"><div className="section-heading"><div><p className="eyebrow">{t.continueReading}</p><h2>{t.relatedAnalysis}</h2></div></div><div className="article-grid">{related.map((item, index) => <ArticleCard key={item.id} article={item} index={index + 1} locale={locale} />)}</div></section>}
    </article>
  );
}