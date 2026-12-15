import assert from "node:assert/strict";
import test from "node:test";
import { retryIdempotentOperation } from "./model-performance-retry.ts";

test("idempotent operations retry transient server errors and return on recovery", async () => {
  let attempts = 0;
  const retryAttempts = [];
  const result = await retryIdempotentOperation(async () => {
    attempts += 1;
    if (attempts < 3) throw Object.assign(new Error("Service unavailable"), { status: 503 });
    return "captured";
  }, { baseDelayMs: 0, onRetry: (attempt) => retryAttempts.push(attempt) });

  assert.equal(result, "captured");
  assert.equal(attempts, 3);
  assert.deepEqual(retryAttempts, [1, 2]);
});

test("idempotent operations retry fetch timeouts", async () => {
  let attempts = 0;
  const result = await retryIdempotentOperation(async () => {
    attempts += 1;
    if (attempts === 1) throw new DOMException("Timed out", "TimeoutError");
    return "loaded";
  }, { baseDelayMs: 0 });

  assert.equal(result, "loaded");
  assert.equal(attempts, 2);
});

test("idempotent operations do not retry permanent failures", async () => {
  let attempts = 0;
  await assert.rejects(retryIdempotentOperation(async () => {
    attempts += 1;
    throw Object.assign(new Error("Invalid model definition"), { status: 400 });
  }, { baseDelayMs: 0 }), /Invalid model definition/);
  assert.equal(attempts, 1);
});
