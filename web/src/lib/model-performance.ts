import "server-only";

import { getCommodityConfiguration } from "@/lib/commodity-config";
import { scoreCommodity, type CommodityConfiguration } from "@/lib/commodity-score";
import { getCommodityHeaderData, loadCommodityIndicators } from "@/lib/indicators";
import { getSourceRights } from "@/lib/source-rights";
import type { ModelWeights } from "@/lib/metal-model";
import {
  calculateSnapshotScore,
  classifyPerformanceSignal,
  scoringEngineVersion,
  type SnapshotIndicatorContribution,
} from "@/lib/model-performance-rules";
import { retryIdempotentOperation } from "@/lib/model-performance-retry";

type ActiveModel = {
  model_id: string;
  model_name: string;
  metal: string;
  indicator_weights: unknown;
  model_version: number;
  user_id: string | null;
};

type SnapshotResult = {
  modelId: string;
  modelName: string;
  metal: string;
  created: boolean;
  score: number | null;
  signal: string | null;
  assetPrice: number | null;
};

export type SnapshotFailure = {
  metal: string;
  modelName?: string;
  stage: "inputs" | "snapshot";
};

export type SnapshotBatchResult = {
  snapshots: SnapshotResult[];
  failures: SnapshotFailure[];
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Unknown error";
}

function logRetry(operation: string) {
  return (attempt: number, error: unknown) => {
    console.warn(`Daily model performance ${operation} retry`, { attempt, error: errorMessage(error) });
  };
}

function isWeights(value: unknown, indicatorIds: readonly string[]): value is ModelWeights {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const weights = value as Record<string, unknown>;
  return Object.keys(weights).length === indicatorIds.length && indicatorIds.every((id) =>
    typeof weights[id] === "number" && Number.isInteger(weights[id]) && Number(weights[id]) >= 0)
    && Object.values(weights).reduce<number>((total, weight) => total + Number(weight), 0) === 100;
}

async function captureSnapshot(
  admin: Awaited<ReturnType<typeof createPerformanceAdminClient>>,
  model: ActiveModel,
  snapshotDate: string,
  assetPrice: number | null,
  score: number | null,
  signal: string | null,
  weights: ModelWeights,
  contributions: SnapshotIndicatorContribution[],
): Promise<SnapshotResult> {
  const data = await retryIdempotentOperation(async () => {
    const { data, error } = await admin.rpc("capture_model_snapshot", {
      p_model_id: model.model_id,
      p_snapshot_date: snapshotDate,
      p_model_version: model.model_version,
      p_scoring_engine_version: scoringEngineVersion,
      p_score: score,
      p_signal: signal,
      p_asset_price: assetPrice,
      p_weights_used: weights,
      p_contributions: contributions,
    });
    if (error) {
      const details = [error.message, error.details, error.hint].filter(Boolean).join(" | ");
      throw new Error(`Could not capture model snapshot ${model.model_name}: ${error.code} - ${details}`, { cause: error });
    }
    if (!data || typeof data !== "object" || !("created" in data)) {
      throw new Error(`Could not capture model snapshot ${model.model_name}: invalid response`);
    }
    return data;
  }, { onRetry: logRetry(`snapshot capture for ${model.model_name}`) });
  return {
    modelId: model.model_id,
    modelName: model.model_name,
    metal: model.metal,
    created: data.created === true,
    score,
    signal,
    assetPrice,
  };
}

export async function createPerformanceAdminClient() {
  const { createAdminClient } = await import("@supabase/server/core");
  return createAdminClient();
}

async function loadMetalInputs(config: CommodityConfiguration) {
  const [model, header] = await Promise.all([
    loadCommodityIndicators({ ...config, contextProvider: undefined }, "en").model,
    getCommodityHeaderData(config, true),
  ]);
  if (header.price === null) {
    console.error("Daily model snapshot market price unavailable", {
      metal: config.commodity,
      automatedAccessConfirmed: process.env.YAHOO_FINANCE_AUTOMATED_ACCESS_CONFIRMED === "true",
      publicDistributionConfirmed: process.env.MARKET_DATA_PUBLIC_DISTRIBUTION_CONFIRMED === "true",
      yahooAllowed: getSourceRights("yahoo").allowed,
    });
  }
  return {
    config: model.config,
    systemScore: scoreCommodity(model.config),
    price: header.price,
  };
}

export async function captureDailyModelSnapshots(snapshotDate = new Date().toISOString().slice(0, 10)): Promise<SnapshotBatchResult> {
  const admin = await createPerformanceAdminClient();
  const models = await retryIdempotentOperation(async () => {
    const { data, error } = await admin
      .from("models")
      .select("model_id, model_name, metal, indicator_weights, model_version, user_id")
      .eq("active", true)
      .order("metal")
      .order("model_name")
      .returns<ActiveModel[]>();
    if (error) throw new Error(`Could not load active performance models: ${error.code}`, { cause: error });
    return data;
  }, { onRetry: logRetry("active model lookup") });
  if (!models?.length) throw new Error("No active performance models are registered");

  const metals = [...new Set(models.map((model) => model.metal))];
  const configs = new Map<string, CommodityConfiguration>();
  for (const metal of metals) {
    const config = getCommodityConfiguration(metal);
    if (!config) throw new Error(`Unknown performance metal: ${metal}`);
    configs.set(metal, config);
  }
  const inputs = new Map<string, Awaited<ReturnType<typeof loadMetalInputs>>>();
  const failures: SnapshotFailure[] = [];
  await Promise.all(metals.map(async (metal) => {
    try {
      const input = await retryIdempotentOperation(() => loadMetalInputs(configs.get(metal)!), {
        maxAttempts: 2,
        onRetry: logRetry(`${metal} input loading`),
      });
      inputs.set(metal, input);
    } catch (error) {
      console.error("Daily model snapshot inputs failed", { metal, error: errorMessage(error) });
      failures.push({ metal, stage: "inputs" });
    }
  }));

  const snapshotJobs = models.map(async (model): Promise<SnapshotResult | null> => {
    const input = inputs.get(model.metal);
    if (!input) return null;
    try {
      const indicatorIds = input.config.indicators.map(({ id }) => id);
      if (!isWeights(model.indicator_weights, indicatorIds) ||
          !Number.isInteger(model.model_version) || model.model_version < 1) {
        throw new Error(`Invalid active model definition ${model.model_name}`);
      }
      const systemModel = model.user_id === null;
      const publishable = systemModel ? input.systemScore.publishable : true;
      const snapshotScore = calculateSnapshotScore(
        input.systemScore.indicators,
        model.indicator_weights,
        input.config.scoreRules.baseline,
        systemModel && !publishable,
      );
      const score = systemModel && !publishable ? null : snapshotScore.score;
      return await captureSnapshot(
        admin,
        model,
        snapshotDate,
        input.price,
        score,
        classifyPerformanceSignal(score),
        model.indicator_weights,
        snapshotScore.contributions,
      );
    } catch (error) {
      console.error("Daily model snapshot failed", {
        modelId: model.model_id,
        modelName: model.model_name,
        metal: model.metal,
        error: errorMessage(error),
      });
      failures.push({ metal: model.metal, modelName: model.model_name, stage: "snapshot" });
      return null;
    }
  });
  const snapshots = (await Promise.all(snapshotJobs)).filter((snapshot): snapshot is SnapshotResult => snapshot !== null);
  return { snapshots, failures };
}

export async function evaluateDueModelPerformance(snapshotDate = new Date().toISOString().slice(0, 10)) {
  const admin = await createPerformanceAdminClient();
  const data = await retryIdempotentOperation(async () => {
    const { data, error } = await admin.rpc("evaluate_model_performance", { p_as_of: snapshotDate });
    if (error) throw new Error(`Could not evaluate model performance: ${error.code}`, { cause: error });
    if (typeof data !== "number") throw new Error("Could not evaluate model performance: invalid response");
    return data;
  }, { onRetry: logRetry("evaluation") });
  return data;
}
