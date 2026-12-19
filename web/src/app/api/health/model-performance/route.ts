import { getPerformanceJobHealth } from "@/lib/model-performance-health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { healthy, job, pending, pendingSamples } = await getPerformanceJobHealth();
    if (!healthy) {
      console.error("Model performance health is unhealthy", {
        jobStatus: job?.status ?? "missing",
        snapshotDate: job?.snapshot_date ?? null,
        systemResults: job?.system_results ?? [],
        snapshotFailures: job?.snapshot_failures ?? null,
        evaluationsUpdated: job?.evaluations_updated ?? null,
        pending,
        pendingSamples,
      });
    }
    return Response.json({ status: healthy ? "healthy" : "unhealthy" }, {
      status: healthy ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Model performance health check failed", error instanceof Error ? error.message : "Unknown error");
    return Response.json({ status: "unhealthy" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
