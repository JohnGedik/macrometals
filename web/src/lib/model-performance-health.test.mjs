import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { expectedPerformanceDate, pendingPerformanceReason, performanceJobHealthy } from "./model-performance-health-rules.ts";
import { performanceStatus, systemPerformanceDelayed } from "./model-performance-status.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return nextResolve("data:text/javascript,export%20%7B%7D", context);
    if (specifier === "@/lib/model-performance") {
      return nextResolve("data:text/javascript,export%20const%20createPerformanceAdminClient%20%3D%20async%20()%20%3D%3E%20globalThis.performanceHealthTestAdmin", context);
    }
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../", import.meta.url)).href, context);
    return nextResolve(specifier, context);
  },
});
const { getPerformanceJobHealth } = await import("./model-performance-health.ts");

test("health allows the daily job a one-hour completion window", () => {
  const before = new Date("2026-12-19T00:29:00Z");
  const after = new Date("2026-12-19T00:30:00Z");
  const job = { snapshot_date: "2026-12-17", status: "succeeded" };
  assert.equal(expectedPerformanceDate(before), "2026-12-17");
  assert.equal(performanceJobHealthy(job, before), true);
  assert.equal(performanceJobHealthy(job, after), false);
  assert.equal(performanceJobHealthy({ snapshot_date: "2026-12-18", status: "failed" }, after), false);
  assert.equal(performanceJobHealthy({ snapshot_date: "2026-12-18", status: "running" }, after), false);
  assert.equal(performanceJobHealthy(null, after), false);
});

test("pending predictions distinguish expired outcome windows from evaluations still possible", () => {
  const now = new Date("2026-12-19T02:15:00Z");
  assert.equal(pendingPerformanceReason("2026-12-08", now), "outcome window elapsed");
  assert.equal(pendingPerformanceReason("2026-12-09", now), "awaiting evaluation");
});

test("health preserves the total pending count while returning bounded system prediction details", async () => {
  const calls = [];
  globalThis.performanceHealthTestAdmin = {
    from(table) {
      return {
        select() { return this; },
        order() { return this; },
        limit(value) { calls.push([table, value]); return this; },
        async maybeSingle() {
          return { data: { status: "succeeded", snapshot_date: new Date().toISOString().slice(0, 10) }, error: null };
        },
        async returns() {
          return {
            count: 21, error: null,
            data: [{ model_id: "00000000-0000-4000-8000-000000000003", snapshot_date: "2000-01-01" }],
          };
        },
      };
    },
  };
  try {
    const health = await getPerformanceJobHealth();
    assert.equal(health.healthy, false);
    assert.equal(health.pending, 21);
    assert.deepEqual(health.pendingSamples, [
      { metal: "copper", snapshotDate: "2000-01-01", reason: "outcome window elapsed" },
    ]);
    assert.ok(calls.some(([table, limit]) => table === "model_performance_pending_7d" && limit === 20));
  } finally {
    delete globalThis.performanceHealthTestAdmin;
  }
});

test("system status reports failed, overdue and incomplete jobs without penalizing other metals", () => {
  const expected = "2026-12-17";
  const failed = { snapshot_date: "2026-12-18", status: "failed", evaluations_updated: 0,
    system_results: [{ metal: "gold", status: "ok" }, { metal: "copper", status: "price" }] };
  assert.equal(systemPerformanceDelayed(failed, "gold", expected), false);
  assert.equal(systemPerformanceDelayed(failed, "copper", expected), true);
  assert.equal(systemPerformanceDelayed({ ...failed, evaluations_updated: null }, "gold", expected), true);
  assert.equal(systemPerformanceDelayed({ ...failed, status: "running", snapshot_date: expected }, "gold", expected), true);
  assert.equal(systemPerformanceDelayed({ ...failed, status: "running" }, "gold", expected), false);
  assert.equal(systemPerformanceDelayed(null, "gold", expected), true);
});

test("performance status distinguishes maturity, stale data and missing outcomes", () => {
  const today = "2026-12-18";
  assert.equal(performanceStatus(0, null, null, 7, today), "waiting");
  assert.equal(performanceStatus(0, "2026-12-13", "2026-12-18", 7, today), "maturing");
  assert.equal(performanceStatus(0, "2026-12-01", "2026-12-18", 7, today), "delayed");
  assert.equal(performanceStatus(2, "2026-12-01", "2026-12-15", 7, today), "delayed");
  assert.equal(performanceStatus(2, "2026-12-01", "2026-12-18", 7, today), "available");
});
