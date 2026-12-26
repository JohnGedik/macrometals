import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, test } from "node:test";

const stateKey = Symbol.for("macrometals.test.market-data-store");
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return nextResolve("data:text/javascript,export%20%7B%7D", context);
    if (specifier === "@supabase/server/core") {
      const source = "export const createAdminClient = () => globalThis[Symbol.for('macrometals.test.market-data-store')].client;";
      return nextResolve(`data:text/javascript,${encodeURIComponent(source)}`, context);
    }
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../", import.meta.url)).href, context);
    return nextResolve(specifier, context);
  },
});
const { captureMarketSeries, readStoredMarketSeries, withMarketDataRefresh } = await import("./market-data-store.ts");
after(() => hooks.deregister());

const metadata = { provider: "test", frequency: "daily", unit: "test" };
const sample = { points: [{ time: 1, value: 2 }] };

function setup() {
  const state = {
    reads: new Map(),
    calls: [],
    capture: async () => ({ data: 1, error: null }),
  };
  state.client = {
    from() {
      let seriesId;
      let signal;
      return {
        select() { return this; },
        eq(_column, id) { seriesId = id; return this; },
        abortSignal(value) { signal = value; return this; },
        maybeSingle() { return state.reads.get(seriesId)(signal); },
      };
    },
    rpc(_name, params) {
      state.calls.push(params.p_series_id);
      return { abortSignal() { return state.capture(params.p_series_id); } };
    },
  };
  globalThis[stateKey] = state;
  return state;
}

async function withStore(testBody) {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousState = globalThis[stateKey];
  const previousError = console.error;
  const previousWarn = console.warn;
  process.env.SUPABASE_URL = "https://example.test";
  process.env.SUPABASE_SECRET_KEY = "test-key";
  console.error = () => {};
  console.warn = () => {};
  try {
    await testBody(setup());
  } finally {
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
    globalThis[stateKey] = previousState;
    console.error = previousError;
    console.warn = previousWarn;
  }
}

test("stored reads allow a slow response but remain bounded", async () => {
  await withStore(async (state) => {
    const response = { data: { state: sample, refreshed_at: "2026-01-01T00:00:00Z" }, error: null, status: 200 };
    const delayedRead = (delay) => (signal) => new Promise((resolve) => {
      const timer = setTimeout(() => resolve(response), delay);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        resolve({ data: null, error: { message: "TimeoutError: timeout" }, status: 0 });
      }, { once: true });
    });
    state.reads.set("test:slow", delayedRead(1_200));
    state.reads.set("test:stalled", delayedRead(4_000));
    const started = performance.now();
    const [slow, stalled] = await Promise.all([
      readStoredMarketSeries("test:slow"),
      readStoredMarketSeries("test:stalled"),
    ]);
    assert.deepEqual(slow.state, sample);
    assert.equal(stalled, null);
    assert.ok(performance.now() - started >= 2_300);
  });
});

test("failed reads suppress only bootstrap writes until the series can be read again", async () => {
  await withStore(async (state) => {
    const id = "test:failed";
    state.reads.set(id, async () => ({ data: null, error: { message: "TimeoutError: timeout" }, status: 0 }));
    assert.equal(await readStoredMarketSeries(id), null);
    assert.equal((await captureMarketSeries(id, metadata, sample, { bootstrap: true })).skipped, true);
    await captureMarketSeries("test:other", metadata, sample, { bootstrap: true });
    await withMarketDataRefresh(() => captureMarketSeries(id, metadata, sample));
    assert.deepEqual(state.calls, ["test:other", id]);

    state.reads.set(id, async () => ({ data: null, error: null, status: 200 }));
    assert.equal(await readStoredMarketSeries(id), null);
    await captureMarketSeries(id, metadata, sample, { bootstrap: true });
    assert.deepEqual(state.calls, ["test:other", id, id]);

    state.reads.set(id, async () => ({ data: null, error: { message: "TimeoutError: timeout" }, status: 0 }));
    await readStoredMarketSeries(id);
    state.reads.set(id, async () => ({
      data: { state: sample, refreshed_at: "2026-01-01T00:00:00Z" }, error: null, status: 200,
    }));
    assert.deepEqual((await readStoredMarketSeries(id)).state, sample);
    await captureMarketSeries(id, metadata, sample, { bootstrap: true });
    assert.deepEqual(state.calls, ["test:other", id, id, id]);
  });
});

test("a read failure also suppresses bootstrap writes already queued", async () => {
  await withStore(async (state) => {
    const pending = new Map();
    state.capture = (id) => new Promise((resolve) => pending.set(id, resolve));
    const first = captureMarketSeries("test:block-1", metadata, sample, { bootstrap: true });
    const second = captureMarketSeries("test:block-2", metadata, sample, { bootstrap: true });
    const queued = captureMarketSeries("test:queued-failure", metadata, sample, { bootstrap: true });
    await new Promise((resolve) => setImmediate(resolve));
    state.reads.set("test:queued-failure", async () => ({
      data: null, error: { message: "TimeoutError: timeout" }, status: 0,
    }));
    await readStoredMarketSeries("test:queued-failure");
    pending.get("test:block-1")({ data: 1, error: null });
    assert.equal((await queued).skipped, true);
    assert.deepEqual(state.calls, ["test:block-1", "test:block-2"]);
    pending.get("test:block-2")({ data: 1, error: null });
    await Promise.all([first, second]);
  });
});

test("queued authorized refresh captures retain their refresh context", async () => {
  await withStore(async (state) => {
    const pending = new Map();
    state.capture = (id) => new Promise((resolve) => pending.set(id, resolve));
    const first = captureMarketSeries("test:queue-1", metadata, sample, { bootstrap: true });
    const second = captureMarketSeries("test:queue-2", metadata, sample, { bootstrap: true });
    const refresh = withMarketDataRefresh(() => captureMarketSeries("test:queue-refresh", metadata, sample));
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(state.calls, ["test:queue-1", "test:queue-2"]);
    pending.get("test:queue-1")({ data: 1, error: null });
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(state.calls, ["test:queue-1", "test:queue-2", "test:queue-refresh"]);
    pending.get("test:queue-2")({ data: 1, error: null });
    pending.get("test:queue-refresh")({ data: 1, error: null });
    await Promise.all([first, second, refresh]);
  });
});
