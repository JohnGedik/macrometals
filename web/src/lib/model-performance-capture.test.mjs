import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

const stateKey = Symbol.for("macrometals.test.performance-capture");
const config = {
  commodity: "gold",
  indicators: [{ id: "factor" }],
  weights: { factor: 100 },
  scoreRules: { baseline: 50 },
};
const mockModule = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
registerHooks({
  resolve(specifier, context, nextResolve) {
    const state = "globalThis[Symbol.for('macrometals.test.performance-capture')]";
    const stubs = {
      "server-only": "export {};",
      "@/lib/commodity-config": `export const getCommodityConfiguration = () => ${state}.config;`,
      "@/lib/commodity-score": `export const scoreCommodity = () => ${state}.score;`,
      "@/lib/indicators": `export const loadCommodityIndicators = () => ({model: Promise.resolve({config: ${state}.config})}); export const getCommodityHeaderData = async () => ({price: ${state}.price});`,
      "@/lib/source-rights": "export const getSourceRights = () => ({allowed: true});",
      "@supabase/server/core": `export const createAdminClient = () => ${state}.admin;`,
    };
    if (specifier in stubs) return nextResolve(mockModule(stubs[specifier]), context);
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../", import.meta.url)).href, context);
    return nextResolve(specifier, context);
  },
});
const { captureDailyModelSnapshots } = await import("./model-performance.ts");

function setup({ price = 100, existing = null, saved = [], modelId = "00000000-0000-4000-8000-000000000001" } = {}) {
  const calls = [];
  const model = {
    model_id: modelId, model_name: "Gold Default Model", metal: "gold",
    indicator_weights: { old: 100 }, model_version: 1, user_id: null,
  };
  const admin = {
    from(table) {
      if (table === "models") return {
        select() { return this; }, eq() { return this; }, order() { return this; },
        async returns() { return { data: [model], error: null }; },
      };
      assert.equal(table, "model_snapshots");
      return {
        select() { return this; }, eq() { return this; }, in() { return this; },
        async returns() { return { data: saved, error: null }; },
        async single() { return { data: existing, error: null }; },
      };
    },
    async rpc(name, args) {
      calls.push({ name, args });
      if (name === "sync_system_performance_model") return { data: 2, error: null };
      assert.equal(name, "capture_model_snapshot");
      return { data: { created: existing === null }, error: null };
    },
  };
  globalThis[stateKey] = {
    config, price, admin,
    score: { publishable: true, indicators: [{ id: "factor", score: 60, current: 1 }] },
  };
  return calls;
}

test("system snapshots use synchronized current weights and version", async () => {
  const calls = setup();
  const result = await captureDailyModelSnapshots("2026-12-18");
  assert.equal(result.failures.length, 0);
  assert.deepEqual(calls[0].args.p_weights, { factor: 100 });
  assert.deepEqual(calls[1].args.p_weights_used, { factor: 100 });
  assert.equal(calls[1].args.p_model_version, 2);
});

test("a missing price does not consume the daily snapshot and a retry can capture it", async () => {
  const calls = setup({ price: null });
  const result = await captureDailyModelSnapshots("2026-12-18");
  assert.equal(result.failures[0].stage, "price");
  assert.equal(calls.some(({ name }) => name === "capture_model_snapshot"), false);
  globalThis[stateKey].price = 100;
  assert.equal((await captureDailyModelSnapshots("2026-12-18")).snapshots[0].created, true);
});

test("a retry reports the persisted snapshot rather than newly fetched inputs", async () => {
  setup({ existing: { score: 50, signal: null, asset_price: null } });
  const result = await captureDailyModelSnapshots("2026-12-18");
  assert.equal(result.snapshots[0].assetPrice, null);
  assert.equal(result.failures[0].stage, "price");
});

test("a saved valid snapshot remains successful if the source fails during a retry", async () => {
  const calls = setup({ price: null, saved: [{ model_id: "00000000-0000-4000-8000-000000000001", score: 60, signal: "bullish", asset_price: 100 }] });
  const result = await captureDailyModelSnapshots("2026-12-18");
  assert.equal(result.failures.length, 0);
  assert.equal(result.snapshots[0].created, false);
  assert.equal(calls.length, 0);
});

test("an ownerless non-system model is not synchronized as a system model", async () => {
  const calls = setup({ modelId: "orphan" });
  const result = await captureDailyModelSnapshots("2026-12-18");
  assert.equal(result.failures[0].modelId, "orphan");
  assert.equal(calls.length, 0);
});
