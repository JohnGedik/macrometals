import "server-only";

import { captureMarketSeries } from "@/lib/market-data-store";
import { getSourceRights } from "@/lib/source-rights";

const troyOuncesPerKilogram = 32.15074656862798;
const gramsPerTroyOunce = 31.1034768;
let pending: ReturnType<typeof refresh> | null = null;

type PremiumRow = {
  date: string;
  sge: number;
  benchmark: number;
  fx: number;
  benchmarkCny: number;
  premium: number;
  premiumPercent: number;
};

async function getSgeSeries(symbol: string) {
  const response = await fetch("https://www.sge.com.cn/graph/Dailyhq", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "Mozilla/5.0 (compatible; MacroMetals/1.0; market research)",
    },
    body: new URLSearchParams({ instid: symbol }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`SGE ${symbol} request failed: ${response.status}`);
  const payload = await response.json() as { time?: unknown };
  if (!Array.isArray(payload.time)) throw new Error(`SGE ${symbol} response is invalid`);
  return new Map<string, number>(payload.time.flatMap((row) => {
    if (!Array.isArray(row) || typeof row[0] !== "string" || !Number.isFinite(row[2])) return [];
    return [[row[0], Number(row[2])]];
  }));
}

async function getYahooSeries(symbol: string) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1d`;
  const response = await fetch(url, {
    cache: "no-store",
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Yahoo ${symbol} request failed: ${response.status}`);
  const payload = await response.json() as {
    chart?: { result?: Array<{ timestamp?: unknown; indicators?: { quote?: Array<{ close?: unknown }> } }> };
  };
  const result = payload.chart?.result?.[0];
  const timestamps = result?.timestamp;
  const closes = result?.indicators?.quote?.[0]?.close;
  if (!Array.isArray(timestamps) || !Array.isArray(closes)) {
    throw new Error(`Yahoo ${symbol} response is invalid`);
  }
  return new Map<string, number>(timestamps.flatMap((timestamp, index) => {
    const close = closes[index];
    if (!Number.isFinite(timestamp) || !Number.isFinite(close) || Number(close) <= 0) return [];
    const date = new Date(Number(timestamp) * 1000).toISOString().slice(0, 10);
    return [[date, Number(close)]];
  }));
}

function combine(
  sge: Map<string, number>,
  international: Map<string, number>,
  fx: Map<string, number>,
  convert: (market: number, rate: number) => number,
) {
  return [...sge].flatMap(([date, sgeClose]): PremiumRow[] => {
    const marketClose = international.get(date);
    const fxClose = fx.get(date);
    if (!marketClose || !fxClose) return [];
    const benchmarkCny = convert(marketClose, fxClose);
    const premium = sgeClose - benchmarkCny;
    return Number.isFinite(premium) && benchmarkCny !== 0 ? [{
      date,
      sge: sgeClose,
      benchmark: marketClose,
      fx: fxClose,
      benchmarkCny,
      premium,
      premiumPercent: premium / benchmarkCny * 100,
    }] : [];
  }).sort((left, right) => left.date.localeCompare(right.date));
}

function premiumState(rows: PremiumRow[], commodity: "gold" | "silver") {
  const generatedAt = Date.now() / 1000;
  const points = rows.flatMap((row) => {
    const time = Date.parse(`${row.date}T12:00:00Z`) / 1000;
    const value = commodity === "gold"
      ? row.premium * gramsPerTroyOunce / row.fx
      : row.premium / troyOuncesPerKilogram / row.fx;
    return Number.isFinite(time) && Number.isFinite(value) ? [{ time, value }] : [];
  });
  const latest = rows.at(-1);
  if (!latest || points.length < 100) throw new Error(`China ${commodity} premium history is incomplete`);
  return {
    generatedAt,
    points,
    latest,
    method: commodity === "gold"
      ? "SGE Au99.99 close CNY/g minus Yahoo GC=F close USD/oz × Yahoo USDCNY=X ÷ 31.1034768; premium converted from CNY/g to USD/troy oz using the same-day USDCNY rate"
      : "SGE Ag(T+D) close CNY/kg minus Yahoo SI=F close USD/oz × Yahoo USDCNY=X × 32.15074656862798; premium converted from CNY/kg to USD/troy oz using the same-day USDCNY rate",
  };
}

async function refresh() {
  if (!getSourceRights("yahoo").allowed) throw new Error("Yahoo market-data rights are not approved");
  const [sgeGold, sgeSilver, gold, silver, fx] = await Promise.all([
    getSgeSeries("Au99.99"),
    getSgeSeries("Ag(T+D)"),
    getYahooSeries("GC=F"),
    getYahooSeries("SI=F"),
    getYahooSeries("USDCNY=X"),
  ]);
  const goldRows = combine(sgeGold, gold, fx, (price, rate) => price * rate / gramsPerTroyOunce);
  const silverRows = combine(sgeSilver, silver, fx, (price, rate) => price * rate * troyOuncesPerKilogram);
  const states = {
    gold: premiumState(goldRows, "gold"),
    silver: premiumState(silverRows, "silver"),
  };
  await Promise.all((Object.entries(states) as Array<[keyof typeof states, typeof states[keyof typeof states]]>)
    .map(([commodity, state]) => captureMarketSeries(`china:${commodity}-premium`, {
    provider: "SGE / Yahoo Finance",
    frequency: "daily",
    unit: "USD/troy ounce",
    sourceUrl: "https://www.sge.com.cn/sjzx/quotation_daily_new",
  }, state, { bootstrap: true })));
  return states;
}

export function refreshChinaPremiums() {
  pending ??= refresh().finally(() => { pending = null; });
  return pending;
}
