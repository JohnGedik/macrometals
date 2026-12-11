import "server-only";

import https from "node:https";
import { unstable_cache } from "next/cache";
import type { MinerCommodity } from "@/lib/miners-data";
import type { MinerValuationData } from "@/lib/miner-model";
import { getSourceRights } from "@/lib/source-rights";

const minerTickers: Record<MinerCommodity, readonly string[]> = {
  gold: ["NEM", "AEM", "B", "AU", "GFI"],
  silver: ["PAAS", "AG", "HL", "CDE", "FRES.L"],
  copper: ["FCX", "SCCO", "TECK", "HBM", "TGB"],
};

function rawMetric(page: string, name: string): number | null {
  const match = page.match(new RegExp(`"${name}"\\s*:\\s*\\{\\s*"raw"\\s*:\\s*(-?\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?)`, "i"));
  const value = match ? Number(match[1]) : null;
  return value !== null && Number.isFinite(value) ? value : null;
}

function positiveMetric(page: string, name: string): number | null {
  const value = rawMetric(page, name);
  return value !== null && value > 0 ? value : null;
}

function getYahooPage(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; MacroMetals/1.0; market-data research)",
        "accept-encoding": "identity",
      },
      maxHeaderSize: 65536,
      timeout: 15000,
    }, (response) => {
      if (response.statusCode === undefined || response.statusCode < 200 || response.statusCode >= 300) {
        response.resume();
        reject(new Error(`Yahoo valuation request failed: ${response.statusCode ?? "unknown"}`));
        return;
      }
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        body += chunk;
      });
      response.on("end", () => resolve(body));
      response.on("error", reject);
    });
    request.on("timeout", () => request.destroy(new Error("Yahoo valuation request timed out")));
    request.on("error", reject);
  });
}

async function fetchMinerValuation(symbol: string): Promise<MinerValuationData | null> {
  const sourceUrl = `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/`;
  const page = (await getYahooPage(sourceUrl)).replaceAll("\\\"", "\"");
  const forwardPe = positiveMetric(page, "forwardPE");
  const trailingPe = positiveMetric(page, "trailingPE");
  const enterpriseToEbitda = positiveMetric(page, "enterpriseToEbitda");
  const marketCap = positiveMetric(page, "marketCap");
  const freeCashFlow = positiveMetric(page, "freeCashflow");
  const peRatio = forwardPe ?? trailingPe;
  const priceToFreeCashFlow = marketCap !== null && freeCashFlow !== null
    ? marketCap / freeCashFlow
    : null;
  const observedAtMatch = page.match(/"regularMarketTime"\s*:\s*(\d+)/);
  const observedAt = observedAtMatch ? Number(observedAtMatch[1]) : Math.floor(Date.now() / 1000);
  return peRatio === null && enterpriseToEbitda === null && priceToFreeCashFlow === null
    ? null
    : {
      ticker: symbol,
      peRatio,
      peBasis: peRatio === null ? null : forwardPe !== null && forwardPe > 0 ? "forward" : "trailing",
      enterpriseToEbitda,
      priceToFreeCashFlow,
      observedAt,
      sourceUrl,
    };
}

const getCachedMinerValuation = unstable_cache(
  async (symbol: string, rightsAllowed: boolean) => {
    if (!rightsAllowed) return null;
    return fetchMinerValuation(symbol);
  },
  ["miner-company-valuation-v2"],
  { tags: ["market-data"], revalidate: 3600 },
);

export async function getCachedMinerValuationData(commodity: MinerCommodity): Promise<MinerValuationData[]> {
  const rightsAllowed = getSourceRights("yahoo").allowed;
  if (!rightsAllowed) return [];
  const results = await Promise.allSettled(minerTickers[commodity].map((symbol) =>
    getCachedMinerValuation(symbol, rightsAllowed)));
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(`Miner valuation unavailable for ${minerTickers[commodity][index]}`, result.reason);
    }
  });
  return results.flatMap((result) => result.status === "fulfilled" && result.value !== null
    ? [result.value]
    : []);
}
