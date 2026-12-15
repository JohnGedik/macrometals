import { captureDailyModelSnapshots, evaluateDueModelPerformance } from "@/lib/model-performance";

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
  if (!snapshotBatch || snapshotBatch.failures.length > 0 || evaluated === null) {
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
