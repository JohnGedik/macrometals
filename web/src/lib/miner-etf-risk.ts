export type MarketRiskSeries = {
  current: number;
  currentTime?: number;
  points: readonly { time: number; value: number }[];
} | null;

export function calculateMinerEtfRisk(etf: MarketRiskSeries, metal: MarketRiskSeries) {
  if (!etf || !metal) return {
    beta: null, correlation: null, annualizedVolatility: null, maxDrawdown: null,
    priceRatio: null, averagePriceRatio: null, priceRatioDiscount: null,
  };
  const latestTime = Math.min(
    etf.points.at(-1)?.time ?? etf.currentTime ?? 0,
    metal.points.at(-1)?.time ?? metal.currentTime ?? 0,
  );
  const latestDay = new Date(latestTime * 1000).toISOString().slice(0, 10);
  const earliestTime = latestTime - 365 * 86400;
  const metalByDay = new Map(metal.points
    .filter((point) => point.time >= earliestTime
      && new Date(point.time * 1000).toISOString().slice(0, 10) <= latestDay
      && point.value > 0)
    .map((point) => [new Date(point.time * 1000).toISOString().slice(0, 10), point.value]));
  const metalHistoryByDay = new Map(metal.points
    .filter((point) => new Date(point.time * 1000).toISOString().slice(0, 10) <= latestDay && point.value > 0)
    .map((point) => [new Date(point.time * 1000).toISOString().slice(0, 10), point.value]));
  const aligned = etf.points
    .filter((point) => point.time >= earliestTime
      && new Date(point.time * 1000).toISOString().slice(0, 10) <= latestDay
      && point.value > 0)
    .map((point) => ({
      time: point.time,
      etf: point.value,
      metal: metalByDay.get(new Date(point.time * 1000).toISOString().slice(0, 10)),
    }))
    .filter((point): point is { time: number; etf: number; metal: number } => point.metal !== undefined);
  if (aligned.length < 21) return {
    beta: null, correlation: null, annualizedVolatility: null, maxDrawdown: null,
    priceRatio: null, averagePriceRatio: null, priceRatioDiscount: null,
  };
  const ratios = etf.points
    .filter((point) => new Date(point.time * 1000).toISOString().slice(0, 10) <= latestDay && point.value > 0)
    .map((point) => {
      const metalValue = metalHistoryByDay.get(new Date(point.time * 1000).toISOString().slice(0, 10));
      return metalValue === undefined ? null : point.value / metalValue;
    })
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const priceRatio = ratios.at(-1) ?? null;
  const averagePriceRatio = ratios.reduce((sum, value) => sum + value, 0) / ratios.length;
  const priceRatioDiscount = priceRatio !== null && averagePriceRatio !== 0
    ? (priceRatio / averagePriceRatio - 1) * 100
    : null;
  const etfReturns = aligned.slice(1).map((point, index) => point.etf / aligned[index].etf - 1);
  const metalReturns = aligned.slice(1).map((point, index) => point.metal / aligned[index].metal - 1);
  const meanEtf = etfReturns.reduce((sum, value) => sum + value, 0) / etfReturns.length;
  const meanMetal = metalReturns.reduce((sum, value) => sum + value, 0) / metalReturns.length;
  const covariance = etfReturns.reduce((sum, value, index) =>
    sum + (value - meanEtf) * (metalReturns[index] - meanMetal), 0) / (etfReturns.length - 1);
  const etfVariance = etfReturns.reduce((sum, value) =>
    sum + (value - meanEtf) ** 2, 0) / (etfReturns.length - 1);
  const metalVariance = metalReturns.reduce((sum, value) =>
    sum + (value - meanMetal) ** 2, 0) / (metalReturns.length - 1);
  const beta = metalVariance > 0 ? covariance / metalVariance : null;
  const correlation = etfVariance > 0 && metalVariance > 0
    ? covariance / Math.sqrt(etfVariance * metalVariance)
    : null;
  const annualizedVolatility = etfVariance >= 0 ? Math.sqrt(etfVariance * 252) * 100 : null;
  let peak = aligned[0].etf;
  let maxDrawdown = 0;
  for (const point of aligned) {
    peak = Math.max(peak, point.etf);
    maxDrawdown = Math.min(maxDrawdown, point.etf / peak - 1);
  }
  return {
    beta, correlation, annualizedVolatility, maxDrawdown: maxDrawdown * 100,
    priceRatio, averagePriceRatio, priceRatioDiscount,
  };
}
