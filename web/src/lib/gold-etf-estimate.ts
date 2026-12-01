import type { DataObservation } from "@/lib/observation-data";

type Point = { time: number; value: number };

export type GoldEtfEstimate = {
  points: Point[];
  officialAnchor: Point;
  gldAnchor: Point;
  current: Point;
};

export function estimateGoldEtfHoldings(
  official: readonly DataObservation[],
  gld: readonly Point[],
): GoldEtfEstimate | null {
  const officialAnchor = official.filter((point) =>
    Number.isFinite(point.time) && Number.isFinite(point.value) && point.value > 0).at(-1);
  const validGld = gld.filter((point) =>
    Number.isFinite(point.time) && Number.isFinite(point.value) && point.value > 0)
    .toSorted((first, second) => first.time - second.time);
  const gldAnchor = officialAnchor
    ? validGld.findLast((point) => point.time <= officialAnchor.time && officialAnchor.time - point.time <= 10 * 86400)
    : undefined;
  if (!officialAnchor || !gldAnchor) return null;

  const points = validGld.filter((point) => point.time >= gldAnchor.time).flatMap((point) => [{
    time: point.time,
    value: officialAnchor.value * point.value / gldAnchor.value,
  }]);
  const current = points.at(-1);
  return current ? { points, officialAnchor, gldAnchor, current } : null;
}
