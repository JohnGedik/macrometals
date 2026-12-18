import type { ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import { messages } from "@/lib/i18n";
import type { ModelPerformanceHorizon } from "@/lib/model-performance-dashboard";

export function ModelPerformance({
  metrics,
  locale,
  id,
  action,
}: {
  metrics: ModelPerformanceHorizon[];
  locale: Locale;
  id: string;
  action?: ReactNode;
}) {
  const t = messages[locale].macro;
  const horizons = [7, 30, 90, 180] as const;
  const completeMetrics = horizons.map((horizon_days) => metrics.find((metric) =>
    metric.horizon_days === horizon_days) ?? {
    horizon_days,
    total_predictions: 0,
    correct_predictions: 0,
    accuracy_percentage: null,
    average_forward_return: null,
    average_return_after_bullish_signals: null,
    average_return_after_bearish_signals: null,
    neutral_accuracy_percentage: null,
    first_prediction_date: null,
    last_prediction_date: null,
    status: "unavailable" as const,
  });
  const number = new Intl.NumberFormat(locale === "tr" ? "tr-TR" : "en-US", {
    maximumFractionDigits: 1,
  });
  const percent = (value: number | null) => value === null ? "--" : `${value > 0 ? "+" : ""}${number.format(value)}%`;
  const accuracy = (value: number | null) => value === null ? "--" : `${number.format(value)}%`;

  return <section className="model-performance" aria-labelledby={`${id}-performance-title`}>
    <div className="model-performance-heading">
      <div className="model-performance-title-row">
        <h4 id={`${id}-performance-title`}>{t.performanceTitle}</h4>
        {action}
      </div>
      <p className="model-performance-note">{t.performanceBenchmarkExplanation}</p>
    </div>
    <div className="model-performance-grid">
      {completeMetrics.map((metric) => <article className="model-performance-horizon" key={metric.horizon_days}>
        <h5>{metric.horizon_days}D</h5>
        <div className="model-performance-accuracy">
          <span>{t.performanceAccuracy}</span>
          <strong>{accuracy(metric.accuracy_percentage)}</strong>
        </div>
        {metrics.length > 0 && metric.status !== "available" &&
          <p className="model-performance-note" role="status">{t.performanceStatus[metric.status]}</p>}
        {metric.total_predictions > 0 && metric.total_predictions < 30 &&
          <p className="model-performance-note">{t.performanceSmallSample}</p>}
        <dl>
          <div><dt>{t.performanceEvaluated}</dt><dd>{metric.total_predictions || "--"}</dd></div>
          <div><dt>{t.performanceCorrect}</dt><dd>{metric.total_predictions ? metric.correct_predictions : "--"}</dd></div>
          <div><dt>{t.performanceNeutralBenchmark}</dt><dd>{accuracy(metric.neutral_accuracy_percentage)}</dd></div>
          {metric.first_prediction_date && metric.last_prediction_date &&
            <div><dt>{t.performancePredictionDates}</dt><dd>{metric.first_prediction_date} – {metric.last_prediction_date}</dd></div>}
          <div><dt>{t.performanceAverageReturn}</dt><dd>{percent(metric.average_forward_return)}</dd></div>
          <div><dt>{t.performanceBullishReturn}</dt><dd>{percent(metric.average_return_after_bullish_signals)}</dd></div>
          <div><dt>{t.performanceBearishReturn}</dt><dd>{percent(metric.average_return_after_bearish_signals)}</dd></div>
        </dl>
      </article>)}
    </div>
  </section>;
}
