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
  const snapshots = await captureDailyModelSnapshots(snapshotDate).catch((error) => {
    console.error("Daily model snapshot capture failed",
      error instanceof Error ? error.message : "Unknown error");
    return null;
  });
  if (!snapshots) {
    return Response.json({
      error: "Daily model performance snapshot capture failed",
      snapshotsCompleted: false,
      evaluationCompleted: false,
    }, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const evaluated = await evaluateDueModelPerformance(snapshotDate).catch((error) => {
    console.error("Daily model performance evaluation failed",
      error instanceof Error ? error.message : "Unknown error");
    return null;
  });
  if (evaluated === null) {
    console.error("Daily model performance job failed", {
      snapshots: "completed",
      evaluation: "failed",
    });
    return Response.json({
      error: "Daily model performance job partially failed",
      snapshotsCompleted: true,
      evaluationCompleted: false,
    }, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return Response.json({
    status: "completed",
    snapshotsCreated: snapshots.filter((snapshot) => snapshot.created).length,
    snapshotsUnchanged: snapshots.filter((snapshot) => !snapshot.created).length,
    snapshotsWithPrice: snapshots.filter((snapshot) => snapshot.assetPrice !== null).length,
    snapshotsWithoutPrice: snapshots.filter((snapshot) => snapshot.assetPrice === null).length,
    evaluationsUpdated: evaluated,
  }, { headers: { "Cache-Control": "no-store" } });
}
