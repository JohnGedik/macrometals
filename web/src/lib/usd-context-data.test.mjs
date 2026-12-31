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
const { readUsdContextSeries, refreshUsdRates, refreshUsdPositioning } = await import("./usd-context-data.ts");
const { cftcUsdCotDefinition } = await import("./cftc-cot.ts");
after(() => hooks.deregister());

const flags = [
  "USD_CONTEXT_STORAGE_PERMITTED", "FRED_API_KEY",
  "FRED_IRLTLT01USM156N_PUBLIC_USE_CONFIRMED", "FRED_IRLTLT01DEM156N_PUBLIC_USE_CONFIRMED",
  "CFTC_COT_USD_INDEX_PUBLIC_USE_CONFIRMED",
];
async function withContext(body) {
  const previous = Object.fromEntries(flags.map((flag) => [flag, process.env[flag]]));
  const originalFetch = globalThis.fetch;
  const state = { series: new Map(), captures: [], calls: [], release: "2026-12-15" };
  globalThis[stateKey] = state;
  for (const flag of flags) process.env[flag] = flag === "FRED_API_KEY" ? "test-key" : "true";
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    state.calls.push(url);
    if (url.pathname === "/fred/release/dates") return Response.json({ release_dates: [{ date: state.release }] });
    if (url.pathname === "/fred/series/observations") {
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
