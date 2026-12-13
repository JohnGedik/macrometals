import type { Metadata } from "next";
import { Suspense } from "react";
import { ArticleCard } from "@/components/article-card";
import { GeopoliticsIndicators } from "@/components/geopolitics-indicators";
import { MacroDataLoading } from "@/components/macro-data-loading";
import { UsDebtClock } from "@/components/us-debt-clock";
import { getArticles } from "@/lib/articles";
import { getLocale } from "@/lib/locale";
import { getUsDebtSnapshot } from "@/lib/us-debt";
import { LiveNewsColumn } from "@/components/live-news-column";
import { localizedAlternates } from "@/lib/seo";

const copy = {
  en: {
    title: "Geopolitics",
    intro: "Live debt pressure and the analysis connecting conflict, trade, energy, currencies, and global markets.",
    related: "Geopolitical analysis",
    all: "All cards tagged Geopolitics",
  },
  tr: {
    title: "Jeopolitik",
    intro: "Borç baskısı ile çatışma, ticaret, enerji, para birimleri ve küresel piyasaları birbirine bağlayan analizler.",
    related: "Jeopolitik analizler",
    all: "Jeopolitik etiketi taşıyan tüm kartlar",
  },
  es: {
    title: "Geopolítica",
    intro: "Análisis sobre la presión de la deuda y las relaciones entre conflictos, comercio, energía, divisas y mercados globales.",
    related: "Análisis geopolíticos",
    all: "Todas las tarjetas etiquetadas como Geopolítica",
  },
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = copy[locale];
  return {
    title: t.title,
    description: t.intro,
    alternates: localizedAlternates("/geopolitics", locale),
  };
}

export default async function GeopoliticsPage() {
  const locale = await getLocale();
  const t = copy[locale];
  const [articles, debtSnapshot] = await Promise.all([
    getArticles(locale).then((items) =>
      items.filter((article) => article.tags.some((tag) => tag.toLowerCase() === "geopolitics"))),
    getUsDebtSnapshot(),
  ]);

  return (
    <section className="geopolitics-page content-width">
      <div className="geopolitics-intro">
        <div className="section-kicker"><span className="eyebrow">{t.title}</span><span className="kicker-line" /></div>
        <h1>{t.title}</h1>
        <p>{t.intro}</p>
      </div>

      <UsDebtClock snapshot={debtSnapshot} locale={locale} />

      <Suspense fallback={<MacroDataLoading message={locale === "tr" ? "Makro göstergeler yükleniyor." : "Loading macro indicators."} />}>
        <GeopoliticsIndicators locale={locale} />
      </Suspense>

      <section className="geopolitics-articles" aria-labelledby="geopolitics-analysis-title">
        <div className="section-heading">
          <div><p className="eyebrow">{t.related}</p><h2 id="geopolitics-analysis-title">{t.all}</h2></div>
        </div>
        <div className="analysis-live-news-layout">
          <div className="article-grid analysis-article-grid">
            {articles.map((article, index) =>
              <ArticleCard key={article.id} article={article} index={index + 1} locale={locale} />)}
          </div>
          <Suspense fallback={<aside className="live-news-column"><h2>{locale === "tr" ? "Canlı Haberler" : "Live News"}</h2><p className="live-news-empty">Loading…</p></aside>}>
            <LiveNewsColumn surface="geopolitics" locale={locale} />
          </Suspense>
        </div>
      </section>
    </section>
  );
}
