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
import { getTagLabel, messages, type Locale } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SUPABASE_CONTENT_READ_TIMEOUT_MS } from "@/lib/supabase/fetch";
import { LiveNewsColumn } from "@/components/live-news-column";
import { topicPath } from "@/lib/topic-path";
import { localizedAlternates } from "@/lib/seo";
import { ReturningReaderActivities } from "@/components/returning-reader-activities";
import { UsDebtClock } from "@/components/us-debt-clock";
import { getUsDebtSnapshot, type UsDebtSnapshot } from "@/lib/us-debt";
import { HomeIntroSection } from "@/components/home-intro-section";
import { NewYearGreeting } from "@/components/new-year-greeting";

const topics = ["Gold", "Silver", "Copper", "Oil", "Inflation", "Debt", "Dollar", "Geopolitics"];

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: locale === "tr"
      ? "Altın, Gümüş, Bakır, Petrol ve ABD Doları Analizi | Macro Metals Monitor"
      : locale === "es"
        ? "Análisis de Oro, Plata, Cobre, Petróleo y Dólar | Macro Metals Monitor"
        : "Gold, Silver, Copper, Oil & U.S. Dollar Analysis | Macro Metals Monitor",
    description: locale === "tr"
      ? "Altın, gümüş, bakır, petrol ve ABD doları piyasalarını fiyatlar, şeffaf makro göstergeler ve kanıta dayalı bağımsız analizle inceleyin."
      : locale === "es"
        ? "Análisis macro independiente del oro, la plata, el cobre, el petróleo y el dólar estadounidense, con niveles de mercado, indicadores transparentes y contexto basado en datos."
        : "Independent macro analysis of gold, silver, copper, oil, and the U.S. dollar, connecting market levels with transparent indicators and evidence-led research.",
    alternates: localizedAlternates("/", locale),
  };
}

export default async function HomePage() {
  const locale = await getLocale();
  const t = messages[locale].home;
  const debtSnapshot = getUsDebtSnapshot();
  // The locale request makes this page dynamic; the greeting needs the request time.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();

  return (
    <>
      <div className="market-note"><span>{t.strapline}</span></div>
      <NewYearGreeting locale={locale} now={now} />
      <section className="home-intro content-width" aria-labelledby="home-title">
        <div>
          <p className="eyebrow">{t.introEyebrow}</p>
          <HomeIntroSection locale={locale} fallback={t.introTitle} now={now} />
        </div>
        <div className="home-intro-summary">
          <div className="home-intro-actions">
            <Link className="home-intro-secondary" href="#market-context">{t.compareMarkets} <ArrowUpRight size={15} /></Link>
          </div>
          <Suspense fallback={<div className="home-debt-loading" role="status">{locale === "tr" ? "Borç saati yükleniyor." : locale === "es" ? "Cargando el reloj de deuda." : "Loading debt clock."}</div>}>
            <HomeDebtClock snapshot={debtSnapshot} locale={locale} />
          </Suspense>
        </div>
      </section>
      <div className="home-dashboard-sections">
        <Suspense fallback={<MacroDataLoading className="content-width home-dashboard-loading" message={t.loadingMarketOverview} />}>
          <HomeMarketOverview locale={locale} />
        </Suspense>
        <section className="latest-section content-width">
          <div className="section-heading">
            <div><p className="eyebrow">{t.journal}</p><h2>{t.allAnalysis}</h2></div>
            <Link className="text-link" href="/search">{t.exploreAll} <ArrowUpRight size={15} /></Link>
          </div>
          <div className="analysis-live-news-layout">
            <Suspense fallback={<div className="article-grid analysis-article-grid"><MacroDataLoading message={locale === "tr" ? "Analizler yükleniyor." : locale === "es" ? "Cargando análisis." : "Loading analysis."} /></div>}>
              <HomeArticles locale={locale} />
            </Suspense>
            <Suspense fallback={<aside className="live-news-column"><h2>{locale === "tr" ? "Canlı Haberler" : locale === "es" ? "Noticias en directo" : "Live News"}</h2><p className="live-news-empty">{locale === "tr" ? "Yükleniyor…" : locale === "es" ? "Cargando…" : "Loading…"}</p></aside>}>
              <LiveNewsColumn surface="home" locale={locale} limit={3} />
            </Suspense>
          </div>
        </section>
        <div className="home-secondary-sections content-width" id="market-context">
          <details className="home-secondary-panel" open>
            <summary>
              <span><span className="eyebrow">{t.macroSnapshot}</span><strong>{t.marketContextTitle}</strong></span>
              <span className="home-secondary-action">{t.compareMarkets}</span>
            </summary>
            <Suspense fallback={<MacroDataLoading className="home-dashboard-loading" message={t.loadingMarketComparison} />}>
              <HomeMarketComparison locale={locale} />
            </Suspense>
          </details>
          <details className="home-secondary-panel">
            <summary>
              <span><span className="eyebrow">{t.globalRisk}</span><strong>{t.globalRiskTitle}</strong></span>
              <span className="home-secondary-action">{t.exploreRisk}</span>
            </summary>
            <Suspense fallback={<MacroDataLoading className="home-dashboard-loading" message={locale === "tr" ? "Jeopolitik göstergeler yükleniyor." : locale === "es" ? "Cargando indicadores geopolíticos." : "Loading geopolitical indicators."} />}>
              <HomeGeopolitics locale={locale} debtSnapshot={debtSnapshot} />
            </Suspense>
          </details>
        </div>
      </div>
      <ReturningReaderActivities locale={locale} />
      <details className="home-quiz-disclosure content-width" id="daily-market-quiz">
        <summary>
          <span><span className="eyebrow">{t.dailyQuizEyebrow}</span><strong>{t.dailyQuizTitle}</strong></span>
          <span className="home-secondary-action">{t.openQuiz}</span>
        </summary>
        <Suspense fallback={<MacroDataLoading message={locale === "tr" ? "Liderlik tablosu yükleniyor." : locale === "es" ? "Cargando clasificación." : "Loading leaderboard."} />}>
          <HomeQuiz locale={locale} />
        </Suspense>
      </details>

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

async function HomeDebtClock({ snapshot, locale }: { snapshot: Promise<UsDebtSnapshot | null>; locale: Locale }) {
  return <UsDebtClock snapshot={await snapshot} locale={locale} compact />;
}

async function HomeArticles({ locale }: { locale: Locale }) {
  const articles = await getArticles(locale);
  return (
    <div className="article-grid analysis-article-grid">
      {articles.slice(0, 6).map((article, index) =>
        <ArticleCard key={article.id} article={article} index={index + 1} locale={locale} />)}
    </div>
  );
}

async function HomeQuiz({ locale }: { locale: Locale }) {
  const supabase = await createSupabaseServerClient({ dbTimeoutMs: SUPABASE_CONTENT_READ_TIMEOUT_MS });
  const leaderboard = await loadCommodityQuizLeaderboard(supabase);
  return <CommodityQuiz locale={locale} leaders={leaderboard.leaders} signedIn={leaderboard.signedIn} />;
}
