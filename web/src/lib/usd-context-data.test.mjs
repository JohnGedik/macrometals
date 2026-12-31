import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, test } from "node:test";

const stateKey = Symbol.for("macrometals.test.usd-context");
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return nextResolve("data:text/javascript,export%20%7B%7D", context);
    if (specifier === "@/lib/market-data-store") {
      const source = `
        const getState = () => globalThis[Symbol.for("macrometals.test.usd-context")];
        export async function readStoredMarketSeries(id) {
          const state = getState();
          state.reads.push(id);
          if (state.readError) throw new Error("stored read failed");
          const value = state.series.get(id);
          return value ? { state: value } : null;
        }
        export async function captureMarketSeries(id, metadata, value) {
          const state = getState();
          if (state.captureError) throw new Error("capture failed");
          state.series.set(id, value);
          state.captures.push({ id, metadata, value });
          return { changedObservations: value.points.length };
        }`;
      return nextResolve(`data:text/javascript,${encodeURIComponent(source)}`, context);
    }
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../", import.meta.url)).href, context);
    return nextResolve(specifier, context);
  },
});
const { readUsdContextSeries, refreshUsdRates, refreshUsdPositioning, refreshUsdEconomics, usdEconomicSeriesIds, usdEconomicGapObservations, usdYieldGapObservations } = await import("./usd-context-data.ts");
const { cftcUsdCotDefinition } = await import("./cftc-cot.ts");
const { fredSeriesDefinitions, parseFredObservations } = await import("./observation-data.ts");
after(() => hooks.deregister());

const flags = [
  "USD_CONTEXT_STORAGE_PERMITTED", "FRED_API_KEY",
  "FRED_IRLTLT01USM156N_PUBLIC_USE_CONFIRMED", "FRED_IRLTLT01DEM156N_PUBLIC_USE_CONFIRMED",
  "CFTC_COT_USD_INDEX_PUBLIC_USE_CONFIRMED",
  ...usdEconomicSeriesIds.map((id) => `FRED_${id}_PUBLIC_USE_CONFIRMED`),
];
async function withContext(body) {
  const previous = Object.fromEntries(flags.map((flag) => [flag, process.env[flag]]));
  const originalFetch = globalThis.fetch;
  const state = { series: new Map(), captures: [], calls: [], reads: [], release: "2026-12-15" };
  globalThis[stateKey] = state;
  for (const flag of flags) process.env[flag] = flag === "FRED_API_KEY" ? "test-key" : "true";
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    state.calls.push(url);
    if (url.pathname === "/fred/release/dates") return Response.json({ release_dates: [{ date: state.release }] });
    if (url.pathname === "/fred/series") {
      return state.badMetadata ? Response.json({ seriess: [] }) : Response.json({
        seriess: [{ id: url.searchParams.get("series_id"), last_updated: `${state.release} 08:00:00-05` }],
      });
    }
    if (url.pathname === "/fred/series/observations") {
      const id = url.searchParams.get("series_id");
      if (usdEconomicSeriesIds.includes(id)) {
        if (state.failEconomicDownload) return Response.json({ error: "unavailable" }, { status: 503 });
        const quarterly = ["GDPC1", "CLVMNACSCAB1GQEA19"].includes(id);
        return Response.json({ observations: [
          { date: quarterly ? "2025-07-01" : "2025-11-01", value: "100" },
          { date: quarterly ? "2026-07-01" : "2026-11-01", value: "105" },
        ] });
      }
      return Response.json({ observations: [
        { date: "2021-12-01", value: "1.1" },
        { date: "2022-02-01", value: "2.0" },
        { date: "2026-11-01", value: url.searchParams.get("series_id") === "IRLTLT01USM156N" ? "4.1" : "2.2" },
      ] });
    }
    if (url.hostname === "publicreporting.cftc.gov") {
      return Response.json([{
        cftc_contract_market_code: "098662", report_date_as_yyyy_mm_dd: "2026-12-30T00:00:00.000",
        lev_money_positions_long: "9000", lev_money_positions_short: "2000",
      }]);
    }
    throw new Error("Unexpected request");
  };
  try {
    await body(state);
  } finally {
    globalThis.fetch = originalFetch;
    delete globalThis[stateKey];
    for (const flag of flags) {
      if (previous[flag] === undefined) delete process.env[flag];
      else process.env[flag] = previous[flag];
    }
  }
}

test("FRED checks its release calendar but downloads only on a new release", async () => {
  await withContext(async (state) => {
    const now = new Date("2027-01-04T21:00:00Z");
    await refreshUsdRates(now);
    assert.equal(state.calls.filter((url) => url.pathname === "/fred/release/dates").length, 1);
    assert.equal(state.calls.filter((url) => url.pathname === "/fred/series/observations").length, 2);
    assert.equal(state.captures.length, 2);
    for (const capture of state.captures) {
      assert.ok(capture.value.points.every((point) => point.time >= Date.parse("2022-01-11T21:00:00Z") / 1000));
    }
    await refreshUsdRates(now);
    assert.equal(state.calls.filter((url) => url.pathname === "/fred/release/dates").length, 2);
    assert.equal(state.calls.filter((url) => url.pathname === "/fred/series/observations").length, 2);
    state.release = "2027-01-03";
    await refreshUsdRates(now);
    assert.equal(state.calls.filter((url) => url.pathname === "/fred/series/observations").length, 4);
  });

  test("economic context polls update metadata, downloads only changes, and requests monthly ECB averages", async () => {
    await withContext(async (state) => {
      const now = new Date("2027-01-04T21:00:00Z");
      await refreshUsdEconomics(now);
      assert.equal(state.calls.filter((url) => url.pathname === "/fred/series").length, 6);
      assert.equal(state.calls.filter((url) => url.pathname === "/fred/series/observations").length, 6);
      const ecb = state.calls.find((url) => url.pathname === "/fred/series/observations" && url.searchParams.get("series_id") === "ECBDFR");
      assert.equal(ecb.searchParams.get("frequency"), "m");
      assert.equal(ecb.searchParams.get("aggregation_method"), "avg");
      await refreshUsdEconomics(now);
      assert.equal(state.calls.filter((url) => url.pathname === "/fred/series").length, 12);
      assert.equal(state.calls.filter((url) => url.pathname === "/fred/series/observations").length, 6);
      assert.equal(state.captures.find(({ id }) => id === "usd-context:GDPC1").metadata.frequency, "quarterly");
      state.reads.length = 0;
      await Promise.all([readUsdContextSeries("GDPC1"), readUsdContextSeries("GDPC1")]);
      assert.deepEqual(state.reads, ["usd-context:GDPC1"]);
      for (const id of usdEconomicSeriesIds) process.env[`FRED_${id}_PUBLIC_USE_CONFIRMED`] = "false";
      assert.equal((await refreshUsdEconomics(now)).status, "disabled");
      assert.equal(state.calls.length, 18);
      assert.equal(await readUsdContextSeries("GDPC1"), null);
    });
  });

  test("economic refresh reports invalid metadata and download failures without replacing successful state", async () => {
    await withContext(async (state) => {
      const now = new Date("2027-01-04T21:00:00Z");
      await refreshUsdEconomics(now);
      const existing = state.series.get("usd-context:GDPC1");
      state.release = "2027-01-03";
      state.failEconomicDownload = true;
      await assert.rejects(refreshUsdEconomics(now), /economic context refresh failed/);
      assert.equal(state.series.get("usd-context:GDPC1"), existing);
      state.failEconomicDownload = false;
      state.badMetadata = true;
      await assert.rejects(refreshUsdEconomics(now), /economic context refresh failed/);
      assert.equal(state.series.get("usd-context:GDPC1"), existing);
    });
  });

  test("economic comparisons use matching periods and each region's own year-over-year growth", () => {
    const now = Date.parse("2026-12-31T21:00:00Z") / 1000;
    const parse = (id, entries) => parseFredObservations(`observation_date,${id}\n${entries.map(([date, value]) => `${date},${value}`).join("\n")}`, fredSeriesDefinitions[id], now);
    const us = parse("GDPC1", [["2025-07-01", 100], ["2026-07-01", 110]]);
    const eu = parse("CLVMNACSCAB1GQEA19", [["2025-07-01", 2000], ["2026-07-01", 2100]]);
    const growth = usdEconomicGapObservations(us, eu, "yoy", now);
    assert.equal(growth.length, 1);
    assert.ok(Math.abs(growth[0].value - 5) < 1e-10);
    assert.equal(growth[0].reportingPeriod.label, "2026-Q3");
    assert.equal(growth[0].reportingPeriod.end, "2026-09-30");
    assert.equal("provenance" in growth[0], false);
    assert.deepEqual(usdEconomicGapObservations(us.slice(1), eu, "yoy", now), []);
    assert.deepEqual(usdEconomicGapObservations(us, parse("CLVMNACSCAB1GQEA19", [["2025-04-01", 2000], ["2026-04-01", 2100]]), "yoy", now), []);
    assert.deepEqual(parse("GDPC1", [["2026-08-01", 100], ["2027-01-01", 110]]), []);
    const incomplete = parse("GDPC1", [["2025-10-01", 100], ["2026-10-01", 110]]);
    assert.deepEqual(usdEconomicGapObservations(incomplete, incomplete, "yoy", now), []);
    const cpi = parse("CPIAUCNS", [["2025-11-01", 100], ["2026-11-01", 105]]);
    const hicp = parse("CP0000EZ19M086NEST", [["2025-11-01", 200], ["2026-11-01", 206]]);
    assert.ok(Math.abs(usdEconomicGapObservations(cpi, hicp, "yoy", now)[0].value - 2) < 1e-10);
    assert.deepEqual(usdEconomicGapObservations(parse("FEDFUNDS", [["2026-11-01", 4.5]]), parse("ECBDFR", [["2026-11-01", 2.5]]), "level", now).map(({ value }) => value), [2]);
    const gap = usdYieldGapObservations(parse("IRLTLT01USM156N", [["2026-11-01", 4.5]]), parse("IRLTLT01DEM156N", [["2026-11-01", 2.5]]), now);
    assert.equal(gap[0].value, 2);
    assert.equal(gap[0].provenance.rawValue, 2);
    assert.equal(gap[0].provenance.seriesId, "USD-US-DE-10Y-YIELD-GAP");
  });
});

test("CFTC downloads only on release days and retains derived net positioning", async () => {
  await withContext(async (state) => {
    await refreshUsdPositioning(new Date("2027-01-05T21:00:00Z"));
    assert.equal(state.calls.length, 0);
    await refreshUsdPositioning(new Date("2027-01-04T21:00:00Z"));
    assert.equal(state.calls.length, 1);
    assert.match(state.calls[0].searchParams.get("$where"), /098662/);
    assert.equal(state.captures[0].value.points[0].value, 7);
    assert.doesNotMatch(JSON.stringify(state.captures), /lev_money_positions_long|lev_money_positions_short/);
    await refreshUsdPositioning(new Date("2027-01-04T22:00:00Z"));
    assert.equal(state.calls.length, 1);
    assert.equal((await readUsdContextSeries(cftcUsdCotDefinition.seriesId)).current, 7);
    process.env.CFTC_COT_USD_INDEX_PUBLIC_USE_CONFIRMED = "false";
    assert.equal(await readUsdContextSeries(cftcUsdCotDefinition.seriesId), null);
  });
});

test("permissions and storage failures do not trigger upstream observation downloads", async () => {
  await withContext(async (state) => {
    process.env.USD_CONTEXT_STORAGE_PERMITTED = "false";
    await refreshUsdRates(new Date("2027-01-04T21:00:00Z"));
    await refreshUsdPositioning(new Date("2027-01-04T21:00:00Z"));
    assert.equal(state.calls.length, 0);
    process.env.USD_CONTEXT_STORAGE_PERMITTED = "true";
    state.readError = true;
    await assert.rejects(refreshUsdRates(new Date("2027-01-04T21:00:00Z")), /USD rate refresh failed/);
    await assert.rejects(refreshUsdPositioning(new Date("2027-01-04T21:00:00Z")), /stored read failed/);
    assert.equal(state.calls.filter((url) => url.pathname !== "/fred/release/dates").length, 0);
    assert.equal(state.captures.length, 0);
  });
});
