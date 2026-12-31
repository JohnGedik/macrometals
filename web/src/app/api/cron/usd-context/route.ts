import { randomUUID } from "node:crypto";
import { createAdminClient } from "@supabase/server/core";
import { revalidateTag } from "next/cache";
import { withMarketDataRefresh } from "@/lib/market-data-store";
import { refreshUsdEconomics, refreshUsdPositioning, refreshUsdRates } from "@/lib/usd-context-data";

export const runtime = "nodejs";
export const maxDuration = 60;

async function runClaimed(job: "fred" | "cftc", day: string, operation: () => Promise<{ changed: boolean }>) {
  const client = createAdminClient();
  const token = randomUUID();
  const args = { p_job: job, p_day: day, p_token: token };
  const claim = await client.rpc("claim_usd_context_refresh", args).abortSignal(AbortSignal.timeout(5_000));
  if (claim.error || typeof claim.data !== "boolean") throw new Error(`Could not claim ${job} USD refresh`);
  if (!claim.data) return { status: "already-claimed", changed: false };
  let success = false;
  try {
    const result = await withMarketDataRefresh(operation);
    success = true;
    return result;
  } finally {
    const finish = await client.rpc("finish_usd_context_refresh", { ...args, p_success: success }).abortSignal(AbortSignal.timeout(5_000));
    if (finish.error || finish.data !== true) throw new Error(`Could not finish ${job} USD refresh`);
  }
}

async function refresh(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "Cron authentication is not configured" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  if (now.getUTCHours() < 21) return Response.json({ status: "not-scheduled" }, { headers: { "Cache-Control": "no-store" } });
  try {
    const cleanup = await createAdminClient().rpc("prune_usd_context_data").abortSignal(AbortSignal.timeout(5_000));
    if (cleanup.error || typeof cleanup.data !== "number") throw new Error("Retention cleanup failed");
  } catch (error) {
    console.error("USD context retention cleanup failed", { error: error instanceof Error ? error.name : "Unknown error" });
    return Response.json({ error: "USD context retention cleanup failed" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const results = await Promise.allSettled([
    runClaimed("fred", day, async () => {
      const fred = await Promise.allSettled([refreshUsdRates(now), refreshUsdEconomics(now)]);
      const failures = fred.filter((result) => result.status === "rejected");
      if (failures.length) throw new AggregateError(failures.map((result) => result.reason), "USD FRED refresh failed");
      return {
        status: "completed",
        changed: fred.some((result) => result.status === "fulfilled" && result.value.changed),
        results: fred.flatMap((result) => result.status === "fulfilled" ? [result.value] : []),
      };
    }),
    runClaimed("cftc", day, () => refreshUsdPositioning(now)),
  ]);
  const failed = results.some((result) => result.status === "rejected");
  if (failed) console.error("USD context refresh failed", results.filter((result) => result.status === "rejected").map((result) => result.reason instanceof Error ? result.reason.message : "Unknown error"));
  if (failed || results.some((result) => result.status === "fulfilled" && result.value.changed)) {
    revalidateTag("market-data", { expire: 0 });
  }
  return Response.json({
    status: failed ? "partial" : "completed",
    results: results.map((result) => result.status === "fulfilled" ? result.value : { status: "failed" }),
  }, { status: failed ? 502 : 200, headers: { "Cache-Control": "no-store" } });
}

export const GET = refresh;
export const POST = refresh;
