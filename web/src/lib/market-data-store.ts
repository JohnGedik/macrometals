import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import type { Observation } from "@/lib/commodity-score";
import { supabaseFailureDiagnostics } from "@/lib/supabase/diagnostics";

type StoreMetadata = {
  provider: string;
  frequency: "daily" | "weekly" | "monthly" | "quarterly" | "annual" | "derived";
  unit: string;
  sourceUrl?: string;
};

type StoredSeries<T> = {
  state: T;
  refreshedAt: number;
};

const refreshScope = new AsyncLocalStorage<boolean>();
const bootstrapCaptures = new Set<Promise<unknown>>();
const failedStoredReads = new Set<string>();
const captureQueue: Array<() => void> = [];
let activeCaptures = 0;

function enqueueCapture<T>(operation: () => Promise<T>) {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activeCaptures += 1;
      operation().then(resolve, reject).finally(() => {
        activeCaptures -= 1;
        captureQueue.shift()?.();
      });
    };
    if (activeCaptures < 2) run();
    else captureQueue.push(run);
  });
}

export class MarketDataCaptureError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "MarketDataCaptureError";
  }
}

export function withMarketDataRefresh<T>(operation: () => Promise<T>) {
  return refreshScope.run(true, operation);
}

export function refreshingMarketData() {
  return refreshScope.getStore() === true;
}

function serializeState(state: unknown) {
  const serialized = JSON.stringify(state);
  if (!serialized) throw new Error("Market data state is not serializable");
  return serialized;
}

function semanticChecksum(state: unknown) {
  const semantic = JSON.stringify(state, (key, value) =>
    key === "retrievedAt" || key === "generatedAt" ? undefined : value);
  if (!semantic) throw new Error("Market data state is not serializable");
  return createHash("sha256").update(semantic).digest("hex");
}

export function marketDataStoreConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}

export async function readStoredMarketSeries<T>(seriesId: string, options: { strict?: boolean } = {}): Promise<StoredSeries<T> | null> {
  if (!marketDataStoreConfigured()) {
    if (options.strict) throw new MarketDataCaptureError("Market data storage is not configured");
    return null;
  }
  const startedAt = performance.now();
  try {
    const { createAdminClient } = await import("@supabase/server/core");
    const { data, error, status } = await createAdminClient()
      .from("market_data_series")
      .select("state,refreshed_at")
      .eq("series_id", seriesId)
      .abortSignal(AbortSignal.timeout(2_500))
      .maybeSingle();
    if (error) {
      failedStoredReads.add(seriesId);
      console.error("Stored market data read failed", { seriesId, ...supabaseFailureDiagnostics(error, status, startedAt) });
      if (options.strict) throw new MarketDataCaptureError(`Could not read ${seriesId}`);
      return null;
    }
    if (!data) {
      failedStoredReads.delete(seriesId);
      return null;
    }
    if (!data.state || typeof data.state !== "object") {
      failedStoredReads.add(seriesId);
      console.error("Stored market data read failed", { seriesId, kind: "invalid-state" });
      if (options.strict) throw new MarketDataCaptureError(`Invalid stored state for ${seriesId}`);
      return null;
    }
    const refreshedAt = Date.parse(data.refreshed_at) / 1000;
    if (!Number.isFinite(refreshedAt)) {
      failedStoredReads.add(seriesId);
      console.error("Stored market data read failed", { seriesId, kind: "invalid-refresh-time" });
      if (options.strict) throw new MarketDataCaptureError(`Invalid stored refresh time for ${seriesId}`);
      return null;
    }
    failedStoredReads.delete(seriesId);
    return { state: data.state as T, refreshedAt };
  } catch (error) {
    failedStoredReads.add(seriesId);
    console.error("Stored market data read failed", { seriesId, ...supabaseFailureDiagnostics(error, undefined, startedAt) });
    if (options.strict) throw error instanceof MarketDataCaptureError ? error : new MarketDataCaptureError(`Could not read ${seriesId}`, { cause: error });
    return null;
  }
}

export async function captureMarketSeries<T extends { points: readonly Observation[] }>(
  seriesId: string,
  metadata: StoreMetadata,
  state: T,
  options: { bootstrap?: boolean } = {},
) {
  const isRefresh = refreshingMarketData();
  return enqueueCapture(() => captureMarketSeriesNow(seriesId, metadata, state, options, isRefresh));
}

async function captureMarketSeriesNow<T extends { points: readonly Observation[] }>(
  seriesId: string,
  metadata: StoreMetadata,
  state: T,
  options: { bootstrap?: boolean },
  isRefresh: boolean,
) {
  if (!isRefresh && !options.bootstrap) {
    return {
      changedObservations: 0,
      checksum: semanticChecksum(state),
      skipped: true as const,
    };
  }
  if (!isRefresh && options.bootstrap && failedStoredReads.has(seriesId)) {
    console.warn("Skipping market data bootstrap after failed stored read", { seriesId });
    return { changedObservations: 0, checksum: semanticChecksum(state), skipped: true as const };
  }
  const serialized = serializeState(state);
  const checksum = semanticChecksum(state);
  if (!marketDataStoreConfigured()) {
    if (options.bootstrap) {
      return { changedObservations: 0, checksum, skipped: true as const };
    }
    throw new MarketDataCaptureError("Market data storage is not configured");
  }
  try {
    const { createAdminClient } = await import("@supabase/server/core");
    const observations = state.points.filter((point) =>
      Number.isFinite(point.time) && Number.isFinite(point.value));
    const { data, error } = await createAdminClient().rpc("capture_market_data_series", {
      p_series_id: seriesId,
      p_provider: metadata.provider,
      p_frequency: metadata.frequency,
      p_unit: metadata.unit,
      p_source_url: metadata.sourceUrl ?? null,
      p_state: JSON.parse(serialized),
      p_checksum: checksum,
      p_observations: observations,
    }).abortSignal(AbortSignal.timeout(5_000));
    if (error || typeof data !== "number") {
      throw new Error(`Market data capture failed: ${error?.message ?? "invalid response"}`, { cause: error });
    }
    return { changedObservations: data, checksum };
  } catch (error) {
    console.error("Market data capture failed", {
      seriesId,
      code: (error as { code?: unknown })?.code
        ?? (error instanceof Error && error.cause && typeof error.cause === "object"
          ? (error.cause as { code?: unknown }).code
          : undefined),
      error: error instanceof Error ? error.message : "Unknown error",
    });
    if (options.bootstrap && !isRefresh) {
      return { changedObservations: 0, checksum, skipped: false as const };
    }
    throw new MarketDataCaptureError(`Could not capture ${seriesId}`, {
      cause: error instanceof Error ? error : undefined,
    });
  }
}

export function captureMarketSeriesInBackground<T extends { points: readonly Observation[] }>(
  seriesId: string,
  metadata: StoreMetadata,
  state: T,
) {
  if (refreshingMarketData()) return captureMarketSeries(seriesId, metadata, state);
  const capture = captureMarketSeries(seriesId, metadata, state, { bootstrap: true })
    .finally(() => bootstrapCaptures.delete(capture));
  bootstrapCaptures.add(capture);
  return Promise.resolve();
}
