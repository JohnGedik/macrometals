import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import ts from "typescript";
import { parseBlsReleaseSchedule, parseCftcSchedule, parseEiaSchedule } from "../lib/release-calendar-parser.ts";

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
      format: "module", shortCircuit: true,
      source: ts.transpileModule(String(result.source), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext } }).outputText,
    };
  },
});
const { ReleaseCalendar } = await import("./release-calendar.tsx");
const cftc = `<h3><strong>2026 Release Schedule</strong></h3><table><tr><td>Month</td><td>Dates</td></tr>
  <tr><td>December</td><td>28*</td><td>04</td><td>&nbsp;</td></tr></table>
  <h3>2027 Release Schedule</h3><table><tr><td>January</td><td>05*</td></tr></table>`;
const eia = `<table><thead><tr><th>Issue</th><th>Release date</th><th>Notes</th></tr></thead><tbody>
  <tr><td>January 2027</td><td>01/12/2027</td><td></td></tr>
  <tr><td>December 2026</td><td>12/08/2026 (Wednesday)</td><td></td></tr></tbody></table>`;
const bls = `<table><thead><tr><th>Release Date</th><th>Release Time</th><th>Release</th></tr></thead><tbody>
  <tr><td>December 15, 2026</td><td>8:30 AM</td><td>Consumer Price Index (November 2026)</td></tr>
  <tr><td>January 13, 2027</td><td>8:30 AM</td><td>Consumer Price Index (December 2026)</td></tr></tbody></table>`;
const ppi = `<table><thead><tr><th>Release Date</th><th>Release Time</th><th>Release</th></tr></thead><tbody>
  <tr><td>December 11, 2026</td><td>8:30 AM</td><td>Producer Price Index (November 2026)</td></tr>
  <tr><td>January 14, 2027</td><td>8:30 AM</td><td>Producer Price Index (December 2026)</td></tr></tbody></table>`;

test("official schedules use published dates, including delayed dates and year rollover", () => {
  assert.deepEqual(parseCftcSchedule(cftc), ["2026-12-04", "2026-12-28", "2027-01-05"]);
  assert.deepEqual(parseEiaSchedule(eia), ["2026-12-08", "2027-01-12"]);
  assert.deepEqual(parseBlsReleaseSchedule(bls), ["2026-12-15", "2027-01-13"]);
  assert.deepEqual(parseBlsReleaseSchedule(ppi), ["2026-12-11", "2027-01-14"]);
});

test("malformed, empty, and impossible schedules fail rather than inventing dates", () => {
  for (const html of ["", cftc.replace("28*", "32*"), cftc.replace("December", "Dec")]) {
    assert.throws(() => parseCftcSchedule(html));
  }
  for (const html of ["", eia.replace("01/12/2027", "02/30/2027"), eia.replace("12/08/2026 (Wednesday)", "TBD")]) {
    assert.throws(() => parseEiaSchedule(html));
  }
  for (const html of ["", bls.replace("December 15, 2026", "February 30, 2026"), bls.replace("January 13, 2027", "TBD")]) {
    assert.throws(() => parseBlsReleaseSchedule(html));
  }
});

const health = { kind: "sourced", status: "stale", source: "CFTC", url: "https://example.com/data", observedAt: 1796083200,
  reportingPeriod: { frequency: "weekly", start: "2026-11-24", end: "2026-11-24" } };
const releases = [{ id: "cftc", url: "https://example.com/schedule", schedule: { status: "available", dates: parseCftcSchedule(cftc) },
  indicatorIds: ["cot-positioning", "sample", "missing"] }];
const cards = [
  { id: "cot-positioning", name: "Positioning", value: "123 contracts", dataHealth: health },
  { id: "sample", name: "Sample", value: "999", dataHealth: { ...health, kind: "sample", status: "sample" } },
  { id: "missing", name: "Missing", value: "888", dataHealth: { ...health, status: "unavailable" } },
];
const render = (overrides = {}) => load(renderToStaticMarkup(createElement(ReleaseCalendar, {
  releases, cards, locale: "en", today: "2026-12-28", ...overrides,
})));

test("calendar includes today and next year, with separate stale observation and source", () => {
  const $ = render();
  assert.deepEqual($("time").map((_, el) => $(el).attr("datetime")).get(), ["2026-12-28", "2027-01-05"]);
  assert.match($(".release-calendar-observations").text(), /123 contracts.*Observation period:.*Stale/s);
  assert.equal($('a[href="https://example.com/data"]').length, 1);
  assert.doesNotMatch($(".release-calendar-observations").text(), /999|888/);
  assert.equal($(".release-calendar-observations strong").filter((_, el) => $(el).text() === "Observation unavailable").length, 2);
});

test("unavailable and exhausted schedules have different localized states", () => {
  let $ = render({ locale: "tr", releases: [{ ...releases[0], schedule: { status: "unavailable", dates: [] } }] });
  assert.match($(".release-calendar-card").text(), /Takvime ulaşılamıyor/);
  $ = render({ today: "2028-01-01" });
  assert.match($(".release-calendar-card").text(), /No upcoming dates listed/);
});

test("economic release cards show schedule dates without implying a latest observation", () => {
  const $ = render({ releases: [{ id: "cpi", url: "https://www.bls.gov/schedule/news_release/cpi.htm",
    schedule: { status: "available", dates: parseBlsReleaseSchedule(bls) }, indicatorIds: [] }], today: "2026-12-14" });
  assert.equal($(".release-calendar-card h3").text(), "U.S. Bureau of Labor Statistics: Consumer Price Index");
  assert.deepEqual($("time").map((_, el) => $(el).attr("datetime")).get(), ["2026-12-15", "2027-01-13"]);
  assert.equal($(".release-calendar-label").length, 1);
  assert.equal($(".release-calendar-observations").length, 0);
});

test("PPI is listed as an economic release without a latest observation", () => {
  const $ = render({ releases: [{ id: "ppi", url: "https://www.bls.gov/schedule/news_release/ppi.htm",
    schedule: { status: "available", dates: parseBlsReleaseSchedule(ppi) }, indicatorIds: [] }], today: "2026-12-14" });
  assert.equal($(".release-calendar-card h3").text(), "U.S. Bureau of Labor Statistics: Producer Price Index");
  assert.deepEqual($("time").map((_, el) => $(el).attr("datetime")).get(), ["2027-01-14"]);
  assert.equal($(".release-calendar-label").length, 1);
  assert.equal($(".release-calendar-observations").length, 0);
});
