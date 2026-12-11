import "server-only";

import { unstable_cache } from "next/cache";
import { getMarketComparisonSeries, quoteDailyChange, type MinerEtfMarketData } from "@/lib/indicators";
import { calculateMinerEtfRisk } from "@/lib/miner-etf-risk";
import type { MinerCommodity } from "@/lib/miners-data";
import { getSourceRights } from "@/lib/source-rights";

export const minerEtfSymbols: Record<MinerCommodity, readonly { symbol: string; shortName: string }[]> = {
  gold: [
    { symbol: "GDX", shortName: "VanEck Gold Miners ETF" },
    { symbol: "GDXJ", shortName: "VanEck Junior Gold Miners ETF" },
  ],
  silver: [
    { symbol: "SIL", shortName: "Global X Silver Miners ETF" },
    { symbol: "SILJ", shortName: "Global X Silver Miners ETF (Junior)" },
  ],
  copper: [{ symbol: "COPX", shortName: "Global X Copper Miners ETF" }],
};

const minerMetalSymbols = {
  gold: "GC=F",
  silver: "SI=F",
  copper: "HG=F",
} satisfies Record<MinerCommodity, string>;

const minerMetalNames = {
  gold: { en: "Gold Futures", tr: "Altın Vadeli İşlemleri" },
  silver: { en: "Silver Futures", tr: "Gümüş Vadeli İşlemleri" },
  copper: { en: "Copper Futures", tr: "Bakır Vadeli İşlemleri" },
} satisfies Record<MinerCommodity, { en: string; tr: string }>;

const getCachedMarketSeries = unstable_cache(
  async (symbol: string, rightsAllowed: boolean) => {
    if (!rightsAllowed) return null;
    return getMarketComparisonSeries(symbol);
  },
  ["miner-etf-market-series-v1"],
  { tags: ["market-data"], revalidate: 900 },
);

function oneYearReturn(series: Awaited<ReturnType<typeof getMarketComparisonSeries>>) {
  if (!series) return null;
  const latestTime = series.currentTime ?? series.points.at(-1)?.time;
  const first = latestTime === undefined
    ? undefined
    : series.points.find((point) => point.time >= latestTime - 365 * 86400)?.value;
  return first !== undefined && Number.isFinite(first) && first !== 0
    ? (series.current - first) / first * 100
    : null;
}

export async function getCachedMinerEtfMarketData(commodity: MinerCommodity): Promise<MinerEtfMarketData[]> {
  const rightsAllowed = getSourceRights("yahoo").allowed;
  const etfDefinitions = minerEtfSymbols[commodity];
  const [metal, ...etfs] = await Promise.all([
    getCachedMarketSeries(minerMetalSymbols[commodity], rightsAllowed),
    ...etfDefinitions.map(({ symbol }) => getCachedMarketSeries(symbol, rightsAllowed)),
  ]);
  const metalReturn = oneYearReturn(metal);
  return etfs.map((series, index) => {
    const etfReturn = oneYearReturn(series);
    const risk = calculateMinerEtfRisk(series, metal);
    const latestTime = series?.currentTime ?? series?.points.at(-1)?.time;
    return {
      symbol: etfDefinitions[index].symbol,
      shortName: etfDefinitions[index].shortName,
      history: series?.points ?? [],
      metal: {
        name: minerMetalNames[commodity],
        history: metal?.points ?? [],
      },
      price: series?.current ?? null,
      dailyChange: series ? quoteDailyChange(series) : null,
      oneYearReturn: etfReturn,
      relativeReturn: etfReturn !== null && metalReturn !== null ? etfReturn - metalReturn : null,
      ...risk,
      observedAt: latestTime ?? null,
    };
  });
}
