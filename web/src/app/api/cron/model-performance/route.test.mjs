import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const mocksUrl = `data:text/javascript,${encodeURIComponent(`
  export const captureDailyModelSnapshots = (...args) => globalThis.modelPerformanceJobMocks.capture(...args);
  export const evaluateDueModelPerformance = (...args) => globalThis.modelPerformanceJobMocks.evaluate(...args);
`)}`;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/model-performance") return { url: mocksUrl, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});

const { GET } = await import("./route.ts");
const previousSecret = process.env.CRON_SECRET;
process.env.CRON_SECRET = "test-cron-secret";
const request = () => new Request("https://example.test/api/cron/model-performance", {
  headers: { authorization: "Bearer test-cron-secret" },
});

test("the job still evaluates matured snapshots when snapshot capture throws", async () => {
  let evaluated = false;
  globalThis.modelPerformanceJobMocks = {
    capture: async () => { throw new Error("temporary snapshot failure"); },
    evaluate: async () => { evaluated = true; return 2; },
  };

  const response = await GET(request());
  const body = await response.json();
  assert.equal(response.status, 502);
  assert.equal(evaluated, true);
  assert.equal(body.snapshotsCompleted, false);
  assert.equal(body.evaluationCompleted, true);
  assert.equal(body.evaluationsUpdated, 2);
});

test("the job reports partial snapshot failures after evaluating completed snapshots", async () => {
  globalThis.modelPerformanceJobMocks = {
    capture: async () => ({
      snapshots: [{ created: true, assetPrice: 100 }],
      failures: [{ metal: "gold", stage: "snapshot" }],
    }),
    evaluate: async () => 1,
  };

  const response = await GET(request());
  const body = await response.json();
  assert.equal(response.status, 502);
  assert.equal(body.snapshotsCompleted, false);
  assert.equal(body.snapshotsCreated, 1);
  assert.equal(body.snapshotFailures, 1);
  assert.equal(body.evaluationCompleted, true);
});

test.after(() => {
  delete globalThis.modelPerformanceJobMocks;
  if (previousSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = previousSecret;
});
