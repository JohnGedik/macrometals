import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MinersDashboard } from "@/components/miners-dashboard";
import { getLocale } from "@/lib/locale";
import { isMinerCommodity, minerCommodities, minerConfigurations } from "@/lib/miners-data";
import { JsonLd } from "@/components/json-ld";
import { absoluteUrl } from "@/lib/seo";
import { getMinerSectorModel } from "@/lib/miner-model";
import { getCachedMinerEtfMarketData } from "@/lib/miner-etf-market";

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
  const etfs = await getCachedMinerEtfMarketData(commodity);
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
    <MinersDashboard commodity={commodity} locale={locale} model={getMinerSectorModel(commodity)} etfs={etfs} />
  </section>;
}
