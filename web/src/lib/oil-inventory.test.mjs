import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return nextResolve(new URL("./server-only.stub.mjs", import.meta.url).href, context);
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../", import.meta.url)).href, context);
    return nextResolve(specifier, context);
  },
});
const { calculateInventory, getOilInventory } = await import("./oil-inventory.ts");
hooks.deregister();

test("compares weekly changes with the closest week in each previous year", () => {
  const points = [
    ["2020-12-25", 100000], ["2021-01-01", 101000],
    ["2021-12-24", 100000], ["2021-12-31", 102000],
    ["2022-12-23", 100000], ["2022-12-30", 103000],
    ["2023-12-22", 100000], ["2023-12-29", 104000],
    ["2024-12-27", 100000], ["2025-01-03", 105000],
    ["2025-12-26", 100000], ["2026-01-02", 106000],
  ].map(([date, value]) => ({ date, value }));
  const result = calculateInventory(points.reverse());
  assert.equal(result.date, "2026-01-02");
  assert.equal(result.change, 6);
  assert.equal(result.average, 3);
  assert.ok(result.history.some((point) => point.time === Date.parse("2026-01-02T00:00:00Z") / 1000 && point.value === 6));
});

test("does not invent a seasonal average or bridge missing weeks", () => {
  const result = calculateInventory([{ date: "2026-01-02", value: 1000 }, { date: "2026-01-09", value: 2000 }]);
  assert.equal(result.date, "2026-01-09");
  assert.equal(result.change, 1);
  assert.equal(result.average, null);
  assert.equal(calculateInventory([{ date: "2026-01-02", value: 1000 }, { date: "2026-01-16", value: 2000 }]), null);
});

test("uses EIA's public demo key when no project key is configured", async () => {
  const originalFetch = globalThis.fetch;
  const key = process.env.EIA_API_KEY;
  delete process.env.EIA_API_KEY;
  globalThis.fetch = async (raw) => {
    const url = new URL(String(raw));
    assert.equal(url.searchParams.get("api_key"), "DEMO_KEY");
    return Response.json({
      response: {
        data: [
          { period: "2026-01-09", value: "102000" },
          { period: "2026-01-02", value: "101000" },
        ],
      },
    });
  };
  try {
    const result = await getOilInventory();
    assert.equal(result.date, "2026-01-09");
    assert.equal(result.change, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (key !== undefined) process.env.EIA_API_KEY = key;
  }
});

test("retries transient EIA inventory failures and trims the configured key", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.EIA_API_KEY;
  let requests = 0;
  process.env.EIA_API_KEY = "  test-key  ";
  globalThis.fetch = async (raw) => {
    requests++;
    const url = new URL(String(raw));
    assert.equal(url.searchParams.get("api_key"), "test-key");
    if (requests === 1) throw new DOMException("Timed out", "TimeoutError");
    const dates = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(Date.UTC(2026, 0, 9 - index * 7));
      return { period: date.toISOString().slice(0, 10), value: String(100000 + (5 - index) * 1000) };
    });
    return Response.json({ response: { data: dates } });
  };
  try {
    const result = await getOilInventory();
    assert.equal(requests, 2);
    assert.equal(result.date, "2026-01-09");
    assert.equal(result.change, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.EIA_API_KEY;
    else process.env.EIA_API_KEY = originalKey;
  }
});