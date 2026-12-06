import type { Observation } from "@/lib/commodity-score";
import { captureMarketSeriesInBackground, MarketDataCaptureError, readStoredMarketSeries, refreshingMarketData } from "@/lib/market-data-store";

export type InventoryPoint = { date: string; value: number };

export function calculateInventory(points: InventoryPoint[]) {
  const sorted = [...points].sort((left, right) => left.date.localeCompare(right.date));
  const changes = sorted.flatMap((point, index) => {
    const previous = sorted[index - 1];
    if (!previous || Date.parse(point.date) - Date.parse(previous.date) !== 7 * 86400000) return [];
    return [{ date: point.date, value: (point.value - previous.value) / 1000 }];
  });
  const latest = changes.at(-1);
  if (!latest || latest.date !== sorted.at(-1)?.date) return null;

  const date = new Date(`${latest.date}T00:00:00Z`);
  const seasonal = Array.from({ length: 5 }, (_, index) => {
    const target = new Date(date);
    target.setUTCFullYear(date.getUTCFullYear() - index - 1);
    return changes
      .map((point) => ({ point, distance: Math.abs(Date.parse(point.date) - target.getTime()) }))
      .filter((candidate) => candidate.distance <= 4 * 86400000)
      .sort((left, right) => left.distance - right.distance)[0]?.point.value;
  });

  return {
    date: latest.date,
    change: latest.value,
    average: seasonal.every((value) => value !== undefined)
      ? seasonal.reduce<number>((total, value) => total + value!, 0) / 5
      : null,
    history: changes
      .filter((point) => Date.parse(`${point.date}T00:00:00Z`) >= date.getTime() - 365 * 86400000)
      .map((point) => ({ time: Date.parse(`${point.date}T00:00:00Z`) / 1000, value: point.value })),
  };
}

export async function getOilInventory() {
  const seriesId = "eia:us-crude-inventory";
  if (!refreshingMarketData()) {
    const stored = await readStoredMarketSeries<NonNullable<ReturnType<typeof calculateInventory>> & { points: Observation[] }>(seriesId);
    if (stored) return stored.state;
  }
  const key = process.env.EIA_API_KEY?.trim() || "DEMO_KEY";
  const url = new URL("https://api.eia.gov/v2/petroleum/stoc/wstk/data/");
  url.searchParams.set("api_key", key);
  url.searchParams.set("frequency", "weekly");
  url.searchParams.append("data[]", "value");
  url.searchParams.append("facets[series][]", "WCESTUS1");
  url.searchParams.set("sort[0][column]", "period");
  url.searchParams.set("sort[0][direction]", "desc");
  url.searchParams.set("length", "400");
  let failure: unknown;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`EIA inventory request failed: ${response.status}`);
      const payload = (await response.json()) as { response?: { data?: Array<{ period?: string; value?: string | number | null }> } };
      const points = (payload.response?.data ?? []).flatMap((row) => {
        const value = row.value === null || row.value === undefined || row.value === "" ? NaN : Number(row.value);
        return row.period && /^\d{4}-\d{2}-\d{2}$/.test(row.period) && Number.isFinite(value)
          ? [{ date: row.period, value }]
          : [];
      });
      if (points.length < 2) throw new Error("EIA inventory response has fewer than two usable observations");
      const inventory = calculateInventory(points);
      if (!inventory) throw new Error("EIA inventory observations do not contain consecutive weekly history");
      const state = {
        ...inventory,
        points: points.map((point) => ({
          time: Date.parse(`${point.date}T12:00:00Z`) / 1000,
          value: point.value,
        })),
      };
      await captureMarketSeriesInBackground(seriesId, {
        provider: "U.S. Energy Information Administration",
        frequency: "weekly",
        unit: "thousand barrels",
        sourceUrl: url.toString().replaceAll(key, "[redacted]"),
      }, state);
      return state;
    } catch (error) {
      if (error instanceof MarketDataCaptureError) throw error;
      failure = error;
    }
  }
  console.error("U.S. crude inventory request failed",
    failure instanceof Error ? failure.message : "Unknown error");
  return null;
}