import { captureDailyModelSnapshots, evaluateDueModelPerformance } from "@/lib/model-performance";

export const runtime = "nodejs";
export const maxDuration = 60;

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
  const [snapshotResult, evaluationResult] = await Promise.allSettled([
    captureDailyModelSnapshots(snapshotDate),
    evaluateDueModelPerformance(snapshotDate),
  ]);
  if (snapshotResult.status === "rejected" || evaluationResult.status === "rejected") {
    console.error("Daily model performance job failed", {
      snapshots: snapshotResult.status === "rejected"
        ? snapshotResult.reason instanceof Error ? snapshotResult.reason.message : "Unknown error"
        : "completed",
      evaluation: evaluationResult.status === "rejected"
        ? evaluationResult.reason instanceof Error ? evaluationResult.reason.message : "Unknown error"
        : "completed",
    });
    return Response.json({
      error: "Daily model performance job partially failed",
      snapshotsCompleted: snapshotResult.status === "fulfilled",
      evaluationCompleted: evaluationResult.status === "fulfilled",
    }, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const snapshots = snapshotResult.value;
  const evaluated = evaluationResult.value;
  return Response.json({
    status: "completed",
    snapshotsCreated: snapshots.filter((snapshot) => snapshot.created).length,
    snapshotsUnchanged: snapshots.filter((snapshot) => !snapshot.created).length,
    evaluationsUpdated: evaluated,
  }, { headers: { "Cache-Control": "no-store" } });
}
