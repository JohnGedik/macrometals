import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const key = Symbol.for("macrometals.test.performance-route");
registerHooks({
  resolve(specifier, context, nextResolve) {
    const state = "globalThis[Symbol.for('macrometals.test.performance-route')]";
    if (specifier === "@/lib/model-performance") {
      const source = `export const createPerformanceAdminClient = () => ${state}.admin;
        export const captureDailyModelSnapshots = () => ${state}.capture();
        export const evaluateDueModelPerformance = () => ${state}.evaluate();`;
      return nextResolve(`data:text/javascript,${encodeURIComponent(source)}`, context);
    }
    if (specifier === "@/lib/model-performance-health") {
      return nextResolve(`data:text/javascript,${encodeURIComponent(`export const getPerformanceJobHealth = () => ${state}.health();`)}`, context);
    }
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../", import.meta.url)).href, context);
    return nextResolve(specifier, context);
  },
});
const { GET } = await import("../app/api/cron/model-performance/route.ts");
const { GET: healthCheck } = await import("../app/api/health/model-performance/route.ts");
const authorization = { authorization: "Bearer performance-test-secret" };

function setup(batch) {
  const state = {
    batch, evaluations: 0, update: null,
    admin: {
      from() {
        return {
          insert() { return this; }, select() { return this; },
          async single() { return { data: { id: "run" }, error: null }; },
          update(value) { state.update = value; return this; },
          async eq() { return { error: null }; },
        };
      },
    },
    async capture() { return state.batch; },
    async evaluate() { state.evaluations += 1; return 2; },
  };
  globalThis[key] = state;
  return state;
}

test("cron rejects unauthorized calls without starting work", async () => {
  process.env.CRON_SECRET = "performance-test-secret";
  const state = setup(null);
  const response = await GET(new Request("http://localhost/api/cron/model-performance"));
  assert.equal(response.status, 401);
  assert.equal(state.evaluations, 0);
  assert.equal(state.update, null);
});

test("cron records success only after all system snapshots and evaluation complete", async () => {
  const snapshots = ["gold", "silver", "copper", "oil"].map((metal) =>
    ({ metal, system: true, modelId: metal, assetPrice: 1, signal: "neutral", created: true }));
  const state = setup({ snapshots, failures: [] });
  const response = await GET(new Request("http://localhost/api/cron/model-performance", { headers: authorization }));
  assert.equal(response.status, 200);
  assert.equal(state.evaluations, 1);
  assert.equal(state.update.status, "succeeded");
  assert.equal(state.update.system_results.every((item) => item.status === "ok"), true);
});

test("cron evaluates partial captures but records the missing system price as a failure", async () => {
  const snapshots = ["gold", "silver", "oil"].map((metal) =>
    ({ metal, system: true, modelId: metal, assetPrice: 1, signal: "neutral", created: true }));
  const state = setup({ snapshots, failures: [{ metal: "copper", modelId: "copper", system: true, stage: "price" }] });
  const response = await GET(new Request("http://localhost/api/cron/model-performance", { headers: authorization }));
  assert.equal(response.status, 502);
  assert.equal(state.evaluations, 1);
  assert.equal(state.update.status, "failed");
  assert.equal(state.update.system_results.find((item) => item.metal === "copper").status, "price");
});

test("public health check exposes only status and fails closed on database errors", async () => {
  const state = setup(null);
  state.health = async () => ({ healthy: true, job: { private: "not public" } });
  let response = await healthCheck();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "healthy" });
  const pendingSamples = [{ metal: "copper", snapshotDate: "2026-12-05", reason: "outcome window elapsed" }];
  state.health = async () => ({ healthy: false, job: { status: "succeeded" }, pending: 1, pendingSamples });
  const originalError = console.error;
  const messages = [];
  console.error = (...args) => messages.push(args);
  try {
    response = await healthCheck();
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: "unhealthy" });
    assert.deepEqual(messages[0][1].pendingSamples, pendingSamples);
    assert.equal(messages[0][1].pending, 1);
  } finally {
    console.error = originalError;
  }
  state.health = async () => { throw new Error("database failure"); };
  response = await healthCheck();
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: "unhealthy" });
});
