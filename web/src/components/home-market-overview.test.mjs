import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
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
const { PriceRelationship } = await import("./price-relationship.tsx");
const observedAt = Date.parse("2026-12-04T20:30:00Z") / 1000;
globalThis[valuesKey] = {
  gold: { price: 2500.5, dailyChange: 1.25, observedAt },
  silver: { price: 30.75, dailyChange: -2.5, observedAt },
  copper: { price: 4.1234, dailyChange: 0, observedAt },
  oil: { price: null, dailyChange: null, observedAt: null },
  usd: { price: 119.25, dailyChange: -0.5, observedAt },
};
const calculatedAt = Date.parse("2026-12-05T12:15:00Z");
globalThis[modelsKey] = Object.fromEntries(["gold", "silver", "copper", "oil", "usd"].map((commodity, index) => [commodity, {
  calculatedAt,
  summary: index === 0
    ? { score: null, status: "unavailable", statusLabel: "Unavailable", classification: "", positiveDrivers: [], negativeDrivers: [], effectiveCoverage: 0 }
    : { score: 60, status: "bullish", statusLabel: "Bullish", classification: "Supportive", positiveDrivers: [{ name: "Demand", contribution: 5 }], negativeDrivers: [{ name: "Dollar", contribution: -8 }], effectiveCoverage: 75 },
}]));

test("USD relationship labels identify the benchmark and avoid self-correlation", () => {
  for (const locale of ["en", "tr", "es"]) {
    const self = load(renderToStaticMarkup(PriceRelationship({
      commodityName: "USD", indicatorName: "Broad index", indicatorId: "dxy", benchmark: "usd-index", locale,
    })));
    assert.ok(self(".price-relationship-note").text());
    assert.equal(self(".price-relationship-correlation").length, 0);
    const real = load(renderToStaticMarkup(PriceRelationship({
      commodityName: "USD", indicatorName: "Real yield", indicatorId: "real-rates", benchmark: "usd-index",
      correlation: 0.5, evidence: { observations: 5, start: 1700000000, end: 1700500000 }, locale,
    })));
    assert.notEqual(real("h4").text(), self(".price-relationship-note").text());
    assert.equal(real("h4").text(), self("h4").text());
    assert.match(real(".price-relationship-correlation").text(), /0[.,]50/);
    assert.ok(real(".price-relationship-note").text().includes("5"));
  }
});

test("market overview combines each market value and cached score", async () => {
  globalThis[callsKey] = { quotes: [], models: [] };
  const $ = load(renderToStaticMarkup(await HomeMarketOverview({ locale: "en" })));
  assert.equal($("h2").text(), "Prices & macro scores");
  assert.deepEqual($(".home-market-move-heading h3").map((_, el) => $(el).text()).get(), ["Gold", "Silver", "Copper", "Oil", "USD"]);
  assert.deepEqual($(".home-market-move").map((_, el) => $(el).attr("href")).get(), ["/gold", "/silver", "/copper", "/oil", "/usd"]);
  assert.deepEqual($(".home-market-move-price strong").map((_, el) => $(el).text()).get(), ["$2,500.50 / oz", "$30.75 / oz", "$4.123 / lb", "Price unavailable", "119.25 index points"]);
  assert.deepEqual($(".home-market-move-change").map((_, el) => $(el).text()).get(), ["+1.25%", "-2.50%", "0.00%", "Change unavailable", "-0.50%"]);
  assert.deepEqual($(".home-macro-score-value").map((_, el) => $(el).text()).get(), ["—", "60/100", "60/100", "60/100", "60/100"]);
  assert.match($(".home-score-context").eq(1).text(), /75%/);
  assert.match($(".home-score-context").eq(1).text(), /Dollar/);
  assert.match($(".home-market-move-price .home-market-move-time").first().text(), /Dec 4, 2026.*20:30.*UTC/);
  assert.match($(".home-market-move-score .home-market-move-time").first().text(), /Dec 5, 2026.*12:15.*UTC/);
  assert.equal($(".home-market-move-price .home-market-move-time").eq(3).text(), "Observation time unavailable");
  assert.match($(".home-market-moves-note").text(), /previous session close/);
  assert.doesNotMatch($(".home-market-moves-note").text(), /Yahoo Finance|Weighted macro signals/);
  assert.deepEqual(globalThis[callsKey].quotes, ["gold", "silver", "copper", "oil", "usd"]);
  assert.deepEqual(globalThis[callsKey].models, ["gold", "silver", "copper", "oil", "usd"].map((commodity) => [commodity, "en"]));
});

test("market overview is localized in Turkish", async () => {
  globalThis[callsKey] = { quotes: [], models: [] };
  const $ = load(renderToStaticMarkup(await HomeMarketOverview({ locale: "tr" })));
  assert.equal($("h2").text(), "Fiyatlar ve makro puanlar");
  assert.deepEqual($(".home-market-move-heading h3").map((_, el) => $(el).text()).get(), ["Altın", "Gümüş", "Bakır", "Petrol", "ABD Doları"]);
  assert.equal($(".home-market-move-price strong").first().text(), "$2.500,50 / oz");
  assert.equal($(".home-market-move-change").first().text(), "+1,25%");
  assert.equal($(".home-market-move-change").eq(3).text(), "Değişim mevcut değil");
  assert.doesNotMatch($(".home-market-moves-note").text(), /Yahoo Finance|Ağırlıklı makro sinyaller/);
});
