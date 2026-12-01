import type { DataObservation } from "@/lib/observation-data";

type Point = { time: number; value: number };

export type EtfHoldingsEstimate = {
  points: Point[];
  officialAnchor: Point;
  marketAnchor: Point;
  current: Point;
};

export function estimateEtfHoldings(
  official: readonly DataObservation[],
  market: readonly Point[],
): EtfHoldingsEstimate | null {
  const officialAnchor = official.filter((point) =>
    Number.isFinite(point.time) && Number.isFinite(point.value) && point.value > 0).at(-1);
  const validMarket = market.filter((point) =>
    Number.isFinite(point.time) && Number.isFinite(point.value) && point.value > 0)
    .toSorted((first, second) => first.time - second.time);
  const marketAnchor = officialAnchor
    ? validMarket.findLast((point) => point.time <= officialAnchor.time && officialAnchor.time - point.time <= 10 * 86400)
    : undefined;
  if (!officialAnchor || !marketAnchor) return null;

  const points = validMarket.filter((point) => point.time >= marketAnchor.time).flatMap((point) => [{
    time: point.time,
    value: officialAnchor.value * point.value / marketAnchor.value,
  }]);
  const current = points.at(-1);
  return current ? { points, officialAnchor, marketAnchor, current } : null;
}

export const estimateGoldEtfHoldings = estimateEtfHoldings;
