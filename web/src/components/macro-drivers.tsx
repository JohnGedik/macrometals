import type { CommodityConfiguration } from "@/lib/commodity-score";
import type { IndicatorCardData, MacroScoreSummary } from "@/lib/indicators";
import { messages, type Locale } from "@/lib/i18n";

export function MacroDrivers({ summary, cards, config, locale }: {
  summary: MacroScoreSummary;
  cards: IndicatorCardData[];
  config: CommodityConfiguration;
  locale: Locale;
}) {
  const t = messages[locale].macro;
  const excluded = config.indicators.flatMap((indicator) => {
    const card = cards.find((item) => item.id === indicator.id);
    if (!card) throw new Error(`Missing score indicator card: ${config.commodity}/${indicator.id}`);
    if (!card.scoreExclusion) return [];
    const reason = card.scoreExclusion === "sample" ? t.scoreInputSample
      : card.scoreExclusion === "unapproved" ? t.scoreInputUnapproved
        : card.dataHealth?.status === "stale" ? t.scoreInputStale
          : card.dataHealth?.status === "unavailable" ? t.scoreInputUnavailable
            : t.scoreInputNoComparison;
    return [{
      id: indicator.id, name: indicator.name[locale], reason,
      required: config.scoringPolicy?.requiredIndicators.includes(indicator.id) ?? false,
      weight: config.weights[indicator.id],
    }];
  }).sort((a, b) => Number(b.required) - Number(a.required) || b.weight - a.weight);
  const format = new Intl.NumberFormat(locale === "tr" ? "tr-TR" : "en-US", {
    minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always",
  });
  return (
    <section className="macro-drivers" aria-labelledby="macro-drivers-title">
      <h3 id="macro-drivers-title">{t.topDrivers}</h3>
      <p className="macro-drivers-note">{summary.score === null ? t.scoreDriversWithheld : t.driverContributionNote}</p>
      {summary.score !== null && <div className="macro-driver-columns">
        {([
          { key: "positive", title: t.positiveContributors, empty: t.noPositiveContributors, drivers: summary.positiveDrivers },
          { key: "negative", title: t.negativeContributors, empty: t.noNegativeContributors, drivers: summary.negativeDrivers },
        ] as const).map((group) => (
          <section className={`macro-driver-list macro-driver-${group.key}`} key={group.key}>
            <h4>{group.title}</h4>
            {group.drivers.length ? <ol>{group.drivers.map((driver) => (
              <li key={driver.id}>
                <span>{driver.name}</span>
                <strong title={`${t.weightsLabel}: ${driver.weight}% · ${t.indicatorScore}: ${driver.score.toFixed(1)}/100`}>
                  {format.format(driver.contribution)} <small>{t.scorePoints}</small>
                </strong>
              </li>
            ))}</ol> : <p className="macro-driver-empty">{group.empty}</p>}
          </section>
        ))}
      </div>}
      <section className="score-excluded-inputs" aria-labelledby={`${config.commodity}-score-excluded-title`}>
        <h4 id={`${config.commodity}-score-excluded-title`}>{t.scoreExcludedInputs}</h4>
        {excluded.length ? <>
          <p>{t.scoreExcludedInputsNote}</p>
          <ul>{excluded.map((input) => <li key={input.id}>
            <a href={`#score-input-${input.id}`}>{input.name}</a>
            {" · "}{input.reason}{input.required && ` · ${t.scoreRequiredInput}`}
          </li>)}</ul>
        </> : <p>{t.scoreNoExcludedInputs}</p>}
      </section>
    </section>
  );
}