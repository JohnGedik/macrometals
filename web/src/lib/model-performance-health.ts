import "server-only";

import { createPerformanceAdminClient } from "@/lib/model-performance";
import { pendingPerformanceReason, performanceJobHealthy, type PerformanceJob } from "@/lib/model-performance-health-rules";
import { systemPerformanceModelIds } from "@/lib/model-performance-registry";

export type PerformanceJobDetails = PerformanceJob & {
  started_at: string;
  completed_at: string | null;
  system_results: { metal: string; status: string }[];
  snapshot_failures: number | null;
  evaluations_updated: number | null;
};

export async function getPerformanceJobHealth() {
  const admin = await createPerformanceAdminClient();
  const [job, pending] = await Promise.all([
    admin.from("model_performance_job_runs")
      .select("snapshot_date,status,started_at,completed_at,system_results,snapshot_failures,evaluations_updated")
      .order("started_at", { ascending: false }).limit(1).maybeSingle<PerformanceJobDetails>(),
    admin.from("model_performance_pending_7d").select("model_id,snapshot_date", { count: "exact" })
      .order("snapshot_date").limit(20).returns<{ model_id: string; snapshot_date: string }[]>(),
  ]);
  if (job.error || pending.error || pending.count === null || !pending.data) {
    throw new Error(`Could not load performance job health: ${job.error?.code ?? pending.error?.code ?? "missing pending data or count"}`);
  }
  const now = new Date();
  const pendingSamples = pending.data.map(({ model_id, snapshot_date }) => ({
    metal: Object.entries(systemPerformanceModelIds).find(([, id]) => id === model_id)?.[0] ?? "unknown",
    snapshotDate: snapshot_date,
    reason: pendingPerformanceReason(snapshot_date, now),
  }));
  return {
    healthy: performanceJobHealthy(job.data, now) && pending.count === 0,
    job: job.data,
    pending: pending.count,
    pendingSamples,
  };
}

export async function getPerformanceSystemProgress() {
  const admin = await createPerformanceAdminClient();
  const { data: models, error } = await admin.from("models").select("model_id,metal")
    .eq("active", true).is("user_id", null).in("model_id", Object.values(systemPerformanceModelIds))
    .returns<{ model_id: string; metal: string }[]>();
  if (error || !models) throw new Error(`Could not load system performance models: ${error?.code ?? "missing models"}`);
  const ids = models.map(({ model_id }) => model_id);
  if (!ids.length) return [];
  const [progress, details] = await Promise.all([
    admin.from("model_performance_progress").select("model_id,last_valid_snapshot")
      .in("model_id", ids).returns<{ model_id: string; last_valid_snapshot: string | null }[]>(),
    admin.from("model_performance_details").select("model_id,last_prediction_date")
      .eq("horizon_days", 7).in("model_id", ids).returns<{ model_id: string; last_prediction_date: string | null }[]>(),
  ]);
  if (progress.error || details.error) throw new Error(`Could not load system performance progress: ${progress.error?.code ?? details.error?.code}`);
  return models.map((model) => ({
    metal: model.metal,
    lastSnapshot: progress.data?.find((row) => row.model_id === model.model_id)?.last_valid_snapshot ?? null,
    lastEvaluatedPrediction: details.data?.find((row) => row.model_id === model.model_id)?.last_prediction_date ?? null,
  }));
}
