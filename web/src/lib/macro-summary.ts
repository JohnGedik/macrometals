import { messages, type Locale } from "@/lib/i18n";
import { classifyScoreStatus } from "@/lib/commodity-score";
import type { CommodityConfiguration } from "@/lib/commodity-score";
import type { CommodityHeaderData, IndicatorCardData, MacroScoreSummary } from "@/lib/indicators";
import { calculateCommodityChanges, commodityChangesInput, rankCommodityChanges } from "@/lib/commodity-changes";

export type SummaryTrend = "up" | "down" | "flat" | "unavailable";
export type SummaryIndicator = { id: string; name: string; score: number; trend: SummaryTrend };
export type MacroSummaryInput = {
  commodity: string;
  commodityName: string;
  score: number;
  indicatorScores: readonly SummaryIndicator[];
  indicatorWeights: Readonly<Record<string, number>>;
  topPositiveDrivers: readonly { id: string; name: string }[];
  topNegativeDrivers: readonly { id: string; name: string }[];
  tone?: string;
  rules?: { baseline: number; bullish: number; bearish: number };
};
export type MacroSummaryResult = {
  outlook: "strongly-bullish" | "bullish" | "neutral" | "bearish" | "strongly-bearish";
  confidence: "high" | "medium" | "low";
  agreement: number;
  summary: string;
  positiveDrivers: string[];
  negativeDrivers: string[];
};

export function buildCommodityExecutiveSummary(
  model: { config: CommodityConfiguration; cards: IndicatorCardData[]; summary: MacroScoreSummary },
  market: CommodityHeaderData | null,
  locale: Locale,
) {
  const { config, cards, summary: macroScore } = model;
  const t = messages[locale].macro;
  const title = t.executiveTitle.replace("{commodity}", config.name[locale]);
  if (macroScore.score === null) return { kind: "withheld" as const, title, message: t.summaryWithheld };
  if (!market) throw new Error(`Missing market data for ${config.commodity} executive summary`);

  const spanishUnits: Record<string, string> = { oz: "onza", lb: "libra", bbl: "barril" };
  const unit = market.unit === "index"
    ? ` ${t.indexPoints}`
    : market.unit ? ` USD/${locale === "es" ? spanishUnits[market.unit] ?? market.unit : market.unit}` : "";
  const numberLocale = locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US";
  const number = (value: number, minimumFractionDigits = 0, maximumFractionDigits = 2) =>
    value.toLocaleString(numberLocale, { minimumFractionDigits, maximumFractionDigits });
  const price = market.price === null ? null : `${number(market.price)}${unit}`;
  const daily = market.dailyChange === null ? null : `${market.dailyChange >= 0 ? "+" : ""}${number(market.dailyChange, 2, 2)}%`;
  const yearly = market.oneYearReturn === null ? null : `${market.oneYearReturn >= 0 ? "+" : ""}${number(market.oneYearReturn, 2, 2)}%`;
  const lead = t.executiveLead.replace("{commodity}", config.name[locale])
    .replace("{price}", price ?? t.executivePriceUnavailable)
    .replace("{daily}", daily ?? "—").replace("{yearly}", yearly ?? "—");
  const listFormat = new Intl.ListFormat(numberLocale, { style: "long", type: "conjunction" });
  const driverList = (drivers: typeof macroScore.positiveDrivers, template: string) => drivers.length
    ? template.replace("{drivers}", listFormat.format(drivers.slice(0, 3).map((driver) =>
      `${driver.name} ${driver.contribution >= 0 ? "+" : ""}${number(driver.contribution, 2, 2)} ${t.executivePoints}`)))
    : "";
  const assessment = macroScore.score >= 60 ? t.executiveRatingConstructive
    : macroScore.score <= 40 ? t.executiveRatingPressured : t.executiveRatingBalanced;
  const ratingDetail = t.executiveRatingDetail
    .replace("{commodity}", config.name[locale])
    .replace("{score}", String(macroScore.score))
    .replace("{status}", macroScore.statusLabel)
    .replace("{coverage}", macroScore.coverage.toFixed(0))
    .replace("{assessment}", assessment);
  const changesInput = commodityChangesInput(config);
  const changes = calculateCommodityChanges(changesInput);
  const weekly = rankCommodityChanges(changesInput, changes, "weekly");
  const formatWeekly = (items: typeof weekly.positive) => items.slice(0, 2).map((item) => {
    const indicator = changesInput.indicators.find((candidate) => candidate.id === item.id)!;
    const suffix = indicator.changeKind === "percentage" ? "%" : indicator.changeKind === "points"
      ? ` ${t.executivePercentagePoints}` : ` ${t.executiveIndexPoints}`;
    return `${indicator.name[locale]} ${item.change >= 0 ? "+" : ""}${number(item.change, 1, 1)}${suffix}`;
  });
  const favorable = formatWeekly(weekly.positive);
  const unfavorable = formatWeekly(weekly.negative);
  const weeklyDetail = favorable.length || unfavorable.length
    ? t.executiveWeeklyChanges
      .replace("{supportive}", favorable.length ? listFormat.format(favorable) : t.executiveNoSupportiveMove)
      .replace("{headwinds}", unfavorable.length ? listFormat.format(unfavorable) : t.executiveNoHeadwindMove)
    : t.executiveWeeklyUnavailable;
  const input: MacroSummaryInput = {
    commodity: config.commodity,
    commodityName: config.name[locale],
    score: macroScore.score,
    indicatorScores: config.indicators.map((indicator) => {
      const card = cards.find((candidate) => candidate.id === indicator.id)!;
      return { id: indicator.id, name: indicator.name[locale], score: card.factorScore ?? NaN, trend: card.trend };
    }),
    indicatorWeights: Object.fromEntries(config.indicators.map((indicator) => {
      const card = cards.find((candidate) => candidate.id === indicator.id);
      return [indicator.id, card?.effectiveWeight ?? config.weights[indicator.id]];
    })),
    topPositiveDrivers: macroScore.positiveDrivers,
    topNegativeDrivers: macroScore.negativeDrivers,
    tone: config.summaryTone?.[locale],
    rules: config.scoreRules,
  };
  return {
    kind: "available" as const,
    title,
    lead,
    details: [
      ratingDetail,
      `${driverList(macroScore.positiveDrivers, t.executiveSupportingDrivers)} ${driverList(macroScore.negativeDrivers, t.executiveHeadwindDrivers)}`.trim(),
      weeklyDetail,
    ].filter(Boolean),
    input,
    result: generateMacroSummary(input, locale),
  };
}

export function countActiveIndicators(input: Pick<MacroSummaryInput, "indicatorScores" | "indicatorWeights">): number {
  return new Set(input.indicatorScores.filter((indicator) => {
    const weight = input.indicatorWeights[indicator.id];
    return Number.isFinite(indicator.score) && indicator.score >= 0 && indicator.score <= 100
      && Number.isFinite(weight) && weight > 0;
  }).map((indicator) => indicator.id)).size;
}

export function generateMacroSummary(input: MacroSummaryInput, locale: Locale): MacroSummaryResult {
  if (!Number.isFinite(input.score) || input.score < 0 || input.score > 100) throw new Error("Invalid macro summary score");
  const t = messages[locale].macro;
  const rules = input.rules ?? { baseline: 50, bullish: 60, bearish: 40 };
  const direction = classifyScoreStatus(input.score, rules);
  const outlook = direction === "bullish" ? input.score > 80 ? "strongly-bullish" : "bullish"
    : direction === "bearish" ? input.score < 20 ? "strongly-bearish" : "bearish" : "neutral";
  const totalWeight = Object.values(input.indicatorWeights).reduce((total, weight) => total + (Number.isFinite(weight) && weight > 0 ? weight : 0), 0);
  const indicators = input.indicatorScores.filter((indicator) => Number.isFinite(indicator.score) && indicator.score >= 0 && indicator.score <= 100);
  const agreeingWeight = indicators.reduce((total, indicator) => {
    const status = classifyScoreStatus(indicator.score, rules);
    const weight = input.indicatorWeights[indicator.id];
    return total + (status === direction && Number.isFinite(weight) && weight > 0 ? weight : 0);
  }, 0);
  const agreement = totalWeight ? agreeingWeight / totalWeight * 100 : 0;
  const confidence = agreement >= 70 ? "high" : agreement >= 50 ? "medium" : "low";
  const driverNames = new Map([...input.topPositiveDrivers, ...input.topNegativeDrivers].map((driver) => [driver.id, driver.name]));
  const drivers = (positive: boolean, limit: number) => indicators
    .map((indicator) => ({ ...indicator, impact: (indicator.score - rules.baseline) * (input.indicatorWeights[indicator.id] ?? 0) / 100 }))
    .filter((indicator) => Number.isFinite(indicator.impact) && (positive ? indicator.impact > 1e-10 : indicator.impact < -1e-10))
    .sort((first, second) => Math.abs(second.impact) - Math.abs(first.impact) || first.id.localeCompare(second.id))
    .slice(0, limit);
  const positive = drivers(true, 3);
  const negative = drivers(false, 2);
  const listFormat = new Intl.ListFormat(locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US", { style: "long", type: "conjunction" });
  const describe = (indicator: SummaryIndicator) => {
    const name = driverNames.get(indicator.id) ?? indicator.name;
    return (indicator.trend === "up" ? t.summaryRising : indicator.trend === "down" ? t.summaryFalling : t.summaryFactor).replace("{indicator}", name);
  };
  const backdrop = direction === "bullish" ? t.summaryConstructive : direction === "bearish" ? t.summaryUnderPressure : t.summaryBalanced;
  const sentences = [backdrop.replace("{commodity}", input.commodityName)];
  if (input.tone) sentences.push(input.tone);
  if (positive.length) sentences.push(t.summarySupport.replace("{drivers}", listFormat.format(positive.map(describe))));
  if (negative.length) sentences.push(t.summaryHeadwinds.replace("{drivers}", listFormat.format(negative.map(describe))));
  if (!positive.length && !negative.length) sentences.push(t.summaryNoDrivers);
  else if (!negative.length) sentences.push(t.summaryNoHeadwinds);
  else if (!positive.length) sentences.push(t.summaryNoSupport);
  return { outlook, confidence, agreement, summary: sentences.join(" "), positiveDrivers: positive.map((indicator) => indicator.id), negativeDrivers: negative.map((indicator) => indicator.id) };
}