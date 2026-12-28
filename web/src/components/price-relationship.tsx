import { Info, Star } from "lucide-react";
import { messages, type Locale } from "@/lib/i18n";
import { classifyPriceRelationship } from "@/lib/price-relationship";
import type { PriceRelationshipEvidence } from "@/lib/price-relationship";

export function PriceRelationship({ commodityName, indicatorName, indicatorId, correlation, evidence, benchmark, locale }: {
  commodityName?: string;
  indicatorName: string;
  indicatorId: string;
  correlation?: number;
  evidence?: PriceRelationshipEvidence;
  benchmark?: "usd-index";
  locale: Locale;
}) {
  const t = messages[locale].macro;
  if (benchmark === "usd-index" && indicatorId === "dxy") {
    return <section className="price-relationship relationship-unavailable">
      <h4>{t.usdRelationshipTitle}</h4>
      <p className="price-relationship-note">{t.usdRelationshipSelfNote}</p>
    </section>;
  }
  const data = classifyPriceRelationship(correlation);
  const strengths = {
    "strong-positive": t.relationshipStrongPositive,
    "moderate-positive": t.relationshipModeratePositive,
    weak: t.relationshipWeak,
    "moderate-negative": t.relationshipModerateNegative,
    "strong-negative": t.relationshipStrongNegative,
    unavailable: t.unavailable,
  };
  const impacts = { "very-high": t.relationshipVeryHigh, high: t.relationshipHigh, medium: t.relationshipMedium, low: t.relationshipLow, minimal: t.relationshipMinimal, unavailable: t.unavailable };
  const localeCode = locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US";
  const format = new Intl.NumberFormat(localeCode, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });
  const coefficient = data.correlation === null ? t.unavailable : format.format(data.correlation);
  const evidenceDate = new Intl.DateTimeFormat(localeCode, {
    year: "numeric", month: "short", timeZone: "UTC",
  });
  const tooltipId = `${indicatorId}-price-relationship-tooltip`;
  const unavailableNote = benchmark === "usd-index" ? t.usdRelationshipUnavailableNote : t.relationshipUnavailableNote;
  const tooltip = data.correlation === null ? unavailableNote
    : (benchmark === "usd-index"
      ? t.usdRelationshipTooltip
      : data.correlation >= 0.3 ? t.relationshipPositiveTooltip : data.correlation <= -0.3 ? t.relationshipNegativeTooltip : t.relationshipWeakTooltip)
      .replace("{commodity}", commodityName ?? "").replace("{indicator}", indicatorName);

  return (
    <section className={`price-relationship relationship-${data.strength}`}>
      <h4>{benchmark === "usd-index" ? t.usdRelationshipTitle : commodityName ? t.relationshipTitle.replace("{commodity}", commodityName) : t.priceRelationship}</h4>
      <p className="price-relationship-strength"><span className="price-relationship-dot" aria-hidden="true" />{strengths[data.strength]}</p>
      <div className="price-relationship-correlation">
        <span>{t.relationshipCorrelation}: <strong>{coefficient}</strong></span>
        <div className="price-relationship-info">
          <button type="button" aria-label={`${indicatorName}: ${t.relationshipDetails}`} aria-describedby={tooltipId}><Info size={14} aria-hidden="true" /></button>
          <span className="price-relationship-tooltip" id={tooltipId} role="tooltip">{tooltip} {data.correlation !== null && (benchmark === "usd-index" ? t.usdRelationshipCaveat : t.relationshipCaveat)}</span>
        </div>
      </div>
      <div className="price-relationship-impact">
        <span>{t.relationshipImpact}:</span>
        {data.stars > 0 && <span className="price-relationship-stars" role="img" aria-label={t.relationshipStars.replace("{count}", String(data.stars))}>
          {Array.from({ length: 5 }, (_, index) => <Star key={index} size={12} fill={index < data.stars ? "currentColor" : "none"} className={index < data.stars ? "" : "relationship-star-empty"} aria-hidden="true" />)}
        </span>}
        <strong>{impacts[data.impact]}</strong>
      </div>
      <p className="price-relationship-note">{data.correlation === null
        ? unavailableNote
        : evidence
          ? t.relationshipComputedNote
            .replace("{count}", String(evidence.observations))
            .replace("{start}", evidenceDate.format(evidence.start * 1000))
            .replace("{end}", evidenceDate.format(evidence.end * 1000))
          : t.relationshipSuppliedNote}</p>
    </section>
  );
}