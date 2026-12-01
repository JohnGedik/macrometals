import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const output = path.resolve(scriptDir, "..", "data", "china-premiums.json");
const troyOuncesPerKilogram = 32.15074656862798;
const gramsPerTroyOunce = 31.1034768;

async function getSgeSeries(symbol) {
  const response = await fetch("https://www.sge.com.cn/graph/Dailyhq", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "Mozilla/5.0 (compatible; MacroMetals/1.0; market research)",
    },
    body: new URLSearchParams({ instid: symbol }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`SGE ${symbol} request failed: ${response.status}`);
  const payload = await response.json();
  if (!payload || !Array.isArray(payload.time)) throw new Error(`SGE ${symbol} response is invalid`);
  return new Map(payload.time.flatMap((row) => {
    if (!Array.isArray(row) || typeof row[0] !== "string" || !Number.isFinite(row[2])) return [];
    return [[row[0], Number(row[2])]];
  }));
}

async function getYahooSeries(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1d`;
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Yahoo ${symbol} request failed: ${response.status}`);
  const payload = await response.json();
  const result = payload.chart?.result?.[0];
  const timestamps = result?.timestamp;
  const closes = result?.indicators?.quote?.[0]?.close;
  if (!Array.isArray(timestamps) || !Array.isArray(closes)) {
    throw new Error(`Yahoo ${symbol} response is invalid`);
  }
  return new Map(timestamps.flatMap((timestamp, index) => {
    const close = closes[index];
    if (!Number.isFinite(timestamp) || !Number.isFinite(close) || close <= 0) return [];
    const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
    return [[date, close]];
  }));
}

function combine(sge, international, fx, convert) {
  return [...sge].flatMap(([date, sgeClose]) => {
    const marketClose = international.get(date);
    const fxClose = fx.get(date);
    if (!marketClose || !fxClose) return [];
    const benchmark = convert(marketClose, fxClose);
    const premium = sgeClose - benchmark;
    if (!Number.isFinite(premium) || benchmark === 0) return [];
    return [{
      date,
      sge: sgeClose,
      benchmark: marketClose,
      fx: fxClose,
      benchmarkCny: benchmark,
      premium,
      premiumPercent: premium / benchmark * 100,
    }];
  }).sort((first, second) => first.date.localeCompare(second.date));
}

const [sgeGold, sgeSilver, gold, silver, fx] = await Promise.all([
  getSgeSeries("Au99.99"),
  getSgeSeries("Ag(T+D)"),
  getYahooSeries("GC=F"),
  getYahooSeries("SI=F"),
  getYahooSeries("USDCNY=X"),
]);
const goldPremium = combine(sgeGold, gold, fx, (usdPerOunce, cnyPerUsd) =>
  usdPerOunce * cnyPerUsd / gramsPerTroyOunce);
const silverPremium = combine(sgeSilver, silver, fx, (usdPerOunce, cnyPerUsd) =>
  usdPerOunce * cnyPerUsd * troyOuncesPerKilogram);
if (goldPremium.length < 100 || silverPremium.length < 100) {
  throw new Error(`Insufficient aligned China premium history: gold=${goldPremium.length}, silver=${silverPremium.length}`);
}

const snapshot = {
  generatedAt: new Date().toISOString(),
  method: {
    gold: "SGE Au99.99 close CNY/g minus Yahoo GC=F close USD/oz × Yahoo USDCNY=X ÷ 31.1034768",
    silver: "SGE Ag(T+D) close CNY/kg minus Yahoo SI=F close USD/oz × Yahoo USDCNY=X × 32.15074656862798",
    alignment: "Exact UTC calendar-date intersection of all three closes; missing dates are omitted",
  },
  sources: {
    sge: "https://www.sge.com.cn/graph/Dailyhq",
    gold: "https://finance.yahoo.com/quote/GC=F/history",
    silver: "https://finance.yahoo.com/quote/SI=F/history",
    fx: "https://finance.yahoo.com/quote/USDCNY=X/history",
  },
  gold: goldPremium,
  silver: silverPremium,
};
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify(snapshot, null, 2)}\n`);
console.log(`Generated ${goldPremium.length} gold and ${silverPremium.length} silver premium observations: ${output}`);
