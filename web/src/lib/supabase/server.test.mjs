import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/headers") {
      return nextResolve(`data:text/javascript,${encodeURIComponent("export const cookies = async () => ({ getAll: () => [], set: () => {} });")}`, context);
    }
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../../", import.meta.url)).href, context);
    return nextResolve(specifier, context);
  },
});
const { createSupabaseServerClient } = await import("./server.ts");
hooks.deregister();

test("extended content reads outlast the default deadline but still time out", async () => {
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const previousFetch = globalThis.fetch;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-key";
  globalThis.fetch = (input, init) => new Promise((resolve, reject) => {
    const timer = String(input).includes("stall") ? undefined : setTimeout(
      () => resolve(new Response("[]", { status: 200, headers: { "content-type": "application/json" } })),
      3_200,
    );
    const abort = () => {
      if (timer) clearTimeout(timer);
      reject(init.signal.reason);
    };
    if (init.signal.aborted) abort();
    else init.signal.addEventListener("abort", abort, { once: true });
  });
  try {
    const normal = await createSupabaseServerClient();
    const extended = await createSupabaseServerClient({ dbTimeoutMs: 6_000 });
    const startedAt = performance.now();
    const timed = async (client, table) => {
      const result = await client.from(table).select("*");
      return { result, elapsed: performance.now() - startedAt };
    };
    const [normalResult, extendedResult, stalledResult] = await Promise.all([
      timed(normal, "normal"),
      timed(extended, "content"),
      timed(extended, "stall"),
    ]);
    assert.equal(normalResult.result.status, 0);
    assert.ok(normalResult.elapsed >= 2_300 && normalResult.elapsed < 4_000);
    assert.equal(extendedResult.result.status, 200);
    assert.ok(extendedResult.elapsed >= 3_000 && extendedResult.elapsed < 6_000);
    assert.equal(stalledResult.result.status, 0);
    assert.ok(stalledResult.elapsed >= 5_800 && stalledResult.elapsed < 8_000);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
  }
});
