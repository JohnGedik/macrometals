import { Info } from "lucide-react";
import { messages, type Locale } from "@/lib/i18n";
import { generateMacroSummary, type MacroSummaryInput, type MacroSummaryResult } from "@/lib/macro-summary";

export function MacroSummaryLayout(props: {
  commodity: MacroSummaryInput["commodity"];
  locale: Locale;
  children: React.ReactNode;
}) {
  return <div className="macro-analysis-grid">
    {props.children}
  </div>;
}

export function MacroSummaryCard({ input, locale, isSample = false, dataNote, result, title, lead, details, summaryLocale = locale }: {
  input: MacroSummaryInput;
  locale: Locale;
  isSample?: boolean;
  dataNote?: string;
  result?: MacroSummaryResult;
  title?: string;
  lead?: string;
  details?: string[];
  summaryLocale?: Locale;
}) {
  const t = messages[locale].macro;
  const data = result ?? generateMacroSummary(input, summaryLocale);
  const outlookLabels = {
    "strongly-bullish": t.stronglyBullishOutlook,
    bullish: t.bullishOutlook,
    neutral: t.neutralOutlook,
    bearish: t.bearishOutlook,
    "strongly-bearish": t.stronglyBearishOutlook,
  };
  const confidenceLabels = { high: t.confidenceHigh, medium: t.confidenceMedium, low: t.confidenceLow };
  const tooltipId = `${input.commodity}-confidence-tooltip`;

  return <MacroSummaryLayout commodity={input.commodity} locale={locale}>
    <section className={`macro-summary-card outlook-${data.outlook}`} aria-labelledby={`${input.commodity}-macro-summary-title`}>
      <div className="macro-summary-heading">
        <h3 id={`${input.commodity}-macro-summary-title`} title={t.macroSummaryAutomationNote}>
          {title ?? t.macroSummary}
          <span className="macro-summary-outlook">{outlookLabels[data.outlook]}</span>
        </h3>
        <div className="macro-summary-confidence">
          <button type="button" className={`macro-confidence-badge confidence-${data.confidence}`} aria-describedby={tooltipId}>
            <span className="macro-confidence-dot" aria-hidden="true" />
            <span>{t.confidenceLabel}: {confidenceLabels[data.confidence]}</span>
            <Info size={13} aria-hidden="true" />
          </button>
          <span className="macro-confidence-tooltip" id={tooltipId} role="tooltip">{t.confidenceTooltip}</span>
        </div>
      </div>
      <ul className="macro-summary-points">
        {lead && <li className="macro-summary-lead">{lead}</li>}
        {details?.map((detail) => <li key={detail}>{detail}</li>)}
        <li className="macro-summary-text">{data.summary}</li>
      </ul>
      {(dataNote || isSample) && <p className="macro-summary-footer">{dataNote ?? t.summarySampleNote}</p>}
    </section>
  </MacroSummaryLayout>;
}