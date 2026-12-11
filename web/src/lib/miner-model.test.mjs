import test from "node:test";
import assert from "node:assert/strict";
import { getMinerSectorModel } from "./miner-model.ts";

test("gold miner model publishes only after reviewed filing coverage is sufficient", () => {
  const model = getMinerSectorModel("gold", new Date("2026-12-11T02:00:00Z"));
  assert.equal(model.coverage, 80);
  assert.notEqual(model.score, null);
  assert.equal(model.publishable, true);
  assert.equal(model.companies.length, 5);
  assert.equal(model.freshCompanies, 4);
  assert.ok(model.miners.every((miner) => miner.sourceUrl.startsWith("https://")));
  const newmont = model.miners.find((miner) => miner.ticker === "NEM");
  assert.equal(newmont.cost, 1454);
  assert.equal(newmont.cashMarginPerUnit, 2863);
  assert.equal(model.marginDistribution.sampleSize, 4);
  assert.equal(model.stressScenarios.length, 3);
  assert.ok(model.stressScenarios.every((scenario) => scenario.medianMargin !== null));
});

test("silver model publishes a basis-aware partial score", () => {
  const silver = getMinerSectorModel("silver", new Date("2026-12-11T02:00:00Z"));
  assert.equal(silver.coverage, 60);
  assert.equal(silver.publishable, true);
  assert.notEqual(silver.score, null);
  assert.equal(silver.miners.find((miner) => miner.ticker === "AG").peerCostPercentile, null);
});

test("copper model publishes with separately labeled cash-cost bases", () => {
  const copper = getMinerSectorModel("copper", new Date("2026-12-11T02:00:00Z"));
  assert.equal(copper.coverage, 60);
  assert.equal(copper.publishable, true);
  assert.notEqual(copper.score, null);
  assert.ok(copper.miners.every((miner) => miner.peerCostPercentile === null));
  assert.ok(copper.miners.every((miner) => miner.cashMarginPerUnit > 0));
});
