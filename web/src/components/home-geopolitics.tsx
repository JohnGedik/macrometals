import { GeopoliticsIndicatorGrid, loadGeopoliticsIndicators } from "@/components/geopolitics-indicators";
import { UsDebtClock } from "@/components/us-debt-clock";
import type { Locale } from "@/lib/i18n";
import { getUsDebtSnapshot } from "@/lib/us-debt";

const copy: Partial<Record<Locale, any>> & { en: any; tr: any } = {
  en: {
    eyebrow: "Geopolitics",
    title: "The global risk pulse",
  },
  tr: {
    eyebrow: "Jeopolitik",
    title: "Küresel risk nabzı",
  },
} as const;

export async function HomeGeopolitics({ locale }: { locale: Locale }) {
  const [debtSnapshot, cards] = await Promise.all([
    getUsDebtSnapshot(),
    loadGeopoliticsIndicators(locale, ["geopolitical-risk", "real-rates"]),
  ]);
  const t = copy[locale === "es" ? "en" : locale];

  return (
    <section className="home-geopolitics content-width" aria-labelledby="home-geopolitics-title">
      <div className="section-heading">
        <div><p className="eyebrow">{t.eyebrow}</p><h2 id="home-geopolitics-title">{t.title}</h2></div>
      </div>
      <UsDebtClock snapshot={debtSnapshot} locale={locale} />
      <GeopoliticsIndicatorGrid
        locale={locale}
        cards={cards}
        className="home-geopolitics-indicators"
      />
    </section>
  );
}
