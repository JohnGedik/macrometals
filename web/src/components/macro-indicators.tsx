import type { CommodityHeaderData, MacroScoreSummary, IndicatorCardData } from "@/lib/indicators";
import type { getCachedCommodityModel } from "@/lib/commodity-model-cache";
import { messages, type Locale } from "@/lib/i18n";
import { IndicatorCard } from "@/components/indicator-card";
import { MacroDrivers } from "@/components/macro-drivers";
import type { CommodityConfiguration } from "@/lib/commodity-score";
import { buildCommodityExecutiveSummary } from "@/lib/macro-summary";
import { commodityChangesInput } from "@/lib/commodity-changes";
import { WhatsChangedCard } from "@/components/whats-changed-card";
import { MacroSummaryCard, MacroSummaryLayout } from "@/components/macro-summary-card";
import { DriverInsightsTabs } from "@/components/driver-insights-tabs";
import { Info } from "lucide-react";
import Link from "next/link";
import type { DashboardModel } from "@/lib/metal-model-default";
import { metalModelCopy } from "@/lib/metal-model-copy";
import { Suspense } from "react";
import { PersonalModelScore } from "@/components/personal-model-score";
import { ModelPerformance } from "@/components/model-performance";
import type { ModelPerformanceDashboard } from "@/lib/model-performance-dashboard";

type MacroProps = {
  cards: IndicatorCardData[];
  config: CommodityConfiguration;
  locale: Locale;
  macroScore: MacroScoreSummary;
};

async function PersonalModel({ model, cards, config, locale, performance }: Omit<MacroProps, "macroScore"> & {
  model: Promise<DashboardModel>; performance: ModelPerformanceDashboard["personal"];
}) {
  const dashboardModel = await model;
  const copy = metalModelCopy[locale];
  const editLink = <Link href={`/models/${config.commodity}`} prefetch={false}>{copy.edit}</Link>;
  if (dashboardModel.status !== "ready") {
    return <>
      <h3 id={`${config.commodity}-personal-model-title`}>{copy.personalModel}</h3>
      <p>{dashboardModel.status === "signed-out" ? copy.dashboardSignIn
        : dashboardModel.status === "no-default" ? copy.dashboardNoDefault : copy.unavailableStorage}</p>
      <ModelPerformance metrics={[]} locale={locale} id={`${config.commodity}-personal-unavailable`} action={editLink} />
    </>;
  }
  const factors = config.indicators.map(({ id }) => ({
    id,
    score: cards.find((card) => card.id === id)?.factorScore ?? null,
    weightMultiplier: cards.find((card) => card.id === id)?.weightMultiplier ?? 1,
  }));
  return <PersonalModelScore commodity={config.commodity} locale={locale} rules={config.scoreRules}
    factors={factors} models={dashboardModel.models} defaultId={dashboardModel.defaultId} performance={performance}
    performanceAction={editLink} />;
}

export function MacroScorePanel({ cards, config, locale, macroScore, dashboardModel, performance }: MacroProps & {
  dashboardModel: Promise<DashboardModel> | null; performance: ModelPerformanceDashboard;
}) {
  const t = messages[locale].macro;
  const modelCopy = metalModelCopy[locale];
  const scoreTitle = config.scoreTitle[locale];
  return <>
        {macroScore.score === null && <p className="datafeed-approval-notice" role="status">{t.dataFeedApprovalNotice}</p>}
        <section className={`gold-macro-score impact-${macroScore.status}`} aria-labelledby="macro-score-title">
          <p className="eyebrow macro-score-configured-note">{macroScore.note}</p>
          <div className={dashboardModel ? "macro-model-comparison" : undefined}>
            <div className="macro-model-system">
              <div className="gold-macro-score-heading">
                <div>{dashboardModel && <p className="eyebrow">{modelCopy.systemModel}</p>}<h3 id="macro-score-title">{scoreTitle}</h3></div>
                <div className="gold-macro-score-total"><strong className={macroScore.score === null ? "macro-score-withheld" : undefined}>{macroScore.score === null ? t.scoreWithheld : macroScore.score}</strong>{macroScore.score !== null && <><span>/100</span><span className={`impact-label impact-label-${macroScore.status}`}>{macroScore.statusLabel}</span><span className="indicator-classification">{macroScore.classification}</span></>}</div>
              </div>
              {macroScore.score !== null && <div className="stress-track gold-macro-score-track" role="progressbar" aria-label={scoreTitle} aria-valuemin={0} aria-valuemax={100} aria-valuenow={macroScore.score}><span style={{ width: `${macroScore.score}%` }} /></div>}
              <p className="gold-macro-weights">{macroScore.weights}</p>
              <div className="macro-score-coverage">
                <span>{t.scoreCoverageLabel}: {macroScore.coverage.toFixed(0)}% · {t.approvedSourcedWeightLabel}: {macroScore.dataMix.sourcedWeight.toFixed(0)}% · {t.excludedWeightLabel}: {macroScore.dataMix.excludedWeight.toFixed(0)}%</span>
                <button type="button" className="macro-coverage-info" aria-label={t.coverageDetails} aria-describedby={`${config.commodity}-coverage-tooltip`}><Info size={14} aria-hidden="true" /></button>
                <span className="macro-coverage-tooltip" role="tooltip" id={`${config.commodity}-coverage-tooltip`}>{t.coverageExplanation}</span>
              </div>
              {macroScore.release.mode === "sourced-only" && <div className="macro-score-policy">
                <p>{t.scoreApprovalCount.replace("{count}", String(macroScore.release.approvedCount)).replace("{total}", String(config.indicators.length))} · {t.referenceSamplesExcluded.replace("{weight}", macroScore.release.referenceSampleWeight.toFixed(0))}</p>
                {macroScore.score === null && <>
                  <p>{t.scoreWithheldReason.replace("{minimum}", String(macroScore.release.minimumCoverage))}</p>
                  {macroScore.release.missingRequired.length > 0 && <p>{t.missingCriticalFactors}: {macroScore.release.missingRequired.join(" · ")}</p>}
                </>}
              </div>}
              <p className="gold-macro-disclosure">{t.scoreNotForecast}</p>
              <ModelPerformance metrics={performance.system} locale={locale} id={`${config.commodity}-system`} />
            </div>
            {dashboardModel && <section className="macro-model-personal" aria-labelledby={`${config.commodity}-personal-model-title`}>
              <Suspense fallback={<>
                <h3 id={`${config.commodity}-personal-model-title`}>{modelCopy.personalModel}</h3>
                <p role="status">{t.loadingPersonalModel}</p>
              </>}>
                <PersonalModel model={dashboardModel} cards={cards} config={config} locale={locale} performance={performance.personal} />
              </Suspense>
            </section>}
          </div>
          <p className="gold-macro-disclosure">{macroScore.disclosure}</p>
          <p className="gold-macro-disclosure">
            {locale === "tr"
              ? `Etkin yaş ayarlı ağırlık: %${macroScore.effectiveCoverage.toFixed(1)} / %${macroScore.coverage.toFixed(1)} kullanılabilir ağırlık.`
              : `Age-adjusted effective weight: ${macroScore.effectiveCoverage.toFixed(1)}% / ${macroScore.coverage.toFixed(1)}% usable weight.`}
          </p>
        </section>
  </>;
}

export function IndicatorGroup({ title, cards, locale, comparisonCards = cards }: {
  title: string; cards: IndicatorCardData[]; locale: Locale; comparisonCards?: IndicatorCardData[];
}) {
  if (!cards.length) return null;
  return <section className="gold-indicator-group"><h3>{title}</h3><div className="indicator-grid">{cards.map((card) =>
    <IndicatorCard key={card.id} card={card} locale={locale} comparisonCards={comparisonCards} />)}</div></section>;
}

export async function CommodityExecutiveSummary({ model, header, locale }: {
    model: Promise<Awaited<ReturnType<typeof getCachedCommodityModel>>>;
    header: Promise<CommodityHeaderData>;
    locale: Locale;
}) {
    const [result, market] = await Promise.all([model, header]);
    const { config, summary: macroScore } = result;
    const t = messages[locale].macro;
    const executive = buildCommodityExecutiveSummary(result, market, locale);
    if (executive.kind === "withheld") {
      return <MacroSummaryLayout commodity={config.commodity} locale={locale}>
        <section className="macro-summary-card macro-summary-withheld" aria-labelledby={`${config.commodity}-macro-summary-title`}>
          <h3 id={`${config.commodity}-macro-summary-title`}>{executive.title}</h3>
          <p className="macro-summary-text">{executive.message}</p>
        </section>
      </MacroSummaryLayout>;
    }
    return <MacroSummaryCard
      title={executive.title}
      lead={executive.lead}
      summaryLocale={locale}
      details={executive.details}
      input={executive.input}
      result={executive.result}
      locale={locale}
      isSample={macroScore.dataMix.sampleWeight > 0}
      dataNote={macroScore.release.mode === "sourced-only" ? t.sourcedOnlySummaryNote : config.scoreSources ? t.mixedSummaryNote : undefined}
    />;
}

export function MacroIndicators({ cards, config, locale, macroScore, contextCards, contextSource, commodityPrice }: MacroProps & {
  contextCards: IndicatorCardData[]; contextSource: string; commodityPrice: IndicatorCardData;
}) {
  const t = messages[locale].macro;
  const methodology = config.methodology[locale];
  const weeklyHoldingsId = config.commodity === "gold"
    ? "gold-etf-weekly-estimate"
    : config.commodity === "silver"
      ? "silver-etp-weekly-estimate"
      : null;
  const officialHoldings = cards.find((card) => card.id === "etf-holdings");
  const weeklyHoldings = contextCards.find((card) => card.id === weeklyHoldingsId);
  const positionedCards = officialHoldings && weeklyHoldings
    ? cards.map((card) => card.id === officialHoldings.id
      ? {
          ...officialHoldings,
          id: officialHoldings.id,
          name: weeklyHoldings.name,
          value: weeklyHoldings.value,
          trend: weeklyHoldings.trend,
          trendLabel: weeklyHoldings.trendLabel,
          impact: weeklyHoldings.impact,
          impactLabel: weeklyHoldings.impactLabel,
          previousValue: weeklyHoldings.previousValue,
          yoyChange: weeklyHoldings.yoyChange,
          chart: weeklyHoldings.chart,
          subject: weeklyHoldings.subject,
          explanation: weeklyHoldings.explanation,
          group: config.commodity === "silver" ? "tier1" as const : officialHoldings.group,
        }
      : card)
    : cards;
  const positionedContextCards = officialHoldings && weeklyHoldings
    ? contextCards.map((card) => card.id === weeklyHoldings.id ? { ...officialHoldings, group: "context" as const } : card)
    : contextCards;
  const comparisonCards = [...cards, ...contextCards, commodityPrice];
  return <>
      {macroScore && <DriverInsightsTabs commodity={config.commodity} locale={locale}
        scoreDrivers={<MacroDrivers summary={macroScore} cards={cards} config={config} locale={locale} />}
        recentChanges={<WhatsChangedCard {...commodityChangesInput(config)} locale={locale} />} />}
      <IndicatorGroup title={t.goldTierOne} cards={positionedCards.filter((card) => card.group === "tier1")}
        locale={locale} comparisonCards={comparisonCards} />
      <IndicatorGroup title={t.goldTierTwo} cards={positionedCards.filter((card) => card.group === "tier2")}
        locale={locale} comparisonCards={comparisonCards} />
      <IndicatorGroup title={t.goldCrossMarketContext} cards={positionedContextCards} locale={locale} comparisonCards={comparisonCards} />
      <p className="indicator-source">{contextSource}</p>
      <p className="macro-refresh">{config.refresh[locale]}</p>
      <details className="macro-methodology">
        <summary>{t.methodologyTitle}</summary>
        <div className="macro-methodology-content">
          <section>
            <h3>{methodology.title}</h3>
            <p>{methodology.description}</p>
          </section>
          <section>
            <h3>{t.formulasTitle}</h3>
            <p>{t.macroScoreFormula.replace("{baseline}", String(config.scoreRules.baseline)).replace("{sensitivity}", String(config.scoreRules.sensitivity))}</p>
            {methodology.formulas.map((formula) => <p key={formula}>{formula}</p>)}
          </section>
          <section>
            <h3>{t.sourcesTitle}</h3>
            <p>{methodology.sources}</p>
          </section>
          <section>
            <h3>{t.disclaimerTitle}</h3>
            <p>{t.disclaimer}</p>
          </section>
        </div>
      </details>
  </>;
}