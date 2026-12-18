import assert from "node:assert/strict";
import test from "node:test";
import { expectedPerformanceDate, performanceJobHealthy } from "./model-performance-health-rules.ts";
import { performanceStatus, systemPerformanceDelayed } from "./model-performance-status.ts";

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
