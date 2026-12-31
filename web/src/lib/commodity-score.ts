import { comparisonObservation } from "@/lib/commodity-changes";
import { availableObservation, type DataObservation, type ObservationProvenance, type ReportingPeriod } from "@/lib/observation-data";
import type { ArchiveEvidence } from "@/lib/snapshot-archive";
import type { ReleaseEvidence } from "@/lib/release-evidence";
import type { SourceRightsDisclosure } from "@/lib/source-rights";
import type { PriceRelationshipEvidence } from "@/lib/price-relationship";

export type Localized<T> = { en: T; tr: T; [locale: string]: T };
export type ScoreStatus = "bullish" | "neutral" | "bearish";
export type Observation = DataObservation;
const scoreBoundaryTolerance = 1e-10;

export function classifyScoreStatus(score: number, rules: Pick<CommodityConfiguration["scoreRules"], "bullish" | "bearish">): ScoreStatus {
  if (score >= rules.bullish - scoreBoundaryTolerance) return "bullish";
  if (score <= rules.bearish + scoreBoundaryTolerance) return "bearish";
  return "neutral";
}

export type IndicatorDataHealth = {
  kind: "sample" | "sourced";
  status: "sample" | "fresh" | "stale" | "unavailable";
  source: string;
  url?: string;
  frequency: "annual" | "daily" | "weekly" | "twice-weekly" | "monthly" | "quarterly" | "derived" | "unknown";
  observedAt: number | null;
  checkedAt: number;
  maxAgeDays?: number;
  maxLagMonths?: number;
  reportingPeriod?: ReportingPeriod;
  provenance?: ObservationProvenance;
  archive?: ArchiveEvidence;
  release?: ReleaseEvidence;
  rights?: SourceRightsDisclosure[];
  freshnessBasis?: string;
  dependencies?: {
    id: string;
    source: string;
    observedAt: number | null;
    status: "fresh" | "stale" | "unavailable";
    maxAgeDays: number;
  }[];
};

export type CommodityIndicatorConfig = {
  id: string;
  name: Localized<string>;
  explanation: Localized<string | Record<ScoreStatus | "unavailable", string>>;
  unit: Localized<string>;
  prefix: string;
  tier: 1 | 2;
  digits: number;
  changeKind: "percentage" | "points" | "index-points";
  values?: readonly number[];
  scoreMode?: "change" | "level";
  scoreTransform?: "bounded-position";
  scoreTransformCap?: number;
  currentValue?: number;
  observations?: readonly Observation[];
  dataHealth?: IndicatorDataHealth;
};

export type CommodityConfiguration = {
  commodity: string;
  name: Localized<string>;
  dashboardTitle: Localized<string>;
  scoreTitle: Localized<string>;
  summaryTone?: Localized<string>;
  priceRelationships?: Readonly<Record<string, number>>;
  priceRelationshipEvidence?: Readonly<Record<string, PriceRelationshipEvidence>>;
  scoreSources?: Readonly<Record<string, "dxy" | "real-yields" | "m2" | "breakeven-5y" | "breakeven-10y" | "wgc-central-bank" | "wgc-etf-holdings" | "cftc-gold-cot" | "cftc-silver-cot" | "cftc-copper-cot" | "cftc-wti-cot" | "cftc-usd-cot" | "usd-yield-gap" | "gpr" | "silver-industrial-demand" | "silver-solar-demand" | "silver-mine-supply" | "silver-etp-holdings" | "copper-industrial-demand" | "copper-mine-supply" | "china-pmi" | "exchange-inventories" | "eia-oil-demand" | "eia-oil-supply" | "eia-oil-inventories" | "eia-oil-spare-capacity" | "jodi-refinery">>;
  scoringPolicy?: {
    mode: "sourced-only" | "research";
    minimumCoverage: number;
    requiredIndicators: readonly string[];
    approvedIndicators: readonly string[];
  };
  disclosure: Localized<string>;
  source: Localized<string>;
  refresh: Localized<string>;
  methodology: Localized<{ title: string; description: string; formulas: readonly string[]; sources: string }>;
  market: { symbol: string; unit: string };
  contextProvider?: "gold" | "silver" | "copper" | "oil" | "usd";
  years: readonly number[];
  chartStartYear: number;
  indicators: readonly CommodityIndicatorConfig[];
  weights: Readonly<Record<string, number>>;
  scoreRules: {
    baseline: number;
    sensitivity: number;
    bullish: number;
    bearish: number;
    factors: Readonly<Record<string, { direction: -1 | 1; scale: number; trendThreshold: number }>>;
  };
};

export type ScoredIndicator = {
  id: string;
  current: number | null;
  previous: number | null;
  change: number | null;
  score: number | null;
  weight: number;
  weightMultiplier: number;
  effectiveWeight: number;
  weightedScore: number;
  contribution: number;
  status: ScoreStatus | "unavailable";
  exclusionReason: "sample" | "unapproved" | "unavailable" | null;
};

function annualWeightMultiplier(point: Observation | undefined, checkedAt: number) {
  if (point?.reportingPeriod?.frequency !== "annual" || !Number.isFinite(checkedAt)) return 1;
  const now = new Date(checkedAt * 1000);
  const year = Number(point.reportingPeriod.start.slice(0, 4));
  const months = (now.getUTCFullYear() - year) * 12 + now.getUTCMonth() - 11;
  if (months <= 4) return 1;
  if (months <= 8) return 0.75;
  if (months <= 12) return 0.5;
  return 0.25;
}

export function scoreCommodity(config: CommodityConfiguration) {
  const { baseline, sensitivity, bullish, bearish, factors } = config.scoreRules;
  const ids = config.indicators.map((indicator) => indicator.id);
  const validRules = [baseline, sensitivity, bullish, bearish].every(Number.isFinite)
    && baseline >= 0 && baseline <= 100 && sensitivity > 0
    && bearish >= 0 && bearish < baseline && bullish > baseline && bullish <= 100;
  const validWeights = ids.length > 0 && new Set(ids).size === ids.length
    && Object.keys(config.weights).length === ids.length && Object.keys(factors).length === ids.length
    && ids.every((id) => Number.isFinite(config.weights[id]) && config.weights[id] >= 0)
    && Math.abs(ids.reduce((total, id) => total + config.weights[id], 0) - 100) < 1e-8;
  const sampleInputs = config.indicators.some((indicator) => indicator.observations === undefined);
  const validYears = (!sampleInputs && config.years.length === 0) || config.years.length >= 2 && config.years.every((year, index) =>
    Number.isInteger(year) && (index === 0 || year > config.years[index - 1]))
    && Number.isInteger(config.chartStartYear) && config.years.some((year) => year >= config.chartStartYear);
  if (!validRules || !validWeights || !validYears) throw new Error(`Invalid commodity configuration: ${config.commodity}`);
  const policy = config.scoringPolicy ?? { mode: "sourced-only", minimumCoverage: 80, requiredIndicators: ids, approvedIndicators: [] };
  if (!Number.isFinite(policy.minimumCoverage) || policy.minimumCoverage < 0 || policy.minimumCoverage > 100
    || !["sourced-only", "research"].includes(policy.mode)
    || [...policy.requiredIndicators, ...policy.approvedIndicators].some((id) => !ids.includes(id))) {
    throw new Error(`Invalid scoring policy: ${config.commodity}`);
  }

  const rawIndicators = config.indicators.map((indicator): ScoredIndicator => {
    const rule = factors[indicator.id];
    if (!rule || !Number.isFinite(rule.scale) || rule.scale <= 0
      || !Number.isFinite(rule.trendThreshold) || rule.trendThreshold < 0
      || (rule.direction !== -1 && rule.direction !== 1)
      || indicator.scoreTransform === "bounded-position" && (!Number.isFinite(indicator.scoreTransformCap) || indicator.scoreTransformCap! <= 0)
      || (indicator.observations === undefined && (indicator.scoreMode === "level"
        ? !Number.isFinite(indicator.currentValue ?? indicator.values?.at(-1))
        : !indicator.values || indicator.values.length !== config.years.length || !indicator.values.every(Number.isFinite)))) {
      throw new Error(`Invalid indicator configuration: ${config.commodity}/${indicator.id}`);
    }
    const observations = indicator.observations?.filter((point) => availableObservation(point, indicator.dataHealth?.checkedAt ?? Date.now() / 1000))
      .toSorted((first, second) => first.time - second.time);
    const latest = observations?.at(-1);
    const reference = latest ? comparisonObservation(latest, observations!, "yoy") : null;
    const current = observations === undefined ? indicator.scoreMode === "level"
      ? indicator.currentValue ?? indicator.values?.at(-1) ?? null : indicator.values?.at(-1) ?? null : latest?.value ?? null;
    const previous = indicator.scoreMode === "level" ? null : observations === undefined ? indicator.values?.at(-2) ?? null : reference?.value ?? null;
    const change = indicator.scoreMode === "level" ? null : current === null || previous === null ? null : indicator.changeKind !== "percentage" ? current - previous
      : previous === 0 ? (observations === undefined ? 0 : null) : (current - previous) / Math.abs(previous) * 100;
    const transformedInput = indicator.scoreTransform === "bounded-position" && current !== null
      ? Math.max(-indicator.scoreTransformCap!, Math.min(indicator.scoreTransformCap!, current))
      : null;
    const scoreInput = transformedInput ?? (indicator.scoreMode === "level" ? current : change);
    const exclusionReason = policy.mode === "sourced-only" && indicator.dataHealth?.kind !== "sourced" ? "sample"
      : policy.mode === "sourced-only" && !policy.approvedIndicators.includes(indicator.id) ? "unapproved"
      : scoreInput === null || (indicator.dataHealth?.kind === "sourced" && indicator.dataHealth.status !== "fresh") ? "unavailable" : null;
    const score = exclusionReason !== null ? null : Math.max(0, Math.min(100, baseline + scoreInput! * rule.direction / rule.scale * sensitivity));
    const weight = config.weights[indicator.id];
    const weightMultiplier = annualWeightMultiplier(latest, indicator.dataHealth?.checkedAt ?? Date.now() / 1000);
    const effectiveWeight = weight * weightMultiplier;
    return {
      id: indicator.id, current, previous, change, score, weight, weightMultiplier, effectiveWeight,
      weightedScore: score === null ? 0 : score * effectiveWeight / 100,
      contribution: score === null ? 0 : (score - baseline) * effectiveWeight / 100,
      status: score === null ? "unavailable" : classifyScoreStatus(score, { bullish, bearish }),
      exclusionReason,
    };
  });
  const coverage = rawIndicators.reduce((total, indicator) => total + (indicator.score === null ? 0 : indicator.weight), 0);
  const effectiveCoverage = rawIndicators.reduce((total, indicator) => total + (indicator.score === null ? 0 : indicator.effectiveWeight), 0);
  const missingRequired = policy.requiredIndicators.filter((id) => !rawIndicators.some((indicator) => indicator.id === id && indicator.score !== null && indicator.weight > 0));
  const publishable = coverage > 0 && coverage + 1e-8 >= policy.minimumCoverage && missingRequired.length === 0;
  const indicators = rawIndicators.map((indicator) => ({ ...indicator,
    weightedScore: publishable && effectiveCoverage > 0 ? indicator.weightedScore * 100 / effectiveCoverage : 0,
    contribution: publishable && effectiveCoverage > 0 ? indicator.contribution * 100 / effectiveCoverage : 0,
  }));
  const score = publishable ? Math.round(indicators.reduce((total, indicator) => total + indicator.weightedScore, 0)) : null;
  const drivers = (positive: boolean) => indicators
    .filter((indicator) => positive ? indicator.contribution > 1e-10 : indicator.contribution < -1e-10)
    .sort((first, second) => (positive ? second.contribution - first.contribution : first.contribution - second.contribution)
      || first.id.localeCompare(second.id))
    .slice(0, 3);
  return { score, coverage, effectiveCoverage, policy, missingRequired, publishable, status: score === null ? "unavailable" as const : classifyScoreStatus(score, { bullish, bearish }), indicators, positiveDrivers: drivers(true), negativeDrivers: drivers(false) };
}