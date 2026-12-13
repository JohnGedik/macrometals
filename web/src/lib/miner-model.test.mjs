import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { getMinerSectorModel } from "./miner-model.ts";

test("miner executive summaries render in Spanish for each metal and ETF availability", async () => {
  const dashboardUrl = new URL("../components/miners-dashboard.tsx", import.meta.url).href;
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "next/link") return nextResolve("data:text/javascript,export default function Link(props) { return props.children }", context);
      if (specifier === "@/components/miner-etf-chart") return nextResolve("data:text/javascript,export function MinerEtfChart() { return null }", context);
      if (specifier === "@/lib/miners-data") return nextResolve(new URL("./miners-data.ts", import.meta.url).href, context);
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url === dashboardUrl) {
        const source = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
          compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
        }).outputText;
        return { format: "module", source, shortCircuit: true };
      }
      return nextLoad(url, context);
    },
  });
  try {
    const { MinersDashboard } = await import(dashboardUrl);
    const etf = (symbol, relativeReturn, priceRatioDiscount, beta) => ({
      symbol, shortName: symbol, relativeReturn, priceRatioDiscount, beta,
      correlation: 0.8, annualizedVolatility: 58.4, dailyChange: null, oneYearReturn: null,
      observedAt: null, price: null, maxDrawdown: null, priceRatio: null, averagePriceRatio: null,
    });
    for (const [commodity, metal] of [["gold", "oro"], ["silver", "plata"], ["copper", "cobre"]]) {
      const model = getMinerSectorModel(commodity, new Date("2026-12-11T02:00:00Z"));
      for (const etfs of [[], [etf("ONE", null, -12, 1.2)], [etf("ONE", 5.6, 23, 1), etf("TWO", -2, -12, 1.57)]]) {
        const html = renderToStaticMarkup(React.createElement(MinersDashboard, { commodity, locale: "es", model, etfs }));
        const summary = html.match(/<section class="miners-etf-executive-summary"[\s\S]*?<\/section>/)?.[0];
        assert.ok(summary);
        assert.match(summary, new RegExp(`Perspectiva de las mineras de ${metal}`));
        assert.match(summary, /Factor principal para las mineras:/);
        assert.doesNotMatch(summary, /Executive summary|Bottom Line|Current reports|unavailable|discount|premium/);
        if (etfs.length === 1) assert.match(summary, /12 % de descuento/);
        if (etfs.length === 2) {
          assert.match(summary, /5,6 puntos porcentuales/);
          assert.match(summary, /23 % de prima/);
          assert.match(summary, /1,57x/);
          assert.match(summary, /En resumen:/);
        }
      }
    }
  } finally {
    hooks.deregister();
  }
});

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
