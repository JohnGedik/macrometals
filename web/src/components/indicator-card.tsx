"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Maximize2, Minimize2, Minus } from "lucide-react";
import type { IndicatorCardData } from "@/lib/indicators";
import { messages, type Locale } from "@/lib/i18n";
import { IndicatorCountryChart } from "@/components/indicator-country-chart";
import { PriceRelationship } from "@/components/price-relationship";
import { IndicatorDataHealth } from "@/components/indicator-data-health";
import { indicatorExplainerSlugs } from "@/lib/indicator-explainers";
import Link from "next/link";

const trendIcons = {
  up: ArrowUp,
  down: ArrowDown,
  flat: Minus,
  unavailable: Minus,
};

export function IndicatorStatus({
  impact,
  impactLabel,
  trend,
  trendLabel,
  subject,
  severity,
}: Pick<IndicatorCardData, "impact" | "impactLabel" | "trend" | "trendLabel" | "subject" | "severity">) {
  const TrendIcon = trendIcons[trend];
  return (
    <div className="gold-indicator-status">
      <span className={`indicator-trend trend-${trend}`} aria-label={trendLabel} title={trendLabel}>
        <TrendIcon size={15} aria-hidden="true" />
        <span>{trendLabel}</span>
      </span>
      <span className={`impact-label impact-label-${impact}`}>{impactLabel} {subject}</span>
      {severity && <span className="indicator-classification">{severity}</span>}
    </div>
  );
}

export function IndicatorInterpretation({ text }: { text: string }) {
  return <p className="indicator-explanation">{text}</p>;
}

export function IndicatorCard({ card, locale, comparisonCards }: {
  card: IndicatorCardData; locale: Locale; comparisonCards: IndicatorCardData[];
}) {
  const t = messages[locale].macro;
  const [maximized, setMaximized] = useState(false);
  const explainerSlug = indicatorExplainerSlugs[card.id];
  const relationship = (card.impact === "bullish"
    ? t.expandedRelationshipBullish
    : card.impact === "bearish"
      ? t.expandedRelationshipBearish
      : card.impact === "neutral"
        ? t.expandedRelationshipNeutral
        : t.expandedRelationshipUnavailable)
    .replace("{indicator}", card.name)
    .replace("{commodity}", card.commodityName ?? card.subject.replace(/^on /, ""));
  const importance = t.expandedImportance
    .replace("{commodity}", card.commodityName ?? card.subject.replace(/^on /, ""));
  return (
    <article id={card.factorScore !== undefined ? `score-input-${card.id}` : undefined} className={`indicator-card trend-indicator-card impact-${card.impact}${maximized ? " indicator-card-maximized" : ""}`}>
      <div className="indicator-card-top">
        <h3>{card.name}</h3>
        {card.chart && <button type="button" className="indicator-card-maximize"
          onClick={() => setMaximized((value) => !value)}
          aria-label={maximized ? t.restoreChart : t.maximizeChart}
          title={maximized ? t.restoreChart : t.maximizeChart}>
          {maximized ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
        </button>}
      </div>
      <div className="indicator-current-row">
        <div>
          <span className="indicator-current-label">{card.scoreExclusion === "sample" ? t.sampleValueLabel : t.current}</span>
          <div className="indicator-value">{card.value}</div>
        </div>
        {maximized && <IndicatorStatus impact={card.impact} impactLabel={card.impactLabel} trend={card.trend} trendLabel={card.trendLabel} subject={card.subject} severity={card.severity} />}
      </div>
      {(card.previousValue || card.yoyChange || card.ninetyDayChange) && (
        <div className="indicator-period-values">
          {card.previousValue && <div><span>{t.previousValue}</span><strong>{card.previousValue}</strong></div>}
          {card.yoyChange && <div><span>{t.yearOverYear}</span><strong>{card.yoyChange}</strong></div>}
          {card.ninetyDayChange && <div className="indicator-ninety-day-change"><span>{t.ninetyDayChange}</span><strong>{card.ninetyDayChange}</strong></div>}
        </div>
      )}
      {card.comparison && <div className="indicator-comparison"><span>{card.comparison.label}</span><strong>{card.comparison.value}</strong></div>}
      {!maximized && <IndicatorStatus impact={card.impact} impactLabel={card.impactLabel} trend={card.trend} trendLabel={card.trendLabel} subject={card.subject} severity={card.severity} />}
      {card.chart && <IndicatorCountryChart chart={card.chart} name={card.name} locale={locale}
        countryLabel={t.country} allCountriesLabel={t.allCountries} lastYearLabel={t.lastYear}
        comparisonCards={comparisonCards} cardId={card.id} maximized={maximized} />}
      {card.score !== undefined && (
        <div className="stress-meter">
          <div className="stress-meter-labels"><span>0</span><strong>{card.severity}</strong><span>100</span></div>
          <div className="stress-track" role="progressbar" aria-label={card.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={card.score}><span style={{ width: `${card.score}%` }} /></div>
        </div>
      )}
      <IndicatorInterpretation text={card.explanation} />
      {card.modelWeight !== undefined && card.weightMultiplier !== undefined && (
        <p className="indicator-source">
          {locale === "tr"
            ? `Model ağırlığı: %${card.modelWeight}. Yaş ayarı: ×${card.weightMultiplier.toFixed(2)}. Etkin ağırlık: %${(card.effectiveWeight ?? card.modelWeight).toFixed(1)}.`
            : locale === "es"
              ? `Peso del modelo: ${card.modelWeight}%. Multiplicador por antigüedad: ×${card.weightMultiplier.toFixed(2)}. Peso efectivo: ${(card.effectiveWeight ?? card.modelWeight).toFixed(1)}%.`
            : `Model weight: ${card.modelWeight}%. Age multiplier: ×${card.weightMultiplier.toFixed(2)}. Effective weight: ${(card.effectiveWeight ?? card.modelWeight).toFixed(1)}%.`}
          {card.modelWeight === 0 && (locale === "tr"
            ? " Sistem puanında bağlam amaçlı gösterilir."
            : locale === "es"
              ? " Se muestra como contexto y el modelo del sistema no lo puntúa."
            : " Shown for context and not scored by the system model.")}
        </p>
      )}
      {explainerSlug && <Link className="indicator-explainer-link" href={`/articles/${explainerSlug}`} prefetch={false}>
        {t.indicatorExplainerLink}<span aria-hidden="true">→</span>
      </Link>}
      {maximized && <section className="indicator-expanded-explanation" aria-label={t.expandedExplanationTitle}>
        <h4>{t.expandedExplanationTitle}</h4>
        <p>{importance}</p>
        <p>{card.explanation}</p>
        <p>{relationship}</p>
      </section>}
      {card.dataHealth && <IndicatorDataHealth health={card.dataHealth} locale={locale} exclusionReason={card.scoreExclusion} />}
      <PriceRelationship commodityName={card.commodityName} indicatorName={card.name} indicatorId={card.id} correlation={card.priceCorrelation}
        evidence={card.priceRelationshipEvidence} benchmark={card.priceRelationshipBenchmark} locale={locale} />
      {card.provenance && <p className="indicator-source">{card.provenance}</p>}
    </article>
  );
}