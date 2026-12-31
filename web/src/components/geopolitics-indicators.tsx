import { IndicatorGroup } from "@/components/macro-indicators";
import { getCachedCommodityModel } from "@/lib/commodity-model-cache";
import type { IndicatorCardData } from "@/lib/indicators";
import type { Locale } from "@/lib/i18n";

export const geopoliticsIndicatorIds = [
  "geopolitical-risk",
  "real-rates",
  "breakeven",
  "m2",
  "dxy",
] as const;

type GeopoliticsIndicatorId = typeof geopoliticsIndicatorIds[number];

const copy = {
  en: {
    title: "Macro pressure indicators",
  },
  tr: {
    title: "Makro baskı göstergeleri",
  },
  es: {
    title: "Indicadores de presión macroeconómica",
  },
} as const;

export async function loadGeopoliticsIndicators(
  locale: Locale,
  indicatorIds: readonly GeopoliticsIndicatorId[] = geopoliticsIndicatorIds,
): Promise<IndicatorCardData[]> {
  const { cards } = await getCachedCommodityModel("gold", locale);
  return indicatorIds.flatMap((id) => {
    const card = cards.find((candidate) => candidate.id === id);
    return card ? [card] : [];
  });
}

export function GeopoliticsIndicatorGrid({ locale, cards, className = "" }: {
  locale: Locale;
  cards: IndicatorCardData[];
  className?: string;
}) {
  return (
    <div className={`geopolitics-indicators ${className}`.trim()}>
      <IndicatorGroup
        title={copy[locale].title}
        cards={cards}
        locale={locale}
        comparisonCards={cards}
      />
    </div>
  );
}

export async function GeopoliticsIndicators({ locale }: { locale: Locale }) {
  const cards = await loadGeopoliticsIndicators(locale);
  return <GeopoliticsIndicatorGrid locale={locale} cards={cards} />;
}
