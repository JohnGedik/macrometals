import { refreshCommodityMarketData } from "@/lib/commodity-data-refresh";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: Request, { params }: { params: Promise<{ commodity: string }> }) {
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

  const { commodity } = await params;
  if (!["gold", "silver", "copper", "oil"].includes(commodity)) {
    return Response.json({ error: "Unknown commodity" }, {
      status: 404, headers: { "Cache-Control": "no-store" },
    });
  }

  const startedAt = Date.now();
  try {
    await refreshCommodityMarketData(commodity);
    return Response.json({
      status: "completed",
      commodity,
      durationMs: Date.now() - startedAt,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Commodity market data refresh failed", {
      commodity,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return Response.json({ error: "Market data refresh failed", commodity }, {
      status: 502, headers: { "Cache-Control": "no-store" },
    });
  }
}
