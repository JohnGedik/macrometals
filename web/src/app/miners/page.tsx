import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getLocale } from "@/lib/locale";
import { minerCommodities, minerConfigurations, minerScoreWeights } from "@/lib/miners-data";
import { MinersPageIntro, MinersScoreModel } from "@/components/miners-dashboard";
import { localizedAlternates } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: locale === "tr" ? "Madenci puan kartları" : "Mining company scorecards",
    description: locale === "tr"
      ? "AISC ve C1/C3 maliyetlerini merkezine alan altın, gümüş ve bakır madencisi puan kartları."
      : "Gold, silver, and copper mining-company scorecards led by AISC and C1/C3 cost analysis.",
    alternates: localizedAlternates("/miners", locale),
  };
}

export default async function MinersPage() {
  const locale = await getLocale();
  return <section className="listing-page content-width miners-page">
    <MinersPageIntro locale={locale} />
    <nav className="miners-sector-nav" aria-label={locale === "tr" ? "Madenci sektörleri" : "Miner sectors"}>
      {minerCommodities.map((commodity) => <Link key={commodity} href={`/miners/${commodity}`}>
        <span>{minerConfigurations[commodity].title[locale]}</span><ArrowUpRight size={17} aria-hidden="true" />
      </Link>)}
    </nav>
    <MinersScoreModel locale={locale} weights={minerScoreWeights} overview />
  </section>;
}
