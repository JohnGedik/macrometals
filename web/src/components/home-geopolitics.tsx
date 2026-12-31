import { GeopoliticsIndicatorGrid, loadGeopoliticsIndicators } from "@/components/geopolitics-indicators";
import { UsDebtClock } from "@/components/us-debt-clock";
import type { Locale } from "@/lib/i18n";
import type { UsDebtSnapshot } from "@/lib/us-debt";

const copy = {
  en: {
    eyebrow: "Geopolitics",
    title: "The global risk pulse",
  },
  tr: {
    eyebrow: "Jeopolitik",
    title: "Küresel risk nabzı",
  },
  es: {
    eyebrow: "Geopolítica",
    title: "El pulso del riesgo global",
  },
} as const;

export async function HomeGeopolitics({ locale, debtSnapshot }: { locale: Locale; debtSnapshot: Promise<UsDebtSnapshot | null> }) {
  const [snapshot, cards] = await Promise.all([
    debtSnapshot,
    loadGeopoliticsIndicators(locale, ["geopolitical-risk", "real-rates"]),
  ]);
  const t = copy[locale];

  return (
    <section className="home-geopolitics content-width" aria-labelledby="home-geopolitics-title">
      <div className="section-heading">
        <div><p className="eyebrow">{t.eyebrow}</p><h2 id="home-geopolitics-title">{t.title}</h2></div>
      </div>
      <UsDebtClock snapshot={snapshot} locale={locale} />
      <GeopoliticsIndicatorGrid
        locale={locale}
        cards={cards}
        className="home-geopolitics-indicators"
      />
    </section>
  );
}
