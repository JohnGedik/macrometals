import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getCommodityConfiguration } from "@/lib/commodity-config";
import { getCachedCommodityModel } from "@/lib/commodity-model-cache";
import { getCommodityMarketMove } from "@/lib/indicators";
import { messages, type Locale } from "@/lib/i18n";

const commodities = ["gold", "silver", "copper", "oil", "usd"] as const;

export async function HomeMarketOverview({ locale }: { locale: Locale }) {
  const cards = await Promise.all(commodities.map(async (commodity) => {
    const config = getCommodityConfiguration(commodity);
    if (!config) throw new Error(`Missing commodity configuration: ${commodity}`);
    const [move, model] = await Promise.all([
      getCommodityMarketMove(config),
      getCachedCommodityModel(commodity, locale),
    ]);
    const leadingDriver = [...model.summary.positiveDrivers, ...model.summary.negativeDrivers]
      .sort((first, second) => Math.abs(second.contribution) - Math.abs(first.contribution))[0];
    return { commodity, config, move, summary: model.summary, calculatedAt: model.calculatedAt, leadingDriver };
  }));
  const t = messages[locale].home;
  const localeCode = locale === "tr" ? "tr-TR" : "en-US";
  const percent = new Intl.NumberFormat(localeCode, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const priceFormat = (value: number, unit: string) => {
    const digits = unit === "lb" ? 3 : 2;
    const number = new Intl.NumberFormat(localeCode, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return unit === "index"
      ? `${number.format(value)} ${t.marketIndexPoints}`
      : `${value < 0 ? "-" : ""}$${number.format(Math.abs(value))} / ${unit}`;
  };
  const date = new Intl.DateTimeFormat(localeCode, {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC",
  });

  return (
    <section className="home-market-moves content-width" id="market-overview" aria-labelledby="home-market-overview-title">
      <div className="section-heading">
        <div><p className="eyebrow">{t.macroSnapshot}</p><h2 id="home-market-overview-title">{t.marketOverviewTitle}</h2></div>
        <p className="home-market-moves-note">{t.marketMovesNote}</p>
      </div>
      <div className="home-market-moves-grid">
        {cards.map(({ commodity, config, move, summary, calculatedAt, leadingDriver }) => (
          <Link className={`home-market-move impact-${summary.status}`} href={`/${commodity}`} key={commodity} prefetch={false}>
            <div className="home-market-move-heading"><h3>{config.name[locale]}</h3><ArrowUpRight size={17} aria-hidden="true" /></div>
            <div className="home-market-move-price">
              <span className="home-market-move-label">{config.market.unit === "index" ? t.marketIndexLevel : t.marketPrice}</span>
              <strong>{move.price === null
                ? config.market.unit === "index" ? t.marketIndexUnavailable : t.marketPriceUnavailable
                : priceFormat(move.price, config.market.unit)}</strong>
              <span className={`home-market-move-change ${move.dailyChange === null || Math.abs(move.dailyChange) < 0.005 ? "" : move.dailyChange > 0 ? "metric-positive" : "metric-negative"}`}>
                {move.dailyChange === null ? t.marketMovesUnavailable : `${percent.format(move.dailyChange)}%`}
              </span>
              <p className="home-market-move-time">{move.observedAt === null ? t.marketMovesTimeUnavailable : t.marketMovesAsOf.replace("{time}", date.format(new Date(move.observedAt * 1000)))}</p>
            </div>
            <div className="home-market-move-score">
              <span className="home-market-move-label">{t.macroScores}</span>
              <div className="home-macro-score-value"><strong>{summary.score ?? "—"}</strong>{summary.score !== null && <span>/100</span>}</div>
              <div className="home-macro-score-status"><span>{summary.statusLabel}</span><span>{summary.classification}</span></div>
              <div className="stress-track home-macro-score-track" aria-hidden="true"><span style={{ width: `${summary.score ?? 0}%` }} /></div>
              <div className="home-score-context">
                <span>{summary.score === null
                  ? t.scoreWithheld
                  : t.scoreCoverage.replace("{coverage}", String(Math.round(summary.effectiveCoverage)))}</span>
                {summary.score !== null && leadingDriver && (
                  <span>{t.scoreDriver.replace("{driver}", leadingDriver.name)}</span>
                )}
              </div>
              <p className="home-market-move-time">{t.scoresUpdated.replace("{time}", date.format(new Date(calculatedAt)))}</p>
            </div>
            <span className="home-market-move-link">{t.marketMovesDashboard} <span aria-hidden="true">→</span></span>
          </Link>
        ))}
      </div>
      <p className="home-score-disclaimer">{messages[locale].macro.scoreNotForecast} <Link href="/about">{t.scoreMethodology}</Link></p>
    </section>
  );
}
