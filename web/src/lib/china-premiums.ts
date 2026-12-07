import snapshot from "../../data/china-premiums.json" with { type: "json" };
import type { IndicatorDataHealth, Observation } from "@/lib/commodity-score";
import { getSourceRights, unverifiedSampleRights } from "@/lib/source-rights";
import { readStoredMarketSeries, refreshingMarketData } from "@/lib/market-data-store";
import { refreshChinaPremiums } from "@/lib/china-premiums-refresh";

export const chinaPremiumSourceUrl = "https://www.sge.com.cn/sjzx/quotation_daily_new";

type PremiumRow = {
  date: string;
  sge: number;
  benchmark: number;
  fx: number;
  benchmarkCny: number;
  premium: number;
  premiumPercent: number;
};

const troyOuncesPerKilogram = 32.15074656862798;
const gramsPerTroyOunce = 31.1034768;

function observations(rows: readonly PremiumRow[], commodity: "gold" | "silver"): Observation[] {
  return rows.flatMap((row) => {
    const time = Date.parse(`${row.date}T12:00:00Z`) / 1000;
    const value = commodity === "gold"
      ? row.premium * gramsPerTroyOunce / row.fx
      : row.premium / troyOuncesPerKilogram / row.fx;
    return Number.isFinite(time) && Number.isFinite(value)
      ? [{ time, value }]
      : [];
  });
}

export const chinaGoldPremium = {
  generatedAt: Date.parse(snapshot.generatedAt) / 1000,
  points: observations(snapshot.gold, "gold"),
  latest: snapshot.gold.at(-1),
  method: `${snapshot.method.gold}; premium converted from CNY/g to USD/troy oz using the same-day USDCNY rate`,
};

export const chinaSilverPremium = {
  generatedAt: Date.parse(snapshot.generatedAt) / 1000,
  points: observations(snapshot.silver, "silver"),
  latest: snapshot.silver.at(-1),
  method: `${snapshot.method.silver}; premium converted from CNY/kg to USD/troy oz using the same-day USDCNY rate`,
};

type ChinaPremiumSource = typeof chinaGoldPremium;
const chinaPremiumRefreshAgeSeconds = 15 * 60;

export async function loadChinaPremium(commodity: "gold" | "silver"): Promise<ChinaPremiumSource> {
  const stored = await readStoredMarketSeries<ChinaPremiumSource>(`china:${commodity}-premium`);
  const current = stored?.state ?? (commodity === "gold" ? chinaGoldPremium : chinaSilverPremium);
  const stale = Date.now() / 1000 - current.generatedAt >= chinaPremiumRefreshAgeSeconds;
  if (getSourceRights("yahoo").allowed && (refreshingMarketData() || stale)) {
    try {
      const refreshed = await refreshChinaPremiums();
      return refreshed[commodity];
    } catch (error) {
      console.error("China premium refresh failed; retaining the previous snapshot",
        error instanceof Error ? error.message : "Unknown error");
    }
  }
  return current;
}

export function chinaPremiumHealth(
  commodity: "gold" | "silver",
  source: ChinaPremiumSource = commodity === "gold" ? chinaGoldPremium : chinaSilverPremium,
): IndicatorDataHealth {
  const checkedAt = Date.now() / 1000;
  const latest = source.points.at(-1)?.time ?? null;
  const fresh = latest !== null && checkedAt - latest <= 7 * 86400 && getSourceRights("yahoo").allowed;
  return {
    kind: "sourced",
    status: fresh ? "fresh" : "unavailable",
    source: `Derived · SGE ${commodity === "gold" ? "Au99.99 / Yahoo GC=F" : "Ag(T+D) / Yahoo SI=F"} / Yahoo USD/CNY`,
    url: chinaPremiumSourceUrl,
    frequency: "daily",
    observedAt: latest,
    checkedAt,
    maxAgeDays: 7,
    rights: [getSourceRights("yahoo").disclosure, {
      ...unverifiedSampleRights,
      termsUrl: "https://www.sge.com.cn/",
    }],
    freshnessBasis: "derived-observation-age",
  };
}
