import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, test } from "node:test";

const stateKey = Symbol.for("macrometals.test.usd-cron");
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    let source;
    if (specifier === "@supabase/server/core") {
      source = `export const createAdminClient = () => globalThis[Symbol.for("macrometals.test.usd-cron")].client;`;
    } else if (specifier === "next/cache") {
      source = `export const revalidateTag = () => { globalThis[Symbol.for("macrometals.test.usd-cron")].revalidations++; };`;
    } else if (specifier === "@/lib/market-data-store") {
      source = "export const withMarketDataRefresh = (operation) => operation();";
    } else if (specifier === "@/lib/usd-context-data") {
      source = `
        const state = () => globalThis[Symbol.for("macrometals.test.usd-cron")];
        export async function refreshUsdRates() { state().calls.fred++; if (state().failFred) throw new Error("FRED failed"); return { status: "completed", changed: state().changed }; }
        export async function refreshUsdEconomics() { state().economicCalls++; if (state().failEconomics) throw new Error("Economic feed failed"); return { status: "completed", changed: state().economicChanged }; }
        export async function refreshUsdPositioning() { state().calls.cftc++; return { status: "completed", changed: state().changed }; }`;
    }
    if (source) return nextResolve(`data:text/javascript,${encodeURIComponent(source)}`, context);
    return nextResolve(specifier, context);
  },
});
const { GET } = await import("./route.ts");
after(() => hooks.deregister());

async function withCron(body) {
  const previous = process.env.CRON_SECRET;
  const originalError = console.error;
  const state = { claims: new Map(), calls: { fred: 0, cftc: 0 }, economicCalls: 0, revalidations: 0 };
  state.client = {
    rpc(name, args) {
      return { async abortSignal() {
        if (name === "prune_usd_context_data") return state.failCleanup ? { data: null, error: { code: "failed" } } : { data: 0, error: null };
        const existing = state.claims.get(args.p_job);
        if (name === "claim_usd_context_refresh") {
          if (existing?.status === "completed" || existing?.status === "running") return { data: false, error: null };
          state.claims.set(args.p_job, { token: args.p_token, status: "running" });
          return { data: true, error: null };
        }
        if (name === "finish_usd_context_refresh" && existing?.token === args.p_token) {
          existing.status = args.p_success ? "completed" : "failed";
          return { data: true, error: null };
        }
        return { data: null, error: { code: "unexpected" } };
      } };
    },
  };
  globalThis[stateKey] = state;
  process.env.CRON_SECRET = "test-secret";
  console.error = () => {};
  try {
    await body(state);
  } finally {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
    console.error = originalError;
    delete globalThis[stateKey];
  }
}

const request = (authorized = true) => new Request("https://example.test/api/cron/usd-context", {
  headers: authorized ? { authorization: "Bearer test-secret" } : {},
});

test("USD cron requires authorization and waits until after release time", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-04T20:59:00Z") });
  await withCron(async (state) => {
    assert.equal((await GET(request(false))).status, 401);
    assert.equal((await (await GET(request())).json()).status, "not-scheduled");
    assert.deepEqual(state.calls, { fred: 0, cftc: 0 });
  });
});

test("USD cron avoids duplicate checks and retries only failed sources", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-04T21:00:00Z") });
  await withCron(async (state) => {
    state.failFred = true;
    assert.equal((await GET(request())).status, 502);
    assert.deepEqual(state.calls, { fred: 1, cftc: 1 });
    state.failFred = false;
    assert.equal((await GET(request())).status, 200);
    assert.equal((await GET(request())).status, 200);
    assert.deepEqual(state.calls, { fred: 2, cftc: 1 });
    assert.equal(state.revalidations, 1);
  });
});

test("USD cron revalidates the market cache when observations change", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-04T21:00:00Z") });
  await withCron(async (state) => {
    state.changed = true;
    assert.equal((await GET(request())).status, 200);
    assert.equal(state.revalidations, 1);
  });
});

test("economic context changes invalidate the cache and failures keep the FRED claim retryable", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-04T21:00:00Z") });
  await withCron(async (state) => {
    state.failEconomics = true;
    assert.equal((await GET(request())).status, 502);
    assert.equal(state.claims.get("fred").status, "failed");
    state.failEconomics = false;
    state.economicChanged = true;
    assert.equal((await GET(request())).status, 200);
    assert.equal((await GET(request())).status, 200);
    assert.equal(state.economicCalls, 2);
    assert.equal(state.revalidations, 2);
  });
});

test("USD cron does not fetch when retention cleanup fails", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-04T21:00:00Z") });
  await withCron(async (state) => {
    state.failCleanup = true;
    assert.equal((await GET(request())).status, 503);
    assert.deepEqual(state.calls, { fred: 0, cftc: 0 });
  });
});
