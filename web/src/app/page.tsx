import Link from "next/link";
import type { Metadata } from "next";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Suspense } from "react";
import { ArticleCard } from "@/components/article-card";
import { HomeMarketComparison } from "@/components/home-market-comparison";
import { HomeGeopolitics } from "@/components/home-geopolitics";
import { HomeMarketOverview } from "@/components/home-market-overview";
import { MacroDataLoading } from "@/components/macro-data-loading";
import { CommodityQuiz } from "@/components/commodity-quiz";
import { loadCommodityQuizLeaderboard } from "@/lib/commodity-quiz-leaderboard";
import { getArticles } from "@/lib/articles";
import { getTagLabel, messages } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LiveNewsColumn } from "@/components/live-news-column";
import { topicPath } from "@/lib/topic-path";

const topics = ["Gold", "Silver", "Copper", "Oil", "Inflation", "Debt", "Dollar", "Geopolitics"];

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: locale === "tr"
      ? "Macro Metals Monitor | Piyasaların sinyallerini okuyun"
      : "Macro Metals Monitor | Read the signal",
    description: locale === "tr"
      ? "Altın, gümüş, bakır ve petrolü gerçek göstergeler ve kaynaklarla birlikte değerlendiren bağımsız makro analiz."
      : "Independent macro analysis of gold, silver, copper, and oil through market indicators and verified sources.",
    alternates: { canonical: "/" },
  };
}

export default async function HomePage() {
  const locale = await getLocale();
  const t = messages[locale].home;
  const articles = await getArticles(locale);
  const supabase = await createSupabaseServerClient();
  const quizLeaderboard = await loadCommodityQuizLeaderboard(supabase);

  return (
    <>
      <div className="market-note"><span>{t.strapline}</span></div>
      <div className="home-dashboard-sections">
        <Suspense fallback={<MacroDataLoading className="content-width home-dashboard-loading" message={t.loadingMarketOverview} />}>
          <HomeMarketOverview locale={locale} />
        </Suspense>
        <Suspense fallback={<MacroDataLoading className="content-width home-dashboard-loading" message={t.loadingMarketComparison} />}>
          <HomeMarketComparison locale={locale} />
        </Suspense>
        <section className="latest-section content-width">
          <div className="section-heading">
            <div><p className="eyebrow">{t.journal}</p><h2>{t.allAnalysis}</h2></div>
            <Link className="text-link" href="/search">{t.exploreAll} <ArrowUpRight size={15} /></Link>
          </div>
          <div className="analysis-live-news-layout">
            <div className="article-grid analysis-article-grid">
              {articles.map((article, index) => <ArticleCard key={article.id} article={article} index={index + 1} locale={locale} />)}
            </div>
            <Suspense fallback={<aside className="live-news-column"><h2>{locale === "tr" ? "Canlı Haberler" : "Live News"}</h2><p className="live-news-empty">Loading…</p></aside>}>
              <LiveNewsColumn surface="home" locale={locale} />
            </Suspense>
          </div>
        </section>
        <Suspense fallback={<MacroDataLoading className="content-width home-dashboard-loading" message={locale === "tr" ? "Jeopolitik göstergeler yükleniyor." : "Loading geopolitical indicators."} />}>
          <HomeGeopolitics locale={locale} />
        </Suspense>
      </div>
      <CommodityQuiz locale={locale} leaders={quizLeaderboard.leaders} signedIn={quizLeaderboard.signedIn} />

      <section className="topic-rail" aria-label={t.followSignal}>
        <span className="eyebrow">{t.followSignal}</span>
        <div className="topic-list">
          {topics.map((topic) => <Link key={topic} href={topic === "Geopolitics" ? "/geopolitics" : topicPath(topic)}>{getTagLabel(topic, locale)}<ArrowUpRight size={13} /></Link>)}
        </div>
      </section>

      <section className="field-note">
        <div className="field-note-inner content-width">
          <ArrowDownRight className="field-note-icon" size={26} />
          <div><p className="eyebrow">{t.wayOfLooking}</p><h2>{t.wholeStory}</h2></div>
          <p>{t.explanation}</p>
        </div>
      </section>
    </>
  );
}
