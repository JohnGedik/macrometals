import "server-only";

import { getCommodityConfiguration } from "@/lib/commodity-config";
import { scoreCommodity, type CommodityConfiguration } from "@/lib/commodity-score";
import { getCommodityHeaderData, loadCommodityIndicators } from "@/lib/indicators";
import { getSourceRights } from "@/lib/source-rights";
import { isMetalModelCommodity, validModelWeights, type ModelWeights } from "@/lib/metal-model";
import { systemPerformanceModelIds } from "@/lib/model-performance-registry";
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
  system: boolean;
};

export type SnapshotFailure = {
  metal: string;
  modelName?: string;
  modelId?: string;
  system?: boolean;
  stage: "inputs" | "snapshot" | "price" | "signal";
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
  let storedScore = score;
  let storedSignal = signal;
  let storedPrice = assetPrice;
  if (data.created !== true) {
    const { data: existing, error } = await admin.from("model_snapshots")
      .select("score,signal,asset_price").eq("model_id", model.model_id)
      .eq("snapshot_date", snapshotDate).single<{ score: number | null; signal: string | null; asset_price: number | null }>();
    if (error || !existing) throw new Error(`Could not verify existing snapshot ${model.model_name}: ${error?.code ?? "not found"}`);
    storedScore = existing.score;
    storedSignal = existing.signal;
    storedPrice = existing.asset_price;
  }
  return {
    modelId: model.model_id,
    modelName: model.model_name,
    metal: model.metal,
    created: data.created === true,
    score: storedScore,
    signal: storedSignal,
    assetPrice: storedPrice,
    system: model.user_id === null,
  };
}

export async function createPerformanceAdminClient() {
  const { createAdminClient } = await import("@supabase/server/core");
  return createAdminClient();
}

class MarketPriceUnavailableError extends Error {
  readonly status = 503;
}

async function loadMetalInputs(config: CommodityConfiguration) {
  let lastHeader: Awaited<ReturnType<typeof getCommodityHeaderData>> | undefined;
  const [model, header] = await Promise.all([
    loadCommodityIndicators({ ...config, contextProvider: undefined }, "en").model,
    retryIdempotentOperation(async () => {
      lastHeader = await getCommodityHeaderData(config, true);
      if (lastHeader.price === null && getSourceRights("yahoo").allowed) {
        throw new MarketPriceUnavailableError(`Market price unavailable for ${config.commodity}`);
      }
      return lastHeader;
    }, { onRetry: logRetry(`${config.commodity} price`) }).catch((error: unknown) => {
      if (!(error instanceof MarketPriceUnavailableError) || !lastHeader) throw error;
      console.error("Daily model snapshot market price retries exhausted", { metal: config.commodity });
      return lastHeader;
    }),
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

  const saved = await retryIdempotentOperation(async () => {
    const { data, error } = await admin.from("model_snapshots")
      .select("model_id,score,signal,asset_price").eq("snapshot_date", snapshotDate)
      .in("model_id", models.map(({ model_id }) => model_id))
      .returns<{ model_id: string; score: number | null; signal: string | null; asset_price: number | null }[]>();
    if (error) throw new Error(`Could not load existing daily snapshots: ${error.code}`, { cause: error });
    return data ?? [];
  }, { onRetry: logRetry("existing snapshot lookup") });
  const savedByModel = new Map(saved.map((snapshot) => [snapshot.model_id, snapshot]));
  const pendingModels = models.filter((model) => !savedByModel.has(model.model_id));
  const metals = [...new Set(pendingModels.map((model) => model.metal))];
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
    const systemModel = isMetalModelCommodity(model.metal) &&
      model.model_id === systemPerformanceModelIds[model.metal] && model.user_id === null;
    if (model.user_id === null && !systemModel) {
      console.error("Active performance model has no owner and is not a system model", { modelId: model.model_id });
      failures.push({ metal: model.metal, modelId: model.model_id, system: false, stage: "snapshot" });
      return null;
    }
    const existing = savedByModel.get(model.model_id);
    if (existing) return {
      modelId: model.model_id, modelName: model.model_name, metal: model.metal,
      created: false, score: existing.score, signal: existing.signal,
      assetPrice: existing.asset_price, system: systemModel,
    };
    const input = inputs.get(model.metal);
    if (!input) return null;
    try {
      const indicatorIds = input.config.indicators.map(({ id }) => id);
      if (systemModel) {
        const weights = input.config.weights;
        if (!validModelWeights(weights, indicatorIds)) throw new Error(`Invalid configured system weights ${model.model_name}`);
        const version = await retryIdempotentOperation(async () => {
          const { data, error } = await admin.rpc("sync_system_performance_model", {
            p_model_id: model.model_id, p_weights: weights,
          });
          if (error) throw new Error(`Could not synchronize system model ${model.model_name}: ${error.code}`, { cause: error });
          if (typeof data !== "number") throw new Error(`Invalid system model version ${model.model_name}`);
          return data;
        }, { onRetry: logRetry(`system model synchronization for ${model.model_name}`) });
        model = { ...model, indicator_weights: weights, model_version: version };
      }
      if (!validModelWeights(model.indicator_weights, indicatorIds) ||
          !Number.isInteger(model.model_version) || model.model_version < 1) {
        throw new Error(`Invalid active model definition ${model.model_name}`);
      }
      const publishable = systemModel ? input.systemScore.publishable : true;
      const snapshotScore = calculateSnapshotScore(
        input.systemScore.indicators,
        model.indicator_weights,
        input.config.scoreRules.baseline,
        systemModel && !publishable,
      );
      const score = systemModel && !publishable ? null : snapshotScore.score;
      if (input.price === null || score === null) {
        const stage = input.price === null ? "price" : "signal";
        console.error("Daily model snapshot missing required data", { metal: model.metal, modelId: model.model_id, stage });
        failures.push({ metal: model.metal, modelName: model.model_name, modelId: model.model_id, system: systemModel, stage });
        return null;
      }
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
      failures.push({ metal: model.metal, modelName: model.model_name, modelId: model.model_id,
        system: systemModel, stage: "snapshot" });
      return null;
    }
  });
  const snapshots = (await Promise.all(snapshotJobs)).filter((snapshot): snapshot is SnapshotResult => snapshot !== null);
  for (const snapshot of snapshots) {
    if (snapshot.assetPrice === null || snapshot.signal === null) {
      failures.push({ metal: snapshot.metal, modelName: snapshot.modelName, modelId: snapshot.modelId,
        system: snapshot.system,
        stage: snapshot.assetPrice === null ? "price" : "signal" });
    }
  }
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
