import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MinersDashboard } from "@/components/miners-dashboard";
import { getLocale } from "@/lib/locale";
import { isMinerCommodity, minerCommodities, minerConfigurations } from "@/lib/miners-data";
import { JsonLd } from "@/components/json-ld";
import { absoluteUrl } from "@/lib/seo";
import { getMinerSectorModel } from "@/lib/miner-model";
import { getCachedCommodityModel } from "@/lib/commodity-model-cache";
import type { MacroSummaryInput } from "@/lib/macro-summary";
import { messages } from "@/lib/i18n";

type RouteProps = { params: Promise<{ commodity: string }> };

export function generateStaticParams() {
  return minerCommodities.map((commodity) => ({ commodity }));
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { commodity } = await params;
  if (!isMinerCommodity(commodity)) return {};
  const locale = await getLocale();
  const config = minerConfigurations[commodity];
  return {
    title: `${config.title[locale]} ${locale === "tr" ? "puan kartı" : "scorecard"}`,
    description: config.description[locale],
    alternates: { canonical: `/miners/${commodity}` },
  };
}

export default async function MinerCommodityPage({ params }: RouteProps) {
  const { commodity } = await params;
  if (!isMinerCommodity(commodity)) notFound();
  const locale = await getLocale();
  const config = minerConfigurations[commodity];
  const macroModel = await getCachedCommodityModel(commodity, locale);
  const macroSummaryInput: MacroSummaryInput = {
    commodity,
    commodityName: macroModel.config.name[locale],
    score: macroModel.summary.score ?? 0,
    indicatorScores: macroModel.config.indicators.map((indicator) => {
      const card = macroModel.cards.find((candidate) => candidate.id === indicator.id);
      return {
        id: indicator.id,
        name: indicator.name[locale],
        score: card?.factorScore ?? Number.NaN,
        trend: card?.trend ?? "unavailable",
      };
    }),
    indicatorWeights: Object.fromEntries(macroModel.config.indicators.map((indicator) => {
      const card = macroModel.cards.find((candidate) => candidate.id === indicator.id);
      return [indicator.id, card?.effectiveWeight ?? macroModel.config.weights[indicator.id]];
    })),
    topPositiveDrivers: macroModel.summary.positiveDrivers,
    topNegativeDrivers: macroModel.summary.negativeDrivers,
    tone: macroModel.config.summaryTone?.[locale],
    rules: macroModel.config.scoreRules,
  };
  const pageUrl = absoluteUrl(`/miners/${commodity}`);
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: locale === "tr" ? "Ana sayfa" : "Home", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: locale === "tr" ? "Madenciler" : "Miners", item: absoluteUrl("/miners") },
      { "@type": "ListItem", position: 3, name: config.title[locale], item: pageUrl },
    ],
  };

  return <section className="listing-page content-width miners-page">
    <JsonLd value={breadcrumb} />
    <Link className="back-link" href="/miners">{locale === "tr" ? "Tüm madenci sektörleri" : "All miner sectors"}</Link>
    <MinersDashboard commodity={commodity} locale={locale} model={getMinerSectorModel(commodity)}
      macro={{
        score: macroModel.summary.score,
        statusLabel: macroModel.summary.statusLabel,
        classification: macroModel.summary.classification,
        effectiveCoverage: macroModel.summary.effectiveCoverage,
        positiveDrivers: macroModel.summary.positiveDrivers,
        negativeDrivers: macroModel.summary.negativeDrivers,
        summaryInput: macroSummaryInput,
        isSample: macroModel.summary.dataMix.sampleWeight > 0,
        dataNote: macroModel.summary.release.mode === "sourced-only"
          ? messages[locale].macro.sourcedOnlySummaryNote
          : macroModel.config.scoreSources ? messages[locale].macro.mixedSummaryNote : undefined,
      }} />
  </section>;
}
