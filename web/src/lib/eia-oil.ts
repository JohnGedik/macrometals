import "server-only";
import * as XLSX from "@e965/xlsx";
import { parseEiaSpareCapacity, parseSteoOil, spareCapacityUrl, steoOilUrl, type EiaOilFeeds } from "@/lib/eia-oil-parser";
import type { Observation } from "@/lib/commodity-score";
import { captureMarketSeriesInBackground, marketDataStoreConfigured, readStoredMarketSeries, refreshingMarketData } from "@/lib/market-data-store";

let cache: { expiresAt: number; feeds: Partial<EiaOilFeeds> } | null = null;
let pending: { mode: "refresh" | "request"; promise: Promise<Partial<EiaOilFeeds>> } | null = null;

async function workbook(url: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`EIA workbook request failed: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 8_000_000) throw new Error("EIA workbook is empty or exceeds the size limit");
  return XLSX.read(bytes, { type: "array", raw: true });
}

function rows(book: XLSX.WorkBook, name: string) {
  const sheet = book.Sheets[name];
  if (!sheet) throw new Error(`EIA workbook is missing worksheet ${name}`);
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null, range: 0 });
}

async function load(): Promise<Partial<EiaOilFeeds>> {
  const [monthly, spare] = await Promise.allSettled([workbook(steoOilUrl), workbook(spareCapacityUrl)]);
  const feeds: Partial<EiaOilFeeds> = {};
  const retrievedAt = Date.now() / 1000;
  if (monthly.status === "rejected") {
    console.error("EIA STEO oil download failed", monthly.reason instanceof Error ? monthly.reason.message : "Unknown error");
    return feeds;
  }
  let dates: unknown[][];
  try {
    dates = rows(monthly.value, "Dates");
    Object.assign(feeds, parseSteoOil(dates, rows(monthly.value, "3atab"), retrievedAt));
  } catch (error) {
    console.error("EIA STEO oil data is invalid", error instanceof Error ? error.message : "Unknown error");
    return feeds;
  }
  if (spare.status === "fulfilled") {
    try {
      feeds["eia-oil-spare-capacity"] = parseEiaSpareCapacity(dates, rows(spare.value, "6"), retrievedAt);
    } catch (error) {
      console.error("EIA spare capacity data is invalid", error instanceof Error ? error.message : "Unknown error");
    }
  } else console.error("EIA spare capacity download failed", spare.reason instanceof Error ? spare.reason.message : "Unknown error");
  await Promise.all(Object.entries(feeds).map(([id, points]) => captureMarketSeriesInBackground(`eia:${id}`, {
    provider: "U.S. Energy Information Administration",
    frequency: id === "eia-oil-spare-capacity" ? "annual" : "monthly",
    unit: id === "eia-oil-spare-capacity" ? "million barrels/day" : "million barrels",
    sourceUrl: id === "eia-oil-spare-capacity" ? spareCapacityUrl : steoOilUrl,
  }, { points })));
  if (Object.keys(feeds).length === 4) cache = { expiresAt: Date.now() + 60 * 60 * 1000, feeds };
  return feeds;
}

export async function getEiaOilFeeds(): Promise<Partial<EiaOilFeeds>> {
  if (!refreshingMarketData()) {
    const ids = ["eia-oil-demand", "eia-oil-supply", "eia-oil-inventories", "eia-oil-spare-capacity"] as const;
    const stored = await Promise.all(ids.map(async (id) => {
      const value = await readStoredMarketSeries<{ points: Observation[] }>(`eia:${id}`);
      return value ? [id, value.state.points] as const : null;
    }));
    const available = stored.filter((entry) => entry !== null);
    if (available.length === ids.length) return Object.fromEntries(available);
  }
  if (!refreshingMarketData() && cache
      && (marketDataStoreConfigured() || cache.expiresAt > Date.now())) return cache.feeds;
  const mode = refreshingMarketData() ? "refresh" : "request";
  if (pending?.mode === mode) return pending.promise;
  const promise = load().finally(() => {
    if (pending?.promise === promise) pending = null;
  });
  pending = { mode, promise };
  return promise;
}
