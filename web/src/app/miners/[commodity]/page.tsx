import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MinersDashboard } from "@/components/miners-dashboard";
import { getLocale } from "@/lib/locale";
import { isMinerCommodity, minerCommodities, minerConfigurations } from "@/lib/miners-data";
import { JsonLd } from "@/components/json-ld";
import { absoluteUrl, localizedAlternates, localePath } from "@/lib/seo";
import { getMinerSectorModel } from "@/lib/miner-model";
import { getCachedMinerEtfMarketData } from "@/lib/miner-etf-market";
import { getCachedMinerValuationData } from "@/lib/miner-valuation-market";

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
    alternates: localizedAlternates(`/miners/${commodity}`, locale),
  };
}

export default async function MinerCommodityPage({ params }: RouteProps) {
  const { commodity } = await params;
  if (!isMinerCommodity(commodity)) notFound();
  const locale = await getLocale();
  const config = minerConfigurations[commodity];
  const [etfs, valuations] = await Promise.all([
    getCachedMinerEtfMarketData(commodity),
    getCachedMinerValuationData(commodity),
  ]);
  const localizedPagePath = localePath(`/miners/${commodity}`, locale);
  const pageUrl = absoluteUrl(localizedPagePath);
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: locale === "tr" ? "Ana sayfa" : "Home", item: absoluteUrl(localePath("/", locale)) },
      { "@type": "ListItem", position: 2, name: locale === "tr" ? "Madenciler" : "Miners", item: absoluteUrl(localePath("/miners", locale)) },
      { "@type": "ListItem", position: 3, name: config.title[locale], item: pageUrl },
    ],
  };

  return <section className="listing-page content-width miners-page">
    <JsonLd value={breadcrumb} />
    <MinersDashboard commodity={commodity} locale={locale} model={getMinerSectorModel(commodity, new Date(), valuations)} etfs={etfs} />
  </section>;
}
