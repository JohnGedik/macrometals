import test from "node:test";
import assert from "node:assert/strict";
import { calculateMinerEtfRisk } from "./miner-etf-risk.ts";

const start = Date.UTC(2026, 0, 1) / 1000;
const points = (values, offset = 0) => values.map((value, index) => ({
  time: start + index * 86400 + offset,
  value,
}));

test("miner ETF risk uses aligned one-year observations", () => {
  const metalValues = Array.from({ length: 60 }, (_, index) =>
    100 * (index % 2 ? 1.02 : 0.99) + Math.floor(index / 2));
  const etfValues = metalValues.map((value, index) => 100 + (value - 100) * 1.5
    + (index === 30 ? -15 : 0));
  const metal = { current: metalValues.at(-1), points: points(metalValues) };
  const etf = { current: etfValues.at(-1), points: points(etfValues, 3600) };
  const risk = calculateMinerEtfRisk(etf, metal);
  assert.ok(risk.beta !== null && risk.beta > 1);
  assert.ok(risk.correlation !== null && risk.correlation > 0.7);
  assert.ok(risk.annualizedVolatility !== null && risk.annualizedVolatility > 0);
  assert.ok(risk.maxDrawdown !== null && risk.maxDrawdown < 0);
  assert.equal(risk.priceRatio, metalValues.at(-1) / etfValues.at(-1));
  assert.ok(risk.averagePriceRatio !== null && risk.averagePriceRatio > 0);
  assert.ok(risk.priceRatioDiscount !== null);
});

test("miner ETF risk remains unavailable with an insufficient aligned sample", () => {
  const risk = calculateMinerEtfRisk(
    { current: 100, points: points([100, 101]) },
    { current: 100, points: points([100, 101]) },
  );
  assert.deepEqual(risk, {
    beta: null, correlation: null, annualizedVolatility: null, maxDrawdown: null,
    priceRatio: null, averagePriceRatio: null, priceRatioDiscount: null,
  });
});
