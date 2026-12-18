import "server-only";

import type { DashboardModel } from "@/lib/metal-model-default";
import type { MetalModelCommodity } from "@/lib/metal-model";
import { createPerformanceAdminClient } from "@/lib/model-performance";
import { performanceStatus, systemPerformanceDelayed, type PerformanceStatus } from "@/lib/model-performance-status";
import { systemPerformanceModelIds } from "@/lib/model-performance-registry";
import { expectedPerformanceDate } from "@/lib/model-performance-health-rules";

export const performanceHorizons = [7, 30, 90, 180] as const;

export type ModelPerformanceHorizon = {
  horizon_days: typeof performanceHorizons[number];
  total_predictions: number;
  correct_predictions: number;
  accuracy_percentage: number | null;
  average_forward_return: number | null;
  average_return_after_bullish_signals: number | null;
  average_return_after_bearish_signals: number | null;
  neutral_accuracy_percentage: number | null;
  first_prediction_date: string | null;
  last_prediction_date: string | null;
  status: PerformanceStatus;
};

export type ModelPerformanceDashboard = {
  system: ModelPerformanceHorizon[];
  personal: Record<string, ModelPerformanceHorizon[]>;
};

type PerformanceRow = Omit<ModelPerformanceHorizon, "horizon_days" | "neutral_accuracy_percentage" | "first_prediction_date" | "last_prediction_date" | "status"> & { model_id: string; horizon_days: number };
type PerformanceDetails = {
  model_id: string; horizon_days: number; neutral_accuracy_percentage: number;
  first_prediction_date: string; last_prediction_date: string;
};
type PerformanceProgress = { model_id: string; first_valid_snapshot: string | null; last_valid_snapshot: string | null };
type RegisteredModel = { model_id: string };

export function emptyPerformanceHorizons(status: PerformanceStatus = "unavailable"): ModelPerformanceHorizon[] {
  return performanceHorizons.map((horizon_days) => ({
    horizon_days,
    total_predictions: 0,
    correct_predictions: 0,
    accuracy_percentage: null,
    average_forward_return: null,
    average_return_after_bullish_signals: null,
    average_return_after_bearish_signals: null,
    neutral_accuracy_percentage: null,
    first_prediction_date: null,
    last_prediction_date: null,
    status,
  }));
}

function emptyDashboard(): ModelPerformanceDashboard {
  return { system: emptyPerformanceHorizons(), personal: {} };
}

function groupPerformance(rows: PerformanceRow[], details: PerformanceDetails[], progress: PerformanceProgress[]): Record<string, ModelPerformanceHorizon[]> {
  const grouped = new Map<string, Map<number, ModelPerformanceHorizon>>();
  const today = new Date().toISOString().slice(0, 10);
  for (const row of rows) {
    if (!performanceHorizons.some((horizon) => horizon === row.horizon_days)) continue;
    const detail = details.find((item) => item.model_id === row.model_id && item.horizon_days === row.horizon_days);
    const modelProgress = progress.find((item) => item.model_id === row.model_id);
    const metrics = grouped.get(row.model_id) ?? new Map<number, ModelPerformanceHorizon>();
    metrics.set(row.horizon_days, {
      horizon_days: row.horizon_days as ModelPerformanceHorizon["horizon_days"],
      total_predictions: row.total_predictions,
      correct_predictions: row.correct_predictions,
      accuracy_percentage: row.accuracy_percentage,
      average_forward_return: row.average_forward_return,
      average_return_after_bullish_signals: row.average_return_after_bullish_signals,
      average_return_after_bearish_signals: row.average_return_after_bearish_signals,
      neutral_accuracy_percentage: detail?.neutral_accuracy_percentage ?? null,
      first_prediction_date: detail?.first_prediction_date ?? null,
      last_prediction_date: detail?.last_prediction_date ?? null,
      status: performanceStatus(row.total_predictions, modelProgress?.first_valid_snapshot ?? null,
        modelProgress?.last_valid_snapshot ?? null, row.horizon_days, today),
    });
    grouped.set(row.model_id, metrics);
  }
  return Object.fromEntries([...grouped].map(([modelId, metrics]) => [
    modelId,
    performanceHorizons.map((horizon) => metrics.get(horizon) ?? emptyPerformanceHorizons().find((item) =>
      item.horizon_days === horizon)!),
  ]));
}

export async function getDashboardModelPerformance(
  commodity: MetalModelCommodity,
  dashboardModel: Promise<DashboardModel>,
): Promise<ModelPerformanceDashboard> {
  const fallback = emptyDashboard();
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    console.error("Model performance metrics are unavailable because the admin Supabase environment is not configured");
    return fallback;
  }

  try {
    const [admin, model] = await Promise.all([createPerformanceAdminClient(), dashboardModel]);
    const { data: systemModel, error: systemError } = await admin
      .from("models")
      .select("model_id")
      .eq("model_id", systemPerformanceModelIds[commodity])
      .eq("metal", commodity)
      .eq("active", true)
      .is("user_id", null)
      .limit(1)
      .maybeSingle<RegisteredModel>();
    if (systemError || !systemModel) {
      console.error("Could not load the system model performance registry", systemError?.code ?? "missing system model");
      return fallback;
    }

    const personalIds = model.status === "ready" ? model.models.map(({ id }) => id) : [];
    const ids = [systemModel.model_id, ...personalIds];
    const [metrics, details, progress, job] = await Promise.all([
      admin.from("model_performance_metrics")
        .select("model_id,horizon_days,total_predictions,correct_predictions,accuracy_percentage,average_forward_return,average_return_after_bullish_signals,average_return_after_bearish_signals")
        .in("model_id", ids).returns<PerformanceRow[]>(),
      admin.from("model_performance_details")
        .select("model_id,horizon_days,neutral_accuracy_percentage,first_prediction_date,last_prediction_date")
        .in("model_id", ids).returns<PerformanceDetails[]>(),
      admin.from("model_performance_progress")
        .select("model_id,first_valid_snapshot,last_valid_snapshot")
        .in("model_id", ids).returns<PerformanceProgress[]>(),
      admin.from("model_performance_job_runs")
        .select("snapshot_date,status,evaluations_updated,system_results")
        .order("started_at", { ascending: false }).limit(1)
        .maybeSingle<{ snapshot_date: string; status: "running" | "succeeded" | "failed";
          evaluations_updated: number | null; system_results: { metal: string; status: string }[] }>(),
    ]);
    if (metrics.error || details.error || progress.error || job.error) {
      console.error("Could not load model performance metrics", metrics.error?.code ?? details.error?.code ?? progress.error?.code ?? job.error?.code);
      return fallback;
    }

    const grouped = groupPerformance(metrics.data ?? [], details.data ?? [], progress.data ?? []);
    const system = grouped[systemModel.model_id] ?? emptyPerformanceHorizons();
    return {
      system: systemPerformanceDelayed(job.data, commodity, expectedPerformanceDate(new Date()))
        ? system.map((metric) => ({ ...metric, status: "delayed" as const })) : system,
      personal: Object.fromEntries(personalIds.map((id) => [id, grouped[id] ?? emptyPerformanceHorizons()])),
    };
  } catch (error) {
    console.error("Model performance dashboard failed", error instanceof Error ? error.message : "Unknown error");
    return fallback;
  }
}
