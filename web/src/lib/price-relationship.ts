type RelationshipStrength = "strong-positive" | "moderate-positive" | "weak" | "moderate-negative" | "strong-negative" | "unavailable";
type RelationshipImpact = "very-high" | "high" | "medium" | "low" | "minimal" | "unavailable";

type PriceRelationshipPoint = { time: number; value: number };

export type PriceRelationshipEvidence = {
  correlation: number;
  observations: number;
  start: number;
  end: number;
};

function pearsonCorrelation(pairs: readonly { indicator: number; price: number }[]) {
  if (pairs.length < 3) return null;
  const indicatorMean = pairs.reduce((sum, pair) => sum + pair.indicator, 0) / pairs.length;
  const priceMean = pairs.reduce((sum, pair) => sum + pair.price, 0) / pairs.length;
  let covariance = 0;
  let indicatorVariance = 0;
  let priceVariance = 0;
  for (const pair of pairs) {
    const indicatorDelta = pair.indicator - indicatorMean;
    const priceDelta = pair.price - priceMean;
    covariance += indicatorDelta * priceDelta;
    indicatorVariance += indicatorDelta ** 2;
    priceVariance += priceDelta ** 2;
  }
  const denominator = Math.sqrt(indicatorVariance * priceVariance);
  if (!Number.isFinite(denominator) || denominator === 0) return null;
  const correlation = covariance / denominator;
  return Number.isFinite(correlation) ? Math.max(-1, Math.min(1, correlation)) : null;
}

export function calculatePriceRelationship(
  indicatorPoints: readonly PriceRelationshipPoint[],
  pricePoints: readonly PriceRelationshipPoint[],
  mode: "percentage" | "difference",
): PriceRelationshipEvidence | null {
  if (!indicatorPoints.length || !pricePoints.length) return null;
  const sortedIndicators = [...indicatorPoints].filter((point) =>
    Number.isFinite(point.time) && Number.isFinite(point.value)).sort((first, second) => first.time - second.time);
  const sortedPrices = [...pricePoints].filter((point) =>
    Number.isFinite(point.time) && Number.isFinite(point.value) && point.value > 0).sort((first, second) => first.time - second.time);
  if (sortedIndicators.length < 4 || sortedPrices.length < 4) return null;

  const medianStep = sortedIndicators.slice(1).reduce((sum, point, index) =>
    sum + point.time - sortedIndicators[index].time, 0) / (sortedIndicators.length - 1);
  const maxGap = Math.max(10 * 86400, Math.min(370 * 86400, medianStep * 1.5));
  const aligned: { time: number; indicator: number; price: number }[] = [];
  let priceIndex = 0;
  for (const indicator of sortedIndicators) {
    while (priceIndex + 1 < sortedPrices.length && sortedPrices[priceIndex + 1].time <= indicator.time) priceIndex += 1;
    const price = sortedPrices[priceIndex];
    if (!price || price.time > indicator.time || indicator.time - price.time > maxGap) continue;
    const previous = aligned.at(-1);
    if (previous && previous.price === price.value && previous.time === price.time) continue;
    aligned.push({ time: indicator.time, indicator: indicator.value, price: price.value });
  }
  const changes = aligned.slice(1).flatMap((point, index) => {
    const previous = aligned[index];
    if (!Number.isFinite(previous.indicator) || mode === "percentage" && previous.indicator === 0) return [];
    const price = (point.price / previous.price - 1) * 100;
    const indicator = mode === "difference"
      ? point.indicator - previous.indicator
      : (point.indicator - previous.indicator) / Math.abs(previous.indicator) * 100;
    return Number.isFinite(price) && Number.isFinite(indicator) ? [{ indicator, price }] : [];
  });
  const minimumChanges = sortedIndicators.length === 4 ? 3 : 4;
  if (changes.length < minimumChanges) return null;
  const correlation = pearsonCorrelation(changes);
  if (correlation === null) return null;
  return {
    correlation,
    observations: changes.length,
    start: aligned[0].time,
    end: aligned.at(-1)!.time,
  };
}

export function classifyPriceRelationship(value: number | null | undefined): {
  correlation: number | null;
  strength: RelationshipStrength;
  stars: number;
  impact: RelationshipImpact;
} {
  const correlation = typeof value === "number" && Number.isFinite(value) && value >= -1 && value <= 1 ? value : null;
  if (correlation === null) return { correlation, strength: "unavailable" as const, stars: 0, impact: "unavailable" as const };
  const strength = correlation >= 0.7 ? "strong-positive" : correlation >= 0.3 ? "moderate-positive"
    : correlation <= -0.7 ? "strong-negative" : correlation <= -0.3 ? "moderate-negative" : "weak";
  const magnitude = Math.abs(correlation);
  const stars = magnitude >= 0.8 ? 5 : magnitude >= 0.6 ? 4 : magnitude >= 0.4 ? 3 : magnitude >= 0.2 ? 2 : 1;
  const impact = stars === 5 ? "very-high" : stars === 4 ? "high" : stars === 3 ? "medium" : stars === 2 ? "low" : "minimal";
  return { correlation, strength, stars, impact };
}