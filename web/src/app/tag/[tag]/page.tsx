import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArticleCard } from "@/components/article-card";
import { getArticles } from "@/lib/articles";
import { getLocale } from "@/lib/locale";
import { getTagLabel, messages, type Locale } from "@/lib/i18n";
import { getCommodityHeaderData, loadCommodityContext } from "@/lib/indicators";
import { getCachedCommodityModel } from "@/lib/commodity-model-cache";
import { getCommodityConfiguration } from "@/lib/commodity-config";
import { CommodityExecutiveSummary, MacroIndicators, MacroScorePanel } from "@/components/macro-indicators";
import { CommodityHeader } from "@/components/commodity-header";
import { MacroDataLoading } from "@/components/macro-data-loading";
import { isMetalModelCommodity } from "@/lib/metal-model";
import { getDashboardModel, type DashboardModel } from "@/lib/metal-model-default";
import { getDashboardModelPerformance } from "@/lib/model-performance-dashboard";
import { JsonLd } from "@/components/json-ld";
import { absoluteUrl, compactMetadataText, localePath, localizedAlternates } from "@/lib/seo";
import { canonicalTopicSlug } from "@/lib/topic-path";
import type { IndicatorCardData } from "@/lib/indicators";
import { LiveNewsColumn } from "@/components/live-news-column";
import { isLiveNewsSurface, type LiveNewsSurface } from "@/lib/live-news";
import { ReleaseCalendar } from "@/components/release-calendar";
import { easternToday, getReleaseSchedule, releaseSchedules } from "@/lib/release-calendar";
import Link from "next/link";
import { AnalystPriceEstimates } from "@/components/analyst-price-estimates";
import { isAnalystCommodity } from "@/lib/analyst-estimates";

type RouteProps = { params: Promise<{ tag: string }> };
type IndicatorLoad = {
  model: ReturnType<typeof getCachedCommodityModel>;
  context: ReturnType<typeof loadCommodityContext>;
};
type Articles = Awaited<ReturnType<typeof getArticles>>;
const commodityDescriptions: Record<string, Record<Locale, string>> = {
  gold: {
    en: "Explore gold prices, real yields, the U.S. dollar, central-bank demand, and independent macro analysis.",
    tr: "Altın fiyatlarını, reel faizleri, ABD dolarını, merkez bankası talebini ve bağımsız makro analizleri inceleyin.",
    es: "Explore los precios del oro, los tipos reales, el dólar, la demanda de los bancos centrales y el análisis macro.",
  },
  silver: {
    en: "Explore silver prices, industrial demand, real yields, and the monetary and economic forces affecting the market.",
    tr: "Gümüş fiyatlarını, sanayi talebini, reel faizleri ve piyasayı etkileyen parasal ve ekonomik güçleri inceleyin.",
    es: "Explore los precios de la plata, la demanda industrial, los tipos reales y los factores monetarios y económicos.",
  },
  copper: {
    en: "Explore copper prices, China's manufacturing PMI, exchange inventories, mine supply, and macro analysis.",
    tr: "Bakır fiyatlarını, Çin imalat PMI verisini, borsa stoklarını, maden arzını ve makro analizleri inceleyin.",
    es: "Explore los precios del cobre, el PMI manufacturero chino, los inventarios, la oferta minera y el análisis macro.",
  },
  oil: {
    en: "Explore oil prices, supply, demand, inventories, and the macroeconomic forces affecting energy markets.",
    tr: "Petrol fiyatlarını, arzı, talebi, stokları ve enerji piyasalarını etkileyen makroekonomik güçleri inceleyin.",
    es: "Explore los precios del petróleo, la oferta, la demanda, los inventarios y los factores macroeconómicos.",
  },
  usd: {
    en: "Track the broad trade-weighted U.S. dollar index, U.S. real yields, and geopolitical-risk context.",
    tr: "Geniş ticaret ağırlıklı ABD dolar endeksini, ABD reel faizlerini ve jeopolitik risk bağlamını izleyin.",
    es: "Siga el índice amplio del dólar estadounidense, los rendimientos reales de EE. UU. y el contexto de riesgo geopolítico.",
  },
};

async function CommodityMarketHeader({ data, name, title, locale }: {
  data: ReturnType<typeof getCommodityHeaderData>; name: string; title: string; locale: Locale;
}) {
  return <CommodityHeader name={name} title={title} data={await data} labels={messages[locale].commodityHeader} locale={locale} />;
}

async function CommodityScore({ model, defaultModel, locale, performance }: {
  model: IndicatorLoad["model"]; defaultModel: Promise<DashboardModel> | null; locale: Locale;
  performance: ReturnType<typeof getDashboardModelPerformance>;
}) {
  const [result, performanceData] = await Promise.all([model, performance]);
  const updatedAt = new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC",
  }).format(result.calculatedAt);
  return <>
    <MacroScorePanel config={result.config} cards={result.cards} locale={locale} macroScore={result.summary}
      dashboardModel={defaultModel} performance={performanceData} />
    <p className="macro-refresh">{messages[locale].home.scoresUpdated.replace("{time}", updatedAt)}</p>
  </>;
}

async function CommodityIndicators({ model, context, header, locale }: IndicatorLoad & {
  header: ReturnType<typeof getCommodityHeaderData>; locale: Locale;
}) {
  const [result, marketContext, price] = await Promise.all([model, context, header]);
  const commodityPrice: IndicatorCardData = {
    id: "commodity-price",
    name: `${result.config.name[locale]} ${messages[locale].commodityHeader.currentPrice}`,
    value: "—",
    trend: "unavailable",
    trendLabel: messages[locale].macro.trend.unavailable,
    impact: "unavailable",
    impactLabel: messages[locale].macro.impact.unavailable,
    subject: "",
    explanation: "",
    commodityName: result.config.name[locale],
    chart: {
      points: price.history,
      unit: result.config.market.unit === "index"
        ? ` ${messages[locale].macro.indexPoints}`
        : ` USD/${price.unit}`,
      digits: 2,
      label: messages[locale].commodityHeader.chartLabel,
      zeroBaseline: false,
    },
  };
  return <MacroIndicators config={result.config} cards={result.cards} locale={locale} macroScore={result.summary}
    contextCards={marketContext.cards} contextSource={marketContext.source} commodityPrice={commodityPrice} />;
}

async function CommodityReleaseCalendar({ model, commodity, locale }: {
  model: IndicatorLoad["model"]; commodity: string; locale: Locale;
}) {
  const cftc = getReleaseSchedule("cftc");
  const cpi = getReleaseSchedule("cpi");
  const ppi = getReleaseSchedule("ppi");
  const eia = commodity === "oil" ? getReleaseSchedule("eia") : null;
  const [result, cftcSchedule, cpiSchedule, ppiSchedule, eiaSchedule] = await Promise.all([model, cftc, cpi, ppi, eia]);
  const releases = [{
    id: "cftc" as const, url: releaseSchedules.cftc.url, schedule: cftcSchedule, indicatorIds: ["cot-positioning"],
  }, {
    id: "cpi" as const, url: releaseSchedules.cpi.url, schedule: cpiSchedule, indicatorIds: [],
  }, {
    id: "ppi" as const, url: releaseSchedules.ppi.url, schedule: ppiSchedule, indicatorIds: [],
  }, ...(eiaSchedule ? [{
    id: "eia" as const, url: releaseSchedules.eia.url, schedule: eiaSchedule,
    indicatorIds: ["global-demand", "global-supply", "commercial-inventories", "spare-capacity"],
  }] : [])];
  return <ReleaseCalendar releases={releases} cards={result.cards} locale={locale} today={easternToday()} />;
}

async function TopicArticles({ data, locale, showNews, surface }: {
  data: Articles | Promise<Articles>; locale: Locale; showNews?: boolean; surface?: LiveNewsSurface;
}) {
  const articles = await data;
  if (!showNews || !surface) return articles.length > 0 && <div className="article-grid">{articles.map((article, index) =>
    <ArticleCard key={article.id} article={article} index={index + 1} locale={locale} />)}</div>;
  return <section className="commodity-analysis-section" aria-labelledby={`${surface}-all-analysis-title`}>
    <div className="section-heading">
      <div><p className="eyebrow">{locale === "tr" ? "Piyasa analizi" : "Market analysis"}</p>
        <h2 id={`${surface}-all-analysis-title`}>{messages[locale].home.allAnalysis}</h2></div>
    </div>
    <div className="analysis-live-news-layout">
      <div className="article-grid analysis-article-grid">{articles.map((article, index) =>
        <ArticleCard key={article.id} article={article} index={index + 1} locale={locale} />)}</div>
      <LiveNewsColumn surface={surface} locale={locale} />
    </div>
  </section>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { tag } = await params;
  const title = decodeURIComponent(tag).replaceAll("-", " ");
  const locale = await getLocale();
  const config = getCommodityConfiguration(decodeURIComponent(tag).toLowerCase());
  const label = config?.name[locale] ?? getTagLabel(`${title[0]?.toUpperCase()}${title.slice(1)}`, locale);
  const genericDescription = locale === "tr"
    ? `${label} fiyat hareketlerini, makro göstergeleri, kaynak verilerini ve ilgili analizleri inceleyin.`
    : locale === "es"
      ? `Explore los precios de ${label.toLocaleLowerCase("es-ES")}, los indicadores macroeconómicos, las fuentes y los análisis relacionados.`
      : `Explore ${label.toLowerCase()} prices, macroeconomic indicators, source data, and related market analysis.`;
  const description = config ? commodityDescriptions[config.commodity]?.[locale] ?? genericDescription : genericDescription;
  const path = config ? `/${config.commodity}` : `/tag/${encodeURIComponent(decodeURIComponent(tag).toLowerCase())}`;
  if (!config) {
    const articles = await getArticles(locale);
    const hasArticles = articles.some((article) => article.tags.some((item) => canonicalTopicSlug(item) === canonicalTopicSlug(title)));
    if (!hasArticles) return {
      title: locale === "tr" ? "Konu bulunamadı" : "Topic not found",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: {
      absolute: compactMetadataText(
        `${label} ${config ? locale === "tr" ? "fiyatları ve makro göstergeler" : locale === "es" ? "precios y análisis macro" : "prices and macro indicators" : locale === "tr" ? "analizleri" : locale === "es" ? "análisis" : "analysis"} | Macro Metals Monitor`,
        60,
      ),
    },
    description: compactMetadataText(description, 155),
    alternates: localizedAlternates(path, locale),
  };
}

export default async function TagPage({ params }: RouteProps) {
  const { tag } = await params;
  const locale = await getLocale();
  const t = messages[locale].topic;
  const title = decodeURIComponent(tag).replaceAll("-", " ");
  const articles = getArticles(locale).then((items) =>
    items.filter((article) => article.tags.some((item) => canonicalTopicSlug(item) === canonicalTopicSlug(title))));
  const config = getCommodityConfiguration(decodeURIComponent(tag).toLowerCase());
  if (!config) {
    const items = await articles;
    if (!items.length) notFound();
    const label = getTagLabel(`${title[0].toUpperCase()}${title.slice(1)}`, locale);
    return <section className="listing-page content-width">
      <div className="section-kicker"><span className="eyebrow">{t.file}</span><span className="kicker-line" /></div>
      <h1>{label}</h1><p className="listing-intro">{t.description.replace("{topic}", label.toLocaleLowerCase(locale === "tr" ? "tr-TR" : "en-US"))}</p>
      <TopicArticles data={items} locale={locale} />
    </section>;
  }

  const model = getCachedCommodityModel(config.commodity, locale);
  const context = loadCommodityContext(config, locale);
  const header = getCommodityHeaderData(config);
  const defaultModel = isMetalModelCommodity(config.commodity)
    ? getDashboardModel(config.commodity, config.indicators.map(({ id }) => id))
    : null;
  const performance = defaultModel
    ? getDashboardModelPerformance(config.commodity as "gold" | "silver" | "copper" | "oil", defaultModel)
    : Promise.resolve({ system: [], personal: {} });
  const macro = messages[locale].macro;
  const pageUrl = absoluteUrl(localePath(`/${config.commodity}`, locale));
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: messages[locale].header.latest, item: absoluteUrl(localePath("/", locale)) },
      { "@type": "ListItem", position: 2, name: config.name[locale], item: pageUrl },
    ],
  };
  const newsSurface = isLiveNewsSurface(config.commodity) ? config.commodity : null;

  return (
    <section className="listing-page content-width commodity-page">
      <JsonLd value={breadcrumbJsonLd} />
      <Suspense fallback={<p role="status">{macro.loadingScore}</p>}>
        <CommodityExecutiveSummary model={model} header={header} locale={locale} />
      </Suspense>
      <Suspense fallback={<p role="status">{macro.loadingMarket}</p>}>
        <CommodityMarketHeader data={header} name={config.name[locale]} title={config.dashboardTitle[locale]} locale={locale} />
      </Suspense>
      <section className="macro-indicators macro-gold" aria-labelledby="macro-indicators-title">
        <Suspense fallback={<p role="status">{macro.loadingScore}</p>}>
          <CommodityScore model={model} defaultModel={defaultModel} locale={locale} performance={performance} />
        </Suspense>
        <Suspense fallback={<MacroDataLoading className="macro-drivers-loading" message={macro.loadingMarket} />}>
          <CommodityIndicators model={model} context={context} header={header} locale={locale} />
        </Suspense>
      </section>
      <div className="commodity-release-analysis">
        <Suspense fallback={<p role="status">{messages[locale].releaseCalendar.loading}</p>}>
          <CommodityReleaseCalendar model={model} commodity={config.commodity} locale={locale} />
        </Suspense>
        {isAnalystCommodity(config.commodity) && <Suspense fallback={<section className="macro-summary-card analyst-estimates-card" aria-live="polite">
          <h3>{messages[locale].macro.analystEstimatesTitle}</h3>
          <p className="macro-summary-text">{messages[locale].macro.loadingAnalystEstimates}</p>
        </section>}>
          <AnalystPriceEstimates commodity={config.commodity} locale={locale} />
        </Suspense>}
      </div>
      {["gold", "silver", "copper"].includes(config.commodity) && <aside className="commodity-miners-link">
        <div>
          <p className="eyebrow">{locale === "tr" ? "Şirket bakışı" : "Company view"}</p>
          <strong>{locale === "tr"
            ? `${config.name[locale]} madencilerini inceleyin`
            : `Explore the ${config.name[locale]} miners`}</strong>
          <p>{locale === "tr"
            ? "AISC/C1/C3, gerçekleşen marjlar, üretim ve sermaye disiplini."
            : "AISC/C1/C3, realized margins, production, and capital discipline."}</p>
        </div>
        <Link className="text-link" href={`/miners/${config.commodity}`}>{locale === "tr" ? "Puan kartını aç" : "Open scorecard"} ↗</Link>
      </aside>}
      {newsSurface && <Suspense fallback={null}><TopicArticles data={articles} locale={locale} showNews surface={newsSurface} /></Suspense>}
      {!newsSurface && <Suspense fallback={null}><TopicArticles data={articles} locale={locale} /></Suspense>}
      <footer className="commodity-page-footer">
        <p className="commodity-legal-disclaimer">{macro.disclaimer}</p>
        <p className="dashboard-version">{macro.dashboardVersion}</p>
      </footer>
    </section>
  );
}