import type { Observation } from "@/lib/commodity-score";
import { captureMarketSeriesInBackground, MarketDataCaptureError, readStoredMarketSeries, refreshingMarketData } from "@/lib/market-data-store";

const treasuryDebtUrl =
  "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page%5Bsize%5D=2";

type TreasuryDebtRecord = {
  record_date?: string;
  tot_pub_debt_out_amt?: string;
};

type TreasuryDebtResponse = {
  data?: TreasuryDebtRecord[];
};

export type UsDebtSnapshot = {
  amount: number;
  dailyChange: number;
  recordDate: string;
  capturedAt: string;
  sourceUrl: string;
  points: Observation[];
};

export async function getUsDebtSnapshot(): Promise<UsDebtSnapshot | null> {
  const seriesId = "treasury:us-public-debt";
  if (!refreshingMarketData()) {
    const stored = await readStoredMarketSeries<UsDebtSnapshot>(seriesId);
    if (stored) return stored.state;
  }
  try {
    const response = await fetch(treasuryDebtUrl, {
      ...(refreshingMarketData() ? { cache: "no-store" as const } : { next: { tags: ["market-data"], revalidate: false } }),
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; MacroMetalsMonitor/1.0)",
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error("U.S. Treasury debt request failed", response.status);
      return null;
    }

    const payload = (await response.json()) as TreasuryDebtResponse;
    const records = (payload.data ?? []).flatMap((record) => {
      const amount = Number(record.tot_pub_debt_out_amt);
      return record.record_date && Number.isFinite(amount)
        ? [{ amount, recordDate: record.record_date }]
        : [];
    });
    const [latest, previous] = records;
    if (!latest || !previous) {
      console.error("U.S. Treasury debt response did not contain two usable records");
      return null;
    }

    const elapsedDays =
      (Date.parse(`${latest.recordDate}T00:00:00Z`) - Date.parse(`${previous.recordDate}T00:00:00Z`))
      / 86_400_000;
    if (!Number.isFinite(elapsedDays) || elapsedDays <= 0) {
      console.error("U.S. Treasury debt response contained invalid record dates");
      return null;
    }

    const state: UsDebtSnapshot = {
      amount: latest.amount,
      dailyChange: (latest.amount - previous.amount) / elapsedDays,
      recordDate: latest.recordDate,
      capturedAt: new Date().toISOString(),
      sourceUrl: treasuryDebtUrl,
      points: records.reverse().map((record) => ({
        time: Date.parse(`${record.recordDate}T12:00:00Z`) / 1000,
        value: record.amount,
      })),
    };
    await captureMarketSeriesInBackground(seriesId, {
      provider: "U.S. Treasury Fiscal Data",
      frequency: "daily",
      unit: "USD",
      sourceUrl: treasuryDebtUrl,
    }, state);
    return state;
  } catch (error) {
    if (error instanceof MarketDataCaptureError) throw error;
    console.error("Could not load U.S. Treasury debt data", error);
    return null;
  }
}
