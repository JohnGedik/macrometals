import "server-only";
import {
  icsgCopperTableUrl, latestNbsPmiReleaseUrl, nbsPressReleaseIndexUrl, parseIcsgCopperTable, parseNbsChinaPmi,
  parseShfeCopperInventory, shfeWeeklyInventoryUrl,
} from "@/lib/copper-data-parser";
import type { Observation } from "@/lib/commodity-score";
import { captureMarketSeriesInBackground, marketDataStoreConfigured, readStoredMarketSeries, refreshingMarketData } from "@/lib/market-data-store";

export type CopperFeeds = {
  "copper-industrial-demand": readonly Observation[];
  "copper-mine-supply": readonly Observation[];
  "china-pmi": readonly Observation[];
  "exchange-inventories": readonly Observation[];
};

type FeedCache<T> = {
  value: T | null;
  refreshedAt: number;
  pending: Promise<T | null> | null;
};

const icsgCache: FeedCache<Pick<CopperFeeds, "copper-industrial-demand" | "copper-mine-supply">> =
  { value: null, refreshedAt: 0, pending: null };
const pmiCache: FeedCache<CopperFeeds["china-pmi"]> = { value: null, refreshedAt: 0, pending: null };
const inventoryCache: FeedCache<CopperFeeds["exchange-inventories"]> = { value: null, refreshedAt: 0, pending: null };

async function fetchApprovedSource(url: string, timeout: number, deadline?: AbortSignal) {
  let failure: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (deadline?.aborted) throw deadline.reason instanceof Error ? deadline.reason : new Error("Copper source deadline exceeded");
    try {
      const response = await fetch(url, {
        cache: "no-store",
        signal: deadline ? AbortSignal.any([deadline, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout),
        headers: { "user-agent": "Mozilla/5.0 (compatible; MacroMetals/1.0; market research)" },
      });
      if (!response.ok) throw new Error(`Copper source request failed: ${response.status}`);
      return response;
    } catch (error) {
      if (deadline?.aborted) throw error;
      failure = error;
    }
  }
  throw failure instanceof Error ? failure : new Error("Copper source request failed");
}

async function loadIcsg(retrievedAt: number) {
  const response = await fetchApprovedSource(icsgCopperTableUrl, 30_000);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 8_000_000) throw new Error("ICSG copper table is empty or exceeds the size limit");
  if (!globalThis.DOMMatrix) {
    const { DOMMatrix } = await import("@napi-rs/canvas");
    Object.defineProperty(globalThis, "DOMMatrix", { value: DOMMatrix, writable: true, configurable: true });
  }
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await getDocument({ data: bytes, disableFontFace: true, useSystemFonts: true }).promise;
  try {
    const page = await document.getPage(1);
    const content = await page.getTextContent();
    const text = content.items.filter((item) => "str" in item)
      .map((item) => item.str + (item.hasEOL ? "\n" : " ")).join("")
      .split("\n").map((line) => line.trim().replace(/\s+/g, " ")).join("\n");
    return parseIcsgCopperTable(text, retrievedAt);
  } finally {
    await document.destroy();
  }
}

async function loadNbsPmi(retrievedAt: number) {
  const indexResponse = await fetchApprovedSource(nbsPressReleaseIndexUrl, 20_000);
  const releaseUrl = latestNbsPmiReleaseUrl(await indexResponse.text());
  const releaseResponse = await fetchApprovedSource(releaseUrl, 20_000);
  return parseNbsChinaPmi(await releaseResponse.text(), releaseUrl, retrievedAt);
}

function fridayOnOrBefore(date: Date) {
  const result = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const offset = (result.getUTCDay() + 2) % 7;
  result.setUTCDate(result.getUTCDate() - offset);
  return result;
}

function shiftedWeeks(date: Date, weeks: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() - weeks * 7);
  return result;
}

async function loadShfeInventoryPoint(target: Date, retrievedAt: number, deadline: AbortSignal) {
  for (let offset = 0; offset <= 7; offset += 1) {
    if (deadline.aborted) throw deadline.reason instanceof Error ? deadline.reason : new Error("SHFE inventory deadline exceeded");
    const date = new Date(target);
    date.setUTCDate(date.getUTCDate() - offset);
    const reportDate = date.toISOString().slice(0, 10).replaceAll("-", "");
    const sourceUrl = `${shfeWeeklyInventoryUrl}/weeklystock_${reportDate}/EN/all.html`;
    try {
      const response = await fetchApprovedSource(sourceUrl, 20_000, deadline);
      return parseShfeCopperInventory(await response.text(), sourceUrl, retrievedAt);
    } catch {
      if (deadline.aborted) throw deadline.reason instanceof Error ? deadline.reason : new Error("SHFE inventory deadline exceeded");
      if (offset === 7) throw new Error(`SHFE copper inventory report is missing near ${target.toISOString().slice(0, 10)}`);
    }
  }
  throw new Error("SHFE copper inventory report is unavailable");
}

async function loadShfeInventory(retrievedAt: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error("SHFE inventory refresh exceeded 90 seconds")), 90_000);
  try {
    const latest = fridayOnOrBefore(new Date(retrievedAt * 1000));
    const targets = [
      latest,
      ...Array.from({ length: 6 }, (_, index) => shiftedWeeks(latest, index + 1)),
      shiftedWeeks(latest, 52),
      shiftedWeeks(latest, 53),
    ];
    const points = await Promise.all(targets.map((target) => loadShfeInventoryPoint(target, retrievedAt, controller.signal)));
    return [...new Map(points.map((point) => [point.time, point])).values()]
      .sort((first, second) => first.time - second.time);
  } finally {
    clearTimeout(timeout);
  }
}

async function getFeed<T>(
  cache: FeedCache<T>,
  load: (retrievedAt: number) => Promise<T>,
  name: string,
  bootstrap = false,
): Promise<T | null> {
  if (!refreshingMarketData()) {
    const age = Date.now() - cache.refreshedAt;
    if (cache.value !== null && (marketDataStoreConfigured() || age >= 0 && age < 60 * 60 * 1000)) return cache.value;
    if (age < 0 || age >= 6 * 60 * 60 * 1000) cache.value = null;
    if (marketDataStoreConfigured() && !bootstrap) return null;
  }
  cache.pending ??= (async () => {
    try {
      const retrievedAt = Date.now();
      const value = await load(retrievedAt / 1000);
      cache.value = value;
      cache.refreshedAt = retrievedAt;
      return value;
    } catch (error) {
      console.error(`${name} download failed`, error instanceof Error ? error.message : "Unknown error",
        error instanceof Error && error.cause instanceof Error ? error.cause.message : undefined);
      return cache.value;
    }
  })().finally(() => { cache.pending = null; });
  return cache.pending;
}

export async function getCopperFeeds() {
  const storedSeriesIds = [
    "copper-industrial-demand",
    "copper-mine-supply",
    "china-pmi",
    "exchange-inventories",
  ] as const;
  if (!refreshingMarketData()) {
    const stored = await Promise.all(storedSeriesIds.map(async (id) => {
      const value = await readStoredMarketSeries<{ points: Observation[] }>(`copper:${id}`);
      return value ? [id, value.state.points] as const : null;
    }));
    const available = stored.filter((entry) => entry !== null);
    const storedFeeds = Object.fromEntries(available) as Partial<CopperFeeds>;
    if (marketDataStoreConfigured() && (storedFeeds["exchange-inventories"]?.length ?? 0) < 5) {
      const inventory = await getFeed(inventoryCache, loadShfeInventory, "SHFE copper inventory", true);
      if (inventory?.length) {
        storedFeeds["exchange-inventories"] = inventory;
        await captureMarketSeriesInBackground("copper:exchange-inventories", {
          provider: "Shanghai Futures Exchange",
          frequency: "weekly",
          unit: "thousand tonnes",
        }, { points: inventory });
      }
    }
    if (Object.keys(storedFeeds).length === storedSeriesIds.length) return storedFeeds;
  }
  const storedFeeds = !refreshingMarketData() ? Object.fromEntries((await Promise.all(storedSeriesIds.map(async (id) => {
    const value = await readStoredMarketSeries<{ points: Observation[] }>(`copper:${id}`);
    return value ? [id, value.state.points] as const : null;
  }))).filter((entry) => entry !== null)) as Partial<CopperFeeds> : {};
  const [icsg, pmi, inventory] = await Promise.all([
    storedFeeds["copper-industrial-demand"] && storedFeeds["copper-mine-supply"]
      ? Promise.resolve({ "copper-industrial-demand": storedFeeds["copper-industrial-demand"], "copper-mine-supply": storedFeeds["copper-mine-supply"] })
      : getFeed(icsgCache, loadIcsg, "ICSG copper data", !refreshingMarketData()),
    storedFeeds["china-pmi"]
      ? Promise.resolve(storedFeeds["china-pmi"])
      : getFeed(pmiCache, loadNbsPmi, "NBS manufacturing PMI", !refreshingMarketData()),
    (storedFeeds["exchange-inventories"]?.length ?? 0) >= 5
      ? Promise.resolve(storedFeeds["exchange-inventories"])
      : getFeed(inventoryCache, loadShfeInventory, "SHFE copper inventory", !refreshingMarketData()),
  ]);
  const feeds = {
    ...(icsg ?? {}),
    ...(pmi ? { "china-pmi": pmi } : {}),
    ...(inventory ? { "exchange-inventories": inventory } : {}),
  };
  await Promise.all(Object.entries(feeds).map(([id, points]) => captureMarketSeriesInBackground(`copper:${id}`, {
    provider: id === "china-pmi" ? "National Bureau of Statistics of China"
      : id === "exchange-inventories" ? "Shanghai Futures Exchange" : "International Copper Study Group",
    frequency: id === "china-pmi" ? "monthly"
      : id === "exchange-inventories" ? "weekly" : "annual",
    unit: id === "exchange-inventories" ? "thousand tonnes" : id === "china-pmi" ? "index points" : "million tonnes",
  }, { points })));
  return feeds;
}

export async function getChinaPmiFeed() {
  if (!refreshingMarketData()) {
    const stored = await readStoredMarketSeries<{ points: Observation[] }>("copper:china-pmi");
    if (stored) return stored.state.points;
  }
  const points = await getFeed(pmiCache, loadNbsPmi, "NBS manufacturing PMI", !refreshingMarketData());
  if (points) await captureMarketSeriesInBackground("copper:china-pmi", {
    provider: "National Bureau of Statistics of China",
    frequency: "monthly",
    unit: "index points",
  }, { points });
  return points;
}
