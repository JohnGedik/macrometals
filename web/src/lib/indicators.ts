import "server-only";
import { unstable_cache } from "next/cache";
import * as XLSX from "@e965/xlsx";
import { messages, type Locale } from "@/lib/i18n";
import { currentGoldSeasonality, goldSeasonalityProfile } from "@/lib/gold-macro-data";
import { currentSilverSeasonality, silverSeasonalityProfile } from "@/lib/silver-macro-data";
import { getOilInventory } from "@/lib/oil-inventory";
import { getCommodityConfiguration, withCommodityLocaleFallbacks } from "@/lib/commodity-config";
import { spanishContextCards } from "@/lib/commodity-card-copy-es";
import { scoreCommodity, type CommodityConfiguration, type IndicatorDataHealth, type Observation } from "@/lib/commodity-score";
import { annualPeriodIsRecent, availableObservation, fredApiResponseToCsv, fredSeriesDefinitions, monthlyPeriodIsRecent, parseFredObservations } from "@/lib/observation-data";
import { createSourceSnapshot } from "@/lib/source-snapshots";
import { archiveSourceSnapshot } from "@/lib/snapshot-archive";
import { getH6ReleaseEvidence } from "@/lib/release-evidence";
import { fredArchivePermitted, getSourceRights, type SourceRightsDisclosure } from "@/lib/source-rights";
import { hydrateCommodityObservations } from "@/lib/commodity-data";
import { wgcCentralBankCountryObservations, wgcEtfSeriesId, wgcObservationFeeds } from "@/lib/wgc-gold-observations";
import { silverIndustrialFeed, silverSolarFeed, silverMineFeed, silverEtpFeed } from "@/lib/silver-industrial-observations";
import { cftcGoldCotApiUrl, cftcGoldCotSourceUrl, cftcCotDefinitions, cftcUsdCotDefinition, parseCftcManagedMoney } from "@/lib/cftc-cot";
import { silverEtpSeriesId } from "@/lib/silver-industrial-parser";
import { gprDownloadUrl, gprSeriesId, gprSourceUrl, parseDailyGprRows } from "@/lib/gpr";
import { currentStressIndex, derivedDataHealth, stressIndexAt, type DerivedDependency } from "@/lib/derived-data";
import { getEiaOilFeeds } from "@/lib/eia-oil";
import { getChinaPmiFeed, getCopperFeeds } from "@/lib/copper-data";
import { getJodiRefineryFeed } from "@/lib/jodi-refinery";
import { calculatePriceRelationship, type PriceRelationshipEvidence } from "@/lib/price-relationship";
import { estimateEtfHoldings, estimateGoldEtfHoldings } from "@/lib/gold-etf-estimate";
import { chinaPremiumHealth, loadChinaPremium } from "@/lib/china-premiums";
import { captureMarketSeriesInBackground, marketDataStoreConfigured, MarketDataCaptureError, readStoredMarketSeries, refreshingMarketData } from "@/lib/market-data-store";
import { readUsdContextSeries, usdEconomicGapObservations, usdEconomicSeriesIds, usdYieldGapObservations } from "@/lib/usd-context-data";

export type { CommodityKey } from "@/lib/commodity-config";

type Point = Observation;
export type IndicatorChartPoint = Point & { label?: string };
type Series = { current: number; points: Point[]; currentTime?: number; exchangeTimezoneName?: string; hasLiveQuote?: boolean; shortName?: string; highs?: Point[]; lows?: Point[] } & Pick<IndicatorDataHealth, "archive" | "release">;
let gprSeriesCache: { expiresAt: number; series: Series } | null = null;
const marketSeriesPending = new Map<string, Promise<Series | null>>();
const marketQuoteMaxAgeSeconds = 60;
const fredSeriesPending = new Map<string, Promise<Series | null>>();
const cftcSeriesPending = new Map<string, Promise<Series | null>>();
const fredSeriesMemory = new Map<string, Series>();
const cftcSeriesMemory = new Map<string, Series>();
let gprPending: { mode: "refresh" | "request"; promise: Promise<Series | null> } | null = null;
type Impact = "bullish" | "neutral" | "bearish" | "unavailable";
type Trend = "up" | "down" | "flat" | "unavailable";

export type IndicatorCardData = {
  id: string;
  name: string;
  value: string;
  trend: Trend;
  trendLabel: string;
  impact: Impact;
  impactLabel: string;
  subject: string;
  explanation: string;
  group?: "tier1" | "tier2" | "context";
  previousValue?: string;
  yoyChange?: string;
  ninetyDayChange?: string;
  comparison?: { label: string; value: string };
  score?: number;
  factorScore?: number | null;
  scoreExclusion?: "sample" | "unapproved" | "unavailable" | null;
  modelWeight?: number;
  effectiveWeight?: number;
  weightMultiplier?: number;
  commodityName?: string;
  priceRelationshipBenchmark?: "usd-index";
  priceCorrelation?: number;
  priceRelationshipEvidence?: PriceRelationshipEvidence;
  dataHealth?: IndicatorDataHealth;
  severity?: string;
  provenance?: string;
  chart?: {
    points: IndicatorChartPoint[];
    unit: string;
    digits: number;
    axisDigits?: number;
    label: string;
    zeroBaseline: boolean;
    series?: { label: string; points: IndicatorChartPoint[] }[];
    seriesMode?: "filter" | "combined";
  };
};

export type MacroScoreSummary = {
  score: number | null;
  coverage: number;
  effectiveCoverage: number;
  dataMix: { sourcedWeight: number; sampleWeight: number; excludedWeight: number };
  release: { mode: "sourced-only" | "research"; minimumCoverage: number; missingRequired: string[]; approvedCount: number; referenceSampleWeight: number };
  status: Impact;
  statusLabel: string;
  classification: string;
  note: string;
  weights: string;
  disclosure: string;
  positiveDrivers: { id: string; name: string; contribution: number; weight: number; score: number }[];
  negativeDrivers: { id: string; name: string; contribution: number; weight: number; score: number }[];
};

export type CommodityHeaderData = {
  price: number | null;
  chinaPremium?: {
    value: number | null;
    observedAt: number | null;
  };
  dailyChange: number | null;
  oneYearReturn: number | null;
  high52Week: number | null;
  low52Week: number | null;
  observedAt: number | null;
  unit: string;
  points: IndicatorChartPoint[];
  history: IndicatorChartPoint[];
  rights: SourceRightsDisclosure[];
};

type MarketResponse = {
  chart?: {
    result?: Array<{
      meta?: { regularMarketPrice?: number; regularMarketTime?: number; exchangeTimezoneName?: string; shortName?: string };
      timestamp?: number[];
      indicators?: { quote?: Array<{ close?: Array<number | null>; high?: Array<number | null>; low?: Array<number | null> }> };
    }>;
  };
};

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function marketSessionDate(time: number | undefined, timeZone: string | undefined) {
  if (!finite(time) || !timeZone) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date(time * 1000));
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  } catch { return null; }
}

function previousCloseForQuote(series: Series) {
  const latest = series.points.at(-1);
  const previous = series.points.at(-2);
  if (!latest) return null;
  if (!series.hasLiveQuote) return previous?.value ?? null;
  const quoteSession = marketSessionDate(series.currentTime, series.exchangeTimezoneName);
  const latestSession = marketSessionDate(latest.time, series.exchangeTimezoneName);
  if (!quoteSession || !latestSession) return null;
  if (quoteSession === latestSession) return previous?.value ?? null;
  if (quoteSession > latestSession) return latest.value;
  return null;
}

export function quoteDailyChange(series: Series) {
  const previousClose = previousCloseForQuote(series);
  return previousClose !== null && previousClose !== 0 ? ((series.current - previousClose) / previousClose) * 100 : null;
}

async function getMarketSeries(symbol: string, interval = "1wk", range = "5y", reportErrors = false): Promise<Series | null> {
  const key = `${refreshingMarketData() ? "refresh" : "request"}:${symbol}:${interval}:${range}`;
  const existing = marketSeriesPending.get(key);
  if (existing) return existing;
  const pending = loadMarketSeries(symbol, interval, range, reportErrors).finally(() => {
    marketSeriesPending.delete(key);
  });
  marketSeriesPending.set(key, pending);
  return pending;
}

async function loadMarketSeries(symbol: string, interval = "1wk", range = "5y", reportErrors = false): Promise<Series | null> {
  const seriesId = `yahoo:${symbol}:${interval}:${range}`;
  if (!getSourceRights("yahoo").allowed) return null;
  let storedFallback: Series | null = null;
  if (!refreshingMarketData()) {
    const stored = await readStoredMarketSeries<Series>(seriesId);
    if (stored) {
      storedFallback = stored.state;
      if (Date.now() / 1000 - stored.refreshedAt < marketQuoteMaxAgeSeconds) return stored.state;
    }
  }
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; MacroMetalsMonitor/1.0)",
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        if (reportErrors) console.error("Market comparison request failed", { symbol, status: response.status, attempt });
        const retryableStatus = response.status === 408 || response.status === 425 || response.status === 429 || response.status >= 500;
        if (retryableStatus && attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
          continue;
        }
        return storedFallback;
      }

      const payload = (await response.json()) as MarketResponse;
      const result = payload.chart?.result?.[0];
      const meta = result?.meta;
      const timestamps = result?.timestamp ?? [];
      const quote = result?.indicators?.quote?.[0];
      const closes = quote?.close ?? [];
      const points = timestamps.flatMap((time, index) => {
        const value = closes[index];
        return finite(value) ? [{ time, value }] : [];
      });
      const highs = timestamps.flatMap((time, index) => finite(quote?.high?.[index]) ? [{ time, value: quote!.high![index]! }] : []);
      const lows = timestamps.flatMap((time, index) => finite(quote?.low?.[index]) ? [{ time, value: quote!.low![index]! }] : []);
      const livePrice = meta?.regularMarketPrice;
      const hasLiveQuote = finite(livePrice);
      const current = hasLiveQuote
        ? livePrice
        : points.at(-1)?.value;

      if ((!finite(current) || !points.length) && reportErrors) {
        console.error("Market comparison response has no usable data", { symbol });
      }
      const series = finite(current) && points.length ? { current, points,
        currentTime: finite(meta?.regularMarketTime) ? meta.regularMarketTime : undefined,
        exchangeTimezoneName: meta?.exchangeTimezoneName, shortName: meta?.shortName, hasLiveQuote, highs, lows } : null;
      if (series) {
        await captureMarketSeriesInBackground(seriesId, {
          provider: "Yahoo Finance",
          frequency: interval === "1d" ? "daily" : "weekly",
          unit: "market quote",
          sourceUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/history`,
        }, series);
      }
      return series ?? storedFallback;
    } catch (error) {
      if (error instanceof MarketDataCaptureError) throw error;
      const finalAttempt = attempt === 2;
      if (reportErrors) {
        console.error("Market comparison request failed", {
          symbol,
          error: error instanceof Error ? error.name : "Unknown error",
          attempt,
        });
      }
      if (finalAttempt) return storedFallback;
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
    }
  }
  return storedFallback;
}
  function quoteSessionsMatch(left: Series | null, right: Series | null) {
    if (!left || !right) return false;
    const leftTime = left.currentTime ?? left.points.at(-1)?.time;
    const rightTime = right.currentTime ?? right.points.at(-1)?.time;
    const leftSession = marketSessionDate(leftTime, left.exchangeTimezoneName);
    const rightSession = marketSessionDate(rightTime, right.exchangeTimezoneName);
    return leftSession !== null && leftSession === rightSession;
  }

  function currentRatio(numerator: Series | null, denominator: Series | null) {
    if (!numerator || !denominator || denominator.current <= 0 || !quoteSessionsMatch(numerator, denominator)) return null;
    return numerator.current / denominator.current;
  }

  function namedWtiContractSymbols(shortName?: string) {
    const match = /^Crude Oil ([A-Z][a-z]{2}) (\d{2})$/.exec(shortName ?? "");
    if (!match) return null;
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthCodes = ["F", "G", "H", "J", "K", "M", "N", "Q", "U", "V", "X", "Z"];
    const month = monthNames.indexOf(match[1]);
    const year = Number(match[2]);
    if (month < 0 || !Number.isInteger(year)) return null;
    const near = `CL${monthCodes[month]}${String(year).padStart(2, "0")}.NYM`;
    const nextYear = month === 11 ? (year + 1) % 100 : year;
    const later = `CL${monthCodes[(month + 1) % 12]}${String(nextYear).padStart(2, "0")}.NYM`;
    return { near, later };
  }

  function alignSpread(near: Series | null, later: Series | null): Point[] {
    if (!near || !later) return [];
    const laterByDay = new Map(later.points.map((point) => [
      new Date(point.time * 1000).toISOString().slice(0, 10),
      point.value,
    ]));
    return near.points.flatMap((point) => {
      const laterValue = laterByDay.get(new Date(point.time * 1000).toISOString().slice(0, 10));
      return laterValue === undefined ? [] : [{ time: point.time, value: point.value - laterValue }];
    });
  }

  async function getWtiCurveSeries(front: Series | null) {
    const symbols = namedWtiContractSymbols(front?.shortName);
    if (!symbols) return null;
    const [near, later] = await Promise.all([
      getMarketSeries(symbols.near, "1d", "1y"),
      getMarketSeries(symbols.later, "1d", "1y"),
    ]);
    if (!near || !later || !quoteSessionsMatch(near, later)) return null;
    const points = alignSpread(near, later);
    if (!points.length) return null;
    return {
      near: near.current,
      later: later.current,
      current: near.current - later.current,
      currentTime: Math.min(near.currentTime ?? 0, later.currentTime ?? 0),
      points,
      symbols,
    };
  }

  function quoteSessionDependency(left: Series | null, right: Series | null): DerivedDependency {
    const leftTime = left?.currentTime ?? left?.points.at(-1)?.time;
    const rightTime = right?.currentTime ?? right?.points.at(-1)?.time;
    const time = finite(leftTime) && finite(rightTime) ? Math.min(leftTime, rightTime) : undefined;
    return { id: "matched-quote-session", source: "Matched exchange sessions",
      points: time !== undefined && quoteSessionsMatch(left, right) ? [{ time, value: 1 }] : [], maxAgeDays: 10 };
  }

  export async function getMarketComparisonSeries(symbol: string): Promise<Series | null> {
    return getMarketSeries(symbol, "1d", "10y", true);
  }

export async function getCommodityMarketMove(config: CommodityConfiguration) {
  if (config.commodity === "usd") {
    const series = await getFredSeries("DTWEXBGS");
    const latest = series?.points.at(-1);
    const checkedAt = Date.now() / 1000;
    const fresh = latest !== undefined && checkedAt >= latest.time && checkedAt - latest.time <= 14 * 86400;
    const previous = series?.points.at(-2);
    const dailyChange = fresh && previous && latest.time - previous.time <= 7 * 86400 && previous.value !== 0
      ? ((latest.value - previous.value) / Math.abs(previous.value)) * 100
      : null;
    return {
      price: fresh ? latest.value : null,
      dailyChange: dailyChange !== null && Number.isFinite(dailyChange) ? dailyChange : null,
      observedAt: fresh ? latest.time : null,
    };
  }
  const series = await getMarketComparisonSeries(config.market.symbol);
  const dailyChange = series ? quoteDailyChange(series) : null;
  const observedAt = series?.hasLiveQuote ? series.currentTime ?? null : series?.points.at(-1)?.time ?? null;
  return {
    price: series && Number.isFinite(series.current) ? series.current : null,
    dailyChange: dailyChange !== null && Number.isFinite(dailyChange) ? dailyChange : null,
    observedAt: observedAt !== null && Number.isFinite(new Date(observedAt * 1000).getTime()) ? observedAt : null,
  };
}

export type MinerEtfMarketData = {
  symbol: string;
  shortName: string;
  history: Observation[];
  metal: {
    name: { en: string; tr: string };
    history: Observation[];
  };
  price: number | null;
  dailyChange: number | null;
  oneYearReturn: number | null;
  relativeReturn: number | null;
  beta: number | null;
  correlation: number | null;
  annualizedVolatility: number | null;
  maxDrawdown: number | null;
  priceRatio: number | null;
  averagePriceRatio: number | null;
  priceRatioDiscount: number | null;
  observedAt: number | null;
}

type GeneralFredSeries = Exclude<keyof typeof fredSeriesDefinitions, "IRLTLT01USM156N" | "IRLTLT01DEM156N">;

async function getFredSeries(seriesId: GeneralFredSeries): Promise<Series | null> {
  const key = `${refreshingMarketData() ? "refresh" : "request"}:${seriesId}`;
  const existing = fredSeriesPending.get(key);
  if (existing) return existing;
  const pending = loadFredSeries(seriesId).finally(() => {
    fredSeriesPending.delete(key);
  });
  fredSeriesPending.set(key, pending);
  return pending;
}

async function loadFredSeries(seriesId: GeneralFredSeries): Promise<Series | null> {
  const storedSeriesId = `fred:${seriesId}`;
  if (!getSourceRights("fred", seriesId).allowed) return null;
  if (!refreshingMarketData()) {
    const stored = await readStoredMarketSeries<Series>(storedSeriesId);
    if (stored) return stored.state;
    const cached = fredSeriesMemory.get(seriesId);
    if (cached) return cached;
  }
  const apiKey = process.env.FRED_API_KEY;
  if (!apiKey) {
    console.error("FRED_API_KEY is not configured; using public FRED CSV");
  }
  try {
    let rawCsv: string | null = null;
    if (apiKey) {
      const url = new URL("https://api.stlouisfed.org/fred/series/observations");
      url.search = new URLSearchParams({
        series_id: seriesId,
        api_key: apiKey,
        file_type: "json",
        observation_start: "2020-01-01",
      }).toString();
      let failure: unknown;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
          if (response.ok) {
            rawCsv = fredApiResponseToCsv(await response.json(), seriesId);
            if (rawCsv) break;
          }
          failure = new Error(`FRED API request failed: ${response.status}`);
        } catch (error) {
          failure = error;
        }
      }
      if (!rawCsv) {
        console.error("FRED API request failed; trying public CSV", {
          seriesId,
          error: failure instanceof Error ? failure.name : "Unknown error",
        });
      }
    }
    if (!rawCsv) {
      const url = new URL("https://fred.stlouisfed.org/graph/fredgraph.csv");
      url.search = new URLSearchParams({ id: seriesId, cosd: "2020-01-01" }).toString();
      let failure: unknown;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
          if (!response.ok) throw new Error(`FRED CSV request failed: ${response.status}`);
          const responseText = await response.text();
          if (responseText.length === 0 || responseText.length > 5_000_000) throw new Error("FRED CSV response is empty or too large");
          rawCsv = responseText;
          break;
        } catch (error) {
          failure = error;
        }
      }
      if (!rawCsv) throw failure instanceof Error ? failure : new Error("FRED CSV request failed");
    }
    const capturedAt = Date.now() / 1000;
    const points = parseFredObservations(rawCsv, fredSeriesDefinitions[seriesId], capturedAt);
    if (!points.length) {
      console.error("FRED API response contained no usable observations", { seriesId });
      return null;
    }
    const [archive, release] = await Promise.all([
      process.env.SOURCE_ARCHIVE_ENABLED === "true" && fredArchivePermitted(seriesId)
        ? archiveSourceSnapshot(createSourceSnapshot(rawCsv, fredSeriesDefinitions[seriesId], capturedAt))
        : Promise.resolve({ status: "disabled" as const }),
      seriesId === "M2SL" ? getH6ReleaseEvidence(points.at(-1)!) : Promise.resolve(undefined),
    ]);
    const series = { current: points.at(-1)!.value, currentTime: points.at(-1)!.time, points, archive, release };
    fredSeriesMemory.set(seriesId, series);
    await captureMarketSeriesInBackground(storedSeriesId, {
      provider: "FRED",
      frequency: fredSeriesDefinitions[seriesId].frequency,
      unit: fredSeriesDefinitions[seriesId].normalizedUnit,
      sourceUrl: `https://fred.stlouisfed.org/series/${seriesId}`,
    }, series);
    return series;
  } catch (error) {
    if (error instanceof MarketDataCaptureError) throw error;
    console.error("FRED API request failed", { seriesId });
    return null;
  }
}

async function getCftcCotSeries(commodity: keyof typeof cftcCotDefinitions): Promise<Series | null> {
  const key = `${refreshingMarketData() ? "refresh" : "request"}:${commodity}`;
  const existing = cftcSeriesPending.get(key);
  if (existing) return existing;
  const pending = loadCftcCotSeries(commodity).finally(() => {
    cftcSeriesPending.delete(key);
  });
  cftcSeriesPending.set(key, pending);
  return pending;
}

async function loadCftcCotSeries(commodity: keyof typeof cftcCotDefinitions): Promise<Series | null> {
  const definition = cftcCotDefinitions[commodity];
  const storedSeriesId = `cftc:${commodity}`;
  if (!getSourceRights("cftc", definition.seriesId).allowed) return null;
  if (!refreshingMarketData()) {
    const stored = await readStoredMarketSeries<Series>(storedSeriesId);
    if (stored) return stored.state;
    const cached = cftcSeriesMemory.get(commodity);
    if (cached) return cached;
  }
  const url = new URL(cftcGoldCotApiUrl);
  url.search = new URLSearchParams({
    "$select": "report_date_as_yyyy_mm_dd,cftc_contract_market_code,m_money_positions_long_all,m_money_positions_short_all",
    "$where": `cftc_contract_market_code='${definition.contractCode}'`,
    "$order": "report_date_as_yyyy_mm_dd DESC",
    "$limit": "650",
  }).toString();
  let failure: string | null = null;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "MacroMetals/1.0" },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        failure = `status ${response.status}`;
        continue;
      }
      const points = parseCftcManagedMoney(await response.json(), definition);
      const latest = points.at(-1);
      if (!latest) {
        failure = "invalid or empty response";
        continue;
      }
      const series = { current: latest.value, currentTime: latest.time, points };
      cftcSeriesMemory.set(commodity, series);
      await captureMarketSeriesInBackground(storedSeriesId, {
        provider: "CFTC",
        frequency: "weekly",
        unit: "contracts",
        sourceUrl: cftcGoldCotSourceUrl,
      }, series);
      return series;
    } catch (error) {
      if (error instanceof MarketDataCaptureError) throw error;
      failure = error instanceof Error ? error.message : "Unknown error";
    }
  }
  console.error("CFTC COT request failed", { commodity, error: failure });
  return null;
}

async function getGprSeries(): Promise<Series | null> {
  const mode = refreshingMarketData() ? "refresh" : "request";
  if (gprPending?.mode === mode) return gprPending.promise;
  const promise = loadGprSeries().finally(() => {
    if (gprPending?.promise === promise) gprPending = null;
  });
  gprPending = { mode, promise };
  return promise;
}

async function loadGprSeries(): Promise<Series | null> {
  if (!getSourceRights("gpr", gprSeriesId).allowed) return null;
  const seriesId = "gpr:recent-daily";
  if (!refreshingMarketData()) {
    const stored = await readStoredMarketSeries<Series>(seriesId);
    if (stored) return stored.state;
  }
  if (!refreshingMarketData() && gprSeriesCache
      && (marketDataStoreConfigured() || gprSeriesCache.expiresAt > Date.now())) return gprSeriesCache.series;
  try {
    const response = await fetch(gprDownloadUrl, {
      headers: { Accept: "application/vnd.ms-excel" },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      console.error("GPR workbook request failed", { status: response.status });
      return null;
    }
    const contentLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > 8_000_000) {
      console.error("GPR workbook exceeds the size limit", { contentLength });
      return null;
    }
    const workbookBytes = new Uint8Array(await response.arrayBuffer());
    if (workbookBytes.length === 0 || workbookBytes.length > 8_000_000) {
      console.error("GPR workbook is empty or exceeds the size limit", { byteLength: workbookBytes.length });
      return null;
    }
    const workbook = XLSX.read(workbookBytes, { type: "array", raw: true });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!worksheet) {
      console.error("GPR workbook did not contain a worksheet");
      return null;
    }
    const rows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1, raw: true, defval: null });
    const points = parseDailyGprRows(rows);
    const latest = points.at(-1);
    if (!latest) {
      console.error("GPR workbook did not contain valid Recent GPR observations");
      return null;
    }
    const series = { current: latest.value, currentTime: latest.time, points };
    gprSeriesCache = { expiresAt: Date.now() + 60 * 60 * 1000, series };
    await captureMarketSeriesInBackground(seriesId, {
      provider: "Caldara-Iacoviello",
      frequency: "daily",
      unit: "index points",
      sourceUrl: gprDownloadUrl,
    }, series);
    return series;
  } catch (error) {
    if (error instanceof MarketDataCaptureError) throw error;
    console.error("GPR workbook request failed", error instanceof Error ? error.message : "Unknown error");
    return null;
  }
}

async function getRealYieldSeries(): Promise<Series | null> {
  return getFredSeries("DFII10");
}

function valueAt(points: Point[], time: number) {
  for (let index = points.length - 1; index >= 0; index -= 1) {
    if (points[index].time <= time) return points[index].value;
  }
  return null;
}

function periodChange(points: Point[] | null, days = 90) {
  if (!points?.length) return null;
  const latest = points.at(-1)!;
  const previous = valueAt(points, latest.time - days * 86400);
  return previous === null ? null : latest.value - previous;
}

function percentageChange(points: Point[] | null, days = 90) {
  if (!points?.length) return null;
  const latest = points.at(-1)!;
  const previous = valueAt(points, latest.time - days * 86400);
  return previous && previous !== 0 ? ((latest.value - previous) / previous) * 100 : null;
}

function trend(change: number | null, threshold: number): Trend {
  if (change === null) return "unavailable";
  if (change > threshold) return "up";
  if (change < -threshold) return "down";
  return "flat";
}

function impactFromChange(change: number | null, favorableDirection: -1 | 1, threshold: number): Impact {
  if (change === null) return "unavailable";
  const favorableChange = change * favorableDirection;
  if (favorableChange > threshold) return "bullish";
  if (favorableChange < -threshold) return "bearish";
  return "neutral";
}

function alignRatio(left: Series | null, right: Series | null): Point[] {
  if (!left || !right) return [];
  const rightByDay = new Map(
    right.points.map((point) => [new Date(point.time * 1000).toISOString().slice(0, 10), point.value]),
  );

  return left.points.flatMap((point) => {
    const day = new Date(point.time * 1000).toISOString().slice(0, 10);
    const denominator = rightByDay.get(day);
    return denominator ? [{ time: point.time, value: point.value / denominator }] : [];
  });
}

function lastYearPoints(points: Point[], endTime = points.at(-1)?.time ?? 0): IndicatorChartPoint[] {
  return points.filter((point) => point.time >= endTime - 365 * 86400 && point.time <= endTime);
}

function lastFiveYearPoints(points: Point[], endTime = points.at(-1)?.time ?? 0): Point[] {
  return points.filter((point) => point.time >= endTime - 5 * 365.25 * 86400 && point.time <= endTime);
}

function lastTenYearPoints(points: Point[], endTime = points.at(-1)?.time ?? 0): IndicatorChartPoint[] {
  return points.filter((point) => point.time >= endTime - 3652 * 86400 && point.time <= endTime);
}

function yearComparison(points: Point[]) {
  const latest = points.at(-1);
  if (!latest) return null;
  const targetTime = latest.time - 365 * 86400;
  const previous = points.findLast((point) => point.time <= targetTime);
  if (!previous || targetTime - previous.time > 10 * 86400 || previous.value === 0) return null;
  return { previous: previous.value, change: ((latest.value - previous.value) / Math.abs(previous.value)) * 100 };
}

function mean(points: Point[]) {
  if (!points.length) return null;
  return points.reduce((total, point) => total + point.value, 0) / points.length;
}

function ratioImpact(current: number | null, average: number | null, favorableWhenAbove: boolean): Impact {
  if (current === null || average === null || average === 0) return "unavailable";
  const difference = (current - average) / average;
  if (difference > 0.05) return favorableWhenAbove ? "bullish" : "bearish";
  if (difference < -0.05) return favorableWhenAbove ? "bearish" : "bullish";
  return "neutral";
}

function number(value: number | null, locale: Locale, digits = 2) {
  if (value === null) return "—";
  return new Intl.NumberFormat(locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function impactLabel(impact: Impact, locale: Locale) {
  return messages[locale].macro.impact[impact];
}

function trendLabel(direction: Trend, locale: Locale) {
  return messages[locale].macro.trend[direction];
}

function hideUnverifiedSampleCard(card: IndicatorCardData, locale: Locale): IndicatorCardData {
  if (card.dataHealth?.kind !== "sample" || !card.dataHealth.rights?.some((rights) => rights.status === "provenance-unverified")) return card;
  const t = messages[locale].macro;
  return { ...card, value: "—", trend: "unavailable", trendLabel: trendLabel("unavailable", locale),
    impact: "unavailable", impactLabel: impactLabel("unavailable", locale), explanation: t.sampleRightsPending,
    previousValue: undefined, yoyChange: undefined, ninetyDayChange: undefined, comparison: undefined,
    score: undefined, severity: undefined, chart: card.chart ? { ...card.chart, points: [] } : undefined };
}

function macroScoreCards(locale: Locale, config: CommodityConfiguration) {
  const t = messages[locale].macro;
  const result = scoreCommodity(config);
  const cards = config.indicators.map((metric, index) => {
    const { current, previous, change: yoy, status: impact } = result.indicators[index];
    const unitLabel = metric.unit[locale];
    const levelInput = metric.scoreMode === "level";
    const seasonalityProfile = metric.id === "gold-seasonality" ? goldSeasonalityProfile
      : metric.id === "silver-seasonality" ? silverSeasonalityProfile : null;
    const currentMonth = new Date().getUTCMonth();
    const currentYear = new Date().getUTCFullYear();
    const monthFormatter = new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US", { month: "short", timeZone: "UTC" });
    const value = (amount: number | null) => amount === null ? "—" : levelInput
      ? `${monthFormatter.format(new Date(Date.UTC(currentYear, currentMonth, 1)))} ${amount > 0 ? "+" : ""}${number(amount, locale, metric.digits)}${unitLabel}`
      : `${metric.prefix}${number(amount, locale, metric.digits)}${unitLabel}`;
    const formatChange = (change: number | null) => change === null ? "—" : `${change > 0 ? "+" : ""}${number(change, locale, metric.changeKind === "points" ? 2 : 1)}${metric.changeKind === "points" ? (locale === "tr" ? " yüzde puan" : " pp") : metric.changeKind === "index-points" ? (locale === "tr" ? " endeks puanı" : locale === "es" ? " puntos de índice" : " index points") : "%"}`;
    const latest = metric.observations?.at(-1);
    const target = latest ? latest.time - 90 * 86400 : 0;
    const prior90 = metric.observations?.findLast((point) => point.time <= target);
    const valid90 = metric.dataHealth?.status === "fresh" && latest && prior90 && target - prior90.time <= 7 * 86400;
    const change90 = valid90 ? metric.changeKind === "percentage" ? prior90.value === 0 ? null : (latest.value - prior90.value) / Math.abs(prior90.value) * 100 : latest.value - prior90.value : null;
    const points = seasonalityProfile ? seasonalityProfile.map((seasonalReturn, month) => ({
      time: Date.UTC(currentYear, month, 1) / 1000,
      value: seasonalReturn,
      label: monthFormatter.format(new Date(Date.UTC(2020, month, 1))),
    })) : metric.observations ? lastTenYearPoints([...metric.observations]).map(({ time, value }) => ({ time, value })) : config.years
      .filter((year) => year >= config.chartStartYear)
      .map((year) => {
        const index = config.years.findIndex((value) => value === year);
        return { time: Date.UTC(year, 6, 1) / 1000, value: metric.values?.[index] ?? NaN, label: String(year) };
      }).filter((point) => finite(point.value));
    const explanation = metric.explanation[locale];
    const exclusion = result.indicators[index].exclusionReason;
    const interpretation = exclusion === "sample" ? t.sampleReferenceInterpretation : exclusion === "unapproved" ? t.unapprovedReferenceInterpretation
      : typeof explanation === "string" ? explanation : explanation[impact];
    return { ...makeCard(locale, config.commodity, metric.id, metric.name[locale], value(current), trend(levelInput ? current : yoy, config.scoreRules.factors[metric.id].trendThreshold), impact, interpretation, {
        previousValue: levelInput ? undefined : value(previous),
        yoyChange: levelInput ? undefined : formatChange(yoy),
        group: metric.tier === 1 ? "tier1" : "tier2",
        severity: levelInput && current !== null ? current < 0 ? t.severity.low : current < 0.5 ? t.seasonalityLevel.neutral : current <= 1 ? t.severity.elevated : t.severity.high : undefined,
        chart: { points, unit: unitLabel, digits: metric.digits, label: levelInput ? t.seasonalityChartDescription : metric.dataHealth?.kind === "sourced" ? t.sourcedHistory : t.lastTenYears, zeroBaseline: levelInput },
        ...(metric.id === "central-bank-purchases" ? {
          chart: {
            points,
            unit: unitLabel,
            digits: metric.digits,
            label: metric.dataHealth?.kind === "sourced" ? t.sourcedHistory : t.lastTenYears,
            zeroBaseline: true,
            series: Object.entries(wgcCentralBankCountryObservations).map(([label, observations]) => ({
              label,
              points: lastTenYearPoints(observations).map(({ time, value }) => ({ time, value })),
            })).filter((series) => series.points.length),
          },
        } : {}),
      }), factorScore: result.indicators[index].score, scoreExclusion: result.indicators[index].exclusionReason, dataHealth: metric.dataHealth,
      modelWeight: result.indicators[index].weight,
      effectiveWeight: result.indicators[index].effectiveWeight,
      weightMultiplier: result.indicators[index].weightMultiplier,
      ninetyDayChange: metric.dataHealth?.kind === "sourced" && metric.dataHealth.frequency === "daily" ? formatChange(change90) : undefined };
  });
  const weightIndicators = config.commodity === "silver"
    ? config.indicators.toSorted((first, second) => {
      const order = (id: string) => id === "industrial-demand" ? -1 : id === "silver-seasonality" ? 1 : 0;
      return order(first.id) - order(second.id);
    })
    : config.indicators;
  const { score, status } = result;
  const classification = score === null ? t.unavailable : score <= 25 ? t.severity.low : score <= 50 ? t.severity.moderate : score <= 75 ? t.severity.elevated : t.severity.high;
  const driverLabel = (driver: (typeof result.indicators)[number]) => ({
    id: driver.id, name: config.indicators.find((indicator) => indicator.id === driver.id)!.name[locale],
    contribution: driver.contribution, weight: driver.effectiveWeight, score: driver.score!,
  });
  const sourcedWeight = result.indicators.reduce((total, item, index) => total + (item.score !== null && config.indicators[index].dataHealth?.kind === "sourced" ? item.weight : 0), 0);
  const sampleWeight = result.coverage - sourcedWeight;
  return {
    cards,
    summary: {
      score,
      coverage: result.coverage,
      effectiveCoverage: result.effectiveCoverage,
      dataMix: { sourcedWeight, sampleWeight, excludedWeight: 100 - result.coverage },
      release: {
        mode: result.policy.mode, minimumCoverage: result.policy.minimumCoverage,
        missingRequired: result.missingRequired.map((id) => config.indicators.find((indicator) => indicator.id === id)!.name[locale]),
        approvedCount: result.policy.approvedIndicators.length,
        referenceSampleWeight: config.indicators.reduce((total, indicator) => total + (indicator.dataHealth?.kind !== "sourced" ? config.weights[indicator.id] : 0), 0),
      },
      status,
      statusLabel: impactLabel(status, locale),
      classification,
      note: (result.policy.mode === "sourced-only" ? t.scoreModelNote : t.macroScoreNote).replace("{count}", String(config.indicators.length)),
      weights: `${t.weightsLabel}: ${weightIndicators.map((indicator) => `${indicator.name[locale]} ${number(config.weights[indicator.id], locale, 0)}%`).join(" · ")}`,
      disclosure: result.policy.mode === "sourced-only" && config.commodity !== "usd" ? t.sourcedOnlyDisclosure : config.disclosure[locale],
      positiveDrivers: result.positiveDrivers.map(driverLabel),
      negativeDrivers: result.negativeDrivers.map(driverLabel),
    },
  };
}

function makeCard(
  locale: Locale,
  subject: string,
  id: string,
  name: string,
  value: string,
  direction: Trend,
  impact: Impact,
  explanation: string,
  extra?: Pick<IndicatorCardData, "previousValue" | "yoyChange" | "group" | "comparison" | "score" | "severity" | "provenance" | "chart" | "dataHealth">,
): IndicatorCardData {
  const t = messages[locale].macro;
  return {
    id,
    name,
    value,
    trend: direction,
    trendLabel: trendLabel(direction, locale),
    impact,
    impactLabel: impactLabel(impact, locale),
    subject: t.onCommodity.replace("{commodity}", getCommodityConfiguration(subject)?.name[locale] ?? subject),
    explanation,
    ...extra,
  };
}

function presentCommodityCard(card: IndicatorCardData, config: CommodityConfiguration, locale: Locale) {
  const research = config.scoringPolicy?.mode === "research";
  const labeled = { ...card, commodityName: config.name[locale],
    ...(config.commodity === "usd" ? { priceRelationshipBenchmark: "usd-index" as const } : {}),
    priceCorrelation: config.priceRelationships?.[card.id] ?? card.priceCorrelation,
    priceRelationshipEvidence: config.priceRelationshipEvidence?.[card.id] ?? card.priceRelationshipEvidence };
  return research ? labeled : hideUnverifiedSampleCard(labeled, locale);
}

function withPriceRelationships(
  config: CommodityConfiguration,
  pricePoints: readonly Point[],
): CommodityConfiguration {
  const relationships: Record<string, number> = {};
  const evidence: Record<string, PriceRelationshipEvidence> = {};
  const usdPriceTimes = config.commodity === "usd" ? new Set(pricePoints.map((point) => point.time)) : null;
  for (const indicator of config.indicators) {
    if (indicator.dataHealth?.kind !== "sourced"
        || indicator.dataHealth.status === "unavailable"
        || (usdPriceTimes && (indicator.id === "dxy" || indicator.dataHealth.status !== "fresh"))
        || !indicator.observations?.length) continue;
    const alignedPrices = config.commodity === "usd" && indicator.id === "yield-gap"
      ? indicator.observations.flatMap((point) => {
        const price = pricePoints.findLast((candidate) => candidate.time <= point.time);
        return price && point.time - price.time <= 7 * 86400 ? [{ time: point.time, value: price.value }] : [];
      }) : pricePoints;
    const matchedTimes = usdPriceTimes ? new Set(alignedPrices.map((point) => point.time)) : null;
    const result = calculatePriceRelationship(
      matchedTimes ? indicator.observations.filter((point) => matchedTimes.has(point.time)) : indicator.observations,
      alignedPrices,
      indicator.changeKind === "percentage" ? "percentage" : "difference",
    );
    if (!result) continue;
    relationships[indicator.id] = result.correlation;
    evidence[indicator.id] = result;
  }
  return { ...config, priceRelationships: relationships, priceRelationshipEvidence: evidence };
}

function withContextPriceRelationships(
  cards: IndicatorCardData[],
  pricePoints: readonly Point[],
): IndicatorCardData[] {
  return cards.map((card) => {
    const mode = card.id.includes("real-rates") || card.id === "stress-index" || card.id === "oil-inventory" || card.id === "oil-curve"
      ? "difference"
      : "percentage";
    const result = calculatePriceRelationship(card.chart?.points ?? [], pricePoints, mode);
    return result ? {
      ...card,
      priceCorrelation: result.correlation,
      priceRelationshipEvidence: result,
    } : card;
  });
}

export function presentCommodityModel(config: CommodityConfiguration, locale: Locale) {
  const localizedConfig = withCommodityLocaleFallbacks(config);
  const result = macroScoreCards(locale, localizedConfig);
  return { ...result, config: localizedConfig, cards: result.cards.map((card) => presentCommodityCard(card, localizedConfig, locale)) };
}

function commodityContext(config: CommodityConfiguration, locale: Locale,
  requestedSources: ReadonlySet<NonNullable<CommodityConfiguration["scoreSources"]>[string]>,
  loadRealYields: typeof getRealYieldSeries) {
  return (async () => {
    if (!config.contextProvider) return { cards: [], source: config.source[locale] };
    const result = await getContextIndicators(config.contextProvider, locale, loadRealYields);
    const contextSources: Record<string, "dxy" | "real-yields"> = { "live-dxy": "dxy", "oil-dxy": "dxy", "live-real-rates": "real-yields" };
    const macroIds = new Set(config.indicators.map(({ id }) => id));
    const cards = result.cards.filter((card) => !requestedSources.has(contextSources[card.id]) && !macroIds.has(card.id));
    return {
      source: result.source,
      cards: cards.map((card) => {
        const spanish = locale === "es" ? spanishContextCards[config.commodity]?.[card.id] : undefined;
        const explanation = spanish && card.explanation !== messages.es.macro.derivedUnavailable
          ? typeof spanish.explanation === "string" ? spanish.explanation : spanish.explanation[card.impact]
          : card.explanation;
        return presentCommodityCard({ ...card, name: spanish?.name ?? card.name, explanation,
          group: "context", dataHealth: card.dataHealth ?? contextDataHealth(card, config.commodity) }, config, locale);
      }),
    };
  })();
}

export function loadCommodityContext(config: CommodityConfiguration, locale: Locale) {
  return commodityContext(config, locale, new Set(Object.values(config.scoreSources ?? {})), getRealYieldSeries);
}

export function loadCommodityModel(config: CommodityConfiguration, locale: Locale) {
  return loadMacroScore(config, locale, new Set(Object.values(config.scoreSources ?? {})), getRealYieldSeries);
}

export function loadCommodityIndicators(config: CommodityConfiguration, locale: Locale) {
  const requestedSources = new Set(Object.values(config.scoreSources ?? {}));
  let realYields: Promise<Series | null> | undefined;
  const loadRealYields = () => realYields ??= getRealYieldSeries();
  const model = loadMacroScore(config, locale, requestedSources, loadRealYields);
  const context = commodityContext(config, locale, requestedSources, loadRealYields);
  return { model, context };
}

export async function getMacroIndicators(config: CommodityConfiguration, locale: Locale) {
  const { model, context } = loadCommodityIndicators(config, locale);
  const [macro, market] = await Promise.all([model, context]);
  return { ...macro, cards: [...macro.cards, ...market.cards], source: market.source };
}

async function loadMacroScore(config: CommodityConfiguration, locale: Locale,
  requestedSources: ReadonlySet<NonNullable<CommodityConfiguration["scoreSources"]>[string]>,
  loadRealYields: typeof getRealYieldSeries) {
  const currentDate = new Date();
  const requestStartedAt = currentDate.getTime() / 1000;
  const monthStart = Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth(), 1) / 1000;
  const activeConfig = config.commodity === "gold" || config.commodity === "silver" ? {
    ...config,
    indicators: config.indicators.map((indicator) => indicator.id === `${config.commodity}-seasonality`
      ? {
        ...indicator,
        currentValue: config.commodity === "gold" ? currentGoldSeasonality(currentDate) : currentSilverSeasonality(currentDate),
        dataHealth: indicator.dataHealth ? { ...indicator.dataHealth, observedAt: monthStart, checkedAt: requestStartedAt } : indicator.dataHealth,
      } : indicator),
  } : config;
  const [dxy, realYields, m2, breakeven, cot, gpr, silverBreakeven, silverCot, copperCot, wtiCot, oilFeeds, copperFeeds, jodiRefinery, market, slv, usdFeeds] = await Promise.all([
    requestedSources.has("dxy") ? getFredSeries("DTWEXBGS") : Promise.resolve(null),
    requestedSources.has("real-yields") ? loadRealYields() : Promise.resolve(null),
    requestedSources.has("m2") ? getFredSeries("M2SL") : Promise.resolve(null),
    requestedSources.has("breakeven-5y") ? getFredSeries("T5YIE") : Promise.resolve(null),
    requestedSources.has("cftc-gold-cot") ? getCftcCotSeries("gold") : Promise.resolve(null),
    requestedSources.has("gpr") ? getGprSeries() : Promise.resolve(null),
    requestedSources.has("breakeven-10y") ? getFredSeries("T10YIE") : Promise.resolve(null),
    requestedSources.has("cftc-silver-cot") ? getCftcCotSeries("silver") : Promise.resolve(null),
    requestedSources.has("cftc-copper-cot") ? getCftcCotSeries("copper") : Promise.resolve(null),
    requestedSources.has("cftc-wti-cot") ? getCftcCotSeries("oil") : Promise.resolve(null),
    [...requestedSources].some((source) => source.startsWith("eia-oil-")) ? getEiaOilFeeds() : Promise.resolve({}),
    [...requestedSources].some((source) => source.startsWith("copper-") || source === "china-pmi") ? getCopperFeeds() : Promise.resolve({}),
    requestedSources.has("jodi-refinery") ? getJodiRefineryFeed() : Promise.resolve(null),
    config.commodity === "usd" ? Promise.resolve(null) : getMarketSeries(config.market.symbol, "1d", "5y"),
    config.commodity === "silver" ? getMarketSeries("SLV", "1d", "5y") : Promise.resolve(null),
    requestedSources.has("usd-yield-gap") || requestedSources.has("cftc-usd-cot")
      ? Promise.all([
        readUsdContextSeries("IRLTLT01USM156N"), readUsdContextSeries("IRLTLT01DEM156N"),
        readUsdContextSeries(cftcUsdCotDefinition.seriesId),
      ]) : Promise.resolve(null),
  ]);
  const checkedAt = Date.now() / 1000;
  const hydrationConfig = config.commodity === "gold" || config.commodity === "silver" ? {
    ...activeConfig,
    indicators: activeConfig.indicators.map((indicator) => indicator.id === `${config.commodity}-seasonality` && indicator.dataHealth
      ? { ...indicator, dataHealth: { ...indicator.dataHealth, checkedAt } } : indicator),
  } : activeConfig;
  const resolvedConfig = hydrateCommodityObservations(hydrationConfig, {
    ...oilFeeds,
    ...copperFeeds,
    "jodi-refinery": jodiRefinery,
    dxy: dxy?.points ?? null,
    "real-yields": realYields?.points ?? null,
    m2: m2?.points ?? null,
    "breakeven-5y": breakeven?.points ?? null,
    "wgc-central-bank": wgcObservationFeeds["wgc-central-bank"],
    "wgc-etf-holdings": wgcObservationFeeds["wgc-etf-holdings"],
    "silver-industrial-demand": silverIndustrialFeed,
    "silver-solar-demand": silverSolarFeed,
    "silver-mine-supply": silverMineFeed,
    "silver-etp-holdings": silverEtpFeed,
    "breakeven-10y": silverBreakeven?.points ?? null,
    "cftc-silver-cot": silverCot?.points ?? null,
    "cftc-copper-cot": copperCot?.points ?? null,
    "cftc-gold-cot": cot?.points ?? null,
    "cftc-wti-cot": wtiCot?.points ?? null,
    gpr: gpr?.points ?? null,
    "usd-yield-gap": usdFeeds ? usdYieldGapObservations(usdFeeds[0]?.points ?? [], usdFeeds[1]?.points ?? [], checkedAt) : null,
    "cftc-usd-cot": usdFeeds?.[2]?.points ?? null,
  }, checkedAt,
    { "real-yields": realYields ?? {}, m2: m2 ?? {}, "breakeven-5y": breakeven ?? {}, "breakeven-10y": silverBreakeven ?? {} });
  const calculationConfig = config.commodity === "silver"
    ? (() => {
      const estimate = estimateEtfHoldings(silverEtpFeed, slv?.points ?? []);
      const officialAnchor = silverEtpFeed.at(-1);
      if (!estimate || !officialAnchor || !slv?.points.length) return resolvedConfig;
      const slvLatest = slv.points.at(-1);
      if (!slvLatest
        || !annualPeriodIsRecent(officialAnchor, checkedAt, 16)
        || checkedAt - slvLatest.time > 10 * 86400
        || !getSourceRights("silver-institute", silverEtpSeriesId).allowed
        || !getSourceRights("yahoo").allowed) return resolvedConfig;
      return {
        ...resolvedConfig,
        indicators: resolvedConfig.indicators.map((indicator) => indicator.id === "etf-holdings"
          ? {
            ...indicator,
            observations: estimate.points.map((point) => ({
              time: point.time,
              value: point.value,
              reportingPeriod: {
                start: new Date(point.time * 1000).toISOString().slice(0, 10),
                end: new Date(point.time * 1000).toISOString().slice(0, 10),
                label: new Date(point.time * 1000).toISOString().slice(0, 10),
                frequency: "weekly" as const,
              },
            })),
            dataHealth: {
              kind: "sourced" as const,
              status: "fresh" as const,
              source: "Silver Survey year-end ETP holdings adjusted by SLV",
              frequency: "weekly" as const,
              observedAt: estimate.current.time,
              checkedAt,
              maxAgeDays: 10,
              dependencies: [
                { id: "silver-etp-holdings", source: "The Silver Institute / Metals Focus", observedAt: officialAnchor.time, status: "fresh" as const, maxAgeDays: 488 },
                { id: "SLV", source: "Yahoo Finance", observedAt: slvLatest.time, status: "fresh" as const, maxAgeDays: 10 },
              ],
            },
          }
          : indicator),
      };
    })()
    : resolvedConfig;
  const latestDollar = dxy?.points.at(-1);
  const dollarFresh = latestDollar && checkedAt >= latestDollar.time && checkedAt - latestDollar.time <= 14 * 86400;
  const pricePoints = config.commodity === "usd" ? (dollarFresh ? dxy?.points ?? [] : []) : market?.points ?? [];
  return presentCommodityModel(withPriceRelationships(calculationConfig, pricePoints), locale);
}

function contextDataHealth(card: IndicatorCardData, commodity: string): IndicatorDataHealth {
  const checkedAt = Date.now() / 1000;
  const realRates = card.id.includes("real-rates");
  const inventory = card.id === "oil-inventory";
  const frequency = inventory ? "weekly" : realRates || commodity === "oil" ? "daily" : "weekly";
  const maxAgeDays = inventory || realRates ? 14 : frequency === "daily" ? 5 : 10;
  const observedAt = card.chart?.points.at(-1)?.time ?? null;
  const rights = inventory ? getSourceRights("eia") : realRates ? getSourceRights("fred", "DFII10") : commodity === "gold" ? getSourceRights("public-domain") : getSourceRights("yahoo");
  return {
    kind: "sourced", frequency, observedAt, checkedAt, maxAgeDays,
    source: realRates ? "FRED / U.S. Treasury · DFII10" : inventory ? "U.S. Energy Information Administration · WCESTUS1" : card.id === "stress-index" ? "Derived · Yahoo Finance / FRED" : "Yahoo Finance",
    url: realRates ? "https://fred.stlouisfed.org/series/DFII10" : inventory ? "https://www.eia.gov/petroleum/supply/weekly/" : "https://finance.yahoo.com/",
    status: !rights.allowed || observedAt === null ? "unavailable" : checkedAt - observedAt > maxAgeDays * 86400 ? "stale" : "fresh",
    rights: [rights.disclosure],
  };
}

function quoteDependency(id: string, source: string, series: Series | null, maxAgeDays: number): DerivedDependency {
  const time = series?.currentTime ?? series?.points.at(-1)?.time;
  return { id, source, maxAgeDays, points: series && time !== undefined ? [{ time, value: series.current }] : [] };
}

function protectDerivedCard(card: IndicatorCardData, inputs: readonly DerivedDependency[], locale: Locale): IndicatorCardData {
  const baseHealth = card.dataHealth ?? derivedDataHealth([...inputs, {
    id: "matched-history", source: "Aligned historical observations", points: card.chart?.points ?? [],
    maxAgeDays: Math.min(...inputs.map((input) => input.maxAgeDays)),
  }]);
  const rights = [...new Map(inputs.flatMap((input) => input.source.includes("Yahoo Finance") ? [getSourceRights("yahoo").disclosure]
    : input.source.includes("FRED") ? [getSourceRights("fred", "DFII10").disclosure] : []).map((item) => [item.termsUrl, item])).values()];
  const blocked = inputs.some((input) => input.source.includes("Yahoo Finance") && !getSourceRights("yahoo").allowed
    || input.source.includes("FRED") && !getSourceRights("fred", "DFII10").allowed);
  const health = { ...baseHealth, rights, ...(blocked ? { status: "unavailable" as const } : {}) };
  if (health.status === "fresh") return { ...card, dataHealth: health };
  return { ...card, value: "—", trend: "unavailable", trendLabel: trendLabel("unavailable", locale), impact: "unavailable",
    impactLabel: impactLabel("unavailable", locale), explanation: messages[locale].macro.derivedUnavailable,
    previousValue: undefined, yoyChange: undefined, score: undefined, severity: undefined, dataHealth: health };
}

async function chinaPremiumCard(locale: Locale, commodity: "gold" | "silver"): Promise<IndicatorCardData> {
  const source = await loadChinaPremium(commodity);
  const health = chinaPremiumHealth(commodity, source);
  const latest = source.points.at(-1);
  const change = periodChange(source.points, 90);
  const threshold = commodity === "gold" ? 5 : 0.5;
  const available = health.status === "fresh" && latest;
  const unit = " USD/oz";
  const digits = 2;
  const label = commodity === "gold"
    ? locale === "tr" ? "Çin Altın Primi" : "China Gold Premium"
    : locale === "tr" ? "Çin Gümüş Primi" : "China Silver Premium";
  const value = available
    ? `${latest.value > 0 ? "+" : latest.value < 0 ? "−" : ""}$${number(Math.abs(latest.value), locale, digits)}/oz`
    : "—";
  const explanation = locale === "tr"
    ? `SGE ${commodity === "gold" ? "Au99.99" : "Ag(T+D)"} kapanışı ile aynı günkü Yahoo ${commodity === "gold" ? "GC=F" : "SI=F"} kapanışı arasındaki fark, aynı günkü USDCNY kuru kullanılarak troy ons başına ABD dolarına çevrilir. Bu, resmi LBMA primi değil, Yahoo karşılaştırmalı göstergesidir.`
    : `The SGE ${commodity === "gold" ? "Au99.99" : "Ag(T+D)"} close minus the same-day Yahoo ${commodity === "gold" ? "GC=F" : "SI=F"} close, converted with the same-day USDCNY rate to U.S. dollars per troy ounce. This is a Yahoo-benchmark proxy, not an official LBMA premium.`;
  return makeCard(locale, commodity, `china-${commodity}-premium`, label, value,
    available ? trend(change, threshold) : "unavailable",
    available ? impactFromChange(change, 1, threshold) : "unavailable",
    explanation, {
      group: "context",
      comparison: {
        label: messages[locale].macro.ninetyDayChange,
        value: change === null ? "—" : `${change > 0 ? "+" : change < 0 ? "−" : ""}$${number(Math.abs(change), locale, digits)}/oz`,
      },
      dataHealth: health,
      provenance: `${source.method}; snapshot generated ${new Date(source.generatedAt * 1000).toISOString().slice(0, 10)}`,
      chart: {
        points: available ? lastYearPoints([...source.points]) : [],
        unit,
        digits,
        label: locale === "tr" ? "Günlük prim · son yıl" : locale === "es" ? "Prima diaria · último año" : "Daily premium · last year",
        zeroBaseline: true,
      },
    });
}

async function getUsdContextIndicators(locale: Locale) {
  const [series, dollar, usYields, germanYields, positioning] = await Promise.all([
    getGprSeries(), getFredSeries("DTWEXBGS"), readUsdContextSeries("IRLTLT01USM156N"),
    readUsdContextSeries("IRLTLT01DEM156N"), readUsdContextSeries(cftcUsdCotDefinition.seriesId),
  ]);
  const checkedAt = Date.now() / 1000;
  const latest = series?.points.at(-1);
  const latestDollar = dollar?.points.at(-1);
  const rights = getSourceRights("gpr", gprSeriesId);
  const fresh = latest !== undefined && checkedAt >= latest.time && checkedAt - latest.time <= 7 * 86400;
  const dollarFresh = latestDollar !== undefined && checkedAt >= latestDollar.time && checkedAt - latestDollar.time <= 14 * 86400;
  const change = percentageChange(series?.points ?? null);
  const t = messages[locale].macro;
  const card = makeCard(
    locale,
    "usd",
    "usd-gpr-context",
    t.usdGprContextName,
    fresh && latest ? `${number(latest.value, locale, 1)} ${t.indexPoints}` : "—",
    fresh ? trend(change, 10) : "unavailable",
    fresh ? "neutral" : "unavailable",
    t.usdGprContextExplanation,
    {
      group: "context",
      chart: {
        points: fresh && series ? lastYearPoints(series.points) : [],
        unit: t.indexPoints,
        digits: 1,
        label: t.lastYear,
        zeroBaseline: false,
      },
      dataHealth: {
        kind: "sourced",
        status: !rights.allowed || !latest ? "unavailable" : fresh ? "fresh" : "stale",
        source: "Caldara and Iacoviello · Daily Recent GPR (CC BY 4.0)",
        url: gprSourceUrl,
        frequency: "daily",
        observedAt: latest?.time ?? null,
        checkedAt,
        maxAgeDays: 7,
        freshnessBasis: "observation-age",
        rights: [rights.disclosure],
      },
    },
  );
  const pricePoints = dollarFresh ? dollar?.points ?? [] : [];
  const priceTimes = new Set(pricePoints.map((point) => point.time));
  const relationship = fresh
    ? calculatePriceRelationship((card.chart?.points ?? []).filter((point) => priceTimes.has(point.time)), pricePoints, "percentage")
    : null;
  const usRights = getSourceRights("fred", "IRLTLT01USM156N");
  const germanRights = getSourceRights("fred", "IRLTLT01DEM156N");
  const positionRights = getSourceRights("cftc", cftcUsdCotDefinition.seriesId);
  const spreads = usdYieldGapObservations(usYields?.points ?? [], germanYields?.points ?? [], checkedAt)
    .map(({ time, value, reportingPeriod }) => ({ time, value, reportingPeriod }));
  const latestSpread = spreads.at(-1);
  const spreadFresh = latestSpread !== undefined && monthlyPeriodIsRecent(latestSpread, checkedAt, 2);
  const spreadChange = spreadFresh ? periodChange(spreads) : null;
  const usRetrieved = usYields?.points.at(-1)?.provenance?.retrievedAt;
  const germanRetrieved = germanYields?.points.at(-1)?.provenance?.retrievedAt;
  const retrievedDates = [usRetrieved, germanRetrieved].filter((value): value is number => typeof value === "number" && Number.isFinite(value))
    .map((value) => new Date(value * 1000).toISOString().slice(0, 10));
  const yieldSource = retrievedDates.length
    ? `OECD (${retrievedDates[0].slice(0, 4)}), Main Economic Indicators, via FRED (IRLTLT01USM156N; IRLTLT01DEM156N), accessed ${retrievedDates.join(" / ")}`
    : "OECD · Main Economic Indicators, via FRED (IRLTLT01USM156N; IRLTLT01DEM156N)";
  const spreadCard = makeCard(locale, "usd", "usd-yield-gap", t.usdYieldGapName,
    spreadFresh ? `${number(latestSpread.value, locale, 2)} pp` : "—",
    trend(spreadChange, 0.1), spreadFresh ? "neutral" : "unavailable", t.usdYieldGapExplanation, {
      group: "context",
      chart: { points: spreadFresh ? lastYearPoints(spreads) : [], unit: " pp", digits: 2, label: t.usdMonthlyAverage, zeroBaseline: true },
      dataHealth: {
        kind: "sourced", status: !latestSpread ? "unavailable" : spreadFresh ? "fresh" : "stale",
        source: yieldSource,
        url: "https://data-explorer.oecd.org/",
        frequency: "monthly", observedAt: latestSpread?.time ?? null, checkedAt, maxLagMonths: 2,
        reportingPeriod: latestSpread?.reportingPeriod, freshnessBasis: "reporting-lag",
        rights: [usRights.disclosure, germanRights.disclosure],
      },
    });
  const positionLatest = positioning?.points.at(-1);
  const positionFresh = positionLatest !== undefined && checkedAt >= positionLatest.time && checkedAt - positionLatest.time <= 14 * 86400;
  const positionChange = positionFresh ? periodChange(positioning?.points ?? null) : null;
  const positionCard = makeCard(locale, "usd", "usd-cftc-position", t.usdPositionName,
    positionFresh ? `${number(positionLatest.value, locale, 1)}${t.usdPositionUnit}` : "—",
    trend(positionChange, 1), positionFresh ? "neutral" : "unavailable", t.usdPositionExplanation, {
      group: "context",
      chart: { points: positionFresh ? lastYearPoints(positioning?.points ?? []).map(({ time, value, reportingPeriod }) => ({ time, value, reportingPeriod })) : [], unit: t.usdPositionUnit, digits: 1, label: t.usdWeeklyHistory, zeroBaseline: true },
      dataHealth: {
        kind: "sourced", status: !positionLatest ? "unavailable" : positionFresh ? "fresh" : "stale",
        source: "CFTC · Traders in Financial Futures, ICE U.S. Dollar Index, leveraged money",
        url: cftcUsdCotDefinition.sourceUrl, frequency: "twice-weekly", observedAt: positionLatest?.time ?? null,
        checkedAt, maxAgeDays: 14, freshnessBasis: "observation-age", rights: [positionRights.disclosure],
      },
    });
  const monthlyPrices = (spreadCard.chart?.points ?? []).flatMap((point) => {
    const price = pricePoints.findLast((candidate) => candidate.time <= point.time);
    return price && point.time - price.time <= 7 * 86400 ? [{ time: point.time, value: price.value }] : [];
  });
  const monthlyTimes = new Set(monthlyPrices.map((point) => point.time));
  const spreadRelationship = calculatePriceRelationship(
    (spreadCard.chart?.points ?? []).filter((point) => monthlyTimes.has(point.time)), monthlyPrices, "difference",
  );
  const positionRelationship = calculatePriceRelationship(
    (positionCard.chart?.points ?? []).filter((point) => priceTimes.has(point.time)), pricePoints, "difference",
  );
  const economics = await getUsdEconomicIndicators(locale);
  return {
    cards: [
      relationship ? { ...card, priceCorrelation: relationship.correlation, priceRelationshipEvidence: relationship } : card,
      spreadRelationship ? { ...spreadCard, priceCorrelation: spreadRelationship.correlation, priceRelationshipEvidence: spreadRelationship } : spreadCard,
      positionRelationship ? { ...positionCard, priceCorrelation: positionRelationship.correlation, priceRelationshipEvidence: positionRelationship } : positionCard,
      ...economics,
    ],
    source: t.usdSource,
  };
}

const cachedUsdEconomicIndicators = unstable_cache(
  async ({ locale }: { locale: Locale; rightsKey: string; month: string; deployment: string }) => loadUsdEconomicIndicators(locale),
  ["usd-economic-context-v1"],
  { tags: ["market-data"], revalidate: 86400 },
);

function getUsdEconomicIndicators(locale: Locale) {
  return cachedUsdEconomicIndicators({
    locale,
    rightsKey: `${process.env.USD_CONTEXT_STORAGE_PERMITTED === "true"}:${usdEconomicSeriesIds.map((id) => getSourceRights("fred", id).allowed).join(",")}`,
    month: new Date().toISOString().slice(0, 7),
    deployment: process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
  });
}

async function loadUsdEconomicIndicators(locale: Locale): Promise<IndicatorCardData[]> {
  const stored = await Promise.all(usdEconomicSeriesIds.map((id, index) => {
    const partner = usdEconomicSeriesIds[index % 2 === 0 ? index + 1 : index - 1];
    return getSourceRights("fred", partner).allowed ? readUsdContextSeries(id) : Promise.resolve(null);
  }));
  const t = messages[locale].macro;
  const checkedAt = Date.now() / 1000;
  const points = (index: number) => {
    const definition = fredSeriesDefinitions[usdEconomicSeriesIds[index]];
    return (stored[index]?.points ?? []).filter((point) => availableObservation(point, checkedAt)
      && point.reportingPeriod?.frequency === definition.frequency
      && point.provenance?.seriesId === definition.seriesId
      && point.provenance.normalizedUnit === definition.normalizedUnit
      && point.provenance.measurement === definition.measurement);
  };
  const definitions = [
    { id: "usd-growth-gap", name: t.usdGrowthGapName, explanation: t.usdGrowthGapExplanation, left: 0, right: 1, mode: "yoy" as const },
    { id: "usd-inflation-gap", name: t.usdInflationGapName, explanation: t.usdInflationGapExplanation, left: 2, right: 3, mode: "yoy" as const },
    { id: "usd-policy-gap", name: t.usdPolicyGapName, explanation: t.usdPolicyGapExplanation, left: 4, right: 5, mode: "level" as const },
  ];
  return definitions.map((definition) => {
    const history = usdEconomicGapObservations(points(definition.left), points(definition.right), definition.mode, checkedAt);
    const latest = history.at(-1);
    const quarterly = definition.id === "usd-growth-gap";
    const sourceIds = [usdEconomicSeriesIds[definition.left], usdEconomicSeriesIds[definition.right]];
    const rights = sourceIds.map((id) => getSourceRights("fred", id));
    const start = latest?.reportingPeriod?.start;
    const lag = start ? (new Date().getUTCFullYear() - Number(start.slice(0, 4))) * 12 + new Date().getUTCMonth() - Number(start.slice(5, 7)) + 1 : Infinity;
    const fresh = latest !== undefined && lag >= 1 && lag <= (quarterly ? 6 : 2);
    const allowed = rights.every((item) => item.allowed);
    const status = !latest || !allowed ? "unavailable" : fresh ? "fresh" : "stale";
    return makeCard(locale, "usd", definition.id, definition.name,
      status === "fresh" ? `${number(latest!.value, locale, 2)} pp` : "—",
      status === "fresh" ? trend(periodChange(history), 0.1) : "unavailable",
      status === "fresh" ? "neutral" : "unavailable", definition.explanation, {
        group: "context",
        chart: { points: status === "fresh" ? lastYearPoints(history) : [], unit: " pp", digits: 2, label: t.sourcedHistory, zeroBaseline: true },
        dataHealth: {
          kind: "sourced", status, source: `${quarterly ? "BEA / Eurostat" : definition.id === "usd-inflation-gap" ? "BLS / Eurostat" : "Federal Reserve / ECB"} via FRED · ${sourceIds.join("; ")}`,
          url: `https://fred.stlouisfed.org/series/${sourceIds[1]}`,
          frequency: quarterly ? "quarterly" : "monthly", observedAt: latest?.time ?? null, checkedAt,
          reportingPeriod: latest?.reportingPeriod, maxLagMonths: quarterly ? 6 : 2, freshnessBasis: "reporting-lag",
          rights: rights.map((item) => item.disclosure),
        },
      });
  });
}

async function getContextIndicators(metal: "gold" | "silver" | "copper" | "oil" | "usd", locale: Locale, loadRealYields: typeof getRealYieldSeries) {
  const t = messages[locale].macro;
  if (metal === "usd") return getUsdContextIndicators(locale);
  if (metal === "oil") return getOilIndicators(locale);
  const historyRange = metal === "gold" ? "10y" : "5y";
  const [dollar, gold, silver, oil, sp500, realYields, copper, chinaPmi, gld, slv] = await Promise.all([
    getMarketSeries("DX-Y.NYB", "1wk", historyRange),
    getMarketSeries("GC=F", "1wk", historyRange),
    metal === "copper" ? Promise.resolve(null) : getMarketSeries("SI=F", "1wk", historyRange),
    metal === "copper" ? Promise.resolve(null) : getMarketSeries("CL=F", "1wk", historyRange),
    metal === "copper" ? Promise.resolve(null) : getMarketSeries("^GSPC", "1wk", historyRange),
    loadRealYields(),
    metal === "copper" ? getMarketSeries("HG=F") : Promise.resolve(null),
    metal === "silver" ? getChinaPmiFeed() : Promise.resolve(null),
    metal === "gold" ? getMarketSeries("GLD", "1wk", "1y") : Promise.resolve(null),
    metal === "silver" ? getMarketSeries("SLV", "1wk", "1y") : Promise.resolve(null),
  ]);

  const dollarChange = percentageChange(dollar?.points ?? null);
  const realYieldChange = periodChange(realYields?.points ?? null);
  const dollarImpact = impactFromChange(dollarChange, -1, 0.75);
  const realYieldImpact = impactFromChange(realYieldChange, -1, 0.1);
  const quoteInputs = {
    gold: quoteDependency("gold", "Yahoo Finance · GC=F", gold, 10),
    silver: quoteDependency("silver", "Yahoo Finance · SI=F", silver, 10),
    oil: quoteDependency("oil", "Yahoo Finance · CL=F", oil, 10),
    sp500: quoteDependency("sp500", "Yahoo Finance · ^GSPC", sp500, 10),
    copper: quoteDependency("copper", "Yahoo Finance · HG=F", copper, 10),
  };
  const ratioInputs: Record<string, DerivedDependency[]> = {
    "gold-sp": [quoteInputs.gold, quoteInputs.sp500, quoteSessionDependency(gold, sp500)],
    "gold-oil": [quoteInputs.gold, quoteInputs.oil, quoteSessionDependency(gold, oil)],
    "gold-silver": [quoteInputs.gold, quoteInputs.silver, quoteSessionDependency(gold, silver)],
    "copper-gold": [quoteInputs.copper, quoteInputs.gold, quoteSessionDependency(copper, gold)],
  };

  if (metal === "copper") {
    const copperChange = percentageChange(copper?.points ?? null);
    const copperHistory = alignRatio(copper, gold);
    const copperGoldAverage = mean(copperHistory);
    const copperGoldCurrent = copper && gold && gold.current > 0 ? copper.current / gold.current : null;
    const copperImpact = impactFromChange(copperChange, 1, 1);
    const relativeImpact = ratioImpact(copperGoldCurrent, copperGoldAverage, true);
    const chartLabel = t.lastYear;

    return {
      cards: withContextPriceRelationships([
        makeCard(locale, metal, "copper-price", t.names.copperPrice, copper ? `$${number(copper.current, locale)}/lb` : "—", trend(copperChange, 1), copperImpact, t.explanations.copperPrice[copperImpact], { group: "context", chart: { points: lastYearPoints(copper?.points ?? []), unit: " USD/lb", digits: 3, label: chartLabel, zeroBaseline: false } }),
        makeCard(locale, metal, "live-real-rates", t.names.realRates, realYields ? `${number(realYields.current, locale)}%` : "—", trend(realYieldChange, 0.1), realYieldImpact, t.explanations.copperRates[realYieldImpact], { group: "context", chart: { points: lastYearPoints(realYields?.points ?? []), unit: "%", digits: 2, axisDigits: 1, label: chartLabel, zeroBaseline: false } }),
        makeCard(locale, metal, "live-dxy", t.names.dxy, dollar ? number(dollar.current, locale) : "—", trend(dollarChange, 0.75), dollarImpact, t.explanations.copperDxy[dollarImpact], { group: "context", chart: { points: lastYearPoints(dollar?.points ?? []), unit: "", digits: 0, label: chartLabel, zeroBaseline: false } }),
        makeCard(locale, metal, "copper-gold", t.names.copperGold, copperGoldCurrent === null ? "—" : number(copperGoldCurrent, locale, 5), trend(percentageChange(copperHistory), 1), relativeImpact, t.explanations.copperGold[relativeImpact], {
          group: "context",
          comparison: { label: t.fiveYearAverage, value: copperGoldAverage === null ? "—" : number(copperGoldAverage, locale, 5) },
          chart: { points: lastYearPoints(copperHistory), unit: "", digits: 5, label: chartLabel, zeroBaseline: false },
        }),
      ].map((card) => ratioInputs[card.id] ? protectDerivedCard(card, ratioInputs[card.id], locale) : card), copper?.points ?? []),
      source: t.copperSource,
    };
  }

  const goldSpHistory = alignRatio(gold, sp500);
  const goldOilHistory = alignRatio(gold, oil);
  const goldSilverHistory = alignRatio(gold, silver);
  const goldSpAverage = mean(lastFiveYearPoints(goldSpHistory));
  const goldOilAverage = mean(lastFiveYearPoints(goldOilHistory));
  const goldSilverAverage = mean(goldSilverHistory);
  const goldSpCurrent = currentRatio(gold, sp500);
  const goldOilCurrent = currentRatio(gold, oil);
  const goldSilverCurrent = currentRatio(gold, silver);
  const stressInputs: DerivedDependency[] = [
    { id: "gold", source: "Yahoo Finance · GC=F", points: gold?.points ?? [], maxAgeDays: 10 },
    { id: "dxy", source: "Yahoo Finance · DX-Y.NYB", points: dollar?.points ?? [], maxAgeDays: 10 },
    { id: "real-rates", source: "FRED / U.S. Treasury · DFII10", points: realYields?.points ?? [], maxAgeDays: 14 },
  ];
  const stressState = currentStressIndex(stressInputs);
  const score = stressState.score;
  const previousStress = stressState.asOf === null ? null : stressIndexAt(stressInputs, stressState.asOf - 90 * 86400);
  const scoreTrend = score === null || previousStress === null ? "unavailable" : trend(score - previousStress, 4);
  const goldChart = lastYearPoints(gold?.points ?? []);
  const dollarChart = lastYearPoints(dollar?.points ?? []);
  const realRateChart = lastYearPoints(realYields?.points ?? []);
  const goldSpChart = metal === "gold" ? lastTenYearPoints(goldSpHistory) : lastYearPoints(goldSpHistory);
  const goldOilChart = metal === "gold" ? lastTenYearPoints(goldOilHistory) : lastYearPoints(goldOilHistory);
  const goldSilverChart = metal === "gold" ? lastTenYearPoints(goldSilverHistory) : lastYearPoints(goldSilverHistory);
  const ratioChartLabel = metal === "gold" ? t.lastTenYearsWeekly : t.lastYear;
  const stressChart: IndicatorChartPoint[] = goldChart.filter((point) => point.time <= stressState.health.checkedAt).flatMap(({ time }) => {
    const value = stressIndexAt(stressInputs, time);
    return value === null ? [] : [{ time, value }];
  });
  const severity = score === null
    ? t.unavailable
    : score <= 25
      ? t.severity.low
      : score <= 50
        ? t.severity.moderate
        : score <= 75
          ? t.severity.elevated
          : t.severity.high;
  const stressImpact: Impact = score === null ? "unavailable" : score >= 65 ? "bullish" : score <= 35 ? "bearish" : "neutral";
  const direction = metal === "gold" ? "gold" : "silver";
  const marketTrend = dollarChange === null ? "unavailable" : trend(dollarChange, 0.75);
  const realTrend = trend(realYieldChange, 0.1);
  const chartLabel = t.lastYear;
  const dxyCard = makeCard(locale, direction, "dxy", t.names.dxy, dollar ? number(dollar.current, locale) : "—", marketTrend, dollarImpact, t.explanations.dxy[dollarImpact], { chart: { points: dollarChart, unit: "", digits: 0, label: chartLabel, zeroBaseline: false } });
  const realRateCard = makeCard(locale, direction, "real-rates", t.names.realRates, realYields ? `${number(realYields.current, locale)}%` : "—", realTrend, realYieldImpact, t.explanations.realRates[realYieldImpact], { chart: { points: realRateChart, unit: "%", digits: 2, axisDigits: 1, label: chartLabel, zeroBaseline: false } });
  const stressCard = makeCard(
    locale,
    direction,
    "stress-index",
    t.names.stress,
    score === null ? "—" : `${score}/100`,
    scoreTrend,
    stressImpact,
    score === null ? t.derivedUnavailable : t.explanations.stress,
    { score: score ?? undefined, severity, dataHealth: { ...stressState.health, rights: [getSourceRights("yahoo").disclosure, getSourceRights("fred", "DFII10").disclosure] }, chart: { points: lastYearPoints(stressChart), unit: "", digits: 0, label: chartLabel, zeroBaseline: true } },
  );

  if (metal === "silver") {
    const pmi = chinaPmi?.at(-1);
    const previousMonth = pmi?.reportingPeriod
      ? new Date(`${pmi.reportingPeriod.start}T00:00:00Z`) : null;
    previousMonth?.setUTCMonth(previousMonth.getUTCMonth() - 1);
    const pmiPrevious = previousMonth ? chinaPmi?.findLast((point) =>
      point.reportingPeriod?.start === previousMonth.toISOString().slice(0, 10)) : undefined;
    const pmiChange = pmi && pmiPrevious ? pmi.value - pmiPrevious.value : null;
    const pmiImpact = impactFromChange(pmiChange, 1, 0.5);
    const checkedAt = Date.now() / 1000;
    const pmiFresh = pmi ? monthlyPeriodIsRecent(pmi, checkedAt, 2) : false;
    const pmiExplanation = locale === "tr"
      ? "Çin imalat PMI aylık bir gümüş endüstriyel talep göstergesidir; fiziksel küresel gümüş tüketimi, ons cinsinden talep veya tahmin değildir."
      : "China manufacturing PMI is a monthly silver industrial-demand proxy; it is not physical global silver consumption, demand in ounces, or an estimate of the annual survey value.";
    const pmiHealth: IndicatorDataHealth = {
      kind: "sourced",
      status: pmiFresh ? "fresh" : "unavailable",
      source: "National Bureau of Statistics of China / CFLP · manufacturing PMI",
      url: pmi?.provenance?.sourceUrl,
      frequency: "monthly",
      observedAt: pmi?.time ?? null,
      checkedAt,
      maxLagMonths: 2,
      reportingPeriod: pmi?.reportingPeriod,
      provenance: pmi?.provenance,
      rights: [getSourceRights("nbs").disclosure],
      freshnessBasis: "reporting-lag",
    };
    const silverImpact = ratioImpact(goldSilverCurrent, goldSilverAverage, true);
    const ratioYear = yearComparison(goldSilverHistory);
    const silverEtpEstimate = estimateEtfHoldings(silverEtpFeed, slv?.points ?? []);
    const silverEtpAnchor = silverEtpFeed.at(-1);
    const silverEtpFresh = Boolean(silverEtpAnchor
      && annualPeriodIsRecent(silverEtpAnchor, checkedAt, 16)
      && slv?.points.length
      && checkedAt - slv.points.at(-1)!.time <= 10 * 86400
      && getSourceRights("silver-institute", silverEtpSeriesId).allowed
      && getSourceRights("yahoo").allowed);
    const silverEtpChange = silverEtpEstimate && silverEtpEstimate.points.length > 1
      ? (silverEtpEstimate.current.value / silverEtpEstimate.points[0].value - 1) * 100
      : null;
    const silverEtpImpact = impactFromChange(silverEtpChange, 1, 1);
    return {
      cards: withContextPriceRelationships([
        await chinaPremiumCard(locale, "silver"),
        makeCard(locale, direction, "silver-etp-weekly-estimate",
          locale === "tr" ? "Haftalık gümüş ETP varlık tahmini (SLV ayarlı)" : "Weekly silver ETP holdings estimate (SLV-adjusted)",
          silverEtpFresh && silverEtpEstimate ? `${number(silverEtpEstimate.current.value, locale, 0)} Moz` : "—",
          silverEtpFresh ? trend(silverEtpChange, 1) : "unavailable",
          silverEtpFresh ? silverEtpImpact : "unavailable",
          locale === "tr"
            ? "Son resmi global yıl sonu Silver Survey ETP varlığı SLV fiyatının dayanak tarihinden sonraki yüzdesel hareketiyle ayarlanır. Bu fiziksel varlık verisi değildir ve resmi yıllık serinin veya makro puanın yerine geçmez."
            : "The latest official global year-end Silver Survey ETP holdings value is adjusted by SLV's percentage move since the anchor date. This is not physical holdings data and does not replace the official annual series or macro score.",
          {
            group: "context",
            previousValue: silverEtpEstimate
              ? `${number(silverEtpEstimate.officialAnchor.value, locale, 0)} Moz`
              : undefined,
            comparison: {
              label: locale === "tr" ? "Resmi dayanak değişimi" : locale === "es" ? "Variación desde la referencia oficial" : "Change from official anchor",
              value: silverEtpChange === null ? "—" : `${silverEtpChange > 0 ? "+" : ""}${number(silverEtpChange, locale, 1)}%`,
            },
            dataHealth: {
              kind: "sourced",
              status: silverEtpFresh && silverEtpEstimate ? "fresh" : "unavailable",
              source: "Derived estimate · World Silver Survey anchor / SLV price",
              url: silverEtpAnchor?.provenance?.sourceUrl,
              frequency: "weekly",
              observedAt: silverEtpEstimate?.current.time ?? null,
              checkedAt,
              maxAgeDays: 10,
              reportingPeriod: silverEtpAnchor?.reportingPeriod,
              rights: [getSourceRights("silver-institute", silverEtpSeriesId).disclosure, getSourceRights("yahoo").disclosure],
              freshnessBasis: "derived-estimate",
            },
            provenance: silverEtpEstimate
              ? `World Silver Survey global ETP anchor ${silverEtpAnchor?.reportingPeriod?.label ?? "latest"}; SLV weekly price proxy`
              : "World Silver Survey global ETP anchor / SLV proxy unavailable",
            chart: {
              points: silverEtpFresh && silverEtpEstimate ? silverEtpEstimate.points : [],
              unit: " Moz",
              digits: 0,
              label: locale === "tr" ? "Haftalık tahmin" : locale === "es" ? "Estimación semanal" : "Weekly estimate",
              zeroBaseline: false,
            },
          }),
        makeCard(locale, direction, "silver-industrial-proxy",
          locale === "tr" ? "Gümüş endüstriyel talep göstergesi (Çin PMI)" : "Silver industrial demand proxy (China PMI)",
          pmi ? number(pmi.value, locale, 1) : "—",
          pmiFresh ? trend(pmiChange, 0.5) : "unavailable",
          pmiFresh ? pmiImpact : "unavailable",
          pmiExplanation, {
            group: "context",
            previousValue: pmiPrevious ? number(pmiPrevious.value, locale, 1) : undefined,
            comparison: { label: locale === "tr" ? "Önceki ay değişimi" : locale === "es" ? "Variación mensual" : "Previous-month change",
              value: pmiChange === null ? "—" : `${pmiChange > 0 ? "+" : ""}${number(pmiChange, locale, 1)}` },
            dataHealth: pmiHealth,
            provenance: pmi?.provenance?.sourceUrl
              ? `NBS / CFLP · ${pmi.reportingPeriod?.label ?? "Monthly"} · ${pmi.provenance.sourceUrl}`
              : "NBS / CFLP manufacturing PMI",
            chart: { points: lastYearPoints([...(chinaPmi ?? [])]), unit: "", digits: 1,
              label: locale === "tr" ? "Aylık PMI · son yıl" : locale === "es" ? "PMI mensual · último año" : "Monthly PMI · last year", zeroBaseline: false },
          }),
        makeCard(locale, direction, "gold-silver", t.names.goldSilver, goldSilverCurrent === null ? "—" : number(goldSilverCurrent, locale), trend(percentageChange(goldSilverHistory), 1), silverImpact, t.explanations.goldSilver["silver"][silverImpact], {
          group: "context",
          previousValue: ratioYear ? number(ratioYear.previous, locale) : "—",
          yoyChange: ratioYear ? `${ratioYear.change > 0 ? "+" : ""}${number(ratioYear.change, locale, 1)}%` : "—",
          comparison: { label: t.historicalAverage, value: goldSilverAverage === null ? "—" : number(goldSilverAverage, locale) },
          chart: { points: goldSilverChart, unit: "", digits: 0, label: chartLabel, zeroBaseline: false },
        }),
        { ...realRateCard, id: "live-real-rates", group: "context" as const },
        { ...dxyCard, id: "live-dxy", group: "context" as const },
        { ...stressCard, group: "context" as const },
      ].map((card) => ratioInputs[card.id] ? protectDerivedCard(card, ratioInputs[card.id], locale) : card), silver?.points ?? []),
      source: t.source,
    };
  }

  const goldSpImpact = ratioImpact(goldSpCurrent, goldSpAverage, true);
  const goldOilImpact = ratioImpact(goldOilCurrent, goldOilAverage, true);
  const goldSilverImpact = ratioImpact(goldSilverCurrent, goldSilverAverage, true);
  const goldSpYear = yearComparison(goldSpHistory);
  const goldOilYear = yearComparison(goldOilHistory);
  const goldSilverYear = yearComparison(goldSilverHistory);
  const goldEtfEstimate = estimateGoldEtfHoldings(wgcObservationFeeds["wgc-etf-holdings"], gld?.points ?? []);
  const goldEtfAnchor = wgcObservationFeeds["wgc-etf-holdings"].at(-1);
  const goldEtfCheckedAt = Date.now() / 1000;
  const goldEtfFresh = Boolean(goldEtfAnchor
    && monthlyPeriodIsRecent(goldEtfAnchor, goldEtfCheckedAt, 2)
    && gld?.points.length
    && goldEtfCheckedAt - gld.points.at(-1)!.time <= 10 * 86400
    && getSourceRights("wgc", wgcEtfSeriesId).allowed
    && getSourceRights("yahoo").allowed);
  const goldEtfChange = goldEtfEstimate && goldEtfEstimate.points.length > 1
    ? (goldEtfEstimate.current.value / goldEtfEstimate.points[0].value - 1) * 100
    : null;
  const goldEtfImpact = impactFromChange(goldEtfChange, 1, 1);
  const goldEtfHealth: IndicatorDataHealth = {
    kind: "sourced",
    status: goldEtfFresh && goldEtfEstimate ? "fresh" : "unavailable",
    source: "Derived estimate · World Gold Council anchor / GLD price",
    url: "https://www.gold.org/goldhub/data/gold-etfs-holdings-and-flows",
    frequency: "weekly",
    observedAt: goldEtfEstimate?.current.time ?? null,
    checkedAt: goldEtfCheckedAt,
    maxAgeDays: 10,
    reportingPeriod: goldEtfAnchor?.reportingPeriod,
    rights: [getSourceRights("wgc", wgcEtfSeriesId).disclosure, getSourceRights("yahoo").disclosure],
    freshnessBasis: "derived-estimate",
  };

  return {
    cards: withContextPriceRelationships([
      await chinaPremiumCard(locale, "gold"),
      makeCard(locale, direction, "gold-etf-weekly-estimate",
        locale === "tr" ? "Haftalık altın ETF varlık tahmini (GLD ayarlı)" : "Weekly gold ETF holdings estimate (GLD-adjusted)",
        goldEtfFresh && goldEtfEstimate ? `${number(goldEtfEstimate.current.value, locale, 0)} t` : "—",
        goldEtfFresh ? trend(goldEtfChange, 1) : "unavailable",
        goldEtfFresh ? goldEtfImpact : "unavailable",
        locale === "tr"
          ? "Son resmi WGC küresel ETF varlığı GLD fiyatının resmi dayanak tarihinden sonraki yüzdesel hareketiyle ayarlanır. Bu fiziksel varlık verisi değildir ve resmi aylık serinin veya makro puanın yerine geçmez."
          : "The latest official WGC global ETF holdings value is adjusted by GLD's percentage move since the official anchor date. This is not physical holdings data and does not replace the official monthly series or macro score.",
        {
          group: "context",
          previousValue: goldEtfEstimate
            ? `${number(goldEtfEstimate.officialAnchor.value, locale, 0)} t`
            : undefined,
          comparison: {
            label: locale === "tr" ? "Resmi WGC dayanağından değişim" : locale === "es" ? "Variación desde la referencia oficial del WGC" : "Change from official WGC anchor",
            value: goldEtfChange === null ? "—" : `${goldEtfChange > 0 ? "+" : ""}${number(goldEtfChange, locale, 1)}%`,
          },
          dataHealth: goldEtfHealth,
          provenance: goldEtfEstimate
            ? `WGC global holdings anchor ${goldEtfAnchor?.reportingPeriod?.label ?? "latest"}; GLD weekly price proxy`
            : "WGC global holdings anchor / GLD proxy unavailable",
          chart: {
            points: goldEtfFresh && goldEtfEstimate
              ? goldEtfEstimate.points.map((point) => ({ ...point }))
              : [],
            unit: " t",
            digits: 0,
            label: locale === "tr" ? "Haftalık tahmin" : locale === "es" ? "Estimación semanal" : "Weekly estimate",
            zeroBaseline: false,
          },
        }),
      makeCard(locale, direction, "gold-sp", t.names.goldSp, goldSpCurrent === null ? "—" : number(goldSpCurrent, locale, 3), trend(goldSpYear?.change ?? null, 1), goldSpImpact, t.explanations.goldSp[goldSpImpact], {
        group: "context",
        previousValue: goldSpYear ? number(goldSpYear.previous, locale, 3) : "—",
        yoyChange: goldSpYear ? `${goldSpYear.change > 0 ? "+" : ""}${number(goldSpYear.change, locale, 1)}%` : "—",
        comparison: { label: t.fiveYearWeeklyAverage, value: goldSpAverage === null ? "—" : number(goldSpAverage, locale, 3) },
        chart: { points: goldSpChart, unit: "", digits: 3, label: ratioChartLabel, zeroBaseline: false },
      }),
      makeCard(locale, direction, "gold-oil", t.names.goldOil, goldOilCurrent === null ? "—" : number(goldOilCurrent, locale, 2), trend(goldOilYear?.change ?? null, 1), goldOilImpact, t.explanations.goldOil[goldOilImpact], {
        group: "context",
        previousValue: goldOilYear ? number(goldOilYear.previous, locale, 2) : "—",
        yoyChange: goldOilYear ? `${goldOilYear.change > 0 ? "+" : ""}${number(goldOilYear.change, locale, 1)}%` : "—",
        comparison: { label: t.fiveYearWeeklyAverage, value: goldOilAverage === null ? "—" : number(goldOilAverage, locale, 2) },
        chart: { points: goldOilChart, unit: "", digits: 0, label: ratioChartLabel, zeroBaseline: false },
      }),
      makeCard(locale, direction, "gold-silver", t.names.goldSilver, goldSilverCurrent === null ? "—" : number(goldSilverCurrent, locale, 2), trend(goldSilverYear?.change ?? null, 1), goldSilverImpact, t.explanations.goldSilver["gold"][goldSilverImpact], {
        group: "context",
        previousValue: goldSilverYear ? number(goldSilverYear.previous, locale, 2) : "—",
        yoyChange: goldSilverYear ? `${goldSilverYear.change > 0 ? "+" : ""}${number(goldSilverYear.change, locale, 1)}%` : "—",
        comparison: { label: t.historicalAverage, value: goldSilverAverage === null ? "—" : number(goldSilverAverage, locale, 2) },
        chart: { points: goldSilverChart, unit: "", digits: 0, label: chartLabel, zeroBaseline: false },
      }),
    ].map((card) => ratioInputs[card.id] ? protectDerivedCard(card, ratioInputs[card.id], locale) : card), gold?.points ?? []),
    source: t.source,
  };
}

async function getOilIndicators(locale: Locale) {
  const t = messages[locale].macro;
  const turkish = locale === "tr";
  const [wti, brent, dollar, gold, inventory] = await Promise.all([
    getMarketSeries("CL=F", "1d"),
    getMarketSeries("BZ=F", "1d"),
    getMarketSeries("DX-Y.NYB", "1d"),
    getMarketSeries("GC=F", "1d"),
    getOilInventory(),
  ]);
  const wtiCurve = await getWtiCurveSeries(wti);
  const missing = "—";
  const date = (time?: number) => time ? new Date(time * 1000).toISOString().slice(0, 10) : missing;
  const stale = (time: number | undefined, days: number) => time && Date.now() - time * 1000 > days * 86400000 ? (turkish ? " · Eski veri" : locale === "es" ? " · Desactualizado" : " · Stale") : "";
  const percent = (value: number | null) => value === null ? missing : `${value > 0 ? "+" : ""}${number(value, locale)}%`;
  const wtiChange = percentageChange(wti?.points ?? null);
  const brentChange = percentageChange(brent?.points ?? null);
  const dollarChange = percentageChange(dollar?.points ?? null);
  const priceImpact = impactFromChange(wtiChange, 1, 1);
  const dollarImpact = impactFromChange(dollarChange, -1, 0.75);
  const ratioHistory = alignRatio(gold, wti);
  const chartLabel = t.lastYear;
  const wtiChart = lastYearPoints(wti?.points ?? []);
  const brentChart = lastYearPoints(brent?.points ?? []);
  const dollarChart = lastYearPoints(dollar?.points ?? []);
  const ratioChart = lastYearPoints(ratioHistory);
  const latestRatio = ratioHistory.at(-1);
  const ratioAverage = mean(ratioHistory);
  const ratioImpactValue = ratioImpact(latestRatio?.value ?? null, ratioAverage, false);
  const curveChange = periodChange(wtiCurve?.points ?? null);
  const curveImpact = wtiCurve ? impactFromChange(wtiCurve.current, 1, 0.25) : "unavailable";
  const inventoryImpact = inventory?.average === null || !inventory ? "unavailable" : impactFromChange(inventory.change - inventory.average, -1, 0.1);
  const explain = (impact: Impact, bullish: string, neutral: string, bearish: string, unavailable: string) => ({ bullish, neutral, bearish, unavailable })[impact];
  const marketSource = (symbol: string, time?: number) => `Yahoo Finance (${symbol}) · ${turkish ? "Gözlem" : locale === "es" ? "Observado" : "Observed"}: ${date(time)}${stale(time, 5)}`;
  const priceText = explain(priceImpact,
    turkish ? "WTI son 90 günde yükseldi." : "WTI rose over the last 90 days.",
    turkish ? "WTI son 90 günde fazla değişmedi." : "WTI changed little over the last 90 days.",
    turkish ? "WTI son 90 günde düştü." : "WTI fell over the last 90 days.",
    turkish ? "WTI geçmişi alınamadı." : "WTI history is unavailable.");
  const inventoryText = explain(inventoryImpact,
    turkish ? "Stok değişimi mevsimsel ortalamanın altında." : "The inventory change is below its seasonal average.",
    turkish ? "Stok değişimi mevsimsel ortalamaya yakın." : "The inventory change is near its seasonal average.",
    turkish ? "Stok değişimi mevsimsel ortalamanın üzerinde." : "The inventory change is above its seasonal average.",
    turkish ? "EIA verisi veya beş yıllık karşılaştırma mevcut değil." : "EIA data or the five-year comparison is unavailable.");
  const ratioText = explain(ratioImpactValue,
    turkish ? "Petrol, beş yıllık ortalamaya göre altın karşısında güçlü." : "Oil is strong relative to gold versus the five-year average.",
    turkish ? "Oran beş yıllık ortalamaya yakın." : "The ratio is near its five-year average.",
    turkish ? "Petrol, beş yıllık ortalamaya göre altın karşısında zayıf." : "Oil is weak relative to gold versus the five-year average.",
    turkish ? "Eşleşen altın ve petrol verisi alınamadı." : "Matching gold and oil data is unavailable.");
  return {
    cards: withContextPriceRelationships([
      makeCard(locale, "oil", "oil-prices", "WTI / Brent (USD/bbl)", `WTI ${wti ? `$${number(wti.current, locale)}` : missing} / Brent ${brent ? `$${number(brent.current, locale)}` : missing}`, trend(wtiChange, 1), priceImpact, priceText, {
        comparison: { label: t.ninetyDayChange, value: `WTI ${percent(wtiChange)} / Brent ${percent(brentChange)}` },
        provenance: `${marketSource("CL=F", wti?.currentTime)}; ${marketSource("BZ=F", brent?.currentTime)}`,
        chart: {
          points: wtiChart,
          unit: " USD/bbl",
          digits: 2,
          label: chartLabel,
          zeroBaseline: false,
          seriesMode: "combined",
          series: [
            { label: "WTI", points: wtiChart },
            { label: "Brent", points: brentChart },
          ].filter(({ points }) => points.length > 0),
        },
      }),
      makeCard(locale, "oil", "oil-inventory", turkish ? "ABD ham petrol stok değişimi" : "U.S. crude inventory change", inventory ? `${inventory.change > 0 ? "+" : ""}${number(inventory.change, locale)} ${turkish ? "milyon varil" : locale === "es" ? "millones de barriles" : "million barrels"}` : missing, trend(inventory?.change ?? null, 0.1), inventoryImpact, inventoryText, {
        comparison: { label: turkish ? "5 yıllık mevsimsel ortalama" : locale === "es" ? "Media estacional de 5 años" : "5-year seasonal average", value: inventory?.average == null ? missing : `${number(inventory.average, locale)} ${turkish ? "milyon varil" : locale === "es" ? "millones de barriles" : "million barrels"}` },
        provenance: `U.S. Energy Information Administration (WCESTUS1) · ${turkish ? "Hafta sonu" : locale === "es" ? "Semana terminada el" : "Week ending"}: ${inventory?.date ?? missing}${stale(inventory ? Date.parse(inventory.date) / 1000 : undefined, 14)}`,
        chart: inventory?.history ? { points: lastYearPoints(inventory.history), unit: turkish ? " mn varil" : " mn bbl", digits: 1, label: chartLabel, zeroBaseline: true } : undefined,
      }),
      makeCard(locale, "oil", "oil-dxy", t.names.dxy, dollar ? number(dollar.current, locale) : missing, trend(dollarChange, 0.75), dollarImpact, explain(dollarImpact,
        turkish ? "Zayıflayan dolar petrol talebini destekleyebilir." : "A weaker dollar can support demand for oil.",
        turkish ? "Doların 90 günlük değişimi sınırlı." : "The dollar's 90-day change is modest.",
        turkish ? "Güçlenen dolar petrol talebini baskılayabilir." : "A stronger dollar can weigh on demand for oil.",
        turkish ? "Dolar verisi alınamadı." : "Dollar data is unavailable."), { provenance: marketSource("DX-Y.NYB", dollar?.currentTime), chart: { points: dollarChart, unit: "", digits: 0, label: chartLabel, zeroBaseline: false } }),
      makeCard(locale, "oil", "oil-curve", turkish ? "WTI vadeli işlem farkı" : "WTI futures spread",
        wtiCurve ? `${wtiCurve.current > 0 ? "+" : ""}${number(wtiCurve.current, locale)} ${turkish ? "USD/varil" : "USD/bbl"}` : missing,
        trend(curveChange, 0.1), curveImpact, explain(curveImpact,
          turkish ? "Yakın vadeli WTI kontratı daha yüksek fiyatlanıyor; arz sıkılığına işaret edebilir." : "The near WTI contract trades above the next contract, indicating backwardation and potentially tighter supply.",
          turkish ? "Vadeli fark sınırlı; eğri yönü nötr." : "The futures spread is limited, suggesting a neutral curve.",
          turkish ? "Yakın vadeli WTI kontratı daha düşük fiyatlanıyor; contango koşullarına işaret ediyor." : "The near WTI contract trades below the next contract, indicating contango.",
          turkish ? "İki aynı gün fiyatlı WTI vadesi alınamadı." : "Two same-session named WTI maturities are unavailable."),
        {
          comparison: {
            label: t.ninetyDayChange,
            value: curveChange === null ? missing : `${curveChange > 0 ? "+" : ""}${number(curveChange, locale)} ${turkish ? "USD/varil" : "USD/bbl"}`,
          },
          provenance: wtiCurve
            ? `Yahoo Finance (${wtiCurve.symbols.near}, ${wtiCurve.symbols.later}) · ${turkish ? "Yakın eksi sonraki" : locale === "es" ? "Próximo menos siguiente" : "Near minus next"}${stale(wtiCurve.currentTime, 5)}`
            : turkish ? "Kaynak: mevcut değil · Gözlem: —" : locale === "es" ? "Fuente: no disponible · Observado: —" : "Source: unavailable · Observed: —",
          chart: wtiCurve ? { points: wtiCurve.points, unit: " USD/bbl", digits: 2, label: chartLabel, zeroBaseline: true } : undefined,
        }),
      makeCard(locale, "oil", "oil-gold-ratio", t.names.goldOil, latestRatio ? number(latestRatio.value, locale) : missing, trend(percentageChange(ratioHistory), 1), ratioImpactValue, ratioText, {
        comparison: { label: t.fiveYearAverage, value: ratioAverage === null ? missing : number(ratioAverage, locale) },
        provenance: `Yahoo Finance (GC=F, CL=F) · ${turkish ? "Eşleşen kapanış" : locale === "es" ? "Cierre coincidente" : "Matched close"}: ${date(latestRatio?.time)}${stale(latestRatio?.time, 5)}`,
        chart: { points: ratioChart, unit: "", digits: 1, label: chartLabel, zeroBaseline: false },
      }),
    ].map((card) => card.id === "oil-gold-ratio" ? protectDerivedCard(card, [
      quoteDependency("gold", "Yahoo Finance · GC=F", gold, 5),
      quoteDependency("wti", "Yahoo Finance · CL=F", wti, 5),
    ], locale) : card), wti?.points ?? []),
    source: turkish ? "Vadeli işlem fiyatları gecikmeli olabilir; spot fiyat değildir." : "Futures quotes may be delayed and are not spot prices.",
  };
}

export async function getCommodityHeaderData(
  config: CommodityConfiguration,
  reportMarketErrors = false,
): Promise<CommodityHeaderData> {
  if (config.commodity === "usd") {
    const series = await getFredSeries("DTWEXBGS");
    const points = series?.points ?? [];
    const latest = points.at(-1);
    const checkedAt = Date.now() / 1000;
    const fresh = latest !== undefined && checkedAt >= latest.time && checkedAt - latest.time <= 14 * 86400;
    const previous = points.at(-2);
    const dailyChange = fresh && previous && latest.time - previous.time <= 7 * 86400 && previous.value !== 0
      ? ((latest.value - previous.value) / Math.abs(previous.value)) * 100
      : null;
    const yearStart = latest ? latest.time - 365 * 86400 : 0;
    const yearPoints = fresh ? points.filter((point) => point.time >= yearStart && point.time <= latest!.time) : [];
    const yearFirst = yearPoints[0];
    const oneYearReturn = latest && yearFirst && yearFirst.value !== 0
      ? ((latest.value - yearFirst.value) / Math.abs(yearFirst.value)) * 100
      : null;
    return {
      price: fresh ? latest.value : null,
      chinaPremium: undefined,
      dailyChange: dailyChange !== null && Number.isFinite(dailyChange) ? dailyChange : null,
      oneYearReturn: oneYearReturn !== null && Number.isFinite(oneYearReturn) ? oneYearReturn : null,
      high52Week: yearPoints.length ? Math.max(...yearPoints.map((point) => point.value)) : null,
      low52Week: yearPoints.length ? Math.min(...yearPoints.map((point) => point.value)) : null,
      observedAt: latest?.time ?? null,
      unit: "index",
      points: yearPoints,
      history: points,
      rights: [getSourceRights("fred", "DTWEXBGS").disclosure],
    };
  }
  const spec = config.market;
  const premiumSource = config.commodity === "gold"
    ? await loadChinaPremium("gold")
    : config.commodity === "silver"
      ? await loadChinaPremium("silver")
      : null;
  const premiumHealth = premiumSource ? chinaPremiumHealth(config.commodity as "gold" | "silver", premiumSource) : null;
  const chinaPremium = premiumSource ? {
    value: premiumHealth?.status === "fresh" ? premiumSource.points.at(-1)?.value ?? null : null,
    observedAt: premiumSource.points.at(-1)?.time ?? null,
  } : undefined;
  const series = await getMarketSeries(
    spec.symbol,
    "1d",
    reportMarketErrors ? "1mo" : "10y",
    reportMarketErrors,
  );
  const rights = [...new Map([
    getSourceRights("yahoo").disclosure,
    ...(premiumHealth?.rights ?? []),
  ].map((disclosure) => [disclosure.termsUrl, disclosure])).values()];
  if (!series) return { price: null, chinaPremium, dailyChange: null, oneYearReturn: null, high52Week: null, low52Week: null, observedAt: null, unit: spec.unit, points: [], history: [], rights };

  const last = series.points.at(-1);
  const dailyChange = quoteDailyChange(series);
  const oneYearStart = (series.currentTime ?? last?.time ?? 0) - 365 * 86400;
  const yearPoints = series.points.filter((point) => point.time >= oneYearStart);
  const yearFirst = yearPoints[0];
  const yearHighs = series.highs?.filter((point) => point.time >= oneYearStart) ?? [];
  const yearLows = series.lows?.filter((point) => point.time >= oneYearStart) ?? [];
  const oneYearReturn = yearFirst && yearFirst.value !== 0 ? ((series.current - yearFirst.value) / yearFirst.value) * 100 : null;
  const high52Week = yearHighs.length ? Math.max(...yearHighs.map((point) => point.value)) : yearPoints.length ? Math.max(...yearPoints.map((point) => point.value)) : last?.value ?? null;
  const low52Week = yearLows.length ? Math.min(...yearLows.map((point) => point.value)) : yearPoints.length ? Math.min(...yearPoints.map((point) => point.value)) : last?.value ?? null;

  return {
    price: series.current,
    chinaPremium,
    dailyChange,
    oneYearReturn,
    high52Week,
    low52Week,
    observedAt: series.currentTime ?? last?.time ?? null,
    unit: spec.unit,
    points: yearPoints,
    history: series.points,
    rights,
  };
}