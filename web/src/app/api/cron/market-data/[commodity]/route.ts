import { refreshCommodityMarketData } from "@/lib/commodity-data-refresh";
import { revalidateTag } from "next/cache";

export const runtime = "nodejs";
export const maxDuration = 60;

type RouteContext = { params: Promise<{ commodity: string }> };

async function refresh(request: Request, { params }: RouteContext) {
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
  if (!["gold", "silver", "copper", "oil", "usd"].includes(commodity)) {
    return Response.json({ error: "Unknown commodity" }, {
      status: 404, headers: { "Cache-Control": "no-store" },
    });
  }

  const startedAt = Date.now();
  try {
    await refreshCommodityMarketData(commodity);
    revalidateTag("market-data", { expire: 0 });
    return Response.json({
      status: "completed",
      commodity,
      durationMs: Date.now() - startedAt,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    revalidateTag("market-data", { expire: 0 });
    console.error("Commodity market data refresh failed", {
      commodity,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return Response.json({ error: "Market data refresh failed", commodity }, {
      status: 502, headers: { "Cache-Control": "no-store" },
    });
  }
}

export const GET = refresh;
export const POST = refresh;
