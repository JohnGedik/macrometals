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
registerHooks({
  resolve(specifier, context, nextResolve) {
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

const { MacroDrivers } = await import("./macro-drivers.tsx");
const names = ["fresh", "fresh-other", "fresh-negative", "stale", "missing", "comparison", "sample", "unapproved"];
const config = {
  commodity: "gold",
  indicators: names.map((id) => ({ id, name: { en: id, tr: id } })),
  weights: { fresh: 20, "fresh-other": 10, "fresh-negative": 10, stale: 5, missing: 20, comparison: 15, sample: 10, unapproved: 10 },
  scoringPolicy: { requiredIndicators: ["stale"] },
};
const cards = [
  { id: "fresh", scoreExclusion: null },
  { id: "fresh-other", scoreExclusion: null },
  { id: "fresh-negative", scoreExclusion: null },
  { id: "stale", scoreExclusion: "unavailable", dataHealth: { status: "stale" } },
  { id: "missing", scoreExclusion: "unavailable", dataHealth: { status: "unavailable" } },
  { id: "comparison", scoreExclusion: "unavailable", dataHealth: { status: "fresh" } },
  { id: "sample", scoreExclusion: "sample" },
  { id: "unapproved", scoreExclusion: "unapproved" },
];
const summary = {
  score: 60,
  positiveDrivers: [{ id: "fresh", name: "Positive input", contribution: 4.5, weight: 20, score: 70 }, { id: "fresh-other", name: "Second positive", contribution: 1, weight: 10, score: 60 }],
  negativeDrivers: [{ id: "fresh-negative", name: "Negative input", contribution: -2, weight: 10, score: 30 }],
};
const render = (overrides = {}) => load(renderToStaticMarkup(createElement(MacroDrivers, {
  summary, cards, config, locale: "en", ...overrides,
})));

test("score drivers show the original contributions and reasons for excluded inputs", () => {
  const $ = render();
  assert.match($(".macro-driver-columns").text(), /Positive input\+4\.50 pts/);
  assert.match($(".macro-driver-columns").text(), /Second positive\+1\.00 pts/);
  assert.match($(".macro-driver-columns").text(), /Negative input-2\.00 pts/);
  assert.deepEqual($(".score-excluded-inputs li").map((_, el) => $(el).text()).get(), [
    "stale · Stale data · Critical input",
    "missing · Data unavailable",
    "comparison · No usable score input or comparison",
    "sample · Reference-only sample",
    "unapproved · Not approved for scoring",
  ]);
  assert.equal($(".score-excluded-inputs a").first().attr("href"), "#score-input-stale");
});

test("withheld scores do not reveal contributions but still explain excluded inputs in Turkish", () => {
  const $ = render({ summary: { ...summary, score: null }, locale: "tr" });
  assert.match($(".macro-drivers").text(), /puan katkıları gösterilmez/);
  assert.equal($(".macro-driver-columns").length, 0);
  assert.match($(".score-excluded-inputs").text(), /stale · Eski veri · Kritik girdi/);
});

test("empty drivers and complete inputs are described explicitly", () => {
  const $ = render({
    cards: cards.map((card) => ({ ...card, scoreExclusion: null })),
    summary: { ...summary, positiveDrivers: [], negativeDrivers: [] },
  });
  assert.match($(".macro-driver-columns").text(), /No positive contributors/);
  assert.match($(".macro-driver-columns").text(), /No negative contributors/);
  assert.match($(".score-excluded-inputs").text(), /No configured inputs are excluded/);
});
