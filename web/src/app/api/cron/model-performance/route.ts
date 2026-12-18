import { captureDailyModelSnapshots, createPerformanceAdminClient, evaluateDueModelPerformance } from "@/lib/model-performance";
import { metalModelCommodities } from "@/lib/metal-model";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json({ error: "Cron authentication is not configured" }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const snapshotDate = new Date().toISOString().slice(0, 10);
  let admin: Awaited<ReturnType<typeof createPerformanceAdminClient>>;
  let runId: string;
  try {
    admin = await createPerformanceAdminClient();
    const { data, error } = await admin.from("model_performance_job_runs")
      .insert({ snapshot_date: snapshotDate }).select("id").single<{ id: string }>();
    if (error || !data) throw new Error(`Could not record performance job start: ${error?.code ?? "missing id"}`);
    runId = data.id;
  } catch (error) {
    console.error("Daily model performance job could not start", error instanceof Error ? error.message : "Unknown error");
    return Response.json({ error: "Could not record job start" }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
  const snapshotBatch = await captureDailyModelSnapshots(snapshotDate).catch((error) => {
    console.error("Daily model snapshot capture failed",
      error instanceof Error ? error.message : "Unknown error");
    return null;
  });
  const evaluated = await evaluateDueModelPerformance(snapshotDate).catch((error) => {
    console.error("Daily model performance evaluation failed",
      error instanceof Error ? error.message : "Unknown error");
    return null;
  });
  const systemResults = metalModelCommodities.map((metal) => {
    const snapshot = snapshotBatch?.snapshots.find((item) => item.system && item.metal === metal);
    const failure = snapshotBatch?.failures.find((item) =>
      item.metal === metal && (item.stage === "inputs" || item.system));
    const status = failure?.stage ?? (snapshot ? "ok" : "missing");
    return { metal, status };
  });
  const failed = !snapshotBatch || snapshotBatch.failures.length > 0 || evaluated === null ||
    systemResults.some(({ status }) => status !== "ok");
  const { error: runError } = await admin.from("model_performance_job_runs").update({
    completed_at: new Date().toISOString(),
    status: failed ? "failed" : "succeeded",
    system_results: systemResults,
    snapshot_failures: snapshotBatch?.failures.length ?? null,
    evaluations_updated: evaluated,
  }).eq("id", runId);
  if (runError) {
    console.error("Could not record performance job completion", runError.code);
    return Response.json({ error: "Could not record job completion" }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
  if (failed) {
    console.error("Daily model performance job failed", {
      snapshotsCompleted: snapshotBatch !== null && snapshotBatch.failures.length === 0,
      snapshotFailures: snapshotBatch?.failures.length ?? null,
      evaluationCompleted: evaluated !== null,
    });
    return Response.json({
      error: "Daily model performance job partially failed",
      snapshotsCompleted: snapshotBatch !== null && snapshotBatch.failures.length === 0,
      snapshotsCreated: snapshotBatch?.snapshots.filter((snapshot) => snapshot.created).length ?? 0,
      snapshotsUnchanged: snapshotBatch?.snapshots.filter((snapshot) => !snapshot.created).length ?? 0,
      snapshotFailures: snapshotBatch?.failures.length ?? null,
      evaluationCompleted: evaluated !== null,
      evaluationsUpdated: evaluated,
    }, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return Response.json({
    status: "completed",
    snapshotsCreated: snapshotBatch.snapshots.filter((snapshot) => snapshot.created).length,
    snapshotsUnchanged: snapshotBatch.snapshots.filter((snapshot) => !snapshot.created).length,
    snapshotsWithPrice: snapshotBatch.snapshots.filter((snapshot) => snapshot.assetPrice !== null).length,
    snapshotsWithoutPrice: snapshotBatch.snapshots.filter((snapshot) => snapshot.assetPrice === null).length,
    evaluationsUpdated: evaluated,
  }, { headers: { "Cache-Control": "no-store" } });
}
