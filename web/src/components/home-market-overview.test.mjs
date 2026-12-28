import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import ts from "typescript";

const src = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const valuesKey = Symbol.for("macrometals.test.market-moves");
const modelsKey = Symbol.for("macrometals.test.market-models");
const callsKey = Symbol.for("macrometals.test.market-overview-calls");
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/indicators") {
      return nextResolve("data:text/javascript,export async function getCommodityMarketMove(config) { globalThis[Symbol.for('macrometals.test.market-overview-calls')].quotes.push(config.commodity); return globalThis[Symbol.for('macrometals.test.market-moves')][config.commodity]; }", context);
    }
    if (specifier === "@/lib/commodity-model-cache") {
      return nextResolve("data:text/javascript,export async function getCachedCommodityModel(commodity, locale) { globalThis[Symbol.for('macrometals.test.market-overview-calls')].models.push([commodity, locale]); return globalThis[Symbol.for('macrometals.test.market-models')][commodity]; }", context);
    }
    if (specifier === "next/link") return nextResolve("next/link.js", context);
    if (specifier.startsWith("@/")) return nextResolve(pathToFileURL(resolve(src, `${specifier.slice(2)}.ts`)).href, context);
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.endsWith(".tsx")) return nextLoad(url, context);
    const result = nextLoad(url, { ...context, format: "module" });
    return {
      format: "module",
      shortCircuit: true,
      source: ts.transpileModule(String(result.source), {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
      }).outputText,
    };
  },
});

const { HomeMarketOverview } = await import("./home-market-overview.tsx");
const { UsDebtClock } = await import("./us-debt-clock.tsx");
const observedAt = Date.parse("2026-12-04T20:30:00Z") / 1000;
globalThis[valuesKey] = {
  gold: { price: 2500.5, dailyChange: 1.25, observedAt },
  silver: { price: 30.75, dailyChange: -2.5, observedAt },
  copper: { price: 4.1234, dailyChange: 0, observedAt },
  oil: { price: null, dailyChange: null, observedAt: null },
};
const calculatedAt = Date.parse("2026-12-05T12:15:00Z");
globalThis[modelsKey] = Object.fromEntries(["gold", "silver", "copper", "oil"].map((commodity, index) => [commodity, {
  calculatedAt,
  summary: index === 0
    ? { score: null, status: "unavailable", statusLabel: "Unavailable", classification: "", positiveDrivers: [], negativeDrivers: [], effectiveCoverage: 0 }
    : { score: 60, status: "bullish", statusLabel: "Bullish", classification: "Supportive", positiveDrivers: [{ name: "Demand", contribution: 5 }], negativeDrivers: [{ name: "Dollar", contribution: -8 }], effectiveCoverage: 75 },
}]));

test("compact debt clock displays the amount and Treasury data date", () => {
  const snapshot = {
    amount: 38_000_000_000_000,
    dailyChange: 1_000_000_000,
    recordDate: "2026-12-04",
    capturedAt: "2026-12-05T12:00:00.000Z",
    sourceUrl: "https://fiscaldata.treasury.gov/",
    points: [],
  };
  const $ = load(renderToStaticMarkup(createElement(UsDebtClock, { snapshot, locale: "en", compact: true })));
  assert.equal($(".home-debt-clock-value").text(), "$38,000,000,000,000");
  assert.match($(".home-debt-clock a").text(), /U.S. Treasury data.*December 4, 2026/);
  assert.equal($(".home-debt-clock a").attr("href"), snapshot.sourceUrl);
  assert.doesNotMatch($(".home-debt-clock").text(), /estimated|live/i);
});

test("compact debt clock reports unavailable data", () => {
  const $ = load(renderToStaticMarkup(createElement(UsDebtClock, { snapshot: null, locale: "es", compact: true })));
  assert.match($('[role="status"]').text(), /no están disponibles/);
  assert.equal($(".home-debt-clock-value").length, 0);
});

test("market overview combines the existing quote and cached score for each commodity", async () => {
  globalThis[callsKey] = { quotes: [], models: [] };
  const $ = load(renderToStaticMarkup(await HomeMarketOverview({ locale: "en" })));
  assert.equal($("h2").text(), "Prices & macro scores");
  assert.deepEqual($(".home-market-move-heading h3").map((_, el) => $(el).text()).get(), ["Gold", "Silver", "Copper", "Oil"]);
  assert.deepEqual($(".home-market-move").map((_, el) => $(el).attr("href")).get(), ["/gold", "/silver", "/copper", "/oil"]);
  assert.deepEqual($(".home-market-move-price strong").map((_, el) => $(el).text()).get(), ["$2,500.50 / oz", "$30.75 / oz", "$4.123 / lb", "Price unavailable"]);
  assert.deepEqual($(".home-market-move-change").map((_, el) => $(el).text()).get(), ["+1.25%", "-2.50%", "0.00%", "Change unavailable"]);
  assert.deepEqual($(".home-macro-score-value").map((_, el) => $(el).text()).get(), ["—", "60/100", "60/100", "60/100"]);
  assert.match($(".home-score-context").eq(1).text(), /75%/);
  assert.match($(".home-score-context").eq(1).text(), /Dollar/);
  assert.match($(".home-market-move-price .home-market-move-time").first().text(), /Dec 4, 2026.*20:30.*UTC/);
  assert.match($(".home-market-move-score .home-market-move-time").first().text(), /Dec 5, 2026.*12:15.*UTC/);
  assert.equal($(".home-market-move-price .home-market-move-time").last().text(), "Observation time unavailable");
  assert.match($(".home-market-moves-note").text(), /previous session close/);
  assert.doesNotMatch($(".home-market-moves-note").text(), /Yahoo Finance|Weighted macro signals/);
  assert.deepEqual(globalThis[callsKey].quotes, ["gold", "silver", "copper", "oil"]);
  assert.deepEqual(globalThis[callsKey].models, ["gold", "silver", "copper", "oil"].map((commodity) => [commodity, "en"]));
});

test("market overview is localized in Turkish", async () => {
  globalThis[callsKey] = { quotes: [], models: [] };
  const $ = load(renderToStaticMarkup(await HomeMarketOverview({ locale: "tr" })));
  assert.equal($("h2").text(), "Fiyatlar ve makro puanlar");
  assert.deepEqual($(".home-market-move-heading h3").map((_, el) => $(el).text()).get(), ["Altın", "Gümüş", "Bakır", "Petrol"]);
  assert.equal($(".home-market-move-price strong").first().text(), "$2.500,50 / oz");
  assert.equal($(".home-market-move-change").first().text(), "+1,25%");
  assert.equal($(".home-market-move-change").last().text(), "Değişim mevcut değil");
  assert.doesNotMatch($(".home-market-moves-note").text(), /Yahoo Finance|Ağırlıklı makro sinyaller/);
});
