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

test("valuation metrics produce peer-relative and overall miner scores", () => {
  const observedAt = Date.parse("2026-12-10T12:00:00Z") / 1000;
  const valuations = [
    { ticker: "NEM", peRatio: 10, peBasis: "forward", enterpriseToEbitda: 5, priceToFreeCashFlow: 8, observedAt, sourceUrl: "https://finance.yahoo.com/quote/NEM/" },
    { ticker: "AEM", peRatio: 20, peBasis: "forward", enterpriseToEbitda: 10, priceToFreeCashFlow: 16, observedAt, sourceUrl: "https://finance.yahoo.com/quote/AEM/" },
    { ticker: "B", peRatio: 30, peBasis: "trailing", enterpriseToEbitda: 15, priceToFreeCashFlow: 24, observedAt, sourceUrl: "https://finance.yahoo.com/quote/B/" },
    { ticker: "AU", peRatio: 40, peBasis: "trailing", enterpriseToEbitda: 20, priceToFreeCashFlow: 32, observedAt, sourceUrl: "https://finance.yahoo.com/quote/AU/" },
  ];
  const model = getMinerSectorModel("gold", new Date("2026-12-11T02:00:00Z"), valuations);
  const newmont = model.miners.find((miner) => miner.ticker === "NEM");
  assert.equal(newmont.pePercentile, 100);
  assert.equal(newmont.valuationScore, 100);
  assert.equal(newmont.overallScore, Math.round(newmont.costScore * 0.8 + 20));
  assert.equal(model.valuationCoverage, 60);
  assert.equal(model.valuationPublishable, true);
  assert.notEqual(model.valuationScore, null);
  assert.notEqual(model.overallScore, null);
});

test("invalid and stale valuation metrics do not leak into the overall score", () => {
  const model = getMinerSectorModel("gold", new Date("2026-12-11T02:00:00Z"), [{
    ticker: "NEM",
    peRatio: -5,
    peBasis: "forward",
    enterpriseToEbitda: null,
    priceToFreeCashFlow: null,
    observedAt: Date.parse("2026-11-01T00:00:00Z") / 1000,
    sourceUrl: "https://finance.yahoo.com/quote/NEM/",
  }]);
  assert.equal(model.valuationCompanies, 0);
  assert.equal(model.overallScore, null);
  assert.notEqual(model.score, null);
});
