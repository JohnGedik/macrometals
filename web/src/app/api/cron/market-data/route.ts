import { refreshCommodityMarketData } from "@/lib/commodity-data-refresh";
import { getMarketComparisonSeries } from "@/lib/indicators";
import { withMarketDataRefresh } from "@/lib/market-data-store";
import { getUsDebtSnapshot } from "@/lib/us-debt";
import { revalidateTag } from "next/cache";

export const runtime = "nodejs";
export const maxDuration = 60;

const commodities = ["gold", "silver", "copper", "oil", "usd"] as const;

async function refresh(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json({ error: "Cron authentication is not configured" }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, {
      status: 401, headers: { "Cache-Control": "no-store" },
    });
  }

  const startedAt = Date.now();
  const results = await Promise.allSettled([
    ...commodities.map(refreshCommodityMarketData),
    withMarketDataRefresh(async () => {
      await Promise.all([
        getMarketComparisonSeries("^IXIC"),
        getMarketComparisonSeries("^GSPC"),
        getUsDebtSnapshot(),
      ]);
    }),
  ]);
  const completed = results.map((result, index) => ({
    commodity: commodities[index] ?? "shared",
    status: result.status,
    ...(result.status === "rejected"
      ? { error: result.reason instanceof Error ? result.reason.message : "Unknown error" }
      : {}),
  }));
  const failed = completed.filter((result) => result.status === "rejected");
  if (failed.length) {
    console.error("Commodity market data refresh partially failed", completed);
  }
  revalidateTag("market-data", { expire: 0 });
  return Response.json({
    status: failed.length ? "partial" : "completed",
    results: completed,
    durationMs: Date.now() - startedAt,
  }, {
    status: failed.length ? 502 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}

export const GET = refresh;
export const POST = refresh;
